#include "sim.hpp"

static constexpr double INF = 1e9;
static Json pair(double a, double b) { return Json::array({a, b}); }
static bool isInt(const Json &j) { return j.kind == Json::Num && std::isfinite(j.num) && j.num == std::floor(j.num); }
static bool isNum(const Json &j) { return j.kind == Json::Num && std::isfinite(j.num); }
static void ebb(double &v, double dt) { if (v > 0) v = std::max(0.0, v - dt); }

Sim::Sim(Json n, function<double()> r) : rng(std::move(r)), names(std::move(n)) {
  clock = RULE.PREP;
  for (Side &s : side) s.gold = RULE.GOLD;
  waveAt = RULE.WAVE_FIRST, fate.at = RULE.FATE_EVERY, rift.at = D.rift.FIRST;
  const bool flip = rng() < 0.5; // 위아래 길을 뒤집어 매번 다른 자리에서 싸운다. 두 진영이 똑같이 뒤집힌다
  units.reserve(2 * TEAM);
  for (int p = 0; p < 2; p++)
    for (int i = 0; i < TEAM; i++) {
      const Kind &K = D.kinds[i];
      Ent u;
      u.id = p * TEAM + i, u.p = p, u.slot = u.k = i, u.unit = true, u.r = RULE.R, u.lane = K.lane == 1 || !flip ? K.lane : 2 - K.lane, u.hp = u.max = K.hp;
      fresh(u), toHome(u);
      units.push_back(std::move(u));
    }
  for (const TowerSpot &t : D.towers) {
    Ent e;
    e.id = t.id, e.p = t.p, e.x = t.x, e.z = t.z, e.r = t.r, e.lane = t.lane, e.core = t.core, e.twin = t.twin, e.tower = true, e.hp = e.max = t.core ? RULE.CORE_HP : t.twin ? RULE.TWIN_HP : RULE.TOWER_HP;
    towers.push_back(std::move(e));
  }
  for (const PostSpot &q : D.posts) posts.push_back({q.x, q.z, q.r, q.pz});
  relist();
}
/** 한 번 쓰러지면 사라지는 것들. 레벨과 스킬, 구슬은 여기에 없다 */
void Sim::fresh(Ent &u) {
  u.alive = true, u.down = u.vx = u.vz = u.mx = u.mz = u.stun = u.root = u.fz = u.frost = u.frostT = u.frostNo = u.slow = u.slowK = u.sil = u.inv = 0;
  u.atk = u.way = u.face = 0, u.foe = -1, u.foeT = -99, u.wait = 0, u.ammo = RULE.AMMO, u.step = 0, u.rest = 0, u.cast = nullptr, u.dash = nullptr, u.hop = nullptr, u.flurry = nullptr, u.rec = 0;
  u.shield = u.shT = u.emp = u.empT = u.veil = 0;
  u.calm = u.loud = u.rush = u.haste = u.crit = 0, u.heatId = -1, u.heatN = u.pushN = 0, u.shadeT = u.vorT = 2, u.leapT = u.cloneT = 0, u.willed = false, std::fill(u.hush, u.hush + 10, 0.0), u.trail.clear(), u.trailT = u.bully = u.burn = u.titan = 0, u.hid = false, u.lastBy = -1, u.lastT = -99;
  u.gate = 0, u.gateTo = u.duty = -1, u.think = rng() * 0.3, u.want.reset(), u.flee = false, u.wob = rng() * 9, u.navT = u.skT = 0;
}
void Sim::toHome(Ent &u) {
  const double d = u.p ? 1 : -1;
  u.x = d * (D.SPRING_X - 0.6 - (u.slot == 2 ? 1.4 : u.slot % 2 ? 0.6 : 0)), u.z = (u.slot - 2) * 1.7, u.yaw = (-d * PI) / 2;
}
void Sim::emit(Ev &&e, int only) {
  for (auto &[k, v] : e.j.obj) if ((k == "x" || k == "z" || k == "yaw") && v.kind == Json::Num) v.num = r2(v.num);
  events.push_back({std::move(e.j), only});
}
Ent *Sim::ent(int id) {
  if (id < 0) return nullptr;
  if (id < 10) return &units[id];
  if (id < 30) return &towers[id - 10];
  for (Ent *b : id < 100 ? beasts : minions) if (b->id == id) return b;
  return nullptr;
}
/** 앞라인(+)과 뒷라인(-) 가운데 어디에 설지: 유닛의 성격에 낀 구슬의 성격을 더한다 */
double Sim::stance(const Ent &u) const {
  double s = D.kinds[u.k].stance;
  for (const OrbIn &o : u.o) s += D.orbs[o.t].stance * 0.75;
  return clampd(s, -1, 1.2);
}

// ------------------------------------------------ 준비와 조작
void Sim::arrange(int p, const Json &m) {
  if (phase != "prep") return;
  const Json &s = m["sel"];
  if (isInt(s) && s.num >= 0 && s.num < TEAM) side[p].sel = (int)s.num;
  if (m.has("ready")) ready[p] = (bool)m["ready"];
}
void Sim::control(int p, const vector<Json> &acts) { for (const Json &a : acts) if (a && queue[p].size() < 16) queue[p].push_back(a); }
void Sim::step(double dt) {
  if (fate.show > 0 && phase == "fight") return reveal(dt);
  time += dt;
  if (phase == "prep") {
    clock -= dt;
    if ((ready[0] && ready[1]) || clock <= 0) phase = "count", clock = RULE.COUNT, emit(Ev("count"));
  } else if (phase == "count") {
    queue[0].clear(), queue[1].clear();
    if ((clock -= dt) <= 0) phase = "fight", clock = 0, emit(Ev("fight"));
  } else if (phase == "fight") fight(dt);
  else if (phase == "over") {
    for (Ent &u : units) if (u.alive) move(u, dt, 0, 0);
    if ((clock -= dt) <= 0) phase = "end", emit(Ev("end")("win", win));
  }
}
void Sim::fight(double dt) {
  age += dt, clock = age;
  spin(dt), swap(dt), waves(dt), rifts(dt);
  // 어느 쪽도 먼저 움직이는 이득을 보지 않게, 걸음마다 순서를 뒤집는다
  odd = !odd;
  const auto fighting = [&] { return phase == "fight"; };
  for (int i = 0; i < 2; i++) {
    const int p = odd ? 1 - i : i;
    const vector<Json> acts = std::move(queue[p]);
    queue[p].clear();
    Side &s = side[p];
    for (double &t : s.spell) ebb(t, dt);
    ebb(s.rally, dt);
    // 다른 동작 중에 누른 스킬은 잠깐 기억했다가 쓴다
    if (s.buf && (s.buf->t -= dt) <= 0) s.buf.reset();
    if (s.buf && cast(unit(p, s.sel), s.buf->k, {s.buf->x, s.buf->z})) s.buf.reset();
    for (const Json &a : acts) act(p, a);
  }
  if (age > RULE.INCOME_AT) for (Side &s : side) s.gold += RULE.INCOME * dt, s.earned += RULE.INCOME * dt;
  relist();
  for (Ent &u : units) u.hid = u.alive && lurks(u);
  claim(dt), plan(dt);
  const int n = (int)units.size();
  for (int i = 0; i < n; i++) tick(units[odd ? n - 1 - i : i], dt);
  for (int i = 0; i < n; i++) if (Ent &u = units[odd ? n - 1 - i : i]; u.alive && fighting()) drive(u, dt);
  // 뒤집어 도는 걸음에는 그사이에 생긴 분신을 돌지 않는다 (웹 게임과 같은 차례)
  if (odd) { const vector<Ent *> l(minions.rbegin(), minions.rend()); for (Ent *m : l) if (m->hp > 0 && fighting()) march(*m, dt); }
  else for (size_t i = 0; i < minions.size(); i++) if (Ent *m = minions[i]; m->hp > 0 && fighting()) march(*m, dt);
  { vector<Ent *> l = beasts; if (odd) std::reverse(l.begin(), l.end()); for (Ent *b : l) if (b->hp > 0 && fighting()) prowl(*b, dt); }
  const int m = (int)towers.size();
  for (int i = 0; i < m; i++) if (Ent &t = towers[odd ? m - 1 - i : i]; t.alive && fighting()) guard(t, dt);
  fly(dt);
  vector<Zone> due;
  std::swap(due, zones); // 터지면서 새로 놓는 것이 함께 지워지지 않게 먼저 비운다
  for (Zone &z : due) if ((z.t -= dt) > 0) zones.push_back(std::move(z)); else if (fighting()) z.f();
  std::erase_if(hazards, [&](Hazard &h) { return !((h.t -= dt) > 0 && h.b->hp > 0); });
  std::erase_if(minions, [](Ent *m) { return m->hp <= 0; });
  std::erase_if(beasts, [](Ent *b) { return b->hp <= 0; });
  settle();
  if (age >= RULE.TIME && fighting()) {
    double sum[2];
    for (int p = 0; p < 2; p++) {
      double s = 0;
      for (const Ent &t : towers) if (t.p == p) s += t.alive ? t.hp / t.max + 0.5 : 0;
      sum[p] = s + side[p].kills * 0.001;
    }
    finish(sum[0] >= sum[1] ? 0 : 1, "time");
  }
}
/** 이번 걸음에서 서로 때릴 수 있는 것들의 목록 */
void Sim::relist() {
  live[0] = {}, live[1] = {};
  for (Ent &e : units) if (e.alive && e.hp > 0) live[e.p].v->push_back(&e);
  for (Ent *e : minions) if (e->hp > 0) live[e->p].v->push_back(e);
  for (Ent &e : towers) if (e.alive && e.hp > 0) live[e.p].v->push_back(&e);
  for (Ent *b : beasts) if (b->hp > 0) live[0].v->push_back(b), live[1].v->push_back(b); // 몬스터는 두 진영 모두의 적이다
  solid = D.obstacles;
  for (const Ent &t : towers) if (t.alive) solid.push_back({t.x, t.z, t.r, ""});
}
List Sim::foes(int p) {
  if (p < 2) return live[1 - p];
  List l;
  *l.v = prey([](Ent &) { return true; });
  return l;
}
/** 때릴 수 있는지: 바깥 타워가 다 서 있으면 본진의 타워들은 끄떡없고, 쌍둥이가 하나라도 서 있으면 본진 타워는 끄떡없다 */
bool Sim::open(const Ent &e) const {
  if (!e.tower || e.lane >= 0) return true;
  bool gap = false, twins = false;
  for (const Ent &t : towers) if (t.p == e.p) gap |= t.lane >= 0 && !t.alive, twins |= t.twin && t.alive;
  return gap && !(e.core && twins);
}

// ------------------------------------------------ 자라기
/** 최대 체력을 다시 셈한다. 늘어난 만큼 체력도 찬다 */
void Sim::refit(Ent &u) {
  const double was = u.max;
  u.max = jround(D.kinds[u.k].hp * (1 + 0.06 * (u.lv - 1)) * (u.titan > 0 ? 1.3 : 1));
  if (u.alive) u.hp = u.max > was ? u.hp + u.max - was : std::max(1.0, (u.hp * u.max) / was);
}
/** 쓰러뜨린 유닛이 경험치를 온전히 받는다. 도운 유닛은 일부, 곁에만 있던 유닛은 조금 */
void Sim::reap(int p, double x, double z, double xp, Ent *by, const vector<Ent *> &helpers) {
  for (Ent &u : units) {
    if (u.p != p) continue;
    if (&u == by) learn(u, xp);
    else if (std::find(helpers.begin(), helpers.end(), &u) != helpers.end()) learn(u, xp * RULE.XP_HELP);
    else if (u.alive && hypotv(u.x - x, u.z - z) < RULE.XP_R) learn(u, xp * RULE.XP_NEAR);
  }
}
void Sim::learn(Ent &u, double xp) {
  if (u.lv >= RULE.MAX) return;
  u.xp += xp;
  while (u.lv < RULE.MAX && u.xp >= xpNeed(u.lv)) {
    u.xp -= xpNeed(u.lv), u.lv++;
    string up;
    for (int k = 0; k < 2; k++) if (skillAt(k, u.lv) > u.sk[k]) up += SKILL_KEYS[k], u.sk[k] = skillAt(k, u.lv);
    refit(u);
    emit(Ev("level")("id", u.id)("l", u.lv)("x", u.x)("z", u.z)("up", up));
  }
  if (u.lv >= RULE.MAX) u.xp = 0;
}

