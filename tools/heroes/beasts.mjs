// 공허의 균열에서 나오는 네 몬스터를 조각해 js/beasts.js 로 굽는다.  쓰는 법: node tools/heroes/beasts.mjs [이름]
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { Sculpt, M, rigid as heroRigid, B as HB, BONES as HBONES, frame, span, curve, clamp, mix, smooth, add, sub, mul, norm, cross, dot, sin, cos, abs, min, max, pow, sqrt, PI, TAU } from './sculpt.mjs';
import { JOINTS, joints, hood, cowl, arm, hand, gem, torso, belt } from './body.mjs';

const { STONE, SCALE, VEIL, GEM, GOLD, VOID } = M;
const h1 = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const poly = (n, r, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * TAU; return [sin(a) * r, cos(a) * r]; });

// ---------------------------------------------------------------- 깎는 도구
/** 여러 평면으로 깎아 낸 돌덩이. 모서리마다 닳은 빗면이 있다. boxy 가 1에 가까울수록 네모지다 */
function chunk(S, { c, r, seed = 1, n = 14, boxy = 0.5, rot = [0, 0, 0], mat = STONE, skin, wear = 0.03, cut = [] }) {
  const P = [], [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r];
  for (let i = 0; i < n; i++) { // 고르게 흩은 방향을 조금씩 흔든다
    const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + seed * 1.7, q = sqrt(1 - y * y), v = norm([cos(a) * q + (h1(seed * 13 + i) - 0.5) * 0.5, y + (h1(seed * 17 + i) - 0.5) * 0.4, sin(a) * q + (h1(seed * 19 + i) - 0.5) * 0.5]);
    P.push([v, 0.94 + 0.13 * h1(seed * 23 + i)]);
  }
  if (boxy) for (const [i, v] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].entries()) P.push([norm(add(v, [(h1(seed * 29 + i) - 0.5) * 0.24, (h1(seed * 31 + i) - 0.5) * 0.24, (h1(seed * 37 + i) - 0.5) * 0.24])), mix(1, 0.78, boxy) + 0.06 * h1(seed * 41 + i)]);
  for (const [v, d] of cut) P.push([norm(v), d]);
  const face = P.map(() => []);
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (let k = j + 1; k < P.length; k++) {
    const [a, b, d] = [P[i], P[j], P[k]], bc = cross(b[0], d[0]), det = dot(a[0], bc);
    if (abs(det) < 1e-5) continue;
    const v = mul(add(add(mul(bc, a[1]), mul(cross(d[0], a[0]), b[1])), mul(cross(a[0], b[0]), d[1])), 1 / det);
    if (P.every((q) => dot(q[0], v) < q[1] + 1e-6)) for (const f of [i, j, k]) if (!face[f].some((q) => Math.hypot(...sub(q, v)) < 1e-4)) face[f].push(v);
  }
  const [ya, xa, za] = rot, cy = cos(ya), sy = sin(ya), cx = cos(xa), sx = sin(xa), cz = cos(za), sz = sin(za);
  const turn = ([x, y, z]) => { [x, y] = [x * cz - y * sz, x * sz + y * cz], [y, z] = [y * cx - z * sx, y * sx + z * cx]; return [x * cy + z * sy, y, z * cy - x * sy]; };
  const to = (v) => add(c, turn([v[0] * rx, v[1] * ry, v[2] * rz])), pts = [], faces = [], size = min(rx, ry, rz), k = clamp(wear / size, 0.04, 0.3);
  for (const [f, vs] of face.entries()) {
    if (vs.length < 3) continue;
    const N = P[f][0], X = norm(cross(abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], N)), Y = cross(N, X), m = mul(vs.reduce(add), 1 / vs.length);
    vs.sort((p, q) => Math.atan2(dot(sub(p, m), Y), dot(sub(p, m), X)) - Math.atan2(dot(sub(q, m), Y), dot(sub(q, m), X)));
    const far = max(...vs.map((v) => Math.hypot(...sub(v, m)))), ins = clamp((k * 0.9) / (far || 1), 0.06, 0.45), o = pts.length, n1 = vs.length, uv = (v) => [dot(sub(v, m), X), dot(sub(v, m), Y)];
    for (const v of vs) pts.push({ p: to(mul(v, 1 - k * 0.16)), uv: uv(v), e: 0 });
    for (const v of vs) { const q = add(m, mul(sub(v, m), 1 - ins)); pts.push({ p: to(q), uv: uv(q), e: 4 }); }
    for (let i = 0; i < n1; i++) { const j = (i + 1) % n1; faces.push([o + i, o + j, o + n1 + j], [o + i, o + n1 + j, o + n1 + i]); if (i > 1) faces.push([o + n1, o + n1 + i - 1, o + n1 + i]); }
  }
  for (const q of pts) q.s = skin(q.p, 0, 0);
  S.mesh(pts, faces, { mat, crease: 24, c });
}
/** 수정 한 자루: 밑동에서 굵어졌다가 뾰족해진다 */
function shard(S, { at, dir, L, w, skin, mat = GEM, n = 6, flat = 1, lean = 0, seed = 1, sink = 0.12 }) {
  const to = frame(at, dir, abs(norm(dir)[1]) > 0.98 ? [0, 0, 1] : undefined), pts = poly(n, w, h1(seed) * 2).map(([x, y], i) => [x * (0.86 + 0.28 * h1(seed * 7 + i)), y * flat * (0.86 + 0.28 * h1(seed * 9 + i))]), f = (x, y, z) => to(x + lean * z * z, y, z);
  S.stack({ pts, to: f, skin, crease: 6, levels: [[0.66, -L * sink, mat], [1, L * 0.26, mat], [0.8, L * 0.6, mat], [0, L, mat]], cx: 0, cy: 0 });
}
/** 두 점을 잇는 모난 막대 */
function bar(S, a, b, { w, t = w, up = [0, 1, 0], mat = GOLD, skin, bevel = 0.22, ends = 1 }) {
  const d = sub(b, a), L = Math.hypot(...d), to = frame(a, d, up), pts = [[w, t], [w, -t], [-w, -t], [-w, t]], q = min(w, t) * bevel * 2;
  S.stack({ pts: pts.flatMap(([x, y], i) => { const s = i % 2 ? -1 : 1; return s > 0 ? [[x - Math.sign(x) * q, y], [x, y - Math.sign(y) * q]] : [[x, y - Math.sign(y) * q], [x - Math.sign(x) * q, y]]; }), to, skin, crease: 24, levels: [[0, 0, mat], [0.9 * ends, 0, mat], [1, q, mat], [1, L - q, mat], [0.9 * ends, L, mat], [0, L, mat]] });
}
/** 모난 고리 (팔찌). R 은 [가로, 세로] */
function band(S, { at, axis, R, h, t = 0.03, n = 10, skin, mat = GOLD, up }) {
  const to = frame(at, axis, up), row = (k, z) => poly(n, 1, PI / n).map(([x, y]) => [x * (R[0] + k), y * (R[1] + k), z]), rings = [row(-t, -h), row(t * 0.7, -h), row(t, -h * 0.72), row(t * 0.72, -h * 0.5), row(t * 0.72, h * 0.5), row(t, h * 0.72), row(t * 0.7, h), row(-t, h)], pts = [], faces = [];
  rings.forEach((r) => r.forEach((q) => { const p = to(...q); pts.push({ p, uv: [q[0], q[2]], e: 4, s: skin(p, 0, 0) }); }));
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; faces.push([j * n + i, j * n + k, (j + 1) * n + k], [j * n + i, (j + 1) * n + k, (j + 1) * n + i]); }
  S.mesh(pts, faces, { mat, crease: 20, c: (m) => { const rel = sub(m, at), ax = norm(axis), z = dot(rel, ax), o = sub(rel, mul(ax, z)), l = Math.hypot(...o) || 1; return add(at, mul(o, mix(R[0], R[1], 0.5) / l)); } });
}
/** 길을 따라가는 살덩이. rows: [x, y, z, 가로 반지름, 세로 반지름]. 면이 살아 있다 */
function loft(S, { rows, n = 8, seg = 9, mat = SCALE, skin, crease = 16, rough = 0.07, seed = 1, shape = () => 1, up = [0, 1, 0], uv }) {
  const ts = span(n), C = ts.map((t) => curve(rows, t)), F = C.map((_, i) => { const d = norm(sub(C[min(i + 1, n)].slice(0, 3), C[max(i - 1, 0)].slice(0, 3))), x = norm(cross(up, d)); return [x, cross(d, x)]; });
  const at = (u, v, i, j) => { const a = u * TAU + (j % 2 ? PI / seg : 0), k = (1 + (h1(seed * 53 + (i % seg) * 7 + j * 31) - 0.5) * 2 * rough) * shape(a, v); return add(C[j].slice(0, 3), add(mul(F[j][0], sin(a) * C[j][3] * k), mul(F[j][1], cos(a) * C[j][4] * k))); };
  S.surf({ us: span(seg), vs: ts, at, mat, skin, crease, uv, c: (p) => C.reduce((b, q) => (Math.hypot(...sub(q.slice(0, 3), p)) < Math.hypot(...sub(b, p)) ? q.slice(0, 3) : b), C[0].slice(0, 3)) });
  for (const j of [0, n]) if (C[j][3] > 0.012) S.surf({ us: span(seg), vs: [0, 1], at: (u, v) => { const p = at(u, 0, Math.round(u * seg), j); return mix3(p, C[j].slice(0, 3), v); }, mat, skin: (p) => skin(p, 0, j / n), crease, c: C[j ? n - 1 : 1].slice(0, 3) });
}
const mix3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
/** v 를 따라 뼈를 옮겨 간다. list: [[뼈, 그 뼈가 온전히 맡는 자리], ...] */
const along = (B, list) => (p, u, v) => { let i = 0; while (i < list.length - 2 && v > list[i + 1][1]) i++; const [a, t0] = list[i], [b, t1] = list[i + 1] || list[i]; return [B[b], B[a], 1 - smooth(t0, t1, v)].map((x, k) => (k < 2 ? x : 1 - x)).map((x, k, r) => (k === 0 ? r[0] : k === 1 ? r[1] : r[2])); };
const bones = (names) => ({ names, B: Object.fromEntries(names.map((k, i) => [k, i])) });
/** 이어진 사슬에 붙일 때의 살갗: [시작 뼈, 끝 뼈, 섞는 구간] 을 v 로 */
const chain = (B, list) => (p, u, v) => { for (let i = 0; i < list.length - 1; i++) { const [a, , t1] = list[i], [b] = list[i + 1]; if (v < t1 + 0.09) { const w = smooth(t1 - 0.09, t1 + 0.09, v); return [B[a], B[b], w]; } } const z = B[list.at(-1)[0]]; return [z, z, 0]; };
const one = (B, k) => () => [B[k], B[k], 0];

