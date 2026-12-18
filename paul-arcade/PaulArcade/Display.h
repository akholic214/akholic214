#pragma once
#include <Arduino.h>

// Everything you can see (and the servo needle).
// Each part keeps a copy of what it should show, and flush() only
// sends what changed. That keeps the main loop fast.

// ----- LCD 16x2 -----
namespace Lcd {
  // Custom characters. Put them in text with put() or as "\x01" etc.
  const char HEART    = 1;
  const char BLOCK    = 2;
  const char LOCKED   = 3;
  const char UNLOCKED = 4;
  const char NOTE     = 5;
  const char ARROW    = (char)0x7E;  // built into the LCD: a right arrow

  void begin();
  void clear();
  void line(uint8_t row, const char* text);             // whole row, padded to 16
  void linef(uint8_t row, const char* format, ...);     // same, printf style
  void put(uint8_t col, uint8_t row, char c);
  void flush();
}

// ----- 8x8 LED matrix (MAX7219) -----
namespace Matrix {
  void begin();
  void setBrightness(uint8_t level);   // 0 to 15
  void clear();
  void fill();
  void set(int x, int y, bool on = true);
  void icon(const uint8_t rows[8]);
  void text(const char* s, int x, int y);
  void centredText(const char* s, int y = 1);
  void scroll(const char* s, unsigned long elapsed, int y = 1);
  void flush();
}

// ----- LED bar on the 74HC595 -----
namespace Leds {
  void begin();
  void set(uint8_t mask);          // bit 0 = first LED
  void bar(int count);             // light the first `count` LEDs
  void level(long value, long max);// bar scaled so max = all LEDs
  void dot(int index);             // just one LED (-1 = none)
  void bounce(unsigned long elapsed, unsigned long stepMs = 80); // back and forth
  void flush();
}

// ----- The R4's own 12x8 LED grid -----
namespace Grid {
  void begin();
  void clear();
  void set(int x, int y, bool on = true);
  void text(const char* s, int x, int y);
  void number(long n);
  void scroll(const char* s, unsigned long elapsed, int y = 1);
  void score(long n, unsigned long elapsed);  // number, scrolls if too wide
  void flush();
}

// ----- Servo needle -----
namespace Needle {
  void attach();
  void detach();
  void angle(float degrees);       // 0 to 180, raw
  void dial(float fraction);       // 0 = dial start, 1 = dial end (uses Config.h)
  float angleForDial(float fraction);
}
