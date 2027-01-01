// 그리기 (js/render.js). 물건은 인스턴스로 한꺼번에, 효과는 네모 한 장씩, 마지막에 빛 번짐과 색을 맞춘다
#pragma once
#include <functional>
#include "gl.hpp"

/** 흐르는 시간(ms). 시험할 때는 정해 준 시간으로 바꾼다 */
extern double (*nowMs)();

namespace R {
constexpr int ROWS = 56, BONES = 30, IF = 20, MAXI = 420, MAXQ = 5600;

struct Cam {
  V3 eye{0, 14, 12}, at, right{1, 0, 0}, up{0, 1, 0}, fwd{0, 0, -1};
  M4 VP;
  bool ready = false;
  double fov = 0.52, dist = 25, pitch = 0.98, lift = 0;
};
struct State { double scale = 1, dpr = 1, ms = 16, fill = 0.5, side = 1, gpu = -1; };
struct Gfx { bool autoRes = true; double res = 1; int shadow = 2048; bool refl = true, bloom = true; int aa = 4; };
struct Light { double x, y, z; V3 c; double k, r, w = 0; };
struct Lamp { int n = 0; float P[64]{}, C[48]{}; };

/** 물건 하나 */
struct Thing { double x = 0, y = 0, z = 0, s = 1; V3 c{1, 1, 1}; double seed = 0, yaw = 0, pitch = 0, roll = 0, sq = 1, flash = 0, dz = 0, real = 0, ghost = 0, crown = 0, hot = 0, kind = 0, drag = 0; };
/** 유닛 하나 */
struct Body { double x = 0, y = 0, z = 0, s = 1; V3 c{1, 1, 1}; double seed = 0, flash = 0, dz = 0, real = 0, ghost = 0, hot = 0, sq = 1; };
/** 한 장 전체의 분위기 */
struct Mood { double time = 0, glow = 1, night = 0, altar = 0, gray = 0, hurt = 0, shift = 0, lid = 1; V3 altarCol{1, 1, 1}, tint, flame{0.5, 0.2, 1.3}; vector<V3> spots; std::function<void(double)> hall; double veil = 0; }; // hall 은 홈의 배경을 veil 만큼 덮어 그리는 일. veil 이 1 이면 맵은 그리지 않는다

extern Cam cam;
extern State state;
extern Gfx gfx;
extern int W, H;           // 그리는 크기(점)
extern double viewW, viewH; // 창의 크기

void init(const Pack &pack);
void size(double w, double h, double ratio, bool force = false);
void quality(const Gfx &q);
int mesh(std::string_view name); // 이름 -> 번호 (없으면 -1)
void inst(int id, const Thing &o);
inline void inst(std::string_view name, const Thing &o) { inst(mesh(name), o); }
void hero(int k, const Body &o, const float *bones); // bones = 뼈마다 3x4
void quad(int mode, int type, double x, double y, double z, double rot, double sx, double sy, V3 c, double a, double q0 = 0, double q1 = 0, double q2 = 0, double q3 = 0, double ex = 0, double ey = 0, double ez = 0);
bool near(double x, double y, double z, double r); // 반지름 r 인 공이 화면에 걸치는지
void light(double x, double y, double z, V3 c, double k, double r);
void look(double x, double z, double dist, double dx = 0, double dy = 0);
V3 ground(double px, double py, double y = 0.4); // 화면 자리 -> 높이 y 의 바닥
V3 screen(double x, double y, double z);         // z 에 w
/** 한 장을 그려 target 에 남긴다 (0 = 창) */
void frame(const Mood &m, GLuint target = 0);
void pace(double ms, double wish);
/** 메뉴의 그림판에 세우는 유닛 하나. x y w h 는 판에서 차지할 자리(왼쪽 아래에서 잰 점), pan 은 카메라가 옆으로 돈 정도 */
struct Stand { int k = 0; const float *bones = nullptr; double x = 0, y = 0, w = 1, h = 1, s = 1, pan = 0, lit = 1, on = 0, dz = 0, alpha = 1; };
/** 차례대로 target 에 겹쳐 그린다. w h 는 하나를 그리는 크기(점) */
void stands(const vector<Stand> &list, GLuint target, int w, int h, double time);
const Program &program(const string &name);
Program build(const char *vs, const char *fs);
void whole(); // 화면을 덮는 세모 하나
const Tex &orbTex();
} // namespace R

/** 가운데 섬의 공용 원판 (js/wheelart.js) */
namespace Wheel {
constexpr int HOLES = 7;
constexpr double STEP = TAU / HOLES, SLOT_R = 0.585, ORB_Y = 0.08;
struct State {
  double yaw = 0, now = 0;
  int slot = -1;
  double lit = 0, live = 0, flare = 0;
  int stud = -1, seatHole = -1;
  double seatT = 0;
  V3 seatGlow{1, 1, 1};
  bool show = false;
  double lift = 0;
  struct Fly { double x, y, z, s; };
  bool up[HOLES]{}; // 구슬이 자리를 떠나 떠 있는지
  Fly fly[HOLES]{};
};
extern State S;
struct Claw { double ext = 0.3, open = 0.3, twist = 0; };
extern Claw claws[HOLES];
struct Turn { double yaw = 0; int slot = -1; bool lit = false, turning = false; int stud = -1; };
void init(const Pack &pack, const Json &meta);
void step(double dt, const Turn &o);
void seat(int h, V3 glow);
void body(const R::Lamp &L, const M4 &lightVP, GLuint shadow, double k);
void glows(double k);
} // namespace Wheel
