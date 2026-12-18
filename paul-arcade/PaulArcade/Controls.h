#pragma once
#include <Arduino.h>

// The wired controller (joystick + button ladder) and the knob.
// Call Controls::update() once per loop, then ask what happened.

enum Button : uint8_t { BTN_NONE = 0, BTN_CLICK, BTN_A, BTN_B, BTN_START };
enum Dir    : uint8_t { DIR_NONE = 0, DIR_UP, DIR_DOWN, DIR_LEFT, DIR_RIGHT };

namespace Controls {
  void begin();                 // also learns the joystick's centre, so don't touch it at power on
  void update();

  // Buttons
  bool pressed(Button b);       // pressed down during this loop
  bool held(Button b);          // being held right now
  unsigned long heldFor(Button b);
  Button current();             // which button is down (only one at a time)
  bool selectPressed();         // A or the joystick click
  bool anyPressed();            // any button, direction or knob movement this loop
  void consume();               // forget this loop's presses (so one press isn't used twice)

  // Joystick
  Dir dir();                    // direction being held
  Dir dirPressed();             // direction that started this loop
  Dir dirRepeat();              // like dirPressed, but repeats while held (for menus)
  int x();                      // -512 (left) to +512 (right)
  int y();                      // -512 (up) to +512 (down)

  // Knob
  int  knobTurned();            // clicks turned this loop (+ or -)
  long knob();                  // total clicks since power on

  // Raw readings, for the test screen
  int rawX();
  int rawY();
  int rawButtons();

  unsigned long idleFor();      // ms since anything was touched
  const char* buttonName(Button b);
}

bool isOpposite(Dir a, Dir b);
