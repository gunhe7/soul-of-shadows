// 대장간 (js/forge.js): 홈의 금속 판과 글씨, 구슬 카드, 시작 로고. 그리는 것은 SHADOWS 의 C++ (tools/desk/forge.cpp) 를 그대로 쓴다
// (1) 메뉴에 놓인 것의 자리와 글자를 읽어 흑백 그림으로 넘기고 (2) 언제 다시 그릴지를 정한다
#include "game.hpp"
#include "kit.hpp"
#include <chrono>
#include <future>
namespace {
namespace Kit {
#include "../../tools/desk/forge.cpp"
}
} // namespace
using D2D1::Matrix3x2F;
using Ui::Rect;
using Ui::Shaped;
extern double (*nowMs)();

namespace Forge {
bool on = true;
namespace {
enum Fill { enamel, obsidian, parchment, sanctum, gold = 5, amber, night };
enum Mat { goldM, ivory, ink, metal, glowM };
using F3 = std::array<float, 3>;
constexpr F3 VIOLET{0.135f, 0.032f, 0.47f}, VIOLET_HOT{0.78f, 0.6f, 1.0f};
struct Team { F3 tint, hot; };
constexpr Team TEAMS[3] = {{{0.05f, 0.26f, 1.0f}, {0.5f, 0.82f, 1.0f}}, {{1.0f, 0.05f, 0.08f}, {1.0f, 0.58f, 0.36f}}, {{0.3f, 0.07f, 1.0f}, {0.8f, 0.62f, 1.0f}}}; // 셋째는 도감: 어느 편도 아닌 보랏빛
F3 f3(V3 v) { return {(float)v.x, (float)v.y, (float)v.z}; }
F3 times(F3 v, float k, float add = 0) { return {add + v[0] * k, add + v[1] * k, add + v[2] * k}; }

// ------------------------------------------------ 구슬의 빛깔과 문양
struct Look { F3 tint, hot; string s, f; int seed; };
Look artOf(const string &type) {
  for (int i = 0; i < ORBN; i++) if (A.orbs[i].id == type) return {f3(A.orbs[i].tint), f3(A.orbs[i].hot), A.orbs[i].s, A.orbs[i].f, i};
  if (type.starts_with("fate:")) for (int i = 0; i < 7; i++) if (type.substr(5) == A.fates[i].id) return {f3(A.fates[i].orb[0]), f3(A.fates[i].orb[1]), A.fates[i].s, A.fates[i].f, i};
  return type.ends_with("1") ? Look{{0.9f, 0.05f, 0.05f}, {1, 0.6f, 0.42f}, "", "", 0} : Look{{0.06f, 0.12f, 0.9f}, {0.6f, 0.72f, 1}, "", "", 0};
}

// ------------------------------------------------ 흑백 그림: 흰색으로 그린 것의 진하기만 쓴다
struct Pad {
  ID2D1DeviceContext *c;
  ID2D1Brush *b;
  Matrix3x2F M;
  ID2D1StrokeStyle *pen;
  void set() { c->SetTransform(M); }
  void move(double x, double y) { M = Matrix3x2F::Translation((float)x, (float)y) * M, set(); }
  void size(double x, double y) { M = Matrix3x2F::Scale((float)x, (float)y) * M, set(); }
  void fill(ID2D1Geometry *g) { c->FillGeometry(g, b); }
  void stroke(ID2D1Geometry *g, double w) { c->DrawGeometry(g, b, (float)w, pen); }
  void poly(std::initializer_list<std::pair<double, double>> p) { shape(vector<std::pair<double, double>>(p)); }
  void shape(const vector<std::pair<double, double>> &p) {
    vector<D2D1_POINT_2F> q;
    for (const auto &[x, y] : p) q.push_back({(float)x, (float)y});
    fill(Ui::polygon(q).get());
  }
  /** 네 갈래 별 */
  void star(double x, double y, double R, double r) {
    vector<std::pair<double, double>> p;
    for (int i = 0; i < 8; i++) { const double a = i * PI / 4 - PI / 2, q = i & 1 ? r : R; p.emplace_back(x + cos(a) * q, y + sin(a) * q); }
    shape(p);
  }
  void ellipse(double x, double y, double rx, double ry, double turn) { const Matrix3x2F was = M; M = Matrix3x2F::Rotation((float)(turn * 180 / PI)) * Matrix3x2F::Translation((float)x, (float)y) * M, set(), c->FillEllipse({{0, 0}, (float)rx, (float)ry}, b), M = was, set(); }
  void ring(double x, double y, double r, double w) { c->DrawEllipse({{(float)x, (float)y}, (float)r, (float)r}, b, (float)w); }
  void run(const Shaped &s, double x, double y) {
    if (s.runs.empty()) return;
    if (s.runs[0].em * M._22 < 200) return Ui::glyphs(c, s, (float)x, (float)((jround(y * M._22 + M._32) - M._32) / M._22), b); // 작은 글자는 메뉴의 글자와 같은 방식으로 (크롬도 그렇게 찍는다)
    const Matrix3x2F was = M;
    move(x, y), fill(Ui::outline(s).get()), M = was, set();
  }
};
using Sketch = function<void(Pad &)>;
struct Kept { int tex; bool used; };
std::unordered_map<string, Kept> cache;
// 카드를 찍을 때는 화면이 멈추지 않도록 나눠서 한다: 거리장은 다른 가닥이 재고, 한 장면에는 until 까지만 일한다
struct Brew { int w, h; std::future<vector<float>> px; };
std::unordered_map<string, Brew> brews;
double until = 0;     // 0 이면 그 자리에서 다 만든다
bool lacking = false; // 아직 덜 된 것이 있다
/** sketch 가 그린 흰 그림을 거리장으로. w, h = 화면의 점, k = 배율. 같은 글자는 다시 만들지 않는다 */
int relief(const string &key, double w, double h, double k, double bevel, int soft, const Sketch &sketch, double unit = 0) {
  const string id = cat(key, "|", jround(w), "x", jround(h), "@", fixed(k, 2), "|", bevel, "|", soft);
  if (const auto f = cache.find(id); f != cache.end()) { f->second.used = true; return f->second.tex; }
  if (until > 0) {
    const auto b = brews.find(id);
    if (nowMs() > until || (b != brews.end() && b->second.px.wait_for(std::chrono::seconds(0)) != std::future_status::ready)) { lacking = true; return 0; }
    if (b != brews.end()) { const int tex = Kit::reliefTex(b->second.w, b->second.h, b->second.px.get().data()); brews.erase(b), cache[id] = {tex, true}; return tex; }
  }
  static Ref<ID2D1DeviceContext> c = Draw::context();
  static Ref<ID2D1SolidColorBrush> white;
  static Ref<ID2D1StrokeStyle> pen;
  if (!white) c->CreateSolidColorBrush(D2D1::ColorF(D2D1::ColorF::White), white.out()), Draw::d2d->CreateStrokeStyle(D2D1::StrokeStyleProperties(D2D1_CAP_STYLE_ROUND, D2D1_CAP_STYLE_ROUND, D2D1_CAP_STYLE_ROUND, D2D1_LINE_JOIN_ROUND), nullptr, 0, pen.out());
  const int W = std::max(4, (int)ceil(w * k)), H = std::max(4, (int)ceil(h * k));
  const Ref<ID2D1Bitmap1> b = Draw::canvas(W, H);
  c->SetTarget(b.get()), c->BeginDraw(), c->SetTransform(Matrix3x2F::Identity()), c->Clear();
  Pad pad{c.get(), white.get(), Matrix3x2F::Scale((float)(W / w), (float)(H / h)), pen.get()};
  pad.set(), sketch(pad), c->EndDraw(), c->SetTarget(nullptr);
  const vector<u8> px = Draw::read(b.get(), W, H);
  vector<u8> m((size_t)W * H);
  for (size_t i = 0; i < m.size(); i++) m[i] = px[i * 4 + 3];
  const auto fill = [m = std::move(m), W, H, bevel = (float)(bevel * k), soft, unit = (float)(unit * k)] { vector<float> to((size_t)W * H * 4); Kit::reliefFill(m.data(), W, H, bevel, soft, unit, to.data()); return to; };
  if (until > 0) { brews[id] = {W, H, std::async(std::launch::async, fill)}, lacking = true; return 0; }
  const int tex = Kit::reliefTex(W, H, fill().data());
  cache[id] = {tex, true};
  return tex;
}
/** 이번 장면에서 쓰지 않은 것을 버린다 */
void sweep() { std::erase_if(cache, [](auto &q) { if (q.second.used || q.first.starts_with("keep:")) { q.second.used = false; return false; } Kit::drop(q.second.tex); return true; }); }

// ------------------------------------------------ 그림판
struct Pane {
  ElP el;
  Glass g;
  /** 상자 안에 놓고 크기를 맞춘다. box = 그릴 자리 (화면의 점) */
  void mount(El &host, const Rect &box, double cap) {
    if (!el) el = Ui::make("canvas", "forge-canvas");
    if (el->parent != &host) host.prepend(el);
    const Rect at = host.rect();
    el->style("left", cat(box.x - at.x - host.bor[3], "px")).style("top", cat(box.y - at.y - host.bor[0], "px")).style("width", cat(box.w, "px")).style("height", cat(box.h, "px"));
    size(box.w, box.h, std::min({std::max(Ui::doc.ratio, 1.5), 2.0, sqrt(cap / (box.w * box.h))}));
  }
  void size(double w, double h, double k) {
    const int W = std::max(2, (int)jround(w * k)), H = std::max(2, (int)jround(h * k));
    g.drawn = true;
    if (W != g.w || H != g.h) g.mine(), g.size(W, H);
    el->hold = g.bmp.get(), el->glass = g.tex, scale = k;
  }
  double scale = 1;
  void begin() { g.theirs({}), Kit::screen = g.fbo, glBlendEquation(GL_FUNC_ADD); }
  void end() {
    glDisable(GL_BLEND), glBindFramebuffer(GL_FRAMEBUFFER, 0);
    if (!el->apart) g.mine(), el->paint(); // 메뉴에 섞어 그리는 동안에는 그 자리를 다시 칠한다
  }
};
Pane hall, stage; // 홈, 그 밖의 장면(카드와 로고)
Rect O{0, 0, 1, 1};
double K = 1;
std::optional<std::pair<double, double>> center; // 카드의 가운데. 있으면 좌표가 이 점 기준
double px(double x) { return x - (center ? center->first : O.x + O.w / 2); }
double py(double y) { return (center ? center->second : O.y + O.h / 2) - y; }
double texK() { return std::min(std::max(K * 1.35, 1.6), 3.0); }

// ------------------------------------------------ 조각
struct Rest { int group = 0; double delay = 0, z = 0, pulse = 0; };
Kit::Piece &fresh(int kind, const Rest &o) {
  Kit::Piece &q = *(Kit::Piece *)Kit::params();
  q.kind = (float)kind, q.alpha = 1, q.d[3] = 0.0000035f, q.group = (float)o.group, q.delay = (float)o.delay, q.z = (float)o.z, q.pulse = (float)o.pulse;
  return q;
}
void put(float (&to)[4], const F3 &v) { for (int i = 0; i < 3; i++) to[i] = v[i]; }
void put(float (&to)[4], double a, double b = 0, double c = 0, double d = 0) { to[0] = (float)a, to[1] = (float)b, to[2] = (float)c, to[3] = (float)d; }
using F4 = std::array<double, 4>;
struct Plate { double u = 1; int fill = obsidian, beads = 0; double cx = 10, cy = 10; F4 glow{}; double shadow = 0.7; F3 tint = VIOLET, hot = VIOLET_HOT; double circle = 0; int edge = 0; double seed = NAN, pad = 34; Rest at; }; // cx 가 음수면 둥근 판
/** 화면의 상자 r 에 판을 놓는다 */
int plate(const Rect &r, const Plate &o) {
  const double hw = r.w / 2, hh = r.h / 2;
  Kit::Piece &q = fresh(Kit::K_PLATE, o.at);
  q.x = (float)px(r.x + hw), q.y = (float)py(r.y + hh), q.hw = (float)(hw + o.pad), q.hh = (float)(hh + o.pad);
  put(q.a, hw, hh, o.cx, o.cx < 0 ? 0 : o.cy), put(q.b, o.u, o.fill, o.beads, o.edge), put(q.c, o.glow[0], o.glow[1], o.glow[2], o.glow[3]), put(q.tint, o.tint), put(q.hot2, o.hot);
  q.d[0] = (float)(o.seed == o.seed ? o.seed : dice()), q.d[1] = (float)o.circle, q.d[2] = (float)o.shadow;
  return Kit::add();
}
struct Carve { int mat = goldM; double bevel = 3; int soft = 1; double rim = 0, shadow = 0.7, ox = 1.5, oy = -2.5, blur = 3, slope = 1; F4 glow{}; double pad = NAN, k = NAN; F3 tint{0.1f, 0.045f, 0.012f}, hot{1, 0.9f, 0.7f}; double seed = 0.3, detail = NAN; Rest at; };
/** 돋을새김 하나. sketch 는 상자의 왼쪽 위가 (0, 0) */
int carve(const string &key, const Rect &r, const Sketch &sketch, const Carve &o) {
  const double pad = o.pad == o.pad ? o.pad : ceil(std::max({o.rim + o.blur + 5, o.glow[3] * 2.6, 6.0})), k = o.k == o.k ? o.k : texK(), w = r.w + pad * 2, h = r.h + pad * 2;
  const int tex = relief(key, w, h, k, o.bevel, o.soft, [&](Pad &c) { c.move(pad, pad), sketch(c); });
  Kit::Piece &q = fresh(Kit::K_RELIEF, o.at);
  q.tex = (float)tex, q.x = (float)px(r.x + r.w / 2), q.y = (float)py(r.y + r.h / 2), q.hw = (float)(w / 2), q.hh = (float)(h / 2);
  put(q.a, o.mat, o.rim, k, o.shadow), put(q.b, o.ox, o.oy, o.blur, o.slope), put(q.c, o.glow[0], o.glow[1], o.glow[2], o.glow[3]), put(q.tint, o.tint), put(q.hot2, o.hot);
  q.d[0] = (float)o.seed, q.d[1] = (float)(o.detail == o.detail ? o.detail : r.h > 50 ? 1 : 0.35);
  return Kit::add();
}
struct Line { std::shared_ptr<const Shaped> run; double size, base; Rect r; };
/** 요소 안의 글을 줄마다 읽는다 */
vector<Line> linesOf(El &of) {
  vector<Line> out;
  const auto counts = [&](const El *t) { for (const El *q = t; q; q = q->parent) { if (q == &of) return true; if (q->tag.starts_with("::")) return false; } return false; };
  const function<void(El &)> go = [&](El &e) {
    if (!e.shown) return;
    if (!e.line.empty()) {
      const Rect at = e.rect();
      const double k = e.w > 0 ? at.w / e.w : 1;
      for (const Ui::Piece &p : e.line) if (p.run && !p.run->runs.empty() && counts(p.el)) {
        const Ui::Flow &f = p.el->now ? p.el->f() : p.el->parent->f();
        const Ui::Metrics m = Ui::metrics(f);
        out.push_back({p.run, f.fs, m.asc, {at.x + p.x * k, at.y + (p.base - m.asc - e.scroll) * k, p.w * k, (m.asc + m.desc) * k}});
      }
    }
    for (const ElP &q : e.kids) if (q->isText()) { if (q->anon) go(*q->anon); } else go(*q);
  };
  El *from = &of;
  while (!from->boxed && from->op) from = from->op;
  go(*from);
  return out;
}
using Ids = vector<int>;
void also(Ids &to, const Ids &more) { to.insert(to.end(), more.begin(), more.end()); }
struct Text { double bevel = 0.075, rim = 0.03; Carve o; bool plainBlur = true, plainOff = true; };
double two(double v) { return jround(v * 100) / 100; }
/** 글자를 돋을새김으로 */
Ids text(El *e, const Text &t) {
  Ids ids;
  if (!e) return ids;
  for (const Line &l : linesOf(*e)) {
    Carve o = t.o;
    if (t.bevel >= 0) o.bevel = std::max(1.1, two(l.size * t.bevel)), o.rim = two(l.size * t.rim); // 음수면 적은 그대로 쓴다
    if (t.plainBlur) o.blur = std::max(1.6, l.size * 0.07);
    o.ox = l.size * 0.03, o.oy = -std::max(1.0, l.size * 0.05);
    string key = "t:";
    for (const auto &r : l.run->runs) { key += cat((size_t)r.face, " ", (double)r.em, ":"); for (size_t i = 0; i < r.g.size(); i++) key += cat((int)r.g[i], ",", jround(r.adv[i])); }
    ids.push_back(carve(key, l.r, [&](Pad &c) { c.run(*l.run, 0, l.base); }, o));
  }
  return ids;
}
Text say(double bevel, double rim, int mat = goldM) { Text t; t.bevel = bevel, t.rim = rim, t.o.mat = mat; return t; }
/** 선 그림을 돋을새김으로 */
Ids icon(El *svg, double bevel, double rim) {
  if (!svg || !svg->shown) return {};
  const Rect r = svg->rect();
  string key = "i:";
  for (El *q : svg->all("path, circle")) key += q->attr("d") + q->attr("cx") + q->attr("cy") + q->attr("r");
  Carve o;
  o.bevel = bevel, o.rim = rim;
  return {carve(key, r, [&](Pad &c) { Ui::etch(c.c, c.M, *svg, r.w, r.h), c.set(); }, o)};
}

// ------------------------------------------------ 시작 로고
Ui::Flow font(const char *family, double size) { Ui::Flow f; f.family = family, f.weight = 800, f.fs = (float)size; return f; }
struct Logo { int tex; double w, h, hw, hh, k, fs, base, split; };
/** lw = SHADOWS 글자 줄의 너비. 제목 위에 SOUL OF 를 얹는다 */
Logo logoMask(double lw, double k) {
  const double fs = lw / 5.05, pad = fs * 0.22, w = lw + pad * 2, up = fs * 0.66, h = fs + up + pad * 2, base = pad + up + fs * 0.93;
  k = std::min(k, 2100 / w);
  const auto row = [](Pad &c, double size, const char *text, double gap, double cx, double y, double width = 0) {
    const Ui::Flow f = font("Cinzel, 'Times New Roman', serif", size);
    vector<std::pair<std::shared_ptr<const Shaped>, double>> all;
    double total = -size * gap;
    for (const char *p = text; *p; p++) { const auto run = Ui::shape(f, string(1, *p)); all.emplace_back(run, run->w + size * gap), total += all.back().second; }
    const double q = width ? width / total : 1;
    const Matrix3x2F was = c.M;
    c.move(cx, y), c.size(q, q);
    double at = -total / 2;
    for (const auto &[run, adv] : all) c.run(*run, at, 0), at += adv;
    c.M = was, c.set();
    return total * q;
  };
  const int tex = relief("soul", w, h, k, fs * 0.075, 1, [&](Pad &c) {
    const double m = w / 2, y = pad + fs * 0.5;
    row(c, fs, "SHADOWS", 0.05, m, base, lw);
    const double half = row(c, fs * 0.5, "SOUL OF", 0.15, m, y) / 2 + fs * 0.24, mid = y - fs * 0.17; // 별과, 끝으로 갈수록 가늘어지는 금줄 사이의 SOUL OF
    for (const int s : {-1, 1}) c.star(m + s * half, mid, fs * 0.13, fs * 0.036), c.poly({{m + s * (half + fs * 0.18), mid - fs * 0.026}, {m + s * lw * 0.485, mid}, {m + s * (half + fs * 0.18), mid + fs * 0.026}});
  });
  return {tex, w, h, w / 2, h / 2, k, fs, base, 1 - (base + fs * 0.12) / h};
}
/** 로고를 화면의 (cx, 글자 밑줄 y) 에 놓는다 */
void logo(double cx, double y, double lw, double delay) {
  const Logo m = logoMask(lw, texK());
  Kit::Piece &q = fresh(Kit::K_LOGO, {0, delay});
  q.tex = (float)m.tex, q.x = (float)px(cx), q.y = (float)py(y - m.base + m.hh), q.hw = (float)m.hw, q.hh = (float)m.hh;
  put(q.a, m.hw, m.hh, m.k, 1), put(q.b, 0, 1.4, m.fs * 0.10, m.fs * 0.055), put(q.c, 0.2, 0.1, 0.03, m.fs * 0.11);
  q.d[0] = (float)(539 / (lw / 2 + m.fs * 0.22)), q.d[1] = 1.06f;
  Kit::add();
}

// ------------------------------------------------ 구슬
int glyph(const string &type) {
  const Look a = artOf(type);
  constexpr double n = 384;
  return relief("keep:orb:" + type, n, n, 1, 0, 0, [&](Pad &c) {
    c.size(n / 24, n / 24), c.move(12, 12), c.size(0.94, 0.94), c.move(-12, -12);
    if (!a.s.empty()) c.stroke(Ui::path(a.s).get(), 2.3);
    if (!a.f.empty()) c.fill(Ui::path(a.f).get());
  }, n / 2);
}

// ------------------------------------------------ 그리는 때
enum class Mode { none, home, card, intro } mode = Mode::none;
double drawn = 0, gap = 0;
void start(Mode m) { mode = m, drawn = nowMs(), gap = 0, Kit::warm(Kit::K_RELIEF); }
void draw(Pane &p, double dt) { p.begin(), Kit::frame((float)dt, p.g.w, p.g.h), p.end(); }

// ================================================ 홈
constexpr const char *HOOD = "M50 0C61 7 73 20 77 36C80 48 79 56 85 62C100 69 110 82 115 106H-15C-10 82 0 69 15 62C21 56 20 48 23 36C27 20 39 7 50 0ZM50 23C39 28 32 38 32 50C32 62 39 69 50 73C61 69 68 62 68 50C68 38 61 28 50 23ZM50 79L43 106H57ZM22 74L7 106H15ZM78 74L93 106H85Z";
struct Button { ElP el; Ids ids; float hot = 0; };
struct { bool on = false, first = true, rest = false; vector<Button> parts; double awake = 0, queued = 0, mx = 0, my = 0; int news = 0; string sign; } hm;
void wake(double ms) { hm.awake = std::max(hm.awake, nowMs() + ms), gap = 0; }
vector<El *> among(El &host, string_view sel) { auto v = host.all(sel); std::erase_if(v, [](El *e) { return !e->shown; }); return v; }
Rect wider(const Rect &r, double l, double t, double rt, double b) { return {r.x - l, r.y - t, r.w + l + rt, r.h + t + b}; }
/** 다시 놓아야 하는지를 가늠하는 글: 보이는 것들의 자리와 글 */
string signOf(El &host) {
  string s;
  for (El *e : host.all(".lb-side, .lb-top, .lb-panel, .lb-play, .lb-tab, .logo-en, .tagline, .v-play, .v-btn, .v-round, .section-title, .rk-name, .mode-card")) if (e->shown) {
    const Rect r = e->rect();
    s += cat(jround(r.x * 4), ",", jround(r.y * 4), ",", jround(r.w * 4), ",", jround(r.h * 4), e->has("on") ? "!" : ";");
    if (e->has("v-round")) { for (El *q : e->all("path")) s += q->attr("d"); } else if (!e->has("lb-side") && !e->has("lb-top")) s += e->words();
  }
  return s;
}
void layout() {
  El &host = *$("#home");
  if (!host.shown) return;
  const Rect box = host.rect();
  if (box.w <= 0) return;
  center.reset(), O = box;
  hall.mount(host, box, 4e6), K = hall.scale;
  Kit::begin(Kit::S_FLAT, (float)box.w, (float)box.h, 0), hm.parts.clear();
  const bool small = box.h < 700;
  int n = 0;
  const auto lag = [&] { return hm.first ? 0.05 * n++ : 0; };
  const auto all = [&](El *e, Ids ids) { hm.parts.push_back({e->shared_from_this(), std::move(ids)}); };
  // 위쪽 메뉴 띠와 오른쪽 기둥: 화면 밖까지 걸친 큰 판이라 안쪽 테두리만 보인다
  for (El *e : among(host, ".lb-side")) plate(wider(e->rect(), 0, 40, 40, 40), {.u = small ? 0.7 : 0.86, .fill = night, .cx = 0, .cy = 0, .shadow = 0.9, .seed = 0.63, .pad = 26});
  for (El *e : among(host, ".lb-top")) plate(wider(e->rect(), 40, 40, 40, 0), {.u = small ? 0.7 : 0.86, .fill = night, .cx = 0, .cy = 0, .shadow = 0.95, .seed = 0.31, .pad = 26});
  int i = 0;
  for (El *e : among(host, ".lb-panel")) plate(e->rect(), {.u = small ? 0.8 : 1, .fill = night, .beads = 1, .cx = 22, .cy = 22, .shadow = 0.85, .seed = 0.2 + i++ * 0.4});
  // 플레이: 화살 판과 왼쪽 끝에 물린 둥근 문장
  for (El *e : among(host, ".lb-play")) {
    const Rect r = e->rect();
    const double R = r.h * 0.69, cy = r.y + r.h / 2, s = R * 1.34;
    Ids id{plate(r, {.u = small ? 0.66 : 0.8, .fill = enamel, .cx = r.h * 0.36, .cy = r.h / 2, .glow = {0.13, 0.07, 0.025, 10}, .shadow = 0.9, .seed = 0.4})};
    id.push_back(plate({r.x - R, cy - R, R * 2, R * 2}, {.u = small ? 0.74 : 0.9, .fill = enamel, .beads = 1, .cx = -1, .glow = {0.15, 0.08, 0.03, 9}, .shadow = 1, .tint = {0.05f, 0.02f, 0.22f}, .seed = 0.12}));
    Carve o;
    o.bevel = R * 0.07, o.rim = 1, o.k = 3;
    id.push_back(carve(cat("med", jround(s)), {r.x - s / 2, cy - s / 2, s, s}, [&](Pad &c) {
      const Matrix3x2F was = c.M;
      c.move(s * 0.255, s * 0.16), c.size(s * 0.49 / 100, s * 0.49 / 100), c.fill(Ui::path(HOOD, true).get()), c.ellipse(41.5, 49, 6.4, 3.2, 0.38), c.ellipse(58.5, 49, 6.4, 3.2, -0.38);
      c.M = was, c.set();
      for (int q = 0; q < 4; q++) c.star(s / 2 + sin(q * PI / 2) * s * 0.455, s / 2 - cos(q * PI / 2) * s * 0.455, s * 0.05, s * 0.02);
    }, o));
    Text t = say(0.1, 0.044);
    t.o.detail = 0.5, t.o.k = 3, also(id, text(e, t)), all(e, id);
  }
  for (El *e : among(host, ".lb-tab")) {
    const bool on = e->has("on");
    const Rect r = e->rect();
    Text t = on ? say(0.09, 0.04) : say(0.08, 0.04, ivory);
    if (!on) t.o.tint = {0.5f, 0.3f, 1};
    Ids id = text(e, t);
    if (on) {
      const double w = r.w * 0.86;
      Carve o;
      o.bevel = 2.4, o.rim = 0.8, o.glow = {0.34, 0.18, 0.05, 7};
      id.push_back(carve(cat("tab", jround(w)), {r.x + (r.w - w) / 2, r.y + r.h - 15, w, 18}, [&](Pad &c) { for (const int d : {-1, 1}) c.poly({{w / 2 + d * 12, 7.6}, {w / 2 + d * w / 2, 9}, {w / 2 + d * 12, 10.4}}); c.star(w / 2, 9, 9, 3.6); }, o));
    }
    all(e, id);
  }
  for (El *e : among(host, ".logo-en")) { const Rect r = e->rect(); logo(r.x + r.w / 2, r.y + r.h * 0.84, r.w, lag()); }
  for (El *e : among(host, ".tagline")) { Text t = say(0.08, 0.05, ivory); t.o.shadow = 1, t.o.at.delay = lag(), text(e, t); }
  // 경쟁전 시작: 큰 단추. 양 끝에 보석이 물려 있다
  for (El *e : among(host, ".v-play")) {
    const Rect r = e->rect();
    const double d = lag();
    Ids id{plate(r, {.u = r.h > 60 ? 1 : 0.8, .fill = enamel, .beads = 1, .cx = r.w * 0.07, .cy = r.h / 2, .glow = {0.17, 0.09, 0.03, 14}, .shadow = 0.85, .seed = 0.4, .pad = 46, .at = {0, d}})};
    Text t = say(0.1, 0.044);
    t.o.slope = 0.9, t.o.detail = 0.5, t.o.k = 3, t.o.at.delay = d + 0.05, also(id, text(e, t));
    for (const double x : {r.x, r.x + r.w}) id.push_back(plate({x - 12, r.y + r.h / 2 - 12, 24, 24}, {.u = 0.36, .fill = enamel, .cx = 12, .cy = 12, .glow = {0.42, 0.17, 0.03, 9}, .tint = {1, 0.3f, 0.04f}, .hot = {1, 0.85f, 0.5f}, .seed = 0.7, .at = {0, d + 0.1}}));
    all(e, id);
  }
  for (El *e : among(host, ".v-btn")) {
    const Rect r = e->rect();
    Ids id{plate(r, {.u = r.h > 50 ? 0.68 : 0.58, .fill = enamel, .cx = 12, .cy = 12, .shadow = 0.8, .tint = {0.05f, 0.02f, 0.2f}, .seed = 0.55})};
    also(id, text(e, say(0.09, 0.045))), also(id, icon(e->find("svg"), 1.8, 0.8)), all(e, id);
  }
  for (El *e : among(host, ".v-round")) { Ids id{plate(e->rect(), {.u = 0.6, .beads = 1, .cx = -1, .seed = 0.2})}; also(id, icon(e->find("svg"), 2, 0.9)), all(e, id); }
  for (El *e : among(host, ".section-title, .rk-name")) { Text t = say(0.085, 0.045); t.o.at.delay = lag(), text(e, t); }
  i = 0;
  for (El *e : among(host, ".mode-card")) {
    const double d = lag();
    Ids id{plate(e->rect(), {.u = small ? 0.72 : 0.88, .fill = night, .beads = 1, .cx = 14, .cy = 14, .shadow = 0.85, .seed = 0.15 + i++ * 0.27, .at = {0, d}})};
    Text t = say(0.09, 0.045), m = say(0.07, 0.03, ivory);
    t.o.at.delay = m.o.at.delay = d + 0.04, also(id, text(e->find("b"), t)), also(id, text(e->find("small"), m)), all(e, id);
  }
  sweep();
  if (!hm.first) draw(hall, 3);
  hm.first = false, wake(1200);
}
void homely(double now) {
  El &host = *$("#home");
  if (hm.news != Ui::doc.news) { // 메뉴가 달라졌으면 자리와 글을 다시 살핀다
    hm.news = Ui::doc.news;
    if (string s = host.shown ? signOf(host) : hm.sign; s != hm.sign) hm.sign = std::move(s), hm.queued = now + 30;
  }
  if (hm.queued && now >= hm.queued) hm.queued = 0, layout();
  if (!host.shown) return;
  bool stirs = false;
  for (Button &b : hm.parts) {
    const float h = b.el->hover ? b.el->active ? 1.7f : 1.f : b.el->ring ? 1.f : 0.f;
    if (h != b.hot) { b.hot = h, stirs = true; for (const int i : b.ids) Kit::hot(i, h); }
  }
  if (stirs) wake(1200);
  if (const double x = Ui::mouseX(), y = Ui::mouseY(); x != hm.mx || y != hm.my) hm.mx = x, hm.my = y, center.reset(), O = host.rect(), Kit::light((float)px(x), (float)py(y) + 40, 230), wake(500);
  if (now - drawn < gap - 4) return;
  const double dt = std::min((now - drawn) / 1000, 0.1);
  drawn = now, draw(hall, dt), gap = now < hm.awake ? 0 : 32;
}

// ================================================ 카드
constexpr const char *VINE = "M4 70V22C4 11 11 4 22 4H70M12 60C12 44 17 40 26 41C34 42 34 54 26 53C21 52 22 46 26 47M60 12C44 12 40 17 41 26C42 34 54 34 53 26C52 21 46 22 47 26M14 32C15 21 21 15 32 14M20 40C22 28 28 22 40 20";
/** 카드 앞면: 금테, 구슬, 이름표, 설명. r = 카드의 상자, front = 조각마다 붙일 묶음 */
void cardFront(El &card, const string &type, const Rect &r, double u, bool small, double cut, int front) {
  const Look a = artOf(type);
  const auto at = [&](double z) { return Rest{front, 0, z}; };
  const double mx = r.x + r.w / 2, my = r.y + r.h / 2, inset = u * 11.6 + 1, vs = small ? 0.62 : 0.86;
  plate(r, {.u = u, .beads = 1, .cx = cut, .cy = cut, .shadow = 0, .seed = 0.35, .at = at(0)});
  const Rect vr{r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2}, name = card.find(".cc-name")->rect(), art = card.find(".cc-art")->rect(), kind = card.find(".cc-type")->rect(), desc = card.find(".cc-desc")->rect();
  plate(name, {.u = small ? 0.5 : 0.62, .fill = enamel, .cx = name.h * 0.32, .cy = name.h / 2, .tint = times(a.tint, 0.8f, 0.03f), .hot = a.hot, .seed = 0.8, .at = at(3)});
  plate(art, {.u = small ? 0.56 : 0.7, .fill = sanctum, .cx = 18, .cy = 18, .shadow = 0.9, .tint = a.tint, .hot = a.hot, .circle = std::min(art.w, art.h) * 0.445, .seed = 0.1, .at = at(2)});
  plate(desc, {.u = small ? 0.46 : 0.58, .fill = parchment, .shadow = 0.9, .seed = fmod(type.size() * 0.37, 1), .at = at(3)});
  plate(kind, {.u = small ? 0.32 : 0.4, .fill = enamel, .cx = kind.h * 0.4, .cy = kind.h / 2, .shadow = 1, .tint = times(a.tint, 0.35f, 0.02f), .hot = a.hot, .seed = 0.9, .at = at(5)});
  Carve v;
  v.bevel = 2.2, v.rim = 0.8, v.shadow = 0.9, v.at = at(6);
  carve(cat("vines", jround(vr.h)), vr, [&](Pad &c) {
    for (const auto &[sx, sy] : {std::pair{1, 1}, {-1, 1}, {1, -1}, {-1, -1}}) {
      const Matrix3x2F was = c.M;
      const double q = vs * (sy > 0 ? 1 : 0.62); // 아래쪽은 글을 가리지 않게 작게
      c.move(sx > 0 ? 0 : vr.w, sy > 0 ? 0 : vr.h), c.size(sx * q, sy * q), c.stroke(Ui::path(VINE).get(), 2.1), c.star(9, 9, 9, 3.4), c.M = was, c.set();
    }
  }, v);
  const double gem = small ? 7 : 9.5; // 옆구리와 위아래의 보석
  for (const auto &[gx, gy] : {std::pair{r.x + inset * 0.5, my}, {r.x + r.w - inset * 0.5, my}, {mx, r.y + inset * 0.5}, {mx, r.y + r.h - inset * 0.5}})
    plate({gx - gem, gy - gem, gem * 2, gem * 2}, {.u = 0.27, .fill = enamel, .cx = gem, .cy = gem, .glow = {a.tint[0] * 0.6, a.tint[1] * 0.6, a.tint[2] * 0.6, 7}, .tint = a.tint, .hot = a.hot, .pad = 22, .at = at(8)});
  if (!type.starts_with("unit:")) {
    const double R = std::min(art.w, art.h) * (small ? 0.35 : 0.345);
    Kit::Piece &g = fresh(Kit::K_GLOW, at(14));
    g.bill = 1, g.x = (float)px(art.x + art.w / 2), g.y = (float)py(art.y + art.h / 2), g.hw = g.hh = (float)(R * 2.1), g.a[0] = 4, put(g.tint, times(a.tint, 0.55f)), put(g.hot2, a.tint), Kit::add();
    const int tex = glyph(type);
    Kit::Piece &q = fresh(Kit::K_ORB, at(34));
    q.tex = (float)tex, q.type = (float)a.seed, q.bill = 1, q.x = (float)px(art.x + art.w / 2), q.y = (float)py(art.y + art.h / 2), q.hw = q.hh = (float)(R * 1.1), q.hot = q.hotT = 0.75f;
    put(q.a, 30, 0.5, 0, 4), put(q.c, 1.3 / (R * K)), put(q.tint, a.tint), put(q.hot2, a.hot), Kit::add();
  }
  Text n = say(0.09, 0.05, ivory), k = say(0.09, 0.04), d = say(-1, 0, ink);
  n.o.at = at(6), k.o.at = at(7), d.o.at = at(4), d.o.bevel = 0, d.o.soft = 0, d.o.rim = 0, d.o.shadow = 0, d.o.pad = 3, d.o.k = std::max(texK(), 2.4);
  text(card.find(".cc-name"), n), text(card.find(".cc-type"), k), text(card.find(".cc-desc"), d);
}
struct { double mx = 0, my = 0; } lean;
void build(El &host, const string &type, int side) {
  El &card = *host.find(".cutin-card");
  const Look a = artOf(type);
  const double iw = Ui::doc.w, ih = Ui::doc.h;
  const bool small = ih < 620 || iw < 620;
  center.reset(), O = {0, 0, iw, ih};
  stage.mount(host, O, 3.2e6), K = stage.scale;
  Kit::begin(Kit::S_CARD, (float)iw, (float)ih, 0);
  const Rect r = card.rect();
  const double mx = r.x + r.w / 2, my = r.y + r.h / 2, far_ = std::max(r.w, r.h), u = small ? 0.86 : 1.18, bh = small ? 74 : 112;
  { Kit::Piece &q = fresh(Kit::K_BAND, {Kit::G_BAND}); q.y = (float)py(my), q.hw = (float)(iw / 2 + 2), q.hh = (float)(bh + 60), put(q.a, iw / 2, bh, 1, 1), put(q.tint, TEAMS[side].tint), put(q.hot2, TEAMS[side].hot), Kit::add(); }
  Kit::card_at((float)px(mx), (float)py(my)), Kit::spark_color(a.tint[0], a.tint[1], a.tint[2], a.hot[0], a.hot[1], a.hot[2]);
  center = {mx, my};
  { Kit::Piece &q = fresh(Kit::K_GLOW, {Kit::G_BEHIND, 0.25}); q.hw = q.hh = (float)(far_ * 1.25), q.a[0] = 1, put(q.tint, times(a.tint, 0.8f)), put(q.hot2, a.hot), Kit::add(); }
  { Kit::Piece &q = fresh(Kit::K_GLOW, {Kit::G_BEHIND, 0.2}); q.hw = (float)(r.w / 2 + 150), q.hh = (float)(r.h / 2 + 150), put(q.a, 0, r.w / 2 - 8, r.h / 2 - 8, 34), put(q.tint, times(a.tint, 0.55f)), Kit::add(); }
  for (const double pulse : {0.0, 0.12}) { Kit::Piece &q = fresh(Kit::K_GLOW, {Kit::G_RING, 0, 0, pulse}); q.hw = q.hh = (float)(far_ * 1.1), q.a[0] = 2, put(q.tint, a.tint), put(q.hot2, a.hot), Kit::add(); }
  for (int i = 0; i < 8; i++) plate(r, {.u = u, .cx = 16, .cy = 16, .shadow = 0, .edge = 1, .pad = 2, .at = {Kit::G_SLAB, 0, 0, 1.35}});
  plate(r, {.u = u, .fill = enamel, .beads = 1, .cx = 16, .cy = 16, .seed = 0.6, .at = {Kit::G_BACK}}); // 뒷면
  const double s = r.w * 0.62;
  Carve o;
  o.bevel = s * 0.05, o.soft = 2, o.rim = 1.2, o.at.group = Kit::G_BACK;
  carve("cardback", {mx - s / 2, my - s / 2, s, s}, [&](Pad &c) { c.star(s / 2, s / 2, s * 0.48, s * 0.1); for (const double q : {0.3, 0.42}) c.ring(s / 2, s / 2, s * q, s * 0.022); }, o);
  cardFront(card, type, r, u, small, 16, Kit::G_FRONT);
  center.reset();
  for (El *e : host.all(".cutin-who small")) { Text t = say(0.08, 0.05, ivory); t.o.at = {Kit::G_SLIDE, 0.18}, t.o.shadow = 0.9, text(e, t); }
  for (El *e : host.all(".cutin-who b")) { Text t = say(0.085, 0.035); t.o.soft = 2, t.o.slope = 1.1, t.o.at = {Kit::G_SLIDE, 0.1}, t.o.blur = 7, t.plainBlur = false, t.o.shadow = 1, t.o.glow = {0.13, 0.07, 0.02, 12}, t.o.pad = 34, text(e, t); }
  sweep();
}

// ================================================ 로고
struct { ElP box; Show s{}; Later<void> skip, done; function<void()> onStart; double t0 = 0, quit = 0; std::optional<Logo> logo; } in;
void introLay() {
  const Rect box = in.box->rect();
  center.reset(), O = box, stage.mount(*in.box, box, 2.6e6), K = stage.scale;
  Kit::begin(Kit::S_FLAT, (float)box.w, (float)box.h, 0);
  in.logo = logoMask(std::min(box.w * 0.62, box.h * 1.3), K * 1.1);
}
void introAt(double t, double dt, double light) {
  const Logo &l = *in.logo;
  stage.begin(), Kit::intro((float)t, (float)dt, (float)in.s.hit, (float)in.s.swell, (float)light, l.tex, (float)l.hw, (float)l.hh, (float)l.k, (float)l.split, stage.g.w, stage.g.h), stage.end();
}
void introStep(double now) {
  const double dt = std::min((now - drawn) / 1000, 0.1);
  drawn = now;
  if (!in.t0) { in.t0 = now, in.box->add("play"); if (in.onStart) in.onStart(); }
  const double t = (now - in.t0) / 1000;
  if (in.skip.done() && !in.quit) in.quit = std::max(t, 0.001);
  const double out = in.quit ? (t - in.quit) / 0.28 : (t - in.s.end) / 0.6;
  introAt(t, dt, clampd(1 - out));
  if (out >= 1) mode = Mode::none, stage.el->remove(), in.done.ok(), in.box = nullptr;
}
} // namespace

// ------------------------------------------------ 밖에서 부르는 것
V3 tintOf(const string &type) { const F3 t = artOf(type).tint; return {t[0], t[1], t[2]}; }
static void ready() { static bool did = false; if (!did) did = true, Kit::init(), Ui::doc.panes.push_back(hall.el = Ui::make("canvas", "forge-canvas")), Ui::doc.panes.push_back(stage.el = Ui::make("canvas", "forge-canvas")); }
void home() {
  if (hm.on) return;
  ready(), Ui::settle();
  hm.on = true, hm.first = true, hm.news = 0, hm.queued = 0, hm.sign = signOf(*$("#home"));
  layout();
  if (hm.rest) homeRest(); else start(Mode::home);
}
/** 홈을 멈춘 그림으로 두고 자리를 비운다 (홈 위에 도감이 열렸을 때) */
void homeRest() {
  hm.rest = true;
  if (!hm.on) return;
  draw(hall, 3); // 나타나는 중이던 단추도 다 나온 모습으로
  if (mode == Mode::home) mode = Mode::none;
}
void homeWake() { if (hm.rest && (hm.rest = false, hm.on)) layout(), start(Mode::home); }
void homeEnd() {
  if (!hm.on) return;
  hm.on = false, hm.parts.clear(), hall.el->remove();
  if (mode == Mode::home) mode = Mode::none;
}
void size() { if (mode == Mode::intro) Ui::settle(), introLay(); }
void frame(double now) {
  if (mode == Mode::home) homely(now);
  else if (mode == Mode::intro) introStep(now);
  else if (mode == Mode::card) {
    if (const double x = Ui::mouseX(), y = Ui::mouseY(); x != lean.mx || y != lean.my) lean = {x, y}, Kit::tilt((float)((x / Ui::doc.w - 0.5) * 0.5), (float)((y / Ui::doc.h - 0.5) * 0.3));
    const double dt = std::min((now - drawn) / 1000, 0.1);
    drawn = now, draw(stage, dt);
  }
}
/** 카드 앞면을 그림 한 장으로 찍는다. 다른 장면이 그려지는 동안에는 기다린다 */
Later<void *> face(ElP card, string type) {
  ready();
  const auto there = [&] { Ui::settle(); return card->shown && card->w > 0; };
  static vector<Ref<ID2D1Bitmap1>> made;
  std::unordered_set<string> own;
  for (const auto &[id, c] : cache) own.insert(id);
  int w = 0, h = 0;
  for (int busy = 0;;) { // 쓸 조각이 다 될 때까지, 장면마다 조금씩
    co_await wait(mode == Mode::none ? 0 : 100);
    if (!there() || (mode != Mode::none && ++busy > 200)) { brews.clear(); co_return nullptr; }
    if (mode != Mode::none) continue;
    const Rect r = card->rect();
    constexpr double pad = 26;
    K = std::min(2.0, std::max(1.5, Ui::doc.ratio)), center.reset(), O = {r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2};
    w = (int)jround(O.w * K), h = (int)jround(O.h * K);
    Kit::begin(Kit::S_FLAT, (float)O.w, (float)O.h, 0), lacking = false, until = nowMs() + 3;
    plate(r, {.u = 0.92, .cx = 14, .cy = 14, .shadow = 0.9, .edge = 1, .pad = 24});
    cardFront(*card, type, r, 0.92, r.w < 300, 14, Kit::G_FIX), until = 0;
    if (!lacking) break;
  }
  const Tex t = makeTex(w, h, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE);
  const GLuint f = makeFbo({t.id});
  Kit::screen = f, glBlendEquation(GL_FUNC_ADD), Kit::frame(4, w, h), glDisable(GL_BLEND);
  vector<u8> px((size_t)w * h * 4), up(px.size());
  glBindFramebuffer(GL_FRAMEBUFFER, f), glPixelStorei(GL_PACK_ALIGNMENT, 1), glReadPixels(0, 0, w, h, GL_BGRA, GL_UNSIGNED_BYTE, px.data()), glBindFramebuffer(GL_FRAMEBUFFER, 0);
  for (int y = 0; y < h; y++) memcpy(&up[(size_t)y * w * 4], &px[(size_t)(h - 1 - y) * w * 4], (size_t)w * 4);
  glDeleteFramebuffers(1, &f), glDeleteTextures(1, &t.id);
  std::erase_if(cache, [&](auto &q) { if (own.contains(q.first) || q.first.starts_with("keep:") || q.first.starts_with("vines")) return false; Kit::drop(q.second.tex); return true; }); // 이 카드만 쓴 글자는 바로 버린다
  made.push_back(Draw::canvas(w, h, up.data()));
  co_return made.back().get();
}
void card(El &box, const string &type, int side) { ready(), Ui::settle(), build(box, type, side), lean = {Ui::mouseX(), Ui::mouseY()}, start(Mode::card); }
void cardLeave() { if (mode == Mode::card) Kit::leave(); }
void cardEnd() { if (mode == Mode::card) mode = Mode::none, stage.el->remove(); }
Later<void> intro(ElP box, Show s, Later<void> skip, function<void()> onStart) {
  ready(), Ui::settle();
  in.box = box, in.s = s, in.skip = skip, in.done = {}, in.onStart = std::move(onStart), in.t0 = in.quit = 0;
  introLay(), introAt(s.hit + 0.01, 0.02, 0), glFinish(), introLay(); // 셰이더를 준비하느라 멈추는 것을, 시계를 켜기 전 어둠 속에서 미리 겪는다
  start(Mode::intro);
  const Later<void> done = in.done;
  co_await done;
}
/** 돌고 있는 구슬 한 알. 다른 장면이 그려지는 중이면 null */
void *brush(int type, double yaw, double tilt, double t, double hot) {
  constexpr int N = 216;
  static Glass at[2]; // 한 장면에 둘까지 (합성)
  static int turn = 0;
  if (mode != Mode::none) return nullptr;
  ready(), turn ^= 1;
  Glass &g0 = at[turn];
  if (!g0.tex) g0.drawn = true, g0.size(N, N);
  g0.theirs({});
  const OrbArt &o = A.orbs[type];
  const int g = glyph(o.id);
  Kit::Piece &q = *(Kit::Piece *)Kit::params();
  put(q.tint, f3(o.tint)), put(q.hot2, f3(o.hot));
  Kit::screen = g0.fbo, glBlendEquation(GL_FUNC_ADD), Kit::orb_spin(type, g, (float)t, N, (float)yaw, (float)tilt, (float)hot), glDisable(GL_BLEND), glBindFramebuffer(GL_FRAMEBUFFER, 0), g0.mine();
  return g0.bmp.get();
}
} // namespace Forge
