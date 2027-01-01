// 그리기 (js/render.js 를 옮긴 것). 셰이더와 모양은 꾸러미의 것을 그대로 쓴다
#include "render.hpp"
#include "window.hpp"

namespace R {
Gfx gfx;

namespace {
constexpr double TILE = 1.2;
struct Part { GLsizei off = 0, n = 0; double lo[3]{1e9, 1e9, 1e9}, hi[3]{-1e9, -1e9, -1e9}; };
struct Mesh { string name; GLuint vao = 0, inst = 0; GLsizei n = 0, solid = 0; vector<std::array<Part, 3>> parts; vector<float> data; int k = 0, foes = 0; bool neck = false; };
struct Hero { GLuint vao = 0, inst = 0, skin[3]{}; double size = 1, px = 0; vector<std::pair<int, int>> parts; float data[12 * 16]{}; int k = 0, foes = 0; };
struct Quads { vector<float> a = vector<float>(MAXQ * IF); int n = 0; } flat, bill;

std::unordered_map<string, Program> programs;
vector<Mesh> meshes;
std::unordered_map<string, int> meshAt;
vector<Hero> heroes;
vector<Light> lights;
vector<double> lodStep;
vector<int> small, movers, necks, woods; // woods: 숲. 땅과 함께 그린다
int envMesh = -1, glassMesh = -1;
GLuint boneTex = 0, fxVao = 0, fxBuf = 0, empty = 0, floorVao = 0, lidVao = 0, backVao = 0;
GLsizei floorN = 0, lidN = 0;
vector<float> boneBuf(BONES * 12 * ROWS);
int boneK = 0;
double night = 0, glow = 1;
Lamp lamp;
int reachW = 64, reachH = 48;
double reachX = 95, reachZ = 53.5;
vector<u16> reach;
struct { Tex A, B, hash, place, stain, reach, orb, main, refl, shadow, still; vector<Tex> bloom; GLuint rbC = 0, rbD = 0, rbR = 0; } T;
struct { GLuint msaa = 0, main = 0, refl = 0, shadow = 0, still = 0; vector<GLuint> bloom; } F;
struct { bool shadow = false, refl = false; } bare;                // 꺼 둔 그림을 한 번 비웠는지
struct { bool ok = false; M4 VP; double t = 0, x = 0, z = 0; } still; // 움직이지 않는 땅의 그림자를 마지막으로 그린 때와 자리
struct { bool ok = false; M4 VP; double t = 0, cast = 0, echo = 0; } lap; // 그림자와 비친 모습을 마지막으로 새로 그린 때
const V3 KEY = norm({-0.46, 0.86, -0.34});

void full() { glBindVertexArray(empty), glDrawArrays(GL_TRIANGLES, 0, 3); }

// ------------------------------------------------ 준비
/** WebGL 의 셰이더를 그대로 쓴다. 첫 줄의 판 번호만 데스크톱의 것으로 바꾼다 */
GLuint shader(GLenum type, const string &code) {
  const string head = "#version 430 core\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DShadow;\n"
                      "float pow0(float x,float y){ return fract(y)!=0.?pow(max(x,0.),y):mod(y,2.)==0.?pow(abs(x),y):sign(x)*pow(abs(x),y); }\n"
                      "vec2 pow0(vec2 x,vec2 y){ return pow(max(x,0.),y); } vec3 pow0(vec3 x,vec3 y){ return pow(max(x,0.),y); }\n#define pow pow0\n"; // 음수의 거듭제곱은 드라이버마다 달라서, 흰 점이 생기지 않게 정해 둔다
  const GLuint s = glCreateShader(type);
  const char *p[2] = {head.c_str(), code.c_str()};
  glShaderSource(s, 2, p, nullptr), glCompileShader(s);
  return s;
}
void compile(const Json &list, const Json &floorMap) {
  vector<float> isle, spans, gate;
  for (const auto &v : floorMap["isle"].arr) isle.push_back((float)v.n());
  for (const auto &v : floorMap["span"].arr) spans.push_back((float)v.n());
  for (const auto &v : floorMap["gate"].arr) gate.push_back((float)v.n());
  struct Job { string name; GLuint p, v, f; };
  vector<Job> jobs;
  if (const auto many = (void(APIENTRY *)(GLuint))(void *)wglGetProcAddress("glMaxShaderCompilerThreadsKHR")) many(~0u); // 결과를 묻기 전까지 드라이버가 여러 가닥에서 한꺼번에 만든다
  for (const auto &q : list.arr) {
    const string &name = q["name"].str;
    Job j{name, glCreateProgram(), shader(GL_VERTEX_SHADER, q["vs"].str), shader(GL_FRAGMENT_SHADER, q["fs"].str)};
    glAttachShader(j.p, j.v), glAttachShader(j.p, j.f), glLinkProgram(j.p);
    jobs.push_back(j);
  }
  for (const auto &j : jobs) {
    GLint ok = 0, n = 0;
    glGetProgramiv(j.p, GL_LINK_STATUS, &ok);
    if (!ok) { char log[2048] = ""; for (GLuint s : {j.v, j.f}) if (GLint fine = 0; glGetShaderiv(s, GL_COMPILE_STATUS, &fine), !fine && !*log) glGetShaderInfoLog(s, sizeof log, nullptr, log); if (!*log) glGetProgramInfoLog(j.p, sizeof log, nullptr, log); throw std::runtime_error("셰이더 " + j.name + ": " + log); }
    glDeleteShader(j.v), glDeleteShader(j.f);
    Program &p = programs[j.name];
    p.id = j.p;
    glGetProgramiv(j.p, GL_ACTIVE_UNIFORMS, &n);
    for (GLint i = 0; i < n; i++) {
      char name[128];
      GLint size;
      GLenum type;
      glGetActiveUniform(j.p, i, sizeof name, nullptr, &size, &type, name);
      string key = name;
      if (const auto b = key.find("[0]"); b != string::npos) key.resize(b);
      p.u[key] = glGetUniformLocation(j.p, name);
    }
    p.use();
    p.i1("uHash", 7);
    if (p.at("uIsle") >= 0) glUniform4fv(p.at("uIsle"), (GLsizei)isle.size() / 4, isle.data()), glUniform2fv(p.at("uSpan"), (GLsizei)spans.size() / 2, spans.data()), glUniform2fv(p.at("uGate"), (GLsizei)gate.size() / 2, gate.data());
  }
}
/** 넓은 땅은 네모 칸으로 나누어, 화면에 드는 칸만 그린다. 칸 안에서는 바닥 위, 바닥 아래, 구멍이 뚫리는 것(차원문과 폭포)의 차례로 모은다 */
vector<std::array<Part, 3>> tiles(const float *v, vector<u32> &idx, double size = 13) {
  struct Cell { std::array<vector<u32>, 3> list; std::array<Part, 3> part; };
  vector<std::pair<double, Cell>> cells;
  std::unordered_map<int, size_t> where;
  const auto at = [&](size_t k, int o) { return (double)v[idx[k] * 11 + o]; };
  for (size_t k = 0; k < idx.size(); k += 3) {
    const double key = std::floor((at(k, 0) + at(k + 1, 0) + at(k + 2, 0)) / 3 / size) * 1000 + std::floor((at(k, 2) + at(k + 1, 2) + at(k + 2, 2)) / 3 / size);
    const auto [f, fresh] = where.try_emplace((int)key, cells.size());
    if (fresh) cells.push_back({key, {}});
    Cell &c = cells[f->second].second;
    const double m = jround(at(k, 8));
    const int g = m == 23 || m == 33 ? 2 : std::max({at(k, 1), at(k + 1, 1), at(k + 2, 1)}) > 0 ? 0 : 1;
    for (int q = 0; q < 3; q++) {
      c.list[g].push_back(idx[k + q]);
      for (int o = 0; o < 3; o++) { const double x = at(k + q, o); c.part[g].lo[o] = std::min(c.part[g].lo[o], x), c.part[g].hi[o] = std::max(c.part[g].hi[o], x); }
    }
  }
  std::stable_sort(cells.begin(), cells.end(), [](const auto &a, const auto &b) { return a.first < b.first; });
  vector<std::array<Part, 3>> out;
  GLsizei off = 0;
  for (auto &[key, c] : cells) {
    for (int g = 0; g < 3; g++) std::copy(c.list[g].begin(), c.list[g].end(), idx.begin() + off), c.part[g].off = off, c.part[g].n = (GLsizei)c.list[g].size(), off += c.part[g].n;
    out.push_back(c.part);
  }
  return out;
}
/** 다리: 펄럭이는 천(재질 0)만 뒤로 모으고, 나머지는 땅과 함께 그린다. 돌려주는 값은 천이 시작하는 번호 */
GLsizei solids(const float *v, vector<u32> &idx) {
  vector<u32> cloth, rest;
  for (size_t k = 0; k < idx.size(); k += 3) { auto &to = jround(v[idx[k] * 11 + 8]) == 0 ? cloth : rest; to.insert(to.end(), {idx[k], idx[k + 1], idx[k + 2]}); }
  const GLsizei n = (GLsizei)rest.size();
  rest.insert(rest.end(), cloth.begin(), cloth.end()), idx = std::move(rest);
  return n;
}
void upload(const Pack &pack, const string &name) {
  const auto v = pack.get("mesh/" + name + ".v"), raw = pack.get("mesh/" + name + ".i");
  vector<u32> idx(raw.size() / 4);
  std::memcpy(idx.data(), raw.data(), raw.size());
  Mesh m;
  m.name = name, m.neck = name.rfind("neck", 0) == 0;
  if (name == "env") m.parts = tiles((const float *)v.data(), idx);
  if (m.neck) m.solid = solids((const float *)v.data(), idx);
  GLuint b[3];
  glGenVertexArrays(1, &m.vao), glBindVertexArray(m.vao), glGenBuffers(3, b);
  glBindBuffer(GL_ARRAY_BUFFER, b[0]), glBufferData(GL_ARRAY_BUFFER, v.size(), v.data(), GL_STATIC_DRAW);
  const int at[4][3] = {{0, 3, 0}, {1, 3, 12}, {2, 2, 24}, {3, 3, 32}};
  for (const auto &[l, n, o] : at) glEnableVertexAttribArray(l), glVertexAttribPointer(l, n, GL_FLOAT, GL_FALSE, 44, (void *)(size_t)o);
  glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, b[1]), glBufferData(GL_ELEMENT_ARRAY_BUFFER, idx.size() * 4, idx.data(), GL_STATIC_DRAW);
  m.inst = b[2];
  glBindBuffer(GL_ARRAY_BUFFER, m.inst), glBufferData(GL_ARRAY_BUFFER, MAXI * IF * 4, nullptr, GL_DYNAMIC_DRAW);
  for (int k = 0; k < 5; k++) glEnableVertexAttribArray(4 + k), glVertexAttribPointer(4 + k, 4, GL_FLOAT, GL_FALSE, IF * 4, (void *)(size_t)(k * 16)), glVertexAttribDivisor(4 + k, 1);
  m.n = (GLsizei)idx.size(), m.data.resize(MAXI * IF);
  const int id = (int)meshes.size();
  meshAt[name] = id;
  if (name == "env") envMesh = id;
  else if (name == "glass") glassMesh = id;
  else if (m.neck && m.solid) necks.push_back(id);
  else if (name.rfind("wood", 0) == 0) woods.push_back(id);
  else if (name == "minion" || name == "sword" || name == "dagger" || name == "staff") {}
  else movers.push_back(id);
  meshes.push_back(std::move(m));
}
/** 눌러 둔 그림(BC7, 법선은 BC5)을 작은 것까지 모두 올린다. 앞의 4바이트가 크기 */
GLuint skin(const vector<u8> &d, int kind) {
  GLuint t;
  int n = d[0] | d[1] << 8, l = 0;
  glGenTextures(1, &t), bindTex(0, t);
  for (size_t o = 4; o < d.size(); l++) { const int w = std::max(1, n >> l), z = ((w + 3) / 4) * ((w + 3) / 4) * 16; glCompressedTexImage2D(GL_TEXTURE_2D, l, kind == 0 ? GL_COMPRESSED_SRGB_ALPHA_BPTC_UNORM : kind == 1 ? GL_COMPRESSED_RG_RGTC2 : GL_COMPRESSED_RGBA_BPTC_UNORM, w, w, 0, z, &d[o]), o += z; }
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAX_LEVEL, l - 1), glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR), glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE), glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE), glTexParameterf(GL_TEXTURE_2D, ANISOTROPY, 4);
  return t;
}
void hatch(const Pack &pack, const Json &d) {
  const string &id = d["id"].str;
  const auto v = pack.get("hero/" + id + ".v"), i = pack.get("hero/" + id + ".i");
  Hero h;
  h.size = d["size"].n();
  for (const auto &p : d["parts"].arr) h.parts.emplace_back(p[0].i(), p[1].i());
  GLuint b[3];
  glGenVertexArrays(1, &h.vao), glBindVertexArray(h.vao), glGenBuffers(3, b);
  glBindBuffer(GL_ARRAY_BUFFER, b[0]), glBufferData(GL_ARRAY_BUFFER, v.size(), v.data(), GL_STATIC_DRAW);
  struct { int l, n; GLenum t; GLboolean norm; size_t o; } at[] = {{0, 3, GL_SHORT, GL_TRUE, 0}, {1, 2, GL_UNSIGNED_BYTE, GL_FALSE, 6}, {2, 4, GL_BYTE, GL_TRUE, 8}, {3, 2, GL_SHORT, GL_TRUE, 12}};
  for (const auto &a : at) glEnableVertexAttribArray(a.l), glVertexAttribPointer(a.l, a.n, a.t, a.norm, 20, (void *)a.o);
  glEnableVertexAttribArray(9), glVertexAttribIPointer(9, 4, GL_UNSIGNED_BYTE, 20, (void *)16);
  glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, b[1]), glBufferData(GL_ELEMENT_ARRAY_BUFFER, i.size(), i.data(), GL_STATIC_DRAW);
  if (d["tex"]) for (int k = 0; k < 3; k++) h.skin[k] = skin(pack.get("hero/" + id + "." + "cnm"[k]), k);
  h.inst = b[2];
  glBindBuffer(GL_ARRAY_BUFFER, h.inst), glBufferData(GL_ARRAY_BUFFER, sizeof h.data, nullptr, GL_DYNAMIC_DRAW);
  for (int k = 0; k < 4; k++) glEnableVertexAttribArray(4 + k), glVertexAttribPointer(4 + k, 4, GL_FLOAT, GL_FALSE, 64, (void *)(size_t)(k * 16)), glVertexAttribDivisor(4 + k, 1);
  heroes.push_back(std::move(h));
}
/** 바닥돌과 무늬를 한 번 굽는다. 대리석과 금 줄눈은 원본 판의 재질 그대로다 */
void bake(const Json &meta) {
  const int N = 2048, HN = meta["HASH_N"].i();
  glDisable(GL_DEPTH_TEST), glDisable(GL_BLEND);
  const auto paint = [](const Tex &t, const char *p) { GLuint f = makeFbo({t.id}); glViewport(0, 0, t.w, t.h), programs[p].use(), full(), glDeleteFramebuffers(1, &f); };
  glActiveTexture(GL_TEXTURE0);
  T.A = makeTex(N, N, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR_MIPMAP_LINEAR, GL_REPEAT), T.B = makeTex(N, N, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR_MIPMAP_LINEAR, GL_REPEAT);
  Tex tmp = makeTex(N, N, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_NEAREST, GL_REPEAT, GL_NEAREST);
  // 무늬 값, 바닥의 칸마다 놓인 문양, 바닥돌의 얼룩. 7번과 8번과 10번 자리는 이 셋만 쓴다
  T.hash = makeTex(HN, HN, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_NEAREST, GL_REPEAT, GL_NEAREST), paint(T.hash, "hash");
  T.place = makeTex(meta["PLACE_N"][0].i(), meta["PLACE_N"][1].i(), GL_R8, GL_RED, GL_UNSIGNED_BYTE, GL_NEAREST, GL_CLAMP_TO_EDGE, GL_NEAREST), paint(T.place, "place");
  T.stain = makeTex(512, 288, GL_R8, GL_RED, GL_UNSIGNED_BYTE), paint(T.stain, "stain");
  bindTex(7, T.hash.id), bindTex(8, T.place.id), bindTex(10, T.stain.id);
  glViewport(0, 0, N, N);
  GLuint f1 = makeFbo({T.A.id, tmp.id});
  programs["bake"].use(), full();
  GLuint f2 = makeFbo({T.B.id});
  programs["bake2"].use(), bindTex(0, tmp.id), programs["bake2"].i1("uT", 0), full();
  for (GLuint t : {T.A.id, T.B.id}) bindTex(0, t), glGenerateMipmap(GL_TEXTURE_2D), glTexParameterf(GL_TEXTURE_2D, ANISOTROPY, 8);
  glDeleteFramebuffers(1, &f1), glDeleteFramebuffers(1, &f2), glDeleteTextures(1, &tmp.id);
}
GLuint positions(const vector<float> &list) {
  GLuint vao, b;
  glGenVertexArrays(1, &vao), glBindVertexArray(vao), glGenBuffers(1, &b), glBindBuffer(GL_ARRAY_BUFFER, b);
  glBufferData(GL_ARRAY_BUFFER, list.size() * 4, list.data(), GL_STATIC_DRAW);
  glEnableVertexAttribArray(0), glVertexAttribPointer(0, 3, GL_FLOAT, GL_FALSE, 0, nullptr);
  return vao;
}
/** 대륙의 바닥 (가운데 대륙은 원판의 우물만큼 비어 있다) 과 그 아래 구름 바다 */
void grounds(const Json &meta) {
  constexpr int N = 80;
  const double wellR = meta["WELL_R"].n(), holeR = meta["HOLE_R"].n();
  vector<float> f, id;
  int k = 0;
  for (const auto &s : meta["ISLES"].arr) {
    const double r0 = s["kind"].str == "moon" ? wellR : 0, r1 = s["r"].n(), x = s["x"].n(), z = s["z"].n();
    const auto put = [&](double r, int i) { f.push_back((float)(x + std::sin((i * TAU) / N) * r)), f.push_back(0), f.push_back((float)(z + std::cos((i * TAU) / N) * r)), id.push_back((float)k); };
    for (int i = 0; i < N; i++) { put(r0, i), put(r1, i), put(r1, i + 1); if (r0) put(r0, i), put(r1, i + 1), put(r0, i + 1); }
    k++;
  }
  floorVao = positions(f), floorN = (GLsizei)f.size() / 3;
  GLuint b;
  glGenBuffers(1, &b), glBindBuffer(GL_ARRAY_BUFFER, b), glBufferData(GL_ARRAY_BUFFER, id.size() * 4, id.data(), GL_STATIC_DRAW);
  glEnableVertexAttribArray(1), glVertexAttribPointer(1, 1, GL_FLOAT, GL_FALSE, 0, nullptr);
  vector<float> w;
  const auto at = [&](double r, int i) { w.push_back((float)(std::sin((i * TAU) / N) * r)), w.push_back(0), w.push_back((float)(std::cos((i * TAU) / N) * r)); };
  for (int i = 0; i < N; i++) at(holeR, i), at(wellR, i), at(wellR, i + 1), at(holeR, i), at(wellR, i + 1), at(holeR, i + 1);
  lidVao = positions(w), lidN = (GLsizei)w.size() / 3;
  backVao = positions({-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, -1, 1, 0, 1, -1, 0, 1});
}

