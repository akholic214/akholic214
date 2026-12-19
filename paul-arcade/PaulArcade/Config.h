#pragma once
#include <Arduino.h>

// =====================================================================
//  PAUL ARCADE 2.0  MEGA EDITION
//  Board: Arduino UNO R4 WiFi
//
//  Everything you might want to change lives in this file.
//  If something looks backwards on the real hardware, the fix is
//  almost always a true/false switch below.
// =====================================================================


// ------------------------------- PINS --------------------------------

// LCD 16x2 (the long blue screen), wired in 4-bit mode
const uint8_t PIN_LCD_RS = 7;
const uint8_t PIN_LCD_E  = 6;
const uint8_t PIN_LCD_D4 = 5;
const uint8_t PIN_LCD_D5 = 4;
const uint8_t PIN_LCD_D6 = 3;
const uint8_t PIN_LCD_D7 = 2;

// The 8x8 matrix and the 74HC595 LED chip share the same two data wires.
// Each one also gets its own "select" pin, so they never get mixed up.
const uint8_t PIN_DATA      = 11;  // matrix DIN  + 74HC595 pin 14
const uint8_t PIN_CLOCK     = 13;  // matrix CLK  + 74HC595 pin 11
const uint8_t PIN_MATRIX_CS = 10;  // matrix CS
const uint8_t PIN_LED_LATCH = 9;   // 74HC595 pin 12

const uint8_t PIN_BUZZER    = 8;   // PASSIVE buzzer, + leg
const uint8_t PIN_SERVO     = 12;  // servo signal (orange wire)

const uint8_t PIN_ENC_CLK   = 0;   // rotary encoder CLK
const uint8_t PIN_ENC_DT    = 1;   // rotary encoder DT

const uint8_t PIN_JOY_X     = A0;  // joystick VRx
const uint8_t PIN_JOY_Y     = A1;  // joystick VRy
const uint8_t PIN_BUTTONS   = A2;  // every controller button (button ladder)

// A3, A4 and A5 are free for later (IR receiver, motion sensor).


// ---------------------------- CONTROLLER -----------------------------
// Use  Settings > Controller test  to check these.

const bool JOY_SWAP_XY  = false;  // true if up/down and left/right are swapped
const bool JOY_INVERT_X = false;  // true if left and right are backwards
const bool JOY_INVERT_Y = false;  // true if up and down are backwards
const int  JOY_PUSH     = 300;    // how far to push before it counts (0 to 512)

// Button ladder. All buttons share pin A2, each through a different
// resistance, so each one gives a different reading (0 to 1023).
// Everything is made from 10k resistors, with a 10k pull-up to 5V.
// The controller test shows the live reading. Each limit below sits
// halfway between two buttons. Only change them if a button is
// recognised as the wrong one.
const int BTN_LIMIT_CLICK = 170;  // joystick click                        reads about 0
const int BTN_LIMIT_A     = 426;  // A     (two 10k side by side = 5k)     reads about 341
const int BTN_LIMIT_B     = 597;  // B     (one 10k)                       reads about 512
const int BTN_LIMIT_START = 852;  // START (two 10k one after another = 20k) reads about 682
                                  // nothing pressed                       reads about 1023

// Rotary encoder (the knob)
const bool ENC_REVERSE         = false; // true if the knob counts backwards
const int  ENC_STEPS_PER_CLICK = 4;     // if it takes 2 clicks to move one
                                        // number, change this to 2


// ------------------------------ SCREENS ------------------------------

const uint8_t MATRIX_ROTATION  = 0;     // 0 to 3: turns the 8x8 picture 90 degrees per step
const bool    MATRIX_MIRROR    = false; // true if the 8x8 picture is mirrored
const bool    GRID_UPSIDE_DOWN = false; // true if the R4's own LED grid is upside down

const uint8_t LED_COUNT    = 7;         // LEDs on the 74HC595 (8 if you add an eighth)
const bool    LEDS_REVERSE = false;     // true if the LED bar fills from the wrong end


// ------------------------------- SERVO -------------------------------

const int  SERVO_MIN_ANGLE = 10;    // needle angle for dial number 0
const int  SERVO_MAX_ANGLE = 170;   // needle angle for dial number 10
const bool SERVO_REVERSE   = false; // true if the needle sweeps the wrong way
const int  SERVO_LAG_MS    = 40;    // how far the real needle trails behind the code


// ------------------------------- OTHER -------------------------------

const unsigned long ATTRACT_AFTER_MS = 30000; // demo mode after 30 s with no input
