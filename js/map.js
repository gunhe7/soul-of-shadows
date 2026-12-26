// 맵: 구름 바다 위에 떠 있는 대륙 열하나. 때때로 붙어 있던 대륙이 갈라져 멀어지고, 떨어져 있던 대륙이 다가와 맞물린다.
// 규칙(sim.js)과 그림(render.js, view.js)이 같은 자리를 쓴다. 왼쪽 위만 적고 뒤집어, 두 진영에게 똑같이 공평하다.
'use strict';
/** 대륙이 모두 들어가는 네모의 반폭과 반깊이 (작은 지도와 카메라가 쓴다) */
const ARENA = { hw: 87, hd: 45.5 };
const mirror = (list) => list.flatMap((o) => (Math.abs(o.x) < 0.01 ? [o] : [o, { ...o, x: -o.x }]));
const mirror4 = (list) => mirror(list.flatMap((o) => (Math.abs(o.z) < 0.01 ? [o] : [o, { ...o, z: -o.z }])));

/** 본진 광장의 가운데, 그 뒤에 맞붙은 집의 가운데와 반지름 (왼쪽은 음수) */
const HOME_X = 61.5, SPRING_X = 78.2, SPRING_R = 6.2;
/** 대륙마다 걸어 다닐 수 있는 둥근 광장: home 본진, tower 타워 대륙, wild 달풀이 자란 대륙, moon 공용 원판이 있는 가운데 대륙, spring 본진 뒤의 집 */
const ISLES = [
  { x: -HOME_X, z: 0, r: 13.5, kind: 'home', p: 0 }, { x: -33, z: -26, r: 10.5, kind: 'tower', p: 0, lane: 0 }, { x: -32, z: 0, r: 10, kind: 'tower', p: 0, lane: 1 }, { x: -33, z: 26, r: 10.5, kind: 'tower', p: 0, lane: 2 },
  { x: 0, z: -33, r: 11, kind: 'wild' }, { x: 0, z: 0, r: 17.5, kind: 'moon' }, { x: 0, z: 33, r: 11, kind: 'wild' },
  { x: HOME_X, z: 0, r: 13.5, kind: 'home', p: 1 }, { x: 33, z: -26, r: 10.5, kind: 'tower', p: 1, lane: 0 }, { x: 32, z: 0, r: 10, kind: 'tower', p: 1, lane: 1 }, { x: 33, z: 26, r: 10.5, kind: 'tower', p: 1, lane: 2 },
  { x: -SPRING_X, z: 0, r: SPRING_R, kind: 'spring', p: 0 }, { x: SPRING_X, z: 0, r: SPRING_R, kind: 'spring', p: 1 }, // 본진과 겹쳐 있어 늘 이어진다
];
/** 본진과 집이 맞붙은 어귀의 반각: 저마다의 가운데에서 잰다 */
const MOUTH = (() => { const a = ISLES[0].r, d = SPRING_X - HOME_X, x = (d * d + a * a - SPRING_R ** 2) / (2 * d), h = Math.sqrt(a * a - x * x); return { home: Math.atan2(h, x), spring: Math.atan2(h, d - x) }; })();
const LANE_NAMES = ['위쪽', '가운데', '아래쪽'];

/** 공용 원판의 크기(반지름)와 높이, 원판이 잠긴 우물의 반지름. 우물은 유리로 덮여 있어 그 위에서 싸울 수 있다 */
const WHEEL_K = 4.6, WHEEL_Y = -1.42, WELL_R = 6.3, HOLE_R = 1.38; // HOLE_R: 원판 한가운데의 원이자 모래시계의 굵기

