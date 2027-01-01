// 상점의 3D: 구슬 주머니, 보유 구슬 받침, 유닛마다 하나씩 다섯 개의 장착판.
// 주머니와 받침, 발톱과 끼우는 장면은 SHADOWS 원본(four-shadows/cpp 의 desk.hpp, wheel.hpp)을 옮겼고, 장착판은 원본 원판의 흑요석과 자물쇠로 새로 지었다.
// 투명한 캔버스 한 장에 그린다. 물건마다 제 시점이 있어서, 화면(HTML)의 어느 자리에든 정해 준 크기로 놓인다.
// 빌드: node tools/desk/build.mjs  (결과물 js/deskwasm.js 는 저장소에 함께 둔다). 부르는 쪽은 js/desk3d.js
#ifndef EXPORT
#define EXPORT(name) extern "C" __attribute__((export_name(#name)))
#endif
#include <string.h>
#include "gl.hpp"
#include "math3d.hpp"
#include "mesh.hpp"
#include "render.hpp"
#include "hall_shaders.hpp"
#include "desk_shaders.hpp"

// ================================================================ 원판에서 가져온 것 (wheel.hpp)
enum Uni {
  U_VP, U_Turn, U_View, U_Eye, U_Key, U_D, U_Time, U_Sweep, U_Alpha, U_Run, U_Ring, U_Glow, U_Tex, U_Pos, U_A, U_B, U_Type, U_Tile, U_Lin, U_Sign, U_Dim, U_Gray, U_Bag, U_Heap, U_Hole, U_Hi = U_Hole + 7, U_Col = U_Hi + 7, U_COUNT = U_Col + 7
};
static const char* const UNAME[] = {"uVP", "uTurn", "uView", "uEye", "uKey", "uD", "uTime", "uSweep", "uAlpha", "uRun", "uRing", "uGlow", "uTex", "uPos", "uA", "uB", "uType", "uTile", "uLin", "uSign", "uDim", "uGray", "uBag", "uHeap"};
struct Prog {
  int id = 0, u[U_COUNT];
  /** 컴파일을 맡긴다 (기다리지 않는다) */
  void load(const char* vs, const char* fs) {
    if (id) return;
    int v = glCreateShader(GL_VERTEX_SHADER), f = glCreateShader(GL_FRAGMENT_SHADER), h = (int)strlen(HEAD);
    glShaderSource(v, HEAD, h, vs, (int)strlen(vs)), glShaderSource(f, HEAD, h, fs, (int)strlen(fs));
    id = glCreateProgram(v, f);
  }
  void make(const char* vs, const char* fs) {
    load(vs, fs);
    for (int i = 0; i < U_Hole; i++) u[i] = glUniformLocation(id, UNAME[i], (int)strlen(UNAME[i]));
    char s[] = "uHole[0]", t[] = "uHi[0]", c[] = "uCol[0]";
    for (int i = 0; i < 7; i++) {
      s[6] = t[4] = c[5] = (char)('0' + i);
      u[U_Hole + i] = glUniformLocation(id, s, 8), u[U_Hi + i] = glUniformLocation(id, t, 6), u[U_Col + i] = glUniformLocation(id, c, 7);
    }
  }
};
static Prog pMesh, pClaw, pOrb, pBag;
static int emptyVao = 0, signTex = 0, orbTex = 0, tileTex = 0, orbCols = 1, orbRows = 1;

enum WheelMat { W_GOLD = 0, W_RUNE = 2, W_BOWL = 3, W_SIDE = 4, W_GEM = 9, W_ROPE = 10, W_BEAD = 11, W_TRAY = 12, W_STONE = 13, W_SIGN = 14, W_ROW = 15 };
constexpr int HOLES = 7;
constexpr float RING_R = .232f, BOWL_R = .215f, ORB_R = .207f, ORB_Y = .080f;

