// 직접 잇는 줄을 이 컴퓨터 안에서 시험한다: rtc.exe [시험 이름 ...] (열기 잃음 큰말 닫기 가짜 중계)
#include "../src/peer.hpp"
#include "../src/rtc.hpp"
#include "../src/line.hpp"
#include <random>
#include <windows.h>
#include <cstdio>

static int bad = 0;
static void is(bool ok, const string &what, const string &more = "") { printf("  %s  %s%s%s\n", ok ? "맞음" : "틀림", what.c_str(), more.empty() ? "" : "  ", more.c_str()), fflush(stdout), bad += !ok; }
static double ms() { return (double)GetTickCount64(); }
static bool wait(const function<bool()> &f, double t = 8000) { for (const double a = ms(); ms() - a < t;) { Jobs::drain(); if (f()) return true; Sleep(1); } return false; }

struct End { std::shared_ptr<Net::Rtc> l; bool open = false, closed = false; vector<string> got; string ice; vector<Json> cands; };
struct Two {
  End a, b;
  string twist; // 상대의 지문을 바꿔치기한다
  int hold = 0;
  void join(End &x, End &y) {
    x.l->local = [&](const string &type, const string &sdp) { string s = sdp; if (!twist.empty()) if (const size_t i = s.find("sha-256 "); i != string::npos) s.replace(i + 8, 2, s.substr(i + 8, 2) == "AA" ? "BB" : "AA"); y.l->remote(type, s); };
    x.l->candidate = [&](const Json &c) { x.cands.push_back(c), y.l->add(c); };
    x.l->ice = [&](const string &s) { x.ice = s; }, x.l->opened = [&] { x.open = true; }, x.l->closed = [&] { x.closed = true; }, x.l->data = [&](const string &s) { x.got.push_back(s); };
  }
  Two(const string &t = "") : twist(t) { a.l = Net::rtc("dc_시험"), b.l = Net::rtc(""), join(a, b), join(b, a); }
  bool up(double t = 8000) { return wait([&] { return a.open && b.open; }, t); }
};
/** 두 쪽이 함께 n 마디씩 보내고, 차례대로 빠짐없이 왔는지 본다 */
static void talk(Two &t, int n, size_t size, const string &what, double limit = 12000) {
  const auto word = [&](int i, char w) { string s = cat(w, i, ":"); s.resize(size ? size : 20 + (size_t)(i * 37 % 900), (char)('a' + i % 26)); return s; };
  const size_t x = t.a.got.size(), y = t.b.got.size();
  const double at = ms();
  for (int i = 0; i < n; i++) t.a.l->send(word(i, 'A')), t.b.l->send(word(i, 'B'));
  const bool all = wait([&] { return t.a.got.size() >= x + (size_t)n && t.b.got.size() >= y + (size_t)n; }, limit);
  bool same = all;
  for (int i = 0; i < n && same; i++) same = t.a.got[x + (size_t)i] == word(i, 'B') && t.b.got[y + (size_t)i] == word(i, 'A');
  is(same, what, cat("(", t.a.got.size() - x, "/", t.b.got.size() - y, " / ", n, ", ", ms() - at, "ms)"));
}

