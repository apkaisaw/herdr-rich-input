# Herdr Rich Input

A multiline input sits at the bottom of every agent pane in the Herdr T3 layout, below a divider. The person drafts there instead of in the agent's own prompt. They can attach files with **+**, paste a screenshot, click its chip to preview it, then press Enter. Rich Input uploads anything a remote agent can't read and sends the text and the file paths in one go. Each agent keeps its own draft.

![Herdr Rich Input](preview.png)

## What you see

Everything uses the layout theme's tokens (`background`, `foreground`, `border`, `dim`, `raised`, `ansi1`–`ansi6`). Text uses the person's terminal font and size from `settings()`, defaulting to JetBrains Mono at 14px.

- **Divider.** A 1px `border` line across the pane, inset 6px from each side, on `background`. Everything below it is Rich Input, with 4px bottom padding.
- **Attachment row**, only while the draft has attachments: 31px tall, 5px side padding, 4px top padding. Chips sit in a row with 5px gaps and scroll sideways when they overflow.
  - **Chip:** 21px tall, radius 4, 1px `border`, 6px left and 2px right padding.
  - **Chip label:** a 12px file icon, 4px gap, then the name at 11px in `foreground`, at most 120px wide. The stem truncates with an ellipsis. The extension never truncates and is drawn in the icon's color. A compression suffix keeps its pair together (`.json.gz`, `.tar.zst`; also `.bz2`, `.xz`, `.br`).
  - **Remove button:** an 18px `dim` **×** at 13px, radius 4.
  - **Screenshots** are labelled `Image 1`, `Image 2`… with the image icon.
- **Editor**, one row at first, growing upward to 12 rows.
  - Line height is `ceil(font size × 1.6)`. Padding is 9px top, 3px bottom, 34px left and 8px right. Minimum height is 34px.
  - The editor and any attachment row share a 244px limit. The editor shows only whole rows and scrolls beyond that.
  - The placeholder is `Message…` (`输入消息…` in Chinese).
- **+ button**, 23px square at the editor's bottom-left (5px from the left, 4px from the bottom), radius 5, **+** at 17px in `foreground`.
  - While the file picker or a paste is working, the **+** turns `dim`.
  - While sending, the **+** is replaced by three 4px `foreground` dots, 2px apart, pulsing in opacity between 0.55 and 1 every 1.2 s.
- **Shortcut placeholders**, only in empty Claude Code editors, align right in the editor row and disappear when you type.
- **Slash completion**, only in Claude Code panes. A scrollable list above the editor shows at most six rows at a time. It searches 113 built-ins and bundled skills from Claude Code 2.1.332.
- **× button**, 23px square at the bottom-right, opposite **+**. It appears while the draft has text or attachments and is inactive while choosing attachments or sending.
- **File icons.** Shapes come from T3's file-tree set (T3 Code and `@pierre/trees`), looked up by exact file name, then by extension (longest first), then a default.
  - `ansi1`: pdf, video, image, ruby, git, npm, angular, svelte, sass.
  - `ansi2`: spreadsheet, vue, excel, bash, node, python.
  - `ansi3`: javascript, json, babel, yml, yaml, terraform, zip, slides, font.
  - `ansi4`: typescript, word, markdown, css, go, java, cpp, csharp, dart, docker, powershell, toml, text.
  - `ansi5`: react, elixir, haskell, kotlin, php, graphql.
  - `ansi6`: database, sql, xml, swift, lua, wasm, astro.
  - Anything else is `dim`.
- **Image preview**, a Herdr dialog overlay at 78% × 78% of the window, `background`, 12px padding, 8px gaps.
  - **Header (24px):** the image's label at 13px `foreground`, then `2 / 3` at 12px `dim` when there are several. A 24px **×** at 18px sits on the right, radius 4.
  - **Body:** the image, fitted. With several images, a 32px arrow sits on each side (`‹`, `›`, 23px, radius 6): `raised` with `foreground` when it can move, `dim` and inert at either end.
- Plain shells, and panes whose terminal isn't live, show nothing in the slot.

## How it behaves

- **Agent status.** The input looks the same in every status, and the draft stays editable throughout.
  - **idle, done, working:** Enter sends.
  - **blocked:** Enter does nothing and the draft stays, so the person answers the agent in its terminal first.
  - **No status** (a shell): nothing is drawn.
