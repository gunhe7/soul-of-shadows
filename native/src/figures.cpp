// 움직이는 것들: 유닛, 미니언, 거점의 포탈, 균열의 몬스터, 날아가는 것
#include "stage.hpp"

namespace View {
// ------------------------------------------------ 유닛
/** 무기 끝, 떠 있는 구슬의 자리 (세상 좌표) */
static V3 spot(const Unit &u, V3 a) { const double S = sizeOf(u); return {u.x + a.x * S, u.y + a.y * S, u.z + a.z * S}; }
V3 tipAt(const Unit &u) { return u.mo.posed ? spot(u, Motion::at(u.mo, Motion::prR, 0, 0, u.k == MAGE ? 0.62 : 0.7)) : V3{u.x, 1.2, u.z}; }
V3 orbAt(const Unit &u) { return u.mo.posed ? spot(u, u.mo.orb) : V3{u.x, 1.2, u.z}; }

/** 장착한 구슬이 둘레를 돈다. 단계가 높으면 크고 밝다. 봉인되면 빛을 잃는다 */
static void orbiters(const Unit &u, const UnitSeen &q, double X, double Y, double Z, double k, const Seen &v) {
  const double time = N.time;
  const bool off = q.sil > 0;
  for (size_t i = 0; i < q.o.size(); i++) {
    const auto [t, l] = q.o[i];
    const double a = time * (v.fx[1] > 0 ? 2.6 : 1.05) + (i * TAU) / max<double>(2, q.o.size()) + u.seed * 9, r = 0.92 * k, x = X + sin(a) * r, z = Z + cos(a) * r, y = Y + (1.42 + 0.08 * sin(time * 2.1 + i * 2)) * k, s = 0.16 + l * 0.032;
    const V3 c = orbCol(t);
    R::quad(1, ORB, x, y, z, 0, s, s, c, off ? 0.4 : 1, 0, t, off ? 0 : 0.42 + l * 0.12);
    if (!off) R::quad(1, GLOW, x, y, z, 0, s * (2 + l * 0.35), s * (2 + l * 0.35), c, 0.16 + l * 0.07);
    if (!off && l > 2) R::quad(1, FXT::STAR, x, y, z, time, s * 1.7, s * 1.7, c, 0.5);
    if (v.fx[1] > 0 && dice() < 0.06) beam(BOLT, {x, y, z}, {X, Y + 0.9, Z}, A.fates[F_OVER].tint, 0.22, 0.16);
  }
  if (off) R::quad(0, MARK, X, 0.07, Z, time * 0.6, 0.95 * k, 0.95 * k, orbCol(HUSH, 0.6), 0.8);
}

void figure(const Seen &v, const UnitSeen &q, double d, double dt, int sel, int mine) {
  static const int crystal = R::mesh("crystal");
  Unit &u = N.units[q.id];
  const double time = N.time;
  const bool own = q.p == N.me;
  const V3 c = TEAM_COL[q.p], h = TEAM_HOT[q.p];
  Motion::Body &m = u.mo;
  if (!q.alive) {
    if (!u.gone) u.gone = 2;
    if (u.gone < 1.9) {
      u.gone += d * 0.75;
      const double S = sizeOf(u);
      Motion::step(m, {.dt = d, .time = time, .yaw = u.yaw, .x = u.x, .z = u.z, .s = S, .limp = clampd(u.gone * 3.4)});
      R::hero(u.k, {.x = u.x, .z = u.z, .s = S, .c = c, .seed = u.seed, .flash = max(0.0, 1 - u.gone * 3), .dz = max(0.0, u.gone - 0.35) * 0.95, .real = u.real, .hot = 1}, m.out.data());
    }
    return;
  }
  if (u.gone) u.fresh = true, u.gone = 0;
  if (q.hid) { u.hid = u.fresh = true; return; }
  if (u.hid) { u.hid = false; if (close(q.x, q.z, 0.75)) smoke(q.x, 0.4, q.z, {0.24, 0.22, 0.34}, 5, 0.4, 0.8, 0.6); }
  if (u.fresh) u.x = q.x, u.z = q.z, u.yaw = q.yaw, u.fresh = false, u.hpLag = q.hp, u.vx = u.vz = 0, u.jump = false, Motion::reset(m);
  const double ox = u.x, oz = u.z;
  const bool jump = hypotv(q.x - u.x, q.z - u.z) > 3.5;
  u.x = jump ? q.x : damp(u.x, q.x, 32, d), u.z = jump ? q.z : damp(u.z, q.z, 32, d), u.yaw = dampAng(u.yaw, q.yaw, 20, d);
  const bool flow = d > 0 && !jump && !u.jump;
  u.jump = false;
  if (d > 0.001) u.vx = damp(u.vx, clampd(flow ? (u.x - ox) / d : 0, -9, 9), 14, d), u.vz = damp(u.vz, clampd(flow ? (u.z - oz) / d : 0, -9, 9), 14, d);
  const double sp = hypotv(u.vx, u.vz);
  u.big = damp(u.big, q.big ? q.big : q.ti ? 1.3 : 1, 5, d), u.flash = max(0.0, u.flash - d * 6), u.toss = min(1.0, u.toss + d * 2.6), u.rec = max(0.0, u.rec - d * 5.5);
  u.hpLag = q.hp < u.hpLag ? damp(u.hpLag, q.hp, 4, dt) : q.hp, u.hp = q.hp, u.real = damp(u.real, q.id == mine ? 1 : 0, 6, dt);
  // 뛰어오르기
  if (u.leap && (u.leap->t += d) >= u.leap->T) u.leap.reset();
  const double S = sizeOf(u), k = S / K0, ghost = own && q.hide ? 0.45 : 0, X = u.x, Z = u.z;
  const double Y = u.y = (q.hop >= 0 ? sin(clampd(q.hop) * PI) * 2.1 : 0) + (u.leap ? sin(std::pow(min(1.0, u.leap->t / u.leap->T), 0.8) * PI) * u.leap->h : 0);
  const bool homeV = v.ph == "home", prep = v.ph == "prep", posed = N.cine && N.cine->t >= POSE, cheer = posed && N.cine->win;
  Motion::step(m, {.dt = d, .time = time, .yaw = u.yaw, .x = X, .y = Y, .z = Z, .vx = u.vx, .vz = u.vz, .s = S, .still = q.fz, .show = homeV || prep || cheer ? 1. : 0., .kneel = q.rec || (posed && !cheer) ? 1. : 0.,
                   .limp = q.stun && !q.fz ? 0.32 + 0.06 * sin(time * 13) : 0, .rec = u.rec * u.rec, .ra = u.recA, .bare = u.k == ::STAR && u.toss < 0.95, .gust = homeV || posed ? V3{-3 + sin(time * 0.7) * 1.4, 1.2, 0} : V3{}});
  R::hero(u.k, {.x = X, .y = Y, .z = Z, .s = S, .c = c, .seed = u.seed + (!own && !homeV ? 8 : 0), .flash = u.flash * 0.55, .dz = u.fade, .real = u.real, .ghost = ghost, .hot = q.emp || u.fade ? 1 : m.act ? 0.2 : 0}, m.out.data());
  if (u.fade > 0.55) return;
  const double sk = ghost ? 0.4 : 1, r0 = u.real;
  const V3 sc = {mix(mix(0.42, c.x, 0.2), 0.66, r0), mix(mix(0.34, c.y, 0.16), 0.5, r0), mix(mix(0.68, c.z, 0.2), 0.42, r0)};
  if (close(X, Z)) {
    if (u.k == MAGE) { // 술사의 구슬과 둘레의 룬
      const V3 o = orbAt(u);
      const double b = 0.8 + 0.2 * sin(time * 2.2 + u.seed * 9);
      quad(1, GLOW, o, 0, 0.95 * k, 0.95 * k, h, 0.5 * b * sk), quad(1, RUNE, o, 0, 0.36 * k, 0.36 * k, h, 0.75 * sk, time * 0.9), light(o, h, 0.9, 2.6);
    }
    if (q.emp) {
      const V3 t = tipAt(u);
      quad(1, GLOW, t, 0, 0.8 * k, 0.8 * k, h, 0.8);
      if (dice() < d * 26) put({.t = GLOW, .x = t.x, .y = t.y, .z = t.z, .s0 = 0.14, .s1 = 0.02, .c = h, .life = 0.4, .vy = 0.6});
    }
    orbiters(u, q, X, Y, Z, k, v);
    // 발밑에서 퍼지는 연기: 움직이면 뒤에 길게 남는다
    u.puff -= d * (5 + sp * 1.6 + (q.dash ? 26 : 0));
    while (u.puff < 0) {
      u.puff += rnd(0.7, 1.3);
      const double a = rnd(TAU), r = rnd(0.1, 0.34) * k, w = rnd(0.2, 0.6);
      put({.m = 0, .t = SMOKE, .x = X + sin(a) * r, .y = rnd(0.05, 0.16), .z = Z + cos(a) * r, .rot = rnd(TAU), .spin = rnd(-0.5, 0.5), .s0 = 0.28, .s1 = rnd(0.7, 1.2) * k, .c = sc, .a = 0.5 * sk, .life = rnd(0.8, 1.3), .vx = sin(a) * w, .vz = cos(a) * w, .dr = 1.2, .in = 0.18, .out = 0.25});
    }
    R::quad(0, FOG, X, 0.08, Z, u.seed * 9 + time * 0.35, 0.72 * k, 0.72 * k, sc, 0.5 * sk, 0, u.seed * 3);
  }
  const bool me = q.id == mine;
  R::light(X, 1.2, Z, me ? V3{1.1, 0.85, 0.6} : c, (me ? 1.4 : 0.55) * (1 + N.nightK * (me ? 1.2 : 0)), me ? 3.4 + N.nightK * 2 : 2.8);
  const double far_ = clampd(1 - Y * 0.7, 0.4, 1), blob = 0.85 * k * (1.25 - far_ * 0.25);
  R::quad(0, BLOB, X, 0.03, Z, 0, blob, blob, {0, 0, 0}, 0.6 * far_);
  if (own && q.hide) R::quad(0, CIRCLE, X, 0.06, Z, 0, 0.78 * k, 0.78 * k, {0.35, 0.55, 1.5}, 0.6, 0);
  if (me || (prep && q.id == sel)) R::quad(0, SELECT, X, 0.055, Z, u.yaw, 0.95 * k, 0.95 * k, SOUL, 0.5);
  if (q.sh) R::quad(1, BUBBLE, X, Y + 0.95 * k, Z, 0, 1.2 * k, 1.2 * k, {0.25, 0.75, 1.3}, 0.7);
  if (q.inv && !q.dash && !q.flu) R::quad(1, BUBBLE, X, Y + 0.95 * k, Z, 0, 1.15 * k, 1.15 * k, orbCol(WILL), 0.75);
  if (q.rush) R::quad(0, SWIRL, X, 0.05, Z, 0, 0.95, 0.95, orbCol(RUSH), 0.7, time);
  if (q.ti) R::quad(0, RUNE, X, 0.05, Z, 0, 1.5, 1.5, A.fates[F_TITAN].tint, 0.8, time * 0.7);
  if (const double e = q.rec ? q.rec : q.ga) { // 귀환과 포탈: 빛기둥이 차오른다
    const double w = q.rec ? 1 : 0.5;
    const V3 f = shade(h, 0.9, 0.1) * w;
    R::quad(0, RUNE, X, 0.06, Z, 0, 1.6, 1.6, f, 0.5 + 0.7 * e, time * (1 + 3 * e)), R::quad(0, CIRCLE, X, 0.055, Z, 0, 1.75, 1.75, f, 0.9, e), R::quad(1, PILLAR, X, 2.4 * (0.3 + e) * 0.86, Z, 0, 0.8 + 0.3 * e, 2.4 * (0.3 + e), f, 0.25 + 0.5 * e), R::light(X, 1.2, Z, f, 1 + 4 * e, 5);
    if (dice() < d * (10 + 40 * e)) { const double a = rnd(TAU); put({.t = GLOW, .x = X + sin(a) * 1.3, .y = 0.1, .z = Z + cos(a) * 1.3, .s0 = rnd(0.06, 0.14), .c = f, .life = 0.9, .vy = 2 + 3 * e}); }
  }
  for (int i = 0; i < 4; i++) if (v.bn[q.p][i] > 0 && dice() < d * 3 && close(X, Z)) put({.t = GLOW, .x = X + rnd(-0.4, 0.4), .y = rnd(0.1, 0.6), .z = Z + rnd(-0.4, 0.4), .s0 = rnd(0.07, 0.12), .c = BOON_COL[i], .life = 0.9, .vy = rnd(0.8, 1.5)});
  if (q.gh && sp > 2 && dice() < d * 22) put({.t = GLOW, .x = X, .y = 0.7, .z = Z, .s0 = 0.9, .s1 = 0.3, .c = orbCol(GHOST), .a = 0.4, .life = 0.5});
  if (q.slow) R::quad(0, HEX, X, 0.05, Z, 0, 0.9, 0.9, orbCol(FROST), 0.5, 1);
  if (q.root) R::quad(0, RUNE, X, 0.055, Z, 0, 1.1, 1.1, {0.6, 0.5, 1.6}, 1, -time);
  for (int i = 0; i < q.fr; i++) R::quad(1, FXT::STAR, X + (i - (q.fr - 1) / 2.0) * 0.28, 2.15 * k, Z, time, 0.14, 0.14, orbCol(FROST, 0.7), 1);
  if (q.fz) for (int i = 0; i < 3; i++) R::inst(crystal, {.x = X + sin(i * 2.1 + u.seed) * 0.5, .y = -0.15, .z = Z + cos(i * 2.1 + u.seed) * 0.5, .s = 0.95, .c = {0.35, 0.85, 1.4}, .seed = i * 0.3, .yaw = i * 2.1, .pitch = 0.2, .hot = 1, .kind = 3});
  else if (q.stun) for (int i = 0; i < 3; i++) R::quad(1, FXT::STAR, X + cos(time * 5 + i * 2.1) * 0.42, 1.9 * k, Z + sin(time * 5 + i * 2.1) * 0.25, 0, 0.18, 0.18, {1.5, 1.2, 0.5}, 1);
}

// ------------------------------------------------ 미니언
void crowd(const Seen &v, double d, double dt) {
  static const int minion = R::mesh("minion"), staff = R::mesh("staff"), sword = R::mesh("sword"), dagger = R::mesh("dagger"), crystal = R::mesh("crystal");
  const double time = N.time;
  for (const auto &[id, p, type, x, z, yaw, hp, fl, kind] : v.m) {
    Mob *at = N.mobs.get(id);
    if (!at) {
      Mob n;
      n.id = id, n.p = p, n.type = type, n.k = kind, n.x = x, n.z = z, n.yaw = yaw, n.hp = n.lag = hp, n.seed = std::fmod(id * 0.618, 1);
      if (type == 3) n.mo = Motion::make(kind);
      at = N.mobs.add(std::move(n));
    }
    Mob &m = *at;
    const double ox = m.x, oz = m.z;
    const bool jump = hypotv(x - ox, z - oz) > 3, foe = p != N.me;
    m.no = N.tick, m.hp = hp, m.rich = fl & 8, m.born += d;
    m.x = jump ? x : damp(ox, x, 28, d), m.z = jump ? z : damp(oz, z, 28, d), m.yaw = dampAng(m.yaw, yaw, 12, d);
    if (!close(m.x, m.z, 1.08)) continue;
    if (d > 0.001) m.vx = damp(m.vx, clampd((m.x - ox) / d, -9, 9), 9, d), m.vz = damp(m.vz, clampd((m.z - oz) / d, -9, 9), 9, d);
    if (fl & 1 && !m.was) m.lun = 1;
    m.was = fl & 1;
    m.flash = max(0.0, m.flash - d * 6), m.lun = max(0.0, m.lun - d * 3), m.rec = max(0.0, m.rec - d * 5);
    m.lag = hp < m.lag ? damp(m.lag, hp, 4, dt) : hp;
    const V3 c = m.rich ? RICH : TEAM_COL[p];
    const double s = mobSize(type) * smooth(0, 0.4, m.born + 0.1), sp = hypotv(m.vx, m.vz), hit = m.lun > 0 ? sin(clampd(1 - m.lun) * PI) : 0, sd = m.seed + (foe ? 8 : 0); // 8 을 더하면 붉은 테두리가 둘린다
    const double bob = 0.1 + 0.05 * sin(time * 2.6 + m.seed * 40) + 0.05 * abs(sin(time * 7 + m.seed * 9)) * clampd(sp / 2), step = hit * 0.28, sy = sin(m.yaw), cy = cos(m.yaw), X = m.x + sy * step, Z = m.z + cy * step;
    if (type == 3) { // 그림자 분신
      const double S = K * D.kinds[kind].size;
      Motion::Body &o = *m.mo;
      if (fl & 1 && !m.hits) Motion::begin(o, "ab"[++m.n % 2], 0.12);
      m.hits = fl & 1;
      Motion::step(o, {.dt = d, .time = time, .yaw = m.yaw, .x = X, .z = Z, .vx = m.vx, .vz = m.vz, .s = S, .rec = m.rec * m.rec, .ra = m.yaw + PI});
      R::hero(kind, {.x = X, .z = Z, .s = S, .c = c, .seed = sd, .flash = m.flash, .ghost = 0.35, .hot = 1}, o.out.data());
      R::quad(0, BLOB, X, 0.03, Z, 0, 0.8, 0.8, {0, 0, 0}, 0.4);
      R::quad(0, RUNE, X, 0.05, Z, 0, 0.9, 0.9, orbCol(CLONE), 0.6, time);
      continue;
    }
    const double lean = clampd(sp * 0.05, 0, 0.2) + hit * 0.45 - m.rec * 0.35, gold = m.rich ? 2 : 0;
    R::inst(minion, {.x = X, .y = bob, .z = Z, .s = s, .c = c, .seed = sd, .yaw = m.yaw, .pitch = lean, .roll = 0.05 * sin(time * 3 + m.seed * 20), .flash = m.flash * 0.55, .real = gold, .hot = type == 2 ? 0.5 : 0, .drag = clampd(sp * 0.2, 0, 1)});
    const double wx = X + sin(m.yaw + 0.95) * 0.44 * s, wz = Z + cos(m.yaw + 0.95) * 0.44 * s;
    if (type == 1) R::inst(staff, {.x = wx, .y = bob + 0.62 * s, .z = wz, .s = 0.62, .c = c, .seed = sd, .yaw = m.yaw, .pitch = mix(-1.25, -0.45, hit), .real = gold, .kind = 4}); // 빛나지 않는 지팡이
    else R::inst(type == 2 ? sword : dagger, {.x = wx + sy * hit * 0.4, .y = bob + 0.62 * s, .z = wz + cy * hit * 0.4, .s = type == 2 ? 0.92 : 0.8, .c = c, .seed = sd, .yaw = m.yaw + 0.2 - hit * 0.5, .pitch = mix(-0.7, 0.2, hit), .real = gold, .hot = hit * 0.4, .kind = 4});
    R::quad(0, BLOB, X, 0.03, Z, 0, 0.72 * s, 0.72 * s, {0, 0, 0}, 0.5);
    if (m.rich) R::quad(1, GLOW, X, 0.6 * s, Z, 0, 1.5 * s, 1.5 * s, {1.5, 0.95, 0.25}, (foe ? 0.12 : 0.32) + 0.06 * sin(time * 5 + m.seed * 30)); // 상대 것은 붉은 테두리가 묻히지 않게 덜 빛난다
    R::quad(0, FOG, X, 0.09, Z, m.seed * 9 + time * 0.4, 0.7 * s, 0.7 * s, {mix(0.4, c.x, 0.25), mix(0.32, c.y, 0.2), mix(0.62, c.z, 0.2)}, 0.5, 0, m.seed * 5);
    if (m.rich && dice() < d * 9) put({.t = GLOW, .x = X + rnd(-0.4, 0.4), .y = rnd(0.2, 1.1), .z = Z + rnd(-0.3, 0.3), .s0 = rnd(0.05, 0.1), .c = {1.6, 1.1, 0.35}, .life = 0.7, .vy = 0.9});
    if (fl & 2) R::inst(crystal, {.x = X, .y = -0.2, .z = Z, .s = 0.95 * s, .c = {0.35, 0.85, 1.4}, .seed = m.seed, .yaw = m.seed * 6, .hot = 1, .kind = 3});
    else if (fl & 16) R::quad(0, RUNE, X, 0.06, Z, 0, 0.75 * s, 0.75 * s, {0.5, 0.45, 1.5}, 0.8, time);
    else if (fl & 4) R::quad(0, HEX, X, 0.05, Z, 0, 0.6 * s, 0.6 * s, orbCol(FROST), 0.45, 1);
  }
  N.mobs.drop([](const Mob &m) { return m.no != N.tick; });
}
/** 쓰러진 미니언은 흩어진다 */
void fallen(double d) {
  static const int minion = R::mesh("minion");
  for (size_t i = N.bodies.size(); i--;) {
    Fallen &b = N.bodies[i];
    if ((b.t += d) > 1.3) { N.bodies.erase(N.bodies.begin() + i); continue; }
    R::inst(minion, {.x = b.x, .y = 0.1, .z = b.z, .s = b.s, .c = b.c, .seed = b.seed, .yaw = b.yaw, .pitch = -b.t * 0.7, .flash = max(0.0, 0.8 - b.t * 3), .dz = b.t * 1.1 + 0.05, .real = b.rich ? 2. : 0., .hot = 1});
  }
}

// ------------------------------------------------ 거점
/** 단 위에 떠 있는 포탈의 고리와 소용돌이. e 는 솟은 정도 */
static void ringGate(double x, double z, double S, double e, int p, double d) {
  static const int portal = R::mesh("portal");
  if (e <= 0 || !close(x, z, 1.3)) return;
  const V3 C = TEAM_HOT[p];
  const double time = N.time, PR = A.PORT_R, E = 1 - std::pow(1 - e, 3), y = 1.5 * S + 0.05 * sin(time * 1.4 + x + z) - 0.9 * (1 - E), o = smooth(0.35, 1, e), b = 0.9 + 0.1 * sin(time * 2.1 + z);
  R::inst(portal, {.x = x, .y = y, .z = z, .s = S, .c = TEAM_COL[p], .seed = 0.4, .dz = (1 - E) * 0.9, .hot = 0.2, .kind = 4});
  if (o > 0) R::quad(1, PORTAL, x, y, z, 0, PR * 1.03 * S, PR * 0.93 * S, p == N.me ? V3{0.13, 0.36, 1.15} : V3{1.15, 0.16, 0.1}, 1, o);
  R::quad(1, GLOW, x, y, z, 0, 1.9 * S * E, 1.8 * S * E, C, 0.16 * b), R::light(x, y, z + 0.9, C, 2.6 * E * b, 5);
  R::quad(0, RUNE, x, 0.09, z, 0, 0.98 * S, 0.98 * S, C, 0.34 * E * b, time * 0.35), R::quad(0, BLOB, x, 0.085, z, 0, 1.2 * S, 0.8 * S, {0, 0, 0}, 0.5 * E);
  if (dice() < d * 5 * E) { const double a = rnd(TAU), r = PR * S * 1.1; put({.t = GLOW, .x = x + sin(a) * r, .y = y + cos(a) * r * 0.86, .z = z - cos(a) * r * 0.5, .s0 = rnd(0.05, 0.11), .s1 = 0.02, .c = C, .life = 0.8, .vx = -sin(a) * r * 1.1, .vy = -cos(a) * r * 0.95, .vz = cos(a) * r * 0.55}); }
}
/** 거점의 둘레와 점령도, 거점과 집에 선 포탈. 주인이 바뀌면 고리가 사라졌다가 새 편의 색으로 다시 솟는다 */
void outposts(const Seen &v, double d) {
  for (size_t i = 0; i < v.po.size(); i++) {
    const auto [own, by, k, busy] = v.po[i];
    const PostSpot &q = D.posts[i];
    PostNow &s = N.posts[i];
    if (N.snap) s.own = own, s.e = own < 0 ? 0 : 1, s.k = k;
    s.k = k < 1 && s.k > 50 ? 0 : damp(s.k, k, 12, d), s.e = clampd(s.e + (s.own == own && own >= 0 ? d / 1.1 : -d / 0.45));
    if (s.e <= 0) s.own = own;
    if (close(q.x, q.z, 1.5)) R::quad(0, FXT::POST, q.x, 0.052, q.z, 0, q.r, q.r, by < 0 ? V3{0.5, 0.45, 0.6} : by == N.me ? V3{0.24, 0.52, 1.25} : V3{1.25, 0.2, 0.12}, 1, s.k / 100, own < 0 ? 0 : own == N.me ? 1 : 2, busy);
    if (s.own < 0) continue;
    const Pt o = D.doors[s.own][i];
    ringGate(q.x, q.pz, 1, s.e, s.own, d), ringGate(o.x, o.z, A.PORT_HOME, s.e, s.own, d);
  }
}

// ------------------------------------------------ 공허의 균열과 몬스터
/** 조짐의 별, 그리고 몬스터가 걸어 나오는 동안에만 열리는 돌문과 소용돌이 */
void rift(const Seen &v, double d) {
  constexpr double GATE_OPEN = 0.9, GATE_CLOSE = 1.7; // 몬스터가 나오기 몇 초 전에 열리고, 나온 지 몇 초 뒤에 닫히는지
  Gate &G = N.gate;
  const V3 C = TEAM_HOT[2];
  const double time = N.time, left = v.rf.left;
  const int st = v.rf.st;
  if (st) G.x = v.rf.x, G.z = v.rf.z;
  const bool wide = (st == 1 && left < GATE_OPEN) || (st == 2 && D.rift.STAY - left < GATE_CLOSE);
  G.k = N.snap ? 0 : clampd(G.k + (wide ? d / 0.8 : -d / 0.8)), G.mark = N.snap ? st == 1 : damp(G.mark, st == 1 || wide ? 1 : 0, 4, d);
  if ((G.k <= 0 && G.mark < 0.01) || !close(G.x, G.z, 1.35)) return;
  const double q = st == 1 ? clampd(1 - left / D.rift.WARN) : 1, b = 0.85 + 0.15 * sin(time * (2 + 9 * q * (st == 1)));
  R::quad(0, OMEN, G.x, 0.05, G.z, 0, 5.2, 5.2, C, G.mark * b, q);
  if (st == 1) { const double w = 1 - std::fmod(time * 0.9, 1); R::quad(0, CIRCLE, G.x, 0.06, G.z, 0, 1 + 5 * w, 1 + 5 * w, C, 0.8 * (1 - w) + 0.15, 0); } // 별로 모여드는 고리
  R::light(G.x, 0.8, G.z, C, 2.2 * G.mark * b, 8);
  if (dice() < d * 16 * G.mark) { const double a = rnd(TAU), r = rnd(0.4, 4.6); put({.t = GLOW, .x = G.x + sin(a) * r, .y = 0.1, .z = G.z + cos(a) * r, .s0 = rnd(0.05, 0.13), .c = C, .life = rnd(0.9, 1.8), .vy = rnd(0.6, 1.8)}); }
  if (st == 1) R::quad(2, LASER, G.x, 0.05, G.z, 0, 0.1 + 0.12 * q, 0.1, C, 0.55 * b, 0, 0, 0, 0, G.x, 12, G.z - 3), R::quad(1, PILLAR, G.x, 3.4, G.z, 0, 0.7 + 0.5 * q, 4, C, 0.2 * b);
  if (G.k <= 0) return;
  const double e = 1 - std::pow(1 - G.k, 3), gz = G.z - GATE_Z, S = GATE_S;
  const auto at = [&](double a, double r, double h) { const V3 p = Beasts::at(G.mo, "ring", sin(a) * r, cos(a) * r, h); return V3{G.x + p.x * S, p.y * S, gz + p.z * S}; };
  Beasts::step(G.mo, {.dt = d, .time = time, .s = S, .open = e});
  R::hero(G.mo.k, {.x = G.x, .z = gz, .s = S, .c = VOID_COL, .seed = 0.3, .dz = (1 - e) * 0.8}, G.mo.out.data());
  const V3 c = at(0, 0, 0);
  quad(1, GLOW, c, 0, 5.2 * e, 5.2 * e, C, 0.4), quad(1, PORTAL, c, 0, 1.52 * S, 1.42 * S, C, 1, e), R::light(c.x, 1.6, c.z + 1.2, C, 8 * e, 8);
  for (int i = 0; i < 7; i++) { const V3 p = at(-2 + i * 0.67, 1.5, 0.12); const double s = (0.75 + 0.33 * sin(i * 2.3)) * e; R::quad(1, FLAME, p.x, p.y + s * 0.6, p.z, 0, s * 0.55, s, C, 0.8, 0, i * 0.37); }
  R::quad(0, BLOB, G.x, 0.03, gz + 0.4, 0, 3.9, 2.2, {0, 0, 0}, 0.6 * e);
  if (dice() < d * 12) { const V3 p = at(rnd(TAU), 1.3, 0.1); put({.t = GLOW, .x = p.x, .y = p.y, .z = p.z, .s0 = rnd(0.08, 0.2), .s1 = 0.02, .c = C, .life = 0.8, .vx = (c.x - p.x) * 1.1, .vy = (c.y - p.y) * 1.1, .vz = (c.z - p.z) * 1.1}); }
}
V3 headOf(const Wild &b, double x, double y, double z) { const V3 p = Beasts::at(b.mo, b.kind == Beasts::SHAMAN ? "haR" : "head", x, y, z); return {b.x + p.x * b.s, b.y + p.y * b.s, b.z + p.z * b.s}; }
void pack(const Seen &v, double d, double dt) {
  const double time = N.time;
  for (const auto &[id, kind, x, z, yaw, hp, max_, fl, hop] : v.w) {
    Wild *at = N.wild.get(id);
    if (!at) {
      Wild n;
      n.id = id, n.p = 2, n.kind = kind, n.x = x, n.z = z, n.yaw = yaw, n.hp = n.lag = hp, n.seed = std::fmod(id * 0.618, 1), n.born = std::erase(N.newborn, id) ? 0 : 9, n.s = BEAST_S[kind], n.mo = Beasts::make(kind);
      at = N.wild.add(std::move(n));
    }
    Wild &b = *at;
    const double ox = b.x, oz = b.z;
    b.no = N.tick, b.hp = hp, b.max = max_, b.born += d;
    b.x = damp(ox, x, 26, d), b.z = damp(oz, z, 26, d), b.yaw = dampAng(b.yaw, yaw, 12, d);
    if (d > 0.001) b.vx = damp(b.vx, clampd((b.x - ox) / d, -8, 8), 10, d), b.vz = damp(b.vz, clampd((b.z - oz) / d, -8, 8), 10, d);
    b.flash = max(0.0, b.flash - d * 6), b.hot = max(0.0, b.hot - d * 2), b.lag = hp < b.lag ? damp(b.lag, hp, 4, dt) : hp;
    if (!close(b.x, b.z, 1.2)) continue;
    // 문에서 걸어 나온다
    const double k = smooth(0, 1.3, b.born), Z = b.z - GATE_Z * (1 - k), y = b.y = 1.9 * (1 - k) + (hop >= 0 ? sin(hop * PI) * 2.4 : 0), S = b.s * mix(0.4, 1, k), r = D.beasts[kind].r;
    Beasts::step(b.mo, {.dt = fl & 2 ? d * 0.15 : d, .time = time, .yaw = b.yaw, .vx = b.vx, .vz = b.vz - (k < 1 ? 0.6 : 0), .s = S});
    R::hero(b.mo.k, {.x = b.x, .y = y, .z = Z, .s = S, .c = VOID_COL, .seed = b.seed, .flash = b.flash * 0.4, .dz = (1 - k) * 0.7, .hot = b.mo.act ? 0.2 : 0}, b.mo.out.data());
    const double far_ = clampd(1 - y * 0.5, 0.4, 1);
    R::quad(0, BLOB, b.x, 0.03, Z, 0, r * 2, r * 2, {0, 0, 0}, 0.65 * far_ * k), R::quad(0, FOG, b.x, 0.08, Z, b.seed * 9 + time * 0.3, r * 1.9, r * 1.9, {0.42, 0.2, 0.85}, 0.45 * k, 0, b.seed * 3);
    R::light(b.x, 2, Z, TEAM_HOT[2], 3, 6.5);
    b.puff -= d * (7 + (hop >= 0 ? 50 : 0));
    while (b.puff < 0) { b.puff += rnd(0.7, 1.3); const double a = rnd(TAU), q = rnd(0.2, 1) * r; put({.m = 0, .t = SMOKE, .x = b.x + sin(a) * q, .y = rnd(0.05, 0.2), .z = Z + cos(a) * q, .rot = rnd(TAU), .spin = rnd(-0.5, 0.5), .s0 = 0.35, .s1 = rnd(1.3, 2.2), .c = {0.36, 0.16, 0.7}, .a = 0.5, .life = rnd(0.8, 1.4), .vx = sin(a) * 0.4, .vz = cos(a) * 0.4, .dr = 1.2, .in = 0.18, .out = 0.25}); }
    if (kind == Beasts::SHAMAN) quad(1, GLOW, headOf(b, 0, -0.1, 0.1), 0, 1.3, 1.3, TEAM_HOT[2], 0.6 + 0.2 * sin(time * 3));
    if (fl & 2) for (int i = 0; i < 3; i++) R::quad(1, FXT::STAR, b.x + cos(time * 5 + i * 2.1) * 0.7 * r, 2.1 * b.s, b.z + sin(time * 5 + i * 2.1) * 0.4 * r, 0, 0.24, 0.24, {1.5, 1.2, 0.5}, 1);
    if (fl & 4) R::quad(0, HEX, b.x, 0.05, b.z, 0, r * 1.5, r * 1.5, orbCol(FROST), 0.4, 1);
  }
  N.wild.drop([](const Wild &b) { return b.no != N.tick; });
  // 쓰러진 몬스터는 무릎을 꿇고 보랏빛 재로 흩어진다
  for (size_t i = N.corpses.size(); i--;) {
    Wild &b = *N.corpses[i];
    if ((b.t += d) > (b.gone2 ? 0.8 : 1.9)) { N.corpses.erase(N.corpses.begin() + i); continue; }
    Beasts::step(b.mo, {.dt = d, .time = time, .yaw = b.yaw, .s = b.s, .flat = b.gone2 ? 0 : smooth(0, 0.7, b.t)});
    R::hero(b.mo.k, {.x = b.x, .z = b.z, .s = b.s, .c = VOID_COL, .seed = b.seed, .flash = max(0.0, 0.7 - b.t * 2), .dz = b.gone2 ? b.t * 1.2 : max(0.0, b.t - 0.55) * 0.72, .hot = 1}, b.mo.out.data());
    if (!b.gone2 && dice() < d * 40) put({.t = GLOW, .x = b.x + rnd(-1, 1) * b.s, .y = rnd(0.2, 2) * b.s, .z = b.z + rnd(-0.8, 0.8) * b.s, .s0 = rnd(0.06, 0.18), .c = TEAM_HOT[2], .life = rnd(0.7, 1.5), .vy = rnd(0.6, 2)});
  }
}
/** 몬스터의 몸짓과 그 순간의 효과. t 초 뒤에 맞는다 */
void bact(const Json &e, bool seen, double pan, double vol) {
  const int id = e["id"].i();
  Wild *w = N.wild.get(id);
  if (!w) return;
  const string act = e["a"].str;
  const double t = e["t"].n(), yaw = e["yaw"].n(), sx = sin(yaw), sz = cos(yaw);
  const int n = e["n"].i(), kind = w->kind;
  Beasts::begin(w->mo, act, t);
  if (!seen) return;
  if (t > 0.5) Sound::charge(t, pan, vol * 0.4);
  later(max(0.0, t - 0.03), [=] {
    Wild *at = N.wild.get(id);
    if (!at) return;
    const Wild &b = *at;
    const V3 c = VOID_, dark = {0.1, 0.04, 0.2};
    const double x = b.x, z = b.z;
    Sound::beast(act, kind, pan, vol);
    if (act == "slam") {
      const double X = x + sx * 2, Z = z + sz * 2;
      ring(X, Z, {1.5, 1.1, 1.9}, 0.3, 3.7, 0.4, 0.8, 0.1), ring(X, Z, c, 0.4, 4.2, 0.6, 1.1, 0.18), flat(SCORCH, X, Z, c, 3.5, 3.5, 3, 1), smoke(X, 0.2, Z, dark, 16, 2.4, 1.7, 1.1, 0.8), sparks(X, 0.3, Z, c, 26, 9, 0.09, 0.7), N.shake = max(N.shake, 0.55 * vol);
      for (int i = 0; i < 10; i++) { const double a = (i * TAU) / 10 + 0.2; spike(X + sin(a) * 2.9, Z + cos(a) * 2.9, SHARD, rnd(0.8, 1.3), 1.2, a, i * 0.01); }
    } else if (act == "swipe") put({.m = 0, .t = SLASH_FOE, .x = x, .y = 1.2, .z = z, .rot = yaw, .s0 = 4.3, .s1 = 4.6, .c = c, .a = 1, .life = 0.3, .in = 0, .out = 0.45, .q2 = 1.1, .q3 = 1}), smoke(x + sx * 2.5, 0.1, z + sz * 2.5, dark, 7, 0.9, 1.1, 0.6, 0.6);
    else if (act == "gust") {
      for (int i = 0; i < 3; i++) later(i * 0.07, [=] { const Wild *b = N.wild.get(id); ring(b ? b->x : x, b ? b->z : z, c, 0.8, 5.1, 0.5, 0.8, 0.1); });
      put({.m = 0, .t = SWIRL, .x = x, .y = 0.09, .z = z, .s0 = 1, .s1 = 5.1, .c = c, .a = 0.8, .life = 0.6, .in = 0.05, .ease = true});
      for (int i = 0; i < 18; i++) { const double a = (i * TAU) / 18; put({.t = SMOKE, .x = x + sin(a), .y = 0.3, .z = z + cos(a), .rot = rnd(TAU), .s0 = 0.5, .s1 = 1.5, .c = {0.22, 0.07, 0.42}, .a = 0.7, .life = 0.7, .vx = sin(a) * 7, .vz = cos(a) * 7, .dr = 2.5}); }
      N.shake = max(N.shake, 0.4 * vol);
    } else if (act == "breath") {
      for (int i = 0; i < 26; i++) later(i * 0.034, [=] {
        const Wild *b = N.wild.get(id);
        if (!b) return;
        const V3 o = headOf(*b, 0, -0.05, 0.45);
        for (int j = 0; j < 3; j++) { const double y = yaw + rnd(-0.34, 0.34), w = rnd(9.5, 14.5); put({.t = j ? GLOW : SMOKE, .x = o.x, .y = o.y, .z = o.z, .rot = rnd(TAU), .spin = rnd(-2, 2), .s0 = 0.35, .s1 = j ? 1 : 1.7, .c = j ? (j > 1 ? V3{1.5, 0.85, 1.9} : c) : V3{0.17, 0.05, 0.34}, .a = j ? 0.95 : 0.9, .life = rnd(0.45, 0.62), .vx = sin(y) * w, .vy = -o.y / 0.55, .vz = cos(y) * w, .in = 0.05, .out = 0.55}); }
        if (i % 6 == 0) light(o, c, 3, 7), glow(o, c, 1.8, 0.2, 0.9);
        if (i % 4 == 0) { const double r = rnd(3, 8); smoke(b->x + sx * r, 0.15, b->z + sz * r, dark, 1, 0.8, 1, 0.9, 0.6); }
      });
    } else if (act == "bolt") { const V3 o = headOf(b); glow(o, c, 1.8, 0.25), sparks(o.x, o.y, o.z, c, 10, 4, 0.06, 0.4); }
    else if (act == "call") flat(RUNE, x, z, c, 0.8, 3.4, 1, 1, {.ease = true, .spin = 2}), ring(x, z, c, 0.4, 3.6, 0.6, 0.9), motes(x, z, c, 16, 1);
    else if (act == "bite") put({.m = 0, .t = SLASH_FOE, .x = x, .y = 0.7, .z = z, .rot = yaw, .s0 = 3, .s1 = 3.2, .c = c, .a = 0.9, .life = 0.2, .in = 0, .out = 0.45, .q2 = 0.8, .q3 = n % 2 ? 1. : -1.});
    else if (act == "leap") {
      smoke(x, 0.2, z, dark, 7, 0.5, 0.9, 0.7, 0.7), later(0.33, [=] {
        const Wild *b = N.wild.get(id);
        if (b) ring(b->x, b->z, c, 0.3, 3, 0.4, 1), smoke(b->x, 0.1, b->z, dark, 11, 1.1, 1.4, 0.8, 0.7), N.shake = max(N.shake, 0.25 * vol), Sound::thud(pan, vol);
      });
    }
  });
}

// ------------------------------------------------ 날아가는 것
void missiles(const Seen &v, double d) {
  static const int shuriken = R::mesh("shuriken");
  for (const auto &[id, kind, p, x_, z_, yaw] : v.s) {
    const double x = x_, z = z_;
    const auto [at, fresh] = N.shots.try_emplace(id);
    Missile &s = at->second;
    if (fresh) s.x = x, s.z = z, s.seed = std::fmod(id * 0.618, 1);
    const double ox = s.x, oz = s.z, sy = sin(yaw), cy = cos(yaw);
    const bool foe = p != N.me;
    const V3 c = TEAM_HOT[p > 1 ? 2 : foe ? 1 - N.me : p], col = TEAM_COL[foe ? 1 - N.me : p];
    const double dim = foe ? 1 : 0.72;
    s.no = N.tick, s.t += d, s.x = x, s.z = z;
    if (!close(x, z, 1.1)) continue;
    // 상대의 탄: 어두운 테두리, 새빨간(몬스터는 보랏빛) 몸, 하얗게 타는 심. 길이 k, 반폭 w
    const auto dart = [&](double y, double w, double k) { if (foe) R::quad(2, DART, x - sy * k, y, z - cy * k, 0, w, w, p > 1 ? VOID_ : FOE, 1, 0, 0, 0, 0, x + sy * w * 1.25, y, z + cy * w * 1.25); };
    const auto tail = [&](double y, double w, double a, double k) { if (!foe) R::quad(2, SPARK, x - sy * k, y, z - cy * k, 0, w, w, c, a, 0, 0, 0, 0, x, y, z); };
    if (kind == "orb") {
      const double y = 0.95 + 0.06 * sin(s.t * 20);
      dart(y, 0.36, 1.25), R::quad(1, GLOW, x, y, z, 0, 1.15, 1.15, c, foe ? 0.2 : 0.35);
      if (!foe) R::quad(1, DOT, x, y, z, 0, 0.42, 0.42, c, 0.8), R::quad(1, FXT::STAR, x, y, z, s.t * 9, 0.5, 0.5, c, 0.35);
      tail(y, 0.3, 0.5, 1.3), R::light(x, y, z, c, 1.3 * dim, 3.6);
      if (d > 0) put({.t = GLOW, .x = mix(ox, x, dice()), .y = y, .z = mix(oz, z, dice()), .s0 = 0.5, .s1 = 0.1, .c = c, .a = 0.3, .life = 0.3, .in = 0});
    } else if (kind == "star" || kind == "mini") {
      const bool b = kind == "mini";
      dart(0.72, b ? 0.24 : 0.32, b ? 0.8 : 1.15);
      R::inst(shuriken, {.x = x, .y = 0.92, .z = z, .s = b ? 0.6 : 0.85, .c = b && !foe ? orbCol(BOUNCE) : col, .seed = s.seed, .yaw = s.t * 30, .roll = 0.12, .hot = 0.4, .kind = 4});
      tail(0.92, b ? 0.09 : 0.13, 0.65, 1.1);
      if (!foe) R::quad(1, GLOW, x, 0.92, z, 0, 0.6, 0.6, b ? orbCol(BOUNCE) : c, 0.2);
    } else if (kind == "wave") {
      for (const int i : {1, -1}) R::quad(0, foe ? SLASH_FOE : SLASH, x - sy * 0.6, 0.855 + i * 0.005, z - cy * 0.6, yaw, 1.15, 1.15, foe ? FOE : c, foe ? 1 : 0.75, 0.5, s.seed, 0.95, i);
      R::light(x, 0.9, z, c, 0.8, 2.6);
    } else if (kind == "disc" || kind == "meteor") { // 꿰뚫는 큰 표창, 유성 표창
      const bool big = kind == "meteor";
      const double y = big ? 1.1 : 0.85, w = big ? 2.5 : 1.7;
      dart(y - 0.25, w * 0.36, big ? 3.4 : 1.9);
      R::inst(shuriken, {.x = x, .y = y, .z = z, .s = w, .c = col, .seed = s.seed, .yaw = s.t * (big ? 22 : 26), .roll = 0.1, .hot = 0.4, .kind = 4});
      R::quad(1, GLOW, x, y, z, 0, w * 1.2, w * 1.2, c, big ? 0.4 : 0.25), R::quad(0, SWIRL, x, 0.1, z, 0, w * 0.75, w * 0.75, c, 0.4, s.t * 4), R::light(x, y, z, c, big ? 2.6 : 1.3, big ? 6 : 4);
      tail(y, big ? 0.6 : 0.3, 0.7, big ? 4.2 : 2);
      if (d > 0) for (int i = 0; i < (big ? 3 : 1); i++) put({.t = big && i ? FXT::STAR : GLOW, .x = mix(ox, x, dice()) + rnd(-0.4, 0.4), .y = y + rnd(-0.2, 0.2), .z = mix(oz, z, dice()) + rnd(-0.4, 0.4), .rot = rnd(TAU), .s0 = big ? 0.5 : 0.4, .s1 = 0.06, .c = c, .a = 0.4, .life = big ? 0.7 : 0.35, .in = 0});
    } else if (kind == "void") { // 주술사의 탄: 큰 보랏빛 불덩이와 검은 연기
      dart(0.95, 0.46, 1.5), R::quad(1, GLOW, x, 0.95, z, 0, 1.5, 1.5, c, 0.25), R::light(x, 0.95, z, c, 1.3, 4);
      if (d > 0) put({.t = SMOKE, .x = mix(ox, x, dice()), .y = 0.85, .z = mix(oz, z, dice()), .s0 = 0.32, .s1 = 0.6, .c = {0.12, 0.04, 0.24}, .a = 0.7, .life = 0.45, .in = 0});
    } else if (kind == "fire") {
      dart(0.8, 0.2, 0.6);
      if (!foe) R::quad(1, GLOW, x, 0.8, z, 0, 0.62, 0.62, c, 0.3), R::quad(1, DOT, x, 0.8, z, 0, 0.2, 0.2, c, 0.8);
      tail(0.8, 0.12, 0.5, 0.7);
    } else { // 타워의 빛덩이: 꼭대기에서 내려온다
      if (s.y0 != s.y0) { s.y0 = 3.4; for (const Tower &t : N.towers) if (t.core && hypotv(t.x - x, t.z - z) < 4) s.y0 = CORE_Y; }
      const double y = mix(s.y0, 1, clampd(s.t / 0.32));
      dart(y, 0.5, 1.7), R::quad(1, GLOW, x, y, z, 0, 1.7, 1.7, c, foe ? 0.6 : 0.9);
      if (!foe) R::quad(1, DOT, x, y, z, 0, 0.5, 0.5, c, 1);
      R::light(x, y, z, c, 5 * dim, 5);
      if (d > 0) for (int i = 0; i < 2; i++) put({.t = GLOW, .x = mix(ox, x, dice()), .y = y + rnd(-0.1, 0.1), .z = mix(oz, z, dice()), .s0 = 0.75, .s1 = 0.1, .c = c, .a = 0.8, .life = 0.35, .in = 0});
    }
  }
  std::erase_if(N.shots, [](const auto &s) { return s.second.no != N.tick; });
}
} // namespace View
