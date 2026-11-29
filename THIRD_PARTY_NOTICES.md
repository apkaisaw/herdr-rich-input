# Third-party notices

Herdr Rich Input is licensed under Apache-2.0 (see [LICENSE](LICENSE)). It includes or adapts the following work.

- **[Herdr T3](https://github.com/JinJieBeWater/herdr-t3)** by JinJieBeWater, Apache-2.0 ([license](licenses/LICENSE-herdr-t3)).
  - `mods/herdr-rich-input/pierre-icons-data.js` is T3's `shared/pierre-icons-data.js`. Only its header comment differs.
  - `mods/herdr-rich-input/pierre-icons.js` and the attachment-chip renderer in `main.js` are adapted from T3's file-tree renderer.
  - The icons in `mods/herdr-rich-input/icons/` come from T3. The Word, PDF, slide, spreadsheet and EPUB SVGs were modified to restore their strokes.
  - `install.py --attach-t3` edits your installed T3 layout. This repository does not ship T3's layout. It ships only a pane-header definition ([example](examples/t3-pane-header.json)).
- **[T3 Code](https://github.com/pingdotgg/t3code)** by T3 Tools Inc., MIT ([license](licenses/LICENSE-t3code)). T3 Code is a different project from Herdr T3. Some file-icon shapes come from it, through Herdr T3.
- **[@pierre/trees](https://github.com/pierrecomputer/trees)** by Pierre Computer Company, Apache-2.0 ([license](licenses/LICENSE-pierre), [notice](licenses/NOTICE)). Some file-icon shapes come from it, through Herdr T3.
- **[Lucide](https://lucide.dev)**, ISC ([license](licenses/LICENSE-lucide)). This covers the loading icon.
