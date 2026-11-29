import { View, div, image } from "gpui-kit";
import { Textarea, TextareaState } from "gpui-base";
import { appHome, checking, closeOverlay, exec, hc, notify, openOverlay, panes, pickFiles, props, settings, terminals, theme } from "herdr";
import { pierreAttachmentStyle } from "./pierre-icons.js";
import { strings } from "./strings.js";

// Pane views can remount when tabs or splits change. Keep drafts across mounts.
const drafts = new Map();
const attachments = new Map();
const adding = new Set();
const sending = new Map();
const attachmentRowHeight = 31;
const editorPaddingTop = 9;
const editorPaddingBottom = 3;
const imageDirectory = "data/herdr-rich-input";
const uploadHelper = "mods/herdr-rich-input/upload-attachment.py";
const clipboardHelper = "mods/herdr-rich-input/clipboard-image";
const composerContext = "HerdrRichInput";
const submitAction = "herdr_rich_input_submit";
const nameOf = (path) => path.split("/").at(-1);
const validPath = (path) => typeof path === "string" && path.startsWith("/") && !/\p{Cc}/u.test(path);
const canSend = (target) => ["idle", "done", "working"].includes(target?.status);
const currentPane = () => panes().find((item) => item.pane === props()?.pane);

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
    cx.bind_keys(["enter", "cmd-enter"].map((keystroke) => ({
      keystroke,
      action: submitAction,
      context: `${composerContext} > Input`,
    })));
    this.syncQueued = false;
    this.target = null;
    this.input.on("change", (_event, cx) => {
      if (this.target) {
        const text = this.input.value();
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
      this.input.set_value(before);
      this.input.set_selected_range({ start: prefix.length, end: before.length - suffix.length });
    }
    this.send(cx);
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

  send(cx) {
    if (checking()) return;
    const target = currentTarget();
    if (!canSend(target) || target.key !== this.target?.key || sending.has(target.key) || adding.has(target.key)) return;
    const text = this.input.value();
    const { key, address, name } = target;
    const items = attachments.get(key) ?? [];
    if (!text.trim() && !items.length) return;

    if (text) drafts.set(key, text);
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
        if (drafts.get(key) === text) {
          drafts.delete(key);
          if (this.target?.key === key && this.input.value() === text) this.input.set_value("");
        }
        attachments.delete(key);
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
    const { font_family: font = "JetBrains Mono", font_size: size = 14 } = settings();

    const showAttachmentRow = items.length > 0;
    const maxHeight = 244 - (showAttachmentRow ? attachmentRowHeight : 0);
    const lineHeight = Math.ceil(size * 1.6);
    const editorPadding = editorPaddingTop + editorPaddingBottom;
    const visibleRows = Math.max(1, Math.floor((maxHeight - editorPadding) / lineHeight));
    const editorHeight = visibleRows * lineHeight + editorPadding;

    // The fixed footer reserves one line. The editor grows upward
    // inside the pane, whose native frame clips any overflow.
    return div().id(`chat-pane-${id}`).size_full().relative().key_context(composerContext)
      .on_action(submitAction, (_event, cx) => {
        cx.stop_propagation();
        this.send(cx);
      })
      .child(div().absolute().left(6).right(6).bottom(0).pb(4).flex().flex_col().overflow_hidden()
        .border_t_1().border_color(t.border).bg(t.background)
        .when(showAttachmentRow, (el) => el.child(this.attachmentStrip(items, target, Boolean(progress), t)))
        .child(div().relative().w_full().max_h(editorHeight).overflow_hidden()
          // Cap the viewport at a whole number of text rows.
          .child(Textarea.new(this.input).w_full().min_h(34).max_h(editorHeight).pl(34).pr(8)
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
              .cursor_pointer().on_click((_event, cx) => this.addAttachments(cx))))));
  }
}
