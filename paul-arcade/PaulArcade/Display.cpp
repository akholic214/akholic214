#include "Display.h"
#include "Config.h"
#include "Font.h"
#include <LiquidCrystal.h>
#include <Servo.h>
#include <stdarg.h>
#include "Arduino_LED_Matrix.h"

// =====================================================================
//  LCD
// =====================================================================
namespace {
  LiquidCrystal lcd(PIN_LCD_RS, PIN_LCD_E, PIN_LCD_D4, PIN_LCD_D5, PIN_LCD_D6, PIN_LCD_D7);
  char lcdWant[2][16];
  char lcdShown[2][16];
  unsigned long lcdLastFlush = 0;

  uint8_t CHAR_HEART[8]    = {0b00000, 0b01010, 0b11111, 0b11111, 0b01110, 0b00100, 0b00000, 0b00000};
  uint8_t CHAR_BLOCK[8]    = {0b11111, 0b11111, 0b11111, 0b11111, 0b11111, 0b11111, 0b11111, 0b11111};
  uint8_t CHAR_LOCKED[8]   = {0b01110, 0b10001, 0b10001, 0b11111, 0b11011, 0b11011, 0b11111, 0b00000};
  uint8_t CHAR_UNLOCKED[8] = {0b01110, 0b10000, 0b10000, 0b11111, 0b11011, 0b11011, 0b11111, 0b00000};
  uint8_t CHAR_NOTE[8]     = {0b00010, 0b00011, 0b00010, 0b00010, 0b01110, 0b11110, 0b01100, 0b00000};
}

void Lcd::begin() {
  lcd.begin(16, 2);
  lcd.createChar(HEART, CHAR_HEART);
  lcd.createChar(BLOCK, CHAR_BLOCK);
  lcd.createChar(LOCKED, CHAR_LOCKED);
  lcd.createChar(UNLOCKED, CHAR_UNLOCKED);
  lcd.createChar(NOTE, CHAR_NOTE);
  lcd.clear();
  memset(lcdWant, ' ', sizeof(lcdWant));
  memset(lcdShown, ' ', sizeof(lcdShown));
}

void Lcd::clear() {
  memset(lcdWant, ' ', sizeof(lcdWant));
}

void Lcd::line(uint8_t row, const char* text) {
  if (row > 1) return;
  uint8_t i = 0;
  for (; i < 16 && text[i]; i++) lcdWant[row][i] = text[i];
  for (; i < 16; i++) lcdWant[row][i] = ' ';
}

void Lcd::linef(uint8_t row, const char* format, ...) {
  char buf[40];
  va_list args;
  va_start(args, format);
  vsnprintf(buf, sizeof(buf), format, args);
  va_end(args);
  line(row, buf);
}

void Lcd::put(uint8_t col, uint8_t row, char c) {
  if (row < 2 && col < 16) lcdWant[row][col] = c;
}

void Lcd::flush() {
  // The LCD is slow, so only send changed letters, at most ~30 times a second.
  unsigned long now = millis();
  if (now - lcdLastFlush < 30) return;
  lcdLastFlush = now;
  for (uint8_t r = 0; r < 2; r++) {
    int cursor = -1;
    for (uint8_t c = 0; c < 16; c++) {
      if (lcdWant[r][c] == lcdShown[r][c]) continue;
      if (cursor != c) lcd.setCursor(c, r);
      lcd.write((uint8_t)lcdWant[r][c]);
      lcdShown[r][c] = lcdWant[r][c];
      cursor = c + 1;
    }
  }
}

// =====================================================================
//  8x8 MATRIX (MAX7219)
// =====================================================================
namespace {
  uint8_t matrixPicture[8];        // what the code draws, bit 7 = left column
  uint8_t matrixSent[8];           // what the chip is showing
  bool    matrixForce = true;
  uint8_t matrixBright = 3;
  unsigned long matrixLastRefresh = 0;

  void maxSend(uint8_t reg, uint8_t value) {
    digitalWrite(PIN_MATRIX_CS, LOW);
    shiftOut(PIN_DATA, PIN_CLOCK, MSBFIRST, reg);
    shiftOut(PIN_DATA, PIN_CLOCK, MSBFIRST, value);
    digitalWrite(PIN_MATRIX_CS, HIGH);
  }

