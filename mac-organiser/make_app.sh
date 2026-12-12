#!/bin/zsh
# Builds Organiser.app (one click, no Terminal window) that you can drag to the Dock.
# Run once on your Mac:  zsh make_app.sh
DIR="$(cd "$(dirname "$0")" && pwd)"
osacompile -o "$DIR/Organiser.app" -e "do shell script \"cd '$DIR' && /usr/bin/python3 organiser.py\""
echo "Built $DIR/Organiser.app, drag it to your Dock."
