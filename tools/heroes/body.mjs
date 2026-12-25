// 다섯 유닛이 함께 쓰는 몸의 조각: 몸통, 두건, 팔, 손, 다리, 장화, 보석, 천
import { Sculpt, M, B, rigid, byY, frame, span, curve, clamp, mix, smooth, wob, add, sub, mul, norm, cross, dot, sin, cos, abs, min, max, pow, sqrt, atan2, exp, PI, TAU } from './sculpt.mjs';

/** 뼈마디의 자리. w 는 몸의 굵기 */
export const JOINTS = { hipY: 0.96, hipX: 0.108, kneeY: 0.53, ankY: 0.1, chestY: 1.09, neckY: 1.49, headY: 1.55, shX: 0.222, shY: 1.4, elY: 1.115, wrY: 0.865, w: 1, arm: 1, leg: 1 };
export const joints = (P, more = {}) => {
  const j = { root: [0, 0, 0], hips: [0, P.hipY, 0], chest: [0, P.chestY, 0], head: [0, P.headY, -0.01] };
  for (const [q, s] of [['R', -1], ['L', 1]]) Object.assign(j, { [`ua${q}`]: [s * P.shX, P.shY, 0], [`fa${q}`]: [s * P.shX, P.elY, 0], [`ha${q}`]: [s * P.shX, P.wrY, 0], [`th${q}`]: [s * P.hipX, P.hipY - 0.03, 0], [`sh${q}`]: [s * P.hipX, P.kneeY, 0], [`ft${q}`]: [s * P.hipX, P.ankY, 0], [`pr${q}`]: [s * P.shX, P.wrY - 0.08, 0] });
  for (const k of 'ab') for (let i = 0; i < 4; i++) j[k + (i + 1)] = [0, P.neckY - 0.06 - i * 0.25, -0.12];
  Object.assign(j, { sf: [0, P.hipY + 0.06, 0.1], sb: [0, P.hipY + 0.06, -0.1], sl: [0.12, P.hipY + 0.06, 0], sr: [-0.12, P.hipY + 0.06, 0] }, more);
  return j;
};
const side = (s) => (s < 0 ? 'R' : 'L');
export const DIA = (w, h, h2 = h) => [[0, h], [w, 0], [0, -h2], [-w, 0]];

/** 금테를 두른 보석. to 는 frame 이 만든 틀 */
export function gem(S, { to, w, h, h2 = h, skin, rim = 0.3, deep = 0.55, base = true }) {
  const k = 1 + rim;
  if (base) S.stack({ pts: DIA(w * k * 1.1, h * k * 1.06, h2 * k * 1.06), to, skin, levels: [[1, -0.012, M.GOLD], [1, 0.004, M.GOLD], [0.94, 0.014, M.GOLD], [0.8, 0.012, M.GOLD], [0.74, 0.0, M.GOLD]] });
  const d = w * deep;
  S.stack({ pts: DIA(w, h, h2), to, skin, crease: 5, levels: [[1, 0, M.GEM], [1.0, 0.006, M.GEM], [0.42, d, M.GEM], [0, d * 1.04, M.GEM]] });
}

/** 마름모꼴의 볼록한 갑옷 조각 (무릎, 허리띠 장식) */
export function boss(S, { to, pts, skin, h = 0.05, rim = 0.8, mat = M.STEEL, t = 0.016, bend }) {
  const f = bend ? (x, y, z) => to(x, y, z - bend * x * x) : to;
  S.stack({ pts, to: f, skin, levels: [[1, -t, M.GOLD, 0], [1, 0.006, M.GOLD, 0], [0.95, 0.014, M.GOLD, 0.2], [rim, 0.012, M.GOLD, 0.8], [rim - 0.035, 0.002, mat, 4], [0, h, mat, 4]] });
}

