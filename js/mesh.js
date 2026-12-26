// 도형. 두건 말, 수정 장애물, 쇠이빨은 SHADOWS 원본(four-shadows/cpp/mesh.hpp)의 모양을 그대로 옮겼다.
// 검과 창, 방의 벽과 기둥은 이 게임에서 새로 만든다.
'use strict';
const MAT = {
  CLOTH: 0, ROBE: 1, GOLD: 2, GEM: 3, VOID: 4, EYE: 5, RIBBON: 6, BASE: 7, CROWN: 8, CRYSTAL: 9, ROCK: 10, FLOAT: 11, STOLE: 12, IRON: 13,
  WOOD: 14, AWNING: 15, LAMP: 16, VELVET: 17, FANG: 18, BLOOM: 19, BLADE: 20, STONE: 21, WINDOW: 22, PORTAL: 23, BANNER: 24, COAL: 25, MARBLE: 26, REED: 27, MOON: 28, GLASS: 29, SAND: 30, TURF: 31, CORE: 32, FALL: 33,
};

class Builder {
  constructor() { this.v = []; this.i = []; this.base = 0; }
  get nv() { return this.v.length; }
  get ni() { return this.i.length; }
  part() { this.base = this.nv; }
  /** 정점: p 자리, n 법선, u v, 재질, edge = 천 가장자리까지의 거리, ao */
  vtx(p, u, v, mat, edge = 9, ao = 1, n = [0, 0, 0]) { this.v.push({ p, n, u, v, mat, edge, ao }); return this.nv - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  grid(start, nu, nv, flip = false) {
    for (let j = 0; j < nv - 1; j++)
      for (let i = 0; i < nu - 1; i++) {
        const a = start + j * nu + i, b = a + 1, c = a + nu, d = c + 1;
        if (flip) this.quad(a, c, d, b); else this.quad(a, b, d, c);
      }
  }
  smoothNormals(is, wrap = 0) {
    for (let i = this.base; i < this.nv; i++) this.v[i].n = [0, 0, 0];
    for (let i = is; i < this.ni; i += 3) {
      const a = this.v[this.i[i]], b = this.v[this.i[i + 1]], c = this.v[this.i[i + 2]];
      const n = V.cross(V.sub(b.p, a.p), V.sub(c.p, a.p));
      a.n = V.add(a.n, n); b.n = V.add(b.n, n); c.n = V.add(c.n, n);
    }
    if (wrap)
      for (let i = this.base; i + wrap <= this.nv; i += wrap) {
        const n = V.add(this.v[i].n, this.v[i + wrap - 1].n);
        this.v[i].n = n; this.v[i + wrap - 1].n = [...n];
      }
    for (let i = this.base; i < this.nv; i++) this.v[i].n = V.norm(this.v[i].n);
  }
  facet(a, b, c, mat, ua = 0, ub = 1, uc = 0.5, ao = 1) {
    const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
    const i = this.vtx(a, ua, a[1], mat, 9, ao, n);
    this.vtx(b, ub, b[1], mat, 9, ao, n); this.vtx(c, uc, c[1], mat, 9, ao, n);
    this.tri(i, i + 1, i + 2);
  }
  /** 회전체: [반지름, 높이] 점들을 y축 둘레로 돌린다 */
  lathe(prof, mats, seg, ao = 1, at = [0, 0, 0]) {
    for (let k = 0; k < prof.length - 1; k++) {
      this.part();
      const is = this.ni, s = this.nv, mat = Array.isArray(mats) ? mats[k] : mats;
      for (let j = 0; j < 2; j++)
        for (let i = 0; i <= seg; i++) {
          const a = (TAU * i) / seg, q = prof[k + j];
          this.vtx([at[0] + Math.sin(a) * q[0], at[1] + q[1], at[2] + Math.cos(a) * q[0]], i / seg, q[1], mat, 9, ao);
        }
      this.grid(s, seg + 1, 2);
      this.smoothNormals(is, seg + 1);
    }
  }
  octa(c, r, mat, pitch = 0) {
    const p = [[0, r[1], 0], [0, -r[1], 0], [r[0], 0, 0], [0, 0, r[2]], [-r[0], 0, 0], [0, 0, -r[2]]].map((q) => V.add(V.rx(q, pitch), c));
    for (let i = 0; i < 4; i++) {
      const a = p[2 + i], b = p[2 + ((i + 1) % 4)];
      this.facet(p[0], b, a, mat); this.facet(p[1], a, b, mat);
    }
  }
  star(c, rx, ry, t, mat, pitch) {
    const out = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, k = i & 1 ? 0.24 : 1;
      out.push(V.add(V.rx([Math.sin(a) * rx * k, Math.cos(a) * ry * k, 0], pitch), c));
    }
    const top = V.add(V.rx([0, 0, t], pitch), c);
    for (let i = 0; i < 8; i++) this.facet(top, out[(i + 1) % 8], out[i], mat);
  }
  /** 네모 덩어리: 가운데 c, 반 크기 h, y축 회전 */
  box(c, h, mat, yaw = 0, bevel = 0, topMat = mat) {
    const P = (x, y, z) => V.add(V.ry([x, y, z], yaw), c), [X, Y, Z] = h, b = bevel;
    const quad = (p0, p1, p2, p3, m) => {
      const n = V.norm(V.cross(V.sub(p1, p0), V.sub(p2, p0))), L = Math.hypot(...V.sub(p1, p0)), H = Math.hypot(...V.sub(p3, p0));
      const s = this.vtx(p0, 0, 0, m, 9, 0.8, n);
      this.vtx(p1, L, 0, m, 9, 0.8, n); this.vtx(p2, L, H, m, 9, 1, n); this.vtx(p3, 0, H, m, 9, 1, n);
      this.quad(s, s + 1, s + 2, s + 3);
    };
    quad(P(-X, -Y, Z), P(X, -Y, Z), P(X, Y - b, Z), P(-X, Y - b, Z), mat);
    quad(P(X, -Y, -Z), P(-X, -Y, -Z), P(-X, Y - b, -Z), P(X, Y - b, -Z), mat);
    quad(P(X, -Y, Z), P(X, -Y, -Z), P(X, Y - b, -Z), P(X, Y - b, Z), mat);
    quad(P(-X, -Y, -Z), P(-X, -Y, Z), P(-X, Y - b, Z), P(-X, Y - b, -Z), mat);
    quad(P(-X + b, Y, Z - b), P(X - b, Y, Z - b), P(X - b, Y, -Z + b), P(-X + b, Y, -Z + b), topMat);
    if (b) {
      quad(P(-X, Y - b, Z), P(X, Y - b, Z), P(X - b, Y, Z - b), P(-X + b, Y, Z - b), MAT.GOLD);
      quad(P(X, Y - b, -Z), P(-X, Y - b, -Z), P(-X + b, Y, -Z + b), P(X - b, Y, -Z + b), MAT.GOLD);
      quad(P(X, Y - b, Z), P(X, Y - b, -Z), P(X - b, Y, -Z + b), P(X - b, Y, Z - b), MAT.GOLD);
      quad(P(-X, Y - b, -Z), P(-X, Y - b, Z), P(-X + b, Y, Z - b), P(-X + b, Y, -Z + b), MAT.GOLD);
    }
  }
  /** 다른 도형을 크기 k, 회전 yaw, 자리 at 으로 붙인다 */
  add(b, at, k = 1, yaw = 0) {
    const s = this.nv;
    for (const q of b.v) this.v.push({ ...q, p: V.add(V.ry(V.mul(q.p, k), yaw), at), n: V.ry(q.n, yaw) });
    for (const i of b.i) this.i.push(i + s);
  }
  data() {
    const f = new Float32Array(this.nv * 11);
    this.v.forEach((q, i) => f.set([...q.p, ...q.n, q.u, q.v, q.mat, q.edge, q.ao], i * 11));
    return { v: f, i: new Uint32Array(this.i) };
  }
}