/** 그림자 그림을 만든다 */
void shade() {
  const int n = gfx.shadow ? gfx.shadow : 16;
  bare.shadow = false, still.ok = false;
  for (auto [t, f] : {std::pair{&T.shadow, &F.shadow}, std::pair{&T.still, &F.still}}) {
    if (t->id) glDeleteFramebuffers(1, f), glDeleteTextures(1, &t->id);
    glActiveTexture(GL_TEXTURE3);
    *t = makeTex(n, n, GL_DEPTH_COMPONENT24, GL_DEPTH_COMPONENT, GL_UNSIGNED_INT);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_MODE, GL_COMPARE_REF_TO_TEXTURE), glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_FUNC, GL_LEQUAL);
    glGenFramebuffers(1, f), glBindFramebuffer(GL_FRAMEBUFFER, *f), glFramebufferTexture2D(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_TEXTURE_2D, t->id, 0);
    const GLenum none = GL_NONE;
    glDrawBuffers(1, &none);
  }
}
int samples = 0; // 점 하나를 나누어 그리는 수
/** 화면 크기에 맞춰 그릴 곳들을 새로 만든다 */
void targets() {
  for (GLuint *f : {&F.msaa, &F.main, &F.refl}) if (*f) glDeleteFramebuffers(1, f), *f = 0;
  for (Tex *t : {&T.main, &T.refl}) if (t->id) glDeleteTextures(1, &t->id), t->id = 0;
  for (auto &t : T.bloom) glDeleteTextures(1, &t.id);
  for (auto &f : F.bloom) glDeleteFramebuffers(1, &f);
  for (GLuint *r : {&T.rbC, &T.rbD, &T.rbR}) if (*r) glDeleteRenderbuffers(1, r), *r = 0;
  GLint most = 0;
  glGetInternalformativ(GL_RENDERBUFFER, GL_RGBA16F, GL_SAMPLES, 1, &most);
  const int n = std::min<int>(gfx.aa, most);
  samples = n;
  const auto rb = [](int samples, GLenum fmt, int w, int h) { GLuint r; glGenRenderbuffers(1, &r), glBindRenderbuffer(GL_RENDERBUFFER, r), glRenderbufferStorageMultisample(GL_RENDERBUFFER, samples, fmt, w, h); return r; };
  T.rbC = rb(n, GL_RGBA16F, W, H), T.rbD = rb(n, GL_DEPTH_COMPONENT24, W, H);
  glGenFramebuffers(1, &F.msaa), glBindFramebuffer(GL_FRAMEBUFFER, F.msaa);
  glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, T.rbC), glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, T.rbD);
  glActiveTexture(GL_TEXTURE0);
  T.main = makeTex(W, H, GL_RGBA16F, GL_RGBA, GL_HALF_FLOAT), F.main = makeFbo({T.main.id});
  const int w2 = W >> 1, h2 = H >> 1;
  T.refl = makeTex(w2, h2, GL_RGBA16F, GL_RGBA, GL_HALF_FLOAT, GL_LINEAR_MIPMAP_LINEAR), F.refl = makeFbo({T.refl.id});
  bare.refl = false, lap.ok = false;
  T.rbR = rb(0, GL_DEPTH_COMPONENT24, w2, h2);
  glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, T.rbR);
  T.bloom.clear(), F.bloom.clear();
  for (int i = 0, w = w2, h = h2; i < 6 && w > 8 && h > 8; i++, w >>= 1, h >>= 1) T.bloom.push_back(makeTex(w, h, GL_RGBA16F, GL_RGBA, GL_HALF_FLOAT)), F.bloom.push_back(makeFbo({T.bloom[i].id}));
}

