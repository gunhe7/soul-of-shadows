// 서 있는 것들과 화면의 글자: 타워, 다리, 제단의 원판과 모래시계, 배경, 겨누는 표시, 체력바
#include "stage.hpp"

namespace View {
// ------------------------------------------------ 타워
struct HaloRing { double s, w, a, q; };
constexpr HaloRing HALOS[2] = {{1.28, 0.5, 0.42, 0}, {2.12, -0.32, -0.3, 2}}; // 수정 둘레를 도는 두 고리
void forts(const Seen &v, double d, int mine) {
  static const int coreM = R::mesh("core"), towerM = R::mesh("tower"), ruin = R::mesh("ruin"), halo = R::mesh("halo");
  const double time = N.time;
  for (size_t i = 0; i < v.b.size(); i++) {
    const auto [hp, max_, to, open, shield] = v.b[i];
    Tower &t = N.towers[i];
    const V3 c = TEAM_COL[t.p], h = TEAM_HOT[t.p];
    const bool on = close(t.x, t.z, 1.2);
    const double seed = 0.2 + i * 0.11, face = t.p ? PI : 0;
    t.hp = hp, t.max = max_, t.open = open, t.shield = shield, t.lag = hp < t.lag ? damp(t.lag, hp, 4, d) : hp;
    t.flash = max(0.0, t.flash - d * 6), t.hot = max(0.0, t.hot - d * 2);
    if (hp <= 0) {
      t.dead = true;
      if (!on) continue;
      if (N.cine && N.cine->id == (int)i && N.cine->t < BOOM + 1.7) {
        const double q = N.cine->t, k = clampd(q / BOOM), e = q > BOOM ? (q - BOOM) / 1.7 : 0, j = e ? 0 : 0.03 + 0.09 * k * k, f = sin(time * 88), y = -5.2 * e * e;
        R::inst(coreM, {.x = t.x + f * j, .y = y, .z = t.z + cos(time * 73) * j, .c = c, .seed = seed, .yaw = face, .pitch = -0.22 * e * e, .roll = 0.35 * e * e + 0.02 * k * f, .flash = e ? 0 : k * k * (0.5 + 0.5 * sin(time * (14 + 26 * k))) * 0.9, .dz = smooth(0.45, 1, e), .hot = 1, .kind = 4});
        if (!e) {
          for (const auto &[s, w, a, o] : HALOS) { const double r = (a + 1.1 * k), g = time * (0.4 + 5 * k) + o; R::inst(halo, {.x = t.x, .y = CORE_Y + 0.3 * k * sin(time * 9 + o), .z = t.z, .s = s * (1 + 0.25 * k * k), .c = c, .seed = 0.4, .yaw = time * w * 3, .pitch = r * cos(g), .roll = r * sin(g), .flash = k * 0.5, .hot = 1, .kind = 4}); }
          continue;
        }
      }
      R::inst(ruin, {.x = t.x, .z = t.z, .s = t.core ? 1.9 : 1, .c = c, .seed = 0.3, .yaw = (double)t.lane, .kind = 4});
      if (dice() < d * 5) smoke(t.x, 0.6, t.z, {0.16, 0.12, 0.24}, 1, 0.7, 1.1, 1.8, 0.5);
      if (dice() < d * 4) put({.t = GLOW, .x = t.x + rnd(-0.9, 0.9), .y = 0.4, .z = t.z + rnd(-0.9, 0.9), .s0 = 0.08, .c = h, .life = 1.4, .vy = 0.8});
      continue;
    }
    t.dead = false;
    const double y = t.core ? CORE_Y : 3.62, beat = 0.8 + 0.2 * sin(time * 2 + i), night = 1 + N.nightK * 1.1;
    R::light(t.x, y * 0.75, t.z, h, (t.core ? 7 : t.twin ? 2.6 : 3.4) * beat * night, (t.core ? 10 : 6.4) + N.nightK * 2.4);
    if (!on) continue;
    R::inst(t.core ? coreM : towerM, {.x = t.x, .z = t.z, .c = c, .seed = seed, .yaw = face, .flash = t.flash * 0.7, .hot = t.hot, .kind = 4});
    R::quad(1, GLOW, t.x, y, t.z, 0, t.core ? 4.6 : 2.1, t.core ? 4.6 : 2.1, h, ((t.core ? 0.32 : 0.48) + t.hot * 0.4) * beat);
    if (t.twin && open < 2) if (const Tower &e = N.towers[t.p * 4 + 3]; !e.dead) R::quad(2, LASER, t.x, y, t.z, 0, 0.045, 0.045, h, 0.22 * beat, 0, 0, 0, 0, e.x, CORE_Y, e.z); // 쌍둥이가 본진 타워를 지키는 빛줄기
    if (t.core) { // 두 고리, 바닥의 룬, 하늘로 오르는 빛
      for (const auto &[s, w, a, q] : HALOS) R::inst(halo, {.x = t.x, .y = y + 0.12 * sin(time * 0.9 + q), .z = t.z, .s = s, .c = c, .seed = 0.4, .yaw = time * w, .pitch = a * cos(time * 0.4 + q), .roll = a * sin(time * 0.4 + q), .flash = t.flash * 0.5, .hot = t.hot, .kind = 4});
      R::quad(0, RUNE, t.x, 0.05, t.z, 0, 3.5, 3.5, h, 0.34 * beat, time * 0.18), R::quad(0, CIRCLE, t.x, 0.05, t.z, 0, 3.9, 3.9, h, 0.2, 0);
      R::quad(1, PILLAR, t.x, y + 2.2, t.z, 0, 0.9, 3.4, h, 0.2 * beat);
      for (int j = 0; j < 4; j++) { const double an = (j * TAU) / 4 + TAU / 8; R::quad(1, GLOW, t.x + sin(an) * 1.98, 3.66, t.z + cos(an) * 1.98, 0, 1, 1, h, 0.34 * beat); }
    }
    R::quad(0, BLOB, t.x, 0.02, t.z, 0, t.r * 2, t.r * 2, {0, 0, 0}, 0.7);
    if (dice() < d * (t.core ? 8 : 4)) put({.t = GLOW, .x = t.x + rnd(-1, 1) * t.r, .y = rnd(0.4, 2), .z = t.z + rnd(-1, 1) * t.r, .s0 = rnd(0.05, 0.1), .c = h, .life = 1.6, .vy = rnd(0.5, 1.2)});
    if (hp < max_ * 0.4 && dice() < d * 6) smoke(t.x, 1.8, t.z, {0.14, 0.1, 0.2}, 1, 0.5, 0.9, 1.4, 0.7);
    if (shield > 0) { const V3 w = A.fates[F_WARD].tint; const double r = t.core ? 5 : 2.5, g = t.core ? 3.4 : 2.6; R::quad(1, BUBBLE, t.x, t.core ? 3.4 : 2, t.z, 0, r, r, w, 0.9), R::quad(0, RUNE, t.x, 0.06, t.z, 0, g, g, w, 0.8, time * 0.5); }
    else if (!open) R::quad(0, CIRCLE, t.x, 0.06, t.z, 0, 2.7, 2.7, {0.7, 0.55, 1.3}, 0.45, 0);
    // 사거리: 롤처럼 적 타워에 다가가면 바닥에 테두리가 보이고, 나를 노리면 붉게 타오른다
    const Unit *u = mine >= 0 ? &N.units[mine] : nullptr;
    const double m = u && !u->gone ? hypotv(u->x - t.x, u->z - t.z) : 99;
    const bool aimed = to == mine && mine >= 0;
    double &r = N.range[i];
    r = damp(r, t.p != N.me && open && (N.reachK > 0.5 || m < RULE.TOWER_R + 3.4) ? 1 : 0, 9, d);
    if (r > 0.02) R::quad(0, RANGE, t.x, 0.05, t.z, 0, RULE.TOWER_R, RULE.TOWER_R, aimed ? V3{1.4, 0.14, 0.07} : m < RULE.TOWER_R + 0.3 ? V3{0.95, 0.24, 0.08} : V3{0.8, 0.1, 0.1}, r);
    if (aimed) R::quad(0, MARK, u->x, 0.08, u->z, time * 1.6, 1.25, 1.25, {1.8, 0.2, 0.08}, 1.1), R::quad(1, EYE, u->x, 2.75, u->z, 0, 0.34, 0.34, {1.8, 0.3, 0.1}, 0.9 + 0.3 * sin(time * 12));
    const Obj *e = body(to);
    if (e && (to >= 10 || (!e->gone && !e->hid))) { const double w = aimed ? 0.11 : 0.06; R::quad(2, LASER, t.x, y, t.z, 0, w, w, aimed ? V3{1.8, 0.22, 0.08} : h, aimed ? 1.1 : 0.4, 0, 0, 0, 0, e->x, 0.9, e->z); }
  }
}

// ------------------------------------------------ 대륙을 잇는 다리: 똑같은 두 절반을 마주 놓는다
void crossings() {
  struct Half { int m; double mx, mz; R::Thing o; };
  static const vector<Half> HALVES = [] {
    vector<Half> l;
    for (size_t j = 0; j < D.bridges.size(); j++) {
      const Bridge &b = D.bridges[j];
      for (int n = 0; n < 2; n++) l.push_back({R::mesh(A.neck[j]), (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, {.x = n ? b.x1 : b.x0, .z = n ? b.z1 : b.z0, .c = {0.45, 0.3, 1.2}, .seed = std::fmod(j * 0.173 + n * 0.41, 1), .yaw = n ? atan2(-b.dx, -b.dz) : atan2(b.dx, b.dz), .kind = 2}});
    }
    return l;
  }();
  for (const Half &h : HALVES) if (close(h.mx, h.mz, 1.6)) R::inst(h.m, h.o);
}

// ------------------------------------------------ 가운데 제단: 공용 원판과 모래시계
// 모래시계는 원판 한가운데의 원에 꼭 맞는 굵기로, 원판 위에 똑바로 서서 유리를 뚫고 올라온다. 틀의 반지름은 0.8, 키의 절반은 1.25
constexpr double GLASS_Q = 0.8;
static double glassS() { return (D.HOLE_R - 0.06) / 0.8; }
static double glassY() { return D.WHEEL_Y + 0.2 + 1.25 * glassS() * GLASS_Q; }
void altar(const Seen &v, double d, double dt) {
  static const int rib = R::mesh("rib"), collar = R::mesh("collar"), frameM = R::mesh("frame"), glass = R::mesh("glass"), sand = R::mesh("sand");
  const double time = N.time, HR = D.HOLE_R, WR = D.WELL_R;
  FateNow &F = N.fate;
  const Rite *rite = N.rite ? &*N.rite : nullptr;
  // 유리를 받치는 금살과 가운데 금테: 의식 동안 금살은 바깥으로 빠지고, 금테는 원판이 밀어 올린다
  const double out = rite ? rite->ribs : 0, up = rite ? rite->lift : 0, rr = (HR + WR) / 2 + 0.08 + (WR - HR) * 1.03 * out, hub = D.WHEEL_Y + up + 0.05 * D.WHEEL_K;
  for (int i = 0; i < 8; i++) { const double a = ((i + 0.5) * TAU) / 8; R::inst(rib, {.x = sin(a) * rr, .y = -0.035 - 0.14 * smooth(0, 0.12, out), .z = cos(a) * rr, .c = {0.55, 0.2, 1.35}, .yaw = a, .kind = 2}); }
  R::inst(collar, {.y = max(0.0, hub), .c = {0.55, 0.2, 1.35}, .kind = 2});
  const bool live = v.ph == "fight", spin = F.t < F.T;
  if (spin) {
    F.t = min(F.T, F.t + dt);
    const double q = F.t / F.T, e = 1 - std::pow(1 - q, 3), y = mix(F.from, F.to, e);
    F.sp = dt > 0 ? abs(y - F.yaw) / dt : 0, F.yaw = y;
    if (const int n = (int)floor(y / Wheel::STEP + 0.5); n != F.last) F.last = n, Sound::notch(clampd(1.1 - hypotv(N.cam.x, N.cam.z) / 40, 0.2, 1), F.sp);
  } else {
    F.sp = 0;
    if (N.snap && v.fate.k >= 0) F.slot = v.fate.k, F.yaw = -v.fate.k * Wheel::STEP;
    bool any = false;
    for (const double x : v.fx) any |= x > 0;
    const double rest = any ? 0.55 : 0.12;
    F.lit = max(0.0, F.lit - dt);
    F.hot = damp(F.hot, rest, F.hot > rest ? 0.6 : 3, dt);
  }
  const V3 tint = F.slot >= 0 && !spin ? A.fates[F.slot].tint : V3{0.55, 0.4, 1.2};
  const double left = live ? v.fate.in : RULE.FATE_EVERY, last = live && !spin && left < RULE.FATE_SPIN + 8 ? 0.5 + 0.5 * sin(time * 8) : 0;
  R::light(0, 1.8, 0, tint, spin ? 5 : 2.2 + F.hot * 4, 7.5);
  // 숫자 단추는 남은 시간을 20초씩 센다: 6에서 1까지 시계 방향으로
  Wheel::step(dt, {.yaw = F.yaw, .slot = spin ? -1 : F.slot, .lit = !spin && F.lit > 0, .turning = (spin && F.sp > 0.6) || (rite && rite->turn), .stud = live && !spin ? (int)ceil((left - RULE.FATE_SPIN) / 20) - 1 : -1});
  Wheel::S.show = close(0, 0, 1.5);
  if (!Wheel::S.show) return;
  if (spin && dice() < d * 26) { const double a = rnd(TAU), q = D.WHEEL_K; put({.t = GLOW, .x = sin(a) * q, .y = 0.05, .z = -cos(a) * q, .s0 = 0.1, .c = {1.4, 1, 0.5}, .life = 0.8, .vx = cos(a) * 2, .vy = rnd(0.6, 1.6), .vz = sin(a) * 2}); }
  // 모래시계: 원판이 도는 동안 유리 위로 솟아올라 뒤집히고, 다시 내려앉는다
  double top = 1, low = 0, roll = 0, lift = 0;
  if (live && v.fate.spin > 0) {
    const double k = 1 - v.fate.spin / RULE.FATE_SPIN, dn = smooth(0.74, 0.96, k);
    top = 0, low = 1, roll = smooth(0.2, 0.74, k) * PI, lift = 2.3 * smooth(0, 0.24, k) * (1 - dn * dn);
    if (k > 0.95 && !F.down) F.down = true, N.shake = max(N.shake, close(0, 0) ? 0.3 : 0), ring(0, 0, SOUL, HR, HR + 2.4, 0.5, 0.7, 0.08), sparks(0, 0.1, 0, SOUL, 14, 4);
  } else { F.down = false; if (live) top = clampd((left - RULE.FATE_SPIN) / (RULE.FATE_EVERY - RULE.FATE_SPIN)), low = 1 - top; }
  if (rite) lift = up + rite->sky, roll = rite->roll;
  if (rite && rite->sky > 20) return;
  const double GS = glassS(), cy = glassY() + lift, S = GS * GLASS_Q;
  const auto at = [&](double kind, double crown = 0, double hot = 0) { return R::Thing{.y = cy, .s = GS, .c = {1, 0.7, 0.3}, .seed = 0.5, .roll = roll, .sq = GLASS_Q, .crown = crown, .hot = hot, .kind = kind}; };
  R::inst(frameM, at(4)), R::inst(glass, at(4)), R::inst(sand, at(3, top, 0)), R::inst(sand, at(3, low, 1));
  const V3 amber = {1.6, 0.95, 0.3};
  R::light(0, cy + 0.6, 1.5, amber, 1.4 + 2 * last, 5);
  if (!roll && top > 0.003 && live) {
    const double y0 = cy + 0.05 * S, y1 = cy - (0.97 - 0.8 * std::pow(low, 0.75)) * S;
    R::quad(2, LASER, 0, y0, 0, 0, 0.09, 0.09, amber, 0.95, 0, 0, 0, 0, 0, y1, 0);
    R::quad(1, GLOW, 0, y1 + 0.03, 0, 0, 0.6, 0.6, amber, 0.6);
    if (dice() < d * 14) put({.t = GLOW, .x = 0, .y = y1 + 0.04, .z = 0, .s0 = 0.07, .c = amber, .life = 0.35, .vx = rnd(-0.9, 0.9), .vy = rnd(0.2, 0.8), .vz = rnd(-0.9, 0.9), .g = 3});
  }
  if (last) R::quad(1, GLOW, 0, cy + 0.6, 0, 0, 3.4, 3.4, amber, 0.35 * last);
}

// ------------------------------------------------ 배경
/** 뽐내는 자세로 굳은 석상 */
static Motion::Body statue(int k, double yaw, double s) {
  Motion::Body m = Motion::make(k);
  for (int n = 0; n < 40; n++) Motion::step(m, {.dt = 1 / 60.0, .time = n / 60.0, .yaw = yaw, .s = s, .show = 1});
  return m;
}
/** 기둥, 석상, 화로, 수정, 차원문, 달풀 */
void scenery(const Seen &v, double d) {
  static const int piece = R::mesh("piece"), reed = R::mesh("reed"), crystal = R::mesh("crystal"), orrery = R::mesh("orrery"), halo = R::mesh("halo"), column = R::mesh("column");
  static const V3 ORB_TINT[5] = {{1.2, 0.7, 0.3}, {0.4, 0.7, 1.5}, {0.9, 0.4, 1.4}, {0.4, 1.2, 0.8}, {1.3, 0.5, 0.7}};
  static vector<Motion::Body> stones;
  static std::optional<Motion::Body> idols[TEAM];
  const double time = N.time, nk = N.nightK, dim = 1 - 0.45 * nk;
  const V3 violet = {mix(0.55, 0.3, nk), mix(0.2, 0.1, nk), 1.4};
  for (size_t i = 0; i < A.flames.size(); i++) {
    const Flame &f = A.flames[i];
    const double s = f.s, k = 0.9 + 0.12 * sin(time * 11 + i * 4) + 0.08 * sin(time * 17 + i);
    const V3 c = f.p < -1 ? AMBER : f.p < 0 ? violet : f.p != N.me ? V3{1.5, 0.35, 0.16} : V3{0.25, 0.5, 1.6};
    R::light(f.x * 0.97, f.y + 0.8, f.z * 0.97, c, f.k * k * dim, f.r);
    if (!close(f.x, f.z, 1.2)) continue;
    R::quad(1, FLAME, f.x, f.y + s * 0.75, f.z, 0, s * 0.6, s, c, 1, 0, i * 0.37);
    R::quad(1, FLAME, f.x + 0.12, f.y + s * 0.5, f.z + 0.1, 0, s * 0.42, s * 0.66, c, 0.8, 0, i * 0.37 + 0.5);
    R::quad(1, GLOW, f.x, f.y + 0.5, f.z, 0, s * 2.1, s * 2.1, c, 0.14 * k);
    if (dice() < d * 5) put({.t = GLOW, .x = f.x + rnd(-0.3, 0.3), .y = f.y + 0.6, .z = f.z + rnd(-0.3, 0.3), .s0 = rnd(0.04, 0.09), .c = c, .a = 1, .life = rnd(0.8, 1.8), .vx = rnd(-0.3, 0.3), .vy = rnd(0.8, 1.8)});
  }
  if (const V3 g = A.gate; close(0, g.z + 6, 1.5)) {
    R::quad(1, GLOW, g.x, g.y, g.z + 0.6, 0, 6.4, 6.4, {0.4, 0.2, 1.1}, 0.5);
    R::light(0, 3.4, g.z + 3.1, {0.45, 0.25, 1.2}, 9, 11);
    if (stones.empty()) stones.push_back(statue(0, 0.25, 2.5)), stones.push_back(statue(1, -0.25, 2.5));
    for (int i = 0; i < 2; i++) { const V3 p = A.statues[i]; R::hero(i, {.x = p.x, .y = p.y, .z = p.z, .s = 2.5, .c = TEAM_COL[i], .seed = 0.3 + i * 0.2, .hot = -1}, stones[i].out.data()); } // 북쪽 단의 두 석상
  }
  for (int p = 0; p < 2; p++) if (const double s = p ? 1 : -1; close(s * D.SPRING_X, 0, 1.6)) { const double x = s * (D.SPRING_X + A.HALL_R - 0.25), b = 0.85 + 0.15 * sin(time * 1.6 + p); R::quad(1, GLOW, x, 2.05, 0, 0, 2.4, 2.4, TEAM_HOT[p], 0.5 * b), R::light(x * 0.985, 2.2, 0, TEAM_HOT[p], 3.4 * b, 7.5); } // 집의 생명 수정
  for (size_t i = 0; i < A.lamps.size(); i++) if (const LampAt &l = A.lamps[i]; close(l.x, l.z)) R::quad(1, GLOW, l.x, l.y, l.z, 0, 0.8 * l.s, 0.8 * l.s, l.warm ? AMBER : violet, (0.34 + 0.08 * sin(time * 2 + i)) * std::sqrt(l.s) * dim);
  // 구슬 상점: 진열대의 구슬 스무 가지, 저마다 조금씩 떠서 돈다. 주인은 SHADOWS 의 말이다
  for (size_t i = 0; i < A.shop.size(); i++) if (const auto &[x, y, z, r, n] = A.shop[i]; close(x, z, 1.7)) R::quad(1, ORB, x, y + (r < 0.5 ? 0.035 * sin(time * 1.5 + i * 1.3) : 0), z, 0, r, r, ORB_TINT[n % 5], 0.88, 0, n, 0.05);
  for (const LampAt &q : A.keepers) if (close(q.x, q.z, 1.7)) {
    const double s = sin(time * 0.9 + q.s);
    R::inst(piece, {.x = q.x, .y = q.y + 0.02 + 0.015 * s, .z = q.z, .s = 1.05, .c = {0.62, 0.3, 1.5}, .seed = 0.3, .yaw = (q.s ? 1 : -1) * 0.35 + 0.18 * s}), R::quad(0, BLOB, q.x, q.y + 0.03, q.z, 0, 0.8, 0.8, {0, 0, 0}, 0.7);
    R::light(q.x, 2.6, q.z + 1.2, AMBER, 5, 8.5);
  }
  // 본대: 영웅의 석상
  for (const Statue &h : A.heroes) if (close(h.x, h.z, 2.1)) {
    if (!idols[h.k]) idols[h.k] = statue(h.k, 0, 1.7);
    R::hero(h.k, {.x = h.x, .y = h.y, .z = h.z, .s = 1.7, .c = TEAM_COL[h.p], .seed = 0.2 + h.k * 0.13, .hot = -1}, idols[h.k]->out.data());
  }
  // 둘레의 숲
  static const vector<int> trees = [] { vector<int> l; for (const auto &k : A.kit) l.push_back(R::mesh(k.name)); return l; }();
  for (const Wood &w : A.woods) if (const Art::Kit &k = A.kit[w.k]; R::near(w.x, w.y + k.y * w.s, w.z, k.r * w.s)) R::inst(trees[w.k], {.x = w.x, .y = w.y, .z = w.z, .s = w.s, .c = w.c, .seed = w.seed, .yaw = w.yaw, .kind = 2});
  // 달풀: 내 유닛이 들어가면 옆으로 눕고 비쳐 보인다
  const Unit *own[TEAM * 2];
  int owns = 0;
  for (const UnitSeen &q : v.u) if (q.p == N.me && q.alive && !q.hid) own[owns++] = &N.units[q.id];
  for (Reed &r : A.reeds) {
    if (!close(r.x, r.z, 1.1)) continue;
    double push = 0, a = 0;
    for (int i = 0; i < owns; i++) { const Unit &u = *own[i]; if (const double m = hypotv(r.x - u.x, r.z - u.z); m < 1.25 && 1 - m / 1.25 > push) push = 1 - m / 1.25, a = atan2(r.x - u.x, r.z - u.z); }
    r.push = damp(r.push, push, 9, d);
    if (push) r.a = a;
    R::inst(reed, {.x = r.x, .z = r.z, .s = r.s, .c = {0.3, 0.3, 1}, .seed = r.seed, .yaw = r.push > 0.02 ? r.a : r.yaw, .pitch = r.push * 0.75, .sq = 1 - r.push * 0.45, .ghost = clampd(r.push * 1.1, 0, 0.5), .kind = 5});
  }
  for (const Round &o : D.obstacles) {
    if (o.kind == "altar" || !close(o.x, o.z, 1.2)) continue;
    if (o.kind == "crystal") R::inst(crystal, {.x = o.x, .z = o.z, .s = 1.75, .c = {0.4, 0.2, 1}, .seed = 0.4 + abs(o.x) * 0.02, .yaw = o.x, .kind = 3}), R::quad(1, GLOW, o.x, 1.1, o.z, 0, 1.5, 1.5, {0.45, 0.25, 1.2}, 0.35);
    else if (o.kind == "orrery") { // 큰 구슬과 그 둘레를 도는 금고리
      const V3 c = TEAM_COL[o.x < 0 ? 0 : 1];
      R::inst(orrery, {.x = o.x, .z = o.z, .c = c, .seed = 0.4, .kind = 2});
      for (const auto &[s, w, a] : {V3{0.7, 0.6, 0.5}, V3{0.86, -0.4, -0.7}}) R::inst(halo, {.x = o.x, .y = A.ORB_Y, .z = o.z, .s = s, .c = c, .seed = 0.4, .yaw = time * w, .pitch = a, .roll = a * 0.6, .kind = 4});
      R::quad(1, GLOW, o.x, A.ORB_Y, o.z, 0, 1.5, 1.5, c, 0.4 + 0.08 * sin(time * 1.4 + o.z));
    } else R::inst(column, {.x = o.x, .z = o.z, .c = {0.5, 0.35, 1}, .seed = 0.2 + abs(o.x) * 0.05, .kind = 2}), R::quad(1, GLOW, o.x, 2.0, o.z, 0, 1.1, 1.1, {0.5, 0.3, 1.3}, (0.8 + 0.2 * sin(time * 2 + o.x)) * 0.55);
    R::quad(0, BLOB, o.x, 0.02, o.z, 0, o.r * 1.9, o.r * 1.9, {0, 0, 0}, 0.75);
  }
  if (dice() < d * 14) put({.t = GLOW, .x = N.cam.x + rnd(-14, 14), .y = rnd(-2, 2), .z = N.cam.z + rnd(-9, 9), .s0 = rnd(0.03, 0.07), .c = {0.5, 0.35, 1.2}, .a = 0.9, .life = rnd(2.5, 5), .vx = rnd(-0.2, 0.2), .vy = rnd(0.1, 0.35), .in = 0.3});
}

// ------------------------------------------------ 겨누는 곳과 다음 유닛
/** 기본 공격이 닿는 거리 (sim.cpp 의 range 와 같은 셈) */
static double attackRange(const UnitSeen &q) {
  const Kind &Q = D.kinds[q.slot];
  double k = 0;
  if (!(q.sil > 0)) for (const OrbAt &o : q.o) if (o.t == SNIPER) { k = orbVal(SNIPER, o.l).k; break; }
  return Q.range ? Q.range * (1 + k) : k ? 3.6 * (1 + k) : Q.reach;
}
void guide(const Seen &v, const More &more, int mine) {
  if (v.ph != "fight") return;
  Unit *u = mine >= 0 ? &N.units[mine] : nullptr;
  const UnitSeen *q = u ? &v.u[mine] : nullptr;
  const V3 C = {0.2, 0.74, 0.8}; // 롤의 사거리 표시 같은 차분한 청록. 1 을 넘기면 빛이 번진다
  if (u && more.aim && q->alive && !u->gone) {
    const auto [ax, az, slot] = *more.aim;
    const Skill &Q = D.skills[u->k][slot];
    const double y = atan2(ax - u->x, az - u->z), l = hypotv(ax - u->x, az - u->z), sy = sin(y), cy = cos(y), R0 = Q.range * (Q.type == LINE ? min(1.0, wallAt(u->x, u->z, u->x + sy * Q.range, u->z + cy * Q.range)) : 1);
    if (Q.type == LINE || Q.type == DIR) R::quad(0, FXT::LANE, u->x + sy * (R0 / 2 + 0.3), 0.05, u->z + cy * (R0 / 2 + 0.3), y, max(Q.width ? Q.width : 0.5, 0.45), R0 / 2, C, 1);
    else {
      R::quad(0, RANGE, u->x, 0.05, u->z, 0, R0, R0, C, 1);
      if (Q.type == SPOT) { const double k = min(1.0, R0 / (l ? l : 1)), r = Q.radius ? Q.radius : 0.8; R::quad(0, RANGE, u->x + (ax - u->x) * k, 0.06, u->z + (az - u->z) * k, 0, r, r, C, 1, 0, 0, 3.2); }
    }
  }
  // 오른쪽 단추를 누르는 동안: 내 공격이 닿는 범위, 보이는 적 타워의 사거리. 스킬을 겨누고 쓰는 동안에는 비켜 준다
  if (u && more.aim) u->busy = max(u->busy, N.time + 0.25);
  N.reachK = damp(N.reachK, more.range && u && !u->gone && q->alive && !(u->busy > N.time) ? 1 : 0, 16, 1 / 60.0);
  if (N.reachK > 0.02 && u) {
    const double r = attackRange(*q) + 0.2, s = r * (0.85 + 0.15 * N.reachK);
    R::quad(0, RANGE, u->x, 0.055, u->z, 0, s, s, C, N.reachK);
    if (more.range) { // 공격이 나갈 쪽: 던지는 유닛은 곧은 길, 칼을 쓰는 유닛은 앞쪽
      const Kind &K2 = D.kinds[u->k];
      const double y = more.way, sy = sin(y), cy = cos(y), l = r * min(1.0, wallAt(u->x, u->z, u->x + sy * r, u->z + cy * r));
      if (K2.range || r > 3.6) R::quad(0, FXT::LANE, u->x + sy * (l / 2 + 0.2), 0.058, u->z + cy * (l / 2 + 0.2), y, max(0.42, K2.wide ? K2.wide : 0.55), l / 2, C, N.reachK);
      else R::quad(0, RANGE, u->x, 0.058, u->z, y, r, r, C, N.reachK, 0, 0, RULE.ARC);
    }
  }
}

// ------------------------------------------------ 유닛 위의 글자 (2D)
namespace {
Canvas *g;
double w, h, z; // 화면의 너비와 높이, 글자의 배율
const char *const INK = "rgba(8,4,20,.88)";
Picture *vials, *studs; // 깎은 체력 틀, 메달

void text(const string &t, double x, double y, double size, const Style &color, int weight = 700) {
  g->font(weight, jround(size * z));
  g->textAlign = Align::center, g->textBaseline = Base::middle, g->roundJoin = true;
  g->lineWidth = 4 * z, g->strokeStyle = INK;
  g->strokeText(t, x, y), g->fillStyle = color, g->fillText(t, x, y);
}
/** 깎은 체력 틀 (assets/ui/vials.webp). x, y 는 홈의 가운데, W 는 홈의 길이, H 는 홈의 굵기, row 는 채움의 색 */
void strip(int row, double x, double y, double W, double H, double a, double b) { // 채움의 a ~ b 만 보이게, 양 끝의 보석은 늘리지 않고 그린다
  const double q = H / 36, e = 40, L = x - W / 2 - e * q, y0 = y - 47 * q, h1 = 96 * q;
  const bool cut = b - a < 1;
  if (cut) g->save(), g->beginPath(), g->rect(a > 0 ? x - W / 2 + W * a : L - 9, y0, W * (b - a) + (a > 0 ? 0 : e * q + 9), h1), g->clip();
  g->drawImage(vials, 0, row * 96, e + 16, 96, L, y0, (e + 16) * q, h1), g->drawImage(vials, 528 - e - 16, row * 96, e + 16, 96, x + W / 2 - 16 * q, y0, (e + 16) * q, h1);
  g->drawImage(vials, e + 16, row * 96, 416, 96, L + (e + 16) * q - 0.5, y0, W - 32 * q + 1, h1);
  if (cut) g->restore();
}
void bar(double x, double y, double W, double H, double k, double lag, int row, double sh = 0) {
  k = clampd(k), lag = clampd(lag);
  strip(0, x, y, W, H, 0, 1), strip(row, x, y, W, H, 0, k);
  if (sh > 0) strip(5, x, y, W, H, k, min(1.0, k + sh));
  if (lag > k + sh) g->fillStyle = "rgba(255,243,206,.92)", g->fillRect(x - W / 2 + W * (k + sh), y - H * 0.36, W * (lag - k - sh), H * 0.72);
}
void mark(int i, double x, double y, double s) { g->drawImage(studs, (i % 3) * 144, (i / 3) * 96, 144, 96, x - 18 * s, y - 11.6 * s, 36 * s, 24 * s); }
/** 탄창: 체력바와 같은 너비의 바를 탄 수만큼 칸으로 나눈다. 다 찬 칸은 밝은 주황, 차오르는 칸은 왼쪽부터 어둡게. x 는 가운데, y 는 위쪽 끝 */
void rack(int id, double x, double y, double W, double H, double am, bool dry, double dt) {
  auto &clip = N.clip;
  const int n = (int)RULE.AMMO;
  const double line = max(1.0, jround(1.2 * z)), gap = line, w = jround((W - gap * (n - 1)) / n), all = w * n + gap * (n - 1), L = jround(x - all / 2), T = jround(y), h = jround(H), pad = gap + line;
  if (clip.id != id) { clip.id = id, clip.am = am; for (double &p : clip.pop) p = 0; }
  for (int i = (int)floor(clip.am); i < floor(am); i++) if (i < 8) clip.pop[i] = 1;
  clip.am = am;
  const auto plate = [&](double e, const char *c) { const double a = L - e, b = L + all + e, t = T - e, u = T + h + e, m = (t + u) / 2, k = e * 0.9; g->beginPath(), g->moveTo(a, t), g->lineTo(b, t), g->lineTo(b + k, m), g->lineTo(b, u), g->lineTo(a, u), g->lineTo(a - k, m), g->closePath(), g->fillStyle = c, g->fill(); };
  plate(pad + line, "rgba(8,4,18,.9)"), plate(pad, dry ? "#ff5a4a" : "#c79a4e"), plate(pad - line, "#150b22");
  Gradient full{.x0 = 0, .y0 = T, .x1 = 0, .y1 = T + h};
  full.addColorStop(0, "#ffd08a"), full.addColorStop(0.3, "#ff9d2f"), full.addColorStop(1, "#e06a10");
  const Style bright = full;
  for (int i = 0; i < n; i++) {
    const double X = L + i * (w + gap), f = clampd(am - i), p = clip.pop[i] = max(0.0, clip.pop[i] - dt * 4);
    g->fillStyle = dry ? "#5a1c22" : "#35244a", g->fillRect(X, T, w, h);
    if (f > 0) g->fillStyle = f >= 1 ? bright : Style("#a35f2a"), g->fillRect(X, T, f >= 1 ? w : max(1.0, jround(w * f)), h);
    if (p > 0) g->fillStyle = Color{1, 250 / 255.0, 232 / 255.0, jround(p * 90) / 100}, g->fillRect(X, T, w, h);
  }
}
/** 화면 밖의 자리를 가장자리에서 화살촉으로 가리키고, 글을 적을 자리를 돌려준다. out 은 가운데에서 화살촉까지 */
Pt edge(double X, double Z, double out, const char *fill, const char *dark) {
  const V3 p = R::screen(X, 1, Z);
  const double cx = w / 2, cy = h / 2 - 4 * z, a = atan2(p.y - cy, p.x - cx), mx = w / 2 - 262 * z, my = h / 2 - 158 * z, k = min(mx / max(1e-3, abs(cos(a))), my / max(1e-3, abs(sin(a)))), x = cx + cos(a) * k, y = cy + sin(a) * k;
  g->save(), g->translate(x, y), g->rotate(a);
  g->beginPath(), g->moveTo((out + 18) * z, 0), g->lineTo(out * z, -13 * z), g->lineTo((out + 5) * z, 0), g->lineTo(out * z, 13 * z), g->closePath();
  g->fillStyle = fill, g->strokeStyle = dark, g->lineWidth = 2, g->fill(), g->stroke(), g->restore();
  return {x, y};
}
/** 균열의 표시: 화면 안이면 그 자리 위에, 밖이면 가장자리에서 가리킨다. 둘레의 고리는 남은 시간 */
void riftSign(const Seen &v) {
  const auto &[st, X, Z, left, kind] = v.rf;
  if (!st) return;
  const V3 q = R::screen(X, 1, Z);
  const bool inside = q.x > 60 * z && q.x < w - 60 * z && q.y > 150 * z && q.y < h - 120 * z;
  if (inside && st == 2) return; // 문과 몬스터가 보인다
  const double beat = 0.5 + 0.5 * sin(N.time * (st == 1 ? 7 : 3)), r = 25 * z, f = clampd(left / (st == 1 ? D.rift.WARN : D.rift.STAY));
  Pt at;
  if (inside) { const V3 p = R::screen(X, 3.6, Z); at = {p.x, max(p.y, 160 * z)}; } else at = edge(X, Z, 33, "#d3a2ff", "#1a0730");
  const auto [x, y] = at;
  g->beginPath(), g->arc(x, y, r + (3 + 5 * beat) * z, 0, TAU), g->fillStyle = Color{160 / 255.0, 70 / 255.0, 1, 0.18 + 0.2 * beat}, g->fill();
  g->beginPath(), g->arc(x, y, r, 0, TAU), g->fillStyle = "rgba(24,8,48,.92)", g->fill(), g->lineWidth = 4 * z, g->strokeStyle = "#3c1c66", g->stroke();
  g->beginPath(), g->arc(x, y, r, -PI / 2, -PI / 2 + TAU * f), g->strokeStyle = "#d9a8ff", g->stroke();
  g->beginPath();
  for (int i = 0; i < 16; i++) { const double a = (i * TAU) / 16, d = r * (i % 2 ? 0.26 : i % 4 ? 0.5 : 0.8); g->lineTo(x + sin(a) * d, y - cos(a) * d); }
  g->closePath(), g->fillStyle = st == 1 ? Style(Color{150 / 255.0, 70 / 255.0, 240 / 255.0, 0.55 + 0.3 * beat}) : Style("#b566ff"), g->fill();
  if (st == 1) text(to_string(max(1, (int)ceil(left))), x, y + z, 23, "#fff6ff", 900);
  text(st == 1 ? "공허의 균열" : D.beasts[kind].name, x, y + r + 15 * z, 15, "#efd8ff", 800);
}
} // namespace

static bool early = false;
void ready() { early = true; }
void overlay(const Seen &v, const More &more, double dt) {
  if (!vials) vials = picture("assets/ui/vials.webp"), studs = picture("assets/ui/studs.webp");
  g = N.g, w = R::viewW, h = R::viewH, z = clampd(h / 900, 0.72, 1.35);
  const double r = min(ratio, 2.0);
  g->size((int)jround(w * r), (int)jround(h * r), r);
  if (early) { // 싸움에서 처음 쓰는 글자와 그림은 만드는 데 오래 걸리므로, 불러오는 막 뒤에서 한 번씩 그려 둔다
    early = false, g->globalAlpha = 0.01;
    for (int n = (int)(8 * z); n < 46 * z; n++) text("0123456789", w * 0.4, h * 0.5, n / z, "#fff", 900);
    for (int i = 0; i < 6; i++) bar(w * 0.4, h * 0.5, 54 * z, 5.5 * z, 0.5, 0.7, i, 0.2);
    for (int i = 0; i < 6; i++) mark(i, w * 0.4, h * 0.5, z);
    edge(0, 0, 33, "#d3a2ff", "#1a0730"), g->beginPath(), g->arc(w * 0.4, h * 0.5, 9, -1, 2), g->fill(), g->stroke();
    for (const char *q : {"빙결", "기절", "속박", "봉인"}) text(q, w * 0.4, h * 0.5, 12, "#fff");
    g->globalAlpha = 1;
  }
  if (more.bare || N.cine) return;
  constexpr int GOLD_ROW = 1;
  const int TC[3] = {N.me ? 3 : 2, N.me ? 2 : 3, 4}, mine = v.me.fly <= 0 ? N.me * TEAM + v.me.sel : -1;
  const bool prep = v.ph == "prep", fight = v.ph == "fight", live = fight || v.ph == "count", home = v.ph == "home";
  if (live) {
    // 타워
    for (const Tower &t : N.towers) {
      if (t.dead || !close(t.x, t.z, 1.1) || !lit(t.x, t.z)) continue;
      const V3 p = R::screen(t.x, t.core ? 8.1 : 4.75, t.z);
      const double W = (t.core ? 168 : 96) * z;
      bar(p.x, p.y, W, (t.core ? 11 : 8.5) * z, t.hp / t.max, t.lag / t.max, TC[t.p]);
      if (t.shield > 0) bar(p.x, p.y - 15 * z, W * 0.7, 5 * z, t.shield / RULE.WARD, 0, 5);
      if (t.open || t.p == N.me) continue;
      bool twins = false;
      if (t.core) for (const Tower &q : N.towers) twins |= q.p == t.p && q.lane >= 0 && q.dead;
      text(twins ? "쌍둥이 타워를 먼저 부수세요" : "바깥 타워를 먼저 부수세요", p.x, p.y - (t.shield > 0 ? 31 : 20) * z, 13, "#f3e2bd");
    }
    // 미니언
    for (const auto &at : N.mobs.v) {
      const Mob &m = *at;
      if (m.hp >= 100 || m.type == 3 || !close(m.x, m.z) || !lit(m.x, m.z)) continue;
      const V3 p = R::screen(m.x, m.type == 2 ? 1.75 : 1.2, m.z);
      bar(p.x, p.y, (m.type == 2 ? 40 : 26) * z, 4 * z, m.hp / 100, m.lag / 100, m.rich ? GOLD_ROW : TC[m.p]);
    }
    riftSign(v);
    // 거점: 채우는 동안의 점령도, 집에서는 포탈이 이어진 곳
    for (size_t i = 0; i < v.po.size(); i++) {
      const auto [own, by, k, busy] = v.po[i];
      const PostSpot &q = D.posts[i];
      const Pt o = D.doors[N.me][i];
      if ((k > 0 || busy) && close(q.x, q.pz, 1.1) && lit(q.x, q.pz)) { const V3 p = R::screen(q.x, own >= 0 ? 3.35 : 1.1, q.pz); if (p.y > h * 0.21) text(busy ? "교전 중" : Json(k).dump() + "%", p.x, p.y, busy ? 17 : 21, busy ? "#ffd98a" : by == N.me ? "#a9c6ff" : "#ff9a86", 800); }
      if (own == N.me && close(o.x, o.z)) { const V3 p = R::screen(o.x, 2.75, o.z); text(D.laneNames[i] + " 거점", p.x, p.y, 13, "#cfe0ff"); }
    }
    // 균열의 몬스터
    for (const auto &at : N.wild.v) {
      const Wild &b = *at;
      if (b.born < 1 || !close(b.x, b.z, 1.1) || !lit(b.x, b.z)) continue;
      const V3 p = R::screen(b.x, b.y + (A.beast[b.kind].top + 0.25) * b.s, b.z);
      const double W = 190 * z, y = max(p.y, 138 * z); // 위쪽 시계에 가리지 않게
      bar(p.x, y, W, 13 * z, b.hp / b.max, b.lag / b.max, TC[2]);
      text(D.beasts[b.kind].name, p.x, y - 21 * z, 15, "#e9d2ff"), text(to_string((int)ceil(b.hp)), p.x, y + z, 11, "#fff3ff");
    }
  }
  // 유닛: 왼쪽 메달에 레벨
  for (const UnitSeen &q : v.u) {
    if (!q.alive || q.hid) continue;
    const Unit &u = N.units[q.id];
    const string &name = D.kinds[q.slot].name;
    const bool own = q.p == N.me, on = q.id == mine, sel = q.slot == v.me.sel;
    const double k = sizeOf(u) / K0;
    if (!close(u.x, u.z, 1.1) || !lit(u.x, u.z)) continue;
    if (home) {
      const Tag &t = more.tags[q.slot];
      if (t.a < 0.01) continue;
      const double y = t.y - 24 * z, W = (name.size() / 3 * 11.5 + 34) * z; // 아래로 가는 금줄과 마름모 하나
      Gradient back{.kind = Gradient::Radial, .r1 = 1}, line{.x0 = t.x - W, .x1 = t.x + W};
      back.addColorStop(0, "rgba(7,4,18,.72)"), back.addColorStop(0.55, "rgba(7,4,18,.42)"), back.addColorStop(1, "rgba(7,4,18,0)");
      line.addColorStop(0, "rgba(226,184,112,0)"), line.addColorStop(0.5, "rgba(244,210,140,.95)"), line.addColorStop(1, "rgba(226,184,112,0)");
      g->globalAlpha = t.a;
      g->save(), g->translate(t.x, y + 2 * z), g->scale(W * 1.25, 30 * z), g->fillStyle = back, g->beginPath(), g->arc(0, 0, 1, 0, TAU), g->fill(), g->restore();
      text(name, t.x, y, 21, sel ? "#ffe3a0" : "#e4dbf7", 800);
      g->fillStyle = line, g->fillRect(t.x - W, y + 16 * z, W * 2, max(1.0, 1.2 * z));
      g->fillStyle = "#ffe3a0", g->beginPath(), g->moveTo(t.x, y + 12.5 * z), g->lineTo(t.x + 4 * z, y + 16.6 * z), g->lineTo(t.x, y + 20.7 * z), g->lineTo(t.x - 4 * z, y + 16.6 * z), g->closePath(), g->fill();
      g->globalAlpha = 1;
      continue;
    }
    const V3 p = R::screen(u.x, u.y + 2.25 * k + 0.2, u.z);
    const double x = p.x;
    if (prep) { if (own) text(name, x, p.y, sel ? 19 : 15, sel ? "#ffe08a" : "#cfc4e6"); continue; }
    // 머리 꼭대기에서 조금 띄우고, 그 위로 탄창, 체력, 이름의 차례로 쌓는다
    const double W = (on ? 66 : 54) * z, H = (on ? 6.5 : 5.5) * z, full = max(q.max, q.hp + q.sh), y = R::screen(u.x, u.y + 2 * k, u.z).y - (on ? 23 : 13) * z;
    bar(x, y, W, H, q.hp / full, max(u.hpLag, q.hp) / full, on ? GOLD_ROW : TC[q.p], q.sh / full);
    if (on) rack(q.id, x, y + H / 2 + 5 * z, W, 3.6 * z, q.am, more.fire && q.am < 1, dt); // 빈 채로 누르면 테두리가 붉게
    g->fillStyle = "rgba(20,8,34,.5)"; // 2000마다 새긴 눈금
    for (double n = 2000; n < full; n += 2000) g->fillRect(x - W / 2 + (W * n) / full - 0.5, y - H * 0.4, 1, H * 0.8);
    const double B = (on ? 0.8 : 0.7) * z, bx = x - W / 2 - 7 * z;
    mark(on ? 1 : own ? 0 : 2, bx, y, B), text(to_string(q.lv), bx, y + 0.5 * z, 11, "#fff3d2");
    int n = 0;
    for (int i = 0; i < 4; i++) {
      if (v.bn[q.p][i] <= 0) continue;
      const double cx = x + W / 2 + (13 + n++ * 9) * z, s = 4 * z;
      g->beginPath(), g->moveTo(cx, y - s), g->lineTo(cx + s, y), g->lineTo(cx, y + s), g->lineTo(cx - s, y), g->closePath(), g->fillStyle = BOON_HEX[i], g->fill(), g->strokeStyle = "rgba(8,4,18,.9)", g->lineWidth = 1.5, g->stroke();
    }
    const auto over = [&](const string &s, const char *c) { text(s, x, y - 13 * z, 12, c); };
    if (q.stun) over(q.fz ? "빙결" : "기절", "#ffe08a");
    else if (q.root) over("속박", "#c3b0ff");
    else if (q.sil > 0) over("봉인", "#d9a8ff");
    else if (on || (own && N.gazed >= 0)) over(name, on ? "#ffe9b8" : "#cfdcff");
  }
  // 모래시계의 남은 시간
  if (fight && close(0, 0) && lit(0, 0) && v.fate.spin <= 0) {
    const V3 p = R::screen(0, glassY() + 1.25 * glassS() * GLASS_Q + 0.75, 0);
    if (const int n = (int)ceil(v.fate.in); n > 0) text(to_string(n), p.x, p.y, n <= 5 ? 26 : 19, n <= 5 ? "#ffb347" : "#ffe2a0");
  }
  for (size_t i = N.nums.size(); i--;) {
    Num &n = N.nums[i];
    if ((n.age += dt) >= n.life) { N.nums.erase(N.nums.begin() + i); continue; }
    if (!lit(n.x, n.z)) continue;
    const double t = n.age / n.life, s = t < 0.12 ? 0.6 + (t / 0.12) * 0.7 : 1.3 - min(0.3, (t - 0.12) * 1.6);
    const V3 p = R::screen(n.x, n.y + n.up * (1 - (1 - t) * (1 - t)), n.z);
    g->globalAlpha = 1 - smooth(0.65, 1, t);
    text(n.text, p.x + n.side * (30 + n.size * 0.6 + 8 * t) * z, p.y, n.size * s, n.color, 900);
    g->globalAlpha = 1;
  }
}
} // namespace View