// ---------------------------------------------------------------- 균열 골렘
function golem() {
  const S = new Sculpt(), { names, B } = bones(['root', 'hips', 'chest', 'head', 'uaR', 'faR', 'haR', 'uaL', 'faL', 'haL', 'thR', 'ftR', 'thL', 'ftL']), k = (b) => one(B, b);
  chunk(S, { c: [0, 0.62, 0], r: [0.34, 0.2, 0.27], seed: 3, skin: k('hips'), boxy: 0.6 });
  chunk(S, { c: [0, 0.86, 0.05], r: [0.4, 0.27, 0.34], seed: 5, skin: k('hips'), boxy: 0.4 });
  chunk(S, { c: [0, 1.22, 0.0], r: [0.62, 0.42, 0.42], seed: 7, skin: k('chest'), boxy: 0.55, n: 16, wear: 0.05 });
  chunk(S, { c: [0, 1.46, -0.18], r: [0.52, 0.32, 0.36], seed: 9, skin: k('chest'), boxy: 0.35 });
  for (const s of [-1, 1]) {
    const R = s < 0 ? 'R' : 'L', ua = k(`ua${R}`), fa = k(`fa${R}`), ha = k(`ha${R}`), th = k(`th${R}`), ft = k(`ft${R}`), q = s < 0 ? 0 : 40;
    chunk(S, { c: [s * 0.27, 1.32, 0.24], r: [0.31, 0.27, 0.22], seed: 11 + q, rot: [s * 0.25, -0.1, 0], skin: k('chest'), boxy: 0.6 });
    chunk(S, { c: [s * 0.2, 1.02, 0.27], r: [0.21, 0.16, 0.15], seed: 13 + q, rot: [s * 0.2, 0.1, 0], skin: k('chest'), boxy: 0.5 });
    // 어깨와 팔
    chunk(S, { c: [s * 0.8, 1.42, 0], r: [0.37, 0.33, 0.37], seed: 15 + q, skin: ua, boxy: 0.45, n: 16, wear: 0.045 });
    chunk(S, { c: [s * 0.9, 1.07, 0.02], r: [0.21, 0.27, 0.22], seed: 17 + q, skin: ua, boxy: 0.5 });
    chunk(S, { c: [s * 0.97, 0.7, 0.07], r: [0.31, 0.33, 0.32], seed: 19 + q, skin: fa, boxy: 0.5, n: 16, wear: 0.045 });
    band(S, { at: [s * 0.97, 0.51, 0.08], axis: [s * 0.05, 1, 0], R: [0.285, 0.29], h: 0.075, t: 0.035, n: 9, skin: fa });
    band(S, { at: [s * 0.62, 1.48, 0.0], axis: [s * 1, 0.34, 0], R: [0.36, 0.4], h: 0.06, t: 0.035, n: 10, skin: k('chest') });
    // 주먹: 손등과 마디 넷, 엄지
    chunk(S, { c: [s * 0.97, 0.3, 0.1], r: [0.26, 0.2, 0.25], seed: 21 + q, skin: ha, boxy: 0.65 });
    for (let i = 0; i < 4; i++) chunk(S, { c: [s * 0.97 + (i - 1.5) * 0.125, 0.25 - 0.015 * abs(i - 1.5), 0.33], r: [0.072, 0.125, 0.1], seed: 23 + i + q, skin: ha, boxy: 0.8, n: 8, wear: 0.02 });
    chunk(S, { c: [s * 0.72, 0.3, 0.24], r: [0.075, 0.1, 0.13], seed: 29 + q, rot: [s * 0.4, 0, 0], skin: ha, boxy: 0.7, n: 8, wear: 0.02 });
    // 짧은 다리
    chunk(S, { c: [s * 0.27, 0.42, 0], r: [0.2, 0.2, 0.21], seed: 31 + q, skin: th, boxy: 0.5 });
    chunk(S, { c: [s * 0.29, 0.14, 0.05], r: [0.21, 0.145, 0.27], seed: 33 + q, skin: ft, boxy: 0.8 });
    // 수정: 어깨, 팔뚝
    for (const [a, d, L, w, i] of [[[0.82, 1.64, -0.06], [0.42, 1, -0.12], 0.62, 0.14, 1], [[1.0, 1.56, 0.08], [0.95, 0.9, 0.2], 0.42, 0.1, 2], [[0.66, 1.62, 0.14], [0.05, 1, 0.35], 0.36, 0.085, 3], [[0.92, 1.54, -0.24], [0.6, 0.7, -0.8], 0.4, 0.095, 4]]) shard(S, { at: [s * a[0], a[1], a[2]], dir: [s * d[0], d[1], d[2]], L, w, skin: ua, seed: i + q });
    for (const [a, d, L, w, i] of [[[1.16, 0.8, 0.02], [1, 0.95, -0.1], 0.5, 0.115, 5], [[1.2, 0.62, 0.16], [1, 0.3, 0.45], 0.36, 0.085, 6], [[1.1, 0.72, -0.18], [0.8, 0.7, -0.9], 0.36, 0.09, 7], [[1.04, 0.92, 0.2], [0.4, 0.9, 0.6], 0.3, 0.075, 8]]) shard(S, { at: [s * a[0], a[1], a[2]], dir: [s * d[0], d[1], d[2]], L, w, skin: fa, seed: i + q });
    // 가슴의 금띠와 옷깃
    bar(S, [s * 0.5, 1.6, 0.3], [s * 0.27, 1.46, 0.46], { w: 0.075, t: 0.035, up: [s * 0.2, 0.5, 1], skin: k('chest') });
    bar(S, [s * 0.29, 1.475, 0.45], [s * -0.012, 1.31, 0.545], { w: 0.066, t: 0.035, up: [0, 0.35, 1], skin: k('chest') });
    bar(S, [s * 0.49, 1.58, 0.31], [s * 0.42, 1.66, -0.16], { w: 0.06, t: 0.035, skin: k('chest') });
    // 눈
    S.stack({ pts: [[-0.045, 0.004], [-0.01, 0.026], [0.05, 0.016], [0.02, -0.018]].map(([x, y]) => [x * s, y]), to: frame([s * 0.062, 1.52, 0.5], [s * 0.25, 0, 1]), skin: k('head'), crease: 5, levels: [[1, -0.01, GEM], [1, 0.006, GEM], [0, 0.016, GEM]] });
  }
  // 등의 큰 수정
  for (const [a, d, L, w, i] of [[[0, 1.66, -0.16], [0, 1, -0.12], 0.95, 0.2, 1], [[-0.22, 1.62, -0.18], [-0.36, 1, -0.2], 0.66, 0.15, 2], [[0.22, 1.62, -0.18], [0.36, 1, -0.2], 0.66, 0.15, 3], [[-0.12, 1.6, -0.4], [-0.15, 0.7, -0.8], 0.6, 0.15, 4], [[0.16, 1.56, -0.42], [0.2, 0.6, -0.8], 0.5, 0.13, 5], [[-0.42, 1.6, -0.12], [-0.6, 1, -0.05], 0.4, 0.1, 6], [[0.42, 1.6, -0.12], [0.6, 1, -0.05], 0.4, 0.1, 7]]) shard(S, { at: a, dir: d, L, w, skin: k('chest'), seed: 60 + i });
  // 머리: 옷깃 뒤로 파묻혀 있다
  chunk(S, { c: [0, 1.53, 0.36], r: [0.16, 0.15, 0.16], seed: 35, skin: k('head'), boxy: 0.6 });
  chunk(S, { c: [0, 1.61, 0.43], r: [0.155, 0.055, 0.1], seed: 36, rot: [0, 0.25, 0], skin: k('head'), boxy: 0.8, n: 8, wear: 0.02 });
  // 가슴의 문양: 뾰족한 방패꼴과 꺾인 줄
  const E = frame([0, 1.13, 0.43], [0, 0.08, 1]), glow = (pts, z = 0) => S.stack({ pts, to: (x, y, q) => E(x, y, q + z), skin: k('chest'), crease: 5, cx: pts.reduce((a, p) => a + p[0], 0) / pts.length, cy: pts.reduce((a, p) => a + p[1], 0) / pts.length, levels: [[1, -0.05, GEM], [1, 0.012, GEM], [0.55, 0.035, GEM], [0, 0.038, GEM]] });
  glow([[0, 0.1], [0.042, 0.01], [0, -0.1], [-0.042, 0.01]], 0.05);
  for (const s of [-1, 1]) for (const p of [[[0.06, 0.03], [0.21, 0.15], [0.165, 0.045]], [[0.06, 0.03], [0.165, 0.045], [0.18, -0.02], [0.03, -0.12]], [[0.0, -0.15], [0.03, -0.12], [0.13, -0.075], [0.105, -0.135], [0.0, -0.24]]]) glow(p.map(([x, y]) => [x * s, y]), 0.05);
  return { S, names, J: { root: [0, 0, 0], hips: [0, 0.6, 0], chest: [0, 0.98, 0], head: [0, 1.44, 0.28], uaR: [-0.68, 1.42, 0], faR: [-0.93, 0.92, 0.04], haR: [-0.97, 0.44, 0.08], uaL: [0.68, 1.42, 0], faL: [0.93, 0.92, 0.04], haL: [0.97, 0.44, 0.08], thR: [-0.25, 0.56, 0], ftR: [-0.28, 0.26, 0], thL: [0.25, 0.56, 0], ftL: [0.28, 0.26, 0] } };
}

