// 가운데 섬의 공용 원판 (js/wheelart.js). 모양은 꾸러미에 구워 둔 것을 쓴다.
// 원판의 좌표: 반지름 = 1, x 오른쪽 / y 위 / z 보는 사람 쪽. 12시는 -z. 칸 h 의 각도는 12시에서 시계 방향으로 h * 360/7 도.
#include "render.hpp"

namespace Wheel {
State S;
namespace {
constexpr double RING_R = 0.232, ORB_R = 0.207;
double K = 4.6, Y = -1.42;
int COLS = 4, ROWS = 2;
struct Shape { GLuint vao = 0; GLsizei n = 0; } turn, base, claw;
GLuint clawBuf = 0, empty = 0, tile = 0, tag = 0, orb = 0;
struct Claw { double ext = 0.3, open = 0.3, twist = 0; } claws[HOLES];
float clawData[HOLES * 6 * 8];
V3 tints[HOLES];

double ease(double t) { t = clampd(t); return t * t * (3 - 2 * t); }
double span(double a, double b) { return clampd((S.seatT - a) / (b - a)); }
V3 slotAt(int h) { return {std::sin(h * STEP) * SLOT_R, 0, -std::cos(h * STEP) * SLOT_R}; }
V3 hole(int h) { const double a = h * STEP + S.yaw; return {std::sin(a) * SLOT_R, 0, -std::cos(a) * SLOT_R}; }
/** 구슬이 자리에 잠길 때 원판이 눌리는 정도 */
double dip() {
  if (S.seatHole < 0) return 0;
  const double t = S.seatT, a = t > 0.5 ? std::exp(-(t - 0.5) / 0.105) * std::cos((t - 0.5) / 0.017) : 0, b = t > 0.7 ? std::exp(-(t - 0.7) / 0.12) * std::cos((t - 0.7) / 0.013) : 0;
  return 0.02 * a + 0.009 * b;
}
Shape upload(const Pack &pack, const string &name, bool inst = false) {
  const auto v = pack.get("wheel/" + name + ".v"), i = pack.get("wheel/" + name + ".i");
  Shape s;
  GLuint b[2];
  glGenVertexArrays(1, &s.vao), glBindVertexArray(s.vao), glGenBuffers(2, b);
  glBindBuffer(GL_ARRAY_BUFFER, b[0]), glBufferData(GL_ARRAY_BUFFER, v.size(), v.data(), GL_STATIC_DRAW);
  const int at[4][3] = {{0, 3, 0}, {1, 3, 12}, {2, 2, 24}, {3, 3, 32}};
  for (const auto &[l, n, o] : at) glEnableVertexAttribArray(l), glVertexAttribPointer(l, n, GL_FLOAT, GL_FALSE, 44, (void *)(size_t)o);
  glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, b[1]), glBufferData(GL_ELEMENT_ARRAY_BUFFER, i.size(), i.data(), GL_STATIC_DRAW);
  if (inst) {
    glGenBuffers(1, &clawBuf), glBindBuffer(GL_ARRAY_BUFFER, clawBuf), glBufferData(GL_ARRAY_BUFFER, sizeof clawData, nullptr, GL_DYNAMIC_DRAW);
    for (int k = 0; k < 2; k++) glEnableVertexAttribArray(4 + k), glVertexAttribPointer(4 + k, 4, GL_FLOAT, GL_FALSE, 32, (void *)(size_t)(k * 16)), glVertexAttribDivisor(4 + k, 1);
  }
  s.n = (GLsizei)(i.size() / 4);
  return s;
}
GLuint picture(const Pack &pack, const Json &meta, const string &name) {
  const Json &d = meta["pictures"][name];
  const auto px = pack.get("pic/" + name);
  glActiveTexture(GL_TEXTURE0);
  const Tex t = makeTex(d[0].i(), d[1].i(), GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR_MIPMAP_LINEAR, GL_CLAMP_TO_EDGE, GL_LINEAR, px.data());
  glGenerateMipmap(GL_TEXTURE_2D), glTexParameterf(GL_TEXTURE_2D, ANISOTROPY, 8);
  return t.id;
}

struct View { M4 VP, view; V3 eye, fwd; };
View camera() {
  const auto &c = R::cam;
  const double y = Y + S.lift;
  const V3 d = (c.eye - V3{0, y, 0}) * (1 / K);
  // 자바스크립트는 float 로 담기 전의 값으로 곱한다
  View o;
  for (int col = 0; col < 4; col++)
    for (int i = 0; i < 4; i++) o.VP[col * 4 + i] = (float)(col < 3 ? (double)c.VP[col * 4 + i] * K : (double)c.VP[4 + i] * y + (double)c.VP[12 + i]);
  const double w[16] = {c.right.x, c.up.x, -c.fwd.x, 0, c.right.y, c.up.y, -c.fwd.y, 0, c.right.z, c.up.z, -c.fwd.z, 0, 0, 0, 0, 1};
  for (int i = 0; i < 16; i++) o.view[i] = (float)w[i];
  o.eye = {dot(c.right, d), dot(c.up, d), -dot(c.fwd, d)}, o.fwd = c.fwd;
  return o;
}
M4 identity() { M4 m; m[0] = m[5] = m[10] = m[15] = 1; return m; }
void common(const Program &p, const View &cam, const M4 &T, double k) {
  const double ph = std::fmod(S.now, 7.5) / 2.1;
  p.use();
  p.m4("uVP", cam.VP), p.m4("uView", cam.view), p.m4("uTurn", T), p.f3("uEye", cam.eye), p.f3("uKey", {-1.25, 1.55, 1.85}), p.f4("uD", 0, 0, 0, 0.16);
  p.f1("uTime", S.now), p.f1("uAlpha", 1), p.f1("uLit", S.lit), p.f1("uLin", 1), p.f1("uDim", k), p.f1("uGray", 0);
  p.f1("uSweep", ph > 1 ? 9 : -1.3 + 2.6 * ph), p.f1("uStud", S.stud), p.f4("uHeap", 0, 0, 0, 0);
  p.i1("uTex", 4), p.i1("uTag", 5), p.i1("uTile", 6);
}
void effects(const Program &p, double drop) {
  float Hv[28], C[28], zero[28]{};
  for (int h = 0; h < HOLES; h++) {
    const V3 c = hole(h), t = S.up[h] ? tints[0] : tints[h];
    const float a[4] = {(float)c.x, (float)c.z, S.up[h] ? 0.f : 1.f, (float)(ORB_Y - drop)}, b[4] = {(float)t.x, (float)t.y, (float)t.z, h == S.slot ? (float)S.live : 0.f};
    std::memcpy(Hv + h * 4, a, 16), std::memcpy(C + h * 4, b, 16);
  }
  glUniform4fv(p.at("uHole"), HOLES, Hv), glUniform4fv(p.at("uHi"), HOLES, zero), glUniform4fv(p.at("uCol"), HOLES, C);
  double a = 0, run0 = 0, run1 = -1, e = 0, amp = 0;
  if (S.seatHole >= 0) {
    a = S.seatHole * STEP + S.yaw;
    const double r = span(0.7, 0.9), hum = span(0.88, 0.9) * (1 - span(0.9, 1.24)), sw = span(0.74, 1.21), q = SLOT_R - RING_R;
    if (r > 0 && r < 1) run0 = mix(q, 0.3, ease(r)), run1 = mix(q, 0.3, ease(r - 0.38));
    e = ease(sw) * PI, amp = std::max(hum, sw > 0 && sw < 1 ? std::sin(PI * std::min(1.0, sw * 1.05)) : 0);
  }
  p.f4("uRun", std::sin(a), -std::cos(a), run0, run1), p.f4("uRing", a, e, amp, S.flare), p.f3("uGlow", S.seatGlow);
}
void lamps(const Program &p, const R::Lamp &L, const M4 &LVP) {
  p.f4("uPlace", 0, Y + S.lift, 0, K), p.m4("uLightVP", LVP), p.i1("uShadow", 3), p.i1("uNL", L.n);
  glUniform4fv(p.at("uLP"), 16, L.P), glUniform3fv(p.at("uLC"), 16, L.C);
}
void sprite(const Program &p, int type, V3 c, double r, double alpha, V3 col = {}, double k = 0, int cell = 0) {
  p.i1("uType", type), p.f4("uPos", c.x, c.y, c.z, r), p.f1("uAlpha", alpha), p.f4("uB", col.x, col.y, col.z, k);
  p.f4("uA", cell % COLS, cell / COLS, COLS, ROWS);
  glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
}
} // namespace

