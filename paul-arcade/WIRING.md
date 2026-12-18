# Paul Arcade 2.0: wiring, hole by hole

The visual version of this guide is `wiring-guide.html`: open it in a browser. It has a drawing of the real breadboard for every step and a checklist to tick. This file has the same steps as text.

No soldering, no extra parts.

## How to read a hole name

**57f** means row 57, column f. The numbers and letters are printed on the breadboard.

- The 5 holes a to e in a row are joined. So are f to j. The two halves are **not** joined across the middle gap.
- The long rails along the edges are joined all the way along. Red line = +, blue line = −.
- If a red or blue line has a break halfway along, that rail is split there: bridge it with a short wire.

## Wire colours

For plain jumper wires, the colour given is a suggestion, but keep red for + and black for −.

The two ribbons have fixed colours, and the steps use them:

| Joystick ribbon | | 8x8 matrix ribbon | |
|---|---|---|---|
| GND | **orange** | VCC | **blue** |
| +5V | **yellow** | GND | **purple** |
| VRx | **green** | DIN | **grey** |
| VRy | **blue** | CS | **white** |
| SW | **purple** | CLK | **black** (not ground!) |

## 1. Which board is which

- **Console: the long breadboard.** It goes right of the Arduino with **row 60 on the left**, numbers counting down to 1 on the right, a to e on top and f to j at the bottom, just as it lies in the desk photo.
- **Controller: the short breadboard** clipped onto the long one's right end. Unclip it.
- **The Arduino stays on the yellow holder.** Pull the LCD out of the holder's small board and keep it for step 3, then take everything else off that small board.
- Spare for now: the tall breadboard and the 3 mini breadboards.

## 2. Power (console)

| Colour | From | To |
|---|---|---|
| red | Arduino 5V | top + rail, left end |
| black | Arduino GND | top − rail, left end |
| black | top − rail at row 3 | bottom − rail at row 3 |

The LCD covers the bottom rails on the left, which is why they're linked on the right.

## 3. LCD screen (console)

**Parts**
- LCD: 16 pins in **60j to 45j**, pin 1 (VSS) in 60j. The screen lies flat and hangs over the bottom edge.
- Potentiometer: legs in **59e, 58e, 57e**. (Legs too wide? Use 60e, 58e, 56e, and put its two wires in 60a and 56a.)
- 220 Ω resistor from **46e to 46f**, across the middle gap.

**Wires**

| Colour | From | To |
|---|---|---|
| red | 59a | top + rail (pot) |
| black | 57a | top − rail (pot) |
| white | 58b | 58h (pot middle leg to LCD V0) |
| black | 60f | top − rail (VSS) |
| red | 59f | top + rail (VDD) |
| orange | 57f | Arduino D7 (RS) |
| black | 56f | top − rail (RW) |
| yellow | 55f | Arduino D6 (E) |
| green | 50f | Arduino D5 |
| blue | 49f | Arduino D4 |
| purple | 48f | Arduino D3 |
| grey | 47f | Arduino D2 |
| red | 46a | top + rail (backlight) |
| black | 45f | top − rail (K) |

Rows 54 to 51 stay empty. Blank screen or solid blocks: turn the potentiometer.

## 4. LED bar and its chip (console)

**Parts**
- 74HC595 across the middle gap in **rows 40 to 33**, notch on the left (row 40 end): pins in 40e to 33e and 40f to 33f. Check it says 74HC595, not L293D.
- 8 LEDs, long leg (+) first:

| LED | Long leg | Short leg | 330 Ω resistor |
|---|---|---|---|
| 1 | 31g | 30g | 30j → bottom − rail |
| 2 | 28g | 27g | 27j → bottom − rail |
| 3 | 25g | 24g | 24j → bottom − rail |
| 4 | 22g | 21g | 21j → bottom − rail |
| 5 | 19g | 18g | 18j → bottom − rail |
| 6 | 16g | 15g | 15j → bottom − rail |
| 7 | 13g | 12g | 12j → bottom − rail |
| 8 | 10g | 9g | 9j → bottom − rail |

**Wires**

| Colour | From | To |
|---|---|---|
| red | 40a | top + rail (chip power) |
| red | 34a | top + rail (chip MR) |
| black | 37a | top − rail (chip OE) |
| black | 33i | bottom − rail near row 30 (chip GND) |
| grey | Arduino D11 | 38a: row 38 top is now the **DATA row** |
| brown | Arduino D13 | 35a: row 35 top is now the **CLOCK row** |
| yellow | Arduino D9 | 36a (chip latch) |
| green | 39b | 31f (LED 1) |
| green | 40h | 28h (LED 2) |
| green | 39h | 25h (LED 3) |
| green | 38h | 22h (LED 4) |
| green | 37h | 19h (LED 5) |
| green | 36h | 16h (LED 6) |
| green | 35h | 13h (LED 7) |
| green | 34h | 10h (LED 8) |

Only 7 LEDs? Leave out LED 8 and set `LED_COUNT` to 7 in `Config.h`.

## 5. Buzzer (console)

Use the **passive** buzzer: underneath, it shows a green circuit board.

- Buzzer + leg in **24d**, − leg in **21d** (if the legs are closer, use 22d and move its wire to 22a).