// ------------------------------------------------ 영혼의 이동
void Sim::swap(double dt) {
  for (int p = 0; p < 2; p++) {
    Side &s = side[p];
    Ent &cur = unit(p, s.sel);
    ebb(s.fly, dt), ebb(s.soulT, dt);
    if (cur.alive) { s.lost = 0; continue; }
    if ((s.lost += dt) <= RULE.LOST) continue;
    Ent *near = nullptr;
    for (Ent &u : units) if (u.p == p && u.alive && (!near || dist(u, cur) < dist(*near, cur))) near = &u;
    if (near) soul(p, near->slot, "down");
  }
}
void Sim::soul(int p, int slot, const char *why) {
  Side &s = side[p];
  if (s.sel == slot) return;
  Ent &a = unit(p, s.sel), &b = unit(p, slot);
  s.sel = slot, s.fly = RULE.FLY, s.lost = 0, s.buf.reset(), s.fire = false, s.ease = 0;
  a.think = 0, a.rest = 0, b.flee = false, b.navT = 0;
  emit(Ev("soul")("from", a.slot)("to", slot)("x", a.x)("z", a.z)("why", why), p);
}

// ------------------------------------------------ 가운데 섬의 공용 원판
static vector<int> shuffledBag(int n, const function<double()> &rng) {
  vector<std::pair<double, int>> a;
  for (int i = 0; i < n; i++) a.emplace_back(rng(), i);
  std::stable_sort(a.begin(), a.end(), [](auto &x, auto &y) { return x.first < y.first; });
  vector<int> o;
  for (auto &q : a) o.push_back(q.second);
  return o;
}
void Sim::spin(double dt) {
  FateState &f = fate;
  if (f.spin <= 0 && age >= f.at - RULE.FATE_SPIN) {
    if (f.bag.empty()) f.bag = shuffledBag((int)D.fates.size(), rng); // 일곱 칸이 고루 나온다
    f.k = f.bag.back(), f.bag.pop_back(), f.spin = RULE.FATE_SPIN;
    emit(Ev("spin")("i", f.k)("t", RULE.FATE_SPIN));
  } else if (f.spin > 0 && (f.spin -= dt) <= 0) {
    f.spin = 0, f.at += RULE.FATE_EVERY, f.show = RULE.FATE_SHOW;
    emit(Ev("card")("i", f.k));
  }
  ebb(dark, dt), ebb(over, dt), ebb(wardT, dt), ebb(mixT, dt);
  if (wardT <= 0) for (Ent &t : towers) t.shield = 0;
  if (mixT <= 0) unmix();
}
/** 멈춘 칸의 구슬이 카드로 나와 있는 동안: 시간이 멈춘다. 걷는 쪽을 바꾼 것만 기억한다 */
void Sim::reveal(double dt) {
  for (int p = 0; p < 2; p++) {
    const vector<Json> acts = std::move(queue[p]);
    queue[p].clear();
    for (const Json &a : acts) if (a["t"].str == "dir") act(p, a);
  }
  if ((fate.show -= dt) <= 0) fate.show = 0, befall(fate.k);
}
void Sim::befall(int i) {
  const Fate &F = D.fates[i];
  double sum[2]{};
  for (const Ent &t : towers) if (t.alive) sum[t.p] += t.hp;
  Ev e("fate");
  e.j.set("i", i);
  if (F.id == "eclipse") dark = F.t;
  else if (F.id == "over") over = F.t;
  else if (F.id == "rich") rich = true;
  else if (F.id == "force") {
    for (int p = 0; p < 2; p++) {
      vector<int> l;
      for (const Ent &u : units) if (u.p == p && u.alive && u.slot != side[p].sel) l.push_back(u.slot);
      if (!l.empty()) soul(p, l[(size_t)std::floor(rng() * (double)l.size())], "force");
    }
  } else if (F.id == "ward") {
    const int p = std::fabs(sum[0] - sum[1]) < 1 ? 2 : sum[0] < sum[1] ? 0 : 1;
    wardT = F.t, e.j.set("p", p);
    for (Ent &t : towers) if (t.alive && (p == 2 || t.p == p)) t.shield = RULE.WARD;
  } else if (F.id == "titan") {
    Json ids = Json::array();
    for (int p = 0; p < 2; p++) {
      Ent &u = unit(p, side[p].sel);
      if (!u.alive || u.titan > 0) continue;
      u.titan = F.t, u.r = RULE.R * 1.2, refit(u), ids.arr.push_back(u.id);
    }
    e.j.set("ids", ids);
  } else if (F.id == "scramble") {
    mixT = F.t;
    Json a = mix(0), b = mix(1);
    e.j.set("mx", Json::array({a, b}));
  }
  emit(std::move(e));
}
/** 조종하지 않는 유닛 넷이 구슬을 돌려 끼운다. 아무도 제 구슬을 그대로 갖지 않는다. [받은 유닛, 원래 주인] 의 목록을 돌려준다 */
Json Sim::mix(int p) {
  unmix(p);
  vector<Ent *> team;
  for (Ent &u : units) if (u.p == p && u.slot != side[p].sel) team.push_back(&u);
  vector<Ent *> from = team;
  const auto stuck = [&] { for (size_t i = 0; i < team.size(); i++) if (from[i] == team[i]) return true; return false; };
  do for (int i = (int)from.size() - 1; i > 0; i--) std::swap(from[i], from[(size_t)std::floor(rng() * (i + 1))]); while (stuck());
  for (Ent *u : team) u->home = u->o, u->mixed = true;
  Json out = Json::array();
  for (size_t i = 0; i < team.size(); i++) team[i]->o = from[i]->home, team[i]->from = from[i]->id, rearm(*team[i]), out.arr.push_back(pair(team[i]->id, from[i]->id));
  return out;
}
/** 뒤바뀐 구슬이 원래 주인에게 돌아간다 */
void Sim::unmix(int p) {
  Json mx = Json::array();
  for (Ent &u : units) if (u.mixed && (p < 0 || u.p == p)) mx.arr.push_back(pair(u.from, u.id)), u.o = std::move(u.home), u.home.clear(), u.mixed = false, u.from = -1, rearm(u);
  if (mx.size()) emit(Ev("unmix")("mx", mx));
}

// ------------------------------------------------ 미니언
void Sim::waves(double) {
  if (age >= waveAt) {
    waveAt += RULE.WAVE_EVERY, wave++;
    const bool big = wave % 3 == 0 || wave > 24;
    const vector<int> list = big ? vector<int>{0, 0, 0, 2, 1, 1, 1} : vector<int>{0, 0, 0, 1, 1, 1};
    for (size_t i = 0; i < list.size(); i++) for (int p = 0; p < 2; p++) for (int lane = 0; lane < 3; lane++) spawn.push_back({age + (double)i * 0.7, p, lane, list[i], rich});
    emit(Ev("wave")("n", wave)("big", big)("rich", rich ? 1 : 0));
    rich = false;
  }
  if (spawn.empty()) return;
  std::erase_if(spawn, [&](const Recruit &s) {
    if (s.at > age) return false;
    if (minions.size() < (size_t)RULE.MINIONS) recruit(s.p, s.lane, s.type, s.rich);
    return true;
  });
}
void Sim::recruit(int p, int lane, int type, bool gold) {
  const MinionKind &K = D.minions[type];
  const double d = p ? 1 : -1, n = wave - 1, late = std::max(0.0, n - 26), g = 1 + 0.032 * n + 0.0012 * (late * late);
  // 상대의 바깥 타워가 무너진 길에서는 더 힘차게 민다
  double free = 1;
  for (const Ent &t : towers) if (t.p != p && t.lane == lane) { free = t.alive ? 1 : 1.25; break; }
  const Way w = laneAt(p, lane, 0);
  Ent &m = pool.emplace_back();
  m.id = mid++, m.p = p, m.lane = lane, m.type = type, m.r = K.r, m.rich = gold, m.hp = m.max = jround(K.hp * g * free), m.dmg = K.dmg * (1 + 0.03 * n) * free, m.yaw = (-d * PI) / 2, m.cd = 0.3;
  m.x = w.x + d * rng() * 0.6;
  m.z = w.z + rng() * 0.8 - 0.4;
  m.side = rng() * 2 - 1;
  m.think = rng() * 0.25;
  minions.push_back(&m);
}
/** 이 길을 어디까지 밀고 가는지: 그 길의 바깥 타워 앞, 무너졌으면 본진 타워 앞 */
double Sim::reachOf(int p, int lane) {
  for (const Ent &t : towers) if (t.p != p && t.lane == lane) return t.alive ? laneOf(p, lane, t.x, t.z).x : D.lanes[lane].len;
  return D.lanes[lane].len;
}
/** 미니언이 향할 자리: 정해진 길의 조금 앞. 여럿이 나란히 걷도록 저마다 조금씩 비켜 선다 */
Pt Sim::path(const Ent &m) {
  const Pt q = laneOf(m.p, m.lane, m.x, m.z);
  const double s = q.x, end = reachOf(m.p, m.lane);
  const Way w = laneAt(m.p, m.lane, s > end + 1 ? std::max(end, s - 2.4) : std::min(end, s + 2.4));
  const double gx = w.x - w.dz * m.side * 0.7, gz = w.z + w.dx * m.side * 0.7;
  return q.z > 1.5 && !g.clear(m.x, m.z, gx, gz) ? g.next(m.x, m.z, w.x, w.z) : Pt{gx, gz};
}
/** 미니언 하나의 걸음: 가까운 적을 때리고, 없으면 제 길을 따라간다 */
void Sim::march(Ent &m, double dt) {
  const MinionKind &K = D.minions[m.type];
  const bool clone = m.type == 3;
  chill(m, dt);
  if (m.fades && (m.life -= dt) <= 0) { m.hp = 0, emit(Ev("fade")("id", m.id)("x", m.x)("z", m.z)("p", m.p)); return; }
  if (m.cd > 0) m.cd -= dt;
  if (m.atk > 0) m.atk -= dt;
  if (m.stun > 0) return glide(m, dt, 0, 0);
  if ((m.think -= dt) <= 0) {
    m.think = 0.22 + rng() * 0.1;
    Ent *best = nullptr;
    double bs = INF;
    const double sight = clone ? 7 : 5.4;
    for (Ent *q : foes(m.p)) {
      Ent &e = *q;
      if (e.beast && !clone) continue; // 미니언은 몬스터를 거들떠보지 않는다
      const double d = dist(m, e) - e.r;
      if (K.reach > 3 && d < 6 && walled(m, e)) continue; // 엄폐물 너머로는 쏘지 않는다
      if (!(d < 1.6 || K.reach > 3 || m.reach > 3) && !g.clear(m.x, m.z, e.x, e.z) && !e.tower) continue; // 곧장 갈 수 없는 적은 넘보지 않는다
      if (d > sight || e.hp <= 0 || !open(e) || (e.unit && (e.inv > 0 || d > (clone ? 7 : 3.9) || !sees(m.p, e) || (!clone && laneOf(m.p, m.lane, e.x, e.z).z > 5)))) continue; // 길에서 멀리 벗어난 유닛은 쫓지 않는다
      const double s = d + (e.unit ? (clone || e.bully > 0 ? -2 : 2.2) : e.tower ? 1.2 : 0) - (e.id == m.to ? 0.7 : 0);
      if (s < bs) bs = s, best = &e;
    }
    m.to = best ? best->id : -1;
  }
  Ent *e = ent(m.to);
  Pt go;
  if (e && e->hp > 0 && e->alive) {
    const double d = dist(m, *e) - e->r - m.r, a = matan2(e->x - m.x, e->z - m.z), reach = m.reach ? m.reach : K.reach;
    if (d <= reach) {
      m.yaw = dampAng(m.yaw, a, 14, dt);
      if (m.cd <= 0) {
        m.cd = K.every * (0.95 + rng() * 0.1), m.atk = 0.3;
        const double dmg = m.dmg * (e->tower ? 0.7 : 1);
        if (reach > 3) { Shot s; s.p = m.p, s.by = m.owner, s.kind = clone ? "star" : "fire", s.x = m.x, s.z = m.z, s.yaw = a, s.sp = 10, s.dmg = dmg, s.to = e->id, s.src = m.id; shoot(std::move(s)); }
        else hurt(*e, dmg, m.owner >= 0 ? &units[m.owner] : nullptr, "minion", {.from = &m});
      }
      return glide(m, dt, 0, 0);
    }
    go = {e->x, e->z};
  } else {
    if (clone) return glide(m, dt, 0, 0);
    if (!(m.look > 0)) { m.look = 0.2 + rng() * 0.1; const Pt w = path(m); m.wayX = w.x, m.wayZ = w.z; }
    m.look -= dt;
    go = {m.wayX, m.wayZ};
  }
  const Pt s = steer(m, go.x, go.z, 0.2, m.r);
  if (s.x || s.z) m.yaw = dampAng(m.yaw, matan2(s.x, s.z), 8, dt);
  glide(m, dt, s.x * K.speed, s.z * K.speed);
}
/** 얼음과 느려짐의 시간 */
void Sim::chill(Ent &u, double dt) {
  ebb(u.stun, dt), ebb(u.root, dt), ebb(u.fz, dt), ebb(u.slow, dt), ebb(u.frostT, dt), ebb(u.frostNo, dt);
  if (u.slow <= 0) u.slowK = 0;
  if (u.frostT <= 0) u.frost = 0;
}
void Sim::glide(Ent &m, double dt, double vx, double vz) {
  const double k = m.root > 0 ? 0 : 1 - m.slowK;
  m.mx = damp(m.mx, vx * k, 12, dt), m.mz = damp(m.mz, vz * k, 12, dt);
  m.x += (m.mx + m.vx) * dt, m.z += (m.mz + m.vz) * dt;
  const double f = mexp(-7 * dt);
  m.vx *= f, m.vz *= f;
  collide(m);
}

