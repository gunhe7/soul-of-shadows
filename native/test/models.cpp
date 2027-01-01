// 유닛 다섯을 게임의 셰이더와 몸짓으로 가까이서 찍는다: models <꾸러미> <그림.ppm> <줄,줄> [타일 너비x높이] [편 0|1] [유닛 번호들]
//   줄: idle back side show run hit skill game stat(ue) a:0.2(몸짓 a 를 시작하고 0.2초 뒤)
// 몸짓 하나를 열두 장면으로 늘어놓기: models <꾸러미> <그림.ppm> <줄,줄> [타일] [편] seq [쏠림 각도]     줄: 유닛 번호 + 몸짓(run a b c q r), 뒤에 + 를 붙이면 달리면서, < 를 붙이면 뒤로 달리면서, ! 를 붙이면 게임의 카메라로
// 맵: models <꾸러미> <그림.ppm> <x:z,x:z[:거리[:높이각]]> [타일] 0 map     게임의 카메라로 그 자리를 내려다본다 (다리, 숲, 모닥불, 등불까지)
// 미니언: models <꾸러미> <그림.ppm> <front,back,side,game,far> [타일] [편] mob     칼, 불, 거신, 상대 칼, 상대 불, 황금
// 몬스터: models <꾸러미> <그림.ppm> <front,side,back,game,run[/몸짓@때]> [타일] 0 beast [번호들 01234]     몸짓의 때는 1 이 맞는 순간
#include "../src/render.hpp"
#include "../src/window.hpp"
#include "../src/motion.hpp"
static double fake = 0;
static double fakeNow() { return fake; }
int main(int argc, char **argv) try {
  SetConsoleOutputCP(CP_UTF8);
  const auto wide = [](const string &s) { return std::wstring(s.begin(), s.end()); };
  int w = 460, h = 560;
  if (argc > 4) sscanf(argv[4], "%dx%d", &w, &h);
  const bool foe = argc > 5 && argv[5][0] == '1';
  const string who = argc > 6 ? argv[6] : "01234";
  Window::open(L"models", w, h, false, nullptr);
  Pack pack;
  if (!pack.open(wide(argv[1]))) throw std::runtime_error("꾸러미");
  D.load(pack.json("data.json"));
  if (const char *art = getenv("ART")) { // 몸짓만 고쳐 가며 볼 때: 꾸러미 대신 native/build/art.json
    FILE *q = fopen(art, "rb");
    string s(1 << 22, 0);
    s.resize(fread(s.data(), 1, s.size(), q)), fclose(q), A.load(Json::parse(s));
  } else A.load(pack.json("art.json"));
  R::init(pack);
  R::size(w, h, 1);
  for (int i = 0; i < 60; i++) Wheel::step(1 / 60.0, {});
  const Tex out = makeTex(R::W, R::H, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE);
  const GLuint fb = makeFbo({out.id});
  vector<string> rows;
  for (string l = argv[3]; !l.empty();) { const size_t e = l.find(','); rows.push_back(l.substr(0, e)), l = e == string::npos ? "" : l.substr(e + 1); }
  const bool seq = who == "seq", mob = who == "mob", map = who == "map", beast = who == "beast";
  const string pick = beast && argc > 7 ? argv[7] : "0123";
  const int C = seq ? 12 : mob ? 6 : map ? 1 : beast ? (int)pick.size() : (int)who.size(), W = R::W * C, H = R::H * (int)rows.size();
  vector<u8> img((size_t)W * H * 3), px((size_t)R::W * R::H * 4);
  fake = nowMs(), nowMs = fakeNow;
  const double X = 0, Z = 24;
  for (size_t r = 0; r < rows.size(); r++) for (int c = 0; c < C; c++) {
    const int k = mob || map || beast ? 0 : (seq ? rows[r][0] : who[c]) - '0';
    const string m = seq ? rows[r].substr(1) : rows[r];
    dice = [] { return 0.37; };
    Motion::Body b = Motion::make(k);
    if (map) {
      double x = 0, z = 0, far_ = 31, tilt = 0.98;
      sscanf(m.c_str(), "%lf:%lf:%lf:%lf", &x, &z, &far_, &tilt);
      R::Mood mood;
      for (int i = 0; i < 4; i++) {
        fake += 16.7;
        R::cam.pitch = tilt, R::cam.fov = 0.52, R::cam.lift = 0, R::look(x, z, far_);
        const auto close = [&](double a, double b, double q = 1) { return std::abs(a - x) < far_ * 0.62 * q && std::abs(b - z) < far_ * 0.5 * q; };
        int n = 0;
        for (size_t j = 0; j < D.bridges.size(); j++) { const Bridge &q = D.bridges[j]; for (int e = 0; e < 2; e++) R::inst(R::mesh(A.neck[j]), {.x = e ? q.x1 : q.x0, .z = e ? q.z1 : q.z0, .c = {0.45, 0.3, 1.2}, .seed = std::fmod(j * 0.173 + e * 0.41, 1), .yaw = e ? atan2(-q.dx, -q.dz) : atan2(q.dx, q.dz), .kind = 2}); }
        for (const Wood &o : A.woods) if (const Art::Kit &e = A.kit[o.k]; R::near(o.x, o.y + e.y * o.s, o.z, e.r * o.s)) n++, R::inst(R::mesh(e.name), {.x = o.x, .y = o.y, .z = o.z, .s = o.s, .c = o.c, .seed = o.seed, .yaw = o.yaw, .kind = 2});
        const V3 amber = {1.5, 0.85, 0.35}, violet = {0.55, 0.2, 1.4};
        for (const Flame &q : A.flames) { const V3 c = q.p < -1 ? amber : q.p < 0 ? violet : q.p ? V3{1.5, 0.35, 0.16} : V3{0.25, 0.5, 1.6}; R::light(q.x * 0.97, q.y + 0.8, q.z * 0.97, c, q.k, q.r); if (close(q.x, q.z, 1.2)) R::quad(1, 6, q.x, q.y + q.s * 0.75, q.z, 0, q.s * 0.6, q.s, c, 1, 0, 0.37), R::quad(1, 0, q.x, q.y + 0.5, q.z, 0, q.s * 2.1, q.s * 2.1, c, 0.14); }
        for (const LampAt &l : A.lamps) if (close(l.x, l.z)) R::quad(1, 0, l.x, l.y, l.z, 0, 0.8 * l.s, 0.8 * l.s, l.warm ? amber : violet, 0.34 * std::sqrt(l.s));
        mood.time = 1 + i / 60.0, R::frame(mood, fb);
        if (i == 3) printf("@ %s 숲 %d\n", m.c_str(), n);
      }
    } else if (beast) { // 균열의 몬스터: 놀이판의 빛깔과 몸짓 그대로
      const int kind = pick[c] - '0';
      const size_t sl = m.find('/'), on = m.find('@');
      const string view_ = m.substr(0, sl), act = sl == string::npos ? "" : m.substr(sl + 1, on - sl - 1);
      const double T = on == string::npos ? 1 : atof(m.c_str() + on + 1), yaw = view_ == "back" ? PI + 0.5 : view_ == "side" || view_ == "run" ? -PI / 2 + 0.3 : view_ == "game" ? 0.6 : view_ == "far" ? -0.6 : -0.45, sp = view_ == "run" ? 3 : 0;
      const double size[5] = {2.35, 2.2, 2, 2.1, 2.05}, S = size[kind], wide = kind == 1 ? 1.25 : kind == 4 ? 1.3 : 1;
      const bool top = view_ == "game" || view_ == "far";
      Beasts::Body q = Beasts::make(kind);
      q.t0 = 1;
      R::Mood mood;
      const int n = 90 + (int)(T * 60);
      for (int i = 0; i < n; i++) {
        if (i == 90 && !act.empty()) Beasts::begin(q, act, 1);
        fake += 16.7, Beasts::step(q, {.dt = 1 / 60.0, .time = 1 + i / 60.0, .yaw = kind == 4 ? 0 : yaw, .vx = sin(yaw) * sp, .vz = cos(yaw) * sp, .s = S});
        if (i < n - 3) continue;
        R::cam.pitch = top ? 0.98 : 0.20, R::cam.fov = 0.30, R::cam.lift = top ? 0.8 : 1.02 * S, R::look(X, Z, view_ == "far" ? 31 : (top ? 8.6 : 9.2) * S * wide);
        R::hero(q.k, {.x = X, .z = Z, .s = S, .c = {0.6, -1, 1}, .seed = 0.3}, q.out.data()), mood.time = 1 + i / 60.0, R::frame(mood, fb);
      }
    } else if (mob) { // 놀이판의 미니언과 같은 부름
      const int type = c == 2 ? 2 : c == 1 || c == 4 ? 1 : 0;
      const bool red = c == 3 || c == 4, rich = c == 5, top = m == "game" || m == "far";
      const double s = type == 2 ? 0.92 : 0.57, yaw = m == "back" ? PI : m == "side" ? -PI / 2 + 0.35 : m == "front" ? 0 : 0.5, sd = 0.31 + c * 0.13 + (red ? 8 : 0), gold = rich ? 2 : 0, bob = -0.1 * s;
      const V3 col = rich ? V3{1, 0.62, 0.1} : red ? V3{1.0, 0.1, 0.08} : V3{0.16, 0.36, 1.0};
      R::Mood mood;
      for (int i = 0; i < 3; i++) {
        fake += 16.7;
        R::cam.pitch = top ? 0.98 : 0.16, R::cam.fov = 0.30, R::cam.lift = top ? 0.3 : 0.62 * s + 0.1, R::look(X, Z, m == "far" ? 24 : top ? 9 : 5.2 * s + 1.6);
        R::inst(R::mesh("minion"), {.x = X, .y = bob, .z = Z, .s = s, .c = col, .seed = sd, .yaw = yaw, .real = gold, .crown = rich ? 1. : 0., .kind = 0.25});
        const double wx = X + sin(yaw + 0.95) * 0.44 * s, wz = Z + cos(yaw + 0.95) * 0.44 * s;
        if (type == 1) R::inst(R::mesh("staff"), {.x = wx, .y = bob + 0.62 * s, .z = wz, .s = 0.62, .c = col, .seed = sd, .yaw = yaw, .pitch = -1.25, .real = gold, .kind = 4});
        else R::inst(R::mesh(type == 2 ? "sword" : "dagger"), {.x = wx, .y = bob + 0.62 * s, .z = wz, .s = type == 2 ? 0.92 : 0.8, .c = col, .seed = sd, .yaw = yaw + 0.2, .pitch = -0.7, .real = gold, .kind = 4});
        mood.time = 1 + i / 60.0, R::frame(mood, fb);
      }
    } else if (seq) { // 시간을 따라 열두 장면
      const bool run = m.substr(0, 3) == "run", walk = run || m.find('+') != string::npos, back = m.find('<') != string::npos, top = m.find('!') != string::npos;
      const double yaw = argc > 7 ? atof(argv[7]) : -PI / 2 + 0.35, hit = D.kinds[k].hit, sp = walk || back ? D.kinds[k].speed : 0, S = 0.86 * D.kinds[k].size, dir = back ? yaw + PI : yaw;
      const Frames &K = A.hero[k].act[run ? 0 : m[0] - 'a'];
      const double T = run ? A.hero[k].run.cyc * c / 12 : hit * K.back().first * 1.1 * c / 11;
      R::Mood mood;
      const auto go = [&](double t, double dt, bool draw) {
        fake += dt * 1000, Motion::step(b, {.dt = dt, .time = t, .yaw = yaw, .x = X, .z = Z, .vx = sin(dir) * sp, .vz = cos(dir) * sp, .s = S, .bare = k == 3 && !run && (t - 1 > hit)});
        if (!draw) return;
        R::cam.pitch = top ? 0.98 : 0.16, R::cam.fov = 0.30, R::cam.lift = top ? 0.8 : 0.9, R::look(X, Z, top ? 9 : 7.6);
        R::hero(k, {.x = X, .z = Z, .s = S, .c = foe ? V3{1.0, 0.1, 0.08} : V3{0.16, 0.36, 1.0}, .seed = 0.3 + (foe ? 8 : 0), .hot = 0}, b.out.data()), mood.time = t, R::frame(mood, fb);
      };
      for (int i = 0; i < 90; i++) go(i / 90.0, 1 / 90.0, false);
      if (run) b.ph = 0;
      else Motion::begin(b, m[0], hit);
      const int n = std::max(1, (int)std::ceil(T * 120));
      for (int i = 1; i <= n; i++) go(1 + T * i / n, T / n, i > n - 2);
    } else {
    const bool act = m.size() > 2 && m[1] == ':'; // a:0.2 = 몸짓 a 를 시작하고 0.2초 뒤
    const double yaw = m == "back" ? PI : act || m == "side" || m == "run" || m == "hit" || m == "skill" ? -PI / 2 + 0.35 : m == "game" ? 0.7 : m == "show" ? -0.25 : 0.0;
    const double sp = m == "run" ? 4.2 : 0, T = act ? atof(m.c_str() + 2) : m == "hit" || m == "skill" ? 0.27 : 1.3;
    if (act || m == "hit" || m == "skill") { for (int i = 0; i < 30; i++) Motion::step(b, {.dt = 1 / 60.0, .time = i / 60.0, .yaw = yaw, .x = X, .z = Z}); Motion::begin(b, act ? m[0] : m == "hit" ? 'a' : 'q', 0.25); }
    const int n = (int)(T * 60);
    R::Mood mood;
    for (int i = 0; i < n; i++) {
      fake += 16.7;
      Motion::step(b, {.dt = 1 / 60.0, .time = 1 + i / 60.0, .yaw = yaw, .x = X, .z = Z, .vx = sin(yaw) * sp, .vz = cos(yaw) * sp, .show = m == "show" ? 1. : 0.});
      if (i < n - 3) continue;
      const bool far_ = m == "game";
      R::cam.pitch = far_ ? 0.98 : 0.16, R::cam.fov = far_ ? 0.30 : 0.30, R::cam.lift = far_ ? 0.8 : 1.0;
      R::look(X, Z, far_ ? 12 : 8.6);
      R::hero(k, {.x = X, .z = Z, .s = 1, .c = foe ? V3{1.0, 0.1, 0.08} : V3{0.16, 0.36, 1.0}, .seed = 0.3 + (foe ? 8 : 0), .hot = m == "stat" ? -1. : m == "hit" || m == "skill" ? 0.2 : 0.}, b.out.data());
      mood.time = 1 + i / 60.0;
      R::frame(mood, fb);
    }
    }
    glBindFramebuffer(GL_FRAMEBUFFER, fb), glReadPixels(0, 0, R::W, R::H, GL_RGBA, GL_UNSIGNED_BYTE, px.data());
    for (int y = 0; y < R::H; y++) for (int x = 0; x < R::W; x++) for (int q = 0; q < 3; q++) img[(((r + 1) * R::H - 1 - y) * W + c * R::W + x) * 3 + q] = px[((size_t)y * R::W + x) * 4 + q];
  }
  FILE *o = _wfopen(wide(argv[2]).c_str(), L"wb");
  fprintf(o, "P6\n%d %d\n255\n", W, H), fwrite(img.data(), 1, img.size(), o), fclose(o);
  printf("@ %dx%d GL %x\n", W, H, glGetError());
  return 0;
} catch (const std::exception &e) { printf("오류: %s\n", e.what()); return 1; }