  void maxSetup() {
    maxSend(0x0F, 0);             // test mode off
    maxSend(0x09, 0);             // no digit decoding, raw pixels
    maxSend(0x0B, 7);             // use all 8 rows
    maxSend(0x0A, matrixBright);  // brightness
    maxSend(0x0C, 1);             // wake up
  }

  // Turn a drawing position into the chip's position, so any
  // orientation of the module can be fixed from Config.h.
  void toPhysical(int x, int y, int& px, int& py) {
    if (MATRIX_MIRROR) x = 7 - x;
    switch (MATRIX_ROTATION & 3) {
      case 0: px = x;     py = y;     break;
      case 1: px = 7 - y; py = x;     break;
      case 2: px = 7 - x; py = 7 - y; break;
      default: px = y;    py = 7 - x; break;
    }
  }

  void matrixPixel(int x, int y, bool on) { Matrix::set(x, y, on); }
}

void Matrix::begin() {
  pinMode(PIN_DATA, OUTPUT);
  pinMode(PIN_CLOCK, OUTPUT);
  pinMode(PIN_MATRIX_CS, OUTPUT);
  digitalWrite(PIN_CLOCK, LOW);
  digitalWrite(PIN_MATRIX_CS, HIGH);
  maxSetup();
  clear();
  matrixForce = true;
  flush();
}

void Matrix::setBrightness(uint8_t level) {
  matrixBright = level > 15 ? 15 : level;
  maxSend(0x0A, matrixBright);
}

void Matrix::clear() { memset(matrixPicture, 0, sizeof(matrixPicture)); }
void Matrix::fill()  { memset(matrixPicture, 0xFF, sizeof(matrixPicture)); }

void Matrix::set(int x, int y, bool on) {
  if (x < 0 || x > 7 || y < 0 || y > 7) return;
  if (on) matrixPicture[y] |= (0x80 >> x);
  else    matrixPicture[y] &= ~(0x80 >> x);
}

void Matrix::icon(const uint8_t rows[8]) { memcpy(matrixPicture, rows, 8); }

void Matrix::text(const char* s, int x, int y) { drawText(matrixPixel, s, x, y); }

void Matrix::centredText(const char* s, int y) {
  int w = textWidth(s);
  text(s, (8 - w) / 2, y);
}

void Matrix::scroll(const char* s, unsigned long elapsed, int y) {
  int span = textWidth(s) + 8;
  int offset = (elapsed / 70) % span;
  text(s, 8 - offset, y);
}

void Matrix::flush() {
  unsigned long now = millis();
  // Every few seconds, set the chip up again in case a loose wire scrambled it.
  if (now - matrixLastRefresh > 3000) {
    matrixLastRefresh = now;
    maxSetup();
    matrixForce = true;
  }
  uint8_t rows[8] = {0};
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) {
      if (matrixPicture[y] & (0x80 >> x)) {
        int px, py;
        toPhysical(x, y, px, py);
        rows[py] |= (0x80 >> px);
      }
    }
  }
  for (int r = 0; r < 8; r++) {
    if (matrixForce || rows[r] != matrixSent[r]) {
      maxSend(r + 1, rows[r]);
      matrixSent[r] = rows[r];
    }
  }
  matrixForce = false;
}

// =====================================================================
//  LED BAR (74HC595)
// =====================================================================
namespace {
  uint8_t ledsWant = 0;
  uint8_t ledsSent = 0;
  bool    ledsForce = true;
}

void Leds::begin() {
  pinMode(PIN_DATA, OUTPUT);
  pinMode(PIN_CLOCK, OUTPUT);
  pinMode(PIN_LED_LATCH, OUTPUT);
  digitalWrite(PIN_LED_LATCH, LOW);
  ledsWant = 0;
  ledsForce = true;
  flush();
}

void Leds::set(uint8_t mask) { ledsWant = mask; }

void Leds::bar(int count) {
  if (count <= 0) ledsWant = 0;
  else if (count >= 8) ledsWant = 0xFF;
  else ledsWant = (1 << count) - 1;
}

void Leds::level(long value, long max) {
  if (max <= 0) { bar(0); return; }
  bar((int)((value * LED_COUNT + max / 2) / max));
}

