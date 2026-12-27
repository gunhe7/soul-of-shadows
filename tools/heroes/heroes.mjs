// 2.1.1 까지 쓰던 다섯 유닛을 조각한다. 지금의 js/heroes.js 는 Blender 에서 만든 모델이라 덮어쓰지 않는다.  쓰는 법: node tools/heroes/heroes.mjs [이름]
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { Sculpt, M, B, BONES, rigid, byY, frame, span, curve, clamp, mix, smooth, wob, add, sub, mul, norm, sin, cos, abs, min, max, pow, sqrt, exp, PI, TAU } from './sculpt.mjs';
import { JOINTS, joints, DIA, gem, boss, torso, belt, hood, cowl, arm, hand, leg, tabard, tassets, drape } from './body.mjs';

const body = (o) => ({ ...JOINTS, ...o });
/** 오른손에 쥔 것의 틀: x 날이 보는 쪽(주먹 앞), y 옆, z 길이 */
const held = (P, s = -1) => { const x = s * P.shX, y = P.wrY - 0.08; return (a, b, c) => [x + b, y - a, c]; };
const poly = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i));
/** 네 갈래 별 */
const star = (r, k = 0.3, up = r) => poly(8, (a, i) => { const q = i % 2 ? k * r : i % 4 ? r : up; return [sin(a) * q, cos(a) * q]; });

function hilt(S, to, sk, { r = 0.0145, a = -0.13, b = 0.06, pommel = 0.026, wrap = 7 } = {}) {
  S.rope({ pts: [[0, 0, a], [0, 0, (a + b) / 2], [0, 0, b]].map((p) => to(...p)), r: (t) => r * (1 + 0.1 * sin(t * wrap * TAU)), seg: 10, n: 28, mat: M.HIDE, skin: sk, up: [1, 0, 0] });
  const e = frame(to(0, 0, a), sub(to(0, 0, a - 1), to(0, 0, a)), [1, 0, 0]);
  S.stack({ pts: poly(6, (t) => [sin(t) * pommel, cos(t) * pommel]), to: e, skin: sk, crease: 20, levels: [[0.6, -0.004, M.GOLD], [1, 0.012, M.GOLD], [0.9, 0.03, M.GOLD], [0, 0.056, M.GOLD]] });
}