void init(const Pack &pack, const Json &meta) {
  K = meta["WHEEL_K"].n(), Y = meta["WHEEL_Y"].n(), COLS = meta["FATE_COLS"].i(), ROWS = meta["FATE_ROWS"].i();
  for (int h = 0; h < HOLES; h++) { const V3 a = meta["FATE_ORBS"][h][0].v3(), b = meta["FATE_ORBS"][h][1].v3(); tints[h] = a * 0.7 + b * 0.3; }
  glGenVertexArrays(1, &empty);
  turn = upload(pack, "turn"), base = upload(pack, "base"), claw = upload(pack, "claw", true);
  // 돌결과 금의 얼룩
  glActiveTexture(GL_TEXTURE0);
  tile = makeTex(512, 512, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR_MIPMAP_LINEAR, GL_REPEAT).id;
  GLuint f = makeFbo({tile});
  glDisable(GL_BLEND), glDisable(GL_DEPTH_TEST), glViewport(0, 0, 512, 512), R::program("tile").use(), glBindVertexArray(empty), glDrawArrays(GL_TRIANGLES, 0, 3);
  glBindFramebuffer(GL_FRAMEBUFFER, 0), glDeleteFramebuffers(1, &f), glGenerateMipmap(GL_TEXTURE_2D);
  tag = picture(pack, meta, "tags"), orb = picture(pack, meta, "fate");
}