/** 바닥의 한 점을 중심으로 반지름 r 인 공이 화면에 걸치는지 */
bool near_(double x, double y, double z, double r) {
  if (!cam.ready) return true;
  const M4 &M = cam.VP;
  const double w = M[3] * x + M[7] * y + M[11] * z + M[15], sy = 1 / std::tan(cam.fov / 2), sx = (sy * H) / W;
  return std::fabs(M[0] * x + M[4] * y + M[8] * z + M[12]) < w + r * (sx + 1) && std::fabs(M[1] * x + M[5] * y + M[9] * z + M[13]) < w + r * (sy + 1);
}
/** 적(씨앗이 7 이상)을 앞으로 모아, 테두리는 적에게만 두른다. n = 하나의 크기 */
int foesFirst(float *d, int k, int n) {
  int foes = 0;
  for (int i = 0; i < k; i++) {
    if (d[i * n + 7] < 7) continue;
    float *a = d + i * n, *b = d + foes++ * n;
    if (a != b) std::swap_ranges(a, a + n, b);
  }
  return foes;
}
/** 칸이 VP 가 보는 곳에 드는지. flip 이면 바닥에 비친 모습 */
bool seen(const M4 &VP, const Part &c, bool flip) {
  int out = 63;
  for (int i = 0; i < 8 && out; i++) {
    const double x = i & 1 ? c.hi[0] : c.lo[0], y = (i & 2 ? c.hi[1] : c.lo[1]) * (flip ? -1 : 1), z = i & 4 ? c.hi[2] : c.lo[2];
    const double X = VP[0] * x + VP[4] * y + VP[8] * z + VP[12], Y = VP[1] * x + VP[5] * y + VP[9] * z + VP[13], Z = VP[2] * x + VP[6] * y + VP[10] * z + VP[14], w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
    out &= (X < -w ? 1 : 0) | (X > w ? 2 : 0) | (Y < -w ? 4 : 0) | (Y > w ? 8 : 0) | (Z < -w ? 16 : 0) | (Z > w ? 32 : 0);
  }
  return !out;
}

