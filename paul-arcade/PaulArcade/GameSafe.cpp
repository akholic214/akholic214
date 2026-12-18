// =====================================================================
//  SAFE CRACKER
//  The knob is the safe's dial (0 to 39). Turn it slowly and listen:
//  the buzzer makes a different click on the right number.
//  Press A to try the number. Get every number before time runs out.
//  Three wrong tries and the alarm goes off. The servo is the bolt.
//
//  Easy:   the LED bar also gets fuller the closer you are.
//  Normal: you only have the click.
//  Hard:   the click is much harder to hear, and less time.
//  No knob? Joystick left and right turn the dial too.
// =====================================================================
#include "Game.h"
#include "Config.h"
#include "Display.h"
#include "Controls.h"
#include "Sound.h"
#include "Icons.h"

namespace {

const int DIAL_SIZE = 40;

class SafeGame : public Game {
  enum Phase { DIALING, OPENING, ALARM };

  Phase phase = DIALING;
  uint8_t difficulty = NORMAL;
  uint8_t level = 1;
  uint8_t comboLength = 3;
  uint8_t combo[5];
  uint8_t stage = 0;       // how many numbers are done
  uint8_t strikes = 0;
  int dialPos = 0;
  unsigned long safeStart = 0;
  unsigned long timeLimit = 60000;
  unsigned long phaseStart = 0;
  unsigned long wrongFlash = 0;
  uint32_t gained = 0;
  bool timedOut = false;

  static int distance(int a, int b) {
    int d = abs(a - b);
    return d > DIAL_SIZE / 2 ? DIAL_SIZE - d : d;
  }

  // Walk round the edge of the 8x8, clockwise from the top middle.
  static void edgePixel(int i, int& x, int& y) {
    i %= 28;
    if (i < 4)       { x = 4 + i;        y = 0; }
    else if (i < 11) { x = 7;            y = i - 3; }
    else if (i < 18) { x = 7 - (i - 10); y = 7; }
    else if (i < 25) { x = 0;            y = 7 - (i - 17); }
    else             { x = i - 24;       y = 0; }
  }

  unsigned long secondsLeft(unsigned long now) const {
    unsigned long used = now - safeStart;
    return used >= timeLimit ? 0 : (timeLimit - used + 999) / 1000;
  }

  void newSafe(unsigned long now) {
    const uint8_t baseLength[3] = {2, 3, 3};
    const uint8_t secondsPerNumber[3] = {25, 20, 15};
    comboLength = baseLength[difficulty] + (level - 1);
    if (comboLength > 5) comboLength = 5;
    int previous = dialPos;
    for (uint8_t i = 0; i < comboLength; i++) {
      // Each number is well away from the last, so you have to turn.
      do { combo[i] = random(DIAL_SIZE); } while (distance(combo[i], previous) < 6);
      previous = combo[i];
    }
    stage = 0;
    strikes = 0;
    timeLimit = (unsigned long)secondsPerNumber[difficulty] * comboLength * 1000UL;
    safeStart = now;
    phase = DIALING;
    timedOut = false;
    Needle::dial(0);   // bolt shut
    Sound::ready();
  }

  void soundAlarm(unsigned long now, bool outOfTime) {
    timedOut = outOfTime;
    phase = ALARM;
    phaseStart = now;
    Sound::alarm();
  }

