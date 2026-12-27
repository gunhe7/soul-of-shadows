// 대전 규칙 (js/sim.js, rift.js, post.js, skills.js 를 옮긴 것). 화면과 소리를 전혀 모르는 순수한 계산이다.
// 소식(events)과 화면 자료(view)는 JSON 이라 그대로 상대에게 보낸다. 끝난 대전을 처음부터 똑같이 되짚을 수 있어야 하므로 (witness.hpp) 시계나 다른 주사위를 쓰지 않는다.
#pragma once
#include <deque>
#include <optional>

#include "map.hpp"

struct Ent;
struct Sim;
struct Shot;
using std::function;

inline double r2(double v) { return jround(v * 100) / 100; }
inline double r1(double v) { return jround(v * 10) / 10; }

struct OrbIn { int t, l; };
struct Dash { double dx, dz, left, sp, w; function<bool(Ent *)> on; vector<Ent *> hit; function<void()> miss; };
struct Hop { double t, T, x0, z0, x1, z1; function<void()> f; };
struct Cast { int k, l; double x, z, yaw, t; };
struct Flurry { int id, n; double t, d; };
struct Want { double gx = 0, gz = 0; int to = -1; double stop = 0, edge = 1; bool run = false, recall = false, flee = false; };
struct Trail { double x, z, t; };

/** 유닛, 타워, 미니언, 균열 몬스터가 함께 쓰는 틀 */
struct Ent {
  int id = 0, p = 0;
  bool unit = false, tower = false, beast = false, alive = true;
  bool small() const { return !unit && !tower && !beast; } // 미니언
  double x = 0, z = 0, yaw = 0, r = 0, hp = 0, max = 0, shield = 0;
  double vx = 0, vz = 0, mx = 0, mz = 0;
  double stun = 0, root = 0, fz = 0, slow = 0, slowK = 0, frost = 0, frostT = 0, frostNo = 0;
  double atk = 0, think = 0;
  int k = 0, lane = 0, to = -1;
  double by[10]; // 나를 때린 유닛마다 마지막으로 때린 때
  int lastBy = -1;
  double calm = 0;

  // 유닛
  int slot = 0, lv = 1, kda[3]{}, cs = 0, streak = 0, sk[2]{1, 0};
  double xp = 0, cds[2]{}, earned = 0;
  vector<OrbIn> o, home;
  bool mixed = false;
  int from = -1; // 영혼 혼선: 지금 누구의 구슬을 끼고 있는지
  double down = 0, sil = 0, inv = 0, way = 0, face = 0, foeT = -99, wait = 0, ammo = 0, rest = 0, rec = 0;
  int foe = -1, step = 0;
  std::shared_ptr<Cast> cast;
  std::shared_ptr<Dash> dash;
  std::shared_ptr<Hop> hop;
  std::shared_ptr<Flurry> flurry;
  double shT = 0, emp = 0, empT = 0, veil = 0, loud = 0, rush = 0, haste = 0, crit = 0;
  int heatId = -1, heatN = 0, pushN = 0;
  double shadeT = 2, vorT = 2, leapT = 0, cloneT = 0, hush[10]{}, trailT = 0, bully = 0, burn = 0, titan = 0, lastT = -99, gate = 0, wob = 0, navT = 0, skT = 0;
  bool willed = false, hid = false, flee = false, via = false, dodging = false;
  vector<Trail> trail;
  int gateTo = -1, duty = -1;
  std::optional<Want> want;
  double ngx = 0, ngz = 0, nx = 0, nz = 0, dodge[3]{};

  // 타워
  bool core = false, twin = false;
  double cd = 0;
  int ramp = 0;

  // 미니언
  int type = -1, owner = -1;
  bool rich = false, fades = false;
  double dmg = 0, side = 0, look = 0, wayX = 0, wayZ = 0, reach = 0, life = 0;

  // 몬스터
  int kind = 0, n = 0;
  double x0 = 0, z0 = 0, pow = 1, born = 0, cd2 = 0, actT = 0;
  bool acting = false;
  function<void()> act;

  Ent() { std::fill(by, by + 10, -99.0); }
};
inline double dist(const Ent &a, const Ent &b) { return hypotv(a.x - b.x, a.z - b.z); }
inline double dist(const Ent &a, Pt b) { return hypotv(a.x - b.x, a.z - b.z); }

