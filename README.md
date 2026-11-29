# Herdr Rich Input

[简体中文](README.zh-CN.md)

A multiline input for Herdr T3 agent panes, with editable drafts, screenshot previews, and file attachments for local and remote sessions.

![A multiline draft with a trace archive, a Word document, and two screenshot attachments in Herdr T3](preview.png)

## Why I built it

I liked [Warp's Rich Input](https://docs.warp.dev/agents/cli-agents/overview/) and wanted a similar editing experience in the Herdr T3 layout I use every day. Two parts of my workflow shaped the mod.

- **Sending files to a remote Claude Code session.** When I work remotely, Claude Code runs on a server. A screenshot on my Mac used to need a separate transfer before Claude Code could read it. Now I can paste a screenshot or pick a file in the pane, check it, and send it with my prompt. Rich Input transfers the attachment over the existing Herdr connection and includes a path the remote agent can read.
- **Reviewing long voice drafts.** I dictate prompts with tools like [Typeless](https://www.typeless.com/help/quickstart/dictate). When Claude Code collapses a long pasted input into a compact placeholder, it is hard to catch recognition errors. Rich Input keeps the draft visible and editable across multiple lines, so I can fix names, wording, and line breaks before pressing Enter.

## Preview images before sending

Paste a screenshot and click its attachment chip to see it at a larger size. Use the arrow keys or the on-screen arrows to move between images. The screenshots here show a simulated session with sample files.

![Image preview in Herdr Rich Input showing the first of two attached screenshots](docs/image-preview.png)

## Install on macOS with Herdr T3

Install [Herdr App](https://herdr.dev/), Herdr Core (`hc`), [Herdr T3](https://github.com/JinJieBeWater/herdr-t3), Python 3.9 or later, and the Apple Command Line Tools (`xcrun swiftc`). Initial validation used Herdr App 0.1.18 and Herdr Core 0.1.22.

Clone this repository and run the installer from the repository root. If you found the mod through Herdr Gallery, use the same installer. It compiles the Swift clipboard helper and checks the mod before copying it into your Herdr configuration. Copying only the mod directory leaves image paste without its helper.

```sh
python3 install.py          # first install
python3 install.py --update # subsequent mod updates
```

Both commands touch only the mod. They work before T3 is installed and leave layout files, shortcuts and the current layout selection alone.

Rich Input supports English and Simplified Chinese. By default, installation follows the primary macOS language and falls back to English. To switch an existing installation, use `python3 install.py --update --language en` or `--language zh`. Use `--language auto` to follow macOS again. Updates keep your chosen language unless you pass a new one.

To use Rich Input with the installed **herdr-t3** layout, run `python3 install.py --attach-t3` once. This backs up the layout and puts Rich Input in its only pane-header slot, at the bottom of each agent pane. T3's former top pane header and its controls give up that slot. All other layout blocks and shortcuts are preserved. If a T3 update replaces the attachment, rerun `--attach-t3`. To restore the top pane header, restore the backup path printed by the command.

Select **herdr-t3** in Herdr's layout picker if you are using a different layout. The input appears in panes that report an agent status.

Use `--app-home /path/to/test-config` for a separate configuration directory. For a customized layout, the [pane header example](examples/t3-pane-header.json) shows the manual integration.

The shipped Herdr layout uses its only pane header slot for the top status and controls. This initial version supports T3. A standalone integration for the shipped layout needs a way to retain its top controls alongside the composer.

## Use

- Enter sends, Shift+Enter inserts a newline. Command+Enter also sends.
- Click **+** to choose files. Paste a PNG or TIFF screenshot to add an image chip. Click it to preview, or use its **×** to remove it.
- File chips keep the extension visible. Multiple screenshots can be browsed with the arrow keys or the preview controls.
- Local regular files are referenced in place. Screenshots and remote attachments are staged by Herdr Core. Uploads support regular files up to 100 MiB each, including archives and video. Larger uploads are chunked and checksum-verified before the prompt is submitted. Large files sent to remote Core require Python 3.9 or later there.
- The input starts as one row and expands up over its own pane. Drafts stay in memory while the mod runs. Removing a screenshot or sending it successfully removes its local draft copies.

The mod reads clipboard images only when pasted into the input, reads files you select, and sends through your existing Herdr connection when you submit. It has no separate online service. Attachment paths are included in the prompt so the receiving agent can read them.

Apache-2.0. See [third-party notices](THIRD_PARTY_NOTICES.md).
