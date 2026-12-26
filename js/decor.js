// 맵의 꾸밈: 구슬 상점이 된 집, 영웅 석상이 늘어선 본대의 마당, 대륙 둘레의 나무와 등불과 옛 건물.
// 모두 걸어 다니는 광장의 바깥이라 길을 막지 않는다. 카메라가 남쪽에서 내려다보므로 높은 것은 북쪽에, 낮은 것은 남쪽에 놓아 유닛을 가리지 않는다.
'use strict';
/** 상점에 놓인 것 (구슬 그림과 주인은 view.js 가 그린다). orbs: [x, y, z, 반지름, 구슬 번호] */
const SHOP = { orbs: [], keeper: [] };
/** 본대의 석상: 다섯 유닛 { x, y, z, p, k, yaw } */
const HEROES_AT = [];
/** 대륙 사이를 떠도는 등불 [x, y, z, 크기] */
const FLOATS = [];

const away = (gaps, a) => Math.min(...gaps.map((g) => Math.abs(((a - g.a + Math.PI * 3) % TAU) - Math.PI) - g.h));
/** 대륙 둘레에서 트인 곳: 다리의 어귀, 본대와 집이 맞붙은 쪽, 집의 상점 앞. h = 반각 */
const gapsOf = (S, si) => [
  ...GATES.filter((q) => q.i === si).map((q) => ({ a: Math.atan2(q.dx, q.dz), h: Math.asin((BRIDGE_W + 0.16) / S.r) })),
  ...(S.kind === 'home' || S.kind === 'spring' ? [{ a: ((S.kind === 'home') === (S.p === 1) ? 1 : -1) * (Math.PI / 2), h: MOUTH[S.kind] }] : []),
  ...(S.kind === 'spring' ? [{ a: Math.PI, h: 0.5 }] : []),
].sort((x, y) => x.a - y.a);

/** 따로 만들어 돌려 놓는다 */
const place = (b, at, yaw, make, k = 1) => { const w = new Builder(); make(w); b.add(w, at, k, yaw); };
const turned = (make, f) => { const w = new Builder(); make(w); for (const v of w.v) (v.p = f(v.p)), (v.n = f(v.n)); return w; };

