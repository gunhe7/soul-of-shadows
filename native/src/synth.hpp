// 소리를 만드는 기계: js/synth.js 의 악기를 크롬의 웹 오디오와 같은 셈으로 낸다
#pragma once
#include "base.hpp"

namespace Synth {
constexpr int SR = 48000, BLOCK = 128;
extern double (*luck)(); // 소리가 쓰는 주사위. 규칙의 주사위(dice)와 섞지 않는다

/** 시간에 따라 변하는 값. 시각은 소리가 시작된 때부터의 초 */
struct Param {
  struct Spot { double t, v; char how; };
  double base;
  Spot p[5];
  int n = 0;
  Param(double v = 1) : base(v) {}
  Param &set(double v, double t) { return put(v, t, 's'); }
  Param &line(double v, double t) { return put(v, t, 'l'); }
  Param &curve(double v, double t) { return put(v, t, 'e'); }
  void fill(float *out, double t, int k) const; // t 는 표본의 수
private:
  Param &put(double v, double t, char how) { p[n++] = {t * SR, v, how}; return *this; }
};

/** 소리 하나 */
struct Voice {
  double from = 0, till = 1e18; // 시작과 끝 (표본의 수)
  int64_t base = -1;
  double pan = 0, rev = 0;
  bool wide = false, counted = false, done = false;
  /** t 부터 n 개를 만든다. 두 줄로 만들면 wide */
  virtual void make(float *l, float *r, double t, int n) = 0;
  virtual ~Voice();
};
using VoiceP = std::unique_ptr<Voice>;

/** 녹음된 소리: 한 줄이나 두 줄의 표본 */
struct Clip {
  vector<float> d[2];
  vector<int16_t> s; // 큰 묶음은 작게 담는다
  size_t size() const { return s.empty() ? d[0].size() : s.size(); }
};

// ---- 악기 (모두 지금 모으는 묶음에 넣는다)
enum Wave { Sine, Saw, Triangle, Square };
enum Pass { Band, Low, High };
struct ToneO { double freq, to = 0, dur = 0.12; Wave type = Sine; double vol = 0.5, at = 0, attack = 0.005, pan = 0, rev = 0.2; };
struct NoiseO { double dur = 0.15, vol = 0.4; Pass type = Band; double freq = 1200, to = 0, q = 1, at = 0, attack = 0.008, pan = 0, panTo = 9, rev = 0.2; };
struct BrassO { double dur = 0.6, vol = 0.12, at = 0, bright = 2600, rev = 0.35, attack = 0.03; };
struct BreathO { double to = 0, dur = 1, vol = 0.1, at = 0, q = 7, attack = -1, pan = 0, panTo = 9, rev = 0.6; };
struct ChoirO { double dur = 2, vol = 0.1, at = 0, attack = 0.5, hold = 0.55; const char *vowel = "oo"; double rev = 0.8; };
struct DustO { double dur = 1, vol = 0.2, at = 0, rate = 1, attack = 0.01, pan = 0, rev = 0.5; };
struct VortexO { double dur, vol, from, to, spin[2], at = 0, side = 1, q = 2; bool swell = true; double rev = 0.3; };
struct ClinkO { double base = 3800, vol = 0.15, dur = 0.8, at = 0, hit = 0.12; };
struct KnockO { double at = 0, vol = 0.5, rate = 1, dur = 0, pan = 0, rev = 0.15; };
struct IronO { double size = 1, vol = 0.2, dur = 0.6, at = 0, pan = 0, rev = 0.25; };
struct BoomO { double at = 0, vol = 0.8, low = 38, dur = 0.7, rev = 0.3; };
struct RiserO { double dur = 0.4, vol = 0.3, at = 0, from = 300, to = 6000; };
void tone(const ToneO &o);
void noise(const NoiseO &o);
void brass(const vector<double> &notes, const BrassO &o);
void breath(double freq, const BreathO &o);
void choir(const vector<double> &notes, const ChoirO &o);
void dust(const DustO &o);
void vortex(const VortexO &o);
void clink(const ClinkO &o);
void knock(const char *name, const KnockO &o);
void iron(const IronO &o);
void boom(const BoomO &o);
void riser(const RiserO &o);
void zap(double at, double vol = 0.2, double pan = 0);
/** 묶음에서 한 자락. gain 이 작으면 무디게 거른다 */
void sample(const Clip &c, double from, double len, double rate, double gain, double cut, double at, double pan, double rev);

/** 악기에 쓸 표본을 미리 만든다. 이 뒤로 소리를 낼 수 있다 */
void prepare();
bool ready();
/** 모은 묶음을 울린다 */
void send();
/** 지금 울리는 묶음 소리의 수 */
int busy();

// ---- 섞기
void volume(double v);
/** 로고의 음악: 섞는 자리를 거치지 않고 그대로 나간다. late 초만큼 건너뛴다. hush 는 빨리 줄이기 */
void solo(std::shared_ptr<Clip> c, double gain, double late);
void hush();
/** n(128의 배수)개를 만들어 좌우 번갈아 담는다 */
void render(float *out, int n);
/** 처음으로 되돌린다 (시험용) */
void clear();
} // namespace Synth