/** 대륙과 대륙을 잇는 땅목의 반폭 */
const BRIDGE_W = 3.3;
/** 땅목은 좌우가 한 쌍으로 갈라지고 붙는다. [왼쪽의 두 대륙], 오른쪽은 거울 */
const SPANS = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [1, 4], [2, 5], [3, 6], [1, 5], [3, 5], [4, 5], [5, 6]];
const TWIN = [7, 8, 9, 10, 4, 5, 6, 0, 1, 2, 3];
/** 땅목 하나하나. g 는 쌍의 번호, (x0,z0)-(x1,z1) 은 가운데 줄 */
const BRIDGES = SPANS.flatMap(([a, b], g) => (g < 10 ? [[a, b], [TWIN[a], TWIN[b]]] : [[a, b]]).map(([a, b]) => {
  const A = ISLES[a], B = ISLES[b], L = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / L, dz = (B.z - A.z) / L;
  return { g, a, b, dx, dz, x0: A.x + dx * (A.r - 1), z0: A.z + dz * (A.r - 1), x1: B.x - dx * (B.r - 1), z1: B.z - dz * (B.r - 1), len: L - A.r - B.r + 2 };
}));
/** 땅목 한가운데의 갈라진 금. [가운데에서 옆으로 나간 자리, 앞뒤로 들쭉날쭉한 만큼]. 뒤집어도 같은 모양이라 두 쪽이 꼭 맞물린다 */
const FAULT = [[0.55, -0.4], [1.45, 0.48], [2.4, -0.52], [BRIDGE_W, 0.18], [BRIDGE_W + 0.5, 0.5], [BRIDGE_W + 1, -0.1]].flatMap(([x, f]) => [[-x, -f], [x, f]]).sort((a, b) => a[0] - b[0]);
/** 갈라졌을 때 저마다 물러나는 거리 */
const PULL = BRIDGES.map((b) => { const v = b.len / 2 - 1; return v - clamp(v * 0.28, 0.3, 1.5); });
/** 대륙 i 의 해안: 가운데에서 a 방향(sin, cos)으로 바다까지의 거리. 광장보다 넓고 들쭉날쭉하며 이웃 대륙과는 틈을 둔다 */
function coast(i, a) {
  const s = ISLES[i], X = Math.sin(a), Z = Math.cos(a);
  let r = s.r + 3.9 + 1.9 * Math.sin(a * 2 + i * 1.7) + 1.2 * Math.sin(a * 3 + i * 2.9) + 0.6 * Math.sin(a * 5 + i * 4.1) + 0.36 * Math.sin(a * 11 + i * 2.3) + 0.2 * Math.sin(a * 23 + i);
  if (s.kind === 'spring') r = Math.max(r, s.r + 3.5 * smooth(0.1, 0.75, s.p ? X : -X) + 0.3 * Math.sin(a * 9));
  if (s.kind === 'spring') r = Math.max(r, s.r + 5.6 * smooth(0.35, 0.8, -Z), s.r + 3.7 * smooth(0.3, 0.8, Z)); // 상점과 앞뜰이 놓인다
  if (s.kind === 'home') r = Math.max(r, s.r + 5.6 * smooth(0.2, 0.55, -Z), s.r + 3.4 * smooth(0.3, 0.7, Z)); // 영웅의 회랑과 낮은 뜰
  if (i === 4) r = Math.max(r, s.r + 1 + 3 * smooth(0.6, 0.95, -Z));
  ISLES.forEach((o, j) => {
    if (j === i) return;
    const dx = o.x - s.x, dz = o.z - s.z, L = Math.hypot(dx, dz), c = (X * dx + Z * dz) / L;
    if (c > 0.1) r = Math.min(r, (s.r + (L - s.r - o.r) / 2 + (L < s.r + o.r ? 0.4 : -0.55)) / c);
  });
  return Math.max(r, s.r + 0.75);
}
/** 처음에 붙어 있는 땅목: 세 갈래가 모두 이어진다 */
const START_OPEN = [1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0];