// ------------------------------------------------ 낱개
/** 종이 등불. (x, y, z) 가 가운데 */
function paperLamp(b, x, y, z, s = 1, glow = true) {
  const M = MAT, q = (list) => list.map(([r, h]) => [r * s, h * s]);
  b.lathe(q([[0.05, 0.42], [0.13, 0.36], [0.15, 0.3], [0.25, 0.22], [0.29, 0.02], [0.25, -0.2], [0.15, -0.28], [0.13, -0.33], [0.03, -0.38]]), [M.GOLD, M.GOLD, M.LAMP, M.LAMP, M.LAMP, M.LAMP, M.GOLD, M.GOLD], 12, 1, [x, y, z]);
  b.octa([x, y - 0.52 * s, z], [0.04 * s, 0.14 * s, 0.04 * s], M.GOLD);
  if (glow) LAMPS.push([x, y, z, 0.9 * s, 1]);
}
/** 등불이 걸린 기둥 */
function lampPost(b, x, z, h, yaw, s = 1) {
  const M = MAT;
  b.lathe([[0.3, -0.25], [0.3, 0.1], [0.2, 0.18], [0.1, 0.3], [0.07, 0.42]], [M.MARBLE, M.GOLD, M.STONE, M.GOLD], 8, 1, [x, 0, z]);
  b.lathe([[0.065, 0.4], [0.055, h]], M.WOOD, 8, 1, [x, 0, z]);
  b.lathe([[0.055, h - 0.1], [0.12, h - 0.04], [0.12, h + 0.04], [0.02, h + 0.24]], M.GOLD, 8, 1, [x, 0, z]);
  const dx = Math.sin(yaw), dz = Math.cos(yaw), arm = 0.62;
  b.box([x + (dx * arm) / 2, h - 0.14, z + (dz * arm) / 2], [0.035, 0.035, arm / 2 + 0.05], M.GOLD, yaw);
  paperLamp(b, x + dx * arm, h - 0.62, z + dz * arm, 0.9 * s);
}
/** 돌등 */
function stoneLamp(b, x, z, s = 1) {
  const M = MAT, at = [x, -0.12, z], q = (list) => list.map(([r, h]) => [r * s, h * s]);
  b.lathe(q([[0.36, -0.1], [0.36, 0.12], [0.28, 0.18], [0.14, 0.26], [0.12, 0.62], [0.3, 0.74], [0.32, 0.82]]), [M.MOON, M.GOLD, M.MOON, M.MOON, M.MOON, M.GOLD], 6, 1, at);
  b.lathe(q([[0.2, 0.82], [0.22, 1.1]]), M.LAMP, 6, 1, at);
  b.lathe(q([[0.2, 1.1], [0.46, 1.1], [0.48, 1.16], [0.2, 1.36], [0.07, 1.42], [0.1, 1.5], [0, 1.64]]), [M.STONE, M.GOLD, M.MOON, M.GOLD, M.GOLD, M.GOLD], 6, 1, at);
  LAMPS.push([x, 0.84 * s, z, 0.8 * s, 1]);
}
/** 뭉친 꽃잎 */
function lump(b, c, r, mat) {
  const U = 7, W = 5, P = [];
  for (let j = 0; j <= W; j++) for (let i = 0; i < U; i++) { const a = ((i + (j & 1) * 0.5) * TAU) / U, t = (j / W) * Math.PI, k = r * (j % W ? mrnd(0.82, 1.16) : 1); P.push([c[0] + Math.sin(a) * Math.sin(t) * k, c[1] + Math.cos(t) * k * 0.72, c[2] + Math.cos(a) * Math.sin(t) * k]); }
  for (let j = 0; j < W; j++) for (let i = 0; i < U; i++) { const e = (i + 1) % U, p = P[j * U + i], q = P[j * U + e], s = P[j * U + U + i], t = P[j * U + U + e]; if (j) b.facet(p, s, q, mat); if (j < W - 1) b.facet(q, s, t, mat); }
}
/** 달꽃나무: 굽은 줄기에 꽃 뭉치 */
function bloomTree(b, x, z, s) {
  const M = MAT, turn = mrnd(0, TAU);
  let p = [x, -0.35, z];
  for (let j = 0; j < 4; j++) { const d = [Math.sin(turn + j * 1.7) * 0.24, 1, Math.cos(turn + j * 1.7) * 0.2], h = 0.62 * s; crystal(b, p, d, h * 1.55, (0.17 - j * 0.03) * s, M.WOOD, 6, j); p = V.add(p, V.mul(V.norm(d), h)); }
  for (let i = 0; i < 5; i++) {
    const a = turn + (i * TAU) / 5 + mrnd(-0.25, 0.25), r = mrnd(0.55, 0.85) * s, c = [p[0] + Math.sin(a) * r, p[1] + mrnd(-0.25, 0.2) * s, p[2] + Math.cos(a) * r];
    crystal(b, V.add(p, [0, -0.45 * s, 0]), V.sub(c, V.add(p, [0, -0.45 * s, 0])), 0.8 * s, 0.06 * s, M.WOOD, 5, i), lump(b, c, mrnd(0.46, 0.62) * s, M.BLOOM);
  }
  lump(b, V.add(p, [0, 0.42 * s, 0]), 0.72 * s, M.BLOOM);
}
/** 네모뿔 비석 */
function obelisk(b, x, z, h) {
  const M = MAT, at = [x, 0, z];
  b.box([x, 0.02, z], [0.62, 0.22, 0.62], M.MARBLE, TAU / 8, 0.05), b.box([x, 0.34, z], [0.46, 0.12, 0.46], M.MOON, TAU / 8, 0.04);
  b.lathe([[0.5, 0.46], [0.4, h * 0.42], [0.43, h * 0.44], [0.43, h * 0.48], [0.38, h * 0.5], [0.3, h * 0.86], [0.35, h * 0.88], [0.35, h * 0.92], [0.02, h * 1.08]], [M.MOON, M.GOLD, M.GOLD, M.GOLD, M.MOON, M.GOLD, M.GOLD, M.GOLD], 4, 1, at);
  b.octa([x, h * 1.2, z], [0.13, 0.26, 0.13], M.GEM), LAMPS.push([x, h * 1.2, z, 0.75]);
  for (let i = 0; i < 3; i++) b.octa([x, 0.75 + i * h * 0.1, z + 0.33 - i * 0.02], [0.05, 0.09, 0.05], M.GEM);
}
/** 아치. broken 이면 한쪽이 무너져 있다 */
function archway(b, x, z, yaw, w, h, broken) {
  const M = MAT, n = 9, cut = broken ? 5 : n;
  place(b, [x, 0, z], yaw, (k) => {
    for (const s of [-1, 1]) {
      const low = broken && s > 0;
      k.box([s * w, 0.05, 0], [0.5, 0.26, 0.5], M.MARBLE, 0, 0.05), flute(k, s * w, 0, 0.3, low ? h * 0.5 : h, 0.31, 0.27, 10, low);
      k.lathe([[0.32, 0.3], [0.4, 0.38], [0.33, 0.48]], M.GOLD, 16, 1, [s * w, 0, 0]);
      if (!low) k.lathe([[0.28, h - 0.14], [0.42, h - 0.02], [0.44, h + 0.08], [0.3, h + 0.12], [0, h + 0.12]], [M.GOLD, M.GOLD, M.MOON, M.MOON], 8, 1, [s * w, 0, 0]);
    }
    for (let i = 0; i < cut; i++) {
      const a = Math.PI - ((i + 0.5) * Math.PI) / n, key = i === 4, v = turned((q) => { q.box([0, 0, 0], [(Math.PI * w) / n / 2 - 0.015, key ? 0.3 : 0.22, 0.29], key ? M.MARBLE : M.MOON, 0, 0.04); if (key) q.star([0, 0, 0.3], 0.2, 0.26, 0.07, M.GOLD, 0); }, (p) => V.rz(p, a - Math.PI / 2));
      k.add(v, [Math.cos(a) * w, h + 0.12 + Math.sin(a) * w * 0.86, 0]);
    }
    if (!broken) k.box([0, h + 0.12 + w * 0.86 - 0.42, 0], [0.012, 0.3, 0.012], M.GOLD);
    else for (let i = 0; i < 5; i++) { const s = mrnd(0.16, 0.3); k.box([w + mrnd(-0.9, 0.8), s * 0.6 - 0.1, mrnd(0.4, 1.1)], [s, s * 0.7, s * 0.85], M.MOON, mrnd(0, 3), 0.03); }
  });
  if (!broken) paperLamp(b, x, h + 0.12 + w * 0.86 - 1.1, z, 1.15);
}
/** 달의 정자: 여섯 기둥 위의 둥근 지붕, 안에는 큰 구슬 */
function pavilion(b, x, z, s = 1) {
  const M = MAT;
  place(b, [x, 0, z], 0.26, (k) => {
    k.lathe([[1.85, -0.3], [1.85, 0.1], [1.75, 0.16], [1.6, 0.18], [1.58, 0.32], [1.5, 0.36], [0, 0.36]], [M.MARBLE, M.GOLD, M.STONE, M.MARBLE, M.GOLD, M.MARBLE], 12);
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6, p = [Math.sin(a) * 1.3, 0, Math.cos(a) * 1.3]; flute(k, p[0], p[2], 0.36, 2.5, 0.15, 0.12, 8), k.lathe([[0.17, 0.36], [0.22, 0.44], [0.16, 0.52]], M.GOLD, 8, 1, p), k.lathe([[0.13, 2.38], [0.24, 2.5], [0.24, 2.56]], M.GOLD, 8, 1, p); }
    k.lathe([[1.1, 2.56], [1.62, 2.56], [1.66, 2.66], [1.58, 2.74], [1.3, 3.06], [0.82, 3.36], [0.3, 3.56], [0.2, 3.62], [0.24, 3.72], [0.12, 3.8], [0, 4.2]], [M.STONE, M.GOLD, M.GOLD, M.MOON, M.MOON, M.MOON, M.GOLD, M.GOLD, M.GOLD, M.GOLD], 12);
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; for (let j = 0; j < 4; j++) { const f = (q) => { const [r, y] = [[1.62, 2.76], [1.32, 3.09], [0.84, 3.39], [0.32, 3.59], [0.2, 3.66]][q]; return [Math.sin(a) * r, y, Math.cos(a) * r]; }, d = V.sub(f(j + 1), f(j)); crystal(k, f(j), d, Math.hypot(...d) * 1.5, 0.05, M.GOLD, 5, 0); } }
    k.lathe([[0.4, 0.36], [0.4, 0.46], [0.24, 0.58], [0.2, 0.9], [0.34, 1.06], [0.3, 1.1]], [M.MARBLE, M.GOLD, M.MOON, M.GOLD, M.GOLD], 10), k.lathe([...Array(9)].map((_, i) => [0.36 * Math.sin((i * Math.PI) / 8), 1.42 - 0.36 * Math.cos((i * Math.PI) / 8)]), M.GEM, 16);
  }, s);
  LAMPS.push([x, 1.45 * s, z, 1.5]);
}
/** 진영의 깃대 */
function flagPole(b, x, z, h, yaw = 0) {
  const M = MAT;
  b.lathe([[0.34, -0.25], [0.34, 0.12], [0.22, 0.22], [0.09, 0.34]], [M.MARBLE, M.GOLD, M.MOON], 8, 1, [x, 0, z]), b.lathe([[0.06, 0.3], [0.05, h]], M.WOOD, 8, 1, [x, 0, z]), b.octa([x, h + 0.2, z], [0.1, 0.26, 0.1], M.GOLD);
  place(b, [x, 0, z], yaw, (k) => banner(k, 0, h - 0.14, 0.1, 0.46, h * 0.52));
}
/** 꽃밭 */
function flowerBed(b, x, z, r) {
  const M = MAT;
  b.lathe([[r + 0.14, -0.3], [r + 0.14, 0.12], [r + 0.08, 0.2], [r - 0.06, 0.2], [r - 0.08, 0.1], [0, 0.16]], [M.MARBLE, M.GOLD, M.MOON, M.GOLD, M.TURF], 10, 1, [x, 0, z]);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, q = r * 0.86 * Math.sqrt((i + 0.5) / 16), h = mrnd(0.3, 0.58), p = [x + Math.sin(a) * q, 0.1, z + Math.cos(a) * q]; crystal(b, p, [mrnd(-0.2, 0.2), 1, mrnd(-0.2, 0.2)], h, 0.018, M.TURF, 4, 0); for (let j = 0; j < 3; j++) b.octa([p[0] + mrnd(-0.05, 0.05), 0.1 + h * 0.8 + j * 0.05, p[2] + mrnd(-0.05, 0.05)], [0.1 - j * 0.02, 0.05, 0.1 - j * 0.02], M.BLOOM); }
}
/** 돌의자 */
function bench(b, x, z, yaw) {
  const M = MAT;
  place(b, [x, 0, z], yaw, (k) => { for (const s of [-1, 1]) k.box([s * 0.62, 0.1, 0], [0.14, 0.24, 0.24], M.MARBLE, 0, 0.03); k.box([0, 0.4, 0], [0.95, 0.075, 0.32], M.MOON, 0, 0.035); });
}
/** 쓰러진 기둥 */
function fallenColumn(b, x, z, yaw) {
  const M = MAT;
  place(b, [x, 0, z], yaw, (k) => {
    k.add(turned((q) => { flute(q, 0, 0, 0, 1.9, 0.36, 0.32, 10, true), q.lathe([[0, -0.02], [0.44, -0.02], [0.46, 0.1], [0.36, 0.2]], [M.MOON, M.GOLD, M.GOLD], 12); }, (p) => V.rz(p, -Math.PI / 2 + 0.05)), [-1.3, 0.24, 0]);
    flute(k, 1.35, -0.3, -0.2, 0.55, 0.38, 0.35, 10, true), k.lathe([[0.55, -0.25], [0.55, 0.02], [0.42, 0.12]], [M.MARBLE, M.GOLD], 8, 1, [1.35, 0, -0.3]);
    for (let i = 0; i < 6; i++) { const s = mrnd(0.07, 0.18); k.box([mrnd(-1.3, 1.6), s * 0.5 - 0.08, mrnd(0.4, 0.8)], [s, s * 0.7, s * 0.85], i & 1 ? M.MOON : M.MARBLE, mrnd(0, 3), 0.02); }
  });
}
/** 큰 수정 무리 */
function bigCrystal(b, x, z, s) {
  for (let i = 0; i < 6; i++) { const a = i * 1.05, r = i ? 0.42 * s : 0; crystal(b, [x + Math.sin(a) * r, -0.35, z + Math.cos(a) * r], [Math.sin(a) * (i ? 0.45 : 0.06), 1, Math.cos(a) * (i ? 0.4 : 0.02)], (i ? mrnd(0.9, 1.5) : 2.4) * s, (i ? 0.17 : 0.3) * s, MAT.CRYSTAL, 6, i); }
  LAMPS.push([x, 1.1 * s, z, 1.9 * s]);
}
/** 얕은 샘 */
function basin(b, x, z, r) {
  const M = MAT;
  b.lathe([[r + 0.2, -0.3], [r + 0.2, 0.18], [r + 0.12, 0.28], [r - 0.08, 0.28], [r - 0.12, 0.12], [0, 0.12]], [M.MARBLE, M.GOLD, M.MOON, M.GOLD, M.STONE], 20, 1, [x, 0, z]), b.lathe([[r - 0.1, 0.16], [0, 0.16]], M.MARBLE, 20, 1, [x, 0, z]), b.lathe([[r * 0.62, 0], [r * 0.5, 0]], M.FALL, 20, 1, [x, 0.17, z]);
  b.lathe([[0.26, 0.05], [0.16, 0.3], [0.13, 0.56], [0.44, 0.74], [0.48, 0.82], [0.36, 0.8], [0, 0.76]], [M.MOON, M.MOON, M.GOLD, M.GOLD, M.GOLD, M.MARBLE], 14, 1, [x, 0, z]), b.octa([x, 1.02, z], [0.12, 0.24, 0.12], M.GEM), LAMPS.push([x, 1.02, z, 0.9]);
}
const crate = (b, x, y, z, s, yaw) => { const M = MAT; b.box([x, y + s, z], [s * 0.94, s * 0.94, s * 0.94], M.WOOD, yaw); for (const q of [-1, 1]) b.box([x, y + s + q * s * 0.86, z], [s, s * 0.12, s], M.WOOD, yaw, 0.015); };
const barrel = (b, x, z, s) => { const M = MAT; b.lathe([[0.3, 0], [0.37, 0.24], [0.39, 0.4], [0.37, 0.56], [0.3, 0.8], [0.27, 0.76], [0, 0.76]].map(([r, h]) => [r * s, h * s]), M.WOOD, 12, 1, [x, 0, z]); for (const h of [0.16, 0.6]) b.lathe([[0.34, h - 0.03], [0.375, h - 0.03], [0.385, h + 0.04], [0.34, h + 0.04]].map(([r, q]) => [r * s, q * s]), M.GOLD, 12, 1, [x, 0, z]); };
/** 벨벳 주머니와 쏟아진 금화 */
function pouch(b, x, y, z, s) {
  const M = MAT;
  b.lathe([[0, 0], [0.4, 0.02], [0.54, 0.24], [0.48, 0.5], [0.26, 0.68], [0.18, 0.74], [0.3, 0.92], [0.24, 0.9], [0.1, 0.78]].map(([r, h]) => [r * s, h * s]), M.VELVET, 14, 1, [x, y, z]), b.lathe([[0.19, 0.69], [0.24, 0.73], [0.19, 0.78]].map(([r, h]) => [r * s, h * s]), M.GOLD, 14, 1, [x, y, z]);
}
const coins = (b, x, y, z, n, r) => { for (let i = 0; i < n; i++) { const a = i * 2.4, q = r * Math.sqrt(i / n), h = 0.05 + 0.13 * Math.max(0, 1 - q / r) * (i % 3); b.lathe([[0, h], [0.085, h], [0.085, h - 0.05]], MAT.GOLD, 8, 1, [x + Math.sin(a) * q, y, z + Math.cos(a) * q]); } };
/** 두 점 사이에 늘어진 작은 깃발들 */
function bunting(b, p, q, sag, n) {
  const M = MAT, at = (u) => [mix(p[0], q[0], u), mix(p[1], q[1], u) - sag * Math.sin(Math.PI * u), mix(p[2], q[2], u)];
  chain(b, p, q, sag);
  for (let i = 0; i < n; i++) {
    const c = at((i + 0.5) / n), d = V.norm(V.sub(at((i + 0.9) / n), at((i + 0.1) / n))), w = V.mul(d, 0.17), s = b.vtx(V.sub(c, w), i, 0, M.AWNING, 9, 1, [0, 0.2, 1]);
    b.vtx(V.add(c, w), i + 0.3, 0, M.AWNING, 9, 1, [0, 0.2, 1]), b.vtx(V.add(c, [0, -0.42, 0.04]), i + 0.15, 0.8, M.AWNING, 9, 1, [0, 0.2, 1]), b.tri(s, s + 1, s + 2);
  }
}

