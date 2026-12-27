// 대전 기록을 되짚어 보는 것(src/witness.cpp)을 시험한다: witness <game.pak> [정직한 판 수] [대전의 길이(초)] [첫 씨앗]
//   방장과 참가자를 한 프로그램 안에서 흉내 내 대전을 끝까지 돌린다. 정직한 대전은 맞다고 하고, 방장이 무엇이든 고치면 알아채야 한다
#include <atomic>
#include <chrono>
#include <mutex>
#include <random>
#include <thread>
#include "../src/game.hpp"
#include "../src/witness.hpp"

/** 방장이 하는 짓. smart = 속사정의 지문까지 정직한 셈에서 베껴 보내는, 프로그램을 통째로 고친 방장 */
struct Cheat { const char *name; std::function<void(Sim &, int)> f; bool smart = false; };
struct Told { string why; double age = 0, took = 0; size_t sent = 0, views = 0; int met = 0; bool felt = false; }; // felt = 반칙 때문에 정직한 셈과 달라졌다 (smart 면 참가자가 받은 것만)

static Told play(const Cheat &c, u32 seed, double fps) {
  const string name = c.name, sd = std::to_string(seed);
  std::mt19937 r(seed + 77);
  std::uniform_real_distribution<double> u(0, 1);
  const auto roll = [&] { return u(r); };
  Told o;
  const Witness::Oath host{Witness::sealOf("열쇠" + sd), Witness::sealOf("소금" + sd), ""}, guest{"", host.salt, Witness::sealOf(host.key)};
  Witness::Tape tape(host, Json::array({"나", "상대"}));
  Witness::Keeper keep(guest);
  const auto sim = tape.sim(), twin = c.f && name != "규칙의 수치를 고친다" ? tape.sim() : nullptr;
  Witness::Pulse pulse;
  Bot x(0, "보통", roll), y(1, "보통", roll);
  Sim aside(Json::array({"나", "상대"}), roll); // 컴퓨터 선수는 앉은 대전을 직접 건드리므로 (Brain::spells) 딴 자리에 앉히고, 사람처럼 조작만 보내게 한다
  x.join(aside), y.join(aside), aside.side[0].fly = aside.side[1].fly = 1;
  Ground way; // 방장이 참가자를 찾아가는 길
  int shots = 0, asked = 0;
  double botT = 0;
  const auto both = [&](const std::function<void(Sim &)> &f) { f(*sim); if (twin) f(*twin); };
  for (int i = 0; sim->phase != "over"; i++) {
    double dt = (0.7 + 0.6 * roll()) / fps;
    if (roll() < 0.001) dt += 0.1 * roll(); // 가끔 덜컥 걸린다
    if ((botT -= dt) <= 0) {
      botT = 0.1;
      auto p = x.think(sim->view(0), 0.1);
      auto q = y.think(sim->view(1), 0.1);
      if (sim->phase == "fight") { Json j = Json::object(); j.set("t", "aim"), j.set("a", roll() * 6), q.acts.push_back(j); } // 사람은 쉬지 않고 무언가를 누른다
      if (sim->phase == "fight" && sim->age > 25) { // 방장은 참가자가 조종하는 유닛에게 덤벼든다
        const Ent &a = sim->unit(0, sim->side[0].sel), &b = sim->unit(1, sim->side[1].sel);
        const auto act = [&](const char *t) -> Json & { Json j = Json::object(); j.set("t", t), p.acts.push_back(j); return p.acts.back(); };
        const double d = std::hypot(b.x - a.x, b.z - a.z);
        const Pt w = way.next(a.x, a.z, b.x, b.z);
        const double dx = w.x - a.x, dz = w.z - a.z, e = std::max(0.1, std::hypot(dx, dz));
        { Json &j = act("dir"); j.set("mx", d > 4 ? dx / e : 0), j.set("mz", d > 4 ? dz / e : 0); }
        if (d < 12) { Json &j = act("cast"); j.set("k", "q"), j.set("x", b.x), j.set("z", b.z); }
      }
      if (p.arrange) { const Json w = tape.act(0, "a", -1, p.arrange); both([&](Sim &s) { s.arrange(0, w); }); }
      if (!p.acts.empty()) { const Json w = tape.act(0, "c", -1, Json::array(p.acts)); both([&](Sim &s) { s.control(0, w.arr); }); }
      const bool drop = name == "참가자의 조작을 버린다" && sim->age > 30 && roll() < 0.1;
      const auto tell = [&](const char *what, const Json &m) {
        const Json got = Json::parse(m.dump());
        keep.sent(what, m);
        const int k = asked++;
        if (drop) return;
        const Json w = tape.act(1, what, k, got);
        both([&](Sim &s) { if (*what == 'a') s.arrange(1, w); else s.control(1, w.arr); });
      };
      if (q.arrange) tell("a", q.arrange);
      if (!q.acts.empty()) tell("c", Json::array(q.acts));
    }
    if (c.f && sim->phase == "fight") c.f(*sim, i);
    dt = tape.beat(dt);
    both([&](Sim &s) { Witness::advance(s, dt); });
    auto news = sim->drain();
    if (twin) { auto fair = twin->drain(); if (Json::array(fair[1]).dump() != Json::array(news[1]).dump()) o.felt = true; }
    const Sim &shown = c.smart ? *twin : *sim;
    if (twin && !c.smart && i % 64 == 0 && Witness::stamp(*sim) != Witness::stamp(*twin)) o.felt = true;
    if (const string d = tape.page(shown); !d.empty() && name != "기록을 건네지 않는다") keep.page(d), o.sent += d.size();
    if (!news[1].empty()) {
      Json e = Json::parse(Json::array(std::move(news[1])).dump());
      if (sim->phase == "over" && name == "승패를 바꿔 알린다") for (Json &j : e.arr) if (j["k"].str == "over") j.set("win", 1 - j["win"].i());
      keep.heard(e);
      if (sim->phase == "over") {
        Json w = tape.open(shown);
        o.sent += w["d"].str.size();
        if (name == "기록을 고쳐 쓴다") w.set("d", "AAAA" + w["d"].str.substr(4));
        if (name != "기록을 건네지 않는다") keep.open(w);
      }
    }
    if (pulse(dt)) { // 모습은 가끔 잃어버린다
      const int k = shots++;
      const Ent &e = sim->unit(0, sim->side[0].sel);
      if (sim->phase == "fight" && e.alive && sim->open(e) && sim->watched(1, e.x, e.z)) o.met++;
      if (roll() > 0.02) { const string v = sim->view(1).dump(); keep.saw(k, Json::parse(v)), o.views++; if (twin && k % 3 == 0 && v != twin->view(1).dump()) o.felt = true; }
    }
  }
  o.age = sim->age;
  const auto t = std::chrono::steady_clock::now();
  o.why = keep.check();
  o.took = std::chrono::duration<double>(std::chrono::steady_clock::now() - t).count();
  return o;
}

