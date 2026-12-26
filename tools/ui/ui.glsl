// 화면 부품의 모양과 재질. 윤곽과 돋을새김은 캔버스에 그린 그림의 거리장(uS)에서 온다. 장면의 1.0 = 화면 50px, +z = 보는 쪽.
// 재질: 3 금, 7 강철, 20 대리석, 21 칠보, 22 보석, 23 옆면 청동, 24 금판, 27 빛, 28 그림자 천, 29 어두운 바닥, 30 물들인 쇠
uniform sampler2D uS;       // r 판의 윤곽, g 금 돋을새김, b 둘째 돋을새김, a 보석 자리(PART 1 에서는 빛). 안쪽이 음수
uniform vec2 uHalf;         // 거리장이 덮는 반폭과 반높이
uniform float uP[16];
uniform vec4 uDisc[6];      // 둥근 메달과 고리: x, y, 반지름, 높이
uniform vec4 uDiscK[6];     // 테 굵기(0 이면 없음), 두께, 1 = 바닥 있음, 바닥 재질
uniform vec4 uGem[10];      // 깎은 보석: x, y, 반폭, 반높이
uniform int uGems;
uniform float uSquash;      // 화면에서 둥글게 보이도록 세로를 누르는 만큼
uniform vec3 uTint, uTint2, uHot;
uniform vec3 uRim;          // 금 대신 쓰는 쇠의 색. uP[14] 만큼 섞는다

vec4 field(vec2 p) { vec2 q = clamp(p, -uHalf, uHalf); return textureLod(uS, q / uHalf * .5 + .5, 0.) + length(p - q); }

float cutGem(vec3 p, float a, float b, float top) {
  vec2 q = abs(p.xy); float l = length(vec2(a, b)), g = (q.x * b + q.y * a - a * b) / l, v = max(q.x - a, q.y - b);
  float d = max(g * .67 + p.z * .742, v * .46 + p.z * .888 - a * .055);
  d = max(d, max(p.z - top, g));
  return max(d, max(g * .70 - p.z * .714, -p.z - a * .92));
}
vec4 gemOf(float i) { return uGem[int(i)]; }
float gemAt(vec3 p, float i) { vec4 g = gemOf(i); float m = min(g.z, g.w); return cutGem(p - vec3(g.xy, GEMZ), g.z, g.w, m * .5); }
int nearGem(vec2 p) { int k = 0; float b = 1e9; for (int i = 0; i < uGems; i++) { vec4 g = uGem[i]; vec2 q = abs(p - g.xy) / g.zw; float e = q.x + q.y; if (e < b) b = e, k = i; } return k; }

/** 돋을새김: g = 윤곽 거리, base = 놓인 높이, slope = 깎은 기울기, H = 가장 높은 자리 */
float relief(float g, float z, float base, float slope, float H) {
  float t = max(-g, 0.) * slope, top = base + uP[13] + H * (1. - exp(-t / H * 1.25));
  return max(g, (z - top) / sqrt(1. + slope * slope));
}

