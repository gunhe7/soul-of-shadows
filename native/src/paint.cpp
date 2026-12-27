// 웹의 2D 그림판을 Direct2D 로. 전장 위의 이름과 체력, 작은 지도가 여기에 그려진다
#include "panel.hpp"
#include <atomic>
#include <condition_variable>
#include <deque>
#include <mutex>
#include <thread>

using D2D1::Matrix3x2F;
static D2D1_COLOR_F ink(const Color &c, double a) { return {(float)c.r, (float)c.g, (float)c.b, (float)(c.a * a)}; }

Picture *picture(const string &file) {
  static std::unordered_map<string, Picture> all;
  auto [at, fresh] = all.try_emplace(file);
  if (fresh) if (Draw::Pic *p = Draw::pic(file)) at->second = {file, p->w, p->h, p};
  return &at->second;
}

void Board::size(int nw, int nh, double k) {
  if (!c) c = Draw::context(), c->CreateSolidColorBrush(D2D1::ColorF(0), solid.out());
  if (open) done();
  if (!given && (nw != w || nh != h || !own)) own = Draw::canvas(nw, nh);
  w = nw, h = nh, open = true;
  c->SetTarget(image()), c->BeginDraw(), c->SetTransform(Matrix3x2F::Identity()), c->Clear();
  M = Matrix3x2F::Scale((float)k, (float)k), c->SetTransform(M);
  path.clear(), stack.clear(), clips.clear();
  fillStyle = strokeStyle = "black", lineWidth = 1, globalAlpha = 1, roundJoin = roundCap = false, textAlign = Align::left, textBaseline = Base::alphabetic;
}
void Board::done() {
  if (!open) return;
  while (!clips.empty()) clips.back() ? c->PopLayer() : c->PopAxisAlignedClip(), clips.pop_back();
  c->EndDraw(), c->SetTarget(nullptr), open = false;
}
void Board::save() { stack.push_back({fillStyle, strokeStyle, lineWidth, globalAlpha, px, weight, family, textAlign, textBaseline, roundJoin, roundCap, M, clips.size()}); }
void Board::restore() {
  if (stack.empty()) return;
  Kept k = std::move(stack.back());
  stack.pop_back();
  while (clips.size() > k.clips) clips.back() ? c->PopLayer() : c->PopAxisAlignedClip(), clips.pop_back();
  fillStyle = std::move(k.fill), strokeStyle = std::move(k.stroke), lineWidth = k.line, globalAlpha = k.alpha, px = k.px, weight = k.weight, family = std::move(k.family), textAlign = k.ta, textBaseline = k.tb, roundJoin = k.rj, roundCap = k.rc, M = k.m;
  c->SetTransform(M);
}
void Board::translate(double x, double y) { M = Matrix3x2F::Translation((float)x, (float)y) * M, c->SetTransform(M); }
void Board::rotate(double a) { M = Matrix3x2F::Rotation((float)(a * 180 / PI)) * M, c->SetTransform(M); }
void Board::scale(double x, double y) { M = Matrix3x2F::Scale((float)x, (float)y) * M, c->SetTransform(M); }

