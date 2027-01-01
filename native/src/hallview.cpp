// 홈: 영혼의 성소에 선 다섯. 배경은 미리 그린 그림(sanctum.cpp)이고, 그 위에서 불꽃, 먼지, 모래, 영혼이 살아 움직인다
#include "sanctum.hpp"
#include "stage.hpp"

namespace View {
namespace {
const V3 FIRE = {1.9, 0.86, 0.26}, SAND = {1.5, 1.02, 0.5}, MOON = {0.62, 0.58, 1.25};
constexpr double FLY = 0.72, TURN = 0.44; // 영혼이 날아가는 시간, 대전으로 넘어갈 때 맵이 비치기 시작하는 때
struct { double born = 0, lit[TEAM]{}, beat = 0; Tag tag[TEAM]; } H;
struct Flight { int from, to; double t = 0; };
std::optional<Flight> fly;
double hash(double n) { const double v = sin(n * 127.1 + 311.7) * 43758.5453; return v - floor(v); }

V3 chest(int i) { const Sanctum::Spot &s = Sanctum::S.spot[i]; return {s.at.x, s.at.y + 1.32 * s.s, s.at.z + 0.12}; }
/** 받침 위에 눕는 원 */
void disc(int type, const Sanctum::Spot &s, V3 c, double r0, double r1, double life, double a, double spin = 0, double q2 = 0) { put({.m = 0, .t = type, .x = s.at.x, .y = s.at.y + 0.03, .z = s.at.z, .spin = spin, .s0 = r0, .s1 = r1, .c = c, .a = a, .life = life, .in = 0.05, .out = 0.6, .q2 = q2, .ease = true}); }

/** 영혼이 몸을 떠난다 */
void leave(int i) {
  const Sanctum::Spot &s = Sanctum::S.spot[i];
  const V3 p = chest(i);
  disc(SHOCK, s, SOUL, 1.0, 0.1, 0.35, 0.6, 0, 0.12), glow(p, SOUL, 0.85, 0.3, 0.6);
  for (int k = 0; k < 14; k++) { const double a = k * TAU / 14; put({.t = GLOW, .x = p.x + sin(a) * 0.5, .y = s.at.y + 0.2 + rnd(0, 1.5), .z = p.z + cos(a) * 0.4, .s0 = rnd(0.04, 0.09), .s1 = 0.02, .c = k % 2 ? SOUL_V : SOUL, .life = rnd(0.4, 0.9), .vx = -sin(a) * 0.6, .vy = rnd(0.5, 1.3), .vz = -cos(a) * 0.6, .in = 0}); }
}
/** 새 몸에 깃든다: 받침에 문양이 켜지고, 빛이 몸을 타고 오른다 */
void settle(int i) {
  const Sanctum::Spot &s = Sanctum::S.spot[i];
  const V3 p = chest(i);
  H.beat = 1;
  disc(SHOCK, s, SOUL_W, 0.15, 1.15, 0.5, 0.55, 0, 0.1), disc(SHOCK, s, SOUL_V, 0.2, 1.5, 0.8, 0.4, 0, 0.08), disc(RUNE, s, SOUL, 0.3, 0.95, 1.3, 0.5, 1.6, 0.55);
  put({.t = PILLAR, .x = p.x, .y = s.at.y + 1.5, .z = p.z - 0.25, .s0 = 0.55, .c = SOUL, .a = 0.3, .life = 0.7, .sy = 1.9, .ease = true});
  glow(p, SOUL, 1.5, 0.45, 0.55), glow(p, SOUL_W, 0.55, 0.3, 0.8);
  for (int k = 0; k < 34; k++) { const double a = rnd(TAU), r = rnd(0.25, 0.75); put({.t = GLOW, .x = p.x + sin(a) * r, .y = s.at.y + rnd(0.05, 0.7), .z = p.z + cos(a) * r, .s0 = rnd(0.03, 0.08), .s1 = 0.015, .c = k % 3 ? SOUL : SOUL_V, .life = rnd(0.7, 1.9), .vx = cos(a) * 0.5, .vy = rnd(0.6, 1.9), .vz = -sin(a) * 0.5, .dr = 0.8, .in = 0.05}); }
  for (int k = 0; k < 16; k++) { const double a = rnd(TAU); put({.m = 2, .t = SPARK, .x = p.x, .y = p.y, .z = p.z + 0.1, .s0 = rnd(0.012, 0.03), .c = SOUL, .life = rnd(0.35, 0.7), .vx = sin(a) * rnd(0.8, 2.4), .vy = rnd(-0.2, 2.2), .vz = cos(a) * rnd(0.4, 1.4), .g = 4.5, .dr = 1.6, .in = 0, .trail = 0.06}); }
}
/** 두 사람 사이를 앞쪽으로 휘어 나는 영혼 */
void soar(double dt) {
  Flight &f = *fly;
  const V3 a = chest(f.from), b = chest(f.to), d = b - a;
  const double was = clampd(f.t / FLY), t = clampd((f.t += dt) / FLY), l = hypotv(d.x, d.y, d.z), bow = 0.55 + l * 0.16;
  const auto on = [&](double k) { const double e = k * k * (3 - 2 * k), s = sin(e * PI); return V3{a.x + d.x * e, a.y + d.y * e + s * bow * 0.75, a.z + d.z * e + s * bow * 1.25}; };
  const V3 p = on(t);
  quad(1, GLOW, p, 0, 0.95, 0.95, SOUL_V, 0.32), quad(1, GLOW, p, 0, 0.5, 0.5, SOUL, 0.7), quad(1, GLOW, p, 0, 0.2, 0.2, SOUL_W, 1.2), quad(1, FXT::STAR, p, N.time * 4, 0.42, 0.42, SOUL, 0.55);
  const int n = (int)clampd(ceil(l * (t - was) / 0.05), 1, 30);
  for (int i = 1; i <= n; i++) {
    const double k = mix(was, t, (double)i / n), w = k * 15, r = 0.17 * sin(PI * min(1.0, k * 1.1 + 0.05));
    const V3 q = on(k);
    put({.t = GLOW, .x = q.x, .y = q.y, .z = q.z, .s0 = 0.24, .s1 = 0.03, .c = SOUL, .a = 0.22, .life = 0.55, .in = 0}), put({.t = GLOW, .x = q.x, .y = q.y, .z = q.z, .s0 = 0.08, .s1 = 0.015, .c = SOUL_W, .a = 0.5, .life = 0.4, .in = 0});
    for (const int m : {1, -1}) put({.t = GLOW, .x = q.x + cos(w) * r * m, .y = q.y + sin(w) * r * m, .z = q.z, .s0 = 0.09, .s1 = 0.015, .c = m > 0 ? SOUL : SOUL_V, .a = 0.5, .life = 0.85, .vy = 0.06, .in = 0});
    if (i % 4 == 1) put({.t = GLOW, .x = q.x, .y = q.y, .z = q.z, .s0 = rnd(0.02, 0.05), .c = i % 8 > 1 ? SOUL_V : SOUL, .life = rnd(0.7, 1.4), .vx = rnd(-0.4, 0.4), .vy = rnd(-0.3, 0.6), .vz = rnd(-0.3, 0.3), .g = 0.5, .dr = 1, .in = 0});
  }
  if (t >= 1) settle(f.to), fly.reset();
}
/** 촛불, 먼지, 모래: 자리와 때만으로 셈해서 담아 두는 것이 없다 */
void living(double T, double warm, double dim) {
  for (size_t i = 0; i < Sanctum::S.candles.size(); i++) {
    const Sanctum::Candle &c = Sanctum::S.candles[i];
    const double a = i * 1.7, beat = 1 + 0.10 * sin(T * 9.1 + a * 3) + 0.07 * sin(T * 14.7 + a * 5) + 0.10 * sin(T * 2.3 + a), lean = 0.010 * sin(T * 1.9 + a) + 0.006 * sin(T * 5.3 + a * 2), s = c.k * clampd(warm * 1.6 - hash(i * 3.1) * 0.6);
    if (s <= 0.02) continue;
    const double h = 0.060 * s * beat;
    const V3 q = R::screen(c.at.x, c.at.y, c.at.z);
    const double d = dim * (0.25 + 0.75 * Sanctum::shade(q.x / R::viewW, q.y / R::viewH, dim));
    R::quad(1, FLAME, c.at.x + lean * s, c.at.y + h * 0.86, c.at.z + 0.02, lean * 5, 0.034 * s, h, FIRE, d, 0, hash(i * 7.7));
    R::quad(1, GLOW, c.at.x, c.at.y + 0.045 * s, c.at.z + 0.03, 0, 0.075 * s, 0.085 * s, {1.9, 1.05, 0.4}, 0.36 * beat * d);
    R::quad(1, GLOW, c.at.x, c.at.y + 0.05 * s, c.at.z + 0.04, 0, 0.40 * s, 0.40 * s, {1.3, 0.55, 0.16}, 0.10 * beat * d);
  }
  // 떠다니는 먼지: 달빛 줄기 안의 것이 더 밝다. 몇 알은 눈앞을 흐리게 지나간다
  for (int i = 0; i < 120; i++) {
    const double a = hash(i), b = hash(i + 0.31), c = hash(i + 0.67), life = 9 + 8 * c, u = T / life + a, t = u - floor(u), n = floor(u) * 13.7 + i;
    const double x = mix(-6.2, 6.2, hash(n)) + 0.35 * sin(T * 0.23 + i), z = mix(-7.5, 5.5, hash(n + 0.5)) + 0.3 * cos(T * 0.19 + i * 2), y = 0.25 + 4.6 * hash(n + 0.8) + (b > 0.4 ? 0.7 : -0.5) * t, beam = std::exp(-std::pow((x + 0.03 * (10 + z)) / 1.9, 2));
    const double k = sin(t * PI) * (0.55 + 0.45 * sin(T * (1 + c) + i * 2.1)) * (0.16 + 0.62 * beam) * dim;
    R::quad(1, GLOW, x, y, z, 0, mix(0.016, 0.034, c), mix(0.016, 0.034, c), b > 0.72 ? V3{1.5, 0.95, 0.42} : MOON, k * 1.6);
  }
  for (int i = 0; i < 7; i++) { const double u = T / (17 + i) + hash(i + 5.5), t = u - floor(u); R::quad(1, GLOW, mix(-2.4, 2.4, hash(floor(u) * 3.3 + i)) + 0.5 * (t - 0.5), 2.2 + 2.3 * hash(floor(u) * 5.1 + i) + 0.3 * t, 7.1 + 0.5 * hash(i + 9.), 0, 0.10, 0.10, i % 3 ? MOON : V3{1.4, 0.8, 0.34}, 0.075 * sin(t * PI) * dim); }
  // 모래시계의 목을 지나 떨어지는 모래
  const V3 g = Sanctum::S.glass;
  const double s = Sanctum::S.glassS;
  for (int i = 0; i < 16; i++) { const double u = T * 1.35 + i / 16.0, t = u - floor(u); R::quad(1, GLOW, g.x + 0.010 * s * sin(i * 9.), g.y + s * (0.06 - 0.42 * t * (0.55 + 0.45 * t)), g.z + 0.40 * s, 0, 0.028 * s, 0.05 * s, SAND, 0.5 * dim); }
  for (int i = 0; i < 9; i++) { const double u = T * 0.5 + hash(i), t = u - floor(u), a = hash(i + floor(u)) * TAU; R::quad(1, GLOW, g.x + cos(a) * 0.3 * s * t, g.y - s * (0.34 + 0.16 * t * t), g.z + 0.42 * s, 0, 0.018 * s, 0.018 * s, SAND, 0.45 * (1 - t) * dim); }
}
/** 고른 사람: 받침 둘레의 가는 문양과 몸을 감고 오르는 빛 */
void chosen(int i, double T, double k) {
  const Sanctum::Spot &s = Sanctum::S.spot[i];
  R::quad(0, RUNE, s.at.x, s.at.y + 0.07, s.at.z, 0, 0.80, 0.80, SOUL, 0.20 * k, T * 0.22, 0, 0.5);
  for (int q = 0; q < 16; q++) {
    const double u = T / (3.4 + 1.8 * hash(q + 2.2)) + hash(q + 1.1), t = u - floor(u), a = q * 2.4 + t * 2.2, r = 0.78 - 0.16 * t;
    R::quad(1, GLOW, s.at.x + sin(a) * r, s.at.y + 0.05 + 2.05 * t * s.s, s.at.z + cos(a) * r * 0.8, 0, 0.032 * (1 - 0.5 * t), 0.032 * (1 - 0.5 * t), q % 4 ? SOUL : SOUL_V, 0.75 * sin(t * PI) * k);
  }
}
} // namespace

void home(double dt, const Hall &o) {
  const int sel = o.sel;
  const double dive = o.dive, e = dive * dive * (3 - 2 * dive), veil = dive < TURN ? 1 : 1 - smooth(TURN, 0.86, dive);
  N.time += dt, N.tick++;
  if (N.snap) { H = {}, fly.reset(); for (int i = 0; i < TEAM; i++) H.lit[i] = 0; }
  for (int i = (int)N.jobs.size() - 1; i >= 0; i--) if ((N.jobs[i].t -= dt) <= 0) { const Job j = std::move(N.jobs[i]); N.jobs.erase(N.jobs.begin() + i), j.f(); }
  H.born += dt, H.beat = damp(H.beat, 0, 2.2, dt);
  const double warm = smooth(0.1, 2.2, H.born), dim = clampd(1 - dive / TURN);
  for (int i = 0; i < TEAM; i++) H.lit[i] = damp(H.lit[i], i == sel && !fly ? 1 : i == o.over ? 0.34 : 0, i == sel ? 4.5 : 3.2, dt) * (H.born < 0.5 ? 0.4 : 1);

  auto now = std::make_shared<Seen>();
  Seen &v = *now;
  v.ph = "home", v.me.sel = sel, v.me.fly = fly ? 1 : 0;
  for (size_t i = 0; i < D.towers.size(); i++) v.b.push_back({1000, 1000, -1, 1, 0});
  for (int i = 0; i < TEAM; i++) {
    const Sanctum::Spot &s = Sanctum::S.spot[i];
    Unit &u = N.units[i];
    u.x = s.at.x, u.y = s.at.y, u.z = s.at.z, u.yaw = s.yaw;
    UnitSeen q;
    q.id = q.slot = i, q.x = u.x, q.z = u.z, q.hp = q.max = D.kinds[i].hp;
    v.u.push_back(std::move(q));
  }
  N.last = now;
  if (dive && !N.left0) {
    N.left0 = true;
    for (int i = 0; i < TEAM; i++) { // 다섯의 영혼이 모래시계로 빨려 든다
      const V3 a = chest(i), g = Sanctum::S.glass, c = i == sel ? SOUL : V3{0.5, 0.62, 1.8};
      for (int k = 0; k < 22; k++) { const double T = rnd(0.2, TURN * 0.9); put({.t = GLOW, .x = a.x + rnd(-0.35, 0.35), .y = a.y + rnd(-0.9, 0.6), .z = a.z + rnd(-0.2, 0.2), .s0 = rnd(0.03, 0.08), .s1 = 0.015, .c = c, .a = 0.55, .life = T, .vx = (g.x - a.x) / T, .vy = (g.y - a.y) / T, .vz = (g.z - a.z) / T, .in = 0.1, .out = 0.8}); }
    }
  }

  Sanctum::Shot shot{.time = N.time, .mx = o.mx, .my = o.my, .side = -o.side / R::viewW, .dive = min(1.0, dive / 0.86), .warm = warm, .beat = 0.5 * H.beat + 0.5 * smooth(0, 0.5, dive), .flare = 0.42 * smooth(0.1, 0.65, dive)};
  shot.shade = dim;
  for (int i = 0; i < TEAM; i++) shot.lit[i] = H.lit[i];
  N.cam.x = N.cam.z = 0, N.cam.dist = 37;
  Sanctum::aim(shot);
  if (veil >= 1) {
    if (fly) soar(dt);
    living(N.time, warm, dim);
    if (!fly && dim > 0) chosen(sel, N.time, H.lit[sel] * dim);
  }
  for (int i = 0; i < TEAM; i++) { // 이름은 고른 사람과 마우스가 올라간 사람의 머리 위에만 뜬다
    const Sanctum::Spot &s = Sanctum::S.spot[i];
    const V3 p = R::screen(s.at.x, s.at.y + 2.06 * s.s, s.at.z);
    H.tag[i] = {p.x, p.y, damp(H.tag[i].a, (i == sel && !fly) || i == o.over ? smooth(0.5, 1.2, H.born) * clampd(1 - dive * 4) : 0, 9, dt)};
  }
  overlay(v, {.tags = H.tag}, dt);
  if (veil < 1) { // 빛 속에서 맵의 원판이 드러난다. 대전의 첫 장면과 자리가 같다
    Camera &cam = N.cam;
    const Pos at = hallPose();
    cam.x = cam.z = 0, cam.dist = at.d * (1 + 0.22 * (1 - e));
    R::cam.fov = 0.52, R::cam.pitch = at.p, R::cam.lift = N.lift0;
    R::look(cam.x, cam.z + at.z, cam.dist);
    crossings(), forts(v, dt, -1);
  }
  N.fate.yaw += dt * 0.1;
  if (veil < 1) altar(v, dt, dt), scenery(v, dt);
  effects(dt);
  N.snap = false, N.altarK = damp(N.altarK, 0.3, 4, dt);
  R::frame({.time = N.time, .glow = mix(1, 0.62, veil), .altar = N.altarK, .altarCol = {0.45, 0.35, 0.9}, .flame = {0.55, 0.2, 1.35}, .hall = [&](double k) { Sanctum::draw(shot, k); }, .veil = veil}, target);
  R::cam.fov = 0.52;
}
void moveTo(int a, int b) { leave(a), fly = Flight{a, b}; }
/** 홈에서 화면의 (px, py) 에 서 있는 유닛. 겹치면 앞의 사람. 없으면 -1 */
int pickAt(double px, double py) {
  int best = -1;
  double near_ = 1e9;
  for (int i = 0; i < TEAM; i++) {
    const Sanctum::Spot &s = Sanctum::S.spot[i];
    const V3 a = R::screen(s.at.x, s.at.y - 0.25, s.at.z + 0.3), b = R::screen(s.at.x, s.at.y + 2.25 * s.s, s.at.z);
    const double w = (a.y - b.y) * 0.24;
    if (py < a.y && py > b.y && abs(px - (a.x + b.x) / 2) < w && a.z < near_) near_ = a.z, best = i;
  }
  return best;
}
} // namespace View
