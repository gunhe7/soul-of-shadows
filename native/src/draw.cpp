// 메뉴를 칠한다. 쌓임 맥락, 바탕, 그림자, 테두리 그림, 거르개(filter)까지 웹의 차례를 따른다 (test/ui.mjs 가 크롬의 그림과 견준다)
#include <initguid.h>
#include "draw.hpp"
#include "order.hpp"
#include <d2d1effects_2.h>
#include <list>

using D2D1::Matrix3x2F;
namespace Draw {
Ref<ID3D11Device> d3d;
Ref<ID3D11DeviceContext> d3dc;
Ref<ID2D1Factory1> d2d;
Ref<ID2D1Device> dev;
static const Pack *from = nullptr;
static Ref<IDWriteRenderingParams> inked;

static HRESULT device() {
  const D3D_FEATURE_LEVEL want[] = {D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0, D3D_FEATURE_LEVEL_10_1, D3D_FEATURE_LEVEL_10_0};
  HRESULT r = D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, D3D11_CREATE_DEVICE_BGRA_SUPPORT, want, 4, D3D11_SDK_VERSION, d3d.out(), nullptr, d3dc.out());
  if (FAILED(r)) r = D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, D3D11_CREATE_DEVICE_BGRA_SUPPORT, want + 1, 3, D3D11_SDK_VERSION, d3d.out(), nullptr, d3dc.out());
  return r;
}
static std::future<HRESULT> coming;
void ahead() { coming = std::async(std::launch::async, device); }
/** 장면을 그리는 카드와 같은 회사의 것으로 바꾼다. 서로 다른 카드에 놓이면 메뉴를 장면마다 베껴 와야 한다 */
static void beside(std::string_view maker) {
  const auto has = [&](const char *n) { return maker.find(n) != std::string_view::npos; };
  const UINT want = has("NVIDIA") ? 0x10DE : has("ATI") || has("AMD") ? 0x1002 : has("Intel") ? 0x8086 : 0;
  Ref<IDXGIDevice> dx;
  Ref<IDXGIAdapter> a;
  Ref<IDXGIFactory> f;
  DXGI_ADAPTER_DESC d{};
  if (!want || FAILED(d3d->QueryInterface(__uuidof(IDXGIDevice), (void **)dx.out())) || FAILED(dx->GetAdapter(a.out())) || FAILED(a->GetDesc(&d)) || d.VendorId == want || FAILED(a->GetParent(__uuidof(IDXGIFactory), (void **)f.out()))) return;
  for (UINT i = 0;; i++) {
    Ref<IDXGIAdapter> b;
    if (f->EnumAdapters(i, b.out()) != S_OK) return;
    if (FAILED(b->GetDesc(&d)) || d.VendorId != want) continue;
    const D3D_FEATURE_LEVEL level[] = {D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0, D3D_FEATURE_LEVEL_10_1, D3D_FEATURE_LEVEL_10_0};
    Ref<ID3D11Device> dev2;
    Ref<ID3D11DeviceContext> ctx2;
    if (SUCCEEDED(D3D11CreateDevice(b.get(), D3D_DRIVER_TYPE_UNKNOWN, nullptr, D3D11_CREATE_DEVICE_BGRA_SUPPORT, level, 4, D3D11_SDK_VERSION, dev2.out(), nullptr, ctx2.out()))) { d3d = dev2, d3dc = ctx2; return; }
  }
}
bool open(const Pack &pack, const char *maker) {
  from = &pack;
  if (FAILED(coming.valid() ? coming.get() : device())) return false;
  if (maker) beside(maker);
  D2D1_FACTORY_OPTIONS o{};
  if (FAILED(D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, __uuidof(ID2D1Factory1), &o, (void **)d2d.out()))) return false;
  Ref<IDXGIDevice> dx;
  if (FAILED(d3d->QueryInterface(__uuidof(IDXGIDevice), (void **)dx.out())) || FAILED(d2d->CreateDevice(dx.get(), dev.out()))) return false;
  Ref<IDWriteRenderingParams1> q;
  static_cast<IDWriteFactory1 *>(Ui::Text::factory)->CreateCustomRenderingParams(2.2f, 0.5f, 0.5f, 0, DWRITE_PIXEL_GEOMETRY_FLAT, DWRITE_RENDERING_MODE_NATURAL_SYMMETRIC, q.out());
  inked = Ref<IDWriteRenderingParams>(q.p), q.p = nullptr;
  return true;
}
Ref<ID2D1DeviceContext> context() {
  Ref<ID2D1DeviceContext> c;
  dev->CreateDeviceContext(D2D1_DEVICE_CONTEXT_OPTIONS_NONE, c.out());
  c->SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE), c->SetTextRenderingParams(inked.get()), c->SetUnitMode(D2D1_UNIT_MODE_PIXELS);
  return c;
}
static Ref<ID2D1DeviceContext> &plain() { static Ref<ID2D1DeviceContext> c = context(); return c; }
Ref<ID2D1Bitmap1> canvas(int w, int h, const void *px) {
  Ref<ID2D1Bitmap1> b;
  plain()->CreateBitmap({(UINT32)std::max(1, w), (UINT32)std::max(1, h)}, px, w * 4, D2D1::BitmapProperties1(px ? D2D1_BITMAP_OPTIONS_NONE : D2D1_BITMAP_OPTIONS_TARGET, D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED), 96, 96), b.out());
  return b;
}
vector<u8> read(ID2D1Bitmap1 *b, int w, int h) {
  vector<u8> px((size_t)w * h * 4);
  Ref<ID2D1Bitmap1> out;
  plain()->CreateBitmap({(UINT32)w, (UINT32)h}, nullptr, 0, D2D1::BitmapProperties1(D2D1_BITMAP_OPTIONS_CPU_READ | D2D1_BITMAP_OPTIONS_CANNOT_DRAW, D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED), 96, 96), out.out());
  D2D1_MAPPED_RECT r;
  if (out && SUCCEEDED(out->CopyFromBitmap(nullptr, b, nullptr)) && SUCCEEDED(out->Map(D2D1_MAP_OPTIONS_READ, &r))) { for (int y = 0; y < h; y++) memcpy(&px[(size_t)y * w * 4], r.bits + (size_t)y * r.pitch, (size_t)w * 4); out->Unmap(); }
  return px;
}
bool sizeOf(const string &name, int &w, int &h) {
  static std::unordered_map<string, std::pair<int, int>> kept;
  auto [at, fresh] = kept.try_emplace(name);
  if (fresh) if (const auto i = from->items.find("img/" + name); i != from->items.end()) { u8 b[4]; inflateRaw(&from->file[i->second.at], i->second.packed, b, 4), at->second = {b[0] | b[1] << 8, b[2] | b[3] << 8}; }
  w = at->second.first, h = at->second.second;
  return w > 0;
}
vector<u8> pixels(const string &name, int &w, int &h) {
  w = h = 0;
  return from->has("img/" + name) ? unsieve(from->get("img/" + name), w, h) : vector<u8>{};
}
vector<u8> unsieve(const vector<u8> &d, int &w, int &h) {
  w = d[0] | d[1] << 8, h = d[2] | d[3] << 8;
  vector<u8> o((size_t)w * h * 4);
  const int row = w * 4;
  for (int y = 0; y < h; y++) { // 이웃과의 차이를 되돌린다 (pack.mjs 의 sieve)
    const u8 *s = &d[4 + (size_t)y * (row + 1)];
    u8 *t = &o[(size_t)y * row];
    const u8 *u = y ? t - row : nullptr;
    const int k = *s++;
    for (int x = 0; x < row; x++) {
      const int l = x > 3 ? t[x - 4] : 0, b = u ? u[x] : 0, c = u && x > 3 ? u[x - 4] : 0;
      int g = 0;
      if (k == 1) g = l; else if (k == 2) g = b; else if (k == 3) { const int p = l + b - c, pl = abs(p - l), pb = abs(p - b), pc = abs(p - c); g = pl <= pb && pl <= pc ? l : pb <= pc ? b : c; }
      t[x] = (u8)(s[x] + g);
    }
  }
  return o;
}
Pic *pic(const string &name) {
  static std::unordered_map<string, Pic> all;
  auto [at, fresh] = all.try_emplace(name);
  Pic &p = at->second;
  if (!fresh) return p.w ? &p : nullptr;
  vector<u8> d = pixels(name, p.w, p.h);
  if (!p.w) return nullptr;
  for (size_t i = 0; i < d.size(); i += 4) { const int a = d[i + 3], r = d[i], b = d[i + 2]; d[i] = (u8)((b * a + 127) / 255), d[i + 1] = (u8)((d[i + 1] * a + 127) / 255), d[i + 2] = (u8)((r * a + 127) / 255); }
  int w = p.w, h = p.h;
  p.mip.push_back(canvas(w, h, d.data()));
  while ((w > 1 || h > 1) && p.mip.size() < 7) { // 반씩 줄인다
    const int nw = std::max(1, w / 2), nh = std::max(1, h / 2);
    vector<u8> n((size_t)nw * nh * 4);
    for (int y = 0; y < nh; y++) for (int x = 0; x < nw; x++) {
      const int x0 = x * w / nw, x1 = std::max(x0 + 1, (x + 1) * w / nw), y0 = y * h / nh, y1 = std::max(y0 + 1, (y + 1) * h / nh);
      int s[4] = {}, k = 0;
      for (int v = y0; v < y1; v++) for (int u = x0; u < x1; u++, k++) for (int c = 0; c < 4; c++) s[c] += d[((size_t)v * w + u) * 4 + c];
      for (int c = 0; c < 4; c++) n[((size_t)y * nw + x) * 4 + c] = (u8)((s[c] + k / 2) / k);
    }
    d = std::move(n), w = nw, h = nh, p.mip.push_back(canvas(w, h, d.data()));
  }
  return &p;
}
} // namespace Draw