// ------------------------------------------------ 한 장
void drawMeshes(const vector<int> &list, bool foes = false) {
  for (int k : list) { const Mesh &m = meshes[k]; const int n = foes ? m.foes : m.k; if (n) glBindVertexArray(m.vao), glDrawElementsInstanced(GL_TRIANGLES, m.n, GL_UNSIGNED_INT, nullptr, n); }
}
/** 다리의 단단한 곳만, 또는 천만 */
void drawNecks(bool cloth) {
  for (int k : necks) { const Mesh &m = meshes[k]; const GLsizei n = cloth ? m.n - m.solid : m.solid; if (m.k && n) glBindVertexArray(m.vao), glDrawElementsInstanced(GL_TRIANGLES, n, GL_UNSIGNED_INT, (void *)(size_t)(cloth ? m.solid * 4 : 0), m.k); }
}
/** 숲의 깊이. 잎 사이로 뒤가 비친다. samples = 점 하나를 몇으로 나누어 그리는지. 덮인 만큼만 채운다 */
void drawWoods(const M4 &VP, double time, int samples) {
  const Program &q = programs["woodD"];
  q.use(), q.f1("uTime", time), q.f1("uMirror", 0), q.f1("uHard", samples), q.m4("uVP", VP), drawMeshes(woods);
}
/** 땅에서 보이는 칸만. groups 는 0 바닥 위, 1 바닥 아래, 2 구멍이 뚫리는 것. 이어진 것은 한 번에 그린다 */
void drawLand(const M4 &VP, std::initializer_list<int> groups, bool flip = false) {
  const Mesh &m = meshes[envMesh];
  GLsizei a = 0, b = 0;
  glBindVertexArray(m.vao);
  const auto flush = [&] { if (b > a) glDrawElementsInstanced(GL_TRIANGLES, b - a, GL_UNSIGNED_INT, (void *)(size_t)(a * 4), 1); };
  for (const auto &c : m.parts)
    for (int i : groups) {
      const Part &g = c[i];
      if (!g.n || !seen(VP, g, flip)) continue;
      if (g.off != b) flush(), a = g.off;
      b = g.off + g.n;
    }
  flush();
}
/** 유닛을 모두 그린다. tex 는 구운 그림을 입은 유닛에 쓰는 셰이더. scale 은 1m 가 몇 점으로 그려지는지에 곱하는 값, fixed 가 있으면 그 값. 어긋남이 점의 절반보다 작은 가장 성긴 모양을 쓴다 */
void drawHeroes(const Program &plain, const Program &tex, const M4 &VP, bool mirror, bool foes = false, double scale = 1, double fixed = 0) {
  if (!boneK) return;
  for (const Program *q : {&tex, &plain}) q->use(), q->m4("uVP", VP), q->f1("uMirror", mirror), q->f1("uFill", state.fill), q->i1("uBones", 5), q->i1("uC", 0), q->i1("uN", 1), q->i1("uM", 2);
  bindTex(5, boneTex);
  for (const Hero &m : heroes) {
    const Program &p = m.skin[0] ? tex : plain;
    const int n = foes ? m.foes : m.k;
    if (!n) continue;
    const double px = fixed > 0 ? fixed : m.px * scale;
    size_t l = 0;
    while (l < lodStep.size() && lodStep[l] * px < 0.45) l++;
    if (m.skin[0] && &tex != &plain) for (int k = 0; k < 3; k++) bindTex(k, m.skin[k]);
    p.use(), p.f1("uUvK", m.skin[0] ? 1 : 32767 / 8000.0), p.f1("uSize", m.size), glBindVertexArray(m.vao), glDrawElementsInstanced(GL_TRIANGLES, m.parts[l].second, GL_UNSIGNED_SHORT, (void *)(size_t)(m.parts[l].first * 2), n);
  }
}
void common(const Program &p, double time, const M4 &LVP) {
  p.f3("uEye", cam.eye), p.f3("uKeyDir", KEY), p.m4("uLightVP", LVP);
  p.f1("uTime", time), p.f1("uNight", night), p.f1("uGlow", glow), p.f1("uSide", state.side), p.f1("uShadowPx", 1.0 / (gfx.shadow ? gfx.shadow : 16));
  bindTex(3, T.shadow.id), p.i1("uShadow", 3), bindTex(9, T.reach.id), p.i1("uReach", 9);
  glUniform4fv(p.at("uLP"), 16, lamp.P), glUniform3fv(p.at("uLC"), 16, lamp.C);
}
/** 화면에 가깝고 센 빛 16개를 셰이더가 읽는 모양으로 */
void gather() {
  for (auto &l : lights) l.w = (l.k * l.r) / (1 + std::max(0.0, hypotv(l.x - cam.at.x, (l.z - cam.at.z) * 1.3) - 9) * 0.5);
  std::stable_sort(lights.begin(), lights.end(), [](const Light &a, const Light &b) { return b.w < a.w; });
  lamp.n = std::min<int>(16, (int)lights.size());
  for (int i = 0; i < lamp.n; i++) {
    const Light &l = lights[i];
    const double k = l.k * mix(0.45, 1, glow), p[4] = {l.x, l.y, l.z, l.r};
    for (int q = 0; q < 4; q++) lamp.P[i * 4 + q] = (float)p[q];
    for (int q = 0; q < 3; q++) lamp.C[i * 3 + q] = (float)(l.c[q] * k);
  }
}
/** 맵을 나눈 칸마다 그곳에 닿는 빛을 비트로 적는다. 칠할 때 닿지 않는 빛을 셈하지 않는다 */
void sweep() {
  const int w = reachW, h = reachH;
  const double X = reachX, Z = reachZ, sx = (2 * X) / w, sz = (2 * Z) / h;
  std::fill(reach.begin(), reach.end(), 0);
  const auto a = [](double v, double s, double S, int n) { return (int)clampd(std::floor((v + S) / s), 0, n - 1); };
  for (int i = 0; i < lamp.n; i++) {
    const double x = lamp.P[i * 4], z = lamp.P[i * 4 + 2], r = lamp.P[i * 4 + 3];
    for (int q = a(z - r, sz, Z, h), q1 = a(z + r, sz, Z, h); q <= q1; q++)
      for (int p = a(x - r, sx, X, w), p1 = a(x + r, sx, X, w); p <= p1; p++) {
        const double dx = std::max({p ? p * sx - X - x : -1, p < w - 1 ? x - (p + 1) * sx + X : -1, 0.0}), dz = std::max({q ? q * sz - Z - z : -1, q < h - 1 ? z - (q + 1) * sz + Z : -1, 0.0});
        if (dx * dx + dz * dz <= r * r) reach[q * w + p] |= (u16)(1 << i);
      }
  }
  bindTex(9, T.reach.id), glPixelStorei(GL_UNPACK_ALIGNMENT, 2), glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, w, h, GL_RED_INTEGER, GL_UNSIGNED_SHORT, reach.data()), glPixelStorei(GL_UNPACK_ALIGNMENT, 4);
}

// 느린 기기에서는 해상도를 스스로 낮춘다. 장면이 정말로 늦게 나올 때만 낮추고, 그래픽카드가 쓴 시간도 함께 본다
double slow = 0, calmT = 0;
int rises = 0;
GLuint asked = 0;
bool waiting = false, running = false;
void clock(bool begin) {
  if (!asked) glGenQueries(1, &asked);
  if (!begin) { if (running) glEndQuery(GL_TIME_ELAPSED), running = false, waiting = true; return; }
  if (waiting) {
    GLuint done = 0;
    glGetQueryObjectuiv(asked, GL_QUERY_RESULT_AVAILABLE, &done);
    if (!done) return;
    GLuint64 ns = 0;
    glGetQueryObjectui64v(asked, GL_QUERY_RESULT, &ns);
    state.gpu = mix(state.gpu < 0 ? 8 : state.gpu, ns / 1e6, 0.1), waiting = false;
  }
  glBeginQuery(GL_TIME_ELAPSED, asked), running = true;
}
} // namespace

const Program &program(const string &name) { return programs.at(name); }
const Tex &orbTex() { return T.orb; }
int mesh(std::string_view name) { const auto f = meshAt.find(string(name)); return f == meshAt.end() ? -1 : f->second; }

void init(const Pack &pack) {
  const Json meta = pack.json("meta.json");
  glPixelStorei(GL_UNPACK_ALIGNMENT, 4);
  glGenVertexArrays(1, &empty);
  compile(meta["programs"], meta["FLOOR_MAP"]);
  bake(meta);
  for (const auto &n : meta["meshes"].arr) upload(pack, n.str);
  for (const char *n : {"minion", "sword", "dagger", "staff"}) small.push_back(mesh(n));
  for (const auto &h : meta["heroes"].arr) hatch(pack, h);
  for (const auto &s : meta["LOD_STEP"].arr) lodStep.push_back(s.n());
  reachW = meta["REACH"]["w"].i(), reachH = meta["REACH"]["h"].i(), reachX = meta["REACH"]["x"].n(), reachZ = meta["REACH"]["z"].n(), reach.assign(reachW * reachH, 0);
  glActiveTexture(GL_TEXTURE0);
  T.reach = makeTex(reachW, reachH, GL_R16UI, GL_RED_INTEGER, GL_UNSIGNED_SHORT, GL_NEAREST, GL_CLAMP_TO_EDGE, GL_NEAREST);
  boneTex = makeTex(BONES * 3, ROWS, GL_RGBA32F, GL_RGBA, GL_FLOAT, GL_NEAREST, GL_CLAMP_TO_EDGE, GL_NEAREST).id;
  grounds(meta);
  glGenVertexArrays(1, &fxVao), glGenBuffers(1, &fxBuf), glBindVertexArray(fxVao), glBindBuffer(GL_ARRAY_BUFFER, fxBuf);
  glBufferData(GL_ARRAY_BUFFER, flat.a.size() * 4, nullptr, GL_DYNAMIC_DRAW);
  for (int k = 0; k < 5; k++) glEnableVertexAttribArray(k), glVertexAttribPointer(k, 4, GL_FLOAT, GL_FALSE, IF * 4, (void *)(size_t)(k * 16)), glVertexAttribDivisor(k, 1);
  shade();
  Wheel::init(pack, meta);
  const Json &d = meta["pictures"]["orb"];
  const auto px = pack.get("pic/orb");
  glActiveTexture(GL_TEXTURE0);
  T.orb = makeTex(d[0].i(), d[1].i(), GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR_MIPMAP_LINEAR, GL_CLAMP_TO_EDGE, GL_LINEAR, px.data()), glGenerateMipmap(GL_TEXTURE_2D);
}