/** 고리. u = 둘레(0~1), v = 단면의 각. id = 칸 번호 (9 = 칸과 상관없음) */
inline void torus(Builder& b, V3 c, float R, float r, float mat, int seg, int sides, float id = 9, float flat = 1) {
  int s = b.m.nv;
  for (int j = 0; j <= sides; j++)
    for (int i = 0; i <= seg; i++) {
      float a = 2 * PI * i / seg, k = 2 * PI * j / sides, w = R + cosf(k) * r;
      b.vtx({c.x + sinf(a) * w, c.y + sinf(k) * r * flat, c.z - cosf(a) * w}, (float)i / seg, k, mat, id, 1, norm({sinf(a) * cosf(k), sinf(k), -cosf(a) * cosf(k)}));
    }
  b.grid(s, seg + 1, sides + 1);
}
/** 납작한 고리판: 안쪽 r0 -> 바깥쪽 r1. v = 0..1 */
inline void ringPlate(Builder& b, float r0, float r1, float y, float mat, int seg, int rows) {
  int s = b.m.nv;
  for (int j = 0; j <= rows; j++)
    for (int i = 0; i <= seg; i++) {
      float a = 2 * PI * i / seg, w = mixf(r0, r1, (float)j / rows);
      b.vtx({sinf(a) * w, y, -cosf(a) * w}, (float)i / seg, (float)j / rows, mat, 9, 1, {0, 1, 0});
    }
  b.grid(s, seg + 1, rows + 1);
}
/** 회전체의 매끈한 면. p 는 (반지름, 높이), 법선은 이웃 점에서 */
inline void bowl(Builder& b, V3 c, const V2* p, int n, float mat, int seg, float id, float maxR) {
  int s = b.m.nv;
  for (int j = 0; j < n; j++) {
    V2 a = p[j ? j - 1 : 0], q = p[j < n - 1 ? j + 1 : n - 1], d = {q.x - a.x, q.y - a.y};
    for (int i = 0; i <= seg; i++) {
      float t = 2 * PI * i / seg;
      b.vtx({c.x + sinf(t) * p[j].x, c.y + p[j].y, c.z - cosf(t) * p[j].x}, (float)i / seg, p[j].x / maxR, mat, id, 1, norm({sinf(t) * -d.y, d.x, -cosf(t) * -d.y}));
    }
  }
  b.grid(s, seg + 1, n);
}
/** 방금 만든 정점들을 옮기고 돌린다 (x 축 둘레로 숙이기) */
inline void place(Builder& b, int from, V3 at, float pitch) {
  for (int i = from; i < b.m.nv; i++) b.m.v[i].p = rotX(b.m.v[i].p, pitch) + at, b.m.v[i].n = rotX(b.m.v[i].n, pitch);
}
/** 끝이 비스듬히 깎인 판: 앞면(+z)에 그림, 둘레는 금 */
inline void plaque(Builder& b, float w, float h, float t, float cut, float mat) {
  V2 o[8] = {{-w + cut, -h}, {w - cut, -h}, {w, -h + cut}, {w, h - cut}, {w - cut, h}, {-w + cut, h}, {-w, h - cut}, {-w, -h + cut}};
  auto at = [&](int i, float in, float z) -> V3 { V2 q = o[i & 7]; float k = 1 - in / h; return {q.x - in * (q.x > 0 ? 1 : -1), q.y * k, z}; };
  for (int i = 0; i < 8; i++) {
    V3 a = at(i, 0, -t), c = at(i + 1, 0, -t), d = at(i, .012f, t * .6f), e = at(i + 1, .012f, t * .6f), f = at(i, .030f, t), g = at(i + 1, .030f, t), k = at(i, .036f, t * .55f), l = at(i + 1, .036f, t * .55f);
    b.facet(a, c, e, W_GOLD), b.facet(a, e, d, W_GOLD), b.facet(d, e, g, W_GOLD), b.facet(d, g, f, W_GOLD), b.facet(f, g, l, W_GOLD), b.facet(f, l, k, W_GOLD);
    V3 z = {0, 0, t * .55f}, q[3] = {z, k, l};
    int s = b.m.nv;
    for (V3 p : q) b.vtx(p, p.x / (w * 2) + .5f, .5f - p.y / (h * 2), mat, 9, 1, {0, 0, 1});
    b.tri(s, s + 1, s + 2);
  }
}
/** 발톱 하나: x = 옆, y = 위, z = 칸 바깥쪽 (경첩이 원점) */
inline void buildClaw(Builder& b) {
  const V2 k[4] = {{.004f, -.012f}, {.006f, .042f}, {-.010f, .082f}, {-.036f, .124f}};
  constexpr int N = 11;
  V3 ring[N][4];
  for (int i = 0; i < N; i++) {
    float t = (float)i / (N - 1), u = 1 - t, a = u * u * u, c = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
    V2 p = {a * k[0].x + c * k[1].x + d * k[2].x + e * k[3].x, a * k[0].y + c * k[1].y + d * k[2].y + e * k[3].y};
    float w = mixf(.024f, .002f, powf(t, 1.4f)), th = mixf(.017f, .003f, t);
    ring[i][0] = {0, p.y, p.x + th}, ring[i][1] = {w, p.y, p.x}, ring[i][2] = {0, p.y, p.x - th * .5f}, ring[i][3] = {-w, p.y, p.x};
  }
  for (int f = 0; f < 4; f++) {
    b.part();
    int is = b.m.ni, s = b.m.nv;
    for (int i = 0; i < N; i++)
      for (int j = 0; j < 2; j++) b.vtx(ring[i][(f + j) & 3], (float)j, (float)i / N, W_GOLD, 9, i < 2 ? .6f : 1);
    b.grid(s, 2, N);
    b.smoothNormals(is);
  }
}
/** 물건 하나를 보는 시점: 물건 좌표 -> 화면, 월드 -> 보는 사람 기준 회전, 그 기준에서 본 눈의 자리 */
struct Cam { M4 VP, R; V3 eye; };
/** 물건 좌표의 점 -> 화면 비율 */
inline V2 onScreen(const Cam& c, V3 p) { V4 q = mul(c.VP, p); return {q.x / q.w * .5f + .5f, .5f - q.y / q.w * .5f}; }
inline float easeIO(float t) { t = clampf(t, 0, 1); return t * t * (3 - 2 * t); }

static float tint[20][3], now = 0, dim = 1;
EXPORT(wh_textures) void textures(int orb, int cols, int rows, int, int, int sign) { if (orb) orbTex = orb, orbCols = cols, orbRows = rows; if (sign) signTex = sign; }
EXPORT(wh_color) void color(int type, float r, float g, float b) { tint[type][0] = r, tint[type][1] = g, tint[type][2] = b; }

inline void common(const Prog& p, const Cam& cam, const M4& turn) {
  glUseProgram(p.id);
  glUniformMatrix(p.u[U_VP], cam.VP.m), glUniformMatrix(p.u[U_View], cam.R.m), glUniformMatrix(p.u[U_Turn], turn.m);
  glUniform3f(p.u[U_Eye], cam.eye.x, cam.eye.y, cam.eye.z), glUniform3f(p.u[U_Key], -1.25f, 1.55f, 1.85f), glUniform4f(p.u[U_D], 0, 0, 0, .16f);
  glUniform1f(p.u[U_Time], now), glUniform1f(p.u[U_Alpha], 1), glUniform1f(p.u[U_Lin], 0), glUniform1f(p.u[U_Dim], dim), glUniform1f(p.u[U_Gray], 0);
  float ph = fmodf(now, 7.5f) / 2.1f;
  glUniform1f(p.u[U_Sweep], ph > 1 ? 9.f : -1.3f + 2.6f * ph);
  glUniform1i(p.u[U_Tex], 0), glUniform1i(p.u[U_Tile], 1), glUniform1i(p.u[U_Sign], 2);
}
/** 칸마다: hole = 가운데 xz, 구슬이 있는 정도, 구슬의 높이 / hi = 강조 빛 / col = 구슬 빛깔, 발동 중인 정도 */
inline void putHoles(const Prog& p, const float (*hole)[4], const float (*glow)[4], const float (*col)[4]) {
  for (int h = 0; h < HOLES; h++) {
    glUniform4f(p.u[U_Hole + h], hole[h][0], hole[h][1], hole[h][2], hole[h][3]);
    glUniform4f(p.u[U_Hi + h], glow[h][0], glow[h][1], glow[h][2], glow[h][3]);
    glUniform4f(p.u[U_Col + h], col[h][0], col[h][1], col[h][2], col[h][3]);
  }
}
inline void still(const Prog& p) { glUniform4f(p.u[U_Run], 0, 0, 0, 0), glUniform4f(p.u[U_Ring], 0, 0, 0, 0), glUniform3f(p.u[U_Glow], 0, 0, 0); }
inline void sprite(int type, V3 c, float r, float alpha, float cr = 0, float cg = 0, float cb = 0, float ca = 0, int cell = 0) {
  glUniform1i(pOrb.u[U_Type], type), glUniform4f(pOrb.u[U_Pos], c.x, c.y, c.z, r), glUniform1f(pOrb.u[U_Alpha], alpha), glUniform4f(pOrb.u[U_B], cr, cg, cb, ca);
  glUniform4f(pOrb.u[U_A], (float)(cell % orbCols), (float)(cell / orbCols), (float)orbCols, (float)orbRows);
  glDrawArraysInstanced(5 /* TRIANGLE_STRIP */, 0, 4, 1);
}

