#!/bin/zsh
# Double-click to open the Organiser control panel in your browser.
cd "$(dirname "$0")"
nohup python3 app.py > /dev/null 2>&1 &
echo "Organiser is opening in your browser. You can close this window."
