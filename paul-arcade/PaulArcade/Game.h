#pragma once
#include <Arduino.h>

// Every game is a class like this. The arcade handles the menu,
// pausing, game over, high scores and initials, so a game only has
// to play itself.
//
// To add a new game:
//   1. copy one of the Game*.cpp files and change it
//   2. add a makeYourGame() line below
//   3. add it to the list in App.cpp

class Game {
public:
  virtual ~Game() {}
  virtual const char* name() const = 0;          // menu name, up to 15 letters
  virtual const uint8_t* icon() const = 0;       // 8x8 picture for the menu
  virtual void begin(uint8_t difficulty, unsigned long now) = 0;  // start a new game
  virtual bool update(unsigned long now) = 0;    // one frame; return false when it's over
  virtual void end() {}                          // tidy up (e.g. let go of the servo)
  virtual bool won() const { return false; }

  uint32_t score = 0;
};

enum Difficulty : uint8_t { EASY = 0, NORMAL = 1, HARD = 2 };

Game* makeNeedleGame();
Game* makeSnakeGame();
Game* makeSafeGame();