namespace Ui {
void glyphs(ID2D1DeviceContext *c, const Shaped &s, float x, float y, ID2D1Brush *b) {
  for (const auto &r : s.runs) {
    const DWRITE_GLYPH_RUN g{r.face, r.em, (UINT32)r.g.size(), r.g.data(), r.adv.data(), r.off.data(), FALSE, 0};
    c->DrawGlyphRun({x + r.x, y}, &g, b, DWRITE_MEASURING_MODE_NATURAL);
  }
}
Ref<ID2D1Geometry> outline(const Shaped &s) {
  vector<Ref<ID2D1Geometry>> hold;
  vector<ID2D1Geometry *> list;
  for (const auto &r : s.runs) {
    Ref<ID2D1PathGeometry1> g;
    Ref<ID2D1GeometrySink> k;
    Draw::d2d->CreatePathGeometry(g.out()), g->Open(k.out()), k->SetFillMode(D2D1_FILL_MODE_WINDING);
    r.face->GetGlyphRunOutline(r.em, r.g.data(), r.adv.data(), r.off.data(), (UINT32)r.g.size(), FALSE, FALSE, k.get()), k->Close();
    Ref<ID2D1TransformedGeometry> t;
    Draw::d2d->CreateTransformedGeometry(g.get(), D2D1::Matrix3x2F::Translation(r.x, 0), t.out());
    list.push_back(t.get()), hold.emplace_back(std::exchange(t.p, nullptr));
  }
  Ref<ID2D1GeometryGroup> all;
  Draw::d2d->CreateGeometryGroup(D2D1_FILL_MODE_WINDING, list.data(), (UINT32)list.size(), all.out());
  return Ref<ID2D1Geometry>(std::exchange(all.p, nullptr));
}
Ref<ID2D1PathGeometry1> polygon(const vector<D2D1_POINT_2F> &p) {
  Ref<ID2D1PathGeometry1> g;
  Ref<ID2D1GeometrySink> s;
  Draw::d2d->CreatePathGeometry(g.out()), g->Open(s.out()), s->SetFillMode(D2D1_FILL_MODE_WINDING);
  s->BeginFigure(p[0], D2D1_FIGURE_BEGIN_FILLED), s->AddLines(p.data() + 1, (UINT32)p.size() - 1), s->EndFigure(D2D1_FIGURE_END_CLOSED), s->Close();
  return g;
}
void sizeOfPicture(const string &url, double &w, double &h) { int a = 0, b = 0; Draw::sizeOf(url, a, b), w = a, h = b; }

namespace {
using Draw::Pic;
using namespace Order;
D2D1_COLOR_F ink(const Color &c, double a = 1) { return {(float)c.r, (float)c.g, (float)c.b, (float)(c.a * a)}; }
D2D1_RECT_F box(const Rect &r) { return {(float)r.x, (float)r.y, (float)(r.x + r.w), (float)(r.y + r.h)}; }
Rect meet(const Rect &a, const Rect &b) { const double x = std::max(a.x, b.x), y = std::max(a.y, b.y); return {x, y, std::min(a.x + a.w, b.x + b.w) - x, std::min(a.y + a.h, b.y + b.h) - y}; }
bool touches(const Rect &a, const Rect &b) { const Rect r = meet(a, b); return r.w > 0 && r.h > 0; }
Rect grow(const Rect &r, double n) { return {r.x - n, r.y - n, r.w + 2 * n, r.h + 2 * n}; }
double K = 1; // 화면 배율. 문서의 1 이 화면에서 몇 점인지
double dot(double v) { return jround(v * K) / K; } // 화면의 점에 맞춘다
Rect times(const Rect &r, double k) { return {r.x * k, r.y * k, r.w * k, r.h * k}; }
Rect whole(const Rect &r) { const double x = floor(r.x), y = floor(r.y); return {x, y, ceil(r.x + r.w) - x, ceil(r.y + r.h) - y}; }
Rect snap(const Rect &r) { const double x = dot(r.x), y = dot(r.y); return {x, y, dot(r.x + r.w) - x, dot(r.y + r.h) - y}; }
Rect cut(const Rect &r, const float *e) { return {r.x + e[3], r.y + e[0], std::max(0.0, r.w - e[1] - e[3]), std::max(0.0, r.h - e[0] - e[2])}; }
bool wide(const Shadow &s) { return s.blur > 0.01f; }
constexpr UINT32 BEST = 2; // 흐리기의 가장 고운 셈
/** 4x4 행렬. 점을 왼쪽에 둔다 (Direct2D 의 순서) */
struct Turn : D2D1_MATRIX_4X4_F {
  Turn() { for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) m[i][j] = i == j; }
  static Turn move(double x, double y, double z = 0) { Turn t; t.m[3][0] = (float)x, t.m[3][1] = (float)y, t.m[3][2] = (float)z; return t; }
  static Turn size(float x, float y) { Turn t; t.m[0][0] = x, t.m[1][1] = y; return t; }
  /** 축 a 에서 b 로 도는 것 */
  static Turn spin(int a, int b, float deg) { Turn t; const float c = cosf(deg * (float)PI / 180), s = sinf(deg * (float)PI / 180); t.m[a][a] = t.m[b][b] = c, t.m[a][b] = s, t.m[b][a] = -s; return t; }
  static Turn far_(float d) { Turn t; t.m[2][3] = -1 / d; return t; }
  Turn operator*(const Turn &o) const { Turn t; for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { t.m[i][j] = 0; for (int k = 0; k < 4; k++) t.m[i][j] += m[i][k] * o.m[k][j]; } return t; }
};

// ------------------------------------------------ 모양
struct Round { float r[4][2] = {}; bool any = false; };
Round round(const El &e, const Rect &b) {
  Round o;
  double k = 1;
  for (int i = 0; i < 4; i++) o.r[i][0] = (float)e.l().rad[i].at(b.w), o.r[i][1] = (float)e.l().rad[i].at(b.h), o.any |= o.r[i][0] > 0 && o.r[i][1] > 0;
  if (!o.any) return o;
  k = std::min({1.0, b.w / std::max(1e-6f, o.r[0][0] + o.r[1][0]), b.w / std::max(1e-6f, o.r[3][0] + o.r[2][0]), b.h / std::max(1e-6f, o.r[0][1] + o.r[3][1]), b.h / std::max(1e-6f, o.r[1][1] + o.r[2][1])});
  if (k < 1) for (auto &q : o.r) q[0] *= (float)k, q[1] *= (float)k;
  return o;
}
/** 안으로(양수) 또는 밖으로(음수) 옮긴 모서리 */
Round inset(Round o, const float *e) {
  if (!o.any) return o;
  const int H[4] = {3, 1, 1, 3}, V[4] = {0, 0, 2, 2};
  for (int i = 0; i < 4; i++) { if (o.r[i][0] <= 0 || o.r[i][1] <= 0) continue; o.r[i][0] = std::max(0.f, o.r[i][0] - e[H[i]]), o.r[i][1] = std::max(0.f, o.r[i][1] - e[V[i]]); }
  return o;
}
void trace(ID2D1GeometrySink *g, const Rect &b, const Round &o) {
  const float x0 = (float)b.x, y0 = (float)b.y, x1 = (float)(b.x + b.w), y1 = (float)(b.y + b.h);
  const auto arc = [&](float x, float y, int i) { if (o.any && o.r[i][0] > 0 && o.r[i][1] > 0) g->AddArc({{x, y}, {o.r[i][0], o.r[i][1]}, 0, D2D1_SWEEP_DIRECTION_CLOCKWISE, D2D1_ARC_SIZE_SMALL}); };
  g->BeginFigure({x0 + o.r[0][0], y0}, D2D1_FIGURE_BEGIN_FILLED);
  g->AddLine({x1 - o.r[1][0], y0}), arc(x1, y0 + o.r[1][1], 1);
  g->AddLine({x1, y1 - o.r[2][1]}), arc(x1 - o.r[2][0], y1, 2);
  g->AddLine({x0 + o.r[3][0], y1}), arc(x0, y1 - o.r[3][1], 3);
  g->AddLine({x0, y0 + o.r[0][1]}), arc(x0 + o.r[0][0], y0, 0);
  g->EndFigure(D2D1_FIGURE_END_CLOSED);
}
Ref<ID2D1PathGeometry1> shapeOf(const Rect &a, const Round &ra, const Rect *b = nullptr, const Round *rb = nullptr) { // b 가 있으면 그만큼 뚫린 고리
  Ref<ID2D1PathGeometry1> g;
  Ref<ID2D1GeometrySink> s;
  Draw::d2d->CreatePathGeometry(g.out()), g->Open(s.out()), s->SetFillMode(D2D1_FILL_MODE_ALTERNATE);
  trace(s.get(), a, ra);
  if (b && b->w > 0 && b->h > 0) trace(s.get(), *b, *rb);
  s->Close();
  return g;
}
/** SVG 의 d 속성을 읽는다 */
Ref<ID2D1PathGeometry1> pathOf(const string &d, bool odd) {
  static std::unordered_map<string, Ref<ID2D1PathGeometry1>> kept;
  auto [at, fresh] = kept.try_emplace(d);
  if (!fresh) return at->second;
  Ref<ID2D1PathGeometry1> g;
  Ref<ID2D1GeometrySink> s;
  Draw::d2d->CreatePathGeometry(g.out()), g->Open(s.out()), s->SetFillMode(odd ? D2D1_FILL_MODE_ALTERNATE : D2D1_FILL_MODE_WINDING);
  size_t i = 0;
  char c = 0;
  float x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0;
  bool on = false;
  const auto num = [&](bool flag = false) -> float {
    while (i < d.size() && (isspace((u8)d[i]) || d[i] == ',')) i++;
    if (flag) return i < d.size() && d[i++] == '1' ? 1.f : 0.f;
    const size_t a = i;
    if (i < d.size() && (d[i] == '-' || d[i] == '+')) i++;
    bool dot = false;
    while (i < d.size() && (isdigit((u8)d[i]) || (d[i] == '.' && !dot))) dot |= d[i] == '.', i++;
    return std::strtof(d.substr(a, i - a).c_str(), nullptr);
  };
  const auto more = [&] { while (i < d.size() && (isspace((u8)d[i]) || d[i] == ',')) i++; return i < d.size() && (isdigit((u8)d[i]) || d[i] == '-' || d[i] == '+' || d[i] == '.'); };
  const auto begin = [&] { if (!on) s->BeginFigure({x, y}, D2D1_FIGURE_BEGIN_FILLED), on = true, sx = x, sy = y; };
  while (i < d.size()) {
    if (isspace((u8)d[i]) || d[i] == ',') { i++; continue; }
    if (isalpha((u8)d[i])) c = d[i++];
    const bool rel = islower((u8)c);
    const float ox = rel ? x : 0, oy = rel ? y : 0;
    char k = (char)toupper(c);
    if (k == 'Z') { if (on) s->EndFigure(D2D1_FIGURE_END_CLOSED), on = false; x = sx, y = sy; continue; }
    if (!more()) { if (i < d.size() && !isalpha((u8)d[i])) i++; continue; }
    if (k == 'M') { if (on) s->EndFigure(D2D1_FIGURE_END_OPEN), on = false; x = num() + ox, y = num() + oy, sx = x, sy = y, c = rel ? 'l' : 'L'; continue; }
    begin();
    if (k == 'L') x = num() + ox, y = num() + oy, s->AddLine({x, y});
    else if (k == 'H') x = num() + ox, s->AddLine({x, y});
    else if (k == 'V') y = num() + oy, s->AddLine({x, y});
    else if (k == 'C' || k == 'S') {
      float a = 2 * x - cx, b = 2 * y - cy;
      if (k == 'C') a = num() + ox, b = num() + oy;
      cx = num() + ox, cy = num() + oy, x = num() + ox, y = num() + oy, s->AddBezier({{a, b}, {cx, cy}, {x, y}});
      continue;
    } else if (k == 'Q') { const float a = num() + ox, b = num() + oy; x = num() + ox, y = num() + oy, s->AddQuadraticBezier({{a, b}, {x, y}}); }
    else if (k == 'A') { const float rx = num(), ry = num(), t = num(); const bool big = num(true) > 0, sw = num(true) > 0; x = num() + ox, y = num() + oy, s->AddArc({{x, y}, {rx, ry}, t, sw ? D2D1_SWEEP_DIRECTION_CLOCKWISE : D2D1_SWEEP_DIRECTION_COUNTER_CLOCKWISE, big ? D2D1_ARC_SIZE_LARGE : D2D1_ARC_SIZE_SMALL}); }
    cx = x, cy = y;
  }
  if (on) s->EndFigure(D2D1_FIGURE_END_OPEN);
  s->Close();
  return at->second = g;
}

// ------------------------------------------------ 판을 돌려 쓴다
struct Sheet { Ref<ID2D1Bitmap1> b; Ref<ID2D1DeviceContext> c; int w, h; };
vector<Sheet> spare;
Sheet lend(int w, int h) { // 64 점씩 올림해 다시 쓰기 쉽게
  w = (w + 63) / 64 * 64, h = (h + 63) / 64 * 64;
  for (size_t i = 0; i < spare.size(); i++) if (spare[i].w == w && spare[i].h == h) { Sheet s = std::move(spare[i]); spare.erase(spare.begin() + i); return s; }
  Sheet s{Draw::canvas(w, h), Draw::context(), w, h};
  s.c->SetTarget(s.b.get());
  return s;
}
void back(Sheet s) {
  spare.push_back(std::move(s));
  size_t n = 0, from = spare.size();
  while (from && (n += (size_t)spare[from - 1].w * spare[from - 1].h * 4) < 48u << 20 && spare.size() - from < 16) from--;
  spare.erase(spare.begin(), spare.begin() + std::min(from, spare.size() - 1));
}

/** 한 번 만든 그림자를 간직한다. 오래 안 쓴 것부터 버린다 */
struct Kept { string key; Ref<ID2D1Bitmap1> b; double x, y; size_t bytes; };
std::list<Kept> shades;
std::unordered_map<string, std::list<Kept>::iterator> shadeAt;
size_t shadeBytes = 0; // 작은 그림도 그래픽 메모리는 64KB 씩 차지한다
const Kept *shade(const string &key) { const auto f = shadeAt.find(key); if (f == shadeAt.end()) return nullptr; shades.splice(shades.begin(), shades, f->second); return &*f->second; }
const Kept *keep(string key, Ref<ID2D1Bitmap1> b, double x, double y) {
  const auto s = b->GetPixelSize();
  shades.push_front({key, std::move(b), x, y, ((size_t)s.width * s.height * 4 + 0xFFFF) & ~(size_t)0xFFFF}), shadeAt[std::move(key)] = shades.begin(), shadeBytes += shades.front().bytes;
  while (shadeBytes > 48u << 20 && shades.size() > 1) shadeBytes -= shades.back().bytes, shadeAt.erase(shades.back().key), shades.pop_back();
  return &shades.front();
}

// ------------------------------------------------ 붓
struct Painter {
  ID2D1DeviceContext *c;
  double ox, oy; // 판의 왼쪽 위가 화면의 어디인지
  Matrix3x2F M = Matrix3x2F::Scale((float)K, (float)K); // 문서에서 화면으로
  Rect cull; // 화면에서 그릴 곳
  int depth = 0;
  bool root = false, white = false; // root: 화면의 판에 바로 그린다. white: 흰색으로만 그린다
  Ref<ID2D1SolidColorBrush> solid;
  Painter(ID2D1DeviceContext *c, double ox, double oy, Rect cull) : c(c), ox(ox), oy(oy), cull(cull) { c->CreateSolidColorBrush(D2D1::ColorF(0), solid.out()); }
  bool flatInk = false; // 반듯하게 그리는 중에는 화면의 자리로 거르지 않는다
  bool seen(const El &e) const { return flatInk || touches(times(e.ink, K), cull); }
  // ---------------------------------- 나누어 그리기
  inline static vector<El *> gaps;           // OpenGL 이 바로 얹는 그림판
  inline static vector<ID2D1Bitmap1 *> pages; // 그 앞과 뒤의 판
  size_t page = 0;
  struct Cut { Rect r; Round rr; Matrix3x2F at; };
  vector<Cut> open; // 지금 걸려 있는 잘라내기와 그때의 변형
  void start() { c->SetTarget(pages[page]), c->SetTransform(Matrix3x2F::Identity()), c->PushAxisAlignedClip(box(cull), D2D1_ANTIALIAS_MODE_ALIASED), c->Clear(), set(); }
  void finish() { c->SetTransform(Matrix3x2F::Identity()), c->PopAxisAlignedClip(); }
  /** 그림판을 지났으니 그 위의 판으로 넘어간다 */
  void cross() {
    for (size_t i = open.size(); i--;) open[i].rr.any ? c->PopLayer() : c->PopAxisAlignedClip();
    finish(), page++, start();
    const auto was = std::move(open);
    const Matrix3x2F M0 = M;
    open.clear();
    for (const Cut &q : was) M = q.at, set(), pushClip(q.r, q.rr);
    M = M0, set();
  }
  /** e 를 건너뛴다. 그 속에 그림판이 있으면 판은 넘어가야 한다 */
  void skip(const El &e) { if (root) while (page < gaps.size() && gaps[page]->inside(&e)) cross(); }
  void set() { c->SetTransform(M * Matrix3x2F::Translation((float)-ox, (float)-oy)); }
  void set(const Matrix3x2F &own) { c->SetTransform(own * M * Matrix3x2F::Translation((float)-ox, (float)-oy)); }
  ID2D1Brush *of(const Color &q, double a = 1) { solid->SetColor(ink(q, a)); return solid.get(); }
  double zoom() const { return sqrt(std::fabs(M.Determinant())); }

