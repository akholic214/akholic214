// =====================================================================
//  SNAKE
//  Steer with the joystick, eat the blinking dot, don't bite yourself.
//  Easy and Normal: the edges wrap round. Hard: the edges kill you.
// =====================================================================
#include "Game.h"
#include "Config.h"
#include "Display.h"
#include "Controls.h"
#include "Sound.h"
#include "Icons.h"

namespace {

class SnakeGame : public Game {
  uint8_t body[64];          // positions as y*8+x, body[0] is the head
  uint8_t length = 3;
  uint8_t food = 0;
  Dir heading = DIR_RIGHT;
  Dir nextHeading = DIR_RIGHT;
  uint8_t difficulty = NORMAL;
  bool wrapEdges = true;
  unsigned long startInterval = 340;
  unsigned long interval = 340;   // ms per step, gets shorter as you eat
  unsigned long lastStep = 0;
  bool ending = false;
  bool hasWon = false;
  unsigned long endingStart = 0;

  bool isBody(uint8_t pos, uint8_t count) const {
    for (uint8_t i = 0; i < count; i++) if (body[i] == pos) return true;
    return false;
  }

  void placeFood() {
    if (length >= 64) return;
    uint8_t pick = random(64 - length);
    for (uint8_t p = 0; p < 64; p++) {
      if (isBody(p, length)) continue;
      if (pick == 0) { food = p; return; }
      pick--;
    }
  }

  uint8_t speedLevel() const {
    unsigned long gained = startInterval - interval;
    uint8_t lvl = 1 + gained / 36;    // goes up every 3 dots
    return lvl > 8 ? 8 : lvl;
  }

  void finish(unsigned long now, bool win) {
    ending = true;
    hasWon = win;
    endingStart = now;
    if (win) { score += 500; Sound::win(); }
    else Sound::bad();
  }

  void step(unsigned long now) {
    heading = nextHeading;
    int x = body[0] % 8;
    int y = body[0] / 8;
    switch (heading) {
      case DIR_UP:    y--; break;
      case DIR_DOWN:  y++; break;
      case DIR_LEFT:  x--; break;
      default:        x++; break;
    }
    if (x < 0 || x > 7 || y < 0 || y > 7) {
      if (!wrapEdges) { finish(now, false); return; }
      x = (x + 8) % 8;
      y = (y + 8) % 8;
    }
    uint8_t head = y * 8 + x;
    bool eating = (head == food);
    // The tail moves out of the way this step unless we're growing.
    if (isBody(head, eating ? length : length - 1)) { finish(now, false); return; }

    if (eating) length++;
    memmove(body + 1, body, length - 1);
    body[0] = head;

    if (eating) {
      score += 10 + 5 * difficulty;
      Sound::eat();
      if (interval > 120) interval -= 12;
      if (length >= 64) { finish(now, true); return; }
      placeFood();
    }
  }

  void draw(unsigned long now, bool showSnake) {
    Matrix::clear();
    if (showSnake) for (uint8_t i = 0; i < length; i++) Matrix::set(body[i] % 8, body[i] / 8);
    if (!ending && (now % 400) < 280) Matrix::set(food % 8, food / 8);
  }

  void hud(unsigned long now) {
    Lcd::linef(0, "SNAKE %10lu", (unsigned long)score);
    Lcd::linef(1, "Len %-2u  Speed %u", length, speedLevel());
    Leds::bar(speedLevel());
    Grid::clear();
    Grid::score(score, now);
  }

public:
  const char* name() const override { return "SNAKE"; }
  const uint8_t* icon() const override { return ICON_SNAKE; }
  bool won() const override { return hasWon; }

  void begin(uint8_t diff, unsigned long now) override {
    difficulty = diff > HARD ? (uint8_t)NORMAL : diff;
    score = 0;
    length = 3;
    body[0] = 4 * 8 + 3;
    body[1] = 4 * 8 + 2;
    body[2] = 4 * 8 + 1;
    heading = nextHeading = DIR_RIGHT;
    wrapEdges = (difficulty != HARD);
    const unsigned long speeds[3] = {420, 340, 280};
    startInterval = interval = speeds[difficulty];
    lastStep = now;
    ending = false;
    hasWon = false;
    placeFood();
    Sound::ready();
  }

  bool update(unsigned long now) override {
    if (ending) {
      // Flash the snake a few times, then hand back to the arcade.
      bool show = ((now - endingStart) / 150) % 2 == 0;
      draw(now, show);
      if (hasWon && !show) Matrix::fill();
      hud(now);
      return now - endingStart < 1200;
    }

    Dir d = Controls::dir();
    if (d != DIR_NONE && !isOpposite(d, heading)) nextHeading = d;

    if (now - lastStep >= interval) {
      lastStep = now;
      step(now);
    }
    draw(now, true);
    hud(now);
    return true;
  }
};

}  // namespace

Game* makeSnakeGame() {
  static SnakeGame game;
  return &game;
}
