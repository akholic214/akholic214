#pragma once
#include <Arduino.h>

// High scores and settings, kept in the R4's memory even when it's unplugged.

const uint8_t MAX_GAMES = 8;   // room for future games
const uint8_t TOP_N     = 3;   // scores kept per game

struct ScoreEntry {
  char     name[4];   // 3 letters + end marker
  uint32_t score;
};

struct SaveData {
  uint32_t   magic;
  uint8_t    version;
  uint8_t    soundOn;
  uint8_t    brightness;   // 0 to 15
  uint8_t    difficulty;   // 0 easy, 1 normal, 2 hard
  char       lastName[4];
  ScoreEntry scores[MAX_GAMES][TOP_N];
};

namespace Save {
  extern SaveData data;
  void begin();                                       // load, or start fresh
  void commit();                                      // write changes to memory
  void resetScores();
  int  rankFor(uint8_t game, uint32_t score);         // 0 = new best, -1 = not a high score
  void addScore(uint8_t game, uint32_t score, const char* name);
  const ScoreEntry& entry(uint8_t game, uint8_t rank);
}