int main(int n, char **) {
  SetConsoleOutputCP(CP_UTF8);
  int argc;
  wchar_t **argv = CommandLineToArgvW(GetCommandLineW(), &argc);
  const auto on = [&](const wchar_t *name) { for (int i = 1; i < argc; i++) if (!wcscmp(argv[i], name)) return true; return n < 2; };
  const Net::Helpers real = Net::helpers;
  Net::helpers = {};
  Net::helpers.only = true;
  if (const char *t = getenv("TURN")) Net::helpers = {getenv("STUN") ? getenv("STUN") : t, {t}, "peerjs", "peerjsp", true};
  if (on(L"열기")) {
    puts("— 열기");
    const double at = ms();
    Two t;
    is(t.up(), "이어진다", cat("(", ms() - at, "ms, ", t.a.ice, "/", t.b.ice, ")"));
    if (bad) return 1;
    talk(t, 2000, 0, "2000마디씩 차례대로 온다");
    talk(t, 1, 16290, "가장 긴 말도 온다");
    double sum = 0;
    for (int i = 0; i < 50; i++) { const size_t k = t.b.got.size(); LARGE_INTEGER f, x, y; QueryPerformanceFrequency(&f), QueryPerformanceCounter(&x), t.a.l->send("가"); while (t.b.got.size() == k) Jobs::drain(); QueryPerformanceCounter(&y), sum += (double)(y.QuadPart - x.QuadPart) * 1000 / (double)f.QuadPart; Sleep(5); }
    is(sum / 50 < 2, "한 마디가 가는 데 걸리는 시간", cat("(", fixed(sum / 50, 2), "ms)"));
  }
  if (on(L"잃음")) {
    puts("— 잃음");
    for (const double loss : {0.05, 0.25}) {
      Net::lossy = loss;
      Two t;
      is(t.up(20000), cat(loss * 100, "%를 잃어도 이어진다"));
      talk(t, 300, 0, "그래도 차례대로 온다", 20000);
      Net::lossy = 0;
    }
  }
  if (on(L"큰말")) {
    puts("— 큰말");
    Two t;
    is(t.up(), "이어진다"), talk(t, 120, 16000, "16KB 120마디씩");
  }
  if (on(L"닫기")) {
    puts("— 닫기");
    Two t;
    is(t.up(), "이어진다"), t.a.l->send("안녕히"), t.a.l->close();
    is(wait([&] { return t.b.closed; }, 2000) && t.b.got.size() == 1, "닫으면 상대가 바로 안다. 마지막 말도 간다");
    is(!t.a.closed, "닫은 쪽에는 알리지 않는다");
    Two s;
    is(s.up(), "이어진다"), Net::lossy = 1;
    is(wait([&] { return s.a.ice == "disconnected" && s.b.ice == "disconnected"; }, 9000), "줄이 끊기면 안다", s.a.ice), Net::lossy = 0;
    is(wait([&] { return s.a.ice == "connected" && s.b.ice == "connected"; }, 9000), "줄이 돌아오면 다시 잇는다", s.a.ice), talk(s, 50, 0, "이어서 말한다");
    for (int i = 0; i < 40; i++) { Two q; if (i % 2) wait([&] { return q.a.open; }, 30 * (i % 7)); }
    is(true, "여는 도중에 40번 버려도 멈추지 않는다");
  }
  if (on(L"가짜")) {
    puts("— 가짜");
    Two t("지문");
    is(!t.up(4000) && t.a.ice != "connected", "지문이 다르면 잇지 않는다", cat("(", t.a.ice, "/", t.b.ice, ")"));
  }
  if (on(L"중계")) {
    puts("— 중계"); // 서로 바로 닿는 길을 감추고 (번호를 9 로 바꿔서) 중계 서버의 주소만 알려 준다
    Two t;
    t.a.l->candidate = [&](const Json &c) { t.a.cands.push_back(c); if (c["candidate"].str.find("typ relay") != string::npos) t.b.l->add(c); };
    t.b.l->candidate = [&](const Json &c) { t.b.cands.push_back(c); string s = c["candidate"].str; const size_t i = s.find("127.0.0.1 ") + 10; s.replace(i, s.find(' ', i) - i, "9"); Json j = c; j.set("candidate", s), t.a.l->add(j); };
    is(t.up(), "중계 서버로 이어진다", t.a.ice);
    for (const Json &c : t.a.cands) printf("    %s\n", c["candidate"].str.c_str());
    if (t.a.open) talk(t, 500, 0, "차례대로 온다");
  }
  if (n > 1 && on(L"진짜")) { // 게임이 실제로 쓰는 서버들에서 주소를 얻어 본다. 주소는 적지 않고 종류만 센다
    puts("— 진짜"), Net::helpers = real;
    Two t;
    const auto kinds = [&] { std::map<string, int> k; for (const Json &c : t.a.cands) { const string &s = c["candidate"].str; const size_t i = s.find(" typ ") + 5; k[s.substr(i, s.find(' ', i) - i) + (s.find(':', 20) != string::npos ? "6" : "4")]++; } return k; };
    wait([&] { const auto k = kinds(); return k.contains("srflx4") && k.contains("relay4"); }, 9000);
    string all;
    for (const auto &[k, c] : kinds()) all += cat(k, " ", c, "개 ");
    is(kinds().contains("srflx4"), "밖에서 보이는 주소를 얻는다", all), is(kinds().contains("relay4"), "중계 자리를 얻는다"), is(t.up(), "이어진다");
  }
  if (on(L"망가진")) {
    puts("— 망가진");
    Two t;
    is(t.up(), "이어진다"), Net::twisty = 0.2, talk(t, 300, 0, "20%가 망가져도 차례대로 온다", 20000), Net::twisty = 0;
    // 잠금 안쪽: 상대가 일부러 이상한 말을 보낸다
    std::mt19937 r(7);
    int opened = 0, rounds = 0, heard = 0;
    for (const double until = ms() + 6000; ms() < until; rounds++) {
      Net::Sctp x, y;
      std::deque<std::pair<Net::Sctp *, string>> way;
      const auto to = [&](Net::Sctp &z) { return [&](string s) {
        if (r() % 4 == 0) { for (u32 n = r() % 4 + 1; n--;) { const size_t at = 4 + r() % (s.size() - 4); s[at] = r() % 3 ? (char)r() : (char)(r() % 2 ? 0 : 255); } if (r() % 6 == 0) s.resize(r() % s.size() + 1); if (r() % 9 == 0) s += s.substr(std::min<size_t>(12, s.size()));
          if (s.size() >= 12) { memset(&s[8], 0, 4); const u32 c = Net::crc32c(s); for (int i = 0; i < 4; i++) s[8 + (size_t)i] = (char)(c >> (8 * i)); } }
        if (way.size() < 500) way.push_back({&z, std::move(s)}); }; };
      x.out = to(y), y.out = to(x), y.got = [&](string) { heard++; }, x.got = [&](string) { heard++; }, y.opened = [&] { opened++; };
      x.start("시험", true), y.start("", false);
      double t = Net::nowMs();
      for (int k = 0; k < 400; k++) {
        if (way.empty()) { t += 700, x.tick(t), y.tick(t); if (way.empty() && k > 20) break; }
        if (k % 10 == 5) x.send(string(r() % 3000 + 1, 'x')), y.send(string(r() % 3000 + 1, 'y'));
        for (size_t n = way.size(); n--;) { auto [z, s] = std::move(way.front()); way.pop_front(), z->feed(s); }
      }
    }
    is(opened > rounds / 4 && heard > 1000, "이상한 말을 받아도 멈추지 않는다", cat("(", rounds, "판, 열림 ", opened, ", 들은 말 ", heard, ")"));
  }
  const double at = ms();
  Net::rtcClose();
  is(ms() - at < 1500, "끝낼 때 기다리지 않는다", cat("(", ms() - at, "ms)"));
  puts(bad ? "틀린 것이 있음" : "모두 맞음");
  fflush(stdout);
  return bad ? 1 : 0;
}