static int outW = 0, outH = 0; // 내보내는 화면의 점. 장면은 이보다 적은 점(W x H)으로 그려 늘릴 수 있다
/** 창의 크기와 화면 배율에 맞춘다. 점의 수에는 한도가 있다 */
void size(double w, double h, double ratio, bool force) {
  static double dpi = 1;
  viewW = w, viewH = h;
  if (ratio > 0) dpi = ratio;
  outW = (int)jround(w * dpi), outH = (int)jround(h * dpi);
  state.dpr = std::min({dpi, 1.5, std::sqrt(2.6e6 / (w * h))}) * state.scale * gfx.res;
  const int nw = std::max(64, (int)jround(w * state.dpr)), nh = std::max(64, (int)jround(h * state.dpr));
  if (nw == W && nh == H && !force) return;
  W = nw, H = nh, targets();
}
void quality(const Gfx &q) {
  const Gfx was = gfx;
  gfx = q, state.scale = 1, slow = calmT = 0, rises = 0;
  if (!T.main.id) return;
  if (gfx.shadow != was.shadow) shade();
  if (gfx.refl != was.refl) bare.refl = false;
  size(viewW, viewH, 0, gfx.aa != was.aa);
}

void inst(int id, const Thing &o) {
  if (id < 0) return;
  Mesh &m = meshes[id];
  if (m.k >= MAXI) return;
  const double v[IF] = {o.x, o.y, o.z, o.s ? o.s : 1, o.c.x, o.c.y, o.c.z, o.seed, o.yaw, o.pitch, o.roll, o.sq ? o.sq : 1, o.flash, o.dz, o.real, o.ghost, o.crown, o.hot, o.kind, o.drag};
  float *d = &m.data[m.k++ * IF];
  for (int i = 0; i < IF; i++) d[i] = (float)v[i];
}
void hero(int k, const Body &o, const float *bones) {
  const double s = o.s ? o.s : 1;
  if (k < 0 || k >= (int)heroes.size()) return;
  Hero &m = heroes[k];
  if (m.k >= 12 || boneK >= ROWS || !near_(o.x, o.y + 1, o.z, 2 + 1.7 * m.size * s)) return; // 2 = 화면 안으로 드리우는 그림자의 길이
  std::memcpy(&boneBuf[boneK * BONES * 12], bones, BONES * 12 * 4);
  const M4 &M = cam.VP;
  m.px = std::max(m.px, (s * H) / (2 * std::tan(cam.fov / 2) * std::max(2.0, M[3] * o.x + M[7] * (o.y + 1) + M[11] * o.z + M[15]))); // 1m 가 화면에서 몇 점인지
  const double v[16] = {o.x, o.y, o.z, s, o.c.x, o.c.y, o.c.z, o.seed, o.flash, o.dz, o.real, o.ghost, (double)boneK++, o.hot, o.y, o.sq ? o.sq : 1};
  float *d = m.data + m.k++ * 16;
  for (int i = 0; i < 16; i++) d[i] = (float)v[i];
}
/** 효과 한 장. mode 0 바닥, 1 화면, 2 두 점. q = [t, seed, a, b], e = 끝점 */
void quad(int mode, int type, double x, double y, double z, double rot, double sx, double sy, V3 c, double a, double q0, double q1, double q2, double q3, double ex, double ey, double ez) {
  if (!(a > 0.002) || flat.n + bill.n >= MAXQ) return;
  Quads &L = mode == 0 ? flat : bill;
  const double v[IF] = {x, y, z, rot, sx, sy, (double)mode, (double)type, c.x, c.y, c.z, a, q0, q1, q2, q3, ex, ey, ez, 0};
  float *d = &L.a[L.n++ * IF];
  for (int i = 0; i < IF; i++) d[i] = (float)v[i];
}
bool near(double x, double y, double z, double r) { return near_(x, y, z, r); }
void light(double x, double y, double z, V3 c, double k, double r) { if (near_(x, y, z, r)) lights.push_back({x, y, z, c, k, r}); }

