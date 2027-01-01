// 홈의 배경 그리기. 그림 한 장이지만 점마다 깊이를 알고 있어서, 카메라가 조금 움직이면 가까운 것과 먼 것이 따로 밀린다.
// 빛은 다섯 갈래(바탕, 달, 촛불, 영혼, 고른 사람)로 나뉘어 있어 저마다 일렁인다
#include "sanctum.hpp"

#ifndef GL_COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT
#define GL_COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT 0x8E8F
#endif

namespace Sanctum {
State S;
namespace {
constexpr int UNIT = 16, LAYERS = 5; // 다른 그림이 쓰지 않는 자리
constexpr double ZN = 0.5, ZF = 60, FOCUS = 10.6; // 마우스를 움직여도 제자리에 있는 거리
GLuint layer[LAYERS], maps = 0, depth = 0, noise = 0;
Program prog;
double W = 1, H = 1, fov = 0.64, over = 1, deep = 40, pitch = 0;
V3 eye0, R0, U0, F0;
struct { double tx, ty, t, ta, ox, oy; V3 e; } at; // 이번 장면의 눈: 화면의 한 점이 가리키는 쪽

const char *const VS = "out vec2 vUv; void main(){ vUv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.); gl_Position=vec4(vUv*2.-1.,0.,1.); }";
const char *const FS = R"(in vec2 vUv; out vec4 o; uniform sampler2D uBase,uMoon,uWarm,uSoul,uSpotL,uMap,uDepth,uNoise;
uniform vec4 uView,uSpot[5]; uniform vec2 uTan,uNF; uniform vec3 uE,uEye,uR,uU,uF; uniform float uTime,uLod,uK,uDeep,uWarmK,uBeat,uFlare,uShade;
vec2 uvOf(vec2 a){ return vec2(a.x/uTan.x*.5+.5,.5-a.y/uTan.y*.5); }
float fog(vec2 p){ return texture(uNoise,p).r; }
void main(){ float T=uTime;
  // 눈이 uE 만큼 옮겨 갔을 때 이 점에 보이는 것이 그림의 어디에 있는지 깊이를 따라 되짚는다
  // 가까운 쪽부터 짚어 가므로 앞의 것이 늘 뒤의 것을 가린다. v 는 거리의 역수
  vec2 tn=(vUv*2.-1.-uView.zw)*uView.xy, a=tn; float v=0., was=0., gap=0.;
  for(int i=0;i<16;i++){ v=mix(1./6.,1./uDeep,float(i)/15.); a=tn+(uE.xy-tn*uE.z)*v; float q=1./max(textureLod(uDepth,uvOf(a),0.).r*uDeep,1.)-v; if(q>=0.){ if(i>0) v=mix(was,v,gap/(gap-q)); break; } was=v; gap=q; }
  float z=1./v; a=tn+(uE.xy-tn*uE.z)*v;
  vec2 uv=uvOf(a); vec4 m=textureLod(uMap,uv,0.); vec3 P=uEye+(uF+uR*a.x+uU*a.y)*z;
  float best=9., lit=0., id=0.; vec4 S=uSpot[0];
  for(int i=0;i<5;i++){ float d=length(P.xz-uSpot[i].xz); lit+=exp(-d*d*1.25)*uSpot[i].w; if(d<best){ best=d; S=uSpot[i]; id=float(i); } }
  // 흔들림: 깃발과 망토와 꽃, 그리고 숨쉬는 어깨 (m)
  float who=m.g*smoothstep(1.7,1.2,best), cloth=m.r*mix(1.,smoothstep(1.9,1.3,best),m.g), low=(1.-m.g)*smoothstep(1.6,.9,P.y);
  vec2 off=cloth*vec2(sin(T*1.10+P.x*1.7+P.y*1.5+id)*.030+sin(T*2.3+P.x*3.7+P.y*2.2)*.010,sin(T*1.7+P.x*2.3)*.006)*mix(1.25,.95,m.g);
  off=mix(off,cloth*vec2(sin(T*1.6+P.x*2.6+P.z*3.1)*.018*(.4+1.6*fog(P.xz*.05+T*.03)),0.),low);
  off.y+=who*smoothstep(.55,1.5,P.y-S.y)*sin(T*1.45+id*1.9)*.0085;
  uv-=vec2(off.x,-off.y)/(z*2.*uTan);
  // 빛의 갈래
  float n=fog(P.xz*.115+vec2(T*.19,-T*.15)), n2=fog(vec2(T*.83,P.x*.31)), cloud=fog(vec2(T*.011,.37)), r=length(P.xz);
  vec3 c=textureLod(uBase,uv,uLod).rgb, moon=textureLod(uMoon,uv,uLod).rgb, warm=textureLod(uWarm,uv,uLod).rgb, soul=textureLod(uSoul,uv,uLod).rgb;
  c=c*mix(1.,.80+.26*min(lit,1.),who)+textureLod(uSpotL,uv,uLod).rgb*lit*1.9; // 고른 사람이 밝고, 나머지는 한 걸음 물러선다
  soul*=1.-.5*smoothstep(.62,.36,r)*smoothstep(1.2,1.4,P.y);
  float mk=.80+.40*cloud; c+=moon*mk; c+=warm*uWarmK*(.58+.66*n+.22*n2);
  float run=.5+.5*sin(atan(P.x,P.z)-T*.85); c+=soul*(1.+uBeat+.12*sin(T*1.3)+.55*pow(run,6.)*smoothstep(1.7,1.2,r)*smoothstep(.3,.7,r));
  // 창으로 드는 빛줄기와 낮게 깔린 안개
  float f=fog(uv*vec2(1.5,.95)+vec2(T*.0085,T*.005)), g=fog(uv*vec2(3.3,2.1)-vec2(T*.013,-T*.0045)), q=clamp(f*g*3.1,0.,1.6);
  c+=vec3(.55,.50,1.05)*m.b*(.006+.060*q*q)*mk; c+=vec3(.20,.145,.46)*m.a*m.a*(.01+.085*q);
  // 글씨와 판이 놓이는 가장자리는 어둡게 (아래의 shade 와 같은 셈)
  c*=1.-uShade*(1.-(1.-.90*smoothstep(.34,.02,vUv.x))*(1.-.72*smoothstep(.76,1.,vUv.x))*(1.-.90*smoothstep(.27,0.,vUv.y))*(1.-.62*smoothstep(.80,1.,vUv.y)));
  // 모래시계로 빨려 들 때 차오르는 빛
  vec2 e=(vUv*2.-1.)*vec2(uView.x/uView.y,1.); c+=mix(vec3(.50,.34,1.25),vec3(1.5,1.15,1.7),exp(-dot(e,e)*3.))*uFlare*exp(-dot(e,e)*.9);
  float d=max(z-uE.z,uNF.x*1.01); o=vec4(c*uK,uK); gl_FragDepth=((uNF.y+uNF.x)/(uNF.y-uNF.x)-2.*uNF.y*uNF.x/((uNF.y-uNF.x)*d))*.5+.5; })";

/** 네모로 눌러 담은 그림 */
GLuint squeezed(const vector<u8> &d) {
  u16 w, h, n;
  std::memcpy(&w, &d[0], 2), std::memcpy(&h, &d[2], 2), std::memcpy(&n, &d[4], 2);
  GLuint t;
  glGenTextures(1, &t), glBindTexture(GL_TEXTURE_2D, t);
  size_t o = 8;
  for (int l = 0; l < n; l++) { const int a = w >> l, b = h >> l, size = (a / 4) * (b / 4) * 16; glCompressedTexImage2D(GL_TEXTURE_2D, l, GL_COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT, a, b, 0, size, &d[o]), o += size; }
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAX_LEVEL, n - 1);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR), glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE), glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
  return t;
}
/** 끝과 끝이 이어지는 구름 무늬. 0 에서 1 까지 고르게 편다 */
GLuint clouds() {
  constexpr int N = 256;
  vector<float> v(N * N, 0);
  const auto rough = [](int x, int y, int s) { u32 h = (u32)x * 374761393u + (u32)y * 668265263u + (u32)s * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; return (float)((h ^ (h >> 16)) & 0xffff) / 65535.f; };
  float k = 0.5f;
  for (int s = 8; s <= 64; s *= 2, k *= 0.5f) for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
    const float u = (float)x * s / N, w = (float)y * s / N;
    const int i = (int)u, j = (int)w;
    const float a = u - i, b = w - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
    const auto at = [&](int m, int n) { return rough((i + m) % s, (j + n) % s, s); };
    v[y * N + x] += k * ((at(0, 0) * (1 - p) + at(1, 0) * p) * (1 - q) + (at(0, 1) * (1 - p) + at(1, 1) * p) * q);
  }
  float lo = 9, hi = 0;
  for (float x : v) lo = std::min(lo, x), hi = std::max(hi, x);
  vector<u8> px(N * N);
  for (int i = 0; i < N * N; i++) px[i] = (u8)((v[i] - lo) / (hi - lo) * 255 + 0.5f);
  const GLuint t = makeTex(N, N, GL_R8, GL_RED, GL_UNSIGNED_BYTE, GL_LINEAR_MIPMAP_LINEAR, GL_REPEAT, GL_LINEAR, px.data()).id;
  glGenerateMipmap(GL_TEXTURE_2D);
  return t;
}
V3 swap(const Json &p) { return {p[0].n(), p[2].n(), -p[1].n()}; } // Blender 의 축에서 게임의 축으로
} // namespace

