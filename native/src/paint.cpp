// 웹의 2D 그림판을 Direct2D 로. 전장 위의 이름과 체력, 작은 지도가 여기에 그려진다
#include "panel.hpp"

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
  for (const auto &r : run->runs) {
    const DWRITE_GLYPH_RUN g{r.face, r.em, (UINT32)r.g.size(), r.g.data(), r.adv.data(), r.off.data(), FALSE, 0};
    c->DrawGlyphRun({p.x + r.x, p.y}, &g, b.get(), DWRITE_MEASURING_MODE_NATURAL);
  }
}
void Board::strokeText(const string &s, double x, double y) { // 같은 글은 윤곽을 한 번만 만든다
  struct Made { std::shared_ptr<const Ui::Shaped> run; Ref<ID2D1GeometryRealization> g; };
  static std::unordered_map<string, Made> kept;
  static Ref<ID2D1DeviceContext1> c1;
  if (!c1) { Ref<ID2D1DeviceContext> q = Draw::context(); q->QueryInterface(__uuidof(ID2D1DeviceContext1), (void **)c1.out()); }
  std::shared_ptr<const Ui::Shaped> run;
  const D2D1_POINT_2F p = place(s, x, y, run);
  char key[64];
  const float k = std::max(0.1f, M._22);
  snprintf(key, sizeof key, "%p %g %g %d", (const void *)run.get(), lineWidth, k, roundJoin);
  if (kept.size() > 900) kept.clear();
  auto [at, fresh] = kept.try_emplace(key);
  if (fresh) {
    at->second.run = run;
    Ref<ID2D1GeometryGroup> all;
    vector<Ref<ID2D1Geometry>> hold;
    vector<ID2D1Geometry *> list;
    for (const auto &r : run->runs) {
      Ref<ID2D1PathGeometry1> g;
      Ref<ID2D1GeometrySink> q;
      Draw::d2d->CreatePathGeometry(g.out()), g->Open(q.out()), q->SetFillMode(D2D1_FILL_MODE_WINDING);
      r.face->GetGlyphRunOutline(r.em, r.g.data(), r.adv.data(), r.off.data(), (UINT32)r.g.size(), FALSE, FALSE, q.get()), q->Close();
      Ref<ID2D1TransformedGeometry> t;
      Draw::d2d->CreateTransformedGeometry(g.get(), Matrix3x2F::Translation(r.x, 0), t.out());
      list.push_back(t.get()), hold.emplace_back(std::exchange(t.p, nullptr));
    }
    if (!list.empty()) Draw::d2d->CreateGeometryGroup(D2D1_FILL_MODE_WINDING, list.data(), (UINT32)list.size(), all.out());
    if (all && c1) c1->CreateStrokedGeometryRealization(all.get(), 0.1f / k, (float)lineWidth, pen(), at->second.g.out());
  }
  if (!at->second.g) return;
  Ref<ID2D1DeviceContext1> d;
  c->QueryInterface(__uuidof(ID2D1DeviceContext1), (void **)d.out());
  if (!d) return;
  d->SetTransform(Matrix3x2F::Translation(p.x, p.y) * M), d->DrawGeometryRealization(at->second.g.get(), brush(strokeStyle).get()), d->SetTransform(M);
}

// ------------------------------------------------ 그림
void Board::drawImage(const Picture *p, double sx, double sy, double sw, double sh, double x, double y, double dw, double dh) {
  if (!p || !p->held || sw <= 0 || dw <= 0) return;
  const D2D1_RECT_F to = D2D1::RectF((float)x, (float)y, (float)(x + dw), (float)(y + dh)), at = D2D1::RectF((float)sx, (float)sy, (float)(sx + sw), (float)(sy + sh));
  c->DrawBitmap(((Draw::Pic *)p->held)->mip[0].get(), &to, (float)globalAlpha, D2D1_INTERPOLATION_MODE_LINEAR, &at);
}
void Board::stamp(Board &b, double x, double y) { b.done(); if (b.image()) { const D2D1_RECT_F to = D2D1::RectF((float)x, (float)y, (float)(x + b.w), (float)(y + b.h)); c->DrawBitmap(b.image(), &to, (float)globalAlpha, D2D1_INTERPOLATION_MODE_NEAREST_NEIGHBOR); } }