/** 맵과 그 위의 모든 것을 F.msaa 에 그린다 */
static void scene(const Mood &opt) {
  const double time = opt.time;
  inst(envMesh, {.c = opt.flame, .kind = 2});
  gather(), sweep();
  for (int k : small) meshes[k].foes = foesFirst(meshes[k].data.data(), meshes[k].k, IF);
  for (Hero &m : heroes) m.foes = foesFirst(m.data, m.k, 16);
  for (Mesh &m : meshes) if (m.k) glBindBuffer(GL_ARRAY_BUFFER, m.inst), glBufferSubData(GL_ARRAY_BUFFER, 0, m.k * IF * 4, m.data.data());
  if (boneK) {
    bindTex(5, boneTex), glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, BONES * 3, boneK, GL_RGBA, GL_FLOAT, boneBuf.data());
    for (Hero &m : heroes) if (m.k) glBindBuffer(GL_ARRAY_BUFFER, m.inst), glBufferSubData(GL_ARRAY_BUFFER, 0, m.k * 64, m.data);
  }
  // 땅의 그림자는 1초에 서른 번만 새로 그린다. 화면이 크게 움직였으면 바로
  const double now = nowMs();
  const bool fresh = !still.ok || now - still.t > 32 || hypotv(cam.at.x - still.x, cam.at.z - still.z) > 0.6;
  if (fresh) {
    const double px = 50.0 / (gfx.shadow ? gfx.shadow : 2048);
    const V3 at{jround(cam.at.x / px) * px, 0, jround((cam.at.z - 1.5) / px) * px};
    still.ok = true, still.t = now, still.x = cam.at.x, still.z = cam.at.z, still.VP = mul(ortho(25, 21, 1, 90), lookAt(at + KEY * 38, at, {0, 0, -1}));
  }
  const M4 LVP = still.VP;
  // 그림자와 비친 모습은 1초에 예순 번 남짓이면 충분하다. 화면이 그보다 자주 나올 때는 번갈아 새로 그린다
  const bool brisk = now - lap.t < 11, cast = fresh || !brisk || now - lap.cast > 11.5;
  const bool echo = !lap.ok || !brisk || (now - lap.echo > 11.5 && (!cast || now - lap.echo > 20));
  if (cast) lap.cast = now;
  if (echo) lap.echo = now, lap.VP = cam.VP, lap.ok = true;
  lap.t = now;
  glDisable(GL_BLEND), glEnable(GL_DEPTH_TEST), glDepthFunc(GL_LESS), glDepthMask(GL_TRUE), glDisable(GL_CULL_FACE), glDisable(GL_SCISSOR_TEST);
  // 그림자
  bindTex(3, 0);
  const int n = gfx.shadow ? gfx.shadow : 16;
  const Program &ld = programs["landD"], &pc = programs["piece"], &he = programs["hero"], &ht = programs["heroT"], &hd = programs["heroD"], &hf = programs["heroE"];
  ld.use(), ld.f1("uTime", time), ld.f1("uMirror", 0);
  if (gfx.shadow && cast) {
    glViewport(0, 0, n, n), glEnable(GL_POLYGON_OFFSET_FILL), glPolygonOffset(1.6f, 3);
    if (fresh) glBindFramebuffer(GL_FRAMEBUFFER, F.still), glClear(GL_DEPTH_BUFFER_BIT), ld.m4("uVP", LVP), drawLand(LVP, {0, 1}), drawMeshes(necks), drawWoods(LVP, time, 1);
    glBindFramebuffer(GL_READ_FRAMEBUFFER, F.still), glBindFramebuffer(GL_DRAW_FRAMEBUFFER, F.shadow), glBlitFramebuffer(0, 0, n, n, 0, 0, n, n, GL_DEPTH_BUFFER_BIT, GL_NEAREST);
    glBindFramebuffer(GL_FRAMEBUFFER, F.shadow);
    const Program &de = programs["depth"];
    de.use(), de.f1("uTime", time), de.f1("uMirror", 0), de.m4("uVP", LVP);
    drawMeshes(movers), drawMeshes(small), drawHeroes(hd, hd, LVP, false, false, 1, n / 50.0);
    glDisable(GL_POLYGON_OFFSET_FILL);
  } else if (!gfx.shadow && !bare.shadow) glBindFramebuffer(GL_FRAMEBUFFER, F.shadow), glViewport(0, 0, n, n), glClear(GL_DEPTH_BUFFER_BIT);
  bare.shadow = !gfx.shadow;
  // 바닥에 비친 모습
  bindTex(2, 0);
  glBindFramebuffer(GL_FRAMEBUFFER, F.refl), glViewport(0, 0, W >> 1, H >> 1), glClearColor(0, 0, 0, 0);
  const bool mirror = gfx.refl && echo, wipe = !gfx.refl && !bare.refl;
  if (mirror || wipe) glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
  pc.use(), common(pc, time, LVP), pc.m4("uVP", cam.VP), pc.f1("uMirror", 1);
  if (mirror) drawMeshes(movers), drawMeshes(necks), drawMeshes(small), drawLand(cam.VP, {0, 2}, true);
  if (boneK) { he.use(), common(he, time, LVP), ht.use(), common(ht, time, LVP); if (mirror) drawHeroes(he, ht, cam.VP, true, false, 0.5); }
  bindTex(2, T.refl.id);
  if (mirror || wipe) glGenerateMipmap(GL_TEXTURE_2D), bare.refl = !gfx.refl;
  // 본 장면
  glBindFramebuffer(GL_FRAMEBUFFER, F.msaa), glViewport(0, 0, W, H), glClearColor(0.004f, 0.003f, 0.01f, 1), glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
  const bool wheel = Wheel::S.show;
  const double bright = 1 - 0.55 * night;
  if (wheel) Wheel::body(lamp, LVP, T.shadow.id, bright);
  pc.use(), pc.f1("uMirror", 0), drawMeshes(movers), drawNecks(true);
  // 땅의 깊이를 먼저 깔아, 가려진 바닥과 구조물은 칠하지 않는다
  ld.use(), ld.m4("uVP", cam.VP), glColorMask(0, 0, 0, 0), drawNecks(false), drawLand(cam.VP, {0, 1}), drawWoods(cam.VP, time, samples), glColorMask(1, 1, 1, 1);
  const Program &fl = programs["floor"];
  fl.use(), common(fl, time, LVP), fl.m4("uVP", cam.VP);
  bindTex(0, T.A.id), bindTex(1, T.B.id), bindTex(2, T.refl.id);
  fl.i1("uA", 0), fl.i1("uB", 1), fl.i1("uRefl", 2), fl.i1("uPlace", 8), fl.i1("uStain", 10), fl.m4("uReflVP", lap.VP), fl.f1("uTile", TILE), fl.f1("uAltar", opt.altar), fl.f3("uAltarCol", opt.altarCol);
  glBindVertexArray(floorVao), glDrawArrays(GL_TRIANGLES, 0, floorN);
  const Program &la = programs["land"];
  la.use(), common(la, time, LVP), la.m4("uVP", cam.VP);
  glDepthFunc(GL_LEQUAL), glDepthMask(GL_FALSE), drawNecks(false), drawLand(cam.VP, {0, 1}), glDepthFunc(GL_EQUAL), drawMeshes(woods), glDepthFunc(GL_LESS), glDepthMask(GL_TRUE);
  pc.use(), drawLand(cam.VP, {2});
  const Program &bk = programs["back"];
  bk.use(), bk.m4("uVP", cam.VP), bk.f1("uTime", time), bk.f3("uEye", cam.eye), bk.f1("uNight", night);
  glBindVertexArray(backVao), glDrawArrays(GL_TRIANGLES, 0, 6);
  // 유닛. 적은 조금 부푼 붉은 모습을 먼저 깔아 테두리를 두른다
  glDepthMask(GL_FALSE);
  if (boneK) hf.use(), hf.f1("uGrow", 0.05), drawHeroes(hf, hf, cam.VP, false, true);
  if (std::any_of(small.begin(), small.end(), [](int k) { return meshes[k].foes > 0; })) {
    const Program &pe = programs["pieceE"];
    const double w = 0.088 / std::tan(cam.fov / 2);
    pe.use(), pe.m4("uVP", cam.VP), pe.f1("uTime", time), pe.f1("uMirror", 0);
    for (int i = 0; i < 8; i++) pe.f2("uOff", (std::cos((i * TAU) / 8) * w * H) / W, std::sin((i * TAU) / 8) * w), drawMeshes(small, true);
  }
  glDepthMask(GL_TRUE);
  if (boneK) drawHeroes(he, ht, cam.VP, false);
  pc.use(), drawMeshes(small);
  // 유리
  if (wheel) {
    Wheel::glows(bright);
    const Program &q = programs["lid"];
    q.use(), common(q, time, LVP), q.m4("uVP", cam.VP), bindTex(2, T.refl.id), q.i1("uRefl", 2), q.m4("uReflVP", lap.VP), q.f1("uLid", opt.lid);
    glEnable(GL_BLEND), glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA), glDepthMask(GL_FALSE);
    glBindVertexArray(lidVao), glVertexAttrib1f(1, 0), glDrawArrays(GL_TRIANGLES, 0, lidN), glDepthMask(GL_TRUE), glDisable(GL_BLEND);
  }
  if (meshes[glassMesh].k) {
    pc.use(), glEnable(GL_BLEND), glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA), glDepthMask(GL_FALSE);
    drawMeshes({glassMesh}), glDepthMask(GL_TRUE), glDisable(GL_BLEND);
  }
}
void frame(const Mood &opt, GLuint target) {
  clock(true);
  const double time = opt.time;
  night = opt.night, glow = opt.glow;
  if (opt.veil < 1) scene(opt);
  else glBindFramebuffer(GL_FRAMEBUFFER, F.msaa), glViewport(0, 0, W, H), glEnable(GL_DEPTH_TEST), glDisable(GL_SCISSOR_TEST), glDepthMask(GL_TRUE);
  if (opt.veil >= 1) opt.hall(1);
  // 효과
  if (const int fxN = flat.n + bill.n) {
    glBindBuffer(GL_ARRAY_BUFFER, fxBuf);
    if (flat.n) glBufferSubData(GL_ARRAY_BUFFER, 0, flat.n * IF * 4, flat.a.data());
    if (bill.n) glBufferSubData(GL_ARRAY_BUFFER, flat.n * IF * 4, bill.n * IF * 4, bill.a.data());
    const Program &f = programs["fx"];
    f.use(), glEnable(GL_BLEND), glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA), glDepthMask(GL_FALSE);
    f.m4("uVP", cam.VP), f.f3("uEye", cam.eye), f.f3("uCR", cam.right), f.f3("uCU", cam.up), f.f1("uTime", time), f.f1("uGain", mix(0.35, 1, glow));
    bindTex(0, T.orb.id), f.i1("uOrb", 0);
    glBindVertexArray(fxVao), glDrawArraysInstanced(GL_TRIANGLE_STRIP, 0, 4, fxN), glDepthMask(GL_TRUE), glDisable(GL_BLEND);
  }
  if (opt.veil > 0 && opt.veil < 1) opt.hall(opt.veil); // 넘어가는 동안에는 맵의 불빛까지 함께 덮는다
  glBindFramebuffer(GL_READ_FRAMEBUFFER, F.msaa), glBindFramebuffer(GL_DRAW_FRAMEBUFFER, F.main), glBlitFramebuffer(0, 0, W, H, 0, 0, W, H, GL_COLOR_BUFFER_BIT, GL_NEAREST);
  // 빛 번짐
  glDisable(GL_DEPTH_TEST);
  const Program &dn = programs["down"], &up = programs["up"], &fi = programs["final"];
  const auto &B = T.bloom;
  dn.use(), dn.i1("uT", 0);
  for (size_t i = 0; gfx.bloom && i < B.size(); i++) glBindFramebuffer(GL_FRAMEBUFFER, F.bloom[i]), glViewport(0, 0, B[i].w, B[i].h), bindTex(0, i ? B[i - 1].id : T.main.id), dn.f2("uPx", 0.5 / B[i].w, 0.5 / B[i].h), dn.f1("uFirst", i ? 0 : 1), full();
  up.use(), up.i1("uT", 0), glEnable(GL_BLEND), glBlendFunc(GL_ONE, GL_ONE);
  for (int i = (int)B.size() - 1; gfx.bloom && i > 0; i--) glBindFramebuffer(GL_FRAMEBUFFER, F.bloom[i - 1]), glViewport(0, 0, B[i - 1].w, B[i - 1].h), bindTex(0, B[i].id), up.f2("uPx", 0.5 / B[i].w, 0.5 / B[i].h), up.f1("uK", 0.86), full();
  glDisable(GL_BLEND);
  glBindFramebuffer(GL_FRAMEBUFFER, target), glViewport(0, target ? 0 : Window::lift, outW, outH);
  fi.use(), bindTex(0, T.main.id), bindTex(1, B.empty() ? 0 : B[0].id), fi.i1("uT", 0), fi.i1("uBloom", 1);
  fi.f1("uTime", time), fi.f1("uGray", opt.gray), fi.f1("uHurt", opt.hurt), fi.f1("uShift", opt.shift), fi.f1("uBloomK", gfx.bloom ? 0.32 * glow : 0), fi.f3("uTint", gfx.bloom ? opt.tint : V3{});
  const double tn = std::tan(cam.fov / 2);
  fi.f1("uDark", opt.spots.empty() ? 0 : night), fi.i1("uNS", (int)opt.spots.size());
  if (!opt.spots.empty()) {
    vector<float> s;
    for (const V3 &p : opt.spots) s.insert(s.end(), {(float)p.x, (float)p.y, (float)p.z});
    glUniform3fv(fi.at("uSpot"), (GLsizei)opt.spots.size(), s.data());
    fi.f3("uEye", cam.eye), fi.f3("uF", cam.fwd), fi.f3("uR", cam.right * ((tn * W) / H)), fi.f3("uU", cam.up * tn);
  }
  full();
  clock(false);
  for (Mesh &m : meshes) m.k = 0;
  for (Hero &m : heroes) m.k = 0, m.px = 0;
  boneK = flat.n = bill.n = 0, lights.clear();
}