  // ---------------------------------- 번지는 색
  static vector<D2D1_GRADIENT_STOP> stopsOf(const Image &g, double length, double &lo, double &hi) {
    const size_t n = g.stops.size();
    vector<double> p(n, NAN);
    for (size_t i = 0; i < n; i++) if (g.stops[i].set) p[i] = length > 0 ? g.stops[i].at.at(length) / length : g.stops[i].at.pct / 100;
    if (n && p[0] != p[0]) p[0] = 0;
    if (n && p[n - 1] != p[n - 1]) p[n - 1] = std::max(1.0, p[0]);
    double most = -1e9;
    for (size_t i = 0; i < n; i++) if (p[i] == p[i]) p[i] = most = std::max(most, p[i]);
    for (size_t i = 1; i < n; i++) if (p[i] != p[i]) { size_t j = i; while (p[j] != p[j]) j++; for (size_t k = i; k < j; k++) p[k] = p[i - 1] + (p[j] - p[i - 1]) * (double)(k - i + 1) / (double)(j - i + 1); }
    vector<D2D1_GRADIENT_STOP> v;
    lo = n ? p[0] : 0, hi = n ? p[n - 1] : 1;
    for (size_t i = 0; i < n; i++) v.push_back({(float)p[i], ink(g.stops[i].c)});
    return v;
  }
  Ref<ID2D1Brush> gradient(const Image &g, const Rect &t) {
    double lo, hi;
    Ref<ID2D1GradientStopCollection1> sc;
    static std::unordered_map<string, Ref<ID2D1GradientStopCollection1>> kept; // 같은 색들은 한 번만 만든다
    const auto collect = [&](vector<D2D1_GRADIENT_STOP> &v) {
      if (kept.size() > 800) kept.clear();
      auto [at, fresh] = kept.try_emplace(string((const char *)v.data(), v.size() * sizeof v[0]));
      if (fresh) c->CreateGradientStopCollection(v.data(), (UINT32)v.size(), D2D1_COLOR_SPACE_SRGB, D2D1_COLOR_SPACE_SRGB, D2D1_BUFFER_PRECISION_8BPC_UNORM, D2D1_EXTEND_MODE_CLAMP, D2D1_COLOR_INTERPOLATION_MODE_PREMULTIPLIED, at->second.out());
      sc = at->second;
    };
    if (g.k == Image::Linear) {
      double dx, dy;
      if (g.side) { // 귀퉁이로 가는 것은 맞은편 귀퉁이와 나란한 선이 가운데를 지난다
        const double h = (g.side & 2 ? 1 : 0) - (g.side & 8 ? 1 : 0), v = (g.side & 4 ? 1 : 0) - (g.side & 1 ? 1 : 0);
        if (h && v) { const double l = hypot(t.h, t.w); dx = h * t.h / l, dy = v * t.w / l; } else dx = h, dy = v;
      } else dx = sin(g.angle * PI / 180), dy = -cos(g.angle * PI / 180);
      const double len = std::fabs(t.w * dx) + std::fabs(t.h * dy), cx = t.x + t.w / 2, cy = t.y + t.h / 2;
      auto v = stopsOf(g, len, lo, hi);
      if (hi <= lo) hi = lo + 1e-4;
      for (auto &s : v) s.position = (float)((s.position - lo) / (hi - lo));
      collect(v);
      Ref<ID2D1LinearGradientBrush> b;
      const double a = (lo - 0.5) * len, z = (hi - 0.5) * len;
      c->CreateLinearGradientBrush({{(float)(cx + dx * a), (float)(cy + dy * a)}, {(float)(cx + dx * z), (float)(cy + dy * z)}}, sc.get(), b.out());
      return Ref<ID2D1Brush>(std::exchange(b.p, nullptr));
    }
    const double cx = g.cx.at(t.w), cy = g.cy.at(t.h), l = std::fabs(cx), r = std::fabs(t.w - cx), u = std::fabs(cy), d = std::fabs(t.h - cy);
    double rx, ry;
    if (g.rx.k == Len::Val) rx = g.rx.at(t.w), ry = g.ry.at(t.h); // 크기를 적은 것
    else if (g.closest) rx = std::min(l, r), ry = std::min(u, d), g.circle ? rx = ry = std::min(rx, ry) : 0;
    else if (g.circle) rx = ry = hypot(std::max(l, r), std::max(u, d));
    else rx = std::max(l, r) * sqrt(2.0), ry = std::max(u, d) * sqrt(2.0);
    auto v = stopsOf(g, rx, lo, hi);
    const double k = std::max(1e-4, hi);
    for (auto &s : v) s.position = (float)(s.position / k);
    collect(v);
    Ref<ID2D1RadialGradientBrush> b;
    c->CreateRadialGradientBrush({{(float)(t.x + cx), (float)(t.y + cy)}, {0, 0}, (float)std::max(1e-3, rx * k), (float)std::max(1e-3, ry * k)}, sc.get(), b.out());
    return Ref<ID2D1Brush>(std::exchange(b.p, nullptr));
  }
  /** 빙 도는 색은 점마다 셈해 그림으로 만들어 둔다 */
  const Kept *conic(const Image &g, const Rect &t) {
    const int w = (int)std::min(1024.0, ceil(t.w)), h = (int)std::min(1024.0, ceil(t.h));
    if (w < 1 || h < 1) return nullptr;
    string key = "c" + std::to_string(w) + "x" + std::to_string(h) + ":" + std::to_string(g.angle);
    for (const Stop &s : g.stops) { char b[80]; snprintf(b, 80, ",%.3f %.3f %.3f %.3f %.3f", s.c.r, s.c.g, s.c.b, s.c.a, s.set ? s.at.pct : -1.f), key += b; }
    if (const Kept *k = shade(key)) return k;
    double lo, hi;
    const auto v = stopsOf(g, 0, lo, hi);
    vector<u8> px((size_t)w * h * 4);
    const double cx = g.cx.at(t.w) * w / t.w, cy = g.cy.at(t.h) * h / t.h, sx = t.w / w, sy = t.h / h;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      double a = atan2((x + 0.5 - cx) * sx, -(y + 0.5 - cy) * sy) / TAU - g.angle / 360;
      a -= floor(a);
      if (g.repeat && hi > lo) a = lo + fmod(a - lo, hi - lo);
      size_t i = 0;
      while (i < v.size() && v[i].position <= a) i++;
      D2D1_COLOR_F q;
      if (!i) q = v[0].color; else if (i == v.size()) q = v.back().color;
      else { const auto &p = v[i - 1], &n = v[i]; const float k = n.position > p.position ? (float)(a - p.position) / (n.position - p.position) : 1, al = p.color.a + (n.color.a - p.color.a) * k; const auto f = [&](float s, float e) { return al > 0 ? (s * p.color.a * (1 - k) + e * n.color.a * k) / al : 0; }; q = {f(p.color.r, n.color.r), f(p.color.g, n.color.g), f(p.color.b, n.color.b), al}; }
      u8 *o = &px[((size_t)y * w + x) * 4];
      o[0] = (u8)lround(q.b * q.a * 255), o[1] = (u8)lround(q.g * q.a * 255), o[2] = (u8)lround(q.r * q.a * 255), o[3] = (u8)lround(q.a * 255);
    }
    return keep(key, Draw::canvas(w, h, px.data()), 0, 0);
  }

