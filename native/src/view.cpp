// 소식을 효과로 바꾸는 곳, 그리고 효과의 재료 (js/view.js 의 앞쪽)
#include "stage.hpp"

V3 TEAM_COL[3] = {{0.16, 0.36, 1.0}, {1.0, 0.1, 0.08}, {0.55, 0.16, 1.0}}, TEAM_HOT[3] = {{0.45, 0.66, 1.4}, {1.5, 0.16, 0.12}, {0.95, 0.36, 1.9}};
const char *const BOON_HEX[4] = {"#7fb0ff", "#ff7a5e", "#7dea94", "#7fe6f2"};
V3 orbCol(int t, double k) { const OrbArt &o = A.orbs[t]; return {mix(o.tint.x, o.hot.x, k) * 1.25, mix(o.tint.y, o.hot.y, k) * 1.25, mix(o.tint.z, o.hot.z, k) * 1.25}; }
V3 orbCol(const char *t, double k) { return orbCol(orbOf(t), k); }

namespace View {
Now N;
double ratio = 1;
unsigned target = 0;

/** 유닛, 미니언, 몬스터의 공격에서 나온 효과는 빛을 이만큼 줄인다. 번지는 빛은 많이, 모양을 알리는 선은 조금. 때릴 자리와 상대 탄의 몸은 그대로 둔다 */
static bool attacks(const string &k) {
  static const char *L[] = {"slash", "hit", "cast", "fire", "zone", "boom", "cut", "zap", "heat", "push", "pull", "puff", "ping", "chip", "spire", "bact"};
  for (const char *q : L) if (k == q) return true;
  return false;
}
static double dim(int t) {
  switch (t) {
    case GLOW: case LASER: return 0.4;
    case PILLAR: return 0.45;
    case STAR: return 0.5;
    case DOT: case RUNE: case SWIRL: case ARC: return 0.6;
    case BOLT: return 0.55;
    case SHOCK: return 0.42;
    case SCORCH: return 0.65;
    case GROUND: case SPARK: return 0.7;
    case SLASH: return 0.75;
  }
  return 1;
}

void init(Canvas *over, std::function<void(const char *)> stage) { N.g = over, N.stage = std::move(stage), N.lift0 = R::cam.lift; }
/** keep: 홈에서 이어질 때. 원판의 각도와 흩어지는 연기를 그대로 둔다 */
void reset(int p, bool keep) {
  N.me = p, R::state.side = p ? -1 : 1;
  for (int q = 0; q < 2; q++) TEAM_COL[q] = (q == p ? COOL : WARM)[0], TEAM_HOT[q] = (q == p ? COOL : WARM)[1];
  const double yaw = keep ? N.fate.yaw : 0;
  N.units.clear();
  for (int i = 0; i < TEAM * 2; i++) {
    Unit u;
    u.id = i, u.p = i / TEAM, u.k = i % TEAM, u.mo = Motion::make(i % TEAM), u.seed = std::fmod(i * 7.31, 10) / 10, u.puff = dice();
    N.units.push_back(std::move(u));
  }
  N.towers.clear();
  for (const TowerSpot &s : D.towers) { Tower t; t.id = s.id, t.p = s.p, t.x = s.x, t.z = s.z, t.r = s.r, t.lane = s.lane, t.core = s.core, t.twin = s.twin, t.lag = 0; N.towers.push_back(t); }
  N.fate = {}, N.fate.yaw = yaw;
  N.mobs.clear(), N.shots.clear(), N.wild.clear(), N.newborn.clear(), N.corpses.clear(), N.gate = {}, N.gate.mo = Beasts::make(Beasts::GATE), N.posts.assign(D.posts.size(), {});
  N.bodies.clear(), N.jobs.clear(), N.rite.reset(), N.left0 = false, N.nums.clear(), N.props.clear(), N.echoes.clear(), N.zones.clear(), N.range.assign(D.towers.size(), 0);
  if (!keep) N.fx.clear();
  N.shake = N.stop = N.flash = N.hurt = N.gray = N.nightK = 0, N.cine.reset(), N.soul.reset(), N.last = nullptr, N.wreck.clear(), N.snap = true;
}

// ------------------------------------------------ 효과의 재료
bool lit(double x, double z) {
  if (N.nightK < 0.45) return true;
  for (const V3 &s : N.spots) if (hypotv(x - s.x, z - s.y) < s.z - 0.4) return true;
  return false;
}
bool inView(double x, double z) { const V3 p = R::screen(x, 0.8, z); return p.x > 0 && p.y > 0 && p.x < R::viewW && p.y < R::viewH && lit(x, z); }
double dark() { return N.nightK; }
const Camera &camera() { return N.cam; }
Spot unit(int id) { const Unit &u = N.units[id]; return {u.x, u.z, u.yaw, u.gone}; }

void put(Fx e) {
  if (N.fx.size() > 1700) return;
  if (N.soft) e.a *= dim(e.t);
  N.fx.push_back(e);
}
void later(double s, std::function<void()> f) { N.jobs.push_back({s, N.soft, std::move(f)}); }
void glow(double x, double y, double z, V3 c, double s, double life, double a) { put({.t = GLOW, .x = x, .y = y, .z = z, .s0 = s, .s1 = s * 0.7, .c = c, .a = a, .life = life, .in = 0.05}); }
void ring(double x, double z, V3 c, double r0, double r1, double life, double a, double w) { put({.m = 0, .t = SHOCK, .x = x, .y = 0.07, .z = z, .s0 = r0, .s1 = r1, .c = c, .a = a, .life = life, .in = 0.02, .out = 0.75, .q2 = w, .ease = true}); }
void sparks(double x, double y, double z, V3 c, int n, double sp, double size, double life, double up) {
  for (int i = 0; i < n; i++) {
    const double a = rnd(TAU), v = sp * rnd(0.35, 1), u = rnd(-0.2, 1) * sp * up;
    put({.m = 2, .t = SPARK, .x = x, .y = y, .z = z, .s0 = size * rnd(0.7, 1.4), .c = c, .life = life * rnd(0.6, 1.3), .vx = sin(a) * v, .vy = u, .vz = cos(a) * v, .g = 9, .dr = 1.8, .in = 0, .trail = 0.07});
  }
}
void smoke(double x, double y, double z, V3 c, int n, double r, double size, double life, double a) {
  for (int i = 0; i < n; i++) put({.t = SMOKE, .x = x + rnd(-r, r), .y = y + rnd(0, r), .z = z + rnd(-r, r), .rot = rnd(TAU), .spin = rnd(-0.6, 0.6), .s0 = size * rnd(0.4, 0.8), .s1 = size * rnd(1.2, 1.9), .c = c, .a = a, .life = life * rnd(0.7, 1.3), .vx = rnd(-0.6, 0.6), .vy = rnd(0.2, 0.9), .vz = rnd(-0.6, 0.6)});
}
void motes(double x, double z, V3 c, int n, double r, double h) { for (int i = 0; i < n; i++) put({.t = GLOW, .x = x + rnd(-r, r), .y = rnd(0.2, h), .z = z + rnd(-r, r), .s0 = rnd(0.06, 0.16), .c = c, .life = rnd(0.7, 1.7), .vx = rnd(-0.6, 0.6), .vy = rnd(0.8, 2.6), .vz = rnd(-0.6, 0.6), .dr = 0.6, .in = 0.02}); }
void flat(int t, double x, double z, V3 c, double r0, double r1, double life, double a, With o) { put({.m = 0, .t = t, .x = x, .y = 0.06, .z = z, .spin = o.spin, .s0 = r0, .s1 = r1, .c = c, .a = a, .life = life, .ease = o.ease, .follow = o.follow}); }
void beam(int t, V3 a, V3 b, V3 c, double w, double life, double al) { put({.m = 2, .t = t, .x = a.x, .y = a.y, .z = a.z, .s0 = w, .s1 = w * 0.4, .c = c, .a = al, .life = life, .in = 0.02, .out = 0.7, .ex = b.x, .ey = b.y, .ez = b.z}); }
void pillar(double x, double z, V3 c, double w, double h, double life, double a, With o) { put({.t = PILLAR, .x = x, .y = h * 0.86, .z = z, .spin = o.spin, .s0 = w, .c = c, .a = a, .life = life, .sy = h, .ease = o.ease, .follow = o.follow}); }

/** 구슬이 떠올라 빛나며 유닛에게 스며든다 */
static void orbRise(int orb, int id, double life = 0.7) {
  const Unit &u = N.units[id];
  const V3 c = orbCol(orb);
  put({.t = ORB, .x = u.x, .y = 1.5, .z = u.z, .s0 = 0.12, .s1 = 0.56, .c = c, .a = 1, .life = life, .vy = 1.7, .dr = 3, .in = 0.12, .out = 0.8, .q2 = 1.1, .ease = true, .tq = orb, .stick = id});
  flat(RUNE, u.x, u.z, c, 0.4, 1.5, life + 0.25, 0.9, {.ease = true, .spin = 1.4, .follow = id});
  later(life * 0.92, [c, id] { const Unit &u = N.units[id]; sparks(u.x, 2, u.z, c, 12, 3.4, 0.05, 0.5), glow(u.x, 1.6, u.z, c, 1.7, 0.3, 0.9); });
}
/** 구슬이 [받는 유닛, 준 유닛] 사이를 포물선으로 날아간다. 보이지 않는 유닛의 자리는 드러내지 않는다 */
static void trade(const Json &list, V3 c) {
  const SeenP V0 = N.last;
  const auto on = [&](int id) { return V0 && id < (int)V0->u.size() && V0->u[id].alive && !V0->u[id].hid && close(N.units[id].x, N.units[id].z, 1.6); };
  for (const Json &two : list.arr) {
    const int to = two[0].i(), from = two[1].i();
    if (!on(to)) continue;
    const Unit &b = N.units[to];
    const double T = 0.75;
    ring(b.x, b.z, c, 1.7, 0.3, 0.45, 0.9), motes(b.x, b.z, c, 8);
    if (on(from)) for (size_t i = 0; i < min<size_t>(2, V0->u[from].o.size()); i++) {
      const Unit &a = N.units[from];
      const double g = 13;
      const int t = V0->u[from].o[i].t;
      put({.t = ORB, .x = a.x, .y = 1.5, .z = a.z, .s0 = 0.3, .s1 = 0.3, .c = orbCol(t), .life = T, .vx = (b.x - a.x) / T, .vy = (g * T) / 2 + i * 0.6, .vz = (b.z - a.z) / T, .g = g, .in = 0.02, .out = 0.95, .q2 = 1.2, .tq = t});
    }
    later(T, [c, to] { const Unit &b = N.units[to]; glow(b.x, 1.5, b.z, c, 1.8, 0.35), flat(RUNE, b.x, b.z, c, 0.4, 1.5, 0.8, 0.9, {.ease = true, .spin = -2, .follow = to}), sparks(b.x, 1.5, b.z, c, 9, 3.4, 0.05, 0.45); });
  }
}
/** 몸이 지나간 자리에 남는 잔상 */
void echo(Unit &u, V3 c, double life, double x, double z) {
  if (x != x) x = u.x;
  if (z != z) z = u.z;
  if (N.echoes.size() > 14 || u.gone || u.hid || !close(x, z)) return;
  N.echoes.push_back({u.k, x, u.y, z, sizeOf(u), c, u.seed, 0, life, u.mo.out});
}
/** 땅에서 솟았다 가라앉는 수정 */
void spike(double x, double z, V3 c, double s, double life, double yaw, double at) { if (N.props.size() < 90) N.props.push_back({x, z, c, s, life, yaw, -at, dice()}); }
void trails(double d) {
  static const int crystal = R::mesh("crystal");
  for (size_t i = N.echoes.size(); i--;) {
    Echo &e = N.echoes[i];
    if ((e.t += d) > e.life) { N.echoes.erase(N.echoes.begin() + i); continue; }
    const double k = e.t / e.life;
    R::hero(e.k, {.x = e.x, .y = e.y, .z = e.z, .s = e.s, .c = e.c, .seed = e.seed, .flash = 0.5 * (1 - k), .ghost = 0.5 + 0.49 * k, .hot = 1}, e.b.data());
  }
  for (size_t i = N.props.size(); i--;) {
    Prop &e = N.props[i];
    if ((e.t += d) > e.life) { N.props.erase(N.props.begin() + i); continue; }
    if (e.t < 0) continue;
    const double up = min(1.0, e.t / 0.1), k = smooth(e.life - 0.35, e.life, e.t);
    R::inst(crystal, {.x = e.x, .y = -1.3 * e.s * (1 - up) - 1.2 * e.s * k * k, .z = e.z, .s = e.s, .c = e.c, .seed = e.r, .yaw = e.yaw, .pitch = 0.24 * (e.r - 0.2), .hot = 1 - k, .kind = 3});
  }
  for (size_t i = N.zones.size(); i--;) {
    Zone &e = N.zones[i];
    const V3 c = TEAM_HOT[e.p];
    const double k = clampd((e.t += d) / e.T);
    if (e.t > e.T) { N.zones.erase(N.zones.begin() + i); continue; }
    if (e.p != N.me) { // 상대와 몬스터가 때릴 자리: 어두운 바닥에 붉은(몬스터는 보랏빛) 테두리, 안쪽부터 차오른다
      R::quad(0, DANGER, e.x, 0.055, e.z, e.yaw, e.r, e.r, e.p > 1 ? VOID_ : FOE, 1, k, 0, e.arc);
      continue;
    }
    R::quad(0, CIRCLE, e.x, 0.055, e.z, 0, e.r, e.r, c, 0.7, k), R::quad(0, RUNE, e.x, 0.06, e.z, 0, e.r * 0.96, e.r * 0.96, c, 0.25 + 0.3 * k, N.time * 1.6 + k * 2);
    R::light(e.x, 0.8, e.z, c, 0.5 + 1.2 * k, 5);
  }
}
/** 두 자리 사이에 선을 긋는 베기 */
static void slit(Pt a, Pt b, double y, V3 c, double w = 0.34, double life = 0.24) { beam(LASER, {a.x, y, a.z}, {b.x, y, b.z}, c, w, life, 1.1), beam(LASER, {a.x, y, a.z}, {b.x, y, b.z}, {1.6, 1.6, 1.7}, w * 0.3, life * 0.8, 1); }
static void crescent(const Unit &u, double yaw, double r, double arc, V3 c, double dir = 1, double life = 0.26, double y = 0.8, double a = 1) { put({.m = 0, .t = u.p == N.me ? SLASH : SLASH_FOE, .x = u.x, .y = y, .z = u.z, .rot = yaw, .s0 = r, .s1 = r * 1.08, .c = c, .a = a, .life = life, .in = 0, .out = 0.45, .q2 = arc, .q3 = dir, .follow = u.id}); }
/** side: 체력바를 가리지 않게 옆으로 비키는 쪽 */
void say(double x, double y, double z, string text, const char *color, double size, double life, double up, double side) { if (N.nums.size() < 90) N.nums.push_back({x + rnd(-0.12, 0.12), y, z, std::move(text), css(color), size, life, 0, up, side}); }

void effects(double d) {
  const size_t n = N.fx.size();
  for (size_t i = n; i--;) {
    Fx &e = N.fx[i];
    if ((e.age += d) >= e.life) { e.m = -1; continue; }
    const double t = e.age / e.life, w = e.ease ? 1 - std::pow(1 - t, 3) : t, sz = e.s1 != e.s1 ? e.s0 : mix(e.s0, e.s1, w);
    const double k = min(1.0, e.in ? t / e.in : 1) * (1 - smooth(e.out, 1, t)) * e.a, fr = std::exp(-e.dr * d);
    e.vx *= fr, e.vz *= fr, e.vy = e.vy * fr - e.g * d;
    e.x += e.vx * d, e.y += e.vy * d, e.z += e.vz * d;
    if (e.g && e.y < 0.04 && e.y > -0.4) e.y = 0.04, e.vy *= -0.35;
    if (e.follow >= 0) e.x = N.units[e.follow].x, e.z = N.units[e.follow].z;
    if (e.stick >= 0) e.x = N.units[e.stick].x, e.z = N.units[e.stick].z;
    const double rot = e.rot + e.spin * e.age, q0 = e.tq >= 0 ? 0 : e.t == RUNE ? e.age * (e.spin ? e.spin : 1) : t;
    if (e.m == 2) {
      const double T = e.trail;
      if (T) R::quad(2, e.t, e.x - e.vx * T, e.y - e.vy * T, e.z - e.vz * T, 0, sz, sz, e.c, k, 0, 0, 0, 0, e.x, e.y, e.z);
      else R::quad(2, e.t, e.x, e.y, e.z, 0, sz, sz, e.c, k, t, e.q1, 0, 0, e.ex, e.ey, e.ez);
    } else R::quad(e.m, e.t, e.x, e.y, e.z, e.t == RUNE && e.m == 0 ? 0 : rot, sz, e.sy ? e.sy : sz, e.c, k, q0, e.tq >= 0 ? e.tq : e.q1, e.q2, e.q3);
    if ((e.t == GLOW || e.t == LASER || e.t == PILLAR) && sz > 0.6) R::light(e.x, clampd(e.y, 0.4, 2.4), e.z, e.c, 2.4 * k, 4.5);
  }
  std::erase_if(N.fx, [](const Fx &e) { return e.m < 0; });
}

// ------------------------------------------------ 소식
Obj *body(int id) {
  if (id < 0) return nullptr;
  if (id < 10) return &N.units[id];
  if (id < 30) return id - 10 < (int)N.towers.size() ? &N.towers[id - 10] : nullptr;
  return id < 100 ? (Obj *)N.wild.get(id) : (Obj *)N.mobs.get(id);
}
static double shakeUp(double k) { return N.shake = max(N.shake, k); }
static void tell(const Json &e, const string &k);
void hear(const Json &e) { const string &k = e["k"].str; N.soft = attacks(k), tell(e, k), N.soft = false; }

/** 스킬이 나가는 순간 */
static void fired(const Json &e, double x, double z, double pan, double vol, int mineId) {
  const int id = e["id"].i();
  Unit &u = N.units[id];
  const string &s = e["s"].str;
  const V3 c = TEAM_HOT[u.p], dim = TEAM_COL[u.p];
  const double yaw = e["yaw"].n(), sx = sin(yaw), cz = cos(yaw);
  const bool mine = id == mineId;
  const auto on = [=](double r) { return Pt{x + sx * r, z + cz * r}; };
  if (mine) shakeUp(s == "r" ? 0.45 : 0.16);
  Sound::skill(D.kinds[u.k].id, s.c_str(), pan, vol * (mine ? 1 : 0.5));
  switch (u.k * 2 + (s == "r")) {
    case GUARD * 2:
      ring(x, z, c, 0.4, 2, 0.45, 1);
      for (int i = 0; i < 6; i++) later(i * 0.05, [=] { Unit &u = N.units[id]; echo(u, TEAM_COL[u.p], 0.28), smoke(u.x, 0.1, u.z, {0.24, 0.2, 0.42}, 2, 0.3, 0.8, 0.6, 0.6), glow(u.x + sx * 0.7, 1, u.z + cz * 0.7, c, 1.6, 0.2, 0.7); });
      break;
    case GUARD * 2 + 1:
      for (int i = 0; i < 3; i++) later(i * 0.07, [=, foe = u.p != N.me] { ring(x, z, i || foe ? c : V3{1.5, 1.2, 0.7}, 0.4, 4.6 - i * 0.6, 0.55, 1.3, 0.2); });
      for (int i = 0; i < 14; i++) { const double a = (i * TAU) / 14; spike(x + sin(a) * 4, z + cos(a) * 4, dim * 0.7, 1.25, 1.5, a, 0.05 + i * 0.012); }
      pillar(x, z, c, 1.6, 4, 0.8, 1.2), flat(SCORCH, x, z, c, 3.4, 3.4, 2.4, 1), smoke(x, 0.2, z, {0.24, 0.2, 0.42}, 16, 2.2, 1.4, 1.2, 0.8), sparks(x, 0.4, z, c, 34, 10, 0.1, 0.8), shakeUp(0.6 * vol);
      break;
    case BLADE * 2:
      slit(on(-0.4), on(4.4), 0.8, c, 0.5, 0.32);
      for (int i = 0; i < 5; i++) later(i * 0.035, [=] { Unit &u = N.units[id]; echo(u, TEAM_COL[u.p], 0.3), crescent(u, yaw + (i % 2 ? 0.5 : -0.5), 1.9, 1.3, c, i % 2 ? 1 : -1, 0.22, 0.6 + i * 0.1); });
      break;
    case BLADE * 2 + 1: case ROGUE * 2 + 1: glow(x, 1, z, c, 2.4, 0.25), smoke(x, 0.4, z, dim * 0.3, 8, 0.5, 1, 0.7, 0.8); break;
    case MAGE * 2: glow(e["tx"].n(), 0.6, e["tz"].n(), c, 2, 0.4), beam(LASER, orbAt(u), {e["tx"].n(), 0.2, e["tz"].n()}, c, 0.12, 0.3, 0.8); break;
    case MAGE * 2 + 1: {
      const V3 o = tipAt(u), h = shade(c, 0.5, 0.8);
      const double far_ = 14.4 * min(1.0, wallAt(x, z, x + sx * 14.4, z + cz * 14.4));
      const V3 b = {x + sx * far_, 1, z + cz * far_};
      if (u.p != N.me) beam(DART, o, b, FOE, 1.25, 0.42);
      beam(LASER, o, b, c, 2.4, 0.55, 1.4), beam(LASER, o, b, h, 1.0, 0.45, 1.5), beam(BOLT, o, b, h, 1.7, 0.4, 1.2);
      for (int i = 0; i < 12; i++) {
        const double r = 1 + i * 1.12;
        if (r > far_) break;
        const double px = x + sx * r, pz = z + cz * r;
        ring(px, pz, c, 0.3, 1.5, 0.5, 0.6), sparks(px, 0.8, pz, c, 5, 6, 0.08);
        if (i % 2) smoke(px, 0.2, pz, shade(dim, 0.3, 0.05), 2, 0.6, 1, 0.9, 0.6);
      }
      put({.m = 0, .t = GROUND, .x = x + sx * far_ / 2, .y = 0.055, .z = z + cz * far_ / 2, .rot = yaw, .s0 = 1.2, .s1 = 0.3, .c = c, .a = 1.4, .life = 0.5, .in = 0, .out = 0.3, .sy = far_ / 2}), N.flash = max(N.flash, 0.06 * vol), N.flashC = c * 5, shakeUp(0.5 * vol);
      break;
    }
    case ::STAR * 2: u.toss = 0, crescent(u, yaw, 1.6, 1, c, -1, 0.2, 1); break;
    case ::STAR * 2 + 1: u.toss = 0, glow(x + sx, 1.2, z + cz, c, 4, 0.3), ring(x, z, c, 0.4, 2.6, 0.4, 1.1), sparks(x + sx, 1.1, z + cz, c, 24, 8, 0.1); break;
    case ROGUE * 2: smoke(x, 0.5, z, {0.12, 0.09, 0.22}, 16, 0.5, 1.2, 1.1, 0.9), echo(u, dim, 0.6), ring(x, z, {0.4, 0.3, 1}, 0.4, 1.8, 0.5, 0.7); break;
  }
}

static void tell(const Json &e, const string &k) {
  const SeenP V0 = N.last;
  const int mineId = V0 && V0->me.fly <= 0 ? N.me * TEAM + V0->me.sel : -1, id = e["id"].i(-1);
  const bool has = e.has("x");
  const double x = has ? e["x"].n() : NAN, z = e.has("z") ? e["z"].n() : NAN;
  const double pan = clampd((x - N.cam.x) / 15, -0.85, 0.85), vol = !has ? 1 : clampd(1.15 - hypotv(x - N.cam.x, z - N.cam.z) / 27);
  const bool seen = !has || close(x, z, 1.15);
  const auto is = [&](const char *n) { return k == n; };
  vector<Unit> &U = N.units;

  if (is("slash")) {
    Unit &u = U[id];
    const V3 c = TEAM_HOT[u.p];
    const Kind &Q = D.kinds[u.k];
    const int n = e["c"].i(), dir = n == 1 ? 1 : -1;
    const double hit = e["t"].n(), sz = sizeOf(u) / K0, yaw = e["yaw"].n();
    const bool mine = id == mineId;
    begin(u, n < (int)Q.acts.size() ? Q.acts[n] : 0, hit);
    if (!seen) return;
    if (u.k == 3) later(hit, [id] { N.units[id].toss = 0; });
    if (u.k == 2) later(hit, [=] { const Unit &u = N.units[id]; const V3 o = n == 1 ? orbAt(u) : tipAt(u); glow(o, c, 1.3, 0.22), sparks(o.x, o.y, o.z, c, 5, 3, 0.05, 0.3); });
    if (Q.reach) {
      const double r = (Q.reach + 0.45) * sz, arc = u.k == 0 ? 1.15 : 1;
      later(max(0.0, hit - 0.05), [=] {
        const Unit &u = N.units[id];
        crescent(u, yaw, r, arc * (n == 2 ? 0.7 : 1), c, dir, u.k == 0 ? 0.28 : 0.2, 0.75 * sz);
        if (u.k == 1) crescent(u, yaw, r * 0.86, arc, c, -dir, 0.18, 0.95 * sz, 0.8);
      });
      if (n == 2) later(hit + 0.02, [=] { const Unit &u = N.units[id]; ring(u.x + sin(u.yaw) * 0.8, u.z + cos(u.yaw) * 0.8, c, 0.2, 1.4 * sz, 0.35, 0.7); });
    }
    Sound::slash(u.k, n, pan, vol * (mine ? 1 : 0.34), mine);
  } else if (is("hold")) {
    if (U[id].mo.t > 0 && U[id].mo.t < 1) U[id].mo.act = 0;
  } else if (is("hit")) {
    Obj *u = body(id);
    const int by_ = e["by"].i(-1);
    const bool byMine = by_ == mineId && mineId >= 0, toMine = id == mineId, unit = id < 10, mob = id >= 100, beast = id >= 30 && !mob;
    if (!u) return;
    const double d = e["d"].n();
    const string &kind = e["kind"].str;
    if (e["stop"]) {
      if (seen) ring(x, z, {0.3, 0.8, 1.4}, 0.4, 1.3, 0.3, 0.9);
      if (byMine || toMine) say(x, 2.1, z, "막음", "#9fe4ff", 18), Sound::block(pan);
    }
    if (!d) return;
    u->flash = 1;
    if (id >= 10 && !mob) u->hot = 1;
    if (!seen) return;
    const Unit *by = by_ >= 0 ? &U[by_] : nullptr;
    const V3 c = TEAM_HOT[kind == "beast" ? 2 : beast ? (by ? by->p : 0) : 1 - u->p];
    const bool crit = (bool)e["crit"], big = e["big"] || crit;
    const double side = unit ? (N.hand = -N.hand) : 0, y = unit ? 1.25 * sizeOf(*(Unit *)u) / K0 : mob ? 1.4 : beast ? 1 + u->s : 3.2;
    const string num = Json(d).dump();
    if (byMine || toMine) say(x, y, z, num + (crit ? "!" : ""), toMine ? "#ff9b86" : crit ? "#ffd76a" : kind == "skill" ? "#b9d2ff" : "#fff6e0", big ? 26 : 20, 0.95, unit ? 0.9 : 1.1, side);
    else if (unit && (by || kind == "tower" || kind == "beast")) say(x, y, z, num, u->p == N.me ? "#e58d7c" : "#cfc4e6", 14, 0.7, 0.7, side);
    if (kind != "minion" || toMine) {
      const double a = by ? atan2(x - by->x, z - by->z) : rnd(TAU);
      const int n = byMine || toMine ? (big ? 14 : 8) : 4;
      put({.t = STAR, .x = x, .y = 0.95, .z = z, .rot = rnd(TAU), .s0 = big ? 1.5 : 0.95, .s1 = 0.2, .c = c, .a = byMine || toMine ? 1 : 0.6, .life = 0.16, .in = 0});
      for (int i = 0; i < n; i++) {
        const double b = a + rnd(-0.7, 0.7), v = rnd(3, 9);
        put({.m = 2, .t = SPARK, .x = x, .y = 0.9, .z = z, .s0 = 0.06, .c = i % 3 ? c : V3{1.4, 1.2, 0.8}, .life = rnd(0.2, 0.5), .vx = sin(b) * v, .vy = rnd(0, 4), .vz = cos(b) * v, .g = 12, .dr = 2, .in = 0, .trail = 0.06});
      }
      u->rec = 1, u->recA = a;
    }
    if (toMine) N.hurt = min(1.0, N.hurt + 0.06 + (d / (V0->u[mineId].max ? V0->u[mineId].max : 800)) * 2.4), shakeUp(big ? 0.32 : 0.12);
    if (byMine) N.stop = max(N.stop, big ? 0.045 : 0.012), shakeUp(big ? 0.22 : 0.05);
    Sound::hit(big, pan, vol * (byMine || toMine ? 1 : 0.35), byMine || toMine);
  }
  // -- 스킬 --
  else if (is("cast")) {
    Unit &u = U[id];
    const double t = e["t"].n(), yaw = e["yaw"].n(), wx = sin(yaw), wz = cos(yaw);
    const string &s = e["s"].str;
    const V3 c = TEAM_HOT[u.p];
    const bool mine = id == mineId, own = u.p == N.me, r = s == "r";
    u.busy = N.time + t + 0.45;
    begin(u, s.empty() ? 0 : s[0], max(t, u.k == BLADE && s == "q" ? 0.12 : 0.14), 1);
    if (u.k == GUARD && r) u.leap = Leap{0, t, 1.7};
    if (!seen) return;
    if (t > 0.3) {
      Sound::charge(t, pan, vol * (mine ? 1 : 0.5));
      for (int i = 0; i < 14; i++) later(rnd(0, t * 0.6), [=] { const Unit &u = N.units[id]; const double a = rnd(TAU), r = rnd(1.2, 2.2); put({.t = GLOW, .x = u.x + sin(a) * r, .y = rnd(0.3, 2), .z = u.z + cos(a) * r, .s0 = 0.14, .s1 = 0.04, .c = c, .life = 0.28, .vx = (-sin(a) * r) / 0.28, .vz = (-cos(a) * r) / 0.28, .in = 0.1}); });
    }
    const auto lane = [&](double len, double w, double a) { put({.m = 0, .t = own ? GROUND : DANGER, .x = x + wx * len, .y = 0.055, .z = z + wz * len, .rot = yaw, .s0 = w, .s1 = w, .c = own ? c : FOE, .a = own ? a : 1, .life = t, .in = 0.1, .out = 0.95, .q2 = own ? 0. : -1., .sy = len}); };
    if (u.k == GUARD && r) put({.m = 0, .t = own ? CIRCLE : DANGER, .x = x, .y = 0.055, .z = z, .s0 = 4.3, .s1 = 4.3, .c = own ? c : FOE, .a = 1, .life = t, .in = 0.05, .out = 0.95});
    if (u.k == MAGE && r) lane(7, 1.15, 1.1), flat(RUNE, x, z, c, 0.6, 1.9, t + 0.2, 1, {.ease = true, .spin = 3});
    if (u.k == ::STAR && r) lane(6, 0.85, 0.9);
  } else if (is("fire")) {
    if (seen) fired(e, x, z, pan, vol, mineId);
  } else if (is("cone")) N.zones.push_back({x, z, e["r"].n(), e["yaw"].n(), e["arc"].n(), 2, 0, e["t"].n()});
  else if (is("zone")) {
    const int p = e["p"].i();
    const double r0 = e["r"].n();
    N.zones.push_back({x, z, r0, 0, 0, p, 0, e["t"].n()}), later(e["t"].n(), [=] {
      if (p > 1 || !close(x, z, 1.15)) return; // 몬스터의 것은 몸짓(bact)이 그린다
      const V3 c = TEAM_HOT[p];
      for (int i = 0; i < 9; i++) { const double a = i * 2.4, r = std::sqrt(i / 9.0) * r0 * 0.85; spike(x + sin(a) * r, z + cos(a) * r, TEAM_COL[p] * 0.8, rnd(0.7, 1.1), 1.1, a, i * 0.012); }
      pillar(x, z, c, 1.7, 3, 0.7, 1.1), ring(x, z, c, 0.4, r0 + 0.4, 0.45, 1.2, 0.2), sparks(x, 0.3, z, c, 24, 7, 0.08), Sound::skill("mage", "burst", pan, vol);
    });
  } else if (is("boom")) {
    if (!seen) return;
    const int p = e["p"].i();
    const V3 c = TEAM_HOT[p];
    ring(x, z, c, 0.4, 3, 0.5, 1.4, 0.22), ring(x, z, p == N.me ? V3{1.5, 1.2, 0.8} : c, 0.2, 2, 0.35, 1), glow(x, 1, z, c, 4.5, 0.4), sparks(x, 0.8, z, c, 34, 10, 0.1), smoke(x, 0.4, z, shade(TEAM_COL[p], 0.25, 0.06), 12, 0.8, 1.3, 1, 0.8), flat(SCORCH, x, z, c, 2, 2, 2, 1), shakeUp(0.4 * vol), Sound::skill("star", "burst", pan, vol);
  } else if (is("cover")) {
    const Unit &u = U[id];
    if (close(u.x, u.z)) glow(u.x, 1, u.z, {0.3, 0.8, 1.4}, 2, 0.35, 0.8), ring(u.x, u.z, {0.3, 0.8, 1.4}, 1.5, 0.7, 0.35, 0.8);
  } else if (is("daze")) {
    if (!seen) return;
    ring(x, z, {1.5, 1.2, 0.6}, 0.3, 1.3, 0.3, 0.9), sparks(x, 1.5, z, {1.5, 1.3, 0.7}, 8, 4, 0.06, 0.4);
    if (id == mineId) say(x, 2.3, z, "기절", "#ffe08a", 20, 0.9);
    Sound::daze(pan, vol * (id == mineId ? 1 : 0.5));
  } else if (is("root")) {
    if (seen && id < 10) for (int i = 0; i < 5; i++) spike(x + sin(i * 1.26) * 0.62, z + cos(i * 1.26) * 0.62, {0.4, 0.35, 1.2}, 0.62, e["t"].n(), i * 1.26);
  } else if (is("again")) {
    const Unit &u = U[id];
    if (!close(u.x, u.z)) return;
    ring(u.x, u.z, SOUL, 0.3, 1.8, 0.4);
    if (id == mineId) say(u.x, 2.4, u.z, "다시 쓸 수 있음", "#ffe08a", 18, 1.1);
  } else if (is("level")) {
    const Unit &u = U[id];
    if (seen) pillar(x, z, SOUL, 0.9, 2.8, 0.9, u.p == N.me ? 1 : 0.6, {.follow = id}), ring(x, z, SOUL, 0.3, 1.9, 0.55, 0.9), motes(x, z, SOUL, 12);
    if (id != mineId) return;
    say(x, 2.5, z, "레벨 " + Json(e["l"].n()).dump(), "#ffe08a", 26, 1.3), Sound::level();
    if (const string up = e["up"].str; !up.empty()) later(0.35, [=] { const Unit &u = N.units[id]; say(u.x, 2.2, u.z, up.find('r') != string::npos ? "궁극기 강화" : "스킬 강화", "#d9c2ff", 19, 1.2), Sound::learn(); });
  } else if (is("recall")) {
    if (seen) flat(RUNE, x, z, TEAM_HOT[U[id].p], 0.3, 1.5, 0.6, 1, {.ease = true, .spin = 2}), Sound::recall(pan, vol * (id == mineId ? 1 : 0.3));
  } else if (is("unrecall")) {
    const Unit &u = U[id];
    if (!close(u.x, u.z)) return;
    smoke(u.x, 0.3, u.z, {0.2, 0.16, 0.4}, 5, 0.4, 0.7, 0.5, 0.5);
    if (id == mineId) Sound::no();
  } else if (is("back")) {
    Unit &u = U[id];
    const V3 c = TEAM_HOT[u.p];
    for (const Pt q : {Pt{e["x0"].n(), e["z0"].n()}, Pt{x, z}}) if (close(q.x, q.z, 1.15)) pillar(q.x, q.z, c, 1, 3.4, 0.8, 1.2), ring(q.x, q.z, c, 1.6, 0.3, 0.4), motes(q.x, q.z, c, 18);
    u.fresh = true;
    if (id == mineId) N.snap = true, Sound::rise(0, 0.9);
  }
  // -- 거점 --
  else if (is("take")) {
    const PostSpot q = D.posts[e["i"].i()];
    const int p = e["p"].i();
    const V3 c = TEAM_HOT[p];
    Sound::take(p == N.me);
    if (!close(q.x, q.z, 1.3)) return;
    shakeUp(0.3);
    ring(q.x, q.z, c, 0.5, q.r * 1.15, 0.9, 0.7, 0.05), later(0.12, [=] { ring(q.x, q.z, c, 0.5, q.r, 0.8, 0.45, 0.04); });
    later(0.25, [=] { pillar(q.x, q.pz, c, 1.1, 5, 0.9, 0.5), sparks(q.x, 0.5, q.pz, c, 26, 7, 0.08, 0.8), smoke(q.x, 0.2, q.pz, {0.16, 0.13, 0.28}, 12, 1.1, 1.3, 1.2, 0.6), motes(q.x, q.pz, c, 22, 1.1, 2.4); });
    for (int i = 0; i < 12; i++) { const double a = (i * TAU) / 12; put({.t = GLOW, .x = q.x + sin(a) * q.r, .y = 0.3, .z = q.z + cos(a) * q.r, .s0 = 0.4, .s1 = 0.1, .c = c, .life = 0.55, .vx = -sin(a) * q.r * 1.6, .vz = (q.pz - q.z - cos(a) * q.r) * 1.6, .in = 0}); } // 둘레의 빛이 단으로 모여든다
  } else if (is("siege")) Sound::warn();
  else if (is("warp")) {
    Unit &u = U[id];
    const V3 c = TEAM_HOT[u.p];
    for (const Pt q : {Pt{e["x0"].n(), e["z0"].n()}, Pt{x, z}}) if (close(q.x, q.z, 1.15)) pillar(q.x, q.z, c, 0.9, 3.2, 0.7, 0.9), ring(q.x, q.z, c, 1.6, 0.3, 0.4, 0.8), motes(q.x, q.z, c, 16), sparks(q.x, 0.9, q.z, c, 12, 5, 0.07, 0.5);
    u.fresh = true, Sound::warp(id == mineId ? 0 : pan, id == mineId ? 1 : vol * 0.7);
    if (id == mineId) N.snap = true;
  } else if (is("die")) {
    Unit &u = U[id];
    const V3 c = TEAM_COL[u.p];
    u.gone = 0.001, u.x = x, u.z = z, u.yaw = e["yaw"].n(), u.mo.act = 0;
    if (id == mineId) N.stop = 0.16, N.shake = 0.6, N.hurt = 0.8;
    else if (e["by"].i(-1) == mineId && mineId >= 0) N.stop = 0.12, N.shake = 0.4;
    Sound::die(pan, max(vol, u.p == N.me ? 0.25 : 0.12));
    if (!seen) return;
    ring(x, z, c, 0.3, 2.8, 0.7, 1), smoke(x, 0.2, z, {0.1, 0.07, 0.18}, 8, 0.5, 1, 1);
    motes(x, z, TEAM_HOT[u.p], 22);
  } else if (is("mdie")) {
    const auto m = N.mobs.take(id);
    if (!seen) return;
    const int p = e["p"].i(), type = e["type"].i();
    const V3 c = TEAM_HOT[p];
    if (type == 3) smoke(x, 0.5, z, {0.2, 0.16, 0.34}, 7, 0.4, 0.8, 0.7, 0.8);
    else N.bodies.push_back({x, z, m ? m->yaw : 0, mobSize(type), m && m->rich ? RICH : TEAM_COL[p], m ? m->seed : 0.5, 0, m && m->rich});
    motes(x, z, c, type == 2 ? 14 : 6, 0.3, 0.9), sparks(x, 0.6, z, c, type == 2 ? 12 : 5, 4);
    Sound::pop(pan, vol * (e["by"].i(-1) == mineId ? 0.9 : 0.25), type == 2);
  } else if (is("fall")) { // 타워가 무너진다
    Tower &t = N.towers[id - 10];
    const int p = e["p"].i();
    const V3 c = TEAM_HOT[p];
    t.dead = true;
    if (e["core"]) { N.cine = Finale{id - 10, x, z, p, p != N.me, 0}, N.flash = 0.5, N.flashC = c * 5, N.shake = 1, N.stop = 0.3, Sound::coreCrack(); return; }
    N.flash = close(x, z) ? 0.7 : 0.15, N.flashC = c * 6, N.shake = close(x, z) ? 1 : 0.35;
    for (int i = 0; i < 4; i++) later(i * 0.12, [=] { ring(x, z, i & 1 ? c : V3{1.5, 1, 0.5}, 0.5, 4 + i * 1.6, 0.8, 1.2, 0.2); });
    pillar(x, z, c, 1.7, 5, 1.6, 1.3);
    sparks(x, 3.4, z, c, 60, 11, 0.12, 1.1), sparks(x, 1.2, z, {1.4, 1, 0.6}, 40, 8, 0.1, 0.9), smoke(x, 0.4, z, {0.22, 0.17, 0.3}, 26, 1.6, 1.7, 1.8, 0.9), motes(x, z, c, 40, 1.4, 4);
    flat(SCORCH, x, z, c, 3, 3, 6, 1);
    Sound::towerFall(pan, max(0.5, vol), false, p == N.me);
  } else if (is("aim")) {
    if (e["to"].i(-1) == mineId) { const Tower &t = N.towers[id - 10]; ring(t.x, t.z, {1.5, 0.3, 0.1}, RULE.TOWER_R, 1, 0.45, 0.9, 0.06), Sound::aimed(); }
  } else if (is("tshot")) {
    const Tower &t = N.towers[id - 10];
    if (close(t.x, t.z)) glow(t.x, t.core ? CORE_Y : 3.6, t.z, TEAM_HOT[t.p], t.core ? 5 : 2.6, 0.25), Sound::tower(clampd((t.x - N.cam.x) / 15, -0.8, 0.8), clampd(1.1 - hypotv(t.x - N.cam.x, t.z - N.cam.z) / 26));
  } else if (is("rise")) {
    const Unit &u = U[id];
    const V3 c = TEAM_COL[u.p];
    if (seen) pillar(x, z, c, 0.8, 2, 0.9), ring(x, z, c, 0.3, 1.6, 0.6, 0.9), motes(x, z, TEAM_HOT[u.p], 10);
    if (u.p == N.me) Sound::rise(pan, 0.4 + vol * 0.4);
  }

  // -- 구슬의 힘 --
  else if (is("ward")) {
    const Unit &u = U[id];
    if (close(u.x, u.z)) ring(u.x, u.z, orbCol(WARD), 1.6, 0.8, 0.4), glow(u.x, 1, u.z, orbCol(WARD, 0.7), 1.8, 0.45), Sound::orb("ward", 0, 0.35);
  } else if (is("crack")) {
    if (seen) ring(x, z, {0.4, 0.9, 1.4}, 0.6, 1.8, 0.4), sparks(x, 0.9, z, {0.5, 1, 1.5}, 14, 5), Sound::crack(pan, vol);
  } else if (is("pull")) {
    if (!seen) return;
    put({.m = 0, .t = SWIRL, .x = x, .y = 0.09, .z = z, .s0 = 4.4, .s1 = 0.8, .c = orbCol(VORTEX), .a = 1.1, .life = 0.7, .in = 0.05, .ease = true});
    for (int i = 0; i < 3; i++) later(i * 0.08, [=] { ring(x, z, orbCol(VORTEX, 0.7), 4.6, 0.6, 0.45, 0.8, 0.08); });
    glow(x, 0.9, z, orbCol(VORTEX), 2.6, 0.7), shakeUp(0.22 * vol), Sound::orb("vortex", pan, vol);
  } else if (is("thud")) {
    if (seen) ring(x, z, {0.8, 0.7, 1.3}, 0.3, 1.7, 0.4, 0.8), smoke(x, 0.1, z, {0.24, 0.2, 0.36}, 7, 0.5, 0.7, 0.6, 0.6), Sound::thud(pan, vol);
  } else if (is("hop")) {
    if (seen) smoke(x, 0.2, z, orbCol(LEAP) * 0.3, 8, 0.4, 0.9, 0.7, 0.7), beam(LASER, {x, 0.5, z}, {e["x1"].n(), 0.5, e["z1"].n()}, orbCol(LEAP), 0.24, 0.4, 0.8), Sound::orb("leap", pan, vol);
  } else if (is("shade") || is("cut") || is("flash")) {
    Unit &u = U[id];
    const V3 c = is("flash") ? SOUL : is("cut") || u.k == 4 ? TEAM_HOT[u.p] : orbCol(SHADE, 0.3);
    const double x0 = e["x0"].n(), z0 = e["z0"].n();
    echo(u, TEAM_COL[u.p], 0.4, x0, z0);
    u.x = x, u.z = z, u.jump = true;
    if (!close(x, z, 1.2)) return;
    if (is("cut")) {
      begin(u, "abc"[(int)rnd(3)], 0.07), slit({x0, z0}, {x, z}, 0.9, c, 0.4, 0.26);
      put({.m = 0, .t = u.p == N.me ? SLASH : SLASH_FOE, .x = x, .y = rnd(0.6, 1.2), .z = z, .rot = rnd(TAU), .s0 = 1.9, .s1 = 2.2, .c = c, .a = 1, .life = 0.24, .in = 0, .out = 0.45, .q2 = 1.2, .q3 = rnd() < 0.5 ? 1. : -1.});
      Sound::slash(1, 1, pan, vol, true);
      return;
    }
    for (const Pt q : {Pt{x0, z0}, Pt{x, z}}) smoke(q.x, 0.5, q.z, c * 0.3, 9, 0.4, 0.9, 0.7, 0.85), put({.m = 0, .t = SWIRL, .x = q.x, .y = 0.08, .z = q.z, .s0 = 0.4, .s1 = 1.6, .c = c, .a = 1, .life = 0.6});
    beam(LASER, {x0, 0.9, z0}, {x, 0.9, z}, c, 0.3, 0.4, 0.9);
    if (is("flash")) ring(x, z, c, 0.3, 2, 0.4, 0.8), sparks(x, 0.9, z, c, 14, 5), Sound::flash(pan, vol);
    else Sound::orb("shade", pan, vol);
  } else if (is("push")) {
    if (!seen) return;
    const double yaw = e["yaw"].n();
    put({.m = 0, .t = ARC, .x = x, .y = 0.1, .z = z, .rot = yaw, .s0 = 4.3, .c = orbCol(PUSH), .a = 1.5, .life = 0.45, .in = 0, .out = 0.7, .q2 = 1.0});
    later(0.03, [=] { put({.m = 0, .t = ARC, .x = x, .y = 0.5, .z = z, .rot = yaw, .s0 = 3.9, .c = orbCol(PUSH, 0.8), .a = 1.1, .life = 0.38, .in = 0, .out = 0.7, .q2 = 0.85}); });
    smoke(x + sin(yaw) * 1.4, 0.1, z + cos(yaw) * 1.4, {0.26, 0.22, 0.34}, 8, 0.9, 0.9, 0.6, 0.6), shakeUp(0.3 * vol), Sound::orb("push", pan, vol);
  } else if (is("zap")) {
    vector<Pt> P;
    for (const Json &q : e["pts"].arr) P.push_back({q[0].n(), q[1].n()});
    const V3 c = orbCol(CHAIN), h = A.orbs[CHAIN].hot * 1.5;
    if (P.empty() || !close(P[0].x, P[0].z, 1.2)) return;
    for (size_t i = 1; i < P.size(); i++) later((i - 1) * 0.04, [=, a = P[i - 1], q = P[i]] { beam(BOLT, {a.x, 1, a.z}, {q.x, 0.9, q.z}, h, 0.6, 0.3), sparks(q.x, 0.9, q.z, h, 6, 4, 0.05, 0.35), glow(q.x, 0.9, q.z, c, 1.2, 0.25); });
    Sound::orb("chain", clampd((P[0].x - N.cam.x) / 15, -0.8, 0.8), U[id].p == N.me && id == mineId ? 1 : 0.4);
  } else if (is("heat")) {
    if (!seen) return;
    ring(x, z, orbCol(HEAT), 0.3, 2.3, 0.4, 1.3, 0.24), glow(x, 0.9, z, orbCol(HEAT, 0.7), 3, 0.4), sparks(x, 0.8, z, orbCol(HEAT, 0.8), 22, 8, 0.09), smoke(x, 0.5, z, {0.3, 0.12, 0.06}, 8, 0.5, 1, 0.8, 0.8), flat(SCORCH, x, z, orbCol(HEAT), 1.7, 1.7, 2.6, 1);
    shakeUp(0.25 * vol), Sound::orb("heat", pan, vol);
  } else if (is("freeze")) {
    if (seen) ring(x, z, orbCol(FROST, 0.7), 0.3, 1.8, 0.45), sparks(x, 0.8, z, orbCol(FROST, 0.8), 16, 4, 0.07), say(x, 2.3, z, "빙결", "#a8ecff", 19, 1), Sound::orb("frost", pan, vol);
  } else if (is("hush")) {
    if (seen) flat(MARK, x, z, orbCol(HUSH, 0.6), 1.9, 0.9, 0.9, 1.2, {.ease = true, .follow = id}), say(x, 2.3, z, "구슬 봉인", "#d9a8ff", 19, 1.1), Sound::orb("hush", pan, vol);
  } else if (is("will")) {
    if (seen) pillar(x, z, orbCol(WILL), 0.9, 2.2, 0.8, 1.2), ring(x, z, orbCol(WILL, 0.7), 0.4, 2.2, 0.5, 1.2), say(x, 2.4, z, "불굴!", "#ffe08a", 24, 1.2), Sound::orb("will", pan, vol);
  } else if (is("clone")) {
    if (seen) smoke(x, 0.6, z, orbCol(CLONE) * 0.3, 12, 0.8, 1, 0.8, 0.8), flat(RUNE, x, z, orbCol(CLONE), 0.6, 1.9, 0.7, 1, {.ease = true, .spin = 2}), Sound::orb("clone", pan, vol);
  } else if (is("rush")) {
    const Unit &u = U[id];
    if (close(u.x, u.z)) ring(u.x, u.z, orbCol(RUSH), 0.3, 1.8, 0.4), Sound::orb("rush", 0, 0.4);
  } else if (is("fade")) {
    N.mobs.take(id);
    if (seen) smoke(x, 0.5, z, {0.2, 0.16, 0.34}, 8, 0.4, 0.9, 0.8, 0.8);
  } else if (is("chip")) {
    if (seen) sparks(x, 0.9, z, {1, 0.8, 0.6}, 6, 4, 0.05, 0.3);
  } else if (is("puff")) {
    if (!seen) return;
    const V3 c = TEAM_HOT[e["p"].i()];
    ring(x, z, c, 0.2, 1.5, 0.32, 0.9, 0.24), glow(x, 0.9, z, c, 1.7, 0.25), sparks(x, 0.9, z, c, 9, 5, 0.06, 0.4), smoke(x, 0.6, z, shade(TEAM_COL[e["p"].i()], 0.25, 0.05), 3, 0.3, 0.8, 0.5, 0.5), Sound::puff(pan, vol * 0.7);
  } else if (is("ping")) {
    if (seen) sparks(x, 0.9, z, orbCol(BOUNCE, 0.7), 7, 6, 0.05, 0.3), glow(x, 0.9, z, orbCol(BOUNCE), 0.9, 0.2), Sound::orb("bounce", pan, vol * 0.6);
  }

  // -- 영혼 --
  else if (is("heal")) {
    if (close(x, z, 1.2)) ring(x, z, HEAL_C, 0.5, 5, 0.6, 0.55, 0.08), Sound::heal(pan, vol);
    for (const Json &two : e["ids"].arr) {
      const int i = two[0].i(-1);
      const double n = two[1].n();
      if (i < 0 || i >= (int)U.size() || U[i].gone) continue;
      pillar(U[i].x, U[i].z, HEAL_C, 0.6, 2.4, 0.8, 0.7, {.follow = i}), motes(U[i].x, U[i].z, HEAL_C, 12);
      if (n > 0) say(U[i].x, 2.6, U[i].z, "+" + Json(n).dump(), "#9dffb8", i == id ? 24 : 18, 1.1);
    }
  } else if (is("rally")) {
    ring(x, z, SOUL, 0.5, 3.4, 0.6, 0.55, 0.07), later(0.16, [=] { ring(x, z, SOUL, 0.5, 6, 0.7, 0.35, 0.05); });
    pillar(x, z, SOUL, 0.8, 4, 0.9, 0.6, {.follow = id}), flat(RUNE, x, z, SOUL, 0.6, 2.6, 1.4, 0.8, {.ease = true, .spin = 1.6, .follow = id}), motes(x, z, SOUL, 18), say(x, 3, z, "집합", "#ffe08a", 34, 1.5);
    for (const Json &j : e["ids"].arr) { const int i = j.i(-1); if (i >= 0 && i < (int)U.size() && !U[i].gone) pillar(U[i].x, U[i].z, SOUL, 0.6, 2.6, 0.8, 0.6, {.follow = i}), motes(U[i].x, U[i].z, SOUL, 8); }
    shakeUp(0.3), Sound::rally();
  } else if (is("soul")) {
    const string &why = e["why"].str;
    N.soul = Soul{x, z, x, z, N.me * TEAM + e["to"].i(), 0, rnd(-1, 1) > 0 ? 1. : -1.};
    depart(&U[N.me * TEAM + e["from"].i()], x, z, why == "down"), Sound::soul(why);
  } else if (is("unmix")) trade(e["mx"], A.fates[6].tint), Sound::equip(false);
  else if (is("spin")) {
    FateNow &F = N.fate;
    const int i = e["i"].i();
    const double a = std::fmod(F.yaw, TAU), d = std::fmod(std::fmod(-i * Wheel::STEP - a, TAU) + TAU, TAU);
    F.from = a, F.to = a + d + TAU * 5, F.t = 0, F.T = e["t"].n(), F.slot = i, F.hot = 0, F.lit = 0;
    Sound::spin(clampd(1.2 - hypotv(N.cam.x, N.cam.z) / 40, 0.3, 1));
  } else if (is("fate")) {
    const int i = e["i"].i();
    const string &F = D.fates[i].id;
    const V3 c = A.fates[i].tint * 1.5;
    N.fate.hot = 1, N.flash = 0.22, N.flashC = c * 5, shakeUp(close(0, 0) ? 0.6 : 0.2);
    N.fate.lit = max(6.0, D.fates[i].t), Wheel::seat(i, F0(i));
    later(0.35, [=] { pillar(0, -Wheel::SLOT_R * 4.6, c, 1, 4.2, 1.2, 0.6), ring(0, 0, c, 1, D.WELL_R + 1, 0.7, 0.55, 0.09); });
    for (int n = 0; n < 3; n++) later(n * 0.22, [=] { ring(0, 0, c, 3, 58, 2.4, 0.7 - n * 0.15, 0.04); });
    motes(0, 0, c, 40, 5, 1);
    if (F == "ward") for (const Tower &t : N.towers) if (!t.dead && (e["p"].i() == 2 || t.p == e["p"].i())) ring(t.x, t.z, c, 0.5, 3.4, 0.8), pillar(t.x, t.z, c, 1.4, 3.4, 1.1);
    if (F == "titan") for (const Json &j : e["ids"].arr) { const Unit &u = U[j.i()]; ring(u.x, u.z, c, 0.4, 2.8, 0.7), pillar(u.x, u.z, c, 1.1, 2.8, 1.1, 1, {.follow = j.i()}); }
    if (F == "over") for (const Unit &u : U) if (!u.gone) later(rnd(0.1, 0.5), [c, n = u.id] { const Unit &u = N.units[n]; if (close(u.x, u.z)) beam(BOLT, {u.x, 5, u.z}, {u.x, 0.8, u.z}, c, 0.5, 0.35), sparks(u.x, 1, u.z, c, 8, 4); });
    if (F == "scramble") for (const Json &m : e["mx"].arr) later(0.25, [m, c] { trade(m, c); });
    Sound::fate(F);
  }

  // -- 균열 --
  else if (is("omen")) {
    Sound::omen();
    if (close(x, z)) ring(x, z, TEAM_HOT[2], 0.3, 5, 0.9, 0.9, 0.08), shakeUp(0.25);
  } else if (is("burn")) {
    const int p = e["p"].i();
    if (close(x, z)) beam(LASER, {(p ? 1 : -1) * (D.SPRING_X + A.HALL_R - 0.25), 2.05, 0}, {x, 0.9, z}, TEAM_HOT[p], 0.2, 0.4), glow(x, 0.9, z, TEAM_HOT[p], 1.8, 0.3), sparks(x, 0.6, z, TEAM_HOT[p], 10, 4);
  } else if (is("breach")) {
    const V3 c = TEAM_HOT[2];
    const int kind = e["i"].i();
    N.newborn.push_back(id), Sound::breach(max(0.3, vol));
    later(1, [=] { if (Wild *b = N.wild.get(id)) Beasts::begin(b->mo, "roar", 0.5), Sound::beast("roar", kind, pan, vol); });
    if (!close(x, z, 1.2)) return;
    N.flash = max(N.flash, 0.12), N.flashC = {3, 1, 6}, shakeUp(0.7);
    for (int i = 0; i < 2; i++) later(i * 0.16, [=] { ring(x, z, c, 0.4, 7 + i * 2, 0.8, 0.5, 0.06); });
    pillar(x, z - GATE_Z, c, 1.6, 7, 0.9, 0.5), sparks(x, 1.4, z - 1.4, c, 46, 10, 0.1, 0.9), smoke(x, 0.3, z - 1, {0.17, 0.08, 0.3}, 22, 1.8, 1.7, 1.7, 0.85);
    for (int i = 0; i < 9; i++) { const double a = (i * TAU) / 9; spike(x + sin(a) * 4.2, z + cos(a) * 3.8, {0.5, 0.14, 1}, rnd(0.8, 1.4), 2.6, a, i * 0.03); }
  } else if (is("spire")) {
    if (!seen) return;
    for (int i = 0; i < 6; i++) { const double a = (i * TAU) / 6 + 0.3, r = i % 2 ? 0.95 : 0.4; spike(x + sin(a) * r, z + cos(a) * r, SHARD, rnd(0.9, 1.4), 0.9, a, i * 0.015); }
    ring(x, z, VOID_, 0.3, 2, 0.45, 1), sparks(x, 0.4, z, VOID_, 14, 7), smoke(x, 0.2, z, {0.1, 0.04, 0.2}, 7, 0.7, 1, 0.9, 0.85), Sound::thud(pan, vol);
  } else if (is("bact")) bact(e, seen, pan, vol);
  else if (is("bdie")) {
    auto b = N.wild.take(id);
    const V3 c = TEAM_HOT[2];
    const bool gone = (bool)e["gone"];
    if (!seen) return;
    if (b) b->x = x, b->z = z, b->yaw = e["yaw"].n(), b->t = 0, b->gone2 = gone, b->mo.act = nullptr, N.corpses.push_back(std::move(b));
    if (gone) { smoke(x, 1.2, z, {0.2, 0.09, 0.34}, 22, 1.4, 2, 1.3, 0.8); return; }
    ring(x, z, c, 0.3, 6, 0.8, 0.55, 0.07), sparks(x, 1.4, z, c, 36, 11, 0.1, 0.9), motes(x, z, c, 40, 1.8, 3.4), smoke(x, 0.6, z, {0.17, 0.08, 0.3}, 24, 1.7, 2.1, 1.5, 0.85);
    shakeUp(0.6 * vol), N.stop = max(N.stop, e["by"].i(-1) == mineId ? 0.12 : 0), pillar(x, z, c, 1.3, 5.5, 0.9, 0.5), flat(SCORCH, x, z, c, 3.8, 3.8, 4, 0.7);
    Sound::beast("die", e["i"].i(), pan, vol);
  } else if (is("seal")) {
    if (close(x, z, 1.2)) ring(x, z, TEAM_HOT[2], 4, 0.3, 0.7, 0.8), smoke(x, 0.4, z - 1.4, {0.2, 0.09, 0.34}, 12, 1.4, 1.4, 1.2, 0.8), Sound::shift();
  } else if (is("boon")) {
    const V3 c = BOON_COL[e["b"].i()];
    const int p = e["p"].i();
    if (V0) for (const UnitSeen &q : V0->u) if (q.p == p && q.alive && !q.hid && close(q.x, q.z)) pillar(q.x, q.z, c, 0.8, 2.8, 1, 0.9, {.follow = q.id}), ring(q.x, q.z, c, 0.3, 1.7, 0.6, 0.9), motes(q.x, q.z, c, 14);
    Sound::boon(p == N.me);
  }

  // -- 자원 --
  else if (is("gold")) {
    const double n = e["n"].n();
    const bool big = n >= 100, own = id == mineId;
    if (!own) { if (seen) sparks(x, 0.7, z, {1.6, 1.1, 0.35}, 3, 2.4, 0.04, 0.4); return; } // 다른 유닛이 벌어 온 금화
    if (seen) say(x, big ? 2.6 : 1.5, z, "+" + Json(n).dump(), "#ffd76a", big ? 24 : 17, 1, 0.9), glow(x, 0.8, z, {1.5, 1, 0.3}, 1, 0.4, 0.7), sparks(x, 0.7, z, {1.6, 1.1, 0.35}, big ? 12 : 5, 3, 0.05, 0.5);
    Sound::gold(big);
  } else if (is("equip")) {
    const int t = orbOf(e["t"].str);
    if (t < 0) return;
    orbRise(t, id);
    if (e["up"]) glow(U[id].x, 1.4, U[id].z, orbCol(t), 2.6, 0.6);
  } else if (is("armed")) {
    const int t = orbOf(e["t"].str);
    if (t >= 0 && V0 && V0->u[id].alive && !V0->u[id].hid && close(U[id].x, U[id].z)) orbRise(t, id);
  } else if (is("wave")) Sound::wave((bool)e["big"], (bool)e["rich"]);
  else if (is("fight")) Sound::fight();
  else if (is("no")) Sound::no();
  else if (is("over")) {
    if (!N.cine) { const Tower &t = N.towers[N.me * 4 + 3]; N.cine = Finale{-1, t.x, t.z, 1 - N.me, e["win"].i(-1) == N.me, POSE - 1}; } // 시간이 다 되어 끝났으면 무너지는 장면 없이 우리 본대 앞에 선다
  }
}
V3 F0(int i) { const V3 a = A.fates[i].orb[0], b = A.fates[i].orb[1]; return a * 0.6 + b * 0.5; }
} // namespace View