void step(double dt, const Turn &o) {
  S.now += dt, S.yaw = o.yaw, S.slot = o.slot, S.stud = o.stud;
  S.flare += ((o.turning ? 0.9 : 0) - S.flare) * std::min(1.0, dt * (o.turning ? 12 : 3));
  S.lit += ((o.lit ? 1 : 0) - S.lit) * std::min(1.0, dt * 7);
  S.live += ((o.lit ? 0.55 + 0.45 * std::sin(S.now * 4.5) : 0) - S.live) * std::min(1.0, dt * 8);
  if (S.seatHole >= 0 && (S.seatT += dt) > 1.4) S.seatHole = -1;
  for (int h = 0; h < HOLES; h++) {
    const bool on = !S.up[h];
    double ext = on ? 1 : 0.3, open = on ? 0 : 0.34, tw = 0, k = 9;
    if (h == S.seatHole) {
      if (S.seatT < 0.575) ext = 1.12, open = -0.1, tw = -0.42, k = 42;
      else ext = 1.04, open = -0.04, tw = S.seatT < 0.7 ? 0.12 : 0, k = 24;
    }
    const double f = 1 - std::exp(-dt * k);
    Claw &c = claws[h];
    c.ext += (ext - c.ext) * f, c.open += (open - c.open) * f, c.twist += (tw - c.twist) * f;
  }
}
/** 멈춘 칸의 구슬이 철컥 잠기고 기운이 가운데로 흐른다 */
void seat(int h, V3 glow) { S.seatHole = h, S.seatT = 0.5, S.seatGlow = glow; }

