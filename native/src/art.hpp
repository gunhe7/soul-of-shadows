// 꾸밈의 표: 자세, 뼈, 구슬의 빛깔, 맵에 놓인 불과 등불과 풀. 모두 꾸러미의 art.json 에서 읽는다 (native/tools/data.mjs 가 웹 게임에서 뽑는다)
#pragma once
#include "data.hpp"

/** 0 에서 1 까지의 무작위 수. 시험할 때는 정해 준 것으로 바꾼다 */
extern double (*dice)();
inline double rnd(double a = 1) { return dice() * a; }
inline double rnd(double a, double b) { return a + dice() * (b - a); }

constexpr int BONES = 30, NP = 39;
using Bones = std::array<float, BONES * 12>;
using Pose = std::array<double, NP>;

struct OrbArt { string id; V3 tint, hot; string s, f; };
struct FateArt { string id; V3 tint, orb[2]; string s, f; };
struct Flame { double x, y, z, s, k, r; int p; };
struct LampAt { double x, y, z, s; bool warm; };
struct Wood { int k; double x, y, z, s, yaw; V3 c; double seed; }; // 숲에 놓인 것. k = kit 의 번호
struct ShopOrb { double x, y, z, r; int n; };
struct Statue { double x, y, z; int p, k; double yaw; };
struct Reed { double x, z, yaw, s, seed, push = 0, a = 0; };
struct RunPose { Pose p; double cyc, hold, reach, lift, kick, wide, bob, roll, sway, swing; };
using Frames = vector<std::pair<double, Pose>>;
struct HeroArt { string id; Pose idle, show, kneel, limp; RunPose run; Frames act[26]; V3 bone[BONES]; double top; };
using Joint = std::array<double, 6>;
struct BeastArt {
  struct Frame { double t; vector<Joint> q; };
  string id;
  vector<string> names;
  vector<V3> bone;
  vector<int> par;
  std::unordered_map<string, vector<Frame>> act;
  double top;
  int at(std::string_view n) const { for (size_t i = 0; i < names.size(); i++) if (names[i] == n) return (int)i; return 0; }
};

struct Art {
  vector<Flame> flames;
  vector<LampAt> lamps;
  vector<ShopOrb> shop;
  vector<LampAt> keepers; // s = 편
  V3 statues[2], gate;
  vector<Statue> heroes;
  vector<Wood> woods;
  struct Kit { string name; double y, r; }; // 모양과 그것을 감싸는 공
  vector<Kit> kit;
  vector<Reed> reeds;
  vector<string> neck;
  double HALL_R, PORT_R, PORT_HOME, ORB_Y;
  OrbArt orbs[ORBN];
  FateArt fates[7];
  HeroArt hero[TEAM];
  BeastArt beast[5];
  void load(const Json &j);
};
extern Art A;

/** 효과 그림의 번호 (js/shaders.js 의 FXT) */
namespace FXT {
enum : int { GLOW, SPARK, SMOKE, ORB, STAR, BLOB, FLAME, CIRCLE = 10, CONE, RECT, RUNE, SHOCK, SLASH, HEX, SCORCH, FRAME, MARK, LASER, BOLT, EYE, ARC, BUBBLE, SWIRL, PILLAR, DOT, SELECT, FOG, RANGE, GROUND, PORTAL, OMEN, DART, DANGER, SLASH_FOE, LANE, POST, COUNT };
}