void init(const Pack &pack) {
  const Json j = pack.json("hall/hall.json");
  W = j["w"].n(), H = j["h"].n(), fov = j["fov"].n(), over = j["over"].n(1), deep = j["far"].n(40), pitch = j["pitch"].n();
  eye0 = swap(j["eye"]), R0 = {1, 0, 0}, F0 = {0, std::sin(pitch), -std::cos(pitch)}, U0 = {0, std::cos(pitch), std::sin(pitch)};
  int i = 0;
  for (const char *k : {"guard", "blade", "mage", "star", "rogue"}) { const Json &p = j["spot"][k]; S.spot[i++] = {swap(p), p[3].n(1), p[4].n()}; }
  S.glass = {j["glass"][0].n(), j["glass"][2].n(), -j["glass"][1].n()}, S.glassS = j["glass"][3].n(0.5);
  for (const Json &f : j["flames"].arr) S.candles.push_back({swap(f), f[3].n(1)});
  prog = R::build(VS, FS);
  glActiveTexture(GL_TEXTURE0);
  i = 0;
  for (const char *k : {"base", "moon", "warm", "soul", "spot"}) layer[i++] = squeezed(pack.get(string("hall/") + k + ".bc6"));
  const auto m = pack.get("hall/map.bin");
  u16 w, h;
  std::memcpy(&w, &m[0], 2), std::memcpy(&h, &m[2], 2);
  maps = makeTex(w, h, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR, GL_CLAMP_TO_EDGE, GL_LINEAR, &m[4]).id;
  depth = makeTex(w, h, GL_R16, GL_RED, GL_UNSIGNED_SHORT, GL_LINEAR, GL_CLAMP_TO_EDGE, GL_LINEAR, &m[4 + (size_t)w * h * 4]).id;
  noise = clouds();
}