- **Keys.**
  - **Enter** and **⌘Enter** send. **Shift+Enter** inserts a newline.
  - If the native Enter already replaced a selection with a newline, the draft is put back the way it was before sending.
  - An empty draft with no attachments doesn't send.
- **Drafts.**
  - Each draft belongs to one agent: its terminal address, the terminal's identity (or creation time), and the pane's app.
  - Switching tabs, splitting or remounting the pane brings the draft back.
  - Drafts live in memory only. Reloading the mod or quitting Herdr loses them.
- **Claude Code shortcuts.** `/btw` prefills the command and one space, then puts the caret just after that space. `/resume` and `/compact` send the command alone and preserve attachments.
- **Slash completion.** Scroll or use Up and Down to browse. Tab, Enter, or a click fills the result while the list is open. A second Enter sends the completed draft. The mod appends a space for commands that typically need more input. Esc closes suggestions for the current input.
- **Clear draft.** Click **×** to clear text. Double-click to also remove all attachments from the draft and clean up their local screenshot copies.
- **+ / file picker.**
  - Clicking **+** opens Herdr's native picker with multiple selection.
  - Paths must be absolute and free of control characters. Others are dropped with an error toast ("Some files couldn't be attached").
  - A path already in the draft is not added twice.
  - Clicks are ignored while choosing files or sending.
- **Paste.**
  - Pasting something that isn't text runs the clipboard helper. A PNG or TIFF becomes the next `Image n` chip (one more than the highest number in the draft).
  - Nothing happens when the clipboard holds no image. An unreadable image shows "Couldn't read the clipboard image."
- **Chips.**
  - Hovering a file chip shows its full path.
  - Clicking a screenshot chip opens the preview at that image (tooltip `Preview Image n`). **←** and **→** without modifiers, or the arrows, move between the draft's screenshots. **×** closes it.
  - The chip's **×** removes it and deletes that screenshot's two local files. **×** does nothing while sending.
- **Sending.**
  1. The draft is saved, and the **+** turns into the dots (tooltip `Preparing attachments`, or `Sending` with no attachments).
  2. **Screenshots, and every file for a remote agent** (address contains `/`), are uploaded one by one. The tooltip reads `Uploading 2/3 · name`. A local agent's regular files are only checked to be readable, then referenced where they are.
  3. Rich Input checks that the same agent is still there and can receive, then runs one `hc send` with the text, a blank line, `Attachments (read these files for this message):`, and one `- "path"` line per file. If a staged file's name differs from the chip's, the line reads `- "name" (path "…")`.
  4. **On success:** the draft clears if it wasn't edited meanwhile, the chips clear, and the screenshots' local copies are deleted.
- **Failures** keep the draft and the chips, and show an error toast.
  - **Before sending:** "Couldn't send to <agent>", plus the cause ("Couldn't transfer x.", "x exceeds the 100 MiB limit.", "The recipient changed or is waiting for input.") and "Your draft is kept."
  - **Once `hc send` has started:** "Couldn't confirm delivery to <agent>", and "Your draft is kept. Check the terminal before retrying."

## Built from

- **Mod:** `mods/herdr-rich-input/`, `mod.json` `{"place": "none", "title": "Herdr Rich Input"}`. It only appears where a layout names it, as a pane header:
  ```json
  {"content": {"mod": "herdr-rich-input"}, "reveal": "always", "height": 44, "position": "bottom"}
  ```
  In `herdr-t3` this replaces the one pane header, which is `t3-pane` (28px, top). The header reserves one row. The view draws its composer from the bottom up, inside the pane's frame, and the frame clips anything taller.
- **Files:**
  - `main.js`: one `View`, the composer, or the preview when its props hold `previewImages`.
  - `strings.js`: English and Chinese text, chosen by `language.js`, which the installer writes.
  - `pierre-icons.js` and `pierre-icons-data.js`: the icon lookup.
  - `icons/`: the SVGs.
  - `clipboard-image.swift`: the paste helper.
  - `upload-attachment.py`: the upload helper.
- **Herdr API used:**
  - Views: `View`, `div`, `image` (`gpui-kit`); `Textarea` and `TextareaState` with `set_auto_grow(1, 12)`, plus `change`, `submit` and `paste_other` events (`gpui-base`).
  - Pane state: `props()` (`pane`, `terminal`), `panes()`, `terminals()`, `settings()`, `theme()`, `appHome()`, `checking()`.
  - Actions: `pickFiles`, `openOverlay` and `closeOverlay` (`kind: "dialog"`), `notify`, `exec`, `hc`.
  - Keys: `cx.bind_keys` for `enter` and `cmd-enter` in the context `HerdrRichInput > Input`, bound to the action `herdr_rich_input_submit`.