// ---------------------------------------------------------------- 세라포트: 연 모양 방패와 넓은 수정검
function guard() {
  const S = new Sculpt(), P = body({ hipY: 0.94, hipX: 0.158, kneeY: 0.52, ankY: 0.105, chestY: 1.08, neckY: 1.5, headY: 1.55, shX: 0.355, shY: 1.42, elY: 1.1, wrY: 0.81, w: 1.5, arm: 1.48, leg: 1.42 });
  torso(S, P, { waist: 0.98, gemK: 1.55, gemAt: 1.36 });
  belt(S, P, { gemK: 1.35, h: 0.078 });
  hood(S, P, { k: 1.04, y: P.headY + 0.085 });
  cowl(S, P, { wide: 0.27, deep: 0.2, drop: 0.05, back: 0.04, y1: P.shY + 0.02, roll: 0.036 });
  for (const s of [-1, 1]) {
    arm(S, P, s, { point: 0.09 }), hand(S, P, s, 'grip', { k: 1.32 }), leg(S, P, s, { baggy: 1.04, knee: 1.12, boot: 1.24 });
    const q = s < 0 ? 'R' : 'L', x = s * P.shX, skA = () => [B.chest, B[`ua${q}`], 0.55];
    // 어깨 갑옷: 큰 돔 하나와 그 아래 겹친 두 장
    const dome = (a, b, R, y, lift) => [x + s * (0.02 + sin(b) * cos(a) * R[0]), y + cos(b) * R[1] + lift, sin(a) * sin(b) * R[2]];
    S.plate({ at: (u, v) => { const a = mix(-1.95, 1.95, u), b = mix(0.12, 1.5, v), f = 1 + 0.10 * pow(v, 6); return dome(a, b, [0.225 * f, 0.235, 0.232 * f], P.shY - 0.035, 0.024 * exp(-a * a * 6)); }, c: [x - s * 0.04, P.shY - 0.06, 0], w: 0.034, h: 0.5, nu: 16, nv: 9, mat: M.STEEL, skin: skA, crease: 38, t: 0.02 });
    S.plate({ at: (u, v) => { const a = mix(-1.5, 1.5, u), b = mix(0.95, 1.95, v); return dome(a, b, [0.208, 0.24, 0.212], P.shY - 0.075, 0); }, c: [x - s * 0.04, P.shY - 0.1, 0], w: 0.026, h: 0.45, nu: 14, nv: 6, mat: M.STEEL, skin: () => [B.chest, B[`ua${q}`], 0.75], crease: 38 });
    S.plate({ at: (u, v) => { const a = mix(-1.3, 1.3, u), b = mix(1.25, 2.25, v); return dome(a, b, [0.17, 0.25, 0.176], P.shY - 0.12, 0); }, c: [x - s * 0.04, P.shY - 0.15, 0], w: 0.022, h: 0.45, nu: 12, nv: 5, mat: M.PLATE, skin: () => [B.chest, B[`ua${q}`], 0.92], crease: 38 });
    // 목 옆에 솟은 깃
    S.plate({ at: (u, v) => { const z = mix(-0.15, 0.15, u); return [s * (0.2 + 0.05 * v + 0.015 * cos(z * 9)), P.shY + 0.07 + v * (0.14 - 1.6 * z * z) + 0.0, z * (1 - 0.2 * v) - 0.01]; }, c: [0, P.shY + 0.1, 0], w: 0.022, h: 0.45, nu: 8, nv: 4, mat: M.STEEL, skin: rigid('chest'), crease: 40 });
    for (const [a, d] of [[0.0, 0.2], [0.85, 0.2], [-0.85, 0.2]]) S.ball({ c: dome(a, 1.36, [0.236, 0.235, 0.243], P.shY - 0.035, 0), r: 0.013, mat: M.GOLD, skin: skA, seg: 8, n: 5 });
    // 허벅지 갑옷
    S.plate({ at: (u, v) => { const a = s * 0.55 + mix(-1.25, 1.25, u), y = mix(P.hipY - 0.13, P.kneeY + 0.12, v) - 0.03 * cos(a - s * 0.55) * v, k = mix(0.172, 0.138, v); return [s * P.hipX * 1.05 + sin(a) * k, y, cos(a) * k]; }, c: [s * P.hipX, 0.72, 0], w: 0.022, h: 0.42, nu: 12, nv: 6, mat: M.STEEL, skin: rigid(`th${q}`), crease: 34 });
  }
  tassets(S, P, [[0.42, 1.2, 0.27, 0.06, 0.012], [1.1, 1.95, 0.25, 0.075, 0.006], [1.85, 2.7, 0.23, 0.06, 0.012]], { trim: 0.021 });
  tabard(S, P, { w0: 0.1, w1: 0.118, len: 0.68, tip: 0.13, z: 0.21, trim: 0.018 });
  const J = joints(P, {});
  for (let i = 0; i < 4; i++) J[`a${i + 1}`] = [0, 1.4 - i * 0.25, -0.2];
  drape(S, { chain: 'a', J, w0: 0.24, w1: 0.33, len: 1.02, amp: 0.05, folds: 6, wrap: 0.05, notch: 0, trim: 0.02, nu: 18 });
  { // 검
    const to = held(P), sk = rigid('prR');
    hilt(S, to, sk, { r: 0.019, a: -0.12, b: 0.13, pommel: 0.036 });
    S.blade({ rows: [[0.15, -0.066, 0.066, 0.019, 0], [0.24, -0.062, 0.062, 0.02, 0], [0.32, -0.074, 0.074, 0.02, 0], [0.7, -0.07, 0.07, 0.018, 0], [0.98, -0.064, 0.064, 0.015, 0], [1.18, 0, 0, 0.002, 0]], to, mat: M.BLADE, skin: sk, smoothRows: false });
    S.blade({ rows: [[0.13, -0.03, 0.03, 0.029, 0], [0.3, -0.026, 0.026, 0.028, 0], [0.42, -0.012, 0.012, 0.025, 0], [0.52, 0, 0, 0.02, 0]], to, mat: M.GOLD, skin: sk, smoothRows: false });
    for (const e of [1, -1]) {
      const f = (x, y, z) => to(e * x, z, y);
      S.stack({ pts: [[0, 0.085], [0, 0.16], [0.075, 0.15], [0.15, 0.185], [0.2, 0.225], [0.205, 0.15], [0.23, 0.12], [0.165, 0.09], [0.09, 0.078]], to: f, skin: sk, cx: 0.1, cy: 0.12, c: f(0.1, 0.12, 0), levels: [[0, -0.034, M.GOLD], [0.72, -0.034, M.GOLD], [1, -0.014, M.GOLD], [1, 0.014, M.GOLD], [0.72, 0.034, M.GOLD], [0, 0.034, M.GOLD]] });
    }
    for (const e of [1, -1]) gem(S, { to: (x, y, z) => to(x, e * (0.03 + z), 0.125 + y), w: 0.032, h: 0.05, skin: sk, rim: 0.34 });
  }
  { // 방패: 안쪽 면이 팔에 붙는다. 바깥이 +x
    const sk = rigid('prL'), O = [P.shX + 0.135, P.wrY + 0.045, 0.02], W = 0.36, H0 = 0.56, H1 = 0.74;
    const out = [[0, 0.56], [0.1, 0.5], [0.2, 0.47], [0.3, 0.485], [0.36, 0.52], [0.372, 0.36], [0.362, 0.16], [0.335, -0.06], [0.29, -0.28], [0.2, -0.49], [0.1, -0.64], [0, -0.75]];
    const pts = [...out, ...out.slice(1, -1).reverse().map(([x, y]) => [-x, y])], bulge = (x, y) => 0.1 - 0.75 * x * x - 0.1 * y * y, f = frame(O, [1, 0, 0]);
    const to = (x, y, z) => f(x, y, z + bulge(x, y));
    const R = (k, z, m, e) => [k, z, m, e];
    S.stack({ pts, to, skin: sk, crease: 30, cy: -0.02, c: to(0, 0, -0.3), levels: [R(1, -0.03, M.GOLD), R(1.012, 0.004, M.GOLD), R(0.985, 0.022, M.GOLD), R(0.885, 0.022, M.GOLD), R(0.86, 0.004, M.GOLD), R(0.855, 0.002, M.PLATE), R(0.74, 0.004, M.PLATE), R(0.725, 0.012, M.GOLD), R(0.705, 0.012, M.GOLD), R(0.69, 0.004, M.PLATE), R(0.45, 0.008, M.PLATE), R(0.2, 0.01, M.PLATE), R(0, 0.011, M.PLATE)] });
    S.stack({ pts, to, skin: sk, crease: 60, cy: -0.02, c: to(0, 0, 0.3), levels: [R(1, -0.03, M.HIDE), R(0.6, -0.032, M.HIDE), R(0, -0.034, M.HIDE)] });
    for (const a of [0, 1]) S.stack({ pts: a ? star(0.15, 0.42).map(([x, y]) => [x * 0.7071 - y * 0.7071, x * 0.7071 + y * 0.7071]) : star(0.2, 0.24, 0.29), to: (x, y, z) => to(x, y + 0.0, z + 0.01), skin: sk, crease: 12, levels: [[1, 0, M.GOLD], [1, 0.012, M.GOLD], [0, a ? 0.03 : 0.045, M.GOLD]] });
    gem(S, { to: (x, y, z) => to(x, y, z + 0.034), w: 0.072, h: 0.115, h2: 0.13, skin: sk, rim: 0.24, deep: 0.42 });
    gem(S, { to: (x, y, z) => to(x, y + 0.455, z + 0.02), w: 0.026, h: 0.036, skin: sk, rim: 0.4 });
    for (const e of [-0.12, 0.12]) S.rope({ pts: [[-0.07, e], [-0.02, e], [0.0, e]].map(([a, b]) => [P.shX + 0.02 + a * 0.2, P.wrY - 0.08 + b, 0]), r: 0.012, seg: 6, n: 3, mat: M.HIDE, skin: sk });
  }
  return { S, J, P };
}

