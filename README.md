# Herdr Rich Input

[简体中文](README.zh-CN.md)

A multiline input for agent panes in the [Herdr T3](https://github.com/JinJieBeWater/herdr-t3) layout of [Herdr App](https://herdr.dev/). You can edit drafts, preview screenshots and attach files for local and remote sessions. **This release supports macOS and the Herdr T3 layout only.** Remote machines just need Herdr Core.

![A multiline draft with a trace archive, a Word document, and two screenshot attachments in Herdr T3](docs/preview.png)

## Why I built it

I liked [Warp's Rich Input](https://docs.warp.dev/agents/cli-agents/overview/) and wanted a similar editing experience in the Herdr T3 layout I use every day. Two parts of my workflow shaped the mod.

- **Sending files to a remote Claude Code session.** When I work remotely, Claude Code runs on a server. A screenshot on my Mac used to need a separate transfer before Claude Code could read it. Now I can paste a screenshot or pick a file in the pane, check it, and send it with my prompt. Rich Input transfers the attachment over the existing Herdr connection and includes a path the remote agent can read.
- **Reviewing long voice drafts.** I dictate prompts with tools like [Typeless](https://www.typeless.com/help/quickstart/dictate). When Claude Code collapses a long pasted input into a compact placeholder, it is hard to catch recognition errors. Rich Input keeps the draft visible and editable across multiple lines, so I can fix names, wording, and line breaks before pressing Enter.

## Preview images before sending

Paste a screenshot and click its attachment chip to see it at a larger size. Use the arrow keys or the on-screen arrows to move between images. The screenshots here show a simulated session with sample files.

![Image preview in Herdr Rich Input showing the first of two attached screenshots](docs/image-preview.png)

## Install on macOS with Herdr T3

### Prerequisites

You need the following:

- [Herdr App](https://herdr.dev/), with its `herdr-app` command on PATH
- Herdr Core (`hc`)
- the [Herdr T3](https://github.com/JinJieBeWater/herdr-t3) layout
- Python 3.9 or later
- Apple's command-line developer tools (`xcrun swiftc`)

Initial validation used Herdr App 0.1.18 and Herdr Core 0.1.22.

### Install the mod

```sh
git clone https://github.com/apkaisaw/herdr-rich-input.git
cd herdr-rich-input
python3 install.py
```

The installer compiles the Swift clipboard helper, checks the mod with `herdr-app check`, and copies it to `~/.config/herdr-app/mods/herdr-rich-input`. It does not touch layouts, shortcuts or your current layout selection. Copying only the mod folder leaves image paste without its helper. If you found the mod through Herdr Gallery, use the same steps.

### Attach it to Herdr T3

```sh
python3 install.py --attach-t3
```

Herdr gives each pane one header slot. T3 uses it for the bar at the top of each pane. **Attaching moves that slot to Rich Input, so T3's top pane header goes away.** That header holds the program icon, the agent name, the folder, the sub-agents button, and the split, zoom and close buttons. The rest of the layout and your shortcuts stay as they are. The input appears in panes that report an agent status. If another layout is active, select **herdr-t3** in Herdr's layout picker.

Each Herdr T3 update rebuilds its layout and drops the attachment. Run `python3 install.py --attach-t3` again after you update T3.

### Update, detach and uninstall

```sh
git pull && python3 install.py --update # update the mod; layouts are untouched
python3 install.py --detach-t3          # bring back T3's top pane header
python3 install.py --uninstall          # detach, then remove the mod and its draft images
```

Every layout change first saves the previous `herdr-t3.json` under `~/.config/herdr-app/backups/herdr-rich-input-t3-*/`. Uninstalling keeps those backups.

### Language and options

Rich Input supports English and Simplified Chinese. By default, installation follows the primary macOS language and falls back to English.

- To switch an existing installation, run `python3 install.py --update --language en` or `--language zh`.
- To follow macOS again, use `--language auto`.
- Updates keep your chosen language unless you pass a new one.

To work on a separate configuration directory, pass `--app-home /path/to/test-config`. For a customized layout, the [pane header example](examples/t3-pane-header.json) shows the manual integration.

Herdr's shipped layout uses its only pane header slot for the top status and controls. A standalone integration for it needs a way to keep those controls alongside the composer, so this release supports T3 only.

## Use

- Enter sends, Shift+Enter inserts a newline. Command+Enter also sends.
- In a Claude Code composer, **Option+Shift+Enter** opens a child Claude session in a split on the right, on the same machine and in the same folder. Start with an empty draft to open it without a prompt, or type a first prompt before pressing the shortcut. A first prompt must be text only. Herdr uses the machine's Claude Code launcher.
- In Claude Code panes, an empty editor shows three shortcuts on the right. **/btw** prefills the command and a space. **/resume** and **/compact** send only that command.
- Type `/` or a command prefix to browse 113 built-in commands and bundled skills from Claude Code 2.1.332. Scroll or use **↑/↓** to browse. **Tab**, **Enter**, or a click fills the selected command while the list is open. Press **Enter** again to send, or **Esc** to close the list.
- When the draft has text or attachments, click **×** on the right to clear the text. Double-click it to remove attachments too.
- Click **+** to choose files. Paste a PNG or TIFF screenshot to add an image chip. Click it to preview, or use its **×** to remove it.
- File chips keep the extension visible. You can browse multiple screenshots with the arrow keys or the preview controls.
- **Local files and uploads:**
  - Local regular files are referenced in place.
  - Herdr Core stages screenshots and attachments for remote agents.
  - Uploads accept regular files up to 100 MiB each, including archives and video.
  - Files over 8 MiB are sent in chunks and checksum-verified before the prompt is submitted. Receiving them requires Python 3.9 or later on the remote machine.
- The input starts as one row and expands up over its own pane.
- Draft text stays in memory while the mod runs and is never written to disk. Removing a screenshot, or sending it successfully, removes its local draft copies.

The mod reads clipboard images only when you paste into the input, and reads only the files you select. It sends through your existing Herdr connection when you submit, and has no separate online service. Attachment paths, including local file paths, are included in the prompt so the receiving agent can read them.

## License

Apache-2.0. See [third-party notices](THIRD_PARTY_NOTICES.md).