// ------------------------------------------------ 타워
void Sim::guard(Ent &t, double dt) {
  if (t.cd > 0) t.cd -= dt;
  const auto inR = [&](const Ent *e) { return e && e->hp > 0 && e->alive && !(e->unit && (e->inv > 0 || e->hid)) && dist(t, *e) < RULE.TOWER_R + e->r; };
  Ent *cur = ent(t.to);
  if (!inR(cur)) cur = nullptr, t.to = -1, t.ramp = 0;
  // 내 유닛을 때린 적 유닛이 사거리 안에 있으면 그쪽부터
  if (!cur || !cur->unit) {
    Ent *bully = nullptr;
    for (Ent &u : units) if (u.p != t.p && u.alive && u.bully > 0 && inR(&u)) { bully = &u; break; }
    if (bully) cur = bully, t.ramp = 0;
    else if (!cur) {
      double bs = INF;
      for (Ent *e : foes(t.p)) {
        if (e->tower || e->beast || !inR(e)) continue;
        const double s = dist(t, *e) + (e->unit ? 20 : 0);
        if (s < bs) bs = s, cur = e;
      }
    }
    if (cur && cur->id != t.to) { t.to = cur->id, t.ramp = 0; if (cur->unit) emit(Ev("aim")("id", t.id)("to", cur->id)); }
  }
  if (!cur || t.cd > 0) return;
  t.cd = RULE.TOWER_EVERY;
  // 미니언은 몇 번 맞으면 쓰러질지가 정해져 있고, 유닛은 맞을수록 더 아프다
  static const double SHARE[] = {0.45, 0.72, 0.15, 0.5};
  const double dmg = cur->unit ? (RULE.TOWER_DMG + (RULE.TOWER_GROW * std::min(age, 1500.0)) / 60) * (t.core ? 1.2 : 1) * (1 + 0.35 * std::min(4, t.ramp)) : cur->max * SHARE[cur->type];
  t.ramp++;
  Shot s;
  s.p = t.p, s.kind = "tower", s.x = t.x, s.z = t.z, s.sp = 15, s.dmg = dmg, s.to = cur->id, s.src = t.id;
  shoot(std::move(s));
  emit(Ev("tshot")("id", t.id));
}

// ------------------------------------------------ 유닛의 시간
void Sim::tick(Ent &u, double dt) {
  const double fast = over > 0 ? 2 : 1; // 과부하: 기다리는 시간이 절반
  for (double &c : u.cds) ebb(c, dt * fast);
  if (!u.alive) {
    if ((u.down -= dt) > 0) return;
    const double x = u.x, z = u.z;
    fresh(u), u.hp = u.max, u.inv = 1, toHome(u);
    emit(Ev("rise")("id", u.id)("x", u.x)("z", u.z)("x0", x)("z0", z));
    return;
  }
  for (double *v : {&u.inv, &u.rest, &u.loud, &u.think, &u.face, &u.sil, &u.rush, &u.haste, &u.crit, &u.bully, &u.veil, &u.wait}) ebb(*v, dt);
  for (double *v : {&u.shadeT, &u.vorT, &u.leapT, &u.cloneT}) ebb(*v, dt * fast);
  if (u.empT > 0 && (u.empT -= dt) <= 0) u.emp = 0;
  if (u.titan > 0 && (u.titan -= dt) <= 0) shrink(u);
  chill(u, dt);
  // 스킬로 얻은 보호막은 시간이 다하면 사라진다
  if (u.shT > 0 && (u.shT -= dt) <= 0) u.shield = 0, u.shT = 0;
  u.calm += dt * fast;
  u.hp = std::min(u.max, u.hp + u.max * boon(u.p, 2) * dt); // 균열의 강화: 체력 회복
  if (atHome(u)) u.hp = std::min(u.max, u.hp + u.max * RULE.HOME * dt);
  else if (u.calm > RULE.REGEN_WAIT) u.hp = std::min(u.max, u.hp + u.max * RULE.REGEN * dt);
  // 상대의 집에 발을 들이면 샘의 빛에 탄다
  if (atHome(u, 1 - u.p) && (u.burn -= dt) <= 0) {
    u.burn = 0.5;
    emit(Ev("burn")("id", u.id)("p", 1 - u.p)("x", u.x)("z", u.z)), hurt(u, u.max * RULE.BURN, nullptr, "tower");
    if (!u.alive) return;
  }
  // 귀환
  if (u.rec > 0) {
    if (u.stun > 0) unrecall(u);
    else if ((u.rec += dt) >= RULE.RECALL) {
      const double x = u.x, z = u.z;
      u.rec = 0, u.navT = 0, toHome(u);
      emit(Ev("back")("id", u.id)("x", u.x)("z", u.z)("x0", r2(x))("z0", r2(z)));
    }
  }
  through(u, dt);
  if (const Val &w = val(u, WARD); w && u.calm > 5 && u.shT <= 0 && u.shield < u.max * w.k * 0.98) u.shield = u.max * w.k, emit(Ev("ward")("id", u.id));
  // 유령 질주의 잔상
  if (const Val &q = val(u, GHOST); q || !u.trail.empty()) {
    if (q && (u.trailT -= dt) <= 0 && hypotv(u.mx, u.mz) > 2) u.trailT = 0.16, u.trail.push_back({u.x, u.z, 1.3});
    std::erase_if(u.trail, [&](Trail &t) { return (t.t -= dt) <= 0; });
    if (q) for (Ent *e : foes(u.p)) if (!e->tower && std::any_of(u.trail.begin(), u.trail.end(), [&](const Trail &t) { return hypotv(e->x - t.x, e->z - t.z) < 0.85; })) slowed(*e, q.k, 0.5);
  }
  // 중력 와류
  if (const Val &v = val(u, VORTEX); v && u.vorT <= 0 && u.veil <= 0) {
    vector<Ent *> near;
    bool any = false;
    for (Ent *e : foes(u.p)) if (!e->tower && dist(*e, u) < 4.6) near.push_back(e), any |= e->unit;
    if (any || near.size() > 1) {
      u.vorT = v.cd;
      for (Ent *e : near) {
        const double d = dist(*e, u), q = std::max(0.0, d - 1.3) * 4.4, l = d ? d : 1;
        e->vx += ((u.x - e->x) / l) * q, e->vz += ((u.z - e->z) / l) * q;
        if (e->unit) slowed(*e, 0.3, 0.6), unrecall(*e);
      }
      emit(Ev("pull")("id", u.id)("x", u.x)("z", u.z));
    }
  }
}
void Sim::slowed(Ent &e, double k, double t) { if (e.beast) k *= 0.5; if (k >= e.slowK) e.slowK = k, e.slow = std::max(e.slow, t); }
/** 기절: 하던 일을 모두 멈춘다 */
void Sim::daze(Ent &e, double t) {
  if (e.beast) t *= 0.35; // 몬스터는 쉽게 기절하지 않는다
  e.stun = std::max(e.stun, t);
  if (e.unit) e.atk = 0, e.cast = nullptr, e.dash = nullptr, unrecall(e), emit(Ev("daze")("id", e.id)("x", e.x)("z", e.z)("t", r2(t)));
}
/** 보호막을 두른다 */
void Sim::cover(Ent &u, double h, double t) { u.shield = std::max(u.shT > 0 ? u.shield : 0, h * (1 + 0.05 * (u.lv - 1))), u.shT = std::max(u.shT, t), emit(Ev("cover")("id", u.id)); }
bool Sim::recall(Ent &u) {
  if (u.rec > 0 || !u.alive || u.stun > 0 || u.cast || u.dash || u.hop || u.flurry || atHome(u)) return false;
  u.rec = 0.001, u.atk = 0;
  emit(Ev("recall")("id", u.id)("x", u.x)("z", u.z));
  return true;
}
void Sim::unrecall(Ent &u) { if (u.rec > 0) u.rec = 0, emit(Ev("unrecall")("id", u.id)); }
/** 상대에게 보이지 않는지: 은신 중이거나, 달풀 속이거나, 암전 때 타워의 빛 바깥에 있을 때. 곁에 상대가 있거나 공격하면 드러난다 */
bool Sim::lurks(const Ent &u) {
  if (u.loud > 0) return false;
  const bool bush = std::any_of(D.bushes.begin(), D.bushes.end(), [&](const Round &b) { return hypotv(u.x - b.x, u.z - b.z) < b.r; });
  if (u.veil <= 0 && !bush) {
    if (!(dark > 0)) return false;
    for (const Ent &t : towers) if (t.alive && dist(t, u) < RULE.TOWER_R) return false;
    for (const Post &q : posts) if (q.own >= 0 && hypotv(q.x - u.x, q.z - u.z) < RULE.TOWER_R) return false;
  }
  const double r = u.veil > 0 ? 1.4 : bush ? RULE.SEEN : RULE.SEEN_DARK;
  for (Ent *e : live[1 - u.p]) if (!e->tower && !e->beast && dist(*e, u) < r) return false;
  return true;
}
/** p 의 화면에 (x, z) 가 들어오는지. 화면은 영혼이 깃든 유닛을 따라다니고, 다른 아군이나 지도의 다른 곳을 들여다보는 동안에는 그곳에 가 있다 */
bool Sim::sight(int p, double x, double z) {
  if (watched(p, x, z)) return true;
  const Side &s = side[p];
  const auto holds = [&](double cx, double cz) { cz = clampd(cz, 4 - D.hd, D.hd - 4); return std::fabs(x - clampd(cx, 6 - D.hw, D.hw - 6)) <= RULE.SIGHT[0] && z >= cz - RULE.SIGHT[1] && z <= cz + RULE.SIGHT[2]; };
  Ent *eyes[TEAM];
  int n = 0;
  if (!s.look) eyes[n++] = &unit(p, s.sel);
  else for (Ent &u : units) if (u.p == p && u.alive && (s.look->i < 0 || u.slot == s.look->i)) eyes[n++] = &u;
  if (s.look && s.look->i < 0 && !holds(s.look->x, s.look->z)) return false;
  if (!std::any_of(eyes, eyes + n, [&](Ent *u) { return holds(u->x, u->z); })) return false;
  if (dark <= 0) return true;
  for (int i = 0; i < n; i++) if (hypotv(x - eyes[i]->x, z - eyes[i]->z) < RULE.SEEN_DARK) return true;
  for (const Ent &t : towers) if (t.alive && hypotv(x - t.x, z - t.z) < RULE.TOWER_R) return true;
  return false;
}
/** 집합: 영혼의 부름을 받은 유닛이면 모일 곳에 선 유닛을 돌려준다 */
Ent *Sim::leader(const Ent &u) {
  const Side &s = side[u.p];
  Ent *q = s.rally > 0 && s.sel != u.slot ? &unit(u.p, s.sel) : nullptr;
  return q && q->alive ? q : nullptr;
}
/** 막힌 곳에서 밀어낸다. 부딪혔으면 true */
bool Sim::collide(double &x, double &z, double R0) {
  bool hit = false;
  for (const Round &o : solid) {
    const double dx = x - o.x, dz = z - o.z, d = hypotv(dx, dz), m = o.r + R0;
    if (d < m) {
      const double k = d > 1e-4 ? m / d : 0;
      if (k) x = o.x + dx * k, z = o.z + dz * k; else x += m;
      hit = true;
    }
  }
  for (const Wall &o : D.walls) {
    const double dx = x - o.x, dz = z - o.z, px = o.hw + R0 - std::fabs(dx), pz = o.hd + R0 - std::fabs(dz);
    if (px > 0 && pz > 0) {
      if (px < pz) x = o.x + (dx < 0 ? -1 : 1) * (o.hw + R0); else z = o.z + (dz < 0 ? -1 : 1) * (o.hd + R0);
      hit = true;
    }
  }
  if (g.keep(x, z)) hit = true; // 광장과 다리의 가장자리
  return hit;
}
double Sim::speed(const Ent &u) {
  const Val *r = u.rush > 0 ? &val(u, RUSH) : nullptr;
  return D.kinds[u.k].speed * (1 + boon(u.p, 3)) * (1 + 0.004 * (u.lv - 1)) * (1 - u.slowK) * (r && *r ? 1 + r->s : 1) * (u.haste > 0 ? 1.25 : 1) * (lv(u, GHOST) ? 1.08 : 1) * (rushing(u) ? 1.6 : 1);
}
/** (mx, mz) 쪽으로 움직인다. 밀려나는 힘과 도약을 더한다 */
void Sim::move(Ent &u, double dt, double mx, double mz) {
  if (u.hop) {
    const auto h = u.hop;
    h->t += dt;
    const double t = clampd(h->t / h->T);
    u.x = ::mix(h->x0, h->x1, t), u.z = ::mix(h->z0, h->z1, t), u.mx = u.mz = u.vx = u.vz = 0;
    if (t >= 1) u.hop = nullptr, emit(Ev("thud")("id", u.id)("x", u.x)("z", u.z));
    return;
  }
  const double l = hypotv(mx, mz);
  if (l > 1) mx /= l, mz /= l;
  if (u.stun > 0 || u.root > 0) mx = mz = 0;
  const double k = speed(u);
  u.mx = damp(u.mx, mx * k, 45, dt), u.mz = damp(u.mz, mz * k, 45, dt);
  u.x += (u.mx + u.vx) * dt, u.z += (u.mz + u.vz) * dt;
  collide(u);
  const double f = mexp(-7 * dt);
  u.vx *= f, u.vz *= f;
}
/** 겹친 것끼리 밀어낸다. 유령 질주는 뚫고 지나간다 */
void Sim::settle() {
  vector<Ent *> a;
  for (Ent &u : units) if (u.alive && !u.dash && !u.hop && !lv(u, GHOST)) a.push_back(&u);
  a.insert(a.end(), minions.begin(), minions.end());
  for (Ent *b : beasts) if (!b->hop) a.push_back(b);
  const auto heft = [](const Ent &e) { return e.unit ? 1 : e.beast ? 9 : 0.45; };
  for (size_t i = 0; i < a.size(); i++)
    for (size_t j = i + 1; j < a.size(); j++) {
      Ent &u = *a[i], &v = *a[j];
      const double dx = v.x - u.x, m = (u.r + v.r) * 0.95;
      if (dx > m || dx < -m) continue;
      const double dz = v.z - u.z, d = hypotv(dx, dz);
      if (d >= m) continue;
      if (d < 1e-4) { u.x += 0.02; continue; }
      const double wu = heft(u), wv = heft(v), k = ((m - d) / d) * 0.5, ku = (k * wv) / (wu + wv), kv = (k * wu) / (wu + wv);
      u.x -= dx * ku, u.z -= dz * ku, v.x += dx * kv, v.z += dz * kv;
    }
  for (Ent *u : a) collide(*u);
}

