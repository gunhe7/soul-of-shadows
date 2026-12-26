// 큰 장면들: 본대가 무너지는 마지막 장면, 영혼의 비행, 대전을 여는 의식
#include "stage.hpp"

namespace View {
static bool under(double n) { return n > dice(); } // for (let n = d * 26; n > Math.random(); n--)
static void toss(const char *n, double x, double y, double z, double v, double up, double s, V3 c, int k, double a = NAN, double w = NAN, double u = NAN) {
  if (N.wreck.size() >= 130) return;
  const double turn = a; // 던지는 쪽을 정해 주면 돌아앉은 각도도 그쪽이다
  if (a != a) a = rnd(TAU);
  N.wreck.push_back({n, x + sin(a) * 0.5, y, z + cos(a) * 0.5, sin(a) * v, cos(a) * v, up, turn != turn ? rnd(TAU) : turn, rnd(TAU), w != w ? rnd(-6, 6) : w, u != u ? rnd(-6, 6) : u, s, c, k, dice()});
}

// ------------------------------------------------ 마지막 장면
// 본대 타워에 금이 가며 빛이 새어 나온다 -> BOOM 에 수정이 터지고 성채가 주저앉는다 -> POSE 부터 다섯 유닛이 그 앞에 모인다.
// 이긴 쪽은 무기를 치켜들고 하늘에 불꽃이 터진다. 진 쪽은 무릎을 꿇은 채 재가 되어 흩어진다.
/** 터지는 순간 */
static void shatter(const Finale &F) {
  const double x = F.x, z = F.z;
  const V3 c = TEAM_HOT[F.p], dim = TEAM_COL[F.p], W = {1.9, 1.7, 1.4};
  N.flash = 1.1, N.flashC = shade(c, 4, 2.5), N.shake = 1.5, N.stop = 0.24;
  for (int i = 0; i < 7; i++) later(i * 0.09, [=] { ring(x, z, i % 3 == 1 ? GILT : i ? c : W, 0.8, 9 + i * 3.4, 1.1, 1.2, 0.12); });
  pillar(x, z, W, 1.5, 15, 0.7, 1.3), pillar(x, z, c, 3.4, 13, 1.9, 1.2), beam(LASER, {x, 0, z}, {x, 34, z - 9}, c, 2.6, 1.5, 1.2), beam(LASER, {x, 0, z}, {x, 34, z - 9}, W, 0.9, 1, 1.2);
  for (int i = 0; i < 14; i++) { const double a = (i * TAU) / 14 + 0.1, L = rnd(7, 13); beam(LASER, {x, CORE_Y - 1, z}, {x + sin(a) * L, rnd(0.2, 7), z + cos(a) * L}, i & 1 ? c : GILT, 0.42, 0.6, 1); }
  sparks(x, CORE_Y, z, c, 90, 17, 0.16, 1.4), sparks(x, CORE_Y, z, GILT, 60, 13, 0.12, 1.5), sparks(x, 1.5, z, W, 40, 11, 0.1, 0.9), glow(x, CORE_Y, z, W, 9, 0.5, 1.2), motes(x, z, c, 60, 2.6, 7);
  for (int i = 0; i < 40; i++) { const double a = (i * TAU) / 40, s = rnd(4, 9); put({.t = SMOKE, .x = x + sin(a) * 1.8, .y = rnd(0.2, 1), .z = z + cos(a) * 1.8, .rot = rnd(TAU), .spin = rnd(-0.5, 0.5), .s0 = rnd(1, 1.7), .s1 = rnd(2.8, 4.4), .c = {0.24, 0.19, 0.33}, .a = 0.85, .life = rnd(1.6, 2.8), .vx = sin(a) * s, .vy = rnd(0.3, 1.8), .vz = cos(a) * s, .dr = 2.1}); }
  for (int i = 0; i < 14; i++) smoke(x, rnd(1, 4.5), z, {0.2, 0.15, 0.28}, 1, 1.6, 2.6, 2.2, 0.8);
  flat(SCORCH, x, z, c, 7.5, 7.5, 30, 1);
  for (int i = 0; i < 34; i++) toss("crystal", x, CORE_Y + rnd(-1, 1), z, rnd(3, 12), rnd(1, 10), rnd(0.4, 1.3), dim, 3);
  for (int i = 0; i < 40; i++) toss("chunk", x, rnd(0.8, 4), z, rnd(2, 8), rnd(3, 10), rnd(0.4, 1.25), {0.45, 0.3, 1.2}, 2);
  for (int i = 0; i < 2; i++) toss("halo", x, CORE_Y, z, rnd(3, 4), rnd(6, 9), i ? 2.12 : 1.28, dim, 4, PI + (i ? 0.9 : -0.9), rnd(2, 4), rnd(3, 5)); // 고리는 유닛이 설 앞쪽을 피해 뒤로 날아간다
  for (int i = 0; i < 16; i++) { const double a = (i * TAU) / 16; spike(x + sin(a) * 4.4, z + cos(a) * 4.4, dim * 0.7, rnd(1.2, 2), 2.6, a, 0.05 + i * 0.012); }
  Sound::towerFall(0, 1, true, F.p == N.me);
}
/** 승리: 무기를 치켜들고, 부서진 성채에서 빛이 솟고, 하늘에 불꽃이 터진다 */
static void cheer(Finale &F, double q, double d, double was) {
  const double x = F.x, z = F.z;
  const V3 C = COOL[1];
  for (int i = 0; i < 9; i++) { const double a = (i - 4) * 0.23 + 0.05 * sin(N.time * 0.5 + i), L = 17, on = smooth(0.1 + abs(i - 4) * 0.08, 0.8 + abs(i - 4) * 0.08, q); R::quad(2, LASER, x, 0.5, z - 0.6, 0, 0.55 + 0.2 * (i & 1), 0.5, i & 1 ? C : GILT, 0.34 * on, 0, 0, 0, 0, x + sin(a) * L, 0.5 + cos(a) * L, z - 2.5); }
  R::quad(0, RUNE, x, 0.05, z + 4.8, 0, 6.6, 6.6, GILT, 0.42 * smooth(0, 1, q), N.time * 0.12, 0, 0.24), R::quad(1, GLOW, x, 2, z, 0, 9, 9, GILT, 0.32), R::light(x, 3.4, z + 8.5, {1.3, 1.05, 0.75}, 9, 13), R::light(x, 3, z, GILT, 8, 12);
  const int sel = N.last->me.sel;
  for (int i = 0; i < 5; i++) {
    const double at = POSE + 0.4 + i * 0.13;
    if (!(was < at && F.t >= at)) continue;
    const int id = N.me * TEAM + (!i ? sel : i <= sel ? i - 1 : i);
    begin(N.units[id], 'r', 0.45), later(0.45, [=] { const Unit &u = N.units[id]; const V3 c = i ? C : GILT; ring(u.x, u.z, c, 0.3, 2.6, 0.5, 0.9, 0.1), sparks(u.x, 2.4, u.z, c, 22, 7, 0.09, 0.9); });
  }
  for (double n = d * 26; under(n); n--) put({.t = dice() < 0.3 ? FXT::STAR : GLOW, .x = x + rnd(-9, 9), .y = rnd(6, 9), .z = z + rnd(-1, 8), .rot = rnd(TAU), .spin = rnd(-3, 3), .s0 = rnd(0.07, 0.2), .c = dice() < 0.6 ? GILT : C, .a = 0.9, .life = rnd(2.2, 3.4), .vx = rnd(-0.6, 0.6), .vy = rnd(-2.6, -1.2)}); // 내려앉는 빛 조각
  if ((F.fire -= d) <= 0) { // 하늘의 불꽃
    F.fire = q < 5 ? rnd(0.16, 0.42) : rnd(0.6, 1.3);
    const double X = x + rnd(-9, 9), Y = rnd(5.4, 8.8), Z = z - rnd(1, 5), w = dice();
    const V3 k = w < 0.45 ? GILT : w < 0.8 ? C : V3{1.1, 0.5, 1.7};
    const int n = 26;
    beam(LASER, {X, 0.4, Z}, {X, Y, Z}, k, 0.12, 0.3, 0.7), glow(X, Y, Z, k, 4, 0.4, 0.9), Sound::burst(clampd((X - x) / 10, -0.8, 0.8), q < 5 ? 0.6 : 0.22);
    for (int i = 0; i < n; i++) { const double a = (i * TAU) / n, s = rnd(3.6, 5.4), e = rnd(-0.4, 1); put({.m = 2, .t = SPARK, .x = X, .y = Y, .z = Z, .s0 = rnd(0.07, 0.13), .c = k, .life = rnd(0.9, 1.5), .vx = sin(a) * s, .vy = cos(a) * s * 0.6 + e * 2, .vz = cos(a) * s * 0.5, .g = 3.2, .dr = 1.3, .in = 0, .trail = 0.09}); }
  }
}
/** 패배: 무릎을 꿇은 유닛들이 재와 영혼의 빛으로 흩어진다 */
static void mourn(const Finale &F, double q, double d) {
  const double x = F.x, z = F.z;
  R::light(x, 3, z + 8, {0.6, 0.55, 0.9}, 5, 11), R::quad(1, GLOW, x, 1.2, z, 0, 5.5, 5.5, WARM[1], 0.22 + 0.08 * sin(N.time * 2)), R::light(x, 1, z, WARM[1], 4, 8);
  for (double n = d * 22; under(n); n--) put({.t = GLOW, .x = x + rnd(-8, 8), .y = rnd(0, 3), .z = z + rnd(-2, 7), .s0 = rnd(0.04, 0.11), .c = {1.5, 0.4, 0.14}, .a = 0.8, .life = rnd(1.6, 3), .vx = rnd(0.2, 1), .vy = rnd(0.5, 1.6)}); // 불티
  for (double n = d * 16; under(n); n--) put({.t = SMOKE, .x = x + rnd(-9, 9), .y = rnd(4, 7), .z = z + rnd(-1, 8), .rot = rnd(TAU), .spin = rnd(-2, 2), .s0 = rnd(0.07, 0.17), .c = {0.2, 0.18, 0.24}, .a = 0.9, .life = rnd(2.4, 4), .vx = rnd(0.1, 0.8), .vy = rnd(-1.8, -0.8)}); // 내리는 재
  if (dice() < d * 5) smoke(x + rnd(-1.6, 1.6), 0.6, z + rnd(-1, 1), {0.12, 0.09, 0.17}, 1, 0.9, 1.6, 2.6, 0.55);
  for (int i = 0; i < 5; i++) {
    const double k = (q - 2.4 - i * 0.3) / 2.2;
    if (k > 0 && k < 1) for (double n = d * 46; under(n); n--) put({.t = GLOW, .x = x + LINE_AT[i][0] + rnd(-0.4, 0.4), .y = rnd(0.1, 1.7), .z = z + LINE_AT[i][1] + rnd(-0.3, 0.3), .s0 = rnd(0.06, 0.17), .s1 = 0.02, .c = i ? V3{0.4, 0.55, 1.4} : V3{1.4, 1.05, 0.5}, .life = rnd(1.2, 2.4), .vx = rnd(0, 0.9), .vy = rnd(0.8, 2.2)});
  }
}
/** 한 장면. 카메라가 볼 곳을 돌려준다 */
Shot5 finale(const Seen &, double d, double dt) {
  Finale &F = *N.cine;
  const double was = F.t, x = F.x, z = F.z, t = (F.t += dt), time = N.time;
  const V3 c = TEAM_HOT[F.p];
  const auto pass = [&](double s) { return was < s && F.t >= s; };
  if (t < BOOM) { // 금이 가고, 새어 나온 빛이 사방으로 뻗고, 돌이 떨어진다
    const double k = t / BOOM;
    N.shake = max(N.shake, 0.2 + 0.42 * k * k);
    for (int i = 0; i < 16; i++) {
      const double on = smooth(i * 0.055, i * 0.055 + 0.14, k);
      if (on <= 0) continue;
      const double a = i * 2.4 + 0.3 * sin(time * 0.8 + i), e = -0.35 + std::fmod(i * 0.618, 1) * 1.5, L = (2.2 + 8.5 * k) * on, w = (0.1 + 0.3 * k) * (0.75 + 0.25 * sin(time * 27 + i * 3));
      R::quad(2, LASER, x, CORE_Y, z, 0, w, w, i % 3 ? c : GILT, 0.95 * on, 0, 0, 0, 0, x + sin(a) * cos(e) * L, max(0.1, CORE_Y + sin(e) * L), z + cos(a) * cos(e) * L);
    }
    R::quad(1, GLOW, x, CORE_Y, z, 0, 3 + 6 * k * k, 3 + 6 * k * k, c, 0.5 + 0.7 * k), R::quad(1, FXT::STAR, x, CORE_Y, z, time * 2, 2 + 3.4 * k, 2 + 3.4 * k, GILT, 0.8 * k), R::light(x, CORE_Y, z, c, 8 + 26 * k * k, 16);
    R::quad(0, RUNE, x, 0.06, z, 0, 4.2 + 2 * k, 4.2 + 2 * k, c, 0.4 + 0.6 * k, time * (0.6 + 5 * k));
    for (double n = d * (30 + 110 * k); under(n); n--) { const double a = rnd(TAU), r = rnd(5, 9), h = rnd(0.3, 9), T = 0.6; put({.t = GLOW, .x = x + sin(a) * r, .y = h, .z = z + cos(a) * r, .s0 = 0.12, .s1 = 0.42, .c = dice() < 0.3 ? GILT : c, .life = T, .vx = (-sin(a) * r) / T, .vy = (CORE_Y - h) / T, .vz = (-cos(a) * r) / T, .in = 0.3, .out = 0.9}); }
    if (dice() < d * (6 + 26 * k)) toss("chunk", x, rnd(2.5, 4.4), z, rnd(1, 3), rnd(0, 2), rnd(0.25, 0.7), {0.45, 0.3, 1.2}, 2), smoke(x + rnd(-1.8, 1.8), 0.3, z + rnd(-1, 1.8), {0.24, 0.19, 0.33}, 2, 0.6, 1.4, 1.2, 0.7);
    for (const double s : {0.35, 1.0, 1.55, 2.0, 2.35}) if (pass(s)) ring(x, z, s > 1.8 ? GILT : c, 0.6, 4 + s * 2, 0.6, 0.9, 0.1), sparks(x, CORE_Y - 1, z, c, 16, 7, 0.09, 0.7), N.shake = max(N.shake, 0.7), Sound::thud(0, 0.7);
  }
  if (F.id >= 0 && pass(BOOM)) shatter(F);
  if (pass(POSE - 0.24) && N.stage) N.stage("veil");
  if (pass(POSE)) { // 다섯 유닛이 모인 자리로
    N.snap = true, N.shake = 0, N.mobs.clear(), N.wild.clear(), N.shots.clear(), N.zones.clear(), N.nums.clear();
    std::erase_if(N.fx, [](const Fx &e) { return e.t != SCORCH; });
    std::erase_if(N.wreck, [&](const Scrap &p) { if (p.z < z + 2) return false; for (const auto &[a, b] : LINE_AT) if (hypotv(p.x - x - a, p.z - z - b) <= 1.7) return true; return false; });
    Sound::over(F.win);
    if (N.stage) N.stage("pose");
    for (Unit &u : N.units) u.fresh = true, u.gone = 0, u.leap.reset(), u.fade = 0, u.mo.act = 0;
    for (int i = 0; i < 5; i++) {
      const double X = x + LINE_AT[i][0], Z = z + LINE_AT[i][1];
      later(0.1 + i * 0.09, [=, win = F.win] {
        const V3 c = i ? COOL[1] : GILT;
        if (win) pillar(X, Z, c, 0.9, 5, 0.8, 0.8), ring(X, Z, c, 0.3, 2.2, 0.6, 0.8, 0.1), motes(X, Z, GILT, 16, 0.6, 3);
        else smoke(X, 0.2, Z, {0.13, 0.1, 0.2}, 8, 0.7, 1.2, 1.6, 0.7);
      });
    }
  }
  if (t >= POSE) { if (F.win) cheer(F, t - POSE, d, was); else mourn(F, t - POSE, d); }
  for (Scrap &p : N.wreck) {
    p.vy -= 14 * d, p.x += p.vx * d, p.y += p.vy * d, p.z += p.vz * d, p.a += p.w * d, p.b += p.u * d;
    const double low = p.k == 4 ? 0.3 : 0.16 * p.s; // k 4 = 고리
    if (p.y < low && p.vy < 0) p.y = low, p.vy *= -0.3, p.vx *= 0.5, p.vz *= 0.5, p.w *= 0.4, p.u *= 0.4;
    R::inst(p.n, {.x = p.x, .y = p.y, .z = p.z, .s = p.s, .c = p.c, .seed = p.r, .yaw = p.a, .pitch = p.b, .hot = p.k == 3 ? 0.6 : 0.4, .kind = (double)p.k});
  }
  // 카메라: 무너질 때는 올려다보고, 터지면 물러난다. 마지막에는 낮은 곳에서 유닛들을 비춘다
  if (t < BOOM) { const double k = smooth(0, BOOM, t); return {x, z + 0.5, mix(29, 25, k), mix(0.86, 0.6, k), mix(2.4, 3.9, k), 5}; }
  if (t < POSE) return {x, z + 1, 30, 0.64, 2.6, 5};
  const double q = t - POSE, e = 1 - std::exp(-q * 0.55);
  if (F.win) return {x, z + 3.6, mix(20, 15.5, e), mix(0.36, 0.44, e), 1.5, 5};
  return {x, z + 3.8, mix(15.5, 21, e), mix(0.46, 0.7, e), 1.1, 5};
}
/** 마지막에 서는 다섯: 영혼이 깃든 유닛이 가운데 앞 */
vector<UnitSeen> lineup(const Seen &v) {
  const Finale &F = *N.cine;
  const double q = F.t - POSE;
  const int sel = v.me.sel;
  vector<UnitSeen> l;
  for (int i = 0; i < 5; i++) {
    const int s = !i ? sel : i <= sel ? i - 1 : i;
    const UnitSeen &b = v.u[N.me * TEAM + s];
    N.units[b.id].fade = F.win ? 0 : smooth(2.4 + i * 0.3, 4.6 + i * 0.3, q) * 0.98;
    UnitSeen u;
    u.id = b.id, u.p = N.me, u.slot = s, u.lv = b.lv, u.big = i ? 1.12 : 1.3, u.x = F.x + LINE_AT[i][0], u.z = F.z + LINE_AT[i][1], u.yaw = -LINE_AT[i][0] * 0.07, u.hp = u.max = 1;
    if (F.win) u.o = b.o;
    l.push_back(std::move(u));
  }
  return l;
}

// ------------------------------------------------ 영혼
/** 새 몸에 깃드는 순간: 빛기둥이 서고 파동이 세 겹으로 번지며, 문양이 몸을 감고 한동안 빛이 피어오른다 */
static void arrive(Unit &a) {
  const double x = a.x, z = a.z;
  const int id = a.id;
  const With on = {.follow = id};
  pillar(x, z, SOUL, 0.95, 6, 0.42, 0.6, on), pillar(x, z, SOUL_W, 0.3, 7, 0.3, 0.7, on), pillar(x, z, SOUL_V, 1.7, 3.6, 0.7, 0.32, on);
  struct Wave { V3 c; double r, s; };
  for (const auto &[c, r, s] : {Wave{SOUL_W, 2.2, 0}, Wave{SOUL, 3.5, 0.06}, Wave{SOUL_V, 4.8, 0.14}}) later(s, [=, c = c, r = r] { const Unit &a = N.units[id]; ring(a.x, a.z, c, 0.3, r, 0.6, 0.62, 0.07); });
  flat(RUNE, x, z, SOUL, 0.5, 2.3, 1.4, 0.6, {.ease = true, .spin = 2.2, .follow = id}), flat(RUNE, x, z, SOUL_V, 0.3, 1.4, 1.2, 0.55, {.ease = true, .spin = -3.2, .follow = id});
  glow(x, 1.2, z, SOUL, 2.6, 0.2, 0.7), sparks(x, 1.1, z, SOUL, 34, 8, 0.09, 0.8), sparks(x, 1.1, z, SOUL_V, 18, 6, 0.08, 0.9), motes(x, z, SOUL, 22, 0.6, 2), motes(x, z, SOUL_V, 12, 0.8, 1.6);
  for (int i = 0; i < 8; i++) { const double s = (i * TAU) / 8 + 0.2, L = i % 2 ? 2.4 : 3.6; beam(LASER, {x + sin(s) * 0.5, 0.35, z + cos(s) * 0.5}, {x + sin(s) * L, 0.1, z + cos(s) * L}, i % 2 ? SOUL_V : SOUL, 0.2, 0.32, 0.7); }
  for (int i = 0; i < 10; i++) later(0.1 + i * 0.09, [=] { const Unit &a = N.units[id]; const double s = i * 1.9; put({.t = GLOW, .x = a.x + sin(s) * 0.75, .y = 0.15, .z = a.z + cos(s) * 0.75, .s0 = 0.3, .s1 = 0.05, .c = i % 3 ? SOUL : SOUL_V, .life = 0.9, .vx = cos(s) * 1.6, .vy = 2.4, .vz = -sin(s) * 1.6, .dr = 0.8, .in = 0}); });
  for (int i = 0; i < 3; i++) later(i * 0.08, [=] { echo(N.units[id], i % 2 ? SOUL_V : SOUL, 0.4); });
  N.shake = max(N.shake, 0.28);
}
/** 영혼을 한 걸음 옮기고 그 자리를 돌려준다. 다 왔으면 깃든다 */
Pos flySoul(double dt) {
  Soul &S = *N.soul;
  Unit &a = N.units[S.to];
  const double was = clampd(S.t / RULE.FLY), t = clampd((S.t += dt) / RULE.FLY), dx = a.x - S.x0, dz = a.z - S.z0, l0 = hypotv(dx, dz), l = l0 ? l0 : 1, wide = min(3.2, l * 0.2) * S.bend, tall = 1.5 + min(1.4, l * 0.05);
  // k 만큼 갔을 때의 자리: 옆으로 휘며 떠올랐다가 새 몸의 가슴께로 내리꽂힌다
  const auto at = [&](double k) { const double e = k * k * (3 - 2 * k), b = sin(e * PI); return V3{S.x0 + dx * e + (dz / l) * b * wide, 1.15 + b * tall, S.z0 + dz * e - (dx / l) * b * wide}; };
  const V3 p = at(t);
  const double beat = 1 + 0.12 * sin(N.time * 38);
  S.x = p.x, S.z = p.z;
  // 머리: 흰 핵, 금빛 불꽃, 서로 엇갈려 도는 두 별
  quad(1, GLOW, p, 0, 2.8, 2.8, SOUL_V, 0.4), quad(1, GLOW, p, 0, 1.5 * beat, 1.5 * beat, SOUL, 0.75), quad(1, GLOW, p, 0, 0.6, 0.6, SOUL_W, 1.2);
  quad(1, FXT::STAR, p, N.time * 5, 1.25, 1.25, SOUL, 0.8), quad(1, FXT::STAR, p, -N.time * 3.4, 0.85, 0.85, SOUL_V, 0.8), light(p, SOUL, 7, 7);
  R::quad(0, GLOW, p.x, 0.06, p.z, 0, 2.2, 2.2, SOUL, 0.28); // 지나가는 땅이 물든다
  // 꼬리: 굵은 빛줄기에 금빛과 보랏빛 두 가닥이 감긴다. 느린 화면에서도 끊기지 않게 지나온 만큼 이어 그린다
  const int n = (int)clampd(ceil((l * (t - was)) / 0.22), 1, 26);
  for (int i = 1; i <= n; i++) {
    const double k = mix(was, t, (double)i / n), w = k * max(9.0, l * 0.9), r = 0.55 * sin(PI * min(1.0, k * 1.15 + 0.05)), nx = dz / l, nz = -dx / l;
    const V3 q = at(k);
    put({.t = GLOW, .x = q.x, .y = q.y, .z = q.z, .s0 = 0.75, .s1 = 0.12, .c = SOUL, .a = 0.34, .life = 0.5, .in = 0}), put({.t = GLOW, .x = q.x, .y = q.y, .z = q.z, .s0 = 0.24, .s1 = 0.05, .c = SOUL_W, .a = 0.6, .life = 0.36, .in = 0});
    for (const int m : {1, -1}) put({.t = GLOW, .x = q.x + nx * cos(w) * r * m, .y = q.y + sin(w) * r * m, .z = q.z + nz * cos(w) * r * m, .s0 = 0.3, .s1 = 0.05, .c = m > 0 ? SOUL : SOUL_V, .a = 0.75, .life = 0.7, .vy = 0.25, .in = 0});
    if (i % 4 == 1) put({.m = 2, .t = SPARK, .x = q.x, .y = q.y, .z = q.z, .s0 = rnd(0.05, 0.1), .c = i % 8 > 1 ? SOUL_V : SOUL, .life = rnd(0.5, 0.9), .vx = rnd(-2, 2), .vy = rnd(-0.5, 2.5), .vz = rnd(-2, 2), .g = 5, .dr = 1.4, .in = 0, .trail = 0.08});
  }
  if (floor(t * 7) > floor(was * 7) && t < 0.95) ring(p.x, p.z, SOUL, 0.2, 1.3, 0.4, 0.35);
  if (!S.call && t > 0.42) S.call = true, flat(RUNE, a.x, a.z, SOUL, 2.7, 1.1, RULE.FLY * 0.62, 0.8, {.ease = true, .spin = -3, .follow = a.id}), ring(a.x, a.z, SOUL_V, 3, 0.5, RULE.FLY * 0.58, 1); // 새 몸이 영혼을 부른다
  if (t >= 1) arrive(a), N.soul.reset();
  return {p.x, p.z, 0, 0};
}
/** 영혼이 떠나는 순간: 몸에서 빛이 뽑혀 나오고, 빈 자리에 껍데기 같은 잔상이 남는다 */
void depart(Unit *u, double x, double z, bool dead) {
  if (!close(x, z, 1.4)) return;
  if (u && !dead) for (int i = 0; i < 3; i++) later(i * 0.07, [i, id = u->id] { echo(N.units[id], i % 2 ? SOUL_V : SOUL, 0.55); });
  flat(RUNE, x, z, SOUL, 2, 0.4, 0.5, 0.8, {.ease = true, .spin = 5}), ring(x, z, SOUL, 2.6, 0.2, 0.32, 0.8), later(0.1, [=] { ring(x, z, SOUL_V, 0.3, 2.6, 0.55, 0.6, 0.1); });
  pillar(x, z, SOUL, 0.7, 3.4, 0.4, 0.55), glow(x, 1.2, z, SOUL, 1.8, 0.22, 0.6), motes(x, z, SOUL, 16), motes(x, z, SOUL_V, 10);
  for (int i = 0; i < 12; i++) { const double s = (i * TAU) / 12; put({.t = GLOW, .x = x + sin(s) * 1.7, .y = 0.25, .z = z + cos(s) * 1.7, .s0 = 0.34, .s1 = 0.08, .c = i % 2 ? SOUL_V : SOUL, .life = 0.3, .vx = -sin(s) * 5.2, .vy = 2.6, .vz = -cos(s) * 5.2, .in = 0}); }
}

// ------------------------------------------------ 시작 의식
// 준비를 마치면 유리가 열리고 원판이 솟는다. 일곱 구슬이 떠올라 돌다가 하나씩 제자리에 박히며 일곱 갈래 별을 그리고,
// 모래시계가 내리꽂히면 원판이 돌며 유리 밑으로 가라앉는다. 화면은 그대로 본진까지 날아간다. 시각은 모두 남은 시간(v.c)에서 셈한다
constexpr double UP = 2.0, HIT[7] = {1.65, 2.15, 2.6, 3.0, 3.35, 3.65, 3.95}, GLASS_AT = 4.75, SINK[2] = {5.45, 6.5}, SHUT[2] = {6.25, 6.95};
constexpr int SEQ[7] = {0, 3, 6, 2, 5, 1, 4};
Pos hallPose() { return {0, -0.95, 33.5 * max(1.0, 1.5 / (R::viewW / R::viewH)), 0.8}; }
std::optional<Pos> ritual(const Seen &v, double d, double dt, const Pos &base) {
  Wheel::State &W = Wheel::S;
  if (v.ph != "prep" && v.ph != "count") { if (N.rite) { N.rite.reset(), W.lift = 0; for (bool &u : W.up) u = false; } return {}; }
  const double T = v.ph == "prep" ? 0 : RULE.COUNT - v.c;
  if (!N.rite) N.rite = Rite{.t = T};
  Rite &q = *N.rite;
  const double was = q.t;
  q.t = abs(T - q.t) > 0.3 ? T : max(q.t, q.t + dt + (T - q.t - dt) * 0.15);
  const double t = q.t, K1 = D.WHEEL_K, wide = max(1.0, 1.5 / (R::viewW / R::viewH));
  const auto hit = [&](double at) { return was < at && t >= at && t - was < 0.3; };
  // 원판: 솟았다가 가라앉는다. 구슬이 박힐 때마다 조금 눌린다
  const double rise = smooth(0.25, 1.35, t), sink = std::pow(smooth(SINK[0], SINK[1], t), 1.5);
  double knock = 0;
  for (int i = 0; i < 8; i++) if (const double h = i < 7 ? HIT[i] : GLASS_AT; t > h) knock += std::exp(-(t - h) * 9) * cos((t - h) * 26) * (i == 7 ? 0.34 : 0.13);
  q.lift = max(0.0, UP * rise * (1 - sink) - knock * (1 - sink) + 0.06 * sin(t * 2) * rise * (1 - sink)), W.lift = q.lift;
  q.ribs = smooth(0, 0.5, t) * (1 - smooth(SHUT[0], SHUT[1], t)), q.lid = 1 - smooth(0, 0.45, t) + smooth(SHUT[0] + 0.12, SHUT[1] + 0.1, t);
  q.turn = t > GLASS_AT && t < SINK[1], q.hot = t > 0.4 && t < SINK[1];
  // 도는 빠르기: 홈에서처럼 천천히, 모래시계가 꽂히면 힘차게
  double &yaw = N.fate.yaw;
  yaw += dt * (0.1 * (1 - smooth(5.6, 6.3, t)) + 8.5 * smooth(GLASS_AT, GLASS_AT + 0.25, t) * (1 - smooth(5.5, 6.4, t)));
  if (t > 6.4) yaw = damp(yaw, jround(yaw / Wheel::STEP) * Wheel::STEP, 9, dt);
  // 모래시계: 하늘로 솟았다가 내리꽂힌다
  const double go = clampd((t - 0.1) / 0.9), come = clampd((t - GLASS_AT + 0.5) / 0.5);
  q.sky = t < GLASS_AT ? (come > 0 ? 17 * (1 - come * come) : 24 * go * go * go) : 0, q.roll = t < GLASS_AT && !come ? go * go * 3 : come < 1 && come > 0 ? (1 - come) * 4 : 0;
  const double top = D.WHEEL_Y + q.lift, R1 = Wheel::SLOT_R * K1;
  const auto seat = [&](int h) { const double a = h * Wheel::STEP + yaw; return V3{sin(a) * R1, top + Wheel::ORB_Y * K1, -cos(a) * R1}; };
  const auto tint = [](int h, double k = 1.5) { return shade(A.fates[h].tint, k, 0.12); };
  // 일곱 구슬
  int done = 0;
  for (bool &u : W.up) u = false;
  for (int i = 0; i < 7; i++) {
    const int h = SEQ[i];
    const double at = HIT[i], from = 0.15 + i * 0.05;
    const V3 s = seat(h), c = tint(h);
    if (t >= at) done++;
    if (t > from && t < at) {
      const double e = t - from, k = smooth(0, 1.1, e), a = h * Wheel::STEP + yaw + 1.0 * e + 0.42 * e * e, r = mix(R1, 4.4, k), y = mix(s.y, 3.9 + 0.3 * sin(t * 2.3 + h * 2), k), n = clampd((t - at + 0.46) / 0.46), f = n * n * n;
      const double x = mix(sin(a) * r, s.x, f), z = mix(-cos(a) * r, s.z, f), Y = mix(y, s.y, f) + 1.1 * sin(min(1.0, n * 1.5) * PI) * (1 - f), g = 1 + 0.25 * k * (1 - f);
      W.up[h] = true, W.fly[h] = {x / K1, (Y - top) / K1, z / K1, g};
      R::quad(1, GLOW, x, Y, z, 0, 1.9 * g, 1.9 * g, c, 0.3 * k), R::light(x, Y, z, c, 3.2 * k, 5);
      if (d > 0) for (int j = 0; j < 2; j++) put({.m = j ? 2 : 1, .t = j ? SPARK : GLOW, .x = x + rnd(-0.3, 0.3), .y = Y + rnd(-0.3, 0.3), .z = z + rnd(-0.3, 0.3), .s0 = j ? 0.05 : 0.42 * k, .s1 = 0.04, .c = c, .a = 0.7, .life = rnd(0.25, 0.5), .vx = rnd(-1, 1), .vy = rnd(-1, 0.5), .vz = rnd(-1, 1), .g = j ? 4. : 0., .in = 0, .trail = 0.05});
    }
    if (!hit(at)) continue;
    // 박힌다
    Wheel::seat(h, F0(h)), Sound::seat(i);
    N.shake = max(N.shake, 0.42 + i * 0.05), N.flash = max(N.flash, 0.035 + i * 0.006), N.flashC = c * 3;
    const double Y = top + 0.16 * K1;
    put({.m = 0, .t = SHOCK, .x = s.x, .y = Y, .z = s.z, .s0 = 0.5, .s1 = 2.3, .c = c, .a = 0.7, .life = 0.4, .in = 0.02, .out = 0.75, .q2 = 0.07, .ease = true}), put({.m = 0, .t = SHOCK, .x = s.x, .y = Y, .z = s.z, .s0 = 0.5, .s1 = 5.2, .c = c, .a = 0.28, .life = 0.6, .in = 0.02, .out = 0.75, .q2 = 0.07, .ease = true});
    put({.t = PILLAR, .x = s.x, .y = Y + 3.2, .z = s.z, .s0 = 0.62, .c = c, .a = 0.5, .life = 0.5, .sy = 3.8}), glow(s.x, Y + 0.3, s.z, c, 2.6, 0.22, 0.6), sparks(s.x, Y, s.z, c, 34, 8, 0.08, 0.8), sparks(s.x, Y, s.z, {1.6, 1.1, 0.4}, 18, 7, 0.07, 0.7);
    ring(0, 0, c, 5.4, 10.5 + i, 0.8, 0.2, 0.035);
    if (i) { const V3 b = seat(SEQ[i - 1]); beam(BOLT, {b.x, Y + 0.2, b.z}, {s.x, Y + 0.2, s.z}, c, 0.6, 0.35); }
  }
  // 박힌 구슬끼리 이어지는 별: 일곱이 모두 박히면 일곱 갈래 별이 닫힌다
  const double glowK = clampd((SINK[0] + 0.5 - t) / 0.7);
  if (done > 1 && glowK > 0) for (int i = 1; i <= (done == 7 ? 7 : done - 1); i++) {
    const int h = SEQ[i % 7];
    const V3 a = seat(SEQ[i - 1]), b = seat(h);
    const double y = top + 0.27 * K1, k = 1 + 1.4 * std::exp(-(t - HIT[min(i, 6)]) * 5);
    R::quad(2, LASER, a.x, y, a.z, 0, 0.1, 0.1, tint(h, 1.2), 0.75 * glowK * k, 0, 0, 0, 0, b.x, y, b.z);
  }
  // 가운데에서 치솟는 빛기둥. 구슬이 박힐수록 세진다
  const double col = clampd((t - 0.5) / 0.6) * clampd((GLASS_AT + 0.35 - t) / 0.4) * (0.1 + 0.028 * done);
  if (col > 0) R::quad(1, PILLAR, 0, top + 5, 0, 0, 1.3 + 0.1 * done, 6, {0.75, 0.42, 1.8}, col), R::quad(1, GLOW, 0, top + 0.6, 0, 0, 3.4, 3.4, {0.75, 0.42, 1.8}, col * 0.5), R::light(0, top + 2, 0, {0.75, 0.45, 1.8}, 16 * col, 11);
  if (hit(0.02)) Sound::rite("open"), ring(0, 0, SOUL, D.HOLE_R, D.WELL_R + 5, 0.9, 1, 0.08);
  if (hit(0.3)) Sound::rite("rise"), N.shake = max(N.shake, 0.4);
  if ((t > 0.25 && t < 1.3) || (t > SINK[0] && t < SINK[1])) { // 우물 가장자리에서 먼지가 인다
    N.shake = max(N.shake, 0.3);
    if (dice() < d * 60) { const double a = rnd(TAU), r = D.WELL_R - 0.3; put({.m = 0, .t = SMOKE, .x = sin(a) * r, .y = 0.12, .z = cos(a) * r, .rot = rnd(TAU), .s0 = 0.5, .s1 = 1.8, .c = {0.3, 0.24, 0.5}, .a = 0.55, .life = 1.1, .vx = sin(a) * 1.5, .vz = cos(a) * 1.5, .dr = 1}), put({.t = GLOW, .x = sin(a) * r, .y = 0.1, .z = cos(a) * r, .s0 = rnd(0.06, 0.14), .c = {1.4, 0.95, 0.4}, .life = 1, .vy = rnd(1, 3)}); }
  }
  if (hit(GLASS_AT)) { // 모래시계가 내리꽂힌다
    const V3 c = {1.7, 1.05, 0.4};
    const double Y = top + 0.1 * K1;
    Sound::rite("glass"), N.shake = 1, N.flash = 0.16, N.flashC = {5, 3.4, 1.8};
    for (int i = 0; i < 4; i++) later(i * 0.09, [=] { put({.m = 0, .t = SHOCK, .x = 0, .y = Y, .z = 0, .s0 = 1.4, .s1 = 6 + i * 4.5, .c = i % 2 ? V3{0.8, 0.45, 1.9} : c, .a = 0.5 - i * 0.07, .life = 0.9, .in = 0.02, .out = 0.75, .q2 = 0.045, .ease = true}); });
    sparks(0, Y, 0, c, 90, 13, 0.11, 1.1);
    for (int i = 0; i < 26; i++) { const double a = (i / 26.0) * TAU, r = 5.5, w = rnd(3, 5.5); put({.m = 0, .t = SMOKE, .x = sin(a) * r, .y = 0.3, .z = cos(a) * r, .rot = rnd(TAU), .s0 = 0.6, .s1 = 2.2, .c = {0.26, 0.2, 0.46}, .a = 0.38, .life = rnd(0.8, 1.3), .vx = sin(a) * w, .vz = cos(a) * w, .dr = 2}); }
    put({.t = PILLAR, .x = 0, .y = Y + 5, .z = 0, .s0 = 1.7, .c = c, .a = 0.4, .life = 0.55, .sy = 6});
    for (const int h : SEQ) { const V3 s = seat(h); beam(LASER, {0, Y + 0.6, 0}, {s.x, Y + 0.4, s.z}, tint(h), 0.12, 0.6), glow(s.x, Y + 0.3, s.z, tint(h), 2.4, 0.45, 0.6); }
  }
  if (hit(SINK[0])) Sound::rite("sink");
  if (hit(RULE.COUNT - 3)) Sound::count();
  if (hit(SHUT[1])) Sound::rite("shut"), N.shake = max(N.shake, 0.45), ring(0, 0, SOUL, D.HOLE_R, 15, 1, 0.4, 0.03), ring(0, 0, {0.8, 0.5, 1.9}, D.WELL_R, D.WELL_R + 3, 0.5, 0.35, 0.05);
  // 카메라: 홈의 자리에서 낮게 다가가고, 가라앉는 원판을 내려다본 뒤 본진으로 날아간다
  const Pos H = hallPose();
  const std::pair<double, Pos> keys[] = {{0, H}, {1.4, {0, -1.9, 27.5 * wide, 0.62}}, {3.95, {0, -1.2, 24 * wide, 0.58}}, {4.6, {0, -1.3, 24.5 * wide, 0.6}}, {5.4, {0, -0.5, 27 * wide, 0.78}}, {6.5, {0, 0, 25 * wide, 0.94}}, {7, {0, 0, 25 * wide, 0.95}}, {9.6, base}};
  int i = 0;
  while (i < 8 && keys[i].first <= t) i++;
  if (i > 7) return base;
  if (i < 1) return H;
  const auto &[t0, a] = keys[i - 1];
  const auto &[t1, b] = keys[i];
  const double u = clampd((t - t0) / (t1 - t0)), e = u * u * (3 - 2 * u);
  return Pos{mix(a.x, b.x, e), mix(a.z, b.z, e), mix(a.d, b.d, e) + (i == 7 ? sin(e * PI) * 9 : 0), mix(a.p, b.p, e)};
}
} // namespace View