// ------------------------------------------------ 메뉴에 세우는 유닛 (유닛 고르기)
namespace {
struct { int w = 0, h = 0; Tex out, shadow, reach; GLuint ms = 0, rbC = 0, rbD = 0, f = 0, sh = 0; Program dais, lay; } P;
constexpr int SHADE = 1024; // 그림자 그림의 크기
const V3 FRONT = norm({-0.52, 0.72, 0.62}); // 앞 왼쪽 위에서 비추는 빛
const char *const WHOLE_VS = "out vec2 vUv; void main(){ vUv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.); gl_Position=vec4(vUv*2.-1.,0.,1.); }";
/** 발밑의 둥근 단: 짙은 법랑에 금테를 둘렀다. 깊이에는 윗면만 남겨, 비친 모습이 그 안에만 들게 한다 */
const char *const DAIS_FS = R"(in vec2 vUv; out vec4 o; uniform vec3 uEye,uF,uR,uU,uKey; uniform mat4 uLightVP; uniform sampler2DShadow uShadow; uniform float uOn,uPx,uTime;
const float R0=.95, H=.15;
float shade(vec3 p){ vec4 q=uLightVP*vec4(p,1.); vec3 s=q.xyz/q.w*.5+.5; float v=0.; for(int i=0;i<16;i++) v+=texture(uShadow,vec3(s.xy+vec2(float(i%4)-1.5,float(i/4)-1.5)*uPx*2.4,s.z-.002)); return v/16.; }
float band(float r,float a,float b,float w){ return smoothstep(a-w,a+w,r)*(1.-smoothstep(b-w,b+w,r)); }
vec3 gold(vec3 n,vec3 d){ vec3 r=reflect(d,n); float k=.20+.50*max(dot(n,uKey),0.)+1.5*pow(max(dot(r,uKey),0.),9.)+.50*pow(max(dot(r,normalize(vec3(.8,.35,.2))),0.),6.); return vec3(1.,.62,.27)*k; }
void main(){ vec3 d=normalize(uF+uR*(vUv.x*2.-1.)+uU*(vUv.y*2.-1.)), p=uEye+d*(-uEye.y/min(d.y,-1e-4)); float r=length(p.xz), w=max(fwidth(r)*.75,1e-4), a=atan(p.x,p.z);
  float top=d.y<0.?1.-smoothstep(R0-w,R0+w,r):0., side=0.; vec3 c=vec3(0.), cs=vec3(0.);
  float A=dot(d.xz,d.xz), B=dot(uEye.xz,d.xz), q=B*B-A*(dot(uEye.xz,uEye.xz)-R0*R0);
  if(q>0.){ vec3 s=uEye+d*((-B-sqrt(q))/A); float y=-s.y/H, wy=fwidth(y)*.75; vec3 n=normalize(vec3(s.x,0.,s.z)); side=step(0.,y)*(1.-smoothstep(1.-wy,1.+wy,y));
    float g=max(1.-smoothstep(.20-wy,.20+wy,y),smoothstep(.80-wy,.80+wy,y)); cs=mix(vec3(.050,.030,.130)*(.5+1.3*max(dot(n,uKey),0.)),gold(normalize(n+vec3(0.,y<.5?.55:-.3,0.)),d),g); }
  if(top>0.){ float sh=shade(p), lit=.30+.95*sh*uKey.y; vec3 en=mix(vec3(.085,.055,.235),vec3(.030,.020,.085),smoothstep(.0,.80,r));
    float star=abs(cos(a*4.)), ray=smoothstep(.985-.02/max(r,.1),1.,star)*band(r,.24,.66,w); en+=vec3(.30,.18,.07)*ray*.55;
    c=en*lit; float gr=max(band(r,.875,R0,w),max(band(r,.700,.722,w),band(r,.215,.235,w)));
    float tick=smoothstep(.92,.97,cos(a*24.))*band(r,.752,.845,w); vec3 up=normalize(vec3(p.x*.35*step(.875,r)/max(r,.1),1.,p.z*.35*step(.875,r)/max(r,.1)));
    c=mix(c,gold(up,d)*(.45+.55*sh),max(gr,tick*.9)); float ring=band(r,.735,.862,w*2.); c+=mix(vec3(.20,.16,.75),vec3(.62,.44,.95),.5+.5*sin(a*3.+uTime*.8))*ring*(1.-tick)*uOn*.50; c+=vec3(.16,.14,.55)*exp(-r*r*3.)*uOn*.35; }
  float al=max(top,side); vec3 m=mix(cs,c,top); o=vec4(m*al,al); gl_FragDepth=top>.5?1.:0.; })";
/** 빛을 눌러 색으로 바꾸고, 둘레로 번지는 옅은 빛을 더한다. 바탕은 비쳐 보인다 */
const char *const STAND_FS = R"(in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform float uLit,uAlpha,uOn;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec4 s=texture(uT,vUv); vec3 g=vec3(0.); vec2 px=8./vec2(textureSize(uT,0));
  for(int i=0;i<12;i++){ float a=float(i)*2.399963, r=sqrt((float(i)+.5)/12.)*3.2; g+=max(textureLod(uT,vUv+vec2(cos(a),sin(a))*r*px,3.).rgb-.62,vec3(0.)); } g/=12.;
  vec3 c=s.a>.001?s.rgb/s.a:vec3(0.); c=c*1.06+g*.35; c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.12); c=pow(aces(c),vec3(1./2.2)); c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,mix(.82,1.,uOn))*uLit;
  vec2 e=smoothstep(vec2(0.),vec2(.035),vUv)*(1.-smoothstep(vec2(.965),vec2(1.),vUv)); float k=e.x*e.y*uAlpha;
  o=vec4(c*s.a+pow(1.-exp(-g*.8),vec3(1./2.2))*(1.-s.a)*.34*uLit,s.a)*k; })";
