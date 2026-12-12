# Organiser

An all in one sorter for your Mac. Open it, see exactly what will move, and click one button. Everything is customisable and every tidy can be undone.

![Organiser control panel](screenshot.png)

Nothing to install. It only uses Python 3, which macOS offers to set up the first time it's needed (or run `xcode-select --install` in Terminal).

## Getting started

1. Download this `mac-organiser` folder and put it somewhere permanent, like your Documents folder.
2. Double-click **Open Organiser.command**. The control panel opens in your browser.
   If macOS blocks it, right-click it and choose Open. Allow access to Downloads and Desktop when asked.
3. Check the list and click **Organise now**.

### Make it a proper app (recommended)

Open Terminal in this folder and run this once:

```
zsh make_app.sh
```

This makes two apps you can drag into your Dock:

- **Organiser.app** opens the control panel
- **Quick Sort.app** tidies straight away with your saved rules, no window

## What's in the control panel

| Screen | What it does |
| --- | --- |
| Organise | Shows every file that will move and where. Untick anything you want left alone, then click Organise now. |
| Rules | **Name rules**: if a file name contains a word (like "thermo"), send it to a folder (like `~/Documents/Uni/Thermodynamics`). **File types**: rename, add or remove categories, change extensions, or send a type somewhere fixed (like Images to `~/Pictures`). **Special cases**: screenshots folder, and what happens to unknown files. |
| Folders | Choose which folders get tidied. Downloads and Desktop to start with. |
| Duplicates | Finds identical files, even with different names. You pick which copy to keep and the extras go to the Trash. |
| History and undo | Every tidy is listed. One click puts all of its files back. |
| Settings | Date folders (PDFs/2026-12), skip files changed in the last few minutes, notifications, auto run every day or every hour, ignore lists, reset to defaults. |

Changes save automatically to `~/.organiser/config.json`.

## Safety

- Never overwrites. A clash becomes `file (1).pdf`.
- Only loose files are moved. Folders inside your folders are left alone.
- Hidden files, unfinished downloads and files changed in the last 2 minutes are skipped.
- System folders are blocked.
- Duplicates go to the Trash, never straight to deletion.
- The control panel only runs on your own computer and closes itself a few minutes after you close the tab.

## Command line (optional)

```
python3 organiser.py              # tidy now
python3 organiser.py --dry-run    # preview only
python3 organiser.py --undo       # undo the last tidy
python3 organiser.py ~/Documents  # tidy a different folder
```

## If something doesn't work

- **"Can't read Downloads"**: System Settings, Privacy and Security, Files and Folders, and allow Terminal or Python.
- **Auto run doesn't move anything**: System Settings, Privacy and Security, Full Disk Access, and add Python.
- **Moved the folder and the Dock apps stopped working**: run `zsh make_app.sh` again.

## Files

- `app.py` runs the control panel
- `ui.html` is the control panel page
- `organiser.py` does the sorting, undo, duplicates and auto run
- `default_config.json` holds the starting rules
