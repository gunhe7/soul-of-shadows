// 화면 부품을 굽는 경로 추적기. SHADOWS 의 tools/scene/core.glsl 을 이 게임에 맞게 줄였다.
// 눈길은 모두 나란하다(ORTHO). 화면에 붙이는 그림이라 어느 자리든 같은 기울기로 보여야 한다.
precision highp float;
precision highp int;
out vec4 o;
uniform vec2 uRes;
uniform int uFrame;
uniform vec3 uEye, uAt;
uniform float uFov;    // 화면 절반 폭 (장면 단위)
uniform float uTop;    // 가장 높은 자리. 그 위에서는 아래로 곧장 내려온다
const float PI = 3.14159265;

uvec4 S;
uvec4 pcg(uvec4 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return v;
}
vec4 rnd4() { S = pcg(S); return vec4(S >> 8u) / 16777216.; }

float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float box2(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }

int gM;      // map 이 고른 재질
float gI;    // 재질 안의 번호
void U(inout float d, float e, int m) { if (e < d) { d = e; gM = m; } }
void U(inout float d, float e, int m, float i) { if (e < d) { d = e; gM = m; gI = i; } }

struct Mat { vec3 alb; float rough, metal; vec3 emit; float coat, bump; vec3 seed; };
float map(vec3 p);
Mat material(vec3 p, vec3 n, int m, float i);
vec3 sky(vec3 rd, bool direct);
vec3 pickLight(vec3 p, out vec3 L, out float dist);
const float FAR = 60.;

float march(vec3 ro, vec3 rd, float tmax) {
  float t = 0., d;
  if (ro.z > uTop && rd.z < 0.) t = (ro.z - uTop) / -rd.z;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ro + rd * t;
    if (p.z > uTop + .02 && rd.z >= 0.) return tmax;
    d = map(p);
    if (d < .0006) return t;
    t += d;
    if (t > tmax || p.z < -3.) return tmax;
  }
  return d < .02 ? t : tmax;
}
vec3 normalAt(vec3 p, float e) {
  vec3 n = vec3(0.);
  for (int i = 0; i < 4; i++) { vec3 k = .5773 * (2. * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.); n += k * map(p + k * e); }
  return normalize(n);
}
vec3 bumpN(vec3 p, vec3 n, vec3 seed, float k) {
  const vec2 e = vec2(.004, 0.);
  float c = fbm(p * seed);
  vec3 g = vec3(fbm((p + e.xyy) * seed) - c, fbm((p + e.yxy) * seed) - c, fbm((p + e.yyx) * seed) - c) / e.x;
  return normalize(n - k * (g - n * dot(g, n)));
}
void basis(vec3 n, out vec3 a, out vec3 b) { a = normalize(abs(n.y) < .9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0))); b = cross(n, a); }

vec4 trace(vec3 ro, vec3 rd) {
  vec3 T = vec3(1.), C = vec3(0.);
  bool direct = true;   // 눈이나 매끈한 반사에서 곧장 온 줄
  for (int b = 0; b < BOUNCES; b++) {
    vec4 r1 = rnd4(), r2 = rnd4();
    float t = march(ro, rd, FAR);
    if (t >= FAR) { if (b == 0) return vec4(0.); C += T * sky(rd, direct); break; }
    vec3 P = ro + rd * t, N = normalAt(P, .0045), L; float dist;
    map(P); int id = gM; float gi = gI;
    Mat m = material(P, N, id, gi);
    if (direct) C += b == 0 ? m.emit : min(T * m.emit, vec3(CLAMP * .35)); else C += min(T * m.emit, vec3(.6));
    if (m.bump > 0.) N = bumpN(P, N, m.seed, m.bump);
    if (dot(N, rd) > 0.) N = normalize(N - 1.02 * dot(N, rd) * rd);
    vec3 E = pickLight(P, L, dist);
    vec3 so = P + N * .006;
    float vis = 0.;
    if (dot(N, L) > 0.) vis = march(so, L, dist) >= dist ? 1. : 0.;
    vec3 V = -rd; float nv = max(dot(N, V), 1e-3), a = max(m.rough * m.rough, .0025);
    vec3 F0 = mix(vec3(.04), m.alb, m.metal), dif = m.alb * (1. - m.metal);
    if (vis > 0.) {
      vec3 H = normalize(L + V); float nl = max(dot(N, L), 0.), nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.);
      float a2 = max(a * a, 2e-4), q = nh * nh * (a2 - 1.) + 1., D = a2 / (PI * q * q), k = a * .5, G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
      vec3 F = F0 + (1. - F0) * pow(1. - vh, 5.);
      vec3 f = dif / PI * (1. - F) + min(F * D * G, vec3(60.));
      if (m.coat > 0.) { float c2 = 2.5e-3, qq = nh * nh * (c2 - 1.) + 1.; f += m.coat * (.04 + .96 * pow(1. - vh, 5.)) * min(c2 / (PI * qq * qq) * .25, 40.); }
      C += min(T * E * vis * nl * f, vec3(b == 0 ? CLAMP : CLAMP * .22));
    }
    vec3 A, Bn; basis(N, A, Bn);
    vec3 Fv = F0 + (1. - F0) * pow(1. - nv, 5.) * (1. - m.rough * .7);
    if (m.coat > 0.) Fv = max(Fv, vec3(m.coat * (.04 + .96 * pow(1. - nv, 5.))));
    float ps = clamp(max(Fv.x, max(Fv.y, Fv.z)) / (max(Fv.x, max(Fv.y, Fv.z)) + max(dif.x, max(dif.y, dif.z)) + 1e-4), .05, 1.);
    if (r1.y < ps) {
      float aa = m.coat > .5 ? .0025 : a, ph = 2. * PI * r2.x, c = sqrt((1. - r2.y) / (1. + (aa * aa - 1.) * r2.y)), s = sqrt(max(0., 1. - c * c));
      vec3 H = normalize(A * (s * cos(ph)) + Bn * (s * sin(ph)) + N * c);
      rd = reflect(rd, H); if (dot(rd, N) <= 0.) break;
      T *= Fv / ps; direct = a < .06 || m.coat > .5;
    } else {
      float ph = 2. * PI * r2.x, r = sqrt(r2.y);
      rd = normalize(A * (r * cos(ph)) + Bn * (r * sin(ph)) + N * sqrt(max(0., 1. - r2.y)));
      T *= dif * (1. - Fv) / (1. - ps); direct = false;
    }
    ro = so;
    if (b > 1) { float q = clamp(max(T.x, max(T.y, T.z)), .05, 1.); if (r2.w > q) break; T /= q; }
  }
  return vec4(min(C, vec3(CLAMP)), 1.);
}

void main() {
  S = uvec4(uvec2(gl_FragCoord.xy), uint(uFrame), 7u);
  vec4 r = rnd4();
  vec2 j = vec2(r.x + r.y, r.z + r.w) - 1.;   // 픽셀 안에서 삼각 분포로 흩뿌려 계단을 없앤다
  vec2 q = ((gl_FragCoord.xy + j * .85) / uRes * 2. - 1.) * vec2(1., uRes.y / uRes.x);
  vec3 f = normalize(uAt - uEye), rt = normalize(cross(f, vec3(0, 1, 0))), up = cross(rt, f);
  o = trace(uEye + (rt * q.x + up * q.y) * uFov, f);
}