#if PART == 0
// uP: 0 두께, 1 테 굵기, 2 바닥 재질, 3 볼록함, 4 금 기울기, 5 금 높이, 6 둘째 기울기, 7 둘째 높이, 8 둘째 재질, 9 바닥의 빛, 10 바닥 깊이, 11 가는 테 하나 더, 12 색이 갈리는 자리의 폭, 13 돋을새김을 띄우는 높이, 14 테의 쇠 빛깔, 15 칠보 가장자리의 밝기
float floorOf(float c, float k) { float e = max(-c - .30 * k, 0.) * 5.5; return -.062 * k - uP[10] + uP[3] * (1. - exp(-e)); }
void plate(inout float d, float c, float z, float k, float D, int fl, float h) {
  U(d, box2(vec2(c + .10 * k + .016, z + D * .5), vec2(.10 * k, D * .5)) - .012, 23);
  U(d, length(vec2(c + .055 * k, z + D)) - .055 * k, 3);
  U(d, length(vec2((c + .105 * k) * .86, z)) - .088 * k, 3);
  U(d, length(vec2(c + .275 * k, z + .006)) - .032 * k, 3);
  if (uP[11] > .5) U(d, length(vec2(c + .40 * k, z + .035 * k)) - .022 * k, 3);
  if (fl > 0) U(d, max(c + .12 * k, max(z - h, -z - D)) * .92, fl);
}
float map(vec3 p) {
  gM = 23; gI = 0.; float d = 1e3; vec4 s = field(p.xy); float k = uP[1], h = floorOf(s.r, k), c = s.r;
  // 메달이 판 위에 앉는 자리는 판의 테를 지운다
  for (int i = 0; i < 6; i++) if (uDiscK[i].x > 0.) {
    float e = length((p.xy - uDisc[i].xy) * vec2(1., uSquash)) - uDisc[i].z, kk = uDiscK[i].x, z = p.z - uDisc[i].w; int fl = uDiscK[i].z > .5 ? int(uDiscK[i].w) : 0;
    float hh = -.062 * kk + (fl > 0 ? .10 * (1. - exp(-max(-e - .3 * kk, 0.) * 3.)) : 0.); plate(d, e, z, kk, uDiscK[i].y, fl, hh);
    if (e < -.12 * kk) h = hh + uDisc[i].w;
  }
  plate(d, c, p.z, k, uP[0], int(uP[2]), h);
  if (s.g < .25) U(d, max(relief(s.g, p.z, h, uP[4], uP[5]), -p.z - .1) * .8, 3, 1.);
  if (s.b < .25) U(d, max(relief(s.b, p.z, h, uP[6], uP[7]), -p.z - .1) * .8, int(uP[8]), 1.);
  if (uGems > 0 && s.a < .3) {
    float i = float(nearGem(p.xy)); vec4 g = gemOf(i); float w = min(g.z, g.w);
    U(d, max(s.a - .20 * w, abs(p.z + .02) - .06) * .9, 3);
    U(d, length(vec2(s.a - .06 * w, p.z - .045)) - .16 * w - .012, 3);
    U(d, gemAt(p, i), 22, i);
  }
  return d;
}
#else
// 그림 아이콘과 이름. uP: 0 바닥(0 없음), 1 천 높이, 2 천 기울기, 3 금 기울기, 4 금 높이, 5 강철 기울기, 6 강철 높이, 7 빛 세기, 8 뒤 두께, 9 바닥 무늬, 10 빛 높이
float map(vec3 p) {
  gM = 29; gI = 0.; float d = 1e3; vec4 s = field(p.xy); bool fl = uP[0] > .5; float back = -p.z - uP[8];
  if (fl) U(d, p.z + .02, 29);
  if (s.r < .3) U(d, max(relief(s.r, p.z, 0., uP[2], uP[1]), back) * .8, 28);
  if (s.a < .3) U(d, max(relief(s.a, p.z, .02, 1.6, uP[10]), back) * .8, 27);
  if (s.b < .3) U(d, max(relief(s.b, p.z, .03, uP[5], uP[6]), back) * .75, 7);
  if (s.g < .3) U(d, max(relief(s.g, p.z, .05, uP[3], uP[4]), back) * .75, 3, 1.);
  if (uGems > 0) { float i = float(nearGem(p.xy)); vec4 g = gemOf(i); vec2 q = abs(p.xy - g.xy); float e = (q.x * g.w + q.y * g.z - g.z * g.w) / length(g.zw), w = min(g.z, g.w); U(d, length(vec2(e - .03 * w, p.z - GEMZ + .02)) - .15 * w, 3, 1.); U(d, max(e, abs(p.z - GEMZ * .5) - GEMZ * .5), 23); U(d, gemAt(p, i), 22, i); }
  return d;
}
#endif

