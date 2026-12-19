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
- **LCD: the red mini board.** Keep the LCD on it, all 16 pins in one outer column, like your photo. It moves around on its own bundle of 8 wires.
- **Matrix stand: the green mini board.** The matrix stands on it.
- **The Arduino stays on the yellow holder.** Take everything off the holder's small board.
- Spare for now: the tall breadboard and the orange and white mini boards.

## 2. Power (console)

| Colour | From | To |
|---|---|---|
| red | Arduino 5V | top + rail, left end |
| black | Arduino GND | top − rail, left end |
| black | top − rail at row 3 | bottom − rail at row 3 |

The LEDs and the chip use the bottom − rail.

## 3. LCD on the red mini board

Mini boards have no numbers. **Row 1 is the end where LCD pin 1 (VSS) sits**, and the rows count along from there to 17. Column **j** is the outer column with the LCD pins. Then come i, h, g, f, the middle gap, and e, d, c, b, a on the far side.

**Parts**
- LCD: all 16 pins in **1j to 16j**, pin 1 (VSS) in 1j. The screen faces the player.
- Pot (the round 10K one) **across the middle gap**: its two side-by-side legs in **2e** and **4e**, its single leg in **3g**. The single leg is the middle connection and goes straight into the V0 row. The legs are soft tabs, so bend them a little if they don't quite line up.
- 220 Ω resistor from **15f to 15e**, across the middle gap.

Rows 1 and 2 become the GND row and the 5V row, because the LCD's own VSS and VDD pins are in them.

**Short wires**