function catmull(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
  return [f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1]), f(a[2], b[2], c[2], d[2])];
}

// ---------------------------------------------------------------- 두건 망토 말
const HK = 7;
function hoodRingAt(k, t) {
  const left = t > 0.5, s = (left ? 1 - t : t) * 2 * (HK - 1), i = Math.min(Math.floor(s), HK - 2);
  const at = (j) => {
    if (j < 0) return [-k[-j][0], k[-j][1], k[-j][2]];
    if (j > HK - 1) { const q = 2 * (HK - 1) - j; return [-k[q][0], k[q][1], k[q][2]]; }
    return k[j];
  };
  const p = catmull(at(i - 1), at(i), at(i + 1), at(i + 2), s - i);
  if (left) p[0] = -p[0];
  return p;
}

function buildPiece() {
  const b = new Builder(), { sin, cos, pow, abs, sqrt, min, max, PI } = Math, M = MAT;
  // 원본의 받침은 없다. 옷자락 끝이 연기로 흩어지며 떠다닌다
  { // 안쪽 옷
    b.part();
    const is = b.ni, s = b.nv, nu = 57, nv = 9;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = (2 * PI * i) / (nu - 1), v = j / (nv - 1), r = mix(0.13, 0.285, pow(v, 1.15)) + 0.016 * v * sin(a * 14);
        b.vtx([sin(a) * r, mix(0.66, 0.1, v), cos(a) * r * 0.95], a, v, M.ROBE, (1 - v) * 0.56, mix(0.45, 0.8, v));
      }
    b.grid(s, nu, nv, true); b.smoothNormals(is, nu);
  }
  { // 바깥 망토
    b.part();
    const is = b.ni, s = b.nv, nu = 69, nv = 17;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const v = j / (nv - 1), t = i / (nu - 1), gap = mix(0.24, 0.66, pow(v, 0.8)), a = gap + t * (2 * PI - 2 * gap), front = pow(abs(cos(a * 0.5)), 3);
        let r = 0.165 + 0.275 * pow(v, 1.35) + 0.055 * sin(PI * clamp(v * 2.1));
        r += v * (0.021 * sin(a * 9 + 0.8) + 0.011 * sin(a * 17)); r += 0.03 * front * v;
        const y = mix(0.67, 0.125, v) + v * v * (0.016 * sin(a * 9 + 2.2) + 0.03 * front);
        const side = min(t, 1 - t) * (2 * PI - 2 * gap) * r, hem = (1 - v) * 0.62;
        b.vtx([sin(a) * r * 1.06, y, cos(a) * r * 0.94], a, v, M.CLOTH, min(side, hem), mix(0.62, 1, v));
      }
    b.grid(s, nu, nv, true); b.smoothNormals(is);
  }
  { // 어깨 덮개
    b.part();
    const is = b.ni, s = b.nv, nu = 61, nv = 9;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const v = j / (nv - 1), t = i / (nu - 1), gap = mix(0.16, 0.42, v), a = gap + t * (2 * PI - 2 * gap), front = smooth(0.55, 1, cos(a * 0.5) ** 2);
        let r = 0.12 + 0.235 * pow(v, 0.72) + 0.008 * v * sin(a * 12);
        const y = 0.735 - 0.185 * pow(v, 1.5) - 0.055 * front * v;
        r += 0.025 * front * v;
        const side = min(t, 1 - t) * (2 * PI - 2 * gap) * r, hem = (1 - v) * 0.27;
        b.vtx([sin(a) * r * 1.05, y, cos(a) * r * 0.93], a, v, M.CLOTH, min(side, hem), 0.9);
      }
    b.grid(s, nu, nv, true); b.smoothNormals(is);
  }
  { // 앞에 늘어진 띠
    b.part();
    const is = b.ni, s = b.nv, nu = 7, nv = 10;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const v = j / (nv - 1), x = (i / (nu - 1)) * 2 - 1, w = mix(0.045, 0.085, v), drop = v * 0.4 * (1 + (1 - abs(x)) * 0.16), y = 0.575 - drop;
        const rr = mix(0.175, 0.292, pow(clamp((0.66 - y) / 0.56), 1.15)) + 0.022, X = x * w;
        b.vtx([X, y, sqrt(max(rr * rr - X * X, 0)) * 0.97 + 0.012 * (1 - x * x)], x, v, M.STOLE, min((1 - abs(x)) * w, (1 - v) * 0.4), 0.9);
      }
    b.grid(s, nu, nv, true); b.smoothNormals(is);
  }
  { // 등: 띠와 별 문장
    const s0 = b.nv, is = b.ni, nu = 7, nv = 12;
    b.part();
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const v = j / (nv - 1), x = (i / (nu - 1)) * 2 - 1, w = mix(0.06, 0.112, v), y = 0.585 - v * 0.395 * (1 + (1 - abs(x)) * 0.1), k = clamp((0.67 - y) / 0.545);
        const r = 0.165 + 0.275 * pow(k, 1.35) + 0.055 * sin(PI * clamp(k * 2.1)) + 0.014;
        b.vtx([x * w, y, sqrt(max(r * r - x * x * w * w, 0)) * 0.94 + 0.01 * (1 - x * x)], x, v, M.STOLE, min((1 - abs(x)) * w, (1 - v) * 0.4), 1);
      }
    b.grid(s0, nu, nv, true); b.smoothNormals(is);
    b.star([0, 0.405, 0.287], 0.088, 0.135, 0.036, M.GOLD, -0.3);
    b.octa([0, 0.632, 0.286], [0.092, 0.104, 0.03], M.GOLD, -0.7);
    b.octa([0, 0.637, 0.3], [0.056, 0.068, 0.042], M.GEM, -0.7);
    for (let i = s0; i < b.nv; i++) {
      const q = b.v[i];
      q.p = [-q.p[0], q.p[1], -q.p[2]]; q.n = [-q.n[0], q.n[1], -q.n[2]];
    }
  }
  // 두건
  const pivot = [0, 0.7, 0], pitch = -0.36, tilt = (p) => V.add(V.rx(V.sub(p, pivot), pitch), pivot);
  {
    const R = [
      [[0, 1.045, 0.285], [0.075, 1.0, 0.268], [0.165, 0.905, 0.235], [0.262, 0.765, 0.19], [0.205, 0.7, 0.185], [0.1, 0.668, 0.19], [0, 0.655, 0.195]],
      [[0, 1.165, 0.165], [0.095, 1.1, 0.15], [0.205, 0.97, 0.12], [0.295, 0.785, 0.085], [0.225, 0.69, 0.09], [0.11, 0.655, 0.1], [0, 0.645, 0.105]],
      [[0, 1.215, 0], [0.105, 1.135, -0.01], [0.215, 0.99, -0.03], [0.285, 0.8, -0.05], [0.215, 0.69, -0.05], [0.105, 0.655, -0.04], [0, 0.645, -0.03]],
      [[0, 1.175, -0.165], [0.085, 1.105, -0.165], [0.17, 0.97, -0.18], [0.215, 0.82, -0.185], [0.16, 0.72, -0.17], [0.08, 0.685, -0.155], [0, 0.675, -0.15]],
      [[0, 1.06, -0.275], [0, 1.04, -0.275], [0, 0.98, -0.275], [0, 0.9, -0.27], [0, 0.82, -0.26], [0, 0.79, -0.255], [0, 0.78, -0.25]],
    ];
    b.part();
    const is = b.ni, s = b.nv, nu = 53, nv = 17;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const t = i / (nu - 1), w = (j / (nv - 1)) * 4, k = min(Math.floor(w), 3), q = [];
        for (let d = 0; d < 4; d++) {
          const kk = k - 1 + d;
          if (kk < 0) q[d] = V.sub(V.mul(hoodRingAt(R[0], t), 2), hoodRingAt(R[1], t));
          else q[d] = hoodRingAt(R[kk > 4 ? 3 : kk], t);
          if (kk > 4) q[d][0] = -q[d][0];
        }
        const p = catmull(q[0], q[1], q[2], q[3], w - k), wr = 0.006 * sin(t * 2 * PI * 7 + w * 1.3) * smooth(0.4, 2, w) * smooth(4, 3.3, w);
        p[0] += wr * (p[0] > 0 ? 1 : -1); p[1] += wr;
        b.vtx(tilt(p), t * 2 * PI, w * 0.25, M.CLOTH, min(w * 0.125, (4 - w) * 0.46), 1);
      }
    b.grid(s, nu, nv); b.smoothNormals(is, nu);
    for (let i = b.nv - nu; i < b.nv; i++) b.v[i].n = V.norm([0, b.v[i].n[1], b.v[i].n[2]]);
  }
  // 두건 속 어둠과 눈
  const ball = (c, r, mat, roll, nu, nv) => {
    b.part();
    const s = b.nv;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = (2 * PI * i) / (nu - 1), t = (PI * j) / (nv - 1), n = [sin(t) * sin(a), cos(t), sin(t) * cos(a)];
        const p = V.add(V.rz([n[0] * r[0], n[1] * r[1], n[2] * r[2]], roll), c);
        b.vtx(tilt(p), n[0], n[1], mat, 9, 1, V.rx(V.rz(V.norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]), roll), pitch));
      }
    b.grid(s, nu, nv, true);
  };
  ball([0, 0.845, 0.03], [0.215, 0.205, 0.165], M.VOID, 0, 21, 13);
  ball([0.08, 0.835, 0.19], [0.05, 0.0165, 0.016], M.EYE, 0.36, 13, 7);
  ball([-0.08, 0.835, 0.19], [0.05, 0.0165, 0.016], M.EYE, -0.36, 13, 7);
  b.star(tilt([0, 1.106, 0.278]), 0.07, 0.125, 0.034, M.GOLD, pitch - 0.74);
  b.octa([0, 0.605, 0.268], [0.09, 0.13, 0.032], M.GOLD, -0.38);
  b.octa([0, 0.61, 0.282], [0.056, 0.086, 0.046], M.GEM, -0.38);
  for (let side = -1; side <= 1; side += 2) { // 흩날리는 띠
    b.part();
    const is = b.ni, s = b.nv, nu = 3, nv = 16;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const v = j / (nv - 1), x = i - 1, w = 0.034 * (1 - v * 0.85) * smooth(0, 0.12, v);
        const c = [side * (0.25 + 0.19 * sin(v * 2.6)), 0.7 + (side > 0 ? 0.27 : 0.05) * v + 0.035 * sin(v * 7), -0.02 - 0.12 * v];
        b.vtx([c[0] + side * x * w * 0.35, c[1] + x * w, c[2]], v, x, M.RIBBON);
      }
    b.grid(s, nu, nv, side > 0); b.smoothNormals(is);
  }
  { // 본체의 금관
    b.part();
    const is = b.ni, s = b.nv, seg = 40;
    for (let j = 0; j < 3; j++)
      for (let i = 0; i <= seg; i++) {
        const a = (2 * PI * i) / seg, sp = pow(abs(cos(a * 2.5)), 1.6), y = j === 0 ? 0 : j === 1 ? 0.035 : 0.05 + 0.085 * sp, r = 0.125 + (j === 2 ? 0.022 * sp : 0);
        b.vtx([sin(a) * r, 1.36 + y, cos(a) * r], a, j * 0.5, M.CROWN);
      }
    b.grid(s, seg + 1, 3); b.smoothNormals(is, seg + 1);
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * PI) / 5;
      b.octa([sin(a) * 0.147, 1.36 + 0.145, cos(a) * 0.147], [0.017, 0.024, 0.017], M.CROWN);
    }
  }
  return b;
}

