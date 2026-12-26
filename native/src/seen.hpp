// 내가 볼 수 있는 모습(js/sim.js 의 view). 규칙이나 상대에게서 온 JSON 을 한 번 풀어 담아 두고 화면과 판이 함께 쓴다
#pragma once
#include "data.hpp"

struct OrbAt { int t = 0, l = 1; };
struct UnitSeen {
  int id = 0, p = 0, slot = 0, lv = 0, cs = 0, kda[3]{}, sk[2]{1, 0};
  vector<OrbAt> o;
  bool alive = true, hid = false, mix = false;
  double max = 0, hp = 0, xp = 0, cd[2]{}, down = 0, x = 0, z = 0, yaw = 0, mx = 0, mz = 0;
  bool dash = false, stun = false, root = false, fz = false, slow = false, inv = false, rush = false, emp = false, flu = false, ti = false, gh = false, hide = false, flee = false, call = false;
  int fr = 0;
  double sh = 0, sil = 0, rec = 0, hop = -1, am = 0, ga = 0;
  double big = 0; // 홈과 마지막 장면에서만 정한다
};
struct MobSeen { int id, p, type; double x, z, yaw, hp; int fl, kind; };
struct WildSeen { int id, kind; double x, z, yaw, hp, max; int fl; double hop; };
struct ShotSeen { int id; string kind; int p; double x, z, yaw; };
struct TowerSeen { double hp = 0, max = 1; int to = -1; int open = 0; double shield = 0; };
struct PostSeen { int own = -1, by = -1; double k = 0; bool busy = false; };

struct Seen {
  double t = 0, c = 0, wave = 0;
  string ph, names[2];
  int p = 0, win = -1, kills[2]{};
  bool ready[2]{}, ho = false;
  struct { double in = 0; int k = -1; double spin = 0; } fate;
  double fx[5]{}, bn[2][4]{};
  struct { double gold = 0; vector<OrbAt> bag; int sel = 0; double fly = 0, so = 0; int last = 0; double sp[3]{}, ral = 0; bool shop = false; double cost = 0, v = 0; } me;
  vector<UnitSeen> u;
  vector<int> mm; // 작은 지도의 미니언: x, z, 표시
  vector<MobSeen> m;
  vector<WildSeen> w;
  vector<ShotSeen> s;
  vector<TowerSeen> b;
  vector<PostSeen> po;
  struct { int st = 0; double x = 0, z = 0, left = 0; int kind = -1; } rf;
  static Seen of(const Json &j);
  void mend(int me);
};
/** 상대의 컴퓨터에서 온 소식을 손본다. 쓸 수 없으면 false */
bool fair(Json &e);
using SeenP = std::shared_ptr<const Seen>;
vector<OrbAt> orbsOf(const Json &j);
