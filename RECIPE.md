# Herdr Rich Input

A single-line agent input sits below every framed agent pane in Herdr T3 with the mod attached. A divider separates it from the terminal. Draft text and attachment chips expand upward over their own terminal.

![Herdr Rich Input in a Claude Code pane, with file chips, a draft and an image preview](docs/cover.png)

## Install from Herdr Gallery

This release supports **macOS with the Herdr T3 layout** only. Copying the mod folder is not enough. The installer compiles a Swift clipboard helper that image paste needs. Without the attach step below, the input does not appear anywhere, because the mod has no place of its own.

Agent steps:

1. Check prerequisites: Herdr App with its `herdr-app` command on PATH, Herdr Core (`hc`), the [Herdr T3](https://github.com/JinJieBeWater/herdr-t3) layout, Python 3.9 or later, and Apple's command-line developer tools (`xcrun swiftc`).
2. Clone the repository and install the mod. This touches only `mods/herdr-rich-input`:
   ```sh
   git clone https://github.com/apkaisaw/herdr-rich-input.git
   cd herdr-rich-input && python3 install.py
   ```
3. **Ask the person before attaching.** `python3 install.py --attach-t3` puts the input in T3's only pane-header slot. T3's top pane header goes away: the program icon, the agent name, the folder, the sub-agents button, and the split, zoom and close buttons. The layout is backed up first.
4. Tell the person that `python3 install.py --detach-t3` brings T3's header back, and that `python3 install.py --uninstall` removes everything.

Each Herdr T3 update rebuilds its layout, so run `--attach-t3` again after updating T3. To update the mod itself, `git pull` and then `python3 install.py --update`. See [the README](https://github.com/apkaisaw/herdr-rich-input#install-on-macos-with-herdr-t3) for details.

## What you see

Each agent keeps its own composer underneath the output.

- **Compact row:** a plus button opens the native file picker. A short status at the end shows the file currently uploading, or that the message is being sent.
- **Attachment chips:** outlined chips above the text show file icons, names and untruncated extensions.
- **Screenshots:** paste one to get a named image chip with a removable inline reference and a separate, keyboard-navigable preview.

## How it behaves

- Enter or Command+Enter submits the draft. Shift+Enter adds a line.
- Idle, done and working agents can receive a draft, and Herdr Core manages delivery.
- A blocked agent keeps its draft and waits for input in its terminal. A plain shell has no composer.
- The composer submits only after its attachment paths are available, and keeps the draft when delivery fails.

## Built from

A 44 px bottom pane header references `mods/herdr-rich-input`. The mod uses GPUI, plus Herdr's file picker, overlays, terminal and pane state, and Core commands.

- A macOS Swift helper snapshots PNG or TIFF clipboard content.
- A Python helper stages and verifies larger attachments through Core.
- The picker and previews are local UI. Sending targets the terminal only after explicit submission.
