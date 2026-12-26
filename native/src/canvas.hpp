// 2D 그림판. 웹의 CanvasRenderingContext2D 와 같은 이름과 뜻을 쓴다. 글자와 선은 윈도우의 Direct2D 가 그린다 (paint.cpp)
#pragma once
#include "base.hpp"

/** 색. 0 에서 1, 곱하지 않은 투명도 */
struct Color { double r = 0, g = 0, b = 0, a = 1; };
/** CSS 로 적은 색: #rgb, #rrggbb, #rrggbbaa, rgb(), rgba(), transparent, white, black */
inline Color css(std::string_view s) {
  while (!s.empty() && s.front() == ' ') s.remove_prefix(1);
  if (s.empty() || s == "transparent" || s == "none") return {0, 0, 0, 0};
  if (s == "white" || s == "#fff") return {1, 1, 1, 1};
  if (s == "black") return {0, 0, 0, 1};
  if (s[0] == '#') {
    const auto hex = [&](size_t i) { const char c = s[i]; return c <= '9' ? c - '0' : (c | 32) - 'a' + 10; };
    if (s.size() < 6) return {hex(1) / 15.0, hex(2) / 15.0, hex(3) / 15.0, s.size() > 4 ? hex(4) / 15.0 : 1};
    const auto two = [&](size_t i) { return (hex(i) * 16 + hex(i + 1)) / 255.0; };
    return {two(1), two(3), two(5), s.size() > 8 ? two(7) : 1};
  }
  double v[4] = {0, 0, 0, 1};
  size_t p = s.find('(');
  for (int i = 0; i < 4 && p != std::string_view::npos && p + 1 < s.size(); i++) {
    char b[24] = {};
    size_t n = 0;
    for (p++; p < s.size() && s[p] != ',' && s[p] != ')' && s[p] != '/'; p++) if (s[p] != ' ' && n < 23) b[n++] = s[p];
      else if (n && s[p] == ' ' && p + 1 < s.size() && s[p + 1] != ',' && s[p + 1] != '/' && s[p + 1] != ')' && s[p + 1] != ' ') break;
    v[i] = std::strtod(b, nullptr) / (i < 3 ? 255 : n && b[n - 1] == '%' ? 100 : 1);
    if (p >= s.size() || s[p] == ')') break;
  }
  return {v[0], v[1], v[2], v[3]};
}

struct Gradient {
  enum Kind { Linear, Radial, Conic } kind = Linear;
  double x0 = 0, y0 = 0, r0 = 0, x1 = 0, y1 = 0, r1 = 0;
  vector<std::pair<double, Color>> stops;
  void addColorStop(double at, std::string_view c) { stops.emplace_back(at, css(c)); }
};
/** 칠할 것: 한 가지 색이나 번지는 색 */
struct Style {
  Color c;
  std::shared_ptr<const Gradient> g;
  Style() = default;
  Style(Color c) : c(c) {}
  Style(const char *s) : c(css(s)) {}
  Style(const string &s) : c(css(s)) {}
  Style(const Gradient &q) : g(std::make_shared<Gradient>(q)) {}
};
/** 파일에서 읽은 그림. w 가 0 이면 아직 없다 */
struct Picture { string name; int w = 0, h = 0; void *held = nullptr; };
Picture *picture(const string &file);

constexpr const char *SERIF = "Cinzel, 'Nanum Myeongjo', serif";
enum class Align { left, center, right };
enum class Base { alphabetic, middle, top, bottom };

class Canvas {
public:
  Style fillStyle, strokeStyle;
  double lineWidth = 1, globalAlpha = 1, px = 10;
  int weight = 400;
  string family = "sans-serif";
  Align textAlign = Align::left;
  Base textBaseline = Base::alphabetic;
  bool roundJoin = false, roundCap = false;
  void font(int w, double size, const char *f = SERIF) { weight = w, px = size; if (family != f) family = f; }

  virtual ~Canvas() = default;
  virtual void size(int w, int h, double scale) = 0; // 점의 수와 화면 배율. 지우고 처음 자리로 되돌린다
  virtual void save() = 0;
  virtual void restore() = 0;
  virtual void translate(double x, double y) = 0;
  virtual void rotate(double a) = 0;
  virtual void scale(double x, double y) = 0;
  virtual void beginPath() = 0;
  virtual void moveTo(double x, double y) = 0;
  virtual void lineTo(double x, double y) = 0;
  virtual void arc(double x, double y, double r, double a0, double a1, bool back = false) = 0;
  virtual void rect(double x, double y, double w, double h) = 0;
  virtual void closePath() = 0;
  virtual void fill() = 0;
  virtual void stroke() = 0;
  virtual void clip() = 0;
  virtual void fillRect(double x, double y, double w, double h) = 0;
  virtual void strokeRect(double x, double y, double w, double h) = 0;
  virtual void clearRect(double x, double y, double w, double h) = 0;
  virtual void fillText(const string &s, double x, double y) = 0;
  virtual void strokeText(const string &s, double x, double y) = 0;
  virtual double measure(const string &s) = 0;
  virtual void drawImage(const Picture *p, double sx, double sy, double sw, double sh, double x, double y, double w, double h) = 0;
};