export function torso(S, P, { plate = true, waist = 1, gemAt = 1.375, gemK = 1, collar = true } = {}) {
  const w = P.w, sk = byY('hips', 'chest', P.hipY + 0.05, P.chestY + 0.07), y0 = P.hipY, yN = P.neckY, L = yN - y0;
  const rings = [[y0 - 0.1, 0.13 * w, 0.115 * w], [y0 - 0.02, 0.162 * w, 0.125 * w], [y0 + L * 0.13, 0.148 * w * waist, 0.112 * w], [y0 + L * 0.27, 0.142 * w * waist, 0.106 * w], [y0 + L * 0.48, 0.178 * w, 0.122 * w], [y0 + L * 0.7, 0.212 * w, 0.138 * w], [y0 + L * 0.86, 0.2 * w, 0.124 * w], [yN - 0.02, 0.1 * sqrt(w), 0.095 * sqrt(w)], [yN + 0.05, 0.07, 0.07]];
  S.tube({ rings, seg: 28, n: 18, mat: M.DARK, skin: sk });
  const at = (y, a, k = 0) => { const [, rx, rz] = curve(rings, clamp(rings.findIndex((r) => r[0] >= y) <= 0 ? 0 : (() => { const i = rings.findIndex((r) => r[0] >= y), a0 = rings[i - 1], b0 = rings[i]; return (i - 1 + (y - a0[0]) / (b0[0] - a0[0])) / (rings.length - 1); })())); return [sin(a) * (rx + k), y, cos(a) * (rz + k)]; };
  if (plate) {
    const yb = y0 + L * 0.2, yt = y0 + L * 0.88;
    // 가슴판: 가운데가 솟고 아래가 뾰족하다
    for (const s of [-1, 1]) S.plate({ at: (u, v) => { const a = s * mix(0.02, 1.32, u), y = mix(yt - 0.035 * u, yb + 0.1 * pow(u, 1.2), v), p = at(y, a, 0.016 + 0.03 * exp(-a * a * 5) * sin(PI * clamp(v * 0.85 + 0.12))); return p; }, w: 0.017, h: 0.42, nu: 7, nv: 9, mat: M.PLATE, skin: sk, crease: 40 });
    S.plate({ at: (u, v) => { const a = PI + mix(-1.25, 1.25, u), y = mix(yt - 0.01, yb + 0.05 * abs(u * 2 - 1), v); return at(y, a, 0.016); }, w: 0.016, h: 0.4, nu: 12, nv: 8, mat: M.PLATE, skin: sk });
    // 배를 감싼 세 겹의 띠
    for (let i = 0; i < 2; i++) S.plate({ at: (u, v) => { const a = mix(-1.5, 1.5, u), y = y0 + L * (0.3 - i * 0.1) - 0.05 * v - 0.03 * cos(a) * 0.6; return at(y, a, 0.012 + 0.004 * i + 0.008 * v); }, w: 0.011, h: 0.4, nu: 14, nv: 3, mat: M.PLATE, skin: sk, sides: [0, 0, 0, 1] });
  }
  if (collar) S.tube({ rings: [[yN - 0.03, 0.118 * sqrt(w), 0.11 * sqrt(w)], [yN + 0.03, 0.098, 0.094], [yN + 0.075, 0.098, 0.096]], n: 5, seg: 20, mat: M.CLOTH, skin: rigid('chest') });
  if (gemK) { const p = at(gemAt, 0, 0.045); gem(S, { to: frame(p, [0, 0.12, 1]), w: 0.05 * gemK, h: 0.068 * gemK, h2: 0.08 * gemK, skin: rigid('chest') }); }
  return at;
}

export function belt(S, P, { gemK = 1, h = 0.062, y = P.hipY + 0.045 } = {}) {
  const w = P.w, sk = rigid('hips');
  S.tube({ rings: [[y - h / 2, 0.166 * w, 0.13 * w], [y, 0.17 * w, 0.136 * w], [y + h / 2, 0.164 * w, 0.128 * w]], n: [0, 0.12, 0.3, 0.7, 0.88, 1], seg: 28, mat: M.HIDE, skin: sk, trim: { w: 0.013, v0: 1, v1: 1 } });
  if (!gemK) return;
  const to = frame([0, y - 0.004, 0.138 * w + 0.012], [0, 0.04, 1]);
  S.stack({ pts: [[0.085, 0.03], [0.1, 0], [0.085, -0.03], [-0.085, -0.03], [-0.1, 0], [-0.085, 0.03]].map(([a, b]) => [a * gemK, b * gemK]), to, skin: sk, levels: [[1, -0.02, M.GOLD], [1, 0.004, M.GOLD], [0.86, 0.012, M.GOLD], [0, 0.012, M.GOLD]] });
  gem(S, { to: (x, yy, z) => to(x, yy, z + 0.014), w: 0.038 * gemK, h: 0.052 * gemK, skin: sk });
}