// ---------------------------------------------------------------- 블레이드러너: 휜 쌍검과 두 갈래 스카프
function curved(S, to, sk, { L = 0.84, w = 0.062, bow = 0.1, z0 = 0.09, tail = true } = {}) {
  // 등은 곧고 날은 앞으로 갈수록 넓어지다 뾰족해진다
  const rows = [[0, 0.024, 0.03], [0.1, 0.036, 0.036], [0.3, 0.046, 0.034], [0.55, 0.062, 0.03], [0.75, 0.07, 0.022], [0.9, 0.05, 0.008], [1, 0.0, 0.0]].map(([t, e, b]) => { const c = bow * (pow(t, 2.1) * -1 + 0.55 * t), k = w / 0.062; return [z0 + t * L, c + e * k, c - b * k, 0.013 * (1 - 0.8 * pow(t, 3)), c - 0.004]; });
  S.blade({ rows, to, mat: M.BLADE, skin: sk, n: 18, uv: undefined });
}
function swordlet(S, to, sk, { L, w, bow, k = 1 }) {
  hilt(S, to, sk, { r: 0.0135 * k, a: -0.12 * k, b: 0.07 * k, pommel: 0.022 * k });
  curved(S, to, sk, { L, w, bow, z0: 0.085 * k });
  for (const e of [1, -1]) { const f = (x, y, z) => to(e * x * k, z * k, y * k); S.stack({ pts: [[-0.004, 0.045], [-0.004, 0.105], [0.04, 0.13], [0.075, 0.17], [0.08, 0.12], [0.1, 0.07], [0.055, 0.05]], cx: 0.035, cy: 0.09, to: f, skin: sk, c: f(0.035, 0.09, 0), levels: [[0, -0.024, M.GOLD], [0.7, -0.024, M.GOLD], [1, -0.01, M.GOLD], [1, 0.01, M.GOLD], [0.7, 0.024, M.GOLD], [0, 0.024, M.GOLD]] }); }
  for (const e of [1, -1]) gem(S, { to: (x, y, z) => to(x, e * (0.02 * k + z), 0.085 * k + y), w: 0.018 * k, h: 0.03 * k, skin: sk, rim: 0.35 });
}
function blade() {
  const S = new Sculpt(), P = body({ arm: 1.06, leg: 1.06 });
  torso(S, P, { waist: 0.96, gemK: 0.95 }), belt(S, P, { gemK: 1.05 }), hood(S, P, {}), cowl(S, P, { wide: 0.262, drop: 0.1 });
  for (const s of [-1, 1]) arm(S, P, s, { point: 0.075 }), hand(S, P, s, 'grip', { k: 1.1 }), leg(S, P, s, { baggy: 1.16, boot: 1.08 });
  tassets(S, P, [[0.5, 1.25, 0.2, 0.06, 0.008], [1.15, 1.95, 0.25, 0.085, 0.0], [1.85, 2.75, 0.22, 0.07, 0.008]], { hang: 0.7 });
  tabard(S, P, { w0: 0.062, w1: 0.075, len: 0.5, tip: 0.09, z: 0.152 });
  const J = joints(P);
  for (const [c, x] of [['a', -0.055], ['b', 0.055]]) {
    for (let i = 0; i < 4; i++) J[`${c}${i + 1}`] = [x, P.neckY - 0.045 - i * 0.25, -0.17];
    drape(S, { chain: c, J, len: c === 'a' ? 1.12 : 0.98, x0: x * 1.4, taper: [[0.045], [0.066], [0.082], [0.088], [0.074], [0.03], [0.002]], w0: 0.05, w1: 0.08, folds: 2.4, amp: 0.018, twist: x * 20, trim: 0, nu: 7, nv: 24, thick: 0.004, notch: -0.02 });
  }
  S.ball({ c: [0, P.neckY - 0.03, -0.165], r: [0.07, 0.045, 0.035], mat: M.CLOTH, skin: rigid('chest'), seg: 12, n: 8 });
  for (const s of [-1, 1]) swordlet(S, held(P, s), rigid(s < 0 ? 'prR' : 'prL'), { L: 0.82, w: 0.07, bow: 0.17, k: 1.12 });
  return { S, J, P };
}