/** 타워: 타워 섬마다 하나, 본진 한가운데에 큰 것 하나, 그 앞을 지키는 쌍둥이 둘. id 는 10 부터 (0~9 는 유닛) */
const TOWERS = [...[0, 1].flatMap((p) => [
  ...ISLES.filter((s) => s.kind === 'tower' && s.p === p).map((s) => ({ p, x: s.x, z: s.z, lane: s.lane, core: false, r: 1.05 })),
  { p, x: (p ? 1 : -1) * HOME_X, z: 0, lane: -1, core: true, r: 2.3 },
]), ...[0, 1].flatMap((p) => [-1, 1].map((q) => ({ p, x: (p ? 1 : -1) * (HOME_X - 7), z: q * 3.8, lane: -1, core: false, twin: true, r: 1.05 })))].map((t, i) => ({ id: 10 + i, ...t }));

/** 둥근 장애물 */
const OBSTACLES = mirror4([
  { x: 0, z: 0, r: HOLE_R - 0.04, kind: 'altar' },
  { x: -7.4, z: -12.4, r: 0.72, kind: 'column' }, { x: -9.7, z: 0, r: 0.72, kind: 'column' },
  { x: -63.2, z: -11.6, r: 0.72, kind: 'column' }, { x: -69.6, z: -8, r: 0.9, kind: 'orrery' },
  { x: -26.8, z: -5.6, r: 0.62, kind: 'crystal' },
  { x: -29.4, z: -32.6, r: 0.62, kind: 'crystal' },
]);
/** 엄폐물이 되는 무너진 벽 (hw, hd = 반폭, 반깊이). 벽과 둥근 장애물은 길을 막고, 날아가는 공격과 칼과 폭발도 막는다 */
const WALLS = mirror4([
  { x: -5.8, z: -27.4, hw: 1.5, hd: 0.42 }, { x: -6.2, z: -33.7, hw: 0.42, hd: 1.1 }, // 위아래 들
  { x: -11.4, z: -5.4, hw: 0.42, hd: 1.4 }, { x: -8.4, z: -8.6, hw: 1.15, hd: 0.42 }, // 원판 둘레
  { x: -26.7, z: -24.1, hw: 0.42, hd: 1.3 }, { x: -28.5, z: -3.4, hw: 0.42, hd: 1.1 }, // 타워 대륙의 앞마당
  { x: -50.8, z: -4.6, hw: 0.42, hd: 1 }, // 본진 어귀
]);
/** (x0, z0) 에서 (x1, z1) 로 곧게 나아갈 때 엄폐물에 닿는 곳까지의 비율. 닿지 않으면 2 */
function wallAt(x0, z0, x1, z1, pad = 0.08) {
  const dx = x1 - x0, dz = z1 - z0, lx = Math.min(x0, x1) - 2, hx = Math.max(x0, x1) + 2, lz = Math.min(z0, z1) - 2, hz = Math.max(z0, z1) + 2, a = dx * dx + dz * dz, off = (o) => o.x < lx || o.x > hx || o.z < lz || o.z > hz;
  let best = 2;
  for (const o of OBSTACLES) {
    if (off(o)) continue;
    const fx = x0 - o.x, fz = z0 - o.z, r = o.r + pad, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, D = b * b - a * c;
    if (b >= 0 || D < 0) continue; // 멀어지거나 비껴간다
    best = Math.min(best, c <= 0 ? 0 : (-b - Math.sqrt(D)) / a);
  }
  for (const w of WALLS) {
    if (off(w)) continue;
    let t0 = 0, t1 = 1;
    for (const [p, d, h] of [[x0 - w.x, dx, w.hw + pad], [z0 - w.z, dz, w.hd + pad]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) t0 = 9; continue; }
      (t0 = Math.max(t0, (-Math.sign(d) * h - p) / d)), (t1 = Math.min(t1, (Math.sign(d) * h - p) / d));
    }
    if (t0 <= t1) best = Math.min(best, t0);
  }
  return best > 1 ? 2 : best;
}
/** 달풀: 안에 있으면 상대에게 보이지 않는다 */
const BUSHES = mirror4([
  { x: -38.8, z: -29.8, r: 2.1 }, { x: -29.8, z: -19.2, r: 1.7 }, // 위아래 타워 대륙: 바깥 구석, 가운데로 가는 길목
  { x: -36.4, z: -6.5, r: 1.7 }, // 가운데 타워 대륙의 뒤쪽 길목
  { x: -6.6, z: -38, r: 2.1 }, { x: 0, z: -40.3, r: 1.9 }, // 위아래 들: 균열을 엿보는 자리
  { x: -12.4, z: -8.9, r: 1.8 }, { x: -4.7, z: -14.3, r: 1.7 }, { x: -14.7, z: -4.3, r: 1.5 }, // 원판 둘레의 길목
  { x: -57.6, z: -11.1, r: 1.6 }, // 본진 어귀
]);