// ------------------------------------------------ 조작을 따라 움직이기
void Sim::drive(Ent &u, double dt) {
  if (u.stun > 0 && u.atk > 0) hold(u);
  if (u.ammo < RULE.AMMO) u.ammo = std::min(RULE.AMMO, u.ammo + (dt * pace(u)) / D.kinds[u.k].load);
  if (u.hop) return move(u, dt, 0, 0);
  if (u.dash) return dashing(u, dt);
  if (u.flurry) return flurrying(u, dt);
  if (u.cast) {
    u.yaw = dampAng(u.yaw, u.cast->yaw, 20, dt);
    if ((u.cast->t -= dt) <= 0) fire(u);
    return move(u, dt, 0, 0);
  }
  if (u.atk > 0 && (u.atk -= dt) <= 0) u.atk = 0, strike(u);
  if (held(u) && !bot[u.p]) obey(u, dt);
  else Brain::drive(*this, u, dt);
}
/** 사람의 조작을 따른다: 누르는 쪽으로 걸으면서, 클릭 한 번에 한 발씩 겨눈 쪽으로 때린다. 적이 없어도 나간다 */
void Sim::obey(Ent &u, double dt) {
  Side &s = side[u.p];
  const double mx = s.dir[0], mz = s.dir[1];
  const bool go = mx || mz;
  if (go && u.rec > 0) unrecall(u);
  if (s.ease > 0 && (s.ease -= dt) <= 0) s.fire = false;
  if (s.fire && attack(u, s.aim, false)) s.fire = false, s.ease = 0;
  if (u.cast || u.dash) return move(u, dt, 0, 0);
  if (s.fire) u.way = s.aim;
  if (u.stun <= 0) {
    if (s.fire || u.atk > 0 || u.face > 0) u.yaw = dampAng(u.yaw, u.way, 26, dt);
    else if (go && u.root <= 0) u.yaw = dampAng(u.yaw, matan2(mx, mz), 18, dt);
  }
  move(u, dt, mx, mz);
}
/** (gx, gz) 로 가는 길에서 지금 향할 방향. 길 찾기는 가끔만 한다 */
Pt Sim::head(Ent &u, double gx, double gz, double dt, double stop) {
  if (!(u.navT > 0) || hypotv(gx - u.ngx, gz - u.ngz) > 1.2) Brain::route(*this, u, gx, gz);
  u.navT -= dt;
  return u.via ? steer(u, u.nx, u.nz, 0.1, RULE.R) : steer(u, gx, gz, stop, RULE.R);
}

// ------------------------------------------------ 기본 공격
/** 공격이 닿는 거리 (상대의 가장자리까지) */
double Sim::range(const Ent &u) const {
  const Kind &K = D.kinds[u.k];
  const Val &s = val(u, SNIPER);
  return K.range ? K.range * (1 + (s ? s.k : 0)) : s ? 3.6 * (1 + s.k) : K.reach;
}
double Sim::pace(const Ent &u) {
  const Val *r = u.rush > 0 ? &val(u, RUSH) : nullptr, &s = val(u, SIEGE);
  double k = 1 + D.kinds[u.k].haste * (u.lv - 1) + (r && *r ? r->a : 0);
  if (lv(u, SNIPER)) k *= 0.85;
  if (s) for (const Ent &t : towers) if (t.alive && t.p != u.p && dist(t, u) < range(u) + 4) { if (covered(t)) k *= 1 + s.a; break; }
  return k;
}
/** 이 타워 곁에 때리는 쪽의 미니언이 있는지. 없으면 타워는 피해를 덜 받는다 */
bool Sim::covered(const Ent &t) const { return std::any_of(minions.begin(), minions.end(), [&](Ent *m) { return m->p != t.p && m->type != 3 && dist(*m, t) < RULE.TOWER_R + 0.6; }); }
/** way 쪽으로 공격을 시작한다. 겨눌 적이 없어도 된다 */
bool Sim::attack(Ent &u, double way, bool isAuto) {
  if (u.ammo < 1 || u.atk > 0 || u.wait > 0 || u.stun > 0 || u.dash || u.hop || u.cast || !u.alive) return false;
  const Kind &K = D.kinds[u.k];
  const double n = pace(u);
  unrecall(u);
  // 그림자 밟기: 가장 약해진 적의 등 뒤로
  if (const Val &sh = val(u, SHADE); sh && u.shadeT <= 0 && u.root <= 0) {
    Ent *e = nullptr;
    for (Ent &q : units) if (q.p != u.p && q.alive && q.inv <= 0 && !q.hop && dist(q, u) < 7 && sees(u.p, q) && !(peril(u, q.x, q.z) && q.hp > power(u) * 2.4) && (!e || q.hp / q.max < e->hp / e->max)) e = &q;
    if (e) u.shadeT = sh.cd, blink(u, e->x - msin(e->yaw) * 1.15, e->z - mcos(e->yaw) * 1.15, "shade"), u.crit = 1.2, way = matan2(e->x - u.x, e->z - u.z);
  }
  const int c = u.step = (u.step + 1) % (int)K.acts.size();
  u.yaw = u.way = way, u.atk = K.hit / n, u.wait = K.gap / std::sqrt(n), u.face = u.atk + 0.22, u.ammo--;
  u.loud = 0.9, u.veil = 0, u.pushN++;
  if (isAuto) u.wait += (0.03 + rng() * 0.22) / skill[u.p];
  emit(Ev("slash")("id", u.id)("x", u.x)("z", u.z)("yaw", u.yaw)("c", c)("t", r2(u.atk))("far", ranged(u) ? 1 : 0));
  return true;
}
/** 휘두른 칼이 지나가거나 투사체가 손을 떠나는 순간 */
void Sim::strike(Ent &u) {
  const Kind &K = D.kinds[u.k];
  const double way = u.way;
  const Val push = val(u, PUSH), sn = val(u, SNIPER);
  if (push && u.pushN >= push.n) {
    const auto near = sector(u, way, 3.9, 0.95);
    if (!near.empty()) {
      u.pushN = 0;
      for (Ent *q : near) { q->vx += msin(way) * 17, q->vz += mcos(way) * 17, q->atk = 0; if (q->unit) unrecall(*q); hurt(*q, push.d * grow(u), &u, "push"); }
      emit(Ev("push")("id", u.id)("x", u.x)("z", u.z)("yaw", way));
    }
  }
  const double dmg = power(u);
  if (!ranged(u)) return sweep(u, way, dmg);
  // 곧게 날아가 처음 닿은 적에게 맞는다. 옆으로 비키면 빗나간다
  Shot s;
  s.p = u.p, s.by = u.id, s.kind = K.range ? K.shot.c_str() : "wave", s.x = u.x + msin(way) * 0.5, s.z = u.z + mcos(way) * 0.5, s.yaw = way, s.sp = (K.fly ? K.fly : 15) * (sn ? 1.4 : 1), s.w = K.wide ? K.wide : 0.55, s.far = range(u) - 0.2, s.dmg = dmg * (K.range ? 1 : 0.85), s.main = true;
  shoot(std::move(s));
}
/** 칼이 앞을 휩쓴다: 가장 잘 겨눈 적은 온전히, 함께 닿은 적은 조금 다친다 */
void Sim::sweep(Ent &u, double way, double dmg) {
  const double R0 = range(u) + 0.2;
  vector<std::pair<double, Ent *>> list;
  bool shut = false;
  for (Ent *q : foes(u.p)) {
    Ent &e = *q;
    const double d = dist(u, e);
    if (e.hp <= 0 || d - e.r > R0 || (e.unit && (e.inv > 0 || e.hop))) continue;
    const double a = std::max(0.0, std::fabs(angDiff(way, matan2(e.x - u.x, e.z - u.z))) - masin(std::min(1.0, e.r / (d ? d : 0.01))));
    if ((a > RULE.ARC && d > 0.7) || walled(u, e)) continue;
    if (!open(e)) shut = true; else list.emplace_back(a * 1.6 + (d - e.r) * 0.35 - (e.unit ? 0.6 : e.tower ? 0.3 : 0), &e);
  }
  if (list.empty()) { if (shut) shutOut(u); return; }
  std::stable_sort(list.begin(), list.end(), [](auto &a, auto &b) { return a.first < b.first; });
  land(u, *list[0].second, dmg, {.melee = true});
  for (size_t i = 1; i < list.size(); i++) if (!list[i].second->tower) hurt(*list[i].second, dmg * RULE.CLEAVE, &u, "atk", {.melee = true});
}
/** 아직 열리지 않은 본진 타워를 쳤다 */
void Sim::shutOut(Ent &u) {
  Side &s = side[u.p];
  if (bot[u.p] || !held(u) || s.told > age) return;
  const bool gap = std::any_of(towers.begin(), towers.end(), [&](const Ent &t) { return t.p != u.p && t.lane >= 0 && !t.alive; });
  s.told = age + 5, emit(Ev("no")("why", gap ? "쌍둥이 타워를 모두 부숴야 본진 타워를 칠 수 있습니다" : "바깥 타워를 하나 부숴야 본진의 타워를 칠 수 있습니다"), u.p);
}
/** 기본 공격이 맞았을 때: 낀 구슬들이 차례로 힘을 낸다 */
void Sim::land(Ent &u, Ent &e, double dmg, Blow o) {
  double d = dmg;
  const Kind &K = D.kinds[u.k];
  const Val ga = val(u, GIANT), s = val(u, SIEGE);
  const double gr = grow(u);
  if (u.emp > 0) d += u.emp * (e.tower ? 0.5 : 1), u.emp = 0, o.big = true;
  if (ga) d += e.tower ? ga.t * gr : std::min(e.hp * ga.k, e.unit ? INF : 900);
  if (s && e.tower) d *= 1 + s.k;
  if (K.back && e.unit && std::fabs(angDiff(e.yaw, matan2(e.x - u.x, e.z - u.z))) < 1.1) d *= K.back;
  const bool crit = u.crit > 0;
  if (crit) d *= 1.6, u.crit = 0;
  const double hx = e.x, hz = e.z;
  u.foe = e.id, u.foeT = age;
  if (!hurt(e, d, &u, "atk", {.melee = o.melee, .crit = crit, .big = o.big || crit})) return;
  if (const Val ch = val(u, CHAIN)) {
    vector<Ent *> hit{&e};
    Json pts = Json::array({pair(r1(hx), r1(hz))});
    Pt at{hx, hz};
    for (int i = 0; i < 3; i++) {
      Ent *best = other(u.p, at, 3.6, hit);
      if (!best) break;
      hit.push_back(best), pts.arr.push_back(pair(r1(best->x), r1(best->z))), at = {best->x, best->z};
    }
    if (hit.size() > 1) {
      emit(Ev("zap")("id", u.id)("pts", pts));
      for (size_t i = 1; i < hit.size(); i++) hurt(*hit[i], dmg * ch.k, &u, "zap");
    }
  }
  if (const Val bo = val(u, BOUNCE)) skip(u, e, dmg * bo.k, 2, bo.k);
  if (const Val ht = val(u, HEAT)) {
    if (u.heatId == e.id) u.heatN++; else u.heatId = e.id, u.heatN = 1;
    if (u.heatN >= 3) {
      u.heatN = 0;
      emit(Ev("heat")("id", u.id)("x", hx)("z", hz));
      for (Ent *q : foes(u.p)) if (dist(*q, Pt{hx, hz}) < 2.4 + q->r && open(*q) && !walled(Pt{hx, hz}, *q)) hurt(*q, ht.d * gr, &u, "heat");
    }
  }
  if (e.hp <= 0 || e.tower) return;
  if (const Val fr = val(u, FROST)) {
    slowed(e, fr.k, 1.5);
    if (e.frostNo <= 0) {
      e.frost = std::min(3.0, e.frost + 1), e.frostT = 3;
      if (e.frost >= 3) e.frost = 0, e.frostNo = fr.t + 5, e.fz = fr.t, daze(e, fr.t), emit(Ev("freeze")("id", e.id)("x", e.x)("z", e.z));
    }
  }
  if (const Val hu = val(u, HUSH); hu && e.unit && !(u.hush[e.id] > age)) {
    u.hush[e.id] = age + hu.cd / (over > 0 ? 2 : 1);
    if (!e.o.empty()) e.sil = 3, emit(Ev("hush")("id", e.id)("x", e.x)("z", e.z));
  }
}
/** 목록에 없는 가장 가까운 적. 엄폐물 너머로는 튀지 않는다 */
Ent *Sim::other(int p, Pt at, double r, const vector<Ent *> &but) {
  Ent *best = nullptr;
  double bd = r;
  for (Ent *q : foes(p)) if (std::find(but.begin(), but.end(), q) == but.end() && q->hp > 0 && open(*q) && !(q->unit && (q->hop || q->inv > 0 || !sees(p, *q))) && dist(*q, at) - q->r < bd && !walled(at, *q)) bd = dist(*q, at) - q->r, best = q;
  return best;
}
/** 도탄: 맞은 적에게서 가장 가까운 다른 적으로 튄다 */
void Sim::skip(Ent &u, Ent &from, double dmg, int n, double k) {
  Ent *e = n > 0 ? other(u.p, {from.x, from.z}, 5, {&from}) : nullptr;
  if (!e) return;
  emit(Ev("ping")("x", from.x)("z", from.z)("p", u.p));
  Shot s;
  s.p = u.p, s.by = u.id, s.kind = "mini", s.x = from.x, s.z = from.z, s.sp = 15 + 4 * (2 - n), s.dmg = dmg, s.to = e->id, s.skip = n - 1, s.k = k;
  shoot(std::move(s));
}

