# Herdr Rich Input

A compact composer for agent panes in Herdr App. It adds per-session drafts, screenshot previews, and file attachments to a separate copy of the Herdr T3 layout.

![Herdr Rich Input demo](preview.png)

## Install on macOS

Install [Herdr App](https://herdr.dev/), Herdr Core (`hc`), [Herdr T3](https://github.com/JinJieBeWater/herdr-t3), Python 3.9 or later, and the Apple Command Line Tools (`xcrun swiftc`). Initial validation used Herdr App 0.1.18 and Herdr Core 0.1.22.

Clone this repository and run `python3 install.py`. The installer checks the mod and creates a separate **herdr-t3-rich-input** layout. It copies the T3 layout-scoped shortcuts if a Rich Input section does not exist. It leaves your current layout selected. Open Herdr's layout picker and select **herdr-t3-rich-input** when ready.

For development, run `python3 install.py --update` to refresh the installed mod from this checkout. Use `--app-home /path/to/test-config` for a separate configuration directory. The [pane header example](examples/t3-pane-header.json) shows the layout integration.

The shipped Herdr layout uses its only pane header slot for the top status and controls. This initial version supports T3. A standalone integration for the shipped layout needs a way to retain its top controls alongside the composer.

## Use

- Enter sends, Shift+Enter inserts a newline. Command+Enter also sends.
- Click **+** to choose files. Paste a PNG or TIFF screenshot to add an image chip. Click it to preview, or use its **×** to remove it.
- File chips keep the extension visible. Multiple screenshots can be browsed with the arrow keys or the preview controls.
- Local regular files are referenced in place. Screenshots and remote attachments are staged by Herdr Core. Uploads support regular files up to 100 MiB each, including archives and video. Larger uploads are chunked and checksum-verified before the prompt is submitted. Large files sent to remote Core require Python 3.9 or later there.
- The input starts as one row and expands up over its own pane. Drafts stay in memory while the mod runs. Removing a screenshot or sending it successfully removes its local draft copies.

The mod reads clipboard images only when pasted into the input, reads files you select, and sends through your existing Herdr connection when you submit. It has no separate online service. Attachment paths are included in the prompt so the receiving agent can read them.

Apache-2.0. See [third-party notices](THIRD_PARTY_NOTICES.md).
