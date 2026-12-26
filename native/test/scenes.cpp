// 웹 게임에서 받아 적은 장면을 C++ 엔진에 똑같이 넣어 그린다: scenes <꾸러미> <장면 폴더> <이름표> 장면,장면 [너비x높이] [속도를 잴 초]
#include "../src/render.hpp"
#include "../src/window.hpp"

static double fake = 0;
static double fakeNow() { return fake += 0.0001; }
static double num(const Json &o, const char *k, double other = 0) { const Json *f = o.find(k); return f && f->kind != Json::Null ? f->n(other) : other; }
static V3 col(const Json &o, const char *k, V3 other) { const Json *f = o.find(k); return f && f->kind == Json::Arr ? f->v3() : other; }

static void put(const Json &f) {
  const Json &c = f["cam"], &w = f["wheel"];
  auto &m = R::cam;
  m.eye = c["eye"].v3(), m.at = c["at"].v3(), m.right = c["right"].v3(), m.up = c["up"].v3(), m.fwd = c["fwd"].v3(), m.fov = num(c, "fov"), m.dist = num(c, "dist"), m.pitch = num(c, "pitch"), m.lift = num(c, "lift"), m.ready = true;
  for (int i = 0; i < 16; i++) m.VP[i] = (float)c["VP"][i].n();
  R::state.fill = num(f, "fill", 0.5), R::state.side = num(f, "side", 1);
  auto &S = Wheel::S;
  S.yaw = num(w, "yaw"), S.now = num(w, "now"), S.slot = (int)num(w, "slot", -1), S.lit = num(w, "lit"), S.live = num(w, "live"), S.flare = num(w, "flare"), S.stud = (int)num(w, "stud", -1), S.seatHole = (int)num(w, "seatHole", -1), S.seatT = num(w, "seatT"), S.seatGlow = col(w, "seatGlow", {1, 1, 1}), S.show = (bool)w["show"], S.lift = num(w, "lift");
  for (int h = 0; h < 7; h++) { const Json &q = w["fly"][h]; S.up[h] = q.kind == Json::Arr; if (S.up[h]) S.fly[h] = {q[0].n(), q[1].n(), q[2].n(), q[3].n()}; }
  for (const Json &e : f["list"].arr) {
    const string &k = e[0].str;
    const Json &a = e[1];
    if (k == "inst") {
      const Json &o = a[1];
      R::inst(a[0].str, {num(o, "x"), num(o, "y"), num(o, "z"), num(o, "s", 1), col(o, "c", {1, 1, 1}), num(o, "seed"), num(o, "yaw"), num(o, "pitch"), num(o, "roll"), num(o, "sq", 1), num(o, "flash"), num(o, "dz"), num(o, "real"), num(o, "ghost"), num(o, "crown"), num(o, "hot"), num(o, "kind"), num(o, "drag")});
    } else if (k == "hero") {
      const Json &o = a[1];
      float b[R::BONES * 12];
      for (int i = 0; i < R::BONES * 12; i++) b[i] = (float)a[2][i].n();
      R::hero(a[0].i(), {num(o, "x"), num(o, "y"), num(o, "z"), num(o, "s", 1), col(o, "c", {1, 1, 1}), num(o, "seed"), num(o, "flash"), num(o, "dz"), num(o, "real"), num(o, "ghost"), num(o, "hot"), num(o, "sq", 1)}, b);
    } else if (k == "quad") R::quad(a[0].i(), a[1].i(), a[2].n(), a[3].n(), a[4].n(), a[5].n(), a[6].n(), a[7].n(), a[8].v3(), a[9].n(), a[10].n(), a[11].n(), a[12].n(), a[13].n(), a[14].n(), a[15].n(), a[16].n());
    else if (k == "light") R::light(a[0].n(), a[1].n(), a[2].n(), a[3].v3(), a[4].n(), a[5].n());
  }
}
static R::Mood mood(const Json &o) {
  R::Mood m;
  m.time = num(o, "time"), m.glow = num(o, "glow", 1), m.night = num(o, "night"), m.altar = num(o, "altar"), m.gray = num(o, "gray"), m.hurt = num(o, "hurt"), m.shift = num(o, "shift"), m.lid = num(o, "lid", 1);
  m.altarCol = col(o, "altarCol", {1, 1, 1}), m.tint = col(o, "tint", {}), m.flame = col(o, "flame", {0.5, 0.2, 1.3});
  for (const Json &s : o["spots"].arr) m.spots.push_back(s.v3());
  return m;
}

int main(int argc, char **argv) try {
  SetConsoleOutputCP(CP_UTF8);
  if (argc < 5) return 1;
  const auto wide = [](const string &s) { return std::wstring(s.begin(), s.end()); };
  int w = 1920, h = 1080;
  if (argc > 5) sscanf(argv[5], "%dx%d", &w, &h);
  const double secs = argc > 6 ? atof(argv[6]) : 0;
  Window::open(L"scenes", w, h, false, nullptr);
  printf("%s\n", (const char *)glGetString(GL_RENDERER));
  Pack pack;
  if (!pack.open(wide(argv[1]))) throw std::runtime_error("꾸러미를 열지 못했습니다.");
  const double t0 = nowMs();
  R::init(pack), glFinish();
  printf("준비 %.0fms, GL 오류 %x\n", nowMs() - t0, glGetError());
  R::size(w, h, 1);
  for (int i = 0; i < 240; i++) Wheel::step(1 / 60.0, {});
  glActiveTexture(GL_TEXTURE0);
  const Tex out = makeTex(R::W, R::H, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE);
  const GLuint fb = makeFbo({out.id});
  auto real = nowMs;
  string list = argv[4];
  for (size_t p = 0; p < list.size();) {
    const size_t e = std::min(list.find(',', p), list.size());
    const string name = list.substr(p, e - p), dir = argv[2];
    p = e + 1;
    const auto raw = readFile(wide(dir + "/" + name + ".json"));
    const Json F = Json::parse({(const char *)raw.data(), raw.size()});
    vector<R::Mood> moods;
    for (const Json &f : F.arr) moods.push_back(mood(f["opt"]));
    fake = real(), nowMs = fakeNow;
    for (int r = 0; r < 2; r++) for (size_t i = 0; i < F.size(); i++) fake += 16.7, put(F[i]), R::frame(moods[i], fb);
    vector<u8> px((size_t)R::W * R::H * 4);
    glBindFramebuffer(GL_FRAMEBUFFER, fb), glReadPixels(0, 0, R::W, R::H, GL_RGBA, GL_UNSIGNED_BYTE, px.data());
    FILE *o = _wfopen(wide(dir + "/" + name + "-" + argv[3] + ".rgba").c_str(), L"wb");
    fwrite(px.data(), 1, px.size(), o), fclose(o);
    nowMs = real;
    double cpu = 0, sum = 0;
    int n = 0;
    if (secs > 0) for (const double s = real(); real() - s < secs * 1000; n++) { const size_t i = n % F.size(); put(F[i]); const double a = real(); R::frame(moods[i], fb), cpu += real() - a, glFinish(), sum += real() - a; }
    printf("%s GL %x", name.c_str(), glGetError());
    if (n) printf(", 한 장 %.2fms (그래픽카드 %.2fms, CPU %.2fms)", sum / n, R::state.gpu, cpu / n);
    printf("\n");
  }
  return 0;
} catch (const std::exception &e) { printf("오류: %s\n", e.what()); return 1; }
