// 상점의 3D (js/desk3d.js): 구슬 주머니, 보유 구슬 받침, 유닛마다의 장착판. 그리는 것은 웹과 같은 C++ (tools/desk/desk.cpp) 다
// 누르기와 끌기는 메뉴의 단추가 그대로 맡는다. 여기서는 단추의 자리에 물건을 놓고, 그려진 홈의 자리에 단추를 맞춘다
#include "game.hpp"
#include "kit.hpp"
namespace {
namespace Kit {
#include "../../tools/desk/desk.cpp"
}
} // namespace
using D2D1::Matrix3x2F;
extern double (*nowMs)();

namespace Desk {
namespace {
constexpr int HAND = Kit::HAND, ROWS = Kit::ROWS, SLOTS = Kit::SLOTS, RIM = Kit::RIM;
using F3 = std::array<double, 3>;
using Dots = vector<std::pair<double, double>>;
constexpr F3 GOLD{1, 0.6, 0.2}, WHITE{1, 0.95, 0.85};
double span(double t, double a, double b) { return clampd((t - a) / (b - a)); }
double ease(double t) { return t * t * (3 - 2 * t); }
double out(double t) { return 1 - pow(1 - t, 3); }
F3 hotOf(int t) { const V3 h = A.orbs[t].hot; return {h.x, h.y, h.z}; }
F3 tintOf(int t) { const V3 h = A.orbs[t].tint; return {h.x, h.y, h.z}; }
F3 glowOf(int t) { const F3 a = tintOf(t), b = hotOf(t); return {clampd(a[0] * 0.7 + b[0] * 0.3), clampd(a[1] * 0.7 + b[1] * 0.3), clampd(a[2] * 0.7 + b[2] * 0.3)}; }
D2D1_COLOR_F rgb(const F3 &c, double a) { const auto v = [](double q) { return (float)(jround(255 * pow(clampd(q), 1 / 2.2)) / 255); }; return {v(c[0]), v(c[1]), v(c[2]), (float)clampd(a)}; }
D2D1_COLOR_F rgba(int r, int g, int b, double a) { return {r / 255.f, g / 255.f, b / 255.f, (float)clampd(a)}; }

// ------------------------------------------------ 상태
bool made = false, live = false, busy = true, dirty = true, shown = false;
El *box = nullptr;
ElP cv, fx;
Glass face, sheet;
GLuint multi = 0, rbs[2] = {};
double last = 0;
struct { double w = 0, h = 0, W = 0, H = 0; } size;
struct { Spot hand[HAND], rows[ROWS][SLOTS + 1]; double x, y, w, h, mx, my; Dots rim; } P;
State S;
struct Key { int t, id; };
vector<Key> keys;
bool rolled = false; // 받침에 처음 놓은 다음부터는 구슬이 굴러간다
int uid = 1;
struct Hold { int r, n, type; };
std::optional<Hold> hold; // 끼우는 장면이 붙들고 있는 홈
std::unordered_set<int> away; // 날아오는 중이라 비워 두는 받침의 자리
El *q(string_view sel) { return box->find(sel); }

// ------------------------------------------------ 자리
void places() {
  const float *f = Kit::places();
  const auto at = [&](int i) { return Spot{f[i], f[i + 1], f[i + 2]}; };
  for (int i = 0; i < HAND; i++) P.hand[i] = at(i * 3);
  for (int r = 0; r < ROWS; r++) for (int n = 0; n <= SLOTS; n++) P.rows[r][n] = at(HAND * 3 + (r * (SLOTS + 1) + n) * 3);
  f += HAND * 3 + ROWS * (SLOTS + 1) * 3;
  P.x = f[0], P.y = f[1], P.w = f[2] - f[0], P.h = f[3] - f[1], P.mx = f[4], P.my = f[5], P.rim.clear();
  for (int i = 0; i < RIM; i++) P.rim.emplace_back(f[12 + i * 2], f[13 + i * 2]);
}
double wideIn() { return jround(box->w - box->bor[1] - box->bor[3]); }
double tallIn() { return jround(box->h - box->bor[0] - box->bor[2]); }
/** 단추 b 를 홈 p 에 맞춘다 */
void seat(El *b, const Spot &p, El *host) {
  const Ui::Rect h = host->rect(), r = box->rect();
  const string s = fixed(p.r * 2, 1) + "px";
  b->style("left", fixed(p.x + r.x + box->bor[3] - h.x - host->bor[3], 1) + "px").style("top", fixed(p.y + r.y + box->bor[0] - h.y - host->bor[0], 1) + "px").style("width", s).style("height", s).style("--s", s);
}
void layout() {
  const Ui::Rect r = box->rect();
  const double w = wideIn(), h = tallIn();
  if (w <= 0 || h <= 0) return;
  size.w = w, size.h = h;
  const double k = std::min({std::max(Ui::doc.ratio, 1.3), 2.0, sqrt(2e6 / (w * h))});
  const int W = (int)jround(w * k), H = (int)jround(h * k);
  if (face.w != W || face.h != H || !multi) {
    face.drawn = true, face.mine(), face.size(W, H), cv->hold = face.bmp.get(), cv->glass = face.tex;
    if (!multi) glGenFramebuffers(1, &multi), glGenRenderbuffers(2, rbs);
    glBindFramebuffer(GL_FRAMEBUFFER, multi);
    for (int i = 0; i < 2; i++) glBindRenderbuffer(GL_RENDERBUFFER, rbs[i]), glRenderbufferStorageMultisample(GL_RENDERBUFFER, 4, i ? GL_DEPTH_COMPONENT24 : GL_RGBA8, W, H), glFramebufferRenderbuffer(GL_FRAMEBUFFER, i ? GL_DEPTH_ATTACHMENT : GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, rbs[i]);
    glBindFramebuffer(GL_FRAMEBUFFER, 0);
  }
  Kit::resize((float)w, (float)h);
  const auto put = [&](int i, El *e, double dy, const function<double(const Ui::Rect &)> &px) { const Ui::Rect b = e->rect(); Kit::desk_at(i, (float)(b.x - r.x - box->bor[3] + b.w / 2), (float)(b.y - r.y - box->bor[0] + b.h * (0.5 + dy)), (float)px(b)); };
  put(0, q("#b-draw"), 0, [](const Ui::Rect &b) { return std::min(b.w / 2.72, b.h / 2.62); });
  put(1, q("#bag"), 0.03, [](const Ui::Rect &b) { return b.w / 3.30; });
  for (int i = 0; i < ROWS; i++) put(2 + i, q("#fit")->kid(i), 0, [](const Ui::Rect &b) { return b.w / 3.86; });
  places();
  for (int i = 0; i < HAND; i++) seat(q("#bag")->kid(i), P.hand[i], q("#bag"));
  for (int i = 0; i < ROWS; i++) {
    El *n = q("#fit")->kid(i);
    int j = 0;
    for (El *b : n->all(".slot")) seat(b, P.rows[i][j++], n);
    seat(n->find(".bust"), P.rows[i][SLOTS], n);
  }
  dirty = true;
}
/** 홈의 자리 (창의 px). 받침은 spot(-1, 칸), 장착판은 spot(줄, 칸) */
Spot spot(int r, int n) {
  const Spot &p = r < 0 ? P.hand[n] : P.rows[r][n];
  const Ui::Rect b = box->rect();
  return {p.x + b.x + box->bor[3], p.y + b.y + box->bor[0], p.r};
}

// ------------------------------------------------ 명패: 구슬 뽑기 | 값
GLuint texture(int w, int h, const u8 *px, GLuint old = 0) {
  if (old) glDeleteTextures(1, &old);
  const Tex t = makeTex(w, h, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR_MIPMAP_LINEAR, GL_CLAMP_TO_EDGE, GL_LINEAR, px);
  glBindTexture(GL_TEXTURE_2D, t.id), glGenerateMipmap(GL_TEXTURE_2D);
  return t.id;
}
/** 금속에 새긴 글자: R = 또렷한 글자, G = 번진 글자 (높이) */
void engrave(double price) {
  static double was = -1;
  static GLuint sign = 0;
  if (was == price) return;
  was = price;
  constexpr int W = 1024, H = 256;
  static const Ref<ID2D1DeviceContext> c = Draw::context();
  static Ref<ID2D1SolidColorBrush> white;
  if (!white) c->CreateSolidColorBrush(D2D1::ColorF(D2D1::ColorF::White), white.out());
  const Ref<ID2D1Bitmap1> a = Draw::canvas(W, H), b = Draw::canvas(W, H);
  c->SetTarget(a.get()), c->BeginDraw(), c->SetTransform(Matrix3x2F::Identity()), c->Clear();
  const auto write = [&](const string &t, const char *family, int weight, double px, double cx, double cy, double wide = 1e4) {
    Ui::Flow f;
    f.family = family, f.weight = weight, f.fs = (float)px;
    const auto run = Ui::shape(f, t);
    D2D1_RECT_F ink{};
    const auto g = Ui::outline(*run);
    g->GetBounds(nullptr, &ink);
    const float k = (float)std::min(1.0, wide / run->w);
    c->SetTransform(Matrix3x2F::Scale(k, k) * Matrix3x2F::Translation((float)cx, (float)(cy - (ink.top + ink.bottom) / 2 * k)));
    Ui::glyphs(c.get(), *run, -run->w / 2, 0, white.get()), c->SetTransform(Matrix3x2F::Identity());
  };
  constexpr const char *HAN = "'Nanum Myeongjo', serif";
  write("보유 구슬", HAN, 800, 84, 512, 64);
  for (const int s : {-1, 1}) { // 글자 양옆의 가는 줄과 마름모
    const float x = 512.f + (s > 0 ? 212 : -382);
    c->FillRectangle({x, 64.5f, x + 170, 67.5f}, white.get());
    for (const auto &[d, r] : {std::pair{204.f, 9.f}, {386.f, 6.f}}) { const float m = 512 + s * d; c->FillGeometry(Ui::polygon({{m, 66 - r}, {m + r, 66}, {m, 66 + r}, {m - r, 66}}).get(), white.get()); }
  }
  write("구슬 뽑기", HAN, 800, 78, 250, 192, 400);
  c->FillRectangle({474, 152, 477, 232}, white.get());
  write(num(price), "Cinzel, 'Times New Roman', serif", 900, 92, 634, 190, 250);
  c->EndDraw(), c->SetTarget(b.get()), c->BeginDraw(), c->Clear();
  Ref<ID2D1Effect> blur;
  c->CreateEffect(CLSID_D2D1GaussianBlur, blur.out()), blur->SetInput(0, a.get()), blur->SetValue(D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION, 4.f), c->DrawImage(blur.get());
  c->EndDraw(), c->SetTarget(nullptr);
  const vector<u8> x = Draw::read(a.get(), W, H), y = Draw::read(b.get(), W, H);
  vector<u8> px(x.size());
  for (size_t i = 0; i < px.size(); i += 4) px[i] = x[i + 3], px[i + 1] = y[i + 3], px[i + 2] = 0, px[i + 3] = 255;
  sign = texture(W, H, px.data(), sign), Kit::textures(0, 0, 0, 0, 0, (int)sign);
}

// ------------------------------------------------ 주머니의 움직임
constexpr int N = 16; // 움직임의 마디: 0 닫힘 - 4 눌림 - 9 활짝 열림 - 16 다시 닫힘
using Pose = std::initializer_list<std::pair<double, double>>;
const Pose DRAW_POSE = {{0, 0}, {110, 1}, {210, 2}, {290, 3}, {360, 4}, {420, 5}, {480, 6}, {540, 7}, {620, 8}, {740, 9}, {1240, 10}, {1370, 11}, {1470, 12}, {1570, 13}, {1670, 14}, {1780, 15}, {1920, 16}};
const Pose PUT_POSE = {{0, 0}, {60, 3}, {130, 5}, {210, 7}, {290, 9}, {520, 10}, {600, 11}, {680, 12}, {770, 13}, {860, 14}, {950, 15}, {1060, 16}};
const Pose OPEN = {{0, 0}, {4, -0.12}, {6, 0.5}, {9, 1}, {10, 1}, {13, 0.4}, {16, 0}};
const Pose PRESS = {{0, 0}, {2, 0.55}, {4, 1}, {6, -0.55}, {8, 0.15}, {10, 0}, {12, 0.45}, {14, -0.2}, {16, 0}};
namespace T { constexpr double rise = 380, clear = 800, face = 1040, fly = 1500, land = 1840, end = 2200; }
/** 끼우기의 마디 (ms). 소리와 엔진(desk.cpp 의 row_seat)이 같은 값을 쓴다 */
namespace SEAT { constexpr double open = 90, hover = 330, drop = 430, land = 500, lock = 700, hub = 900, end = 1240; }
double pose(const Pose &k, double t) {
  for (const auto *p = k.begin() + 1; p < k.end(); p++) if (t < p->first) return mix(p[-1].second, p->second, span(t, p[-1].first, p->first));
  return (k.end() - 1)->second;
}
double f = 0, hi = 0;
struct { double open = 0, press = 0, glow = 0; } body;
struct { bool on = false; double from = 0, to = 0, t0 = 0, ms = 1; } leaning;
int mood = 0;
void pose3(double at, double glow) { body = {pose(OPEN, at), pose(PRESS, at), glow}, dirty = true; }
void still() { pose3(f, 0.3 * std::max(0.0, pose(OPEN, f))); }
/** 마우스를 올리거나 구슬을 끌어 오면 입구가 열리고, 떠나면 닫힌다 */
void lean(double to, double ms) { leaning = {true, f >= N ? 0 : f, to, nowMs(), ms}; }
void leanStep(double t) {
  if (!leaning.on) return;
  const double k = clampd((t - leaning.t0) / leaning.ms);
  f = mix(leaning.from, leaning.to, ease(k));
  if (k == 1) { leaning.on = false; if (leaning.to == N) f = 0; }
  still();
}

// ------------------------------------------------ 장면을 그릴 투명한 판
struct Bit { double x, y, vx, vy, ttl, r; F3 c; double life = 0; };
struct At { double x, y, w, h, mx, my, R, last = 0; Dots rim; vector<Bit> bits; }; // 주머니의 상자, 입구, 뽑힌 구슬의 반지름
struct Job { double t0, end; function<void(At &, double)> draw; function<void()> done; At at; };
std::unique_ptr<Job> job;
/** 접시 둘레의 빛: 뽑을 수 있음 < 마우스를 올림 < 끌어 온 구슬을 기다림 */
void light() {
  const El *b = q("#b-draw");
  const bool over = b->has("over"), hov = b->hover, drag = S.drag != -9;
  const int now = drag || hov;
  hi = over ? 1.7 : drag ? 1.1 : (S.draw ? 0.65 : 0) + (hov ? 0.45 : 0);
  if (now != mood && !job) mood = now, lean(now ? 9 : N, now ? 380 : 500);
}
void finish() {
  if (!job) return;
  const auto me = std::move(job);
  fx->remove(), f = 0, mood = 0, still();
  if (me->done) me->done();
}

/** 장면을 그리는 붓 */
struct Ink {
  Ref<ID2D1DeviceContext> c;
  Ref<ID2D1SolidColorBrush> solid;
  Ref<ID2D1StrokeStyle> round;
  Matrix3x2F base;
  void open() {
    if (c) return;
    c = Draw::context(), c->CreateSolidColorBrush(D2D1::ColorF(0), solid.out());
    Draw::d2d->CreateStrokeStyle(D2D1::StrokeStyleProperties(D2D1_CAP_STYLE_ROUND, D2D1_CAP_STYLE_ROUND, D2D1_CAP_STYLE_ROUND, D2D1_LINE_JOIN_ROUND), nullptr, 0, round.out());
  }
  void lighter(bool on) { c->SetPrimitiveBlend(on ? D2D1_PRIMITIVE_BLEND_ADD : D2D1_PRIMITIVE_BLEND_SOURCE_OVER); }
  ID2D1Brush *of(const D2D1_COLOR_F &q) { solid->SetColor(q); return solid.get(); }
  Ref<ID2D1GradientStopCollection1> stops(std::initializer_list<D2D1_GRADIENT_STOP> v) {
    Ref<ID2D1GradientStopCollection1> s;
    c->CreateGradientStopCollection(v.begin(), (UINT32)v.size(), D2D1_COLOR_SPACE_SRGB, D2D1_COLOR_SPACE_SRGB, D2D1_BUFFER_PRECISION_8BPC_UNORM, D2D1_EXTEND_MODE_CLAMP, D2D1_COLOR_INTERPOLATION_MODE_STRAIGHT, s.out());
    return s;
  }
  using Round = Ref<ID2D1RadialGradientBrush>;
  Round radial(std::initializer_list<D2D1_GRADIENT_STOP> v) { Round b; c->CreateRadialGradientBrush(D2D1::RadialGradientBrushProperties({0, 0}, {0, 0}, 1, 1), stops(v).get(), b.out()); return b; }
  Ref<ID2D1LinearGradientBrush> linear(double x0, double y0, double x1, double y1, std::initializer_list<D2D1_GRADIENT_STOP> v) { Ref<ID2D1LinearGradientBrush> b; c->CreateLinearGradientBrush(D2D1::LinearGradientBrushProperties({(float)x0, (float)y0}, {(float)x1, (float)y1}), stops(v).get(), b.out()); return b; }
  /** 가운데가 (x, y), 반지름이 r 인 번짐으로 원을 채운다 */
  void blot(const Round &b, double x, double y, double r, double a) {
    if (a <= 0.004 || r <= 0) return;
    b->SetTransform(Matrix3x2F::Scale((float)r, (float)r) * Matrix3x2F::Translation((float)x, (float)y)), b->SetOpacity((float)clampd(a));
    c->FillRectangle(D2D1::RectF((float)(x - r), (float)(y - r), (float)(x + r), (float)(y + r)), b.get());
  }
  void halo(double x, double y, double r, const F3 &col, double a) {
    static std::unordered_map<unsigned, Round> kept; // 빛깔마다 한 번만 만든다
    const D2D1_COLOR_F q = rgb(col, 1), m = {q.r, q.g, q.b, 0.35f}, o = {q.r, q.g, q.b, 0};
    Round &b = kept[(unsigned)(q.r * 255) << 16 | (unsigned)(q.g * 255) << 8 | (unsigned)(q.b * 255)];
    if (!b) b = radial({{0, q}, {0.42f, m}, {1, o}});
    blot(b, x, y, r, a);
  }
  void ring(double x, double y, double r, double w, const F3 &col, double a, double squash = 1) {
    if (a <= 0.01 || r <= 0) return;
    for (const auto &[k, b] : {std::pair{3.2, 0.22}, {1.0, 1.0}}) c->DrawEllipse({{(float)x, (float)y}, (float)r, (float)(r * squash)}, of(rgb(col, a * b)), (float)(w * k));
  }
  /** 그림 b 의 네모 at 을 가운데 (x, y), 반지름 r 로. down = 위아래가 뒤집힌 그림 */
  void stamp(ID2D1Bitmap1 *b, const D2D1_RECT_F &at, double x, double y, double r, double a = 1, double turn = 0, bool down = false) {
    const D2D1_RECT_F to = D2D1::RectF((float)-r, (float)-r, (float)r, (float)r);
    c->SetTransform(Matrix3x2F::Scale(1, down ? -1.f : 1.f) * Matrix3x2F::Rotation((float)(turn * 180 / PI)) * Matrix3x2F::Translation((float)x, (float)y) * base);
    c->DrawBitmap(b, &to, (float)clampd(a), D2D1_INTERPOLATION_MODE_HIGH_QUALITY_CUBIC, &at), c->SetTransform(base);
  }
  void flat(int type, double x, double y, double r) {
    static const Draw::Pic *p = Draw::pic("assets/orbs-20.webp");
    if (!p) return;
    size_t m = 0;
    while (m + 1 < p->mip.size() && (p->w / 5 >> (m + 1)) >= r * 2 * base._11) m++;
    const D2D1_SIZE_F z = p->mip[m]->GetSize();
    const float w = z.width / 5, h = z.height / 4, u = (float)(type % 5) * w, v = (float)(type / 5) * h;
    stamp(p->mip[m].get(), {u, v, u + w, v + h}, x, y, r);
  }
  /** 살아 있는 유리 구슬. 대장간이 다른 장면을 그리는 중이거나 아주 작으면 납작한 그림 */
  void orb(int type, double x, double y, double r, double t, double yaw, double tilt, double lit) {
    ID2D1Bitmap1 *b = r > 15 ? (ID2D1Bitmap1 *)Forge::brush(type, yaw, tilt, t / 1000 + 2, lit) : nullptr;
    if (!b) return flat(type, x, y, r);
    const D2D1_SIZE_F z = b->GetSize();
    stamp(b, {0, 0, z.width, z.height}, x, y, r, 1, 0, true);
  }
  /** 구슬을 주머니 속에서 그린다: 입구의 앞자락이 구슬을 가린다 */
  void inside(const At &at, const function<void()> &draw) {
    vector<D2D1_POINT_2F> p{{-1e4f, (float)at.rim[0].second}};
    for (const auto &[x, y] : at.rim) p.push_back({(float)x, (float)y});
    for (const D2D1_POINT_2F &e : {D2D1_POINT_2F{1e4f, (float)at.rim.back().second}, {1e4f, -1e4f}, {-1e4f, -1e4f}}) p.push_back(e);
    c->PushLayer(D2D1::LayerParameters1(D2D1::InfiniteRect(), Ui::polygon(p).get(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE, Matrix3x2F::Identity(), 1, nullptr, D2D1_LAYER_OPTIONS1_NONE), nullptr);
    draw(), c->PopLayer();
  }
  void bits(At &at, double dt) {
    for (Bit &p : at.bits) {
      const double drag = 1 - std::min(0.5, dt * 0.0022);
      p.life += dt, p.x += p.vx * dt / 1000, p.y += p.vy * dt / 1000, p.vx *= drag, p.vy = p.vy * drag + dt * 0.11;
      const double a = 1 - p.life / p.ttl;
      if (a <= 0) continue;
      halo(p.x, p.y, p.r * 4.5, p.c, a * 0.9);
      c->DrawLine({(float)p.x, (float)p.y}, {(float)(p.x - p.vx * 0.022), (float)(p.y - p.vy * 0.022)}, of(rgba(255, 250, 235, a)), (float)(p.r * 0.9 * (0.4 + a)), round.get());
    }
    std::erase_if(at.bits, [](const Bit &p) { return p.life >= p.ttl; });
  }
  /** 입구에서 위로 뻗는 빛기둥. 번진 모습을 한 장 만들어 두고 진하기만 바꾼다 */
  void beam(const At &at, double a, double h) {
    if (a <= 0.01) return;
    static Ref<ID2D1Bitmap1> made;
    static double was[2] = {};
    constexpr double M = 28;
    const double w = at.w * 0.17, foot = at.h * 0.05, W = w * 4.6 + M * 2, H = h + foot + M * 2, k = base._11;
    if (!made || fabs(was[0] - w) > 0.5 || fabs(was[1] - h) > 0.5) {
      was[0] = w, was[1] = h;
      const Ref<ID2D1DeviceContext> d = Draw::context();
      const Ref<ID2D1Bitmap1> raw = Draw::canvas((int)ceil(W * k), (int)ceil(H * k));
      made = Draw::canvas((int)ceil(W * k), (int)ceil(H * k));
      const float x = (float)(W / 2), y = (float)(h + M), up = (float)M, dn = (float)(y + foot);
      d->SetTarget(raw.get()), d->BeginDraw(), d->Clear(), d->SetTransform(base);
      d->FillGeometry(Ui::polygon({{x - (float)w, dn}, {x - (float)(w * 2.3), up}, {x + (float)(w * 2.3), up}, {x + (float)w, dn}}).get(), linear(0, dn, 0, up, {{0, rgba(255, 206, 120, 0.36)}, {0.35f, rgba(214, 130, 255, 0.22)}, {1, rgba(140, 80, 255, 0)}}).get());
      d->EndDraw(), d->SetTarget(made.get()), d->BeginDraw(), d->Clear(), d->SetTransform(Matrix3x2F::Identity());
      Ref<ID2D1Effect> blur;
      d->CreateEffect(CLSID_D2D1GaussianBlur, blur.out()), blur->SetInput(0, raw.get()), blur->SetValue(D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION, 7.f), d->DrawImage(blur.get()), d->EndDraw();
    }
    const D2D1_SIZE_F z = made->GetSize();
    const float x = (float)(at.mx - W / 2), y = (float)(at.my - h - M);
    const D2D1_RECT_F to{x, y, x + (float)(z.width / k), y + (float)(z.height / k)};
    c->DrawBitmap(made.get(), &to, (float)clampd(a), D2D1_INTERPOLATION_MODE_LINEAR);
  }
  void rays(ID2D1Bitmap1 *img, double x, double y, double r, double a, double turn) {
    if (a <= 0.01 || r < 2) return;
    for (const double k : {1.0, -0.62}) stamp(img, {0, 0, 384, 384}, x, y, r, a * (k > 0 ? 0.8 : 0.55), turn * k + (k < 0 ? 1.3 : 0));
  }
} ink;
/** 구슬 뒤에서 도는 빛살: 부드러운 부채 무늬 한 장. 두 겹을 반대로 돌린다 */
Ref<ID2D1Bitmap1> fan(const F3 &col) {
  constexpr int Z = 384, n = 9;
  vector<std::pair<double, double>> s; // 각도의 자리와 진하기
  for (int i = 0; i < n; i++) {
    const double a = (i + 0.18 * sin(i * 2.9)) / n, w = (0.2 + 0.16 * fabs(sin(i * 1.7))) / n;
    s.emplace_back(clampd(a), 0), s.emplace_back(clampd(a + w), 0.5 + 0.4 * fabs(sin(i * 2.3))), s.emplace_back(clampd(a + w * 2), 0);
  }
  std::stable_sort(s.begin(), s.end(), [](const auto &a, const auto &b) { return a.first < b.first; });
  const D2D1_COLOR_F q = rgb(col, 1);
  vector<u8> px((size_t)Z * Z * 4);
  for (int y = 0; y < Z; y++) for (int x = 0; x < Z; x++) {
    const double dx = x + 0.5 - Z / 2, dy = y + 0.5 - Z / 2, r = hypot(dx, dy), g = (r - 30) / (Z / 2 - 30);
    double at = atan2(dy, dx) / TAU, v = s[0].second;
    if (at < 0) at += 1;
    for (size_t i = 1; i < s.size(); i++) if (at >= s[i - 1].first) v = at >= s[i].first ? s[i].second : mix(s[i - 1].second, s[i].second, span(at, s[i - 1].first, s[i].first));
    v *= g <= 0 ? 1 : g >= 1 ? 0 : g < 0.45 ? mix(1, 0.42, g / 0.45) : mix(0.42, 0, (g - 0.45) / 0.55);
    u8 *o = &px[((size_t)y * Z + x) * 4];
    o[0] = (u8)jround(q.b * v * 255), o[1] = (u8)jround(q.g * v * 255), o[2] = (u8)jround(q.r * v * 255), o[3] = (u8)jround(v * 255);
  }
  return Draw::canvas(Z, Z, px.data());
}
/** 불티 n 개. rad = 이만큼 떨어진 둘레에서 튀어 나간다. dir = 쏠리는 쪽, wide = 퍼지는 각 */
void spray(At &at, int n, double px, double py, const F3 &c, double v, double up = 0, double rad = 0, double dir = NAN, double wide = 6.283) {
  for (int i = 0; i < n; i++) {
    const double a = dir != dir ? dice() * 6.283 : dir + (dice() - 0.5) * wide, s = v * (0.35 + dice());
    Bit b{px + cos(a) * rad, py + sin(a) * rad, cos(a) * s, 0, 0, 0, c};
    b.vy = sin(a) * s - up * (0.5 + dice()), b.ttl = 380 + dice() * 600, b.r = 0.9 + dice() * 1.9;
    if (dice() < 0.45) b.c = GOLD;
    at.bits.push_back(b);
  }
}
void jobStep(double t) {
  if (!job) return;
  t = std::max(0.0, t - job->t0);
  if (t >= job->end || box->hidden) return finish();
  At &at = job->at;
  const Ui::Rect r = box->rect();
  const double ox = r.x + box->bor[3], oy = r.y + box->bor[0], k = std::min(1.5, Ui::doc.ratio);
  at.x = P.x + ox, at.y = P.y + oy, at.w = P.w, at.h = P.h, at.mx = P.mx + ox, at.my = P.my + oy, at.rim = P.rim;
  for (auto &[x, y] : at.rim) x += ox, y += oy;
  at.R = clampd(at.h * 0.27, 40, 74);
  const int W = (int)jround(Ui::doc.w * k), H = (int)jround(Ui::doc.h * k);
  sheet.mine();
  if (sheet.w != W || sheet.h != H) sheet.size(W, H), sheet.mine();
  fx->hold = sheet.bmp.get(), fx->glass = sheet.tex;
  ink.open(), ink.base = Matrix3x2F::Scale((float)k, (float)k);
  ink.c->SetTarget(sheet.bmp.get()), ink.c->BeginDraw(), ink.c->SetTransform(ink.base), ink.c->Clear(), ink.lighter(false);
  job->draw(at, t), at.last = t;
  ink.c->EndDraw(), ink.c->SetTarget(nullptr);
  if (fx->apart) sheet.theirs({{0, 0, (double)W, (double)H}}); else fx->paint();
}
void stage(double end, function<void(At &, double)> draw, function<void()> done) {
  leaning.on = false, job.reset(new Job{nowMs(), end, std::move(draw), std::move(done), {}});
  Ui::doc.body->append(fx), jobStep(job->t0);
}
bool can() { return made && live && !box->hidden; }

// ------------------------------------------------ 그리기
void paint(double t) {
  const double dt = std::min((t - last) / 1000, 0.1);
  last = t, dirty = false;
  Kit::bag((float)body.open, (float)body.press, (float)body.glow, (float)hi);
  Kit::screen = multi, glBlendEquation(GL_FUNC_ADD), glDepthFunc(GL_LESS);
  busy = Kit::frame((float)dt, face.w, face.h) != 0;
  face.theirs({});
  glBindFramebuffer(GL_READ_FRAMEBUFFER, multi), glBindFramebuffer(GL_DRAW_FRAMEBUFFER, face.fbo), glBlitFramebuffer(0, 0, face.w, face.h, 0, 0, face.w, face.h, GL_COLOR_BUFFER_BIT, GL_NEAREST);
  glBindFramebuffer(GL_FRAMEBUFFER, 0), glDisable(GL_BLEND), glDisable(GL_DEPTH_TEST), glDepthMask(GL_TRUE);
  if (!cv->apart) face.mine(), cv->paint();
  places();
}
} // namespace

// ------------------------------------------------ 밖에서 부르는 것
/** shop = 상점 창. 화면이 한가할 때 미리 준비해 두면 처음 열 때 멈칫하지 않는다 */
void load(El *shop) {
  if (made) return;
  box = shop, Kit::init(), Kit::make();
  for (int i = 0; i < ORBN; i++) { const F3 a = tintOf(i), b = hotOf(i); Kit::color(i, (float)(a[0] * 0.7 + b[0] * 0.3), (float)(a[1] * 0.7 + b[1] * 0.3), (float)(a[2] * 0.7 + b[2] * 0.3)); }
  int w, h;
  const vector<u8> px = Draw::pixels("assets/orbs-20-s.webp", w, h);
  if (w) Kit::textures((int)texture(w, h, px.data()), 5, 4, 0, 0, 0);
  glBindFramebuffer(GL_FRAMEBUFFER, 0);
  cv = Ui::make("canvas", "desk-canvas"), fx = Ui::make("canvas", "pouch-fx"), fx->upright = true;
  auto &all = Ui::doc.panes;
  all.insert(all.empty() ? all.end() : all.end() - 1, {cv, fx}); // 홈의 금속 판과 발동 카드 사이
  box->prepend(cv), box->add("d3"), made = true;
  if (!box->hidden) open();
}
void open() {
  if (!made || live) return;
  live = true, shown = false, keys.clear(), rolled = false, mood = 0, f = 0, still(), layout(), last = nowMs();
}
void close() { finish(), live = false, leaning.on = false, away.clear(), hold.reset(); }
void frame(double t) {
  if (!made || !live) return;
  if (size.W != Ui::doc.w || size.H != Ui::doc.h) finish(), size.W = Ui::doc.w, size.H = Ui::doc.h;
  if (size.w != wideIn() || size.h != tallIn()) layout();
  leanStep(t), jobStep(t);
  if (busy || dirty || job || t - last >= 32) paint(t); // 움직일 때는 매 장면, 가만히 있으면 초당 30장
}
void sync(State s) {
  S = std::move(s);
  if (!made) return;
  engrave(S.price);
  // 받침: 같은 구슬은 자리를 옮겨도 이어서 굴러가게 번호를 물려준다
  vector<Key> old = keys, fresh;
  for (const OrbAt &o : S.bag) {
    const auto i = std::find_if(old.begin(), old.end(), [&](const Key &k) { return k.id && k.t == o.t; });
    if (i == old.end()) fresh.push_back({o.t, uid++}); else fresh.push_back(*i), i->id = 0;
  }
  bool same = fresh.size() == keys.size();
  for (size_t i = 0; same && i < fresh.size(); i++) same = fresh[i].id == keys[i].id;
  if (!same) { Kit::hand_begin(); for (size_t i = 0; i < fresh.size(); i++) Kit::hand_put((int)i, fresh[i].id, fresh[i].t, !rolled); dirty = true; }
  keys = std::move(fresh), rolled = true;
  for (int i = 0; i < HAND; i++) Kit::hand_mark(i, (i == S.pick ? Kit::H_SEL : 0) | (q("#bag")->kid(i)->hover ? Kit::H_HOVER : 0) | (S.here ? 0 : Kit::H_LOCK) | (away.contains(i) || S.drag == i ? Kit::H_AWAY : 0));
  // 장착판
  const double blink = 0.95 + 0.4 * sin(nowMs() / 190);
  for (int i = 0; i < (int)S.rows.size(); i++) {
    const Row &r = S.rows[i];
    El *n = q("#fit")->kid(i);
    const auto slots = n->all(".slot");
    for (int j = 0; j < SLOTS; j++) {
      const bool h = hold && hold->r == i && hold->n == j, full = j < (int)r.o.size(), over = slots[j]->has("over"), next = r.can && ((int)r.o.size() < SLOTS ? j == (int)r.o.size() : true);
      Kit::row_orb(i, j, h ? hold->type : full && r.gone != j ? r.o[j].t : -1, shown && !h);
      const auto glow = [&](double a, double b, double c, double k) { Kit::row_glow(i, j, (float)a, (float)b, (float)c, (float)k); };
      const int tier = full ? D.orbs[r.o[j].t].tier : 0;
      if (h) glow(0, 0, 0, 0);
      else if (over || (r.on == j && r.gone != j)) glow(1, 0.82, 0.5, over ? 1.7 : 1.35);
      else if (next && S.pick >= 0) glow(1, 0.5, 0.1, n->has("over") ? 1.7 : (int)r.o.size() < SLOTS ? blink : 0.45 + blink * 0.2);
      else if (tier) tier > 1 ? glow(1, 0.55, 0.12, 0.42) : glow(0.2, 0.5, 1, 0.42);
      else glow(0, 0, 0, 0);
    }
    Kit::set_dim(2 + i, r.sel ? 0.42f : !S.here ? 0.6f : n->has("no") ? 0.5f : r.can && n->hover ? 1.18f : 1);
  }
  shown = true;
  Kit::set_dim(0, S.draw || job ? 1 : 0.55f), Kit::set_dim(1, S.here ? 1 : 0.6f), light();
}
std::optional<Spot> where(int r, int n) { return made && live ? std::optional(spot(r, n)) : std::nullopt; }
bool hides(int i) { return made && job && away.contains(i); }

/** 구슬 뽑기: 주머니가 꿈틀 -> 입구가 열리며 빛 -> 구슬이 돌며 솟아 앞을 보고 -> 받침의 i 번째 홈으로 날아간다 */
bool drawn(int type, const string &name, int i) {
  if (!can()) return false;
  finish(), away = {i};
  stage(T::end, [type, name, i, hot = hotOf(type), glow = glowOf(type), back = fan(glowOf(type)), burst = 0](At &at, double t) mutable {
    const double R = at.R, mx = at.mx, my = at.my, dt = t - at.last;
    const double lit = ease(span(t, 260, 560)) * (1 - ease(span(t, T::fly - 60, T::land + 40))), up = ease(span(t, T::rise, T::face)), hx = mx, hy = std::max(R * 1.5 + 34, my - R * 1.55);
    const double lift = span(t, T::rise, T::face + 40), fly = ease(span(t, T::fly, T::land));
    double px = mx + sin(up * 3.14) * R * 0.12, py = mix(my + R * 0.62, hy, ease(lift) + 0.075 * sin(PI * span(lift, 0.62, 1))) + sin(t * 0.004) * 1.5, r = mix(R * 0.4, R, ease(span(t, T::rise + 170, T::face))); // 입구에서 머뭇거리다 쑥 솟고, 끝에서 살짝 넘쳤다 돌아온다
    const Spot to = spot(-1, i);
    if (fly > 0) px = mix(hx, to.x, fly) + sin(fly * PI) * (to.x < hx ? -1 : 1) * 16, py = mix(hy, to.y, fly) - sin(fly * PI) * R * 0.5, r = mix(R, to.r, fly);
    const double yaw = (1 - out(span(t, T::rise, T::face + 180))) * -13.2 + fly * 6.283, tilt = 0.5 * (1 - up) + sin(fly * PI) * 0.4;
    const auto show = [&] { if (t >= T::rise && t < T::land) ink.halo(px, py, r * 2.1, glow, 0.5 * (0.55 + 0.45 * lit)), ink.orb(type, px, py, r, t, yaw, tilt, 0.55 + 0.45 * lit); };
    if (const double dim = ease(span(t, 640, 960)) * (1 - ease(span(t, T::fly + 60, T::land))); dim > 0) { // 구슬과 이름이 또렷하도록 뒤를 어둡게
      constexpr float in = 0.6f / 3.1f;
      static const Ink::Round shade = ink.radial({{in, rgba(7, 3, 18, 0.86)}, {in + 0.55f * (1 - in), rgba(7, 3, 18, 0.7)}, {1, rgba(7, 3, 18, 0)}});
      ink.blot(shade, hx, hy, R * 3.1, dim);
    }
    pose3(pose(DRAW_POSE, t), lit), ink.lighter(true);
    ink.halo(mx, my, at.w * 0.42, GOLD, 0.24 * lit), ink.beam(at, lit * (0.85 + 0.15 * sin(t * 0.03)), at.h * 1.1);
    ink.rays(back.get(), px, py, R * 2.8 * ease(span(t, 760, 1120)) * (1 - 0.5 * fly), ease(span(t, 760, 1060)) * (1 - ease(span(t, T::fly, T::fly + 190))), t * 0.0009), ink.lighter(false);
    if (t < T::clear) ink.inside(at, show); else show(); // 입구 앞자락은 솟는 구슬보다 앞
    ink.lighter(true);
    if (burst == 0 && t > 440) burst = 1, spray(at, 22, mx, my, glow, 60, 120);
    if (burst == 1 && t > T::face - 40) burst = 2, spray(at, 28, px, py, glow, 130, 0, R * 0.96);
    if (fly > 0.02 && fly < 0.86) spray(at, 1, px, py, glow, 20);
    ink.halo(px, py, R * 2.5, hot, 0.36 * span(t, T::face - 60, T::face + 20) * (1 - span(t, T::face + 20, T::face + 260))); // 앞을 본 순간 한 번 번쩍
    if (t >= T::land) {
      away.erase(i);
      const double k = span(t, T::land, T::end - 60);
      if (burst == 2) burst = 3, spray(at, 16, to.x, to.y, glow, 70, 0, to.r);
      ink.halo(to.x, to.y, to.r * 2.6, hot, 0.7 * (1 - k) * (1 - k)), ink.ring(to.x, to.y, to.r * (1 + 1.1 * out(k)), 2.4 * (1 - k) + 0.3, hot, 0.9 * (1 - k));
    }
    ink.bits(at, dt), ink.lighter(false);
    const double say = ease(span(t, T::face - 40, T::face + 130)) * (1 - span(t, T::fly - 20, T::fly + 130));
    if (say <= 0) return;
    const double ty = hy - R - 17 - (1 - say) * 6;
    Ui::Flow w;
    w.family = "'Nanum Myeongjo', serif", w.weight = 800, w.fs = (float)jround(R * 0.42);
    const auto run = Ui::shape(w, name);
    const Ui::Em e = Ui::emOf(w);
    const auto g = Ui::outline(*run);
    const double x = hx - run->w / 2, y = ty + (e.up - e.down) / 2;
    const auto fill = ink.linear(0, ty - R * 0.22 - y, 0, ty + R * 0.22 - y, {{0, rgba(255, 250, 240, 1)}, {0.55f, rgba(246, 221, 162, 1)}, {1, rgba(192, 138, 58, 1)}});
    fill->SetOpacity((float)say);
    ink.c->SetTransform(Matrix3x2F::Translation((float)x, (float)y) * ink.base), ink.c->DrawGeometry(g.get(), ink.of(rgba(6, 2, 14, 0.9 * say)), 5, ink.round.get()), ink.c->FillGeometry(g.get(), fill.get()), ink.c->SetTransform(ink.base);
  }, [i] { away.erase(i); });
  return true;
}

/** 판 구슬이 주머니로 돌아간다. from = 떠나는 자리 */
bool sold(int type, std::optional<Spot> from) {
  if (!can() || !from) return false;
  finish();
  stage(1080, [type, from = *from, tint = tintOf(type), hot = hotOf(type), hit = false](At &at, double t) mutable {
    const double mx = at.mx, my = at.my, k = span(t, 0, 470), e = ease(k), top = std::min(from.y, my - at.h * 0.45); // 위로 살짝 떴다가 입구로 떨어진다
    const double px = mix(from.x, mx, ease(span(k, 0, 0.8))), py = (1 - e) * (1 - e) * from.y + 2 * (1 - e) * e * top + e * e * (my + at.h * 0.1), r = mix(from.r * 1.05, at.w * 0.066, e), lit = sin(PI * span(t, 120, 900));
    pose3(pose(PUT_POSE, t), lit);
    ink.lighter(true), ink.halo(mx, my, at.w * 0.36, GOLD, 0.4 * lit), ink.lighter(false);
    const auto orb = [&] { if (k < 1) ink.halo(px, py, r * 1.9, tint, 0.5), ink.flat(type, px, py, r); };
    if (k < 0.55) orb(); else ink.inside(at, orb); // 떨어질 때는 입구의 앞자락 뒤로
    ink.lighter(true);
    if (k >= 1 && !hit) hit = true, spray(at, 18, mx, my, hot, 70, 110);
    ink.bits(at, t - at.last), ink.lighter(false);
  }, nullptr);
  return true;
}

/** 빼기: 장착판의 홈에서 떠올라 받침의 i 번째 홈에 내려앉는다 */
void loosed(int type, std::optional<Spot> from, int i) {
  if (!can() || !from) return;
  finish(), away = {i};
  constexpr double LAND = 420, END = 760;
  stage(END, [=, from = *from, hot = hotOf(type), glow = glowOf(type), hit = false](At &at, double t) mutable {
    const Spot to = spot(-1, i);
    const double e = ease(span(t, 0, LAND)), arc = sin(PI * e), px = mix(from.x, to.x, e), py = mix(from.y, to.y, e) - arc * to.r * 1.6, r = mix(from.r, to.r, e), k = span(t, LAND, END);
    if (t < LAND) ink.halo(px, py, r * 1.9, glow, 0.5), ink.orb(type, px, py, r, t, e * 6.283, 0.35 * arc, 0.95);
    else if (!hit) hit = true, away.erase(i), spray(at, 14, to.x, to.y, glow, 70, 0, to.r);
    ink.lighter(true);
    if (k > 0 && k < 1) ink.halo(to.x, to.y, to.r * 2.2, hot, 0.6 * (1 - k) * (1 - k)), ink.ring(to.x, to.y, to.r * (1 + out(k)), 2 * (1 - k) + 0.3, hot, 0.8 * (1 - k));
    ink.bits(at, t - at.last), ink.lighter(false);
  }, [i] { away.erase(i); });
}

/** 끼우기: 구슬이 날아와 홈 위에 뜨면 자물쇠가 펼쳐지고, 꽂히는 순간 여섯 발톱이 물어 비틀어 잠근다. old = 그 홈에 있던 구슬, back = 받침으로 돌아올 자리 */
bool fitted(int r, int n, int type, std::optional<Spot> from, int old, int back) {
  if (!can() || !from) return false;
  finish(), hold = Hold{r, n, old == type ? type : -1};
  if (back >= 0) away = {back};
  stage(SEAT::end, [=, from = *from, hot = hotOf(type), glow = glowOf(type), step = 0](At &at, double t) mutable {
    const double dt = t - at.last;
    const Spot to = spot(r, n);
    const double R = to.r, squash = 0.87;
    Kit::row_seat(r, n, (float)t, (float)glow[0], (float)glow[1], (float)glow[2]);
    const double wait = ease(span(t, SEAT::open, SEAT::hover)) * (1 - span(t, SEAT::land, SEAT::land + 60)), hit = span(t, SEAT::land - 8, SEAT::land) * exp(-std::max(0.0, t - SEAT::land) / 105), click = span(t, SEAT::lock - 8, SEAT::lock) * exp(-std::max(0.0, t - SEAT::lock) / 120);
    ink.lighter(true), ink.halo(to.x, to.y, R * 1.35, glow, 0.5 * wait), ink.lighter(false);
    const double fly = ease(span(t, 0, SEAT::hover)), drop = span(t, SEAT::drop, SEAT::land), fall = drop * drop, lift = fly * (1 - fall);
    if (old >= 0 && back >= 0) { // 헌 구슬은 빠져서 받침으로 돌아간다
      const double e = ease(span(t, 40, 460));
      const Spot b = spot(-1, back);
      if (e < 1) ink.flat(old, mix(to.x, b.x, e), mix(to.y, b.y, e) - sin(e * PI) * R * 1.4, mix(R, b.r, e)); else away.erase(back);
    }
    if (t < SEAT::land) {
      const double arc = sin(PI * fly), side = from.x < to.x ? 1 : -1, px = mix(from.x, to.x, fly) + side * arc * R * 0.35, py = mix(from.y, to.y, fly) - arc * R * 0.9 - lift * R * 0.2 + sin(t * 0.02) * R * 0.02 * lift, s = mix(from.r, R, fly) * (1 + 0.34 * lift);
      static const Ink::Round shade = ink.radial({{0, rgba(4, 1, 12, 0.62)}, {0.7f, rgba(4, 1, 12, 0.4)}, {1, rgba(4, 1, 12, 0)}});
      if (fly > 0.35) ink.blot(shade, to.x, to.y, R * (1.1 + 0.5 * lift), span(fly, 0.35, 1));
      ink.lighter(true), ink.halo(px, py, s * 1.9, glow, 0.42 + 0.3 * wait);
      if (fly > 0.05 && fly < 0.95) spray(at, 1, px, py, glow, 34, 0, s * 0.8);
      ink.lighter(false), ink.orb(type, px, py, s, t, (1 - fly) * -7.2 + fall * 0.5, 0.55 * arc + 0.16 * lift, 0.75 + 0.5 * wait);
    } else if (hold) hold.reset(), Kit::row_orb(r, n, type, 0), dirty = true;
    ink.lighter(true);
    if (step == 0 && t >= SEAT::land) step = 1, spray(at, 22, to.x, to.y, glow, 230, 0, R * 0.95), spray(at, 8, to.x, to.y, hot, 110, 0, R * 0.9);
    if (step == 1 && t >= SEAT::lock) { step = 2; for (int i = 0; i < 6; i++) spray(at, 3, to.x + sin(i * PI / 3) * R * 0.95, to.y - cos(i * PI / 3) * R * 0.95, WHITE, 140, 0, 0, i * PI / 3 - PI / 2, 1.5); }
    if (step == 2 && t >= SEAT::hub) step = 3, again(q("#fit")->kid(r), "hit"); // 기운이 닿은 유닛의 얼굴이 한 번 빛난다
    ink.halo(to.x, to.y, R * 2.3, hot, 0.6 * hit), ink.halo(to.x, to.y, R * 1.1, WHITE, 0.6 * hit * hit);
    const double k1 = span(t, SEAT::land, SEAT::land + 360), k2 = span(t, SEAT::lock, SEAT::lock + 300), sh = span(t, SEAT::lock - 20, SEAT::lock + 260);
    if (k1 > 0 && k1 < 1) ink.ring(to.x, to.y, R * (1 + 1.15 * out(k1)), 2.6 * (1 - k1) + 0.4, glow, 0.95 * (1 - k1), squash);
    if (k2 > 0 && k2 < 1) ink.ring(to.x, to.y, R * (1.05 + 0.42 * out(k2)), 2 * (1 - k2) + 0.4, WHITE, 0.8 * (1 - k2), squash);
    ink.halo(to.x, to.y, R * 1.9, GOLD, 0.45 * click);
    if (sh > 0 && sh < 1) { // 유리를 가로지르는 광택
      const double c = mix(-1.7, 1.7, sh) * R;
      const auto w = ink.linear(to.x + c - R * 0.5, to.y - R * 0.3, to.x + c + R * 0.5, to.y + R * 0.3, {{0, rgba(255, 255, 255, 0)}, {0.5f, rgba(255, 250, 236, 0.55 * sin(PI * sh))}, {1, rgba(255, 255, 255, 0)}});
      ink.c->FillEllipse({{(float)to.x, (float)to.y}, (float)(R * 0.96), (float)(R * 0.96)}, w.get());
    }
    ink.bits(at, dt), ink.lighter(false);
  }, [=] { Kit::row_seat(r, n, -1, 0, 0, 0), hold.reset(), away.erase(back); });
  return true;
}

/** 합성: 받침의 두 구슬이 떠올라 하나로 부딪치고, 더 밝은 구슬이 i 번째 홈에 내려앉는다 */
void fused(int type, std::optional<Spot> a, std::optional<Spot> b, int i) {
  if (!can() || !a || !b) return;
  finish(), away = {i};
  constexpr double HIT = 420, FALL = 620, END = 1000;
  stage(END, [=, a = *a, b = *b, hot = hotOf(type), glow = glowOf(type), step = 0](At &at, double t) mutable {
    const double x = (a.x + b.x) / 2, y = std::min(a.y, b.y) - a.r * 2.4, k = pow(ease(span(t, 0, HIT)), 1.4);
    const Spot to = spot(-1, i);
    if (t < HIT) for (const auto &[p, s] : {std::pair{a, 1}, {b, -1}}) {
      const double px = mix(p.x, x, k), py = mix(p.y, y, k) - sin(k * PI) * p.r * 0.8 * s;
      ink.halo(px, py, p.r * 1.8, glow, 0.5), ink.orb(type, px, py, p.r, t, s * t * 0.012, 0.3, 0.8 + k * 0.5);
    } else {
      const double e = ease(span(t, FALL, FALL + 180)), px = mix(x, to.x, e), py = mix(y, to.y, e), r = to.r * (1 + 0.45 * (1 - e) * out(span(t, HIT, HIT + 120)));
      if (e < 1) ink.halo(px, py, r * 2.2, glow, 0.7), ink.orb(type, px, py, r, t, (t - HIT) * 0.01, 0.2, 1.3); else away.erase(i);
    }
    ink.lighter(true);
    const double h = span(t, HIT, HIT + 380);
    if (step == 0 && t >= HIT) step = 1, spray(at, 34, x, y, glow, 220, 0, a.r * 0.8);
    if (h > 0 && h < 1) ink.halo(x, y, a.r * 4, hot, 0.8 * (1 - h) * (1 - h)), ink.ring(x, y, a.r * (1 + 2.2 * out(h)), 3 * (1 - h) + 0.4, hot, 1 - h);
    ink.bits(at, t - at.last), ink.lighter(false);
  }, [i] { away.erase(i); });
}
} // namespace Desk
