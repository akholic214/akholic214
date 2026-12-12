# Mac Organiser

One click and your Downloads and Desktop get sorted into folders: Images, PDFs, Documents, Spreadsheets, Presentations, Videos, Audio, Archives, Installers, Code, Engineering, Screenshots and Other.

Nothing to install. It only uses Python 3, which macOS offers to install the first time you run `python3` (or run `xcode-select --install`).

## Use it

1. Download this folder to your Mac (for example into Documents).
2. Double-click `Organise.command`. If macOS blocks it, right-click it and choose Open.
3. Allow access to Downloads and Desktop when macOS asks.

Want a real app icon for the Dock with no Terminal window? Run this once in Terminal:

```
cd path/to/mac-organiser
zsh make_app.sh
```

Then drag `Organiser.app` into your Dock.

## Handy commands

```
python3 organiser.py --dry-run     # preview, moves nothing
python3 organiser.py --undo        # put everything back from the last run
python3 organiser.py ~/Documents   # sort a different folder
```

## Safety

- Never overwrites. Duplicates become `file (1).pdf`.
- Leaves existing folders, hidden files and unfinished downloads alone.
- Every run is logged in `~/.organiser_logs` so it can be undone.

## Change the rules

Edit `config.json`. Add an extension to a category, add a new category, or change which folders get sorted.

## Ideas for next time

- Sort by date as well (for example `PDFs/2026-12`)
- Uni mode: send files to module folders by keywords in the filename
- Auto run on a schedule with launchd
- Find and remove duplicate files
- Menu bar app with a small window (rumps or SwiftUI)
