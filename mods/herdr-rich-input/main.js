import { View, div, image } from "gpui-kit";
import { ScrollHandle, Textarea, TextareaState } from "gpui-base";
import { appHome, checking, closeOverlay, exec, focused, hc, knownAgents, notify, openOverlay, panes, pickFiles, props, run, settings, terminals, theme } from "herdr";
import { pierreAttachmentStyle } from "./pierre-icons.js";
import { strings } from "./strings.js";

// Pane views can remount when tabs or splits change. Keep drafts across mounts.
const drafts = new Map();
const attachments = new Map();
const adding = new Set();
const sending = new Map();
const attachmentRowHeight = 31;
const claudeShortcuts = ["/btw", "/resume", "/compact"];
// Claude Code 2.1.332 command menu: built-ins, followed by bundled skills.
const claudeCommands = `
  /add-dir /advisor /artifacts /auto-mode-setup /autocompact /autofix-pr /background /branch /btw /bug
  /cd /chrome /clear /color /compact /config /context /copy /design-login /diff /effort /exit /export
  /fast /feedback /focus /fork /goal /help /hooks /ide /import /install-github-app /install-slack-app
  /keybindings /list-agents /login /logout /mcp /memory /mobile /model /output-style /passes
  /permissions /plan /plugin /powerup /privacy-settings /radio /rate-limit-options /recap /release-notes
  /reload-plugins /reload-skills /remote-control /remote-env /rename /restart /resume /rewind /sandbox
  /scroll-speed /skill-doctor /skills /status /stickers /subtask /tasks /teleport /terminal-setup
  /theme /tui /ultrareview /upgrade /usage /usage-credits /voice /web-setup /workflows

  /artifact-capabilities /artifact-diagramming /batch /claude-api /claude-approvals /claude-in-chrome
  /code-review /dataviz /debug /deep-research /design /design-sync /doctor /fewer-permission-prompts
  /init /insights /loop /plugin-authoring /run /run-skill-generator /schedule /security-review
  /send-to-project /ship /simplify /slides /statusline /steward /team-onboarding /update-config
  /verify /whiteboard /workflow-authoring
`.trim().split(/\s+/).sort();
const commonClaudeCommands = [...claudeShortcuts, "/rename", "/model", "/effort"];
const defaultClaudeCompletions = [
  ...commonClaudeCommands,
  ...claudeCommands.filter((command) => !commonClaudeCommands.includes(command)),
];
const prefillArgumentCommands = new Set([
  "/add-dir", "/batch", "/btw", "/cd", "/code-review", "/dataviz", "/debug", "/deep-research",
  "/design", "/design-sync", "/feedback", "/goal", "/plan", "/rename",
]);
const completionRowHeight = 22;
const visibleCompletionRows = 6;
const editorPaddingTop = 9;
const editorPaddingBottom = 3;
const imageDirectory = "data/herdr-rich-input";
const uploadHelper = "mods/herdr-rich-input/upload-attachment.py";
const clipboardHelper = "mods/herdr-rich-input/clipboard-image";
const composerContext = "HerdrRichInput";
const completionContext = "HerdrRichInputCompletion";
const submitAction = "herdr_rich_input_submit";
const delegateAction = "herdr_rich_input_delegate";
const completeAction = "herdr_rich_input_complete";
const nextCompletionAction = "herdr_rich_input_next_completion";
const previousCompletionAction = "herdr_rich_input_previous_completion";
const dismissCompletionAction = "herdr_rich_input_dismiss_completion";
const nameOf = (path) => path.split("/").at(-1);
const validPath = (path) => typeof path === "string" && path.startsWith("/") && !/\p{Cc}/u.test(path);
const canSend = (target) => ["idle", "done", "working"].includes(target?.status);
const currentPane = () => panes().find((item) => item.pane === props()?.pane);