/** 두건: 앞으로 살짝 숙인 뾰족한 아치. k 는 크기 */
export function hood(S, P, { k = 1, y = P.headY + 0.07, deep = 1, sharp = 1 } = {}) {
  const sk = (p) => [B.chest, B.head, smooth(P.neckY - 0.06, P.neckY + 0.07, p[1])];
  // [너비, 꼭대기, 아래, 꼭대기의 z, 아래의 z, 뾰족함]
  const L = [[0.112, 0.176, -0.150, 0.150, 0.085, 0.02], [0.126, 0.195, -0.158, 0.146, 0.084, 0.026], [0.148, 0.222, -0.165, 0.112, 0.06, 0.036], [0.166, 0.246, -0.17, 0.045, 0.01, 0.044], [0.168, 0.25, -0.172, -0.035, -0.055, 0.044], [0.142, 0.224, -0.17, -0.115, -0.11, 0.036], [0.088, 0.168, -0.165, -0.178, -0.14, 0.02], [0.0, 0.09, -0.16, -0.2, -0.155, 0.0]];
  const at = (t, s) => {
    const [W, yt, yb, zt, zb, pk] = curve(L, s), th = t * PI, c0 = -cos(th), s0 = sin(th), x = W * Math.sign(c0) * pow(abs(c0), 0.74), q = pow(max(0, s0), 0.78);
    let yy = yb + (yt - yb) * q + pk * sharp * exp(-pow(x / (0.3 * W + 0.004), 2)) * q;
    const fold = 0.006 * sin(s * 13 + q * 5) * (1 - q) * smooth(0.12, 0.35, s);
    return [(x + Math.sign(x) * fold) * k, y + yy * k, (mix(zb, zt, q) * (zt > 0 ? deep : 1) + 0.012 * sin(q * PI) * (s < 0.3 ? 1 : 0)) * k - 0.01];
  };
  S.surf({ us: span(36), vs: [0, 0.03, 0.075, 0.11, 0.15, ...span(17, 0.2, 1)], at, mat: M.CLOTH, skin: sk, trim: { w: 0.02 * k, v0: 1 }, crease: 55, c: [0, y, -0.02], uv: (u, v, p) => [u * 1.1, v * 0.8] });
  S.surf({ us: span(36), vs: span(5), at: (u, v) => { const p = at(u, 0.0 + v * 0.42), c = [0, y + 0.02 * k, p[2]]; return add(c, mul(sub(p, c), 1 - 0.035 - 0.05 * smooth(0, 0.3, v))); }, mat: M.LINING, skin: sk, crease: 60, c: [0, y, -0.4], flip: true });
  S.surf({ us: span(36), vs: [0, 1], at: (u, v) => { const p = at(u, 0), c = [0, y + 0.02 * k, p[2]]; return add(c, mul(sub(p, c), 1 - 0.035 * v)); }, mat: M.GOLD, skin: sk, crease: 40, c: [0, y, -1] });
  S.ball({ c: [0, y + 0.0 * k, -0.02], r: [0.118 * k, 0.17 * k, 0.125 * k], mat: M.VOID, skin: rigid('head'), seg: 20, n: 12 });
}