// ---------------------------------------------------------------- 그림자 사냥개
const QUAD = ['fuR', 'flR', 'fpR', 'fuL', 'flL', 'fpL', 'huR', 'hlR', 'hpR', 'huL', 'hlL', 'hpL'];
/** 네발짐승의 다리 하나. P: 위에서부터의 마디 넷, w 굵기 셋 */
function limb4(S, B, names, P, w, { seed, claw = GEM, mat = SCALE, claws = 3, foot = 0.11, up = [1, 0, 0] }) {
  const [a, b, c, d] = P, [U, L, F] = names, k = (x) => one(B, x);
  loft(S, { rows: [[...mix3(a, b, -0.12), w[0] * 0.7, w[0] * 0.85], [...a, w[0], w[0] * 1.25], [...mix3(a, b, 0.55), w[1] * 1.15, w[1] * 1.35], [...b, w[1], w[1] * 1.05]], n: 5, seg: 7, seed, skin: chain(B, [[U, 0, 0.93], [L, 1, 9]]), up, mat });
  loft(S, { rows: [[...mix3(b, c, -0.08), w[1] * 0.75, w[1] * 0.75], [...mix3(b, c, 0.25), w[1] * 0.98, w[1] * 1.1], [...mix3(b, c, 0.7), w[2] * 0.95, w[2]], [...c, w[2], w[2] * 0.95]], n: 5, seg: 7, seed: seed + 1, skin: k(L), up, mat });
  loft(S, { rows: [[...mix3(c, d, -0.15), w[2] * 0.9, w[2] * 0.9], [...mix3(c, d, 0.4), w[2] * 1.1, w[2]], [d[0], d[1] + 0.03, d[2], foot * 0.72, 0.055], [d[0], d[1] + 0.01, d[2] + foot * 0.9, foot * 0.75, 0.045], [d[0], d[1], d[2] + foot * 1.5, foot * 0.4, 0.02]], n: 6, seg: 7, seed: seed + 2, skin: k(F), mat });
  for (let i = 0; i < claws; i++) { const x = (i - (claws - 1) / 2) * foot * 0.62; shard(S, { at: [d[0] + x, d[1] + 0.02, d[2] + foot * 1.2], dir: [x * 1.6, -0.22, 1], L: foot * 1.25, w: foot * 0.24, mat: claw, skin: k(F), n: 5, seed: seed + i }); }
}
function hound() {
  const S = new Sculpt(), { names, B } = bones(['root', 'hips', 'chest', 'neck', 'head', 'jaw', ...QUAD, 't1', 't2', 't3']), k = (b) => one(B, b);
  const body = chain(B, [['hips', 0, 0.45], ['chest', 1, 9]]);
  loft(S, { rows: [[0, 0.74, -0.68, 0.08, 0.1], [0, 0.77, -0.55, 0.2, 0.2], [0, 0.73, -0.22, 0.19, 0.19], [0, 0.76, 0.08, 0.26, 0.29], [0, 0.8, 0.34, 0.28, 0.33], [0, 0.78, 0.55, 0.18, 0.22]], n: 9, seg: 10, seed: 2, skin: body, shape: (a) => 1 + 0.12 * pow(max(0, cos(a)), 6) });
  // 어깨와 엉덩이의 근육
  for (const s of [-1, 1]) {
    const R = s < 0 ? 'R' : 'L';
    chunk(S, { c: [s * 0.23, 0.78, 0.34], r: [0.13, 0.25, 0.2], seed: 3 + s, rot: [0, 0.35, 0], mat: SCALE, skin: () => [B.chest, B[`fu${R}`], 0.5], boxy: 0.2 });
    chunk(S, { c: [s * 0.18, 0.74, -0.46], r: [0.12, 0.22, 0.2], seed: 8 + s, rot: [0, -0.4, 0], mat: SCALE, skin: () => [B.hips, B[`hu${R}`], 0.5], boxy: 0.2 });
    limb4(S, B, [`fu${R}`, `fl${R}`, `fp${R}`], [[s * 0.25, 0.74, 0.36], [s * 0.3, 0.42, 0.24], [s * 0.29, 0.15, 0.4], [s * 0.29, 0.05, 0.47]], [0.12, 0.085, 0.066], { seed: 20 + s * 3 });
    limb4(S, B, [`hu${R}`, `hl${R}`, `hp${R}`], [[s * 0.19, 0.74, -0.46], [s * 0.25, 0.44, -0.26], [s * 0.25, 0.27, -0.62], [s * 0.25, 0.05, -0.55]], [0.13, 0.085, 0.056], { seed: 30 + s * 3 });
    // 앞다리를 덮은 수정
    for (const [a, d, L, w, i] of [[[0.33, 0.44, 0.2], [0.35, 0.7, -0.75], 0.34, 0.08, 1], [[0.35, 0.3, 0.32], [0.45, 0.55, -0.5], 0.26, 0.065, 2], [[0.31, 0.26, 0.44], [0.12, 0.75, 0.4], 0.2, 0.055, 3], [[0.34, 0.14, 0.44], [0.6, 0.4, 0.1], 0.18, 0.05, 4]]) shard(S, { at: [s * a[0], a[1], a[2]], dir: [s * d[0], d[1], d[2]], L, w, skin: k(`fl${R}`), seed: i + 50 });
    shard(S, { at: [s * 0.27, 0.4, -0.34], dir: [s * 0.4, 0.5, -0.9], L: 0.26, w: 0.06, skin: k(`hl${R}`), seed: 57 });
    // 금빛 귀와 눈썹뼈, 눈
    shard(S, { at: [s * 0.1, 0.93, 0.78], dir: [s * 0.42, 0.62, -0.75], L: 0.36, w: 0.06, mat: GOLD, skin: k('head'), n: 5, flat: 0.55, seed: 5 });
    shard(S, { at: [s * 0.13, 0.86, 0.74], dir: [s * 0.7, 0.25, -0.8], L: 0.24, w: 0.045, mat: GOLD, skin: k('head'), n: 5, flat: 0.6, seed: 6 });
    bar(S, [s * 0.115, 0.89, 0.86], [s * 0.03, 0.845, 1.03], { w: 0.022, t: 0.016, skin: k('head') });
    S.stack({ pts: [[-0.045, 0.012], [0.02, 0.02], [0.05, -0.006], [0, -0.02]].map(([x, y]) => [x * s, y]), to: frame([s * 0.104, 0.836, 0.95], [s * 0.85, 0.28, 0.6]), skin: k('head'), crease: 5, levels: [[1, -0.02, GEM], [1, 0.008, GEM], [0, 0.02, GEM]] });
    // 송곳니
    for (const [z, L] of [[1.2, 0.075], [1.12, 0.05]]) shard(S, { at: [s * 0.045, 0.705, z], dir: [s * 0.1, -1, 0.1], L, w: 0.013, mat: M.STEEL, skin: k('head'), n: 4, seed: 3 });
  }
  loft(S, { rows: [[0, 0.82, 0.4, 0.22, 0.25], [0, 0.87, 0.58, 0.18, 0.2], [0, 0.85, 0.76, 0.14, 0.14]], n: 4, seg: 9, seed: 5, skin: chain(B, [['chest', 0, 0.2], ['neck', 1, 9]]) });
  loft(S, { rows: [[0, 0.84, 0.68, 0.1, 0.1], [0, 0.85, 0.8, 0.15, 0.115], [0, 0.83, 0.92, 0.13, 0.095], [0, 0.785, 1.05, 0.082, 0.07], [0, 0.755, 1.2, 0.062, 0.052], [0, 0.74, 1.29, 0.03, 0.028]], n: 7, seg: 9, seed: 6, skin: k('head'), rough: 0.05 });
  loft(S, { rows: [[0, 0.75, 0.82, 0.09, 0.045], [0, 0.705, 0.98, 0.07, 0.035], [0, 0.665, 1.14, 0.045, 0.025], [0, 0.65, 1.21, 0.014, 0.012]], n: 5, seg: 7, seed: 7, skin: k('jaw'), rough: 0.05 });
  // 등줄기의 수정: 뒤로 누운 가시
  for (const [z, y, L, w, i] of [[0.62, 1.02, 0.3, 0.07, 1], [0.46, 1.08, 0.46, 0.09, 2], [0.28, 1.1, 0.56, 0.105, 3], [0.1, 1.03, 0.5, 0.095, 4], [-0.08, 0.95, 0.42, 0.085, 5], [-0.27, 0.91, 0.38, 0.08, 6], [-0.46, 0.93, 0.32, 0.07, 7]]) {
    const b = z > 0.55 ? 'neck' : z > -0.1 ? 'chest' : 'hips';
    shard(S, { at: [0, y - 0.03, z], dir: [0, 0.85, -0.75], L, w, skin: k(b), seed: 70 + i, flat: 1.2 });
    for (const s of [-1, 1]) if (i > 1) shard(S, { at: [s * 0.11, y - 0.07, z - 0.05], dir: [s * 0.5, 0.75, -0.8], L: L * 0.66, w: w * 0.72, skin: k(b), seed: 80 + i + s, flat: 1.1 });
  }
  // 꼬리: 수정이 깃털처럼 겹친다
  const tail = [[0, 0.78, -0.62], [0, 0.86, -0.86], [0, 0.98, -1.08], [0, 1.02, -1.32]];
  loft(S, { rows: tail.map((p, i) => [...p, [0.08, 0.065, 0.045, 0.02][i], [0.08, 0.06, 0.045, 0.02][i]]), n: 6, seg: 7, seed: 9, skin: chain(B, [['t1', 0, 0.36], ['t2', 0, 0.7], ['t3', 1, 9]]) });
  for (const [t, L, w] of [[0.18, 0.34, 0.07], [0.36, 0.42, 0.08], [0.55, 0.46, 0.085], [0.74, 0.5, 0.085], [0.95, 0.56, 0.09]]) { const p = curve(tail, t), b = t < 0.36 ? 't1' : t < 0.7 ? 't2' : 't3'; for (const s of [-1, 0, 1]) shard(S, { at: p, dir: [s * 0.55, 0.42 - abs(s) * 0.1, -1], L: L * (s ? 0.85 : 1), w: w * (s ? 0.8 : 1), skin: k(b), seed: 90 + t * 20 + s }); }
  return { S, names, J: { root: [0, 0, 0], hips: [0, 0.74, -0.42], chest: [0, 0.76, 0.1], neck: [0, 0.86, 0.5], head: [0, 0.86, 0.76], jaw: [0, 0.77, 0.86], fuR: [-0.25, 0.76, 0.36], flR: [-0.3, 0.42, 0.24], fpR: [-0.29, 0.15, 0.4], fuL: [0.25, 0.76, 0.36], flL: [0.3, 0.42, 0.24], fpL: [0.29, 0.15, 0.4], huR: [-0.19, 0.76, -0.46], hlR: [-0.25, 0.44, -0.26], hpR: [-0.25, 0.27, -0.62], huL: [0.19, 0.76, -0.46], hlL: [0.25, 0.44, -0.26], hpL: [0.25, 0.27, -0.62], t1: [0, 0.78, -0.62], t2: [0, 0.87, -0.88], t3: [0, 0.98, -1.1] } };
}