// ------------------------------------------------ 스킬
/** 스킬을 쓴다. 썼으면 true, 지금 쓸 수 없으면 false */
bool Sim::cast(Ent &u, int k, At at) {
  const Skill &Q = D.skills[u.k][k];
  const int l = u.sk[k];
  if (!u.alive || l < 1 || u.cds[k] > 0 || u.stun > 0 || u.hop || u.dash || u.cast || u.flurry || (Q.move && u.root > 0)) return false;
  double x = std::isfinite(at.x) ? at.x : u.x, z = std::isfinite(at.z) ? at.z : u.z;
  double dx = x - u.x, dz = z - u.z, d = hypotv(dx, dz);
  if (d < 0.05) dx = msin(u.yaw), dz = mcos(u.yaw), d = 1;
  if (Q.type == SPOT && d > Q.range) x = u.x + (dx / d) * Q.range, z = u.z + (dz / d) * Q.range;
  const double yaw = matan2(dx, dz);
  const bool turn = Q.type != SELF;
  unrecall(u);
  if (u.atk > 0) hold(u);
  u.cds[k] = Q.cd[l - 1], u.calm = 0;
  u.veil = 0, u.loud = std::max(u.loud, 0.8);
  u.cast = std::make_shared<Cast>(Cast{k, l, x, z, turn ? yaw : u.yaw, Q.cast});
  if (turn) u.yaw = yaw;
  emit(Ev("cast")("id", u.id)("s", SKILL_KEYS[k])("x", u.x)("z", u.z)("yaw", u.cast->yaw)("tx", r2(x))("tz", r2(z))("t", Q.cast));
  if (!Q.cast) fire(u);
  return true;
}
/** 힘을 모으기를 마쳤다 */
void Sim::fire(Ent &u) {
  const Cast c = *u.cast;
  u.cast = nullptr;
  emit(Ev("fire")("id", u.id)("s", SKILL_KEYS[c.k])("x", u.x)("z", u.z)("yaw", c.yaw)("tx", r2(c.x))("tz", r2(c.z)));
  go(u, c, skillVal(u.k, c.k, c.l, power(u)));
}
/** 앞쪽 부채꼴 안의 적 (타워는 뺀다) */
vector<Ent *> Sim::sector(const Ent &u, double yaw, double r, double arc) {
  vector<Ent *> o;
  for (Ent *e : foes(u.p)) { const double d = dist(u, *e); if (!e->tower && e->hp > 0 && d < r + e->r && (d < 0.8 || std::fabs(angDiff(yaw, matan2(e->x - u.x, e->z - u.z))) < arc) && !(e->unit && (e->hop || e->inv > 0)) && !walled(u, *e)) o.push_back(e); }
  return o;
}
/** 곧은 줄 위의 적 */
vector<Ent *> Sim::strip(const Ent &u, double yaw, double far, double w) {
  const double sx = msin(yaw), cz = mcos(yaw);
  vector<Ent *> o;
  for (Ent *e : foes(u.p)) { const double dx = e->x - u.x, dz = e->z - u.z, a = dx * sx + dz * cz; if (!e->tower && e->hp > 0 && a > -0.3 && a < far + e->r && std::fabs(dx * cz - dz * sx) < w + e->r && !(e->unit && (e->hop || e->inv > 0)) && !walled(u, *e)) o.push_back(e); }
  return o;
}
/** 둥근 자리의 적 모두에게 */
void Sim::blast(Ent &u, double x, double z, double r, double dmg, Burst o) {
  for (Ent *q : foes(u.p)) {
    Ent &e = *q;
    if (e.tower || q == o.but || e.hp <= 0 || hypotv(e.x - x, e.z - z) > r + e.r || walled(Pt{x, z}, e) || !hurt(e, dmg, &u, "skill", {.big = o.big})) continue;
    if (e.hp <= 0) continue;
    if (o.stun) daze(e, o.stun);
    if (o.root) { e.root = std::max(e.root, o.root); if (e.unit) unrecall(e); emit(Ev("root")("id", e.id)("x", e.x)("z", e.z)("t", o.root)); }
    if (o.slow) slowed(e, o.slow, o.slowT);
  }
}
/** t 초 뒤에 일어날 일을 바닥에 예고한다 */
void Sim::zone(Ent &u, double x, double z, double r, double t, function<void()> f) {
  zones.push_back({t, std::move(f)});
  emit(Ev("zone")("p", u.p)("x", x)("z", z)("r", r)("t", t));
}
/** 곧게 날아가는 스킬. on 이 true 를 돌려주면 거기서 멈춘다 */
void Sim::fling(Ent &u, double yaw, Shot s) { s.p = u.p, s.by = u.id, s.x = u.x + msin(yaw) * 0.6, s.z = u.z + mcos(yaw) * 0.6, s.yaw = yaw, shoot(std::move(s)); }
/** 돌진: w 안에 든 적마다 on 을 부른다 */
void Sim::lunge(Ent &u, double yaw, double far, double sp, double w, function<bool(Ent *)> on) { u.dash = std::make_shared<Dash>(Dash{msin(yaw), mcos(yaw), far, sp, w, std::move(on), {}, {}}), u.yaw = yaw, u.mx = u.mz = u.vx = u.vz = 0; }
void Sim::dashing(Ent &u, double dt) {
  const auto q = u.dash;
  const double s = std::min(q->left, q->sp * dt);
  u.x += q->dx * s, u.z += q->dz * s, q->left -= s;
  const bool wall = collide(u);
  if (q->on) for (Ent *e : foes(u.p)) {
    if (e->tower || std::find(q->hit.begin(), q->hit.end(), e) != q->hit.end() || e->hp <= 0 || dist(u, *e) > q->w + e->r + 0.15 || walled(u, *e) || (e->unit && (e->inv > 0 || e->hop))) continue;
    q->hit.push_back(e);
    if (q->on(e)) q->left = 0, q->miss = nullptr;
  }
  if (q->left <= 0.001 || (wall && s > 0.05 && !g.on(u.x + q->dx * 0.8, u.z + q->dz * 0.8))) { u.dash = nullptr, u.navT = 0; if (q->miss) q->miss(); }
}
/** 순간이동. 엄폐물을 넘고, 늘 땅 위에 내린다 */
void Sim::blink(Ent &u, double x, double z, const char *kind) {
  const double x0 = r2(u.x), z0 = r2(u.z);
  collide(x, z, RULE.R);
  if (g.bad(x, z)) { const Pt q = g.free(x, z); x = q.x, z = q.z; }
  u.x = x, u.z = z, u.vx = u.vz = u.mx = u.mz = 0, u.navT = 0;
  collide(u);
  emit(Ev(kind)("id", u.id)("x0", x0)("z0", z0)("x", u.x)("z", u.z));
}
/** 천 개의 잔광: 적의 곁을 오가며 벤다 */
void Sim::flurrying(Ent &u, double dt) {
  const auto f = u.flurry;
  Ent *e = ent(f->id);
  u.inv = std::max(u.inv, 0.15);
  if ((f->t -= dt) > 0) return move(u, dt, 0, 0);
  if (!e || !e->alive || e->hp <= 0 || f->n <= 0 || dist(u, *e) > 11) { u.flurry = nullptr; return move(u, dt, 0, 0); }
  const double a = f->n * 2.51 + u.wob, x = e->x + msin(a) * 1.35, z = e->z + mcos(a) * 1.35;
  f->t = 0.2, f->n--;
  blink(u, x, z, "cut");
  u.yaw = matan2(e->x - u.x, e->z - u.z);
  hurt(*e, f->d, &u, "skill", {.big = true});
  Ent *q = other(u.p, {e->x, e->z}, 2.6, {e});
  if (q && !q->tower) hurt(*q, f->d * 0.6, &u, "skill");
}

