#!/bin/zsh
# Organiser one step installer for macOS.
# Paste this into Terminal:
#   curl -fsSL https://raw.githubusercontent.com/akholic214/akholic214/refs/heads/claude/adoring-curie-nc5eq7/mac-organiser/install.sh | zsh
# Run it again any time to update. Your rules and history are kept.
set -e

BRANCH="claude/adoring-curie-nc5eq7"
ZIP_URL="https://codeload.github.com/akholic214/akholic214/zip/refs/heads/$BRANCH"
DEST="$HOME/Library/Application Support/Organiser"
APPS="$HOME/Applications"

say() { print -P "%F{blue}==>%f $1"; }

if [[ "$(uname)" != "Darwin" ]]; then
  echo "This installer is for macOS only."; exit 1
fi

# 1. Python comes with Apple's free developer tools
if ! xcode-select -p >/dev/null 2>&1; then
  say "macOS needs its free developer tools first (this is what gives you Python)."
  say "A window will pop up: click Install. When it's finished, paste the same command again."
  xcode-select --install || true
  exit 1
fi

# 2. Download the latest version
say "Downloading Organiser..."
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -fsSL "$ZIP_URL" -o "$TMP/organiser.zip"
unzip -q "$TMP/organiser.zip" -d "$TMP"
SRC="$(find "$TMP" -maxdepth 2 -type d -name mac-organiser | head -1)"
[[ -d "$SRC" ]] || { echo "Download looked wrong, please try again."; exit 1; }

# 3. Install the files
say "Installing to $DEST"
mkdir -p "$DEST"
rsync -a --delete --exclude "__pycache__" "$SRC/" "$DEST/"
chmod +x "$DEST"/*.command "$DEST"/*.sh "$DEST"/*.py

# 4. Build the two apps
say "Building Organiser.app and Quick Sort.app in $APPS"
mkdir -p "$APPS"
rm -rf "$APPS/Organiser.app" "$APPS/Quick Sort.app"
osacompile -o "$APPS/Organiser.app" -e "do shell script \"cd '$DEST' && /usr/bin/python3 app.py > /dev/null 2>&1 &\""
osacompile -o "$APPS/Quick Sort.app" -e "do shell script \"cd '$DEST' && /usr/bin/python3 organiser.py > /dev/null 2>&1\""

# 5. Put them in the Dock (only if they're not there already)
DOCK_CHANGED=0
add_to_dock() {
  local app="$1" pattern="$2"
  if ! defaults read com.apple.dock persistent-apps 2>/dev/null | grep -qE "$pattern"; then
    defaults write com.apple.dock persistent-apps -array-add \
      "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>$app</string><key>_CFURLStringType</key><integer>0</integer></dict></dict></dict>"
    DOCK_CHANGED=1
  fi
}
add_to_dock "$APPS/Organiser.app" "Organiser\.app"
add_to_dock "$APPS/Quick Sort.app" "Quick( |%20)Sort\.app"
[[ $DOCK_CHANGED == 1 ]] && killall Dock

# 6. Open it
say "All set! Opening Organiser..."
open "$APPS/Organiser.app"
echo ""
echo "  Organiser.app   opens the control panel (it's in your Dock)"
echo "  Quick Sort.app  tidies straight away with your rules"
echo ""
echo "  If macOS asks to let Organiser use Downloads or Desktop, click Allow."
