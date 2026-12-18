#include "Font.h"

// Each letter is 5 rows. Each row is 3 bits: 4 = left pixel, 2 = middle, 1 = right.
static const uint8_t DIGITS[10][5] = {
  {7, 5, 5, 5, 7},  // 0
  {2, 6, 2, 2, 7},  // 1
  {7, 1, 7, 4, 7},  // 2
  {7, 1, 7, 1, 7},  // 3
  {5, 5, 7, 1, 1},  // 4
  {7, 4, 7, 1, 7},  // 5
  {7, 4, 7, 5, 7},  // 6
  {7, 1, 2, 2, 2},  // 7
  {7, 5, 7, 5, 7},  // 8
  {7, 5, 7, 1, 7},  // 9
};

static const uint8_t LETTERS[26][5] = {
  {2, 5, 7, 5, 5},  // A
  {6, 5, 6, 5, 6},  // B
  {3, 4, 4, 4, 3},  // C
  {6, 5, 5, 5, 6},  // D
  {7, 4, 6, 4, 7},  // E
  {7, 4, 6, 4, 4},  // F
  {3, 4, 5, 5, 3},  // G
  {5, 5, 7, 5, 5},  // H
  {7, 2, 2, 2, 7},  // I
  {1, 1, 1, 5, 2},  // J
  {5, 5, 6, 5, 5},  // K
  {4, 4, 4, 4, 7},  // L
  {5, 7, 7, 5, 5},  // M
  {6, 5, 5, 5, 5},  // N
  {2, 5, 5, 5, 2},  // O
  {6, 5, 6, 4, 4},  // P
  {2, 5, 5, 6, 3},  // Q
  {6, 5, 6, 5, 5},  // R
  {3, 4, 2, 1, 6},  // S
  {7, 2, 2, 2, 2},  // T
  {5, 5, 5, 5, 7},  // U
  {5, 5, 5, 5, 2},  // V
  {5, 5, 7, 7, 5},  // W
  {5, 5, 2, 5, 5},  // X
  {5, 5, 2, 2, 2},  // Y
  {7, 1, 2, 4, 7},  // Z
};

static const uint8_t SPACE[5]    = {0, 0, 0, 0, 0};
static const uint8_t EXCLAIM[5]  = {2, 2, 2, 0, 2};
static const uint8_t DASH[5]     = {0, 0, 7, 0, 0};
static const uint8_t DOT[5]      = {0, 0, 0, 0, 2};
static const uint8_t COLON[5]    = {0, 2, 0, 2, 0};
static const uint8_t QUESTION[5] = {7, 1, 2, 0, 2};

static const uint8_t* glyphFor(char c) {
  if (c >= '0' && c <= '9') return DIGITS[c - '0'];
  if (c >= 'a' && c <= 'z') c = c - 'a' + 'A';
  if (c >= 'A' && c <= 'Z') return LETTERS[c - 'A'];
  switch (c) {
    case ' ': return SPACE;
    case '!': return EXCLAIM;
    case '-': return DASH;
    case '.': return DOT;
    case ':': return COLON;
    default:  return QUESTION;
  }
}

int textWidth(const char* s) {
  int n = strlen(s);
  return n == 0 ? 0 : n * 4 - 1;
}

void drawText(PixelFn setPixel, const char* s, int x, int y) {
  for (; *s; s++, x += 4) {
    const uint8_t* g = glyphFor(*s);
    for (int row = 0; row < 5; row++) {
      for (int col = 0; col < 3; col++) {
        if (g[row] & (4 >> col)) setPixel(x + col, y + row, true);
      }
    }
  }
}