// ------------------------------------------------ 집: 구슬 상점
/** 북쪽 어귀에 카메라를 보고 선 가게. 층층 진열대에 구슬 스무 가지가 모두 놓여 있다 */
function shop(b, s) {
  const M = MAT, cx = s * SPRING_X, X = (x) => cx - s * x; // x 는 본대 쪽이 양수
  // 마루
  b.box([cx, -0.12, -8.55], [3.75, 0.2, 2.25], M.MARBLE, 0, 0.05);
  for (let i = 0; i < 11; i++) b.box([cx - 3.4 + i * 0.68, 0.075, -8.5], [0.325, 0.035, 2.05], M.WOOD, 0, 0.012);
  // 뒷벽과 기둥
  b.box([cx, 1.95, -10.25], [2.95, 1.9, 0.1], M.WOOD), b.box([cx, 0.35, -10.16], [2.95, 0.05, 0.05], M.GOLD), b.box([cx, 3.1, -10.14], [2.95, 0.05, 0.05], M.GOLD);
  for (const q of [-1, 1]) {
    for (const [z, h] of [[-7.35, 3.35], [-10.15, 4.7]]) b.lathe([[0.24, 0.1], [0.24, 0.3], [0.13, 0.4], [0.11, h - 0.2], [0.2, h - 0.08], [0.2, h]], [M.MARBLE, M.GOLD, M.WOOD, M.GOLD, M.GOLD], 8, 1, [cx + q * 3.05, 0, z]);
    b.box([cx + q * 3.05, 3.9, -8.75], [0.06, 0.05, 1.6], M.GOLD);
  }
  // 층층 진열대. 벨벳을 깔고 금받침 위에 구슬을 올린다
  const rows = [[7, -7.72, 0.62], [7, -8.5, 1.16], [6, -9.3, 1.74]];
  let no = 0;
  for (const [n, z, y] of rows) {
    b.box([cx, y / 2 + 0.05, z], [2.6, y / 2 - 0.02, 0.38], M.WOOD, 0, 0.02), b.box([cx, y + 0.055, z], [2.62, 0.03, 0.4], M.VELVET), b.box([cx, y - 0.02, z + 0.395], [2.63, 0.05, 0.02], M.GOLD);
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * 0.74, at = [x, y + 0.08, z];
      b.lathe([[0.19, 0], [0.19, 0.03], [0.1, 0.06], [0.09, 0.1], [0.17, 0.17], [0.2, 0.17], [0.17, 0.14]], M.GOLD, 12, 1, at);
      SHOP.orbs.push([x, y + 0.08 + 0.4, z, 0.29, no++ % 20]);
    }
    for (let i = 0; i < 5; i++) b.star([cx + (i - 2) * 1.05, y / 2 + 0.05, z + 0.385], 0.13, 0.16, 0.03, M.GOLD, 0);
  }
  // 줄무늬 차양: 진열대를 가리지 않게 뒤로 물러나 있다
  const nu = 29, nv = 6, s0 = b.nv, w = 3.45, top = (u, v) => [cx + u * w, mix(5.0, 3.72, v) - 0.14 * Math.sin(v * Math.PI) + 0.02 * Math.cos(u * 40), mix(-10.75, -8.95, v)];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) b.vtx(top((i / (nu - 1)) * 2 - 1, j / (nv - 1)), (i / (nu - 1)) * 5.5, (j / (nv - 1)) * 0.86, M.AWNING, 9, 1, V.norm([0, 0.8, 0.6]));
  b.grid(s0, nu, nv, true);
  const s1 = b.nv, N = 45;
  for (let j = 0; j < 2; j++) for (let i = 0; i < N; i++) { const u = i / (N - 1), p = top(u * 2 - 1, 1); b.vtx([p[0], p[1] - (j ? 0.24 + 0.17 * Math.abs(Math.sin(u * Math.PI * 11)) : 0), p[2] + 0.02 + j * 0.03], u * 5.5, j ? 0.99 : 0.84, M.AWNING, 9, 1, [0, 0.15, 1]); }
  b.grid(s1, N, 2, true), b.box([cx, 3.75, -8.94], [w + 0.05, 0.045, 0.045], M.GOLD), b.box([cx, 5.02, -10.76], [w + 0.08, 0.06, 0.07], M.GOLD);
  for (const q of [-1, 1]) b.octa([cx + q * (w + 0.12), 3.75, -8.94], [0.1, 0.12, 0.1], M.GEM), b.octa([cx + q * (w + 0.16), 5.02, -10.76], [0.14, 0.24, 0.14], M.GOLD);
  // 간판: 금별 앞에 커다란 구슬
  b.star([cx, 4.75, -9.25], 1.25, 1.25, 0.16, M.GOLD, -0.62), b.add(turned((k) => { k.lathe([[0.66, -0.06], [0.74, -0.09], [0.82, -0.05], [0.82, 0.05], [0.74, 0.09], [0.66, 0.06]], M.GOLD, 32); for (let i = 0; i < 8; i++) k.octa([Math.sin((i * TAU) / 8) * 0.75, 0.08, Math.cos((i * TAU) / 8) * 0.75], [0.07, 0.05, 0.07], M.GEM); }, (p) => V.rx(p, Math.PI / 2 - 0.62)), [cx, 4.8, -9.16]);
  SHOP.orbs.push([cx, 4.86, -9.02, 0.62, s < 0 ? 9 : 4]);
  // 어귀의 등불, 처마 밑의 등불
  for (const q of [-1, 1]) lampPost(b, cx + q * 3.35, -6.2, 2.7, -q * 0.9), paperLamp(b, cx + q * 1.75, 3.05, -8.86, 0.8);
  // 저울, 책과 금화가 놓인 탁자
  { const x = X(-3.1), z = -7.9; b.box([x, 0.5, z], [0.34, 0.42, 0.62], M.WOOD, 0, 0.02), b.box([x, 0.95, z], [0.4, 0.04, 0.68], M.MARBLE, 0, 0.02), b.lathe([[0.17, 0.98], [0.17, 1.03], [0.04, 1.08], [0.03, 1.66], [0.07, 1.72], [0, 1.82]], M.GOLD, 10, 1, [x, 0, z]), b.box([x, 1.62, z], [0.02, 0.02, 0.44], M.GOLD); for (const q of [-1, 1]) { b.lathe([[0.03, 1.2], [0.16, 1.24], [0.18, 1.28]], M.GOLD, 12, 1, [x, 0, z + q * 0.42]); for (const e of [-1, 1]) crystal(b, [x + e * 0.14, 1.27, z + q * 0.42], [-e * 0.14, 0.34, 0], 0.37, 0.008, M.GOLD, 4, 0); } b.octa([x, 1.34, z + 0.42], [0.08, 0.1, 0.08], M.GEM), coins(b, x, 1.24, z - 0.42, 4, 0.08); }
  // 주머니와 금화, 상자와 통
  pouch(b, X(2.95), 0.1, -7.0, 1.15), coins(b, X(2.5), 0.1, -6.62, 16, 0.42), pouch(b, X(3.35), 0.1, -7.75, 0.8);
  for (const [x, y, z, k, yaw] of [[-4.45, -0.2, -8.0, 0.42, 0.2], [-4.3, -0.2, -9.0, 0.46, -0.15], [-4.4, 0.62, -8.45, 0.36, 0.5]]) crate(b, X(x), y, z, k, yaw * s);
  barrel(b, X(-4.25), -7.1, 1), barrel(b, X(4.2), -8.3, 1), crate(b, X(4.35), -0.2, -9.25, 0.42, 0.3);
  // 북 치듯 늘어진 깃발: 반달 단의 기둥 사이
  { const back = s * (Math.PI / 2), at = (e, y) => { const a = back + e; return [cx + Math.sin(a) * (HALL_R - 0.4), y, Math.cos(a) * (HALL_R - 0.4)]; }, full = s < 0 ? [-0.52, 0.18, 0.52] : [-0.52, -0.18, 0.52]; for (let i = 0; i < 2; i++) bunting(b, at(full[i], 4.1), at(full[i + 1], 4.1), 0.55, i === (s < 0 ? 0 : 1) ? 9 : 5); }
  // 남쪽: 낮은 수레와 궤짝, 꽃밭
  place(b, [X(-0.6), 0, 7.95], 0.12 * s, (k) => {
    k.box([0, 0.56, 0], [1.05, 0.06, 0.56], M.WOOD); for (const q of [-1, 1]) k.box([0, 0.72, q * 0.55], [1.08, 0.13, 0.035], M.WOOD), k.box([q * 1.05, 0.72, 0], [0.035, 0.13, 0.56], M.WOOD), k.box([0, 0.865, q * 0.55], [1.1, 0.02, 0.045], M.GOLD), k.add(turned((e) => { e.lathe([[0.36, -0.04], [0.42, -0.04], [0.42, 0.04], [0.36, 0.04], [0.36, -0.04]], M.WOOD, 18), e.lathe([[0, 0.06], [0.08, 0.06], [0.08, -0.06]], M.GOLD, 8); for (let i = 0; i < 4; i++) e.box([0, 0, 0], [0.38, 0.02, 0.025], M.WOOD, (i * TAU) / 8); }, (p) => V.rx(p, Math.PI / 2)), [0.35, 0.36, q * 0.7]);
    for (const q of [-1, 1]) k.box([-1.6, 0.5, q * 0.35], [0.6, 0.03, 0.03], M.WOOD);
  });
  for (let i = 0; i < 6; i++) SHOP.orbs.push([X(-0.6) + (i % 3 - 1) * 0.62, 0.86, 7.95 + (i < 3 ? -0.24 : 0.24), 0.25, (i * 3 + (s < 0 ? 1 : 2)) % 20]);
  place(b, [X(2.05), 0, 7.75], -0.25 * s, (k) => { k.box([0, 0.24, 0], [0.62, 0.28, 0.4], M.WOOD, 0, 0.02); for (const q of [-0.45, 0, 0.45]) k.box([q, 0.24, 0], [0.05, 0.3, 0.42], M.GOLD); k.add(turned((e) => { e.box([0, 0.12, 0.4], [0.62, 0.1, 0.4], M.WOOD, 0, 0.02); for (const q of [-0.45, 0.45]) e.box([q, 0.12, 0.4], [0.05, 0.12, 0.42], M.GOLD); }, (p) => V.rx(p, -1.15)), [0, 0.5, -0.38]); coins(k, 0, 0.46, 0, 26, 0.38); });
  stoneLamp(b, X(-2.9), 7.6, 0.85), flowerBed(b, X(3.3), 6.85, 0.55), flowerBed(b, X(-4.6), 6.25, 0.6);
  // 가게 뒤의 달꽃나무
  bloomTree(b, X(4.75), -10.6, 1.1), bloomTree(b, X(-5.0), -10.4, 1.05);
  SHOP.keeper.push([X(1.75), 0.11, -6.75, s < 0 ? 0 : 1]);
}