// ---------------------------------------------------------------- 수정 무리와 쇠이빨
let meshSeed = 77123;
const mrnd = (a = 0, b = 1) => {
  meshSeed ^= meshSeed << 13; meshSeed ^= meshSeed >>> 17; meshSeed ^= meshSeed << 5;
  return a + ((b - a) * (meshSeed & 0xffffff)) / 16777216;
};
function crystal(b, foot, dir, h, r, mat, seg, twist) {
  dir = V.norm(dir);
  const x = V.norm(V.cross([0.3, 0.1, 1], dir)), z = V.cross(x, dir), lo = [], hi = [], tip = V.add(foot, V.mul(dir, h));
  for (let i = 0; i < seg; i++) {
    const a = twist + (TAU * i) / seg, k = 1 + 0.18 * Math.sin(i * 2.4 + twist * 5), o = V.add(V.mul(x, Math.cos(a) * r * k), V.mul(z, Math.sin(a) * r * k));
    lo[i] = V.add(foot, V.mul(o, 0.82));
    hi[i] = V.add(V.add(foot, V.mul(o, 1.04)), V.mul(dir, h * (0.62 + 0.06 * Math.sin(i * 3.1 + twist))));
  }
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    b.facet(lo[i], hi[i], hi[j], mat, 0, 0, 1); b.facet(lo[i], hi[j], lo[j], mat, 0, 1, 1); b.facet(hi[i], tip, hi[j], mat, 0, 0.5, 1);
  }
}
function buildBarrier() {
  const b = new Builder(), C = MAT.CRYSTAL;
  meshSeed = 77123;
  crystal(b, [0, -0.05, -0.04], [0.05, 1, -0.06], 1, 0.15, C, 6, 0.3);
  crystal(b, [-0.17, -0.05, 0.05], [-0.34, 1, 0.1], 0.68, 0.105, C, 6, 1.1);
  crystal(b, [0.19, -0.05, 0.03], [0.38, 1, 0.06], 0.74, 0.11, C, 6, 2);
  crystal(b, [0.05, -0.05, 0.19], [0.12, 1, 0.42], 0.46, 0.085, C, 5, 0.7);
  crystal(b, [-0.08, -0.05, -0.21], [-0.2, 1, -0.42], 0.6, 0.09, C, 5, 2.6);
  crystal(b, [-0.24, -0.05, -0.12], [-0.7, 1, -0.2], 0.38, 0.06, C, 5, 0.2);
  crystal(b, [0.25, -0.05, -0.12], [0.75, 1, -0.25], 0.36, 0.06, C, 5, 1.7);
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16 + mrnd(-0.12, 0.12), r = mrnd(0.27, 0.4), s = mrnd(0.045, 0.1);
    crystal(b, [Math.sin(a) * r, -0.03, Math.cos(a) * r], [mrnd(-0.8, 0.8), 1, mrnd(-0.8, 0.8)], s * 1.5, s, MAT.ROCK, 5, mrnd(0, 6));
  }
  return b;
}
function buildFang() {
  const b = new Builder(), K = 8, q = [], U = [0, 0.25, 0.5, 0.75, 1];
  for (let j = 0; j < K; j++) {
    const t = j / (K - 1), r = (j === 1 ? 1.28 : 1) * (1 - t) ** 0.92, y = t - 0.06, z = 0.05 * Math.sin(Math.PI * t) - 0.3 * t * t;
    q[j] = [[0, y, z + 0.155 * r], [0.115 * r, y, z], [0, y, z - 0.085 * r], [-0.115 * r, y, z]];
  }
  for (let j = 0; j < K - 1; j++)
    for (let i = 0; i < 4; i++) {
      const a = q[j][i], c = q[j][(i + 1) % 4], d = q[j + 1][i], e = q[j + 1][(i + 1) % 4], ao = 0.5 + 0.5 * smooth(0, 2, j);
      b.facet(a, c, e, MAT.FANG, U[i], U[i + 1], U[i + 1], ao);
      if (j < K - 2) b.facet(a, e, d, MAT.FANG, U[i], U[i + 1], U[i], ao);
    }
  return b;
}