/** 목을 감싼 두꺼운 천. drop 앞자락의 길이, wide 어깨를 덮는 너비 */
export function cowl(S, P, { wide = 0.255, deep = 0.19, drop = 0.11, back = 0.06, roll = 0.03, folds = 1, y1 = P.shY - 0.015, trim = 0.017, point = 1 } = {}) {
  const y0 = P.neckY + 0.075, sk = (p, u, v) => [B.chest, B.head, 0.45 * (1 - smooth(0, 0.28, v))];
  const at = (u, v) => {
    const a = u * TAU, f = pow(max(0, cos(a)), 3), b = pow(max(0, -cos(a)), 3), e = pow(v, 0.85), bulge = roll * sin(PI * clamp(v * 2.6)) + 0.5 * roll * sin(PI * clamp((v - 0.32) * 2.8));
    const rx = mix(0.1, wide, e) + bulge, rz = mix(0.1, deep, e) + bulge, wr = folds * (0.011 * sin(v * 15 + 2.2 * sin(a + 0.6)) + 0.006 * sin(a * 7 + v * 5)) * sin(PI * clamp(v * 0.95 + 0.05));
    const y = mix(y0, y1, pow(v, 1.25)) - (drop * f * point + back * b) * pow(v, 1.6) + wr;
    return [sin(a) * (rx + wr), y, cos(a) * (rz + wr) + 0.01 * f];
  };
  S.surf({ us: span(44), vs: [...span(13, 0, 0.92), 0.96, 1], at, mat: M.CLOTH, skin: sk, trim: { w: trim, v1: 1 }, crease: 60, c: (p) => [0, p[1] - 0.12, 0], uv: (u, v) => [u * 1.6, v * 0.4] });
  S.surf({ us: span(32), vs: span(3), at: (u, v) => { const p = at(u, 1 - v * 0.5); return [p[0] * 0.965, p[1] - 0.012, p[2] * 0.955]; }, mat: M.LINING, skin: sk, crease: 70, c: (p) => [p[0] * 3, p[1] + 1, p[2] * 3] });
}

/** 어깨에서 팔꿈치까지의 소매와, 팔뚝의 갑옷 */
export function arm(S, P, s, { r = 1, steel = M.STEEL, puff = 1, cuff = true, bracer = true, point = 0.07 } = {}) {
  const q = side(s), x = s * P.shX, A = r * P.arm, skU = (p) => (p[1] > P.elY + 0.055 ? [B.chest, B[`ua${q}`], smooth(P.shY + 0.07, P.shY - 0.05, p[1]) * 0.5 + 0.5] : [B[`fa${q}`], B[`ua${q}`], smooth(P.elY - 0.045, P.elY + 0.05, p[1])]), H = P.shY - P.elY;
  S.tube({ rings: [[P.shY + 0.075, 0.03 * A, 0.035 * A, x - s * 0.045], [P.shY + 0.05, 0.062 * A, 0.066 * A, x - s * 0.025], [P.shY, 0.079 * A, 0.08 * A, x - s * 0.004], [P.shY - H * 0.35, 0.068 * A * puff, 0.071 * A * puff, x], [P.shY - H * 0.7, 0.062 * A * puff, 0.066 * A * puff, x], [P.elY, 0.055 * A, 0.06 * A, x, -0.004], [P.elY - 0.06, 0.054 * A, 0.056 * A, x]], n: 18, seg: 16, shape: (a, v) => 1 + 0.045 * sin(v * 24 + 2.4 * sin(a + s)) * smooth(0.15, 0.4, v), mat: M.DARK, skin: skU });
  const skF = rigid(`fa${q}`), F = P.elY - P.wrY;
  S.tube({ rings: [[P.elY + 0.01, 0.052 * A, 0.054 * A, x], [P.elY - F * 0.3, 0.056 * A, 0.057 * A, x], [P.wrY + 0.01, 0.036 * A, 0.04 * A, x], [P.wrY - 0.02, 0.034 * A, 0.038 * A, x]], n: 8, seg: 14, mat: M.DARK, skin: skF });
  if (!bracer) return;
  // 팔뚝 갑옷: 팔꿈치 쪽 끝이 바깥으로 솟는다
  const y0 = P.elY - 0.012, y1 = P.wrY + 0.035, out = s * PI * 0.5;
  S.plate({ at: (u, v) => { const a = out + mix(-2.5, 2.5, u), o = pow(max(0, cos(a - out)), 3), y = mix(y0 + point * o, y1, v), k = mix(0.07, 0.047, pow(v, 0.7)) * A + 0.012 * o * (1 - v) + 0.007 * exp(-pow((a - out) * 2.6, 2)); return [x + sin(a) * k, y, cos(a) * k * 1.04]; }, c: [x, (y0 + y1) / 2, 0], w: 0.0165 * sqrt(A), h: 0.45, nu: 14, nv: 6, mat: steel, skin: skF, crease: 32 });
  S.plate({ at: (u, v) => { const a = out + mix(-0.62, 0.62, u), y = mix(y0 - 0.03, y1 + 0.05, v) - 0.02 * abs(u * 2 - 1) * (v < 0.5 ? 1 : -1), k = mix(0.08, 0.06, v) * A + 0.014 * (1 - abs(u * 2 - 1)); return [x + sin(a) * k, y, cos(a) * k]; }, c: [x, (y0 + y1) / 2, 0], w: 0.01, h: 0.4, nu: 4, nv: 5, mat: steel, skin: skF, crease: 20 });
  if (cuff) S.ring({ to: frame([x, P.wrY + 0.018, 0], [0, 1, 0], [0, 0, 1]), R: 0.045 * A, r: 0.011, mat: M.GOLD, skin: skF, seg: 20, side: 6 });
}

