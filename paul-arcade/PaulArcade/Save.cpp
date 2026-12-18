#include "Save.h"
#include <EEPROM.h>

namespace {
  const uint32_t SAVE_MAGIC   = 0x50415532;  // "PAU2"
  const uint8_t  SAVE_VERSION = 1;

  void setDefaults() {
    memset(&Save::data, 0, sizeof(Save::data));
    Save::data.magic = SAVE_MAGIC;
    Save::data.version = SAVE_VERSION;
    Save::data.soundOn = 1;
    Save::data.brightness = 3;
    Save::data.difficulty = 1;
    strcpy(Save::data.lastName, "PAU");
    Save::resetScores();
  }
}

SaveData Save::data;

void Save::begin() {
  EEPROM.get(0, data);
  if (data.magic != SAVE_MAGIC || data.version != SAVE_VERSION) {
    setDefaults();
    commit();
  }
  // Make sure nothing odd slipped in.
  if (data.brightness > 15) data.brightness = 3;
  if (data.difficulty > 2) data.difficulty = 1;
  data.lastName[3] = 0;
  for (uint8_t g = 0; g < MAX_GAMES; g++)
    for (uint8_t r = 0; r < TOP_N; r++) data.scores[g][r].name[3] = 0;
}

void Save::commit() {
  EEPROM.put(0, data);   // only bytes that changed are rewritten
}

void Save::resetScores() {
  for (uint8_t g = 0; g < MAX_GAMES; g++) {
    for (uint8_t r = 0; r < TOP_N; r++) {
      strcpy(data.scores[g][r].name, "---");
      data.scores[g][r].score = 0;
    }
  }
}

int Save::rankFor(uint8_t game, uint32_t score) {
  if (score == 0 || game >= MAX_GAMES) return -1;
  for (uint8_t r = 0; r < TOP_N; r++) {
    if (score > data.scores[game][r].score) return r;
  }
  return -1;
}

void Save::addScore(uint8_t game, uint32_t score, const char* name) {
  int r = rankFor(game, score);
  if (r < 0) return;
  for (int i = TOP_N - 1; i > r; i--) data.scores[game][i] = data.scores[game][i - 1];
  strncpy(data.scores[game][r].name, name, 3);
  data.scores[game][r].name[3] = 0;
  data.scores[game][r].score = score;
  commit();
}

const ScoreEntry& Save::entry(uint8_t game, uint8_t rank) {
  if (game >= MAX_GAMES) game = 0;
  if (rank >= TOP_N) rank = 0;
  return data.scores[game][rank];
}
