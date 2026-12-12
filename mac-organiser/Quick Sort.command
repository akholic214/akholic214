#!/bin/zsh
# Double-click to tidy your folders straight away using your saved rules.
cd "$(dirname "$0")"
python3 organiser.py "$@"
echo ""
echo "Done. You can close this window. Open Organiser to change rules or undo."