| Colour | From | To |
|---|---|---|
| green | Arduino D8 | 24a |
| black | 21a | top − rail |

## 6. 8x8 matrix (console)

Keep the ribbon on the **DIN** side, where it is now. The matrix sits above the board, facing you. If the far end of the ribbon is a socket, push a male-to-male jumper into it.

| Ribbon colour | Matrix pin | To |
|---|---|---|
| blue | VCC | top + rail |
| purple | GND | top − rail |
| grey | DIN | 38b (DATA row) |
| white | CS | Arduino D10 |
| black | CLK | 35b (CLOCK row) |

## 7. Servo (console)

Push 3 jumper wires into the servo's plug, matching its wire colours (black stands in for brown).

| Jumper | Servo socket | To |
|---|---|---|
| orange | orange | Arduino D12 |
| red | red | top + rail |
| black | brown | top − rail |

Leave the arm off until Settings > Servo setup tells you to fit it.

## 8. Knob (console)

The knob's pins are bent at 90°, so it stands upright in the board, knob facing you.

- Pins in **8e to 4e**: CLK 8e, DT 7e, SW 6e, + 5e, GND 4e. If the names run the other way on yours, move each wire to the row of the pin it's named after.

| Colour | From | To |
|---|---|---|
| white | 8a | Arduino D0 (CLK) |
| purple | 7a | Arduino D1 (DT) |
| red | 5a | top + rail |
| black | 4a | top − rail |

## 9. Controller (the short board)

Same way round as the long board: row 30 on the left.

**On this board the bottom blue rail is NOT ground. It's the BUTTONS line.** Put tape on it saying BTN.

**Parts**
- Button A across the gap: legs in 22e, 22f, 20e, 20f
- Button B: 15e, 15f, 13e, 13f
- Button START: 8e, 8f, 6e, 6f
- 2k resistor: 20j → bottom BTN rail
- 5.1k resistor: 13j → bottom BTN rail
- 10k resistor: 6j → bottom BTN rail
- The other 10k: between the two bottom rails near row 3 (one leg in each)

**Wires**

| Colour | From | To |
|---|---|---|
| black | 22a | top − rail (A) |
| black | 15a | top − rail (B) |
| black | 8a | top − rail (START) |
| red | top + rail at row 1 | bottom + rail at row 1 |
| joystick orange | GND | top − rail |
| joystick yellow | +5V | top + rail |
| joystick green | VRx | 29a |
| joystick blue | VRy | 27a |
| joystick purple | SW | bottom BTN rail |
| long red | | top + rail |
| long black | | top − rail |
| long green (X) | | 29b |
| long blue (Y) | | 27b |
| long purple (BTN) | | bottom BTN rail |

## 10. Cable to the console

The other ends of the 5 long wires:

| Long wire | To |
|---|---|
| red | console top + rail |
| black | console top − rail |
| green (X) | Arduino A0 |
| blue (Y) | Arduino A1 |
| purple (BTN) | Arduino A2 |

Tape the 5 wires together and tape them down at the console end. A3, A4 and A5 stay free for later.

## Switch on and test

1. **Don't touch the joystick** while you plug in the USB. It learns where the stick rests.
2. You hear the start-up tune and see PAUL ARCADE 2.0.
3. **Settings > Controller test**: push right and the 8x8 dot goes right. Buttons read about CLICK 0, A 170, B 345, START 512, nothing 1023. The knob's K number goes up one per click. Hold B to leave.
4. **Settings > Servo setup**: fit the arm pointing straight up at 90. Press A to check dial 0 and dial 10.
5. Print `needle-dial.svg` at 100% and poke the servo shaft through the cross.

## If something's wrong

| Problem | Fix |
|---|---|
| LCD lit but blank, or solid blocks | Turn the potentiometer |
| LCD shows gibberish | Check the rainbow: 57f orange to D7, 55f yellow to D6, then green, blue, purple, grey from 50f to 47f into D5 to D2 |
| 8x8 sideways or upside down | Change `MATRIX_ROTATION` (0 to 3) in `Config.h` |
| 8x8 mirrored | Set `MATRIX_MIRROR` to true |
| 8x8 blank | Grey (DIN) in 38b, black (CLK) in 35b, white (CS) in D10, blue on +, purple on − |
| LEDs random or all on | 40a and 34a to the + rail, 37a to the − rail |
| LED bar fills from the wrong end | Set `LEDS_REVERSE` to true |
| One LED never lights | Turn it round (long leg in the row with the green wire) or check its resistor |
| Stick backwards | `JOY_INVERT_X` / `JOY_INVERT_Y` to true; sideways instead of up: `JOY_SWAP_XY` |
| Buttons read A about 290, B about 515, START about 680 | The joystick has its own pull-up: set `BTN_LIMIT_A` 404, `BTN_LIMIT_B` 600, `BTN_LIMIT_START` 852 |
| Needle sweeps 10 to 0 | Set `SERVO_REVERSE` to true |
| Board restarts when the servo moves | Power the servo from the breadboard power module with the 9V battery, and join its GND to the console − rail |
| Knob needs 2 clicks per number | Set `ENC_STEPS_PER_CLICK` to 2 |
| Knob counts backwards | Set `ENC_REVERSE` to true |
| No sound | Settings > Sound ON, and it must be the passive buzzer |
