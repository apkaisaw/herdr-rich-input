#!/usr/bin/env python3
"""Install Herdr Rich Input alongside an existing Herdr T3 layout."""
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
SOURCE_LAYOUT = "herdr-t3"
LAYOUT = "herdr-t3-rich-input"


def objects(node):
    if isinstance(node, dict):
        yield node
        for value in node.values():
            yield from objects(value)
    elif isinstance(node, list):
        for value in node:
            yield from objects(value)


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, value):
    with tempfile.NamedTemporaryFile("w", dir=path.parent, encoding="utf-8", delete=False) as output:
        temporary = Path(output.name)
        try:
            output.write(json.dumps(value, ensure_ascii=False, indent=2) + "\n")
            output.close()
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


def install(home, update):
    if sys.platform != "darwin":
        raise ValueError("This installer currently supports macOS.")
    layouts = home / "layouts"
    source = layouts / f"{SOURCE_LAYOUT}.json"
    target = layouts / f"{LAYOUT}.json"
    target_mod = home / "mods" / MOD
    if not source.is_file():
        raise ValueError("Install the Herdr T3 layout first.")
    if target.exists() or target_mod.exists():
        managed = target.is_file() and target_mod.is_dir() and any(
            node.get("mod") == MOD for node in objects(load(target))
        )
        if not update or not managed:
            raise ValueError(f"{LAYOUT} or {MOD} already exists. Use --update for an existing Rich Input installation.")

    original = load(source)
    frames = [
        content["pane"] for node in objects(original)
        if isinstance((content := node.get("content")), dict)
        and (content.get("pane") or {}).get("header", {}).get("content", {}).get("mod") == "t3-pane"
    ]
    if len(frames) != 1:
        raise ValueError("Expected exactly one T3 pane header. Use the integration example for a customized layout.")
    frames[0]["header"] = load(ROOT / "examples" / "t3-pane-header.json")
    original.pop("preview", None)
    app_version = subprocess.check_output(["herdr-app", "--version"], text=True).strip().split()[-1]
    original["cloned_from"] = {"name": SOURCE_LAYOUT, "version": app_version}

    with tempfile.TemporaryDirectory(prefix="herdr-rich-input-") as temp:
        staged = Path(temp) / MOD
        shutil.copytree(ROOT / "mods" / MOD, staged, ignore=shutil.ignore_patterns(
            "clipboard-image", "__pycache__", ".DS_Store",
        ))
        subprocess.run(["xcrun", "swiftc", str(staged / "clipboard-image.swift"),
                        "-o", str(staged / "clipboard-image")], check=True)
        subprocess.run(["herdr-app", "check", str(staged)], check=True)
        shutil.copytree(staged, target_mod, dirs_exist_ok=update)

    if not target.exists():
        write_json(target, original)
    keys_path = home / "keys.json"
    if keys_path.is_file():
        existing = keys_path.read_bytes()
        keys = json.loads(existing)
        source_keys, target_keys = f"layout:{SOURCE_LAYOUT}", f"layout:{LAYOUT}"
        if source_keys in keys and target_keys not in keys:
            if keys_path.read_bytes() == existing:
                keys[target_keys] = keys[source_keys]
                write_json(keys_path, keys)
            else:
                print("Keys changed during installation. Rerun --update to copy the T3 layout shortcuts.",
                      file=sys.stderr)
    print(f"Installed {LAYOUT}. Select it in Herdr when ready.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app-home", type=Path, default=Path(os.environ.get(
        "HERDR_APP_HOME",
        Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "herdr-app",
    )))
    parser.add_argument("--update", action="store_true", help="Refresh the mod files of an existing Rich Input installation.")
    args = parser.parse_args()
    try:
        install(args.app_home.expanduser(), args.update)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Installation failed: {error}\n")


if __name__ == "__main__":
    main()
