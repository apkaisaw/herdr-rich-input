#!/usr/bin/env python3
"""Install, update or remove Herdr Rich Input, and attach it to or detach it from a local Herdr T3 layout."""
import argparse
import copy
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
MOD = "herdr-rich-input"
TITLE = "Herdr Rich Input"
T3_HEADER_MOD = "t3-pane"
# T3's own pane header, used by --detach-t3 when no backup holds one.
T3_HEADER = {"content": {"mod": T3_HEADER_MOD}, "reveal": "always", "height": 28, "position": "top"}
BACKUP_PREFIX = "herdr-rich-input-t3-"


def objects(node):
    if isinstance(node, dict):
        yield node
        for value in node.values():
            yield from objects(value)
    elif isinstance(node, list):
        for value in node:
            yield from objects(value)


def header_mod(header):
    content = header.get("content") if isinstance(header, dict) else None
    return content.get("mod") if isinstance(content, dict) else None


def pane_frames(layout):
    return [
        pane for node in objects(layout)
        if isinstance((content := node.get("content")), dict)
        and isinstance((pane := content.get("pane")), dict)
        and header_mod(pane.get("header")) in {T3_HEADER_MOD, MOD}
    ]


def splice_header(text, header, want):
    """Replace only the pane header's text, so the rest of the layout keeps its formatting."""
    decoder = json.JSONDecoder()
    for match in re.finditer(r'"header"\s*:\s*', text):
        start = match.end()
        try:
            value, end = decoder.raw_decode(text, start)
        except ValueError:
            continue
        if header_mod(value) not in {T3_HEADER_MOD, MOD}:
            continue
        line_start = text.rfind("\n", 0, match.start()) + 1
        indent = re.match(r"[ \t]*", text[line_start:]).group(0)
        replacement = json.dumps(header, indent=2, ensure_ascii=False).replace("\n", "\n" + indent)
        candidate = text[:start] + replacement + text[end:]
        if json.loads(candidate) == want:
            return candidate
    return json.dumps(want, indent=2, ensure_ascii=False) + "\n"


def write_layout(home, path, before, text):
    backup_root = home / "backups"
    backup_root.mkdir(exist_ok=True)
    backup = Path(tempfile.mkdtemp(prefix=BACKUP_PREFIX, dir=backup_root)) / path.name
    backup.write_bytes(before)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, encoding="utf-8", delete=False) as output:
        temporary = Path(output.name)
        try:
            output.write(text)
            output.close()
            os.chmod(temporary, path.stat().st_mode & 0o777)
            if path.read_bytes() != before:
                raise ValueError("The herdr-t3 layout changed while it was being edited. Run the command again.")
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)
    return backup


def t3_layout(home):
    path = home / "layouts" / "herdr-t3.json"
    if not path.is_file():
        return path, None, None
    before = path.read_bytes()
    return path, before, json.loads(before)


def t3_frame(layout):
    frames = pane_frames(layout)
    if len(frames) != 1:
        raise ValueError("Expected exactly one T3 pane header. Use the integration example for a customized layout.")
    return frames[0]


def set_header(home, path, before, layout, header):
    want = copy.deepcopy(layout)
    t3_frame(want)["header"] = header
    text = splice_header(before.decode("utf-8"), header, want)
    return write_layout(home, path, before, text)



def attach_t3(home):
    if not is_managed(home / "mods" / MOD):
        raise ValueError("Install Herdr Rich Input first: python3 install.py")
    path, before, layout = t3_layout(home)
    if layout is None:
        raise ValueError("Install the Herdr T3 layout first.")
    if header_mod(t3_frame(layout).get("header")) == MOD:
        print("Herdr Rich Input is already attached to herdr-t3.")
        return
    header = json.loads((ROOT / "examples" / "t3-pane-header.json").read_text(encoding="utf-8"))
    backup = set_header(home, path, before, layout, header)
    print(f"Attached Herdr Rich Input to herdr-t3. Previous layout: {backup}")
    print("T3's top pane header is replaced. Run `python3 install.py --detach-t3` to bring it back.")


def saved_t3_header(home):
    """T3's pane header from the newest backup that still has one."""
    backups = sorted((home / "backups").glob(f"{BACKUP_PREFIX}*/herdr-t3.json"),
                     key=lambda item: item.stat().st_mtime, reverse=True)
    for backup in backups:
        try:
            frames = pane_frames(json.loads(backup.read_bytes()))
        except (OSError, ValueError):
            continue
        if len(frames) == 1 and header_mod(frames[0].get("header")) == T3_HEADER_MOD:
            return frames[0]["header"]
    return T3_HEADER


def detach_t3(home):
    path, before, layout = t3_layout(home)
    if layout is None:
        print("The herdr-t3 layout is not installed. Nothing to detach.")
        return
    if header_mod(t3_frame(layout).get("header")) != MOD:
        print("Herdr Rich Input is not attached to herdr-t3.")
        return
    backup = set_header(home, path, before, layout, saved_t3_header(home))
    print(f"Restored T3's pane header in herdr-t3. Previous layout: {backup}")