| Colour | From | To |
|---|---|---|
| red | 2a | 2h (pot to the 5V row, over the pot) |
| black | 4a | 1h (pot to the GND row) |
| black | 5g | 1g (RW to GND) |
| black | 16g | 5h (K to GND, through RW's row) |
| red | 15c | 2c (backlight to 5V: row 2 on that side is 5V through the pot's leg) |

**Long wires** (tape them into one bundle; the screen can go anywhere they reach, about 20 cm)

| Colour | From | To |
|---|---|---|
| red | console top + rail | 2i |
| black | console top − rail | 1i |
| orange | Arduino D7 | 4i (RS) |
| yellow | Arduino D6 | 6i (E) |
| green | Arduino D5 | 11i |
| blue | Arduino D4 | 12i |
| purple | Arduino D3 | 13i |
| grey | Arduino D2 | 14i |

Rows 7 to 10 (LCD pins 7 to 10) stay empty. Blank screen or solid blocks: turn the pot's white centre with a small screwdriver.

## 4. LED bar and its chip (console)

**Parts**
- 74HC595 across the middle gap in **rows 40 to 33**, notch on the left (row 40 end): pins in 40e to 33e and 40f to 33f. Check it says 74HC595, not L293D.
- 7 green LEDs, long leg (+) first, each with its own resistor down to the bottom − rail:

| LED | Long leg | Short leg | Resistor |
|---|---|---|---|
| 1 | 31g | 30g | 560 Ω, 30j → bottom − rail |
| 2 | 28g | 27g | 560 Ω, 27j → bottom − rail |
| 3 | 25g | 24g | 560 Ω, 24j → bottom − rail |
| 4 | 22g | 21g | 560 Ω, 21j → bottom − rail |
| 5 | 19g | 18g | 1k, 18j → bottom − rail |
| 6 | 16g | 15g | 1k, 15j → bottom − rail |
| 7 | 13g | 12g | 1k, 12j → bottom − rail |

560 Ω: beige with green, blue, brown, gold. 1k: beige with brown, black, red, gold. LEDs 5 to 7 glow a little softer.

**Wires**

| Colour | From | To |
|---|---|---|
| red | 40a | top + rail (chip power) |
| red | 34a | top + rail (chip MR) |
| black | 37a | top − rail (chip OE) |
| black | 33j | bottom − rail (chip GND) |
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

Got an 8th LED? Put it in 10g and 9g, run a green wire from 34h to 10h, use the spare 220 Ω from 9j to the rail, and set `LED_COUNT` to 8 in `Config.h`.

## 5. Buzzer (console)

Use a **passive** buzzer. Your Murata piezo buzzers have no + or −, so either way round works.

Not sure a buzzer is passive? Touch its legs to the Arduino's 5V and GND for a second, then swap them round. A tiny click both ways means passive: use it. A loud, steady beep means active: it can only play one note.

Use the small 12 mm one here. The big 22 mm one (PKM22EPP-40) is passive too, but it would cover a lot of holes.

- Buzzer: one leg in **24d**, the other in **21d** (legs closer together? use 22d, and put the black wire in 22a).

| Colour | From | To |
|---|---|---|
| green | Arduino D8 | 24a |
| black | 21a | top − rail |

## 6. 8x8 matrix (console)

Keep the ribbon on the **DIN** side, where it is now. If the far end of the ribbon is a socket, push a male-to-male jumper into it.

**Stand:** push the matrix's bent **DOUT-side** pins into the **green mini board**, one pin per row. It stands upright facing you. Those pins only hold it up, so put nothing else in those rows. The green board can sit anywhere the ribbon reaches.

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

Same way round as the long board: row 30 on the left. This board's rails run the other way round from the long board's (red + on the outside at the top), so go by the red and blue lines.

**On this board the bottom blue rail is NOT ground. It's the BUTTONS line.** Put tape on it saying BTN.

**Parts**
- Joystick: lay it flat on the left end, rows 30 to 19, its bent pins pointing at row a. Tape or Blu Tack it down so it can't slide.
- Button A across the gap: legs in 15e, 15f, 13e, 13f
- Button B: 10e, 10f, 8e, 8f
- Button START: 5e, 5f, 3e, 3f
- Button A: two 10k side by side, from **13j** and **13i** down to the bottom BTN rail (together they act like 5k; the far legs hop over the red rail into the blue one)
- Button B: one 10k from **8j** to the bottom BTN rail
- Button START: two 10k one after the other: **3i to 6i** (lying along row i), then **6j** to the bottom BTN rail (together they act like 20k)
- The other 10k (the pull-up): at a slant across the two bottom rails at the right end, one leg in the red + rail in line with row 3, the other in the blue BTN rail in line with row 1

**Joystick wires** (your 5 female-to-male wires: female end onto the pin, male end into the board)

| Colour | Joystick pin | To |
|---|---|---|
| orange | GND | top − rail |
| yellow | +5V | top + rail |
| green | VRx | 18a |
| blue | VRy | 17a |
| purple | SW | bottom BTN rail, just right of the joystick |

**Short wires**

| Colour | From | To |
|---|---|---|
| black | 15a | top − rail (A) |
| black | 10a | top − rail (B) |
| black | 5a | top − rail (START) |
| red | top + rail at row 1 | bottom + rail at row 1 |

**Long wires** (one end here, the other in step 10)

| Colour | Here |
|---|---|
| red (5V) | top + rail |
| black (GND) | top − rail |
| green (X) | 18b |
| blue (Y) | 17b |
| purple (BTN) | bottom BTN rail |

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
3. **Settings > Controller test**: push right and the 8x8 dot goes right. Buttons read about CLICK 0, A 340, B 510, START 680, nothing 1023. The knob's K number goes up one per click. Hold B to leave.
4. **Settings > Servo setup**: fit the arm pointing straight up at 90. Press A to check dial 0 and dial 10.
5. Print `needle-dial.svg` at 100% and poke the servo shaft through the cross.

## If something's wrong

| Problem | Fix |
|---|---|
| LCD lit but blank, or solid blocks | Turn the pot's white centre with a small screwdriver |
| LCD shows gibberish | Check the rainbow on the red board: orange D7 in 4i, yellow D6 in 6i, then green, blue, purple, grey from D5 to D2 in 11i to 14i |
| 8x8 sideways or upside down | Change `MATRIX_ROTATION` (0 to 3) in `Config.h` |
| 8x8 mirrored | Set `MATRIX_MIRROR` to true |
| 8x8 blank | Grey (DIN) in 38b, black (CLK) in 35b, white (CS) in D10, blue on +, purple on − |
| LEDs random or all on | 40a and 34a to the + rail, 37a to the − rail |
| LED bar fills from the wrong end | Set `LEDS_REVERSE` to true |
| One LED never lights | Turn it round (long leg in the row with the green wire) or check its resistor |
| Stick backwards | `JOY_INVERT_X` / `JOY_INVERT_Y` to true; sideways instead of up: `JOY_SWAP_XY` |
| Buttons read A about 510, B about 680, START about 820 | The joystick has its own pull-up: set `BTN_LIMIT_CLICK` 256, `BTN_LIMIT_A` 597, `BTN_LIMIT_B` 750, `BTN_LIMIT_START` 920 |
| Needle sweeps 10 to 0 | Set `SERVO_REVERSE` to true |
| Board restarts when the servo moves | Power the servo from the breadboard power module with the 9V battery, and join its GND to the console − rail |
| Knob needs 2 clicks per number | Set `ENC_STEPS_PER_CLICK` to 2 |
| Knob counts backwards | Set `ENC_REVERSE` to true |
| No sound | Settings > Sound ON, and it must be a passive buzzer (the click test in step 5) |