// ------------------------------------------------ 본대: 영웅의 회랑
const HALL = [-24, 37]; // 회랑이 선 각 (북쪽에서 집 쪽이 양수)
function heroHall(b, S) {
  const M = MAT, R = S.r, s = S.p ? 1 : -1, A = (d) => Math.PI + (-s * d * Math.PI) / 180, at = (d, r) => [S.x + Math.sin(A(d)) * r, 0, S.z + Math.cos(A(d)) * r], yawOf = (d) => A(d) + Math.PI; // d 는 북쪽에서 집 쪽으로 돈 각
  const [from, to] = HALL, lo = Math.min(A(from), A(to)), hi = Math.max(A(from), A(to));
  // 두 겹의 단과 기둥을 잇는 처마
  arcLathe(b, [[R + 4.5, -1.6], [R + 4.5, 0.06], [R + 4.4, 0.14], [R + 1.25, 0.14], [R + 1.15, 0.06], [R + 1.15, -0.5]], [M.STONE, M.GOLD, M.MARBLE, M.GOLD, M.STONE], lo - 0.03, hi + 0.03, [S.x, 0, S.z]);
  for (const a of [lo - 0.03, hi + 0.03]) b.box([S.x + Math.sin(a) * (R + 2.83), -0.7, S.z + Math.cos(a) * (R + 2.83)], [0.04, 0.8, 1.66], M.STONE, a);
  arcLathe(b, [[R + 4.0, 4.5], [R + 4.05, 4.62], [R + 4.05, 4.86], [R + 4.12, 4.94], [R + 3.05, 4.94], [R + 3.12, 4.86], [R + 3.12, 4.62], [R + 3.18, 4.5], [R + 4.0, 4.5]], [M.GOLD, M.MARBLE, M.GOLD, M.MOON, M.GOLD, M.MARBLE, M.GOLD, M.STONE], lo + 0.03, hi - 0.03, [S.x, 0, S.z]);
  for (let i = 0; i <= 5; i++) { const d = mix(from + 3, to - 3, i / 5), p = at(d, R + 3.58); column(b, p[0], p[2], 0.12, 4.52, 0.33), b.octa([p[0], 5.2, p[2]], [0.13, 0.3, 0.13], M.GEM), LAMPS.push([p[0], 5.2, p[2], 0.8]); }
  // 다섯 석상과 뒤에 걸린 진영의 깃발
  for (let i = 0; i < 5; i++) {
    const d = mix(from + 3, to - 3, (i + 0.5) / 5), p = at(d, R + 2.45), q = at(d, R + 3.75), face = Math.atan2(-Math.sin(A(d)), -Math.cos(A(d))), mid = i === 2;
    b.box([p[0], 0.32, p[2]], [0.86, 0.22, 0.86], M.MARBLE, yawOf(d), 0.05), b.box([p[0], 0.78, p[2]], [0.68, 0.28, 0.68], M.MOON, yawOf(d), 0.05), b.box([p[0], 1.08, p[2]], [0.76, 0.05, 0.76], M.MARBLE, yawOf(d), 0.045);
    place(b, p, yawOf(d), (k) => { k.star([0, 0.78, 0.69], 0.24, 0.24, 0.05, M.GOLD, 0); for (const e of [-1, 1]) k.octa([e * 0.46, 0.78, 0.69], [0.07, 0.12, 0.04], M.GEM); });
    place(b, q, yawOf(d), (k) => banner(k, 0, 4.36, 0, mid ? 0.95 : 0.72, mid ? 3.3 : 2.9));
    if (mid) place(b, at(d, R + 3.0), yawOf(d), (k) => { k.star([0, 5.35, 0.1], 0.85, 1.0, 0.2, M.GOLD, -0.4), k.octa([0, 5.38, 0.3], [0.2, 0.3, 0.16], M.GEM); });
    HEROES_AT.push({ x: p[0], y: 1.13, z: p[2], p: S.p, k: [3, 1, 0, 4, 2][i], yaw: face * 0.6 });
  }
}