  void dialing(unsigned long now) {
    // Turn the dial with the knob, or the joystick.
    int turn = Controls::knobTurned();
    Dir r = Controls::dirRepeat();
    if (r == DIR_RIGHT) turn++;
    if (r == DIR_LEFT) turn--;
    if (turn != 0) {
      dialPos = ((dialPos + turn) % DIAL_SIZE + DIAL_SIZE) % DIAL_SIZE;
      if (dialPos == combo[stage]) Sound::dialClick(difficulty == HARD);
      else Sound::dialTick();
    }

    if (Controls::selectPressed()) {
      if (dialPos == combo[stage]) {
        stage++;
        if (stage >= comboLength) {
          gained = 100UL * level + secondsLeft(now) * 5 + (3 - strikes) * 25;
          score += gained;
          phase = OPENING;
          phaseStart = now;
          Needle::dial(1.0f);   // bolt fully open
          Sound::safeOpen();
          return;
        }
        Needle::dial(0.5f * stage / comboLength);   // bolt slides a bit
        Sound::unlock();
      } else {
        strikes++;
        wrongFlash = now;
        if (strikes >= 3) { soundAlarm(now, false); return; }
        Sound::bad();
      }
    }

    if (now - safeStart >= timeLimit) { soundAlarm(now, true); return; }

    // ----- draw -----
    unsigned long secs = secondsLeft(now);
    Lcd::linef(0, "SAFE %-2u  %3lu sec", level, secs);
    char buf[17];
    snprintf(buf, sizeof(buf), "DIAL %02d ", dialPos);
    uint8_t i = 8;
    for (uint8_t s = 0; s < comboLength; s++) buf[i++] = (s < stage) ? Lcd::UNLOCKED : Lcd::LOCKED;
    while (i < 14) buf[i++] = ' ';
    buf[14] = strikes >= 1 ? 'x' : ' ';
    buf[15] = strikes >= 2 ? 'x' : ' ';
    buf[16] = 0;
    Lcd::line(1, buf);

    Matrix::clear();
    int x, y;
    edgePixel(dialPos * 28 / DIAL_SIZE, x, y);
    Matrix::set(x, y);
    char stageText[3];
    snprintf(stageText, sizeof(stageText), "%u", stage + 1);
    Matrix::text(stageText, 2, 1);

    if (now - wrongFlash < 300 && wrongFlash != 0) {
      Leds::set(0xFF);
    } else if (difficulty == EASY) {
      Leds::bar(LED_COUNT - distance(dialPos, combo[stage]));   // warmer = more LEDs
    } else {
      Leds::level(stage, comboLength);
    }

    Grid::clear();
    Grid::number(secs);
  }

public:
  const char* name() const override { return "SAFE CRACKER"; }
  const uint8_t* icon() const override { return ICON_SAFE; }

  void begin(uint8_t diff, unsigned long now) override {
    difficulty = diff > HARD ? (uint8_t)NORMAL : diff;
    score = 0;
    level = 1;
    dialPos = 0;
    wrongFlash = 0;
    Needle::attach();
    newSafe(now);
  }

  bool update(unsigned long now) override {
    unsigned long t = now - phaseStart;
    switch (phase) {
      case DIALING:
        dialing(now);
        break;

      case OPENING:
        Lcd::linef(0, "SAFE OPEN! +%lu", (unsigned long)gained);
        Lcd::linef(1, "Next: safe %u", level + 1);
        Matrix::icon((t / 200) % 2 ? ICON_STAR : ICON_SAFE);
        Leds::bounce(t, 60);
        Grid::clear();
        Grid::score(score, t);
        if (t > 2500) {
          level++;
          newSafe(now);
        }
        break;

      case ALARM: {
        Lcd::line(0, timedOut ? "TIME UP! ALARM!" : "ALARM! CAUGHT!");
        // Show the code you were after.
        char buf[17] = "";
        for (uint8_t i = 0; i < comboLength; i++) {
          char part[4];
          snprintf(part, sizeof(part), i ? " %02u" : "%02u", combo[i]);
          strncat(buf, part, sizeof(buf) - strlen(buf) - 1);
        }
        Lcd::line(1, buf);
        if ((t / 200) % 2) Matrix::fill(); else Matrix::icon(ICON_CROSS);
        Leds::set((t / 200) % 2 ? 0xFF : 0x00);
        Grid::clear();
        Grid::score(score, t);
        if (t > 3000) return false;
        break;
      }
    }
    return true;
  }

  void end() override {
    Needle::dial(0);
    delay(250);
    Needle::detach();
  }
};

}  // namespace

Game* makeSafeGame() {
  static SafeGame game;
  return &game;
}
