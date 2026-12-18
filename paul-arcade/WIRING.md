# Paul Arcade 2.0: wiring guide

No soldering, no extra parts. Everything here is in the Elegoo kit or already on your desk.

**There's a visual version of this guide:** open `wiring-guide.html` in a browser. It has a drawing for every step and a checklist you tick as you go.

## The big picture

There are two boards:

- **The console**: the R4 WiFi plus your main breadboard, holding the LCD, the 8x8 matrix, the LED bar, the buzzer, the servo and the knob.
- **The controller**: a mini breadboard with the joystick and three buttons, joined to the console by **5 wires**.

Every pin on the R4 is used, and three are left free for later:

| R4 pin | Goes to |
|---|---|
| D0 | Knob CLK |
| D1 | Knob DT |
| D2 | LCD pin 14 (D7) |
| D3 | LCD pin 13 (D6) |
| D4 | LCD pin 12 (D5) |
| D5 | LCD pin 11 (D4) |
| D6 | LCD pin 6 (E) |
| D7 | LCD pin 4 (RS) |
| D8 | Buzzer + |
| D9 | 74HC595 pin 12 |
| D10 | 8x8 matrix CS |
| D11 | DATA row (then 8x8 matrix DIN **and** 74HC595 pin 14) |
| D12 | Servo orange wire |
| D13 | CLOCK row (then 8x8 matrix CLK **and** 74HC595 pin 11) |
| A0 | Controller: joystick VRx |
| A1 | Controller: joystick VRy |
| A2 | Controller: buttons wire |
| A3, A4, A5 | Free (IR receiver and motion sensor later) |
| 5V, GND | Breadboard power rails |

D11 and D13 each go to two places. Two jumper wires won't fit in one R4 socket, so use a shared row:

- Pick an empty row of 5 holes on the breadboard and call it **DATA**. Run a wire from **D11** to it.
- Pick another empty row and call it **CLOCK**. Run a wire from **D13** to it.
- The matrix and the LED chip then both plug into those rows. A bit of tape labelling them helps.

Each part also has its own "select" pin (D10 and D9), so they never get mixed up.

Before you start: unplug the USB cable while you're wiring, and run a red wire from **5V** and a black wire from **GND** on the R4 to the long + and - rails of your main breadboard. "5V" and "GND" below mean those rails.

---

## 1. LCD 16x2

If your LCD already works, keep its power, contrast and backlight wires as they are. Only the six data wires (RS, E, D4 to D7) move to new pins.

| LCD pin | Name | Connect to |
|---|---|---|
| 1 | VSS | GND |
| 2 | VDD | 5V |
| 3 | V0 | Middle leg of a 10k potentiometer (outer legs to 5V and GND) |
| 4 | RS | **D7** |
| 5 | RW | GND |
| 6 | E | **D6** |
| 7 to 10 | D0 to D3 | Nothing |
| 11 | D4 | **D5** |
| 12 | D5 | **D4** |
| 13 | D6 | **D3** |
| 14 | D7 | **D2** |
| 15 | A (backlight +) | 5V through a 220 ohm resistor |
| 16 | K (backlight -) | GND |

The potentiometer sets the contrast. If the screen shows nothing or a row of solid blocks, turn it.

## 2. 8x8 matrix (the module with 5 pins)

| Matrix pin | Connect to |
|---|---|
| VCC | 5V |
| GND | GND |
| DIN | **DATA row** (from D11) |
| CS | **D10** |
| CLK | **CLOCK row** (from D13) |

Use the 5 pins on the side marked **DIN**. The other side (DOUT) is for chaining a second matrix.

## 3. LED bar on the 74HC595 chip