async function waitFor(cx, timeout, read) {
  const deadline = Date.now() + timeout;
  do {
    const value = read();
    if (value) return value;
    await cx.sleep(100);
  } while (Date.now() < deadline);
  return null;
}

function renderAttachmentLabel(item, t) {
  const { icon, color } = pierreAttachmentStyle(t, item.preview ? "screenshot.png" : item.label);
  const parts = item.preview ? null : /^(.+?)(\.[^.]+(?:\.(?:gz|bz2|xz|zst|br))?)$/i.exec(item.label);
  const stem = parts?.[1] ?? item.label;
  const suffix = parts?.[2];
  return div().min_w_0().flex().items_center()
    .child(div().mr(4).flex_none().child(icon))
    .child(div().min_w_0().overflow_hidden().whitespace_nowrap().text_ellipsis().child(stem))
    .when(Boolean(suffix), (el) => el.child(div().flex_none().whitespace_nowrap().text_color(color).child(suffix)));
}

function recipient(pane) {
  if (!pane?.terminal || pane.terminal !== props()?.terminal) return null;
  const terminal = terminals().find((item) => item.address === pane.terminal);
  if (terminal?.state !== "live" || !pane.status) return null;
  const { address } = terminal;
  return {
    address,
    status: pane.status,
    name: pane.name || terminal.name || pane.title || pane.program?.name || address,
    key: JSON.stringify([address, terminal.identity ?? terminal.created_ms ?? null, pane.app]),
  };
}

function currentTarget() {
  return recipient(currentPane());
}

function showImage(item, items) {
  const previewImages = items.filter((entry) => entry.preview)
    .map((entry) => ({ path: entry.preview, label: entry.label }));
  openOverlay({
    mod: "herdr-rich-input",
    kind: "dialog",
    width: 0.78,
    height: 0.78,
    props: { previewImages, selectedPath: item.preview },
  });
}

function previewArrow(direction, enabled, t, onClick) {
  const previous = direction === -1;
  const label = previous ? strings.previousImage : strings.nextImage;
  return div().id(previous ? "chat-preview-previous" : "chat-preview-next")
    .size(32).flex_none().flex().items_center().justify_center().rounded(6)
    .text_size(23).text_color(enabled ? t.foreground : t.dim)
    .role("button").accessibility_label(label).child(previous ? "‹" : "›")
    .when(enabled, (el) => el.bg(t.raised).cursor_pointer().tooltip(label).on_click(onClick));
}

function removeImages(item) {
  return exec("/bin/rm", ["-f", "--", item.path, `${appHome()}/${item.preview}`]);
}

export default class PaneChat extends View {
  init(_props, cx) {
    const viewProps = props();
    if (Array.isArray(viewProps?.previewImages)) {
      this.previewImages = viewProps.previewImages.filter((item) =>
        /^data\/herdr-rich-input\/screenshot-[a-f0-9-]{36}-preview\.png$/.test(item?.path));
      this.previewIndex = Math.max(0, this.previewImages.findIndex((item) => item.path === viewProps.selectedPath));
      this.previewFocus = cx.focus_handle();
      this.previewFocus.focus();
      return;
    }
    this.input = TextareaState.new({ placeholder: strings.message, rows: 1 });
    this.input.set_auto_grow(1, 12);
    this.completionScroll = ScrollHandle.new();
    cx.bind_keys([
      ["enter", submitAction],
      ["cmd-enter", submitAction],
      ["alt-shift-enter", delegateAction],
    ].map(([keystroke, action]) => ({
      keystroke,
      action,
      context: `${composerContext} > Input`,
    })));
    cx.bind_keys([
      ["tab", completeAction],
      ["down", nextCompletionAction],
      ["up", previousCompletionAction],
      ["escape", dismissCompletionAction],
    ].map(([keystroke, action]) => ({ keystroke, action, context: `${completionContext} > Input` })));
    this.syncQueued = false;
    this.target = null;
    this.completionIndex = 0;
    this.dismissedCompletion = null;
    this.input.on("change", (_event, cx) => {
      const text = this.input.value();
      this.beforeCompletionIndex = this.completionIndex;
      this.beforeDismissedCompletion = this.dismissedCompletion;
      this.completionIndex = 0;
      if (text.startsWith("/")) this.completionScroll.scroll_to_item(0);
      if (this.dismissedCompletion !== text) this.dismissedCompletion = null;
      if (this.target) {
        this.beforeEdit = drafts.get(this.target.key) ?? "";
        if (text) drafts.set(this.target.key, text);
        else drafts.delete(this.target.key);
      }
      cx.notify();
    });
    this.input.on("submit", (event, cx) => {
      if (!event.shift) this.submitFromTextarea(cx);
    });
    this.input.on("paste_other", (_event, cx) => this.addAttachments(cx, true));
    this.sync();
  }