/** 손. grip 은 z 축을 쥔 주먹, open 은 손바닥을 편 손, claw 는 갈퀴처럼 굽힌 손 */
export function hand(S, P, s, kind = 'grip', { k = 1, mat = M.HIDE, plate = true } = {}) {
  const q = side(s), x = s * P.shX, sk = rigid(`ha${q}`), y = P.wrY, i = -s; // i: 손바닥이 보는 쪽(몸 안쪽)
  const at = (a, b, c) => [x + a * k, y + b * k, c * k];
  if (kind === 'grip') {
    S.ball({ c: at(-i * 0.008, -0.045, 0), r: [0.03 * k, 0.05 * k, 0.046 * k], mat, skin: sk, seg: 12, n: 8 });
    for (let f = 0; f < 4; f++) {
      const z = -0.036 + f * 0.024, r = f === 0 || f === 3 ? 0.0125 : 0.0138;
      S.rope({ pts: [[-0.026, -0.052], [-0.024, -0.09], [0.004, -0.112], [0.032, -0.094], [0.032, -0.066], [0.016, -0.056]].map(([a, b]) => at(i * a, b, z)), r: r * k, seg: 7, n: 9, mat, skin: sk, up: [0, 0, 1] });
    }
    S.rope({ pts: [[0.004, -0.018, 0.034], [0.03, -0.04, 0.05], [0.04, -0.07, 0.046], [0.034, -0.092, 0.036]].map(([a, b, c]) => at(i * a, b, c)), r: 0.0138 * k, seg: 7, n: 6, mat, skin: sk, up: [1, 0, 0] });
    if (plate) S.plate({ at: (u, v) => { const z = mix(-0.045, 0.045, u), b = mix(-0.004, -0.088, v); return at(-i * (0.036 + 0.008 * sin(v * PI) - 0.004 * pow(abs(u * 2 - 1), 2)), b - 0.012 * (1 - abs(u * 2 - 1)) * v, z); }, c: at(0, -0.05, 0), w: 0.009, h: 0.4, nu: 4, nv: 4, mat: M.STEEL, skin: sk });
    return;
  }
  const claw = kind === 'claw', bend = claw ? 1 : 0.35;
  S.ball({ c: at(0, -0.042, 0), r: [0.021 * k, 0.05 * k, 0.044 * k], mat, skin: sk, seg: 12, n: 8 });
  for (let f = 0; f < 4; f++) {
    const z = (-1.5 + f) * 0.023, sp = (-1.5 + f) * 0.016, l = [0.8, 1, 1.03, 0.9][f];
    S.rope({ pts: [[0, -0.07, z], [-0.004 * bend, -0.07 - 0.036 * l, z + sp * 0.6], [0.02 * bend, -0.07 - 0.066 * l, z + sp * 1.1], [0.05 * bend, -0.07 - (claw ? 0.078 : 0.092) * l, z + sp * 1.4]].map(([a, b, c]) => at(i * a, b, c)), r: (t) => mix(0.0135, claw ? 0.004 : 0.009, t * t) * k, seg: 7, n: 8, mat, skin: sk, up: [0, 0, 1] });
  }
  S.rope({ pts: [[0.004, -0.02, 0.03], [0.018, -0.045, 0.054], [0.03, -0.07, 0.066], [0.042 * (0.5 + bend), -0.09, 0.066]].map(([a, b, c]) => at(i * a, b, c)), r: (t) => mix(0.0145, claw ? 0.005 : 0.009, t * t) * k, seg: 7, n: 7, mat, skin: sk, up: [1, 0, 0] });
}