void aim(const Shot &o) {
  const double A = R::viewW / R::viewH, T = std::tan(fov / 2), drift = o.time;
  at.tx = T * over * W / H, at.ty = T * over;
  // 마우스를 따라, 그리고 저절로 아주 천천히 눈이 옮겨 다닌다
  const double e = o.dive * o.dive * (3 - 2 * o.dive), still = 1 - e;
  at.e = {(o.mx * 0.13 + 0.035 * std::sin(drift * 0.23)) * still, (-o.my * 0.06 + 0.02 * std::sin(drift * 0.31 + 1)) * still, 2.6 * e};
  // 그림의 가장자리가 드러나지 않는 만큼만 넓게 본다
  const double t = T * std::min(1.035, at.tx * 0.985 / (T * A * (1 + std::fabs(o.side)))) * mix(1, 0.62, e);
  at.t = t, at.ta = t * A;
  at.ox = o.side + at.e.x / FOCUS / at.ta, at.oy = at.e.y / FOCUS / at.t;
  const V3 eye = eye0 + R0 * at.e.x + U0 * at.e.y + F0 * at.e.z, g = S.glass - eye;
  const double gz = dot(g, F0), gx = dot(g, R0) / gz / at.ta, gy = dot(g, U0) / gz / at.t;
  if (e > 0) at.ox = (gx + at.ox) * (1 - e) - gx, at.oy = (gy + at.oy) * (1 - e) - gy; // 모래시계가 화면의 가운데로 온다
  R::Cam &c = R::cam;
  c.eye = eye, c.at = eye + F0, c.right = R0, c.up = U0, c.fwd = F0, c.fov = 2 * std::atan(t), c.ready = true;
  c.VP = mul(perspective(c.fov, A, ZN, ZF), lookAt(eye, eye + F0, {0, 1, 0}));
  for (int q = 0; q < 4; q++) c.VP[q * 4] += (float)(at.ox * c.VP[q * 4 + 3]), c.VP[q * 4 + 1] += (float)(at.oy * c.VP[q * 4 + 3]);
}

