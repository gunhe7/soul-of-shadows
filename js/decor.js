// 맵의 꾸밈: 구슬 상점이 된 집, 영웅 석상이 늘어선 본대의 마당, 대륙 둘레의 나무와 등불과 옛 건물.
// 모두 걸어 다니는 광장의 바깥이라 길을 막지 않는다. 카메라가 남쪽에서 내려다보므로 높은 것은 북쪽에, 낮은 것은 남쪽에 놓아 유닛을 가리지 않는다.
'use strict';
/** 상점에 놓인 것 (구슬 그림과 주인은 view.js 가 그린다). orbs: [x, y, z, 반지름, 구슬 번호] */
const SHOP = { orbs: [], keeper: [] };
/** 본대의 석상: 다섯 유닛 { x, y, z, p, k, yaw } */
const HEROES_AT = [];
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
// ------------------------------------------------ 골짜기의 숲: 대륙과 대륙 사이, 맵의 둘레를 빈틈없이 채운다. 모두 땅에 뿌리를 박고 서 있다
/** 대륙 둘레의 거리를 미리 재어 둔다 */
const COAST_N = 360, COASTS = ISLES.map((_, i) => Array.from({ length: COAST_N }, (_, q) => coast(i, (q * TAU) / COAST_N)));
const coastAt = (i, a) => { const q = (((a / TAU) % 1) + 1) * COAST_N, k = Math.floor(q), t = q - k, C = COASTS[i]; return mix(C[k % COAST_N], C[(k + 1) % COAST_N], t); };
/** 가장 가까운 대륙의 해안까지 (안쪽은 음수), 가장 가까운 다리의 가장자리까지 */
const shoreOf = (x, z) => { let d = 1e9; for (let i = 0; i < ISLES.length; i++) { const s = ISLES[i], dx = x - s.x, dz = z - s.z; d = Math.min(d, Math.hypot(dx, dz) - coastAt(i, Math.atan2(dx, dz))); } return d; };
const spanOf = (x, z) => { let d = 1e9; for (const b of BRIDGES) { const px = x - b.x0, pz = z - b.z0, t = px * b.dx + pz * b.dz, o = Math.abs(px * b.dz - pz * b.dx) - BRIDGE_W - 1; d = Math.min(d, t < 0 ? Math.hypot(t, Math.max(0, o)) : t > b.len ? Math.hypot(t - b.len, Math.max(0, o)) : o); } return d; };
const walkable = (x, z) => ISLES.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + 0.3) || BRIDGES.some((b) => { const px = x - b.x0, pz = z - b.z0, t = px * b.dx + pz * b.dz; return t > 0 && t < b.len && Math.abs(px * b.dz - pz * b.dx) < BRIDGE_W + 0.2; });
/** 이 자리에 세울 수 있는 꼭대기의 높이: 비스듬히 내려다볼 때 뒤쪽(북쪽)의 길을 가리지 않을 만큼 */
function headroom(x, z) {
  let best = 7;
  for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) for (let d = 0.3; d < 5; d += 0.4) if (walkable(x + Math.sin(a) * d, z - Math.cos(a) * d)) { best = Math.min(best, 0.15 + d * 1.25); break; }
  return best;
}
/** headroom 과 같되 멀리까지 살핀다: 큰 바위산이 뒤쪽의 길을 가리지 않을 만큼 */
function skyroom(x, z) {
  let best = 14;
  for (let a = -1; a <= 1.01; a += 0.25) for (let d = 0.4; d < 15; d += 0.6) if (walkable(x + Math.sin(a) * d, z - Math.cos(a) * d)) { best = Math.min(best, d * 1.1 - 0.2); break; }
  return best;
}
/** 빛의 폭포가 떨어지는 곳 [대륙, 각, 해안까지의 거리] */
const FALLS_AT = ISLES.flatMap((S, si) => {
  const gaps = gapsOf(S, si);
  return ({ spring: [S.p ? 0.3 : -0.3], home: [S.p ? -0.62 : 0.62, S.p ? 0.7 : -0.7], tower: [S.x < 0 ? -0.42 : 0.42], wild: [S.z > 0 ? 0.5 : -0.95, S.z > 0 ? -0.62 : 0.95], moon: [0.46, -0.46] })[S.kind].map((a) => {
    let best = a;
    for (let d = 0; d < 1; d += 0.04) { const c = [a + d, a - d].find((x) => away(gaps, x) > 0.09); if (c !== undefined) { best = c; break; } }
    return [si, best, coast(si, best)];
  });
});
const POND_Y = -4.1, PONDS = FALLS_AT.map(([i, a, r]) => [ISLES[i].x + Math.sin(a) * (r + 1.5), ISLES[i].z + Math.cos(a) * (r + 1.5), 1.75]);
/** 골짜기 바닥의 높이. 둘레로 갈수록 솟아 맵을 감싸는 언덕이 된다 */
function valleyY(x, z, D = shoreOf(x, z)) {
  let h = -4.35 + 0.5 * Math.sin(x * 0.19 + 1.3 * Math.sin(z * 0.13)) + 0.4 * Math.sin(z * 0.23 + x * 0.07) + 0.16 * Math.sin(x * 0.61 + z * 0.47);
  h += smooth(8, 18, D) * (2.6 + 1.5 * Math.sin(x * 0.11 + 0.8) * Math.cos(z * 0.12)) + 0.5 * (1 - smooth(0, 2.5, Math.max(0, D)));
  for (const [px, pz, r] of PONDS) { const d = Math.hypot(x - px, z - pz); if (d < r + 1.6) h = mix(POND_Y - 0.28, h, smooth(r - 0.5, r + 1.6, d)); }
  return h - Math.max(0, D - 25) * 2.6;
}
function valley(b) {
  const M = MAT, st = 1.5, X = 111, Z0 = -66, Z1 = 57, nx = Math.ceil((2 * X) / st), nz = Math.ceil((Z1 - Z0) / st), Ds = [], Hs = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = -X + i * st, z = Z0 + j * st, D = shoreOf(x, z); Ds.push(D), Hs.push(valleyY(x, z, D)); }
  const at = (i, j) => j * (nx + 1) + i, H = (i, j) => Hs[at(clamp(i, 0, nx), clamp(j, 0, nz))], ids = new Map();
  const vert = (i, j) => { const k = at(i, j); if (!ids.has(k)) ids.set(k, b.vtx([-X + i * st, Hs[k], Z0 + j * st], i * 0.1, j * 0.1, M.TURF, 9, 0.85, V.norm([H(i - 1, j) - H(i + 1, j), 2 * st, H(i, j - 1) - H(i, j + 1)]))); return ids.get(k); };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], lo = Math.min(...q.map((k) => Ds[k])), hi = Math.max(...q.map((k) => Ds[k]));
    if (hi < -1.8 || lo > 28) continue;
    b.quad(vert(i, j), vert(i, j + 1), vert(i + 1, j + 1), vert(i + 1, j));
  }
  // 폭포가 고이는 못과 둘레의 돌
  PONDS.forEach(([x, z, r], n) => {
    const s = b.vtx([x, POND_Y, z], 0, 0, M.WATER, 9, 1, [0, 1, 0]), N = 22;
    for (let i = 0; i <= N; i++) { const a = (i * TAU) / N, k = r + 0.5; b.vtx([x + Math.sin(a) * k, POND_Y, z + Math.cos(a) * k], Math.sin(a), Math.cos(a), M.WATER, 9, 1, [0, 1, 0]); }
    for (let i = 0; i < N; i++) b.tri(s, s + 1 + i, s + 2 + i);
    for (let i = 0; i < 13; i++) { const a = (i * TAU) / 13 + mrnd(-0.15, 0.15), k = mrnd(0.24, 0.5); boulder(b, [x + Math.sin(a) * (r + 0.35), POND_Y + 0.05, z + Math.cos(a) * (r + 0.35)], k, n + i); }
  });
}