  sync() {
    const next = currentTarget();
    if (next?.key !== this.target?.key) {
      this.target = next;
      this.input.set_value(next ? drafts.get(next.key) ?? "" : "");
      this.beforeEdit = undefined;
      return;
    }
    this.target = next;
  }

  submitFromTextarea(cx) {
    // Native Enter can replace the selection with a newline before emitting submit.
    const text = this.input.value();
    const { start, end } = this.input.selected_range();
    const prefix = text.slice(0, start - 1);
    const suffix = text.slice(start);
    const before = this.beforeEdit;
    if (start === end && text[start - 1] === "\n" && before !== undefined && before !== text &&
        before.length >= prefix.length + suffix.length &&
        before.startsWith(prefix) && before.endsWith(suffix)) {
      const index = this.beforeCompletionIndex;
      const dismissed = this.beforeDismissedCompletion;
      this.input.set_value(before);
      this.completionIndex = index;
      this.dismissedCompletion = dismissed;
      this.input.set_selected_range({ start: prefix.length, end: before.length - suffix.length });
    }
    this.submit(cx);
  }

  commandCompletions() {
    const text = this.input.value();
    const key = this.target?.key;
    if (currentPane()?.app !== "claude-code" || text === this.dismissedCompletion ||
        !/^\/[a-z0-9-]*$/.test(text) || sending.has(key) || adding.has(key)) return [];
    return text === "/" ? defaultClaudeCompletions : claudeCommands.filter((command) => command.startsWith(text));
  }

  completeCommand(command, cx) {
    const text = command + (prefillArgumentCommands.has(command) ? " " : "");
    this.input.set_value(text);
    this.dismissedCompletion = text;
    this.input.set_selected_range({ start: text.length, end: text.length });
    this.input.focus();
    cx.notify();
  }

  moveCompletion(cx, delta) {
    const commands = this.commandCompletions();
    if (!commands.length) return;
    cx.stop_propagation();
    this.completionIndex = (this.completionIndex + delta + commands.length) % commands.length;
    this.completionScroll.scroll_to_item(this.completionIndex);
    cx.notify();
  }

  submit(cx) {
    const selected = this.commandCompletions()[this.completionIndex];
    if (selected) {
      this.completeCommand(selected, cx);
    } else {
      this.send(cx);
    }
  }

