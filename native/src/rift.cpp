// 공허의 균열 (js/rift.js). 흐름: 0 잠잠하다 -> 1 조짐 -> 2 문이 열리고 몬스터가 나온다 -> 쓰러뜨리거나, 아무도 싸우지 않으면 닫힌다
#include "sim.hpp"

void Sim::rifts(double dt) {
  Rift &f = rift;
  for (Side &s : side) for (double &t : s.boons) if (t > 0) t = std::max(0.0, t - dt);
  if (!f.st) { if (age >= f.at - D.rift.WARN) omen(); return; }
  f.t -= dt;
  if (f.t > 0) return;
  if (f.st == 1) return breach();
  Ent *b = ent(f.id);
  if (!b || b->calm > 6 || f.t < -45) seal(); // 싸우는 중이면 닫히지 않고 기다린다
}
/** 조짐: 두 진영에서 똑같이 먼 네 자리 가운데 하나. 같은 자리가 잇달아 나오지 않는다 */
void Sim::omen() {
  Rift &f = rift;
  static const double AT[] = {-40.6, 39.6, -12.8, 12.8};
  vector<std::pair<double, int>> list;
  for (int i = 0; i < 4; i++) { const double z = AT[i] + (rng() - 0.5); if (i != f.spot) list.emplace_back(z, i); }
  const auto [z, i] = list[(size_t)std::floor(rng() * (double)list.size())];
  if (f.bag.empty()) { // 넷이 고루 나온다
    vector<std::pair<double, int>> a;
    for (int k = 0; k < (int)D.beasts.size(); k++) a.emplace_back(rng(), k);
    std::stable_sort(a.begin(), a.end(), [](auto &x, auto &y) { return x.first < y.first; });
    for (auto &q : a) f.bag.push_back(q.second);
  }
  f.st = 1, f.t = std::max(0.1, f.at - age), f.x = 0, f.z = z, f.spot = i, f.kind = f.bag.back(), f.bag.pop_back(), f.id = -1;
  emit(Ev("omen")("x", 0)("z", z)("t", r2(f.t)));
}
void Sim::breach() {
  Rift &f = rift;
  const Ent &b = hatch(f.kind, f.x, f.z);
  f.st = 2, f.t = D.rift.STAY, f.id = b.id;
  emit(Ev("breach")("i", f.kind)("id", b.id)("x", f.x)("z", f.z));
}
/** 균열이 닫힌다. 남은 몬스터는 균열과 함께 사라진다 */
void Sim::seal(bool won) {
  Rift &f = rift;
  for (Ent *b : beasts) if (b->hp > 0) b->hp = 0, b->alive = false, emit(Ev("bdie")("id", b->id)("i", b->kind)("x", b->x)("z", b->z)("yaw", b->yaw)("by", -1)("gone", 1));
  if (!won) emit(Ev("seal")("i", f.kind)("x", f.x)("z", f.z));
  f.st = 0, f.at = age + D.rift.EVERY, f.id = -1;
}
Ent &Sim::hatch(int kind, double x, double z) {
  const BeastKind &K = D.beasts[kind];
  const double m = age / 60;
  do bid = (bid + 1) % 70; while (std::any_of(beasts.begin(), beasts.end(), [&](Ent *q) { return q->id == 30 + bid; }));
  Ent &b = pool.emplace_back();
  b.id = 30 + bid, b.p = 2, b.beast = true, b.kind = kind, b.r = K.r, b.x = x, b.z = z, b.x0 = rift.x, b.z0 = rift.z, b.yaw = rng() * TAU, b.hp = b.max = jround(K.hp * (1 + D.rift.GROW * m)), b.pow = 1 + D.rift.FURY * m, b.cd = 0.6, b.cd2 = 2;
  beasts.push_back(&b);
  return b;
}