double shade(double x, double y, double k) {
  const auto s = [](double a, double b, double v) { const double t = std::clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3 - 2 * t); };
  return 1 - k * (1 - (1 - 0.90 * s(0.34, 0.02, x)) * (1 - 0.72 * s(0.76, 1, x)) * (1 - 0.90 * s(0.73, 1, y)) * (1 - 0.62 * s(0.20, 0, y)));
}
void draw(const Shot &o, double k) {
  const Program &p = prog;
  p.use();
  int u = UNIT;
  const std::pair<const char *, GLuint> list[] = {{"uBase", layer[0]}, {"uMoon", layer[1]}, {"uWarm", layer[2]}, {"uSoul", layer[3]}, {"uSpotL", layer[4]}, {"uMap", maps}, {"uDepth", depth}, {"uNoise", noise}};
  for (const auto &[n, t] : list) bindTex(u, t), p.i1(n, u++);
  p.f4("uView", at.ta, at.t, at.ox, at.oy), p.f2("uTan", at.tx, at.ty), p.f2("uNF", ZN, ZF), p.f3("uE", at.e), p.f3("uEye", eye0), p.f3("uR", R0), p.f3("uU", U0), p.f3("uF", F0);
  float s[20];
  for (int i = 0; i < 5; i++) { const Spot &q = S.spot[i]; s[i * 4] = (float)q.at.x, s[i * 4 + 1] = (float)q.at.y, s[i * 4 + 2] = (float)q.at.z, s[i * 4 + 3] = (float)o.lit[i]; }
  glUniform4fv(p.at("uSpot"), 5, s);
  // 화면의 한 점이 그림의 몇 점을 덮는지에 맞는 작은 그림에서 읽는다. 조금 또렷한 쪽으로 기울인다
  p.f1("uLod", std::max(0.0, std::log2(at.t / at.ty * H / R::H) - 0.4)), p.f1("uDeep", deep), p.f1("uTime", o.time), p.f1("uK", k), p.f1("uWarmK", o.warm), p.f1("uBeat", o.beat), p.f1("uFlare", o.flare), p.f1("uShade", o.shade);
  glDisable(GL_CULL_FACE), glDepthFunc(GL_ALWAYS);
  if (k < 1) glDepthMask(GL_FALSE), glEnable(GL_BLEND), glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA);
  else glDepthMask(GL_TRUE), glDisable(GL_BLEND);
  R::whole();
  glDisable(GL_BLEND), glDepthMask(GL_TRUE), glDepthFunc(GL_LESS), glActiveTexture(GL_TEXTURE0);
}
} // namespace Sanctum