// ---------------------------------------------------------------- 공허 와이번: 날개는 옆으로 펼친 채 조각한다
function wyvern() {
  const S = new Sculpt(), { names, B } = bones(['root', 'hips', 'chest', 'n1', 'n2', 'head', 'jaw', ...QUAD, 'wr1', 'wr2', 'wr3', 'wl1', 'wl2', 'wl3', 't1', 't2', 't3', 't4']), k = (b) => one(B, b);
  loft(S, { rows: [[0, 0.84, -0.64, 0.09, 0.1], [0, 0.86, -0.48, 0.18, 0.18], [0, 0.86, -0.18, 0.18, 0.18], [0, 0.93, 0.1, 0.24, 0.27], [0, 0.98, 0.34, 0.22, 0.27], [0, 1.02, 0.5, 0.14, 0.18]], n: 9, seg: 10, seed: 12, skin: chain(B, [['hips', 0, 0.45], ['chest', 1, 9]]), shape: (a) => 1 + 0.1 * pow(max(0, cos(a)), 6) });
  const neck = [[0, 1.0, 0.36], [0, 1.16, 0.56], [0, 1.36, 0.64], [0, 1.52, 0.72], [0, 1.58, 0.86]];
  loft(S, { rows: neck.map((p, i) => [...p, [0.17, 0.13, 0.105, 0.095, 0.1][i], [0.2, 0.15, 0.115, 0.1, 0.1][i]]), n: 8, seg: 9, seed: 13, skin: chain(B, [['chest', 0, 0.12], ['n1', 0, 0.5], ['n2', 0, 0.88], ['head', 1, 9]]) });
  loft(S, { rows: [[0, 1.58, 0.78, 0.09, 0.09], [0, 1.6, 0.9, 0.135, 0.105], [0, 1.57, 1.02, 0.115, 0.085], [0, 1.52, 1.16, 0.075, 0.06], [0, 1.48, 1.32, 0.058, 0.046], [0, 1.455, 1.42, 0.022, 0.022]], n: 7, seg: 9, seed: 14, skin: k('head'), rough: 0.05 });
  loft(S, { rows: [[0, 1.51, 0.92, 0.085, 0.04], [0, 1.455, 1.08, 0.065, 0.03], [0, 1.41, 1.26, 0.042, 0.022], [0, 1.395, 1.34, 0.012, 0.01]], n: 5, seg: 7, seed: 15, skin: k('jaw'), rough: 0.05 });
  const tail = [[0, 0.86, -0.58], [0, 0.76, -0.88], [0, 0.58, -1.18], [0, 0.4, -1.5], [0, 0.34, -1.84], [0, 0.4, -2.14]];
  loft(S, { rows: tail.map((p, i) => [...p, [0.12, 0.095, 0.075, 0.056, 0.038, 0.015][i], [0.12, 0.095, 0.075, 0.056, 0.038, 0.015][i]]), n: 11, seg: 8, seed: 16, skin: chain(B, [['t1', 0, 0.25], ['t2', 0, 0.5], ['t3', 0, 0.75], ['t4', 1, 9]]) });
  // 등과 목과 꼬리의 가시
  for (const [p, L, w, b, i] of [[[0, 1.44, 0.56], 0.2, 0.045, 'n2', 1], [[0, 1.3, 0.5], 0.25, 0.055, 'n1', 2], [[0, 1.2, 0.36], 0.3, 0.065, 'chest', 3], [[0, 1.17, 0.18], 0.32, 0.07, 'chest', 4], [[0, 1.09, 0.0], 0.28, 0.065, 'chest', 5], [[0, 1.02, -0.2], 0.26, 0.06, 'hips', 6], [[0, 1.01, -0.4], 0.24, 0.055, 'hips', 7], [[0, 0.93, -0.66], 0.22, 0.055, 't1', 8], [[0, 0.81, -0.92], 0.24, 0.055, 't2', 9], [[0, 0.62, -1.2], 0.24, 0.05, 't2', 10], [[0, 0.44, -1.5], 0.22, 0.045, 't3', 11]]) shard(S, { at: p, dir: [0, 0.8, -0.8], L, w, skin: k(b), seed: 100 + i, flat: 1.3 });
  for (const [s, d, L] of [[-1, [-0.7, 0.25, -0.7], 0.34], [1, [0.7, 0.25, -0.7], 0.34], [0, [0, 0.3, -1], 0.5], [-0.6, [-0.35, 0.8, -0.5], 0.26], [0.6, [0.35, 0.8, -0.5], 0.26]]) shard(S, { at: [0, 0.39, -2.06], dir: d, L, w: 0.07, skin: k('t4'), seed: 120 + s * 5 });
  for (const s of [-1, 1]) {
    const R = s < 0 ? 'R' : 'L', r = R.toLowerCase(), X = (p) => [s * p[0], p[1], p[2]];
    chunk(S, { c: X([0.2, 0.95, 0.32]), r: [0.12, 0.23, 0.18], seed: 41 + s, rot: [0, 0.3, 0], mat: SCALE, skin: () => [B.chest, B[`fu${R}`], 0.5], boxy: 0.2 });
    chunk(S, { c: X([0.17, 0.84, -0.42]), r: [0.12, 0.22, 0.2], seed: 45 + s, rot: [0, -0.4, 0], mat: SCALE, skin: () => [B.hips, B[`hu${R}`], 0.5], boxy: 0.2 });
    limb4(S, B, [`fu${R}`, `fl${R}`, `fp${R}`], [[s * 0.22, 0.9, 0.34], [s * 0.3, 0.52, 0.2], [s * 0.29, 0.19, 0.4], [s * 0.29, 0.05, 0.46]], [0.11, 0.078, 0.062], { seed: 60 + s * 3, claw: GOLD, foot: 0.12 });
    limb4(S, B, [`hu${R}`, `hl${R}`, `hp${R}`], [[s * 0.19, 0.84, -0.42], [s * 0.27, 0.5, -0.22], [s * 0.27, 0.3, -0.58], [s * 0.27, 0.05, -0.5]], [0.13, 0.085, 0.056], { seed: 66 + s * 3, claw: GOLD, foot: 0.12 });
    band(S, { at: X([0.293, 0.3, 0.335]), axis: [0, -0.33, 0.2], R: [0.085, 0.088], h: 0.03, t: 0.018, n: 8, skin: k(`fl${R}`) });
    band(S, { at: X([0.297, 0.42, 0.262]), axis: [0, -0.33, 0.2], R: [0.095, 0.1], h: 0.02, t: 0.016, n: 8, skin: k(`fl${R}`) });
    shard(S, { at: X([0.3, 0.46, 0.18]), dir: [s * 0.3, 0.4, -1], L: 0.24, w: 0.055, skin: k(`fl${R}`), seed: 71 }), shard(S, { at: X([0.29, 0.46, -0.3]), dir: [s * 0.35, 0.45, -1], L: 0.24, w: 0.055, skin: k(`hl${R}`), seed: 72 });
    // 뿔: 뒤로 젖혀 휜 금빛 뿔 둘, 볼과 눈썹의 뼈
    for (const [a, b, c, w] of [[[0.075, 1.67, 0.9], [0.17, 1.86, 0.72], [0.15, 1.96, 0.42], 0.042], [[0.11, 1.61, 0.9], [0.24, 1.66, 0.74], [0.27, 1.7, 0.54], 0.03], [[0.1, 1.54, 0.92], [0.18, 1.52, 0.8], [0.2, 1.5, 0.66], 0.024]]) loft(S, { rows: [[...X(a), w, w], [...X(mix3(a, b, 0.6)), w * 0.9, w * 0.9], [...X(b), w * 0.66, w * 0.66], [...X(c), 0.004, 0.004]], n: 6, seg: 6, seed: 75, mat: GOLD, skin: k('head'), rough: 0.04, crease: 14 });
    bar(S, X([0.11, 1.675, 0.92]), X([0.026, 1.6, 1.12]), { w: 0.024, t: 0.018, skin: k('head') });
    S.stack({ pts: [[-0.045, 0.012], [0.02, 0.022], [0.05, -0.006], [0, -0.02]].map(([x, y]) => [x * s, y]), to: frame(X([0.096, 1.598, 1.045]), [s * 0.85, 0.28, 0.6]), skin: k('head'), crease: 5, levels: [[1, -0.02, GEM], [1, 0.008, GEM], [0, 0.02, GEM]] });
    for (const [z, L] of [[1.33, 0.07], [1.23, 0.05]]) shard(S, { at: X([0.04, 1.46, z]), dir: [s * 0.1, -1, 0.1], L, w: 0.012, mat: M.STEEL, skin: k('head'), n: 4, seed: 3 });
    // 날개
    const W = [`w${r}1`, `w${r}2`, `w${r}3`], sh = [0.15, 1.08, 0.22], el = [0.66, 1.12, 0.0], wr = [1.16, 1.14, 0.34], tips = [[2.2, 1.1, 0.06], [1.98, 1.08, -0.66], [1.42, 1.06, -1.0], [0.76, 1.03, -0.96]], rt = [0.14, 1.0, -0.42];
    const wing = (p) => { const x = abs(p[0]); return x < 0.9 ? [B[W[0]], B[W[1]], smooth(0.56, 0.78, x)] : [B[W[1]], B[W[2]], smooth(1.06, 1.3, x)]; };
    loft(S, { rows: [[...X(mix3(sh, el, -0.1)), 0.085, 0.085], [...X(mix3(sh, el, 0.4)), 0.075, 0.07], [...X(el), 0.058, 0.055]], n: 4, seg: 7, seed: 77, skin: k(W[0]) });
    loft(S, { rows: [[...X(mix3(el, wr, -0.06)), 0.05, 0.05], [...X(mix3(el, wr, 0.35)), 0.056, 0.054], [...X(wr), 0.042, 0.042]], n: 4, seg: 7, seed: 78, skin: k(W[1]) });
    shard(S, { at: X(add(wr, [0.0, 0.0, 0.0])), dir: [s * 0.15, 0.35, 1], L: 0.3, w: 0.045, mat: GOLD, skin: k(W[2]), n: 5, seed: 79 }), shard(S, { at: X(el), dir: [s * 0.1, 0.5, 1], L: 0.18, w: 0.035, mat: GOLD, skin: k(W[1]), n: 5, seed: 80 });
    chunk(S, { c: X(wr), r: 0.066, seed: 81, skin: k(W[2]), mat: GOLD, n: 8, wear: 0.012, boxy: 0.3 });
    const base = [wr, wr, wr, el];
    tips.forEach((t, i) => {
      const b = base[i], mid = add(mix3(b, t, 0.5), [i < 3 ? 0.05 : 0, 0.05, i < 3 ? 0.05 : 0]);
      loft(S, { rows: [[...X(b), 0.03, 0.03], [...X(mid), 0.022, 0.022], [...X(t), 0.008, 0.008]], n: 7, seg: 6, seed: 82 + i, skin: wing, rough: 0.03 });
      shard(S, { at: X(mix3(mid, t, 0.9)), dir: X(sub(t, mid)), L: 0.17, w: 0.024, mat: GOLD, skin: wing, n: 5, seed: 86 });
    });
    /** 막 한 폭: 밑변 a0-a1, 두 살의 끝 t0-t1, 가장자리는 안으로 휜다 */
    const web = (a0, a1, t0, t1, sag) => { for (const f of [0, 1]) S.surf({ us: span(8), vs: span(9), at: (u, v) => { const o = mix3(a0, a1, u), e = mix3(mix3(t0, t1, u), mix3(a0, a1, 0.5), sag * sin(PI * u)), bow = (x) => 0.05 * 4 * x * (1 - x), p = mix3(o, e, v), y = p[1] + bow(v) * (abs(u * 2 - 1)) - 0.05 * sin(PI * u) * v; return X([p[0] + bow(v) * 0.6 * abs(u * 2 - 1), y + (f ? -0.006 : 0.006), p[2] + bow(v) * 0.6 * abs(u * 2 - 1)]); }, mat: VEIL, skin: wing, crease: 50, uv: (u, v) => [u, 0.12 + 0.78 * v + 0.1 * abs(u * 2 - 1) * v], c: X([1, f ? 9 : -9, 0]) }); };
    web(wr, wr, tips[0], tips[1], 0.2), web(wr, wr, tips[1], tips[2], 0.2), web(wr, el, tips[2], tips[3], 0.17), web(el, sh, tips[3], rt, 0.15);
  }
  const J = { root: [0, 0, 0], hips: [0, 0.86, -0.38], chest: [0, 0.92, 0.08], n1: [0, 1.04, 0.42], n2: [0, 1.32, 0.63], head: [0, 1.57, 0.82], jaw: [0, 1.52, 0.95], t1: [0, 0.86, -0.58], t2: [0, 0.72, -0.96], t3: [0, 0.5, -1.32], t4: [0, 0.35, -1.7] };
  for (const [R, s] of [['R', -1], ['L', 1]]) Object.assign(J, { [`fu${R}`]: [s * 0.22, 0.92, 0.34], [`fl${R}`]: [s * 0.3, 0.52, 0.2], [`fp${R}`]: [s * 0.29, 0.19, 0.4], [`hu${R}`]: [s * 0.19, 0.86, -0.42], [`hl${R}`]: [s * 0.27, 0.5, -0.22], [`hp${R}`]: [s * 0.27, 0.3, -0.58], [`w${R.toLowerCase()}1`]: [s * 0.15, 1.08, 0.22], [`w${R.toLowerCase()}2`]: [s * 0.66, 1.12, 0], [`w${R.toLowerCase()}3`]: [s * 1.16, 1.14, 0.34] });
  return { S, names, J };
}