/** 겨누는 자리. id 는 겨눈 적 */
struct At { double x = NAN, z = NAN; };

struct Shot {
  int id = 0, p = 0, by = -1;
  const char *kind = "";
  double x = 0, z = 0, yaw = 0, sp = 0, dmg = 0;
  int to = -1, src = -1;
  double far = 99, gone = 0, w = 0.4;
  bool main = false, back = false, unit = false, home = false;
  int skip = -1;
  double k = 0;
  function<bool(Ent *, Shot &)> on;
  function<void()> miss;
  vector<int> hit;
  bool seen[10]{};
};
struct Zone { double t; function<void()> f; };
struct Hazard { Ent *b; double x, z, yaw, r, arc, t; bool seen[10]{}; };
struct Post { double x, z, r, pz; int own = -1, by = -1; double k = 0; int n[2]{}; bool busy = false; double cry = -99; };
struct Rift { int st = 0; double at = 0, t = 0, x = 0, z = 0; int spot = -1, kind = 0, id = -1; vector<int> bag; };
struct Look { int i = -1; double x = 0, z = 0; };
struct Buffered { int k; double x, z, t; };
struct Side {
  int sel = 0;
  double soulT = 0, fly = 0, lost = 0, gold = 0, earned = 0, spell[3]{}, rally = 0, boons[4]{}, dir[2]{}, aim = 0, ease = 0, told = 0, planT = 0;
  std::optional<Look> look;
  vector<OrbIn> bag;
  int rifts = 0, kills = 0, last = 0, drawn = 0, focus = -1, guard = -1;
  vector<int> hunt;
  bool errand = false, fire = false;
  std::optional<Buffered> buf;
  bool hunts(int slot) const { return std::find(hunt.begin(), hunt.end(), slot) != hunt.end(); }
};
struct FateState { double at = 0, spin = 0; int k = -1; vector<int> bag; double show = 0; };

/** 소식 하나를 적는다: Ev("hit")("id", 3)("d", 120) */
struct Ev {
  Json j = Json::object();
  explicit Ev(const char *k) { j.obj.emplace_back("k", Json(k)); }
  Ev &&operator()(const char *n, Json v) && { j.obj.emplace_back(n, std::move(v)); return std::move(*this); }
};
/** 피해에 딸린 것들 */
struct Blow { bool melee = false, crit = false, big = false; Ent *from = nullptr; };
struct Burst { double stun = 0, root = 0, slow = 0, slowT = 0; bool big = false; Ent *but = nullptr; };
/** 목록을 도는 동안 목록이 새로 만들어져도 옛 목록을 끝까지 돈다 */
struct List {
  std::shared_ptr<vector<Ent *>> v = std::make_shared<vector<Ent *>>();
  auto begin() const { return v->begin(); }
  auto end() const { return v->end(); }
  size_t size() const { return v->size(); }
};

struct Sim {
  function<double()> rng;
  Json names;
  double might[2]{1, 1}, skill[2]{1, 1};
  struct News { Json e; int only; };
  vector<News> events;
  double time = 0, clock = 0, age = 0;
  vector<Json> queue[2];
  string phase = "prep";
  bool ready[2]{}, bot[2]{}, rich = false, odd = false;
  int win = -1;
  Side side[2];
  double waveAt = 0, dark = 0, over = 0, wardT = 0, mixT = 0;
  int wave = 0, mid = 100, sid = 1, bid = 0;
  struct Recruit { double at; int p, lane, type; bool rich; };
  vector<Recruit> spawn;
  Ground g;
  FateState fate;
  vector<Ent> units, towers;
  std::deque<Ent> pool; // 미니언과 몬스터. 한 판이 끝날 때까지 자리를 지킨다
  vector<Ent *> minions, beasts;
  vector<std::shared_ptr<Shot>> shots;
  vector<Zone> zones;
  vector<Hazard> hazards;
  Rift rift;
  vector<Post> posts;
  List live[2];
  vector<Round> solid;

  explicit Sim(Json names = Json::array({"나", "상대"}), function<double()> rng = {});