// ---------------------------------------------------------------- 아카르칸: 룬이 흐르는 긴 옷, 고리 지팡이
function mage() {
  const S = new Sculpt(), P = body({ hipY: 1.02, hipX: 0.09, kneeY: 0.55, chestY: 1.17, neckY: 1.6, headY: 1.66, shX: 0.215, shY: 1.505, elY: 1.215, wrY: 0.955, w: 0.94, arm: 0.92, leg: 0.95 });
  torso(S, P, { waist: 0.92, gemK: 1.05, gemAt: 1.47 }), belt(S, P, { gemK: 1.2 }), hood(S, P, { k: 1.02 });
  cowl(S, P, { wide: 0.275, deep: 0.2, drop: 0.12, back: 0.12, roll: 0.022, y1: P.shY - 0.01 });
  for (const s of [-1, 1]) {
    arm(S, P, s, { bracer: false, puff: 1.05 }), hand(S, P, s, s < 0 ? 'grip' : 'open', { k: 1.08, mat: M.HIDE, plate: false });
    const q = s < 0 ? 'R' : 'L', x = s * P.shX;
    // 어깨를 덮는 뾰족한 두 겹
    for (const [k, y, w, l] of [[1, 0.055, 0.105, 0.2], [1.12, 0.01, 0.1, 0.24]]) S.plate({ at: (u, v) => { const e = u * 2 - 1, a = s * (PI / 2 + e * 0.95), t = v, r = mix(0.12, 0.335 * k, pow(t, 0.8)) - 0.03 * e * e * t; return [sin(a) * r, P.shY + y + 0.05 - (l + 0.1 * (1 - abs(e))) * pow(t, 1.7), cos(a) * r * 0.86]; }, c: [0, P.shY - 0.1, 0], w: 0.015, h: 0.4, t: 0.008, nu: 10, nv: 7, mat: k > 1 ? M.PLATE : M.CLOTH, skin: (p, u, v) => [B.chest, B[`ua${q}`], 0.5 * smooth(0.15, 0.34, abs(p[0]))], crease: 40, sides: [1, 1, 0, 1] });
    // 넓은 소매: 뒤쪽(팔을 들면 아래쪽)이 길게 늘어진다
    const sl = (u, v, g = 0) => { const a = u * TAU, b = pow(max(0, -cos(a)), 1.6), y = mix(P.elY + 0.13, P.wrY + 0.015, v) - 0.13 * b * pow(v, 2), r = mix(0.068, 0.108, pow(v, 1.3)) + g + 0.006 * sin(a * 5 + v * 4) * v; return [x + sin(a) * r * (1 - 0.15 * b * v), y, cos(a) * r - 0.2 * b * pow(v, 1.7)]; };
    const skS = (p) => [B[`fa${q}`], B[`ua${q}`], smooth(P.elY - 0.05, P.elY + 0.06, p[1]) * (p[2] < -0.1 ? 0.4 : 1)];
    S.surf({ us: span(30), vs: [...span(12, 0, 0.94), 0.97, 1], at: (u, v) => sl(u, v), mat: M.CLOTH, skin: skS, trim: { w: 0.018, v1: 1 }, c: (p) => [x, p[1], p[2] * 0.5], crease: 60, uv: (u, v) => [u, v * 0.5] });
    S.surf({ us: span(24), vs: span(6, 0.2, 1), at: (u, v) => { const p = sl(u, v, -0.008); return [p[0], p[1] + 0.004, p[2] + (p[2] < -0.1 ? 0.008 : 0)]; }, mat: M.LINING, skin: skS, c: (p) => [x + (p[0] - x) * 9, p[1], p[2] * 9], crease: 60 });
  }
  // 옷자락: 안쪽 자락과 앞이 갈라진 바깥 자락
  const yT = P.hipY + 0.08, ring4 = ['sf', 'sl', 'sb', 'sr'], skR = (p) => { const a = ((Math.atan2(p[0], p[2]) + TAU) % TAU) / (PI / 2), i = Math.floor(a) % 4; return [B[ring4[i]], B[ring4[(i + 1) % 4]], smooth(0.1, 0.9, a - Math.floor(a))]; };
  const flare = (a, v, k) => { const w = pow(v, 1.5), f = sin(a * 7 + 0.7) * 0.6 + sin(a * 11 + v * 2) * 0.4; return k * (0.128 + 0.34 * w + 0.022 * f * v * (0.4 + v)); };
  S.surf({ us: span(56), vs: span(16), at: (u, v) => { const a = u * TAU, r = flare(a, v, 0.88); return [sin(a) * r * 1.1, mix(yT, 0.015, v), cos(a) * r]; }, mat: M.DARK, skin: skR, c: (p) => [0, p[1], 0], crease: 60, uv: (u, v) => [u * 2.4, v] });
  const outer = (u, v, g = 0) => { const gap = mix(0.42, 0.5, v), a = mix(gap, TAU - gap, u), r = flare(a, v, 1) + 0.012 + g, t = pow(v, 1.2); return [sin(a) * r * 1.12, mix(yT + 0.01, 0.045 + 0.05 * pow(abs(cos(a * 2)), 3), v), cos(a) * r * (cos(a) < 0 ? 1.12 : 1) - 0.02 * t]; };
  S.surf({ us: [0, 0.008, 0.02, 0.035, ...span(46, 0.05, 0.95), 0.965, 0.98, 0.992, 1], vs: [...span(16, 0, 0.95), 0.975, 1], at: (u, v) => outer(u, v), mat: M.RUNE, skin: skR, trim: { w: 0.021, u0: 1, u1: 1, v1: 1 }, c: (p) => [0, p[1], 0], crease: 60, uv: (u, v, p) => [(u < 0.5 ? u : u - 1) * 1.9 * (0.5 + v), 1.4 + v] });
  S.surf({ us: span(40), vs: span(10, 0.1, 1), at: (u, v) => { const p = outer(u, v, -0.01); return p; }, mat: M.LINING, skin: skR, c: (p) => [p[0] * 9, p[1], p[2] * 9], crease: 60 });
  tabard(S, P, { w0: 0.07, w1: 0.105, len: 1.0, tip: 0.13, z: 0.158, trim: 0.018, y: P.hipY + 0.07, flare: 0.33 });
  tassets(S, P, [[0.45, 1.3, 0.2, 0.075, 0.012], [1.2, 2.1, 0.25, 0.085, 0.004], [2.0, 3.05, 0.22, 0.08, 0.012]], { hang: 0.15, y: P.hipY + 0.04 });
  const J = joints(P);
  { // 지팡이
    const x = -P.shX, y = P.wrY - 0.08, sk = rigid('prR'), to = (a, b, c) => [x + a, y + b, c];
    S.rope({ pts: span(8, -1.02, 0.84).map((z) => to(0.004 * sin(z * 5), 0.004 * cos(z * 4), z)), r: (t) => 0.0135 + 0.0022 * sin(t * 40), seg: 10, n: 44, mat: M.HIDE, skin: sk, up: [1, 0, 0] });
    const up = (zz) => frame(to(0, 0, zz), [0, 0, 1], [0, 1, 0]), cone = (zz, lv) => S.stack({ pts: poly(8, (t) => [sin(t), cos(t)]), to: up(zz), skin: sk, crease: 24, levels: lv.map(([r, h]) => [r, h, M.GOLD]) });
    cone(-1.08, [[0, 0], [0.012, 0.03], [0.02, 0.07], [0.015, 0.09], [0.022, 0.1], [0.013, 0.12]]);
    cone(-0.3, [[0.014, 0], [0.021, 0.008], [0.021, 0.02], [0.014, 0.03]]), cone(0.3, [[0.014, 0], [0.021, 0.008], [0.021, 0.02], [0.014, 0.03]]);
    cone(0.78, [[0.015, 0], [0.027, 0.02], [0.018, 0.035], [0.034, 0.07], [0.04, 0.09], [0.012, 0.12], [0, 0.13]]);
    const flat = (cz) => (a, b, c) => to(a, c, cz + b), C = 1.13; // 고리는 지팡이를 세웠을 때 앞을 본다
    gem(S, { to: (a, b, c) => to(a, c + 0.02, 0.86 + b), w: 0.022, h: 0.034, skin: sk }), gem(S, { to: (a, b, c) => to(-a, -c - 0.02, 0.86 + b), w: 0.022, h: 0.034, skin: sk });
    S.ring({ to: flat(C), R: 0.17, r: 0.0155, mat: M.GOLD, skin: sk, seg: 44, flat: 1.5 });
    S.ring({ to: (a, b, c) => { const q = 0.42, d = 0.62; const yy = b * cos(d) - c * sin(d), zz = b * sin(d) + c * cos(d); return to(a * cos(q) - yy * sin(q), zz, C + a * sin(q) + yy * cos(q)); }, R: 0.262, r: 0.0075, mat: M.GOLD, skin: sk, seg: 48, side: 6 });
    // 고리 위의 불꽃 모양 뿔
    for (const [e, l, a0] of [[1, 0.16, 0.0], [1, 0.1, 0.55], [-1, 0.1, 0.55]]) S.stack({ pts: [[-0.03, 0], [-0.016, 0.05], [-0.024, 0.1], [0.004, 0.16], [0.012, 0.09], [0.03, 0.04], [0.03, 0]].map(([a, b]) => [a * (l / 0.16), b * (l / 0.16)]), cx: 0, cy: 0.04, to: (a, b, c) => { const r = 0.175 + b, t = e * a0 + a / 0.18; return to(sin(t) * r, c, C + cos(t) * r); }, skin: sk, crease: 25, levels: [[0, -0.014, M.GOLD], [0.6, -0.013, M.GOLD], [1, 0, M.GOLD], [0.6, 0.013, M.GOLD], [0, 0.014, M.GOLD]] });
    for (let i = 0; i < 4; i++) S.rope({ pts: [[0.16, 0], [0.12, 0], [0.1, 0]].map(([r]) => { const t = (i * PI) / 2 + PI / 4; return to(sin(t) * r, 0, C + cos(t) * r); }), r: (t) => mix(0.007, 0.002, t), seg: 5, n: 4, mat: M.GOLD, skin: sk, up: [0, 1, 0] });
    S.ball({ c: to(0, 0, C), r: 0.094, mat: M.ORB, skin: sk, seg: 26, n: 16 });
  }
  J.prL = [P.shX, P.wrY - 0.05, 0];
  S.ball({ c: J.prL, r: 0.098, mat: M.ORB, skin: rigid('prL'), seg: 26, n: 16 }); // 손 위에 떠 있는 구슬
  return { S, J, P };
}

