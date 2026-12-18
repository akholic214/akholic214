#include "App.h"
#include "Config.h"
#include "Display.h"
#include "Controls.h"
#include "Sound.h"
#include "Save.h"
#include "Game.h"
#include "Icons.h"

namespace {

// ---------------------------------------------------------------------
//  The games, in menu order. Add new ones here.
// ---------------------------------------------------------------------
Game* games[MAX_GAMES];
uint8_t gameCount = 0;

void registerGames() {
  games[gameCount++] = makeNeedleGame();
  games[gameCount++] = makeSnakeGame();
  games[gameCount++] = makeSafeGame();
}

// ---------------------------------------------------------------------
//  Screens the arcade can be on
// ---------------------------------------------------------------------
enum State {
  BOOT, MENU, ATTRACT, PLAYING, PAUSED, GAME_OVER, INITIALS, HALL,
  SETTINGS, TEST_CONTROLS, TEST_SERVO, CONFIRM_RESET
};

State state = BOOT;
unsigned long stateStart = 0;

uint8_t menuIndex = 0;
unsigned long menuMoved = 0;

uint8_t currentGame = 0;
unsigned long pauseStarted = 0;
unsigned long pausedTotal = 0;
int newRank = -1;

char nameEntry[4] = "PAU";
uint8_t nameCursor = 0;
const char LETTERS[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ";
const int LETTER_COUNT = sizeof(LETTERS) - 1;

uint8_t hallGame = 0;
unsigned long hallMoved = 0;

enum SettingItem { S_SOUND, S_BRIGHT, S_DIFFICULTY, S_TEST, S_SERVO, S_RESET, S_BACK, S_COUNT };
const char* const SETTING_NAMES[S_COUNT] = {
  "Sound", "Brightness", "Difficulty", "Controller test", "Servo setup", "Reset scores", "Back"
};
const char* const DIFFICULTY_NAMES[3] = {"EASY", "NORMAL", "HARD"};
uint8_t settingIndex = 0;

int servoAngle = 90;
uint8_t servoPreset = 0;

uint8_t menuCount() { return gameCount + 2; }   // games + Hall of Fame + Settings

void go(State s) {
  state = s;
  stateStart = millis();
  Lcd::clear();
  Matrix::clear();
  Leds::set(0);
  Grid::clear();
}

unsigned long gameClock() { return millis() - pausedTotal; }

// Joystick up/down or the knob, as one number: -1, 0 or +1
int scrollInput(bool leftRightToo) {
  int move = Controls::knobTurned();
  Dir r = Controls::dirRepeat();
  if (r == DIR_DOWN || (leftRightToo && r == DIR_RIGHT)) move++;
  if (r == DIR_UP   || (leftRightToo && r == DIR_LEFT))  move--;
  return move > 0 ? 1 : (move < 0 ? -1 : 0);
}

void startGame(uint8_t index) {
  currentGame = index;
  pausedTotal = 0;
  go(PLAYING);
  games[currentGame]->begin(Save::data.difficulty, gameClock());
}

void finishGame() {
  Game* g = games[currentGame];
  g->end();
  newRank = Save::rankFor(currentGame, g->score);
  if (!g->won()) Sound::gameOver();
  go(GAME_OVER);
}

// =====================================================================
//  BOOT: the splash screen
// =====================================================================
void doBoot(unsigned long now) {
  unsigned long t = now - stateStart;
  Lcd::line(0, "PAUL ARCADE 2.0");
  Lcd::line(1, " MEGA  EDITION");

  Matrix::clear();
  if (t < 640) {
    for (int y = 0; y <= (int)(t / 80) && y < 8; y++) for (int x = 0; x < 8; x++) Matrix::set(x, y);
  } else if (t < 1280) {
    for (int y = (t - 640) / 80; y < 8; y++) for (int x = 0; x < 8; x++) Matrix::set(x, y);
  } else {
    Matrix::icon(ICON_SMILE);
  }
  Leds::bounce(t, 70);
  Grid::clear();
  Grid::scroll("PAUL ARCADE", t);

  if (t > 3200 || (t > 600 && Controls::anyPressed())) {
    Controls::consume();
    go(MENU);
  }
}

// =====================================================================
//  MENU
// =====================================================================
void doMenu(unsigned long now) {
  int move = scrollInput(true);
  if (move != 0) {
    menuIndex = (menuIndex + menuCount() + move) % menuCount();
    menuMoved = now;
    Sound::click();
  }

  const char* title;
  Matrix::clear();
  if (menuIndex < gameCount) {
    Game* g = games[menuIndex];
    title = g->name();
    Lcd::linef(0, "%c%s", Lcd::ARROW, title);
    const ScoreEntry& best = Save::entry(menuIndex, 0);
    if (best.score > 0) Lcd::linef(1, "Best %-6lu %s", (unsigned long)best.score, best.name);
    else Lcd::line(1, "No score yet");
    Matrix::icon(g->icon());
  } else if (menuIndex == gameCount) {
    title = "HALL OF FAME";
    Lcd::linef(0, "%c%s", Lcd::ARROW, title);
    Lcd::line(1, "Top 3 per game");
    Matrix::icon(ICON_TROPHY);
  } else {
    title = "SETTINGS";
    Lcd::linef(0, "%c%s", Lcd::ARROW, title);
    Lcd::line(1, "Sound, tests...");
    Matrix::icon(ICON_GEAR);
  }
  Leds::dot(menuIndex);
  Grid::clear();
  Grid::scroll(title, now - menuMoved);

  if (Controls::selectPressed()) {
    Sound::select();
    if (menuIndex < gameCount) startGame(menuIndex);
    else if (menuIndex == gameCount) { hallGame = 0; hallMoved = now; go(HALL); }
    else { settingIndex = 0; go(SETTINGS); }
    return;
  }

  if (Controls::idleFor() > ATTRACT_AFTER_MS) go(ATTRACT);
}

// =====================================================================
//  ATTRACT: demo mode when nobody's playing
// =====================================================================
uint8_t rainY[8];
uint8_t rainWait[8];
unsigned long rainLast = 0;

void doAttract(unsigned long now) {
  unsigned long t = now - stateStart;

  uint8_t page = (t / 3000) % 3;
  if (page == 0) {
    Lcd::line(0, "PAUL ARCADE 2.0");
    Lcd::line(1, " MEGA  EDITION");
  } else if (page == 1) {
    uint8_t g = (t / 9000) % gameCount;
    const ScoreEntry& best = Save::entry(g, 0);
    Lcd::linef(0, "%s", games[g]->name());
    if (best.score > 0) Lcd::linef(1, "Best %lu %s", (unsigned long)best.score, best.name);
    else Lcd::line(1, "Be the first!");
  } else {
    Lcd::line(0, "  Press A to");
    Lcd::line(1, "     play!");
  }

  // Falling rain on the 8x8
  if (now - rainLast > 90) {
    rainLast = now;
    for (int x = 0; x < 8; x++) {
      if (rainWait[x] > 0) { rainWait[x]--; continue; }
      rainY[x]++;
      if (rainY[x] > 9) { rainY[x] = 0; rainWait[x] = random(0, 12); }
    }
  }
  Matrix::clear();
  for (int x = 0; x < 8; x++) {
    if (rainWait[x] > 0) continue;
    Matrix::set(x, rainY[x]);
    Matrix::set(x, rainY[x] - 1);
  }

  Leds::bounce(t, 90);
  Grid::clear();
  Grid::scroll("PAUL ARCADE 2.0 MEGA EDITION", t);

  if (Controls::anyPressed()) {
    Controls::consume();
    Sound::click();
    go(MENU);
  }
}

// =====================================================================
//  PLAYING and PAUSED
// =====================================================================
void doPlaying() {
  if (Controls::pressed(BTN_START)) {
    pauseStarted = millis();
    Sound::stop();
    Sound::click();
    go(PAUSED);
    return;
  }
  if (!games[currentGame]->update(gameClock())) finishGame();
}

void doPaused() {
  Lcd::line(0, "     PAUSED");
  Lcd::line(1, "A=play  B=quit");
  Matrix::icon(ICON_PAUSE);
  Grid::clear();
  Grid::score(games[currentGame]->score, millis() - stateStart);

  if (Controls::selectPressed() || Controls::pressed(BTN_START)) {
    pausedTotal += millis() - pauseStarted;
    Sound::click();
    go(PLAYING);
  } else if (Controls::pressed(BTN_B)) {
    games[currentGame]->end();
    Sound::back();
    go(MENU);
  }
}

// =====================================================================
//  GAME OVER
// =====================================================================
void doGameOver(unsigned long now) {
  unsigned long t = now - stateStart;
  Game* g = games[currentGame];

  Lcd::line(0, g->won() ? "    YOU WIN!" : "   GAME OVER");
  if (t > 2000 && (t / 1500) % 2 == 0) Lcd::line(1, "A=again  B=menu");
  else Lcd::linef(1, "Score %lu", (unsigned long)g->score);

  Matrix::clear();
  Matrix::scroll(g->won() ? "YOU WIN" : "GAME OVER", t, 1);
  Leds::set((t / 300) % 2 ? 0x55 : 0xAA);
  Grid::clear();
  Grid::score(g->score, t);

  if (t > 1500 && newRank >= 0) {
    strncpy(nameEntry, Save::data.lastName, 3);
    nameEntry[3] = 0;
    nameCursor = 0;
    Sound::highScore();
    go(INITIALS);
    return;
  }
  if (t > 1200 && Controls::selectPressed()) { Sound::select(); startGame(currentGame); return; }
  if (t > 1200 && Controls::pressed(BTN_B)) { Sound::back(); go(MENU); return; }
  if (t > 20000) go(MENU);
}

// =====================================================================
//  INITIALS: put your name on a high score
// =====================================================================
int letterIndex(char c) {
  for (int i = 0; i < LETTER_COUNT; i++) if (LETTERS[i] == c) return i;
  return 0;
}

void doInitials(unsigned long now) {
  unsigned long t = now - stateStart;
  Game* g = games[currentGame];

  int change = Controls::knobTurned();
  Dir r = Controls::dirRepeat();
  if (r == DIR_UP) change++;
  if (r == DIR_DOWN) change--;
  if (change != 0) {
    int i = (letterIndex(nameEntry[nameCursor]) + change + LETTER_COUNT * 4) % LETTER_COUNT;
    nameEntry[nameCursor] = LETTERS[i];
    Sound::click();
  }
  if (r == DIR_RIGHT && nameCursor < 2) { nameCursor++; Sound::click(); }
  if ((r == DIR_LEFT || Controls::pressed(BTN_B)) && nameCursor > 0) { nameCursor--; Sound::click(); }

  if (Controls::selectPressed()) {
    if (nameCursor < 2) {
      nameCursor++;
      Sound::click();
    } else {
      strncpy(Save::data.lastName, nameEntry, 3);
      Save::data.lastName[3] = 0;
      Save::addScore(currentGame, g->score, nameEntry);   // also saves
      Sound::select();
      hallGame = currentGame;
      hallMoved = now;
      go(HALL);
      return;
    }
  }

  Lcd::line(0, "NEW HIGH SCORE!");
  char buf[17];
  snprintf(buf, sizeof(buf), "#%d  %s  %lu", newRank + 1, nameEntry, (unsigned long)g->score);
  if ((t / 250) % 2) buf[4 + nameCursor] = '_';   // blinking cursor
  Lcd::line(1, buf);
  Matrix::icon(ICON_TROPHY);
  Leds::bounce(t, 60);
  Grid::clear();
  Grid::number(newRank + 1);
}

// =====================================================================
//  HALL OF FAME
// =====================================================================
void doHall(unsigned long now) {
  int move = scrollInput(true);
  if (move != 0) {
    hallGame = (hallGame + gameCount + move) % gameCount;
    hallMoved = now;
    Sound::click();
  }
  if (Controls::selectPressed() || Controls::pressed(BTN_B)) { Sound::back(); go(MENU); return; }

  Game* g = games[hallGame];
  uint8_t rank = ((now - hallMoved) / 1500) % TOP_N;
  const ScoreEntry& e = Save::entry(hallGame, rank);
  Lcd::linef(0, "%-15s", g->name());
  Lcd::put(15, 0, Lcd::ARROW);
  if (e.score > 0) Lcd::linef(1, "#%u %s %lu", rank + 1, e.name, (unsigned long)e.score);
  else Lcd::linef(1, "#%u ---", rank + 1);
  Matrix::icon(rank == 0 ? ICON_TROPHY : g->icon());
  Leds::dot(rank);
  Grid::clear();
  Grid::score(e.score, now - hallMoved);

  if (Controls::idleFor() > ATTRACT_AFTER_MS) go(ATTRACT);
}

// =====================================================================
//  SETTINGS
// =====================================================================
void leaveSettings() {
  Save::commit();
  Sound::back();
  go(MENU);
}

void doSettings(unsigned long now) {
  int move = scrollInput(false);
  if (move != 0) {
    settingIndex = (settingIndex + S_COUNT + move) % S_COUNT;
    Sound::click();
  }
  Dir r = Controls::dirRepeat();
  int adjust = (r == DIR_RIGHT) ? 1 : (r == DIR_LEFT ? -1 : 0);
  bool select = Controls::selectPressed();
  SaveData& d = Save::data;

  switch (settingIndex) {
    case S_SOUND:
      if (adjust != 0 || select) {
        d.soundOn = !d.soundOn;
        Sound::setMuted(!d.soundOn);
        Sound::select();
      }
      break;
    case S_BRIGHT:
      if (select) adjust = 1;
      if (adjust != 0) {
        d.brightness = (d.brightness + 16 + adjust) % 16;
        Matrix::setBrightness(d.brightness);
        Sound::click();
      }
      break;
    case S_DIFFICULTY:
      if (select) adjust = 1;
      if (adjust != 0) {
        d.difficulty = (d.difficulty + 3 + adjust) % 3;
        Sound::click();
      }
      break;
    case S_TEST:
      if (select) { Sound::select(); go(TEST_CONTROLS); return; }
      break;
    case S_SERVO:
      if (select) {
        servoAngle = 90;
        servoPreset = 0;
        Needle::angle(servoAngle);
        Sound::select();
        go(TEST_SERVO);
        return;
      }
      break;
    case S_RESET:
      if (select) { Sound::click(); go(CONFIRM_RESET); return; }
      break;
    case S_BACK:
      if (select) { leaveSettings(); return; }
      break;
  }
  if (Controls::pressed(BTN_B)) { leaveSettings(); return; }

  Lcd::linef(0, "%c%s", Lcd::ARROW, SETTING_NAMES[settingIndex]);
  switch (settingIndex) {
    case S_SOUND:      Lcd::line(1, d.soundOn ? " ON   (A=change)" : " OFF  (A=change)"); break;
    case S_BRIGHT:     Lcd::linef(1, " %u of 15", d.brightness); break;
    case S_DIFFICULTY: Lcd::linef(1, " %s", DIFFICULTY_NAMES[d.difficulty]); break;
    default:           Lcd::line(1, " Press A"); break;
  }

  if (settingIndex == S_BRIGHT) Matrix::fill();   // so you can see the brightness
  else Matrix::icon(ICON_GEAR);
  Leds::dot(settingIndex);
  Grid::clear();
  Grid::number(settingIndex + 1);
  (void)now;
}

void doConfirmReset() {
  Lcd::line(0, "Reset scores?");
  Lcd::line(1, "A=yes   B=no");
  Matrix::icon(ICON_CROSS);
  if (Controls::selectPressed()) {
    Save::resetScores();
    Save::commit();
    Sound::bad();
    go(SETTINGS);
  } else if (Controls::pressed(BTN_B)) {
    Sound::back();
    go(SETTINGS);
  }
}

// =====================================================================
//  CONTROLLER TEST
// =====================================================================
void doTestControls(unsigned long now) {
  unsigned long t = now - stateStart;
  if (Controls::anyPressed()) Sound::click();

  Lcd::linef(0, "X%+4d Y%+4d K%3ld", Controls::x(), Controls::y(), Controls::knob() % 1000);
  if (t < 2500) Lcd::line(1, "Hold B to exit");
  else Lcd::linef(1, "BTN %4d %s", Controls::rawButtons(), Controls::buttonName(Controls::current()));

  // The 8x8 shows the stick as a dot, or the letter of the button held.
  Matrix::clear();
  Button b = Controls::current();
  if (b == BTN_A) Matrix::centredText("A");
  else if (b == BTN_B) Matrix::centredText("B");
  else if (b == BTN_START) Matrix::centredText("S");
  else if (b == BTN_CLICK) Matrix::centredText("C");
  else {
    int mx = map(Controls::x(), -512, 512, 0, 7);
    int my = map(Controls::y(), -512, 512, 0, 7);
    Matrix::set(mx, my);
  }
  long k = Controls::knob() % LED_COUNT;
  if (k < 0) k += LED_COUNT;
  Leds::dot(k);
  Grid::clear();
  Grid::number(Controls::knob() % 1000);

  if (Controls::heldFor(BTN_B) > 1000) { Sound::back(); go(SETTINGS); }
}

// =====================================================================
//  SERVO SETUP
// =====================================================================
void doTestServo(unsigned long now) {
  unsigned long t = now - stateStart;
  int change = Controls::knobTurned();
  Dir r = Controls::dirRepeat();
  if (r == DIR_RIGHT) change++;
  if (r == DIR_LEFT) change--;
  if (r == DIR_UP) change += 10;
  if (r == DIR_DOWN) change -= 10;
  if (change != 0) {
    servoAngle = constrain(servoAngle + change, 0, 180);
    Sound::click();
  }
  if (Controls::selectPressed()) {
    // A jumps between: middle, dial 0, dial 10
    servoPreset = (servoPreset + 1) % 3;
    if (servoPreset == 0) servoAngle = 90;
    else if (servoPreset == 1) servoAngle = (int)(Needle::angleForDial(0) + 0.5f);
    else servoAngle = (int)(Needle::angleForDial(1) + 0.5f);
    Sound::select();
  }
  Needle::angle(servoAngle);

  const char* label = "";
  if (servoAngle == 90) label = " middle";
  else if (servoAngle == (int)(Needle::angleForDial(0) + 0.5f)) label = " dial 0";
  else if (servoAngle == (int)(Needle::angleForDial(1) + 0.5f)) label = " dial 10";
  Lcd::linef(0, "SERVO %3d%s", servoAngle, label);
  if ((t / 3000) % 2 == 0) Lcd::line(1, "Arm UP at 90");
  else Lcd::line(1, "A=0/5/10  B=back");

  Matrix::icon(ICON_NEEDLE);
  Leds::level(servoAngle, 180);
  Grid::clear();
  Grid::number(servoAngle);

  if (Controls::pressed(BTN_B)) {
    Needle::detach();
    Sound::back();
    go(SETTINGS);
  }
}

}  // namespace

// =====================================================================
//  setup() and loop()
// =====================================================================
void App::setup() {
  Serial.begin(115200);
  Controls::begin();          // first, while nobody is touching the joystick
  Lcd::begin();
  Matrix::begin();            // before the LEDs, so the matrix's select pin is set first
  Leds::begin();
  Grid::begin();
  Sound::begin();
  Save::begin();
  Sound::setMuted(!Save::data.soundOn);
  Matrix::setBrightness(Save::data.brightness);
  randomSeed(analogRead(A3) * 31 + analogRead(A4) * 7 + analogRead(A5) + micros());
  registerGames();
  go(BOOT);
  Sound::startUp();
}

void App::loop() {
  Controls::update();
  Sound::update();
  unsigned long now = millis();

  switch (state) {
    case BOOT:          doBoot(now); break;
    case MENU:          doMenu(now); break;
    case ATTRACT:       doAttract(now); break;
    case PLAYING:       doPlaying(); break;
    case PAUSED:        doPaused(); break;
    case GAME_OVER:     doGameOver(now); break;
    case INITIALS:      doInitials(now); break;
    case HALL:          doHall(now); break;
    case SETTINGS:      doSettings(now); break;
    case TEST_CONTROLS: doTestControls(now); break;
    case TEST_SERVO:    doTestServo(now); break;
    case CONFIRM_RESET: doConfirmReset(); break;
  }

  Matrix::flush();
  Leds::flush();
  Grid::flush();
  Lcd::flush();
}