// ================================================================ 도형
static Model mTray, mDish, mBag, mRow, mClaw;
constexpr int HAND = 6, ROWS = 5, SLOTS = 3;
constexpr float PITCH = .509f, SOCK_Z = .118f; // 받침의 홈 간격, 앞뒤 자리 (WH_FS 의 재질 12 와 같은 값)
constexpr float ROW_X = 1.87f, ROW_Z = .335f, SLOT_X = .42f, SLOT_STEP = .53f; // 장착판의 반폭, 반깊이, 첫 홈의 자리, 홈 간격 (재질 15 와 같은 값)
inline V3 slotAt(int n) { return {SLOT_X + n * SLOT_STEP, 0, 0}; }

/** 모서리를 자른 네모의 둘레를 따라 옆면을 두른다. p = 바깥으로 나온 폭, 높이 */
inline void skirt(Builder& b, float X, float Z, float C, float zc, const V2* p, const float* mat, int n) {
  auto at = [&](int i, V2 q) -> V3 {
    float x = X + q.x, z = Z + q.x, c = C + q.x * .586f;
    const V2 o[8] = {{x - c, -z}, {x, c - z}, {x, z - c}, {x - c, z}, {c - x, z}, {-x, z - c}, {-x, c - z}, {c - x, -z}};
    return {o[i & 7].x, q.y, o[i & 7].y + zc};
  };
  for (int k = 0; k < n - 1; k++)
    for (int i = 0; i < 8; i++) {
      V3 a = at(i, p[k]), c = at(i + 1, p[k]), d = at(i, p[k + 1]), e = at(i + 1, p[k + 1]);
      V3 u = norm(cross(c - a, d - a));
      if (dot(u, V3{a.x + c.x, .4f, a.z + c.z - 2 * zc}) < 0) u = u * -1.f;
      int s = b.m.nv;
      float L = len(c - a);
      b.vtx(a, 0, 0, mat[k], 9, 1, u), b.vtx(c, L, 0, mat[k], 9, 1, u), b.vtx(d, 0, 1, mat[k], 9, 1, u), b.vtx(e, L, 1, mat[k], 9, 1, u);
      b.quad(s, s + 1, s + 3, s + 2);
    }
}
/** 모서리를 자른 네모 윗면 */
inline void top(Builder& b, float X, float Z, float C, float zc, float mat) {
  int s = b.vtx({0, 0, zc}, 0, 0, mat, 9, 1, {0, 1, 0});
  const V2 o[8] = {{X - C, -Z}, {X, C - Z}, {X, Z - C}, {X - C, Z}, {C - X, Z}, {-X, Z - C}, {-X, C - Z}, {C - X, -Z}};
  for (V2 q : o) b.vtx({q.x, 0, q.y + zc}, 0, 0, mat, 9, 1, {0, 1, 0});
  for (int i = 0; i < 8; i++) b.tri(s, s + 1 + i, s + 1 + (i + 1) % 8);
}
/** 구슬이 앉는 홈: 금테와 그릇 */
inline void socket(Builder& b, V3 c, int id) {
  torus(b, c + V3{0, .015f, 0}, RING_R, .021f, W_GOLD, 72, 14, (float)id, 1.15f);
  V2 q[14];
  for (int k = 0; k < 14; k++) { float t = k / 13.f; q[k] = {BOWL_R * t, .010f - .135f * sqrtf(fmaxf(1 - t * t, 0))}; }
  q[0].x = .0005f;
  bowl(b, c, q, 14, W_BOWL, 48, (float)id, BOWL_R);
}
static const V2 EDGE[] = {{-.012f, -.004f}, {-.012f, .012f}, {.004f, .019f}, {.018f, .008f}, {.022f, -.014f}, {.014f, -.026f}, {.020f, -.118f}, {.040f, -.124f}, {.046f, -.142f}, {.040f, -.170f}};
static const float EDGE_M[] = {W_GOLD, W_GOLD, W_GOLD, W_GOLD, W_GOLD, W_STONE, W_GOLD, W_GOLD, W_GOLD};
/** 보유 구슬 받침: 칠을 올린 흑단 판, 금테, 구슬이 앉는 그릇 여섯 */
inline void buildTray(Builder& b) {
  constexpr float X = 1.585f, Z = .475f, C = .09f, ZC = -.025f;
  top(b, X, Z, C, ZC, W_TRAY), skirt(b, X, Z, C, ZC, EDGE, EDGE_M, 10);
  for (int i = 0; i < HAND; i++) socket(b, {(i - 2.5f) * PITCH, 0, SOCK_Z}, i);
  for (int i = 0; i < 4; i++) { // 앞뒤 옆면의 별과 보석
    float sx = i & 1 ? 1.f : -1.f, sz = i & 2 ? 1.f : -1.f;
    b.octa({sx * 1.440f, .010f, ZC + sz * .315f - .02f}, {.034f, .024f, .034f}, W_GEM);
    torus(b, {sx * 1.440f, .006f, ZC + sz * .315f - .02f}, .043f, .009f, W_GOLD, 28, 8);
  }
  b.star({0, -.070f, Z + ZC + .020f}, .16f, .052f, .026f, W_GOLD, 0);
  for (float x : (const float[]){-.95f, .95f}) b.star({x, -.070f, Z + ZC + .020f}, .10f, .038f, .020f, W_GOLD, 0);
}
/** 장착판: 원판과 같은 흑요석, 금테, 홈 셋, 왼쪽에 얼굴이 들어갈 금 고리 */
inline void buildRow(Builder& b) {
  constexpr float C = .10f;
  top(b, ROW_X, ROW_Z, C, 0, W_ROW), skirt(b, ROW_X, ROW_Z, C, 0, EDGE, EDGE_M, 10);
  for (int i = 0; i < SLOTS; i++) socket(b, slotAt(i), i);
  // 얼굴의 고리: 보는 사람을 똑바로 향하게 세운다. 꼬아 엮은 고리와 구슬 고리 두 겹
  int s = b.m.nv;
  { V2 p[] = {{.0005f, .004f}, {.12f, .004f}, {.318f, .004f}}; bowl(b, {0, 0, 0}, p, 3, W_STONE, 48, 9, 1); }
  torus(b, {0, .008f, 0}, .324f, .024f, W_ROPE, 96, 12), torus(b, {0, .018f, 0}, .296f, .008f, W_GOLD, 80, 8);
  place(b, s, {-1.50f, .070f, .02f}, .52f);
  for (int i = 0; i < 2; i++) { // 홈 사이와 오른쪽 끝의 작은 보석
    V3 c = {SLOT_X + (i + .5f) * SLOT_STEP, .008f, .225f};
    b.octa(c, {.024f, .020f, .024f}, W_GEM), b.octa({c.x, c.y, -c.z}, {.024f, .020f, .024f}, W_GEM);
  }
  b.star({0, -.070f, ROW_Z + .020f}, .16f, .050f, .026f, W_GOLD, 0);
}
/** 주머니가 앉은 두 단 접시와 앞의 명패 */
inline void buildDish(Builder& b) {
  auto stone = [&](const V2* p, int n) { int s = b.m.nv; bowl(b, {0, 0, 0}, p, n, W_STONE, 120, 9, 1); return s; };
  { V2 p[] = {{.001f, .118f}, {.60f, .118f}, {.82f, .118f}, {.93f, .118f}, {1.02f, .116f}};
    int s = stone(p, 5);
    for (int i = s; i < b.m.nv; i++) { float r = sqrtf(b.m.v[i].p.x * b.m.v[i].p.x + b.m.v[i].p.z * b.m.v[i].p.z); b.m.v[i].ao = mixf(.16f, 1.f, smooth(.74f, 1.02f, r)); } }
  torus(b, {0, .110f, 0}, 1.022f, .018f, W_GOLD, 140, 12);
  ringPlate(b, 1.042f, 1.128f, .084f, W_RUNE, 140, 2);
  torus(b, {0, .080f, 0}, 1.140f, .015f, W_GOLD, 140, 12);
  { V2 p[] = {{1.150f, .078f}, {1.200f, .070f}, {1.255f, .050f}}; stone(p, 3); }
  torus(b, {0, .048f, 0}, 1.258f, .013f, W_BEAD, 140, 8);
  { V2 p[] = {{1.268f, .040f}, {1.272f, .012f}, {1.285f, 0}}; bowl(b, {0, 0, 0}, p, 3, W_SIDE, 140, 9, 1.285f); }
  int s = b.m.nv;
  plaque(b, 1.150f, .186f, .030f, .055f, W_SIGN);
  place(b, s, {0, .150f, 1.415f}, -.80f);
}
inline void buildBag(Builder& b) {
  { // 천
    constexpr int NU = 181, NV = 64;
    int s = b.m.nv;
    for (int j = 0; j < NV; j++)
      for (int i = 0; i < NU; i++) b.vtx({0, 0, 0}, (float)i / (NU - 1), (float)j / (NV - 1), 0);
    b.grid(s, NU, NV);
  }
  for (float h : (const float[]){-.022f, .026f}) { // 목을 두른 끈 두 줄
    int s = b.m.nv;
    for (int j = 0; j <= 10; j++)
      for (int i = 0; i <= 120; i++) b.vtx({0, 0, .034f}, (float)i / 120, 2 * PI * j / 10, 1, h);
    b.grid(s, 121, 11);
  }
  for (float side : (const float[]){-1.f, 1.f}) { // 앞으로 늘어진 끈과 술
    constexpr int NT = 40;
    int s = b.m.nv;
    for (int j = 0; j <= NT; j++)
      for (int i = 0; i <= 10; i++) {
        float t = (float)j / NT, u = fminf(t / .74f, 1), a = side * (.05f + .56f * sinf(u * PI * .5f) + .04f * sinf(u * 9)), v = mixf(.655f, .31f, u) - .085f * clampf((t - .74f) / .26f, 0, 1);
        float r = t < .70f ? .019f : t < .755f ? mixf(.019f, .044f, sinf((t - .70f) / .055f * PI)) : mixf(.022f, .052f, powf((t - .755f) / .245f, .7f));
        if (j == NT) r = .004f;
        b.vtx({a, v, r}, t, 2 * PI * i / 10, 3);
      }
    b.grid(s, 11, NT + 1);
  }
  // 목 앞의 금 고리와 보석
  int s = b.m.nv;
  torus(b, {0, 0, 0}, .088f, .020f, 2, 40, 12);
  { V2 p[] = {{.001f, .012f}, {.05f, .010f}, {.088f, 0}}; bowl(b, {0, 0, 0}, p, 3, 2, 32, 9, 1); }
  for (int i = s; i < b.m.nv; i++) b.m.v[i].edge = 0;
  place(b, s, {0, .036f, .030f}, .86f);
  s = b.m.nv;
  b.octa({0, 0, 0}, {.066f, .060f, .066f}, 4);
  place(b, s, {0, .050f, .042f}, .86f);
}