// ------------------------------------------------ 몬스터의 걸음
void Sim::prowl(Ent &b, double dt) {
  const BeastKind &K = D.beasts[b.kind];
  const double LEASH = D.rift.LEASH;
  chill(b, dt), b.vx = b.vz = b.root = b.fz = 0; // 밀리거나 묶이지 않는다
  b.born += dt, b.calm += dt, b.cd -= dt, b.cd2 -= dt;
  if (b.hop) {
    const auto h = b.hop;
    const double t = clampd((h->t += dt) / h->T);
    b.x = ::mix(h->x0, h->x1, t), b.z = ::mix(h->z0, h->z1, t);
    if (t >= 1) b.hop = nullptr, h->f();
    return;
  }
  if (b.born < 1.5) return glide(b, dt, 0, 0); // 문에서 걸어 나오는 중
  if (b.acting) {
    if ((b.actT -= dt) <= 0) { const auto f = std::move(b.act); b.act = nullptr, b.acting = false; if (f) f(); }
    return glide(b, dt, 0, 0);
  }
  if (b.stun > 0) return glide(b, dt, 0, 0);
  if ((b.think -= dt) <= 0) b.think = 0.3, b.to = scent(b);
  Ent *e = ent(b.to);
  const double far = hypotv(b.x - b.x0, b.z - b.z0);
  double gx = b.x0, gz = b.z0, stop = 0.8;
  if (e && e->alive && e->hp > 0) {
    const double d = dist(b, *e) - e->r, a = matan2(e->x - b.x, e->z - b.z);
    if (b.cd <= 0 && hunt(b, *e, d, a)) return glide(b, dt, 0, 0);
    b.yaw = dampAng(b.yaw, a, 9, dt);
    if (d < K.near + 0.15) return K.near > 3 && d < K.near * 0.55 && far < LEASH * 0.7 ? glide(b, dt, -msin(a) * K.speed * 0.8, -mcos(a) * K.speed * 0.8) : glide(b, dt, 0, 0);
    gx = e->x, gz = e->z, stop = 0.2;
  } else if (b.calm > 4 && b.hp < b.max) b.hp = std::min(b.max, b.hp + b.max * 0.05 * dt); // 아무도 없으면 돌아가 상처를 메운다
  const Pt m = steer(b, gx, gz, stop, b.r);
  if ((m.x || m.z) && !(e && e->hp > 0)) b.yaw = dampAng(b.yaw, matan2(m.x, m.z), 6, dt);
  glide(b, dt, m.x * K.speed, m.z * K.speed);
  const double h = hypotv(b.x - b.x0, b.z - b.z0);
  if (h > LEASH) b.x = b.x0 + ((b.x - b.x0) / h) * LEASH, b.z = b.z0 + ((b.z - b.z0) / h) * LEASH;
}
/** 노릴 유닛: 가까운 쪽, 방금 때린 쪽을 먼저. 균열에서 멀리 벗어난 유닛은 쫓지 않는다 */
int Sim::scent(const Ent &b) {
  const BeastKind &K = D.beasts[b.kind];
  int best = -1;
  double bs = 1e9;
  for (const Ent &u : units) {
    if (!u.alive || u.inv > 0 || u.hop || hypotv(u.x - b.x0, u.z - b.z0) > D.rift.LEASH + 1.5) continue;
    const double d = dist(b, u);
    const bool hot = age - b.by[u.id] < 4;
    if ((d > K.sight && !hot) || (u.hid && !hot && d > 2.5)) continue;
    const double s = d - (hot ? 2.5 : 0) - (u.id == b.to ? 1 : 0);
    if (s < bs) bs = s, best = u.id;
  }
  return best;
}
/** 몸짓을 시작한다. t 초 뒤에 f, 그다음 공격까지 cd 초. stay 가 있으면 그만큼 더 멈춰 있는다 */
void Sim::windup(Ent &b, const char *name, double t, double cd, function<void()> f, double stay) {
  b.acting = true, b.actT = stay ? stay : t, b.act = stay ? nullptr : f, b.cd = cd;
  if (stay) zones.push_back({t, [&b, f] { if (b.hp > 0) f(); }});
  emit(Ev("bact")("id", b.id)("a", name)("t", t)("x", b.x)("z", b.z)("yaw", b.yaw));
}
/** 몬스터가 때릴 수 있는 것들 */
vector<Ent *> Sim::prey(const function<bool(Ent &)> &test) {
  vector<Ent *> o;
  for (Ent &e : units) if (e.hp > 0 && e.alive && !e.hop && !(e.inv > 0) && test(e)) o.push_back(&e);
  for (Ent *e : minions) if (e->hp > 0 && test(*e)) o.push_back(e);
  return o;
}
vector<Ent *> Sim::around(double x, double z, double r) { return prey([&](Ent &e) { return hypotv(e.x - x, e.z - z) < r + e.r * 0.6 && !walled(Pt{x, z}, e); }); }
vector<Ent *> Sim::ahead2(const Ent &b, double yaw, double r, double arc) {
  return prey([&](Ent &e) { const double d = dist(b, e); return d < r + e.r * 0.6 && (d < b.r + 0.3 || std::fabs(angDiff(yaw, matan2(e.x - b.x, e.z - b.z))) < arc) && !walled(b, e); });
}
void Sim::maul(Ent &b, const vector<Ent *> &list, double d, bool melee, bool big, double stun, double slow, double push) {
  for (Ent *e : list) {
    if (!hurt(*e, d * D.rift.HIT * b.pow * (e->unit ? 1 : 1.6), nullptr, "beast", {.melee = melee, .big = big, .from = &b}) || e->hp <= 0) continue;
    if (stun && e->unit) daze(*e, stun);
    if (slow) slowed(*e, slow, 1.2);
    if (push) { double q = dist(b, *e); if (!q) q = 1; e->vx += ((e->x - b.x) / q) * push, e->vz += ((e->z - b.z) / q) * push; }
  }
}
/** 바닥에 부채꼴을 예고한다 */
void Sim::cone(Ent &b, double yaw, double r, double arc, double t) { hazards.push_back({&b, b.x, b.z, yaw, r, arc, t}), emit(Ev("cone")("x", b.x)("z", b.z)("yaw", yaw)("r", r)("arc", arc)("t", t)); }
/** 바닥에 둥근 자리를 예고한다 */
void Sim::round(Ent &b, double x, double z, double r, double t) { hazards.push_back({&b, x, z, 0, r, 0, t}), emit(Ev("zone")("p", 2)("x", x)("z", z)("r", r)("t", t)); }

