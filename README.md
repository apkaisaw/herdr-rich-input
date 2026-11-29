# Herdr Rich Input

A compact composer for agent panes in Herdr App. It adds per-session drafts, screenshot previews, and file attachments to Herdr T3.

![Herdr Rich Input demo](preview.png)

## Install on macOS with Herdr T3

Install [Herdr App](https://herdr.dev/), Herdr Core (`hc`), [Herdr T3](https://github.com/JinJieBeWater/herdr-t3), Python 3.9 or later, and the Apple Command Line Tools (`xcrun swiftc`). Initial validation used Herdr App 0.1.18 and Herdr Core 0.1.22.

Clone this repository and run the installer from the repository root. If you found the mod through Herdr Gallery, use the same installer. It compiles the Swift clipboard helper and checks the mod before copying it into your Herdr configuration. Copying only the mod directory leaves image paste without its helper.

```sh
python3 install.py          # first install
python3 install.py --update # subsequent mod updates
```

Both commands touch only the mod. They work before T3 is installed and leave layout files, shortcuts and the current layout selection alone.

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