void Leds::dot(int index) {
  ledsWant = (index >= 0 && index < 8) ? (1 << index) : 0;
}

void Leds::bounce(unsigned long elapsed, unsigned long stepMs) {
  int period = 2 * (LED_COUNT - 1);
  if (period <= 0) { dot(0); return; }
  int k = (elapsed / stepMs) % period;
  dot(k < LED_COUNT ? k : period - k);
}

void Leds::flush() {
  if (!ledsForce && ledsWant == ledsSent) return;
  uint8_t out = 0;
  for (int i = 0; i < LED_COUNT && i < 8; i++) {
    if (ledsWant & (1 << i)) out |= 1 << (LEDS_REVERSE ? LED_COUNT - 1 - i : i);
  }
  // The matrix's select pin stays HIGH, so it ignores these bits.
  shiftOut(PIN_DATA, PIN_CLOCK, MSBFIRST, out);
  digitalWrite(PIN_LED_LATCH, HIGH);
  digitalWrite(PIN_LED_LATCH, LOW);
  ledsSent = ledsWant;
  ledsForce = false;
}

// =====================================================================
//  R4 BUILT-IN 12x8 GRID
// =====================================================================
namespace {
  ArduinoLEDMatrix grid;
  uint8_t gridPicture[8][12];
  uint8_t gridShown[8][12];
  bool    gridForce = true;

  void gridPixel(int x, int y, bool on) { Grid::set(x, y, on); }
}

void Grid::begin() {
  grid.begin();
  clear();
  gridForce = true;
}

void Grid::clear() { memset(gridPicture, 0, sizeof(gridPicture)); }

void Grid::set(int x, int y, bool on) {
  if (x < 0 || x > 11 || y < 0 || y > 7) return;
  if (GRID_UPSIDE_DOWN) { x = 11 - x; y = 7 - y; }
  gridPicture[y][x] = on ? 1 : 0;
}

void Grid::text(const char* s, int x, int y) { drawText(gridPixel, s, x, y); }

void Grid::number(long n) {
  char buf[12];
  snprintf(buf, sizeof(buf), "%ld", n);
  text(buf, 12 - textWidth(buf), 1);   // right-aligned
}

void Grid::scroll(const char* s, unsigned long elapsed, int y) {
  int span = textWidth(s) + 12;
  int offset = (elapsed / 70) % span;
  text(s, 12 - offset, y);
}

void Grid::score(long n, unsigned long elapsed) {
  char buf[12];
  snprintf(buf, sizeof(buf), "%ld", n);
  if (textWidth(buf) <= 12) text(buf, 12 - textWidth(buf), 1);
  else scroll(buf, elapsed, 1);
}

void Grid::flush() {
  if (!gridForce && memcmp(gridPicture, gridShown, sizeof(gridPicture)) == 0) return;
  memcpy(gridShown, gridPicture, sizeof(gridPicture));
  grid.renderBitmap(gridShown, 8, 12);
  gridForce = false;
}

// =====================================================================
//  SERVO NEEDLE
// =====================================================================
namespace {
  Servo servo;
  bool  servoAttached = false;
  int   servoLastUs = -1;
}

void Needle::attach() {
  if (servoAttached) return;
  servo.attach(PIN_SERVO);
  servoAttached = true;
  servoLastUs = -1;
}

void Needle::detach() {
  if (!servoAttached) return;
  servo.detach();
  servoAttached = false;
}

void Needle::angle(float degrees) {
  attach();
  if (degrees < 0) degrees = 0;
  if (degrees > 180) degrees = 180;
  // Microseconds give smoother movement than whole degrees.
  int us = 544 + (int)(degrees * (2400 - 544) / 180.0f + 0.5f);
  if (us != servoLastUs) {
    servo.writeMicroseconds(us);
    servoLastUs = us;
  }
}

float Needle::angleForDial(float fraction) {
  if (fraction < 0) fraction = 0;
  if (fraction > 1) fraction = 1;
  if (SERVO_REVERSE) fraction = 1 - fraction;
  return SERVO_MIN_ANGLE + fraction * (SERVO_MAX_ANGLE - SERVO_MIN_ANGLE);
}

void Needle::dial(float fraction) { angle(angleForDial(fraction)); }
