// 몸짓: 다섯 유닛(js/motion.js)과 균열의 몬스터(js/beastmotion.js)의 뼈를 움직인다
#pragma once
#include "art.hpp"

namespace Motion {
struct Knot { double x = 0, y = 0, z = 0, px = 0, py = 0, pz = 0; };
/** 유닛 하나의 움직임을 담는 그릇 */
struct Body {
  int k = 0;
  Pose p{}, from{}, v{};
  double run = 0, ph = 0, t = 0, sp = 1, stay = 1, show = 0, kneel = 0, t0 = 0, wx = 0, wz = 0, yw = 0, ax = 0, az = 0, tn = 0, wy = 0;
  char act = 0;
  Knot a[5], b[5];
  bool fresh = true, posed = false; // posed: 한 번이라도 뼈를 놓았는지
  Bones out{};
  V3 orb;
};
/** 한 걸음에 필요한 것: 자리, 빠르기, 크기, 하고 있는 일 */
struct Step { double dt = 0, time = 0, yaw = 0, x = 0, y = 0, z = 0, vx = 0, vz = 0, s = 1; bool still = false; double show = 0, kneel = 0, limp = 0, rec = 0, ra = 0; bool bare = false; V3 gust; };
Body make(int k);
/** 몸짓을 시작한다. hit 은 맞는 순간까지의 시간(초), stay 는 그 뒤로 이어지는 빠르기 */
void begin(Body &m, char name, double hit = 0.25, double stay = 1);
void step(Body &m, const Step &o);
inline void reset(Body &m) { m.fresh = true, m.act = 0, m.run = 0; }
/** 뼈에 붙은 점이 유닛에서 얼마나 떨어져 있는지 (크기를 곱하기 전) */
V3 at(const Body &m, int bone, double x = 0, double y = 0, double z = 0);
constexpr int prR = 16;
} // namespace Motion

namespace Beasts {
enum { GOLEM, WYVERN, SHAMAN, HOUND, GATE };
struct Body {
  int id = 0, k = 0;
  Bones out{};
  vector<Joint> p;
  double ph = 0, run = 0, t = 0, sp = 1, t0 = 0, lag[2]{};
  const vector<BeastArt::Frame> *act = nullptr;
  bool fresh = true;
};
struct Step { double dt = 0, time = 0, yaw = 0, vx = 0, vz = 0, s = 1, flat = 0, open = 1; };
Body make(int id);
void begin(Body &m, const string &name, double hit = 0.6);
void step(Body &m, const Step &o);
V3 at(const Body &m, std::string_view bone, double x = 0, double y = 0, double z = 0);
} // namespace Beasts
