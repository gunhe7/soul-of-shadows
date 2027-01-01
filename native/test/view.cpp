// 몸짓과 효과의 견줌: 그리는 대신 무엇을 어디에 그리라고 했는지 모두 받아 적어 내보낸다 (견주는 쪽은 view.mjs)
// view <data.json 이 있는 폴더> <너비> <높이>    한 줄에 할 일 하나씩 읽고, 장면마다 [수의 개수][double ...] 를 쓴다
#include <fcntl.h>
#include <io.h>

#include <fstream>
#include <iostream>
#include <iterator>

#include "../src/render.hpp"
#include "../src/sound.hpp"
#include "../src/stage.hpp"
#include "../src/view.hpp"

static vector<double> out;
static double chance = 0;
static u32 fnv(std::string_view s) { u32 h = 2166136261u; for (const char c : s) h = (h ^ (u8)c) * 16777619u; return h; }
static void one(double v) { out.push_back(v); }
static void one(int v) { out.push_back(v); }
static void one(bool v) { out.push_back(v); }
static void one(const char *s) { out.push_back(fnv(s)); }
static void one(const string &s) { out.push_back(fnv(s)); }
static void one(V3 v) { one(v.x), one(v.y), one(v.z); }
/** [무엇, 수의 개수, 수 ...] */
template <class... T> static void rec(int tag, const T &...a) { one(tag); const size_t at = out.size(); one(0), (one(a), ...), out[at] = (double)(out.size() - at - 1); }

// ------------------------------------------------ 그리기
namespace R {
static vector<string> names;
int mesh(std::string_view n) { for (size_t i = 0; i < names.size(); i++) if (names[i] == n) return (int)i; names.emplace_back(n); return (int)names.size() - 1; }
void inst(int id, const Thing &o) { rec(1, names[id], o.x, o.y, o.z, o.s ? o.s : 1, o.c, o.seed, o.yaw, o.pitch, o.roll, o.sq ? o.sq : 1, o.flash, o.dz, o.real, o.ghost, o.crown, o.hot, o.kind, o.drag); }
void hero(int k, const Body &o, const float *b) { rec(2, k, o.x, o.y, o.z, o.s, o.c, o.seed, o.flash, o.dz, o.real, o.ghost, o.hot, o.sq); const size_t at = out.size(); one(20), one(BONES * 12); for (int i = 0; i < BONES * 12; i++) one((double)b[i]); (void)at; }
void quad(int m, int t, double x, double y, double z, double rot, double sx, double sy, V3 c, double a, double q0, double q1, double q2, double q3, double ex, double ey, double ez) { rec(3, m, t, x, y, z, rot, sx, sy, c, a, q0, q1, q2, q3, ex, ey, ez); }
bool near(double x, double, double z, double r) { return hypotv(x - View::N.cam.x, z - View::N.cam.z) < 24 + r; } // 두 쪽이 같은 것을 부르는지만 본다
void light(double x, double y, double z, V3 c, double k, double r) { rec(4, x, y, z, c, k, r); }
void frame(const Mood &m, GLuint) {
  rec(5, m.time, m.glow, m.night, m.altar, m.gray, m.hurt, m.shift, m.lid, m.altarCol, m.tint, m.flame);
  for (const V3 &s : m.spots) rec(6, s);
  rec(7, cam.eye, cam.at, cam.pitch, cam.lift);
  const auto &S = Wheel::S;
  rec(8, S.yaw, S.now, S.slot, S.lit, S.live, S.flare, S.stud, S.seatHole, S.seatT, S.seatGlow, S.show, S.lift);
  for (int h = 0; h < 7; h++) if (S.up[h]) rec(9, h, S.fly[h].x, S.fly[h].y, S.fly[h].z, S.fly[h].s);
}
} // namespace R

// ------------------------------------------------ 소리: 이름과 값 다섯
template <class... T> static void heard(const char *name, const T &...a) { rec(10, name, a...); }
namespace Sound {
#define S1(n, A) void n(A a) { heard(#n, a); }
#define S2(n, A, B) void n(A a, B b) { heard(#n, a, b); }
#define S3(n, A, B, C) void n(A a, B b, C c) { heard(#n, a, b, c); }
#define S4(n, A, B, C, E) void n(A a, B b, C c, E e) { heard(#n, a, b, c, e); }
#define S0(n) void n() { heard(#n); }
void slash(int k, int n, double p, double v, bool m) { heard("slash", k, n, p, v, m); }
void skill(const string &u, const char *s, double p, double v) { heard("skill", u, s, p, v); }
void soul(const string &w) { heard("soul", w); }
void fate(const string &w) { heard("fate", w); }
void beast(const string &a, int k, double p, double v) { heard("beast", a, k, p, v); }
S4(hit, bool, double, double, bool) S1(block, double) S3(charge, double, double, double) S2(daze, double, double) S0(level) S0(learn) S2(flash, double, double) S2(heal, double, double) S0(rally) S2(recall, double, double) S3(pop, double, double, bool)
S2(die, double, double) S2(rise, double, double) S2(thud, double, double) S2(puff, double, double) S2(crack, double, double) S3(orb, const char *, double, double) S2(tower, double, double) S0(aimed) S0(coreCrack) S2(burst, double, double) S4(towerFall, double, double, bool, bool)
S0(warn) S0(shift) S1(spin, double) S2(notch, double, double) S1(seat, int) S1(rite, const char *) S0(omen) S1(breach, double) S1(boon, bool) S1(take, bool) S2(warp, double, double) S1(gold, bool) S2(wave, bool, bool) S0(count) S0(fight) S1(over, bool) S1(equip, bool) S0(no)
} // namespace Sound

