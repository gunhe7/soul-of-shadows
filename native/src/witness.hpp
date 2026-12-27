// 대전의 증인: 방장의 컴퓨터가 규칙대로 셈했는지 참가자의 컴퓨터가 대전이 끝난 뒤 처음부터 되짚어 본다.
//   - 시작하기 전에 방장은 비밀 열쇠를 봉인(해시)해서 건네고, 참가자는 소금을 건넨다. 주사위는 둘을 섞어 정하므로 어느 쪽도 고를 수 없다
//   - 방장은 두 사람의 조작과 시간을 모두 적어, 열쇠로 잠근 채 싸우는 동안 조금씩 보낸다. 상대가 도중에 읽을 수도, 방장이 나중에 고쳐 쓸 수도 없다
//   - 승패가 나면 열쇠를 건넨다. 참가자는 같은 규칙으로 다시 셈해, 그동안 받은 모습과 소식이 그대로 나오는지 견준다
// 그래서 방장이 게임 파일이나 메모리를 고쳐 피해, 체력, 금화, 속도 따위를 바꾸면 드러난다
#pragma once
#include "sim.hpp"
#include "task.hpp"

namespace Witness {
struct Oath { string key, salt, seal; }; // 한 판의 약속. key 는 방장만 알다가 끝나면 알린다
string secret();                       // 짐작할 수 없는 무작위 값
string sealOf(const string &key);
bool sound(const string &secret);      // 모양이 맞는 값인지

/** 대전의 시간을 dt 만큼 돌린다. 방장도 되짚는 쪽도 이것을 쓴다 */
void advance(Sim &s, double dt);
/** 그때의 속사정(체력, 금화, 자리, 쿨타임 따위)을 한데 섞은 값. 참가자에게 보이지 않는 곳에서 고친 것도 드러난다 */
string stamp(const Sim &s);
/** 모습을 보낼 때인지. 1초에 서른 번 */
struct Pulse { double t = 0; bool operator()(double dt) { if ((t -= dt) > 0) return false; t = 0.033; return true; } };

/** 방장이 적는 기록 */
struct Tape {
  Tape(const Oath &o, const Json &names);
  std::unique_ptr<Sim> sim();              // 이 약속의 주사위로 도는 규칙
  Json act(int p, const char *what, int q, Json a); // 조작을 적고, 적은 그대로를 돌려준다. what: "c" 조작들, "a" 준비 화면. q = 참가자가 매긴 번호
  double beat(double dt);                  // 흐른 시간을 적고, 적은 그대로를 돌려준다
  string page(const Sim &s);               // 보낼 만큼 모였으면 잠근 기록. 없으면 빈 글
  Json open(const Sim &s);                 // 끝났다: 열쇠와 남은 기록. 이 뒤로는 적지 않는다
  bool shut = false;
private:
  string key, salt, plain;
  Json names, ops = Json::array();
  size_t done = 0; // 이미 잠가 보낸 바이트
  double since = 0;
  string lock();
};

/** 참가자가 모으는 것 */
struct Keeper {
  explicit Keeper(const Oath &o) : seal(o.seal), salt(o.salt) {}
  void sent(const char *what, const Json &a); // 내가 보낸 조작
  void saw(int n, const Json &view);          // n 번째 모습
  void heard(const Json &news);               // 소식 한 묶음
  void page(const string &d);
  void open(const Json &o);                   // 방장이 건넨 열쇠
  void lost();                                // 연결이 끊긴 적이 있다
  /** 다른 가닥에서 되짚는다. 맞으면 빈 글, 아니면 까닭 */
  Later<string> judge() const;
  string check() const; // 바로 되짚는다 (시험용)
  int size() const { return (int)log.size(); }
private:
  struct Mine { uint64_t mark; double at; };
  string seal, salt, key, log, last;
  vector<Mine> mine;
  vector<std::pair<int, uint64_t>> views;
  vector<uint64_t> news;
  double over = 0, cut = -1e18;
};
} // namespace Witness