/** 발 디딜 곳: 광장과 붙어 있는 땅목. 길 찾기와 가장자리를 맡는다 */
class Ground {
  constructor(open = START_OPEN) {
    this.block = new Uint8Array(Ground.NX * Ground.NZ);
    this.from = new Int32Array(Ground.NX * Ground.NZ);
    this.que = new Int32Array(Ground.NX * Ground.NZ);
    this.part = new Int16Array(Ground.NX * Ground.NZ);
    this.ver = 0;
    this.set(open);
  }
  /** open 은 지금 건널 수 있는 땅목, plan 은 길을 짤 때 믿을 땅목 (곧 갈라질 것은 뺀다) */
  set(open, plan = open) {
    this.open = [...open], this.plan = [...plan];
    this.segs = BRIDGES.filter((b) => open[b.g]);
    const { S, NX, NZ } = Ground, keep = this.segs;
    this.segs = BRIDGES.filter((b) => plan[b.g]);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) this.block[j * NX + i] = this.shut(Ground.cx(i), Ground.cz(j)) ? 1 : 0;
    this.segs = keep;
    this.flows = new Map();
    this.ver++;
    // 서로 걸어서 오갈 수 있는 자리끼리 같은 번호를 붙인다
    this.part.fill(-1);
    let n = 0;
    for (let c = 0; c < this.part.length; c++) {
      if (this.block[c] || this.part[c] >= 0) continue;
      this.spread(this.from, c);
      for (let k = 0; k < this.part.length; k++) if (this.from[k] >= 0) this.part[k] = n;
      n++;
    }
  }
  /** 두 자리를 걸어서 오갈 수 있는지 */
  linked(a, b) { return this.part[this.cell(a.x, a.z)] === this.part[this.cell(b.x, b.z)]; }
  /** 광장이나 땅목 위인지. m 만큼 안쪽이어야 한다 */
  on(x, z, m = 0) {
    for (const s of ISLES) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r - m) ** 2) return true;
    for (const b of this.segs) {
      const px = x - b.x0, pz = z - b.z0, t = px * b.dx + pz * b.dz;
      if (t > -0.2 && t < b.len + 0.2 && Math.abs(px * b.dz - pz * b.dx) < BRIDGE_W - m) return true;
    }
    return false;
  }
  shut(x, z, p = 0.62) {
    return !this.on(x, z, 0.62) || WALLS.some((r) => Math.abs(x - r.x) < r.hw + p && Math.abs(z - r.z) < r.hd + p) || Ground.rounds.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + p) ** 2);
  }
  /** 가장자리 안으로 끌어들인다. 옮겼으면 true */
  keep(u, m = 0.5) {
    if (this.on(u.x, u.z, m)) return false;
    let bd = 1e9, bx = u.x, bz = u.z;
    for (const s of ISLES) {
      const dx = u.x - s.x, dz = u.z - s.z, d = Math.hypot(dx, dz) || 1e-6, k = Math.min(1, (s.r - m) / d), e = d - (s.r - m);
      if (e < bd) (bd = e), (bx = s.x + dx * k), (bz = s.z + dz * k);
    }
    for (const b of this.segs) {
      const px = u.x - b.x0, pz = u.z - b.z0, t = clamp(px * b.dx + pz * b.dz, 0, b.len), o = clamp(px * b.dz - pz * b.dx, m - BRIDGE_W, BRIDGE_W - m);
      const x = b.x0 + b.dx * t + b.dz * o, z = b.z0 + b.dz * t - b.dx * o, e = Math.hypot(u.x - x, u.z - z);
      if (e < bd) (bd = e), (bx = x), (bz = z);
    }
    (u.x = bx), (u.z = bz);
    return true;
  }
  /** 지금 서 있는 대륙의 번호. 땅목 위면 -1 */
  isle(x, z) { return ISLES.findIndex((s) => (x - s.x) ** 2 + (z - s.z) ** 2 < s.r ** 2); }
  cellAt(x, z) {
    const { S, NX, NZ } = Ground;
    return clamp(Math.floor((z + ARENA.hd) / S), 0, NZ - 1) * NX + clamp(Math.floor((x + ARENA.hw) / S), 0, NX - 1);
  }
  bad(x, z) { return this.block[this.cellAt(x, z)] === 1; }
  /** 두 점 사이가 끊기지 않고 트여 있는지 */
  clear(x, z, gx, gz) {
    const d = Math.hypot(gx - x, gz - z), n = Math.ceil(d / 0.4);
    for (let i = 1; i < n; i++) if (this.bad(x + ((gx - x) * i) / n, z + ((gz - z) * i) / n)) return false;
    return true;
  }
  /** (gx, gz) 쪽으로 곧게 갈 수 있는 데까지 */
  slide(x, z, gx, gz) {
    const d = Math.hypot(gx - x, gz - z), n = Math.ceil(d / 0.35);
    let k = 0;
    for (let i = 1; i <= n; i++) { if (this.bad(x + ((gx - x) * i) / n, z + ((gz - z) * i) / n)) break; k = i / n; }
    return [x + (gx - x) * k, z + (gz - z) * k];
  }
  cell(x, z) {
    const { NX, NZ } = Ground, c = this.cellAt(x, z);
    if (!this.block[c]) return c;
    const i = c % NX, j = (c / NX) | 0;
    let best = c, bd = 1e9;
    for (let r = 1; r < 9 && bd > 1e8; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const p = i + a, q = j + b;
      if (p < 0 || q < 0 || p >= NX || q >= NZ || this.block[q * NX + p]) continue;
      const d = (Ground.cx(p) - x) ** 2 + (Ground.cz(q) - z) ** 2;
      if (d < bd) (bd = d), (best = q * NX + p);
    }
    return best;
  }
  /** 막히지 않은 가장 가까운 자리 */
  free(x, z) {
    if (!this.bad(x, z)) return [x, z];
    const c = this.cell(x, z);
    return [Ground.cx(c % Ground.NX), Ground.cz((c / Ground.NX) | 0)];
  }
  /** s 칸에서 물이 번지듯 모든 칸의 다음 칸을 적는다. e 에 닿으면 그만둔다 */
  spread(from, s, e = -1, dist = null) {
    const { NX, NZ } = Ground, que = this.que, block = this.block;
    from.fill(-1);
    let h = 0, t = 0;
    (que[t++] = s), (from[s] = s);
    if (dist) dist.fill(-1), (dist[s] = 0);
    while (h < t && (e < 0 || from[e] < 0)) {
      const c = que[h++], i = c % NX, j = (c / NX) | 0;
      for (let n = 0; n < 8; n++) {
        const a = Ground.DX[n], b = Ground.DZ[n], p = i + a, q = j + b, k = q * NX + p;
        if (p < 0 || q < 0 || p >= NX || q >= NZ || from[k] >= 0 || block[k] || (a && b && (block[j * NX + p] || block[q * NX + i]))) continue;
        (from[k] = c), (que[t++] = k);
        if (dist) dist[k] = dist[c] + (a && b ? 1.41 : 1);
      }
    }
  }
  /** (x, z) 에서 (gx, gz) 로 갈 때 바로 향할 자리. 길이 끊겨 있으면 null */
  next(x, z, gx, gz) {
    if (this.clear(x, z, gx, gz) && !this.bad(gx, gz)) return [gx, gz];
    const s = this.cell(gx, gz), e = this.cell(x, z), { NX } = Ground, at = (c) => [Ground.cx(c % NX), Ground.cz((c / NX) | 0)];
    if (s === e) return at(s);
    this.spread(this.from, s, e);
    if (this.from[e] < 0) return null;
    // 눈에 보이는 가장 먼 자리까지 곧장
    let c = e, best = at(this.from[e]);
    for (let n = 0; n < 48 && c !== s; n++) {
      c = this.from[c];
      const p = at(c);
      if (!this.clear(x, z, p[0], p[1])) break;
      best = p;
    }
    return best;
  }
  /** 여럿이 같은 곳으로 갈 때 쓰는 지도. key 마다 한 번만 만든다 */
  flow(key, gx, gz) {
    let f = this.flows.get(key);
    if (!f) {
      f = { from: new Int32Array(this.from.length), dist: new Float32Array(this.from.length) };
      this.spread(f.from, this.cell(gx, gz), -1, f.dist);
      this.flows.set(key, f);
    }
    return f;
  }
  /** 흐름을 따라 몇 칸 앞의 자리. 길이 끊겨 있으면 null */
  ahead(f, x, z, steps = 3) {
    let c = this.cell(x, z);
    if (f.from[c] < 0) return null;
    for (let i = 0; i < steps; i++) c = f.from[c];
    return [Ground.cx(c % Ground.NX), Ground.cz((c / Ground.NX) | 0)];
  }
  far(f, x, z) { const d = f.dist[this.cell(x, z)]; return d < 0 ? 1e9 : d * Ground.S; }
}
Ground.S = 0.9;
Ground.NX = Math.ceil((ARENA.hw * 2) / Ground.S);
Ground.NZ = Math.ceil((ARENA.hd * 2) / Ground.S);
Ground.cx = (i) => -ARENA.hw + (i + 0.5) * Ground.S;
Ground.cz = (j) => -ARENA.hd + (j + 0.5) * Ground.S;
Ground.DX = [1, -1, 0, 0, 1, 1, -1, -1];
Ground.DZ = [0, 0, 1, -1, 1, -1, 1, -1];
Ground.rounds = [...OBSTACLES, ...TOWERS];

