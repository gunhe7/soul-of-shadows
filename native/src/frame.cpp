// 한 장면을 차례대로 놓는 곳: 대전(frame)과 홈(home)
#include "stage.hpp"

namespace View {
/** 미뤄 둔 일을 한다 */
static void work(double d) {
  for (int i = (int)N.jobs.size() - 1; i >= 0; i--) {
    if ((N.jobs[i].t -= d) > 0) continue;
    const Job j = std::move(N.jobs[i]);
    N.jobs.erase(N.jobs.begin() + i);
    if (j.soft) N.soft = true, j.f(), N.soft = false;
    else j.f();
  }
}

void frame(const SeenP &now, double dt, const More &more) {
  const Seen &v = *(N.last = now);
  Camera &cam = N.cam;
  N.time += dt, N.tick++;
  double d = dt;
  if (N.stop > 0) N.stop -= dt, d = dt * 0.12;
  N.shake = max(0.0, N.shake - dt * 1.9), N.flash = max(0.0, N.flash - dt * 1.4), N.hurt = max(0.0, N.hurt - dt * 1.4);
  work(d);
  const int sel = N.me * TEAM + v.me.sel, mine = v.me.fly <= 0 ? sel : -1;
  const bool fight = v.ph == "fight";

  // 화면은 내 유닛을 따라간다. 영혼이 날아가는 동안에는 영혼을 따라간다
  const Unit &s = N.units[sel];
  double tx = s.x, tz = s.z, td = CAM * (more.zoom ? more.zoom : 1), kc = 11;
  if (N.soul) {
    const int to = N.soul->to;
    const Pos p = flySoul(dt);
    tx = p.x, tz = p.z;
    if (!N.soul) tx = N.units[to].x, tz = N.units[to].z;
  }
  // 다른 아군이나 지도의 한 곳을 들여다보는 동안에는 그곳을 비춘다
  const Gaze *L = fight && more.look ? &*more.look : nullptr;
  if (L) { if (L->i >= 0) { const Unit &w = N.units[N.me * TEAM + L->i]; tx = w.x, tz = w.z; } else tx = L->x, tz = L->z; }
  if (const int kind = L ? (L->i >= 0 ? L->i : 5) : -1; kind != N.gazed) { N.gazed = kind; if (hypotv(tx - cam.x, tz - cam.z) > 9) cam.x = tx, cam.z = tz; }
  tx = clampd(tx, 6 - D.hw, D.hw - 6), tz = clampd(tz, 4 - D.hd, D.hd - 4) + 0.3;
  // 집에 있는 동안에는 북쪽의 상점까지 한눈에 들어오게 조금 물러난다
  const double home = fight && v.me.shop && !L && !N.soul && s.z > -8 ? 1 : 0;
  N.hearth = N.snap ? home : damp(N.hearth, home, 2.4, dt), tz -= 3 * N.hearth, td *= 1 + 0.14 * N.hearth;
  std::optional<Shot5> shot;
  if (N.cine) shot = finale(v, d, dt);
  const bool posed = shot && N.cine->t >= POSE;
  if (shot) tx = shot->x, tz = shot->z, td = shot->d, kc = shot->k;
  const double asp = R::viewW / R::viewH;
  if (asp < 1.6) td *= min(1.7, 1.6 / asp);
  if (N.snap) cam.x = tx, cam.z = tz, cam.dist = td;
  cam.x = damp(cam.x, tx, kc, dt), cam.z = damp(cam.z, tz, kc, dt), cam.dist = damp(cam.dist, td, 2.6, dt);
  const double sh = N.shake * N.shake * 0.6;
  const auto pose = ritual(v, d, dt, {tx, tz, td, 0.98});
  if (pose) cam.x = pose->x, cam.z = pose->z, cam.dist = pose->d;
  R::cam.pitch = pose ? pose->p : (N.tilt[0] = !shot ? 0.98 : N.snap ? shot->p : damp(N.tilt[0], shot->p, 4, dt));
  R::cam.lift = N.tilt[1] = !shot ? N.lift0 : N.snap ? shot->y : damp(N.tilt[1], shot->y, 4, dt);
  R::look(cam.x, cam.z, cam.dist, sh * sin(N.time * 71), sh * cos(N.time * 57));

  N.nightK = damp(N.nightK, v.fx[0] > 0 && fight ? 1 : 0, 3.2, dt);
  // 암전: 내 유닛(옮겨 가는 동안에는 영혼)과 서 있는 타워의 빛만 남는다
  N.spots.clear();
  if (N.nightK >= 0.01) {
    const double r = RULE.SEEN_DARK + 0.5, far_ = RULE.TOWER_R + 0.6;
    if (L) { for (const UnitSeen &q : v.u) if (q.p == N.me && q.alive && (L->i < 0 || q.slot == L->i)) N.spots.push_back({N.units[q.id].x, N.units[q.id].z, r}); }
    else if (N.soul) N.spots.push_back({N.soul->x, N.soul->z, r});
    else N.spots.push_back({s.x, s.z, r});
    for (size_t i = 0; i < v.po.size(); i++) if (const PostSpot &q = D.posts[i]; v.po[i].own == N.me && close(q.x, q.z, 1.9)) N.spots.push_back({q.x, q.z, far_});
    for (const Tower &t : N.towers) if (!t.dead && close(t.x, t.z, 1.7)) N.spots.push_back({t.x, t.z, far_});
    if (N.spots.size() > 9) N.spots.resize(9);
  }
  if (posed) for (const UnitSeen &q : lineup(v)) figure(v, q, d, dt, sel, mine);
  else {
    for (const UnitSeen &q : v.u) figure(v, q, d, dt, sel, mine);
    crowd(v, d, dt), outposts(v, d), rift(v, d), pack(v, d, dt);
  }
  trails(d), fallen(d);
  if (!N.cine) missiles(v, d);
  forts(v, d, mine), crossings(), altar(v, d, dt), scenery(v, d);
  if (!N.cine) guide(v, more, mine);
  effects(d);
  N.snap = false;

  const bool lost = N.cine && !N.cine->win;
  const FateNow &F = N.fate;
  N.gray = damp(N.gray, lost ? (posed ? 0.78 : N.cine->t > BOOM ? 0.35 : 0) : 0, 2, dt);
  N.altarK = damp(N.altarK, F.t < F.T || (N.rite && N.rite->hot) ? 1 : 0.12 + 0.6 * F.hot, 4, dt);
  N.shine = N.snap || N.rite ? 1 : damp(N.shine, 0, 2.5, dt);
  R::frame({.time = N.time, .glow = mix(GLOW_K, 1, N.shine), .night = N.nightK, .altar = N.altarK, .gray = N.gray, .hurt = N.hurt * 0.5, .shift = N.shake * 0.004, .lid = N.rite ? N.rite->lid : 1,
            .altarCol = F.slot >= 0 ? A.fates[F.slot].tint : V3{0.45, 0.35, 0.9}, .tint = N.flashC * N.flash, .flame = {mix(0.55, 0.3, N.nightK), mix(0.2, 0.1, N.nightK), mix(1.35, 0.8, N.nightK)}, .spots = N.spots}, target);
  overlay(v, more, dt);
}

// ------------------------------------------------ 홈 화면
// 맵 한가운데의 원판을 다섯 유닛이 둘러싸고, 그 사이로 영혼의 빛이 흐른다
void home(double dt, const Hall &o) {
  constexpr double HOME_R0 = 7.7, HOME_BIG = (1.75 * K0) / K;
  Camera &cam = N.cam;
  const int sel = o.sel;
  N.time += dt, N.tick++, work(dt);
  if (N.soul) { flySoul(dt); if (!N.soul) begin(N.units[sel], N.units[sel].k ? 'b' : 'q', 0.34); }
  // side = 오른쪽 기둥의 너비(px). 원판이 남은 자리의 가운데에 온다
  const double dive = o.dive, e = dive * dive * (3 - 2 * dive), asp = (R::viewW - o.side) / R::viewH, td = 38 * max(1.0, 1.5 / asp), off = (o.side * td * std::tan(R::cam.fov / 2)) / R::viewH;
  const Pos H = hallPose();
  cam.x = (o.mx * 0.5 + off) * (1 - e), cam.z = (o.my * 0.35 + 1.7) * (1 - e), cam.dist = mix(td, H.d, e);
  R::cam.pitch = H.p;
  R::look(cam.x, cam.z + H.z, cam.dist);
  if (dive && !N.left0) {
    N.left0 = true;
    for (int i = 0; i < TEAM; i++) {
      const bool mine = i == sel;
      const V3 c = mine ? SOUL : V3{0.5, 0.62, 1.8};
      later(mine ? 0.12 : 0.05 * i, [=] { const Unit &u = N.units[i]; smoke(u.x, 0.9, u.z, {0.2, 0.15, 0.38}, 7, 0.6, 1.3, 1, 0.4), motes(u.x, u.z, c, 26, 0.8, 2.8), ring(u.x, u.z, c, 0.3, 2.6, 0.6, 0.4); });
      for (int k = 0; k < 16; k++) later(0.1 + k * 0.03, [=] { const Unit &u = N.units[i]; const double t = k / 15.0, s = t * t; put({.t = GLOW, .x = u.x * (1 - s), .y = 1.2 + sin(t * 3.1) * 1.5, .z = u.z * (1 - s), .s0 = mine ? 1.1 : 0.5, .s1 = 0.1, .c = c, .life = 0.55, .in = 0}); });
    }
  }
  for (Unit &u : N.units) { u.fade = min(0.98, max(0.0, dive * 1.5 - 0.1)); if (N.snap) u.big = HOME_BIG; }
  auto now = std::make_shared<Seen>();
  Seen &v = *now;
  v.ph = "home", v.me.sel = sel, v.me.fly = N.soul ? 1 : 0;
  for (size_t i = 0; i < D.towers.size(); i++) v.b.push_back({1000, 1000, -1, 1, 0});
  for (int i = 0; i < TEAM; i++) {
    UnitSeen q;
    q.id = q.slot = i, q.big = HOME_BIG, q.x = sin((i * TAU) / 5) * HOME_R0, q.z = -cos((i * TAU) / 5) * HOME_R0, q.yaw = atan2(q.x * 0.55, 9), q.hp = q.max = D.kinds[i].hp, q.o = o.orbs[i];
    v.u.push_back(std::move(q));
  }
  N.last = now;
  for (const UnitSeen &q : v.u) {
    figure(v, q, dt, dt, sel, N.soul ? -1 : sel);
    if (q.id != sel) R::quad(0, CIRCLE, q.x, 0.05, q.z, 0, 1.5, 1.5, {0.3, 0.34, 1.2}, 0.42 * (1 - e), 0);
  }
  // 이웃한 두 유닛을 잇는 빛줄기 둘
  constexpr int M = 15;
  const V3 cool = {0.42, 0.55, 1.7};
  const auto pt = [&](int i, double t, int k) {
    const double a = ((i + mix(0.17, 0.83, t)) * TAU) / 5, w = sin(t * PI), r = HOME_R0 + (0.55 * w + 0.26 * w * sin(t * 7 + i * 2 + k * 2.6 - N.time * 1.7));
    return V3{sin(a) * r, 0.42 + 0.2 * w * sin(t * 5 + k * 3 + N.time * 1.3 + i), -cos(a) * r};
  };
  for (int i = 0; i < 5; i++) {
    for (int k = 0; k < 2; k++) for (int j = 0; j < M; j++) {
      const V3 a = pt(i, (double)j / M, k), b = pt(i, (j + 1.12) / M, k);
      const double s = k ? 0.05 : 0.09;
      quad(2, LASER, a, 0, s, s, cool, (k ? 0.5 : 0.85) * (1 - e), 0, 0, 0, 0, b.x, b.y, b.z);
    }
    const V3 g = pt(i, std::fmod(N.time * 0.22 + i * 0.2, 1), 0);
    quad(1, GLOW, g, 0, 0.75, 0.75, cool, 0.9 * (1 - e)), R::light(g.x, 0.6, g.z, cool, 1.6, 3.6);
  }
  crossings(), forts(v, dt, -1);
  N.fate.yaw += dt * 0.1;
  altar(v, dt, dt), scenery(v, dt), effects(dt);
  N.snap = false;
  N.altarK = damp(N.altarK, 0.3, 4, dt);
  R::frame({.time = N.time, .altar = N.altarK, .altarCol = {0.45, 0.35, 0.9}, .flame = {0.55, 0.2, 1.35}}, target);
  overlay(v, {.dive = dive}, dt);
}
void moveTo(int a, int b) {
  const Unit &u = N.units[a];
  N.soul = Soul{u.x, u.z, u.x, u.z, b, 0, b > a ? 1. : -1.};
  depart(&N.units[a], u.x, u.z);
}
/** 투사체가 나는 높이로 재므로, 쏜 것이 마우스가 가리키는 점을 지나간다 */
double way(double px, double py) {
  if (!N.last) return 0;
  const Unit &u = N.units[N.me * TEAM + N.last->me.sel];
  const V3 t = R::ground(px, py, 0.95);
  return atan2(t.x - u.x, t.z - u.z);
}
/** 홈에서 화면의 (px, py) 에 서 있는 유닛. 없으면 -1 */
int pickAt(double px, double py) {
  int best = -1;
  double bd = R::viewH * 0.075;
  for (int i = 0; i < TEAM; i++) { const V3 p = R::screen(N.units[i].x, 1.4, N.units[i].z); if (const double d = hypotv(p.x - px, p.y - py); d < bd) bd = d, best = i; }
  return best;
}
} // namespace View
