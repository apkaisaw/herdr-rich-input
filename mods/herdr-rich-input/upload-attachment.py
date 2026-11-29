"""Transfer a file to a Herdr terminal without changing the installed Core."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile
from uuid import uuid4

MIB = 1024 * 1024
MAX_BYTES = 100 * MIB
PUT_BYTES = 8 * MIB
HC = shutil.which("hc") or str(Path.home() / ".local/bin/hc")


class AttachmentTooLarge(ValueError):
    pass


# Use the directory allocated by hc put so the result follows the terminal's
# normal attachment lifetime. Publish only the complete, verified file.
ASSEMBLE = """
import hashlib, json, os, shutil, sys, tempfile
from pathlib import Path

name, expected, *paths = sys.argv[1:]
parts = [Path(path) for path in paths]
folder = parts[0].parent
if any(part.parent != folder for part in parts) or Path(name).name != name:
    raise ValueError("Unexpected attachment path")
fd, temp_name = tempfile.mkstemp(prefix=".t3-attachment-", dir=folder)
temp = Path(temp_name)
try:
    with os.fdopen(fd, "wb") as output:
        for part in parts:
            with part.open("rb") as source:
                shutil.copyfileobj(source, output)
    with temp.open("rb") as stream:
        digest = hashlib.sha256()
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    if digest.hexdigest() != expected:
        raise ValueError("Attachment checksum does not match")
    suffix = "".join(Path(name).suffixes)
    stem = name.removesuffix(suffix) if suffix else name
    for index in range(1, 10001):
        final = folder / (name if index == 1 else f"{stem}-{index}{suffix}")
        try:
            os.link(temp, final)
            break
        except FileExistsError:
            continue
    else:
        raise FileExistsError("No available attachment filename")
    print(json.dumps({"path": str(final)}))
finally:
    temp.unlink(missing_ok=True)
"""

CLEANUP = """
import sys
from pathlib import Path
for path in sys.argv[1:]:
    Path(path).unlink(missing_ok=True)
"""


def run(argv, timeout=90):
    result = subprocess.run(argv, capture_output=True, text=True, timeout=timeout)
    if result.returncode:
        error = result.stderr.strip() or result.stdout.strip()
        raise RuntimeError(error.splitlines()[-1] if error else "Herdr transfer failed")
    return result.stdout


def put(address, path):
    destination = json.loads(run([HC, "put", "--json", "--", address, str(path)]))["path"]
    if not Path(destination).is_absolute():
        raise RuntimeError("Herdr did not return an absolute attachment path")
    return destination


def on_destination(address, script, *args):
    if "/" in address:
        machine = address.rsplit("/", 1)[0]
        return run([HC, "exec", "--on", machine, "--timeout", "80", "--", "python3", "-c", script, *args])
    return run([sys.executable, "-c", script, *args])


def upload(address, path):
    with path.open("rb") as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode):
            raise ValueError("Select a regular file")
        if info.st_size > MAX_BYTES:
            raise AttachmentTooLarge("Single-file limit is 100 MiB")
        if info.st_size <= PUT_BYTES:
            return put(address, path)

        parts = []
        digest = hashlib.sha256()
        try:
            with tempfile.TemporaryDirectory(prefix="t3-attachment-") as tmp:
                chunk = Path(tmp) / f"t3-part-{uuid4().hex}"
                remaining = info.st_size
                while remaining:
                    data = stream.read(min(PUT_BYTES, remaining))
                    if not data:
                        raise ValueError("Attachment changed during transfer")
                    remaining -= len(data)
                    digest.update(data)
                    chunk.write_bytes(data)
                    parts.append(put(address, chunk))
                after = os.fstat(stream.fileno())
                if after.st_size != info.st_size or after.st_mtime_ns != info.st_mtime_ns:
                    raise ValueError("Attachment changed during transfer")
            name = path.name
            output = on_destination(address, ASSEMBLE, name, digest.hexdigest(), *parts)
            return json.loads(output)["path"]
        finally:
            if parts:
                try:
                    on_destination(address, CLEANUP, *parts)
                except (OSError, RuntimeError, subprocess.TimeoutExpired):
                    pass


if __name__ == "__main__":
    try:
        print(json.dumps({"path": upload(sys.argv[1], Path(sys.argv[2]))}))
    except AttachmentTooLarge as error:
        print(str(error), file=sys.stderr)
        sys.exit(3)
    except (OSError, RuntimeError, ValueError, subprocess.TimeoutExpired) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
