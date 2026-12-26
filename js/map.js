// 맵: 구름 바다 위에 떠 있는 대륙 열하나. 대륙과 대륙은 다리로 늘 이어져 있다.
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

/** 대륙과 대륙을 잇는 다리의 반폭 */
const BRIDGE_W = 3.3;
/** 다리가 잇는 [왼쪽의 두 대륙]. 오른쪽은 거울 */
const SPANS = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [1, 4], [2, 5], [3, 6], [1, 5], [3, 5], [4, 5], [5, 6]];
const TWIN = [7, 8, 9, 10, 4, 5, 6, 0, 1, 2, 3];
/** 다리 하나하나. (x0,z0)-(x1,z1) 은 가운데 줄 */
const BRIDGES = SPANS.flatMap(([a, b], g) => (g < 10 ? [[a, b], [TWIN[a], TWIN[b]]] : [[a, b]]).map(([a, b]) => {
  const A = ISLES[a], B = ISLES[b], L = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / L, dz = (B.z - A.z) / L;
  return { g, a, b, dx, dz, x0: A.x + dx * (A.r - 1), z0: A.z + dz * (A.r - 1), x1: B.x - dx * (B.r - 1), z1: B.z - dz * (B.r - 1), len: L - A.r - B.r + 2 };
}));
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
/** 타워: 타워 섬마다 하나, 본진 한가운데에 큰 것 하나, 그 앞을 지키는 쌍둥이 둘. id 는 10 부터 (0~9 는 유닛) */
const TOWERS = [...[0, 1].flatMap((p) => [
  ...ISLES.filter((s) => s.kind === 'tower' && s.p === p).map((s) => ({ p, x: s.x, z: s.z, lane: s.lane, core: false, r: 1.05 })),
  { p, x: (p ? 1 : -1) * HOME_X, z: 0, lane: -1, core: true, r: 2.3 },
]), ...[0, 1].flatMap((p) => [-1, 1].map((q) => ({ p, x: (p ? 1 : -1) * (HOME_X - 7), z: q * 3.8, lane: -1, core: false, twin: true, r: 1.05 })))].map((t, i) => ({ id: 10 + i, ...t }));

/** 거점: 가운데 세 대륙에 위, 가운데, 아래로 하나씩. r 안에 서서 점령하고, 뒤쪽 (x, pz) 의 단에서 포탈이 솟는다 */
const POSTS = [{ x: 0, z: -33, r: 4.6, pz: -37.2 }, { x: 0, z: 0, r: 7.2, pz: -8.6 }, { x: 0, z: 33, r: 4.6, pz: 28.8 }];
/** 집 안쪽에 선 포탈 셋. 점령한 거점의 것만 열린다. 거점과 같은 차례로 위에서 아래로 놓인다 */
const DOORS = [-1, 1].map((d) => [[3.3, -3.2], [4.7, 0], [3.3, 3.2]].map(([b, z]) => ({ x: d * (SPRING_X + b), z })));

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
/** 미니언이 다니는 세 갈래 길. 왼쪽 본진 어귀에서 한가운데까지만 적고 오른쪽은 거울이라, 두 편이 같은 길을 마주 걸어온다. 타워와 엄폐물 곁을 비켜 간다 */
const LANES = (() => {
  const up = [[-57.6, -1.5], [-57.2, -5], [-52.3, -8.4], [-40, -19.6], [-31.5, -23.3], [-27.6, -27], [-23.7, -28.1], [-9.8, -30.5], [0, -30.5]];
  const mid = [[-57.2, 0], [-41, 0], [-36, 1.2], [-32, 2.5], [-29.9, 1.25], [-24, 0.4], [-15.5, 0.6], [-9.7, 2.4], [0, 2.7]];
  return [up, mid, up.map(([x, z]) => [x, -z])].map((half) => {
    const pts = [...half, ...half.slice(0, -1).reverse().map(([x, z]) => [-x, z])], far = [0];
    for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, far, len: far.at(-1) }; // far = 처음부터 그 점까지의 거리
  });
})();
/** p 편의 본진에서 길을 따라 s 만큼 간 자리와 나아가는 방향 [x, z, dx, dz] */
function laneAt(p, lane, s) {
  const { pts, far } = LANES[lane], d = p ? -1 : 1;
  let i = 1;
  while (i < pts.length - 1 && far[i] < s) i++;
  const [x0, z0] = pts[i - 1], [x1, z1] = pts[i], L = far[i] - far[i - 1], k = clamp((s - far[i - 1]) / L);
  return [d * mix(x0, x1, k), mix(z0, z1, k), (d * (x1 - x0)) / L, (z1 - z0) / L];
}
/** 길에서 (x, z) 에 가장 가까운 곳 [p 편의 본진에서 그곳까지의 거리, 길에서 벗어난 거리] */
function laneOf(p, lane, x, z) {
  const { pts, far } = LANES[lane], X = p ? -x : x;
  let s = 0, off = 1e9;
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1], L = far[i] - far[i - 1], dx = (pts[i][0] - x0) / L, dz = (pts[i][1] - z0) / L, t = clamp((X - x0) * dx + (z - z0) * dz, 0, L), d = Math.hypot(X - x0 - dx * t, z - z0 - dz * t);
    if (d < off) (off = d), (s = far[i - 1] + t);
  }
  return [s, off];
}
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
  { x: -6.6, z: -38, r: 2.1 }, { x: -4.2, z: -24.7, r: 1.6 }, // 위아래 들: 거점을 엿보는 자리
  { x: -12.4, z: -8.9, r: 1.8 }, { x: -4.7, z: -14.3, r: 1.7 }, { x: -14.7, z: -4.3, r: 1.5 }, // 원판 둘레의 길목
  { x: -57.6, z: -11.1, r: 1.6 }, // 본진 어귀
]);