// ---- 숲에 심는 것의 모양
/** 모난 바위 */
function boulder(b, c, r, seed, tall = 0.8, U = 9, W = 6) {
  const P = [], C = MAT.CRAG, k = (i, j) => 1 + 0.2 * Math.sin(seed * 3.1 + i * 2.3 + j * 1.7) + 0.13 * Math.sin(seed * 1.3 + i * 4.1 - j * 2.9);
  for (let j = 0; j <= W; j++) for (let i = 0; i < U; i++) { const t = (j / W) * Math.PI * 0.86, a = ((i + (j & 1) * 0.5) * TAU) / U + seed, e = r * k(i, j), s = Math.sin(t) ** 0.72; P.push([c[0] + Math.sin(a) * s * e, c[1] + Math.cos(t) * r * tall * (j ? k(i, j) : 1), c[2] + Math.cos(a) * s * e]); }
  for (let j = 0; j < W; j++) for (let i = 0; i < U; i++) { const e = (i + 1) % U, o = j & 1, p = P[j * U + i], q = P[j * U + e], s = P[j * U + U + i], t = P[j * U + U + e], ao = mix(1, 0.55, j / W);
    if (o) { if (j) b.facet(p, t, q, C, 0, 1, 0.5, ao); b.facet(p, s, t, C, 0, 1, 0.5, ao); } else { if (j) b.facet(p, s, q, C, 0, 1, 0.5, ao); b.facet(q, s, t, C, 0, 1, 0.5, ao); } }
}
/** 바위산의 봉우리 하나: 켜켜이 쌓인 바위층이 위로 갈수록 좁아진다. 층마다 이끼 낀 턱이 있다 */
function spire(b, x, z, r, h, seed) {
  const U = 9, L = Math.max(2, Math.round(h / 1.15)), C = MAT.CRAG, rows = [], lean = [0.16 * Math.sin(seed * 2.7), 0.16 * Math.cos(seed * 1.9)];
  const side = Array.from({ length: U }, (_, i) => 1 + 0.17 * Math.sin(i * 2.4 + seed * 1.7) + 0.11 * Math.sin(i * 4.1 - seed)), turn = seed * 0.9;
  const row = (y, k, j) => rows.push(Array.from({ length: U }, (_, i) => { const a = ((i + 0.18 * Math.sin(seed * 3 + i * 1.9 + Math.floor(j) * 2.3)) * TAU) / U + turn, e = r * k * side[i] * (1 + 0.07 * Math.sin(i * 3.3 + Math.floor(j) * 1.9 + seed)); return [x + Math.sin(a) * e + lean[0] * Math.max(0, y), y + 0.13 * Math.sin(i * 1.7 + j * 2.1 + seed) * Math.min(1, j + 0.4), z + Math.cos(a) * e + lean[1] * Math.max(0, y)]; }));
  row(-1.6, 1.14, 0);
  for (let j = 0; j < L; j++) { const t = (j + 1) / L, k = 1 - 0.62 * t ** 1.25 + 0.05 * (j & 1), y = h * t ** 0.94; row(y - 0.16, k + 0.02, j + 0.3), row(y, k - 0.07, j + 0.6); if (j < L - 1) row(y + 0.05, k - 0.17 - 0.07 * (j & 1), j + 0.9); }
  rows.forEach((q, j) => { if (!j) return; const p = rows[j - 1], ao = mix(0.55, 1, Math.min(1, j / rows.length + 0.25)); for (let i = 0; i < U; i++) { const e = (i + 1) % U; (i + j) & 1 ? (b.facet(p[i], p[e], q[e], C, 0, 1, 0.5, ao), b.facet(p[i], q[e], q[i], C, 0, 1, 0.5, ao)) : (b.facet(p[i], p[e], q[i], C, 0, 1, 0.5, ao), b.facet(p[e], q[e], q[i], C, 0, 1, 0.5, ao)); } });
  const top = rows.at(-1), c = V.mul(top.reduce((a, p) => V.add(a, p), [0, 0, 0]), 1 / U), peak = [c[0] + 0.1 * r * Math.sin(seed), c[1] + r * 0.16, c[2] - 0.1 * r];
  for (let i = 0; i < U; i++) b.facet(top[i], top[(i + 1) % U], peak, C);
}
/** 바위산. 0 높이 솟은 봉우리, 1 넓은 산등성이, 2 낮은 바위턱. 밑동의 반지름은 4m 남짓 */
function buildCrag(no) {
  const b = new Builder();
  meshSeed = 83003 + no * 557;
  const P = [[[0, 0, 2.2, 7.6], [1.9, 0.9, 1.7, 5.2], [-1.9, 0.5, 1.8, 4.4], [0.5, 2.2, 1.5, 3.0], [-1.2, -1.7, 1.7, 5.8], [2.6, -1.1, 1.4, 3.3], [-2.9, 1.9, 1.1, 1.9], [2.3, 2.7, 1.0, 1.5]], [[-1.7, -0.3, 2.3, 4.6], [1.5, -0.6, 2.4, 5.4], [0, 1.5, 1.8, 3.1], [3.3, 0.9, 1.5, 2.6], [-3.4, 1.0, 1.5, 2.3], [1.9, 2.3, 1.2, 1.6], [-1.6, 2.6, 1.1, 1.3]], [[0, 0, 1.6, 2.1], [1.5, 0.5, 1.2, 1.35], [-1.4, 0.6, 1.3, 1.5], [0.4, 1.5, 0.9, 0.8]]][no];
  P.forEach(([x, z, r, h], i) => spire(b, x, z, r, h, no * 5 + i * 1.3 + 0.4));
  for (let i = 0; i < (no === 2 ? 4 : 8); i++) { const a = mrnd(0, TAU), q = (no === 2 ? 2.2 : 3.7) * mrnd(0.85, 1.15); boulder(b, [Math.sin(a) * q, 0.05, Math.cos(a) * q], mrnd(0.3, 0.75), i + no * 3, 0.8, 7, 5); }
  // 턱에 뿌리내린 덤불
  for (const [x, z, r, h] of P.slice(0, no === 2 ? 2 : 6)) { const a = mrnd(-0.9, 0.9), q = r * 0.62; leafBall(b, [x + Math.sin(a) * q, h * 0.62, z + Math.cos(a) * q], mrnd(0.34, 0.5), 20, { flat: 0.6, low: -0.1, len: 1.15, hue: mrnd(0.2, 0.7) }); }
  return b;
}
/** 잎의 빛깔(여덟 가지)과 카드의 가로 자리를 한 수에 담는다 (shaders.js 의 leafy 가 푼다) */
const leafU = (hue, side) => Math.floor(clamp(hue, 0, 0.999) * 8) + 0.5 + 0.45 * side;
/** 잎 한 덩이: 어두운 속을 잎 달린 가지들이 비늘처럼 겹쳐 덮는다 */
function leafBall(b, c, r, n, { flat = 0.82, low = -0.5, len = 0.98, wide = 0.44, hue = 0.5 } = {}) {
  const M = MAT.LEAF, U = 7, J = 4, s = b.nv;
  for (let j = 0; j <= J; j++) for (let i = 0; i <= U; i++) { const a = (i * TAU) / U, t = (j / J) * Math.PI, d = [Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)]; b.vtx(V.add(c, [d[0] * r * 0.82, d[1] * r * flat * 0.82, d[2] * r * 0.82]), leafU(hue, 0), -1, M, 9, 0.4, d); }
  b.grid(s, U + 1, J + 1);
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * (1 - low), a = i * 2.39996 + mrnd(-0.3, 0.3), q = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.sin(a) * q, y, Math.cos(a) * q], k = r * mrnd(0.84, 1.03);
    const p = V.add(c, [d[0] * k, d[1] * k * flat, d[2] * k]), t = V.norm([Math.sin(a) * (0.35 + 0.65 * y * y) + mrnd(-0.45, 0.45), -q * 0.8 - 0.04 + mrnd(-0.25, 0.25), Math.cos(a) * (0.35 + 0.65 * y * y) + mrnd(-0.45, 0.45)]), e = V.norm(V.cross(t, d)), l = r * len * mrnd(0.85, 1.2), w = l * wide;
    const N = V.norm([d[0], d[1] * 0.9 + 0.35, d[2]]), ao = mix(0.5, 1, clamp(y * 0.55 + 0.5)), h = hue + mrnd(-0.3, 0.3), v = b.nv;
    for (const [x, z] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) b.vtx(V.add(V.add(p, V.mul(t, l * (z - 0.42))), V.add(V.mul(e, w * x), V.mul(d, r * (z ? -0.05 : 0.02)))), leafU(h, x), z, M, 9, ao, V.norm(V.add(N, V.add(V.mul(e, 0.35 * x), V.mul(t, 0.3 * z)))));
    b.quad(v, v + 1, v + 2, v + 3);
  }
}
/** 굽은 가지나 줄기: 점들을 잇는 원통 */
function limb(b, pts, r0, r1, seg = 7, mat = MAT.BARK) {
  b.part();
  const is = b.ni, s = b.nv, n = pts.length;
  let x = [1, 0, 0];
  for (let j = 0; j < n; j++) {
    const d = V.norm(V.sub(pts[Math.min(n - 1, j + 1)], pts[Math.max(0, j - 1)])), z = V.norm(V.cross(x, d)), r = mix(r0, r1, (j / (n - 1)) ** 0.7);
    x = V.cross(d, z);
    for (let i = 0; i <= seg; i++) { const a = (i * TAU) / seg, k = r * (1 + 0.14 * Math.sin(i * 2.6 + j)); b.vtx(V.add(pts[j], V.add(V.mul(x, Math.cos(a) * k), V.mul(z, Math.sin(a) * k))), i / seg, j / (n - 1), mat, 9, mix(0.7, 1, j / (n - 1))); }
  }
  b.grid(s, seg + 1, n), b.smoothNormals(is, seg + 1);
}
/** 잎이 우거진 나무. 키는 3.3m 남짓 */
function buildOak(no) {
  const b = new Builder(), turn = no * 2.1, lean = [0.16 * Math.sin(turn), 0, 0.16 * Math.cos(turn)];
  meshSeed = 15013 + no * 977;
  const top = [lean[0] * 2, 1.75, lean[2] * 2];
  limb(b, [[0, -0.5, 0], [lean[0] * 0.3, 0.25, lean[2] * 0.3], [lean[0] * 1.3, 1, lean[2] * 1.3], top], 0.3, 0.15, 8);
  for (let i = 0; i < 5; i++) { const a = turn + (i * TAU) / 5 + mrnd(-0.2, 0.2); limb(b, [[Math.sin(a) * 0.1, 0.35, Math.cos(a) * 0.1], [Math.sin(a) * 0.32, 0.06, Math.cos(a) * 0.32], [Math.sin(a) * 0.62, -0.22, Math.cos(a) * 0.62]], 0.13, 0.05, 5); } // 뿌리
  const n = 5 + (no % 2);
  for (let i = 0; i < n; i++) {
    const a = turn + (i * TAU) / n + mrnd(-0.25, 0.25), R = mrnd(0.78, 1.0), y = mrnd(1.72, 2.2), c = [top[0] + Math.sin(a) * R, y, top[2] + Math.cos(a) * R];
    limb(b, [[top[0] * 0.8, 1.35, top[2] * 0.8], [top[0] + Math.sin(a) * R * 0.5, 1.62, top[2] + Math.cos(a) * R * 0.5], c], 0.1, 0.05, 5), leafBall(b, c, mrnd(0.6, 0.76), 50, { hue: mrnd(0.25, 0.7) });
  }
  leafBall(b, [top[0], 2.52, top[2]], 0.86, 68, { hue: 0.6, low: -0.3 }), leafBall(b, [top[0] + mrnd(-0.4, 0.4), 3.02, top[2] + mrnd(-0.4, 0.2)], 0.5, 34, { hue: 0.8, low: -0.2 });
  return b;
}
/** 층층이 처진 바늘잎나무. 키는 3.9m 남짓 */
function buildPine(no) {
  const b = new Builder(), M = MAT.LEAF, L = 8;
  meshSeed = 26501 + no * 733;
  limb(b, [[0, -0.5, 0], [0, 0.6, 0], [0.03, 2.2, 0], [0, 3.7, 0]], 0.2, 0.04, 7);
  for (let l = 0; l < L; l++) {
    const t = l / (L - 1), y = mix(0.75, 3.55, t), R = mix(1.18, 0.26, t ** 0.9), n = Math.round(mix(13, 6, t)), turn = l * 1.3 + no, s = b.nv;
    for (let i = 0; i <= 8; i++) { const a = (i * TAU) / 8; b.vtx([Math.sin(a) * R * 0.66, y - 0.3 * R, Math.cos(a) * R * 0.66], leafU(0.3, 0), -1, M, 9, 0.42, V.norm([Math.sin(a), 0.5, Math.cos(a)])), b.vtx([0, y + 0.42, 0], leafU(0.3, 0), -1, M, 9, 0.42, [0, 1, 0]); }
    for (let i = 0; i < 8; i++) b.tri(s + i * 2, s + i * 2 + 1, s + i * 2 + 2);
    for (let i = 0; i < n * 2; i++) { // 바늘잎이 돋은 가지. 두 겹으로 엇갈린다
      const under = i >= n, a = turn + ((i + (under ? 0.5 : 0)) * TAU) / n + mrnd(-0.12, 0.12), r = R * mrnd(0.9, 1.16) * (under ? 0.92 : 1), dir = [Math.sin(a), 0, Math.cos(a)], e = [dir[2], 0, -dir[0]], w = Math.max(0.16, r * 0.36), y0 = y - (under ? 0.12 : 0), h = mrnd(0.1, 0.9), ao = under ? 0.6 : 1, v = b.nv;
      for (const [q, up] of [[0.06, 0.2], [0.58, 0.05], [1.06, -0.3 * r]]) for (const x of [-1, 1]) b.vtx([dir[0] * r * q + e[0] * w * x, y0 + up - 0.06 * w, dir[2] * r * q + e[2] * w * x], leafU(h, x), 2 + clamp(q - 0.06), M, 9, ao * mix(0.65, 1, q), V.norm([dir[0] * 0.55 + e[0] * x * 0.4, 0.85, dir[2] * 0.55 + e[2] * x * 0.4]));
      b.grid(v, 2, 3);
    }
  }
  return b;
}
/** 덤불. no 가 1 이면 꽃이 피어 있다 */
function buildBush(no) {
  const b = new Builder();
  meshSeed = 30011 + no * 311;
  for (const [x, z, r, y] of [[0, 0, 0.5, 0.34], [0.46, 0.12, 0.36, 0.22], [-0.42, 0.2, 0.38, 0.24], [0.06, 0.44, 0.32, 0.18]]) {
    leafBall(b, [x, y, z], r, 30, { hue: mrnd(0.2, 0.8), low: -0.15, len: 1.1 });
    if (no) for (let i = 0; i < 6; i++) { const a = mrnd(0, TAU), t = mrnd(0.1, 1.1), d = [Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)]; b.octa(V.add([x, y, z], [d[0] * r * 1.08, d[1] * r * 0.95, d[2] * r * 1.08]), [0.05, 0.04, 0.05], MAT.CAP); }
  }
  return b;
}
/** 고사리와 풀포기 */
function buildFern() {
  const b = new Builder(), M = MAT.LEAF;
  meshSeed = 40231;
  for (let i = 0; i < 15; i++) {
    const fern = i < 9, a = i * 2.39996, len = fern ? mrnd(0.5, 0.72) : mrnd(0.3, 0.46), w = fern ? 0.15 : 0.022, d = [Math.sin(a), 0, Math.cos(a)], e = [d[2], 0, -d[0]], h = mrnd(0.2, 0.9), up = fern ? 0.42 : 0.5, s = b.nv, n = 4;
    for (let j = 0; j <= n; j++) { const t = j / n, r = len * t * (fern ? 1 : 0.4), y = up * Math.sin(t * (fern ? 2.5 : 1.5)) * (fern ? 1 : len * 1.9), k = fern ? w : w * (1 - t) + 0.003; for (const q of [-1, 0, 1]) b.vtx([d[0] * r + e[0] * k * q, y + (q ? -0.03 : 0.02), d[2] * r + e[2] * k * q], leafU(h, q), (fern ? 4 : 6) + t, M, 9, mix(0.5, 1, t), V.norm([d[0] * 0.3 + e[0] * q * 0.5, 1, d[2] * 0.3 + e[2] * q * 0.5])); }
    b.grid(s, 3, n + 1);
  }
  return b;
}
function buildRocks(no) {
  const b = new Builder();
  for (const [x, z, r, t] of [[[0, 0, 0.62, 0.9], [0.66, 0.24, 0.34, 0.8], [-0.52, 0.42, 0.27, 0.75]], [[0, 0, 0.5, 1.7], [0.46, 0.1, 0.42, 1.05], [-0.38, 0.28, 0.36, 0.8], [0.1, 0.5, 0.22, 0.8]], [[0, 0, 0.42, 0.62], [0.42, -0.1, 0.24, 0.7], [-0.3, 0.3, 0.18, 0.7]]][no]) boulder(b, [x, r * 0.28, z], r, no * 3 + x * 5 + z * 7, t, 10, 7);
  return b;
}
/** 버섯: 갓 밑이 은은하게 빛난다 */
function buildShrooms() {
  const b = new Builder();
  for (const [x, z, h, r] of [[0, 0, 0.46, 0.25], [0.3, 0.12, 0.28, 0.17], [-0.2, 0.24, 0.2, 0.13], [0.1, 0.34, 0.14, 0.09]])
    b.lathe([[0.055, -0.1], [0.04, h * 0.5], [0.045, h]].map(([q, y]) => [q * (0.5 + r * 2), y]), MAT.WALL, 7, 1, [x, 0, z]), b.lathe([[0.02, h - 0.02], [r * 0.8, h - 0.045], [r, h - 0.03], [r * 0.94, h + 0.05], [r * 0.6, h + r * 0.52], [0, h + r * 0.68]], MAT.CAP, 11, 1, [x, 0, z]);
  return b;
}
/** 통나무 오두막: 창에 불이 켜져 있다 */
function buildCottage(no) {
  const b = new Builder(), M = MAT, W = no ? 1.35 : 1.7, D = no ? 1.25 : 1.15, H = no ? 1.55 : 1.45, T = no ? 1.5 : 1.25, F = 0.32;
  meshSeed = 51001 + no * 419;
  b.box([0, F / 2 - 0.35, 0], [W + 0.12, F / 2 + 0.35, D + 0.12], M.MOON);
  b.box([0, F + H / 2, 0], [W, H / 2, D], M.WALL);
  for (const s of [-1, 1]) b.facet([s * W, F + H, -D], [s * W, F + H, D], [s * W, F + H + T, 0], M.WALL, 0, 1, 0.5, 0.9);
  // 나무 뼈대
  const beam = (p, h, yaw = 0) => b.box(p, h, M.WOOD, yaw, 0);
  for (const x of [-W, W]) for (const z of [-D, D]) beam([x, F + H / 2, z], [0.085, H / 2, 0.085]);
  for (const z of [-D, D]) beam([0, F + H - 0.05, z], [W + 0.06, 0.07, 0.07]), beam([0, F + 0.06, z], [W + 0.06, 0.07, 0.07]);
  for (const x of [-W, W]) beam([x, F + H - 0.05, 0], [0.07, 0.07, D + 0.06]), beam([x, F + 0.06, 0], [0.07, 0.07, D]), beam([x * 1.005, F + H + T * 0.42, 0], [0.05, T * 0.42, 0.05]);
  for (const x of no ? [-0.5, 0.62] : [-0.62, 0.3, 1.0]) beam([x, F + H / 2, D], [0.05, H / 2, 0.06]);
  // 창과 문. 창은 등불 빛이다
  const pane = (x, y, z, w, h, yaw) => place(b, [x, y, z], yaw, (k) => { k.box([0, 0, 0], [w, h, 0.03], M.LAMP), k.box([0, 0, 0.03], [w, 0.022, 0.02], M.WOOD), k.box([0, 0, 0.03], [0.022, h, 0.02], M.WOOD); for (const s of [-1, 1]) k.box([s * (w + 0.035), 0, 0.02], [0.045, h + 0.07, 0.05], M.WOOD), k.box([0, s * (h + 0.035), 0.02], [w + 0.07, 0.045, 0.05], M.WOOD); });
  pane(no ? 0.05 : -0.16, F + 0.85, D + 0.01, 0.24, 0.27, 0), pane(no ? 1.0 : 1.32, F + 0.85, D + 0.01, 0.19, 0.27, 0), pane(W + 0.01, F + 0.85, 0.2, 0.26, 0.28, Math.PI / 2), pane(-W - 0.01, F + 0.85, -0.1, 0.26, 0.28, -Math.PI / 2), pane(W + 0.01, F + H + T * 0.36, 0, 0.15, 0.17, Math.PI / 2), pane(-W - 0.01, F + H + T * 0.36, 0, 0.15, 0.17, -Math.PI / 2);
  { const x = no ? -0.92 : -1.12; b.box([x, F + 0.56, D + 0.03], [0.27, 0.56, 0.04], M.WOOD), b.box([x, F + 1.17, D + 0.05], [0.36, 0.05, 0.08], M.WOOD); for (const s of [-1, 1]) b.box([x + s * 0.31, F + 0.56, D + 0.05], [0.045, 0.58, 0.06], M.WOOD); b.octa([x + 0.17, F + 0.55, D + 0.09], [0.035, 0.035, 0.035], M.GOLD); b.box([x, 0.08, D + 0.35], [0.42, 0.12, 0.26], M.MOON); paperLamp(b, x + 0.56, F + 1.02, D + 0.22, 0.42, false); }
  // 지붕: 널을 층층이 겹쳐 인다
  for (const s of [-1, 1]) {
    const rows = 7, cols = no ? 9 : 11, E = [0, F + H + T + 0.1, 0], lo = [0, F + H - 0.34, s * (D + 0.42)], d = V.sub(lo, E), n = V.norm([0, Math.abs(d[2]), s * Math.abs(d[1])]);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const w = (2 * (W + 0.3)) / cols, off = r & 1 ? w * 0.5 : 0, x = -W - 0.3 + w * (c + 0.5) + off - w * 0.25, t0 = r / rows, t1 = (r + 1.35 + mrnd(-0.06, 0.06)) / rows, lift = 0.06 + mrnd(0, 0.02), h = mrnd(), q = (t, dx, up) => V.add(V.add(E, V.mul(d, Math.min(t, 1.06))), [x + dx, n[1] * up, n[2] * up]), k = w / 2 - 0.012;
      const v = b.vtx(q(t0, -k, 0.01), h, 0, M.ROOF, 9, 0.6, n); b.vtx(q(t0, k, 0.01), h, 0, M.ROOF, 9, 0.6, n), b.vtx(q(t1, k, lift), h, 1, M.ROOF, 9, 1, n), b.vtx(q(t1, -k, lift), h, 1, M.ROOF, 9, 1, n), b.quad(v, v + 1, v + 2, v + 3);
      const e = b.vtx(q(t1, -k, lift), h, 1, M.ROOF, 9, 0.5, V.norm(d)); b.vtx(q(t1, k, lift), h, 1, M.ROOF, 9, 0.5, V.norm(d)), b.vtx(q(t1, k, 0), h, 1, M.ROOF, 9, 0.3, V.norm(d)), b.vtx(q(t1, -k, 0), h, 1, M.ROOF, 9, 0.3, V.norm(d)), b.quad(e, e + 1, e + 2, e + 3);
    }
    for (const x of [-W - 0.3, W + 0.3]) limb(b, [V.add(E, [x, 0.03, 0]), V.add(lo, [x, 0.05, 0])], 0.07, 0.07, 4, M.WOOD); // 박공널
  }
  limb(b, [[-W - 0.38, F + H + T + 0.16, 0], [W + 0.38, F + H + T + 0.16, 0]], 0.08, 0.08, 6, M.WOOD);
  // 굴뚝, 장작더미, 창턱의 꽃
  b.box([W * 0.52, F + H + T * 0.72, -0.5], [0.24, 0.72, 0.24], M.MOON, 0, 0), b.box([W * 0.52, F + H + T * 0.72 + 0.74, -0.5], [0.31, 0.07, 0.31], M.ROCK);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) limb(b, [[W + 0.42, 0.08 + j * 0.16, -0.75 + i * 0.19 + j * 0.095], [W + 1.05, 0.08 + j * 0.16, -0.75 + i * 0.19 + j * 0.095]], 0.09, 0.09, 6);
  leafBall(b, [no ? 0.05 : -0.16, F + 0.5, D + 0.16], 0.14, 14, { flat: 0.6, low: 0, len: 1.3 }), leafBall(b, [-W - 0.25, 0.12, D + 0.1], 0.34, 24, { low: -0.1 }), leafBall(b, [W * 0.55, 0.1, D + 0.28], 0.28, 20, { low: -0.1 });
  return b;
}
/** 모닥불 자리: 돌을 두른 장작, 통나무 의자, 천막 */
function buildCamp() {
  const b = new Builder(), M = MAT;
  meshSeed = 61331;
  for (let i = 0; i < 9; i++) { const a = (i * TAU) / 9; boulder(b, [Math.sin(a) * 0.48, 0.04, Math.cos(a) * 0.48], 0.14, i, 0.8, 6, 4); }
  for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5 + 0.3; limb(b, [[Math.sin(a) * 0.38, 0.05, Math.cos(a) * 0.38], [Math.sin(a + 2.9) * 0.06, 0.42, Math.cos(a + 2.9) * 0.06]], 0.06, 0.045, 5); }
  b.lathe([[0.34, 0.05], [0, 0.1]], M.COAL, 10);
  limb(b, [[-1.35, 0.17, 0.55], [-0.75, 0.17, 1.3]], 0.19, 0.17, 8), limb(b, [[0.95, 0.17, 1.15], [1.45, 0.17, 0.35]], 0.18, 0.19, 8);
  // 천막
  const A = [-1.0, 0, -0.95], T = [-0.02, 1.75, -1.35], rows = 6, n = 6;
  for (const s of [-1, 1]) { const g = b.nv; b.part(); const is = b.ni; for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { const t = j / rows, u = i / n; b.vtx([s * mix(0.02, 1.15, t ** 1.12) + 0.05 * Math.sin(u * 7 + t * 3), 1.75 * (1 - t) - 0.05 * Math.sin(u * Math.PI) * (1 - t), -2.5 + u * 1.75 + 0.1 * t], u * 3, t * 0.8, M.AWNING, 9, mix(1, 0.7, t)); } b.grid(g, n + 1, rows + 1), b.smoothNormals(is); for (let i = g; i < b.nv; i++) if (b.v[i].n[1] < 0) b.v[i].n = V.mul(b.v[i].n, -1); }
  for (const z of [-0.72, -2.52]) for (const s of [-1, 1]) limb(b, [[s * -0.16, 1.98, z], [s * 1.2, -0.1, z]], 0.035, 0.045, 5, M.WOOD);
  b.box([0, 0.04, -1.5], [0.7, 0.05, 0.8], M.VELVET);
  return b;
}
/** 지붕을 인 우물 */
function buildWell() {
  const b = new Builder(), M = MAT;
  b.lathe([[0.72, -0.4], [0.74, 0.5], [0.8, 0.54], [0.8, 0.66], [0.56, 0.66], [0.54, 0.2]], [M.MOON, M.ROCK, M.MOON, M.MOON, M.MOON], 12), b.lathe([[0.56, 0.3], [0, 0.3]], M.WATER, 12);
  for (const s of [-1, 1]) b.box([s * 0.7, 1.05, 0], [0.06, 0.72, 0.07], M.WOOD), b.facet([s * 0.72, 1.7, -0.5], [s * 0.72, 1.7, 0.5], [s * 0.72, 2.2, 0], M.WOOD);
  for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const w = 1.9 / 6, x = -0.95 + w * (c + 0.5), q = (t, dx, up) => [x + dx, 2.3 - t * 0.68 + up, s * t * 0.68], n = V.norm([0, 1, s]), v = b.vtx(q(r / 4, -w * 0.47, 0), (r * 7 + c * 3) % 5 / 5, 0, M.ROOF, 9, 0.6, n); b.vtx(q(r / 4, w * 0.47, 0), 0.5, 0, M.ROOF, 9, 0.6, n), b.vtx(q((r + 1.3) / 4, w * 0.47, 0.05), 0.5, 1, M.ROOF, 9, 1, n), b.vtx(q((r + 1.3) / 4, -w * 0.47, 0.05), (r * 7 + c * 3) % 5 / 5, 1, M.ROOF, 9, 1, n), b.quad(v, v + 1, v + 2, v + 3); }
  limb(b, [[-0.95, 1.35, 0], [0.95, 1.35, 0]], 0.06, 0.06, 6, M.WOOD), b.box([0.12, 0.98, 0], [0.01, 0.34, 0.01], M.WOOD), b.lathe([[0.1, 0.5], [0.13, 0.72], [0.11, 0.72], [0.09, 0.53]], M.WOOD, 8, 1, [0.12, 0, 0]);
  paperLamp(b, -0.95, 1.06, 0, 0.5, false);
  return b;
}
/** 길가의 등불. no 0 은 무릎 높이의 나무 등, 1 은 등이 걸린 기둥 */
function buildLantern(no) {
  const b = new Builder(), M = MAT;
  if (no) {
    limb(b, [[0, -0.4, 0], [0.02, 0.9, 0], [0, 1.95, 0]], 0.075, 0.055, 7), limb(b, [[-0.16, 1.78, 0], [0.3, 1.86, 0], [0.56, 1.8, 0]], 0.045, 0.035, 6), limb(b, [[0, 1.42, 0], [0.26, 1.8, 0]], 0.03, 0.03, 5);
    b.lathe([[0.1, 1.95], [0.13, 2.0], [0, 2.14]], M.GOLD, 6), boulder(b, [0.1, -0.02, 0.08], 0.2, 3, 0.7, 7, 5), boulder(b, [-0.14, -0.04, -0.02], 0.15, 5, 0.7, 7, 5), paperLamp(b, 0.48, 1.36, 0, 0.82, false);
  } else {
    b.box([0, 0.1, 0], [0.1, 0.34, 0.1], M.BARK, 0.2), b.box([0, 0.46, 0], [0.19, 0.035, 0.19], M.WOOD, 0.2, 0.01), b.box([0, 0.66, 0], [0.12, 0.17, 0.12], M.LAMP, 0.2);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = Math.cos(0.2), q = Math.sin(0.2); b.box([(x * c + z * q) * 0.14, 0.66, (-x * q + z * c) * 0.14], [0.022, 0.18, 0.022], M.WOOD, 0.2); }
    b.lathe([[0.3, 0.83], [0.31, 0.87], [0.06, 1.04], [0.07, 1.08], [0, 1.14]], [M.WOOD, M.WOOD, M.GOLD, M.GOLD], 4), boulder(b, [0.17, -0.03, 0.1], 0.15, 2, 0.7, 7, 5);
  }
  return b;
}
/** 나무 울타리 한 칸 (2m) */
function buildFence() {
  const b = new Builder();
  for (const x of [-1, 0]) limb(b, [[x, -0.5, 0], [x + 0.02, 0.82, 0.02]], 0.075, 0.06, 6);
  for (const y of [0.32, 0.64]) limb(b, [[-1.08, y + 0.03, 0.06], [0, y - 0.03, 0.07], [1.02, y + 0.02, 0.06]], 0.045, 0.04, 5);
  return b;
}
/** 이끼 낀 옛 기둥과 무너진 담 */
function buildRelic(no) {
  const b = new Builder(), M = MAT;
  meshSeed = 71711 + no * 97;
  if (no) { // 담
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6 - (r > 1 ? r : 0); c++) b.box([-1.5 + c * 0.56 + (r & 1) * 0.28 + mrnd(-0.02, 0.02), 0.14 + r * 0.34, mrnd(-0.03, 0.03)], [0.265, 0.155, 0.24], (r + c) % 4 ? M.MOON : M.STONE, mrnd(-0.03, 0.03));
    for (let i = 0; i < 7; i++) { const s = mrnd(0.1, 0.22); b.box([mrnd(-1.2, 1.9), s * 0.6, mrnd(0.35, 0.85)], [s, s * 0.7, s * 0.85], M.MOON, mrnd(0, 3)); }
    leafBall(b, [-1.25, 1.3, 0.1], 0.4, 26, { flat: 0.55, low: -0.1 }), leafBall(b, [0.35, 0.95, 0.16], 0.3, 20, { flat: 0.6, low: -0.1 });
  } else {
    b.box([0, 0, 0], [0.52, 0.2, 0.52], M.MOON, 0, 0.04), flute(b, 0, 0, 0.2, 1.9, 0.34, 0.3, 10, true), b.lathe([[0.36, 0.2], [0.42, 0.28], [0.35, 0.4]], M.GOLD, 16);
    leafBall(b, [0.3, 0.35, 0.3], 0.3, 22, { low: -0.1 }), leafBall(b, [-0.12, 1.85, 0.12], 0.28, 20, { flat: 0.6, low: -0.2 });
    for (let i = 0; i < 4; i++) { const s = mrnd(0.12, 0.26); b.box([mrnd(-0.9, 0.9), s * 0.5, mrnd(0.5, 0.9)], [s, s * 0.7, s * 0.85], M.MOON, mrnd(0, 3)); }
  }
  return b;
}
const WOOD_MESH = { woodOak0: () => buildOak(0), woodOak1: () => buildOak(1), woodOak2: () => buildOak(2), woodPine0: () => buildPine(0), woodPine1: () => buildPine(1), woodBush0: () => buildBush(0), woodBush1: () => buildBush(1), woodCrag0: () => buildCrag(0), woodCrag1: () => buildCrag(1), woodCrag2: () => buildCrag(2), woodFern: buildFern, woodRock0: () => buildRocks(0), woodRock1: () => buildRocks(1), woodRock2: () => buildRocks(2), woodShroom: buildShrooms, woodHouse0: () => buildCottage(0), woodHouse1: () => buildCottage(1), woodCamp: buildCamp, woodWell: buildWell, woodLamp0: () => buildLantern(0), woodLamp1: () => buildLantern(1), woodFence: buildFence, woodColumn: () => buildRelic(0), woodWall: () => buildRelic(1) };
const WOOD_KIT = Object.keys(WOOD_MESH);
/** 저마다를 감싸는 공 [가운데의 높이, 반지름]. 화면 밖의 것을 그리지 않는 데 쓴다 (view.js) */
const WOOD_BALL = WOOD_KIT.map((k) => (/Oak|Pine/.test(k) ? [1.9, 2.7] : /House/.test(k) ? [1.7, 3.5] : /Crag[01]/.test(k) ? [3, 6.4] : /Crag2/.test(k) ? [0.8, 3.2] : /Camp/.test(k) ? [0.9, 3.3] : /Well|Column|Lamp/.test(k) ? [1, 1.8] : /Wall/.test(k) ? [0.6, 2.3] : [0.3, 1.3]));
const LEAVES = { teal: [0.042, 0.128, 0.118], green: [0.060, 0.128, 0.070], blue: [0.050, 0.088, 0.160], violet: [0.092, 0.068, 0.165], rose: [0.215, 0.085, 0.160], amber: [0.250, 0.115, 0.045] };
/** 따뜻한 빛이 번지는 자리 [x, y, z, 닿는 거리]. 들과 숲의 빛깔에 미리 구워 둔다 */
let WOOD_LAMPS = 0; // LAMPS 에서 숲의 등불이 차지한 앞자리의 수
const WARMTH = [], warmAt = (x, y, z) => WARMTH.reduce((a, [X, Y, Z, r]) => { const d = Math.hypot(X - x, (Y - y) * 0.8, Z - z) / r; return d < 1 ? a + (1 - d * d) ** 2 : a; }, 0);
/** 숲에 놓인 것 [WOOD_KIT 의 번호, x, y, z, 크기, 돌린 각, 빛깔, 씨앗] */
const WOODS = [];
function plantWoods() {
  WOODS.length = 0, WARMTH.length = 0, FLAMES.length = FLAMES_OWN;
  let seed = 77003;
  const rnd = (a = 0, c = 1) => ((seed = (seed * 16807) % 2147483647), a + ((seed - 1) / 2147483646) * (c - a)), pick = (l) => l[Math.floor(rnd() * l.length)];
  const cells = new Map(), cell = (x, z) => Math.floor(x / 4) * 1000 + Math.floor(z / 4), taken = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, c, q] of cells.get(cell(x + i * 4, z + j * 4)) ?? []) if (Math.hypot(a - x, c - z) < q + r) return true; return false; };
  const keep = (x, z, r) => { const k = cell(x, z); cells.has(k) || cells.set(k, []), cells.get(k).push([x, z, r]); };
  const put = (name, x, y, z, s, yaw, c = [1, 1, 1]) => WOODS.push([WOOD_KIT.indexOf(name), x, y, z, s, yaw, c, rnd()].map((v) => (Array.isArray(v) ? v.map((q) => +q.toFixed(4)) : +v.toFixed(3))));
  const tint = (x, z) => { const n = Math.sin(x * 0.09 + 1.2 * Math.sin(z * 0.11)) + 0.7 * Math.sin(z * 0.17 - x * 0.05), q = n + rnd(-0.75, 0.75), a = q > 1.35 ? LEAVES.violet : q > 0.75 ? LEAVES.blue : q > -0.55 ? LEAVES.teal : LEAVES.green, k = rnd(0.82, 1.2); return (rnd() < 0.035 ? LEAVES.rose : rnd() < 0.03 ? LEAVES.amber : a).map((v) => v * k); };
  for (const [x, z, r] of PONDS) keep(x, z, r + 0.6);
  // 1. 오두막 마을과 모닥불. 어느 편에서나 똑같이 보이게 좌우로 마주 놓는다
  const roof = () => pick([[0.095, 0.100, 0.170], [0.150, 0.085, 0.080], [0.190, 0.120, 0.070]]);
  const fits = (x, z, r, h) => shoreOf(x, z) > r && spanOf(x, z) > r - 0.4 && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r * 0.7]].every(([a, c]) => headroom(x + a, z + c) > valleyY(x, z) + h);
  const spots = [];
  for (let n = 0; n < 5000 && spots.length < 15; n++) {
    const x = rnd(-100, -4), z = rnd(-54, 47), r = 2.2;
    if (![x, -x].every((q) => shoreOf(q, z) < 11 && fits(q, z, r, 3.5)) || spots.some(([a, c]) => Math.hypot(a - x, c - z) < 13)) continue;
    spots.push([x, z]);
  }
  for (const [i, [x0, z]] of spots.entries()) for (const s of [1, -1]) {
    const x = x0 * s, yaw = rnd(-0.45, 0.45), y = valleyY(x, z);
    if (i % 5 === 4) { put('woodWell', x, y - 0.05, z, 1.1, yaw, roof()), keep(x, z, 1.3); continue; }
    put(i & 1 ? 'woodHouse1' : 'woodHouse0', x, y - 0.08, z, rnd(1.0, 1.15), yaw, roof()), keep(x, z, 2.5), keep(x + Math.sin(yaw) * 3, z + Math.cos(yaw) * 3, 1.7), keep(x + Math.sin(yaw) * 5, z + Math.cos(yaw) * 5, 1.2), LAMPS.push([x + Math.sin(yaw) * 1.5, y + 1.1, z + Math.cos(yaw) * 1.5, 2.3, 1]), WARMTH.push([x + Math.sin(yaw) * 1.8, y + 0.6, z + Math.cos(yaw) * 1.8, 5.2]);
    for (let k = 0; k < 2; k++) { const q = (k ? 1 : -1) * 3.1, fx = x + Math.cos(yaw) * q + Math.sin(yaw) * 1.1, fz = z - Math.sin(yaw) * q + Math.cos(yaw) * 1.1; if (shoreOf(fx, fz) > 1.2 && spanOf(fx, fz) > 0.6 && !taken(fx, fz, 0.3)) put('woodFence', fx, valleyY(fx, fz), fz, 1, yaw + rnd(-0.15, 0.15)), keep(fx, fz, 0.9); }
  }
  for (let n = 0, got = []; n < 4000 && got.length < 6; n++) {
    const x = rnd(-98, -3), z = rnd(-52, 46), r = 2.1;
    if (![x, -x].every((q) => shoreOf(q, z) < 9 && fits(q, z, r, 2) && !taken(q, z, r)) || got.some(([a, c]) => Math.hypot(a - x, c - z) < 18)) continue;
    got.push([x, z]);
    for (const s of [1, -1]) { const y = valleyY(x * s, z); put('woodCamp', x * s, y, z, 1, rnd(-0.5, 0.5)), keep(x * s, z, 2.3), FLAMES.push({ x: x * s, y: y + 0.12, z, s: 0.62, k: 4, r: 7, p: -2 }), WARMTH.push([x * s, y + 0.4, z, 5]); }
  }
  // 꽃나무: 대륙의 둘레와 가게 뒤
  for (const [what, x, z, , , k] of DECOR) if (what === 'tree') put(pick(['woodOak0', 'woodOak1', 'woodOak2']), x, -0.18, z, 1.02 * k, rnd(0, TAU), rnd() < 0.7 ? LEAVES.rose : LEAVES.violet), keep(x, z, 1.1);
  for (const q of [-1, 1]) for (const [x, z] of [[4.75, -10.6], [-5, -10.4]]) put('woodOak1', q * (SPRING_X - x), -0.18, z, 1, rnd(0, TAU), LEAVES.rose), keep(q * (SPRING_X - x), z, 1.1);
  // 바위산: 맵의 둘레를 빙 두른다. 바깥으로 갈수록 크고 높다. 안쪽 골짜기에는 낮은 바위턱만
  const crag = (x, z, want) => {
    const D = shoreOf(x, z), y = valleyY(x, z, D);
    for (let s = want; s > 0.42; s *= 0.86) {
      const no = s < 0.62 ? 2 : rnd() < 0.5 ? 0 : 1, k = no === 2 ? s * 1.6 : s, foot = [4, 4.4, 2.5][no] * k, tall = [7.9, 5.8, 2.4][no] * k;
      if (D < foot * 0.8 + 0.3 || spanOf(x, z) < foot * 0.75 + 0.3 || taken(x, z, foot * 0.62)) continue;
      if (![[0, 0, 1], [0, -0.45, 0.85], [0.5, 0, 0.7], [-0.5, 0, 0.7], [0, 0.7, 0.45]].every(([a, c, h]) => skyroom(x + a * foot, z + c * foot) > y + tall * h)) continue;
      put('woodCrag' + no, x, y - 0.25, z, k, rnd(-0.7, 0.7), tint(x, z)); // 낮은 바위턱이 남쪽을 보게
      for (const [a, c] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) keep(x + a * foot, z + c * foot, foot * 0.33);
      return;
    }
  };
  for (let j = 0; j < 24; j++) for (let i = 0; i < 38; i++) { const x = -110 + (i + (j & 1) * 0.5) * 5.9 + rnd(-1.3, 1.3), z = -66 + j * 5.3 + rnd(-1.2, 1.2), D = shoreOf(x, z); if (D > 5 && D < 24) crag(x, z, mix(0.8, 1.75, smooth(5, 13, D)) * rnd(0.85, 1.15)); else if (D > 2 && D <= 5 && rnd() < 0.3) crag(x, z, 0.6); }
  // 등불: 대륙의 둘레를 따라 띄엄띄엄, 골짜기의 다리 곁에도. 좌우로 마주 선다
  const lamp = (x, y, z, tall, yaw) => { const s = tall ? 1 : 1.1, X = tall ? x + Math.cos(yaw) * 0.48 : x, Z = tall ? z - Math.sin(yaw) * 0.48 : z, Y = y + (tall ? 1.34 : 0.7); put(tall ? 'woodLamp1' : 'woodLamp0', x, y, z, s, yaw), keep(x, z, tall ? 0.7 : 0.45), LAMPS.push([X, Y, Z, tall ? 1.0 : 0.8, 1]), WARMTH.push([X, y + 0.3, Z, tall ? 4.2 : 3.4]); };
  ISLES.forEach((S, si) => {
    if (S.x > 0.5) return; // 왼쪽 절반만 정하고 오른쪽은 비춘다
    const gaps = gapsOf(S, si), n = Math.round(S.r * 18), got = [];
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), w = coastAt(si, a) - S.r, r = S.r + clamp(w * rnd(0.3, 0.75), 0.75, 2.2), x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r, d = ((a - Math.PI) * (S.p ? -1 : 1) * 180) / Math.PI, top = Math.min(headroom(x, z), headroom(-x, z));
      if ((Math.abs(S.x) < 0.5 && x > -0.6) || w < 1.05 || away(gaps, a) * S.r < 0.9 || (S.kind === 'home' && d > HALL[0] - 8 && d < HALL[1] + 8) || (S.kind === 'spring' && (Math.abs(Math.cos(a)) > 0.34 || w > 2.9)) || top < 1 || (si === 4 && Math.cos(a) < -0.5 && Math.abs(x) < 14)) continue;
      if (![x, -x].every((q) => decorFree(q, z, 0.25) && !taken(q, z, 0.4))) continue;
      if (got.some(([p, q]) => Math.hypot(p - x, q - z) < 4.2)) continue;
      got.push([x, z]);
      const tall = top > 2.3, yaw = tall ? rnd(-0.6, 0.6) : 0;
      for (const q of [1, -1]) lamp(x * q, -0.14, z, tall, tall ? (q > 0 ? yaw : Math.PI - yaw) : rnd(0, 1.5));
    }
  });
  for (const b of BRIDGES) for (const s of [-1, 1]) { const o = s * (BRIDGE_W + 2.3), x = (b.x0 + b.x1) / 2 + b.dz * o, z = (b.z0 + b.z1) / 2 - b.dx * o; if (shoreOf(x, z) < 1 || spanOf(x, z) < 0.9 || taken(x, z, 0.5)) continue; lamp(x, valleyY(x, z) - 0.05, z, true, rnd(0, TAU)); }
  // 2. 옛 담과 기둥
  for (let n = 0; n < 130; n++) { const x = rnd(-102, 102), z = rnd(-57, 50), D = shoreOf(x, z); if (D < 1.6 || D > 13 || spanOf(x, z) < 1.2 || taken(x, z, 1.2)) continue; const wall = rnd() < 0.5, y = valleyY(x, z); if (headroom(x, z) < y + 2.4) continue; put(wall ? 'woodWall' : 'woodColumn', x, y - 0.1, z, rnd(1, 1.5), rnd(-0.6, 0.6), tint(x, z)), keep(x, z, wall ? 1.7 : 0.9); }
  // 3. 큰 나무
  const st = 2.55;
  for (let j = 0; j * st < 122; j++) for (let i = 0; i * st < 218; i++) {
    const x = -109 + (i + (j & 1) * 0.5) * st + rnd(-0.8, 0.8), z = -65 + j * st + rnd(-0.8, 0.8), D = shoreOf(x, z), B = spanOf(x, z);
    if (D < 0.9 || D > 25 || B < 0.9) continue;
    const y = valleyY(x, z, D), top = Math.min(headroom(x, z), B < 1.6 ? -0.5 : 9), pine = Math.sin(x * 0.13 + z * 0.08) + Math.sin(z * 0.19) + rnd(-0.9, 0.9) > 0.5, tall = pine ? 3.9 : 3.5, s = Math.min(rnd(1.05, 1.75), (top - y) / tall);
    if (s < 0.72 || taken(x, z, 0.75 * s)) continue;
    put(pine ? pick(['woodPine0', 'woodPine1']) : pick(['woodOak0', 'woodOak1', 'woodOak2']), x, y - 0.05, z, s, rnd(0, TAU), tint(x, z)), keep(x, z, 0.85 * s);
  }
  // 4. 나무 밑의 덤불과 바위와 버섯
  for (let n = 0; n < 5200; n++) {
    const x = rnd(-108, 108), z = rnd(-62, 53), D = shoreOf(x, z), B = spanOf(x, z);
    if (D < 0.35 || D > 20 || B < 0.3) continue;
    const q = rnd(), [name, r] = q < 0.34 ? ['woodBush0', 0.6] : q < 0.46 ? ['woodBush1', 0.6] : q < 0.67 ? ['woodFern', 0.4] : q < 0.79 ? ['woodRock0', 0.7] : q < 0.88 ? ['woodRock1', 0.7] : q < 0.96 ? ['woodRock2', 0.5] : ['woodShroom', 0.3], s = rnd(0.85, 1.5) * (name === 'woodShroom' ? 0.72 : 1);
    if (taken(x, z, r * s * 0.8)) continue;
    put(name, x, valleyY(x, z, D) - 0.05, z, s, rnd(0, TAU), name === 'woodShroom' ? pick([[0.62, 0.26, 0.12], [0.20, 0.38, 0.52], [0.42, 0.20, 0.50]]) : name === 'woodBush1' ? pick([LEAVES.teal, LEAVES.green]) : tint(x, z)), keep(x, z, r * s * 0.7);
  }
  // 5. 대륙의 둘레: 광장의 턱과 해안 사이. 남쪽은 낮게, 북쪽은 높게
  ISLES.forEach((S, si) => {
    const gaps = gapsOf(S, si);
    for (let n = 0, want = S.r * 26; n < want; n++) {
      const a = rnd(0, TAU), w = coastAt(si, a) - S.r, r = S.r + mix(0.72, w - 0.1, Math.sqrt(rnd())), x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r, d = ((a - Math.PI) * (S.p ? -1 : 1) * 180) / Math.PI;
      if (w < 1 || away(gaps, a) * S.r < 0.7 || (S.kind === 'home' && d > HALL[0] - 5 && d < HALL[1] + 5) || (S.kind === 'spring' && (Math.abs(Math.cos(a)) > 0.34 || w > 2.9)) || (si === 4 && Math.cos(a) < -0.5 && Math.abs(x) < 14)) continue;
      const top = headroom(x, z), edge = r - S.r, room = Math.min(edge, w - edge), q = rnd();
      let name, R, s;
      if (top > 3.4 && room > 0.95 && q < 0.55) (name = q < 0.24 ? pick(['woodPine0', 'woodPine1']) : pick(['woodOak0', 'woodOak1', 'woodOak2'])), (s = Math.min(rnd(0.72, 1.05), top / 3.9)), (R = 1.15 * s);
      else (name = q < 0.34 ? 'woodBush0' : q < 0.5 ? 'woodBush1' : q < 0.72 ? 'woodFern' : q < 0.84 ? 'woodRock2' : q < 0.92 ? 'woodRock0' : 'woodShroom'), (s = Math.min(rnd(0.6, 1.05), top / 0.95)), (R = (name === 'woodFern' || name === 'woodShroom' ? 0.32 : 0.55) * s);
      if (s < 0.4 || edge < R * 0.72 || !decorFree(x, z, R * 0.55) || taken(x, z, R)) continue;
      put(name, x, -0.14 - 0.2 * (edge / w) ** 4, z, s, rnd(0, TAU), name === 'woodShroom' ? pick([[0.62, 0.26, 0.12], [0.20, 0.38, 0.52], [0.42, 0.20, 0.50]]) : tint(x, z)), keep(x, z, R * 0.9);
    }
  });
  // 6. 다리 곁의 들
  for (const b of BRIDGES) for (const s of [-1, 1]) for (let t = 1.6; t < b.len - 1.6; t += rnd(0.7, 1.5)) {
    const o = s * (BRIDGE_W + rnd(0.42, 0.75)), x = b.x0 + b.dx * t + b.dz * o, z = b.z0 + b.dz * t - b.dx * o;
    if (ISLES.some((S) => Math.hypot(x - S.x, z - S.z) < S.r + 1.2)) continue;
    const q = rnd(), name = q < 0.4 ? 'woodFern' : q < 0.7 ? 'woodBush0' : q < 0.88 ? 'woodRock2' : 'woodShroom';
    put(name, x, -0.2, z, rnd(0.45, 0.7), rnd(0, TAU), name === 'woodShroom' ? [0.62, 0.26, 0.12] : tint(x, z));
  }
  WOOD_LAMPS = LAMPS.length;
  for (const w of WOODS) if (!/House|Lamp|Crag/.test(WOOD_KIT[w[0]])) { const k = Math.min(1.1, warmAt(w[1], w[2] + 0.5 * w[4], w[3])); w[6] = w[6].map((v, i) => +(v * (1 + k * [1.9, 1.0, 0.35][i]) + k * [0.035, 0.014, 0.002][i]).toFixed(4)); }
}
/** 이 게임의 모든 모양 */
const MESHES = { piece: buildPiece, minion: () => buildPiece(0.6), sword: buildSword, dagger: () => buildSword(0.55, 0.07), lance: buildLance, shuriken: buildShuriken, staff: buildStaff, shield: buildShield, crystal: buildBarrier, column: buildColumn, reed: buildReed, tower: buildTower, core: buildCore, halo: buildHalo, portal: buildPortal, ruin: buildRuin, ...NECKS, chunk: buildChunk, frame: buildGlassFrame, sand: buildSand, glass: buildGlass, rib: buildRib, collar: buildCollar, orrery: buildOrrery, ...WOOD_MESH, env: buildArena };
const buildAll = () => Object.fromEntries(Object.entries(MESHES).map(([k, f]) => [k, f().data()]));
