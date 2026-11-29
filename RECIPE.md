# Herdr Rich Input

A single-line agent input sits below every framed agent pane in Herdr T3 with the mod attached. A divider separates it from the terminal. Draft text and attachment chips expand upward over their own terminal.

![Herdr Rich Input](preview.png)

## What you see

Each agent keeps its own composer underneath the output. In the compact row, a plus button opens the native file picker. Outlined chips above the text show file icons, names and untruncated extensions. A short status at the end of that row shows the file currently being uploaded or that the message is being sent. Paste a screenshot to get a named image chip with a removable inline reference and a separate, keyboard-navigable preview.

## How it behaves

Enter or Command+Enter submits the draft. Shift+Enter adds a line. Idle, done and working agents can receive a draft. Herdr Core manages delivery. A blocked agent keeps its draft and waits for input in its terminal. A plain shell has no composer. The composer only submits after its attachment paths are available, and retains the draft when delivery fails.

## Built from

A 44 px bottom pane header references `mods/herdr-rich-input`. The mod uses GPUI and Herdr's file picker, overlays, terminal and pane state, and Core commands. A macOS Swift helper snapshots PNG or TIFF clipboard content. A Python helper stages and verifies larger attachments using Core. The picker and previews are local UI, and sending targets the terminal only after explicit submission. See [the installation steps](README.md#install-on-macos).