/** 발 디딜 곳: 광장과 다리. 길 찾기와 가장자리를 맡는다 */
class Ground {
  constructor() {
    const { NX, NZ } = Ground;
    this.block = Ground.grid ??= Uint8Array.from({ length: NX * NZ }, (_, c) => +this.shut(Ground.cx(c % NX), Ground.cz((c / NX) | 0))); // 땅은 바뀌지 않는다: 한 번만 잰다
    this.from = new Int32Array(NX * NZ);
    this.que = new Int32Array(NX * NZ);
  }
  /** 광장이나 다리 위인지. m 만큼 안쪽이어야 한다 */
  on(x, z, m = 0) {
    for (const s of ISLES) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r - m) ** 2) return true;
    for (const b of BRIDGES) {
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
    for (const b of BRIDGES) {
      const px = u.x - b.x0, pz = u.z - b.z0, t = clamp(px * b.dx + pz * b.dz, 0, b.len), o = clamp(px * b.dz - pz * b.dx, m - BRIDGE_W, BRIDGE_W - m);
      const x = b.x0 + b.dx * t + b.dz * o, z = b.z0 + b.dz * t - b.dx * o, e = Math.hypot(u.x - x, u.z - z);
      if (e < bd) (bd = e), (bx = x), (bz = z);
    }
    (u.x = bx), (u.z = bz);
    return true;
  }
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
  /** (gx, gz) 쪽으로 뛰어 내릴 자리. 엄폐물은 넘지만 발밑에 땅이 없는 곳은 넘지 않는다 */
  land(x, z, gx, gz) {
    const n = Math.ceil(Math.hypot(gx - x, gz - z) / 0.35);
    let k = 0;
    for (let i = 1; i <= n && this.on(x + ((gx - x) * i) / n, z + ((gz - z) * i) / n, 0.5); i++) k = i / n;
    return this.free(x + (gx - x) * k, z + (gz - z) * k);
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
  spread(from, s, e = -1) {
    const { NX, NZ } = Ground, que = this.que, block = this.block;
    from.fill(-1);
    let h = 0, t = 0;
    (que[t++] = s), (from[s] = s);
    while (h < t && (e < 0 || from[e] < 0)) {
      const c = que[h++], i = c % NX, j = (c / NX) | 0;
      for (let n = 0; n < 8; n++) {
        const a = Ground.DX[n], b = Ground.DZ[n], p = i + a, q = j + b, k = q * NX + p;
        if (p < 0 || q < 0 || p >= NX || q >= NZ || from[k] >= 0 || block[k] || (a && b && (block[j * NX + p] || block[q * NX + i]))) continue;
        (from[k] = c), (que[t++] = k);
      }
    }
  }
  /** (x, z) 에서 (gx, gz) 로 갈 때 바로 향할 자리 */
  next(x, z, gx, gz) {
    if (this.clear(x, z, gx, gz) && !this.bad(gx, gz)) return [gx, gz];
    const s = this.cell(gx, gz), e = this.cell(x, z), { NX } = Ground, at = (c) => [Ground.cx(c % NX), Ground.cz((c / NX) | 0)];
    if (s === e) return at(s);
    this.spread(this.from, s, e);
    if (this.from[e] < 0) return at(e);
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
}
Ground.S = 0.9;
Ground.NX = Math.ceil((ARENA.hw * 2) / Ground.S);
Ground.NZ = Math.ceil((ARENA.hd * 2) / Ground.S);
Ground.cx = (i) => -ARENA.hw + (i + 0.5) * Ground.S;
Ground.cz = (j) => -ARENA.hd + (j + 0.5) * Ground.S;
Ground.DX = [1, -1, 0, 0, 1, 1, -1, -1];
Ground.DZ = [0, 0, 1, -1, 1, -1, 1, -1];
Ground.rounds = [...OBSTACLES, ...TOWERS];
