#pragma once
#include <Arduino.h>

// A tiny 3x5 pixel font, used to write numbers and words on the
// 8x8 matrix and on the R4's own 12x8 LED grid.

typedef void (*PixelFn)(int x, int y, bool on);

// Width in pixels of a piece of text (each letter is 3 wide plus a gap).
int textWidth(const char* s);

// Draw text with its top-left corner at (x, y). Only lights pixels,
// so clear the screen first.
void drawText(PixelFn setPixel, const char* s, int x, int y);