// ================================================================ 자리
/** 물건 일곱: 0 주머니, 1 받침, 2~6 장착판. cx, cy = 화면의 가운데 px, px = 1 단위의 크기 */
struct Item { float cx = -9999, cy = 0, px = 100; Cam cam; };
static Item items[2 + ROWS];
static float W = 1, H = 1;
constexpr float FOV = 22 * PI / 180, DIST = 8;
constexpr float ELEV_BAG = 44 * PI / 180, ELEV = 60 * PI / 180;
inline void aim(Item& it, float elev, V3 at) {
  V3 eye = V3{0, sinf(elev) * DIST, cosf(elev) * DIST} + at;
  M4 V = lookAt(eye, at, {0, 1, 0}), S = M4::zero();
  float unit = 1 / (tanf(FOV * .5f) * DIST); // 한가운데에서 1 단위가 차지하는 화면 비율
  S.m[0] = it.px * 2 / W / unit, S.m[5] = it.px * 2 / H / unit, S.m[10] = S.m[15] = 1, S.m[12] = it.cx / W * 2 - 1, S.m[13] = 1 - it.cy / H * 2;
  it.cam.VP = S * perspective(FOV, 1, 1, 20) * V;
  it.cam.R = V, it.cam.R.m[12] = it.cam.R.m[13] = it.cam.R.m[14] = 0;
  V4 e = mul(it.cam.R, eye);
  it.cam.eye = {e.x, e.y, e.z};
}
EXPORT(resize) void resize(float w, float h) { W = w, H = h; }
EXPORT(desk_at) void desk_at(int i, float cx, float cy, float px) {
  Item& it = items[i];
  it.cx = cx, it.cy = cy, it.px = px;
  if (i) aim(it, ELEV, {0, 0, 0}); else aim(it, ELEV_BAG, {0, .55f, 0});
}