// ------------------------------------------------ 투사체
/** to 가 있으면 끝까지 따라가고, 없으면 곧게 날아간다. 엄폐물에 닿으면 거기서 막힌다. 높은 데서 쏘는 타워의 빛만 넘어간다 */
void Sim::shoot(Shot s) {
  if (s.by >= 0 && s.to < 0) {
    const Ent &u = units[s.by];
    const double t = wallAt(u.x, u.z, s.x, s.z);
    if (t < 2) s.x = ::mix(u.x, s.x, t), s.z = ::mix(u.z, s.z, t); // 벽에 붙어서 쏘면 벽 앞에서 막힌다
  }
  s.id = sid++;
  shots.push_back(std::make_shared<Shot>(std::move(s)));
  if (sid > 60000) sid = 1;
}
void Sim::fly(double dt) {
  vector<std::shared_ptr<Shot>> keep;
  const auto chip = [&](const char *k, const Shot &s) { emit(Ev(k)("x", s.x)("z", s.z)("p", s.p)); };
  for (size_t i = 0; i < shots.size(); i++) { // 도는 동안 새로 튄 것도 이어서 돈다
    const auto hold = shots[i];
    Shot &s = *hold;
    Ent *u = s.by >= 0 ? &units[s.by] : nullptr;
    const double k = s.sp * dt;
    bool on = true;
    if (s.to >= 0) {
      Ent *e = ent(s.to);
      if (!e || e->hp <= 0 || !e->alive) on = false;
      else {
        const double d = dist(*e, Pt{s.x, s.z});
        s.yaw = matan2(e->x - s.x, e->z - s.z);
        if (d - e->r * 0.6 <= k + 0.15) {
          on = false, s.x = e->x, s.z = e->z;
          if (s.skip >= 0) hurt(*e, s.dmg, u, "atk"), skip(*u, *e, s.dmg * s.k, s.skip, s.k);
          else hurt(*e, s.dmg, u, !std::strcmp(s.kind, "tower") ? "tower" : "minion", {.from = ent(s.src)});
        } else {
          const double nx = s.x + msin(s.yaw) * k, nz = s.z + mcos(s.yaw) * k;
          if (std::strcmp(s.kind, "tower") && wallAt(s.x, s.z, nx, nz) < 2) on = false, chip("chip", s);
          s.x = nx, s.z = nz;
        }
      }
    } else {
      if (s.home) s.yaw = matan2(u->x - s.x, u->z - s.z);
      const double nx = s.x + msin(s.yaw) * k, nz = s.z + mcos(s.yaw) * k, stop = wallAt(s.x, s.z, nx, nz), f = std::min(1.0, stop);
      s.x = ::mix(s.x, nx, f), s.z = ::mix(s.z, nz, f), s.gone += k;
      for (Ent *q : foes(s.p)) {
        const Pt at{s.x, s.z};
        if (s.main) { // 기본 공격은 타워에도 맞는다
          if (q->hp <= 0 || !q->alive || (q->unit && (q->hop || q->inv > 0)) || dist(*q, at) > q->r + s.w || walled(at, *q)) continue;
          on = false;
          if (open(*q)) land(*u, *q, s.dmg); else shutOut(*u);
          chip(!std::strcmp(s.kind, "orb") ? "puff" : "chip", s);
          break;
        }
        if (q->tower || q->hp <= 0 || std::find(s.hit.begin(), s.hit.end(), q->id) != s.hit.end() || (s.unit && !q->unit && !q->beast) || (q->unit && (q->hop || q->inv > 0)) || dist(*q, at) > q->r + s.w || walled(at, *q)) continue;
        s.hit.push_back(q->id);
        if (s.on(q, s)) { on = false; break; }
      }
      if (on && stop < 2) { // 엄폐물에 부딪혔다
        if (s.back && !s.home) s.home = true, s.hit.clear(), s.gone = 0;
        else { on = false; if (s.miss) s.miss(); }
        chip("chip", s);
      } else if (on && s.home) { if (!u->alive || dist(*u, Pt{s.x, s.z}) < 0.7 || s.gone > 30) on = false; }
      else if (on && s.gone > s.far) {
        if (s.back) s.home = true, s.hit.clear(), s.gone = 0;
        else { on = false; if (s.miss) s.miss(); chip("chip", s); }
      }
    }
    if (on) keep.push_back(hold);
  }
  shots = std::move(keep);
}

// ------------------------------------------------ 피해
/** by = 때린 유닛(미니언과 타워면 없음). 실제로 닿았으면 true */
bool Sim::hurt(Ent &e, double amount, Ent *by, std::string_view kind, Blow o) {
  if (phase != "fight" || e.hp <= 0 || !e.alive) return false;
  double d = by ? amount * might[by->p] * (1 + boon(by->p, 1)) : amount, stop = 0;
  if (e.beast && by) e.calm = 0, e.lastBy = by->id, e.by[by->id] = age;
  if (e.tower) {
    if (!open(e)) return false;
    if (!covered(e)) d *= RULE.BARE;
    d *= 1 + RULE.WANE * std::max(0.0, age - RULE.LATE) / 60; // 밤이 깊을수록 타워가 약해진다
    d *= RULE.FIRM + (1 - RULE.FIRM) * clampd(age / RULE.EARLY); // 처음 5분은 타워가 단단하다
    if (e.shield > 0) stop = std::min(e.shield, d), e.shield -= stop, d -= stop;
  }
  if (e.unit) {
    if (e.inv > 0 || e.hop) return false;
    if (kind == "minion" && !by) d *= RULE.NIP; // 미니언의 칼은 유닛에게는 가볍다
    d *= 1 - boon(e.p, 0);
    if (const Val th = val(e, THORN)) {
      d *= 1 - th.k;
      Ent *src = by && o.melee ? by : o.from && o.from->beast ? (o.melee ? o.from : nullptr) : o.from && o.from->small() && kind == "minion" && dist(*o.from, e) < 2.5 ? o.from : nullptr;
      if (src && kind != "thorn") hurt(*src, amount * th.r, &e, "thorn");
    }
    if (e.shield > 0) {
      stop = std::min(e.shield, d), e.shield -= stop, d -= stop;
      if (e.shield <= 0.5) e.shield = 0, e.shT = 0, emit(Ev("crack")("id", e.id)("x", e.x)("z", e.z));
    }
    e.calm = 0, unrecall(e);
    if (by || kind == "tower" || kind == "beast") { e.loud = std::max(e.loud, 0.5); if (by) e.veil = std::min(e.veil, 0.6); }
    if (by) by->bully = 2, e.lastBy = by->id, e.lastT = age, e.by[by->id] = age;
  }
  const double was = e.hp;
  d = std::max(d, 0.0);
  double left = e.hp - d;
  if (e.unit && left <= 0 && !e.willed) if (const Val wi = val(e, WILL)) left = 1, e.willed = true, e.inv = wi.t, emit(Ev("will")("id", e.id)("x", e.x)("z", e.z)("t", wi.t));
  e.hp = std::max(0.0, left);
  const double did = was - e.hp;
  if (by && by->alive) {
    if (kind != "thorn") if (const Val dr = val(*by, DRAIN); dr && did > 0) by->hp = std::min(by->max, by->hp + did * dr.k * (e.tower ? 0.5 : 1));
    by->calm = 0;
  }
  if (e.unit || by) emit(Ev("hit")("id", e.id)("by", by ? by->id : -1)("d", jround(did))("stop", jround(stop))("x", e.x)("z", e.z)("kind", string(kind))("big", o.big ? 1 : 0)("crit", o.crit ? 1 : 0));
  if (e.hp <= 0) slain(e, by, kind);
  else if (e.unit) wounded(e, was);
  return true;
}
/** 다쳤을 때 깨어나는 구슬들 */
void Sim::wounded(Ent &e, double was) {
  const Val lp = val(e, LEAP), cl = val(e, CLONE);
  if (cl && e.cloneT <= 0 && was > e.max * 0.5 && e.hp <= e.max * 0.5) {
    e.cloneT = 20;
    const double a = e.yaw + 1.6;
    Ent &m = pool.emplace_back();
    m.id = mid++, m.p = e.p, m.lane = 1, m.type = 3, m.k = e.k, m.owner = e.id, m.r = 0.42, m.x = e.x + msin(a) * 0.9, m.z = e.z + mcos(a) * 0.9, m.yaw = e.yaw, m.hp = m.max = jround(e.max * 0.3), m.dmg = power(e) * cl.k, m.reach = D.kinds[e.k].range ? 6 : 1.3, m.fades = true, m.life = 5, m.cd = 0.2;
    minions.push_back(&m);
    emit(Ev("clone")("id", e.id)("x", e.x)("z", e.z));
  }
  if (lp && e.leapT <= 0 && e.hp <= e.max * 0.35 && e.fz <= 0) {
    Ent *t = nullptr;
    for (Ent &q : towers) if (q.alive && q.p == e.p && (!t || dist(q, e) < dist(*t, e))) t = &q;
    if (!t) return;
    const double d = dist(*t, e), k = std::min(1.0, 8.5 / (d ? d : 1)) * (d < 3 ? 0 : 1);
    if (d < 3) return;
    const Pt to = g.land(e.x, e.z, e.x + (t->x - e.x) * k, e.z + (t->z - e.z) * k);
    e.leapT = lp.cd, e.hop = std::make_shared<Hop>(Hop{0, 0.42, e.x, e.z, to.x, to.z, {}}), e.atk = 0, e.stun = 0, e.cast = nullptr, e.dash = nullptr, e.flurry = nullptr;
    emit(Ev("hop")("id", e.id)("x", e.x)("z", e.z)("x1", r1(to.x))("z1", r1(to.z)));
  }
}
/** 쓰러졌다 */
void Sim::slain(Ent &e, Ent *by, std::string_view kind) {
  const bool rushes = by && val(*by, RUSH);
  if (e.unit) {
    const double T = RULE.DOWN + RULE.DOWN_LV * e.lv + (RULE.DOWN_LATE * std::max(0.0, age - 600)) / 60;
    if (e.titan > 0) shrink(e);
    if (!by && age - e.lastT < 12 && e.lastBy >= 0) by = &units[e.lastBy]; // 타워로 쓰러져도 마지막으로 때린 유닛의 몫
    const int foe = 1 - e.p;
    vector<Ent *> helpers;
    for (Ent &q : units) if (q.p == foe && &q != by && age - e.by[q.id] < 10) helpers.push_back(&q);
    e.alive = false, e.down = T, e.hp = 0, e.atk = 0, e.cast = nullptr, e.dash = nullptr, e.hop = nullptr, e.flurry = nullptr, e.rec = 0, e.trail.clear(), std::fill(e.by, e.by + 10, -99.0);
    side[foe].kills++, e.kda[1]++;
    for (Ent *q : helpers) q->kda[2]++;
    if (by) {
      const double n = RULE.KILL + 4 * e.lv + RULE.STREAK * std::min(5, std::max(0, e.streak - 1));
      by->kda[0]++, by->streak++, pay(by->p, n, e.x, e.z, "kill", by);
    }
    e.streak = 0;
    reap(foe, e.x, e.z, 55 + 18 * e.lv, by, helpers);
    emit(Ev("die")("id", e.id)("by", by ? by->id : -1)("x", e.x)("z", e.z)("yaw", e.yaw)("void", kind == "beast" && !by ? 1 : 0));
    relist();
  } else if (e.beast) felled(e, by);
  else if (e.tower) {
    e.alive = false;
    relist();
    emit(Ev("fall")("id", e.id)("p", e.p)("core", e.core ? 1 : 0)("twin", e.twin ? 1 : 0)("lane", e.lane)("x", e.x)("z", e.z));
    if (e.core) return finish(1 - e.p, "core");
    pay(1 - e.p, RULE.TOWER_GOLD, e.x, e.z, "tower", by);
    for (Ent &u : units) if (u.p != e.p) learn(u, &u == by ? 220 : 90);
  } else {
    const MinionKind &K = D.minions[e.type];
    if (by && K.gold) {
      const Val h = val(*by, GOLD);
      by->cs++;
      if (side[by->p].sel == by->slot) side[by->p].last++;
      pay(by->p, jround(K.gold * (1 + (h ? h.k : 0)) * (e.rich ? 2 : 1)), e.x, e.z, h || e.rich ? "rich" : "minion", by);
    }
    if (K.xp) reap(1 - e.p, e.x, e.z, K.xp, by);
    emit(Ev("mdie")("id", e.id)("p", e.p)("type", e.type)("x", e.x)("z", e.z)("by", by ? by->id : -1));
  }
  if (rushes && !e.tower) by->rush = 3, emit(Ev("rush")("id", by->id));
}
/** 금화는 한편의 지갑에 들어간다. by = 벌어 온 유닛 */
void Sim::pay(int p, double n, double x, double z, const char *why, Ent *by) {
  side[p].gold += n, side[p].earned += n;
  if (by) by->earned += n;
  emit(Ev("gold")("id", by ? by->id : -1)("n", n)("x", x)("z", z)("why", why), p);
}
void Sim::finish(int w, const char *why) {
  if (phase != "fight") return;
  phase = "over", clock = !std::strcmp(why, "core") ? RULE.FINALE : RULE.OVER, win = w; // 본대 타워가 무너지는 장면을 다 보여 준 뒤에 결과로 넘어간다
  Json stat = Json::array();
  for (int p = 0; p < 2; p++) {
    const Side &s = side[p];
    Json q = Json::object();
    q.set("kills", s.kills), q.set("last", s.last), q.set("gold", jround(s.earned)), q.set("drawn", s.drawn);
    q.set("tow", (int)std::count_if(towers.begin(), towers.end(), [&](const Ent &t) { return t.p != p && !t.alive; }));
    stat.arr.push_back(q);
  }
  emit(Ev("over")("win", w)("why", why)("stat", stat));
}