Program own(const char *vs, const char *fs) {
  Program p;
  p.id = glCreateProgram();
  for (const GLuint s : {shader(GL_VERTEX_SHADER, vs), shader(GL_FRAGMENT_SHADER, fs)}) glAttachShader(p.id, s), glDeleteShader(s);
  glLinkProgram(p.id);
  GLint ok = 0, n = 0;
  if (glGetProgramiv(p.id, GL_LINK_STATUS, &ok); !ok) { char log[2048] = ""; glGetProgramInfoLog(p.id, sizeof log, nullptr, log); throw std::runtime_error(string("셰이더 stand: ") + log); }
  glGetProgramiv(p.id, GL_ACTIVE_UNIFORMS, &n);
  for (GLint i = 0; i < n; i++) { char name[128]; GLint size; GLenum type; glGetActiveUniform(p.id, i, sizeof name, nullptr, &size, &type, name), p.u[name] = glGetUniformLocation(p.id, name); }
  return p;
}
} // namespace
Program build(const char *vs, const char *fs) { return own(vs, fs); }
void whole() { full(); }
namespace {
void podium(int w, int h) {
  if (!P.dais.id) {
    P.dais = own(WHOLE_VS, DAIS_FS), P.lay = own(WHOLE_VS, STAND_FS);
    glActiveTexture(GL_TEXTURE3);
    P.shadow = makeTex(SHADE, SHADE, GL_DEPTH_COMPONENT24, GL_DEPTH_COMPONENT, GL_UNSIGNED_INT);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_MODE, GL_COMPARE_REF_TO_TEXTURE), glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_FUNC, GL_LEQUAL);
    glGenFramebuffers(1, &P.sh), glBindFramebuffer(GL_FRAMEBUFFER, P.sh), glFramebufferTexture2D(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_TEXTURE_2D, P.shadow.id, 0);
    const GLenum none = GL_NONE;
    glDrawBuffers(1, &none);
    const vector<u16> all((size_t)reachW * reachH, 15); // 등불 넷이 어디에나 닿는다
    glActiveTexture(GL_TEXTURE9), glPixelStorei(GL_UNPACK_ALIGNMENT, 2);
    P.reach = makeTex(reachW, reachH, GL_R16UI, GL_RED_INTEGER, GL_UNSIGNED_SHORT, GL_NEAREST, GL_CLAMP_TO_EDGE, GL_NEAREST, all.data()), glPixelStorei(GL_UNPACK_ALIGNMENT, 4);
  }
  if (w == P.w && h == P.h) return;
  if (P.ms) { glDeleteFramebuffers(1, &P.ms), glDeleteFramebuffers(1, &P.f), glDeleteTextures(1, &P.out.id); for (GLuint *r : {&P.rbC, &P.rbD}) glDeleteRenderbuffers(1, r); }
  P.w = w, P.h = h;
  GLint most = 0;
  glGetInternalformativ(GL_RENDERBUFFER, GL_RGBA16F, GL_SAMPLES, 1, &most);
  const auto rb = [&](GLenum fmt) { GLuint r; glGenRenderbuffers(1, &r), glBindRenderbuffer(GL_RENDERBUFFER, r), glRenderbufferStorageMultisample(GL_RENDERBUFFER, std::min(4, most), fmt, w, h); return r; };
  P.rbC = rb(GL_RGBA16F), P.rbD = rb(GL_DEPTH_COMPONENT24);
  glGenFramebuffers(1, &P.ms), glBindFramebuffer(GL_FRAMEBUFFER, P.ms);
  glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, P.rbC), glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, P.rbD);
  glActiveTexture(GL_TEXTURE0);
  P.out = makeTex(w, h, GL_RGBA16F, GL_RGBA, GL_HALF_FLOAT, GL_LINEAR_MIPMAP_LINEAR), P.f = makeFbo({P.out.id});
}
} // namespace
void stands(const vector<Stand> &list, GLuint target, int w, int h, double time) {
  podium(w, h);
  GLint was[4];
  glGetIntegerv(GL_VIEWPORT, was);
  bindTex(5, boneTex);
  for (size_t i = 0; i < list.size(); i++) glTexSubImage2D(GL_TEXTURE_2D, 0, 0, (GLint)i, BONES * 3, 1, GL_RGBA, GL_FLOAT, list[i].bones);
  const Program &col = programs["heroT"], &dep = programs["heroD"];
  const M4 LVP = mul(ortho(2.1, 2.1, 1, 20), lookAt(V3{0, 1.1, 0} + FRONT * 9, {0, 1.1, 0}, {0, 1, 0}));
  // 앞의 따뜻한 빛, 뒤 양옆의 푸른 빛과 보랏빛, 아래에서 되비치는 빛
  const float lp[64] = {1.6f, 1.9f, 3.2f, 9, -2.1f, 2.2f, -1.9f, 8, 2.2f, 1.7f, -1.7f, 8, 0, 0.15f, 1.5f, 4}, lc[48] = {2.5f, 2.0f, 1.55f, 1.9f, 2.6f, 6.2f, 4.2f, 2.0f, 6.0f, 0.34f, 0.28f, 0.75f};
  const double fov = 0.34, far_ = 3.25 / 2 / std::tan(fov / 2), pitch = 0.155;
  const V3 at{0, 1.04, 0};
  for (size_t i = 0; i < list.size(); i++) {
    const Stand &o = list[i];
    if (o.alpha <= 0 || o.k < 0 || o.k >= (int)heroes.size()) continue;
    const Hero &m = heroes[o.k];
    const V3 eye = at + V3{std::sin(o.pan) * std::cos(pitch), std::sin(pitch), std::cos(o.pan) * std::cos(pitch)} * far_;
    const M4 view = lookAt(eye, at, {0, 1, 0}), VP = mul(perspective(fov, (double)w / h, 3, 30), view);
    const float v[16] = {0, 0, 0, (float)o.s, 0.16f, 0.36f, 1, 0.3f, 0, (float)o.dz, 0, 0, (float)i, 0, 0, 1};
    glBindBuffer(GL_ARRAY_BUFFER, m.inst), glBufferSubData(GL_ARRAY_BUFFER, 0, sizeof v, v);
    const auto body = [&](const Program &p, const M4 &M, bool flip) {
      p.use(), p.m4("uVP", M), p.f1("uMirror", flip), p.i1("uBones", 5), p.f1("uUvK", m.skin[0] ? 1 : 32767 / 8000.0), p.f1("uSize", m.size), bindTex(5, boneTex);
      glBindVertexArray(m.vao), glDrawElementsInstanced(GL_TRIANGLES, m.parts[0].second, GL_UNSIGNED_SHORT, (void *)(size_t)(m.parts[0].first * 2), 1);
    };
    glDisable(GL_BLEND), glEnable(GL_DEPTH_TEST), glDepthFunc(GL_LESS), glDepthMask(GL_TRUE), glDisable(GL_CULL_FACE), glDisable(GL_SCISSOR_TEST);
    bindTex(3, 0), glBindFramebuffer(GL_FRAMEBUFFER, P.sh), glViewport(0, 0, SHADE, SHADE), glClear(GL_DEPTH_BUFFER_BIT);
    glEnable(GL_POLYGON_OFFSET_FILL), glPolygonOffset(1.6f, 3), body(dep, LVP, false), glDisable(GL_POLYGON_OFFSET_FILL);
    glBindFramebuffer(GL_FRAMEBUFFER, P.ms), glViewport(0, 0, w, h), glClearColor(0, 0, 0, 0), glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
    // 단
    const double tn = std::tan(fov / 2);
    const Program &d = P.dais;
    d.use(), bindTex(3, P.shadow.id), d.i1("uShadow", 3), d.f3("uEye", eye), d.f3("uF", {-view[2], -view[6], -view[10]}), d.f3("uR", V3{view[0], view[4], view[8]} * (tn * w / h)), d.f3("uU", V3{view[1], view[5], view[9]} * tn);
    d.f3("uKey", FRONT), d.m4("uLightVP", LVP), d.f1("uPx", 1.0 / SHADE), d.f1("uOn", o.on), d.f1("uTime", time), glDepthFunc(GL_ALWAYS), full(), glDepthFunc(GL_LESS);
    // 유닛: 단에 비친 모습을 옅게, 그 위에 진짜 모습
    col.use(), col.f3("uEye", eye), col.f3("uKeyDir", FRONT), col.m4("uLightVP", LVP), col.f1("uTime", time), col.f1("uNight", 0), col.f1("uGlow", 1), col.f1("uSide", 1), col.f1("uShadowPx", 1.0 / SHADE), col.i1("uShadow", 3), col.f1("uFill", 0.62);
    bindTex(9, P.reach.id), col.i1("uReach", 9), glUniform4fv(col.at("uLP"), 16, lp), glUniform3fv(col.at("uLC"), 16, lc), col.i1("uC", 0), col.i1("uN", 1), col.i1("uM", 2);
    for (int k = 0; k < 3; k++) bindTex(k, m.skin[k]);
    glEnable(GL_BLEND), glBlendColor(0, 0, 0, 0.2f), glBlendFuncSeparate(GL_CONSTANT_ALPHA, GL_ONE_MINUS_CONSTANT_ALPHA, GL_ZERO, GL_ONE), body(col, VP, true), glDisable(GL_BLEND);
    glClear(GL_DEPTH_BUFFER_BIT), body(col, VP, false);
    glBindFramebuffer(GL_READ_FRAMEBUFFER, P.ms), glBindFramebuffer(GL_DRAW_FRAMEBUFFER, P.f), glBlitFramebuffer(0, 0, w, h, 0, 0, w, h, GL_COLOR_BUFFER_BIT, GL_NEAREST);
    glDisable(GL_DEPTH_TEST), bindTex(0, P.out.id), glGenerateMipmap(GL_TEXTURE_2D);
    glBindFramebuffer(GL_FRAMEBUFFER, target), glViewport((GLint)jround(o.x), (GLint)jround(o.y), (GLsizei)jround(o.w), (GLsizei)jround(o.h));
    glEnable(GL_BLEND), glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA), P.lay.use(), P.lay.i1("uT", 0), P.lay.f1("uLit", o.lit), P.lay.f1("uAlpha", o.alpha), P.lay.f1("uOn", o.on), full(), glDisable(GL_BLEND);
  }
  bindTex(3, T.shadow.id), bindTex(9, T.reach.id), glDepthMask(GL_TRUE), glDisable(GL_DEPTH_TEST);
  glViewport(was[0], was[1], was[2], was[3]);
}

void pace(double ms, double wish) {
  state.ms = state.ms * 0.95 + ms * 0.05;
  if (!gfx.autoRes) return;
  // 한가해지면 낮춘 해상도를 되돌린다. 오르내리기를 되풀이하지 않게 세 번까지만
  const bool late = ms > wish * 1.35 && ms < 90 && !(state.gpu >= 0 && state.gpu < 9);
  calmT = state.scale < 1 && rises < 3 && !late ? calmT + ms : 0;
  if (calmT > 5000) { calmT = slow = 0, rises++, state.scale = std::min(1.0, state.scale / 0.85), size(viewW, viewH, 0); return; }
  slow = late ? slow + 5 : std::max(0.0, slow - 0.6);
  if (slow > (state.scale == 1 ? 45 : 70) && state.scale > 0.6) state.scale *= 0.85, slow = 0, size(viewW, viewH, 0);
}
} // namespace R