// ------------------------------------------------ 2D 그림판
static void one(const Style &s) {
  const auto col = [](const Color &c) { one(c.r), one(c.g), one(c.b), one(c.a); };
  if (!s.g) return col(s.c);
  one(s.g->x0), one(s.g->y0), one(s.g->x1), one(s.g->y1);
  for (const auto &[at, c] : s.g->stops) one(at), col(c);
}
Picture *picture(const string &file) { static std::unordered_map<string, Picture> all; Picture &p = all[file]; p.name = file, p.w = 1; return &p; }
struct Notes final : Canvas {
  void words(int op, const string &s, double x, double y, const Style &c) { rec(op, s, x, y, weight, px, (int)textAlign, (int)textBaseline, op == 31 ? lineWidth : 0, globalAlpha, c); }
  void size(int, int, double) override {}
  void save() override { rec(40); }
  void restore() override { rec(41); }
  void translate(double x, double y) override { rec(42, x, y); }
  void rotate(double a) override { rec(43, a); }
  void scale(double x, double y) override { rec(44, x, y); }
  void beginPath() override { rec(45); }
  void moveTo(double x, double y) override { rec(46, x, y); }
  void lineTo(double x, double y) override { rec(47, x, y); }
  void arc(double x, double y, double r, double a, double b, bool) override { rec(48, x, y, r, a, b); }
  void rect(double x, double y, double w, double h) override { rec(49, x, y, w, h); }
  void closePath() override { rec(50); }
  void fill() override { rec(51, fillStyle, globalAlpha); }
  void stroke() override { rec(52, strokeStyle, lineWidth, globalAlpha); }
  void clip() override { rec(53); }
  void fillRect(double x, double y, double w, double h) override { rec(54, x, y, w, h, fillStyle, globalAlpha); }
  void strokeRect(double x, double y, double w, double h) override { rec(55, x, y, w, h, strokeStyle, lineWidth, globalAlpha); }
  void clearRect(double, double, double, double) override {}
  void fillText(const string &s, double x, double y) override { words(30, s, x, y, fillStyle); }
  void strokeText(const string &s, double x, double y) override { words(31, s, x, y, strokeStyle); }
  double measure(const string &s) override { return s.size(); }
  void drawImage(const Picture *p, double a, double b, double c, double d, double x, double y, double w, double h) override { rec(56, p->name, a, b, c, d, x, y, w, h, globalAlpha); }
};

static Json read(const string &f) { std::ifstream s(f, std::ios::binary); const string t{std::istreambuf_iterator<char>(s), {}}; if (t.empty()) throw std::runtime_error("읽지 못함: " + f); return Json::parse(t); }
static View::More more(const Json &j) {
  View::More m;
  m.zoom = j["zoom"].n(1), m.fire = j["fire"].n(), m.range = (bool)j["range"], m.way = j["way"].n(), m.bare = (bool)j["bare"], m.dive = j["dive"].n();
  if (const Json &a = j["aim"]; a.kind == Json::Obj) m.aim = View::Aim{a["x"].n(), a["z"].n(), a["k"].str == "r"};
  if (const Json &a = j["look"]; a.kind == Json::Obj) m.look = View::Gaze{a["i"].i(-1), a["x"].n(), a["z"].n()};
  return m;
}
int main(int argc, char **argv) try {
  if (argc < 4) return 1;
  _setmode(_fileno(stdout), _O_BINARY);
  const string dir = argv[1];
  D.load(read(dir + "/data.json")), A.load(read(dir + "/art.json"));
  R::viewW = R::W = atoi(argv[2]), R::viewH = R::H = atoi(argv[3]);
  dice = [] { return chance; };
  Notes notes;
  View::init(&notes, [](const char *s) { rec(11, s); });
  std::ios::sync_with_stdio(false);
  SeenP now;
  for (string line; std::getline(std::cin, line);) {
    if (line.size() < 3) continue;
    const Json j = Json::parse(line);
    const string &op = j["op"].str;
    if (j.has("r")) chance = j["r"].n();
    if (op == "reset") View::reset(j["p"].i(), (bool)j["keep"]);
    else if (op == "hear") View::hear(j["e"]);
    else if (op == "move") View::moveTo(j["a"].i(), j["b"].i());
    else {
      if (op == "home") {
        View::Hall h{j["sel"].i(), j["mx"].n(), j["my"].n(), j["dive"].n(), j["side"].n()};
        for (int i = 0; i < TEAM; i++) h.orbs[i] = orbsOf(j["orbs"][i]);
        View::home(j["dt"].n(), h);
      } else {
        if (j.has("v")) now = std::make_shared<Seen>(Seen::of(j["v"]));
        View::frame(now, j["dt"].n(), more(j["more"]));
      }
      if (j.has("px")) rec(12, View::way(j["px"].n(), j["py"].n()), View::pickAt(j["px"].n(), j["py"].n()), View::inView(j["qx"].n(), j["qz"].n()));
      const double n = (double)out.size();
      fwrite(&n, 8, 1, stdout), fwrite(out.data(), 8, out.size(), stdout), fflush(stdout), out.clear();
    }
  }
  return 0;
} catch (const std::exception &e) { fprintf(stderr, "오류: %s\n", e.what()); return 1; }