  void emit(Ev &&e, int only = -1);
  Ent &unit(int p, int slot) { return units[p * TEAM + slot]; }
  Ent *ent(int id);
  bool held(const Ent &u) const { const Side &s = side[u.p]; return s.sel == u.slot && s.fly <= 0; }
  int lv(const Ent &u, int t) const { if (u.sil > 0) return 0; for (const OrbIn &o : u.o) if (o.t == t) return o.l; return 0; }
  const Val &val(const Ent &u, int t) const { static const Val none; const int l = lv(u, t); return l ? orbVal(t, l) : none; }
  double stance(const Ent &u) const;
  double spring(int p) const { return (p ? 1 : -1) * D.SPRING_X; }

  void arrange(int p, const Json &m);
  void control(int p, const vector<Json> &acts);
  void step(double dt);
  void act(int p, const Json &a);
  Json view(int p);
  /** 쌓인 소식을 두 사람 몫으로 나눠 꺼낸다 */
  std::array<vector<Json>, 2> drain();

  List foes(int p);
  bool open(const Ent &e) const;
  bool sees(int p, const Ent &e) const { return !(e.unit && e.hid); }
  double power(const Ent &u) const { return D.kinds[u.k].dmg * (1 + 0.05 * (u.lv - 1)); }
  double grow(const Ent &u) const { return 1 + 0.07 * (u.lv - 1); }
  Val vals(const Ent &u, int k) const { return skillVal(u.k, k, u.sk[k], power(u)); }
  bool atHome(const Ent &u, int p) const { return hypotv(u.x - spring(p), u.z) < RULE.HOME_R; }
  bool atHome(const Ent &u) const { return atHome(u, u.p); }
  bool sight(int p, double x, double z);
  bool watched(int p, double x, double z) const;
  Ent *leader(const Ent &u);
  bool rushing(const Ent &u) { Ent *q = leader(u); return q && dist(u, *q) > 5; }
  bool walled(const Ent &a, const Ent &b) const { return wallAt(a.x, a.z, b.x, b.z) < 2; }
  bool walled(Pt a, const Ent &b) const { return wallAt(a.x, a.z, b.x, b.z) < 2; }
  bool fair(const Ent &u, const Ent *e) const { return e && e->p != u.p && e->hp > 0 && e->alive && open(*e) && !(e->unit && (e->inv > 0 || !sees(u.p, *e))); }
  bool ranged(const Ent &u) const { return D.kinds[u.k].range || lv(u, SNIPER) > 0; }
  double range(const Ent &u) const;
  double pace(const Ent &u);
  double speed(const Ent &u);
  bool covered(const Ent &t) const;
  Ent *peril(const Ent &u, double x, double z);
  bool shop(int p) { const Side &s = side[p]; const Ent &u = unit(p, s.sel); return s.fly <= 0 && u.alive && atHome(u); }
  double boon(int p, int i) const { return p < 2 && side[p].boons[i] > 0 ? D.boons[i].k : 0; }

  // 유닛이 하는 일 (Brain 과 스킬이 부른다)
  void move(Ent &u, double dt, double mx, double mz);
  Pt head(Ent &u, double gx, double gz, double dt, double stop);
  Pt steer(const Ent &u, double gx, double gz, double stop, double r);
  bool attack(Ent &u, double way, bool isAuto);
  bool cast(Ent &u, int k, At at);
  bool recall(Ent &u);
  void unrecall(Ent &u);
  bool hurt(Ent &e, double amount, Ent *by, std::string_view kind, Blow o = {});
  void daze(Ent &e, double t);
  void cover(Ent &u, double h, double t);
  void slowed(Ent &e, double k, double t);
  void blast(Ent &u, double x, double z, double r, double dmg, Burst o = {});
  void zone(Ent &u, double x, double z, double r, double t, function<void()> f);
  void fling(Ent &u, double yaw, Shot s);
  void lunge(Ent &u, double yaw, double far, double sp, double w, function<bool(Ent *)> on);
  void blink(Ent &u, double x, double z, const char *kind);
  vector<Ent *> strip(const Ent &u, double yaw, double far, double w);
  void shoot(Shot s);

