// 보여 주기의 속: view.cpp(소식과 효과), finale.cpp(마지막 장면), figures.cpp(유닛과 미니언과 몬스터), scenery.cpp(타워, 원판, 배경, 글자)가 함께 쓰는 것
#pragma once
#include <optional>

#include "map.hpp"
#include "render.hpp"
#include "sound.hpp"
#include "view.hpp"

namespace View {
using std::abs, std::atan2, std::cos, std::max, std::min, std::sin, std::string, std::to_string;
using std::floor, std::ceil;
using namespace FXT;
using FXT::STAR; // 유닛의 STAR 는 ::STAR 로 적는다

// ------------------------------------------------ 정해 둔 것
inline const V3 COOL[2] = {{0.16, 0.36, 1.0}, {0.45, 0.66, 1.4}}, WARM[2] = {{1.0, 0.1, 0.08}, {1.5, 0.16, 0.12}};
inline const V3 FOE = {1.7, 0.05, 0.05}, VOID_ = {0.72, 0.17, 1.85}, SHARD = {0.5, 0.14, 1}; // 상대의 공격은 빨강, 균열 몬스터의 공격은 보라(SHARD 는 솟는 수정)
inline const V3 VOID_COL = {0.6, -1, 1}; // 초록이 음수면 셰이더가 공허의 보랏빛으로 칠한다
inline const V3 BOON_COL[4] = {{0.35, 0.65, 1.7}, {1.7, 0.4, 0.25}, {0.45, 1.5, 0.6}, {0.4, 1.3, 1.6}}; // 방어, 공격, 회복, 이동
inline const V3 SOUL = {1.6, 1.05, 0.35}, SOUL_V = {0.75, 0.32, 1.9}, SOUL_W = {1.9, 1.6, 1.15}, HEAL_C = {0.3, 1.35, 0.55}; // 영혼의 금빛, 꼬리에 감기는 보랏빛, 한가운데의 흰빛, 회복의 초록빛
inline const V3 RICH = {1, 0.62, 0.1}, AMBER = {1.5, 0.72, 0.2}, GILT = {1.6, 1.1, 0.4};
constexpr double BEAST_S[4] = {2.35, 2.2, 2, 2.1}, GATE_S = 2.05, GATE_Z = 3.4; // 몬스터의 크기, 돌문의 크기, 문이 균열보다 뒤에 서는 거리
constexpr double K = 0.86, K0 = 1.12, CORE_Y = 5.9, CAM = 31; // 유닛의 크기, 효과의 크기를 맞춘 기준, 본진 수정의 높이, 카메라의 거리
constexpr double GLOW_K = 0.6; // 싸움에서의 빛의 세기
enum FateId { F_ECLIPSE, F_OVER, F_RICH, F_FORCE, F_WARD, F_TITAN, F_SCRAMBLE };
constexpr double BOOM = 2.7, POSE = 4.8; // 마지막 장면: 수정이 터지는 때, 유닛들이 모이는 때
constexpr double LINE_AT[5][2] = {{0, 6.2}, {-2.7, 5.2}, {2.7, 5.2}, {-5.1, 3.9}, {5.1, 3.9}};

/** 색 하나하나에 k 를 곱하고 b 를 더한다 */
inline V3 shade(V3 c, double k, double b = 0) { return {c.x * k + b, c.y * k + b, c.z * k + b}; }

// ------------------------------------------------ 담아 두는 것
struct Obj { int id = 0, p = 0; double x = 0, z = 0, yaw = 0, flash = 0, hot = 0, rec = 0, recA = 0, gone = 0, s = 1, hp = 1, lag = 1, seed = 0; bool hid = false; };
struct Leap { double t, T, h; };
struct Unit : Obj { int k = 0; Motion::Body mo; bool fresh = true, jump = false; double y = 0, real = 0, big = 1, puff = 0, hpLag = 1, vx = 0, vz = 0, toss = 1, fade = 0, busy = 0; std::optional<Leap> leap; };
struct Tower : Obj { double r = 0, max = 1, shield = 0; int lane = -1, open = 0; bool core = false, twin = false, dead = false; };
struct Mob : Obj { int type = 0, k = 0, n = 0; double lun = 0, vx = 0, vz = 0, born = 0; bool was = false, rich = false, hits = false; long no = 0; std::optional<Motion::Body> mo; };
struct Wild : Obj { int kind = 0; double y = 0, max = 1, vx = 0, vz = 0, born = 0, puff = 0, t = 0; bool gone2 = false; long no = 0; Beasts::Body mo; };
struct Missile { double x, z, t = 0, seed = 0, y0 = NAN; long no = 0; };
struct Fallen { double x, z, yaw, s; V3 c; double seed, t; bool rich; };
struct Echo { int k; double x, y, z, s; V3 c; double seed, t, life; Bones b; };
struct Prop { double x, z; V3 c; double s, life, yaw, t, r; };
struct Zone { double x, z, r, yaw, arc; int p; double t, T; };
struct Num { double x, y, z; string text; Color color; double size, life, age, up, side; };
struct Scrap { const char *n; double x, y, z, vx, vz, vy, a, b, w, u, s; V3 c; int k; double r; };
struct Soul { double x, z, x0, z0; int to; double t, bend; bool call = false; };
struct Finale { int id; double x, z; int p; bool win; double t; double fire = 0.5; };
struct Rite { double t = 0, lift = 0, lid = 1, ribs = 0, sky = 0, roll = 0; bool turn = false, hot = false; };
struct FateNow { double yaw = 0, from = 0, to = 0, t = 1, T = 0; int slot = -1; double hot = 0; int last = 0; double sp = 0, lit = 0; bool down = false; };
struct Gate { double k = 0, mark = 0, x = 0, z = 0; Beasts::Body mo; };
struct PostNow { int own = -1; double e = 0, k = 0; };
struct Pos { double x, z, d, p; };
struct Job { double t; bool soft; std::function<void()> f; };

/** 들어온 차례를 지키는 목록. 번호로 찾는다 */
template <class T> struct Flock {
  vector<std::unique_ptr<T>> v;
  size_t hint = 0;
  T *get(int id) {
    const size_t n = v.size();
    for (size_t i = 0; i < n; i++) { const size_t j = hint + i < n ? hint + i : hint + i - n; if (v[j]->id == id) return hint = j + 1 < n ? j + 1 : 0, v[j].get(); }
    return nullptr;
  }
  T *add(T t) { v.push_back(std::make_unique<T>(std::move(t))), hint = 0; return v.back().get(); }
  std::unique_ptr<T> take(int id) {
    for (size_t i = 0; i < v.size(); i++) if (v[i]->id == id) { auto q = std::move(v[i]); v.erase(v.begin() + i), hint = 0; return q; }
    return nullptr;
  }
  template <class F> void drop(F f) { hint = 0, std::erase_if(v, [&](const auto &q) { return f(*q); }); }
  void clear() { v.clear(), hint = 0; }
};

/** 효과 하나. m 방식(0 바닥, 1 화면, 2 두 점), t 종류, life 수명. 크기는 s0 에서 s1 로, 밝기는 처음 in 과 끝 out 의 비율로 오르내린다 */
struct Fx {
  int m = 1, t = 0;
  double x = 0, y = 0.5, z = 0, rot = 0, spin = 0, s0 = 1, s1 = NAN;
  V3 c{1, 1, 1};
  double a = 1, life = 0.5, age = 0, vx = 0, vy = 0, vz = 0, g = 0, dr = 0, in = 0.08, out = 0.6, q1 = dice(), q2 = 0, q3 = 0, ex = 0, ey = 0, ez = 0, sy = 0, trail = 0;
  bool ease = false;
  int tq = -1, follow = -1, stick = -1;
};
/** flat 과 pillar 에 덧붙이는 것 */
struct With { bool ease = false; double spin = 0; int follow = -1; };

/** 지금 화면의 모든 것 */
struct Now {
  double time = 0;
  long tick = 0;
  int me = 0, hand = 1;
  vector<Unit> units;
  vector<Tower> towers;
  Flock<Mob> mobs;
  Flock<Wild> wild;
  std::unordered_map<int, Missile> shots;
  vector<Fallen> bodies;
  vector<Fx> fx;
  vector<Job> jobs;
  vector<Num> nums;
  struct { int id = -1; double am = 0, pop[8]{}; } clip; // 탄창의 마지막 모습: 칸이 다 차는 순간 반짝이게
  vector<Prop> props;
  vector<Echo> echoes;
  vector<Zone> zones;
  vector<double> range;
  vector<V3> spots;
  int gazed = -1; // 들여다보는 곳: -1 없음, 0-4 아군, 5 지도
  double shake = 0, stop = 0, flash = 0;
  V3 flashC{6, 5, 7};
  double hurt = 0, gray = 0, nightK = 0, altarK = 0.1, reachK = 0;
  Camera cam;
  Canvas *g = nullptr;
  SeenP last;
  std::optional<Finale> cine;
  vector<Scrap> wreck;
  std::function<void(const char *)> stage;
  bool snap = true;
  std::optional<Soul> soul;
  double hearth = 0, tilt[2]{0.98, 0}, lift0 = 0, shine = 1; // 집에서 물러난 정도, 마지막 장면에서 기우는 정도와 바라보는 높이, 빛의 세기
  std::optional<Rite> rite;
  bool left0 = false;
  FateNow fate;
  vector<std::unique_ptr<Wild>> corpses;
  vector<int> newborn;
  Gate gate;
  vector<PostNow> posts;
  bool soft = false; // 지금 만드는 효과가 공격의 것인지
};
extern Now N;

// ------------------------------------------------ 효과의 재료 (view.cpp)
inline double sizeOf(const Unit &u) { return K * D.kinds[u.k].size * u.big; }
/** 화면에 보일 만큼 가까운지 */
inline bool close(double x, double z, double m = 1) { return abs(x - N.cam.x) < N.cam.dist * 0.62 * m && abs(z - N.cam.z) < N.cam.dist * 0.5 * m; }
/** 암전 때 빛이 닿는 곳인지 */
bool lit(double x, double z);
void put(Fx e);
void later(double s, std::function<void()> f);
void glow(double x, double y, double z, V3 c, double s = 1, double life = 0.4, double a = 1);
inline void glow(V3 p, V3 c, double s = 1, double life = 0.4, double a = 1) { glow(p.x, p.y, p.z, c, s, life, a); }
void ring(double x, double z, V3 c, double r0, double r1, double life = 0.5, double a = 1, double w = 0.16);
void sparks(double x, double y, double z, V3 c, int n, double sp = 5, double size = 0.07, double life = 0.55, double up = 0.8);
void smoke(double x, double y, double z, V3 c, int n, double r = 0.4, double size = 0.8, double life = 0.9, double a = 0.55);
void motes(double x, double z, V3 c, int n, double r = 0.4, double h = 1.4);
void flat(int t, double x, double z, V3 c, double r0, double r1, double life, double a = 1, With o = {});
void beam(int t, V3 a, V3 b, V3 c, double w, double life, double al = 1);
void pillar(double x, double z, V3 c, double w, double h, double life, double a = 1, With o = {});
void spike(double x, double z, V3 c, double s, double life, double yaw, double at = 0);
void echo(Unit &u, V3 c, double life = 0.35, double x = NAN, double z = NAN);
void say(double x, double y, double z, string text, const char *color = "#fff3d2", double size = 22, double life = 0.95, double up = 1.1, double side = 0);
inline void begin(Unit &u, char name, double hit = 0.25, double stay = 1) { Motion::begin(u.mo, name, hit, stay); }
Obj *body(int id);
void trails(double d);
void effects(double d);
V3 F0(int fate);
inline double mobSize(int t) { return t == 2 ? 0.92 : 0.57; }

inline void quad(int mode, int type, V3 p, double rot, double sx, double sy, V3 c, double a, double q0 = 0, double q1 = 0, double q2 = 0, double q3 = 0, double ex = 0, double ey = 0, double ez = 0) { R::quad(mode, type, p.x, p.y, p.z, rot, sx, sy, c, a, q0, q1, q2, q3, ex, ey, ez); }
inline void light(V3 p, V3 c, double k, double r) { R::light(p.x, p.y, p.z, c, k, r); }

// ------------------------------------------------ figures.cpp
V3 tipAt(const Unit &u);
V3 orbAt(const Unit &u);
V3 headOf(const Wild &b, double x = 0, double y = 0, double z = 0);
void figure(const Seen &v, const UnitSeen &q, double d, double dt, int sel, int mine);
void crowd(const Seen &v, double d, double dt);
void fallen(double d);
void outposts(const Seen &v, double d);
void rift(const Seen &v, double d);
void pack(const Seen &v, double d, double dt);
void bact(const Json &e, bool seen, double pan, double vol);
void missiles(const Seen &v, double d);

// ------------------------------------------------ finale.cpp
struct Shot5 { double x, z, d, p, y, k; };
Shot5 finale(const Seen &v, double d, double dt);
vector<UnitSeen> lineup(const Seen &v);
/** 시작 의식. 없으면 카메라를 맡지 않는다 */
std::optional<Pos> ritual(const Seen &v, double d, double dt, const Pos &base);
Pos hallPose();
Pos flySoul(double dt); // x, z 만 쓴다
void depart(Unit *u, double x, double z, bool dead = false);

// ------------------------------------------------ scenery.cpp
void forts(const Seen &v, double d, int mine);
void crossings();
void altar(const Seen &v, double d, double dt);
void scenery(const Seen &v, double d);
void guide(const Seen &v, const More &more, int mine);
void overlay(const Seen &v, const More &more, double dt);
} // namespace View
