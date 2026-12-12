#!/bin/zsh
# Builds two real Mac apps you can keep in the Dock or Applications:
#   Organiser.app   opens the control panel
#   Quick Sort.app  tidies straight away, no window
# Run once:  zsh make_app.sh
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$DIR/Organiser.app" "$DIR/Quick Sort.app"
osacompile -o "$DIR/Organiser.app" -e "do shell script \"cd '$DIR' && /usr/bin/python3 app.py > /dev/null 2>&1 &\""
osacompile -o "$DIR/Quick Sort.app" -e "do shell script \"cd '$DIR' && /usr/bin/python3 organiser.py > /dev/null 2>&1\""
echo "Built Organiser.app and Quick Sort.app in $DIR"
echo "Drag them to your Dock. Keep them in this folder, or rerun this script if you move the folder."