// ================================================================ 상태
enum { H_SEL = 1, H_HOVER = 2, H_LOCK = 4, H_AWAY = 8 }; // 고름, 마우스를 올림, 지금은 못 씀, 자리를 비움 (끄는 중이거나 날아오는 중)
struct Held { int key = 0, type = -1, flags = 0; float x = 0, from = 0, move = 1, k = 0, drop = 0, vy = 0, sel = 0, hov = 0, lock = 0, away = 0; };
static Held hand[HAND], was[HAND];
static float bagOpen = 0, bagPress = 0, bagGlow = 0, dimTo[2 + ROWS] = {1, 1, 1, 1, 1, 1, 1}, dims[2 + ROWS] = {1, 1, 1, 1, 1, 1, 1}, bagHi = 0, bagHiTo = 0;
EXPORT(desk_hand_begin) void hand_begin() {
  memcpy(was, hand, sizeof hand);
  for (Held& h : hand) h = Held();
}
/** 받침의 slot 번째 홈에 놓인 구슬. key = 구슬마다 다른 번호 (자리를 옮기면 굴러간다). snap = 움직임 없이 */
EXPORT(desk_hand) void hand_put(int slot, int key, int type, int snap) {
  if (slot < 0 || slot >= HAND) return;
  Held& h = hand[slot];
  float x = (slot - 2.5f) * PITCH;
  for (const Held& w : was)
    if (w.key == key && w.type == type) {
      h = w;
      if (h.x != x) h.from = mixf(w.from, w.x, w.move), h.move = snap ? 1.f : 0.f, h.x = x;
      return;
    }
  h.key = key, h.type = type, h.x = h.from = x, h.k = snap ? 1.f : 0.f, h.drop = snap ? 0 : .42f;
}
EXPORT(desk_mark) void hand_mark(int slot, int flags) {
  Held& h = hand[slot];
  if ((h.flags & H_AWAY) && !(flags & H_AWAY)) h.k = 1, h.away = 0; // 날아온 구슬은 그 자리에 바로 놓인다
  h.flags = flags;
}
/** 주머니: 입구가 벌어진 정도, 눌린 정도, 안에서 새는 빛, 강조(마우스를 올림 / 뽑을 수 있음) */
EXPORT(desk_bag) void bag(float open, float press, float glow, float hi) { bagOpen = open, bagPress = press, bagGlow = glow, bagHiTo = hi; }
EXPORT(desk_dim) void set_dim(int i, float v) { dimTo[i] = v; }

struct Orb { int type = -1; float k = 0, y = 0, vy = 0; }; // k = 보이는 정도, y = 제자리에서 떠 있는 높이
struct Claw { float ext = 0, open = .3f, twist = 0; };
struct Row { Orb orb[SLOTS]; Claw claw[SLOTS]; float hi[HOLES][4] = {}, to[HOLES][4] = {}; };
static Row rows[ROWS];
static int seatRow = -1, seatSlot = 0;
static float seatT = -1;
static V3 seatGlow;
inline float span(float a, float b) { return clampf((seatT - a) / (b - a), 0, 1); }
/** 장착판 r 의 n 번째 홈의 구슬. type < 0 = 없음. how: 0 = 바로, 1 = 살짝 위에서 내려앉는다 */
EXPORT(row_orb) void row_orb(int r, int n, int type, int how) {
  Orb& o = rows[r].orb[n];
  if (o.type != type) o.type = type, o.k = how ? 0 : 1, o.y = how ? .45f : 0, o.vy = 0;
}
EXPORT(row_glow) void row_glow(int r, int n, float cr, float cg, float cb, float a) {
  Row& w = rows[r];
  float v[4] = {cr, cg, cb, a};
  for (int i = 0; i < 4; i++) { if (a > 0 || i == 3) w.to[n][i] = v[i]; if (a > 0 && w.hi[n][3] < .02f && i < 3) w.hi[n][i] = v[i]; }
}
/** 구슬을 끼우는 장면의 시각 (ms). 음수면 끝. 마디는 js/desk3d.js 의 SEAT 와 같다 */
EXPORT(row_seat) void row_seat(int r, int n, float ms, float cr, float cg, float cb) { seatRow = ms < 0 ? -1 : r, seatSlot = n, seatT = ms / 1000, seatGlow = {cr, cg, cb}; }
inline float dip() { // 구슬이 꽂히고 잠길 때 판이 눌리는 정도
  float a = seatT > .5f ? expf(-(seatT - .5f) / .105f) * cosf((seatT - .5f) / .017f) : 0, b = seatT > .7f ? expf(-(seatT - .7f) / .12f) * cosf((seatT - .7f) / .013f) : 0;
  return .026f * a + .011f * b;
}