// ---------------------------------------------------------------- 스타스톰: 금빛 표창과 긴 망토
function shuriken(S, to, sk, R = 0.2) {
  const pts = star(R, 0.34);
  for (const e of [1, -1]) {
    const f = (x, y, z) => to(x, y, e * z);
    S.stack({ pts, to: f, skin: sk, crease: 10, c: f(0, 0, -0.1), levels: [[1, 0, M.GOLD], [(x, y, i) => (i % 2 ? [x * 0.94, y * 0.94, 0.012] : [x * 0.9, y * 0.9, 0.008]), 0, M.GOLD], [(x, y, i) => (i % 2 ? [x * 0.5, y * 0.5, 0.026] : [x * 0.3, y * 0.3, 0.026]), 0, M.GOLD], [0, 0.03, M.GOLD]] });
    gem(S, { to: (x, y, z) => f(x, y, z + 0.024), w: R * 0.19, h: R * 0.23, skin: sk, rim: 0.36, deep: 0.5 });
  }
}
function starman() {
  const S = new Sculpt(), P = body({ hipY: 0.98, kneeY: 0.54, chestY: 1.11, neckY: 1.52, headY: 1.58, shY: 1.43, elY: 1.14, wrY: 0.88, arm: 1.0, leg: 1.04 });
  torso(S, P, { waist: 0.94, gemK: 1.05, gemAt: 1.4 }), belt(S, P, { gemK: 1.12 }), hood(S, P, {}), cowl(S, P, { wide: 0.258, drop: 0.13 });
  for (const s of [-1, 1]) arm(S, P, s, { point: 0.085 }), hand(S, P, s, s < 0 ? 'grip' : 'claw', { k: s < 0 ? 1.08 : 1.2, mat: s < 0 ? M.HIDE : M.STEEL }), leg(S, P, s, { baggy: 1.1, boot: 1.06, knee: 1.06 });
  tassets(S, P, [[0.42, 1.12, 0.26, 0.07, 0.01], [1.02, 1.75, 0.3, 0.1, 0.002], [1.65, 2.4, 0.28, 0.09, 0.01], [2.3, 3.0, 0.24, 0.07, 0.002]], { hang: 0.55 });
  tabard(S, P, { w0: 0.06, w1: 0.082, len: 0.56, tip: 0.1, z: 0.152 });
  const J = joints(P);
  for (let i = 0; i < 4; i++) J[`a${i + 1}`] = [0, P.neckY - 0.05 - i * 0.25, -0.155];
  drape(S, { chain: 'a', J, w0: 0.165, w1: 0.34, len: 1.18, amp: 0.05, folds: 5.5, wrap: 0.07, notch: -0.1, trim: 0.017, nu: 20 });
  { const x = -P.shX, y = P.wrY - 0.085; shuriken(S, (a, b, c) => { const q = 0.7071; return [x + c, y - (a * q - b * q) * 0.98, 0.155 + (a * q + b * q) * 0.98]; }, rigid('prR'), 0.215); }
  // 허리에 찬 여벌 표창
  for (const s of [-1, 1]) { const f = frame([s * 0.2, P.hipY - 0.0, -0.06], [s, 0.1, -0.35]); shuriken(S, (a, b, c) => f(a, b, c), rigid('hips'), 0.085); }
  return { S, J, P };
}

