#!/usr/bin/env python3
"""Install Herdr Rich Input or attach it to a local Herdr T3 layout."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
MOD = "herdr-rich-input"


def objects(node):
    if isinstance(node, dict):
        yield node
        for value in node.values():
            yield from objects(value)
    elif isinstance(node, list):
        for value in node:
            yield from objects(value)


def write_layout(path, before, layout):
    backup_root = path.parent.parent / "backups"
    backup_root.mkdir(exist_ok=True)
    backup = Path(tempfile.mkdtemp(prefix="herdr-rich-input-t3-", dir=backup_root)) / path.name
    backup.write_bytes(before)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, encoding="utf-8", delete=False) as output:
        temporary = Path(output.name)
        try:
            output.write(json.dumps(layout, ensure_ascii=False, indent=2) + "\n")
            output.close()
            os.chmod(temporary, path.stat().st_mode & 0o777)
            if path.read_bytes() != before:
                raise ValueError("T3 changed during attachment. Rerun --attach-t3.")
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)
    return backup


def attach_t3(home):
    if not (home / "mods" / MOD / "mod.json").is_file():
        raise ValueError("Install Herdr Rich Input first.")
    path = home / "layouts" / "herdr-t3.json"
    if not path.is_file():
        raise ValueError("Install the Herdr T3 layout first.")
    before = path.read_bytes()
    layout = json.loads(before)
    frames = [
        pane for node in objects(layout)
        if isinstance((content := node.get("content")), dict)
        and isinstance((pane := content.get("pane")), dict)
        and (pane.get("header") or {}).get("content", {}).get("mod") in {"t3-pane", MOD}
    ]
    if len(frames) != 1:
        raise ValueError("Expected exactly one T3 pane header. Use the integration example for a customized layout.")
    frame = frames[0]
    if frame["header"]["content"]["mod"] == MOD:
        print("Herdr Rich Input is already attached to herdr-t3.")
        return
    recipe = ROOT / "examples" / "t3-pane-header.json"
    frame["header"] = json.loads(recipe.read_text(encoding="utf-8"))
    backup = write_layout(path, before, layout)
    print(f"Attached Herdr Rich Input to herdr-t3. Previous layout: {backup}")


def install_mod(home, update):
    if sys.platform != "darwin":
        raise ValueError("This installer currently supports macOS.")
    source = ROOT / "mods" / MOD
    target = home / "mods" / MOD
    if target.exists():
        manifest = target / "mod.json"
        managed = manifest.is_file() and json.loads(manifest.read_text(encoding="utf-8")) == json.loads(
            (source / "mod.json").read_text(encoding="utf-8")
        )
        if not update or not managed:
            raise ValueError(f"{MOD} already exists. Use --update for an existing Rich Input installation.")

    with tempfile.TemporaryDirectory(prefix="herdr-rich-input-") as temp:
        staged = Path(temp) / MOD
        shutil.copytree(source, staged, ignore=shutil.ignore_patterns(
            "clipboard-image", "__pycache__", ".DS_Store",
        ))
        subprocess.run(["xcrun", "swiftc", str(staged / "clipboard-image.swift"),
                        "-o", str(staged / "clipboard-image")], check=True)
        subprocess.run(["herdr-app", "check", str(staged)], check=True)
        shutil.copytree(staged, target, dirs_exist_ok=update)
    print(f"Installed {MOD}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app-home", type=Path, default=Path(os.environ.get(
        "HERDR_APP_HOME",
        Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "herdr-app",
    )))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--update", action="store_true", help="Refresh the mod files without changing any layouts.")
    mode.add_argument("--attach-t3", action="store_true", help="Attach the installed mod to herdr-t3 with a layout backup.")
    args = parser.parse_args()
    home = args.app_home.expanduser()
    try:
        if args.attach_t3:
            attach_t3(home)
        else:
            install_mod(home, args.update)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Installation failed: {error}\n")


if __name__ == "__main__":
    main()
