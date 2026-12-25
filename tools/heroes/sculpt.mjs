// 조각 도구: 곡면과 판과 다면체를 만들고, 뼈에 붙이고, 가려진 정도(ao)를 재서 게임이 읽는 자료로 묶는다.
// 좌표: y 위, +z 앞. 앞을 보고 선 유닛의 오른손은 -x 쪽이다.
import zlib from 'node:zlib';

export const { sin, cos, PI, abs, min, max, pow, sqrt, hypot, atan2, exp } = Math;
export const TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = hypot(...a); return l > 1e-12 ? mul(a, 1 / l) : [0, 1, 0]; };
export const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
/** 0 에서 1 까지 n 칸 */
export const span = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** 여러 줄의 값 사이를 부드럽게 잇는다. t 는 0 ~ 1 */
export function curve(rows, t) {
  const n = rows.length - 1, x = clamp(t) * n, i = min(floor(x), n - 1), f = x - i, at = (k) => rows[clamp(k, 0, n)];
  const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), f2 = f * f, f3 = f2 * f;
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f3));
}
const { floor, round } = Math;
const h1 = (n) => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
/** 부드러운 1차원 잡음 */
export const wob = (x) => { const i = floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(h1(i), h1(i + 1), u) * 2 - 1; };
/** 자리 o, x 축과 z 축(앞)의 방향으로 만든 틀: (x, y, z) -> 공간의 점 */
export function frame(o, z = [0, 0, 1], up = [0, 1, 0]) {
  const Z = norm(z), X = norm(cross(up, Z)), Y = cross(Z, X);
  return (x, y, zz = 0) => [o[0] + X[0] * x + Y[0] * y + Z[0] * zz, o[1] + X[1] * x + Y[1] * y + Z[1] * zz, o[2] + X[2] * x + Y[2] * y + Z[2] * zz];
}