EXPORT(init) void init() {
  pMesh.load(WH_VS, WH_FS), pClaw.load(WH_CLAW_VS, WH_FS), pOrb.load(WH_ORB_VS, WH_ORB_FS), pBag.load(BAG_VS, BAG_FS);
}
/** 셰이더가 준비된 뒤에 부른다 */
EXPORT(make) void make() {
  emptyVao = glCreateVertexArray();
  Builder b;
  buildTray(b), mTray.upload(b, 0);
  b = Builder(), buildDish(b), mDish.upload(b, 0);
  b = Builder(), buildBag(b), mBag.upload(b, 0);
  b = Builder(), buildRow(b), mRow.upload(b, 0);
  b = Builder(), buildClaw(b), mClaw.upload(b, SLOTS * 6);
  Prog p; // 돌결과 금의 얼룩을 매 장면 계산하지 않게 굽는다
  p.make(BAKE_VS, TILE_FS);
  Tex t = makeTex(512, 512, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR_MIPMAP_LINEAR, GL_LINEAR);
  glTexParam(GL_TEXTURE_WRAP_S, GL_REPEAT), glTexParam(GL_TEXTURE_WRAP_T, GL_REPEAT);
  int f = makeFbo(t);
  glDisable(GL_BLEND), glDisable(GL_DEPTH_TEST), glViewport(512, 512), glUseProgram(p.id), glBindVertexArray(emptyVao), glDrawArraysInstanced(GL_TRIANGLES, 0, 3, 1);
  glBindTexture(GL_TEXTURE_2D, t.id), glGenerateMipmap(), glBindFramebuffer(GL_FRAMEBUFFER, 0), glDeleteFramebuffer(f);
  tileTex = t.id;
  pMesh.make(WH_VS, WH_FS), pClaw.make(WH_CLAW_VS, WH_FS), pOrb.make(WH_ORB_VS, WH_ORB_FS), pBag.make(BAG_VS, BAG_FS);
}

static bool moving = false;
inline float ease(float v, float goal, float dt, float speed) {
  float n = v + (goal - v) * (1 - expf(-dt * speed));
  if (fabsf(goal - n) > .008f) { moving = true; return n; }
  return goal;
}
inline bool step(float dt) {
  now += dt, moving = seatRow >= 0;
  for (Held& h : hand) {
    if (h.type < 0) continue;
    if (h.move < 1) moving = true, h.move = fminf(1, h.move + dt / .34f);
    if (h.k < 1) moving = true, h.k = fminf(1, h.k + dt * 5);
    if (h.drop > 0 || h.vy) { moving = true, h.vy -= 7 * dt, h.drop += h.vy * dt; if (h.drop <= 0) h.drop = 0, h.vy = h.vy < -.5f ? -h.vy * .22f : 0; }
    h.sel = ease(h.sel, h.flags & H_SEL ? 1.f : 0.f, dt, 12), h.hov = ease(h.hov, h.flags & H_HOVER ? 1.f : 0.f, dt, 12);
    h.lock = ease(h.lock, h.flags & H_LOCK ? 1.f : 0.f, dt, 9), h.away = h.flags & H_AWAY ? 1.f : ease(h.away, 0, dt, 14);
  }
  for (int i = 0; i < 2 + ROWS; i++) dims[i] = ease(dims[i], dimTo[i], dt, 8);
  bagHi = ease(bagHi, bagHiTo, dt, 8);
  for (int r = 0; r < ROWS; r++)
    for (int n = 0; n < SLOTS; n++) {
      Row& w = rows[r];
      Orb& o = w.orb[n];
      if (o.type >= 0 && (o.k < 1 || o.y > 0 || o.vy)) {
        o.k = fminf(1, o.k + dt * 5), o.vy -= 7 * dt, o.y += o.vy * dt, moving = true;
        if (o.y <= 0) o.y = 0, o.vy = o.vy < -.5f ? -o.vy * .22f : 0;
      }
      Claw& c = w.claw[n];
      float ext = 0, open = .34f, tw = 0, k = 9; // 빈 홈의 발톱은 테 속에 숨는다
      if (r == seatRow && n == seatSlot) {
        if (seatT < .5f) ext = 1.12f, open = .95f, tw = -.42f * easeIO(span(.09f, .33f)), k = seatT < .09f ? 0 : 16;
        else if (seatT < .575f) ext = 1.12f, open = -.10f, tw = -.42f, k = 42;
        else ext = 1.04f, open = -.04f, tw = seatT < .70f ? .12f : 0, k = 24;
      } else if (o.type >= 0) ext = 1, open = 0;
      float f = 1 - expf(-dt * k), d = fabsf(ext - c.ext) + fabsf(open - c.open) + fabsf(tw - c.twist);
      c.ext += (ext - c.ext) * f, c.open += (open - c.open) * f, c.twist += (tw - c.twist) * f;
      if (d > .004f) moving = true;
      for (int i = 0; i < 4; i++) { float q = w.to[n][i] - w.hi[n][i]; w.hi[n][i] += q * fminf(1, dt * 10); if (i == 3 && fabsf(q) > .01f) moving = true; }
    }
  return moving;
}

// ================================================================ 그리기
constexpr int HEAP = 19, LOW = 6;
constexpr float HEAP_R = .200f, HEAP_Y = .86f, HEAP_RE = .93f;
static const V3 PILE[HEAP] = {{.000f, 1.130f, .000f}, {.030f, 1.130f, .360f}, {.000f, 1.130f, -.330f}, {.360f, 1.130f, .000f}, {-.330f, 1.130f, .000f}, {-.360f, 1.130f, -.210f}, {.540f, 1.301f, -.146f}, {-.557f, 1.307f, -.060f}, {.321f, 1.310f, -.459f}, {-.151f, 1.313f, .539f}, {-.461f, 1.316f, .318f}, {.227f, 1.319f, .512f}, {-.391f, 1.322f, -.401f}, {-.050f, 1.325f, -.558f}, {.507f, 1.328f, .239f}, {-.177f, 1.518f, .200f}, {-.185f, 1.519f, -.181f}, {.197f, 1.527f, -.182f}, {.199f, 1.536f, .190f}};
static const int PILE_TYPE[HEAP] = {4, 9, 1, 12, 6, 10, 0, 3, 8, 7, 2, 11, 5, 17, 19, 14, 15, 18, 16};
constexpr float YAW = .62f; // 문장이 보는 사람 쪽을 향하게 몸을 돌린 각

