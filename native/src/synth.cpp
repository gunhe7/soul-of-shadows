// 소리를 만드는 기계. 셈은 크롬의 웹 오디오(진동자의 표, 거르개, 잔향, 누르개)와 같게 맞췄다
#include "synth.hpp"
#include <atomic>
#include <complex>
#include <mutex>

namespace Synth {
static double roll() { static uint64_t s = 0x9E3779B97F4A7C15ull; s ^= s << 13, s ^= s >> 7, s ^= s << 17; return (double)(s >> 11) / 9007199254740992.0; }
double (*luck)() = roll;
static std::atomic<int> playing{0};
static std::atomic<bool> made{false};
int busy() { return playing; }
bool ready() { return made; }
Voice::~Voice() { if (counted) playing--; }

// ------------------------------------------------ 시간에 따라 변하는 값
void Param::fill(float *o, double t, int k) const {
  int i = 0;
  for (int q = 0; q < k;) {
    const double x = t + q;
    while (i < n && p[i].t <= x) i++;
    const double v0 = i ? p[i - 1].v : base, t0 = i ? p[i - 1].t : 0;
    if (i == n) { std::fill(o + q, o + k, (float)v0); return; }
    const int m = std::min(k - q, std::max(1, (int)std::ceil(p[i].t - x)));
    const double span = p[i].t - t0, v1 = p[i].v;
    if (p[i].how == 's' || v0 == v1) std::fill(o + q, o + q + m, (float)v0);
    else if (p[i].how == 'l') { const double d = (v1 - v0) / span; double v = v0 + d * (x - t0); for (int j = 0; j < m; j++, v += d) o[q + j] = (float)v; }
    else { const double r = std::pow(v1 / v0, 1 / span); double v = v0 * std::pow(v1 / v0, (x - t0) / span); for (int j = 0; j < m; j++, v *= r) o[q + j] = (float)v; }
    q += m;
  }
}

// ------------------------------------------------ 푸리에 변환
using Cf = std::complex<float>;
struct Fft {
  int n;
  vector<Cf> w;
  vector<int> rev;
  explicit Fft(int size) : n(size), w(size / 2), rev(size) {
    for (int i = 0; i < n / 2; i++) w[i] = Cf((float)std::cos(TAU * i / n), (float)-std::sin(TAU * i / n));
    for (int i = 0, j = 0; i < n; i++) { rev[i] = j; int b = n >> 1; while (j & b) j ^= b, b >>= 1; j |= b; }
  }
  void run(Cf *a, bool back) const {
    for (int i = 0; i < n; i++) if (i < rev[i]) std::swap(a[i], a[rev[i]]);
    for (int len = 2; len <= n; len <<= 1) {
      const int h = len / 2, step = n / len;
      for (int i = 0; i < n; i += len) for (int j = 0; j < h; j++) {
        const Cf &t = w[j * step];
        const float wr = t.real(), wi = back ? -t.imag() : t.imag(), br = a[i + j + h].real(), bi = a[i + j + h].imag(), xr = br * wr - bi * wi, xi = br * wi + bi * wr, ar = a[i + j].real(), ai = a[i + j].imag();
        a[i + j] = Cf(ar + xr, ai + xi), a[i + j + h] = Cf(ar - xr, ai - xi);
      }
    }
    if (back) for (int i = 0; i < n; i++) a[i] /= (float)n;
  }
};

// ------------------------------------------------ 진동자: 높이마다 배음을 덜어 낸 표
constexpr int TABLE = 4096, RANGES = 36;
static vector<float> tables[4]; // RANGES * (TABLE + 1)
static void waves() {
  const Fft f(TABLE);
  vector<Cf> a(TABLE);
  for (int w = 0; w < 4; w++) {
    tables[w].assign(RANGES * (TABLE + 1), 0);
    double scale = 1;
    for (int r = 0; r < RANGES; r++) {
      const int most = std::min((int)(std::pow(2.0, -r * 400.0 / 1200) * (TABLE / 2)), TABLE / 2 - 1);
      std::fill(a.begin(), a.end(), Cf(0, 0));
      for (int n = 1; n <= std::max(1, most); n++) {
        const double k = 2 / (n * PI);
        const double b = w == Sine ? n == 1 : w == Saw ? k * (n & 1 ? 1 : -1) : w == Square ? (n & 1 ? 2 * k : 0) : n & 1 ? 2 * k * k * (((n - 1) >> 1) & 1 ? -1 : 1) : 0;
        a[n] = Cf(0, (float)(-b * TABLE / 2)), a[TABLE - n] = Cf(0, (float)(b * TABLE / 2));
      }
      f.run(a.data(), true);
      float *o = &tables[w][(size_t)r * (TABLE + 1)];
      if (!r) { float top = 0; for (const Cf &c : a) top = std::max(top, std::fabs(c.real())); scale = 1 / top; }
      for (int i = 0; i < TABLE; i++) o[i] = (float)(a[i].real() * scale);
      o[TABLE] = o[0];
    }
  }
}
struct Osc {
  Wave w = Sine;
  double hz = 1, pos = 0;
  /** 높이가 hz * f[i] 인 소리를 더한다 */
  void add(float *o, const float *f, int n) {
    const double top = SR / 2.0, mid = std::min(top, hz * f[n / 2]);
    const double at = std::clamp(1 + std::log2(std::max(1e-3, mid) / (top / (TABLE / 2))) * 3, 0.0, RANGES - 1.0);
    const int r = (int)at, r2 = std::min(r + 1, RANGES - 1);
    const float k = (float)(at - r), *a = &tables[w][(size_t)r * (TABLE + 1)], *b = &tables[w][(size_t)r2 * (TABLE + 1)];
    const double step = hz * TABLE / SR, most = TABLE / 2.0;
    double p = pos;
    for (int i = 0; i < n; i++) {
      const int q = (int)p;
      const float t = (float)(p - q), x = a[q] + (a[q + 1] - a[q]) * t, y = b[q] + (b[q + 1] - b[q]) * t;
      o[i] += x + (y - x) * k;
      p += std::min(most, step * f[i]);
      if (p >= TABLE) p -= TABLE;
    }
    pos = p;
  }
};

// ------------------------------------------------ 거르개
struct Biquad {
  Pass type = Band;
  double q = 1, b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0, was = -1;
  void tune(double hz) {
    if (hz == was) return;
    was = hz;
    const double f = std::clamp(hz / (SR / 2.0), 0.0, 1.0), w = PI * f, s = std::sin(w), c = std::cos(w);
    if (type != Band && f >= 1) { b0 = type == Low, b1 = b2 = a1 = a2 = 0; return; }
    const double al = type == Band ? s / (2 * q) : s / (2 * std::pow(10.0, q / 20)), k = 1 / (1 + al);
    if (type == Band) b0 = al * k, b1 = 0, b2 = -al * k;
    else if (type == Low) b0 = b2 = (1 - c) / 2 * k, b1 = 2 * b0;
    else b0 = b2 = (1 + c) / 2 * k, b1 = -2 * b0;
    a1 = -2 * c * k, a2 = (1 - al) * k;
  }
  /** f 는 표본마다의 높이. 높이는 여덟 표본마다 다시 맞춘다 */
  void run(const float *in, float *o, const float *f, int n) {
    for (int i = 0; i < n;) {
      const int m = std::min(8, n - i);
      tune((f[i] + f[i + m - 1]) * 0.5);
      for (const int e = i + m; i < e; i++) { const double x = in[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1, x1 = x, y2 = y1, y1 = y, o[i] = (float)y; }
    }
  }
};

// ------------------------------------------------ 소리의 갈래
/** 크롬의 진동자는 덩이(128)의 가운데에서 시작하면 첫 덩이의 높이를 덩이의 앞에서부터 읽는다. 그 버릇까지 따른다 */
static double early(double t, int n) { return n < BLOCK && std::fmod(t, BLOCK) != 0 ? t - std::fmod(t, BLOCK) : t; }
/** 진동자 몇 개 + 거르개 + 크기 */
struct Tones : Voice {
  vector<Osc> osc;
  Param freq, env, cut;
  bool filter = false;
  Biquad low;
  void make(float *l, float *, double t, int n) override {
    float f[BLOCK], g[BLOCK];
    freq.fill(f, early(t, n), n), std::fill(l, l + n, 0.f);
    for (Osc &o : osc) o.add(l, f, n);
    if (filter) cut.fill(f, t, n), low.run(l, l, f, n);
    env.fill(g, t, n);
    for (int i = 0; i < n; i++) l[i] *= g[i];
  }
};
/** 합창: 떨리는 톱니파들이 모음의 울림 셋을 지난다 */
struct Choir : Voice {
  vector<Osc> osc;
  Osc vib;
  Param deep{0}, env;
  Biquad mouth[3];
  float loud[3], gain = 1;
  void make(float *l, float *, double t, int n) override {
    float f[BLOCK], g[BLOCK], raw[BLOCK] = {}, one[BLOCK];
    std::fill(f, f + n, 0.f), std::fill(one, one + n, 1.f), vib.add(f, one, n), deep.fill(g, t, n);
    for (int i = 0; i < n; i++) f[i] = (float)std::exp2(f[i] * g[i] / 1200);
    for (Osc &o : osc) o.add(raw, f, n);
    env.fill(g, t, n), std::fill(l, l + n, 0.f);
    for (int k = 0; k < 3; k++) {
      Biquad &b = mouth[k];
      for (int i = 0; i < n; i++) { const double x = raw[i], y = b.b0 * x + b.b1 * b.x1 + b.b2 * b.x2 - b.a1 * b.y1 - b.a2 * b.y2; b.x2 = b.x1, b.x1 = x, b.y2 = b.y1, b.y1 = y, l[i] += (float)y * loud[k]; }
    }
    for (int i = 0; i < n; i++) l[i] *= g[i] * gain;
  }
};
/** 표본을 트는 소리: 잡음, 부스러기, 부딪힘, 녹음 */
struct Grain : Voice {
  const Clip *clip = nullptr;
  std::shared_ptr<Clip> hold;
  bool loop = false, filter = false, moving = false;
  double rate = 1, pos = 0, end = 0; // end: 멈출 자리
  Param cut, env, side;
  Biquad f;
  // 소용돌이: 도는 빠르기에 따라 높낮이와 크기와 좌우가 함께 흔들린다
  bool swirl = false;
  double hand = 1;
  Osc turn;
  Param spin;
  template <class T> void read(const T *d, float *o, int n, double at, float k) const {
    const size_t size = clip->size();
    for (int i = 0; i < n; i++, at += rate) {
      if (loop) while (at >= (double)size) at -= (double)size;
      else if (at >= end) { std::fill(o + i, o + n, 0.f); return; }
      const size_t q = (size_t)at, w = q + 1 < size ? q + 1 : loop ? 0 : q;
      const float t = (float)(at - (double)q);
      o[i] = ((float)d[q] + ((float)d[w] - (float)d[q]) * t) * k;
    }
  }
  void make(float *l, float *r, double t, int n) override {
    float g[BLOCK], h[BLOCK], s[BLOCK];
    if (clip->s.empty()) read(clip->d[0].data(), l, n, pos, 1); else read(clip->s.data(), l, n, pos, 1 / 32768.f);
    const bool two = !clip->d[1].empty();
    if (two) read(clip->d[1].data(), r, n, pos, 1);
    pos += rate * n;
    if (loop) while (pos >= (double)clip->size()) pos -= (double)clip->size();
    else if (pos >= end) done = true;
    if (swirl) { float sp[BLOCK]; spin.fill(sp, early(t, n), n), std::fill(s, s + n, 0.f), turn.add(s, sp, n); }
    if (filter) {
      cut.fill(h, t, n);
      if (swirl) for (int i = 0; i < n; i++) h[i] *= (float)std::exp2(900 * hand * s[i] / 1200);
      f.run(l, l, h, n);
    }
    env.fill(g, t, n);
    if (swirl) for (int i = 0; i < n; i++) g[i] *= (float)(0.65 + 0.35 * hand * s[i]);
    for (int i = 0; i < n; i++) l[i] *= g[i];
    if (two) for (int i = 0; i < n; i++) r[i] *= g[i];
    if (!moving) return;
    if (swirl) for (int i = 0; i < n; i++) h[i] = (float)(0.85 * hand * s[i]); else side.fill(h, t, n);
    for (int i = 0; i < n; i++) { const float x = (float)((std::clamp(h[i], -1.f, 1.f) + 1) * PI / 4), v = l[i]; l[i] = v * std::cos(x), r[i] = v * std::sin(x); }
  }
};

// ------------------------------------------------ 미리 만드는 표본
static Clip hiss, crumbs;
struct Body { const char *name; double len, grit[2]; vector<std::array<double, 3>> modes; Clip clip; };
/** 촘촘하고 어긋난 진동 n 개: 어느 하나도 도드라지지 않아 음이 아니라 쇳소리로 들린다 */
static vector<std::array<double, 3>> dense(int n, double lo, double hi, double tau) {
  vector<std::array<double, 3>> v;
  for (int i = 0; i < n; i++) {
    const auto r = [&](double k) { return std::fmod(std::fabs(std::sin((i + 1) * k) * 43758.5453), 1); };
    const double f = lo * std::pow(hi / lo, (i + r(12.99)) / n);
    v.push_back({f, 0.4 + 0.6 * r(78.23), tau * (0.5 + 0.9 * r(39.42)) * std::pow(lo / f, 0.3)});
  }
  return v;
}
static vector<Body> bodies() {
  vector<Body> v = {
    {"glass", 0.3, {0.0022, 0.5}, {{1840, 0.5, 0.05}, {2960, 0.42, 0.036}, {4710, 0.3, 0.024}, {7350, 0.16, 0.014}, {410, 0.5, 0.03}, {236, 0.6, 0.045}}, {}},
    {"pebble", 0.12, {0.003, 0.7}, dense(22, 1300, 9500, 0.011), {}},
    {"clack", 0.3, {0.006, 0.75}, {{522, 0.55, 0.03}, {868, 0.5, 0.028}, {1395, 0.42, 0.034}, {2140, 0.34, 0.026}, {3320, 0.26, 0.018}, {5180, 0.16, 0.011}, {6900, 0.1, 0.008}}, {}},
    {"bolt", 0.75, {0.009, 0.8}, {{78, 1, 0.085}, {131, 0.8, 0.07}, {247, 0.62, 0.06}, {418, 0.5, 0.06}, {703, 0.42, 0.075}, {1127, 0.26, 0.09}, {1764, 0.17, 0.07}, {2690, 0.12, 0.045}, {4120, 0.08, 0.02}}, {}},
    {"iron", 1.4, {0.012, 0.9}, dense(46, 420, 9000, 0.17), {}},
    {"blade", 2.2, {0.004, 0.5}, dense(60, 1900, 13500, 0.42), {}},
    {"stone", 0.4, {0.014, 0.55}, {{88, 1, 0.07}, {152, 0.7, 0.05}, {287, 0.5, 0.034}, {476, 0.36, 0.022}, {905, 0.2, 0.013}, {1650, 0.12, 0.008}}, {}},
  };
  v[1].modes.push_back({310, 0.8, 0.014}), v[1].modes.push_back({520, 0.6, 0.011});
  for (Body &b : v) {
    vector<double> sum((size_t)std::ceil(b.len * SR));
    vector<float> &d = b.clip.d[0];
    d.resize(sum.size());
    for (const auto &[f, a, tau] : b.modes) { // 줄어드는 사인파를 앞의 두 값에서 이어 만든다
      const double r = std::exp(-1 / (tau * SR)), k = 2 * r * std::cos(6.28318 * f / SR), rr = r * r;
      const size_t end = std::min(d.size(), (size_t)std::ceil(tau * SR * 10));
      double y0 = 0, y1 = a * r * std::sin(6.28318 * f / SR);
      for (size_t i = 1; i < end; i++) { sum[i] += y1; const double y2 = k * y1 - rr * y0; y0 = y1, y1 = y2; }
    }
    double low = 0, top = 0;
    for (size_t i = 0; i < d.size(); i++) {
      const double t = (double)i / SR;
      low += (luck() * 2 - 1 - low) * 0.45;
      d[i] = (float)((sum[i] * std::min(1.0, t / 0.0006) + low * b.grit[1] * 2.2 * std::exp(-t / b.grit[0])) * std::min(1.0, (b.len - t) / 0.02));
      top = std::max(top, (double)std::fabs(d[i]));
    }
    for (float &x : d) x = (float)(x / top);
  }
  return v;
}
static vector<Body> things;

// ------------------------------------------------ 잔향: 앞 1024 표본은 128 씩, 그 뒤는 1024 씩 나누어 곱한다
struct Parts { // 고르게 나눈 겹침 더하기
  int size, count;
  Fft fft;
  vector<float> hr[2], hi[2], xr[2], xi[2], last[2];
  vector<Cf> tmp;
  int at = 0;
  Parts(int n, const vector<float> (&ir)[2], size_t from, size_t to) : size(n), count((int)((to - from + n - 1) / n)), fft(2 * n), tmp(2 * n) {
    for (int c = 0; c < 2; c++) {
      hr[c].assign((size_t)count * (n + 1), 0), hi[c] = xr[c] = xi[c] = hr[c], last[c].assign(n, 0);
      for (int p = 0; p < count; p++) {
        std::fill(tmp.begin(), tmp.end(), Cf(0, 0));
        for (int i = 0; i < n; i++) if (const size_t q = from + (size_t)p * n + i; q < to) tmp[i] = ir[c][q];
        fft.run(tmp.data(), false);
        for (int i = 0; i <= n; i++) hr[c][(size_t)p * (n + 1) + i] = tmp[i].real(), hi[c][(size_t)p * (n + 1) + i] = tmp[i].imag();
      }
    }
  }
  /** 표본 size 개를 넣고 그 자리부터의 size 개를 받는다 */
  void run(const float *const in[2], float *const out[2]) {
    const int n = size, w = n + 1;
    vector<float> sr(w), si(w);
    for (int c = 0; c < 2; c++) {
      for (int i = 0; i < n; i++) tmp[i] = last[c][i], tmp[n + i] = in[c][i], last[c][i] = in[c][i];
      fft.run(tmp.data(), false);
      float *ar = &xr[c][(size_t)at * w], *ai = &xi[c][(size_t)at * w];
      for (int i = 0; i < w; i++) ar[i] = tmp[i].real(), ai[i] = tmp[i].imag();
      std::fill(sr.begin(), sr.end(), 0.f), std::fill(si.begin(), si.end(), 0.f);
      for (int p = 0; p < count; p++) {
        const size_t q = (size_t)((at - p + count) % count) * w, h = (size_t)p * w;
        const float *__restrict pr = &xr[c][q], *__restrict pi = &xi[c][q], *__restrict qr = &hr[c][h], *__restrict qi = &hi[c][h];
        float *__restrict zr = sr.data(), *__restrict zi = si.data();
        for (int i = 0; i < w; i++) zr[i] += pr[i] * qr[i] - pi[i] * qi[i], zi[i] += pr[i] * qi[i] + pi[i] * qr[i];
      }
      for (int i = 0; i < w; i++) tmp[i] = Cf(sr[i], si[i]);
      for (int i = 1; i < n; i++) tmp[2 * n - i] = std::conj(tmp[i]);
      fft.run(tmp.data(), true);
      for (int i = 0; i < n; i++) out[c][i] = tmp[n + i].real();
    }
    at = (at + 1) % count;
  }
};
struct Hall {
  static constexpr int BIG = 1024;
  std::unique_ptr<Parts> head, tail;
  vector<float> in[2], out[2];
  int at = 0;
  int64_t quiet = 1 << 30, length = 0;
  void open() {
    vector<float> ir[2];
    const int len = (int)(SR * 2.4);
    for (auto &d : ir) { d.resize(len); for (int i = 0; i < len; i++) d[i] = (float)((luck() * 2 - 1) * std::pow(1 - (double)i / len, 3.2)); }
    double power = 0;
    for (auto &d : ir) for (float x : d) power += (double)x * x;
    const float scale = (float)(1 / std::sqrt(power / (2.0 * len)) * 0.00125 * 44100 / SR);
    for (auto &d : ir) for (float &x : d) x *= scale;
    head = std::make_unique<Parts>(BLOCK, ir, 0, BIG), tail = std::make_unique<Parts>(BIG, ir, BIG, len);
    for (int c = 0; c < 2; c++) in[c].assign(BIG, 0), out[c].assign(BIG, 0);
    at = 0, quiet = 1 << 30, length = len + 2 * BIG;
  }
  /** 잔향 BLOCK 개를 o 에 k 만큼 더한다 */
  void run(const float *const x[2], float *const o[2], float k) {
    bool still = true;
    for (int c = 0; c < 2 && still; c++) for (int i = 0; i < BLOCK; i++) if (x[c][i] != 0) { still = false; break; }
    quiet = still ? quiet + BLOCK : 0;
    if (quiet > length && !at) return; // 남은 울림이 없다
    float a[2][BLOCK];
    float *const y[2] = {a[0], a[1]};
    head->run(x, y);
    for (int c = 0; c < 2; c++) for (int i = 0; i < BLOCK; i++) o[c][i] += (a[c][i] + out[c][at + i]) * k, in[c][at + i] = x[c][i];
    if ((at += BLOCK) < BIG) return;
    at = 0;
    const float *const p[2] = {in[0].data(), in[1].data()};
    float *const q[2] = {out[0].data(), out[1].data()};
    tail->run(p, q);
  }
};

// ------------------------------------------------ 누르개: 큰 소리를 부드럽게 누른다 (크롬의 DynamicsCompressor)
static float dB(float v) { return v ? 20 * std::log10(v) : -1000; }
static float lin(float d) { return std::pow(10.f, 0.05f * d); }
struct Press {
  float threshold = -16, knee = 12, ratio = 4, attack = 0.003f, release = 0.25f;
  float linear, kneeAt, kneeDb, kneeY, slope, k, post, detect = 0, gain = 1, most = -1;
  float line[2][1024] = {};
  int in = (int)(0.006 * SR), out = 0;
  float bend(float x, float q) const { return x < linear ? x : linear + (1 - std::exp(-q * (x - linear))) / q; }
  float shape(float x) const { return x < kneeAt ? bend(x, k) : lin(kneeY + slope * (dB(x) - kneeDb)); }
  Press() {
    linear = lin(threshold), slope = 1 / ratio, kneeDb = threshold + knee, kneeAt = lin(kneeDb);
    float lo = 0.1f, hi = 10000;
    k = 5;
    for (int i = 0; i < 15; i++) {
      const float x = kneeAt, x2 = x * 1.001f, m = x < linear ? 1 : (dB(bend(x2, k)) - dB(bend(x, k))) / (dB(x2) - dB(x));
      m < slope ? hi = k : lo = k, k = std::sqrt(lo * hi);
    }
    kneeY = dB(bend(kneeAt, k)), post = std::pow(1 / shape(1), 0.6f);
  }
  void run(float *l, float *r, int n) {
    const float af = std::max(0.001f, attack) * SR, rf = SR * release, sat = 0.0025f * SR;
    const float y1 = rf * 0.09f, y2 = rf * 0.16f, y3 = rf * 0.42f, y4 = rf * 0.98f;
    const float a = 0.9999999999999998f * y1 + 1.8432219684323923e-16f * y2 - 1.9373394351676423e-16f * y3 + 8.824516011816245e-18f * y4;
    const float b = -1.5788320352845888f * y1 + 2.3305837032074286f * y2 - 0.9141194204840429f * y3 + 0.1623677525612032f * y4;
    const float c = 0.5334142869106424f * y1 - 1.272736789213631f * y2 + 0.9258856042207512f * y3 - 0.18656310191776226f * y4;
    const float d = 0.08783463138207234f * y1 - 0.1694162967925622f * y2 + 0.08588057951595272f * y3 - 0.00429891410546283f * y4;
    const float e = -0.042416883008123074f * y1 + 0.1115693827987602f * y2 - 0.09764676325265872f * y3 + 0.028494263462021576f * y4;
    for (int at = 0; at < n; at += 32) {
      const float want = std::asin(std::min(1.f, detect)) / (float)(PI / 2);
      const bool easing = want > gain;
      float diff = want == 0 ? (easing ? -1 : 1) : dB(gain / want), rate;
      if (easing) {
        most = -1;
        const float x = 0.25f * (std::clamp(diff, -12.f, 0.f) + 12), x2 = x * x;
        rate = lin(5 / (a + b * x + c * x2 + d * x2 * x + e * x2 * x2));
      } else {
        if (most == -1 || most < diff) most = diff;
        rate = 1 - std::pow(0.25f / std::max(0.5f, most), 1 / af);
      }
      for (int i = at; i < at + 32; i++) {
        line[0][in] = l[i], line[1][in] = r[i];
        const float x = std::max(std::fabs(l[i]), std::fabs(r[i])), held = x <= 0.0001f ? 1 : shape(x) / x;
        const float back = lin(std::max(2.f, -dB(held)) / sat) - 1;
        detect = std::min(1.f, detect + (held - detect) * (held > detect ? back : 1));
        if (detect != detect) detect = 1;
        if (rate < 1) gain += (want - gain) * rate; else gain = std::min(1.f, gain * rate);
        const float g = post * std::sin((float)(PI / 2) * gain);
        l[i] = line[0][out] * g, r[i] = line[1][out] * g;
        in = (in + 1) & 1023, out = (out + 1) & 1023;
      }
    }
  }
};

// ------------------------------------------------ 섞기
static std::mutex gate;
static vector<VoiceP> batch, coming, live;
static int64_t frame = 0;
static Hall hall;
static Press press;
static std::atomic<float> loud{0.8f};
static float now = 0.8f;
struct Solo { std::shared_ptr<Clip> clip; double pos; float gain, fade = 1; };
static std::shared_ptr<Solo> song;
static std::atomic<bool> fading{false};

void volume(double v) { loud = (float)v; }
void send() {
  if (batch.empty()) return;
  { std::lock_guard<std::mutex> l(gate); for (VoiceP &v : batch) coming.push_back(std::move(v)); }
  batch.clear();
}
void solo(std::shared_ptr<Clip> c, double gain, double late) {
  if (!c || late * SR >= (double)c->size()) return;
  auto s = std::make_shared<Solo>(Solo{std::move(c), late * SR, (float)gain});
  std::lock_guard<std::mutex> l(gate);
  song = std::move(s), fading = false;
}
void hush() { fading = true; }
static void block(float *out) {
  float l[BLOCK] = {}, r[BLOCK] = {}, wl[BLOCK] = {}, wr[BLOCK] = {}, a[BLOCK], b[BLOCK];
  if (gate.try_lock()) {
    for (VoiceP &v : coming) v->base = frame, live.push_back(std::move(v));
    coming.clear(), gate.unlock();
  }
  for (VoiceP &v : live) {
    const double t = (double)(frame - v->base);
    const int from = (int)std::clamp(std::ceil(v->from - t), 0.0, (double)BLOCK), to = (int)std::clamp(std::ceil(v->till - t), 0.0, (double)BLOCK), n = to - from;
    if (n > 0) {
      v->make(a, b, t + from, n);
      bool two = v->wide;
      if (v->pan) {
        const float p = (float)std::clamp(v->pan, -1.0, 1.0);
        if (!two) { const float x = (float)((p + 1) * PI / 4), cl = std::cos(x), cr = std::sin(x); for (int i = 0; i < n; i++) b[i] = a[i] * cr, a[i] *= cl; }
        else { const float x = (float)((p <= 0 ? p + 1 : p) * PI / 2), c = std::cos(x), s = std::sin(x); for (int i = 0; i < n; i++) { const float L = a[i], R = b[i]; p <= 0 ? (a[i] = L + R * c, b[i] = R * s) : (a[i] = L * c, b[i] = R + L * s); } }
        two = true;
      }
      const float *R = two ? b : a, k = (float)v->rev;
      for (int i = 0; i < n; i++) l[from + i] += a[i], r[from + i] += R[i];
      if (k > 0) for (int i = 0; i < n; i++) wl[from + i] += a[i] * k, wr[from + i] += R[i] * k;
    }
    if (t + BLOCK >= v->till) v->done = true;
  }
  std::erase_if(live, [](const VoiceP &v) { return v->done; });
  const float *const wet[2] = {wl, wr};
  float *const dry[2] = {l, r};
  hall.run(wet, dry, 0.5f);
  press.run(l, r, BLOCK);
  const float want = loud, step = (want - now) / BLOCK;
  for (int i = 0; i < BLOCK; i++) now += step, out[i * 2] = l[i] * 0.52f * now, out[i * 2 + 1] = r[i] * 0.52f * now;
  now = want;
  std::shared_ptr<Solo> s;
  if (gate.try_lock()) { s = song; gate.unlock(); } else s = song;
  if (s) {
    const bool two = !s->clip->d[1].empty();
    for (int i = 0; i < BLOCK && s->pos < (double)s->clip->size(); i++, s->pos++) {
      if (fading) s->fade = std::max(0.f, s->fade - 1 / (0.35f * SR));
      const size_t q = (size_t)s->pos;
      out[i * 2] += s->clip->d[0][q] * s->gain * s->fade, out[i * 2 + 1] += s->clip->d[two][q] * s->gain * s->fade;
    }
    if (s->pos >= (double)s->clip->size() || !s->fade) { std::lock_guard<std::mutex> g(gate); if (song == s) song.reset(); }
  }
  frame += BLOCK;
}
void render(float *out, int n) { for (int i = 0; i < n; i += BLOCK) block(out + i * 2); }

void prepare() {
  waves(), hall.open();
  hiss.d[0].resize(SR * 2);
  for (float &x : hiss.d[0]) x = (float)(luck() * 2 - 1);
  things = bodies();
  for (auto &d : crumbs.d) {
    vector<double> s(SR * 2);
    for (int k = 0; k < 520; k++) {
      const size_t from = (size_t)std::floor(luck() * (double)(s.size() - 900));
      const double q = luck(), big = 0.12 + 0.88 * q * q * q * q, w = luck(), tau = SR * (0.0004 + 0.0022 * w * w);
      double old = 0;
      for (int i = 0; i < tau * 5; i++) { const double r = luck() * 2 - 1; if (from + i < s.size()) s[from + i] = (float)(s[from + i] + (r - old * 0.7) * big * std::exp(-i / tau) * 0.6); old = r; }
    }
    d.resize(s.size());
    for (size_t i = 0; i < s.size(); i++) d[i] = (float)(std::tanh(s[i] * 1.6) * 0.6);
  }
  made = true;
}
void clear() {
  made = false, batch.clear(), coming.clear(), live.clear(), things.clear(), song.reset(), frame = 0, press = Press(), now = loud;
}

// ------------------------------------------------ 악기
static double ratio(double cents) { return std::exp2(cents / 1200); }
template <class T> static T &add(double at, double till, double pan, double rev) {
  auto v = std::make_unique<T>();
  v->from = std::round(at * SR), v->till = till * SR, v->pan = pan, v->rev = rev;
  T &r = *v;
  batch.push_back(std::move(v));
  return r;
}
void tone(const ToneO &o) {
  Tones &v = add<Tones>(o.at, o.at + o.dur + 0.05, o.pan, o.rev);
  v.osc = {{o.type}}, v.freq = Param(440).set(o.freq, o.at);
  if (o.to && o.to != o.freq) v.freq.curve(std::max(20.0, o.to), o.at + o.dur);
  v.env.set(0.0001, o.at).curve(o.vol, o.at + o.attack).curve(0.0001, o.at + o.dur);
}
static Grain &hissing(double at, double till, double rev, Pass type, double q) {
  Grain &v = add<Grain>(at, till, 0, rev);
  v.clip = &hiss, v.loop = true, v.filter = true, v.f.type = type, v.f.q = q;
  return v;
}
void noise(const NoiseO &o) {
  Grain &v = hissing(o.at, o.at + o.dur + 0.05, o.rev, o.type, o.q);
  v.cut.set(o.freq, o.at);
  if (o.to && o.to != o.freq) v.cut.curve(std::max(40.0, o.to), o.at + o.dur);
  v.env.set(0.0001, o.at).curve(o.vol, o.at + o.attack).curve(0.0001, o.at + o.dur);
  if (o.panTo != 9) v.moving = v.wide = true, v.side.set(o.pan, o.at).line(o.panTo, o.at + o.dur); else v.pan = o.pan;
  v.pos = std::round(luck() * 1.9 * SR);
}
void brass(const vector<double> &notes, const BrassO &o) {
  Tones &v = add<Tones>(o.at, o.at + o.dur + 0.05, 0, o.rev);
  v.filter = true, v.low.type = Low, v.low.q = 0.9;
  v.cut.set(300, o.at).curve(o.bright, o.at + o.attack + 0.04).curve(500, o.at + o.dur);
  v.env.set(0.0001, o.at).curve(o.vol, o.at + o.attack).set(o.vol, o.at + o.dur * 0.45).curve(0.0001, o.at + o.dur);
  for (double hz : notes) for (double det : {-9, 0, 8}) v.osc.push_back({Saw, hz * ratio(det)});
}
void breath(double freq, const BreathO &o) {
  const double to = o.to ? o.to : freq, attack = o.attack < 0 ? o.dur * 0.4 : o.attack, lift = std::sqrt(o.q * 9000 / std::sqrt(freq * to)); // 띠가 좁을수록 작아지는 만큼 키운다
  noise({.dur = o.dur, .vol = o.vol * lift, .freq = freq, .to = to, .q = o.q, .at = o.at, .attack = attack, .pan = o.pan, .panTo = o.panTo, .rev = o.rev});
  noise({.dur = o.dur * 0.8, .vol = o.vol * lift * 0.3, .freq = freq * 2.01, .to = to * 2.01, .q = o.q * 0.8, .at = o.at, .attack = attack, .pan = o.pan, .panTo = o.panTo, .rev = o.rev});
}
void choir(const vector<double> &notes, const ChoirO &o) {
  static const double OO[3][3] = {{320, 1, 4}, {760, 0.3, 7}, {2350, 0.04, 9}}, AH[3][3] = {{600, 1, 4}, {1040, 0.55, 7}, {2600, 0.1, 9}};
  Choir &v = add<Choir>(o.at, o.at + o.dur + 0.05, 0, o.rev);
  v.env.set(0, o.at).line(o.vol * 0.05, o.at + 0.012).curve(o.vol, o.at + o.attack).set(o.vol, o.at + std::max(o.attack, o.dur * o.hold)).curve(0.0001, o.at + o.dur);
  v.gain = (float)(2.4 / std::sqrt((double)notes.size()));
  for (int i = 0; i < 3; i++) { const double *m = (o.vowel[0] == 'a' ? AH : OO)[i]; v.mouth[i].type = Band, v.mouth[i].q = m[2], v.mouth[i].tune(m[0]), v.loud[i] = (float)m[1]; }
  v.vib = {Sine, 4.7}, v.deep.set(0, o.at).line(11, o.at + o.attack + 0.3);
  for (double hz : notes) for (double det : {-14, -4, 5, 15}) v.osc.push_back({Saw, hz * ratio(det)});
}
void dust(const DustO &o) {
  Grain &v = add<Grain>(o.at, o.at + o.dur + 0.05, o.pan, o.rev);
  v.clip = &crumbs, v.loop = v.wide = true, v.rate = o.rate;
  v.env.set(0.0001, o.at).curve(o.vol, o.at + o.attack).curve(0.0001, o.at + o.dur);
  v.pos = std::round(luck() * 1.9 * SR);
}
void vortex(const VortexO &o) {
  const double t0 = o.at, t1 = t0 + o.dur;
  Grain &v = hissing(t0, t1 + 0.05, o.rev, Band, o.q);
  v.cut.set(o.from, t0).curve(o.to, t1), v.swirl = v.moving = v.wide = true, v.hand = o.side, v.turn = {Sine, 1}, v.spin = Param(440).set(o.spin[0], t0).curve(o.spin[1], t1);
  v.env.set(o.swell ? o.vol * 0.03 : o.vol, t0);
  if (o.swell) v.env.curve(o.vol, t1 - 0.05);
  v.env.curve(0.0001, t1), v.pos = std::round(luck() * 1.9 * SR);
}
void clink(const ClinkO &o) {
  static const double M[5][3] = {{1, 1, 1}, {1.47, 0.6, 0.7}, {2.18, 0.45, 0.5}, {2.93, 0.3, 0.35}, {0.63, 0.35, 0.6}};
  const double pan = (luck() - 0.5) * 0.3, jitter = 1 + (luck() - 0.5) * 0.02;
  for (const auto &m : M) tone({.freq = o.base * m[0] * jitter, .dur = o.dur * m[2], .vol = o.vol * m[1], .at = o.at, .attack = 0.001, .pan = pan, .rev = 0.18});
  if (o.hit > 0) noise({.dur = 0.018, .vol = o.hit, .type = High, .freq = 2500, .at = o.at, .attack = 0.001, .pan = pan, .rev = 0.05});
}
void knock(const char *name, const KnockO &o) {
  for (const Body &b : things) if (!std::strcmp(b.name, name)) {
    Grain &v = add<Grain>(o.at, o.dur ? o.at + o.dur : 1e12, o.pan, o.rev);
    v.clip = &b.clip, v.end = (double)b.clip.size(), v.rate = o.rate * (0.975 + luck() * 0.05), v.env.set(o.vol, o.at);
    if (o.dur) v.env.curve(o.vol * 0.001, o.at + o.dur);
    return;
  }
}
void iron(const IronO &o) { knock("iron", {.at = o.at, .vol = o.vol, .rate = 1 / o.size, .dur = o.dur, .pan = o.pan, .rev = o.rev}); }
void boom(const BoomO &o) {
  tone({.freq = 150, .to = o.low, .dur = o.dur, .vol = o.vol, .at = o.at, .attack = 0.003, .rev = o.rev});
  noise({.dur = o.dur * 0.6, .vol = o.vol * 0.5, .type = Low, .freq = 2600, .to = 150, .at = o.at, .attack = 0.002, .rev = o.rev});
}
void riser(const RiserO &o) {
  noise({.dur = o.dur, .vol = o.vol, .freq = o.from, .to = o.to, .q = 2.5, .at = o.at, .attack = o.dur * 0.9, .rev = 0.3});
  tone({.freq = o.from / 2, .to = o.to / 8, .dur = o.dur, .type = Saw, .vol = o.vol * 0.25, .at = o.at, .attack = o.dur * 0.9, .rev = 0.2});
}
void zap(double at, double vol, double pan) {
  noise({.dur = 0.09, .vol = vol, .type = High, .freq = 3200, .to = 1500, .at = at, .attack = 0.001, .pan = pan, .rev = 0.25});
  tone({.freq = 1900 + luck() * 900, .to = 160, .dur = 0.11, .type = Saw, .vol = vol * 0.45, .at = at, .attack = 0.001, .pan = pan, .rev = 0.2});
}
void sample(const Clip &c, double from, double len, double rate, double gain, double cut, double at, double pan, double rev) {
  Grain &v = add<Grain>(at, 1e12, pan, rev);
  v.clip = &c, v.pos = std::round(from * SR), v.end = std::min((double)c.size(), v.pos + len * SR), v.rate = rate, v.env.set(gain, 0), v.counted = true, playing++;
  if (cut) v.filter = true, v.f.type = Low, v.f.q = 1, v.cut = Param(cut);
}
} // namespace Synth
