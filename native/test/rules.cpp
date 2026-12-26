// 규칙 시험: 씨앗으로 대전을 돌려 걸음마다 상태의 지문을 찍는다. test/rules.mjs 가 웹 게임의 지문과 견준다
// rules <data.json> <씨앗> <왼쪽 난이도 번호> <오른쪽> <걸음 수> <사람 0|1> [적어 볼 걸음]   |   rules <data.json> speed <초>
#include <chrono>

#include "../src/sim.hpp"

static function<double()> seeded(u32 seed) {
  auto s = std::make_shared<u32>(seed);
  auto r = [s] { *s = *s * 1664525u + 1013904223u; return *s / 4294967296.0; };
  for (int i = 0; i < 5; i++) r();
  return r;
}
static u32 fnv(const string &s, u32 h = 2166136261u) { for (char c : s) h = (h ^ (u8)c) * 16777619u; return h; }
static Json arr(const vector<Json> &l) { return Json::array(l); }

/** 사람 흉내: 아무 조작이나 한다. 웹 쪽(test/rules.mjs)과 똑같은 차례로 주사위를 굴린다 */
static vector<Json> whim(Sim &S, const Json &v, const function<double()> &r) {
  vector<Json> o;
  const auto go = [&](const char *t) -> Json & { Json j = Json::object(); j.set("t", t); o.push_back(j); return o.back(); };
  const double a = r();
  const auto n = [&](double k) { return std::floor(r() * k); };
  const Json &me = v["me"];
  if (a < 0.3) { Json &j = go("dir"); j.set("mx", n(3) - 1); j.set("mz", n(3) - 1); }
  else if (a < 0.55) go("aim").set("a", r() * 12 - 6);
  else if (a < 0.67) { Json &j = go("cast"); j.set("k", r() < 0.6 ? "q" : "r"); const Ent &u = S.unit(0, me["sel"].i()); j.set("x", u.x + r() * 16 - 8); j.set("z", u.z + r() * 16 - 8); }
  else if (a < 0.7) { Json &j = go("spell"); j.set("i", n(4)); }
  else if (a < 0.72) { Json &j = go("soul"); j.set("i", n(6)); }
  else if (a < 0.75) { Json &j = go("look"); const double q = r(); if (q < 0.4) j.set("i", n(5)); else if (q < 0.7) j.set("x", r() * 80 - 40), j.set("z", r() * 80 - 40); }
  else if (a < 0.77) go("recall");
  else if (a < 0.84) go("draw");
  else if (a < 0.9) { Json &j = go("equip"); j.set("b", n(6)); j.set("i", n(5)); if (r() < 0.5) j.set("n", n(3)); }
  else if (a < 0.92) { Json &j = go("merge"); j.set("b", n(6)); }
  else if (a < 0.94) { Json &j = go("sell"); j.set("b", n(6)); }
  else if (a < 0.96) { Json &j = go("off"); j.set("i", n(5)); j.set("n", n(3)); }
  else if (a < 0.97) { Json &j = go("sell"); j.set("i", n(5)); j.set("n", n(3)); }
  return o;
}
/** 화면 자료에 없는 속사정까지 */
static Json raw(Sim &S) {
  Json o = Json::object(), u = Json::array(), m = Json::array(), b = Json::array(), s = Json::array(), t = Json::array(), g = Json::array();
  for (const Ent &e : S.units) u.arr.push_back(arr({e.x, e.z, e.yaw, e.hp, e.max, e.vx, e.vz, e.mx, e.mz, e.shield, e.think, e.want ? e.want->gx : 0, e.want ? e.want->gz : 0, e.want ? e.want->to : -1, e.flee, e.xp, e.ammo, e.atk, e.wait, e.navT, e.duty, e.calm, e.stun, e.slowK, e.root, e.earned}));
  for (Ent *e : S.minions) m.arr.push_back(arr({e->id, e->x, e->z, e->yaw, e->hp, e->mx, e->mz, e->vx, e->vz, e->to, e->think, e->cd}));
  for (Ent *e : S.beasts) b.arr.push_back(arr({e->id, e->x, e->z, e->yaw, e->hp, e->to, e->cd, e->cd2, e->n, e->acting}));
  for (const auto &e : S.shots) s.arr.push_back(arr({e->id, e->x, e->z, e->yaw, e->to, e->gone, (int)e->hit.size()}));
  for (const Ent &e : S.towers) t.arr.push_back(arr({e.hp, e.shield, e.to, e.cd, e.ramp}));
  for (const Side &e : S.side) { Json h = Json::array(); for (int i : e.hunt) h.arr.push_back(i); g.arr.push_back(arr({e.gold, e.sel, e.focus, e.guard, h, e.planT, e.fire, e.aim})); }
  o.set("u", u), o.set("m", m), o.set("b", b), o.set("s", s), o.set("t", t), o.set("g", g), o.set("z", (int)S.zones.size()), o.set("h", (int)S.hazards.size());
  return o;
}