  // ---------------------------------- 그림
  /** bias: 얼마나 덜 줄인 그림을 쓸지. 크롬은 일부만 보이는 그림(여러 그림을 모은 것)은 줄이지 않은 것에서 바로 뽑는다 */
  void blit(Pic &p, const Rect &src, const Rect &dst, double op = 1, double bias = 0.5) {
    if (src.w <= 0 || src.h <= 0 || dst.w <= 0 || dst.h <= 0) return;
    const double s = std::max(dst.w / src.w, dst.h / src.h) * zoom();
    const size_t n = (size_t)floor(clampd((s >= 1 ? 0 : log2(1 / s)) - bias, 0, (double)p.mip.size() - 1) + 0.5);
    const auto z = p.mip[n]->GetPixelSize();
    const double kx = (double)z.width / p.w, ky = (double)z.height / p.h;
    const D2D1_RECT_F q = box(dst), f = {(float)(src.x * kx), (float)(src.y * ky), (float)((src.x + src.w) * kx), (float)((src.y + src.h) * ky)};
    c->DrawBitmap(p.mip[n].get(), &q, (float)op, D2D1_INTERPOLATION_MODE_LINEAR, &f);
  }
  /** 바탕의 한 겹. area 는 자리를 재는 상자(padding box), clip 은 칠하는 상자 */
  void layer(const Layer &l, const Rect &area, const Rect &clip, const Round &rr, bool alone) {
    double nw = 0, nh = 0;
    Pic *p = nullptr;
    const bool drawn = l.img.k == Image::Url && l.img.url.starts_with("data:");
    if (l.img.k == Image::Url && !drawn) { p = Draw::pic(l.img.url); if (!p) return; nw = p->w, nh = p->h; }
    double w = l.w.at(area.w), h = l.h.at(area.h);
    if (l.fit) { const double s = l.fit == 1 ? std::max(area.w / nw, area.h / nh) : std::min(area.w / nw, area.h / nh); w = nw * s, h = nh * s; }
    else if (nw) { if (w != w && h != h) w = nw, h = nh; else if (w != w) w = h * nw / nh; else if (h != h) h = w * nh / nw; }
    else { if (w != w) w = area.w; if (h != h) h = drawn ? w : area.h; }
    if (w <= 0 || h <= 0) return;
    const double x0 = area.x + l.x.px + l.x.pct / 100 * (area.w - w), y0 = area.y + l.y.px + l.y.pct / 100 * (area.h - h);
    int ax = 0, bx = 0, ay = 0, by = 0;
    if (l.repeat) ax = (int)floor((clip.x - x0) / w + 1e-6), bx = (int)ceil((clip.x + clip.w - x0) / w - 1e-6) - 1, ay = (int)floor((clip.y - y0) / h + 1e-6), by = (int)ceil((clip.y + clip.h - y0) / h - 1e-6) - 1;
    const bool covers = ax == bx && ay == by && x0 + ax * w <= clip.x + 0.01 && y0 + ay * h <= clip.y + 0.01 && x0 + (ax + 1) * w >= clip.x + clip.w - 0.01 && y0 + (ay + 1) * h >= clip.y + clip.h - 0.01;
    if (covers && !p && !drawn && l.img.k != Image::Conic) { // 번지는 색 하나로 다 덮인다
      const auto b = gradient(l.img, {x0 + ax * w, y0 + ay * h, w, h});
      rr.any ? c->FillGeometry(shapeOf(clip, rr).get(), b.get()) : c->FillRectangle(box(clip), b.get());
      return;
    }
    const bool clipped = !covers || rr.any;
    if (clipped) pushClip(clip, rr);
    for (int j = ay; j <= by; j++) for (int i = ax; i <= bx; i++) {
      const Rect t{x0 + i * w, y0 + j * h, w, h};
      if (p) { // 보이는 만큼만 잘라 그린다
        const Rect v = meet(t, clip);
        if (v.w > 0 && v.h > 0) blit(*p, {(v.x - t.x) * p->w / w, (v.y - t.y) * p->h / h, v.w * p->w / w, v.h * p->h / h}, v, 1, v.w * v.h < w * h * 0.98 ? 9 : 0.5);
      } else if (drawn) sketch(l.img.url, t);
      else if (l.img.k == Image::Conic) { if (const Kept *k = conic(l.img, t)) { const D2D1_RECT_F q = box(t); c->DrawBitmap(k->b.get(), &q, 1, D2D1_INTERPOLATION_MODE_LINEAR); } }
      else { const auto b = gradient(l.img, t); c->FillRectangle(box(t), b.get()); }
    }
    if (clipped) popClip(rr);
  }
  void pushClip(const Rect &r, const Round &rr) {
    if (root) open.push_back({r, rr, M});
    if (rr.any) c->PushLayer(D2D1::LayerParameters1(box(r), shapeOf(r, rr).get(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE, D2D1::IdentityMatrix(), 1, nullptr, D2D1_LAYER_OPTIONS1_NONE), nullptr);
    else c->PushAxisAlignedClip(box(r), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
  }
  void popClip(const Round &rr) { if (root) open.pop_back(); rr.any ? c->PopLayer() : c->PopAxisAlignedClip(); }

  // ---------------------------------- 그림자
  /** 흐린 모양을 만든다. draw 가 그린 것을 s 만큼 흐린다. area 는 만들 자리 */
  template <class F> const Kept *blurred(const string &key, const Rect &area, double sigma, F draw, const std::function<void(ID2D1DeviceContext *)> &after = {}) {
    if (const Kept *k = shade(key)) return k;
    const Rect a = whole(times(area, K));
    if (a.w < 1 || a.h < 1 || a.w > 8000 || a.h > 8000) return nullptr;
    const Matrix3x2F own = Matrix3x2F::Scale((float)K, (float)K) * Matrix3x2F::Translation((float)-a.x, (float)-a.y);
    Sheet s = lend((int)a.w, (int)a.h);
    s.c->BeginDraw(), s.c->SetTransform(own), s.c->Clear();
    draw(s.c.get());
    s.c->EndDraw();
    Ref<ID2D1Bitmap1> out = Draw::canvas((int)a.w, (int)a.h);
    Ref<ID2D1Effect> fx;
    Ref<ID2D1DeviceContext> &c2 = maker();
    c2->SetTarget(out.get()), c2->BeginDraw(), c2->SetTransform(Matrix3x2F::Identity()), c2->Clear();
    c2->CreateEffect(CLSID_D2D1GaussianBlur, fx.out());
    fx->SetInput(0, s.b.get()), fx->SetValue(D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION, (float)(sigma * K)), fx->SetValue(D2D1_GAUSSIANBLUR_PROP_BORDER_MODE, D2D1_BORDER_MODE_SOFT), fx->SetValue(D2D1_GAUSSIANBLUR_PROP_OPTIMIZATION, D2D1_PROPERTY_TYPE_ENUM, (const BYTE *)&BEST, sizeof BEST);
    c2->DrawImage(fx.get());
    if (after) c2->SetTransform(own), after(c2.get());
    c2->EndDraw(), c2->SetTarget(nullptr);
    back(std::move(s));
    return keep(key, std::move(out), a.x / K, a.y / K);
  }
  static Ref<ID2D1DeviceContext> &maker() { static Ref<ID2D1DeviceContext> c = Draw::context(); return c; }
  static Ref<ID2D1SolidColorBrush> brush(ID2D1DeviceContext *d, const Color &q) { Ref<ID2D1SolidColorBrush> b; d->CreateSolidColorBrush(ink(q), b.out()); return b; }
  static string keyOf(char k, const Rect &r, const Round &rr, const Shadow &s) {
    char b[220];
    snprintf(b, sizeof b, "%c%g,%g|%g %g %g %g %g %g %g %g|%g %g %g %g|%g %g %g %g", k, r.w, r.h, rr.r[0][0], rr.r[0][1], rr.r[1][0], rr.r[1][1], rr.r[2][0], rr.r[2][1], rr.r[3][0], rr.r[3][1], s.x, s.y, s.blur, s.spread, s.c.r, s.c.g, s.c.b, s.c.a);
    return b;
  }
  void put(const Kept *k, double x, double y, double a = 1) { if (!k) return; const auto s = k->b->GetPixelSize(); const D2D1_RECT_F q = box({x, y, s.width / K, s.height / K}); c->DrawBitmap(k->b.get(), &q, (float)a, D2D1_INTERPOLATION_MODE_LINEAR); }
  /** 바깥 그림자. 상자가 있는 자리에는 그리지 않는다 */
  void outer(const Shadow &s, const Rect &r, const Round &rr) {
    if (s.c.a <= 0) return;
    const float g[4] = {-s.spread, -s.spread, -s.spread, -s.spread};
    const Rect q = grow({r.x + s.x, r.y + s.y, r.w, r.h}, s.spread);
    if (q.w <= 0 || q.h <= 0) return;
    const Round qr = inset(rr, g);
    if (!wide(s)) {
      Ref<ID2D1PathGeometry1> a = shapeOf(q, qr), b = shapeOf(r, rr), o;
      Ref<ID2D1GeometrySink> k;
      Draw::d2d->CreatePathGeometry(o.out()), o->Open(k.out()), a->CombineWithGeometry(b.get(), D2D1_COMBINE_MODE_EXCLUDE, nullptr, k.get()), k->Close();
      c->FillGeometry(o.get(), of(s.c));
      return;
    }
    const Rect zero{0, 0, r.w, r.h};
    const double m = s.blur * 1.5 + 2;
    const Kept *k = blurred(keyOf('o', r, rr, s), grow({q.x - r.x, q.y - r.y, q.w, q.h}, m), s.blur / 2, [&](ID2D1DeviceContext *d) { d->FillGeometry(shapeOf({q.x - r.x, q.y - r.y, q.w, q.h}, qr).get(), brush(d, s.c).get()); },
                            [&](ID2D1DeviceContext *d) { hole(d, zero, rr); });
    if (k) put(k, r.x + k->x, r.y + k->y);
  }
  /** 이미 그린 것에서 모양만큼 지운다 */
  static void hole(ID2D1DeviceContext *d, const Rect &r, const Round &rr) {
    const Rect wider = grow(r, 4000);
    const Round none;
    Ref<ID2D1CommandList> l;
    Ref<ID2D1Image> to;
    Matrix3x2F t;
    d->GetTransform(&t);
    Ref<ID2D1DeviceContext> &q = eraser();
    d->CreateCommandList(l.out()), q->SetTarget(l.get()), q->BeginDraw(), q->SetTransform(t);
    q->FillGeometry(shapeOf(wider, none, &r, &rr).get(), brush(q.get(), {0, 0, 0, 1}).get());
    q->EndDraw(), l->Close(), q->SetTarget(nullptr);
    d->SetTransform(Matrix3x2F::Identity());
    d->DrawImage(l.get(), D2D1_INTERPOLATION_MODE_NEAREST_NEIGHBOR, D2D1_COMPOSITE_MODE_DESTINATION_IN);
    d->SetTransform(t);
  }
  static Ref<ID2D1DeviceContext> &eraser() { static Ref<ID2D1DeviceContext> c = Draw::context(); return c; }
  /** 안쪽 그림자. r 은 테두리 안쪽(padding box) */
  void inner(const Shadow &s, const Rect &r, const Round &rr) {
    if (s.c.a <= 0) return;
    const float g[4] = {s.spread, s.spread, s.spread, s.spread};
    const Rect q = grow({r.x + s.x, r.y + s.y, r.w, r.h}, -s.spread);
    const Round qr = inset(rr, g);
    if (!wide(s)) {
      pushClip(r, rr), c->FillGeometry(shapeOf(grow(r, std::fabs(s.x) + std::fabs(s.y) + 2), {}, &q, &qr).get(), of(s.c)), popClip(rr);
      return;
    }
    const double m = s.blur * 1.5 + std::fabs(s.x) + std::fabs(s.y) + 4;
    const Rect zero{0, 0, r.w, r.h}, hol{q.x - r.x, q.y - r.y, q.w, q.h};
    const Kept *k = blurred(keyOf('i', r, rr, s), grow(zero, m), s.blur / 2, [&](ID2D1DeviceContext *d) { d->FillGeometry(shapeOf(grow(zero, m + s.blur * 2), {}, &hol, &qr).get(), brush(d, s.c).get()); });
    if (k) pushClip(r, rr), put(k, r.x + k->x, r.y + k->y), popClip(rr);
  }

  // ---------------------------------- 테두리
  void border(const El &e, const Rect &r, const Round &rr) {
    const Flow &f = e.f();
    const Look &l = e.l();
    if (l.edge.img.k) {
      double w[4];
      for (int i = 0; i < 4; i++) { const Len &q = l.edge.w[i]; w[i] = q.k == Len::Val ? q.at(i % 2 ? r.w : r.h) : l.edge.scale[i] * f.bor[i]; }
      if (l.edge.img.k != Image::Url) { // 번지는 색으로 두른 것
        const auto b = gradient(l.edge.img, r);
        const Rect in{r.x + w[3], r.y + w[0], r.w - w[1] - w[3], r.h - w[0] - w[2]};
        c->FillGeometry(shapeOf(r, {}, &in, &NONE).get(), b.get());
        return;
      }
      Pic *p = Draw::pic(l.edge.img.url);
      if (!p) return;
      const double k = std::min({1.0, w[1] + w[3] > 0 ? r.w / (w[1] + w[3]) : 1.0, w[0] + w[2] > 0 ? r.h / (w[0] + w[2]) : 1.0});
      for (double &q : w) q *= k;
      const float *s = l.edge.slice;
      const double sx[4] = {0, s[3], (double)p->w - s[1], (double)p->w}, sy[4] = {0, s[0], (double)p->h - s[2], (double)p->h}, dx[4] = {r.x, r.x + floor(w[3] * K) / K, r.x + r.w - floor(w[1] * K) / K, r.x + r.w}, dy[4] = {r.y, r.y + floor(w[0] * K) / K, r.y + r.h - floor(w[2] * K) / K, r.y + r.h};
      for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) if (i != 1 || j != 1 || l.edge.fill) blit(*p, {sx[i], sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j]}, {dx[i], dy[j], dx[i + 1] - dx[i], dy[j + 1] - dy[j]});
      return;
    }
    bool any = false, same = true;
    for (int i = 0; i < 4; i++) any |= e.bor[i] > 0 && l.borC[i].a > 0, same &= f.bor[i] == f.bor[0] && l.borC[i] == l.borC[0];
    if (!any) return;
    if (same || rr.any) {
      const Rect in = cut(r, f.bor);
      const Round ir = inset(rr, f.bor);
      int one = 0;
      while (one < 3 && !(f.bor[one] > 0)) one++;
      bool mixed = false;
      for (int i = 0; i < 4; i++) mixed |= f.bor[i] > 0 && !(l.borC[i] == l.borC[one]);
      if (!mixed) { c->FillGeometry(shapeOf(r, rr, &in, &ir).get(), of(l.borC[one])); return; }
      Ref<ID2D1PathGeometry1> ring = shapeOf(r, rr, &in, &ir);
      for (int i = 0; i < 4; i++) if (f.bor[i] > 0 && l.borC[i].a > 0) { // 변마다 색이 다르면 귀퉁이에서 비스듬히 나눈다
        const Rect half = i == 0 ? Rect{r.x, r.y, r.w, r.h / 2} : i == 2 ? Rect{r.x, r.y + r.h / 2, r.w, r.h / 2} : i == 3 ? Rect{r.x, r.y, r.w / 2, r.h} : Rect{r.x + r.w / 2, r.y, r.w / 2, r.h};
        Ref<ID2D1PathGeometry1> tri;
        Ref<ID2D1GeometrySink> s;
        Draw::d2d->CreatePathGeometry(tri.out()), tri->Open(s.out());
        const float x0 = (float)r.x, y0 = (float)r.y, x1 = (float)(r.x + r.w), y1 = (float)(r.y + r.h), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        const D2D1_POINT_2F a = i == 0 ? D2D1_POINT_2F{x0, y0} : i == 1 ? D2D1_POINT_2F{x1, y0} : i == 2 ? D2D1_POINT_2F{x1, y1} : D2D1_POINT_2F{x0, y1}, b = i == 0 ? D2D1_POINT_2F{x1, y0} : i == 1 ? D2D1_POINT_2F{x1, y1} : i == 2 ? D2D1_POINT_2F{x0, y1} : D2D1_POINT_2F{x0, y0};
        s->BeginFigure(a, D2D1_FIGURE_BEGIN_FILLED), s->AddLine(b), s->AddLine({mx, my}), s->EndFigure(D2D1_FIGURE_END_CLOSED), s->Close();
        c->PushLayer(D2D1::LayerParameters1(box(half), tri.get(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE, D2D1::IdentityMatrix(), 1, nullptr, D2D1_LAYER_OPTIONS1_NONE), nullptr), c->FillGeometry(ring.get(), of(l.borC[i])), c->PopLayer();
      }
      return;
    }
    if (e.rim[0] >= 0) { if (e.rim[0] > 0) { const double y = dot(at(e).y - 0.01); c->FillRectangle(box({r.x, y, r.w, std::max(1.0, floor(K)) / K}), of(l.borC[0].a > 0 ? l.borC[0] : l.borC[2])); } return; } // 표의 선
    const double b0 = f.bor[0], b1 = f.bor[1], b2 = f.bor[2], b3 = f.bor[3];
    if (b0 && l.borC[0].a > 0) c->FillRectangle(box({r.x, r.y, r.w, b0}), of(l.borC[0]));
    if (b2 && l.borC[2].a > 0) c->FillRectangle(box({r.x, r.y + r.h - b2, r.w, b2}), of(l.borC[2]));
    if (b3 && l.borC[3].a > 0) c->FillRectangle(box({r.x, r.y + b0, b3, r.h - b0 - b2}), of(l.borC[3]));
    if (b1 && l.borC[1].a > 0) c->FillRectangle(box({r.x + r.w - b1, r.y + b0, b1, r.h - b0 - b2}), of(l.borC[1]));
  }
  inline static const Round NONE{};

  /** 상자의 겉: 그림자, 바탕, 테두리 */
  void decorate(El &e, const Rect &raw) {
    const Look &l = e.l();
    if (!l.visible) return;
    const Rect r = snap(raw), in = cut(r, e.f().bor);
    if (r.w <= 0 || r.h <= 0) { if (l.box.empty() || (l.box[0].spread <= 0 && !wide(l.box[0]))) return; }
    const Round rr = round(e, r), ir = inset(rr, e.f().bor);
    for (size_t i = l.box.size(); i--;) if (!l.box[i].inset) outer(l.box[i], r, rr);
    if (l.bg.a > 0) rr.any ? c->FillGeometry(shapeOf(r, rr).get(), of(l.bg)) : c->FillRectangle(box(r), of(l.bg));
    if (!l.clipText) for (size_t i = l.bgs.size(); i--;) layer(l.bgs[i], in, r, rr, l.bgs.size() == 1);
    for (size_t i = l.box.size(); i--;) if (l.box[i].inset) inner(l.box[i], in, ir);
    border(e, r, rr);
    if (l.outW > 0 && l.outC.a > 0) { const double o = l.outOff; const float a[4] = {(float)-o, (float)-o, (float)-o, (float)-o}, b[4] = {(float)(-o - l.outW), (float)(-o - l.outW), (float)(-o - l.outW), (float)(-o - l.outW)}; const Rect x = grow(r, o + l.outW), y = grow(r, o); const Round xr = inset(rr, b), yr = inset(rr, a); c->FillGeometry(shapeOf(x, xr, &y, &yr).get(), of(l.outC)); }
  }

  // ---------------------------------- 글
  /** 색이 번지는 글자는 윤곽을 채운다 (크롬도 이때는 글자를 굵게 하지 않는다) */
  void inked(const Shaped &s, float x, float y, ID2D1Brush *b) {
    Ref<ID2D1TransformedGeometry> t;
    Draw::d2d->CreateTransformedGeometry(outline(s).get(), Matrix3x2F::Translation(x, y), t.out()), c->FillGeometry(t.get(), b);
  }
  void words(const std::shared_ptr<const Shaped> &run, const Style &st, double x, double base, const El *over) {
    const Look &l = st.l;
    if (!l.visible || !run || run->runs.empty()) return;
    const double y = depth ? base : dot(base);
    const bool lean = st.f.italic;
    if (lean) set(Matrix3x2F(1, 0, -0.2f, 1, (float)(0.2 * y), 0));
    for (size_t i = l.text.size(); i--;) {
      const Shadow &s = l.text[i];
      if (s.c.a <= 0) continue;
      if (!wide(s)) { glyphs(c, *run, (float)(x + s.x), (float)(y + s.y), of(s.c)); continue; }
      char key[160];
      const double left = floor(x * K) / K, fx = floor((x - left) * K * 4) / 4 / K;
      snprintf(key, sizeof key, "t%p %g|%g %g|%g %g %g %g|%zu", (const void *)run.get(), fx, s.blur, st.f.fs, s.c.r, s.c.g, s.c.b, s.c.a, run->runs[0].g.size());
      const double m = s.blur * 1.5 + 3;
      const Kept *k = blurred(key, {-m, -st.f.fs * 1.1 - m, run->w + 2 * m + 2, st.f.fs * 1.5 + 2 * m}, s.blur / 2, [&](ID2D1DeviceContext *d) { glyphs(d, *run, (float)fx, 0, brush(d, s.c).get()); });
      if (k) runsKept[key] = run, put(k, left + s.x + k->x, y + s.y + k->y);
      if (runsKept.size() > 3000) runsKept.clear(), shades.clear(), shadeAt.clear(), shadeBytes = 0;
    }
    if (over) { // 글자 모양으로만 보이는 바탕
      for (size_t i = over->l().bgs.size(); i--;) { const Layer &q = over->l().bgs[i]; if (q.img.k == Image::Linear || q.img.k == Image::Radial) { const Spot p = at(*over); const auto b = gradient(q.img, snap({p.x, p.y, over->w, over->h})); inked(*run, (float)x, (float)y, b.get()); } }
    }
    if (l.color.a > 0) glyphs(c, *run, (float)x, (float)y, of(l.color));
    if (l.under && l.color.a > 0) c->FillRectangle(box({x, y + std::max(1.0, dot(st.f.fs * 0.12)), run->w, std::max(1.0, dot(st.f.fs / 16))}), of(l.color));
    if (lean) set();
  }
  inline static std::unordered_map<string, std::shared_ptr<const Shaped>> runsKept; // 그림자의 열쇠로 쓴 주소가 살아 있게

  // ---------------------------------- 선 그림 (SVG)
  struct Pen { Color fill{0, 0, 0, 1}, stroke; bool f = true, s = false, capRound = false, joinRound = false; float w = 1, sa = 1, fa = 1; };
  void figure(const El &e, Pen p, const Color &cur, Matrix3x2F m) {
    const bool styled = e.now != nullptr && e.parent && e.parent->now;
    if (styled) { const Look &l = e.l(); if ((!l.visible && !white) || e.f().disp == Disp::none) return; p.fill = l.fill, p.stroke = l.stroke, p.f = !l.noFill, p.s = !l.noStroke, p.w = l.strokeW, p.capRound = l.roundCap, p.joinRound = l.roundJoin; }
    else {
      const auto paintOf = [&](const char *k, bool &on, Color &q) { const string v = e.attr(k); if (!v.empty()) on = v != "none", q = v == "currentColor" ? cur : css(v); };
      paintOf("fill", p.f, p.fill), paintOf("stroke", p.s, p.stroke);
      if (const string v = e.attr("stroke-width"); !v.empty()) p.w = std::strtof(v.c_str(), nullptr);
      if (const string v = e.attr("stroke-opacity"); !v.empty()) p.sa = std::strtof(v.c_str(), nullptr);
      if (const string v = e.attr("fill-opacity"); !v.empty()) p.fa = std::strtof(v.c_str(), nullptr);
      if (e.attr("stroke-linecap") == "round") p.capRound = true;
      if (e.attr("stroke-linejoin") == "round") p.joinRound = true;
    }
    if (const string t = e.attr("transform"); t.starts_with("matrix(")) { float v[6] = {1, 0, 0, 1, 0, 0}; const char *q = t.c_str() + 7; for (float &n : v) { char *end; n = std::strtof(q, &end), q = *end == ',' ? end + 1 : end; } m = Matrix3x2F(v[0], v[1], v[2], v[3], v[4], v[5]) * m; }
    Ref<ID2D1Geometry> g;
    if (e.tag == "path") { auto q = pathOf(e.attr("d"), e.attr("fill-rule") == "evenodd"); g = Ref<ID2D1Geometry>(std::exchange(q.p, nullptr)); }
    else if (e.tag == "circle") { Ref<ID2D1EllipseGeometry> q; const auto n = [&](const char *k) { return std::strtof(e.attr(k).c_str(), nullptr); }; Draw::d2d->CreateEllipseGeometry({{n("cx"), n("cy")}, n("r"), n("r")}, q.out()), g = Ref<ID2D1Geometry>(std::exchange(q.p, nullptr)); }
    if (g) {
      set(m);
      if (white) { // 어두운 색으로 칠한 곳은 구멍이다 (톱니바퀴 가운데)
        const string v = e.attr("fill");
        if (p.f && (v.starts_with("#0") || v.starts_with("#1"))) c->SetPrimitiveBlend(D2D1_PRIMITIVE_BLEND_COPY), c->FillGeometry(g.get(), of({0, 0, 0, 0})), c->SetPrimitiveBlend(D2D1_PRIMITIVE_BLEND_SOURCE_OVER), p.f = false;
        p.fill = p.stroke = {1, 1, 1, 1}, p.fa = p.sa = 1, p.capRound = p.joinRound = true;
      }
      if (p.f) c->FillGeometry(g.get(), of(p.fill, p.fa));
      if (p.s && p.w > 0) { const auto cap = p.capRound ? D2D1_CAP_STYLE_ROUND : D2D1_CAP_STYLE_FLAT; Ref<ID2D1StrokeStyle> st; Draw::d2d->CreateStrokeStyle(D2D1::StrokeStyleProperties(cap, cap, cap, p.joinRound ? D2D1_LINE_JOIN_ROUND : D2D1_LINE_JOIN_MITER_OR_BEVEL, 4), nullptr, 0, st.out()); c->DrawGeometry(g.get(), of(p.stroke, p.sa), p.w, st.get()); }
      set();
    }
    for (const ElP &k : e.kids) if (!k->isText()) figure(*k, p, cur, m);
  }
  void drawing(const El &svg, const Rect &r, const Color &cur) {
    float v[4] = {0, 0, (float)r.w, (float)r.h};
    if (const string b = svg.attr("viewBox"); !b.empty()) { const char *q = b.c_str(); for (float &n : v) { char *end; n = std::strtof(q, &end), q = end; } }
    const float s = std::min((float)r.w / v[2], (float)r.h / v[3]);
    const Matrix3x2F m = Matrix3x2F::Translation(-v[0], -v[1]) * Matrix3x2F::Scale(s, s) * Matrix3x2F::Translation((float)(r.x + (r.w - v[2] * s) / 2), (float)(r.y + (r.h - v[3] * s) / 2));
    figure(svg, {}, cur, m);
  }
  /** 스타일에 글로 적힌 SVG */
  void sketch(const string &url, const Rect &t) {
    static std::unordered_map<string, ElP> kept;
    ElP &e = kept[url];
    if (!e) {
      string s;
      for (size_t i = url.find(',') + 1; i < url.size(); i++) if (url[i] == '%' && i + 2 < url.size()) s += (char)std::strtol(url.substr(i + 1, 2).c_str(), nullptr, 16), i += 2; else s += url[i];
      for (const ElP &q : parse(s)) if (q->tag == "svg") e = q;
      if (!e) e = std::make_shared<El>("svg");
    }
    drawing(*e, t, {0, 0, 0, 1});
  }

  // ---------------------------------- 요소의 속
  void content(El &e, const Spot &p) {
    const Rect in = innerOf(e);
    if (!e.l().visible) return;
    if (e.tag == "img") {
      if (Pic *q = Draw::pic(e.attr("src"))) {
        Rect d = in, s{0, 0, (double)q->w, (double)q->h};
        if (e.l().fit == 2) { const double k = std::min(d.w / q->w, d.h / q->h); d = {in.x + (in.w - q->w * k) / 2, in.y + (in.h - q->h * k) / 2, q->w * k, q->h * k}; }
        if (e.l().fit == 1) { const double k = std::max(d.w / q->w, d.h / q->h); s = {(q->w - d.w / k) / 2, (q->h - d.h / k) / 2, d.w / k, d.h / k}; }
        const Round rr = round(e, snap({p.x, p.y, e.w, e.h}));
        if (rr.any) pushClip(snap(in), rr);
        blit(*q, s, snap(d));
        if (rr.any) popClip(rr);
      }
    } else if (e.tag == "svg") drawing(e, in, e.l().color);
    else if (e.tag == "canvas" && e.hold) {
      if (e.apart) return;
      const D2D1_RECT_F q = box(snap(in));
      const Round rr = round(e, snap({p.x, p.y, e.w, e.h}));
      if (rr.any) pushClip(snap(in), rr);
      const bool down = e.glass && !e.upright;
      if (down) set(Matrix3x2F(1, 0, 0, -1, 0, q.top + q.bottom));
      c->DrawBitmap((ID2D1Bitmap *)e.hold, &q, 1, D2D1_INTERPOLATION_MODE_LINEAR);
      if (down) set();
      if (rr.any) popClip(rr);
    } else if (e.tag == "input") field(e, in, p);
  }
  void field(El &e, const Rect &in, const Spot &p) {
    const string type = e.attr("type");
    const Color gold = css("#c99a4a");
    if (type == "range") { // 어두운 홈, 차오른 보랏빛, 금테를 두른 보석 손잡이
      const double lo = atof(e.attr("min").c_str()), hi = e.attr("max").empty() ? 100 : atof(e.attr("max").c_str()), k = clampd((atof(e.value.c_str()) - lo) / std::max(1e-9, hi - lo)), t = in.h, h = dot(t * 0.22), y = dot(in.y + (t - h) / 2), x = in.x + k * (in.w - t);
      const float r = (float)h / 2, in1[4] = {1, 1, 1, 1};
      const Round all{{{r, r}, {r, r}, {r, r}, {r, r}}, true};
      const Rect rail{in.x + t / 2 - 4, y, in.w - t + 8, h}, line = grow(rail, -1);
      const Round lr = inset(all, in1);
      c->FillGeometry(shapeOf(rail, all).get(), of(css("#07040f")));
      pushClip({rail.x, y, x + t / 2 - rail.x, h}, NONE), c->FillGeometry(shapeOf(rail, all).get(), of(css("#6c45d0"))), c->FillRectangle(box({rail.x, y + 1, rail.w, h * 0.34}), of(css("rgba(214, 190, 255, .42)"))), popClip(NONE);
      c->FillGeometry(shapeOf(rail, all, &line, &lr).get(), of(css("rgba(196, 168, 240, .42)")));
      if (Pic *p = Draw::pic("assets/ui/beads.webp")) blit(*p, {0, 0, p->w / 3.0, (double)p->h}, {x, in.y, t, t});
      return;
    }
    if (type == "checkbox") {
      const Round two{{{2, 2}, {2, 2}, {2, 2}, {2, 2}}, true};
      const Rect b = snap(in), i = grow(b, -1);
      const Round ir{{{1, 1}, {1, 1}, {1, 1}, {1, 1}}, true};
      if (e.checked) { c->FillGeometry(shapeOf(b, two).get(), of(gold)); const float s = (float)b.w / 13, x = (float)b.x, y = (float)b.y; Ref<ID2D1PathGeometry1> g; Ref<ID2D1GeometrySink> q; Draw::d2d->CreatePathGeometry(g.out()), g->Open(q.out()), q->BeginFigure({x + 2.6f * s, y + 6.6f * s}, D2D1_FIGURE_BEGIN_HOLLOW), q->AddLine({x + 5.3f * s, y + 9.3f * s}), q->AddLine({x + 10.4f * s, y + 3.8f * s}), q->EndFigure(D2D1_FIGURE_END_OPEN), q->Close(), c->DrawGeometry(g.get(), of({1, 1, 1, 1}), 1.9f * s); }
      else c->FillGeometry(shapeOf(b, two).get(), of(css("#3b3b3b"))), c->FillGeometry(shapeOf(b, two, &i, &ir).get(), of(css("#858585")));
      return;
    }
    const bool empty = e.value.empty();
    const Style &st = empty && e.anon && e.anon->now ? *e.anon->now : *e.now;
    const string say = empty ? e.attr("placeholder") : e.value;
    const bool secret = !empty && type == "password";
    const auto run = secret ? written(e) : shape(st.f, say);
    double x = in.x + (st.f.align == 1 ? std::max(0.0, (in.w - run->w) / 2) : 0) - e.scroll;
    pushClip({in.x, p.y, in.w, e.h}, NONE);
    if (e.focus && !empty && doc.pickA != doc.pickB) { const auto to = [&](int b) { double v = run->w; for (const auto &[i, q] : run->stops) if ((int)i >= b) { v = q; break; } return b <= 0 ? 0 : v; }; const double a = to(std::min(doc.pickA, doc.pickB)), z = to(std::max(doc.pickA, doc.pickB)); c->FillRectangle(box({x + a, p.y + e.flowBase - e.f().fs, z - a, e.f().fs * 1.3}), of(css("rgba(120, 160, 255, .55)"))); }
    if (secret) { const float r = st.f.fs * 0.17f, step = st.f.fs * 0.72f, y = (float)(p.y + e.flowBase - st.f.fs * 0.33); const auto ink = of(st.l.color); for (size_t i = 0; i < e.value.size(); i++) c->FillEllipse({{(float)x + step * ((float)i + 0.45f), y}, r, r}, ink); }
    else if (!say.empty()) words(run, st, x, p.y + e.flowBase, nullptr);
    if (e.focus && doc.blink) { double v = 0; if (!empty) { v = run->w; for (const auto &[i, q] : run->stops) if ((int)i >= doc.pickB) { v = q; break; } } c->FillRectangle(box({dot(x + v), p.y + e.flowBase - e.f().fs * 0.95, 1, e.f().fs * 1.2}), of(e.l().color)); }
    popClip(NONE);
  }

  // ---------------------------------- 흐름
  void openClip(El &e) { const Spot p = at(e); const Rect r = snap({p.x, p.y, e.w, e.h}), in = cut(r, e.f().bor); pushClip(in, inset(round(e, r), e.f().bor)); }
  void shutClip(El &e) { const Spot p = at(e); const Rect r = snap({p.x, p.y, e.w, e.h}); popClip(inset(round(e, r), e.f().bor)); }
  /** 요소 하나를 통째로: 겉, 속, 아이들 */
  void solidly(El &e) {
    if (e.apart || !e.shown || !seen(e)) return skip(e);
    const Spot p = at(e);
    if (e.boxed) decorate(e, {p.x, p.y, e.w, e.h}), content(e, p);
    flow(e);
  }
  void flow(El &e) {
    const bool cl = clips(e) && e.boxed;
    if (cl) openClip(e);
    each(e);
    lines(e, nullptr);
    if (cl) shutClip(e);
    if (e.barW > 0) bar(e);
  }
  void each(El &e) { if (e.tag == "svg") return; kidsOf(e, [&](El &k) { if (!alive(k)) return; if (k.f().disp == Disp::contents) return each(k); if (lifted(k)) return; if (k.boxed && !inlineBox(k, e)) solidly(k); }); }
  static bool under(const El *t, const El *e, bool &lift) { // t 가 e 의 줄 안에서 들린 요소에 들었는지
    lift = false;
    if (e->tag == "#anon") e = e->parent;
    for (const El *q = t; q && q != e; q = q->parent) if (!q->isText() && q->now && q->tag != "#anon" && lifted(*q)) return lift = true;
    return false;
  }
  /** 줄 안의 것들. only 가 있으면 그 요소에 든 것만 */
  void lines(El &e, El *only) {
    if (e.line.empty()) return;
    Spot o = at(e);
    o.y -= e.scroll;
    const std::function<void(El &)> marks = [&](El &k) { // 줄 안 요소의 바탕
      if (k.isText() || !alive(k) || k.boxed || !k.shown) return;
      if (&k != only && lifted(k)) return;
      for (const Rect &b : k.boxes) decorate(k, {o.x + b.x, o.y + b.y, b.w, b.h});
      kidsOf(k, marks);
    };
    if (only) marks(*only); else kidsOf(e, marks);
    for (const Piece &p : e.line) {
      bool lift = false;
      if (only) { if (!p.el->inside(only)) continue; under(p.el, only, lift); } else under(p.el, &e, lift);
      if (lift) continue;
      if (!p.run) { solidly(*p.el); continue; }
      const El *over = nullptr;
      for (const El *q = p.el->parent; q && q->now; q = q->parent) { if (q->l().clipText) { over = q; break; } if (q->boxed) break; }
      words(p.run, *p.el->now, o.x + p.x, o.y + p.base, over);
    }
  }
  void bar(El &e) { // 굴림 막대
    const Spot p = at(e);
    const Rect r = snap({p.x, p.y, e.w, e.h}), t{r.x + r.w - e.f().bor[1] - e.barW, r.y + e.f().bor[0], e.barW, r.h - e.f().bor[0] - e.f().bor[2]};
    c->FillRectangle(box(t), of(e.l().rail));
    const double way = t.h - 24, h = dot(std::max(17.0, way * t.h / e.inH)), y = t.y + 12 + dot((way - h) * (e.inH > t.h ? e.scroll / (e.inH - t.h) : 0));
    c->FillRoundedRectangle({box({t.x + 2, y, t.w - 4, h}), (float)(t.w - 4) / 2, (float)(t.w - 4) / 2}, of(e.l().thumb));
    for (int k = 0; k < 2; k++) {
      const float s = k ? -1.f : 1.f, x = (float)t.x, y0 = (float)(k ? t.y + t.h : t.y);
      Ref<ID2D1PathGeometry1> g;
      Ref<ID2D1GeometrySink> q;
      Draw::d2d->CreatePathGeometry(g.out()), g->Open(q.out()), q->BeginFigure({x + 4.2f, y0 + s * 2.9f}, D2D1_FIGURE_BEGIN_FILLED);
      for (const auto &[u, v] : {std::pair{5.8f, 2.9f}, {8.3f, 6.3f}, {8.f, 7.2f}, {2.f, 7.2f}, {1.7f, 6.3f}}) q->AddLine({x + u, y0 + s * v});
      q->EndFigure(D2D1_FIGURE_END_CLOSED), q->Close(), c->FillGeometry(g.get(), of(e.l().thumb));
    }
  }

  // ---------------------------------- 쌓임 맥락
  /** 층 하나. root 는 이 맥락의 주인: 그 사이의 잘라내기를 다시 건다 */
  void lay(El &k, El &of) {
    if (k.apart || !k.shown || !seen(k)) return skip(k);
    std::vector<El *> cl;
    for (El *q = k.op; q && q->inside(&of); q = q->op) { if (clips(*q)) cl.push_back(q); if (q == &of) break; }
    for (size_t i = cl.size(); i--;) openClip(*cl[i]);
    heap(k) ? stack(k) : own(k);
    for (El *q : cl) shutClip(*q);
  }
  void own(El &e) { // 줄 안에서 들린 것이면 줄의 조각을 찾아 그린다
    if (e.boxed) return solidly(e);
    if (e.op) lines(*e.op, &e);
    if (e.op && e.tag != "#text") each(e);
  }
  void body(El &e) {
    const Spot p = at(e);
    if (e.boxed) decorate(e, {p.x, p.y, e.w, e.h}), content(e, p);
    std::vector<Lay> up;
    if (e.tag != "svg") collect(e, up);
    std::stable_sort(up.begin(), up.end(), [](const Lay &a, const Lay &b) { return a.z < b.z; });
    // 뒤를 흐리는 창이 있으면, 그 앞까지 그린 것을 따로 모아 흐린다
    size_t hazy = 0;
    for (size_t i = up.size(); i-- && !hazy;) if (up[i].e->l().back > 0 && up[i].e->shown && up[i].z >= 0) hazy = i + 1;
    const auto below = [&](Painter &q) { bool done = false; for (size_t i = 0; i < (hazy ? hazy - 1 : up.size()); i++) { if (up[i].z >= 0 && !done) q.inside(e), done = true; q.lay(*up[i].e, e); } if (!done) q.inside(e); };
    if (!hazy) return below(*this);
    const double s = up[hazy - 1].e->l().back;
    group(grow(cull, s * K * 3 + 2), below, [&](Painter &, Sheet &t, const Rect &a) { Ref<ID2D1Effect> fx = effect(CLSID_D2D1GaussianBlur, t.b.get()); fx->SetValue(D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION, (float)(s * K)); draw(fx.get(), a); });
    for (size_t i = hazy - 1; i < up.size(); i++) lay(*up[i].e, e);
  }
  void inside(El &e) { e.boxed ? flow(e) : e.op ? lines(*e.op, &e) : void(); }

  // ---------------------------------- 따로 그려 합치기
  Ref<ID2D1Effect> effect(REFCLSID id, ID2D1Image *in) { Ref<ID2D1Effect> fx; c->CreateEffect(id, fx.out()), fx->SetInput(0, in); return fx; }
  static void chain(Ref<ID2D1Effect> &to, ID2D1Effect *from, int i = 0) { Ref<ID2D1Image> o; from->GetOutput(o.out()), to->SetInput(i, o.get()); }
  void draw(ID2D1Effect *fx, const Rect &a) { c->SetTransform(Matrix3x2F::Identity()); const D2D1_POINT_2F p = {(float)(a.x - ox), (float)(a.y - oy)}; c->DrawImage(fx, &p), set(); }
  template <class In, class Out> void group(const Rect &want, In in, Out out) {
    const Rect a = whole(want);
    if (a.w < 1 || a.h < 1 || a.w > 9000 || a.h > 9000) return;
    Sheet s = lend((int)a.w, (int)a.h);
    s.c->BeginDraw(), s.c->SetTransform(Matrix3x2F::Identity()), s.c->Clear();
    {
      Painter q(s.c.get(), a.x, a.y, a);
      q.M = M, q.depth = depth, q.flatInk = flatInk;
      s.c->PushAxisAlignedClip({0, 0, (float)a.w, (float)a.h}, D2D1_ANTIALIAS_MODE_ALIASED);
      q.set(), in(q);
      s.c->PopAxisAlignedClip();
    }
    s.c->EndDraw();
    out(*this, s, a);
    held.push_back(std::move(s)); // 큰 판에 다 그려질 때까지 갖고 있는다
  }
  inline static std::vector<Sheet> held;
  static Ref<ID2D1Effect> matrix(Painter &q, ID2D1Effect *from, ID2D1Image *img, const D2D1_MATRIX_5X4_F &m) {
    Ref<ID2D1Effect> fx;
    q.c->CreateEffect(CLSID_D2D1ColorMatrix, fx.out());
    from ? chain(fx, from) : fx->SetInput(0, img);
    fx->SetValue(D2D1_COLORMATRIX_PROP_COLOR_MATRIX, m), fx->SetValue(D2D1_COLORMATRIX_PROP_CLAMP_OUTPUT, TRUE);
    return fx;
  }
  Ref<ID2D1Effect> filters(const std::vector<Filter> &list, ID2D1Image *img) {
    Ref<ID2D1Effect> last;
    const float z = (float)zoom();
    for (const Filter &f : list) {
      const float v = f.v;
      const auto sat = [&](float s) { return D2D1::Matrix5x4F(.213f + .787f * s, .213f - .213f * s, .213f - .213f * s, 0, .715f - .715f * s, .715f + .285f * s, .715f - .715f * s, 0, .072f - .072f * s, .072f - .072f * s, .072f + .928f * s, 0, 0, 0, 0, 1, 0, 0, 0, 0); };
      if (f.k == Filter::Bright) last = matrix(*this, last.get(), img, D2D1::Matrix5x4F(v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0, 0, 0, 0, 1, 0, 0, 0, 0));
      else if (f.k == Filter::Saturate) last = matrix(*this, last.get(), img, sat(v));
      else if (f.k == Filter::Gray) last = matrix(*this, last.get(), img, sat(1 - std::min(1.f, v)));
      else if (f.k == Filter::Blur) { Ref<ID2D1Effect> b; c->CreateEffect(CLSID_D2D1GaussianBlur, b.out()); last ? chain(b, last.get()) : b->SetInput(0, img); b->SetValue(D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION, v * z); last = b; }
      else {
        Ref<ID2D1Effect> s, m, o;
        c->CreateEffect(CLSID_D2D1Shadow, s.out()), last ? chain(s, last.get()) : s->SetInput(0, img);
        s->SetValue(D2D1_SHADOW_PROP_BLUR_STANDARD_DEVIATION, std::max(0.01f, f.s.blur * z)), s->SetValue(D2D1_SHADOW_PROP_COLOR, D2D1::Vector4F((float)f.s.c.r, (float)f.s.c.g, (float)f.s.c.b, (float)f.s.c.a));
        c->CreateEffect(CLSID_D2D12DAffineTransform, m.out()), chain(m, s.get());
        m->SetValue(D2D1_2DAFFINETRANSFORM_PROP_TRANSFORM_MATRIX, Matrix3x2F::Translation(f.s.x * z, f.s.y * z)), m->SetValue(D2D1_2DAFFINETRANSFORM_PROP_INTERPOLATION_MODE, D2D1_2DAFFINETRANSFORM_INTERPOLATION_MODE_LINEAR);
        c->CreateEffect(CLSID_D2D1Composite, o.out()), chain(o, m.get(), 0);
        if (last) chain(o, last.get(), 1); else o->SetInput(1, img);
        last = o;
      }
    }
    return last;
  }
  void stack(El &e) {
    if (!e.shown || !seen(e)) return skip(e);
    const Look &l = e.l();
    if (l.opacity <= 0.002f) return skip(e);
    const Matrix3x2F M0 = M;
    const int d0 = depth;
    const Spot p = at(e);
    const bool deep = deepXf(e);
    if (warped(e) && !deep) {
      const auto f = flat(e);
      M = Matrix3x2F::Translation((float)-p.x, (float)-p.y) * Matrix3x2F((float)f[0], (float)f[1], (float)f[2], (float)f[3], (float)f[4], (float)f[5]) * Matrix3x2F::Translation((float)p.x, (float)p.y) * M;
      if (std::fabs(f[0] - 1) + std::fabs(f[1]) + std::fabs(f[2]) + std::fabs(f[3] - 1) > 1e-6) depth++; // 늘이거나 돌린 것 안에서는 점에 맞추지 않는다
      set();
    }
    const bool apart = !l.filter.empty() || !l.mask.empty() || deep || l.screen;
    const bool shaped = !l.clip.empty();
    if (shaped || (l.opacity < 1 && !apart)) {
      Ref<ID2D1PathGeometry1> g;
      if (shaped) { Ref<ID2D1GeometrySink> s; Draw::d2d->CreatePathGeometry(g.out()), g->Open(s.out()); bool first = true; for (const auto &[x, y] : l.clip) { const D2D1_POINT_2F q = {(float)(p.x + x.at(e.w)), (float)(p.y + y.at(e.h))}; first ? s->BeginFigure(q, D2D1_FIGURE_BEGIN_FILLED) : s->AddLine(q); first = false; } s->EndFigure(D2D1_FIGURE_END_CLOSED), s->Close(); }
      c->PushLayer(D2D1::LayerParameters1(D2D1::InfiniteRect(), g.get(), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE, D2D1::IdentityMatrix(), apart ? 1 : l.opacity, nullptr, D2D1_LAYER_OPTIONS1_NONE), nullptr);
    }
    if (!apart) body(e);
    else if (deep) tilt(e, p);
    else {
      double m = 2;
      for (const Filter &f : l.filter) m += f.k == Filter::Drop ? f.s.blur * 3 + std::max(std::fabs(f.s.x), std::fabs(f.s.y)) : f.k == Filter::Blur ? f.v * 3 : 0;
      group(flatInk ? cull : meet(grow(cull, m * zoom()), times(e.ink, K)), [&](Painter &q) { q.body(e), q.veil(e); }, [&](Painter &, Sheet &t, const Rect &a) {
        const Ref<ID2D1Effect> fx = filters(l.filter, t.b.get());
        if (l.opacity < 1) c->PushLayer(D2D1::LayerParameters1(D2D1::InfiniteRect(), nullptr, D2D1_ANTIALIAS_MODE_ALIASED, D2D1::IdentityMatrix(), l.opacity, nullptr, D2D1_LAYER_OPTIONS1_NONE), nullptr);
        if (fx) draw(fx.get(), a);
        else { c->SetTransform(Matrix3x2F::Identity()); const D2D1_RECT_F q = {(float)(a.x - ox), (float)(a.y - oy), (float)(a.x - ox + a.w), (float)(a.y - oy + a.h)}, s = {0, 0, (float)a.w, (float)a.h}; if (l.screen) c->SetPrimitiveBlend(D2D1_PRIMITIVE_BLEND_ADD); c->DrawBitmap(t.b.get(), &q, 1, D2D1_INTERPOLATION_MODE_NEAREST_NEIGHBOR, &s), c->SetPrimitiveBlend(D2D1_PRIMITIVE_BLEND_SOURCE_OVER), set(); }
        if (l.opacity < 1) c->PopLayer();
      });
    }
    if (shaped || (l.opacity < 1 && !apart)) c->PopLayer();
    M = M0, depth = d0, set();
  }
  /** 가리개(mask): 이미 그린 것에 곱한다 */
  void veil(El &e) {
    const Look &l = e.l();
    if (l.mask.empty()) return;
    const Spot p = at(e);
    const Rect r = snap({p.x, p.y, e.w, e.h}), in = cut(r, e.f().bor);
    const auto veiled = [&](size_t a, size_t b) { group(cull, [&](Painter &q) { for (size_t i = b; i-- > a;) q.layer(l.mask[i], in, r, NONE, true); }, [&](Painter &, Sheet &t, const Rect &z) { c->SetTransform(Matrix3x2F::Identity()); const D2D1_POINT_2F at = {(float)(z.x - ox), (float)(z.y - oy)}; const D2D1_RECT_F s = {0, 0, (float)z.w, (float)z.h}; c->DrawImage(t.b.get(), &at, &s, D2D1_INTERPOLATION_MODE_NEAREST_NEIGHBOR, D2D1_COMPOSITE_MODE_DESTINATION_IN), set(); }); };
    if (l.both) for (size_t i = 0; i < l.mask.size(); i++) veiled(i, i + 1); else veiled(0, l.mask.size());
  }
  /** 원근이 든 변형: 반듯하게 그린 뒤 기울여 붙인다 */
  void tilt(El &e, const Spot &p) {
    const Look &l = e.l();
    const double ex = p.x + l.ox.at(e.w), ey = p.y + l.oy.at(e.h);
    Turn own; // 뒤에 적은 것부터 먼저 먹는다
    const auto also = [&](const Turn &q) { own = q * own; };
    also(Turn::move(l.tx.at(e.w), l.ty.at(e.h)));
    if (l.rot) also(Turn::spin(0, 1, l.rot));
    also(Turn::size(l.sx, l.sy));
    for (const Xf &x : l.xf) switch (x.k) {
      case Xf::Move: also(Turn::move(x.x.at(e.w), x.y.at(e.h), x.a)); break;
      case Xf::Scale: also(Turn::size(x.a, x.b)); break;
      case Xf::Turn: also(Turn::spin(0, 1, x.a)); break;
      case Xf::TurnX: also(Turn::spin(1, 2, x.a)); break;
      case Xf::TurnY: also(Turn::spin(2, 0, x.a)); break;
      case Xf::Persp: also(Turn::far_(x.a)); break;
    }
    Turn m = Turn::move(-ex, -ey) * own * Turn::move(ex, ey);
    if (const El *u = e.parent; u && u->l().persp > 0) { const Spot o = at(*u); const double cx = o.x + u->w / 2, cy = o.y + u->h / 2; m = m * Turn::move(-cx, -cy) * Turn::far_(u->l().persp) * Turn::move(cx, cy); }
    const Matrix3x2F M1 = M;
    const Rect a = whole(times(grow({p.x, p.y, e.w, e.h}, 40), K));
    const Rect cull0 = cull;
    group(a, [&](Painter &q) { q.M = Matrix3x2F::Scale((float)K, (float)K), q.set(), q.flatInk = true; q.body(e), q.veil(e); }, [&](Painter &, Sheet &t, const Rect &z) {
      ID2D1Image *img = t.b.get();
      Ref<ID2D1Effect> fx = filters(l.filter, img);
      ID2D1Bitmap *b = t.b.get();
      Sheet s2{};
      if (fx) { s2 = lend((int)z.w, (int)z.h), s2.c->BeginDraw(), s2.c->SetTransform(Matrix3x2F::Identity()), s2.c->Clear(), s2.c->DrawImage(fx.get()), s2.c->EndDraw(), b = s2.b.get(); }
      const D2D1_RECT_F q = box(times(z, 1 / K)), s = {0, 0, (float)z.w, (float)z.h};
      M = M1, set(), c->DrawBitmap(b, &q, l.opacity, D2D1_INTERPOLATION_MODE_LINEAR, &s, &m);
      if (s2.w) held.push_back(std::move(s2));
    });
    cull = cull0;
  }
};
} // namespace