// ------------------------------------------------ 대륙 둘레
/** 놓는 것마다: [있어야 할 땅의 너비, 차지하는 반너비, 광장 턱에서 떨어지는 거리] */
const DECOR_SIZE = { arch: [3, 2.1, 1.5], ruin: [3, 2.1, 1.5], pavilion: [4.4, 2.1, 2.45], tree: [2.9, 1.5, 2], obelisk: [1.9, 0.8, 1.15], crystal: [2.4, 1, 1.45], flag: [1.7, 0.7, 1], post: [1.6, 0.6, 0.85], lamp: [1.6, 0.6, 0.95], fallen: [2.6, 1.8, 1.5], bed: [2, 1, 1.15], bench: [1.6, 1.1, 0.95], basin: [2.8, 1.3, 1.6] };
/** 무엇을 어디에 놓을지 먼저 정한다 (land 가 그 자리를 비워 둔다). [무엇, x, z, 차지하는 반지름, 광장을 보는 각, 크기] */
let DECOR = [];
function planDecor() {
  let seed = 20417;
  const rnd = (a = 0, c = 1) => ((seed = (seed * 16807) % 2147483647), a + ((seed - 1) / 2147483646) * (c - a)), out = [];
  const TALL = ['arch', 'tree', 'obelisk', 'pavilion', 'tree', 'crystal', 'ruin', 'flag'], MID = ['tree', 'obelisk', 'post', 'crystal', 'flag'], LOW = ['lamp', 'fallen', 'bed', 'bench', 'basin'];
  ISLES.forEach((S, si) => {
    if (S.kind === 'spring') return;
    const gaps = gapsOf(S, si), R = S.r, next = [si * 3, si * 2, si];
    const hall = (a) => { const d = ((a - Math.PI) * (S.p ? -1 : 1) * 180) / Math.PI; return S.kind === 'home' && d > HALL[0] - 5 && d < HALL[1] + 5; }; // 회랑이 선 자리는 비운다
    const fits = (what, a) => { const [need, half] = DECOR_SIZE[what], m = a + half / R; return [0, -0.7, 0.7].every((q) => coast(si, m + (q * half) / R) - R > need - Math.abs(q) * 0.6 && !hall(m + (q * half) / R)) && away(gaps, m) * R > half + 0.35; };
    for (let a = 0.03; a < TAU; ) {
      const north = -Math.cos(a + 0.1), kind = north > 0.42 ? 0 : north > -0.2 ? 1 : 2, list = [TALL, MID, LOW][kind], j = list.findIndex((_, i) => fits(list[(next[kind] + i) % list.length], a));
      if (j < 0) { a += 0.35 / R; continue; }
      const what = list[(next[kind] + j) % list.length], [, half, off] = DECOR_SIZE[what], m = a + half / R, r = R + 0.4 + off;
      next[kind] += j + 1;
      out.push([what, S.x + Math.sin(m) * r, S.z + Math.cos(m) * r, half, m + Math.PI, rnd(0.92, 1.12)]);
      a += (2 * half + rnd(0.5, 1.7)) / R;
    }
  });
  return out;
}
const decorFree = (x, z, pad) => DECOR.every(([, a, c, r]) => Math.hypot(x - a, z - c) > r * 0.85 + pad);
function decorate(b) {
  meshSeed = 61031;
  for (const s of [-1, 1]) shop(b, s);
  for (const S of ISLES) if (S.kind === 'home') heroHall(b, S);
  for (const [what, x, z, , a, k] of DECOR) {
    const lean = Math.sin(a) * 0.45; // 앞면은 카메라 쪽으로 돌려 둔다
    switch (what) {
      case 'arch': archway(b, x, z, lean, 1.45, 2.7 * k, false); break;
      case 'ruin': archway(b, x, z, lean, 1.45, 2.5 * k, true); break;
      case 'pavilion': pavilion(b, x, z, k); break;
      case 'tree': bloomTree(b, x, z, 1.25 * k); break;
      case 'obelisk': obelisk(b, x, z, 2.7 * k); break;
      case 'crystal': bigCrystal(b, x, z, k); break;
      case 'flag': flagPole(b, x, z, 3.5 * k, lean); break;
      case 'post': lampPost(b, x, z, 2.4 * k, a); break;
      case 'lamp': stoneLamp(b, x, z, 0.95 * k); break;
      case 'fallen': fallenColumn(b, x, z, a); break;
      case 'bed': flowerBed(b, x, z, 0.72 * k); break;
      case 'bench': bench(b, x, z, a); break;
      case 'basin': basin(b, x, z, 0.95 * k); break;
    }
  }
}
/** 대륙 사이의 하늘을 떠도는 등불의 자리 */
for (let i = 0, q = 7919; i < 900 && FLOATS.length < 64; i++) {
  const r = () => (q = (q * 16807) % 2147483647) / 2147483647, x = (r() * 2 - 1) * ARENA.hw * 1.02, z = (r() * 2 - 1) * (ARENA.hd + 4), y = -1.6 + r() * 2.6;
  if (ISLES.every((s, j) => Math.hypot(x - s.x, z - s.z) > coast(j, Math.atan2(x - s.x, z - s.z)) + 1.3) && BRIDGES.every((b) => { const t = clamp((x - b.x0) * b.dx + (z - b.z0) * b.dz, 0, b.len); return Math.hypot(x - b.x0 - b.dx * t, z - b.z0 - b.dz * t) > BRIDGE_W + 1.6; }) && FLOATS.every((f) => Math.hypot(f[0] - x, f[2] - z) > 5)) FLOATS.push([x, y, z, 0.9 + r() * 0.6]);
}
/** 떠도는 등불 하나 */
function buildLamp() { const b = new Builder(); paperLamp(b, 0, 0, 0, 1, false); return b; }
/** 본대 뒤뜰의 큰 구슬: 금고리가 도는 받침대 (길을 막는 둥근 장애물) */
const ORB_Y = 1.78;
function buildOrrery() {
  const b = new Builder(), M = MAT;
  b.lathe([[0.95, -0.05], [0.95, 0.16], [0.86, 0.24], [0.7, 0.28], [0.66, 0.42], [0.5, 0.52], [0.34, 0.6], [0.3, 0.9], [0.46, 1.06], [0.5, 1.14], [0.36, 1.18]], [M.MARBLE, M.GOLD, M.STONE, M.MOON, M.GOLD, M.MOON, M.MOON, M.GOLD, M.GOLD, M.GOLD], 12);
  for (let i = 0; i < 6; i++) b.octa([Math.sin((i * TAU) / 6) * 0.72, 0.36, Math.cos((i * TAU) / 6) * 0.72], [0.07, 0.12, 0.07], M.GEM);
  for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + TAU / 8, c = Math.sin(a), d = Math.cos(a); crystal(b, [c * 0.36, 1.12, d * 0.36], [c * 0.5, 1, d * 0.5], 0.5, 0.055, M.GOLD, 5, i); }
  b.lathe([...Array(11)].map((_, i) => [0.46 * Math.sin((i * Math.PI) / 10), 1.78 - 0.46 * Math.cos((i * Math.PI) / 10)]), M.GEM, 20);
  return b;
}
/** 이 게임의 모든 모양 */
const MESHES = { piece: buildPiece, minion: buildMinion, sword: buildSword, dagger: () => buildSword(0.55, 0.07), lance: buildLance, shuriken: buildShuriken, staff: buildStaff, shield: buildShield, crystal: buildBarrier, column: buildColumn, reed: buildReed, tower: buildTower, core: buildCore, halo: buildHalo, portal: buildPortal, ruin: buildRuin, ...NECKS, chunk: buildChunk, frame: buildGlassFrame, sand: buildSand, glass: buildGlass, rib: buildRib, collar: buildCollar, lamp: buildLamp, orrery: buildOrrery, env: buildArena };
const buildAll = () => Object.fromEntries(Object.entries(MESHES).map(([k, f]) => [k, f().data()]));