def is_managed(target):
    manifest = target / "mod.json"
    try:
        return json.loads(manifest.read_text(encoding="utf-8")).get("title") == TITLE
    except (OSError, ValueError, AttributeError):
        return False


def require_tool(name, hint):
    if shutil.which(name) is None:
        raise ValueError(f"`{name}` was not found on PATH. {hint}")


def install_mod(home, update, preference=None):
    if sys.platform != "darwin":
        raise ValueError("This installer currently supports macOS.")
    require_tool("xcrun", "Install Apple's command-line developer tools: xcode-select --install")
    require_tool("herdr-app", "Install Herdr App and make sure its `herdr-app` command is on PATH.")
    source = ROOT / "mods" / MOD
    mods = home / "mods"
    target = mods / MOD
    if target.exists():
        if not is_managed(target):
            raise ValueError(f"{target} exists but is not Herdr Rich Input. Move it away first.")
        if not update:
            raise ValueError("Herdr Rich Input is already installed. Use `python3 install.py --update`.")

    previous = target / "language.js"
    if preference is None and previous.is_file():
        match = re.search(r'^export const preference = "(auto|en|zh)";$', previous.read_text(encoding="utf-8"), re.M)
        if match:
            preference = match[1]
    preference = preference or "auto"

    with tempfile.TemporaryDirectory(prefix="herdr-rich-input-") as temp:
        staged = Path(temp) / MOD
        shutil.copytree(source, staged, ignore=shutil.ignore_patterns(
            "clipboard-image", "__pycache__", ".DS_Store",
        ))
        helper = staged / "clipboard-image"
        subprocess.run(["xcrun", "swiftc", str(staged / "clipboard-image.swift"),
                        "-o", str(helper)], check=True)
        language = preference
        if language == "auto":
            system_language = subprocess.check_output([str(helper), "--language"], text=True).strip().lower()
            language = "zh" if system_language.split("-", 1)[0] == "zh" else "en"
        (staged / "language.js").write_text(
            f'// Generated by the installer.\nexport const preference = "{preference}";\n'
            f'export const language = "{language}";\n', encoding="utf-8",
        )
        subprocess.run(["herdr-app", "check", str(staged)], check=True)

        # Copy over the installed folder in place, so the mod never goes missing while
        # Herdr is running (a layout naming a missing mod can fall back to Herdr's own),
        # then drop files that this version no longer ships.
        shutil.copytree(staged, target, dirs_exist_ok=True)
        for path in sorted(target.rglob("*"), reverse=True):
            if (staged / path.relative_to(target)).exists():
                continue
            if path.is_dir() and not path.is_symlink():
                shutil.rmtree(path)
            else:
                path.unlink(missing_ok=True)

    print(f"{'Updated' if update else 'Installed'} {TITLE} ({language}).")
    try:
        _, _, layout = t3_layout(home)
        if layout is not None and header_mod(t3_frame(layout).get("header")) != MOD:
            print("To show it in herdr-t3, run `python3 install.py --attach-t3` (this replaces T3's top pane header).")
    except ValueError:
        pass


def uninstall(home):
    target = home / "mods" / MOD
    if target.exists() and not is_managed(target):
        raise ValueError(f"{target} is not Herdr Rich Input. Nothing was removed.")
    _, _, layout = t3_layout(home)
    if layout is not None and any(header_mod(node.get("header")) == MOD for node in objects(layout)):
        try:
            detach_t3(home)
        except ValueError as error:
            raise ValueError(f"{error} Detach Rich Input from herdr-t3 by hand, then rerun --uninstall.")
    if target.exists():
        shutil.rmtree(target)
    shutil.rmtree(home / "data" / MOD, ignore_errors=True)
    print(f"Removed {TITLE}. Layout backups in {home / 'backups'} were kept.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app-home", type=Path, default=Path(os.environ.get(
        "HERDR_APP_HOME",
        Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "herdr-app",
    )), help="Herdr App configuration directory (default: ~/.config/herdr-app).")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--update", action="store_true", help="Refresh the mod files without changing any layouts.")
    mode.add_argument("--attach-t3", action="store_true", help="Put the input in herdr-t3's pane header slot, with a layout backup.")
    mode.add_argument("--detach-t3", action="store_true", help="Give herdr-t3's pane header slot back to T3, with a layout backup.")
    mode.add_argument("--uninstall", action="store_true", help="Detach from herdr-t3 if attached, then remove the mod.")
    parser.add_argument("--language", choices=("auto", "en", "zh"), help="Choose the mod language (default: macOS preference).")
    args = parser.parse_args()
    if args.language is not None and (args.attach_t3 or args.detach_t3 or args.uninstall):
        parser.error("--language applies to installation or --update.")
    home = args.app_home.expanduser()
    try:
        if args.attach_t3:
            attach_t3(home)
        elif args.detach_t3:
            detach_t3(home)
        elif args.uninstall:
            uninstall(home)
        else:
            install_mod(home, args.update, args.language)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Failed: {error}\n")


if __name__ == "__main__":
    main()