/** 다리: 부푼 바지, 무릎판, 정강이 갑옷, 장화 */
export function leg(S, P, s, { baggy = 1, steel = M.STEEL, knee = 1, boot = 1 } = {}) {
  const q = side(s), x = s * P.hipX, A = P.leg, th = `th${q}`, sh = `sh${q}`, ft = `ft${q}`, y0 = P.hipY + 0.02, K = P.kneeY, H = y0 - K;
  const skT = (p) => (p[1] > K + 0.1 ? [B[th], B.hips, 0.75 * smooth(P.hipY - 0.1, P.hipY + 0.03, p[1])] : [B[sh], B[th], smooth(K - 0.06, K + 0.06, p[1])]);
  S.tube({ rings: [[y0 + 0.03, 0.07 * A, 0.09 * A, x * 0.72], [y0 - 0.04, 0.095 * A, 0.108 * A, x * 0.96], [y0 - H * 0.35, 0.098 * A * baggy, 0.112 * A * baggy, x * 1.06], [y0 - H * 0.62, 0.096 * A * baggy, 0.106 * A * baggy, x * 1.04, -0.004], [K + 0.05, 0.08 * A * mix(1, baggy, 0.7), 0.086 * A * mix(1, baggy, 0.7), x], [K - 0.01, 0.062 * A, 0.066 * A, x], [K - 0.09, 0.058 * A, 0.062 * A, x]], n: 22, seg: 20, shape: (a, v) => 1 + (0.03 + 0.035 * (baggy - 1) * 3) * sin(v * 21 + 2.6 * sin(a * 1 + s * 0.7)) * smooth(0.25, 0.6, v) + 0.025 * sin(a * 6 + v * 4) * smooth(0.2, 0.7, v), mat: M.DARK, skin: skT });
  const skS = (p) => [B[ft], B[sh], smooth(P.ankY - 0.03, P.ankY + 0.05, p[1])], G = K - P.ankY;
  S.tube({ rings: [[K - 0.03, 0.062 * A, 0.066 * A, x], [K - G * 0.32, 0.064 * A, 0.071 * A, x, -0.012], [K - G * 0.65, 0.052 * A, 0.057 * A, x, -0.006], [P.ankY + 0.03, 0.044 * A, 0.05 * A, x], [P.ankY - 0.04, 0.05 * A, 0.056 * A, x, 0.005]], n: 12, seg: 16, mat: M.HIDE, skin: skS });
  // 정강이판과 발목
  S.plate({ at: (u, v) => { const a = mix(-1.9, 1.9, u), f = pow(max(0, cos(a)), 2), y = mix(K - 0.045 - 0.02 * f, P.ankY + 0.045 + 0.02 * f, v), k = curve([[0.074], [0.08], [0.069], [0.056], [0.062]], v)[0] * A; return [x + sin(a) * k, y, cos(a) * k * 1.06 - 0.008 * sin(v * PI) + 0.014 * exp(-pow(a * 2.6, 2))]; }, c: [x, (K + P.ankY) / 2, 0], w: 0.0165 * sqrt(A), h: 0.42, nu: 12, nv: 8, mat: steel, skin: rigid(sh), crease: 26 });
  S.plate({ at: (u, v) => { const a = mix(-2.6, 2.6, u), y = P.ankY + mix(0.062, 0.018, v) + 0.014 * cos(a), k = mix(0.062, 0.068, v) * A; return [x + sin(a) * k, y, cos(a) * k * 1.08]; }, c: [x, P.ankY + 0.04, 0], w: 0.01, h: 0.4, nu: 14, nv: 2, mat: steel, skin: skS });
  if (knee) {
    const to = frame([x, K + 0.008, 0.074 * A], [0, 0.12, 1]);
    boss(S, { to, pts: [[0, 0.105], [0.052, 0.05], [0.066, -0.005], [0.036, -0.062], [0, -0.1], [-0.036, -0.062], [-0.066, -0.005], [-0.052, 0.05]].map(([a, b]) => [a * knee * A, b * knee * A]), h: 0.046 * knee, rim: 0.8, bend: 4.5 / A, t: 0.02, mat: steel, skin: (p) => [B[th], B[sh], 0.72] });
    S.plate({ at: (u, v) => { const a = mix(-1.5, 1.5, u), k = mix(0.082, 0.09, v) * A; return [x + sin(a) * k, K + 0.075 + mix(0.052, 0, v) + 0.03 * pow(max(0, cos(a)), 4), cos(a) * k]; }, c: [x, K + 0.09, 0], w: 0.011, h: 0.4, nu: 10, nv: 3, mat: M.PLATE, skin: (p) => [B[sh], B[th], 0.7] });
  }
  // 장화: 뒤꿈치에서 발끝까지
  const b = boot * (0.9 + 0.1 * A), sec = [[-0.078, 0.034, 0.07], [-0.055, 0.047, 0.1], [0, 0.052, 0.108], [0.05, 0.055, 0.092], [0.1, 0.059, 0.07], [0.15, 0.052, 0.052], [0.19, 0.03, 0.034], [0.202, 0.008, 0.02]];
  const foot = (u, v, g = 0) => { const [z, w, h] = curve(sec, v), a = u * TAU, cx = cos(a), sy = sin(a); return [x + s * 0.008 + Math.sign(cx) * pow(abs(cx), 0.75) * (w + g) * b, max(0.001, (sy > 0 ? 0.022 + pow(sy, 0.8) * (h + g - 0.022) : 0.022 + sy * 0.022) * b), (z + (v > 0.5 ? g * 0.6 : 0)) * b]; };
  S.surf({ us: span(18), vs: span(16), at: (u, v) => foot(u, v), mat: M.HIDE, skin: skS, crease: 45, c: (p) => [x, 0.03, clamp(p[2], -0.05, 0.15)] });
  for (const [v0, v1] of [[0.34, 0.58], [0.52, 0.76], [0.7, 0.985]]) S.plate({ at: (u, v) => foot(mix(-0.01, 0.51, u), mix(v0, v1, v), 0.008 + 0.004 * (1 - v)), c: [x, 0.02, 0.06], w: 0.0115, h: 0.38, nu: 10, nv: 4, mat: steel, skin: rigid(ft), crease: 30, sides: [1, 1, 1, v1 > 0.9 ? 0 : 1] });
  S.plate({ at: (u, v) => foot(mix(-0.01, 0.51, u), mix(0.3, 0.02, v), 0.007), c: [x, 0.03, -0.02], w: 0.011, h: 0.38, nu: 10, nv: 3, mat: M.PLATE, skin: rigid(ft), crease: 30, sides: [1, 1, 1, 0] });
}