inline void drawTray(const Cam& cam, const M4& I) {
  float hole[HOLES][4] = {}, glow[HOLES][4] = {}, col[HOLES][4] = {}, x[HAND], y[HAND], show[HAND];
  for (int i = 0; i < HAND; i++) {
    const Held& h = hand[i];
    float e = h.move * h.move * (3 - 2 * h.move), home = (i - 2.5f) * PITCH;
    x[i] = mixf(h.from, h.x, e), show[i] = h.type < 0 ? 0 : h.k * (1 - h.away);
    y[i] = ORB_Y + h.drop + .16f * h.sel + .055f * h.hov * (1 - h.sel) + .16f * sinf(PI * h.move) * (h.move < 1) + .010f * h.sel * sinf(now * 3.2f);
    hole[i][0] = home, hole[i][1] = SOCK_Z, hole[i][3] = y[i];
    hole[i][2] = show[i] * (1 - .55f * clampf((y[i] - ORB_Y) * 4, 0, 1)) * (fabsf(x[i] - home) < .2f ? 1.f : 0.f);
    if (h.type >= 0) for (int k = 0; k < 3; k++) col[i][k] = tint[h.type][k] * (1 - .55f * h.lock);
    glow[i][0] = 1, glow[i][1] = .5f, glow[i][2] = .1f, glow[i][3] = 1.35f * h.sel + .30f * h.hov;
  }
  hole[6][3] = -9;
  common(pMesh, cam, I), putHoles(pMesh, hole, glow, col), still(pMesh);
  mTray.draw(1);
  glEnable(GL_BLEND), common(pOrb, cam, I), glBindVertexArray(emptyVao);
  if (orbTex)
    for (int i = 0; i < HAND; i++) {
      const Held& h = hand[i];
      if (show[i] < .01f) continue;
      glUniform1f(pOrb.u[U_Gray], h.lock);
      const float* t = tint[h.type];
      sprite(0, {x[i], y[i], SOCK_Z}, ORB_R * (.7f + .3f * h.k), show[i], t[0] + .4f * h.sel, t[1] + .3f * h.sel, t[2] + .2f * h.sel, .30f * h.sel + .16f * h.hov, h.type);
    }
  glUniform1f(pOrb.u[U_Gray], 0), glDepthMask(0);
  for (int i = 0; i < HAND; i++)
    if (hand[i].sel > .01f) sprite(1, {x[i], y[i], SOCK_Z}, .42f, 1, 1.f, .60f, .20f, .30f * hand[i].sel);
  glDepthMask(1), glDisable(GL_BLEND);
}
inline void drawRow(int r, const Cam& cam, const M4& I) {
  Row& w = rows[r];
  bool seating = r == seatRow;
  float dp = seating ? dip() : 0, hole[HOLES][4] = {}, col[HOLES][4] = {};
  M4 T = I;
  T.m[13] = -dp;
  for (int i = 0; i < HOLES; i++) {
    hole[i][3] = -9;
    if (i >= SLOTS) continue;
    const Orb& o = w.orb[i];
    V3 c = slotAt(i);
    hole[i][0] = c.x, hole[i][1] = c.z, hole[i][2] = o.type < 0 ? 0 : o.k * (1 - .6f * clampf(o.y * 3, 0, 1)), hole[i][3] = ORB_Y + o.y - dp;
    if (o.type >= 0) for (int k = 0; k < 3; k++) col[i][k] = tint[o.type][k];
  }
  auto fx = [&](const Prog& p) {
    putHoles(p, hole, w.hi, col), still(p);
    if (!seating) return;
    float go = span(.70f, .98f), from = slotAt(seatSlot).x - RING_R; // 기운이 홈에서 얼굴 쪽으로 흘러든다
    if (go > 0 && go < 1) glUniform4f(p.u[U_Run], mixf(from, -1.21f, easeIO(go)), mixf(from, -1.21f, easeIO(go - .38f)), 0, 1);
    glUniform4f(p.u[U_Ring], 0, 0, span(.88f, .92f) * (1 - span(.92f, 1.24f)), 0), glUniform3f(p.u[U_Glow], seatGlow.x, seatGlow.y, seatGlow.z);
  };
  common(pMesh, cam, T), fx(pMesh), mRow.draw(1);
  static Inst q[SLOTS * 6];
  int n = 0;
  for (int h = 0; h < SLOTS; h++)
    for (int i = 0; i < 6; i++) q[n++] = {{slotAt(h).x, slotAt(h).z, (i + .5f) * PI / 3 + w.claw[h].twist, w.claw[h].open}, {w.claw[h].ext, (float)h, 0, 0}, {0, 0, 0, 0}, {0, 0, 0, 0}};
  mClaw.fill(q, n);
  common(pClaw, cam, T), fx(pClaw), mClaw.draw(n);
  if (!orbTex) return;
  glEnable(GL_BLEND), common(pOrb, cam, I), glBindVertexArray(emptyVao);
  for (int h = 0; h < SLOTS; h++) {
    const Orb& o = w.orb[h];
    if (o.type < 0) continue;
    const float* t = tint[o.type];
    sprite(0, {slotAt(h).x, ORB_Y + o.y - dp, 0}, ORB_R * (.7f + .3f * o.k), o.k, t[0], t[1], t[2], w.hi[h][3] * .12f, o.type);
  }
  glDisable(GL_BLEND);
}
inline void drawPouch(const Cam& cam, const M4& I) {
  common(pOrb, cam, I), glBindVertexArray(emptyVao), glEnable(GL_BLEND), glDepthMask(0);
  sprite(3, {0, 0, .10f}, 1.95f, .9f);
  if (bagHi > .01f) sprite(1, {0, .02f, 0}, 2.0f, 1, 1.f, .56f, .20f, .20f * bagHi * (.8f + .2f * sinf(now * 2.8f)));
  glDepthMask(1), glDisable(GL_BLEND);
  float none[HOLES][4] = {};
  for (float(&h)[4] : none) h[3] = -9;
  common(pMesh, cam, I), putHoles(pMesh, none, none, none), still(pMesh);
  glUniform4f(pMesh.u[U_Ring], 0, 0, 0, .35f * bagHi);
  mDish.draw(1);
  common(pBag, cam, I);
  glUniform4f(pBag.u[U_Bag], bagOpen, bagPress, bagGlow, YAW);
  mBag.draw(1);
  if (!orbTex) return;
  common(pOrb, cam, I), glBindVertexArray(emptyVao), glEnable(GL_BLEND);
  // 수북한 구슬: 뒤에서 앞으로 그린다. 입구가 열리면 가운데가 갈라져 뽑히는 구슬이 나올 틈이 생긴다
  int ord[HEAP];
  V3 at[HEAP];
  for (int i = 0; i < HEAP; i++) {
    const V3& p = PILE[i];
    float in = i < LOW ? 0.f : clampf(1.9f - sqrtf(p.x * p.x + p.z * p.z) * 3.6f, 0, 1), k = 1 + bagOpen * (.17f + .52f * in);
    at[i] = {p.x * k, p.y * (1 - .13f * bagPress) + bagOpen * (.05f * in - .03f) + .05f * fmaxf(-bagPress, 0) * (1 + sinf(i * 2.4f)), p.z * k};
  }
  V4 e4 = {cam.R.m[0] * cam.eye.x + cam.R.m[1] * cam.eye.y + cam.R.m[2] * cam.eye.z, cam.R.m[4] * cam.eye.x + cam.R.m[5] * cam.eye.y + cam.R.m[6] * cam.eye.z, cam.R.m[8] * cam.eye.x + cam.R.m[9] * cam.eye.y + cam.R.m[10] * cam.eye.z, 1};
  V3 eye = {e4.x, e4.y, e4.z};
  for (int i = 0; i < HEAP; i++) {
    int j = i;
    for (float d = len(at[i] - eye); j > 0 && len(at[ord[j - 1]] - eye) < d; j--) ord[j] = ord[j - 1];
    ord[j] = i;
  }
  for (int i : ord) {
    const float* t = tint[PILE_TYPE[i]];
    glUniform4f(pOrb.u[U_Heap], HEAP_Y - .06f * bagOpen, HEAP_RE + .06f * bagOpen, .55f * sinf(i * 2.4f + .6f), 1);
    sprite(0, at[i], HEAP_R, 1, t[0] + bagGlow * .5f, t[1] + bagGlow * .3f, t[2] + bagGlow * .1f, .06f + .30f * bagGlow, PILE_TYPE[i]);
  }
  glUniform4f(pOrb.u[U_Heap], 0, 0, 0, 0), glDepthMask(0);
  sprite(1, {0, 1.50f, 0}, .95f, 1, 1.f, .56f, .22f, .08f + .04f * sinf(now * 1.7f) + .30f * bagGlow + .08f * bagHi);
  glDepthMask(1), glDisable(GL_BLEND);
}
/** 한 장. 움직이는 중이면 1 */
EXPORT(frame) int frame(float dt, int pw, int ph) {
  bool go = step(dt);
  glBindFramebuffer(GL_FRAMEBUFFER, 0), glViewport(pw, ph);
  glDepthMask(1), glClear(0, 0, 0, 0, GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
  const int t[] = {orbTex, tileTex, signTex};
  for (int i = 0; i < 3; i++) glActiveTexture(i), glBindTexture(GL_TEXTURE_2D, t[i]);
  glDisable(GL_CULL_FACE), glDisable(GL_BLEND), glEnable(GL_DEPTH_TEST), glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA);
  M4 I = M4::zero();
  I.m[0] = I.m[5] = I.m[10] = I.m[15] = 1;
  for (int i = 0; i < 2 + ROWS; i++) {
    if (items[i].cx < -9000) continue;
    dim = dims[i];
    if (i == 0) drawPouch(items[i].cam, I);
    else if (i == 1) drawTray(items[i].cam, I);
    else drawRow(i - 2, items[i].cam, I);
  }
  return go ? 1 : 0;
}

