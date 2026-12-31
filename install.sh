#!/bin/sh
# Install cfast without modifying shell startup files or system packages.
# Nothing is downloaded: cfast uses only the Python standard library.
set -eu

repo=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
if [ "$(uname -s)" != Linux ]; then
    echo 'cfast currently requires Linux (including Linux in WSL).' >&2
    exit 1
fi
for dependency in python3 g++ prlimit time; do
    if ! command -v "$dependency" >/dev/null 2>&1; then
        echo "Missing $dependency. On Ubuntu/Debian: sudo apt install python3 g++ time util-linux" >&2
        exit 1
    fi
done
if ! time --version 2>&1 | command grep -q GNU; then
    echo 'GNU time is required. On Ubuntu/Debian: sudo apt install time' >&2
    exit 1
fi

mkdir -p "$HOME/.cf/tests" "$HOME/.local/bin"
chmod +x "$repo/bin/cfast" "$repo/bin/cfast-bridge"
destination="$HOME/.local/bin/cfast"
if [ -e "$destination" ] && [ ! -L "$destination" ]; then
    echo "Refusing to replace a non-symlink: $destination" >&2
    exit 1
fi
ln -sfn "$repo/bin/cfast" "$destination"
echo "Installed cfast -> $repo/bin/cfast"
case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) printf '%s\n' 'Add this line to ~/.bashrc (or ~/.zshrc), then open a new terminal:' 'export PATH="$HOME/.local/bin:$PATH"' ;;
esac
echo
"$repo/bin/cfast" setup || true