// ------------------------------------------------ 보상
void Sim::felled(Ent &b, Ent *by) {
  b.alive = false;
  emit(Ev("bdie")("id", b.id)("i", b.kind)("x", b.x)("z", b.z)("yaw", b.yaw)("by", by ? by->id : -1));
  if (!by && b.lastBy >= 0) by = &units[b.lastBy];
  if (by) {
    const double m = age / 60, n = jround(D.rift.GOLD[0] + D.rift.GOLD[1] * m), xp = D.rift.XP[0] + D.rift.XP[1] * m;
    const int B = D.beasts[b.kind].boon;
    side[by->p].boons[B] = D.rift.BOON, side[by->p].rifts++;
    pay(by->p, n, b.x, b.z, "beast", by);
    for (Ent &u : units) if (u.p == by->p) learn(u, xp * (&u == by ? 2 : age - b.by[u.id] < 15 ? 1.4 : 0.8));
    emit(Ev("boon")("p", by->p)("b", B)("i", b.kind)("id", by->id)("x", b.x)("z", b.z));
  }
  seal(true);
}
/** 균열로 보낼 유닛을 고른다: 몸이 성하고 가까운 셋. 본진이 위태롭거나 상대가 훨씬 많으면 가지 않는다 */
void Sim::scout(int p) {
  const Rift &f = rift;
  Side &s = side[p];
  const vector<int> was = std::move(s.hunt);
  s.hunt.clear();
  if (!f.st || (f.st == 1 && f.t > 8) || (s.guard >= 0 && ent(s.guard)->lane < 0)) return;
  const Pt at{f.x, f.z};
  vector<Ent *> list;
  for (Ent &u : units) if (u.p == p && u.alive && !u.flee && u.hp > u.max * (std::find(was.begin(), was.end(), u.slot) != was.end() ? 0.35 : 0.6) && (!held(u) || bot[p]) && !leader(u) && dist(u, at) < 48) list.push_back(&u);
  size_t foes = 0;
  for (const Ent &u : units) if (u.p != p && u.alive && dist(u, at) < 10 && sees(p, u)) foes++;
  std::stable_sort(list.begin(), list.end(), [&](Ent *a, Ent *b) { return dist(*a, at) - dist(*b, at) - (held(*a) ? 12 : 0) + (held(*b) ? 12 : 0) < 0; });
  if (list.size() > 3) list.resize(3);
  if (list.size() + 1 < foes || list.size() < 2) return;
  for (Ent *u : list) s.hunt.push_back(u->slot);
}

