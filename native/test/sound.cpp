// 소리를 스피커 대신 표준 출력에 담는다(16비트 좌우): sound.exe <game.pak> <차례를 적은 파일> [로고의 음악을 받을 파일]. 크롬의 소리와는 test/sound.mjs 가 견준다
#include "../src/audio.hpp"
#include "../src/data.hpp"
#include "../src/sound.hpp"
#include <atomic>
#include <chrono>
#include <fcntl.h>
#include <io.h>

static u32 seed = 1;
static double dice32() { // 크롬 쪽과 같은 주사위
  seed += 0x6D2B79F5u;
  u32 t = seed;
  t = (t ^ (t >> 15)) * (t | 1u), t ^= t + (t ^ (t >> 7)) * (t | 61u);
  return (double)(t ^ (t >> 14)) / 4294967296.0;
}
static double now = 0;
static vector<string> words(const string &s) { vector<string> v; string w; for (char c : s + " ") { if (c == ' ' || c == '\r') { if (!w.empty()) v.push_back(w); w.clear(); } else w += c; } return v; }
static void call(const vector<string> &w) {
  const string &f = w[0];
  const auto n = [&](size_t i) { return i < w.size() ? std::stod(w[i]) : 0.0; };
  const auto s = [&](size_t i) { return w[i].c_str(); };
  using namespace Sound;
#define PANNED(X) X(daze) X(flash) X(heal) X(recall) X(die) X(rise) X(thud) X(puff) X(crack) X(tower) X(burst) X(warp)
#define PLAIN(X) X(level) X(learn) X(rally) X(aimed) X(coreCrack) X(warn) X(shift) X(omen) X(count) X(fight) X(open) X(no) X(select) X(tick) X(click) X(pouch) X(cutin) X(card) X(place) X(meet) X(summon) X(ask)
#define X(k) if (f == #k) return k(n(1), n(2));
  PANNED(X)
#undef X
#define X(k) if (f == #k) return k();
  PLAIN(X)
#undef X
  if (f == "slash") return slash((int)n(1), (int)n(2), n(3), n(4), n(5) != 0);
  if (f == "hit") return hit(n(1) != 0, n(2), n(3), n(4) != 0);
  if (f == "block") return block(n(1));
  if (f == "skill") return skill(w[1], s(2), n(3), n(4));
  if (f == "charge") return charge(n(1), n(2), n(3));
  if (f == "pop") return pop(n(1), n(2), n(3) != 0);
  if (f == "orb") return orb(s(1), n(2), n(3));
  if (f == "towerFall") return towerFall(n(1), n(2), n(3) != 0, n(4) != 0);
  if (f == "soul") return soul(w[1]);
  if (f == "spin") return spin(n(1));
  if (f == "notch") return notch(n(1), n(2));
  if (f == "fate") return fate(w[1]);
  if (f == "seat") return seat((int)n(1));
  if (f == "rite") return rite(s(1));
  if (f == "breach") return breach(n(1));
  if (f == "beast") return beast(w[1], (int)n(2), n(3), n(4));
  if (f == "boon") return boon(n(1) != 0);
  if (f == "take") return take(n(1) != 0);
  if (f == "gold") return gold(n(1) != 0);
  if (f == "wave") return wave(n(1) != 0, n(2) != 0);
  if (f == "over") return over(n(1) != 0);
  if (f == "draw") return draw((int)n(1));
  if (f == "equip") return equip(n(1) != 0);
  if (f == "merge") return merge((int)n(1));
  if (f == "scoop") return scoop((int)n(1));
  if (f == "lock") return lock(n(1) != 0, n(2) != 0);
  fprintf(stderr, "모르는 소리: %s\n", f.c_str());
}
static double since(std::chrono::steady_clock::time_point t) { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t).count(); }
int main(int argc, char **argv) {
  const auto wide = [](const char *s) { return std::wstring(s, s + strlen(s)); };
  if (argc == 2 && !strcmp(argv[1], "speaker")) { // 스피커로 나가는 길이 열리는지 본다. 빈 소리만 보낸다
    static std::atomic<int> sent{0};
    const auto t = std::chrono::steady_clock::now();
    Audio::play([](float *d, int n) { std::fill(d, d + n * 2, 0.f), sent += n; }, [&] { return since(t) < 1500; });
    printf("%.0fms 동안 %.0fms 어치를 보냄, 늦음 %.0fms\n", since(t), sent / 48.0, Audio::delay() * 1000);
    return 0;
  }
  Pack pack;
  if (argc < 3 || !pack.open(wide(argv[1]))) return 1;
  D.load(pack.json("data.json"));
  Synth::luck = dice32, Sound::ticks = [] { return now; };
  Audio::enter();
  const auto text = readFile(wide(argv[2]));
  _setmode(_fileno(stdout), _O_BINARY);
  auto t = std::chrono::steady_clock::now();
  if (argc > 3) { // 묶음과 로고의 음악
    Sound::bankOf(pack.get("snd/bank.m4a"), pack.json("snd/bank.json"));
    fprintf(stderr, "묶음 푸는 데 %.0fms\n", since(t)), t = std::chrono::steady_clock::now();
    const auto c = Audio::decode(pack.get("snd/intro.m4a"));
    fprintf(stderr, "로고의 음악 %.0fms, %.3f초\n", since(t), c ? (double)c->size() / Synth::SR : 0);
    if (FILE *f = c ? fopen(argv[3], "wb") : nullptr) fwrite(c->d[0].data(), 4, c->size(), f), fclose(f);
  }
  constexpr int SLOT = 5 * Synth::SR / Synth::BLOCK * Synth::BLOCK;
  vector<float> buf(SLOT * 2);
  vector<int16_t> small(SLOT * 2);
  double most = 0, total = 0, secs = 0;
  string line;
  for (u8 c : text) {
    if (c != '\n') { line += (char)c; continue; }
    const auto w = words(line);
    line.clear();
    if (w.empty()) continue;
    if (w[0] == "clear") { t = std::chrono::steady_clock::now(), Synth::clear(), Sound::bare(0.8), seed = 1, Synth::prepare(); most = std::max(most, since(t)); continue; }
    seed = (u32)std::stoul(w[0]), now += 6000;
    call({w.begin() + 1, w.end()});
    t = std::chrono::steady_clock::now(), Synth::render(buf.data(), SLOT), total += since(t), secs += 5;
    for (size_t i = 0; i < buf.size(); i++) small[i] = (int16_t)std::lround(std::clamp(buf[i], -1.f, 1.f) * 32767);
    fwrite(small.data(), 2, small.size(), stdout);
  }
  fprintf(stderr, "악기 준비 %.0fms, 섞기 1초에 %.2fms\n", most, total / secs);
}