// ------------------------------------------------ 조작과 상점
void Sim::act(int p, const Json &a) {
  Side &s = side[p];
  Ent &u = unit(p, s.sel);
  const auto no = [&](const string &why) { emit(Ev("no")("why", why), p); };
  const bool here = s.fly <= 0 && u.alive;
  std::optional<At> at;
  if (isNum(a["x"]) && isNum(a["z"])) at = At{clampd(a["x"].num, -D.hw, D.hw), clampd(a["z"].num, -D.hd, D.hd)};
  const string &t = a["t"].str;
  const Json &ai = a["i"], &an = a["n"], &ab = a["b"];
  const bool slotOk = isInt(ai) && ai.num >= 0 && ai.num < TEAM;
  if (t == "dir") { // 걷는 쪽. 다른 말이 올 때까지 이어진다
    const double x = isNum(a["mx"]) ? a["mx"].num : 0, z = isNum(a["mz"]) ? a["mz"].num : 0, l = hypotv(x, z);
    s.dir[0] = l > 0.01 ? x / std::max(1.0, l) : 0, s.dir[1] = l > 0.01 ? z / std::max(1.0, l) : 0;
    return;
  }
  if (t == "aim") { // 클릭 한 번: 이쪽으로 한 발. 앞 공격이 끝나지 않았거나 탄이 막 차는 중이면 잠깐 기억했다가 쏜다
    if (isNum(a["a"])) s.aim = std::fmod(a["a"].num, TAU), s.fire = true, s.ease = 0.4;
    return;
  }
  if (t == "cast") {
    const string &key = a["k"].str;
    const int k = key == "q" ? 0 : key == "r" ? 1 : -1;
    if (!here || k < 0) return;
    const At q = at ? *at : At{u.x, u.z};
    if (u.sk[k] < 1) return no("궁극기는 " + std::to_string(D.ult[0]) + "레벨에 열립니다");
    if (u.cds[k] > 0.35) return no("아직 쓸 수 없습니다");
    if (!cast(u, k, q)) s.buf = Buffered{k, q.x, q.z, 0.45};
    return;
  }
  if (t == "spell") {
    if (!here || !isInt(ai) || ai.num < 0 || ai.num >= (double)D.spells.size()) return;
    const int i = (int)ai.num;
    if (s.spell[i] > 0) return no("아직 쓸 수 없습니다");
    const Spell &S = D.spells[i];
    vector<Ent *> team;
    for (Ent &q : units) if (q.p == p && q.alive && &q != &u) team.push_back(&q);
    if (i == FLASH) { // 묶여 있어도 빠져나갈 수 있다. 기절하면 쓰지 못한다
      if (u.stun > 0 || u.hop || u.flurry) return;
      // 사람은 누르고 있는 이동 키 쪽으로, 가만히 서 있으면 바라보는 쪽으로 간다. 컴퓨터는 갈 자리(at)를 정해 준다
      const double way = s.dir[0] || s.dir[1] ? matan2(s.dir[0], s.dir[1]) : u.yaw, dx = at ? at->x - u.x : msin(way) * S.range, dz = at ? at->z - u.z : mcos(way) * S.range, h = hypotv(dx, dz), k = std::min(1.0, S.range / (h ? h : 1));
      unrecall(u), u.dash = nullptr, u.root = 0, blink(u, u.x + dx * k, u.z + dz * k, "flash");
    } else if (i == HEAL) {
      Json ids = Json::array();
      team.insert(team.begin(), &u);
      for (Ent *q : team) {
        if (q != &u && dist(*q, u) > S.r) continue;
        const double was = q->hp;
        q->hp = std::min(q->max, q->hp + q->max * (q == &u ? S.own : S.ally)), q->haste = 1.5, ids.arr.push_back(pair(q->id, jround(q->hp - was)));
      }
      emit(Ev("heal")("id", u.id)("x", u.x)("z", u.z)("ids", ids), p), emit(Ev("heal")("id", u.id)("x", u.x)("z", u.z)("ids", Json::array({pair(u.id, 0)})), 1 - p);
    } else {
      if (team.empty()) return no("부를 수 있는 아군이 없습니다");
      s.rally = S.t;
      Json ids = Json::array();
      for (Ent *q : team) unrecall(*q), q->flee = false, q->want.reset(), q->navT = 0, ids.arr.push_back(q->id);
      emit(Ev("rally")("id", u.id)("x", u.x)("z", u.z)("ids", ids), p); // 상대에게는 알리지 않는다
    }
    s.spell[i] = S.cd;
    return;
  }
  if (t == "soul") { // 고른 유닛으로 영혼을 옮긴다
    Ent *to = slotOk ? &unit(p, (int)ai.num) : nullptr;
    if (!to || to == &u || s.fly > 0) return;
    if (!to->alive) return no("쓰러진 유닛에게는 옮겨 갈 수 없습니다");
    if (!u.alive) return soul(p, to->slot, "down");
    if (s.soulT > 0) return no("영혼은 " + std::to_string((int)std::ceil(s.soulT)) + "초 뒤에 옮길 수 있습니다");
    s.soulT = RULE.SWAP;
    return soul(p, to->slot, "move");
  }
  if (t == "look") { // 다른 아군(i)이나 지도의 한 곳(x, z)을 들여다본다. 비어 있으면 제 유닛으로 돌아온다
    if (slotOk && ai.num != s.sel) s.look = Look{(int)ai.num};
    else if (at) s.look = Look{-1, at->x, at->z};
    else s.look.reset();
    return;
  }
  if (t == "recall") {
    if (!here) return;
    if (atHome(u)) return no("이미 집에 있습니다");
    s.dir[0] = s.dir[1] = 0; // 걷다가 눌러도 멈춰 서서 돌아간다
    recall(u);
    return;
  }
  if (t == "errand") { s.errand = (bool)a["on"]; return; }
  // 여기부터는 본진의 상점
  if (t != "draw" && t != "sell" && t != "merge" && t != "equip" && t != "off") return;
  if (!shop(p)) return no("집에 있을 때만 구슬을 뽑고 끼울 수 있습니다. 먼저 귀환하세요");
  if (t == "draw") {
    const double cost = drawCost(s.drawn);
    if (s.gold < cost) return no("금화가 부족합니다");
    if (s.bag.size() >= BAG) return no("주머니가 가득 찼습니다. 끼우거나 합성하거나 파세요");
    s.gold -= cost, s.drawn++;
    const double r = rng();
    const int tier = r < D.odds[2] ? 2 : r < D.odds[2] + D.odds[1] ? 1 : 0;
    vector<int> list;
    for (int i = 0; i < ORBN; i++) if (D.orbs[i].tier == tier) list.push_back(i);
    const int got = list[(size_t)std::floor(rng() * (double)list.size())];
    s.bag.push_back({got, 1});
    return emit(Ev("draw")("t", D.orbs[got].id)("l", 1), p);
  }
  // 장착한 구슬 (유닛 i 의 n 번째 자리): 빼서 주머니에 넣거나, 낀 채로 판다
  if (t == "off" || (t == "sell" && a.has("i"))) {
    Ent *e = slotOk ? &unit(p, (int)ai.num) : nullptr;
    if (!e || !isInt(an) || an.num < 0 || an.num >= (double)e->o.size()) return no("구슬을 먼저 고르세요");
    if (e->slot == s.sel) return no("지금 영혼이 깃든 유닛의 구슬은 뺄 수 없습니다");
    if (mixT > 0) return no("영혼 혼선이 끝나야 뺄 수 있습니다");
    if (t == "off" && s.bag.size() >= BAG) return no("주머니가 가득 차서 뺄 수 없습니다. 바로 팔 수는 있습니다");
    const int n = (int)an.num;
    const OrbIn q = e->o[n];
    e->o.erase(e->o.begin() + n), rearm(*e);
    if (t == "off") { s.bag.push_back(q); return emit(Ev("off")("id", e->id)("slot", e->slot)("n", n)("t", D.orbs[q.t].id)("l", q.l), p); }
    const double g = orbSell(q.t, q.l);
    s.gold += g;
    return emit(Ev("sell")("t", D.orbs[q.t].id)("n", g), p);
  }
  if (!isInt(ab) || ab.num < 0 || ab.num >= (double)s.bag.size()) return no("구슬을 먼저 고르세요");
  const int b = (int)ab.num;
  OrbIn &o = s.bag[b];
  if (t == "sell") {
    const double g = orbSell(o.t, o.l);
    const int was = o.t;
    s.bag.erase(s.bag.begin() + b), s.gold += g;
    return emit(Ev("sell")("t", D.orbs[was].id)("n", g), p);
  }
  if (t == "merge") {
    if (o.l >= LEVELS) return no("더 합성할 수 없는 구슬입니다");
    int j = -1;
    for (int i = 0; i < (int)s.bag.size() && j < 0; i++) if (i != b && s.bag[i].t == o.t && s.bag[i].l == o.l) j = i;
    if (j < 0) return no("주머니에 같은 단계의 같은 구슬이 없습니다");
    o.l++;
    const OrbIn now = o;
    s.bag.erase(s.bag.begin() + j);
    return emit(Ev("merge")("t", D.orbs[now.t].id)("l", now.l), p);
  }
  Ent *e = slotOk ? &unit(p, (int)ai.num) : nullptr;
  if (!e) return;
  if (e->slot == s.sel) return no("지금 영혼이 깃든 유닛에게는 끼울 수 없습니다");
  if (mixT > 0) return no("영혼 혼선이 끝나야 끼울 수 있습니다");
  int k = -1;
  for (int i = 0; i < (int)e->o.size() && k < 0; i++) if (e->o[i].t == o.t) k = i;
  std::optional<OrbIn> back;
  bool up = false;
  if (k >= 0 && e->o[k].l == o.l && o.l < LEVELS) e->o[k].l++, up = true;
  else if (k >= 0 && e->o[k].l >= o.l) return no(D.kinds[e->k].name + "에게 이미 같은 구슬이 있습니다");
  else if (k >= 0) back = e->o[k], e->o[k] = o;
  else if (e->o.size() < SLOTS) k = (int)e->o.size(), e->o.push_back(o);
  else {
    // 세 자리가 다 찼으면 고른 자리, 아니면 가장 약한 구슬과 맞바꾼다
    const auto worth = [&](int i) { return (D.orbs[e->o[i].t].tier + 1) * e->o[i].l; };
    if (isInt(an) && an.num >= 0 && an.num < SLOTS) k = (int)an.num;
    else { k = 0; for (int i = 1; i < SLOTS; i++) if (worth(i) < worth(k)) k = i; }
    back = e->o[k], e->o[k] = o;
  }
  if (back) s.bag[b] = *back; else s.bag.erase(s.bag.begin() + b);
  const OrbIn now = e->o[k];
  rearm(*e);
  emit(Ev("equip")("id", e->id)("slot", e->slot)("n", k)("t", D.orbs[now.t].id)("l", now.l)("up", up ? 1 : 0)("back", back ? Json(D.orbs[back->t].id) : Json(0)), p);
  emit(Ev("armed")("id", e->id)("t", D.orbs[now.t].id)("l", now.l), 1 - p);
}