Rect innerOf(const El &e) { const Spot p = at(e); return {p.x + e.pad[3] + e.bor[3], p.y + e.pad[0] + e.bor[0], std::max(0.0, e.w - e.pad[1] - e.pad[3] - e.bor[1] - e.bor[3]), std::max(0.0, e.h - e.pad[0] - e.pad[2] - e.bor[0] - e.bor[2])}; }
double haze() { double m = 0; const std::function<void(const El &)> go = [&](const El &e) { for (const ElP &k : e.kids) if (!k->isText() && k->shown && k->now) { m = std::max(m, (double)k->l().back * std::min(1.f, k->l().opacity)); } }; if (doc.body) go(*doc.body); return m; }

/** 변형이 없거나 자리만 옮기는 것인지. 옮긴 만큼을 더한다 */
static bool slid(const El &e, double &x, double &y) {
  if (!warped(e)) return true;
  if (deepXf(e)) return false;
  const auto f = flat(e);
  x += f[4], y += f[5];
  return std::fabs(f[0] - 1) + std::fabs(f[1]) + std::fabs(f[2]) + std::fabs(f[3] - 1) < 1e-6;
}
Rect snapped(const El &e) { Rect r = snap(innerOf(e)); for (const El *q = &e; q; q = q->parent) slid(*q, r.x, r.y); return r; }
Ref<ID2D1PathGeometry1> path(const string &d, bool odd) { return pathOf(d, odd); }
void etch(ID2D1DeviceContext *c, const Matrix3x2F &m, const El &svg, double w, double h) { Painter p(c, 0, 0, {}); p.M = m, p.white = true, p.drawing(svg, {0, 0, w, h}, {1, 1, 1, 1}); }