// ---------------------------------------------------------------- 균열의 주술사: 떠다니는 두건, 끝이 찢어져 타오르는 옷
function shaman() {
  const S = new Sculpt(), P = { ...JOINTS, hipY: 1.06, chestY: 1.2, neckY: 1.56, headY: 1.62, shX: 0.23, shY: 1.47, elY: 1.17, wrY: 0.9, arm: 0.86 }, names = [...HBONES], B = HB;
  torso(S, P, { plate: true, waist: 0.86, gemK: 0, collar: false }), hood(S, P, { k: 1.18, y: P.headY + 0.1, sharp: 1.7 }), cowl(S, P, { wide: 0.31, deep: 0.23, drop: 0.16, back: 0.1, roll: 0.03, trim: 0.03 });
  gem(S, { to: frame([0, 1.36, 0.235], [0, 0.2, 1]), w: 0.05, h: 0.085, h2: 0.11, skin: heroRigid('chest'), rim: 0.42 });
  for (const s of [-1, 1]) {
    const q = s < 0 ? 'R' : 'L', x = s * P.shX;
    S.stack({ pts: [[-0.03, 0.002], [0, 0.017], [0.034, 0.008], [0.006, -0.013]].map(([a, b]) => [a * s, b]), to: frame([s * 0.052, 1.71, 0.118], [s * 0.2, -0.1, 1]), skin: heroRigid('head'), crease: 5, levels: [[1, -0.03, GEM], [1, 0.004, GEM], [0, 0.012, GEM]] });
    arm(S, P, s, { r: 0.9, puff: 1.1, bracer: true, point: 0.06 }), hand(S, P, s, 'claw', { k: 1.25, mat: M.HIDE });
    // 어깨의 뾰족한 망토깃
    S.plate({ at: (u, v) => { const a = s * mix(0.5, 2.7, u), r = mix(0.2, 0.36 + 0.09 * sin(u * PI), v); return [sin(a) * r, P.shY + 0.075 - 0.13 * v + 0.03 * sin(u * PI) * v, cos(a) * r * 0.82]; }, c: [0, 1.2, 0], w: 0.022, h: 0.4, nu: 10, nv: 6, mat: M.CLOTH, skin: () => [B.chest, B[`ua${q}`], 0.35] });
    // 소매에서 늘어진 찢어진 자락
    for (const f of [0, 1]) S.surf({ us: span(8), vs: span(8), at: (u, v) => { const y0 = mix(P.elY + 0.02, P.wrY + 0.03, u), len = 0.2 + 0.32 * u + 0.12 * (Math.floor(u * 4.99) % 2) * v; return [x + s * 0.02 * sin(v * 5 + u * 3), y0 - len * v * 0.75, -0.03 - len * v * 0.85 + (f ? -0.004 : 0.004)]; }, mat: VEIL, skin: heroRigid(`fa${q}`), crease: 60, uv: (u, v) => [u, v], c: [f ? 9 : -9, 1, 0] });
    // 곁에 떠 있는 수정
    shard(S, { at: [s * 0.62, 1.5, 0.1], dir: [0, 1, 0], L: 0.2, w: 0.075, skin: heroRigid(s < 0 ? 'prR' : 'prL'), seed: 7, sink: 0.9, n: 6 });
  }
  belt(S, P, { gemK: 0.9, h: 0.06 });
  // 치마: 세 겹. 아래로 갈수록 갈가리 찢어지고 밝아진다
  const skirt = (a0, r0, r1, y0, len, teeth, ph, k) => {
    const saw = (a) => { const q = ((a / TAU) * teeth + ph) % 1, x = q < 0 ? q + 1 : q; return pow(abs(x * 2 - 1), 0.8); }, bone = (a) => { const c = cos(a), s = sin(a); return abs(c) > abs(s) ? (c > 0 ? 'sf' : 'sb') : s > 0 ? 'sl' : 'sr'; };
    for (const f of [0, 1]) S.surf({ us: span(teeth * 6), vs: span(12), at: (u, v) => { const a = u * TAU + a0, L = len * (0.72 + 0.38 * saw(a) + 0.12 * sin(a * 2 + ph * 5)), t = v * L, r = mix(r0, r1, pow(t / (len * 1.1), 0.85)) + 0.02 * sin(a * teeth + v * 4) * v; return [sin(a) * r, y0 - t, cos(a) * r * 0.86 - 0.16 * v * v + (f ? 0 : 0)].map((q, i) => (f ? (i === 1 ? q : q * 0.985) : q)); }, mat: VEIL, skin: (p, u, v) => { const a = u * TAU + a0; return [B.hips, B[bone(a)], smooth(0.05, 0.5, v)]; }, crease: 60, uv: (u, v) => [u * 3, k * pow(v, 1.3)], c: f ? (p) => [p[0] * 3, p[1], p[2] * 3] : [0, y0 - len / 2, 0] });
  };
  skirt(0, 0.15, 0.4, 1.1, 0.98, 7, 0.1, 1), skirt(0.4, 0.17, 0.52, 1.1, 0.72, 6, 0.6, 0.85), skirt(0.2, 0.12, 0.26, 1.08, 1.08, 5, 0.35, 1.1);
  // 등의 망토 두 가닥
  for (const [c, x0, d] of [['a', -0.13, -1], ['b', 0.13, 1]]) for (const f of [0, 1]) S.surf({ us: span(8), vs: span(16), at: (u, v) => { const w = mix(0.13, 0.22, v) * (v > 0.75 ? 1 - 0.75 * pow((v - 0.75) * 4, 1.4) : 1), q = u * 2 - 1; return [x0 + d * 0.2 * v + q * w, P.neckY - 0.06 - 0.98 * v - 0.1 * v * (Math.floor(u * 4.99) % 2), -0.17 - 0.34 * v - 0.03 * cos(q * 4 + v * 3) + (f ? -0.005 : 0.005)]; }, mat: VEIL, skin: (p, u, v) => { const q = clamp(v * 4, 0, 3.999), i = Math.floor(q), t = smooth(0.5, 1, q - i); return i < 3 ? [B[c + (i + 1)], B[c + (i + 2)], t] : [B[c + 4], B[c + 4], 0]; }, crease: 60, uv: (u, v) => [u, v * 1.05], c: [0, 1, f ? 9 : -9] });
  const J = joints(P);
  for (const [c, x] of [['a', -0.13], ['b', 0.13]]) for (let i = 0; i < 4; i++) J[c + (i + 1)] = [x + (x > 0 ? 1 : -1) * 0.05 * i, P.neckY - 0.06 - i * 0.245, -0.17 - 0.085 * i];
  Object.assign(J, { prR: [-0.62, 1.5, 0.1], prL: [0.62, 1.5, 0.1], sf: [0, 1.1, 0.1], sb: [0, 1.1, -0.1], sl: [0.12, 1.1, 0], sr: [-0.12, 1.1, 0] });
  return { S, names, J };
}