/** 다음에 붙을 땅목을 고른다. 모든 대륙이 어떻게든 이어지고, 지금과 적어도 네 쌍이 다르다 */
function nextSpans(open, rng) {
  const linked = (o) => {
    const up = ISLES.map((_, i) => i), root = (i) => (up[i] === i ? i : (up[i] = root(up[i])));
    (up[11] = 0), (up[12] = 7); // 집은 늘 본진에 붙어 있다
    for (const b of BRIDGES) if (o[b.g]) up[root(b.a)] = root(b.b);
    return ISLES.every((_, i) => root(i) === root(0));
  };
  for (let t = 0; t < 4000; t++) {
    const n = 5 + Math.floor(rng() * 2), o = SPANS.map(() => 0);
    for (let k = 0; k < n; k++) o[Math.floor(rng() * 10)] = 1;
    for (const g of [10, 11]) o[g] = rng() < 0.6 ? 1 : 0;
    const diff = o.filter((v, i) => v !== open[i]).length;
    // 본진에서 나가는 땅이 하나라도 바뀌어야 돌아갈 길이 흔들린다
    if (diff >= 4 && [0, 1, 2].some((g) => o[g] !== open[g]) && o[0] + o[1] + o[2] <= 2 && linked(o)) return o;
  }
  return [...START_OPEN];
}