// ================================================================ 화면 자리
/** 구슬 더미 가운데의 틈 (뽑히는 구슬이 솟고, 파는 구슬이 들어가는 곳) */
inline V3 gap(float a, float r) { return {sinf(a) * r, 1.46f * (1 - .13f * bagPress), cosf(a) * r}; }
constexpr int RIM = 41;
static float at[HAND * 3 + ROWS * (SLOTS + 1) * 3 + 12 + RIM * 2];
/** 화면 px: 받침의 홈마다 x, y, 반지름 / 장착판마다 홈 셋과 얼굴의 x, y, 반지름 / 주머니 상자 x0, y0, x1, y1 / 구슬 더미의 틈 x, y, 구슬 하나의 반지름 / 명패 x0, y0, x1, y1 / 빈칸 / 틈의 앞쪽 가장자리 점들 */
EXPORT(desk_places) float* places() {
  float* q = at;
  auto spot = [&](const Cam& c, V3 p, float r) {
    V3 rt = {c.R.m[0], c.R.m[4], c.R.m[8]};
    V2 a = onScreen(c, p), b = onScreen(c, p + rt * r);
    *q++ = a.x * W, *q++ = a.y * H, *q++ = (b.x - a.x) * W;
  };
  for (int i = 0; i < HAND; i++) spot(items[1].cam, {(i - 2.5f) * PITCH, ORB_Y, SOCK_Z}, ORB_R);
  for (int r = 0; r < ROWS; r++) {
    for (int n = 0; n < SLOTS; n++) spot(items[2 + r].cam, slotAt(n) + V3{0, ORB_Y, 0}, ORB_R);
    spot(items[2 + r].cam, {-1.50f, .080f, .025f}, .300f);
  }
  const Cam& c = items[0].cam;
  float* o = q;
  auto box = [&](float* k, V3 p) { V2 s = onScreen(c, p); s.x *= W, s.y *= H, k[0] = fminf(k[0], s.x), k[1] = fminf(k[1], s.y), k[2] = fmaxf(k[2], s.x), k[3] = fmaxf(k[3], s.y); };
  o[0] = o[1] = o[7] = o[8] = 1e6f, o[2] = o[3] = o[9] = o[10] = -1e6f;
  for (int i = 0; i < 16; i++) { float a = i * PI / 8; box(o, {sinf(a) * 1.285f, .02f, cosf(a) * 1.285f}), box(o, {sinf(a) * .60f, 1.62f, cosf(a) * .60f}); }
  q = o + 4, spot(c, gap(0, 0), HEAP_R);
  for (int i = 0; i < 4; i++) box(o + 7, {(i & 1 ? 1.f : -1.f) * 1.15f, .150f + (i & 2 ? .130f : -.130f), 1.415f + (i & 2 ? -.133f : .133f)});
  for (int i = 0; i < RIM; i++) { V2 s = onScreen(c, gap(((float)i / (RIM - 1) - .5f) * PI, .30f)); o[12 + i * 2] = s.x * W, o[13 + i * 2] = s.y * H; }
  return at;
}
