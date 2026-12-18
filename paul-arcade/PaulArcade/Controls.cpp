#include "Controls.h"
#include "Config.h"

namespace {
  // joystick
  int centreX = 512, centreY = 512;
  int joyX = 0, joyY = 0;
  int readX = 512, readY = 512;
  Dir heldDir = DIR_NONE, startedDir = DIR_NONE, repeatDir = DIR_NONE;
  unsigned long dirSince = 0, lastRepeat = 0;

  // buttons
  int readButtons = 1023;
  Button heldButton = BTN_NONE, candidate = BTN_NONE, pressedButton = BTN_NONE;
  unsigned long candidateSince = 0, buttonSince = 0;

  // knob: the interrupt counts every edge, update() turns edges into clicks
  volatile long knobEdges = 0;
  volatile uint8_t knobState = 0;
  long knobUsed = 0;
  long knobTotal = 0;
  int  knobDelta = 0;

  unsigned long lastActivity = 0;

  // Quadrature lookup: (old state << 2 | new state) -> -1, 0 or +1
  const int8_t KNOB_TABLE[16] = {0, -1, 1, 0, 1, 0, 0, -1, -1, 0, 0, 1, 0, 1, -1, 0};

  void knobInterrupt() {
    uint8_t now = (digitalRead(PIN_ENC_CLK) == HIGH ? 2 : 0) | (digitalRead(PIN_ENC_DT) == HIGH ? 1 : 0);
    knobState = ((knobState << 2) | now) & 0x0F;
    knobEdges += KNOB_TABLE[knobState];
  }

  Button decodeLadder(int value) {
    if (value < BTN_LIMIT_CLICK) return BTN_CLICK;
    if (value < BTN_LIMIT_A)     return BTN_A;
    if (value < BTN_LIMIT_B)     return BTN_B;
    if (value < BTN_LIMIT_START) return BTN_START;
    return BTN_NONE;
  }
}

void Controls::begin() {
  pinMode(PIN_BUTTONS, INPUT);
  pinMode(PIN_ENC_CLK, INPUT_PULLUP);
  pinMode(PIN_ENC_DT, INPUT_PULLUP);
  knobState = (digitalRead(PIN_ENC_CLK) == HIGH ? 2 : 0) | (digitalRead(PIN_ENC_DT) == HIGH ? 1 : 0);
  attachInterrupt(digitalPinToInterrupt(PIN_ENC_CLK), knobInterrupt, CHANGE);
  attachInterrupt(digitalPinToInterrupt(PIN_ENC_DT), knobInterrupt, CHANGE);

  // Learn where the joystick rests.
  long sumX = 0, sumY = 0;
  for (int i = 0; i < 16; i++) {
    sumX += analogRead(PIN_JOY_X);
    sumY += analogRead(PIN_JOY_Y);
    delay(2);
  }
  centreX = sumX / 16;
  centreY = sumY / 16;
  // If it was being pushed (or isn't plugged in), fall back to the middle.
  if (centreX < 300 || centreX > 724) centreX = 512;
  if (centreY < 300 || centreY > 724) centreY = 512;
  lastActivity = millis();
}

void Controls::update() {
  unsigned long now = millis();
  bool active = false;

  // ----- joystick -----
  readX = analogRead(PIN_JOY_X);
  readY = analogRead(PIN_JOY_Y);
  int dx = readX - centreX;
  int dy = readY - centreY;
  if (JOY_SWAP_XY) { int t = dx; dx = dy; dy = t; }
  if (JOY_INVERT_X) dx = -dx;
  if (JOY_INVERT_Y) dy = -dy;
  joyX = constrain(dx, -512, 512);
  joyY = constrain(dy, -512, 512);

  // Once a direction is on, it stays on until the stick comes back
  // a bit further (stops flickering right at the edge).
  int ax = abs(joyX), ay = abs(joyY);
  int limit = (heldDir == DIR_NONE) ? JOY_PUSH : JOY_PUSH * 2 / 3;
  Dir d = DIR_NONE;
  if (max(ax, ay) >= limit) {
    if (ax > ay) d = joyX > 0 ? DIR_RIGHT : DIR_LEFT;
    else         d = joyY > 0 ? DIR_DOWN : DIR_UP;
  }
  startedDir = DIR_NONE;
  repeatDir = DIR_NONE;
  if (d != heldDir) {
    heldDir = d;
    dirSince = now;
    lastRepeat = now;
    if (d != DIR_NONE) { startedDir = d; repeatDir = d; active = true; }
  } else if (d != DIR_NONE && now - dirSince > 400 && now - lastRepeat > 110) {
    repeatDir = d;
    lastRepeat = now;
    active = true;
  }

  // ----- buttons (only accept a change once it's steady for 20 ms) -----
  readButtons = analogRead(PIN_BUTTONS);
  Button b = decodeLadder(readButtons);
  pressedButton = BTN_NONE;
  if (b != candidate) {
    candidate = b;
    candidateSince = now;
  } else if (b != heldButton && now - candidateSince >= 20) {
    heldButton = b;
    buttonSince = now;
    if (b != BTN_NONE) { pressedButton = b; active = true; }
  }

  // ----- knob -----
  noInterrupts();
  long edges = knobEdges;
  interrupts();
  knobDelta = 0;
  while (edges - knobUsed >= ENC_STEPS_PER_CLICK)  { knobUsed += ENC_STEPS_PER_CLICK; knobDelta++; }
  while (edges - knobUsed <= -ENC_STEPS_PER_CLICK) { knobUsed -= ENC_STEPS_PER_CLICK; knobDelta--; }
  if (ENC_REVERSE) knobDelta = -knobDelta;
  if (knobDelta != 0) { knobTotal += knobDelta; active = true; }

  if (active || heldDir != DIR_NONE || heldButton != BTN_NONE) lastActivity = now;
}

bool Controls::pressed(Button b) { return pressedButton == b; }
bool Controls::held(Button b) { return heldButton == b; }
unsigned long Controls::heldFor(Button b) { return heldButton == b ? millis() - buttonSince : 0; }
Button Controls::current() { return heldButton; }
bool Controls::selectPressed() { return pressedButton == BTN_A || pressedButton == BTN_CLICK; }
bool Controls::anyPressed() { return pressedButton != BTN_NONE || startedDir != DIR_NONE || knobDelta != 0; }

void Controls::consume() {
  pressedButton = BTN_NONE;
  startedDir = DIR_NONE;
  repeatDir = DIR_NONE;
  knobDelta = 0;
}

Dir Controls::dir() { return heldDir; }
Dir Controls::dirPressed() { return startedDir; }
Dir Controls::dirRepeat() { return repeatDir; }
int Controls::x() { return joyX; }
int Controls::y() { return joyY; }

int Controls::knobTurned() { return knobDelta; }
long Controls::knob() { return knobTotal; }

int Controls::rawX() { return readX; }
int Controls::rawY() { return readY; }
int Controls::rawButtons() { return readButtons; }

unsigned long Controls::idleFor() { return millis() - lastActivity; }

const char* Controls::buttonName(Button b) {
  switch (b) {
    case BTN_CLICK: return "CLICK";
    case BTN_A:     return "A";
    case BTN_B:     return "B";
    case BTN_START: return "START";
    default:        return "none";
  }
}

bool isOpposite(Dir a, Dir b) {
  return (a == DIR_UP && b == DIR_DOWN) || (a == DIR_DOWN && b == DIR_UP) ||
         (a == DIR_LEFT && b == DIR_RIGHT) || (a == DIR_RIGHT && b == DIR_LEFT);
}