/** 허리에서 늘어진 천: 앞자락과 뒷자락. 끝이 뾰족하다 */
export function tabard(S, P, { w0 = 0.075, w1 = 0.092, len = 0.56, tip = 0.1, z = 0.15, front = true, mat = M.RUNE, trim = 0.014, split = false, y = P.hipY + 0.06, flare = 0 } = {}) {
  const f = front ? 1 : -1, bone = front ? 'sf' : 'sb', sk = (p) => [B.hips, B[bone], smooth(y - 0.02, y - 0.16, p[1])];
  const at = (u, v) => { const x = (u * 2 - 1), w = mix(w0, w1, pow(v, 0.8)), yy = y - (len - (split ? -tip : tip) * abs(x) * (split ? 1 : 1)) * v, c = 0.012 * sin(x * 4 + v * 5) * v; return [x * w, yy, f * (z + flare * pow(v, 1.5) + 0.035 * v * v + 0.004 * v - 0.055 * x * x * P.w * (w0 / 0.1)) + c]; };
  for (const q of [0, 1]) S.surf({ us: [0, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1], vs: [...span(12, 0, 0.9), 0.95, 1], at: (u, v) => { const p = at(u, v); return q ? [p[0], p[1], p[2] - f * 0.006] : p; }, mat: q ? M.LINING : mat, skin: sk, trim: q ? null : { w: trim, u0: 1, u1: 1, v1: 1 }, crease: 60, c: [0, 0.7, q ? f * 3 : -f * 3], uv: (u, v, p) => [u - 0.5, (y - p[1])] });
}