// ---------------------------------------------------------------- 균열의 돌문: 부서진 고리
function gate() {
  const S = new Sculpt(), { names, B } = bones(['root', 'ring', 'arc1', 'arc2', ...Array.from({ length: 8 }, (_, i) => `f${i}`)]), k = (b) => one(B, b), C = [0, 1.55, 0], R = 1.42;
  const arc = (a0, a1, n, b, seed, w = 0.3) => { for (let i = 0; i < n; i++) { const a = mix(a0, a1, (i + 0.5) / n), L = (abs(a1 - a0) * R) / n / 2; chunk(S, { c: [C[0] + sin(a) * R, C[1] + cos(a) * R, 0], r: [w * (0.96 + 0.12 * h1(seed + i)), L * 1.12, 0.27], rot: [0, 0, -a - PI / 2 + PI / 2], seed: seed + i, boxy: 1, n: 7, skin: k(b), wear: 0.045 }); } };
  // 바위는 고리의 접선을 따라 눕는다: r 의 y 가 접선 쪽
  arc(-1.72, 0.06, 5, 'arc1', 200, 0.33), arc(0.98, 2.1, 3, 'arc2', 210, 0.27);
  for (const [a, b] of [[-0.12, 'arc1'], [-1.0, 'arc1'], [1.1, 'arc2']]) { const p = [sin(a) * R, C[1] + cos(a) * R, 0], t = [cos(a), -sin(a), 0], n = [sin(a), cos(a), 0]; for (const z of [-1, 1]) bar(S, add(add(p, mul(n, -0.36)), [0, 0, z * 0.285]), add(add(p, mul(n, 0.37)), [0, 0, z * 0.285]), { w: 0.07, t: 0.03, up: [0, 0, 1], skin: k(b) }); for (const e of [-1, 1]) bar(S, add(add(p, mul(n, e * 0.355)), [0, 0, -0.3]), add(add(p, mul(n, e * 0.355)), [0, 0, 0.3]), { w: 0.07, t: 0.03, up: n, skin: k(b) }); }
  // 금테의 큰 줄
  for (const [a0, a1, b] of [[-0.86, -0.2, 'arc1'], [1.2, 1.95, 'arc2']]) for (let i = 0; i < 4; i++) { const f = (q) => { const a = mix(a0, a1, q / 4); return [sin(a) * (R + 0.3), C[1] + cos(a) * (R + 0.3), 0.2]; }; bar(S, f(i), f(i + 1.04), { w: 0.035, t: 0.05, up: [0, 0, 1], skin: k(b) }); }
  // 떠다니는 조각들
  [[-2.05, 2.2, 0.1, 0.24], [-1.75, 1.15, 0.2, 0.17], [1.72, 2.65, -0.1, 0.2], [2.0, 1.85, 0.1, 0.16], [0.75, 3.05, 0, 0.17], [-0.85, 3.2, 0.1, 0.13], [1.75, 0.95, 0.25, 0.2], [-1.5, 0.55, 0.35, 0.2]].forEach(([x, y, z, r], i) => chunk(S, { c: [x, y, z], r: [r * 0.75, r * 1.25, r * 0.7], rot: [i, i * 0.7, i * 1.3], seed: 220 + i, boxy: 0.7, n: 8, skin: k(`f${i}`), wear: 0.03 }));
  // 바닥에서 솟은 바위와 수정
  for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU + 0.2, q = 1.6 + 0.35 * h1(i + 5), r = 0.17 + 0.17 * h1(i + 9); if (abs(cos(a)) > 0.75 && cos(a) > 0) continue; chunk(S, { c: [sin(a) * q * 1.12, r * 0.55, cos(a) * q * 0.72], r: [r * 0.8, r * 1.35, r * 0.8], rot: [a, 0.5 * (h1(i) - 0.3), 0.6 * sin(a)], seed: 240 + i, boxy: 0.6, n: 8, skin: k('root') }); if (i % 2) shard(S, { at: [sin(a + 0.2) * q * 1.05, 0.03, cos(a + 0.2) * q * 0.66], dir: [sin(a) * 0.55, 1, cos(a) * 0.4], L: 0.5 + 0.3 * h1(i + 3), w: 0.1, skin: k('root'), seed: 260 + i }); }
  const J = { root: [0, 0, 0], ring: [...C], arc1: [...C], arc2: [...C] };
  [[-2.05, 2.2, 0.1], [-1.75, 1.15, 0.2], [1.72, 2.65, -0.1], [2.0, 1.85, 0.1], [0.75, 3.05, 0], [-0.85, 3.2, 0.1], [1.75, 0.95, 0.25], [-1.5, 0.55, 0.35]].forEach((p, i) => (J[`f${i}`] = p));
  return { S, names, J };
}