// ------------------------------------------------ 유닛 AI 가 쓰는 눈
/** (x, z) 에 서면 u 가 타워에게 맞는지: 막아 줄 미니언이 없는 상대 타워의 사거리 */
Ent *Sim::peril(const Ent &u, double x, double z) {
  for (Ent &t : towers) {
    if (!t.alive || t.p == u.p || hypotv(t.x - x, t.z - z) > RULE.TOWER_R + 0.9) continue;
    if (t.hp < 6000 && open(t)) continue;
    int cover = 0;
    for (Ent *m : minions) if (m->p == u.p && m->type != 3 && dist(*m, t) < RULE.TOWER_R) cover += m->type == 2 ? 2 : m->hp > 300 ? 1 : 0;
    if (t.to == u.id || cover < 1) return &t;
  }
  return nullptr;
}
/** 두 쪽이 함께 쓰는 큰 그림: 언제 모이고 어디를 지킬지 정한다 */
void Sim::plan(double dt) {
  for (int p = 0; p < 2; p++) {
    Side &s = side[p];
    if ((s.planT -= dt) > 0) continue;
    s.planT = 1.5;
    int mine = 0, theirs = 0;
    for (const Ent &u : units) if (u.alive) (u.p == p ? mine : theirs)++;
    Ent *weak = nullptr, *hole = nullptr;
    int outer = 0;
    for (Ent &t : towers) if (t.p != p && t.lane >= 0) { if (t.alive) { outer++; if (!weak || t.hp < weak->hp) weak = &t; } else if (!hole) hole = &t; }
    const bool late = age > RULE.LATE * 0.7;
    // 지킬 곳: 내 타워 둘레에 적 유닛이 몰려 있다
    Ent *danger = nullptr;
    double most = 1;
    for (Ent &t : towers) {
      if (t.p != p || !t.alive || !open(t)) continue;
      double n = 0;
      for (const Ent &u : units) if (u.p != p && u.alive && dist(u, t) < 10) n++;
      n += t.lane < 0 ? 0.6 : 0;
      if (n > most) most = n, danger = &t;
    }
    s.guard = danger ? danger->id : -1;
    scout(p), assign(p);
    if (mine - theirs >= 2 || late || outer < 3) {
      // 이미 뚫린 길이 있으면 그 길로 본진을 노린다
      if (s.focus < 0 || rng() < 0.12 || (weak && weak->hp < weak->max * 0.4)) s.focus = hole && (late || mine - theirs >= 1) ? hole->lane : weak ? weak->lane : 1;
    } else s.focus = -1;
  }
}
/** 장애물을 비켜 가는 방향 */
Pt Sim::steer(const Ent &u, double gx, double gz, double stop, double r) {
  double dx = gx - u.x, dz = gz - u.z;
  const double d = hypotv(dx, dz);
  if (d < stop) return {0, 0};
  dx /= d, dz /= d;
  const double ux = dx, uz = dz;
  for (const Round &o : solid) {
    const double ox = o.x - u.x, oz = o.z - u.z, along = ox * ux + oz * uz, off = ox * uz - oz * ux, m = o.r + r + 0.2;
    if (along > 0 && along < std::min(d + 0.4, 3.0) && std::fabs(off) < m) {
      const double k = (1 - std::fabs(off) / m) * 1.5 + 0.35, s = off > 0 ? -1 : 1;
      dx += uz * s * k, dz -= ux * s * k;
    }
  }
  double l = hypotv(dx, dz);
  if (!l) l = 1;
  const double k = std::min(1.0, d / 0.9);
  return {(dx / l) * k, (dz / l) * k};
}

// ------------------------------------------------ p 가 볼 수 있는 모습
/** 상대의 금화와 주머니, 영혼이 깃든 유닛, 숨은 유닛과 화면 밖의 자리는 들어 있지 않다 */
Json Sim::view(int p) {
  const Side &s = side[p];
  const bool done = phase == "over" || phase == "end";
  const auto eye = [&](double x, double z) { return done || sight(p, x, z); };
  const auto orbs = [](const vector<OrbIn> &l) { Json a = Json::array(); for (const OrbIn &o : l) a.arr.push_back(Json::array({D.orbs[o.t].id, o.l})); return a; };
  Json v = Json::object();
  const auto put = [](Json &o, const char *k, Json x) { o.obj.emplace_back(k, std::move(x)); };
  put(v, "t", r2(time)), put(v, "ph", phase), put(v, "c", r2(clock)), put(v, "p", p), put(v, "names", names), put(v, "ready", Json::array({ready[0], ready[1]})), put(v, "win", done ? win : -1);
  put(v, "kills", Json::array({side[0].kills, side[1].kills})), put(v, "wave", std::max(0.0, r1(waveAt - age)));
  Json f = Json::object();
  put(f, "in", r1(std::max(0.0, fate.at - age))), put(f, "k", fate.k), put(f, "spin", r2(fate.spin)), put(v, "fate", std::move(f));
  put(v, "ho", fate.show > 0 ? 1 : 0); // 원판의 카드가 나와 있어 모두 멈춰 있는지
  put(v, "fx", Json::array({r1(dark), r1(over), rich ? 1 : 0, r1(wardT), r1(mixT)}));
  Json me = Json::object();
  put(me, "gold", std::floor(s.gold)), put(me, "bag", orbs(s.bag)), put(me, "sel", s.sel), put(me, "fly", r2(s.fly)), put(me, "so", r1(s.soulT)), put(me, "last", s.last), put(me, "sp", Json::array({r1(s.spell[0]), r1(s.spell[1]), r1(s.spell[2])})), put(me, "ral", r1(s.rally)), put(me, "shop", shop(p) ? 1 : 0), put(me, "cost", drawCost(s.drawn)), put(me, "v", stride(unit(p, s.sel)));
  put(v, "me", std::move(me));
  Json us = Json::array();
  for (Ent &u : units) {
    const bool own = u.p == p;
    Json b = Json::object();
    b.obj.reserve(34);
    put(b, "id", u.id), put(b, "p", u.p), put(b, "slot", u.slot), put(b, "o", orbs(u.o)), put(b, "lv", u.lv), put(b, "kda", Json::array({u.kda[0], u.kda[1], u.kda[2]})), put(b, "cs", u.cs), put(b, "max", u.max);
    if (own) put(b, "xp", u.lv >= RULE.MAX ? 1 : r2(u.xp / xpNeed(u.lv))), put(b, "sk", Json::array({u.sk[0], u.sk[1]})), put(b, "cd", Json::array({r1(u.cds[0]), r1(u.cds[1])}));
    if (!u.alive) put(b, "alive", false), put(b, "down", r1(u.down)), put(b, "mix", u.mixed ? 1 : 0), put(b, "hp", 0);
    else if (!own && !done && (u.hid || !eye(u.x, u.z))) put(b, "alive", true), put(b, "hid", true);
    else {
      put(b, "alive", true), put(b, "x", r2(u.x)), put(b, "z", r2(u.z)), put(b, "yaw", r2(u.yaw)), put(b, "hp", std::ceil(u.hp)), put(b, "mx", r1(u.mx + u.vx)), put(b, "mz", r1(u.mz + u.vz)), put(b, "mix", u.mixed ? 1 : 0);
      const auto flag = [&](bool on, const char *k, Json x = 1) { if (on) put(b, k, std::move(x)); };
      flag((bool)u.dash, "dash"), flag(u.stun > 0.06, "stun"), flag(u.root > 0.06, "root"), flag(u.fz > 0, "fz"), flag(u.frost > 0, "fr", u.frost), flag(u.slowK > 0, "slow"), flag(u.shield > 0, "sh", std::ceil(u.shield)), flag(u.sil > 0, "sil", r1(u.sil)), flag(u.inv > 0, "inv"), flag(u.rush > 0, "rush"), flag(u.emp > 0, "emp"), flag((bool)u.flurry, "flu"), flag(u.rec > 0, "rec", r2(u.rec / RULE.RECALL)), flag(u.titan > 0, "ti");
      flag(lv(u, GHOST) || rushing(u), "gh"); // 달리는 자리에 잔상이 남는다
      if (u.hop) put(b, "hop", r2(clampd(u.hop->t / u.hop->T)));
      if (own) flag(u.hid, "hide"), flag(u.flee && !held(u), "flee"), flag(leader(u) != nullptr, "call"), put(b, "am", r2(u.ammo)), flag(u.gate > 0, "ga", r2(u.gate / D.post.WAIT));
    }
    us.arr.push_back(std::move(b));
  }
  put(v, "u", std::move(us));
  // 작은 지도의 미니언: 화면 밖에 있어도 두 편 모두 보인다. 암전 때만 상대 것이 가려진다
  Json mm = Json::array(), m = Json::array(), w = Json::array(), po = Json::array(), bn = Json::array(), sh = Json::array(), tw = Json::array();
  for (Ent *q : minions) {
    const bool in = eye(q->x, q->z);
    if (q->type != 3 && (q->p == p || !(dark > 0) || in)) mm.arr.insert(mm.arr.end(), {jround(q->x), jround(q->z), q->p | (q->rich ? 2 : 0) | (q->type == 2 ? 4 : 0)});
    if (in) m.arr.push_back(Json::array({q->id, q->p, q->type, r1(q->x), r1(q->z), r1(q->yaw), std::ceil((100 * q->hp) / q->max), (q->atk > 0 ? 1 : 0) | (q->fz > 0 ? 2 : 0) | (q->slowK > 0 ? 4 : 0) | (q->rich ? 8 : 0) | (q->root > 0 ? 16 : 0), q->k}));
  }
  for (Ent *b : beasts) if (eye(b->x, b->z)) w.arr.push_back(Json::array({b->id, b->kind, r2(b->x), r2(b->z), r2(b->yaw), std::ceil(b->hp), b->max, (b->stun > 0.06 ? 2 : 0) | (b->slowK > 0 ? 4 : 0), b->hop ? r2(clampd(b->hop->t / b->hop->T)) : -1.0}));
  for (const Post &q : posts) po.arr.push_back(Json::array({q.own, q.by, std::floor(q.k), q.busy ? 1 : 0}));
  for (const Side &x : side) bn.arr.push_back(Json::array({std::ceil(x.boons[0]), std::ceil(x.boons[1]), std::ceil(x.boons[2]), std::ceil(x.boons[3])}));
  for (const auto &q : shots) if (eye(q->x, q->z)) sh.arr.push_back(Json::array({q->id, q->kind, q->p, r2(q->x), r2(q->z), r2(q->yaw)}));
  for (const Ent &t : towers) tw.arr.push_back(Json::array({std::ceil(t.hp), t.max, t.to, open(t) ? 1 : 0, std::ceil(t.shield)}));
  put(v, "mm", std::move(mm)), put(v, "m", std::move(m)), put(v, "w", std::move(w));
  put(v, "rf", Json::array({rift.st, r2(rift.x), r2(rift.z), r1(std::max(0.0, rift.st ? rift.t : rift.at - age)), rift.st == 2 ? rift.kind : -1})); // 균열: 상태, 자리, 남은 시간, 몬스터
  put(v, "po", std::move(po)), put(v, "bn", std::move(bn)), put(v, "s", std::move(sh)), put(v, "b", std::move(tw));
  return v;
}
/** p 의 화면 밖에서 상대가 한 일인지. 자리가 새어 나가지 않게 알리지 않는다 */
bool Sim::unseen(int p, const Json &e) {
  const int id = e["id"].i(-1), by = e["by"].i(-1);
  if (phase != "fight" || (id >= 0 && id < 10 && units[id].p == p) || (by >= 0 && units[by].p == p)) return false;
  if (const Json *pts = e.find("pts")) return !sight(p, (*pts)[0][0].n(), (*pts)[0][1].n());
  const bool has = id >= 0 && id < 10;
  if (!e.has("x") && !has) return false;
  return !sight(p, e.has("x") ? e["x"].n() : units[id].x, e.has("z") ? e["z"].n() : units[id].z);
}
/** 눈으로 봐야 아는 일들 */
static bool nearby(const string &k) {
  static const char *N[] = {"slash", "cast", "fire", "hit", "zone", "boom", "cover", "daze", "root", "again", "level", "recall", "unrecall", "back", "warp", "rise", "ward", "crack", "pull", "thud", "hop", "shade", "cut", "flash", "heal", "push", "zap", "heat", "freeze", "hush", "will", "clone", "rush", "fade", "mdie", "chip", "puff", "ping", "armed", "bact", "cone", "spire", "spawn"};
  for (const char *n : N) if (k == n) return true;
  return false;
}
std::array<vector<Json>, 2> Sim::drain() {
  std::array<vector<Json>, 2> out;
  for (const News &n : events) {
    const bool near = nearby(n.e["k"].str);
    for (int p = 0; p < 2; p++) if ((n.only < 0 || n.only == p) && !(near && unseen(p, n.e))) out[p].push_back(n.e);
  }
  events.clear();
  return out;
}