// ---------------------------------------------------------------- 섀도우스트라이커: 짧은 곡도와 흩날리는 목도리
function rogue() {
  const S = new Sculpt(), P = body({ hipY: 0.9, hipX: 0.1, kneeY: 0.5, ankY: 0.098, chestY: 1.02, neckY: 1.4, headY: 1.46, shX: 0.205, shY: 1.315, elY: 1.045, wrY: 0.805, w: 0.94, arm: 0.98, leg: 1.0 });
  torso(S, P, { waist: 0.95, gemK: 0.85, gemAt: 1.29 }), belt(S, P, { gemK: 0.95 }), hood(S, P, { k: 0.99, sharp: 1.15 }), cowl(S, P, { wide: 0.262, deep: 0.2, drop: 0.12, roll: 0.036, folds: 1.3 });
  for (const s of [-1, 1]) arm(S, P, s, { point: 0.07, steel: M.STEEL }), hand(S, P, s, s < 0 ? 'grip' : 'claw', { k: s < 0 ? 1.06 : 1.16, mat: s < 0 ? M.HIDE : M.STEEL }), leg(S, P, s, { baggy: 1.2, boot: 1.04, knee: 0.95 });
  tassets(S, P, [[0.55, 1.35, 0.17, 0.05, 0.008], [1.25, 2.1, 0.2, 0.065, 0.0]], { hang: 0.75 });
  // 뒤로 길게 갈라진 외투 자락
  for (const s of [-1, 1]) S.plate({ at: (u, v) => { const a = s * mix(1.75, 3.05, u), r = 0.15 + 0.13 * pow(v, 1.1); return [sin(a) * r * 1.1, P.hipY + 0.03 - (0.52 - 0.12 * (1 - u)) * v, cos(a) * r - 0.05 * v]; }, c: [0, 0.7, 0], w: 0.015, h: 0.35, t: 0.007, nu: 8, nv: 10, mat: M.DARK, back: M.LINING, skin: (p) => [B.hips, B.sb, smooth(P.hipY, P.hipY - 0.14, p[1])], crease: 50, sides: [1, 1, 0, 1] });
  tabard(S, P, { w0: 0.055, w1: 0.066, len: 0.4, tip: 0.08, z: 0.145 });
  const J = joints(P);
  for (let i = 0; i < 4; i++) J[`a${i + 1}`] = [0.03, P.neckY - 0.04 - i * 0.28, -0.175], J[`b${i + 1}`] = [-0.05, P.neckY - 0.05 - i * 0.2, -0.17];
  drape(S, { chain: 'a', J, len: 1.3, x0: 0.05, taper: [[0.05], [0.085], [0.1], [0.108], [0.1], [0.06], [0.004]], w0: 0.05, w1: 0.1, folds: 2.2, amp: 0.022, trim: 0, nu: 8, nv: 26, thick: 0.004 });
  drape(S, { chain: 'b', J, len: 0.72, x0: -0.05, taper: [[0.04], [0.06], [0.07], [0.05], [0.003]], w0: 0.05, w1: 0.07, folds: 2.2, amp: 0.018, trim: 0, nu: 7, nv: 16, thick: 0.004 });
  S.ball({ c: [0, P.neckY - 0.03, -0.165], r: [0.08, 0.05, 0.04], mat: M.CLOTH, skin: rigid('chest'), seg: 12, n: 8 });
  swordlet(S, held(P), rigid('prR'), { L: 0.5, w: 0.082, bow: 0.12, k: 1.06 });
  return { S, J, P };
}