- **Programs it runs:**
  - **`<appHome>/mods/herdr-rich-input/clipboard-image <dir>`** (Swift, AppKit). It reads PNG or TIFF data from the general pasteboard and writes `screenshot-<uuid>.png` plus a `-preview.png` thumbnail, at most 1280px, into `<appHome>/data/herdr-rich-input` (mode 0700). It prints the stem, or nothing when there's no image. Run with `--language`, it prints macOS's first preferred language.
  - **`python3 <appHome>/mods/herdr-rich-input/upload-attachment.py <address> <path>`**, with a 600 s timeout.
    - Files up to 8 MiB go through one `hc put --json`.
    - Larger ones are sent as 8 MiB parts with `hc put`, then joined on the destination machine. The join runs as `hc exec --on <machine> -- python3 -c …` for a remote agent, or locally otherwise. It checks the SHA-256 and links the file into the folder `hc put` chose, adding `-2`, `-3`… when the name is taken.
    - Parts are deleted afterwards. It prints `{"path": …}`, exits 3 above 100 MiB, and exits 1 on other errors.
  - `/bin/test -f … -a -r …` for local files, `/bin/rm -f` for screenshot copies, and `hc send --json -- <address> <message>`.
- **Install** (`install.py`, macOS only):
  1. Compiles the helper with `xcrun swiftc`.
  2. Writes `language.js`.
  3. Runs `herdr-app check`.
  4. Copies the folder in place.
  5. `--attach-t3` swaps the T3 pane header after a backup, and `--detach-t3` restores it.

## Watch out

- **Copying `mods/herdr-rich-input/` alone isn't enough.**
  - The paste helper is not in the repository. Compile it into the mod folder:
    ```sh
    xcrun swiftc mods/herdr-rich-input/clipboard-image.swift -o mods/herdr-rich-input/clipboard-image
    ```
  - The mod draws nothing until a pane header names it. Adding it to `herdr-t3` removes T3's own pane header (program icon, agent name, folder, sub-agents, split, zoom and close), so ask the person first.
  - From a clone, `python3 install.py` and then `python3 install.py --attach-t3` do all of this, with a backup.
- **Herdr T3's `update.sh` rebuilds `herdr-t3.json`** and drops the header swap. Attach again after updating T3.
- **macOS only.** The helper uses AppKit. Herdr's GUI needs `python3` on its PATH (the Command Line Tools one works).
  - `hc` is found on PATH, or at `~/.local/bin/hc`.
  - A remote machine needs `python3` (3.9 or later) only for files over 8 MiB.
- **Limits.** 100 MiB per file. Uploads use 8 MiB parts, and each part's `hc put` has a 90 s timeout. Previews only open images from `data/herdr-rich-input/screenshot-<uuid>-preview.png`, and nothing else.
- **Guard helpers with `checking()`.** Paste and send return early while it is true, so `herdr-app check` never runs a helper or sends.
- **Previews are thumbnails.** The full-size PNG is what gets sent. The preview shows the 1280px thumbnail.
- **Not built:** drafts aren't saved to disk; Herdr's shipped layout isn't supported, because its only pane header holds its own controls; there is no drag and drop.

## Done when

- `herdr-app check mods/herdr-rich-input` passes, and the folder holds a compiled `clipboard-image`.
- In `herdr-t3` with the header attached, an agent pane shows the divider and a one-row editor with **+**, and a plain shell pane shows nothing.
- Typing three lines with Shift+Enter grows the editor upward. Enter sends all three as one message, and the editor empties.
- A draft typed in one agent's pane is still there after switching to another agent and back.
- Pasting a screenshot adds `Image 1`. Clicking it opens the preview, and with a second screenshot **→** shows `2 / 2`. **×** on the chip removes it and its two files in `data/herdr-rich-input/`.
- Picking `notes.tar.gz` shows a chip ending in a visible `.tar.gz`, with the full path on hover.
- Sending a screenshot and a 20 MiB file to an agent on another machine shows the pulsing dots with `Uploading 1/2` and `Uploading 2/2`. The agent then receives the text and an `Attachments` list whose paths exist on that machine.
- With the agent blocked, Enter leaves the draft untouched. After answering in the terminal, Enter sends it.