This chip lets 3 pins run 8 LEDs. Check the writing on top says **74HC595** (if it says L293D, that's the motor chip, so look for the other one).

Put it across the gap in the middle of the breadboard. With the half-moon notch at the top, pin 1 is top left. Pins go 1 to 8 down the left side, then 9 to 16 up the right side.

```
          notch
         +--U--+
   Q1  1 |     | 16  VCC  -> 5V
   Q2  2 |     | 15  Q0   -> LED 1
   Q3  3 |     | 14  DS   -> DATA row
   Q4  4 |     | 13  OE   -> GND
   Q5  5 |     | 12  STCP -> D9
   Q6  6 |     | 11  SHCP -> CLOCK row
   Q7  7 |     | 10  MR   -> 5V
  GND  8 |     |  9  Q7'  (nothing)
         +-----+
```

| Chip pin | Connect to |
|---|---|
| 16 | 5V |
| 8 | GND |
| 10 | 5V |
| 13 | GND |
| 14 | **DATA row** (shared with the matrix DIN) |
| 11 | **CLOCK row** (shared with the matrix CLK) |
| 12 | **D9** |
| 15 | LED 1 |
| 1 to 7 | LEDs 2 to 8 |
| 9 | Nothing |

Each LED: chip pin to the LED's **long leg**, then the **short leg** through a **330 ohm** resistor to GND.

You have 7 green LEDs. The code expects 8, and 7 works fine (the 8th light just won't show). If you only use 7, change `LED_COUNT` to 7 in `Config.h`.

## 4. Buzzer

Use the **passive** buzzer: it has a green circuit board visible underneath. The active one is sealed black on the bottom and can only beep at one pitch, so tunes won't work.

| Buzzer leg | Connect to |
|---|---|
| + (longer leg, or marked +) | **D8** |
| - | GND |

## 5. Servo

| Servo wire | Connect to |
|---|---|
| Brown | GND |
| Red | 5V |
| Orange | **D12** |

Don't fit the arm yet. The servo setup screen (below) tells you when.

## 6. Rotary encoder (the knob)

| Knob pin | Connect to |
|---|---|
| CLK | **D0** |
| DT | **D1** |
| SW | Nothing |
| + | 5V |
| GND | GND |

---

## 7. The controller

All the buttons share **one wire** to A2. Each button goes through a different resistor, so the Arduino can tell them apart by the voltage it reads. That's why the whole controller needs only 5 wires.

### Parts
- Joystick module
- 3 push buttons: **A**, **B** and **START**
- Resistors: **10k** (x2), **5.1k** (x1), **2k** (x1)
- A mini breadboard and 5 long jumper wires (your rainbow ribbon is ideal)

The Elegoo resistors are on labelled paper strips. If one's loose, the colour bands are:

| Value | Bands |
|---|---|
| 2k | red, black, black, brown, brown |
| 5.1k | green, brown, black, brown, brown |
| 10k | brown, black, black, red, brown |

### On the mini breadboard

Make two lines along the board: a **5V line** and a **GND line**. Also pick one row as the **BUTTONS line**.

| From | To |
|---|---|
| Joystick +5V | 5V line |
| Joystick GND | GND line |
| Joystick VRx | X wire (to the console) |
| Joystick VRy | Y wire (to the console) |
| Joystick SW | BUTTONS line, directly |
| 10k resistor | Between the BUTTONS line and the 5V line |
| Button **A** | One leg to the GND line, the other leg through the **2k** resistor to the BUTTONS line |
| Button **B** | GND line, then through the **5.1k** resistor to the BUTTONS line |
| Button **START** | GND line, then through the other **10k** resistor to the BUTTONS line |

Push buttons have 4 legs in two joined pairs. Put each button across the gap in the middle of the mini breadboard and use two legs that are **diagonally opposite**. That way you're always going through the switch.

### The 5-wire cable

| Controller | Console |
|---|---|
| 5V line | 5V rail |
| GND line | GND rail |
| X wire | **A0** |
| Y wire | **A1** |
| BUTTONS line | **A2** |

Tape the cable down where it meets the console, so a tug on the controller doesn't pull wires out of the breadboard.

---

## First power-on checklist

1. **Don't touch the joystick** while you plug in the USB. The arcade learns where the stick rests during the first moment.
2. You should hear the start-up jingle and see **PAUL ARCADE 2.0** on the LCD.
3. Go to **Settings > Controller test**:
   - Push the stick right. The dot on the 8x8 should go right and X should be positive. If it's backwards, set `JOY_INVERT_X` to `true` in `Config.h`. Do the same for up and down with `JOY_INVERT_Y`. If up moves the dot sideways, set `JOY_SWAP_XY` to `true`.
   - Press each button. The LCD shows its reading and name. Roughly: CLICK 0, A 170, B 345, START 512, nothing 1023.
   - Turn the knob. The number after K should go up one per click.
   - Hold **B** for a second to leave.
4. Go to **Settings > Servo setup**. The servo moves to the middle (90). Push the arm on so it points **straight up**. Press A to check dial 0 and dial 10.
5. Print `needle-dial.svg` at 100% size, or draw a half circle with 0 on the left, 5 straight up and 10 on the right. Poke the servo shaft through the cross and tape a strip of card or a straw to the arm as the needle.

## If something's wrong

| Problem | Fix |
|---|---|
| LCD lit but blank, or solid blocks | Turn the contrast potentiometer |
| LCD shows gibberish | Check the 6 data wires against the table in step 1 |
| 8x8 picture sideways or upside down | Change `MATRIX_ROTATION` (0 to 3) in `Config.h` |
| 8x8 picture mirrored | Set `MATRIX_MIRROR` to `true` |
| 8x8 blank | Check DIN, CS and CLK, that VCC is on 5V, and that you used the DIN side |
| LEDs random or all on | Check chip pins 10 (5V) and 13 (GND) |
| LED bar fills from the wrong end | Set `LEDS_REVERSE` to `true` |
| R4's own LED grid upside down | Set `GRID_UPSIDE_DOWN` to `true` |
| Needle sweeps 10 to 0 instead of 0 to 10 | Set `SERVO_REVERSE` to `true` |
| Needle buzzes at the ends | Move `SERVO_MIN_ANGLE` up or `SERVO_MAX_ANGLE` down a little |
| Board restarts or screens flicker when the servo moves | Power the servo from the breadboard power module (9V battery clip into it), and join its GND to the R4's GND |
| Knob needs 2 clicks per number | Set `ENC_STEPS_PER_CLICK` to 2 |
| Knob counts backwards | Set `ENC_REVERSE` to `true` |
| Buttons read A about 290, B about 515, START about 680 | The joystick board has its own pull-up resistor. In `Config.h` set `BTN_LIMIT_A` to 404, `BTN_LIMIT_B` to 600 and `BTN_LIMIT_START` to 852 |
| A button is recognised as the wrong one | Note the readings in the controller test and set each limit halfway between two buttons |
| No sound | Check Settings > Sound is ON, and that it's the passive buzzer |
