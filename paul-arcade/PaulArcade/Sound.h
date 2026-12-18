#pragma once
#include <Arduino.h>

// Sound effects and jingles for the PASSIVE buzzer.
// They play in the background, so the games never freeze waiting for a tune.

struct Note {
  uint16_t freq;  // Hz, 0 = silence
  uint16_t ms;    // how long
};

namespace Sound {
  void begin();
  void update();                               // call every loop
  void play(const Note* tune, uint8_t count);  // starts a tune (stops the last one)
  void beep(uint16_t freq, uint16_t ms);
  void stop();
  void setMuted(bool muted);
  bool isMuted();

  // Ready-made effects
  void click();
  void select();
  void back();
  void startUp();
  void ready();
  void tick();
  void dialTick();
  void dialClick(bool subtle);
  void eat();
  void ok();
  void good();
  void perfect();
  void bad();
  void unlock();
  void safeOpen();
  void alarm();
  void gameOver();
  void win();
  void highScore();
}
