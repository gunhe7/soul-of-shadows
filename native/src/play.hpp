// 대전 하나와, 대전을 여는 일이 함께 쓰는 것 (match.cpp, home.cpp)
#pragma once
#include <deque>
#include "net.hpp"
#include "sim.hpp"
#include "witness.hpp"

namespace App {
/** 대전을 여는 데 드는 것 */
struct Start { string level = "보통", mode; LinkP link; string names[2]; std::optional<Rank::Card> foe; Witness::Oath oath; };

/** kind: 'solo' 컴퓨터, 'host' 방장, 'guest' 참가자 */
struct Match : std::enable_shared_from_this<Match> {
  string kind, level, mode, names[2], words[2];
  LinkP link;
  Rank::Card foe;
  int p = 0;
  SeenP v;
  std::unique_ptr<Sim> sim;
  std::unique_ptr<Bot> bot;
  struct Snap { double at; SeenP v; };
  std::deque<Snap> snaps;
  vector<Json> early; // 첫 모습보다 먼저 온 소식
  bool again[2]{}, paused = false, over = false, ready = false, noted = false, alone = false, won = false, teach = false;
  double botT = 0, inkT = 1;
  int held = 0;
  // 사람과 겨루는 대전의 증인 (witness.hpp)
  Witness::Oath oath, next; // 이번 판과 다음 판의 약속
  string voided; // 이 판을 무효로 한 까닭. 결과 화면에 적는다
  std::unique_ptr<Witness::Tape> tape;
  std::unique_ptr<Witness::Keeper> keeper;
  Witness::Pulse pulse;
  int game = 0, shots = 0, asked = 0; // 몇 번째 판인지, 보낸 모습의 수, 보낸 조작의 수
  string inkPh;
  std::unordered_set<string> told;
  Json stat;
  std::optional<Rank::Change> change;

  static std::shared_ptr<Match> open(const string &kind, Start s);
  void got(const Json &m);
  void finale();
  void write(bool win, bool left = false);
  void scene(const char *name);
  static Later<void> left(std::shared_ptr<Match> m, string why);
  void menu();
  void skip();
  void behind() { if (kind == "host") run(0.05, {}); }
  void tick(double dt);
  void close() { if (link) link->close(); }
  bool stops() const { return kind == "solo" && mode != "ranked"; } // 멈출 수 있는 판인지. AI 와 겨루는 경쟁전은 사람과 할 때처럼 멈추지 않는다

private:
  void newSim();
  void arrange(const Json &m);
  void run(double dt, const vector<Json> &list);
  void follow(const vector<Json> &list);
  void hear(const vector<Json> &list);
  void onPrep();
  void onOver(const Json &e);
  void onEnd(int win);
  void askAgain();
  void rematch();
  void hints();
  void once(const char *key, const string &text, double s);
  void leave();
};
extern std::shared_ptr<Match> match;
void clearActs();

Later<void> begin(string kind, Start s);
void find(const string &mode);
Later<bool> online(); // 내 인터넷이 살아 있는지
extern string going;  // 시작하는 중인 대전의 종류
extern bool seeking;  // 상대를 찾는 중인지
bool paired();        // 상대와 이어져 시작을 준비하는 중인지
} // namespace App