/** 허리 둘레의 갑옷 자락. list: [시작 각, 끝 각, 길이, 벌어짐] */
export function tassets(S, P, list, { y = P.hipY + 0.02, mat = M.PLATE, trim = 0.0155, tip = 0.05 } = {}) {
  for (const s of [-1, 1]) for (const [a0, a1, len, flare, up = 0, hang = 0.6] of list)
    S.plate({ at: (u, v) => { const a = s * mix(a0, a1, u), w = P.w, t = pow(v, 0.9), k = (0.17 + up) * w + flare * t + 0.018 * sin(u * PI) * v, kz = (0.138 + up) * w + flare * t * 0.9 + 0.018 * sin(u * PI) * v; return [sin(a) * k, y - (len - tip * abs(u * 2 - 1)) * v, cos(a) * kz]; }, c: [0, y - len / 2, 0], w: trim, h: 0.4, nu: 6, nv: 7, mat, skin: (p) => { const v = clamp((y - p[1]) / len); return [B.hips, B[s < 0 ? 'thR' : 'thL'], hang * smooth(0.0, 0.6, v)]; }, crease: 32, sides: [1, 1, 0, 1] });
}

/** 등 뒤로 드리운 천. chain 'a' 또는 'b', 뼈마디 넷에 나누어 붙인다 */
export function drape(S, { chain, J, w0, w1, len, x0 = 0, folds = 5, amp = 0.03, wrap = 0, z = 0, mat = M.CLOTH, trim = 0.016, notch = 0, nu = 16, nv = 20, twist = 0, thick = 0.006, taper }) {
  const top = J[`${chain}1`], sk = (p, u, v) => { const q = clamp((top[1] - p[1]) / 0.25, 0, 3.999), i = Math.floor(q), f = q - i, t = smooth(0.55, 1, f) * 0.5, b = smooth(0.45, 0, f) * 0.5; return i < 3 && t > 0 ? [B[chain + (i + 1)], B[chain + (i + 2)], t] : i > 0 && b > 0 ? [B[chain + (i + 1)], B[chain + i], b] : [B[chain + (i + 1)], B[chain + (i + 1)], 0]; };
  const at = (u, v) => { const x = u * 2 - 1, w = taper ? curve(taper, v)[0] : mix(w0, w1, pow(v, 0.8)), g = amp * pow(v, 0.7); return [top[0] + x0 * v + x * w + g * 0.5 * sin(x * folds + 1), top[1] - v * len + notch * v * (1 - abs(x)), top[2] + z * v - g * cos(x * folds * 1.3 + v * 2.2 + twist) + wrap * x * x * (1 - 0.6 * v)]; };
  const us = [0, 0.03, ...span(nu, 0.08, 0.92), 0.97, 1], vs = [...span(nv, 0, 0.94), 0.97, 1];
  S.surf({ us, vs, at, mat, skin: sk, trim: trim && { w: trim, u0: 1, u1: 1, v1: 1 }, crease: 60, c: [0, top[1] - len / 2, 5], uv: (u, v) => [u * w1 * 2, v * len] });
  S.surf({ us: span(nu), vs: span(nv), at: (u, v) => { const p = at(u, v); return [p[0], p[1], p[2] + thick]; }, mat: M.LINING, skin: sk, crease: 60, c: [0, top[1] - len / 2, -5] });
}