const LIST = { golem, wyvern, shaman, hound, gate }, [, , mode, name] = process.argv, file = new URL('../../js/beasts.js', import.meta.url);
function build(k) {
  const t = Date.now(), { S, J, names } = LIST[k](), bad = S.v.filter((v) => !v.s || v.p.some((x) => !Number.isFinite(x)) || v.s.some((x) => !Number.isFinite(x)));
  if (bad.length) throw new Error(`${k}: 잘못된 점 ${bad.length}개 ${JSON.stringify(bad[0])}`);
  S.shade(0.5, 32);
  const r = S.pack();
  console.error(`${k}: 점 ${r.n}, 세모 ${r.t}, 뼈 ${names.length}, ${Math.round(r.z.length / 1024)}KB, ${Date.now() - t}ms`);
  return { n: r.n, t: r.t, size: r.size, names, bones: names.map((b) => J[b].map((x) => Math.round(x * 1e4) / 1e4)), top: Math.round(max(...S.v.map((v) => v.p[1])) * 100) / 100, z: r.z };
}
if (mode === 'part') process.stdout.write(JSON.stringify(build(name)));
else {
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8').match(/BEAST_DATA = (\{[^]*\});/)[1]) : {}, want = mode ? mode.split(',') : Object.keys(LIST);
  await Promise.all(want.map((k) => new Promise((ok, no) => execFile(process.execPath, [process.argv[1], 'part', k], { maxBuffer: 1e8 }, (e, out, err) => (e ? no(new Error(err || e)) : (console.log(err.trim()), (old[k] = JSON.parse(out)), ok()))))));
  fs.writeFileSync(file, `// 균열의 몬스터 넷과 돌문의 모양. tools/heroes/beasts.mjs 가 만든다 (손으로 고치지 않는다). 담는 법은 heroes.js 와 같다\n'use strict';\nconst BEAST_DATA = ${JSON.stringify(Object.fromEntries(Object.keys(LIST).filter((k) => old[k]).map((k) => [k, old[k]])))};\n`);
  console.log(`js/beasts.js ${Math.round(fs.statSync(file).size / 1024)}KB`);
}
