// =====================================================================
//  STOP THE NEEDLE
//  The servo needle sweeps across a paper dial numbered 0 to 10.
//  The screen tells you a number. Hit A to stop the needle on it.
//  The closer you stop, the more points. It gets faster every round.
// =====================================================================
#include "Game.h"
#include "Config.h"
#include "Display.h"
#include "Controls.h"
#include "Sound.h"
#include "Icons.h"

namespace {

class NeedleGame : public Game {
  enum Phase { SHOW, SWEEP, RESULT };

  Phase phase = SHOW;
  unsigned long phaseStart = 0;
  uint8_t difficulty = NORMAL;
  uint8_t roundNum = 0;
  uint8_t lives = 3;
  uint8_t target = 0;
  uint8_t lastTarget = 255;
  float speed = 4;             // dial numbers per second
  float stopPos = 0;
  int lastTick = 0;
  bool hit = false;
  const char* verdict = "";
  uint32_t gained = 0;

  // A back-and-forth wave: 0 up to 10, back down to 0, and so on.
  static float bounce(float u) {
    u = fmodf(u, 20.0f);
    return u <= 10.0f ? u : 20.0f - u;
  }

  float positionAt(unsigned long t) const {
    if ((long)(t - phaseStart) <= 0) return 0;
    return bounce(speed * (t - phaseStart) / 1000.0f);
  }

  static int ledFor(float pos) {
    return (int)(pos / 10.0f * (LED_COUNT - 1) + 0.5f);
  }

  void newRound(unsigned long now) {
    roundNum++;
    do { target = random(0, 11); } while (target == lastTarget);
    lastTarget = target;
    const float base[3] = {3.5f, 5.0f, 6.5f};
    speed = base[difficulty] * (1.0f + 0.12f * (roundNum - 1));
    if (speed > 16.0f) speed = 16.0f;   // the servo can't go much faster
    phase = SHOW;
    phaseStart = now;
    Needle::dial(0);
    Sound::ready();
  }

  void judge() {
    float err = fabsf(stopPos - target);
    uint32_t base;
    if (err <= 0.3f)      { verdict = "PERFECT!"; base = 100; Sound::perfect(); }
    else if (err <= 0.7f) { verdict = "GREAT!";   base = 50;  Sound::good(); }
    else if (err <= 1.2f) { verdict = "GOOD";     base = 20;  Sound::ok(); }
    else                  { verdict = "MISSED";   base = 0;   Sound::bad(); }
    hit = base > 0;
    if (!hit && lives > 0) lives--;
    gained = base + base * (roundNum - 1) / 4;   // later rounds are worth more
    score += gained;
  }

  void drawTarget() {
    char buf[4];
    snprintf(buf, sizeof(buf), "%u", target);
    Matrix::centredText(buf, 1);
  }

  void statusLine() {
    char buf[17];
    uint8_t i = 0;
    for (; i < lives && i < 5; i++) buf[i] = Lcd::HEART;
    for (; i < 6; i++) buf[i] = ' ';
    snprintf(buf + 6, sizeof(buf) - 6, "%10lu", (unsigned long)score);
    Lcd::line(1, buf);
  }

public:
  const char* name() const override { return "STOP THE NEEDLE"; }
  const uint8_t* icon() const override { return ICON_NEEDLE; }

  void begin(uint8_t diff, unsigned long now) override {
    difficulty = diff > HARD ? (uint8_t)NORMAL : diff;
    score = 0;
    roundNum = 0;
    lives = (difficulty == EASY) ? 5 : 3;
    lastTarget = 255;
    Needle::attach();
    newRound(now);
  }

  bool update(unsigned long now) override {
    unsigned long t = now - phaseStart;
    Matrix::clear();
    Grid::clear();

    switch (phase) {
      case SHOW: {
        Needle::dial(0);
        Lcd::linef(0, "ROUND %u", roundNum);
        Lcd::linef(1, "Stop it on %u!", target);
        drawTarget();
        // The target's LED blinks on the bar too.
        if ((t / 150) % 2 == 0) Leds::dot(ledFor(target)); else Leds::set(0);
        Grid::score(score, t);
        if (t >= 1300) {
          phase = SWEEP;
          phaseStart = now;
          lastTick = 0;
        }
        break;
      }

      case SWEEP: {
        float pos = positionAt(now);
        Needle::dial(pos / 10.0f);
        int nearest = (int)(pos + 0.5f);
        if (nearest != lastTick) { lastTick = nearest; Sound::tick(); }

        Lcd::linef(0, "Stop on %-2u  R%u", target, roundNum);
        statusLine();
        drawTarget();
        Matrix::set((int)(pos / 10.0f * 7 + 0.5f), 7);   // needle along the bottom row
        Leds::dot(ledFor(pos));
        Grid::score(score, t);

        bool stopPressed = Controls::selectPressed();
        bool tooSlow = t > 15000;
        if (stopPressed || tooSlow) {
          // Score where the real needle was, which trails the code slightly.
          stopPos = tooSlow ? -100 : positionAt(now - SERVO_LAG_MS);
          judge();
          if (!tooSlow) Needle::dial(stopPos / 10.0f);
          phase = RESULT;
          phaseStart = now;
        }
        break;
      }

      case RESULT: {
        Lcd::line(0, verdict);
        if (hit) {
          Lcd::linef(1, "+%lu points", (unsigned long)gained);
        } else if (stopPos < 0) {
          Lcd::line(1, "Too slow!");
        } else {
          int tenths = (int)(stopPos * 10 + 0.5f);
          Lcd::linef(1, "You got %d.%d", tenths / 10, tenths % 10);
        }
        Matrix::icon(hit ? ICON_TICK : ICON_CROSS);
        if (hit) Leds::set((t / 100) % 2 ? 0xFF : 0x00);
        else     Leds::dot(stopPos < 0 ? -1 : ledFor(stopPos));
        Grid::score(score, t);
        if (t >= 1500) {
          if (lives == 0) return false;
          newRound(now);
        }
        break;
      }
    }
    return true;
  }

  void end() override {
    Needle::dial(0.5f);
    delay(250);          // give the needle time to park in the middle
    Needle::detach();
  }
};

}  // namespace

Game* makeNeedleGame() {
  static NeedleGame game;
  return &game;
}
