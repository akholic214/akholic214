# Paul Arcade 2.0: Mega Edition

A home-made arcade for the **Arduino UNO R4 WiFi**, built only from parts in the Elegoo starter kit. It needs no soldering and no extra parts.

## What's in it

**Three games**
- **Stop the Needle**: the servo needle sweeps across a paper dial. The screen gives you a number, and you hit A to stop the needle on it. It gets faster every round.
- **Snake**: steer with the joystick on the 8x8 matrix. On Hard, the walls kill you.
- **Safe Cracker**: the knob is a safe dial. Turn it slowly and listen for a different click on the right number. Three wrong tries and the alarm goes off. The servo is the bolt.

**Arcade features**
- A menu you scroll with the joystick or the knob
- Pause, with A to carry on and B to quit
- High scores saved even when it's unplugged, with 3-letter initials
- Hall of Fame showing the top 3 for each game
- Settings: sound, matrix brightness, difficulty (Easy, Normal, Hard)
- Controller test and servo setup screens
- Demo mode after 30 seconds idle, with rain on the 8x8, a scrolling title and a light chaser

**Four screens working together**
- LCD: menus, scores, messages
- 8x8 matrix: the game screen
- The R4's own LED grid: the score
- LED bar: speed, needle position, how close you are, lives

## Controls

| Control | What it does |
|---|---|
| Joystick | Move, scroll menus |
| A | Select, stop the needle, try a safe number |
| Joystick click | Same as A |
| B | Back, or quit from pause |
| START | Pause |
| Knob | Scroll menus, turn the safe dial, pick letters |

## Uploading it

1. Install **Arduino IDE 2** if you haven't already.
2. In **Tools > Board > Boards Manager**, install **Arduino UNO R4 Boards**.
3. Open `PaulArcade/PaulArcade.ino`. All the other files open as tabs.
4. Choose **Tools > Board > Arduino UNO R4 Boards > Arduino UNO R4 WiFi**, and pick the board's port.
5. Click **Upload**.

The two libraries it uses, LiquidCrystal and Servo, come with the IDE. If it complains that one is missing or out of date, install or update it in **Tools > Manage Libraries**.

## Wiring

Open `wiring-guide.html` in a browser for the visual, step-by-step version with a drawing for every step and a checklist. [WIRING.md](WIRING.md) has the same connections as text, plus a first power-on checklist and fixes for anything that looks backwards.

## Printable dial

`needle-dial.svg` is the dial for Stop the Needle. Print it at 100% size.

## Changing things

- **`Config.h`**: pins, plus true/false switches for anything backwards (joystick, matrix, LEDs, servo, knob).
- **Adding a game**: copy one of the `Game*.cpp` files, give it a new name, add a `make...Game()` line in `Game.h`, and add it to the list at the top of `App.cpp`. The arcade then handles its menu entry, pause, game over, high scores and initials for you.

## How the code is organised

| File | Job |
|---|---|
| `PaulArcade.ino` | Starts everything |
| `App.cpp` | Menu, pause, game over, initials, Hall of Fame, settings, test screens, demo mode |
| `Game.h` | What every game has to provide |
| `GameNeedle.cpp`, `GameSnake.cpp`, `GameSafe.cpp` | The games |
| `Display.cpp` | LCD, 8x8 matrix, LED bar, R4 grid, servo |
| `Controls.cpp` | Joystick, button ladder, knob |
| `Sound.cpp` | Sound effects and tunes |
| `Save.cpp` | High scores and settings memory |
| `Font.cpp`, `Icons.h` | Tiny letters and pictures for the LED screens |
| `Config.h` | Everything you might want to change |
