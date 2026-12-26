#include "seen.hpp"

vector<OrbAt> orbsOf(const Json &j) {
  vector<OrbAt> l;
  for (const Json &o : j.arr) if (const int t = orbOf(o[0].str); t >= 0) l.push_back({t, std::clamp(o[1].i(1), 1, LEVELS)});
  return l;
}
static UnitSeen unit(const Json &j) {
  UnitSeen u;
  for (const auto &[k, v] : j.obj) {
    switch (k.size()) {
      case 1: if (k == "p") u.p = v.i(); else if (k == "o") u.o = orbsOf(v); else if (k == "x") u.x = v.n(); else if (k == "z") u.z = v.n(); break;
      case 2:
        if (k == "id") u.id = v.i(); else if (k == "lv") u.lv = v.i(); else if (k == "cs") u.cs = v.i(); else if (k == "xp") u.xp = v.n(); else if (k == "hp") u.hp = v.n(); else if (k == "mx") u.mx = v.n(); else if (k == "mz") u.mz = v.n();
        else if (k == "sk") u.sk[0] = v[0].i(), u.sk[1] = v[1].i(); else if (k == "cd") u.cd[0] = v[0].n(), u.cd[1] = v[1].n();
        else if (k == "fz") u.fz = (bool)v; else if (k == "fr") u.fr = v.i(); else if (k == "sh") u.sh = v.n(); else if (k == "ti") u.ti = (bool)v; else if (k == "gh") u.gh = (bool)v; else if (k == "am") u.am = v.n(); else if (k == "ga") u.ga = v.n();
        break;
      case 3:
        if (k == "yaw") u.yaw = v.n(); else if (k == "max") u.max = v.n(); else if (k == "mix") u.mix = (bool)v; else if (k == "hid") u.hid = (bool)v; else if (k == "kda") for (int i = 0; i < 3; i++) u.kda[i] = v[i].i();
        else if (k == "sil") u.sil = v.n(); else if (k == "inv") u.inv = (bool)v; else if (k == "emp") u.emp = (bool)v; else if (k == "flu") u.flu = (bool)v; else if (k == "rec") u.rec = v.n(); else if (k == "hop") u.hop = v.n();
        break;
      default:
        if (k == "alive") u.alive = (bool)v; else if (k == "slot") u.slot = v.i(); else if (k == "down") u.down = v.n(); else if (k == "dash") u.dash = (bool)v; else if (k == "stun") u.stun = (bool)v; else if (k == "root") u.root = (bool)v;
        else if (k == "slow") u.slow = (bool)v; else if (k == "rush") u.rush = (bool)v; else if (k == "hide") u.hide = (bool)v; else if (k == "flee") u.flee = (bool)v; else if (k == "call") u.call = (bool)v;
    }
  }
  return u;
}

Seen Seen::of(const Json &j) {
  Seen s;
  s.t = j["t"].n(), s.c = j["c"].n(), s.wave = j["wave"].n(), s.ph = j["ph"].str, s.p = j["p"].i(), s.win = j["win"].i(-1), s.ho = (bool)j["ho"];
  for (int i = 0; i < 2; i++) {
    s.names[i] = j["names"][i].str, s.ready[i] = (bool)j["ready"][i], s.kills[i] = j["kills"][i].i();
    for (int b = 0; b < 4; b++) s.bn[i][b] = j["bn"][i][b].n();
  }
  const Json &f = j["fate"], &m = j["me"], &r = j["rf"];
  s.fate = {f["in"].n(), f["k"].i(-1), f["spin"].n()};
  for (int i = 0; i < 5; i++) s.fx[i] = j["fx"][i].n();
  s.me = {m["gold"].n(), orbsOf(m["bag"]), m["sel"].i(), m["fly"].n(), m["so"].n(), m["last"].i(), {m["sp"][0].n(), m["sp"][1].n(), m["sp"][2].n()}, m["ral"].n(), (bool)m["shop"], m["cost"].n(), m["v"].n()};
  for (const Json &q : j["u"].arr) s.u.push_back(unit(q));
  for (const Json &q : j["mm"].arr) s.mm.push_back(q.i());
  for (const Json &q : j["m"].arr) s.m.push_back({q[0].i(), q[1].i(), q[2].i(), q[3].n(), q[4].n(), q[5].n(), q[6].n(), q[7].i(), q[8].i()});
  for (const Json &q : j["w"].arr) s.w.push_back({q[0].i(), q[1].i(), q[2].n(), q[3].n(), q[4].n(), q[5].n(), q[6].n(), q[7].i(), q[8].n(-1)});
  for (const Json &q : j["s"].arr) s.s.push_back({q[0].i(), q[1].str, q[2].i(), q[3].n(), q[4].n(), q[5].n()});
  for (const Json &q : j["b"].arr) s.b.push_back({q[0].n(), q[1].n(), q[2].i(-1), q[3].i(), q[4].n()});
  for (const Json &q : j["po"].arr) s.po.push_back({q[0].i(-1), q[1].i(-1), q[2].n(), (bool)q[3]});
  if (r.size()) s.rf = {r[0].i(), r[1].n(), r[2].n(), r[3].n(), r[4].i(-1)};
  return s;
}