const LIST = { guard, blade, mage, star: starman, rogue }, [, , mode, name] = process.argv, file = new URL('../../js/heroes.js', import.meta.url);
/** 하나를 조각해 묶는다 */
function build(k) {
  const t = Date.now(), { S, J } = LIST[k](), bad = S.v.filter((v) => !v.s || v.p.some((x) => !Number.isFinite(x)) || v.s.some((x) => !Number.isFinite(x)));
  if (bad.length) throw new Error(`${k}: 잘못된 점 ${bad.length}개 ${JSON.stringify(bad[0])}`);
  S.shade();
  const r = S.pack();
  console.error(`${k}: 점 ${r.n}, 세모 ${r.t}, ${Math.round(r.z.length / 1024)}KB, ${Date.now() - t}ms`);
  return { n: r.n, t: r.t, size: r.size, bones: BONES.map((b) => J[b].map((x) => Math.round(x * 1e4) / 1e4)), top: Math.round(max(...S.v.map((v) => v.p[1])) * 100) / 100, z: r.z };
}
if (mode === 'part') process.stdout.write(JSON.stringify(build(name)));
else { // 다섯을 나란히 만들어 한 파일로 모은다. 이름을 주면 그것만 새로 만든다
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').slice(0, 200).includes('Blender')) throw new Error('js/heroes.js 는 Blender 에서 만든 모델입니다. 옛 모양으로 되돌리려면 먼저 그 파일을 치우세요');
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8').match(/HERO_DATA = (\{[^]*\});/)[1]) : {}, want = mode ? mode.split(',') : Object.keys(LIST);
  await Promise.all(want.map((k) => new Promise((ok, no) => execFile(process.execPath, [process.argv[1], 'part', k], { maxBuffer: 1e8 }, (e, out, err) => (e ? no(new Error(err || e)) : (console.log(err.trim()), (old[k] = JSON.parse(out)), ok()))))));
  fs.writeFileSync(file, `// 다섯 유닛의 모양. tools/heroes/heroes.mjs 가 만든다 (손으로 고치지 않는다).\n// 정점 하나 20바이트: 자리 3, 재질, 가려짐, 법선 3, 금테까지의 거리, 무늬 자리 2, 뼈 둘과 섞는 정도\n'use strict';\nconst HERO_DATA = ${JSON.stringify(Object.fromEntries(Object.keys(LIST).map((k) => [k, old[k]])))};\n`);
  console.log(`js/heroes.js ${Math.round(fs.statSync(file).size / 1024)}KB`);
}