  addAttachments(cx, fromClipboard = false) {
    if (checking()) return;
    const target = currentTarget();
    if (!target || target.key !== this.target?.key || adding.has(target.key) || sending.has(target.key)) return;

    const { key } = target;
    adding.add(key);
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        let items;
        if (fromClipboard) {
          const root = appHome();
          const result = await exec(`${root}/${clipboardHelper}`, [`${root}/${imageDirectory}`]);
          if (result.code !== 0) throw new Error(strings.clipboardFailed);
          const stem = result.stdout.trim();
          if (!stem) return;
          if (!/^screenshot-[a-f0-9-]{36}$/.test(stem)) throw new Error(strings.clipboardFailed);
          const imageNumber = 1 + Math.max(0, ...(attachments.get(key) ?? []).map((item) => item.imageNumber ?? 0));
          items = [{
            imageNumber,
            path: `${root}/${imageDirectory}/${stem}.png`,
            preview: `${imageDirectory}/${stem}-preview.png`,
            label: strings.imageNumber(imageNumber),
          }];
        } else {
          const paths = await pickFiles({ prompt: strings.attach, multiple: true });
          if (!paths) return;
          items = paths.filter(validPath).map((path) => ({ path, label: nameOf(path) }));
          if (items.length !== paths.length) {
            notify({ title: strings.invalidFiles, body: strings.unsupportedPath, level: "error" });
          }
        }
        const previous = attachments.get(key) ?? [];
        const unique = new Map(previous.map((item) => [item.path, item]));
        for (const item of items) {
          if (!unique.has(item.path)) unique.set(item.path, item);
        }
        if (unique.size) attachments.set(key, [...unique.values()]);
      } catch (error) {
        const body = error?.message === strings.clipboardFailed ? strings.clipboardFailed : strings.addFailedBody;
        notify({ title: strings.addFailed, body, level: "error" });
      } finally {
        adding.delete(key);
        cx.notify();
      }
    });
  }

  removeAttachment(key, item, cx) {
    if (sending.has(key)) return;
    const next = (attachments.get(key) ?? []).filter((entry) => entry !== item);
    if (next.length) attachments.set(key, next);
    else attachments.delete(key);
    cx.notify();
    if (item.preview) cx.spawn(async () => { await removeImages(item).catch(() => {}); });
  }

  clearDraft(key, includeAttachments, cx) {
    if (checking() || currentTarget()?.key !== key || this.target?.key !== key ||
        sending.has(key) || adding.has(key)) return;
    if (this.input.value()) this.input.set_value("");
    if (includeAttachments) {
      const items = attachments.get(key) ?? [];
      attachments.delete(key);
      const images = items.filter((item) => item.preview);
      if (images.length) cx.spawn(async () => {
        await Promise.allSettled(images.map(removeImages));
      });
    }
    cx.notify();
  }

  chooseShortcut(command, cx) {
    const pane = currentPane();
    const target = recipient(pane);
    if (checking() || pane?.app !== "claude-code" || !target || target.key !== this.target?.key ||
        sending.has(target.key) || adding.has(target.key)) return;
    if (command !== "/btw") {
      this.send(cx, command);
      return;
    }

    const prefix = "/btw ";
    const draft = this.input.value();
    if (!draft.startsWith(prefix)) this.input.set_value(prefix + draft);
    this.input.set_selected_range({ start: prefix.length, end: prefix.length });
    this.input.focus();
  }

  send(cx, command = null) {
    if (checking()) return;
    const target = currentTarget();
    if (!canSend(target) || target.key !== this.target?.key || sending.has(target.key) || adding.has(target.key)) return;
    const fromDraft = command === null;
    const text = command ?? this.input.value();
    const { key, address, name } = target;
    const items = fromDraft ? attachments.get(key) ?? [] : [];
    if (!text.trim() && !items.length) return;

    if (fromDraft && text) drafts.set(key, text);
    const total = items.filter((item) => !item.destination && (item.preview || address.includes("/"))).length;
    sending.set(key, { label: items.length ? strings.preparing : strings.sending });
    cx.notify();
    cx.spawn(async (cx) => {
      let submissionStarted = false;
      let failure = "";
      try {
        const references = [];
        let uploadIndex = 0;
        for (const item of items) {
          if (!item.destination && (item.preview || address.includes("/"))) {
            sending.set(key, { label: strings.uploading(++uploadIndex, total), file: item.label });
            cx.notify();
            failure = strings.transferFailed(item.label);
            const result = await exec("python3", [`${appHome()}/${uploadHelper}`, address, item.path], { timeout: 600000 });
            const path = result.code === 0 ? JSON.parse(result.stdout)?.path : null;
            if (!validPath(path)) {
              if (result.code === 3) failure = strings.overLimit(item.label);
              throw new Error(failure);
            }
            item.destination = path;
          } else if (!item.destination) {
            failure = strings.readFailed(item.label);
            const result = await exec("/bin/test", ["-f", item.path, "-a", "-r", item.path]);
            if (result.code !== 0) throw new Error(failure);
          }
          const path = item.destination ?? item.path;
          const reference = JSON.stringify(path);
          references.push(!item.preview && nameOf(path) !== item.label
            ? `- ${strings.attachmentPath(JSON.stringify(item.label), reference)}`
            : `- ${reference}`);
        }

        // One submission, with file references on the recipient's machine.
        // hc send takes text; the CLI agent reads the files from these paths.
        const attachmentText = references.length
          ? `${strings.attachmentHeading}\n${references.join("\n")}`
          : "";
        const message = [text, attachmentText].filter((part) => part.trim()).join("\n\n");
        const live = currentTarget();
        if (live?.key !== key || !canSend(live)) {
          failure = strings.recipientChanged;
          throw new Error(failure);
        }
        sending.set(key, { label: strings.sending });
        cx.notify();
        submissionStarted = true;
        const result = await hc(["send", "--json", "--", address, message]);
        if (result.code !== 0) throw new Error(strings.checkTerminal);
        if (fromDraft && drafts.get(key) === text) {
          drafts.delete(key);
          if (this.target?.key === key && this.input.value() === text) this.input.set_value("");
        }
        if (fromDraft) attachments.delete(key);
        for (const item of items) {
          if (item.preview) await removeImages(item).catch(() => {});
        }
      } catch {
        notify({
          title: submissionStarted ? strings.deliveryFailed(name) : strings.sendFailed(name),
          body: submissionStarted ? strings.checkTerminal : [failure, strings.draftKept].filter(Boolean).join(" "),
          level: "error",
        });
      } finally {
        sending.delete(key);
        cx.notify();
      }
    });
  }

  delegate(cx) {
    const pane = currentPane();
    const target = recipient(pane);
    if (checking() || pane?.app !== "claude-code" || !target || target.key !== this.target?.key) return;
    cx.stop_propagation();

    const { key, address } = target;
    if (sending.has(key) || adding.has(key)) return;
    const text = this.input.value();
    if (!pane.cwd || pane.zoomed || (attachments.get(key)?.length && text.trim())) {
      const body = pane.zoomed ? strings.delegateZoomed :
        !pane.cwd ? strings.delegateNoFolder : strings.delegateTextOnly;
      notify({ title: strings.delegateFailed, body, level: "error" });
      return;
    }

    const [machine, parent] = address.includes("/") ? address.split("/") : [null, address];
    const sourceActive = () => currentTarget()?.key === key && focused()?.pane === pane.pane;
    sending.set(key, { label: strings.openingDelegate });
    cx.notify();
    cx.spawn(async (cx) => {
      let child;
      let failure = strings.delegateUnavailable;
      try {
        const claude = (await knownAgents({ on: machine })).find((agent) => agent.key === "claude" && agent.installed);
        if (!claude?.run?.length) throw new Error(failure);
        failure = strings.delegateSourceChanged;
        if (!sourceActive()) throw new Error(failure);

        failure = strings.delegateStartFailed;
        const result = await hc([
          "run", "--json", "--bg", "--no-notify", "--parent", parent, "--cwd", pane.cwd,
          ...(machine ? ["--on", machine] : []), "--", ...claude.run,
        ]);
        child = result.code === 0 ? JSON.parse(result.stdout).address : null;
        if (!child || child === address) throw new Error(failure);
        const registered = await waitFor(cx, 10000, () => terminals().find((item) => item.address === child));
        if (registered?.state !== "live" || registered.parent !== address) throw new Error(failure);

        failure = strings.delegateSourceChanged;
        if (!sourceActive()) throw new Error(failure);
        failure = strings.delegateSplitFailed;
        run("terminal.keep", { terminal: child, place: "right" });
        const split = await waitFor(cx, 10000, () => panes().find((item) => item.terminal === child && item.tab === pane.tab));
        if (!split) throw new Error(failure);
        if (!text.trim()) return;

        failure = strings.delegateNotReady;
        const ready = await waitFor(cx, 30000, () => {
          const worker = panes().find((item) => item.pane === split.pane && item.terminal === child);
          return !worker || worker.status ? { worker } : null;
        });
        if (ready?.worker?.app !== "claude-code" || ready.worker.status !== "idle") throw new Error(failure);
        sending.set(key, { label: strings.sending });
        cx.notify();
        failure = strings.delegateDeliveryFailed;
        const delivery = await hc(["send", "--json", "--if", "idle", "--", child, text]);
        if (delivery.code !== 0) throw new Error(failure);
        if (drafts.get(key) === text) {
          drafts.delete(key);
          if (this.target?.key === key && this.input.value() === text) this.input.set_value("");
        }
      } catch {
        notify({
          title: strings.delegateFailed,
          body: [failure, child && strings.delegateChild(child), text.trim() && strings.draftKept].filter(Boolean).join(" "),
          level: "error",
        });
      } finally {
        sending.delete(key);
        cx.notify();
      }
    });
  }

  shortcutPlaceholders(id, target, hasAttachments, t) {
    return div().id(`chat-shortcuts-${id}`).absolute().left(106).right(hasAttachments ? 32 : 5)
      .bottom(4).h(23).overflow_x_scroll().flex().items_center()
      .child(div().flex().flex_none().items_center().gap(3).ml_auto()
        .children(claudeShortcuts.map((command) => {
          const label = strings.shortcuts[command];
          return div().id(`chat-shortcut-${id}-${command}`).h(21).flex_none().flex().items_center()
            .px(4).rounded(4).text_size(11).text_color(t.dim)
            .accessibility_label(`${command} · ${label}`).tooltip(label).child(command)
            .when(command === "/btw" || canSend(target), (el) => el.role("button").cursor_pointer()
              .hover((el) => el.bg(t.raised).text_color(t.foreground))
              .on_click((_event, cx) => this.chooseShortcut(command, cx)));
        })));
  }

  completionList(id, commands, t) {
    const height = Math.min(commands.length, visibleCompletionRows) * completionRowHeight;
    return div().w_full().pt(3).pb(3).pl(29).pr(5)
      .child(div().id(`chat-completions-${id}`).w_full().h(height).overflow_y_scrollbar()
        .track_scroll(this.completionScroll).flex().flex_col()
        .children(commands.map((command, index) =>
          div().id(`chat-completion-${id}-${command}`).h(completionRowHeight).flex_none()
            .flex().items_center().px(5).rounded(4)
            .text_size(12).text_color(t.foreground).role("button").cursor_pointer()
            .accessibility_label(command).child(command)
            .when(index === this.completionIndex, (el) => el.bg(t.raised))
            .hover((el) => el.bg(t.raised))
            .on_click((_event, cx) => this.completeCommand(command, cx)))));
  }

  attachmentStrip(items, target, sendingMessage, t) {
    const labels = div().id(`chat-attachments-${target.key}`).flex_1().min_w_0().overflow_x_scroll()
      .flex().items_center().gap(5)
      .children(items.map((item) =>
        div().h(21).flex().flex_none().items_center().rounded(4).pl(6).pr(2)
          .border_1().border_color(t.border).text_color(t.foreground)
          .child(div().id(`chat-attachment-${item.path}`).h_full().max_w(120).flex().items_center().overflow_hidden()
            .text_size(11).child(renderAttachmentLabel(item, t))
            .when(!item.preview, (el) => el.tooltip(item.path))
            .when(Boolean(item.preview), (el) => el.cursor_pointer().role("button")
              .accessibility_label(strings.preview(item.label)).tooltip(strings.preview(item.label))
              .on_click((_ev, cx) => { cx.stop_propagation(); showImage(item, items); })))
          .child(div().id(`chat-remove-${item.path}`).size(18).flex_none().flex().items_center().justify_center()
            .rounded(4).text_size(13).text_color(t.dim).role("button")
            .accessibility_label(strings.remove(item.label)).child("×")
            .when(!sendingMessage, (el) => el.cursor_pointer().on_click((_ev, cx) => this.removeAttachment(target.key, item, cx))))));
    return div().w_full().h(attachmentRowHeight).flex().items_center().gap(6).px(5).pt(4)
      .child(labels);
  }

  stepPreview(direction, cx) {
    const index = this.previewIndex + direction;
    cx.stop_propagation();
    if (index < 0 || index >= this.previewImages.length) return;
    this.previewIndex = index;
    cx.notify();
  }

  renderImagePreview(overlay, t) {
    const count = this.previewImages.length;
    const index = this.previewIndex;
    const current = this.previewImages[index];
    return div().id("chat-image-preview").size_full().flex().flex_col().p(12).gap(8).bg(t.background)
      .track_focus(this.previewFocus)
      .on_key_down((event, cx) => {
        const { shift, alt, control, platform } = event.modifiers;
        if (shift || alt || control || platform) return;
        if (event.key === "left") this.stepPreview(-1, cx);
        if (event.key === "right") this.stepPreview(1, cx);
      })
      .child(div().h(24).flex_none().flex().items_center().justify_between()
        .child(div().flex().items_center().gap(8)
          .child(div().text_size(13).text_color(t.foreground).child(current?.label ?? strings.image))
          .when(count > 1, (el) => el.child(div().text_size(12).text_color(t.dim).child(`${index + 1} / ${count}`))))
        .child(div().id("chat-preview-close").size(24).flex().items_center().justify_center()
          .rounded(4).text_size(18).text_color(t.foreground).cursor_pointer()
          .role("button").accessibility_label(strings.closePreview).child("×")
          .on_click(() => closeOverlay(overlay))))
      .child(div().flex_1().min_h_0().w_full().flex().items_center().gap(8).overflow_hidden()
        .when(count > 1, (el) => el.child(previewArrow(-1, index > 0, t, (_ev, cx) => this.stepPreview(-1, cx))))
        .child(div().flex_1().min_w_0().h_full().overflow_hidden()
          .when(Boolean(current), (el) => el.child(image(current.path).id(current.path).size_full())))
        .when(count > 1, (el) => el.child(previewArrow(1, index + 1 < count, t, (_ev, cx) => this.stepPreview(1, cx)))));
  }

  render(cx) {
    if (this.previewImages) return this.renderImagePreview(props()?.overlay, theme());
    const pane = currentPane(), t = theme();
    const target = recipient(pane);
    if (target?.key !== this.target?.key && !this.syncQueued) {
      this.syncQueued = true;
      cx.timer.after(0, (cx) => {
        this.syncQueued = false;
        this.sync();
        cx.notify();
      });
    }
    if (!target || target.key !== this.target?.key) return div();

    const id = pane.pane;
    const progress = sending.get(target.key);
    const pending = adding.has(target.key);
    const label = progress?.label ?? (pending ? strings.choosingFiles : strings.addAttachment);
    const tooltip = progress?.file ? `${label} · ${progress.file}` : label;
    const items = attachments.get(target.key) ?? [];
    const hasText = this.input.value().length > 0;
    const hasAttachments = items.length > 0;
    const busy = Boolean(progress) || pending;
    const showPlaceholders = pane.app === "claude-code" && !hasText && !busy;
    const showClear = hasText || hasAttachments;
    const commands = this.commandCompletions();
    const { font_family: font = "JetBrains Mono", font_size: size = 14 } = settings();

    const maxHeight = 244 - (hasAttachments ? attachmentRowHeight : 0);
    const lineHeight = Math.ceil(size * 1.6);
    const editorPadding = editorPaddingTop + editorPaddingBottom;
    const visibleRows = Math.max(1, Math.floor((maxHeight - editorPadding) / lineHeight));
    const editorHeight = visibleRows * lineHeight + editorPadding;

    // The fixed footer reserves one line. The editor grows upward
    // inside the pane, whose native frame clips any overflow.
    const keyContext = commands.length ? `${composerContext} ${completionContext}` : composerContext;
    return div().id(`chat-pane-${id}`).size_full().relative().key_context(keyContext)
      .on_action(submitAction, (_event, cx) => {
        cx.stop_propagation();
        this.submit(cx);
      })
      .on_action(delegateAction, (_event, cx) => this.delegate(cx))
      .on_action(completeAction, (_event, cx) => {
        const selected = this.commandCompletions()[this.completionIndex];
        if (!selected) return;
        cx.stop_propagation();
        this.completeCommand(selected, cx);
      })
      .on_action(nextCompletionAction, (_event, cx) => this.moveCompletion(cx, 1))
      .on_action(previousCompletionAction, (_event, cx) => this.moveCompletion(cx, -1))
      .on_action(dismissCompletionAction, (_event, cx) => {
        if (!this.commandCompletions().length) return;
        cx.stop_propagation();
        this.dismissedCompletion = this.input.value();
        cx.notify();
      })
      .child(div().absolute().left(6).right(6).bottom(0).pb(4).flex().flex_col().overflow_hidden()
        .border_t_1().border_color(t.border).bg(t.background)
        .when(commands.length > 0, (el) => el.child(this.completionList(id, commands, t)))
        .when(hasAttachments, (el) => el.child(this.attachmentStrip(items, target, Boolean(progress), t)))
        .child(div().relative().w_full().max_h(editorHeight).overflow_hidden()
          // Cap the viewport at a whole number of text rows.
          .child(Textarea.new(this.input).w_full().min_h(34).max_h(editorHeight).pl(34).pr(showClear ? 34 : 8)
            .pt(editorPaddingTop).pb(editorPaddingBottom).line_height(`${lineHeight}px`)
            .font_family(font).text_size(size).bg(t.background).text_color(t.foreground))
          .child(div().id(`chat-add-${id}`).absolute().left(5).bottom(4).size(23)
            .flex().items_center().justify_center().rounded(5).text_size(17)
            .accessibility_label(label).tooltip(tooltip)
            .when(Boolean(progress), (el) => el.role("status").child(div().id("chat-send-dots")
              .flex().items_center().gap(2)
              .loop("opacity", { from: 0.55, to: 1, period: 1200 })
              .children([0, 1, 2].map(() => div().size(4).rounded_full().bg(t.foreground)))))
            .when(!progress, (el) => el.text_color(pending ? t.dim : t.foreground).child("+"))
            .when(!progress && !pending, (el) => el.role("button")
              .cursor_pointer().on_click((_event, cx) => this.addAttachments(cx))))
          .when(showPlaceholders, (el) => el.child(this.shortcutPlaceholders(id, target, hasAttachments, t)))
          .when(showClear, (el) => el.child(div().id(`chat-clear-${id}`).absolute().right(5).bottom(4).size(23)
            .flex().items_center().justify_center().rounded(5).text_size(17)
            .text_color(t.dim).accessibility_label(strings.clearDraft).tooltip(strings.clearDraft).child("×")
            .when(!busy, (el) => el.role("button").cursor_pointer()
              .hover((el) => el.bg(t.raised).text_color(t.foreground))
              .on_click((event, cx) => this.clearDraft(target.key, event.click_count >= 2, cx)))))));
  }
}