/** 몸과 발톱과 구슬 */
void body(const R::Lamp &L, const M4 &LVP, GLuint shadow, double k) {
  const View cam = camera();
  const double dp = dip(), cs = std::cos(S.yaw), sn = std::sin(S.yaw);
  M4 T;
  T[0] = (float)cs, T[2] = (float)sn, T[5] = 1, T[8] = (float)-sn, T[10] = (float)cs, T[13] = (float)-dp, T[15] = 1;
  bindTex(3, shadow), bindTex(4, orb), bindTex(5, tag), bindTex(6, tile);
  const Program &w = R::program("wheel"), &cl = R::program("claw"), &ob = R::program("orb");
  common(w, cam, T, k), effects(w, dp), lamps(w, L, LVP);
  glBindVertexArray(turn.vao), glDrawElements(GL_TRIANGLES, turn.n, GL_UNSIGNED_INT, nullptr);
  w.m4("uTurn", identity());
  glBindVertexArray(base.vao), glDrawElements(GL_TRIANGLES, base.n, GL_UNSIGNED_INT, nullptr);
  float *d = clawData;
  for (int h = 0; h < HOLES; h++)
    for (int i = 0; i < 6; i++) { const V3 c = slotAt(h); const Claw &q = claws[h]; for (double v : {c.x, c.z, h * STEP + ((i + 0.5) * PI) / 3 + q.twist, q.open, q.ext, (double)h, 0.0, 0.0}) *d++ = (float)v; }
  common(cl, cam, T, k), effects(cl, dp), lamps(cl, L, LVP);
  glBindVertexArray(claw.vao), glBindBuffer(GL_ARRAY_BUFFER, clawBuf), glBufferSubData(GL_ARRAY_BUFFER, 0, sizeof clawData, clawData);
  glDrawElementsInstanced(GL_TRIANGLES, claw.n, GL_UNSIGNED_INT, nullptr, HOLES * 6);
  glEnable(GL_BLEND), glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA);
  common(ob, cam, identity(), k), glBindVertexArray(empty);
  for (int h = 0; h < HOLES; h++) {
    const bool f = S.up[h];
    const auto &q = S.fly[h];
    const V3 t = tints[h], c = f ? V3{q.x, q.y, q.z} : hole(h);
    const double lv = f ? 0.5 : h == S.slot ? S.live : 0;
    sprite(ob, 0, {c.x, f ? q.y : ORB_Y - dp, c.z}, ORB_R * (f ? q.s : 1), 1, {t.x + 0.35 * lv, t.y + 0.28 * lv, t.z + 0.2 * lv}, 0.55 * lv, h);
  }
  glDisable(GL_BLEND);
}
/** 바닥의 그늘과 번지는 빛. 우물의 벽까지 그린 뒤에 얹는다 */
void glows(double k) {
  const View cam = camera();
  const auto at = [&](double x, double y, double z, double q = 0.12) { return V3{x - cam.fwd.x * q, y - cam.fwd.y * q, z - cam.fwd.z * q}; };
  const Program &ob = R::program("orb");
  glEnable(GL_BLEND), glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA), glDepthMask(GL_FALSE);
  bindTex(4, orb);
  common(ob, cam, identity(), k), glBindVertexArray(empty);
  sprite(ob, 2, {0.02, -0.226, 0.05}, 1.62, 1);
  if (S.slot >= 0 && S.live > 0.01) { const V3 c = hole(S.slot), q = tints[S.slot]; sprite(ob, 1, at(c.x, ORB_Y, c.z, 0.24), 0.46, 1, {q.x * 0.8 + 0.3, q.y * 0.8 + 0.24, q.z * 0.8 + 0.12}, 0.42 * S.live); }
  if (S.lit > 0.01) sprite(ob, 1, at(0, 0.1, -1.12), 0.4, 1, {1, 0.52, 0.16}, 0.3 * S.lit * (0.8 + 0.2 * std::sin(S.now * 2.6)));
  sprite(ob, 1, at(0, 0.05, 0), 0.42, 1, {0.32, 0.18, 0.85}, 0.2 + 0.05 * std::sin(S.now * 1.6) + 0.25 * S.flare);
  glDepthMask(GL_TRUE), glDisable(GL_BLEND);
}
} // namespace Wheel