/** 촬영장: 왼쪽 위 창빛, 왼쪽 푸른 틈, 오른쪽 촛불, 아래의 보랏빛 */
vec3 sky(vec3 rd, bool direct) {
  vec2 s = rd.xy / max(rd.z + 1.15, .05);
  vec3 c = mix(vec3(.020, .014, .042), vec3(.13, .105, .22), smoothstep(-.7, 1., rd.y));
  c += vec3(1.05, 1., .95) * 3.0 * smoothstep(.12, .0, box2(s - vec2(-.26, .56), vec2(.40, .10)));
  c += vec3(.52, .60, 1.) * 2.3 * smoothstep(.10, .0, box2(s - vec2(-.92, -.05), vec2(.05, .48)));
  c += vec3(1., .70, .40) * 2.5 * smoothstep(.10, .0, box2(s - vec2(.90, .06), vec2(.07, .42)));
  c += vec3(.95, .82, .70) * .20 * exp(-dot(s - vec2(.0, .26), s - vec2(.0, .26)) * 3.2);
  c += vec3(.60, .38, 1.) * .60 * smoothstep(.22, .0, abs(s.y + .62)) * smoothstep(1., .2, abs(s.x));
  return c;
}
vec3 gemN(vec3 p, float i) { vec3 n = vec3(0.); for (int j = 0; j < 4; j++) { vec3 k = .5773 * (2. * vec3((((j + 3) >> 1) & 1), ((j >> 1) & 1), (j & 1)) - 1.); n += k * gemAt(p + k * .0012, i); } return normalize(n); }
/** 보석 속: 굴절해 들어간 빛이 뒷면에서 되튀어 나올 때까지 따라간다. 뒤에는 금박이 받친다 */
vec3 gemLight(vec3 p, vec3 n, vec3 rd, float i) {
  vec3 tn = vec3(.20, .05, .62), hot = vec3(.72, .5, 1.);
  if (GEMC > .5) tn = uTint, hot = uHot;
  float unit = min(gemOf(i).z, gemOf(i).w) / .16;
  vec3 r = refract(rd, n, 1. / 1.72), q = p - n * .003, T = vec3(1.), c = vec3(0.); vec3 ab = -log(clamp(tn, .02, .98)) * 2.3 / unit;
  for (int b = 0; b < 6; b++) {
    float t = .004, e; for (int j = 0; j < 36; j++) { e = -gemAt(q + r * t, i); if (e < .0006) break; t += max(e, .001); }
    q += r * t; T *= exp(-ab * t); vec3 m = gemN(q, i), o = refract(r, -m, 1.72);
    if (dot(o, o) > 0.) { float f = .07 + .93 * pow(1. - abs(dot(r, m)), 5.); vec3 s = o.z < -.05 ? hot * (.25 + 1.5 * pow(max(dot(o, normalize(vec3(-.35, .5, -.8))), 0.), 3.)) : sky(o, true) * 1.5; c += T * (1. - f) * s; T *= f; }
    r = reflect(r, m); q -= m * .003;
  }
  return c;
}