// ------------------------------------------------ 상대의 컴퓨터에서 온 것은 그대로 믿지 않는다. 번호는 모두 표 안에, 자리는 모두 땅 근처에 있게 한다
static void keep(double &x, double lo, double hi) { x = x >= lo ? std::min(x, hi) : lo; } // 수가 아닌 것(NaN)은 lo 가 된다
static void keep(int &x, int lo, int hi) { x = std::clamp(x, lo, hi); }
template <class T> static void cut(vector<T> &l, size_t n) { if (l.size() > n) l.erase(l.begin() + (ptrdiff_t)n, l.end()); }
constexpr double EDGE = 200;
void Seen::mend(int me_) {
  p = me_, keep(t, 0, 1e6), keep(c, 0, 1e6), keep(wave, 0, 1e4), keep(win, -1, 1);
  for (int i = 0; i < 2; i++) { if (names[i].size() > 80) names[i] = "상대"; keep(kills[i], 0, 9999); for (double &b : bn[i]) keep(b, 0, 999); }
  keep(fate.in, 0, 9999), keep(fate.k, -1, (int)D.fates.size() - 1), keep(fate.spin, 0, 60);
  for (double &x : fx) keep(x, 0, 999);
  cut(me.bag, BAG), keep(me.gold, 0, 1e7), keep(me.sel, 0, TEAM - 1), keep(me.fly, 0, 60), keep(me.so, 0, 999), keep(me.last, -1, TEAM - 1), keep(me.ral, 0, 60), keep(me.cost, 0, 1e6), keep(me.v, 0, 40);
  for (double &x : me.sp) keep(x, 0, 999);
  cut(u, TEAM * 2);
  for (int i = 0; i < (int)u.size(); i++) {
    UnitSeen &q = u[(size_t)i];
    q.id = i, q.p = i / TEAM, q.slot = i % TEAM, cut(q.o, SLOTS), keep(q.lv, 1, 30), keep(q.cs, 0, 99999), keep(q.sk[0], 0, 3), keep(q.sk[1], 0, 3), keep(q.fr, 0, 99);
    for (int &k : q.kda) keep(k, 0, 9999);
    keep(q.max, 1, 1e6), keep(q.hp, 0, 1e6), keep(q.xp, 0, 1), keep(q.down, 0, 999), keep(q.x, -EDGE, EDGE), keep(q.z, -EDGE, EDGE), keep(q.yaw, -100, 100), keep(q.mx, -60, 60), keep(q.mz, -60, 60);
    keep(q.cd[0], 0, 999), keep(q.cd[1], 0, 999), keep(q.sh, 0, 1e6), keep(q.sil, 0, 99), keep(q.rec, 0, 99), keep(q.hop, -1, 1), keep(q.am, 0, 99), keep(q.ga, 0, 1);
  }
  cut(mm, 1500), mm.resize(mm.size() / 3 * 3), cut(m, 400), cut(w, 8), cut(s, 400), cut(po, D.posts.size());
  for (int &x : mm) keep(x, -200, 200);
  std::erase_if(m, [](const MobSeen &q) { return q.id < 100; });
  for (MobSeen &q : m) keep(q.p, 0, 1), keep(q.type, 0, 3), keep(q.x, -EDGE, EDGE), keep(q.z, -EDGE, EDGE), keep(q.yaw, -100, 100), keep(q.hp, 0, 100), keep(q.kind, 0, TEAM - 1);
  std::erase_if(w, [](const WildSeen &q) { return q.id < 30 || q.id >= 100; });
  for (WildSeen &q : w) keep(q.kind, 0, (int)D.beasts.size() - 1), keep(q.x, -EDGE, EDGE), keep(q.z, -EDGE, EDGE), keep(q.yaw, -100, 100), keep(q.max, 1, 1e6), keep(q.hp, 0, q.max), keep(q.hop, -1, 1);
  for (ShotSeen &q : s) { keep(q.p, 0, 2), keep(q.x, -EDGE, EDGE), keep(q.z, -EDGE, EDGE), keep(q.yaw, -100, 100); if (q.kind.size() > 16) q.kind.clear(); }
  for (TowerSeen &q : b) keep(q.max, 1, 1e6), keep(q.hp, 0, q.max), keep(q.to, -1, 1 << 30), keep(q.shield, 0, 1e6);
  for (PostSeen &q : po) keep(q.own, -1, 1), keep(q.by, -1, 1), keep(q.k, 0, 100);
  keep(rf.st, 0, 2), keep(rf.x, -EDGE, EDGE), keep(rf.z, -EDGE, EDGE), keep(rf.left, 0, 9999), keep(rf.kind, rf.st == 2 ? 0 : -1, (int)D.beasts.size() - 1);
}
bool fair(Json &e) {
  if (e.kind != Json::Obj) return false;
  const string k = e["k"].str;
  const auto one = [&](std::initializer_list<const char *> l) { for (const char *n : l) if (k == n) return true; return false; };
  const bool fated = one({"card", "spin", "fate"}), spot = one({"take", "siege", "warp"}), orb = one({"draw", "merge", "equip", "off", "sell", "armed"});
  const int most = (fated ? (int)D.fates.size() : spot ? (int)D.posts.size() : (int)D.beasts.size()) - 1;
  for (auto &[n, v] : e.obj) {
    if (v.kind == Json::Str) { if (v.str.size() > 200) return false; continue; }
    if (v.kind == Json::Arr) { if (v.arr.size() > 40) return false; continue; }
    if (v.kind != Json::Num) continue;
    const auto in = [&, &x = v.num](double lo, double hi) { keep(x, lo, hi), x = std::trunc(x); };
    if (n == "id") in(-1, 1 << 30);
    else if (n == "by") in(-1, 1 << 30), v.num = v.num < TEAM * 2 ? v.num : -1;
    else if (n == "p") in(0, one({"zone", "boom", "fate", "puff", "ping", "chip"}) ? 2 : 1);
    else if (n == "i") in(0, most);
    else if (n == "slot" || n == "from" || (n == "to" && k == "soul")) in(0, TEAM - 1);
    else if (n == "b") in(0, (double)D.boons.size() - 1);
    else if (n == "lane") in(-1, (double)D.laneNames.size() - 1);
    else if (n == "type") in(0, 3);
    else if (n == "c") in(0, 2);
    else if (n == "l") in(1, 30);
    else if (n == "n" && k == "equip") in(0, SLOTS - 1);
    else if (n == "win" || n == "o") in(-1, 1);
    else if (n == "t" || n == "r" || n == "arc") keep(v.num, 0, 60);
    else keep(v.num, n == "x" || n == "z" || n == "x0" || n == "z0" || n == "x1" || n == "z1" || n == "tx" || n == "tz" ? -EDGE : -1e6, n[0] == 'x' || n[0] == 'z' || n[0] == 't' ? EDGE : 1e6);
  }
  if (orb && orbOf(e["t"].str) < 0) return false;
  if (k == "equip" && e["back"].kind == Json::Str && orbOf(e["back"].str) < 0) return false;
  if (k == "zap") { if (e["pts"].arr.empty()) return false; }
  const auto unit = [](const Json &j) { return j.kind == Json::Num && j.num >= 0 && j.num < TEAM * 2; };
  for (const Json &two : e["mx"].arr) if (!unit(two[0]) || !unit(two[1])) return false;
  if (k == "fate") for (const Json &j : e["ids"].arr) if (!unit(j)) return false;
  if (k == "fall" && e["lane"].i(-1) < 0 && !e["core"] && !e["twin"]) return false;
  if (one({"die", "back", "warp", "slash", "cast", "fire", "fall", "soul", "rise", "push", "shade", "cut", "flash"}) && !(e.has("x") && e.has("z"))) return false;
  if (one({"count", "fight", "end", "over", "no", "merge", "draw", "sell", "omen", "ping", "boom", "cone", "zone", "card", "spin", "fate", "unmix", "wave", "siege", "take", "seal", "spire", "chip", "puff", "soul", "gold"})) return true;
  const int id = e["id"].i(-1);
  if (one({"aim", "tshot", "fall"})) return id >= 10 && id < 10 + (int)D.towers.size();
  if (one({"hit", "daze", "freeze", "hush", "root", "crack", "clone", "hop", "will", "fade", "mdie", "bact", "bdie", "breach", "heat", "pull", "thud"})) return id >= 0;
  return id >= 0 && id < TEAM * 2;
}
