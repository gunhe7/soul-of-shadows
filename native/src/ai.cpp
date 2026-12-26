// 스스로 싸우는 유닛의 머리(Brain)와, 영혼을 대신 맡는 컴퓨터 상대(Bot) (js/ai.js)
#include "sim.hpp"

using Seen = vector<std::pair<Ent *, double>>; // [상대, 거리]
static void byNear(Seen &l) { std::stable_sort(l.begin(), l.end(), [](auto &a, auto &b) { return a.second < b.second; }); }
static double toward(const Ent &a, const Ent &b) { return matan2(b.x - a.x, b.z - a.z); }

namespace Brain {
static Want think(Sim &S, Ent &u);
static void skills(Sim &S, Ent &u, const Want &w);

/** 움직이는 상대의 앞을 겨눈다. 솜씨가 낮으면 빗나간다 */
static double lead(Sim &S, const Ent &u, const Ent &e, double d) {
  const Kind &K = D.kinds[u.k];
  const double k = S.skill[u.p], t = K.hit / S.pace(u) + (S.ranged(u) ? std::max(0.0, d - 0.5) / ((K.fly ? K.fly : 15) * (S.lv(u, SNIPER) ? 1.4 : 1)) : 0), m = e.tower ? 0 : std::min(1.0, 0.45 + 0.3 * k);
  return matan2(e.x + e.mx * t * m - u.x, e.z + e.mz * t * m - u.z) + (e.unit ? ((S.rng() - 0.5) * 0.36) / k : 0);
}
/** 적 유닛이 가까이 있는지. 그러면 미니언에게 마지막 한 발까지 쓰지는 않는다 */
static bool close(Sim &S, const Ent &u) { return S.skill[u.p] > 0.7 && std::any_of(S.units.begin(), S.units.end(), [&](const Ent &q) { return q.p != u.p && q.alive && dist(q, u) < 7.5 && S.sees(u.p, q); }); }
/** 곧게 날아오는 스킬을 옆으로 비킨다. 솜씨가 좋을수록 자주 */
static bool dodge(Sim &S, Ent &u) {
  if (u.dodging && u.dodge[2] > S.age) return true;
  u.dodging = false;
  const double k = S.skill[u.p];
  const auto aside = [&](double x, double z, double until) { u.dodge[0] = x, u.dodge[1] = z, u.dodge[2] = until; return u.dodging = true; };
  for (const auto &s : S.shots) {
    Shot &q = *s;
    if (q.p == u.p || q.to >= 0 || q.home || q.seen[u.id]) continue;
    const double sx = msin(q.yaw), sz = mcos(q.yaw), dx = u.x - q.x, dz = u.z - q.z, a = dx * sx + dz * sz, o = dx * sz - dz * sx;
    if (a < 0 || a > 7 || std::fabs(o) > q.w + 0.9) continue;
    q.seen[u.id] = true;
    if (S.rng() > (q.main ? 0.32 : 0.45) * k) continue; // 기본 공격은 가끔만 비킨다
    const double d = o >= 0 ? 1 : -1;
    return aside(sz * d, -sx * d, S.age + 0.42);
  }
  // 몬스터가 바닥에 예고한 자리에서 벗어난다
  for (Hazard &h : S.hazards) {
    const double dx = u.x - h.x, dz = u.z - h.z, l = hypotv(dx, dz), d = l ? l : 0.01;
    if (h.seen[u.id] || d > h.r + 0.3 || h.t < 0.12) continue;
    const double off = h.arc ? angDiff(h.yaw, matan2(dx, dz)) : 0;
    if (h.arc && std::fabs(off) > h.arc + 0.12) continue;
    h.seen[u.id] = true;
    if (S.rng() > 0.55 * k) continue;
    const double s = off >= 0 ? 1 : -1, until = S.age + std::min(h.t + 0.1, 0.8);
    return h.arc && h.r > 4 ? aside(mcos(h.yaw) * s, -msin(h.yaw) * s, until) : aside(dx / d, dz / d, until);
  }
  return false;
}
/** 다음에 향할 자리 */
void route(Sim &S, Ent &u, double gx, double gz) {
  u.ngx = gx, u.ngz = gz, u.navT = 0.3 + S.rng() * 0.2;
  const Pt n = S.g.next(u.x, u.z, gx, gz);
  u.nx = n.x, u.nz = n.z, u.via = hypotv(u.nx - gx, u.nz - gz) > 0.05;
}

/** 한 걸음: 가끔 생각하고, 정한 대로 움직이며 때린다 */
void drive(Sim &S, Ent &u, double dt) {
  if (u.think <= 0 || !u.want) {
    u.think = 0.15 + S.rng() * 0.12, u.want = think(S, u);
    if (!u.want->recall && !u.want->run && u.skT < S.age) skills(S, u, *u.want);
    if (u.cast || u.dash || u.flurry) return S.move(u, dt, 0, 0);
  }
  const Want w = *u.want;
  const bool far = S.ranged(u);
  const double R0 = S.range(u);
  if (w.recall) { if (S.recall(u) || u.rec > 0) return S.move(u, dt, 0, 0); } else if (u.rec > 0) S.unrecall(u);
  double gx = w.gx, gz = w.gz;
  Ent *e = S.ent(w.to);
  const double d = e && S.fair(u, e) ? dist(u, *e) - e->r : 99, to = d < 99 ? toward(u, *e) : 0;
  const bool open = d <= R0 && !S.walled(u, *e); // 엄폐물 너머로 헛되이 때리지 않고 돌아서 다가간다
  if (open && u.wait <= 0 && !(u.veil > 0.4 && !e->unit) && (!w.flee || d < (far ? R0 * 0.8 : 1.6)) && (e->unit || u.ammo >= 2 || e->hp < S.power(u) * 1.1 || !close(S, u))) S.attack(u, lead(S, u, *e, d), true);
  if (u.atk > 0 && !far && d < 99) u.way = dampAng(u.way, to, 5, dt); // 휘두르는 동안 칼끝을 조금만 고쳐 겨눈다
  const bool side = dodge(S, u), aimed = u.atk > 0 || u.face > 0, looks = aimed || (d < R0 + 1.2 && !w.flee);
  const double look = aimed ? u.way : to;
  const auto turn = [&](double y, double k) { if (u.stun <= 0) u.yaw = dampAng(u.yaw, y, k, dt); };
  if (side) gx = u.x + u.dodge[0] * 2, gz = u.z + u.dodge[1] * 2;
  // 칼이 닿으면 곁에 붙어 있는다. 달아나면 때리면서도 쫓아간다
  else if (!far && open && d <= R0 - 0.35 && !w.flee) return turn(looks ? look : to, 18), S.move(u, dt, 0, 0);
  const Pt m = S.head(u, gx, gz, dt, w.stop ? w.stop : 0.35);
  if (looks) turn(look, 20);
  else if (hypotv(m.x, m.z) > 0.15 && u.root <= 0) turn(matan2(m.x, m.z), 12);
  S.move(u, dt, m.x, m.z);
}

/** 길의 앞자리: 가장 앞선 아군 미니언의 뒤(back)만큼. 미니언이 없으면 내 타워 곁 */
static Pt front(Sim &S, const Ent &u, int lane, double back) {
  const double dir = u.p ? -1 : 1, off = (u.slot % 3) - 1;
  Ent *m = nullptr;
  double most = -1;
  for (Ent *q : S.minions) if (q->p == u.p && q->lane == lane && q->type != 3) { const double s = laneOf(u.p, lane, q->x, q->z).x; if (s > most) most = s, m = q; }
  if (m && std::fabs(m->x) < D.HOME_X - 11) return S.g.slide(m->x, m->z, m->x - msin(m->yaw) * back + mcos(m->yaw) * off * 0.9, m->z - mcos(m->yaw) * back - msin(m->yaw) * off * 0.9);
  for (const Ent &t : S.towers) if (t.p == u.p && t.lane == lane) { if (t.alive) return S.g.free(t.x + dir * (2.6 - back * 0.4), t.z + off * 1.7); break; }
  const Ent &c = S.towers[u.p * 4 + 3];
  return S.g.free(c.x + dir * 5, c.z + (lane - 1) * 3 + off);
}

/** 어디로 가서 누구를 때릴지 */
static Want think(Sim &S, Ent &u) {
  const int p = u.p;
  const Side &s = S.side[p];
  const double st = S.stance(u), R0 = S.range(u), pw = S.power(u) * (1 + (S.lv(u, GIANT) ? 0.25 : 0)), dir = p ? -1 : 1, hp = (u.hp + u.shield) / u.max, hx = S.spring(p);
  const bool far = S.ranged(u), hunt = s.hunts(u.slot);
  const Ent &core = S.towers[p * 4 + 3];
  Seen foes, small, big, wild;
  for (Ent *e : S.foes(p)) {
    const double d = dist(u, *e);
    if (e->unit) { if (d < 12 && !e->hop && S.sees(p, *e)) foes.emplace_back(e, d); }
    else if (e->tower) { if (d < R0 + 7 && S.open(*e)) big.emplace_back(e, d); }
    else if (e->beast) { if (d < R0 + 8) wild.emplace_back(e, d); }
    else if (d < R0 + 4.5) small.emplace_back(e, d);
  }
  const auto force = [](const Ent &e) {
    double a = 0;
    for (const OrbIn &o : e.o) a = a + (D.orbs[o.t].tier + 1) * 0.5 + o.l * 0.5;
    return (0.35 + (0.65 * e.hp) / e.max) * (1 + 0.075 * (e.lv - 1)) * (1 + 0.14 * a);
  };
  vector<Ent *> pals;
  double mine = 0, theirs = 0, near = 99;
  for (Ent &v : S.units) if (v.p == p && v.alive && dist(v, u) < 8.5) pals.push_back(&v), mine += force(v);
  for (const auto &[e, d] : foes) theirs += d < 9.5 ? force(*e) : 0, near = std::min(near, d);
  const double edge = theirs ? mine / theirs : 9;
  for (const auto &[e, d] : wild) if (e->to == u.id || d < 4.5) near = std::min(near, d);
  const bool home = S.atHome(u), soul = S.bot[p] && s.sel == u.slot, errand = s.errand && soul; // 컴퓨터 상대의 영혼: 막타가 금화가 되고, 구슬을 사러 다녀온다

  // 집합: 부름을 받으면 하던 일을 멈추고 영혼에게 달려간다. 칼을 든 유닛은 앞에, 던지는 유닛은 뒤에 선다
  Ent *call = S.leader(u);
  Pt post;
  if (call) {
    int n = 0, at = 0;
    for (Ent &v : S.units) if (v.p == p && v.slot != s.sel && S.ranged(v) == far) { if (&v == &u) at = n; n++; }
    const double a = (far ? -dir : dir) * (PI / 2) + (at - (n - 1) / 2.0) * 1.15;
    post = S.g.free(call->x + msin(a) * 2.2, call->z + mcos(a) * 2.2);
    const int i = home ? S.door(p, post.x, post.z) : -1;
    if (i >= 0) return {.gx = D.doors[p][i].x, .gz = D.doors[p][i].z, .stop = 0.3, .run = true};
    if (dist(*call, u) > 7) return {.gx = post.x, .gz = post.z, .stop = 0.6, .run = true};
  }

  // 집에서는 다 나을 때까지 쉰다
  if (home && !call && ((hp < 0.93 && s.guard != core.id) || errand) && near > 9) return {.gx = hx + dir * 1.2, .gz = (u.slot - 2) * 1.3, .stop = 0.5};

  // 물러설 때: 체력이 낮거나, 수에서 크게 밀린다. 앞라인일수록 오래 버틴다
  const double low = clampd(0.42 - 0.12 * st - (S.lv(u, DRAIN) ? 0.05 : 0) - (S.lv(u, WILL) && !u.willed ? 0.1 : 0), 0.18, 0.55) * (call ? 0.5 : 1);
  if (u.flee) {
    if (hp > 0.9 || (hp > 0.62 && near > 9 && u.calm > 4)) u.flee = false;
  } else if (hp < low && (near < 8.5 || hp < low * 0.8)) u.flee = true;
  Ent *danger = S.peril(u, u.x, u.z);
  if (u.flee || errand) {
    byNear(foes);
    // 아무도 쫓아오지 않으면 그 자리에서 귀환한다
    if (!danger && !home && (near > 10.5 || (u.rec > RULE.RECALL * 0.6 && near > 7)) && u.calm > (u.rec > 0 ? 0 : 1.2) && !std::any_of(small.begin(), small.end(), [&](auto &q) { return q.second < 5.5 && q.first->p != p; }) && std::fabs(u.x - hx) > 21) return {.gx = u.x, .gz = u.z, .recall = true};
    return {.gx = hx, .gz = (u.slot - 2) * 1.1, .to = foes.empty() ? -1 : foes[0].first->id, .stop = 0.6, .flee = true};
  }
  // 타워를 함께 덮칠 만한지
  const auto dive = [&](Ent *t) { return t && ((t->hp < t->max * 0.2 && pals.size() >= 3) || (call && dist(*call, *t) < RULE.TOWER_R + 1) || (edge > 2 && pals.size() >= 4 && hp > 0.6)) && S.open(*t) && !(t->to == u.id && hp < 0.6); };
  if (danger && !dive(danger)) {
    // 타워의 사거리 밖으로, 걸어갈 수 있는 가장 가까운 자리
    Ent *e = nullptr;
    double ed = R0 + 0.3;
    for (const Seen *l : {&foes, &small}) for (const auto &[q, d] : *l) if (d < ed) ed = d, e = q;
    const double R1 = RULE.TOWER_R + 1.6;
    Pt out{hx, 0};
    double bd = 1e9;
    for (int i = 0; i < 16; i++) {
      const double x = danger->x + msin((i * TAU) / 16) * R1, z = danger->z + mcos((i * TAU) / 16) * R1, d = hypotv(x - u.x, z - u.z) - dir * (danger->x - x) * 0.25;
      if (d < bd && !S.g.bad(x, z)) bd = d, out = {x, z};
    }
    return {.gx = out.x, .gz = out.z, .to = e ? e->id : -1};
  }

  // 맡을 길: 모이는 때면 모이고, 황금 수확은 끝까지 길에 남아 미니언을 거둔다
  const bool farm = S.lv(u, GOLD) && S.age < RULE.LATE;
  const int lane = s.focus >= 0 && !farm ? s.focus : u.lane;
  Pt goal = front(S, u, lane, far ? 2.9 - 1.9 * st : 1.3 - 1.7 * st);
  if (s.guard >= 0) {
    const Ent &t = *S.ent(s.guard);
    Seen l;
    for (Ent &v : S.units) if (v.p == p && v.alive && !v.flee) l.emplace_back(&v, dist(v, t));
    byNear(l);
    int rank = -1;
    for (int i = 0; i < (int)l.size(); i++) if (l[i].first == &u) rank = i;
    if (rank >= 0 && rank < (t.lane < 0 ? 5 : 3)) goal = {t.x + dir * (t.r + 1.3), t.z + (u.slot - 2) * 0.9};
  }
  const PostSpot *duty = u.duty >= 0 && !hunt && s.guard < 0 ? &D.posts[u.duty] : nullptr;
  if (duty) goal = S.g.free(duty->x + msin(u.slot * 1.26) * duty->r * 0.5, duty->z + mcos(u.slot * 1.26) * duty->r * 0.5); // 거점 안에 선다
  if (hunt) goal = S.g.free(S.rift.x - dir * (far ? 5 : 2.6), S.rift.z + (u.slot - 2) * 1.1); // 균열로 간다
  if (call) goal = post;
  if (home && near > 9) { const int i = S.door(p, goal.x, goal.z); if (i >= 0) return {.gx = D.doors[p][i].x, .gz = D.doors[p][i].z, .stop = 0.3}; } // 갈 곳이 가진 거점에서 가까우면 포탈로 간다

  // 때릴 상대 고르기
  Ent *best = nullptr;
  double bs = 0.05;
  const double reach = R0 + (far ? 2 : 3.6) + st * 0.8;
  const auto rate = [&](Ent *e, double v) { if (v > bs) bs = v, best = e; };
  // 투사체는 처음 닿은 적에게 맞는다: 앞을 막고 선 미니언이 있는지
  const auto shut = [&](const Ent *e, double d) {
    if (S.walled(u, *e)) return true;
    if (!far || d < 1) return false;
    const double sx = (e->x - u.x) / d, sz = (e->z - u.z) / d;
    return std::any_of(small.begin(), small.end(), [&](auto &q) {
      const Ent *m = q.first;
      if (m == e) return false;
      const double mx = m->x - u.x, mz = m->z - u.z, a = mx * sx + mz * sz;
      return a > 0.2 && a < d - e->r && std::fabs(mx * sz - mz * sx) < m->r + 0.3;
    });
  };
  const int mark = call && S.age - call->foeT < 2.5 ? call->foe : -1, was = u.want ? u.want->to : -99; // 영혼이 때리고 있는 적
  const double wise = clampd(S.skill[p] - 0.7); // 솜씨가 좋을수록 한 적을 함께 노리고, 밀리는 싸움을 피한다
  const auto aimed = [&](const Ent *e) { return (double)std::count_if(pals.begin(), pals.end(), [&](Ent *v) { return v != &u && v->want && v->want->to == e->id; }); };
  for (const auto &[e, d] : foes) {
    if (d > reach + 1.5) continue;
    double v = 2.7 + (1 - e->hp / e->max) * 3.2 - d * 0.3 + st * 0.5 + (e->id == was ? 0.5 : 0) + (D.kinds[e->k].range ? 0.4 : 0) + clampd(edge - 1, -0.5, 1) * 0.8 + (e->stun > 0 || e->root > 0 ? 1 : 0);
    if (wise) v += wise * 0.8 * std::min(3.0, aimed(e));
    const double brave = 0.8 + 0.15 * wise;
    if (edge < brave && d > R0 + 0.5) v -= (brave - edge) * 9 * (1 - st * 0.35);
    if (e->inv > 0.2) v -= 3;
    if (S.atHome(*e)) v -= 12; // 상대의 집까지 쫓아 들어가지 않는다
    const double k = std::min(1.0, (R0 * 0.8) / (d ? d : 1));
    Ent *t = S.peril(u, mix(e->x, u.x, k), mix(e->z, u.z, k));
    if (t && !dive(t) && !(e->hp < pw * 1.6)) v -= 7;
    if (farm && !call) v -= 1.2;
    if (call) v += (mark == e->id ? 2.5 : 0) - (dist(*e, *call) > 9 ? 6 : 0); // 영혼이 때리는 적을 함께 때린다
    if (shut(e, d)) v -= 1.3;
    rate(e, v);
  }
  for (const auto &[e, d] : small) {
    if (e->hp <= 0) continue;
    // 마지막 한 대를 노린다. 곧 쓰러뜨릴 수 있는 미니언이 있으면 헛손질을 아낀다
    const bool kill = e->hp <= pw * 1.02;
    double v = (kill ? 3.7 + (farm || soul ? 1.8 : 0) : 1.4 + (S.lv(u, CHAIN) ? 0.4 : 0) - (e->hp < pw * 2 ? 0.7 : 0)) + (e->type == 2 ? 0.5 : 0) - d * 0.24;
    if ((d > R0 && S.peril(u, e->x, e->z)) || (call && dist(*e, *call) > 6)) v -= 5;
    if (duty && d > R0) v -= 3; // 거점을 맡았으면 미니언을 쫓아 나가지 않는다
    if (kill && shut(e, d)) v -= 1.6;
    rate(e, v);
  }
  for (const auto &[e, d] : wild) { // 균열의 몬스터: 맡은 유닛이 잡고, 지나가던 유닛은 저를 노릴 때만 맞선다
    if (!(hunt || call || e->to == u.id || d <= R0)) continue;
    double v = 2.7 + (hunt ? 1.3 : 0) + (1 - e->hp / e->max) * 1.7 - d * 0.18;
    if (e->hp < pw * 3) v += 2.5; // 마지막 한 대가 모든 것을 가른다
    if (call) v += mark == e->id ? 2.5 : dist(*e, *call) > 9 ? -6 : 0;
    if (shut(e, d)) v -= 0.8;
    rate(e, v);
  }
  for (const auto &[e, d] : big) {
    const bool cover = S.covered(*e);
    double v = 2.8 + (cover ? 0.6 : 0) + (S.lv(u, SIEGE) ? 1.6 : 0) + (e->core ? 1 : 0) + (1 - e->hp / e->max) * 1.8 - (near < 7 ? 0.8 : 0) - d * 0.06;
    if (!cover && !dive(e)) v = -1;
    else if (call) v += mark == e->id ? 2.5 : dist(*e, *call) > 9 ? -6 : 0;
    if (shut(e, d)) v -= 0.8;
    rate(e, v);
  }
  const double strafe = msin(S.age * 1.2 + u.wob) * (far ? 1.3 : 0.5);
  if (!best) return {.gx = goal.x, .gz = goal.z + strafe * 0.5, .stop = 0.6};

  // 설 자리: 던지는 유닛은 거리를 두고, 앞라인 구슬을 낀 유닛은 파고든다
  const double l = dist(u, *best), d = l ? l : 0.01, Dd = far ? (R0 + best->r) * clampd(0.88 - 0.28 * std::max(0.0, st), 0.4, 0.92) : R0 * 0.6 + best->r;
  double gx = best->x + ((u.x - best->x) / d) * Dd - ((u.z - best->z) / d) * strafe, gz = best->z + ((u.z - best->z) / d) * Dd + ((u.x - best->x) / d) * strafe;
  if (far) for (const auto &[e, q] : foes) if (!D.kinds[e->k].range && q < 3.3 - st) { gx = u.x + (u.x - e->x) * 1.4 - dir * 1.5, gz = u.z + (u.z - e->z) * 1.4; break; }
  if (S.lv(u, VORTEX) && u.vorT < 1.2 && foes.size() > 1) {
    double x = 0, z = 0;
    int n = 0;
    for (const auto &[e, q] : foes) if (q < 7) x += e->x, z += e->z, n++;
    if (n) gx = x / n, gz = z / n;
  }
  if (S.walled(u, *best)) gx = best->x, gz = best->z; // 엄폐물을 돌아서 간다
  Ent *t = S.peril(u, gx, gz);
  if (t && !dive(t)) {
    double q = hypotv(u.x - t->x, u.z - t->z);
    if (!q) q = 1;
    const double R1 = RULE.TOWER_R + 1.2;
    if (dist(*t, *best) - best->r > R0 + 0.4) gx = t->x + ((u.x - t->x) / q) * R1, gz = t->z + ((u.z - t->z) / q) * R1;
  }
  // 섬 밖으로 물러서지는 않는다: 갈 수 있는 데까지만
  if (S.g.bad(gx, gz)) {
    if (far || d < R0 + 0.3) { const Pt q = S.g.slide(u.x, u.z, gx, gz); gx = q.x, gz = q.z; } else gx = best->x, gz = best->z;
  }
  return {.gx = gx, .gz = gz, .to = best->id, .stop = 0.3, .edge = edge};
}

/** 스킬을 쓸 만한 때인지 살펴 쓴다 */
static void skills(Sim &S, Ent &u, const Want &w) {
  const int p = u.p;
  const double k = S.skill[p];
  const auto has = [&](int q) { return u.sk[q] > 0 && u.cds[q] <= 0; };
  if (u.stun > 0 || (!has(0) && !has(1))) return;
  Seen foes;
  for (Ent &e : S.units) if (e.p != p && S.fair(u, &e) && !S.atHome(e) && dist(e, u) < 16) foes.emplace_back(&e, dist(e, u));
  byNear(foes);
  Ent *t0 = S.ent(w.to);
  const double hp = (u.hp + u.shield) / u.max, near = foes.empty() ? 99 : foes[0].second, edge = w.edge;
  const auto count = [&](double r) { return std::count_if(foes.begin(), foes.end(), [&](auto &q) { return q.second < r; }); };
  const auto mobs = [&](double x, double z, double r) { int n = 0; for (Ent *e : S.foes(p)) if (!e->unit && !e->tower && hypotv(e->x - x, e->z - z) < r) n++; return n; };
  Ent *aim = nullptr;
  if (t0 && (t0->unit || t0->beast) && S.fair(u, t0) && !S.walled(u, *t0)) aim = t0;
  else for (const auto &[e, d] : foes) if (!S.walled(u, *e)) { aim = e; break; }
  const double d = aim ? dist(*aim, u) : 99;
  const bool safe = aim && !S.peril(u, aim->x, aim->z), wave = u.lv >= 3 && hp > 0.35 && t0 && !t0->unit && !t0->tower;
  /** 움직이는 상대의 앞을 겨눈다. 솜씨가 낮으면 빗나간다 */
  const auto lead = [&](const Ent &e, double sp, double wait) {
    const double t = wait + (sp ? dist(e, u) / sp : 0), m = std::min(1.0, 0.35 + 0.4 * k), off = (S.rng() - 0.5) * 1.5 / k;
    const double x = e.x + e.mx * t * m + off;
    return At{x, e.z + e.mz * t * m + off * (S.rng() < 0.5 ? 1 : -1)};
  };
  const At away{w.gx, w.gz};
  const auto on = [](const Ent *e) { return At{e->x, e->z}; };
  const auto use = [&](int q, At at = {}) { const bool r = S.cast(u, q, at); if (r) u.skT = S.age + (0.25 + S.rng() * 0.5) / k; return r; };
  if (S.rng() > 0.3 + 0.35 * k) return;
  enum { Q, R };
  switch (u.k) {
    case GUARD:
      if (has(R) && (count(4) >= 2 || (d < 3.4 && aim->hp < aim->max * 0.45)) && edge > 0.5 && use(R)) return;
      if (has(Q) && w.flee) { if (near < 4) use(Q, away); return; }
      if (has(Q) && aim && d < 5.4 && (edge > 0.9 || hp < 0.5) && safe && use(Q, lead(*aim, 17, 0.1))) return;
      if (has(Q) && wave && !aim && dist(*t0, u) < 4 && mobs(t0->x, t0->z, 1.8) >= 3) use(Q, on(t0));
      return;
    case BLADE:
      if (has(R) && aim && d < 6.6 && aim->hp < aim->max * 0.62 && edge > 0.7 && !w.flee && use(R, lead(*aim, 24, 0.12))) return;
      if (w.flee) { if (has(Q) && near < 5) use(Q, away); return; }
      if (has(Q) && ((aim && d < 4.8 && safe && edge > 0.75) || (wave && dist(*t0, u) < 4 && mobs(t0->x, t0->z, 1.6) >= 3))) use(Q, aim && d < 4.8 ? lead(*aim, 21, 0.06) : on(t0));
      return;
    case MAGE: {
      const auto lined = [&] { const auto l = S.strip(u, toward(u, *aim), 14, 1.15); return std::count_if(l.begin(), l.end(), [](Ent *e) { return e->unit; }) > 1; };
      if (has(R) && aim && d < 13 && !w.flee && (aim->hp < aim->max * 0.5 || lined()) && use(R, lead(*aim, 0, 0.62))) return;
      if (has(Q) && aim && d < 8.4 && use(Q, lead(*aim, 0, 0.85))) return;
      if (has(Q) && wave && u.lv >= 4 && mobs(t0->x, t0->z, 2.2) >= 4) use(Q, on(t0));
      return;
    }
    case STAR:
      if (has(R) && aim && d < 15 && aim->hp < aim->max * 0.5 && use(R, lead(*aim, 19, 0.45))) return;
      if (has(Q) && aim && d < 8.6 && use(Q, lead(*aim, 15, 0.2))) return;
      if (has(Q) && wave && u.lv >= 3 && S.strip(u, toward(u, *t0), 9, 0.6).size() >= 3) use(Q, on(t0));
      return;
    default:
      if (has(R) && aim && d < 6.2 && (aim->hp < aim->max * 0.42 || aim->hp < (S.vals(u, R).d + (aim->max - aim->hp) * 0.25) * 1.15) && use(R, lead(*aim, 20, 0.18))) return;
      if (w.flee) { if (has(Q) && near < 6) use(Q, away); return; }
      if (has(Q) && aim && d < 6 && safe && edge > 0.85 && (aim->hp < aim->max * 0.8 || edge > 1.4) && use(Q, {aim->x - msin(aim->yaw) * 1.1, aim->z - mcos(aim->yaw) * 1.1})) return;
      if (has(Q) && wave && !aim && dist(*t0, u) < 5 && mobs(t0->x, t0->z, 1.6) >= 3) use(Q, on(t0));
  }
}

/** 컴퓨터 상대의 영혼만 쓰는 주문 */
void spells(Sim &S, int p) {
  const Side &s = S.side[p];
  Ent &u = S.unit(p, s.sel);
  if (s.fly > 0 || !u.alive || !u.want || S.rng() > 0.05 * S.skill[p]) return;
  const Want w = *u.want;
  const double hp = u.hp / u.max;
  const auto ready = [&](int i) { return s.spell[i] <= 0; };
  const auto use = [&](int i, At at = {}) { Json a = Json::object(); a.set("t", "spell"), a.set("i", i); if (std::isfinite(at.x)) a.set("x", at.x), a.set("z", at.z); S.act(p, a); };
  Seen near;
  for (Ent &q : S.units) if (q.p != p && q.alive && S.sees(p, q) && dist(q, u) < 9) near.emplace_back(&q, dist(q, u));
  byNear(near);
  Ent *e = near.empty() ? nullptr : near[0].first;
  // 회복: 싸우다 많이 다쳤을 때. 점멸: 달아나는데 상대가 바짝 붙었거나, 곧 쓰러질 상대가 조금 멀 때
  if (ready(HEAL) && e && hp < 0.42) return use(HEAL);
  if (ready(FLASH) && e && S.rng() < 0.35) {
    const double d = dist(*e, u), far = S.range(u);
    if (w.flee && hp < 0.35 && d < 4.5) return use(FLASH, {w.gx, w.gz});
    if (!w.flee && hp > 0.5 && near.size() < 3 && e->hp < S.power(u) * 1.6 && d > far + 1 && d < far + 4.4 && !S.peril(u, e->x, e->z)) return use(FLASH, {e->x, e->z});
  }
  // 집합: 싸움이 붙었거나, 본진 타워를 칠 수 있거나, 내 본진이 위태로울 때
  if (!ready(RALLY) || hp < 0.55 || w.flee) return;
  int pals = 0, far = 0, foes = 0;
  for (const Ent &q : S.units) {
    if (!q.alive) continue;
    if (q.p == p && &q != &u) pals++, far += dist(q, u) > 9;
    if (q.p != p && S.sees(p, q) && dist(q, u) < 11) foes++;
  }
  const Ent &core = S.towers[(1 - p) * 4 + 3], &own = S.towers[p * 4 + 3];
  if (pals >= 3 && far >= 2 && (foes >= 2 || (S.open(core) && dist(core, u) < 16) || (s.guard == own.id && dist(own, u) < 18))) use(RALLY);
}
} // namespace Brain

