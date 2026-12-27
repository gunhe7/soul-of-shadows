// 소리 (js/sound.js 와 js/synth.js 의 효과음 표). 싸움의 소리는 묶음에 녹음된 것을 틀고, 화면과 상점의 소리는 합성 악기로 만든다.
// 묶음을 풀지 못했으면 같은 자리의 합성 소리가 대신한다
#include "sound.hpp"
#include "audio.hpp"
#include "data.hpp"
#include <atomic>
#include <condition_variable>
#include <chrono>
#include <mutex>
#include <thread>

using std::string_view;
using namespace Synth;
namespace Sound {
static double sfx = 0.8;
static std::atomic<float> bgm{0.5f};
static std::atomic<bool> on{false}, leaving{false}, hid{false};
static std::atomic<int> tune{-1}; // 0 홈, 1 대전
static double clock_() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
double (*ticks)() = clock_;
static std::unordered_map<string, double> last;
/** 소리 하나. 같은 소리가 gap 초 안에 겹치지 않게 한다 */
template <class F> static void play(F f, const string &key = "", double gap = 0.03) {
  if (!on || !sfx || !ready()) return;
  const double t = ticks();
  if (!key.empty()) { const auto q = last.find(key); if (q != last.end() && t - q->second < gap * 1000) return; last[key] = t; }
  f(), send();
}
/** 자리가 있는 소리. 멀어서 들리지 않을 만큼 작으면 만들지도 않는다 */
template <class F> static void at(double v, F f, const string &key, double gap) { if (v > 0.06) play(f, key, gap); }

// ------------------------------------------------ 묶음
struct Cut { double from, len, gain; };
static std::unordered_map<string, vector<Cut>> cuts;
static std::unordered_map<string, int> turn;
static std::shared_ptr<Clip> bank;
static std::atomic<bool> open_{false}; // 묶음이 다 풀렸는지
static double lag = 0, mark = 0;
struct SampO { double vol = 1, pan = 0, rate = 1, at = 0, rev = 0.14, wide = 0.05; };
/** 효과음 하나. 같은 이름의 여러 소리를 돌려 가며 쓰고 높낮이를 조금씩 흔든다. 묶음이 없으면 false */
static bool samp(const string &name, const SampO &o = {}) {
  if (!open_) return false;
  const auto f = cuts.find(name);
  if (f == cuts.end()) return false;
  const int k = (int)f->second.size();
  const auto t = turn.find(name);
  const int i = ((t == turn.end() ? -1 : t->second) + 1 + (k > 2 ? (int)std::floor(luck() * (k - 1)) : 0)) % k;
  turn[name] = i;
  if (busy() > 40) return true;
  const Cut &c = f->second[(size_t)i];
  sample(*bank, lag + c.from, c.len, o.rate * (1 + (luck() * 2 - 1) * o.wide), c.gain * o.vol, o.vol < 0.5 ? 2200 + o.vol * 22000 : 0, o.at, o.pan, o.rev);
  return true;
}
static double side(double p) { return clampd(p, -1, 1); }

// ------------------------------------------------ 원본의 효과음
namespace N { constexpr double A2 = 110, D3 = 146.8, F3 = 174.6, A3 = 220, Bb3 = 233.1, C4 = 261.6, D4 = 293.7, Eb4 = 311.1, F4 = 349.2, Fs4 = 370, G4 = 392, A4 = 440, Bb4 = 466.2, C5 = 523.3, D5 = 587.3; }
static void rustle(const vector<double> &when, double vol = 0.2, double pan = -0.35) {
  for (size_t i = 0; i < when.size(); i++) {
    const double d = 0.09 + luck() * 0.06, v = vol * (0.65 + luck() * 0.35), to = 1500 + luck() * 900, p = pan + (luck() - 0.5) * 0.2;
    noise({.dur = d, .vol = v, .freq = 700 + (double)i * 160, .to = to, .q = 0.7, .at = when[i], .attack = 0.03, .pan = p, .rev = 0.08});
  }
}
static void marbles(int n, double from, double len, double vol = 0.1, double pan = -0.35) {
  for (int i = 0; i < n; i++) {
    const double t = from + (double)i / n * len + luck() * 0.03, v = vol * (1 + luck() * 1.2), r = 0.75 + luck() * 0.5, p = pan + (luck() - 0.5) * 0.2;
    knock("pebble", {.at = t, .vol = v, .rate = r, .pan = p, .rev = 0.1});
  }
}
static void seatSound() {
  const double pan = -0.3, open = 0.1, land = 0.5, bite = 0.575, lock = 0.7;
  noise({.dur = 0.42, .vol = 0.075, .freq = 320, .to = 1500, .q = 0.8, .at = 0.02, .attack = 0.26, .pan = pan, .rev = 0.12});
  for (int i = 0; i < 4; i++) knock("clack", {.at = open + i * 0.047, .vol = 0.03 + i * 0.006, .rate = 1.7 + i * 0.08, .pan = pan, .rev = 0.06});
  knock("glass", {.at = land, .vol = 0.26, .pan = pan, .rev = 0.16});
  knock("stone", {.at = land, .vol = 0.34, .rate = 1.15, .pan = pan, .rev = 0.1});
  knock("clack", {.at = bite, .vol = 0.3, .pan = pan, .rev = 0.12});
  knock("bolt", {.at = lock, .vol = 0.62, .pan = pan, .rev = 0.2});
  tone({.freq = 98, .to = 147, .dur = 0.5, .vol = 0.13, .at = lock + 0.02, .attack = 0.09, .pan = pan, .rev = 0.35});
  noise({.dur = 0.42, .vol = 0.03, .freq = 1500, .to = 5200, .q = 3, .at = lock + 0.03, .attack = 0.16, .pan = pan, .panTo = 0, .rev = 0.5});
  breath(440, {.to = 392, .dur = 0.8, .vol = 0.02, .at = lock + 0.1, .pan = pan});
}
static void replace() {
  knock("clack", {.vol = 0.2, .rate = 0.86, .pan = -0.3, .rev = 0.12});
  knock("glass", {.at = 0.05, .vol = 0.12, .rate = 0.9, .pan = -0.3, .rev = 0.16});
  seatSound();
}
static void swap() {
  noise({.dur = 0.45, .vol = 0.28, .freq = 400, .to = 3200, .q = 1.8, .pan = -0.8, .panTo = 0.8, .rev = 0.3});
  noise({.dur = 0.45, .vol = 0.28, .freq = 500, .to = 3600, .q = 1.8, .at = 0.05, .pan = 0.8, .panTo = -0.8, .rev = 0.3});
  dust({.dur = 0.9, .vol = 0.18, .at = 0.42, .attack = 0.003, .rev = 0.6});
  breath(392, {.to = 220, .dur = 0.9, .vol = 0.06, .at = 0.4, .attack = 0.05});
  boom({.at = 0.42, .vol = 0.4, .low = 70, .dur = 0.4});
}
static void pull() { // 구슬 뽑기: 천 부스럭 + 유리구슬 부딪힘 -> 입구가 열림 -> 구슬이 앞을 봄 -> 칸에 또각
  rustle({0, 0.09, 0.2, 0.31}, 0.26);
  marbles(7, 0.04, 0.36);
  noise({.dur = 0.42, .vol = 0.2, .freq = 420, .to = 2600, .q = 1.3, .at = 0.38, .attack = 0.2, .pan = -0.3, .rev = 0.3});
  tone({.freq = 220, .to = 440, .dur = 0.5, .vol = 0.12, .at = 0.4, .attack = 0.25, .pan = -0.3, .rev = 0.4});
  breath(294, {.to = 587, .dur = 1.1, .vol = 0.06, .at = 0.84, .attack = 0.22, .pan = -0.3});
  dust({.dur = 0.8, .vol = 0.13, .at = 1.02, .attack = 0.02, .pan = -0.3});
  noise({.dur = 0.28, .vol = 0.13, .freq = 900, .to = 3400, .q = 1.5, .at = 1.5, .pan = -0.3, .rev = 0.15});
  knock("pebble", {.at = 1.84, .vol = 0.34, .rate = 0.75, .pan = -0.3, .rev = 0.15});
  knock("stone", {.at = 1.84, .vol = 0.26, .rate = 1.4, .pan = -0.3, .rev = 0.12});
}
static void victory() {
  boom({.vol = 0.7, .low = 50, .dur = 0.8});
  brass({N::D4, N::Fs4, N::A4}, {.dur = 0.3, .vol = 0.07, .at = 0, .bright = 3400});
  brass({N::D4, N::G4, N::Bb4}, {.dur = 0.3, .vol = 0.07, .at = 0.22, .bright = 3400});
  brass({N::F4, N::A4, N::C5}, {.dur = 0.3, .vol = 0.07, .at = 0.44, .bright = 3400});
  brass({N::D4, N::Fs4, N::A4, N::D5}, {.dur = 1.8, .vol = 0.08, .at = 0.66, .bright = 4000, .rev = 0.5});
  boom({.at = 0.66, .vol = 0.8, .low = 45, .dur = 1});
  noise({.dur = 1.6, .vol = 0.14, .type = High, .freq = 6000, .at = 0.66, .attack = 0.01, .rev = 0.7});
  choir({N::D3, N::A3, N::D4, N::Fs4}, {.dur = 2.4, .vol = 0.09, .at = 0.62, .attack = 0.25, .vowel = "ah"});
  dust({.dur = 1.6, .vol = 0.14, .at = 0.67, .rev = 0.6});
}
static void defeat() {
  brass({N::D4, N::F4, N::A4}, {.dur = 0.5, .vol = 0.07, .at = 0, .bright = 1600});
  brass({N::C4, N::Eb4, N::G4}, {.dur = 0.5, .vol = 0.07, .at = 0.38, .bright = 1600});
  brass({N::Bb3, N::D4, N::F4}, {.dur = 0.5, .vol = 0.07, .at = 0.76, .bright = 1600});
  brass({N::A2, N::D3, N::F3, N::A3}, {.dur = 2.2, .vol = 0.07, .at = 1.14, .bright = 900, .rev = 0.6});
  boom({.at = 1.14, .vol = 0.8, .low = 30, .dur = 1.4, .rev = 0.5});
}
static void darkness() {
  tone({.freq = 110, .to = 55, .dur = 1.2, .type = Saw, .vol = 0.12, .rev = 0.5});
  tone({.freq = 165, .to = 82, .dur = 1.2, .vol = 0.22, .rev = 0.5});
  noise({.dur = 1.1, .vol = 0.25, .freq = 1800, .to = 200, .q = 0.8, .rev = 0.5});
}

// ------------------------------------------------ 화면과 상점
void click() { play([] { knock("pebble", {.vol = 0.12, .rate = 0.9, .rev = 0.04}), knock("stone", {.vol = 0.14, .rate = 1.9, .rev = 0.04}); }, "click", 0.05); }
void select() {
  play([] { knock("pebble", {.vol = 0.3, .rate = 0.8, .rev = 0.14}), knock("stone", {.vol = 0.3, .rate = 1.6, .rev = 0.1}), breath(420, {.to = 640, .dur = 0.26, .vol = 0.035, .at = 0.01, .q = 2.5, .rev = 0.3}); }, "select", 0.05);
}
void no() { play([] { tone({.freq = 150, .dur = 0.12, .type = Square, .vol = 0.07, .rev = 0.05}), tone({.freq = 140, .dur = 0.16, .type = Square, .vol = 0.07, .at = 0.14, .rev = 0.05}); }, "error", 0.05); }
void tick() { play([] { knock("pebble", {.vol = 0.16, .rate = 0.7, .rev = 0.12}), knock("stone", {.vol = 0.14, .rate = 2, .rev = 0.08}); }, "tick", 0.05); }
void pouch() { play([] { noise({.dur = 0.34, .vol = 0.14, .freq = 1600, .to = 500, .q = 1.2, .at = 0.1, .pan = -0.3, .rev = 0.15}), marbles(6, 0.46, 0.26, 0.14), rustle({0.47, 0.6, 0.78}, 0.2); }, "pouch", 0.05); }
void card() { play(pull, "draw", 0.05); }
void place() { play(replace, "replace", 0.05); }
void cutin() {
  play([] {
    riser({.dur = 0.32, .vol = 0.28});
    boom({.at = 0.3, .vol = 0.9, .low = 36, .dur = 0.9, .rev = 0.45});
    brass({N::D3, N::A3, N::D4, N::F4, N::A4}, {.dur = 1.1, .vol = 0.06, .at = 0.31, .bright = 3000, .rev = 0.45});
    noise({.dur = 1.2, .vol = 0.14, .type = High, .freq = 6500, .at = 0.3, .attack = 0.005, .rev = 0.7});
    dust({.dur = 1.3, .vol = 0.2, .at = 0.31, .attack = 0.004, .rev = 0.6});
    choir({N::D3, N::F3, N::A3}, {.dur = 1.5, .vol = 0.07, .at = 0.3, .attack = 0.12});
  }, "cutin", 0.05);
}
void meet() { // 상대를 만남: 양쪽에서 이름판이 날아와 맞물리고, VS 가 쾅 박히고, 차원문이 낮게 깨어난다
  play([] {
    for (int p : {-1, 1}) noise({.dur = 0.36, .vol = 0.2, .freq = 380, .to = 2300, .q = 1.3, .attack = 0.3, .pan = p * 0.9, .panTo = p * 0.2, .rev = 0.25});
    boom({.at = 0.3, .vol = 0.42, .low = 46, .dur = 0.45, .rev = 0.3});
    iron({.size = 1.5, .vol = 0.18, .dur = 0.5, .at = 0.305, .rev = 0.35});
    boom({.at = 0.64, .vol = 0.9, .low = 36, .dur = 0.9, .rev = 0.45});
    tone({.freq = 41, .to = 58, .dur = 2.4, .type = Saw, .vol = 0.12, .at = 0.4, .attack = 1.2, .rev = 0.3});
    choir({N::D3 / 2, N::A2, N::D3, N::F3}, {.dur = 2.6, .vol = 0.13, .at = 0.36, .attack = 0.7});
    vortex({.dur = 2.3, .vol = 0.16, .from = 220, .to = 620, .spin = {1.1, 2.2}, .at = 0.5, .rev = 0.4});
  }, "meet", 0.05);
}
void summon() { // 친구의 대전 신청: 먼 전장의 북 두 번 + 낮은 뿔나팔 + 숨
  play([] {
    boom({.vol = 0.42, .low = 52, .dur = 0.42, .rev = 0.4}), boom({.at = 0.26, .vol = 0.6, .low = 44, .dur = 0.6, .rev = 0.45});
    brass({N::D3, N::A3}, {.dur = 1.3, .vol = 0.055, .at = 0.3, .bright = 1300, .rev = 0.6, .attack = 0.16});
    breath(294, {.to = 392, .dur = 1.4, .vol = 0.05, .at = 0.3, .attack = 0.5});
  }, "summon", 0.05);
}
void ask() { // 친구 요청: 두루마리가 펼쳐지고 밀랍 도장이 톡 떨어진다
  play([] {
    rustle({0, 0.12, 0.23}, 0.17, 0);
    knock("pebble", {.at = 0.42, .vol = 0.2, .rate = 0.7, .rev = 0.16}), knock("stone", {.at = 0.42, .vol = 0.2, .rate = 1.5, .rev = 0.14});
    breath(262, {.to = 330, .dur = 0.7, .vol = 0.03, .at = 0.4, .attack = 0.2});
  }, "ask", 0.05);
}
void over(bool win) { play(win ? victory : defeat); }
static const vector<double> BRIGHT = {N::D4, N::A4, N::D5};
void scoop(int tier) {
  play([=] {
    pull();
    if (tier) choir(tier > 1 ? BRIGHT : vector<double>{N::D4, N::A4}, {.dur = tier > 1 ? 1.5 : 0.9, .vol = tier > 1 ? 0.14 : 0.08, .at = 1.02, .attack = 0.05});
    if (tier > 1) brass({N::D4, N::Fs4, N::A4}, {.dur = 0.9, .vol = 0.1, .at = 1.04});
  }, "scoop", 0.05);
}
void lock(bool old, bool up) { play([=] { old ? replace() : seatSound(); if (up) choir(BRIGHT, {.dur = 1, .vol = 0.1, .at = 0.7, .attack = 0.05}); }, "lock", 0.05); }
void open() { play([] { knock("bolt", {.vol = 0.3, .rate = 0.8, .dur = 0.5}), dust({.dur = 0.4, .vol = 0.12}); }, "open", 0.08); }
void gold(bool big) {
  const char *k = big ? "gold1" : "gold0";
  play([=] { if (samp(k, {.rev = 0.08, .wide = 0.08})) return; clink({.base = 2500, .vol = big ? 0.16 : 0.08, .dur = 0.5}); if (big) clink({.base = 3300, .vol = 0.13, .dur = 0.6, .at = 0.07}); }, k, 0.07);
}
void draw(int tier) {
  play([=] {
    knock("bolt", {.vol = 0.35, .dur = 0.5}), riser({.dur = 0.25, .vol = 0.12, .from = 500, .to = 3600});
    if (tier) choir(tier > 1 ? BRIGHT : vector<double>{N::D4, N::A4}, {.dur = tier > 1 ? 1.5 : 0.8, .vol = tier > 1 ? 0.15 : 0.09, .at = 0.2, .attack = 0.04});
    if (tier > 1) brass({N::D4, N::Fs4, N::A4}, {.dur = 0.9, .vol = 0.12, .at = 0.2});
  }, "draw", 0.05);
}
void equip(bool up) {
  play([=] {
    if (samp("equip", {.rev = 0.12})) { if (up) choir(BRIGHT, {.dur = 0.9, .vol = 0.08, .at = 0.12, .attack = 0.04}); return; }
    knock("bolt", {.vol = 0.4, .dur = 0.6}), noise({.dur = 0.3, .vol = 0.12, .freq = 500, .to = 3000, .panTo = 0}), tone({.freq = 440, .to = up ? 880. : 660., .dur = 0.35, .vol = 0.13, .at = 0.08, .rev = 0.6});
    if (up) choir(BRIGHT, {.dur = 0.9, .vol = 0.1, .at = 0.15, .attack = 0.04});
  }, "equip", 0.05);
}
void merge(int l) {
  play([=] {
    if (samp("merge", {.rev = 0.25, .wide = 0})) return choir(BRIGHT, {.dur = 0.8 + l * 0.2, .vol = 0.05 + l * 0.02, .at = 0.28, .attack = 0.03});
    riser({.dur = 0.35, .vol = 0.18, .from = 300, .to = 5200}), choir(BRIGHT, {.dur = 0.8 + l * 0.2, .vol = 0.08 + l * 0.025, .at = 0.28, .attack = 0.03}), boom({.at = 0.28, .vol = 0.4, .dur = 0.5});
  }, "merge", 0.1);
}

// ------------------------------------------------ 구슬과 스킬의 합성 소리
static void air(double v, double pan, double f, double to, double dur, double q = 1.2) { noise({.dur = dur, .vol = 0.3 * v, .freq = f, .to = to, .q = q, .attack = 0.02, .pan = side(pan - 0.25), .panTo = side(pan + 0.25), .rev = 0.2}); }
using Make = void (*)(double v, double pan);
static const std::unordered_map<string, Make> ORB = {
  {"chain", [](double v, double pan) { for (int i = 0; i < 4; i++) zap(i * 0.05, (0.2 - i * 0.03) * v, side(pan + (i % 2) * 0.4 - 0.2)); }},
  {"bounce", [](double v, double pan) { clink({.base = 3000, .vol = 0.12 * v, .dur = 0.4}), noise({.dur = 0.1, .vol = 0.12 * v, .freq = 3400, .to = 6200, .pan = pan}); }},
  {"heat", [](double v, double pan) { boom({.vol = 0.7 * v, .dur = 0.5, .rev = 0.25}), noise({.dur = 0.45, .vol = 0.32 * v, .type = Low, .freq = 3200, .to = 260, .attack = 0.004, .pan = pan, .rev = 0.3}); }},
  {"shade", [](double v, double pan) { breath(220, {.to = 660, .dur = 0.35, .vol = 0.12 * v, .pan = pan}), noise({.dur = 0.3, .vol = 0.24 * v, .freq = 500, .to = 5200, .q = 1.5, .pan = -pan, .panTo = pan}); }},
  {"rush", [](double v, double pan) { riser({.dur = 0.3, .vol = 0.12 * v, .from = 260, .to = 2400}), tone({.freq = 330, .to = 660, .dur = 0.25, .type = Triangle, .vol = 0.1 * v, .pan = pan}); }},
  {"leap", [](double v, double pan) { noise({.dur = 0.4, .vol = 0.26 * v, .freq = 380, .to = 2600, .q = 1.1, .pan = pan}), breath(294, {.to = 587, .dur = 0.4, .vol = 0.08 * v, .pan = pan}); }},
  {"ward", [](double v, double) { tone({.freq = 294, .to = 587, .dur = 0.4, .vol = 0.14 * v, .rev = 0.6}), breath(590, {.dur = 0.6, .vol = 0.05 * v}); }},
  {"will", [](double v, double) { choir(BRIGHT, {.dur = 1.1, .vol = 0.13 * v, .attack = 0.04, .vowel = "ah"}), boom({.vol = 0.5 * v, .dur = 0.5}); }},
  {"frost", [](double v, double pan) { for (int i = 0; i < 4; i++) knock("glass", {.at = i * 0.045, .vol = 0.32 * v, .rate = 1.1 + i * 0.22, .pan = pan}); }},
  {"vortex", [](double v, double pan) { noise({.dur = 0.7, .vol = 0.3 * v, .type = Low, .freq = 260, .to = 1500, .attack = 0.3, .pan = pan, .rev = 0.4}), tone({.freq = 110, .to = 52, .dur = 0.7, .type = Saw, .vol = 0.09 * v, .pan = pan}), boom({.at = 0.2, .vol = 0.4 * v}); }},
  {"push", [](double v, double pan) { boom({.vol = 0.8 * v, .low = 36, .dur = 0.6, .rev = 0.35}), noise({.dur = 0.35, .vol = 0.28 * v, .freq = 300, .to = 1800, .q = 0.9, .pan = pan}); }},
  {"hush", [](double v, double pan) { breath(440, {.to = 147, .dur = 0.6, .vol = 0.12 * v, .pan = pan}), iron({.size = 0.8, .vol = 0.2 * v, .pan = pan}); }},
  {"clone", [](double v, double pan) { choir({N::F4, N::C5}, {.dur = 0.7, .vol = 0.09 * v, .attack = 0.06, .vowel = "ah"}), noise({.dur = 0.45, .vol = 0.14 * v, .freq = 2600, .to = 700, .pan = pan}); }},
};
static const std::unordered_map<string, Make> SKILL = {
  {"guardq", [](double v, double pan) { air(v, pan, 300, 2000, 0.4, 0.9), boom({.vol = 0.4 * v, .dur = 0.4}), iron({.size = 0.8, .vol = 0.18 * v, .at = 0.22, .pan = pan}); }},
  {"guardr", [](double v, double pan) { boom({.vol = 1.1 * v, .low = 28, .dur = 1.3, .rev = 0.6}), dust({.dur = 1.4, .vol = 0.35 * v, .pan = pan}); for (int i = 0; i < 4; i++) knock("stone", {.at = i * 0.06, .vol = 0.7 * v, .rate = 0.6 + i * 0.12, .pan = pan}); brass({N::D3, N::A3, N::D4}, {.dur = 0.8, .vol = 0.1 * v}); }},
  {"bladeq", [](double v, double pan) { air(v * 1.2, pan, 900, 6400, 0.24, 1.6), knock("blade", {.vol = 0.24 * v, .rate = 1.2, .dur = 0.6, .pan = pan}), knock("blade", {.at = 0.07, .vol = 0.16 * v, .rate = 1.6, .dur = 0.4, .pan = pan}); }},
  {"blader", [](double v, double pan) { riser({.dur = 0.2, .vol = 0.12 * v, .from = 500, .to = 4200}), choir({N::D4, N::F4, N::A4}, {.dur = 0.9, .vol = 0.12 * v, .attack = 0.03, .vowel = "ah"}), knock("blade", {.vol = 0.3 * v, .rate = 0.75, .dur = 0.9, .pan = pan}); }},
  {"mageq", [](double v, double pan) { static const double K[] = {1, 1.25, 1.5, 2}; for (int i = 0; i < 4; i++) tone({.freq = 330 * K[i], .dur = 0.3, .type = Triangle, .vol = 0.08 * v, .at = i * 0.07, .pan = pan, .rev = 0.8}); }},
  {"mageburst", [](double v, double pan) { boom({.vol = 0.6 * v, .dur = 0.6, .rev = 0.4}); for (int i = 0; i < 3; i++) knock("glass", {.at = i * 0.04, .vol = 0.34 * v, .rate = 0.7 + i * 0.22, .pan = pan}); air(v, pan, 260, 2600, 0.4); }},
  {"mager", [](double v, double pan) { boom({.vol = 1.1 * v, .low = 32, .dur = 1.4, .rev = 0.7}), tone({.freq = 1320, .to = 88, .dur = 0.9, .type = Saw, .vol = 0.12 * v, .pan = pan, .rev = 0.6}), noise({.dur = 0.9, .vol = 0.4 * v, .type = Low, .freq = 6000, .to = 300, .attack = 0.004, .pan = pan, .rev = 0.5}), choir(BRIGHT, {.dur = 1.3, .vol = 0.14 * v, .attack = 0.03}), zap(0.05, 0.25 * v, pan); }},
  {"starq", [](double v, double pan) { air(v * 1.2, pan, 1800, 6800, 0.34, 2.4), knock("blade", {.vol = 0.16 * v, .rate = 1.4, .dur = 0.6, .pan = pan}), clink({.base = 2700, .vol = 0.06 * v, .dur = 0.5}); }},
  {"starr", [](double v, double pan) { boom({.vol = 0.7 * v, .dur = 0.8, .rev = 0.5}), air(v * 1.5, pan, 700, 7200, 0.8, 1.4), brass({N::D4, N::A4}, {.dur = 0.7, .vol = 0.09 * v}); }},
  {"starburst", [](double v, double pan) { boom({.vol = v, .low = 32, .dur = 1, .rev = 0.5}), noise({.dur = 0.6, .vol = 0.4 * v, .type = Low, .freq = 5200, .to = 260, .attack = 0.003, .pan = pan, .rev = 0.4}), clink({.base = 1900, .vol = 0.14 * v, .dur = 0.9}); }},
  {"rogueq", [](double v, double pan) { breath(440, {.to = 165, .dur = 0.6, .vol = 0.12 * v, .pan = pan}), noise({.dur = 0.6, .vol = 0.18 * v, .freq = 3000, .to = 300, .q = 0.8, .pan = pan, .rev = 0.5}); }},
  {"roguer", [](double v, double pan) { knock("blade", {.vol = 0.36 * v, .rate = 0.7, .dur = 1, .pan = pan}), choir({N::D4, N::F4}, {.dur = 0.9, .vol = 0.12 * v, .attack = 0.02, .vowel = "ah"}), boom({.vol = 0.6 * v, .dur = 0.6}); }},
};
void orb(const char *t, double pan, double v) { const auto f = ORB.find(t); at(v, [&] { if (f != ORB.end() && !samp(t, {.vol = v, .pan = pan, .rev = 0.2})) f->second(v, pan); }, string("orb-") + t, 0.09); }
void skill(const string &unit, const char *s, double pan, double v) {
  const string k = unit + s;
  at(v, [&] { if (samp(k, {.vol = v, .pan = pan, .rev = 0.2, .wide = 0.03})) return; if (const auto f = SKILL.find(k); f != SKILL.end()) f->second(v, pan); }, "skill-" + k, 0.05);
}

// ------------------------------------------------ 대전
void charge(double t, double pan, double v) { at(v, [=] { riser({.dur = t, .vol = 0.16 * v, .from = 180, .to = 3200}), breath(147, {.to = 440, .dur = t, .vol = 0.08 * v, .pan = pan}); }, "charge", 0.05); }
void daze(double pan, double v) { at(v, [=] { if (!samp("daze", {.vol = v, .pan = pan})) knock("bolt", {.vol = 0.3 * v, .rate = 1.2, .dur = 0.4, .pan = pan}), clink({.base = 1500, .vol = 0.09 * v, .dur = 0.5}), clink({.base = 1900, .vol = 0.06 * v, .dur = 0.5, .at = 0.09}); }, "daze", 0.08); }
static void chime(double hz, double dur, double from) { static const double K[] = {1, 1.25, 1.5, 2}; for (int i = 0; i < 4; i++) tone({.freq = hz * K[i], .dur = dur, .type = Triangle, .vol = 0.09, .at = from + i * (from ? 0.08 : 0.07), .rev = 0.8}); }
void level() { play([] { if (!samp("level", {.rev = 0.35, .wide = 0})) choir(BRIGHT, {.dur = 1.1, .vol = 0.13, .attack = 0.04}), chime(587, 0.35, 0); }, "level", 0.3); }
void learn() { play([] { knock("bolt", {.vol = 0.3, .dur = 0.4}), tone({.freq = 587, .to = 880, .dur = 0.25, .type = Triangle, .vol = 0.12, .at = 0.04, .rev = 0.6}); }, "learn", 0.05); }
void flash(double pan, double v) { at(v, [=] { if (!samp("flash", {.vol = v, .pan = pan, .rev = 0.2})) breath(392, {.to = 1175, .dur = 0.22, .vol = 0.2 * v, .pan = pan}), riser({.dur = 0.16, .vol = 0.12 * v, .from = 700, .to = 6200}), boom({.at = 0.12, .vol = 0.32 * v, .low = 60, .dur = 0.35}), dust({.dur = 0.4, .vol = 0.12 * v, .at = 0.13}); }, "flash", 0.08); }
void heal(double pan, double v) {
  at(v, [=] {
    if (samp("heal", {.vol = v, .pan = pan, .rev = 0.35})) return choir({N::D4, N::Fs4, N::A4}, {.dur = 1.3, .vol = 0.06 * v, .attack = 0.12, .vowel = "ah"});
    breath(294, {.to = 440, .dur = 1, .vol = 0.12 * v, .pan = pan}), choir({N::D4, N::Fs4, N::A4}, {.dur = 1.3, .vol = 0.13 * v, .attack = 0.08, .vowel = "ah"}), dust({.dur = 0.7, .vol = 0.06 * v});
  }, "heal", 0.2);
}
void rally() {
  play([] {
    if (samp("rally", {.rev = 0.45, .wide = 0})) return;
    boom({.vol = 0.5, .dur = 0.9, .rev = 0.6}), tone({.freq = 220, .to = 224, .dur = 0.9, .type = Saw, .vol = 0.2, .attack = 0.05}), tone({.freq = 330, .to = 336, .dur = 0.8, .type = Saw, .vol = 0.2, .at = 0.24, .attack = 0.05}), choir(BRIGHT, {.dur = 1.5, .vol = 0.14, .attack = 0.08});
  });
}
void recall(double pan, double v) { at(v, [=] { if (!samp("recall", {.vol = v, .pan = pan, .rev = 0.3})) breath(147, {.to = 294, .dur = 2.2, .vol = 0.09 * v, .pan = pan}), choir({N::D3, N::A3, N::D4}, {.dur = 2.4, .vol = 0.06 * v, .attack = 0.5}); }, "recall", 0.4); }
/** kind: 세라포트, 블레이드러너, 아카르칸, 스타스톰, 섀도우스트라이커 */
void slash(int kind, int k, double pan, double v, bool mine) {
  at(v, [=] {
    if (samp("slash" + std::to_string(kind), {.vol = v * (k == 2 ? 1.2 : 1), .pan = pan, .rate = 1.03 - k * 0.05, .rev = 0.08})) return;
    if (kind == 2) return tone({.freq = 520, .to = 210, .dur = 0.24, .type = Triangle, .vol = 0.12 * v, .pan = pan, .rev = 0.4}), noise({.dur = 0.26, .vol = 0.2 * v, .freq = 900, .to = 3000, .q = 0.8, .attack = 0.05, .pan = pan, .rev = 0.3});
    if (kind == 3) return noise({.dur = 0.16, .vol = 0.26 * v, .freq = 2600, .to = 6800, .q = 2.2, .attack = 0.012, .pan = pan, .panTo = pan * 0.5, .rev = 0.1}), knock("blade", {.vol = 0.05 * v, .rate = 1.7, .dur = 0.2, .pan = pan});
    const double deep = kind == 0 ? 0.72 : kind == 4 ? 1.35 : 1;
    noise({.dur = (k == 2 ? 0.26 : 0.17) / std::pow(deep, 0.6), .vol = 0.34 * v, .freq = (k == 2 ? 700 : 1100) * deep, .to = (k == 2 ? 5200 : 4400) * deep, .q = 1.4, .attack = 0.03, .pan = side(pan - 0.2), .panTo = side(pan + 0.2), .rev = 0.12});
    knock("blade", {.vol = 0.05 * v, .rate = (1.1 - k * 0.12) * deep, .dur = 0.35, .pan = pan});
  }, mine ? "slash1" : "slash0", mine ? 0.05 : 0.09);
}
void hit(bool big, double pan, double v, bool mine) {
  at(v, [=] {
    if (samp(big ? "hit1" : "hit0", {.vol = v, .pan = pan, .rev = 0.1})) return;
    knock("blade", {.vol = (big ? 0.3 : 0.18) * v, .rate = big ? 0.8 : 1, .dur = 0.5, .pan = pan}), noise({.dur = 0.09, .vol = 0.4 * v, .type = Low, .freq = 1900, .to = 300, .attack = 0.002, .pan = pan, .rev = 0.1});
    if (big && mine) boom({.vol = 0.45 * v, .dur = 0.32, .rev = 0.15});
  }, mine ? "hit1" : "hit0", mine ? 0.045 : 0.1);
}
void block(double pan) { play([=] { if (!samp("block", {.pan = pan})) iron({.size = 0.7, .vol = 0.2, .pan = pan}), clink({.base = 3300, .vol = 0.09}); }, "block", 0.08); }
void pop(double pan, double v, bool big) {
  at(v, [=] {
    if (samp(big ? "pop1" : "pop0", {.vol = v, .pan = pan, .wide = 0.1})) return;
    noise({.dur = 0.18, .vol = 0.3 * v, .type = Low, .freq = 1400, .to = 200, .pan = pan, .rev = 0.2}), breath(big ? 220 : 392, {.to = big ? 98. : 180., .dur = 0.35, .vol = 0.09 * v, .pan = pan});
    if (big) boom({.vol = 0.4 * v, .dur = 0.4});
  }, "pop", 0.07);
}
void die(double pan, double v) {
  at(v, [=] {
    if (samp("die", {.vol = v, .pan = pan, .rev = 0.35})) return choir({N::D4, N::F4}, {.dur = 1.2, .vol = 0.05 * v, .attack = 0.1, .vowel = "ah"});
    dust({.dur = 1.3, .vol = 0.3 * v, .pan = pan}), choir({N::D4, N::F4}, {.dur = 1.2, .vol = 0.08 * v, .attack = 0.1, .vowel = "ah"}), boom({.vol = 0.55 * v, .dur = 0.6});
  }, "die", 0.1);
}
void rise(double pan, double v) { at(v, [=] { if (!samp("rise", {.vol = v, .pan = pan, .rev = 0.35})) breath(262, {.to = 523, .dur = 0.8, .vol = 0.07 * v, .pan = pan}); }, "rise", 0.3); }
void thud(double pan, double v) { at(v, [=] { if (!samp("thud", {.vol = v, .pan = pan, .wide = 0.08})) knock("stone", {.vol = 0.6 * v, .pan = pan}), boom({.vol = 0.35 * v, .dur = 0.3}); }, "thud", 0.06); }
void puff(double pan, double v) { at(v, [=] { if (!samp("puff", {.vol = v, .pan = pan, .wide = 0.08})) noise({.dur = 0.22, .vol = 0.24 * v, .type = Low, .freq = 2200, .to = 300, .attack = 0.003, .pan = pan, .rev = 0.25}), tone({.freq = 300, .to = 120, .dur = 0.18, .vol = 0.12 * v, .pan = pan}); }, "puff", 0.07); }
void crack(double pan, double v) { at(v, [=] { if (samp("crack", {.vol = v, .pan = pan})) return; for (int i = 0; i < 4; i++) knock("glass", {.at = i * 0.035, .vol = 0.3 * v, .rate = 0.8 + i * 0.2, .pan = pan}); }, "crack", 0.1); }

// ------------------------------------------------ 타워
void tower(double pan, double v) { at(v, [=] { if (!samp("tower", {.vol = v, .pan = pan, .rev = 0.2})) tone({.freq = 660, .to = 130, .dur = 0.3, .type = Saw, .vol = 0.07 * v, .pan = pan, .rev = 0.3}), noise({.dur = 0.22, .vol = 0.2 * v, .freq = 2600, .to = 500, .pan = pan, .rev = 0.2}); }, "tower", 0.08); }
void aimed() { play([] { if (!samp("aimed", {.wide = 0})) tone({.freq = 880, .dur = 0.09, .type = Square, .vol = 0.07}), tone({.freq = 880, .dur = 0.09, .type = Square, .vol = 0.07, .at = 0.14}); }, "aimed", 0.6); }
void coreCrack() { // 본대 타워에 금이 간다: 깊은 울림, 갈라지는 돌, 차오르는 바람
  play([] {
    if (samp("corecrack", {.rev = 0.4, .wide = 0})) return choir({N::D3, N::A3, N::D4}, {.dur = 2.7, .vol = 0.09, .attack = 1.6});
    boom({.vol = 0.9, .low = 26, .dur = 1.4, .rev = 0.7}), riser({.dur = 2.7, .vol = 0.3, .from = 70, .to = 5200}), noise({.dur = 2.7, .vol = 0.26, .type = Low, .freq = 90, .to = 420, .attack = 1.4, .rev = 0.5}), choir({N::D3, N::A3, N::D4}, {.dur = 2.7, .vol = 0.13, .attack = 1.6});
    for (int i = 0; i < 9; i++) knock(i % 3 ? "stone" : "glass", {.at = 0.05 + 2.55 * (1 - std::pow(1 - i / 9.0, 1.6)), .vol = 0.3 + i * 0.05, .rate = 0.5 + (i % 4) * 0.1, .pan = i % 2 - 0.5});
  });
}
void burst(double pan, double v) { at(v, [=] { if (!samp("burst", {.vol = v, .pan = pan, .rev = 0.4, .wide = 0.12})) boom({.vol = 0.42 * v, .low = 60, .dur = 0.5, .rev = 0.7}), noise({.dur = 0.7, .vol = 0.13 * v, .freq = 3600, .to = 900, .attack = 0.01, .pan = pan, .rev = 0.7}); }, "burst", 0.12); }
void towerFall(double pan, double v, bool core, bool own) {
  play([=] {
    const vector<double> notes = own ? vector<double>{N::D3, N::F3, N::Bb3} : vector<double>{N::D3, N::A3, N::D4, N::Fs4};
    if (samp(core ? "corefall" : "towerfall", {.vol = v, .pan = core ? 0 : pan, .rev = 0.35, .wide = 0})) return brass(notes, {.dur = core ? 1.6 : 1, .vol = 0.08, .at = 0.15});
    boom({.vol = v, .low = 28, .dur = 1.6, .rev = 0.7}), dust({.dur = 2.4, .vol = 0.45 * v, .pan = pan});
    for (int i = 0; i < 5; i++) knock("stone", {.at = 0.08 + i * 0.13, .vol = 0.7 * v, .rate = 0.6 + i * 0.08, .pan = pan});
    brass(notes, {.dur = core ? 1.6 : 1, .vol = 0.13, .at = 0.15});
  });
}

// ------------------------------------------------ 영혼과 다리와 공용 원판
void soul(const string &why) { // 뽑혀 나오는 숨, 날아가는 바람, 깃드는 순간의 울림
  play([&] {
    const vector<double> notes = why == "down" ? vector<double>{N::D4, N::F4, N::A4} : BRIGHT;
    const double fly = RULE.FLY;
    if (samp("soulout", {.rev = 0.35, .wide = 0})) return (void)samp("soulin", {.at = fly - 0.03, .rev = 0.4, .wide = 0}), choir(notes, {.dur = 1.3, .vol = 0.08, .at = fly - 0.04, .attack = 0.04, .vowel = "ah"});
    swap(), breath(262, {.to = 784, .dur = fly, .vol = 0.13}), riser({.dur = fly, .vol = 0.13, .from = 320, .to = 4600}), boom({.at = fly, .vol = 0.5, .low = 42, .dur = 0.8, .rev = 0.5}), dust({.dur = 0.7, .vol = 0.12, .at = fly}), choir(notes, {.dur = 1.3, .vol = 0.12, .at = fly - 0.04, .attack = 0.04, .vowel = "ah"});
  }, "soul", 0.3);
}
void warn() { play([] { riser({.dur = 0.5, .vol = 0.1, .from = 400, .to = 1800}), knock("clack", {.at = 0.05, .vol = 0.3}); }, "warn", 0.5); }
void shift() {
  play([] {
    if (samp("shift", {.rev = 0.35, .wide = 0})) return;
    boom({.vol = 0.8, .low = 30, .dur = 1.3, .rev = 0.6}), dust({.dur = 1.8, .vol = 0.32});
    for (int i = 0; i < 6; i++) knock(i % 2 ? "stone" : "bolt", {.at = 0.05 + i * 0.12, .vol = 0.45, .rate = 0.7 + i * 0.09, .pan = (i % 2) * 0.8 - 0.4});
  }, "shift", 0.5);
}
void spin(double v) { play([=] { if (!samp("spin", {.vol = v, .rev = 0.35, .wide = 0})) riser({.dur = 1.1, .vol = 0.2 * v, .from = 120, .to = 1600}), knock("bolt", {.vol = 0.7 * v, .rate = 0.6, .rev = 0.6}), brass({N::D3, N::Eb4}, {.dur = 0.9, .vol = 0.06 * v}); }, "spin", 1); }
void notch(double v, double sp) { at(v, [=] { if (!samp("notch", {.vol = v, .rate = 0.94 + std::min(0.3, sp * 0.025), .wide = 0.03})) knock("clack", {.vol = 0.34 * v, .rate = 0.9 + std::min(0.6, sp * 0.05), .dur = 0.12}); }, "notch", 0.045); }
void fate(const string &id) {
  play([&] {
    static const std::unordered_map<string, string> OWN = {{"eclipse", "eclipse"}, {"over", "storm"}, {"rich", "rich"}, {"force", "soulin"}, {"scramble", "scramble"}, {"ward", "ward"}, {"titan", "titan"}};
    if (samp("fate", {.rev = 0.4, .wide = 0})) {
      if (const auto f = OWN.find(id); f != OWN.end()) samp(f->second, {.at = 0.16, .rev = 0.4, .wide = 0});
      if (id == "ward") choir(BRIGHT, {.dur = 1.8, .vol = 0.09, .attack = 0.1});
      return;
    }
    boom({.vol = 0.8, .low = 34, .dur = 1, .rev = 0.7});
    if (id == "eclipse") darkness();
    else if (id == "over") { for (int i = 0; i < 6; i++) zap(0.1 + i * 0.09, 0.24 - i * 0.02, (i % 2) * 0.8 - 0.4); riser({.dur = 0.7, .vol = 0.2, .from = 200, .to = 5000}); }
    else if (id == "rich") { for (int i = 0; i < 7; i++) clink({.base = 2300. + i * 210, .vol = 0.12, .dur = 0.7, .at = 0.1 + i * 0.06}); brass({N::D4, N::Fs4, N::A4}, {.dur = 0.7, .vol = 0.1}); }
    else if (id == "force") swap(), boom({.at = 0.1, .vol = 0.6});
    else if (id == "scramble") {
      static const double A[] = {1, 1.5, 1.25, 1.9, 1.12, 1.68, 1.33, 2.25, 2}, B[] = {1.5, 1, 1.9, 1.25, 1.68, 1.12, 2.25, 1.33, 2.5};
      for (int i = 0; i < 9; i++) tone({.freq = 420 * A[i], .to = 420 * B[i], .dur = 0.2, .vol = 0.09, .at = 0.12 + i * 0.075, .pan = i & 1 ? 0.6 : -0.6, .rev = 0.6});
      riser({.dur = 0.6, .vol = 0.12, .from = 300, .to = 3000});
    } else if (id == "ward") choir(BRIGHT, {.dur = 1.8, .vol = 0.13, .attack = 0.1}), tone({.freq = 220, .to = 440, .dur = 0.8, .vol = 0.16, .rev = 0.8});
    else if (id == "titan") brass({N::D3, N::A3, N::D4}, {.dur = 1.1, .vol = 0.15}), boom({.vol = 1, .low = 30, .dur = 1, .rev = 0.5}), boom({.at = 0.3, .vol = 0.7, .low = 34, .dur = 0.8});
  }, "fate", 0.5);
}

// ------------------------------------------------ 시작 의식
void seat(int i) { // 구슬이 하나씩 박힌다. 갈수록 높고 무거워진다
  play([=] {
    static const double F[] = {N::D3, N::F3, N::A3, N::Bb3, N::D4, N::F4, N::A4};
    const double f = F[std::clamp(i, 0, 6)], v = 0.75 + i * 0.05;
    if (!samp("seat", {.vol = v, .rate = 0.92 + i * 0.03, .rev = 0.35, .wide = 0})) boom({.vol = v, .low = 34. - i, .dur = 0.9, .rev = 0.6}), knock("bolt", {.vol = 0.8 * v, .rate = 0.62 + i * 0.05, .rev = 0.6}), knock("stone", {.at = 0.05, .vol = 0.6 * v, .rate = 0.7, .rev = 0.5}), knock("clack", {.at = 0.17, .vol = 0.5 * v, .rate = 0.8});
    brass({f / 2, f}, {.dur = 0.55, .vol = 0.08 + i * 0.008, .rev = 0.6}), choir({f, f * 1.5}, {.dur = 0.8, .vol = 0.05 + i * 0.012, .attack = 0.03, .vowel = "ah"});
  }, "seat" + std::to_string(i), 0.1);
}
void rite(const char *name) {
  const string k = name;
  play([&] {
    const vector<double> low = {N::D3, N::A3}, full = {N::D3, N::A3, N::D4, N::Fs4}, high = {N::D4, N::Fs4, N::A4, N::D5};
    if (samp("rite" + k, {.rev = 0.4, .wide = 0})) {
      if (k == "rise") choir(low, {.dur = 2.2, .vol = 0.08, .attack = 0.7});
      if (k == "glass") brass(full, {.dur = 1.8, .vol = 0.1, .rev = 0.7}), choir(high, {.dur = 2.4, .vol = 0.12, .attack = 0.04, .vowel = "ah"});
      return;
    }
    if (k == "open") { breath(73, {.to = 147, .dur = 1.6, .vol = 0.12}); for (int i = 0; i < 8; i++) knock("clack", {.at = 0.03 + i * 0.045, .vol = 0.3, .rate = 0.75 + i * 0.05, .rev = 0.5}); }
    else if (k == "rise") boom({.vol = 0.9, .low = 26, .dur = 1.7, .rev = 0.7}), dust({.dur = 1.3, .vol = 0.4}), riser({.dur = 1.2, .vol = 0.14, .from = 90, .to = 1400}), choir(low, {.dur = 2.2, .vol = 0.1, .attack = 0.7});
    else if (k == "glass") boom({.vol = 1.3, .low = 24, .dur = 2, .rev = 0.9}), knock("glass", {.vol = 0.6, .rate = 0.5, .rev = 0.8}), knock("bolt", {.vol = 0.9, .rate = 0.5, .rev = 0.7}), brass(full, {.dur = 1.8, .vol = 0.15, .rev = 0.7}), choir(high, {.dur = 2.4, .vol = 0.17, .attack = 0.04, .vowel = "ah"});
    else if (k == "sink") boom({.vol = 0.8, .low = 24, .dur = 1.6, .rev = 0.7}), dust({.dur = 1.2, .vol = 0.45}), noise({.dur = 1.1, .vol = 0.24, .type = Low, .freq = 900, .to = 120, .attack = 0.1, .rev = 0.5});
    else { boom({.vol = 1, .low = 30, .dur = 1, .rev = 0.6}), knock("glass", {.vol = 0.5, .rate = 0.7, .rev = 0.7}); for (int i = 0; i < 4; i++) knock("clack", {.at = i * 0.03, .vol = 0.4, .rate = 0.7 + i * 0.08}); }
  }, "rite" + k, 0.3);
}

// ------------------------------------------------ 균열과 거점과 미니언
void omen() {
  play([] {
    if (samp("omen", {.rev = 0.4, .wide = 0})) return;
    breath(98, {.to = 147, .dur = 2.4, .vol = 0.13}), choir({N::D3, N::F3, N::A3}, {.dur = 2.2, .vol = 0.09, .attack = 0.4});
    static const double K[] = {1, 1.19, 1.5};
    for (int i = 0; i < 3; i++) tone({.freq = 294 * K[i], .dur = 0.6, .type = Triangle, .vol = 0.07, .at = 0.3 + i * 0.22, .rev = 1});
  }, "omen", 1);
}
void breach(double v) {
  play([=] {
    if (samp("breach", {.vol = v, .rev = 0.4, .wide = 0})) return;
    boom({.vol = 1.1 * v, .low = 26, .dur = 1.8, .rev = 0.8}), noise({.dur = 1.4, .vol = 0.34 * v, .type = Low, .freq = 4200, .to = 180, .attack = 0.02, .rev = 0.6});
    for (int i = 0; i < 4; i++) knock(i % 2 ? "glass" : "stone", {.at = i * 0.08, .vol = 0.5 * v, .rate = 0.55 + i * 0.1});
    choir({N::D3, N::F3, N::Bb3}, {.dur = 1.8, .vol = 0.11 * v, .attack = 0.05, .vowel = "ah"});
  }, "breach", 1);
}
/** 몬스터의 몸짓. kind 0 골렘, 1 와이번, 2 주술사, 3 사냥개 */
void beast(const string &a, int kind, double pan, double v) {
  at(v, [&] {
    const string n = std::to_string(kind), own = a == "roar" ? "roar" + n : a == "die" ? "bdie" + n : a == "slam" || a == "swipe" || a == "breath" || a == "gust" || a == "call" ? a : a == "bolt" ? "curse" : "snap";
    const bool cry = a == "roar" || a == "die";
    if (samp(own, {.vol = v, .pan = pan, .rev = cry ? 0.4 : 0.2})) return;
    static const double L[] = {62, 104, 147, 92};
    const double low = L[std::clamp(kind, 0, 3)];
    if (cry) {
      tone({.freq = low * (a == "die" ? 1.6 : 1.3), .to = low * (a == "die" ? 0.5 : 0.9), .dur = 1.1, .type = Saw, .vol = 0.2 * v, .attack = 0.05, .pan = pan, .rev = 0.6}), noise({.dur = 1, .vol = 0.24 * v, .freq = low * 7, .to = low * 3, .q = 1.4, .attack = 0.05, .pan = pan, .rev = 0.5});
      if (a == "die") boom({.vol = 0.8 * v, .low = 30, .dur = 1.2, .rev = 0.6}), dust({.dur = 1.6, .vol = 0.35 * v, .pan = pan});
    } else if (a == "slam") { boom({.vol = 1.1 * v, .low = 28, .dur = 1.1, .rev = 0.5}), dust({.dur = 1.1, .vol = 0.35 * v, .pan = pan}); for (int i = 0; i < 3; i++) knock("stone", {.at = i * 0.05, .vol = 0.7 * v, .rate = 0.55 + i * 0.12, .pan = pan}); }
    else if (a == "swipe") noise({.dur = 0.34, .vol = 0.4 * v, .freq = 260, .to = 1500, .q = 1, .attack = 0.05, .pan = pan}), knock("stone", {.at = 0.08, .vol = 0.4 * v, .rate = 0.7, .pan = pan});
    else if (a == "breath") noise({.dur = 1.1, .vol = 0.42 * v, .type = Low, .freq = 700, .to = 2600, .attack = 0.08, .pan = pan, .rev = 0.4}), tone({.freq = 130, .to = 74, .dur = 1.1, .type = Saw, .vol = 0.14 * v, .pan = pan});
    else if (a == "gust") noise({.dur = 0.6, .vol = 0.42 * v, .freq = 240, .to = 1700, .q = 0.8, .attack = 0.04, .pan = pan, .rev = 0.3}), boom({.vol = 0.5 * v, .dur = 0.5});
    else if (a == "bolt") tone({.freq = 660, .to = 196, .dur = 0.35, .type = Saw, .vol = 0.12 * v, .pan = pan, .rev = 0.6}), noise({.dur = 0.3, .vol = 0.2 * v, .freq = 1800, .to = 500, .pan = pan, .rev = 0.4});
    else if (a == "call") choir({N::D4, N::F4, N::A4}, {.dur = 1.1, .vol = 0.12 * v, .attack = 0.08}), knock("stone", {.at = 0.1, .vol = 0.5 * v, .rate = 0.7, .pan = pan});
    else noise({.dur = 0.16, .vol = 0.3 * v, .freq = 700, .to = 2400, .q = 1.6, .attack = 0.02, .pan = pan}), tone({.freq = 190, .to = 110, .dur = 0.14, .type = Saw, .vol = 0.12 * v, .pan = pan});
  }, "beast-" + a + std::to_string(kind), 0.1);
}
void boon(bool own) {
  play([=] {
    if (own) brass({N::D4, N::Fs4, N::A4}, {.dur = 1, .vol = 0.13}), choir(BRIGHT, {.dur = 1.6, .vol = 0.14, .attack = 0.05}), chime(440, 0.4, 0.05);
    else brass({N::D3, N::F3, N::Bb3}, {.dur = 0.9, .vol = 0.1}), boom({.vol = 0.5, .dur = 0.7});
  }, "boon", 1);
}
void take(bool own) { // 점령: 돌이 솟는 울림에 합창. 빼앗기면 낮고 어둡다
  play([=] {
    if (!samp("riterise", {.vol = own ? 0.75 : 0.6, .rate = own ? 1.15 : 0.85, .rev = 0.4, .wide = 0})) boom({.vol = 0.7, .low = 30, .dur = 1.2, .rev = 0.6});
    if (own) brass({N::D3, N::A3, N::D4}, {.dur = 1, .vol = 0.09, .at = 0.15}), choir(BRIGHT, {.dur = 1.7, .vol = 0.12, .at = 0.15, .attack = 0.1});
    else choir({N::D3, N::F3, N::Bb3}, {.dur = 1.6, .vol = 0.1, .at = 0.1, .attack = 0.15});
  }, "take", 0.4);
}
void warp(double pan, double v) { at(v, [=] { samp("flash", {.vol = 0.8 * v, .pan = pan, .rate = 0.82, .rev = 0.3}); if (!samp("rise", {.vol = 0.7 * v, .pan = pan, .at = 0.12, .rev = 0.4})) breath(262, {.to = 523, .dur = 0.8, .vol = 0.09 * v, .pan = pan}); }, "warp", 0.2); }
void wave(bool big, bool rich) {
  play([=] {
    if (samp("wave", {.vol = big ? 1 : 0.55, .rev = 0.4, .wide = 0})) { if (rich) samp("gold1", {.at = 0.4}); return; }
    brass(big ? vector<double>{N::D3, N::A3, N::D4} : vector<double>{N::D3, N::A3}, {.dur = big ? 0.8 : 0.5, .vol = big ? 0.08 : 0.045});
    if (rich) clink({.base = 2600, .vol = 0.12, .dur = 0.8, .at = 0.2});
  }, "wave", 1);
}
void count() { play([] { for (int i = 0; i < 3; i++) if (!samp("count", {.at = (double)i, .rev = 0.35, .wide = 0})) knock("stone", {.at = (double)i, .vol = 0.6, .rate = 1.1}), tone({.freq = 220, .dur = 0.2, .vol = 0.14, .at = (double)i}); }); }
void fight() { play([] { if (!samp("fight", {.rev = 0.4, .wide = 0})) boom({.vol = 0.8, .dur = 0.8, .rev = 0.5}), brass({N::D3, N::A3, N::D4, N::A4}, {.dur = 0.9, .vol = 0.13}); }); }

// ------------------------------------------------ 배경 음악과 로고의 음악
static std::unique_ptr<Audio::Song> songs[2];
static std::shared_ptr<Clip> logo;
static std::atomic<bool> sung{false}; // 배경 음악이 준비됐는지
static std::mutex gate;
static std::condition_variable poke;
static std::thread maker, speaker;
static double began = -1; // 로고가 시작된 때. 음악이 늦게 풀리면 그만큼 건너뛴다
static void sing() { if (logo && began >= 0) { solo(logo, 0.85 * sfx, std::max(0.0, (clock_() - began) / 1000) + Audio::delay()); began = -1; } }
void music(const char *which) { tune = string_view(which) == "home" ? 0 : string_view(which) == "fight" ? 1 : -1, poke.notify_all(); }
void volumes(double s, double b) { sfx = s, bgm = (float)b, Synth::volume(s); }
void hidden(bool h) { hid = h; }
void intro() {
  if (!sfx) return;
  std::lock_guard<std::mutex> l(gate);
  began = clock_(), sing();
}
void hush() { { std::lock_guard<std::mutex> l(gate); began = -1; } Synth::hush(); }
void bankOf(const vector<u8> &file, const Json &map) { // 압축을 풀 때 앞에 붙는 빈 자리는 푸는 기계마다 다르다. 맨 앞에 넣어 둔 짧은 표시를 찾아 맞춘다
  mark = map["mark"].n();
  for (const auto &[k, v] : map["map"].obj) for (const Json &c : v.arr) cuts[k].push_back({c[0].n(), c[1].n(), c[2].n()});
  bank = Audio::decode(file, true);
  if (!bank) return;
  const size_t end = std::min(bank->size(), (size_t)(SR * 0.25));
  size_t i = 0;
  while (i < end && std::abs(bank->s[i]) < 0.2 * 32767) i++;
  lag = (i < end ? (double)i / SR : mark) - mark, open_ = true;
}
void init(const Pack &pack) {
  maker = std::thread([&pack] {
    Audio::enter();
    auto first = std::async(std::launch::async, [&pack] { Audio::enter(); return Audio::decode(pack.raw("snd/intro.m4a")); }); // 시작 로고의 음악부터
    prepare(), on = true;
    { auto c = first.get(); std::lock_guard<std::mutex> l(gate); logo = std::move(c), sing(); }
    songs[0] = std::make_unique<Audio::Song>(pack.raw("snd/bgm-home.m4a")), songs[1] = std::make_unique<Audio::Song>(pack.raw("snd/bgm.m4a")), sung = true;
    { const auto map = pack.raw("snd/bank.json"); bankOf(pack.raw("snd/bank.m4a"), Json::parse({(const char *)map.data(), map.size()})); }
    while (!leaving) {
      for (int i = 0; i < 2; i++) if (tune == i || songs[i]->busy()) songs[i]->feed();
      std::unique_lock<std::mutex> l(gate);
      if (!leaving) poke.wait_for(l, std::chrono::milliseconds(200));
    }
  });
  speaker = std::thread([] {
    Audio::play([](float *out, int n) {
      if (ready()) render(out, n); else std::fill(out, out + n * 2, 0.f);
      if (sung) for (int i = 0; i < 2; i++) songs[i]->mix(out, n, tune == i && !hid ? bgm * 0.55f : 0);
    }, [] { return !leaving; });
  });
}
void close() {
  leaving = true, poke.notify_all();
  if (maker.joinable()) maker.join();
  if (speaker.joinable()) speaker.join();
}
/** 시험용: 실을 돌리지 않고 소리를 낼 수 있게 한다 */
void bare(double s) { sfx = s, Synth::volume(s), on = true, last.clear(), turn.clear(); }
} // namespace Sound
