#!/bin/zsh
# Double-click this in Finder to sort your folders.
cd "$(dirname "$0")"
python3 organiser.py "$@"
echo ""
echo "Done. You can close this window."
