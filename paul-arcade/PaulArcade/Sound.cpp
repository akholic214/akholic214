#include "Sound.h"
#include "Config.h"

namespace {
  const Note* tune = nullptr;
  uint8_t tuneLength = 0;
  uint8_t noteIndex = 0;
  bool playing = false;
  bool muted = false;
  bool toneOn = false;
  unsigned long noteEnd = 0;
  unsigned long toneEnd = 0;
  Note single[1];

  void startNote(unsigned long now) {
    const Note& n = tune[noteIndex];
    noteEnd = now + n.ms;
    if (n.freq > 0) {
      tone(PIN_BUZZER, n.freq);
      toneOn = true;
      // A tiny gap at the end of longer notes so repeated notes don't blur together.
      toneEnd = (n.ms > 40) ? noteEnd - 12 : noteEnd;
    } else {
      noTone(PIN_BUZZER);
      toneOn = false;
      toneEnd = noteEnd;
    }
  }
}

#define PLAY(t) play(t, sizeof(t) / sizeof(t[0]))

void Sound::begin() {
  pinMode(PIN_BUZZER, OUTPUT);
  noTone(PIN_BUZZER);
}

void Sound::play(const Note* t, uint8_t count) {
  if (muted || count == 0) return;
  tune = t;
  tuneLength = count;
  noteIndex = 0;
  playing = true;
  startNote(millis());
}

void Sound::beep(uint16_t freq, uint16_t ms) {
  single[0].freq = freq;
  single[0].ms = ms;
  play(single, 1);
}

void Sound::update() {
  if (!playing) return;
  unsigned long now = millis();
  if (toneOn && (long)(now - toneEnd) >= 0) {
    noTone(PIN_BUZZER);
    toneOn = false;
  }
  if ((long)(now - noteEnd) >= 0) {
    noteIndex++;
    if (noteIndex >= tuneLength) {
      stop();
      return;
    }
    startNote(now);
  }
}

void Sound::stop() {
  playing = false;
  toneOn = false;
  noTone(PIN_BUZZER);
}

void Sound::setMuted(bool m) {
  muted = m;
  if (muted) stop();
}

bool Sound::isMuted() { return muted; }

// ---------------------------------------------------------------------
//  The effects. Each line is {frequency in Hz, milliseconds}.
// ---------------------------------------------------------------------
static const Note T_CLICK[]    = {{1200, 15}};
static const Note T_SELECT[]   = {{880, 60}, {1320, 90}};
static const Note T_BACK[]     = {{660, 60}, {440, 90}};
static const Note T_STARTUP[]  = {{392, 90}, {523, 90}, {659, 90}, {784, 180}, {0, 40}, {659, 90}, {784, 300}};
static const Note T_READY[]    = {{523, 80}, {0, 40}, {523, 80}, {0, 40}, {1047, 160}};
static const Note T_TICK[]     = {{1800, 8}};
static const Note T_DIALTICK[] = {{500, 4}};
static const Note T_DIALCLICK[]= {{2200, 6}, {0, 25}, {2200, 6}};
static const Note T_DIALSUBTLE[]= {{700, 5}};
static const Note T_EAT[]      = {{1047, 40}, {1568, 60}};
static const Note T_OK[]       = {{784, 80}, {988, 120}};
static const Note T_GOOD[]     = {{784, 70}, {1047, 70}, {1319, 130}};
static const Note T_PERFECT[]  = {{1047, 60}, {1319, 60}, {1568, 60}, {2093, 180}};
static const Note T_BAD[]      = {{220, 150}, {165, 260}};
static const Note T_UNLOCK[]   = {{1319, 40}, {0, 30}, {1319, 40}, {0, 30}, {1760, 80}};
static const Note T_SAFEOPEN[] = {{523, 80}, {659, 80}, {784, 80}, {1047, 80}, {1319, 300}};
static const Note T_ALARM[]    = {{880, 200}, {660, 200}, {880, 200}, {660, 200},
                                  {880, 200}, {660, 200}, {880, 200}, {660, 300}};
static const Note T_GAMEOVER[] = {{523, 180}, {392, 180}, {330, 180}, {262, 450}};
static const Note T_WIN[]      = {{523, 100}, {659, 100}, {784, 100}, {1047, 200}, {0, 60},
                                  {784, 100}, {1047, 400}};
static const Note T_HIGHSCORE[]= {{784, 100}, {988, 100}, {1175, 100}, {1568, 200}, {0, 50},
                                  {1175, 100}, {1568, 100}, {2093, 400}};

void Sound::click()       { PLAY(T_CLICK); }
void Sound::select()      { PLAY(T_SELECT); }
void Sound::back()        { PLAY(T_BACK); }
void Sound::startUp()     { PLAY(T_STARTUP); }
void Sound::ready()       { PLAY(T_READY); }
void Sound::tick()        { PLAY(T_TICK); }
void Sound::dialTick()    { PLAY(T_DIALTICK); }
void Sound::dialClick(bool subtle) { if (subtle) PLAY(T_DIALSUBTLE); else PLAY(T_DIALCLICK); }
void Sound::eat()         { PLAY(T_EAT); }
void Sound::ok()          { PLAY(T_OK); }
void Sound::good()        { PLAY(T_GOOD); }
void Sound::perfect()     { PLAY(T_PERFECT); }
void Sound::bad()         { PLAY(T_BAD); }
void Sound::unlock()      { PLAY(T_UNLOCK); }
void Sound::safeOpen()    { PLAY(T_SAFEOPEN); }
void Sound::alarm()       { PLAY(T_ALARM); }
void Sound::gameOver()    { PLAY(T_GAMEOVER); }
void Sound::win()         { PLAY(T_WIN); }
void Sound::highScore()   { PLAY(T_HIGHSCORE); }