int main(int n, char **a) {
  Pack pack;
  if (n < 2 || !pack.open(std::wstring(a[1], a[1] + strlen(a[1])))) return printf("꾸러미를 열지 못함\n"), 1;
  D.load(pack.json("data.json"));
  const int honest = n > 2 ? atoi(a[2]) : 12;
  const double whole = D.rule.TIME;
  D.rule.TIME = n > 3 ? atof(a[3]) : 150;
  const u32 first = n > 4 ? (u32)atoi(a[4]) : 1;
  std::atomic<int> bad = 0;
  std::mutex says;
  const auto ok = [&](const string &what, bool yes, const string &more = "") { if (!yes) bad++; const std::lock_guard k(says); printf("%s  %s%s\n", yes ? "  맞음" : "✗ 틀림", what.c_str(), more.empty() ? "" : ("  (" + more + ")").c_str()), fflush(stdout); };
  { // 셈: 윈도우의 것과 끝자리 하나까지만 다르다
    std::mt19937_64 r(7);
    std::uniform_real_distribution<double> u(-1, 1);
    double worst = 0;
    for (int i = 0; i < 1000000; i++) {
      const double k = std::pow(10.0, u(r) * 3), y = u(r) * k, x = u(r), p = std::atan2(y, x), q = Exact::atan2(y, x), s = std::asin(x), t = Exact::asin(x);
      worst = std::max({worst, std::fabs(p - q) / std::max(1e-300, std::fabs(p)), std::fabs(s - t) / std::max(1e-300, std::fabs(s))});
    }
    const double z[] = {0.0, -0.0, 1, -1, 2, -2, INFINITY, -INFINITY};
    bool edge = true;
    for (double y : z) for (double x : z) { const double p = std::atan2(y, x), q = Exact::atan2(y, x); edge &= std::signbit(p) == std::signbit(q) && std::fabs(p - q) < 1e-15; }
    ok("각도 셈이 윈도우의 것과 같다", worst < 4.5e-16 && edge, cat("가장 큰 차이 ", worst * 1e16, "e-16"));
  }
  const auto me = [](Sim &s) -> Ent & { return s.unit(0, s.side[0].sel); };
  const vector<Cheat> list = {
    {"금화를 늘린다", [on = false](Sim &s, int) mutable { if (!on && s.age > 10) on = true, s.side[0].gold += 1; }},
    {"체력을 채운다", [me](Sim &s, int i) { if (i % 300 == 0) me(s).hp = me(s).max; }},
    {"쿨타임을 없앤다", [me](Sim &s, int) { me(s).cds[0] = 0; }},
    {"걸음을 빠르게 한다", [me](Sim &s, int) { Ent &u = me(s); u.x += u.mx * 0.002, u.z += u.mz * 0.002; }},
    {"탄창을 채운다", [me](Sim &s, int) { me(s).ammo = D.rule.AMMO; }},
    {"체력을 채우고 지문도 꾸민다", [me](Sim &s, int) { me(s).hp = me(s).max; }, true},
    {"쿨타임을 없애고 지문도 꾸민다", [me](Sim &s, int) { me(s).cds[0] = 0; }, true},
    {"걸음을 빠르게 하고 지문도 꾸민다", [me](Sim &s, int) { Ent &u = me(s); u.x += u.mx * 0.002, u.z += u.mz * 0.002; }, true},
    {"참가자의 조작을 버린다", nullptr},
    {"기록을 건네지 않는다", nullptr},
    {"기록을 고쳐 쓴다", nullptr},
    {"승패를 바꿔 알린다", nullptr},
  };
  // 여섯 가닥이 나눠 돌린다
  const double FPS[] = {60, 75, 144, 165, 240};
  std::atomic<int> turn = 0, fine = 0;
  std::atomic<double> slow = 0, big = 0;
  const auto work = [&] {
    for (int i; (i = turn++) < honest + (int)list.size();) {
      try {
        if (i < honest) {
          const Told t = play({"", nullptr}, first + i, FPS[i % 5]);
          if (t.why.empty()) fine++; else ok(cat("정직한 대전은 맞다고 한다: 씨앗 ", first + i, ", 초당 ", FPS[i % 5], "장면"), false, t.why);
          slow = std::max(slow.load(), t.took / t.age), big = std::max(big.load(), t.sent / 1024.0 / t.age);
        } else {
          Told t; // 반칙이 그 판에 아무 변화도 주지 못할 때가 있다 (기술을 한 번도 쓰지 않았다든지). 네 판까지 본다
          for (int k = 0; k < 4 && t.why.empty() && !t.felt; k++) t = play(list[i - honest], first + i + 100 * k, 90);
          if (list[i - honest].f && t.why.empty() && !t.felt) { ok(string(list[i - honest].name) + ": 네 판 모두 아무 변화도 주지 못했다", true); continue; }
          ok(string(list[i - honest].name) + ": 알아챈다", !t.why.empty(), t.why.empty() ? cat("모습 ", (double)t.views, ", 마주친 모습 ", t.met) : t.why);
        }
      } catch (const std::exception &e) { ok("돌아간다", false, e.what()); }
    }
  };
  vector<std::thread> crew;
  for (int i = 0; i < 6; i++) crew.emplace_back(work);
  for (auto &t : crew) t.join();
  ok(cat("정직한 대전 ", honest, "판을 모두 맞다고 한다"), fine == honest, cat("제한 시간 ", whole, "초를 다 싸우면 되짚는 데 많게는 ", std::round(slow * whole * 10) / 10, "초, 기록 ", std::round(big * whole), "KB"));
  { // 규칙표를 고친 방장. 규칙표는 하나뿐이라 따로 본다: 싸우는 동안에만 고쳐 두고, 되짚을 때는 원래대로
    const double was = D.kinds[1].dmg;
    Cheat c{"규칙의 수치를 고친다", [](Sim &, int) {}};
    struct Back { double v; ~Back() { D.kinds[1].dmg = v; } } back{was};
    c.f = [was](Sim &s, int) { D.kinds[1].dmg = s.age + 0.2 < D.rule.TIME ? was * 1.1 : was; };
    const Told t = play(c, first + 99, 60);
    D.kinds[1].dmg = was;
    ok(string(c.name) + ": 알아챈다", !t.why.empty(), t.why);
  }
  printf(bad ? "틀린 것 %d가지\n" : "모두 맞음\n", bad.load());
  return bad ? 1 : 0;
}