export const M = { DARK: 0, CLOTH: 1, GOLD: 2, STEEL: 3, VOID: 4, GEM: 5, BLADE: 6, HIDE: 7, RUNE: 8, ORB: 9, PLATE: 10, LINING: 11, STONE: 12, SCALE: 13, VEIL: 14 };
export const BONES = ['root', 'hips', 'chest', 'head', 'uaR', 'faR', 'haR', 'uaL', 'faL', 'haL', 'thR', 'shR', 'ftR', 'thL', 'shL', 'ftL', 'prR', 'prL', 'a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'b3', 'b4', 'sf', 'sb', 'sl', 'sr'];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
export const rigid = (b) => () => [B[b], B[b], 0];
/** 높이 y0(아래 뼈) 에서 y1(위 뼈) 사이에서 섞는다 */
export const byY = (lo, hi, y0, y1) => (p) => [B[lo], B[hi], smooth(y0, y1, p[1])];

export class Sculpt {
  constructor() { this.v = [], this.f = []; }
  /** 곡면. at(u, v) -> 점. trim: { w, u0, u1, v0, v1 } 테두리의 금장식 너비와 어느 변인지. c 는 안쪽의 기준점 (바깥을 가린다) */
  surf({ us, vs, at, mat, skin, crease = 42, trim, c, uv, edge, flip = false }) {
    const nu = us.length, nv = vs.length, P = [], base = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) P.push(at(us[i], vs[j], i, j));
    const E = new Float32Array(P.length).fill(9);
    if (trim) {
      const W = trim.w;
      for (let j = 0; j < nv; j++) {
        let s = 0;
        if (trim.u0) for (let i = 0; i < nu; i++) (s += i ? hypot(...sub(P[j * nu + i], P[j * nu + i - 1])) : 0), (E[j * nu + i] = min(E[j * nu + i], s / W));
        s = 0;
        if (trim.u1) for (let i = nu - 1; i >= 0; i--) (s += i < nu - 1 ? hypot(...sub(P[j * nu + i], P[j * nu + i + 1])) : 0), (E[j * nu + i] = min(E[j * nu + i], s / W));
      }
      for (let i = 0; i < nu; i++) {
        let s = 0;
        if (trim.v0) for (let j = 0; j < nv; j++) (s += j ? hypot(...sub(P[j * nu + i], P[(j - 1) * nu + i])) : 0), (E[j * nu + i] = min(E[j * nu + i], s / W));
        s = 0;
        if (trim.v1) for (let j = nv - 1; j >= 0; j--) (s += j < nv - 1 ? hypot(...sub(P[j * nu + i], P[(j + 1) * nu + i])) : 0), (E[j * nu + i] = min(E[j * nu + i], s / W));
      }
    }
    if (edge) for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) E[j * nu + i] = edge(us[i], vs[j], P[j * nu + i]);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) base.push({ p: P[j * nu + i], uv: uv ? uv(us[i], vs[j], P[j * nu + i]) : [us[i], vs[j]], e: min(4, E[j * nu + i]), s: skin(P[j * nu + i], us[i], vs[j]) });
    const faces = [];
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i, b = a + 1, d = a + nu, e = d + 1;
      faces.push([a, b, e], [a, e, d]);
    }
    this.mesh(base, faces, { mat, crease, c, flip });
  }
  /** 점과 면을 받아 각진 모서리에서 법선을 가르고 보탠다 */
  mesh(pts, faces, { mat = 0, crease = 42, c, flip = false }) {
    const key = (p) => `${round(p[0] * 2e4)},${round(p[1] * 2e4)},${round(p[2] * 2e4)}`, at = new Map(), N = [], keep = [];
    for (const f of faces) {
      const [a, b, d] = f.map((i) => pts[i].p), n = cross(sub(b, a), sub(d, a));
      if (hypot(...n) < 1e-10) continue;
      keep.push(f), N.push(n);
    }
    if (c) { // 바깥을 보게 뒤집는다
      let s = 0;
      keep.forEach((f, k) => { const m = mul(add(add(pts[f[0]].p, pts[f[1]].p), pts[f[2]].p), 1 / 3), o = typeof c === 'function' ? c(m) : c; s += dot(N[k], sub(m, o)); });
      flip = s < 0;
    }
    if (flip) keep.forEach((f, k) => { [f[1], f[2]] = [f[2], f[1]]; N[k] = mul(N[k], -1); });
    keep.forEach((f, k) => f.forEach((i) => { const q = key(pts[i].p); (at.get(q) || at.set(q, []).get(q)).push(k); }));
    const cc = cos((crease * PI) / 180), U = N.map(norm), made = new Map(), m0 = typeof mat === 'function' ? mat : () => mat;
    keep.forEach((f, k) => {
      const g = m0(f.map((i) => pts[i]));
      const idx = f.map((i) => {
        let n = [0, 0, 0];
        for (const q of at.get(key(pts[i].p))) if (dot(U[q], U[k]) > cc) n = add(n, N[q]);
        n = norm(n);
        const id = `${i}|${g}|${n.map((v) => round(v * 90)).join()}`;
        let v = made.get(id);
        if (v === undefined) made.set(id, (v = this.v.length)), this.v.push({ p: pts[i].p, n, uv: pts[i].uv || [0, 0], e: pts[i].e ?? 4, s: pts[i].s, m: g, ao: 1 });
        return v;
      });
      this.f.push(idx);
    });
  }
  /** 두께가 있는 판. 테두리는 도드라진 금테. at(u, v) 는 바깥 면 */
  plate({ at, w = 0.022, h = 0.35, t = 0.014, nu = 8, nv = 8, mat = M.STEEL, skin, c, crease = 34, sides = [1, 1, 1, 1], back = M.LINING, mu, mv }) {
    const len = (f) => { let s = 0, a = f(0); for (let i = 1; i <= 12; i++) { const b = f(i / 12); (s += hypot(...sub(b, a))), (a = b); } return s; };
    const Lu = max(len((x) => at(x, 0.5)), 1e-3), Lv = max(len((x) => at(0.5, x)), 1e-3), tu = min(0.32, w / Lu), tv = min(0.32, w / Lv);
    const rows = (n, q, a, b, m) => [...(a ? [0, 0.16 * q, 0.84 * q, q] : [0]), ...(m || span(n).slice(1, -1)).map((x) => mix(a ? q : 0, b ? 1 - q : 1, x)), ...(b ? [1 - q, 1 - 0.84 * q, 1 - 0.16 * q, 1] : [1])];
    const us = rows(nu, tu, sides[0], sides[1], mu), vs = rows(nv, tv, sides[2], sides[3], mv);
    const prof = (d) => (d < 0.16 ? mix(0.25, 1, d / 0.16) : d < 0.84 ? 1 : d < 1 ? (1 - d) / 0.16 : 0), H = w * h;
    const nAt = (u, v) => { const q = 0.004, a = sub(at(min(1, u + q), v), at(max(0, u - q), v)), b = sub(at(u, min(1, v + q)), at(u, max(0, v - q))); return norm(cross(a, b)); };
    const mid = at(0.5, 0.5), C = typeof c === 'function' ? c(mid) : c || [0, mid[1], 0], sg = dot(nAt(0.5, 0.5), sub(mid, C)) < 0 ? -1 : 1;
    const e = (u, v) => min(sides[0] ? u / tu : 9, sides[1] ? (1 - u) / tu : 9, sides[2] ? v / tv : 9, sides[3] ? (1 - v) / tv : 9);
    const up = (u, v) => add(at(u, v), mul(nAt(u, v), sg * H * max(sides[0] ? prof(u / tu) : 0, sides[1] ? prof((1 - u) / tu) : 0, sides[2] ? prof(v / tv) : 0, sides[3] ? prof((1 - v) / tv) : 0)));
    const dn = (u, v) => add(at(u, v), mul(nAt(u, v), -sg * t));
    this.surf({ us, vs, at: up, mat, skin, crease, c: C, edge: (u, v) => max(0, e(u, v)), uv: (u, v) => [u * Lu, v * Lv] });
    if (back !== null) this.surf({ us: span(max(2, nu >> 1)), vs: span(max(2, nv >> 1)), at: dn, mat: back, skin, c: add(mid, mul(nAt(0.5, 0.5), sg)), crease: 80 });
    const loop = [...us.map((u) => [u, 0]), ...vs.slice(1).map((v) => [1, v]), ...us.slice(0, -1).reverse().map((u) => [u, 1]), ...vs.slice(0, -1).reverse().map((v) => [0, v])];
    this.surf({ us: loop.map((_, i) => i), vs: [0, 1], at: (i, v) => (v ? dn(...loop[i]) : up(...loop[i])), mat: M.GOLD, skin, crease: 40, c: C });
  }
  /** 쌓은 다각형: 윤곽 pts 를 높이와 크기를 바꿔 가며 쌓는다. levels: [배율, 높이, 재질(이 단에서 다음 단까지), 테두리까지의 거리]. 배율 0 이면 꼭짓점 */
  stack({ pts, levels, to, skin, c, crease = 25, cx = 0, cy = 0, mid }) {
    const n = pts.length;
    for (let k = 0; k < levels.length - 1; k++) {
      const A = levels[k], Z = levels[k + 1], row = (L) => pts.map(([x, y], i) => (typeof L[0] === 'function' ? L[0](x, y, i) : [cx + (x - cx) * L[0], cy + (y - cy) * L[0], L[1]]));
      const a = row(A), b = row(Z), base = [], faces = [], push = (q, e) => base.push({ p: to(...q), uv: [q[0], q[1]], e, s: null });
      a.forEach((q) => push(q, A[3] ?? 4)), b.forEach((q) => push(q, Z[3] ?? 4));
      for (const q of base) q.s = skin(q.p, 0, 0);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([i, j, n + j], [i, n + j, n + i]); }
      this.mesh(base, faces, { mat: A[2], crease, c: c || mid || to(cx, cy, (levels[0][1] + levels.at(-1)[1]) / 2 - 1e-3) });
    }
  }
  /** 세로로 선 관. rings: [y, 반지름x, 반지름z, 가운데x, 가운데z]. shape(a, v) 는 반지름에 곱한다 */
  tube({ rings, seg = 20, n = 12, shape = () => 1, lift = () => 0, mat, skin, trim, crease = 50, c, a0 = 0, a1 = TAU, uv }) {
    const rows = rings.map((r) => [r[0], r[1], r[2] ?? r[1], r[3] || 0, r[4] || 0]);
    const at = (u, v) => { const [y, rx, rz, x, z] = curve(rows, v), a = mix(a0, a1, u), k = shape(a, v, y); return [x + sin(a) * rx * k, y + lift(a, v), z + cos(a) * rz * k]; };
    const mid = curve(rows, 0.5);
    this.surf({ us: span(seg), vs: Array.isArray(n) ? n : span(n), at, mat, skin, trim, crease, c: c || ((p) => { const t = clamp((p[1] - rows[0][0]) / (rows.at(-1)[0] - rows[0][0] || 1)), r = curve(rows, t); return [r[3], p[1], r[4]]; }), uv: uv || ((u, v, p) => [mix(a0, a1, u) * mid[1], p[1]]) });
  }
  /** 길을 따라가는 둥근 관: pts 의 점들을 부드럽게 잇는다. r 은 숫자이거나 t 의 함수 */
  rope({ pts, r, seg = 8, n = 16, mat, skin, flat = 1, crease = 60, close = false, up = [0, 1, 0] }) {
    const at0 = (t) => curve(pts, t), R = typeof r === 'function' ? r : () => r;
    const ts = span(n), C = ts.map(at0), F = [];
    ts.forEach((t, i) => { const d = norm(sub(C[min(i + 1, n)], C[max(i - 1, 0)])); let x = cross(up, d); if (hypot(...x) < 0.1) x = cross([1, 0, 0], d); F.push([norm(x), norm(cross(d, norm(x)))]); });
    this.surf({ us: span(seg), vs: ts, at: (u, v, i, j) => add(C[j], add(mul(F[j][0], cos(u * TAU) * R(v)), mul(F[j][1], sin(u * TAU) * R(v) * flat))), mat, skin, crease, c: (p) => C.reduce((b, q) => (hypot(...sub(q, p)) < hypot(...sub(b, p)) ? q : b)) });
    if (!close) for (const j of [0, n]) this.surf({ us: span(seg), vs: [0, 1], at: (u, v) => add(C[j], mul(add(mul(F[j][0], cos(u * TAU)), mul(F[j][1], sin(u * TAU) * flat)), R(ts[j]) * (1 - v))), mat, skin, crease: 80, c: C[j ? n - 1 : 1] });
  }
  /** 고리 */
  ring({ to, R, r, mat, skin, seg = 40, side = 8, ry = R, crease = 60, flat = 1 }) {
    this.surf({ us: span(seg), vs: span(side), at: (u, v) => { const a = u * TAU, b = v * TAU, q = cos(b) * r; return to(sin(a) * (R + q), cos(a) * (ry + q), sin(b) * r * flat); }, mat, skin, crease, c: (p) => { let best = null, bd = 9; for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, q = to(sin(a) * R, cos(a) * ry, 0), d = hypot(...sub(q, p)); if (d < bd) (bd = d), (best = q); } return best; } });
  }
  ball({ c, r, mat, skin, seg = 18, n = 12, crease = 80 }) {
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r];
    this.surf({ us: span(seg), vs: span(n), at: (u, v) => [c[0] + sin(u * TAU) * sin(v * PI) * rx, c[1] + cos(v * PI) * ry, c[2] + cos(u * TAU) * sin(v * PI) * rz], mat, skin, crease, c });
  }
  /** 날: 길이를 따라 자른 단면. rows: [자리 z, 날 쪽 x, 등 쪽 x, 두께, 능선의 x] -> to(x, y(두께), z) */
  blade({ rows, to, mat, skin, n = 14, smoothRows = true, uv }) {
    const at = (t) => (smoothRows ? curve(rows, t) : (() => { const q = t * (rows.length - 1), i = min(floor(q), rows.length - 2); return lerp(rows[i], rows[i + 1], q - i); })());
    const ts = smoothRows ? span(n) : span(rows.length - 1);
    for (const s of [1, -1]) for (const e of [0, 1])
      this.surf({ us: [0, 1], vs: ts, at: (u, v) => { const [z, x0, x1, th, xm] = at(v), x = e ? mix(xm, x1, u) : mix(x0, xm, u), y = e ? (1 - u) * th : u * th; return to(x, y * s, z); }, mat, skin, crease: 30, c: to((rows[0][1] + rows[0][2]) / 2, -s * 0.2, rows[rows.length >> 1][0]), uv: uv || ((u, v) => [e ? 1 : u, v]) });
  }

  /** 가려진 정도: 점마다 반구로 줄을 쏘아 얼마나 막히는지 잰다 */
  shade(far = 0.34, rays = 40) {
    const T = this.f.map((f) => f.map((i) => this.v[i].p)), id = T.map((_, i) => i), box = (ids) => { const a = [9, 9, 9], b = [-9, -9, -9]; for (const i of ids) for (const p of T[i]) for (let k = 0; k < 3; k++) (a[k] = min(a[k], p[k])), (b[k] = max(b[k], p[k])); return [a, b]; };
    const build = (ids) => { const [a, b] = box(ids); if (ids.length < 7) return { a, b, ids }; const d = sub(b, a), k = d.indexOf(max(...d)), s = ids.map((i) => [T[i][0][k] + T[i][1][k] + T[i][2][k], i]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), h = s.length >> 1; return { a, b, l: build(s.slice(0, h)), r: build(s.slice(h)) }; };
    const root = build(id);
    const hit = (n, o, d, inv) => {
      let t0 = 0, t1 = far;
      for (let k = 0; k < 3; k++) { let p = (n.a[k] - o[k]) * inv[k], q = (n.b[k] - o[k]) * inv[k]; if (p > q) [p, q] = [q, p]; t0 = max(t0, p), t1 = min(t1, q); if (t0 > t1) return far; }
      if (!n.ids) return min(hit(n.l, o, d, inv), hit(n.r, o, d, inv));
      let best = far;
      for (const i of n.ids) { const [a, b, c] = T[i], e1 = sub(b, a), e2 = sub(c, a), p = cross(d, e2), det = dot(e1, p); if (abs(det) < 1e-12) continue; const iv = 1 / det, s = sub(o, a), u = dot(s, p) * iv; if (u < 0 || u > 1) continue; const q = cross(s, e1), v = dot(d, q) * iv; if (v < 0 || u + v > 1) continue; const t = dot(e2, q) * iv; if (t > 0.004 && t < best) best = t; }
      return best;
    };
    const dirs = Array.from({ length: rays }, (_, i) => { const z = sqrt((i + 0.5) / rays), a = i * 2.39996, r = sqrt(1 - z * z); return [r * cos(a), r * sin(a), z]; }), seen = new Map();
    for (const v of this.v) {
      if (v.m === M.GEM || v.m === M.VOID || v.m === M.BLADE || v.m === M.ORB) continue;
      const id2 = v.p.concat(v.n).map((x) => round(x * 500)).join();
      if (seen.has(id2)) { v.ao = seen.get(id2); continue; }
      const x = norm(cross(abs(v.n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], v.n)), y = cross(v.n, x), o = add(v.p, mul(v.n, 0.006));
      let s = 0;
      for (const q of dirs) { const d = add(add(mul(x, q[0]), mul(y, q[1])), mul(v.n, q[2])); s += pow(hit(root, o, d, d.map((k) => 1 / (abs(k) < 1e-9 ? 1e-9 : k))) / far, 0.7); }
      seen.set(id2, (v.ao = clamp(s / rays)));
    }
  }
  /** 게임이 읽는 모양으로 묶는다: 정점 20바이트 + 번호 */
  pack() {
    const n = this.v.length, size = max(...this.v.flatMap((v) => v.p.map(abs))), buf = Buffer.alloc(n * 20 + this.f.length * 3 * (n > 65535 ? 4 : 2)), i8 = (x) => round(clamp(x, -1, 1) * 127), u8 = (x) => round(clamp(x) * 255);
    this.v.forEach((v, i) => {
      const o = i * 20;
      v.p.forEach((x, k) => buf.writeInt16LE(round((x / size) * 32767), o + k * 2));
      buf[o + 6] = v.m, buf[o + 7] = u8(v.ao);
      v.n.forEach((x, k) => buf.writeInt8(i8(x), o + 8 + k)), buf.writeInt8(round(clamp(v.e / 4) * 127), o + 11);
      buf.writeInt16LE(round(clamp(v.uv[0], -3.9, 3.9) * 8000), o + 12), buf.writeInt16LE(round(clamp(v.uv[1], -3.9, 3.9) * 8000), o + 14);
      (buf[o + 16] = v.s[0]), (buf[o + 17] = v.s[1]), (buf[o + 18] = u8(v.s[2])), (buf[o + 19] = 0);
    });
    let o = n * 20;
    for (const f of this.f) for (const i of f) n > 65535 ? (buf.writeUInt32LE(i, o), (o += 4)) : (buf.writeUInt16LE(i, o), (o += 2));
    return { n, t: this.f.length, size: round(size * 1e5) / 1e5, z: zlib.deflateRawSync(buf, { level: 9 }).toString('base64') };
  }
}