/** 몬스터마다의 공격. 공격을 시작했으면 true */
bool Sim::hunt(Ent &b, Ent &e, double d, double a) {
  Ent *B = &b, *E = &e;
  switch (b.kind) {
    case 0: // 골렘
      if (d > 3) return false;
      b.yaw = a, b.n++;
      if (b.n % 2) { // 두 주먹으로 땅을 내려친다
        const double x = b.x + msin(a) * 2, z = b.z + mcos(a) * 2, stun = b.n % 4 == 1 ? 0.7 : 0;
        round(b, x, z, 3.5, 0.95), windup(b, "slam", 0.95, 2.9, [=, this] { maul(*B, around(x, z, 3.5), 165, false, true, stun, 0.3); });
      } else cone(b, a, 4.3, 1, 0.6), windup(b, "swipe", 0.6, 2.3, [=, this] { maul(*B, ahead2(*B, a, 4.3, 1), 95, true, false, 0, 0, 6); });
      return true;
    case 1: { // 와이번
      const int n = (int)std::count_if(units.begin(), units.end(), [&](const Ent &u) { return u.alive && dist(u, b) < 4; });
      if (b.cd2 <= 0 && n && (n > 1 || rng() < 0.4)) {
        b.cd2 = 7;
        round(b, b.x, b.z, 4.7, 0.8), windup(b, "gust", 0.8, 2.2, [=, this] { maul(*B, around(B->x, B->z, 4.7), 80, false, true, 0, 0.35, 13); });
        return true;
      }
      if (d > 7.2) return false;
      b.yaw = a;
      cone(b, a, 8.6, 0.4, 1);
      // 숨은 0.9초 동안 세 번 태운다. 그동안 고개를 돌리지 못한다
      windup(b, "breath", 1, 3.6, [=, this] { for (int i = 0; i < 3; i++) zones.push_back({0.02 + i * 0.32, [=, this] { if (B->hp > 0) maul(*B, ahead2(*B, a, 8.6, 0.4), 62, false, false, 0, 0.2); }}); }, 1.9);
      return true;
    }
    case 2: { // 주술사
      if (b.cd2 <= 0) { // 가까운 유닛 셋의 발밑에서 가시가 솟는다
        b.cd2 = 8;
        vector<Ent *> l;
        for (Ent &u : units) if (u.alive && !u.hop && u.inv <= 0 && dist(u, b) < 9) l.push_back(&u);
        std::stable_sort(l.begin(), l.end(), [&](Ent *p, Ent *q) { return dist(*p, b) < dist(*q, b); });
        if (l.size() > 3) l.resize(3);
        vector<Pt> at;
        for (Ent *u : l) at.push_back({u->x + u->mx * 0.3, u->z + u->mz * 0.3});
        for (const Pt &q : at) round(b, q.x, q.z, 1.7, 0.95);
        windup(b, "call", 0.95, 1.6, [=, this] { for (const Pt &q : at) emit(Ev("spire")("x", q.x)("z", q.z)), maul(*B, around(q.x, q.z, 1.7), 125, false, true, 0, 0.35); });
        return true;
      }
      if (d > 8.5) return false;
      b.yaw = a, b.n++;
      const vector<double> fan = b.n % 3 == 0 ? vector<double>{-0.26, 0, 0.26} : vector<double>{0};
      windup(b, "bolt", 0.55, 2, [=, this] {
        const double y = matan2(E->x + E->mx * 0.35 - B->x, E->z + E->mz * 0.35 - B->z);
        for (double o : fan) {
          Shot s;
          s.p = 2, s.kind = "void", s.x = B->x + msin(y + o) * 0.7, s.z = B->z + mcos(y + o) * 0.7, s.yaw = y + o, s.sp = 9, s.far = 10, s.w = 0.36, s.on = [=, this](Ent *q, Shot &) { maul(*B, {q}, 88); return true; };
          shoot(std::move(s));
        }
      });
      return true;
    }
    default: { // 사냥개
      if (b.cd2 <= 0 && d > 3 && d < 8) {
        b.cd2 = 5.5, b.yaw = a;
        const double x = e.x + e.mx * 0.45, z = e.z + e.mz * 0.45, h = hypotv(x - b.x, z - b.z), l = h ? h : 1, k = std::max(0.0, l - 0.5) / l;
        const Pt to = g.land(b.x, b.z, b.x + (x - b.x) * k, b.z + (z - b.z) * k);
        round(b, to.x, to.z, 2.3, 0.75);
        windup(b, "leap", 0.42, 1.3, [=, this] { B->hop = std::make_shared<Hop>(Hop{0, 0.33, B->x, B->z, to.x, to.z, [=, this] { maul(*B, around(B->x, B->z, 2.3), 105, true, true, 0, 0.35); }}); });
        return true;
      }
      if (d > 2.3) return false;
      b.yaw = a;
      // 세 번 잇달아 문다. 물 때마다 상대 쪽으로 고개를 돌린다
      static const double T[] = {0.24, 0.52, 0.8};
      for (int i = 0; i < 3; i++)
        zones.push_back({T[i] - 0.23, [=, this] {
          if (B->hp <= 0 || B->stun > 0 || B->hop) return;
          Ent *q = ent(B->to);
          if (!q) q = E;
          B->yaw = matan2(q->x - B->x, q->z - B->z);
          emit(Ev("bact")("id", B->id)("a", "bite")("t", 0.23)("x", B->x)("z", B->z)("yaw", B->yaw)("n", i));
          zones.push_back({0.22, [=, this] { if (B->hp > 0) maul(*B, ahead2(*B, B->yaw, 3, 0.9), 44, true); }});
        }});
      b.acting = true, b.actT = 0.85, b.act = nullptr, b.cd = 1.9;
      return true;
    }
  }
}