// ---------------------------------------------------------------- 컴퓨터 상대
static double orbWorth(int t, int l, int k) {
  static const double W[] = {1, 1.35, 1.9};
  return W[D.orbs[t].tier] * (1 + 0.5 * (l - 1)) * D.orbs[t].fit[k];
}
Bot::Bot(int p, const string &level, function<double()> r) : p(p), rng(std::move(r)), k(D.ai[1]) {
  for (const Level &l : D.ai) if (l.name == level) k = l;
  readyIn = 1.5 + rng() * 2.5;
  taste = rng() * 9;
}
Bot::Thought Bot::think(const Json &v, double dt) {
  Thought o;
  const string &ph = v["ph"].str;
  if (ph == "prep") {
    if (done || (readyIn -= dt) > 0) return o;
    done = true, o.arrange = Json::object(), o.arrange.set("sel", std::floor(rng() * TEAM)), o.arrange.set("ready", true);
    return o;
  }
  if (ph != "fight") return o;
  Brain::spells(*sim, p);
  if ((wait -= dt) > 0) return o;
  wait = k.wait * (0.7 + rng() * 0.6);
  const Json a = choose(v), &M = v["me"], &me = v["u"][p * TEAM + M["sel"].i()];
  const auto act = [](const char *t) { Json j = Json::object(); j.set("t", t); return j; };
  // 금화가 넉넉히 모이면 집에 다녀온다. 할 일을 마치면 다시 나선다
  const double gold = M["gold"].n(), cost = M["cost"].n();
  const bool shop = (bool)M["shop"], on = shop ? (bool)a : gold >= cost * (me["hp"].n(NAN) > me["max"].n() * 0.5 ? 1.6 : 1.05) || (out && gold >= cost);
  if (on != out) { out = on; Json e = act("errand"); e.set("on", on), o.acts.push_back(e); }
  if (shop && a) o.acts.push_back(a);
  const int to = flit(v);
  if (to >= 0) { Json e = act("soul"); e.set("i", to), o.acts.push_back(e); }
  return o;
}
/** 영혼을 옮길 유닛의 자리. 옮길 까닭이 없으면 -1 */
int Bot::flit(const Json &v) {
  const Json &M = v["me"], &U = v["u"];
  const int sel = M["sel"].i();
  const Json &me = U[p * TEAM + sel];
  vector<const Json *> live;
  for (int i = 0; i < TEAM; i++) if (const Json &u = U[p * TEAM + i]; u["alive"] && i != sel) live.push_back(&u);
  const bool alive = (bool)me["alive"], shop = (bool)M["shop"];
  if (M["fly"].n() > 0 || live.empty() || (alive && M["so"].n() > 0)) return -1;
  if (M["gold"].n() >= M["cost"].n() && !shop) for (const Json *u : live) if (hypotv((*u)["x"].n() - sim->spring(p), (*u)["z"].n()) < RULE.HOME_R) return (*u)["slot"].i(); // 뽑을 돈이 있고 마침 집에 있는 아군
  std::stable_sort(live.begin(), live.end(), [](const Json *a, const Json *b) { return (*b)["hp"].n() / (*b)["max"].n() + (*b)["lv"].n() * 0.08 - (*a)["hp"].n() / (*a)["max"].n() - (*a)["lv"].n() * 0.08 < 0; });
  const Json &best = *live[0];
  if (!alive || (me["hp"].n() < me["max"].n() * 0.25 && !shop && best["hp"].n() > best["max"].n() * 0.6)) return best["slot"].i();
  return me["o"].size() < SLOTS && live.size() == TEAM - 1 && std::all_of(live.begin(), live.end(), [](const Json *u) { return (*u)["o"].size() >= SLOTS; }) ? best["slot"].i() : -1; // 남은 자리가 제 몸뿐이면 비켜 준다
}
Json Bot::choose(const Json &v) {
  vector<OrbIn> W;
  for (const Json &o : v["me"]["bag"].arr) W.push_back({orbOf(o[0].str), o[1].i()});
  const auto noise = [&](int t, int u) { return (1 - k.wits) * std::fmod(t * 7.31 + u * 3.77 + taste, 1) * 2; }; // 솜씨가 낮을수록 취향대로 고른다
  const auto act = [](const char *t) { Json j = Json::object(); j.set("t", t); return j; };
  const bool mixed = v["fx"][4].n() > 0; // 영혼 혼선 동안에는 끼울 수 없다
  // 주머니 안의 합성
  for (size_t i = 0; i < W.size(); i++) for (size_t j = i + 1; j < W.size(); j++) if (W[i].t == W[j].t && W[i].l == W[j].l && W[i].l < LEVELS) { Json a = act("merge"); a.set("b", (int)i); return a; }
  // 가장 이득인 장착
  int bi = -1, bslot = 0, bn = -1;
  double bs = 0.28;
  if (!mixed)
    for (int i = 0; i < (int)W.size(); i++)
      for (int s = 0; s < TEAM; s++) {
        if (s == v["me"]["sel"].i()) continue;
        const OrbIn o = W[i];
        vector<OrbIn> on;
        for (const Json &x : v["u"][p * TEAM + s]["o"].arr) on.push_back({orbOf(x[0].str), x[1].i()});
        const auto f = std::find_if(on.begin(), on.end(), [&](const OrbIn &x) { return x.t == o.t; });
        double g;
        int n = -1;
        if (f != on.end()) g = f->l == o.l && o.l < LEVELS ? orbWorth(o.t, o.l + 1, s) - orbWorth(o.t, o.l, s) + 0.35 : f->l < o.l ? 0.5 : -1;
        else if (on.size() < SLOTS) g = orbWorth(o.t, o.l, s);
        else {
          // 지금 낀 것 가운데 가장 덜 아쉬운 것과 견준다. 바꿀 때마다 반드시 나아지므로 같은 구슬을 되풀이해 맞바꾸지 않는다
          const auto like = [&](const OrbIn &x) { return orbWorth(x.t, x.l, s) + noise(x.t, s); };
          n = 0;
          for (int q = 1; q < (int)on.size(); q++) if (like(on[q]) < like(on[n])) n = q;
          g = like(o) - like(on[n]) - 0.15;
        }
        if (g > 0 && (f != on.end() || n < 0)) g += noise(o.t, s);
        if (g > bs) bs = g, bi = i, bslot = s, bn = n;
      }
  if (bi >= 0) { Json a = act("equip"); a.set("b", bi), a.set("i", bslot), a.set("n", bn); return a; }
  const bool rich = v["me"]["gold"].n() >= v["me"]["cost"].n();
  if (rich && W.size() < BAG) return act("draw");
  if (!mixed && W.size() >= BAG && rich) {
    int b = 0;
    const auto worth = [&](int i) { return (D.orbs[W[i].t].tier + 1) * W[i].l; };
    for (int i = 1; i < (int)W.size(); i++) if (worth(i) < worth(b)) b = i;
    Json a = act("sell");
    a.set("b", b);
    return a;
  }
  return {};
}
