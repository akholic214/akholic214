#pragma once
#include <Arduino.h>

// 8x8 pictures for the matrix. Each number is one row, top to bottom.
// A 1 means the LED is on, and the leftmost bit is the left side.

static const uint8_t ICON_NEEDLE[8] = {
  0b00111100,
  0b01000010,
  0b10000101,
  0b10001001,
  0b10010001,
  0b10011001,
  0b10000001,
  0b11111111,
};

static const uint8_t ICON_SNAKE[8] = {
  0b00000000,
  0b01111100,
  0b01000000,
  0b01111100,
  0b00000100,
  0b11111100,
  0b00000000,
  0b00000001,
};

static const uint8_t ICON_SAFE[8] = {
  0b11111111,
  0b10000001,
  0b10011001,
  0b10100101,
  0b10100101,
  0b10011001,
  0b10000001,
  0b11111111,
};

static const uint8_t ICON_TROPHY[8] = {
  0b01111110,
  0b11111111,
  0b10111101,
  0b01111110,
  0b00111100,
  0b00011000,
  0b00011000,
  0b00111100,
};

static const uint8_t ICON_GEAR[8] = {
  0b00011000,
  0b01011010,
  0b00111100,
  0b11100111,
  0b11100111,
  0b00111100,
  0b01011010,
  0b00011000,
};

static const uint8_t ICON_STAR[8] = {
  0b00011000,
  0b00011000,
  0b11111111,
  0b01111110,
  0b00111100,
  0b01100110,
  0b11000011,
  0b00000000,
};

static const uint8_t ICON_TICK[8] = {
  0b00000000,
  0b00000001,
  0b00000010,
  0b00000100,
  0b10001000,
  0b01010000,
  0b00100000,
  0b00000000,
};

static const uint8_t ICON_CROSS[8] = {
  0b10000001,
  0b01000010,
  0b00100100,
  0b00011000,
  0b00011000,
  0b00100100,
  0b01000010,
  0b10000001,
};

static const uint8_t ICON_PAUSE[8] = {
  0b00000000,
  0b01100110,
  0b01100110,
  0b01100110,
  0b01100110,
  0b01100110,
  0b01100110,
  0b00000000,
};

static const uint8_t ICON_SMILE[8] = {
  0b00111100,
  0b01000010,
  0b10100101,
  0b10000001,
  0b10100101,
  0b10011001,
  0b01000010,
  0b00111100,
};
