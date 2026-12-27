#include "witness.hpp"
#include "web.hpp"
#include <chrono>
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#undef near
#undef far

namespace Witness {
static double nowMs() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
constexpr int SAMPLE = 3;              // 모습은 셋에 하나만 견준다. 소식은 모두 견준다
constexpr size_t MOST = 48 << 20;      // 기록이 이보다 길 수는 없다
constexpr double LATE = 10000, AFTER_CUT = 60000; // 끝나기 이만큼 전에 보낸 조작은 방장이 받았어야 한다. 끊겼다 이어진 뒤라면 봐준다

static string hex(const u8 *p, size_t n) { string o; for (size_t i = 0; i < n; i++) o += "0123456789abcdef"[p[i] >> 4], o += "0123456789abcdef"[p[i] & 15]; return o; }
static u8 nib(char c) { return (u8)(c <= '9' ? c - '0' : c - 'a' + 10); }
string secret() { u8 b[32]; Web::luck(b, sizeof b); return hex(b, sizeof b); }
bool sound(const string &s) { return s.size() == 64 && std::all_of(s.begin(), s.end(), [](char c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'); }); }
string sealOf(const string &key) { return Web::sha256("soul-seal:" + key); }
static uint64_t head(const string &h, size_t at = 0) { uint64_t v = 0; for (size_t i = 0; i < 16; i++) v = v << 4 | nib(h[at + i]); return v; }
static uint64_t mark(const string &s) { return head(Web::sha256(s)); }
static uint64_t markAct(const char *what, const Json &a) { return mark(what + a.dump()); }

/** 열쇠와 소금에서 나온 주사위 (xoshiro256**) */
static function<double()> dice(const string &key, const string &salt) {
  const string h = Web::sha256("soul-dice:" + key + ":" + salt);
  std::array<uint64_t, 4> s{head(h), head(h, 16), head(h, 32), head(h, 48)};
  if (!(s[0] | s[1] | s[2] | s[3])) s[0] = 1;
  return [s]() mutable {
    const auto rol = [](uint64_t x, int k) { return x << k | x >> (64 - k); };
    const uint64_t r = rol(s[1] * 5, 7) * 9, t = s[1] << 17;
    s[2] ^= s[0], s[3] ^= s[1], s[1] ^= s[2], s[0] ^= s[3], s[2] ^= t, s[3] = rol(s[3], 45);
    return (double)(r >> 11) * 0x1p-53;
  };
}
/** 잠그고 푼다: 열쇠에서 나온 바이트와 섞는다. at = 기록의 처음부터 센 자리 */
static void veil(string &s, const string &key, size_t at) {
  string h;
  for (size_t i = 0, was = (size_t)-1; i < s.size(); i++) {
    const size_t q = at + i, block = q / 32;
    if (block != was) h = Web::sha256("soul-lock:" + key + ":" + std::to_string(block)), was = block;
    s[i] = (char)((u8)s[i] ^ (u8)(nib(h[q % 32 * 2]) << 4 | nib(h[q % 32 * 2 + 1])));
  }
}
static const char *B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
static string pack(const string &s) {
  string o;
  for (size_t i = 0; i < s.size(); i += 3) {
    u32 v = 0;
    for (size_t k = 0; k < 3; k++) v = v << 8 | (i + k < s.size() ? (u8)s[i + k] : 0);
    for (size_t k = 0; k < 4; k++) o += i + k <= s.size() ? B64[v >> (18 - 6 * k) & 63] : '=';
  }
  return o;
}
static string unpack(const string &s) {
  static const auto back = [] { std::array<int, 256> t; t.fill(-1); for (int i = 0; i < 64; i++) t[(u8)B64[i]] = i; return t; }();
  string o;
  u32 v = 0;
  int bits = 0;
  for (const char c : s) { const int k = back[(u8)c]; if (k < 0) continue; v = v << 6 | (u32)k, bits += 6; if (bits >= 8) bits -= 8, o += (char)(v >> bits & 255); }
  return o;
}
static void put(string &s, uint64_t v) { for (; v > 127; v >>= 7) s += (char)(v | 128); s += (char)v; }

void advance(Sim &s, double dt) { const int n = std::max(1, (int)std::ceil(dt / 0.02)); for (int i = 0; i < n; i++) s.step(dt / n); }

string stamp(const Sim &s) {
  uint64_t h = 1469598103934665603ull;
  const auto in = [&](double v) { uint64_t b; v += 0.0, std::memcpy(&b, &v, 8), h = (h ^ b) * 1099511628211ull, h ^= h >> 29; };
  const auto body = [&](const Ent &e) { for (const double v : {e.x, e.z, e.yaw, e.hp, e.max, e.shield, e.vx, e.vz, e.stun, e.root, e.slow}) in(v); };
  for (const Ent &e : s.units) { body(e); for (const double v : {e.xp, (double)e.lv, e.cds[0], e.cds[1], e.ammo, e.wait, e.down, e.inv, (double)e.sk[0], (double)e.sk[1]}) in(v); for (const OrbIn &o : e.o) in(o.t * 16 + o.l); }
  for (const Ent &e : s.towers) body(e);
  for (const Ent *e : s.minions) body(*e);
  for (const Ent *e : s.beasts) body(*e);
  for (const auto &e : s.shots) in(e->x), in(e->z), in(e->dmg);
  for (const Side &e : s.side) { for (const double v : {e.gold, (double)e.sel, e.soulT, e.fly, e.rally, (double)e.drawn, e.spell[0], e.spell[1], e.spell[2], e.boons[0], e.boons[1], e.boons[2], e.boons[3]}) in(v); for (const OrbIn &o : e.bag) in(o.t * 16 + o.l); }
  for (const Post &e : s.posts) in(e.own), in(e.k);
  return hex((const u8 *)&h, 8);
}

// ------------------------------------------------ 방장
// 기록: 맨 앞에 이름들, 그다음 걸음마다 [흐른 시간(백만분의 1초) * 2 + 조작이 있었는지] [조작의 글 길이와 글]
Tape::Tape(const Oath &o, const Json &n) : key(o.key), salt(o.salt), names(Json::parse(n.dump())) { const string s = names.dump(); put(plain, s.size()), plain += s; }
std::unique_ptr<Sim> Tape::sim() { return std::make_unique<Sim>(names, dice(key, salt)); }
Json Tape::act(int p, const char *what, int q, Json a) {
  a = Json::parse(a.dump()); // 되짚을 때 읽을 것과 끝자리까지 같게
  if (!shut) ops.arr.push_back(Json::array({p, what, q, a}));
  return a;
}
double Tape::beat(double dt) {
  if (shut) return dt;
  const auto us = (uint64_t)std::clamp(std::llround(dt * 1e6), 1LL, 1000000LL);
  put(plain, us * 2 + (ops.arr.empty() ? 0 : 1));
  if (!ops.arr.empty()) { const string s = ops.dump(); put(plain, s.size()), plain += s, ops.arr.clear(); }
  since += dt;
  return (double)us / 1e6;
}
string Tape::lock() { string s = plain.substr(done); veil(s, key, done), done = plain.size(), since = 0; return pack(s); }
string Tape::page(const Sim &s) {
  if (shut || since < 1) return "";
  ops.arr.push_back(Json::array({2, "s", -1, stamp(s)})); // 다음 걸음의 맨 앞에 적힌다
  return lock();
}
Json Tape::open(const Sim &s) {
  Json j = Json::object();
  j.set("key", key), j.set("d", lock()), j.set("s", stamp(s)), shut = true, plain.clear(), plain.shrink_to_fit();
  return j;
}

// ------------------------------------------------ 참가자
void Keeper::sent(const char *what, const Json &a) { if (!over) mine.push_back({markAct(what, a), nowMs()}); }
void Keeper::saw(int n, const Json &v) { if (!over && n % SAMPLE == 0 && (views.empty() || n > views.back().first)) views.emplace_back(n, mark(v.dump())); }
void Keeper::heard(const Json &e) { if (!over) news.push_back(mark(e.dump())); }
void Keeper::page(const string &d) { if (!over && log.size() < MOST) log += unpack(d); }
void Keeper::open(const Json &o) { if (!over) page(o["d"].str), key = o["key"].str, last = o["s"].str, over = nowMs(); }
void Keeper::lost() { cut = nowMs(); }

string Keeper::check() const {
  if (!over) return "방장이 기록을 건네지 않음";
  if (!sound(key) || sealOf(key) != seal) return "봉인과 열쇠가 다름";
  string s = log;
  veil(s, key, 0);
  size_t at = 0;
  bool broken = false;
  const auto num = [&] { uint64_t v = 0; for (int k = 0; k < 63; k += 7) { if (at >= s.size()) break; const u8 c = (u8)s[at++]; v |= (uint64_t)(c & 127) << k; if (c < 128) return v; } broken = true; return (uint64_t)0; };
  const auto text = [&] { const uint64_t n = num(); if (broken || n > s.size() - at) { broken = true; return Json(); } const Json j = Json::parse(std::string_view(s).substr(at, (size_t)n)); at += (size_t)n; return j; };
  const Json names = text();
  if (broken || names.arr.size() != 2) return "기록을 읽을 수 없음";
  Sim sim(names, dice(key, salt));
  Pulse pulse;
  size_t nv = 0, ne = 0, next = 0, steps = 0;
  int shown = 0;
  double sum = 0;
  const auto when = [&] { char b[40]; snprintf(b, sizeof b, " (%.1f초)", sim.time); return string(b); };
  while (sim.phase != "over") {
    if (at >= s.size()) return "승패가 나기 전에 기록이 끝남" + when();
    const uint64_t v = num();
    const double dt = (double)(v >> 1) / 1e6;
    if (broken || !(dt > 0) || dt > 1) return "기록을 읽을 수 없음" + when();
    if ((sum += dt) < 0.0008 * (double)(++steps) && steps > 20000) return "걸음이 지나치게 잘음";
    if (v & 1) for (const Json &o : text().arr) {
      const int p = o[0].i();
      const string &what = o[1].str;
      const Json &a = o[3];
      if (p == 2) { if (a.str != stamp(sim)) return "속사정이 규칙과 다름" + when(); continue; }
      if (p) { // 내가 보낸 조작은 빠짐없이, 보낸 차례대로 들어 있어야 한다
        if (o[2].i(-1) != (int)next || next >= mine.size() || mine[next].mark != markAct(what.c_str(), a)) return "내 조작이 다름" + when();
        next++;
      }
      if (what == "c") sim.control(p ? 1 : 0, a.arr); else if (what == "a") sim.arrange(p ? 1 : 0, a);
    }
    if (broken) return "기록을 읽을 수 없음" + when();
    advance(sim, dt);
    auto list = sim.drain();
    if (!list[1].empty()) {
      const string e = Json::array(std::move(list[1])).dump();
      if (ne >= news.size() || news[ne] != mark(e)) return "받은 소식이 규칙과 다름" + when();
      ne++;
    }
    if (pulse(dt)) {
      while (nv < views.size() && views[nv].first < shown) nv++;
      if (nv < views.size() && views[nv].first == shown) { if (views[nv].second != mark(sim.view(1).dump())) return "받은 모습이 규칙과 다름" + when(); nv++; }
      shown++;
    }
  }
  if (last != stamp(sim)) return "끝난 때의 속사정이 규칙과 다름";
  if (ne != news.size()) return "규칙에 없는 소식을 받음";
  if (next < mine.size() && mine[next].at < over - LATE && cut < over - AFTER_CUT) return "내 조작을 셈에 넣지 않음";
  return "";
}
Later<string> Keeper::judge() const {
  const Later<string> out;
  std::thread([me = *this, out] {
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL); // 마지막 장면이 끊기지 않게
    string why;
    try { why = me.check(); } catch (const std::exception &e) { why = e.what(); }
    Jobs::fromAfar([out, why] { out.ok(why); });
  }).detach();
  return out;
}
} // namespace Witness