int main(int n, char **a) {
  if (n < 3) return 1;
  { FILE *f = std::fopen(a[1], "rb"); string s; char b[65536]; for (size_t k; (k = std::fread(b, 1, sizeof b, f)) > 0;) s.append(b, k); std::fclose(f); D.load(Json::parse(s)); }
  if (string(a[2]) == "speed") {
    const double secs = std::atof(a[3]);
    const auto t0 = std::chrono::steady_clock::now();
    const auto took = [&] { return std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count(); };
    double sim = 0;
    int games = 0;
    while (took() < secs) {
      const auto r = seeded(20261225 + games++);
      Bot x(0, "보통", r), y(1, "보통", r);
      Sim S(Json::array({"나", "상대"}), r);
      x.join(S), y.join(S);
      for (int i = 0; S.phase != "end"; i++) {
        if (i % 3 == 0) { S.drain(); for (Bot *b : {&x, &y}) { auto q = b->think(S.view(b->p), 0.1); if (q.arrange) S.arrange(b->p, q.arrange); S.control(b->p, q.acts); } }
        S.step(1 / 30.0);
      }
      sim += S.age;
    }
    printf("%d판, 1초 계산에 %.3fms\n", games, took() * 1000 / sim);
    return 0;
  }
  const auto rng = seeded((u32)std::strtoul(a[2], nullptr, 10));
  Bot x(0, D.ai.at(std::atoi(a[3])).name, rng), y(1, D.ai.at(std::atoi(a[4])).name, rng);
  Sim S(Json::array({"나", "상대"}), rng);
  const int steps = std::atoi(a[5]), human = std::atoi(a[6]), show = n > 7 ? std::atoi(a[7]) : -1;
  if (!human) x.join(S);
  y.join(S);
  u32 h = 0;
  for (int i = 0; i < steps && S.phase != "end"; i++) {
    if (i % 3 == 0) {
      const auto ev = S.drain();
      Json v[2] = {S.view(0), S.view(1)};
      const string text = Json::array({v[0], v[1], arr(ev[0]), arr(ev[1]), raw(S)}).dump();
      if (show == i) { printf("%s\n", text.c_str()); return 0; }
      h = fnv(text, h ? h : 2166136261u);
      if (show < 0) printf("%d %u\n", i, h);
      for (int p = 0; p < 2; p++) {
        if (human && !p) { if (v[0]["ph"].str == "prep") { Json j = Json::object(); j.set("sel", 1), j.set("ready", true), S.arrange(0, j); } else S.control(0, whim(S, v[0], rng)); continue; }
        auto q = (p ? y : x).think(v[p], 0.1);
        if (q.arrange) S.arrange(p, q.arrange);
        S.control(p, q.acts);
      }
    }
    S.step(1 / 30.0);
  }
  return 0;
}
