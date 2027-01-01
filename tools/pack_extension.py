#!/usr/bin/env python3
"""Pack extension/ for the Chrome Web Store, as dist/cfast-extension.zip.

"key" is left out: it only gives unpacked copies the store's ID, and the store
refuses it on a first upload.
"""

import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "extension"
TARGET = ROOT / "dist/cfast-extension.zip"


def main():
    manifest = json.loads((SOURCE / "manifest.json").read_text())
    del manifest["key"]
    TARGET.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(TARGET, "w", zipfile.ZIP_DEFLATED) as pack:
        pack.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
        for path in sorted(SOURCE.rglob("*")):
            if path.is_file() and path.name != "manifest.json":
                pack.write(path, path.relative_to(SOURCE))
    print(f"packed version {manifest['version']}: {TARGET}")


if __name__ == "__main__":
    main()