// ------------------------------------------------ 길
void Board::beginPath() { path.clear(); }
void Board::moveTo(double x, double y) { path.push_back({'M', (float)x, (float)y}); }
void Board::lineTo(double x, double y) { path.push_back({path.empty() ? 'M' : 'L', (float)x, (float)y}); }
void Board::closePath() { path.push_back({'Z'}); }
void Board::rect(double x, double y, double rw, double rh) { path.push_back({'R', (float)x, (float)y, 0, (float)rw, (float)rh}); }
void Board::arc(double x, double y, double r, double a0, double a1, bool back) {
  if (!back && a1 - a0 >= TAU - 1e-9) a1 = a0 + TAU;
  else if (back && a0 - a1 >= TAU - 1e-9) a1 = a0 - TAU;
  else if (!back && a1 < a0) a1 = a0 + fmod(fmod(a1 - a0, TAU) + TAU, TAU);
  else if (back && a1 > a0) a1 = a0 - fmod(fmod(a0 - a1, TAU) + TAU, TAU);
  path.push_back({'A', (float)x, (float)y, (float)r, (float)a0, (float)a1, back});
}
Ref<ID2D1Geometry> Board::shape() {
  Ref<ID2D1PathGeometry1> g;
  Ref<ID2D1GeometrySink> s;
  Draw::d2d->CreatePathGeometry(g.out()), g->Open(s.out()), s->SetFillMode(D2D1_FILL_MODE_WINDING);
  bool on = false;
  D2D1_POINT_2F at{};
  const auto go = [&](D2D1_POINT_2F p) { if (!on) s->BeginFigure(p, D2D1_FIGURE_BEGIN_FILLED), on = true; else s->AddLine(p); at = p; };
  for (const Step &q : path) switch (q.k) {
    case 'M': if (on) s->EndFigure(D2D1_FIGURE_END_OPEN), on = false; go({q.x, q.y}); break;
    case 'L': go({q.x, q.y}); break;
    case 'Z': if (on) s->EndFigure(D2D1_FIGURE_END_CLOSED), on = false; break;
    case 'R': if (on) s->EndFigure(D2D1_FIGURE_END_OPEN), on = false; go({q.x, q.y}), go({q.x + q.a, q.y}), go({q.x + q.a, q.y + q.b}), go({q.x, q.y + q.b}), s->EndFigure(D2D1_FIGURE_END_CLOSED), on = false; break;
    case 'A': {
      const auto on_ = [&](double a) { return D2D1_POINT_2F{(float)(q.x + cos(a) * q.r), (float)(q.y + sin(a) * q.r)}; };
      go(on_(q.a));
      const double all = q.b - q.a;
      const int n = std::max(1, (int)ceil(std::fabs(all) / 3.1));
      for (int i = 1; i <= n; i++) s->AddArc({on_(q.a + all * i / n), {q.r, q.r}, 0, q.back ? D2D1_SWEEP_DIRECTION_COUNTER_CLOCKWISE : D2D1_SWEEP_DIRECTION_CLOCKWISE, D2D1_ARC_SIZE_SMALL});
      break;
    }
  }
  if (on) s->EndFigure(D2D1_FIGURE_END_OPEN);
  s->Close();
  return Ref<ID2D1Geometry>(std::exchange(g.p, nullptr));
}
Ref<ID2D1Brush> Board::brush(const Style &st) {
  if (!st.g) { solid->SetColor(ink(st.c, globalAlpha)); ID2D1Brush *b = solid.get(); b->AddRef(); return Ref<ID2D1Brush>(b); }
  const Gradient &g = *st.g;
  vector<D2D1_GRADIENT_STOP> v;
  for (const auto &[at, q] : g.stops) v.push_back({(float)at, ink(q, 1)});
  Ref<ID2D1GradientStopCollection1> sc;
  c->CreateGradientStopCollection(v.data(), (UINT32)v.size(), D2D1_COLOR_SPACE_SRGB, D2D1_COLOR_SPACE_SRGB, D2D1_BUFFER_PRECISION_8BPC_UNORM, D2D1_EXTEND_MODE_CLAMP, D2D1_COLOR_INTERPOLATION_MODE_STRAIGHT, sc.out());
  const D2D1_BRUSH_PROPERTIES p = D2D1::BrushProperties((float)globalAlpha);
  if (g.kind == Gradient::Radial) { Ref<ID2D1RadialGradientBrush> b; const float r = (float)std::max(1e-3, g.r1); c->CreateRadialGradientBrush(D2D1::RadialGradientBrushProperties({(float)g.x1, (float)g.y1}, {(float)(g.x0 - g.x1), (float)(g.y0 - g.y1)}, r, r), p, sc.get(), b.out()); return Ref<ID2D1Brush>(std::exchange(b.p, nullptr)); }
  Ref<ID2D1LinearGradientBrush> b;
  c->CreateLinearGradientBrush(D2D1::LinearGradientBrushProperties({(float)g.x0, (float)g.y0}, {(float)g.x1, (float)g.y1}), p, sc.get(), b.out());
  return Ref<ID2D1Brush>(std::exchange(b.p, nullptr));
}
ID2D1StrokeStyle *Board::pen() {
  static Ref<ID2D1StrokeStyle> all[4];
  auto &s = all[roundJoin + 2 * roundCap];
  if (!s) { const auto cap = roundCap ? D2D1_CAP_STYLE_ROUND : D2D1_CAP_STYLE_FLAT; Draw::d2d->CreateStrokeStyle(D2D1::StrokeStyleProperties(cap, cap, cap, roundJoin ? D2D1_LINE_JOIN_ROUND : D2D1_LINE_JOIN_MITER_OR_BEVEL, 10), nullptr, 0, s.out()); }
  return s.get();
}
static bool ringed(double a, double b) { return std::fabs(b - a) >= TAU - 1e-4; }
void Board::fill() {
  if (path.empty()) return;
  const auto b = brush(fillStyle);
  if (const Step &q = path[0]; path.size() == 1 && q.k == 'A' && ringed(q.a, q.b)) return c->FillEllipse({{q.x, q.y}, q.r, q.r}, b.get());
  c->FillGeometry(shape().get(), b.get());
}
void Board::stroke() {
  if (path.empty()) return;
  const auto b = brush(strokeStyle);
  if (const Step &q = path[0]; path.size() == 1 && q.k == 'A' && ringed(q.a, q.b)) return c->DrawEllipse({{q.x, q.y}, q.r, q.r}, b.get(), (float)lineWidth);
  c->DrawGeometry(shape().get(), b.get(), (float)lineWidth, pen());
}
void Board::clip() {
  if (path.size() == 1 && path[0].k == 'R' && M._12 == 0 && M._21 == 0) { const Step &q = path[0]; c->PushAxisAlignedClip({q.x, q.y, q.x + q.a, q.y + q.b}, D2D1_ANTIALIAS_MODE_PER_PRIMITIVE), clips.push_back(false); return; }
  c->PushLayer(D2D1::LayerParameters1(D2D1::InfiniteRect(), shape().get(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE, Matrix3x2F::Identity(), 1, nullptr, D2D1_LAYER_OPTIONS1_NONE), nullptr), clips.push_back(true);
}
void Board::fillRect(double x, double y, double rw, double rh) { c->FillRectangle(D2D1::RectF((float)x, (float)y, (float)(x + rw), (float)(y + rh)), brush(fillStyle).get()); }
void Board::strokeRect(double x, double y, double rw, double rh) { c->DrawRectangle(D2D1::RectF((float)x, (float)y, (float)(x + rw), (float)(y + rh)), brush(strokeStyle).get(), (float)lineWidth); }
void Board::clearRect(double x, double y, double rw, double rh) { c->PushAxisAlignedClip(D2D1::RectF((float)x, (float)y, (float)(x + rw), (float)(y + rh)), D2D1_ANTIALIAS_MODE_ALIASED), c->Clear(), c->PopAxisAlignedClip(); }

// ------------------------------------------------ 글
static Ui::Flow flowOf(const string &family, double px, int weight) { Ui::Flow f; f.family = family, f.fs = (float)px, f.weight = weight; return f; }
double Board::measure(const string &s) { return Ui::shape(flowOf(family, px, weight), s)->w; }
/** 글의 첫 자리. 반듯한 글은 크롬처럼 화면의 점에 맞춘다 */
D2D1_POINT_2F Board::place(const string &s, double x, double y, std::shared_ptr<const Ui::Shaped> &run) {
  run = Ui::shape(flowOf(family, px, weight), s);
  if (textAlign == Align::center) x -= run->w / 2; else if (textAlign == Align::right) x -= run->w;
  if (textBaseline != Base::alphabetic) { const Ui::Em e = Ui::emOf(flowOf(family, px, weight)); y += textBaseline == Base::middle ? (e.up - e.down) / 2 : textBaseline == Base::top ? e.up : -e.down; }
  if (M._12 == 0 && M._21 == 0 && M._22 > 0) y = (jround(y * M._22 + M._32) - M._32) / M._22;
  return {(float)x, (float)y};
}
void Board::fillText(const string &s, double x, double y) {
  std::shared_ptr<const Ui::Shaped> run;
  const D2D1_POINT_2F p = place(s, x, y, run);
  const auto b = brush(fillStyle);
  Ui::glyphs(c.get(), *run, p.x, p.y, b.get());
}

// 글자의 테두리. 굵은 줄은 서로 겹친 곳을 걷어 내야 하는데 작은 글자 하나에 20ms 까지 걸린다. 그래서 다른 가닥에서 만들어 오고, 다 될 때까지 잠깐은 테두리 없이 그린다
namespace {
struct Ring { IDWriteFontFace *face; u32 glyph; float em, wide, k; bool round; bool operator==(const Ring &) const = default; };
struct Mix { size_t operator()(const Ring &q) const { return std::hash<const void *>()(q.face) ^ (size_t)q.glyph * 2654435761u ^ std::hash<float>()(q.em) * 31 ^ std::hash<float>()(q.wide) * 131 ^ std::hash<float>()(q.k) * 7 ^ (size_t)q.round; } };
/** 만들어진 모양을 받아 적는다. 다른 가닥의 것은 그대로 쓸 수 없다 */
struct Trace final : ID2D1SimplifiedGeometrySink {
  struct Piece { char k; vector<D2D1_POINT_2F> p; vector<D2D1_BEZIER_SEGMENT> c; };
  vector<Piece> v;
  D2D1_FILL_MODE mode = D2D1_FILL_MODE_WINDING;
  STDMETHOD(QueryInterface)(REFIID, void **o) override { *o = nullptr; return E_NOINTERFACE; }
  STDMETHOD_(ULONG, AddRef)() override { return 1; }
  STDMETHOD_(ULONG, Release)() override { return 1; }
  STDMETHOD_(void, SetFillMode)(D2D1_FILL_MODE m) override { mode = m; }
  STDMETHOD_(void, SetSegmentFlags)(D2D1_PATH_SEGMENT) override {}
  STDMETHOD_(void, BeginFigure)(D2D1_POINT_2F p, D2D1_FIGURE_BEGIN) override { v.push_back({'M', {p}, {}}); }
  STDMETHOD_(void, AddLines)(const D2D1_POINT_2F *p, UINT32 n) override { v.push_back({'L', {p, p + n}, {}}); }
  STDMETHOD_(void, AddBeziers)(const D2D1_BEZIER_SEGMENT *p, UINT32 n) override { v.push_back({'C', {}, {p, p + n}}); }
  STDMETHOD_(void, EndFigure)(D2D1_FIGURE_END) override { v.push_back({'Z', {}, {}}); }
  STDMETHOD(Close)() override { return S_OK; }
  Ref<ID2D1PathGeometry1> geometry() const {
    Ref<ID2D1PathGeometry1> g;
    Ref<ID2D1GeometrySink> s;
    Draw::d2d->CreatePathGeometry(g.out()), g->Open(s.out()), s->SetFillMode(mode);
    for (const Piece &q : v) switch (q.k) {
      case 'M': s->BeginFigure(q.p[0], D2D1_FIGURE_BEGIN_FILLED); break;
      case 'L': s->AddLines(q.p.data(), (UINT32)q.p.size()); break;
      case 'C': s->AddBeziers(q.c.data(), (UINT32)q.c.size()); break;
      default: s->EndFigure(D2D1_FIGURE_END_CLOSED);
    }
    s->Close();
    return g;
  }
};
struct Bench { std::mutex gate; std::condition_variable poke; std::deque<Ring> todo; vector<std::pair<Ring, Trace>> done; std::atomic<bool> any = false; bool on = false; };
Bench &bench() { static Bench &b = *new Bench; return b; } // 게임이 끝날 때까지 가닥들이 보므로 거두지 않는다
void carve() {
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
  Bench &b = bench();
  Ref<ID2D1Factory1> f;
  const D2D1_FACTORY_OPTIONS o{};
  if (FAILED(D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, __uuidof(ID2D1Factory1), &o, (void **)f.out()))) return;
  Ref<ID2D1StrokeStyle> pens[2];
  for (int i = 0; i < 2; i++) f->CreateStrokeStyle(D2D1::StrokeStyleProperties(D2D1_CAP_STYLE_FLAT, D2D1_CAP_STYLE_FLAT, D2D1_CAP_STYLE_FLAT, i ? D2D1_LINE_JOIN_ROUND : D2D1_LINE_JOIN_MITER_OR_BEVEL, 10), nullptr, 0, pens[i].out());
  for (;;) {
    std::unique_lock<std::mutex> l(b.gate);
    b.poke.wait(l, [&] { return !b.todo.empty(); });
    const Ring q = b.todo.front();
    b.todo.pop_front(), l.unlock();
    Ref<ID2D1PathGeometry1> shape, wide;
    Ref<ID2D1GeometrySink> in, out;
    const UINT16 glyph = (UINT16)q.glyph;
    const float none = 0, fine = 0.1f / q.k;
    const DWRITE_GLYPH_OFFSET still{};
    Trace t;
    f->CreatePathGeometry(shape.out()), shape->Open(in.out()), in->SetFillMode(D2D1_FILL_MODE_WINDING);
    q.face->GetGlyphRunOutline(q.em, &glyph, &none, &still, 1, FALSE, FALSE, in.get()), in->Close();
    f->CreatePathGeometry(wide.out()), wide->Open(out.out()), shape->Widen(q.wide, pens[q.round].get(), nullptr, fine, out.get()), out->Close();
    wide->Outline(nullptr, fine, &t);
    l.lock(), b.done.emplace_back(q, std::move(t)), b.any = true;
  }
}
void order(const Ring &q) {
  Bench &b = bench();
  std::lock_guard<std::mutex> l(b.gate);
  if (!b.on) { b.on = true; for (int i = 0; i < 3; i++) std::thread(carve).detach(); }
  b.todo.push_back(q), b.poke.notify_one();
}
} // namespace
void Board::strokeText(const string &s, double x, double y) { // 글자마다 테두리를 한 번만 만든다. 커지고 작아지는 숫자도 만들어 둔 글자로 쓴다
  static std::unordered_map<Ring, Ref<ID2D1GeometryRealization>, Mix> kept;
  Ref<ID2D1DeviceContext1> d;
  c->QueryInterface(__uuidof(ID2D1DeviceContext1), (void **)d.out());
  if (!d) return;
  std::shared_ptr<const Ui::Shaped> run;
  const D2D1_POINT_2F p = place(s, x, y, run);
  const float k = std::max(0.1f, M._22);
  const auto b = brush(strokeStyle);
  if (kept.size() > 3000) kept.clear();
  if (Bench &w = bench(); w.any) {
    vector<std::pair<Ring, Trace>> list;
    { std::lock_guard<std::mutex> l(w.gate); list.swap(w.done), w.any = false; }
    for (const auto &[q, t] : list) d->CreateFilledGeometryRealization(t.geometry().get(), 0.1f / q.k, kept[q].out());
  }
  for (const auto &r : run->runs) {
    float at = p.x + r.x;
    for (size_t i = 0; i < r.g.size(); i++) {
      const Ring one{r.face, r.g[i], r.em, (float)lineWidth, k, roundJoin};
      const auto [q, fresh] = kept.try_emplace(one);
      if (fresh) order(one);
      if (q->second) d->SetTransform(Matrix3x2F::Translation(at + r.off[i].advanceOffset, p.y - r.off[i].ascenderOffset) * M), d->DrawGeometryRealization(q->second.get(), b.get());
      at += r.adv[i];
    }
  }
  d->SetTransform(M);
}

// ------------------------------------------------ 그림
void Board::drawImage(const Picture *p, double sx, double sy, double sw, double sh, double x, double y, double dw, double dh) {
  if (!p || !p->held || sw <= 0 || dw <= 0) return;
  const D2D1_RECT_F to = D2D1::RectF((float)x, (float)y, (float)(x + dw), (float)(y + dh)), at = D2D1::RectF((float)sx, (float)sy, (float)(sx + sw), (float)(sy + sh));
  c->DrawBitmap(((Draw::Pic *)p->held)->mip[0].get(), &to, (float)globalAlpha, D2D1_INTERPOLATION_MODE_LINEAR, &at);
}
void Board::stamp(Board &b, double x, double y) { b.done(); if (b.image()) { const D2D1_RECT_F to = D2D1::RectF((float)x, (float)y, (float)(x + b.w), (float)(y + b.h)); c->DrawBitmap(b.image(), &to, (float)globalAlpha, D2D1_INTERPOLATION_MODE_NEAREST_NEIGHBOR); } }