  // 균열 몬스터 (rift.cpp)
  Ent &hatch(int kind, double x, double z);
  void seal(bool won = false);
  // 거점 (post.cpp)
  int door(int p, double x, double z) const;
  bool collide(double &x, double &z, double r);

private:
  void fight(double dt);
  void relist();
  void fresh(Ent &u);
  void toHome(Ent &u);
  void refit(Ent &u);
  void reap(int p, double x, double z, double xp, Ent *by, const vector<Ent *> &helpers = {});
  void learn(Ent &u, double xp);
  void swap(double dt);
  void soul(int p, int slot, const char *why);
  void spin(double dt);
  void reveal(double dt);
  void befall(int i);
  Json mix(int p);
  void unmix(int p = -1);
  void rearm(Ent &u) { u.leapT = 0, u.shadeT = std::min(u.shadeT, 2.0), u.vorT = std::min(u.vorT, 2.0); }
  void shrink(Ent &u) { u.titan = 0, u.r = RULE.R, refit(u); }
  void waves(double dt);
  void recruit(int p, int lane, int type, bool rich);
  double reachOf(int p, int lane);
  Pt path(const Ent &m);
  void march(Ent &m, double dt);
  void chill(Ent &u, double dt);
  void glide(Ent &m, double dt, double vx, double vz);
  void guard(Ent &t, double dt);
  void tick(Ent &u, double dt);
  bool lurks(const Ent &u);
  bool collide(Ent &u) { return collide(u.x, u.z, u.r ? u.r : RULE.R); }
  double stride(const Ent &u) { return !u.alive || u.cast || u.dash || u.hop || u.flurry || u.stun > 0 || u.root > 0 ? 0 : r2(speed(u)); }
  void settle();
  void drive(Ent &u, double dt);
  void obey(Ent &u, double dt);
  void hold(Ent &u) { u.atk = 0, u.wait = std::min(u.wait, 0.1), u.ammo = std::min(RULE.AMMO, u.ammo + 1); }
  void strike(Ent &u);
  void sweep(Ent &u, double way, double dmg);
  void shutOut(Ent &u);
  void land(Ent &u, Ent &e, double dmg, Blow o = {});
  Ent *other(int p, Pt at, double r, const vector<Ent *> &but);
  void skip(Ent &u, Ent &from, double dmg, int n, double k);
  void fire(Ent &u);
  void go(Ent &u, const Cast &c, const Val &v);
  vector<Ent *> sector(const Ent &u, double yaw, double r, double arc);
  void dashing(Ent &u, double dt);
  void flurrying(Ent &u, double dt);
  void fly(double dt);
  void wounded(Ent &e, double was);
  void slain(Ent &e, Ent *by, std::string_view kind);
  void pay(int p, double n, double x, double z, const char *why, Ent *by = nullptr);
  void finish(int win, const char *why);
  void plan(double dt);
  bool unseen(int p, const Json &e);

  void rifts(double dt);
  void omen();
  void breach();
  void prowl(Ent &b, double dt);
  int scent(const Ent &b);
  void windup(Ent &b, const char *name, double t, double cd, function<void()> f, double stay = 0);
  vector<Ent *> prey(const function<bool(Ent &)> &test);
  vector<Ent *> around(double x, double z, double r);
  vector<Ent *> ahead2(const Ent &b, double yaw, double r, double arc);
  void maul(Ent &b, const vector<Ent *> &list, double d, bool melee = false, bool big = false, double stun = 0, double slow = 0, double push = 0);
  void cone(Ent &b, double yaw, double r, double arc, double t);
  void round(Ent &b, double x, double z, double r, double t);
  void felled(Ent &b, Ent *by);
  void scout(int p);
  bool hunt(Ent &b, Ent &e, double d, double a);

  void claim(double dt);
  void through(Ent &u, double dt);
  void assign(int p);
};

/** 스스로 싸우는 유닛의 머리 */
namespace Brain {
void drive(Sim &S, Ent &u, double dt);
void route(Sim &S, Ent &u, double gx, double gz);
void spells(Sim &S, int p);
} // namespace Brain

/** 영혼을 대신 맡는 컴퓨터 상대 */
struct Bot {
  int p;
  function<double()> rng;
  Level k;
  double readyIn, wait = 0.6, taste;
  bool done = false, out = false;
  Sim *sim = nullptr;
  Bot(int p, const string &level, function<double()> rng);
  void join(Sim &s) { sim = &s, s.bot[p] = true, s.skill[p] = k.skill, s.might[p] = k.might; }
  struct Thought { Json arrange; vector<Json> acts; };
  Thought think(const Json &v, double dt);

private:
  int flit(const Json &v);
  Json choose(const Json &v);
};