/** 그림판 e 를 메뉴에 섞지 않고 바로 얹어도 같은 모습인지: 위의 요소들이 비치거나 기울거나 흐려지지 않아야 한다 */
static bool plain(const El &e) {
  double x = 0, y = 0;
  if (!e.shown || !e.now || !e.hold || !e.l().visible || !slid(e, x, y) || !e.l().filter.empty() || !e.l().mask.empty() || !e.l().clip.empty() || e.l().screen) return false;
  const El *top = &e;
  for (const El *q = e.parent; q; q = q->parent) {
    const Look &l = q->l();
    if (!q->shown || l.opacity < 1 || !slid(*q, x, y) || !l.filter.empty() || !l.mask.empty() || !l.clip.empty() || l.screen) return false;
    if (q->parent == doc.body.get()) top = q;
  }
  if (doc.body) for (const ElP &k : doc.body->kids) if (!k->isText() && k.get() != top && k->shown && k->now && k->l().back > 0 && k->l().opacity > 0 && k->l().z >= top->l().z) return false; // 뒤를 흐리는 창의 아래에 있다
  return true;
}
const vector<El *> &split() {
  static vector<El *> now;
  now.clear();
  for (const ElP &e : doc.panes) if ((e->apart = plain(*e))) now.push_back(e.get());
  if (now != Painter::gaps) Painter::gaps = now, stain({0, 0, doc.w, doc.h});
  return Painter::gaps;
}
void paint(const vector<ID2D1Bitmap1 *> &to, const vector<Rect> &list) {
  static Ref<ID2D1DeviceContext> c = Draw::context();
  if (list.empty()) return;
  settle();
  if (K != doc.ratio) K = doc.ratio, shades.clear(), shadeAt.clear(), shadeBytes = 0; // 다른 배율로 만든 그림자는 버린다
  Painter::pages = to;
  c->SetTarget(to[0]), c->BeginDraw();
  for (const Rect &r : list) {
    Painter p(c.get(), 0, 0, whole(times(r, K)));
    p.root = true, p.start(), p.body(*doc.html);
    while (p.page < Painter::gaps.size()) p.cross();
    p.finish();
  }
  c->EndDraw(), c->SetTarget(nullptr);
  for (auto &s : Painter::held) back(std::move(s));
  Painter::held.clear();
}
} // namespace Ui