Mat material(vec3 p, vec3 n, int m, float i) {
  Mat r = Mat(vec3(.02), .4, 0., vec3(0.), 0., 0., vec3(8.));
  vec3 rd = normalize(uAt - uEye);
  float nv = max(-dot(n, rd), 0.), g = fbm(p * 4.), f = fbm(p * vec3(48.));
  if (m == 3) { r.metal = 1.; r.alb = mix(vec3(.80, .46, .120), vec3(.95, .62, .20), smoothstep(.28, .64, g)); r.rough = .13 + .13 * f; r.bump = .0009; r.seed = vec3(24.); if (i > .5) { r.alb = vec3(1., .78, .36); r.rough = .20; r.bump = 0.; r.emit = vec3(1., .66, .24) * .10; } r.alb = mix(r.alb, uRim * mix(.82, 1.08, g), uP[14]); r.emit = mix(r.emit, uRim * .035, uP[14]); r.bump *= 1. - .6 * uP[14]; }
  else if (m == 23) { r.metal = 1.; r.alb = mix(vec3(.30, .145, .048), vec3(.46, .25, .080), g); r.rough = .30 + .2 * f; r.bump = .002; r.seed = vec3(20.); r.alb = mix(r.alb, uRim * mix(.38, .55, g), uP[14]); r.bump *= 1. - .7 * uP[14]; }
  else if (m == 7) { r.metal = 1.; r.alb = mix(vec3(.80, .83, .92), uHot, .22) * mix(.80, 1.05, g); r.rough = .12 + .12 * f; r.emit = uHot * .05; }
  else if (m == 30) { r.metal = 1.; r.alb = uTint * mix(.7, 1.15, g); r.rough = .16 + .14 * f; r.bump = .0009; r.seed = vec3(24.); } // 물들인 쇠
  else if (m == 24) { r.metal = 1.; r.alb = mix(vec3(.74, .39, .085), vec3(.92, .57, .17), smoothstep(.25, .65, fbm(p * vec3(1.3, 2.6, 2.)))); r.rough = .26 + .16 * f; r.bump = .0022; r.seed = vec3(4.5, 11., 9.); }
#if PART == 0
  else if (m == 20 || m == 21) {
    vec3 tn = uP[12] > 0. ? mix(uTint, uTint2, smoothstep(-uP[12], uP[12], p.x)) : uTint;
    if (m == 20) { // 판과 같은 검보라 대리석
      vec3 q = p * vec3(1.05, 1.5, 1.5) + 3.; float w = fbm(q * 1.5), v = fbm(q * 1.5 + w * 1.8), ve = smoothstep(.045, .0, abs(v - .49)), v2 = smoothstep(.03, .0, abs(fbm(q * 3.1 + 9.) - .5));
      r.alb = mix(vec3(.006, .004, .015), vec3(.030, .015, .072), smoothstep(.35, .7, w)) + vec3(.20, .085, .46) * ve * .30 + vec3(.20, .10, .40) * v2 * .10;
      r.rough = .12 + .14 * f; r.coat = .55; r.bump = .0009; r.seed = vec3(9.);
      r.alb = mix(r.alb, tn * (.10 + .55 * w * w), .72 * step(.001, tn.x + tn.y + tn.z)); r.emit = uHot * uP[9] * (.12 + .9 * ve) * smoothstep(1.2, .0, length(p.xy / uHalf));
    } else { float cl = fbm(p * vec3(1.6, 3.2, 3.)); if (uP[15] > 0.) { float e = field(p.xy).r; if (e > 0.) e = -9.; cl = .5; tn *= .16 + uP[15] * (exp(e * 8.) + .5 * smoothstep(.5, 1., abs(p.x) / uHalf.x) * step(-8., e)); } r.alb = tn * (.55 + .9 * cl); r.rough = .10 + .06 * f; r.coat = uP[15] > 0. ? .25 : 1.; r.emit = tn * tn * .22 * cl + uHot * uP[9] * (.04 + .30 * smoothstep(.40, .74, cl)) * smoothstep(1.15, .0, length(p.xy / uHalf)); }
  } else if (m == 27) { r.alb = vec3(.05, .03, .12); r.rough = .15; r.coat = 1.; r.emit = uHot * 1.5; }
#else
  else if (m == 29) { // 아이콘의 바닥: 가운데서 번지는 빛과 갈라져 나가는 빛살
    vec2 q = p.xy / uHalf; float l = length(q), a = atan(q.y, q.x), cl = fbm(vec3(q * 2.2, 3.)), ray = pow(.5 + .5 * sin(a * 9. + cl * 5.), 3.) * smoothstep(.15, .7, l);
    float st = uP[9] < 1.5 ? ray : uP[9] < 2.5 ? smoothstep(.07, .0, abs(fract(l * 2.6 - .2) - .5)) : pow(.5 + .5 * sin((q.x * .8 + q.y) * 13. + cl * 6.), 4.);
    float vg = smoothstep(1.35, .35, max(length(p.xy / uHalf), max(abs(q.x), abs(q.y)) * 1.12)); r.alb = uTint * (.03 + .30 * cl * vg); r.rough = .26; r.coat = .8; r.bump = .001; r.seed = vec3(7.);
    r.emit = uTint * (.02 + 1.15 * exp(-l * l * 3.6) * (.45 + cl) + .30 * st * exp(-l * 1.5)) * uP[7];
  } else if (m == 27) { float e = pow(nv, 1.5); r.alb = uTint * .3; r.rough = .1; r.coat = 1.; r.emit = mix(uTint * 1.2, uHot * 2.4, smoothstep(.25, 1., e) * (.55 + .6 * g)); }
#endif
  else if (m == 28) { float s = pow(1. - nv, 2.); r.alb = mix(vec3(.030, .012, .085), vec3(.10, .045, .26), fbm(p * vec3(7., 3., 7.))); r.rough = .42; r.coat = .25; r.emit = uHot * s * .10; r.bump = .002; r.seed = vec3(20.); }
  else if (m == 22) { r.alb = vec3(.01, .004, .03); r.rough = .03; r.coat = 1.; r.emit = gemLight(p, n, rd, i) * 1.25; }
  return r;
}

uniform float uWide;   // 넓은 판에서는 빛을 그만큼 멀리 두어 고르게 비춘다
vec3 pickLight(vec3 p, out vec3 L, out float dist) {
  vec4 r = rnd4(), s = rnd4(); float ph = 6.2832 * s.x, z = 1. - 2. * s.y, q = sqrt(max(0., 1. - z * z)); vec3 sp = vec3(q * cos(ph), z, q * sin(ph)), at, I; float pr;
  if (r.x < .50) { at = vec3(-6.5, 10., 11.) + sp * 1.6; I = vec3(1., .95, .90) * 330.; pr = .50; }
  else if (r.x < .72) { at = vec3(11., 3.2, 7.) + sp * 1.2; I = vec3(1., .60, .28) * 130.; pr = .22; }
  else if (r.x < .90) { at = vec3(-10., -2.5, 3.) + sp * 1.2; I = vec3(.40, .38, 1.) * 130.; pr = .18; }
  else { at = vec3(2., -9., 5.) + sp * 1.2; I = vec3(.92, .60, .62) * 210.; pr = .10; }
  vec3 v = at * uWide - p; float d2 = dot(v, v); dist = sqrt(d2); L = v / dist; return I * uWide * uWide / max(d2, .02) / pr;
}