// ---------------------------------------------------------------- 무기: 손 없이 떠서 휘둘러진다. 자루가 원점, 날 끝이 +z
function buildSword(len = 1.25, w = 0.085) {
  const b = new Builder(), n = 12, ring = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n, k = (t < 0.82 ? 1 - 0.12 * t : (1 - t) / 0.18 * 0.9) * (1 + 0.1 * Math.sin(t * 5)), z = 0.16 + t * len;
    ring.push([[w * k, 0, z], [0, 0.022 * k + 0.002, z], [-w * k, 0, z], [0, -0.022 * k - 0.002, z]]);
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < 4; i++) {
      const a = ring[j][i], c = ring[j][(i + 1) % 4], d = ring[j + 1][i], e = ring[j + 1][(i + 1) % 4], nrm = V.norm(V.cross(V.sub(c, a), V.sub(d, a)));
      const s = b.vtx(a, i & 1 ? 0 : 1, j / n, MAT.BLADE, 9, 1, nrm);
      b.vtx(c, i & 1 ? 1 : 0, j / n, MAT.BLADE, 9, 1, nrm); b.vtx(e, i & 1 ? 1 : 0, (j + 1) / n, MAT.BLADE, 9, 1, nrm); b.vtx(d, i & 1 ? 0 : 1, (j + 1) / n, MAT.BLADE, 9, 1, nrm);
      b.quad(s, s + 1, s + 2, s + 3);
    }
  b.box([0, 0, 0.13], [0.2, 0.028, 0.032], MAT.GOLD); // 코등이
  b.box([0, 0, 0], [0.028, 0.028, 0.12], MAT.IRON);
  b.octa([0.2, 0, 0.13], [0.05, 0.04, 0.05], MAT.GOLD); b.octa([-0.2, 0, 0.13], [0.05, 0.04, 0.05], MAT.GOLD);
  b.octa([0, 0, 0.15], [0.055, 0.05, 0.07], MAT.GEM); b.octa([0, 0, -0.15], [0.045, 0.045, 0.05], MAT.GOLD);
  return b;
}
/** 미니언: 두건을 쓴 작은 넋. 본체 말과 같은 비율이라 같은 천 셰이더가 움직인다 */
function buildMinion() {
  const b = new Builder(), M = MAT, { sin, cos, pow, PI, min } = Math, nu = 25;
  { // 망토
    b.part();
    const is = b.ni, s = b.nv, nv = 9;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const v = j / (nv - 1), a = (2 * PI * i) / (nu - 1), r = 0.15 + 0.24 * pow(v, 1.1) + v * 0.03 * sin(a * 6);
      b.vtx([sin(a) * r, mix(0.72, 0.12, v), cos(a) * r * 0.92], a, v, M.CLOTH, (1 - v) * 0.6 + 0.02, mix(0.7, 1, v));
    }
    b.grid(s, nu, nv, true), b.smoothNormals(is, nu);
  }
  const ball = (c, r, mat, nu, nv, cut = 0) => {
    b.part();
    const s = b.nv;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = (2 * PI * i) / (nu - 1), t = (PI * j) / (nv - 1), n = [sin(t) * sin(a), cos(t), sin(t) * cos(a)], peak = cut ? 0.12 * pow(Math.max(0, n[1]), 4) : 0;
      b.vtx([c[0] + n[0] * r[0], c[1] + n[1] * r[1] + peak, c[2] + n[2] * r[2] - (cut && n[2] > 0.35 ? (n[2] - 0.35) * cut : 0) - peak * 0.9], a, j / (nv - 1), mat, cut ? min(1, Math.abs(n[2] - 0.35) * 0.35 + 0.012) : 9, 1, V.norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]));
    }
    b.grid(s, nu, nv, true);
  };
  ball([0, 0.86, -0.02], [0.265, 0.27, 0.25], M.CLOTH, 25, 13, 0.3);
  ball([0, 0.84, 0.045], [0.195, 0.185, 0.14], M.VOID, 13, 9);
  ball([0.075, 0.845, 0.165], [0.05, 0.022, 0.022], M.EYE, 9, 5), ball([-0.075, 0.845, 0.165], [0.05, 0.022, 0.022], M.EYE, 9, 5);
  b.octa([0, 0.62, 0.2], [0.05, 0.075, 0.03], M.GOLD, -0.3);
  return b;
}
/** 표창: 네 날의 별, 가운데에 보석. 눕혀서 돌린다 */
function buildShuriken() {
  const b = new Builder(), out = [];
  for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8, k = i & 1 ? 0.13 : 0.5; out.push([Math.sin(a + (i & 1 ? 0.22 : 0)) * k, 0, Math.cos(a + (i & 1 ? 0.22 : 0)) * k]); }
  for (let i = 0; i < 8; i++) { const p = out[i], q = out[(i + 1) % 8], u = i & 1; b.facet([0, 0.05, 0], p, q, MAT.BLADE, 0.9, u, 1 - u), b.facet([0, -0.05, 0], q, p, MAT.BLADE, 0.9, 1 - u, u); }
  b.lathe([[0.13, 0.02], [0.13, 0.06], [0.08, 0.075]], MAT.GOLD, 12), b.octa([0, 0.07, 0], [0.06, 0.05, 0.06], MAT.GEM);
  return b;
}
/** 지팡이: 검은 자루 끝의 금빛 초승달이 구슬을 감싼다 */
function buildStaff() {
  const b = new Builder();
  crystal(b, [0, 0, 0.78], [0, 0, -1], 1.45, 0.026, MAT.IRON, 6, 0);
  for (const z of [-0.2, 0.1, 0.7]) b.octa([0, 0, z], [0.05, 0.05, 0.035], MAT.GOLD);
  for (let i = -5; i <= 5; i++) { const a = (i / 5) * 2.35 + Math.PI, r = 0.2, w = 0.05 * (1 - Math.abs(i) / 6.5); b.octa([Math.sin(a) * r, 0, 0.98 + Math.cos(a) * r], [w + 0.012, w * 0.8 + 0.01, w + 0.02], MAT.GOLD); }
  b.octa([0, 0, 0.98], [0.105, 0.105, 0.105], MAT.GEM);
  return b;
}
/** 방패: 금테 두른 육각 대리석, 가운데에 별. 앞면이 +z */
function buildShield() {
  const b = new Builder(), M = MAT, H = (r, z, sy = 1.18) => Array.from({ length: 6 }, (_, i) => [Math.sin((i * TAU) / 6) * r, Math.cos((i * TAU) / 6) * r * sy, z]);
  const a = H(0.5, 0), c = H(0.5, 0.05), d = H(0.43, 0.085), e = H(0.4, 0.06), f = [0, 0, 0.13];
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; b.facet(a[j], a[i], [0, 0, -0.02], M.IRON); for (const [p, q] of [[a, c], [c, d], [d, e]]) b.facet(p[i], q[i], q[j], M.GOLD), b.facet(p[i], q[j], p[j], M.GOLD); b.facet(e[i], f, e[j], M.IRON); }
  b.star([0, 0, 0.1], 0.2, 0.26, 0.08, M.GOLD, 0), b.octa([0, 0, 0.18], [0.07, 0.09, 0.05], M.GEM);
  return b;
}
function buildLance() {
  const b = new Builder();
  crystal(b, [0, 0, 0.75], [0, 0, 1], 0.75, 0.085, MAT.BLADE, 6, 0);
  crystal(b, [0, 0, 0.75], [0, 0, -1], 1.5, 0.028, MAT.IRON, 6, 0);
  for (let i = 0; i < 3; i++) b.octa([0, 0, 0.72 - i * 0.07], [0.09 - i * 0.02, 0.09 - i * 0.02, 0.035], MAT.GOLD);
  return b;
}
