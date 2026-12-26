// 맵의 구조물: 구름 바다 위에 떠 있는 대륙들. 가운데의 광장은 판과 같은 보라 대리석과 금테로 쌓고, 둘레는 이끼 낀 들과 절벽이다.
// 부딪히는 것의 자리는 map.js 에 있고, 여기서는 그 자리에 맞춰 모양만 만든다.
'use strict';
/** 대륙마다 다리가 닿는 곳: i 대륙, g 다리 쌍의 번호, (dx, dz) 가운데에서 본 방향 */
const GATES = BRIDGES.flatMap((b) => [{ i: b.a, g: b.g, dx: b.dx, dz: b.dz }, { i: b.b, g: b.g, dx: -b.dx, dz: -b.dz }]);
/** 길이가 같은 다리끼리 같은 모양을 쓴다. NECK_OF[다리 번호] = 모양 이름 */
const NECK_LEN = [...new Set(BRIDGES.map((b) => b.len.toFixed(2)))], NECK_OF = BRIDGES.map((b) => 'neck' + NECK_LEN.indexOf(b.len.toFixed(2)));
const NECKS = Object.fromEntries(NECK_LEN.map((l, i) => ['neck' + i, () => buildNeck(+l, i)]));
/** 차원문: 북쪽 섬 뒤의 단 위에 서 있다 */
const NORTH = ISLES[4].z - ISLES[4].r + 14.6;
const GATE_AT = [0, 4.0, -18.7 + NORTH], GATE_R = 2.9;
const STATUES = [[-8.1, 1.25, -17.7 + NORTH], [8.1, 1.25, -17.7 + NORTH]];
/** 불이 타는 자리: 집의 화로 넷, 차원문 앞 촛대 둘 (불꽃은 view.js 가 그린다) */
const HALL_R = SPRING_R + 1.5; // 집을 두른 반달 단의 반지름
const BRAZIER = [-1, 1].flatMap((s) => [-1, 1].map((q) => [s * (SPRING_X + HALL_R * Math.cos(0.92)), q * HALL_R * Math.sin(0.92), s]));
const FLAMES = [
  ...BRAZIER.map(([x, z, s]) => ({ x, y: 2.02, z, s: 1.15, k: 8, r: 11, p: s < 0 ? 0 : 1 })),
  ...[-1, 1].map((a) => ({ x: a * 4.9, y: 2.02, z: -16.5 + NORTH, s: 0.85, k: 4.5, r: 7, p: -1 })),
];
/** 빛나는 수정등: 다리 어귀의 기둥 (빛 번짐은 view.js) */
const LAMPS = [];

/** 섬 하나의 둘레를 따라 a0 에서 a1 까지만 도는 회전체 */
function arcLathe(b, prof, mats, a0, a1, at) {
  const seg = Math.max(2, Math.ceil(((a1 - a0) * prof[0][0]) / 0.5));
  for (let k = 0; k < prof.length - 1; k++) {
    const s = b.nv, [r0, y0] = prof[k], [r1, y1] = prof[k + 1], L = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / L, ny = (r0 - r1) / L;
    for (let j = 0; j < 2; j++)
      for (let i = 0; i <= seg; i++) {
        const a = mix(a0, a1, i / seg), q = prof[k + j];
        b.vtx([at[0] + Math.sin(a) * q[0], at[1] + q[1], at[2] + Math.cos(a) * q[0]], i / seg, q[1], mats[k], 9, 1, [Math.sin(a) * nr, ny, Math.cos(a) * nr]);
      }
    b.grid(s, seg + 1, 2);
  }
}
const chain = (b, p, q, sag = 0.26) => {
  const seg = 7, pts = [];
  for (let i = 0; i <= seg; i++) { const u = i / seg; pts.push([mix(p[0], q[0], u), mix(p[1], q[1], u) - sag * Math.sin(Math.PI * u), mix(p[2], q[2], u)]); }
  for (let i = 0; i < seg; i++) {
    const s = pts[i], e = pts[i + 1], D = V.sub(e, s), l = Math.hypot(...D), w = new Builder(), tilt = Math.asin(D[1] / l);
    w.box([0, 0, 0], [l / 2 + 0.01, 0.022, 0.022], MAT.GOLD);
    for (const v of w.v) (v.p = V.rz(v.p, tilt)), (v.n = V.rz(v.n, tilt));
    b.add(w, V.mul(V.add(s, e), 0.5), 1, Math.atan2(-D[2], D[0]));
  }
};
const column = (b, x, z, y0, y1, r, broken = false) => {
  const at = [x, 0, z], M = MAT;
  b.box([x, y0 + 0.12, z], [r * 1.6, 0.14, r * 1.6], M.MARBLE, 0, 0.04);
  b.lathe([[r * 1.45, y0 + 0.24], [r * 1.45, y0 + 0.36], [r * 1.3, y0 + 0.44], [r * 1.1, y0 + 0.56]], [M.STONE, M.GOLD, M.STONE], 24, 1, at);
  flute(b, x, z, y0 + 0.56, broken ? y1 : y1 - 0.5, r, r * 0.88, 14, broken);
  b.lathe([[r * 1.02, y0 + 0.56], [r * 1.1, y0 + 0.64], [r, y0 + 0.72]], M.GOLD, 24, 1, at);
  if (broken) return;
  b.lathe([[r * 0.9, y1 - 0.62], [r * 1.05, y1 - 0.55], [r * 0.95, y1 - 0.46], [r * 1.45, y1 - 0.12], [r * 1.55, y1 - 0.1], [r * 1.55, y1], [0, y1]], [M.GOLD, M.GOLD, M.STONE, M.GOLD, M.GOLD, M.STONE], 24, 1, at);
};

function buildArena() {
  const b = new Builder(), M = MAT;
  meshSeed = 90217;
  (LAMPS.length = SHOP.orbs.length = SHOP.keeper.length = HEROES_AT.length = 0), (DECOR = planDecor());
  const post = (x, z, big) => {
    const h = big ? 0.92 : 0.5, r = big ? 0.3 : 0.19;
    b.lathe([[r * 1.35, -0.4], [r * 1.35, 0.1], [r * 1.2, 0.17], [r * 0.9, 0.22]], [M.MARBLE, M.GOLD, M.STONE], 8, 1, [x, 0.12, z]);
    b.lathe([[r * 0.82, 0.22], [r * 0.7, h]], M.MARBLE, 8, 1, [x, 0.12, z]);
    b.lathe([[r * 0.76, h - 0.05], [r * 1.0, h + 0.02], [r * 1.16, h + 0.07], [r * 1.16, h + 0.13], [r * 0.7, h + 0.18], [0, h + 0.18]], [M.GOLD, M.GOLD, M.STONE, M.GOLD, M.STONE], 8, 1, [x, 0.12, z]);
    const y = h + (big ? 0.62 : 0.46);
    b.octa([x, y, z], [r * 0.5, r * 0.86, r * 0.5], M.GEM);
    LAMPS.push([x, y, z, big ? 0.9 : 0.5]);
  };

  // ------------------------------------------------ 대륙: 광장의 턱과 난간, 다리 어귀의 기둥, 둘레의 땅
  ISLES.forEach((S, si) => {
    const at = [S.x, 0, S.z], R = S.r;
    const gaps = gapsOf(S, si);
    b.lathe([[R + 0.4, -0.6], [R + 0.4, -0.05], [R + 0.34, -0.01], [R - 0.12, -0.012]], [M.MARBLE, M.GOLD, M.MARBLE], Math.round(56 + R * 6), 1, at);
    gaps.forEach(({ a, h }, i) => {
      const e = gaps[(i + 1) % gaps.length], a0 = a + h, a1 = e.a - e.h + (i + 1 < gaps.length ? 0 : TAU), L = (a1 - a0) * R;
      if (L > 0.3) arcLathe(b, [[R + 0.4, -0.1], [R + 0.4, 0.13], [R + 0.34, 0.19], [R + 0.03, 0.19], [R - 0.03, 0.13], [R - 0.03, -0.05]], [M.MARBLE, M.GOLD, M.MARBLE, M.GOLD, M.MARBLE], a0, a1, at);
      const n = Math.max(1, Math.round(L / 2.3)), P = [];
      for (let j = 0; j <= n; j++) {
        const q = mix(a0, a1, j / n), big = j === 0 || j === n, x = S.x + Math.sin(q) * (R + 0.18), z = S.z + Math.cos(q) * (R + 0.18);
        if ((L > 0.9 || j === 0) && !(big && S.kind === 'spring')) post(x, z, big);
        P.push([x, big ? 0.86 : 0.6, z]);
      }
      if (L > 0.9) for (let j = 0; j < n; j++) chain(b, P[j], P[j + 1], 0.2);
    });
    land(b, S, si, gaps);
  });

  // ------------------------------------------------ 가운데 섬: 원판이 잠긴 우물. 안쪽으로 층층이 내려간다
  {
    const w = WELL_R, y = WHEEL_Y, low = y - 0.24 * WHEEL_K, m = (y + low) / 2 + 0.2, r = 1.17 * WHEEL_K;
    b.lathe([[w + 0.24, 0], [w + 0.2, 0.05], [w + 0.05, 0.05], [w, 0], [w - 0.03, -0.12]], M.GOLD, 120);
    b.lathe([[w - 0.03, -0.12], [w - 0.03, y * 0.5], [w - 0.09, y * 0.5 - 0.05], [w - 0.42, y * 0.5 - 0.05], [w - 0.46, y * 0.5 - 0.11], [w - 0.46, m], [w - 0.52, m - 0.05], [r + 0.02, m - 0.05], [r, m - 0.11], [r, low]], [M.MARBLE, M.GOLD, M.MARBLE, M.GOLD, M.MARBLE, M.GOLD, M.MARBLE, M.GOLD, M.STONE], 96);
    b.lathe([[r, low], [0.01, low]], M.STONE, 64);
    // 유리를 받치는 금살 여덟과 모래시계가 지나는 구멍의 금테는 시작할 때 움직이므로 따로 만든다 (buildRib, buildCollar)
    for (let i = 0; i < 28; i++) { const a = ((i + 0.5) * TAU) / 28; b.octa([Math.sin(a) * (w - 0.25), y * 0.5, Math.cos(a) * (w - 0.25)], i & 1 ? [0.06, 0.09, 0.06] : [0.09, 0.15, 0.09], i & 1 ? M.GOLD : M.GEM); }
  }

  // ------------------------------------------------ 집을 두른 반달 단: 기둥 넷과 화로 둘, 가운데의 생명 수정
  for (const s of [-1, 1]) {
    const at = [s * SPRING_X, 0, 0], back = s * (Math.PI / 2), H = HALL_R;
    arcLathe(b, [[H + 1.1, -2.2], [H + 1.1, -0.3], [H + 1, -0.2], [H - 1.2, -0.2], [H - 1.2, -0.9]], [M.STONE, M.GOLD, M.MARBLE, M.STONE], back - 1.08, back + 1.08, at);
    for (const e of [-1.08, 1.08]) { const a = back + e; b.box([at[0] + Math.sin(a) * (H - 0.05), -1.2, Math.cos(a) * (H - 0.05)], [0.06, 0.98, 1.16], M.STONE, a); }
    for (const [i, e] of [-0.52, -0.18, 0.18, 0.52].entries()) {
      const a = back + e, x = at[0] + Math.sin(a) * H, z = Math.cos(a) * H;
      column(b, x, z, -0.2, i === 1 && s < 0 ? 2.3 : i === 2 && s > 0 ? 2.0 : 4.5, 0.46, i === (s < 0 ? 1 : 2));
    }
    { const a = back + (s < 0 ? 0.35 : -0.35), x = at[0] + Math.sin(a) * H, z = Math.cos(a) * H; b.box([x, 4.62, z], [1.75, 0.16, 0.36], M.MARBLE, a, 0.05); }
    { const p = [s * (SPRING_X + H - 0.25), 0, 0]; b.lathe([[0.66, -0.2], [0.66, 0.04], [0.56, 0.12], [0.4, 0.4], [0.34, 0.86], [0.46, 1.04], [0.5, 1.12], [0.3, 1.18], [0, 1.18]], [M.MARBLE, M.GOLD, M.STONE, M.MARBLE, M.GOLD, M.GOLD, M.STONE, M.GOLD], 16, 1, p), b.octa([p[0], 2.05, 0], [0.36, 0.74, 0.36], M.GEM); for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + TAU / 8; b.octa([p[0] + Math.sin(a) * 0.5, 1.42, Math.cos(a) * 0.5], [0.07, 0.2, 0.07], M.GOLD); } }
    for (const q of [-1, 1]) {
      const p = [s * (SPRING_X + H * Math.cos(0.92)), 0, q * H * Math.sin(0.92)];
      b.lathe([[0.62, -0.18], [0.62, 0.05], [0.5, 0.14], [0.36, 0.5], [0.33, 0.9], [0.42, 1.05]], [M.MARBLE, M.GOLD, M.STONE, M.MARBLE, M.GOLD], 12, 1, p);
      b.lathe([[0.42, 1.05], [0.72, 1.5], [0.86, 1.86], [0.94, 1.94], [0.94, 2.0], [0.82, 2.04]], [M.MARBLE, M.MARBLE, M.GOLD, M.GOLD, M.GOLD], 20, 1, p);
      b.lathe([[0.82, 1.98], [0, 2.02]], M.COAL, 18, 1, p);
      for (let i = 0; i < 8; i++) b.octa([p[0] + Math.sin((i * TAU) / 8) * 0.8, 1.66, p[2] + Math.cos((i * TAU) / 8) * 0.8], [0.07, 0.15, 0.07], i & 1 ? M.GOLD : M.GEM);
    }
  }

  // ------------------------------------------------ 무너진 벽
  for (const w of WALLS) brokenWall(b, w);

  // ------------------------------------------------ 북쪽 단과 차원문
  const O = NORTH, [gx, gy, gz] = GATE_AT;
  b.box([0, -0.85, -17.95 + O], [13.2, 1.0, 2.95], M.STONE, 0, 0.07);
  b.box([0, -0.7, -18.25 + O], [12.4, 1.15, 2.55], M.MARBLE, 0, 0.07);
  for (let i = 0; i < 4; i++) b.box([0, -0.4 + i * 0.17, -15.35 + O - i * 0.42], [5.6 - i * 0.32, 0.5, 0.6], i & 1 ? M.STONE : M.MARBLE, 0, 0.045);
  b.box([0, 0.55, -18.5 + O], [4.5, 0.32, 1.7], M.MARBLE, 0, 0.06);
  for (const [x, r] of [[-7.6, 5.2], [0, 6.2], [7.6, 5.2]]) root(b, x, -1.7, -18.2 + O, r, 0.52);
  const ring = (R0, r, mat, dz, seg = 84, sides = 10) => {
    const s = b.nv;
    for (let j = 0; j <= sides; j++)
      for (let i = 0; i <= seg; i++) {
        const a = (TAU * i) / seg, k = (TAU * j) / sides, w = R0 + Math.cos(k) * r;
        b.vtx([gx + Math.cos(a) * w, gy + Math.sin(a) * w, gz + dz + Math.sin(k) * r], i / seg, k, mat, 9, 1, [Math.cos(a) * Math.cos(k), Math.sin(a) * Math.cos(k), Math.sin(k)]);
      }
    b.grid(s, seg + 1, sides + 1);
  };
  const G = GATE_R;
  ring(G + 0.3, 0.3, M.MARBLE, 0.02); ring(G + 0.66, 0.12, M.GOLD, 0.16); ring(G - 0.02, 0.09, M.GOLD, 0.22); ring(G + 0.3, 0.06, M.GOLD, 0.32);
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12 + TAU / 24;
    b.octa([gx + Math.cos(a) * (G + 0.3), gy + Math.sin(a) * (G + 0.3), gz + 0.36], [0.13, 0.2, 0.09], i & 1 ? M.GOLD : M.GEM);
  }
  b.star([gx, gy + G + 0.95, gz + 0.14], 0.6, 0.92, 0.2, M.GOLD, -0.3);
  { // 문 속의 빛
    const s = b.vtx(GATE_AT, 0, 0, M.PORTAL, 9, 1, [0, 0, 1]);
    for (let i = 0; i <= 56; i++) {
      const a = (TAU * i) / 56;
      b.vtx([gx + Math.cos(a) * G, gy + Math.sin(a) * G, gz], Math.cos(a), Math.sin(a), M.PORTAL, 9, 1, [0, 0, 1]);
    }
    for (let i = 0; i < 56; i++) b.tri(s, s + 1 + i, s + 2 + i);
  }
  for (const s of [-1, 1]) {
    column(b, s * 5.3, -19.0 + O, 0.45, 6.6, 0.5);
    column(b, s * 11.3, -18.6 + O, 0.45, 5.8, 0.55);
    b.box([s * 8.3, 5.75, -18.9 + O], [3.6, 0.22, 0.42], M.MARBLE, 0, 0.06);
    b.star([s * 8.3, 5.78, -18.42 + O], 0.34, 0.34, 0.08, M.GOLD, 0);
    for (const dx of [-1.75, 1.75]) banner(b, s * 8.3 + dx, 5.45, -18.42 + O, 0.56, 2.7);
    b.box([s * 8.1, 0.75, -17.7 + O], [1.2, 0.5, 1.05], M.MARBLE, 0, 0.06);
    b.star([s * 8.1, 0.78, -16.63 + O], 0.34, 0.34, 0.06, M.GOLD, 0);
    b.lathe([[0.5, 0.4], [0.5, 0.62], [0.4, 0.72], [0.22, 0.95], [0.17, 1.35], [0.24, 1.5], [0.46, 1.86], [0.54, 1.94], [0.46, 2.0]], [M.MARBLE, M.GOLD, M.STONE, M.MARBLE, M.GOLD, M.MARBLE, M.GOLD, M.GOLD], 16, 1, [s * 4.9, 0, -16.5 + O]);
    b.lathe([[0.46, 1.95], [0, 2.0]], M.COAL, 14, 1, [s * 4.9, 0, -16.5 + O]);
  }

  // ------------------------------------------------ 거점과 집: 포탈이 솟는 낮은 단
  for (const [i, q] of POSTS.entries()) portalBase(b, q.x, q.pz, 1, i);
  for (const list of DOORS) for (const [i, d] of list.entries()) portalBase(b, d.x, d.z, PORT_HOME, i);

  decorate(b);

  // ------------------------------------------------ 구름 위를 떠도는 조각섬
  for (const [x, y, z, r, k] of [[-33.5, -5, -10.8, 1.9, 1], [33.5, -5.5, -10.4, 1.8, 0], [-33, -6, 10, 1.7, 0], [33, -5, 10.8, 1.9, 1], [-14.6, -6.5, 9.6, 1.4, 0], [14.6, -7, -9.8, 1.4, 0], [-14.4, -7.5, -9.6, 1.3, 1], [14.6, -6.5, 9.8, 1.4, 1], [-12.4, -6, 29.4, 2.4, 1], [12.8, -7, 29.8, 2.1, 0], [-34.4, -5.5, 24.6, 2.5, 0], [35, -6, 24, 2.6, 1], [-35.4, -4.5, -24.4, 2.7, 1], [35.2, -6, -25, 2.3, 0], [-24, -6, -30.4, 2.2, 0], [24, -5, -31, 2.3, 1], [-54.6, -6, 11, 2.5, 1], [54.8, -5, -11, 2.5, 1], [-54.4, -5, -12, 1.9, 0], [54.4, -6, 12, 1.9, 0], [0, -7.5, 35.4, 2.3, 0], [-24.5, -6, 31, 2.0, 1], [24.5, -5.5, 31.4, 2.1, 0]].map(([x, y, z, r, k]) => [x * 1.43, y, z * 1.43, r * 1.15, k]).filter(([x, , z, r]) => ISLES.every((s, i) => Math.hypot(x - s.x, z - s.z) > coast(i, Math.atan2(x - s.x, z - s.z)) + r + 0.3) && BRIDGES.every((b) => { const t = clamp((x - b.x0) * b.dx + (z - b.z0) * b.dz, 0, b.len); return Math.hypot(x - b.x0 - b.dx * t, z - b.z0 - b.dz * t) > BRIDGE_W + 1.1 + r; }))) islet(b, x, y, z, r, k);
  return b;
}
/** 단 아래로 자라난 바위 뿌리 하나 */
function root(b, x, y, z, r, sz) {
  const n = 18, lev = [[0, 1], [-0.9, 1.04], [-2.4, 0.8], [-4.4, 0.46], [-6.4, 0.14]];
  const pt = lev.map(([h, m], j) => Array.from({ length: n }, (_, q) => { const a = (q * TAU) / n, k = r * (m + mrnd(-0.05, 0.05) * j); return [x + Math.sin(a) * k, y + h + (j ? mrnd(-0.3, 0.3) : 0), z + Math.cos(a) * k * sz]; }));
  for (let j = 0; j < lev.length - 1; j++) for (let q = 0; q < n; q++) { const e = (q + 1) % n; b.facet(pt[j][q], pt[j][e], pt[j + 1][e], MAT.ROCK), b.facet(pt[j][q], pt[j + 1][e], pt[j + 1][q], MAT.ROCK); }
}

// ---------------------------------------------------------------- 떠 있는 대륙
/** 광장을 둘러싼 땅: 이끼 낀 들, 들쭉날쭉한 해안, 층층이 깎인 절벽, 구름 속으로 늘어진 바위 */
function land(b, S, si, gaps) {
  const M = MAT, R = S.r, N = Math.round(56 + R * 7), k = Math.min(1.35, R / 7), away = (a) => Math.min(...gaps.map((g) => Math.abs(((a - g.a + Math.PI * 3) % TAU) - Math.PI) - g.h)), rim = Array.from({ length: N }, (_, q) => coast(si, (q * TAU) / N));
  const at = (q, r, y) => { const a = (q * TAU) / N; return [S.x + Math.sin(a) * r, y, S.z + Math.cos(a) * r]; };
  { // 들
    b.part();
    const is = b.ni, s = b.nv, J = 5;
    for (let j = 0; j <= J; j++) for (let q = 0; q <= N; q++) {
      const t = j / J, rc = rim[q % N], r = mix(R + 0.3, rc, t), low = away(((q % N) * TAU) / N) < 0 ? 0.14 : 0, h = Math.sin(t * Math.PI) * (0.1 * Math.sin(q * 0.7 + si) + 0.08 * Math.sin(q * 1.9 + j)) * Math.min(1, (rc - R) / 2);
      b.vtx(at(q % N, r, -0.07 - low - 0.05 * t - 0.26 * t ** 4 + h), q / N, t, M.TURF, 9, mix(0.7, 1, Math.min(1, t * 3)));
    }
    b.grid(s, N + 1, J + 1), b.smoothNormals(is, N + 1);
    for (let i = s; i < b.nv; i++) if (b.v[i].n[1] < 0) b.v[i].n = V.mul(b.v[i].n, -1);
  }
  // 절벽: 바위 층이 번갈아 튀어나온다
  const lev = [[-0.37, 1, 0], [-0.8, 1.02, 0.02], [-1.25, 0.985, 0.03], [-1.7, 1.03, 0.04], [-2.7, 0.93, 0.05], [-3.7 - k * 0.6, 0.86, 0.06], [-5 - k * 1.5, 0.62, 0.08], [-6.2 - k * 2.8, 0.36, 0.09], [-7 - k * 4.2, 0.1, 0.04]];
  const pt = lev.map(([y, m, w], j) => Array.from({ length: N }, (_, q) => {
    const low = j < 2 && away((q * TAU) / N) < 0 ? 0.14 : 0, lobe = j > 3 ? 0.09 * Math.sin(q * 0.55 + j + si) : 0;
    return at(q, rim[q] * (m + mrnd(-w, w) + lobe), y - low + (j ? mrnd(-0.12, 0.12) * (1 + j * 0.3) : 0));
  }));
  for (let j = 0; j < lev.length - 1; j++) for (let q = 0; q < N; q++) { const r = (q + 1) % N; b.facet(pt[j][q], pt[j][r], pt[j + 1][r], M.ROCK), b.facet(pt[j][q], pt[j + 1][r], pt[j + 1][q], M.ROCK); }
  for (let i = 0; i < 7 + R; i++) { const a = mrnd(0, TAU), r = R * mrnd(0.25, 0.92); fang(b, [S.x + Math.sin(a) * r, -2.6 - (1 - r / R) * 5, S.z + Math.cos(a) * r], mrnd(0.7, 1.5) * k, mrnd(3.2, 7)); }
  // 들에 놓인 것: 수정, 바위, 달빛 나무
  for (let i = 0; i < N; i++) {
    const a = ((i + mrnd(0.1, 0.9)) * TAU) / N, w = coast(si, a) - R, g = away(a);
    if (w < 1.3 || g < 0.09 || (S.kind === 'spring' && (w > 2.9 || Math.abs(Math.cos(a)) > 0.4)) || (S.kind === 'home' && Math.cos(a) < -0.72)) continue; // 반달 단과 상점, 회랑이 놓인 자리는 비운다
    if (w > 3 && Math.cos(a) < -0.25 && mrnd() < 0.5) { // 뒤쪽 가장자리의 산
      const c = [S.x + Math.sin(a) * (R + w * 0.68), -0.3, S.z + Math.cos(a) * (R + w * 0.68)], H = mrnd(1.1, 2.5);
      if (!decorFree(c[0], c[2], 1)) continue;
      for (let j = 0; j < 4; j++) { const e = j ? mrnd(0.35, 0.7) : 1; crystal(b, V.add(c, j ? [mrnd(-0.9, 0.9), 0, mrnd(-0.5, 0.8)] : [0, 0, 0]), [mrnd(-0.25, 0.25), 1, mrnd(-0.25, 0.25)], H * e, H * e * 0.34, M.ROCK, 7, i + j); }
      crystal(b, V.add(c, [mrnd(-0.7, 0.7), 0, 0.8]), [mrnd(-0.4, 0.4), 1, 0.3], mrnd(0.6, 1.1), 0.13, M.CRYSTAL, 5, i);
      continue;
    }
    const r = R + mix(0.75, w - 0.35, mrnd()), p = [S.x + Math.sin(a) * r, -0.16, S.z + Math.cos(a) * r], what = mrnd(), front = Math.cos(a) > 0.2;
    if (!decorFree(p[0], p[2], 0.3)) continue;
    if (what < 0.16 && w > 1.9 && r > R + 1.1) tree(b, p, mrnd(0.8, 1.15) * (front ? 0.78 : 1.15));
    else if (what < 0.42) for (let j = 0; j < 3; j++) crystal(b, V.add(p, [mrnd(-0.25, 0.25), 0, mrnd(-0.25, 0.25)]), [mrnd(-0.5, 0.5), 1, mrnd(-0.5, 0.5)], mrnd(0.3, 0.85) * (front ? 0.8 : 1.2), mrnd(0.07, 0.13), M.CRYSTAL, 5, i + j);
    else if (what < 0.72) { const s = mrnd(0.16, 0.42); crystal(b, V.add(p, [0, -s * 0.4, 0]), [mrnd(-0.6, 0.6), 1, mrnd(-0.6, 0.6)], s * 1.5, s, M.ROCK, 6, i); }
  }
  for (let q = 0; q < N; q += 5) { // 절벽에 박힌 수정
    const p = pt[2 + (q % 3)][q], h = mrnd(0.5, 1.3), n = V.norm([p[0] - S.x, 0, p[2] - S.z]);
    crystal(b, p, [n[0] * 0.8, mrnd(-0.7, 0.4), n[2] * 0.8], h, h * 0.16, M.CRYSTAL, 5, q);
  }
  // 빛의 폭포: 샘에서 흘러 절벽 아래 구름으로 떨어진다
  for (const a of { spring: [S.p ? 0.3 : -0.3], home: [S.p ? -0.62 : 0.62, S.p ? 0.7 : -0.7], tower: [S.x < 0 ? -0.42 : 0.42], wild: [S.z > 0 ? 0.5 : -0.95, S.z > 0 ? -0.62 : 0.95], moon: [0.46, -0.46] }[S.kind]) {
    let best = a;
    for (let d = 0; d < 1; d += 0.04) { const c = [a + d, a - d].find((x) => away(x) > 0.09); if (c !== undefined) { best = c; break; } }
    const rc = coast(si, best), dir = [Math.sin(best), 0, Math.cos(best)], side = [dir[2], 0, -dir[0]], path = [[R + 0.42, 0.0], [mix(R, rc, 0.55), -0.05], [rc - 0.1, -0.24], [rc + 0.2, -0.5], [rc + 0.36, -1.2], [rc + 0.42, -2.6], [rc + 0.4, -5], [rc + 0.3, -8], [rc + 0.2, -11]], s = b.nv;
    let len = 0;
    path.forEach(([r, y], j) => {
      if (j) len += Math.hypot(r - path[j - 1][0], y - path[j - 1][1]);
      const w = [0.2, 0.3, 0.38, 0.42, 0.46, 0.5, 0.56, 0.62, 0.7][j], c = [S.x + dir[0] * r, y, S.z + dir[2] * r];
      for (let i = 0; i <= 4; i++) { const u = i / 2 - 1; b.vtx(V.add(c, V.add(V.mul(side, u * w), V.mul(dir, j > 2 ? 0.12 * (1 - u * u) : 0))), u, len, M.FALL, 9, 1, j < 3 ? [0, 1, 0] : dir); }
    });
    b.grid(s, 5, path.length);
    b.lathe([[0.36, -0.1], [0.36, 0.1], [0.3, 0.15], [0.2, 0.1], [0, 0.08]], [M.MARBLE, M.GOLD, M.GOLD, M.FALL], 12, 1, [S.x + dir[0] * (R + 0.42), 0.02, S.z + dir[2] * (R + 0.42)]);
  }
}
/** 아래로 자란 뾰족한 바위 */
function fang(b, p, r, len) {
  const n = 7, lev = [[0, 1], [-0.32, 0.72], [-0.68, 0.34]], pt = lev.map(([y, m]) => Array.from({ length: n }, (_, q) => { const a = (q * TAU) / n, k = r * m * mrnd(0.78, 1.2); return [p[0] + Math.sin(a) * k, p[1] + y * len + mrnd(-0.2, 0.2), p[2] + Math.cos(a) * k]; })), tip = [p[0] + mrnd(-0.2, 0.2), p[1] - len, p[2] + mrnd(-0.2, 0.2)];
  for (let q = 0; q < n; q++) { const e = (q + 1) % n; for (let j = 0; j < 2; j++) b.facet(pt[j][q], pt[j][e], pt[j + 1][e], MAT.ROCK), b.facet(pt[j][q], pt[j + 1][e], pt[j + 1][q], MAT.ROCK); b.facet(pt[2][q], pt[2][e], tip, MAT.ROCK); }
}
/** 달빛 나무: 층층이 처진 잎 */
function tree(b, p, s) {
  crystal(b, p, [0, 1, 0], 0.7 * s, 0.07 * s, MAT.ROCK, 5, 0);
  const n = 7, turn = mrnd(0, TAU);
  for (let l = 0; l < 3; l++) {
    const y = p[1] + (0.34 + l * 0.42) * s, r = (0.52 - l * 0.13) * s, top = [p[0], y + 0.66 * s, p[2]], mid = [p[0], y + 0.1 * s, p[2]];
    const e = Array.from({ length: n }, (_, q) => { const a = turn + l + (q * TAU) / n, k = r * mrnd(0.82, 1.15); return [p[0] + Math.sin(a) * k, y - mrnd(0, 0.09) * s, p[2] + Math.cos(a) * k]; });
    for (let q = 0; q < n; q++) b.facet(e[q], e[(q + 1) % n], top, MAT.TURF, 0, 1, 0.5, 1), b.facet(e[(q + 1) % n], e[q], mid, MAT.TURF, 0, 1, 0.5, 0.4);
  }
}

/** 다리의 절반. z 가 상대 대륙 쪽이고, 똑같은 것을 돌려 놓으면 가운데에서 빈틈없이 이어진다 */
function buildNeck(len, no) {
  const b = new Builder(), M = MAT, h = len / 2, W = BRIDGE_W, up = [0, 1, 0];
  meshSeed = 4471 + no * 97;
  // 바닥: 대리석 판을 고르게 깔고, 양옆에 턱을 두른다
  { const s = b.nv; for (const [x, z] of [[-W, -0.3], [W, -0.3], [W, h], [-W, h]]) b.vtx([x, -0.075, z], x, z, M.STONE, 9, 0.8, up); b.quad(s, s + 1, s + 2, s + 3); }
  const rows = Math.round(h / 1.02), rz = h / rows, cw = (W * 2 - 0.5) / 4;
  for (let j = 0; j < rows; j++) for (let i = 0; i < 4; i++) b.box([(i - 1.5) * cw, -0.068 + mrnd(-0.008, 0.008), (j + 0.5) * rz], [cw / 2 - 0.03, 0.042, rz / 2 - 0.03], M.MARBLE, 0, 0.022);
  const curbs = Math.max(1, Math.round((h - 1.1) / 0.98)), cz = (h - 1.1) / curbs;
  for (const s of [-1, 1]) for (let i = 0; i < curbs; i++) b.box([s * (W - 0.06), 0, 1.1 + (i + 0.5) * cz], [0.12, 0.1, cz / 2 - 0.03], M.MARBLE, 0, 0.035);
  // 양옆의 들. 해안은 들쭉날쭉하지만 가운데에서는 폭이 같다
  const rowsZ = Math.max(3, Math.round(h / 0.62)), edge = (s, t) => mix(W + 0.65 + 0.46 * Math.sin(t * h * 1.7 + s * 2 + no) + 0.2 * Math.sin(t * h * 4.3 + s), W + 1, t ** 3), at = (t) => mix(-0.3, h, t);
  for (const s of [-1, 1]) {
    b.part();
    const is = b.ni, s0 = b.nv, C = [0, 0.16, 0.6, 1], Y = [-0.075, -0.1, -0.15, -0.4];
    for (let j = 0; j <= rowsZ; j++) for (let i = 0; i < 4; i++) { const t = j / rowsZ, x = mix(W, edge(s, t), C[i]) * s; b.vtx([x, Y[i] + (i === 2 ? 0.05 * Math.sin(j * 1.9 + s) * (1 - t) : 0), at(t)], x, t, M.TURF, 9, 1); }
    b.grid(s0, 4, rowsZ + 1), b.smoothNormals(is);
    for (let i = s0; i < b.nv; i++) if (b.v[i].n[1] < 0) b.v[i].n = V.mul(b.v[i].n, -1);
  }
  // 절벽. 가운데에서는 흔들지 않아 두 절반이 꼭 맞는다
  const lev = [[-0.5, 0.0, 0.03], [-1.0, 0.03, 0.07], [-1.7, 0.16, 0.08], [-2.6, 0.42, 0.1], [-3.5, 0.8, 0.05]];
  for (const s of [-1, 1]) {
    const line = Array.from({ length: rowsZ + 1 }, (_, j) => { const t = s < 0 ? j / rowsZ : 1 - j / rowsZ; return [s * edge(s, t), -0.4, at(t), t < 1 ? 1 : 0]; });
    const pt = [line, ...lev.map(([y, m, w]) => line.map((p) => [p[0] * (1 - m - mrnd(-w, w) * p[3]), y + mrnd(-0.12, 0.12) * p[3], p[2]]))];
    for (let j = 0; j < pt.length - 1; j++) for (let q = 0; q < rowsZ; q++) b.facet(pt[j][q], pt[j][q + 1], pt[j + 1][q + 1], M.ROCK), b.facet(pt[j][q], pt[j + 1][q + 1], pt[j + 1][q], M.ROCK);
  }
  for (let i = 0; i < 3 + h; i++) fang(b, [mrnd(-W, W) * 0.72, -2.3, mrnd(0.4, h * 0.8)], mrnd(0.4, 0.8), mrnd(1.4, 3));
  for (const s of [-1, 1]) for (let i = 0; i < h; i++) { const t = mrnd(0.15, 0.85), x = s * mix(W + 0.2, edge(s, t), 0.6); if (mrnd() < 0.5) crystal(b, [x, -0.16, t * h], [mrnd(-0.4, 0.4), 1, mrnd(-0.4, 0.4)], mrnd(0.22, 0.5), mrnd(0.05, 0.09), M.CRYSTAL, 5, i); else { const k = mrnd(0.1, 0.22); crystal(b, [x, -0.2, t * h], [mrnd(-0.6, 0.6), 1, mrnd(-0.6, 0.6)], k * 1.5, k, M.ROCK, 6, i); } }
  return b;
}
/** 본진 타워가 무너질 때 튀는 땅 조각: 깨진 바닥돌 밑에 바위가 붙어 있다 */
function buildChunk() {
  const b = new Builder(), M = MAT, n = 7, top = [], low = [];
  meshSeed = 8123;
  for (let i = 0; i < n; i++) { const a = (i * TAU) / n, r = mrnd(0.3, 0.56); top.push([Math.sin(a) * r, 0, Math.cos(a) * r]), low.push([Math.sin(a) * r * 0.7, -0.35 - mrnd(0, 0.2), Math.cos(a) * r * 0.7]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.facet(top[i], top[j], [0, 0.03, 0], M.MARBLE), b.facet(top[i], top[j], low[j], M.ROCK), b.facet(top[i], low[j], low[i], M.ROCK), b.facet(low[i], low[j], [0.05, -0.8, 0], i & 1 ? M.CORE : M.ROCK); }
  return b;
}

/** 모래시계의 유리 반지름. y 는 목에서 끝까지 0~1 */
const glassR = (y) => 0.05 + 0.56 * Math.sin(Math.min(1, y * 1.12) * Math.PI * 0.56) * (1 - 0.16 * smooth(0.72, 1, y));
/** 모래시계의 틀: 원판 한가운데의 원에 꼭 맞는 두 받침과 꼬인 기둥 여섯 */
function buildGlassFrame() {
  const b = new Builder(), M = MAT;
  for (const s of [1, -1]) {
    const k = new Builder();
    k.lathe([[0.58, 0.97], [0.66, 1.0], [0.74, 1.01], [0.8, 1.05], [0.8, 1.09], [0.765, 1.105], [0.765, 1.17], [0.8, 1.185], [0.8, 1.22], [0.74, 1.25], [0.66, 1.25], [0.64, 1.235], [0.44, 1.235], [0.42, 1.25], [0.37, 1.25], [0.35, 1.235], [0, 1.235]], [M.GOLD, M.STONE, M.GOLD, M.GOLD, M.GOLD, M.MARBLE, M.GOLD, M.GOLD, M.GOLD, M.GOLD, M.GOLD, M.MARBLE, M.GOLD, M.GOLD, M.GOLD, M.STONE], 48);
    k.lathe([[0, 0.975], [0.58, 0.97]], M.GOLD, 48);
    for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16; k.octa([Math.sin(a) * 0.77, 1.137, Math.cos(a) * 0.77], i & 1 ? [0.022, 0.03, 0.022] : [0.05, 0.034, 0.05], i & 1 ? M.GOLD : M.GEM); }
    for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; k.octa([Math.sin(a) * 0.54, 1.24, Math.cos(a) * 0.54], i % 3 ? [0.018, 0.016, 0.018] : [0.045, 0.03, 0.045], i % 3 ? M.GOLD : M.GEM); }
    k.star([0, 1.236, 0], 0.32, 0.32, 0.05, M.GOLD, -Math.PI / 2), k.octa([0, 1.27, 0], [0.07, 0.05, 0.07], M.GEM);
    if (s < 0) for (const v of k.v) (v.p = V.rx(v.p, Math.PI)), (v.n = V.rx(v.n, Math.PI));
    b.add(k, [0, 0, 0]);
  }
  for (let i = 0; i < 6; i++) { // 꼬인 기둥: 두 가닥의 금줄이 서로 감긴다
    const a = (i * TAU) / 6 + TAU / 12, x = Math.sin(a) * 0.685, z = Math.cos(a) * 0.685;
    for (const s of [1, -1]) b.lathe([[0.062, 1.0], [0.062, 0.95], [0.04, 0.92], [0.03, 0.86]].map(([r, y]) => [r, y * s]).sort((p, q) => p[1] - q[1]), M.GOLD, 8, 1, [x, 0, z]);
    for (const o of [0, Math.PI]) for (let j = 0; j < 22; j++) {
      const f = (q) => { const t = o + q * TAU * 2.5, w = 0.021 + 0.016 * Math.exp(-(((q - 0.5) / 0.08) ** 2)); return [x + Math.sin(t) * w, mix(-0.9, 0.9, q), z + Math.cos(t) * w]; }, p = f(j / 22), q = f((j + 1) / 22), d = V.sub(q, p);
      crystal(b, V.sub(p, V.mul(d, 0.12)), d, Math.hypot(...d) * 1.6, 0.022, M.GOLD, 5, 0);
    }
    b.octa([x, 0, z], [0.036, 0.085, 0.036], M.GEM);
  }
  b.lathe([[0.1, -0.06], [0.16, -0.03], [0.17, 0], [0.16, 0.03], [0.1, 0.06]], M.GOLD, 24);
  return b;
}
function buildGlass() {
  const b = new Builder(), n = 16;
  for (const s of [1, -1]) {
    b.part();
    const is = b.ni, s0 = b.nv, nu = 41;
    for (let j = 0; j <= n; j++) for (let i = 0; i < nu; i++) { const a = (i * TAU) / (nu - 1), r = glassR(j / n) + 0.03; b.vtx([Math.sin(a) * r, s * (j / n) * 0.98, Math.cos(a) * r], i / nu, j / n, MAT.GLASS); }
    b.grid(s0, nu, n + 1, s < 0), b.smoothNormals(is, nu);
  }
  return b;
}
/** 모래: 옆면과 윗면. 얼마나 찼는지는 셰이더가 정한다 (v 높이의 비율, edge 반지름의 비율) */
function buildSand() {
  const b = new Builder(), nu = 33, n = 12, s0 = b.nv;
  for (let j = 0; j <= n; j++) for (let i = 0; i < nu; i++) { const a = (i * TAU) / (nu - 1); b.vtx([Math.sin(a), 0, Math.cos(a)], a, j / n, MAT.SAND, 1, 1, [Math.sin(a), 0, Math.cos(a)]); }
  b.grid(s0, nu, n + 1);
  const s1 = b.nv;
  for (let j = 0; j <= 6; j++) for (let i = 0; i < nu; i++) { const a = (i * TAU) / (nu - 1); b.vtx([Math.sin(a), 0, Math.cos(a)], a, 1, MAT.SAND, 1 - j / 6, 1, [0, 1, 0]); }
  b.grid(s1, nu, 7);
  return b;
}

/** 타워: 여덟모 단 위에 홈을 판 기둥, 금빛 갈퀴가 진영의 수정을 받치고 있다 */
function buildTower() {
  const b = new Builder(), M = MAT;
  b.lathe([[1.38, -0.1], [1.38, 0.16], [1.28, 0.24], [1.08, 0.3], [1.02, 0.5], [0.86, 0.62]], [M.MARBLE, M.GOLD, M.STONE, M.MARBLE, M.GOLD], 8);
  flute(b, 0, 0, 0.6, 2.35, 0.66, 0.46, 16);
  b.lathe([[0.7, 0.6], [0.78, 0.7], [0.68, 0.82]], M.GOLD, 32);
  b.lathe([[0.5, 1.5], [0.6, 1.56], [0.6, 1.64], [0.5, 1.7]], [M.GOLD, M.STONE, M.GOLD], 32);
  b.lathe([[0.46, 2.26], [0.56, 2.34], [0.5, 2.42], [0.82, 2.7], [0.9, 2.74], [0.9, 2.86], [0.72, 2.92], [0, 2.92]], [M.GOLD, M.GOLD, M.MARBLE, M.GOLD, M.GOLD, M.STONE, M.MARBLE], 8);
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + TAU / 8, sn = Math.sin(a), cs = Math.cos(a);
    crystal(b, [sn * 0.72, 2.86, cs * 0.72], [sn * 0.25, 1, cs * 0.25], 0.62, 0.075, M.GOLD, 5, i), crystal(b, [sn * 0.88, 3.36, cs * 0.88], [-sn * 0.9, 1, -cs * 0.9], 0.5, 0.06, M.GOLD, 5, i);
    b.octa([sn * 1.14, 0.46, cs * 1.14], [0.12, 0.24, 0.12], M.GEM);
    b.box([sn * 0.6, 1.1, cs * 0.6], [0.09, 0.28, 0.05], M.GOLD, a, 0.02), b.octa([sn * 0.66, 1.1, cs * 0.66], [0.06, 0.16, 0.04], M.GEM);
  }
  b.octa([0, 3.62, 0], [0.36, 0.66, 0.36], M.FLOAT);
  return b;
}
/** 본진 타워 '달의 성채': 세 겹 단 위에 네 첨탑이 큰 기둥을 받치고, 황금 초승달이 거대한 수정을 품는다 */
function buildCore() {
  const b = new Builder(), M = MAT;
  b.lathe([[2.62, -0.1], [2.62, 0.14], [2.52, 0.22], [2.26, 0.25], [2.22, 0.29], [2.22, 0.5], [2.12, 0.58], [1.86, 0.61], [1.82, 0.65], [1.82, 0.86], [1.72, 0.94], [0, 0.97]], [M.MARBLE, M.GOLD, M.STONE, M.GOLD, M.MARBLE, M.GOLD, M.STONE, M.GOLD, M.MARBLE, M.GOLD, M.MARBLE], 16);
  for (let i = 0; i < 16; i++) { // 단의 옆구리: 보석과 금 조각이 번갈아 박혀 있다
    const a = ((i + 0.5) * TAU) / 16, sn = Math.sin(a), cs = Math.cos(a);
    b.octa([sn * 2.2, 0.4, cs * 2.2], i & 1 ? [0.05, 0.08, 0.05] : [0.1, 0.12, 0.1], i & 1 ? M.GOLD : M.GEM), b.octa([sn * 1.8, 0.755, cs * 1.8], i & 1 ? [0.09, 0.1, 0.09] : [0.05, 0.07, 0.05], i & 1 ? M.GEM : M.GOLD);
  }
  // 네 모서리의 첨탑과 금빛 버팀줄
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + TAU / 8, sn = Math.sin(a), cs = Math.cos(a), at = [sn * 1.98, 0, cs * 1.98];
    b.lathe([[0.4, 0.2], [0.4, 0.72], [0.46, 0.79], [0.46, 0.88], [0.32, 0.98]], [M.MARBLE, M.GOLD, M.STONE, M.GOLD], 8, 1, at);
    flute(b, at[0], at[2], 0.94, 2.72, 0.29, 0.2, 8);
    b.lathe([[0.21, 1.72], [0.27, 1.77], [0.27, 1.85], [0.21, 1.9]], M.GOLD, 8, 1, at);
    b.lathe([[0.2, 2.64], [0.3, 2.74], [0.26, 2.8], [0.42, 2.96], [0.42, 3.05], [0.3, 3.12], [0, 3.14]], [M.GOLD, M.GOLD, M.MARBLE, M.GOLD, M.STONE, M.GOLD], 8, 1, at);
    for (let j = 0; j < 4; j++) { const q = a + (j * TAU) / 4; crystal(b, [at[0] + Math.sin(q) * 0.3, 3.05, at[2] + Math.cos(q) * 0.3], [Math.sin(q) * 0.25, 1, Math.cos(q) * 0.25], 0.42, 0.05, M.GOLD, 5, 0); }
    b.octa([at[0], 3.66, at[2]], [0.19, 0.52, 0.19], M.GEM);
    for (let j = 0; j < 9; j++) { // 첨탑에서 큰 기둥으로 휘어 오르는 버팀줄
      const f = (q) => { const r = mix(1.8, 0.86, q), y = 2.3 + 1.15 * Math.sin((q * Math.PI) / 2); return [sn * r, y, cs * r]; }, p = f(j / 9), q = f((j + 1) / 9), d = V.sub(q, p);
      crystal(b, V.sub(p, V.mul(d, 0.1)), d, Math.hypot(...d) * 1.5, 0.075, M.GOLD, 6, 0);
    }
    b.octa([sn * 1.36, 3.02, cs * 1.36], [0.1, 0.2, 0.1], M.GEM);
  }
  // 큰 기둥
  b.lathe([[1.4, 0.94], [1.4, 1.12], [1.3, 1.2], [1.08, 1.26], [1.14, 1.36], [0.98, 1.48]], [M.MARBLE, M.GOLD, M.STONE, M.GOLD, M.GOLD], 32);
  flute(b, 0, 0, 1.4, 3.5, 0.96, 0.72, 20);
  b.lathe([[0.84, 2.36], [0.97, 2.43], [0.97, 2.55], [0.84, 2.62]], [M.GOLD, M.STONE, M.GOLD], 32);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * TAU) / 8, sn = Math.sin(a), cs = Math.cos(a); b.octa([sn * 0.97, 2.49, cs * 0.97], [0.08, 0.1, 0.08], M.GEM), b.box([sn * 0.95, 1.86, cs * 0.95], [0.1, 0.34, 0.05], M.GOLD, a, 0.02), b.octa([sn * 1.0, 1.86, cs * 1.0], [0.07, 0.26, 0.05], M.GEM); }
  for (const s of [1, -1]) { const k = new Builder(); banner(k, 0, 3.36, 0.84, 0.3, 1.5), b.add(k, [0, 0, 0], 1, s > 0 ? 0 : Math.PI); }
  b.lathe([[0.72, 3.4], [0.86, 3.5], [0.8, 3.58], [1.2, 3.92], [1.32, 3.98], [1.32, 4.14], [1.2, 4.2], [1.06, 4.2], [1.0, 4.12], [0.5, 4.1], [0.42, 4.24], [0, 4.26]], [M.GOLD, M.GOLD, M.MARBLE, M.GOLD, M.GOLD, M.GOLD, M.STONE, M.GOLD, M.MARBLE, M.GOLD, M.GOLD], 16);
  for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16, sn = Math.sin(a), cs = Math.cos(a), big = !(i & 1); crystal(b, [sn * 1.22, 4.12, cs * 1.22], [sn * 0.42, 1, cs * 0.42], big ? 0.7 : 0.36, big ? 0.075 : 0.05, M.GOLD, 5, i); if (big) b.octa([sn * 1.31, 4.06, cs * 1.31], [0.07, 0.09, 0.07], M.GEM); }
  // 초승달: 가운데가 두껍고 끝으로 갈수록 뾰족하다
  const cy = 5.72, nu = 13, nv = 44, s0 = b.nv, is = b.ni;
  b.part();
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const t = (j / nv) * 2 - 1, an = t * 2.35, w = 0.24 * Math.cos(t * Math.PI * 0.5) ** 0.75 + 0.006, R = 1.5 - 0.16 * t * t, q = (i * TAU) / (nu - 1), r = R + Math.cos(q) * w;
    b.vtx([Math.sin(an) * r, cy - Math.cos(an) * r, Math.sin(q) * w * 0.62], i / (nu - 1), j / nv, M.GOLD);
  }
  b.grid(b.base, nu, nv + 1, true), b.smoothNormals(is, nu);
  for (const s of [1, -1]) for (let i = -3; i <= 3; i++) { const an = i * 0.42, r = 1.5 - 0.02 * i * i; b.octa([Math.sin(an) * r, cy - Math.cos(an) * r, s * (0.15 - 0.012 * i * i)], [0.075, 0.1, 0.05], M.GEM); }
  b.octa([0, cy + 0.18, 0], [0.82, 1.55, 0.82], M.FLOAT);
  return b;
}
/** 본진 수정 둘레를 도는 금빛 고리 */
function buildHalo() {
  const b = new Builder(), M = MAT;
  b.lathe([[0.95, -0.03], [1.0, -0.045], [1.05, -0.03], [1.05, 0.03], [1.0, 0.045], [0.95, 0.03], [0.95, -0.03]], M.GOLD, 72);
  for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; b.octa([Math.sin(a), 0, Math.cos(a)], i % 3 ? [0.05, 0.06, 0.05] : [0.085, 0.14, 0.085], i % 3 ? M.GOLD : M.GEM); }
  return b;
}
/** 포탈의 고리: 뒤로 기울어 떠 있다. PORT_TILT 는 기운 정도, PORT_HOME 은 집에 놓인 것의 크기 */
const PORT_TILT = 0.52, PORT_HOME = 0.8, PORT_R = 1.1;
function portalBase(b, x, z, s, no) {
  const M = MAT, at = [x, 0, z];
  b.lathe([[1.42, -0.12], [1.42, 0.03], [1.36, 0.08], [1.12, 0.08], [1.08, 0.05], [0.86, 0.05], [0.82, 0.075], [0, 0.075]].map(([r, y]) => [r * s, y]), [M.MARBLE, M.GOLD, M.STONE, M.GOLD, M.STONE, M.GOLD, M.MOON], 40, 1, at);
  for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; b.octa([x + Math.sin(a) * 1.24 * s, 0.085, z + Math.cos(a) * 1.24 * s], i % 3 ? [0.035, 0.025, 0.035] : [0.085 * s, 0.045, 0.085 * s], i % 3 ? M.GOLD : M.GEM); }
  for (let i = 0; i <= no; i++) b.octa([x + (i - no / 2) * 0.3 * s, 0.09, z + 1.0 * s], [0.07 * s, 0.03, 0.11 * s], M.GOLD); // 위에서부터 하나, 둘, 셋: 집의 단과 거점의 단이 짝을 이룬다
}
function buildPortal() {
  const b = new Builder(), k = new Builder(), M = MAT, R = PORT_R;
  k.lathe([[R, -0.05], [R + 0.05, -0.1], [R + 0.09, -0.075], [R + 0.17, -0.075], [R + 0.21, -0.1], [R + 0.26, -0.04], [R + 0.26, 0.04], [R + 0.21, 0.1], [R + 0.17, 0.075], [R + 0.09, 0.075], [R + 0.05, 0.1], [R, 0.05], [R, -0.05]], [M.GOLD, M.GOLD, M.MARBLE, M.GOLD, M.GOLD, M.STONE, M.GOLD, M.GOLD, M.MARBLE, M.GOLD, M.GOLD, M.GOLD], 72);
  for (let i = 0; i < 16; i++) for (const y of [0.085, -0.085]) { const a = (i * TAU) / 16; k.octa([Math.sin(a) * (R + 0.13), y, Math.cos(a) * (R + 0.13)], i & 1 ? [0.03, 0.03, 0.03] : [0.065, 0.045, 0.065], i & 1 ? M.GOLD : M.GEM); }
  // 바깥의 갈퀴: 위의 셋은 관처럼 크고, 나머지는 작다. 위쪽이 -z 다
  for (let i = 0; i < 8; i++) {
    const a = Math.PI + ((i > 4 ? i - 8 : i) * TAU) / 8, up = i === 0 ? 1 : i === 1 || i === 7 ? 0.62 : 0.4, d = [Math.sin(a), 0, Math.cos(a)];
    crystal(k, V.mul(d, R + 0.2), d, 0.62 * up, 0.1 * (0.6 + up * 0.4), M.GOLD, 5, i);
    for (const s of [-1, 1]) { const e = a + s * 0.13; crystal(k, [Math.sin(e) * (R + 0.2), 0, Math.cos(e) * (R + 0.2)], [Math.sin(e + s * 0.5), 0, Math.cos(e + s * 0.5)], 0.36 * up, 0.05, M.GOLD, 5, i); }
  }
  k.octa([0, 0.1, -(R + 0.17)], [0.13, 0.09, 0.2], M.GEM);
  for (const v of k.v) (v.p = V.rx(v.p, Math.PI / 2 - PORT_TILT)), (v.n = V.rx(v.n, Math.PI / 2 - PORT_TILT));
  b.add(k, [0, 0, 0]);
  return b;
}
/** 무너진 타워의 밑동과 돌무더기 */
function buildRuin() {
  const b = new Builder(), M = MAT;
  meshSeed = 3307;
  b.lathe([[1.38, -0.1], [1.38, 0.16], [1.28, 0.24], [1.0, 0.27], [0, 0.27]], [M.MARBLE, M.GOLD, M.STONE, M.STONE], 8);
  flute(b, 0.1, -0.1, 0.24, 0.62, 0.62, 0.58, 14, true);
  for (let i = 0; i < 26; i++) { const a = mrnd(0, TAU), r = mrnd(0.5, 1.6), s = mrnd(0.08, 0.26); b.box([Math.sin(a) * r, s * 0.6 + (r < 1.2 ? 0.25 : 0), Math.cos(a) * r], [s, s * 0.7, s * 0.85], i % 4 ? M.MARBLE : M.GOLD, mrnd(0, 3), s * 0.15); }
  for (let i = 0; i < 7; i++) { const a = mrnd(0, TAU), r = mrnd(0.4, 1.4); crystal(b, [Math.sin(a) * r, 0.15, Math.cos(a) * r], [mrnd(-1, 1), mrnd(0.2, 1), mrnd(-1, 1)], mrnd(0.3, 0.6), mrnd(0.06, 0.11), M.CRYSTAL, 5, i); }
  return b;
}

/** 세로 홈을 판 대리석 기둥. broken 이면 위가 비스듬히 부러져 있다 */
function flute(b, x, z, y0, y1, r0, r1, n = 14, broken = false) {
  b.part();
  const is = b.ni, s = b.nv, nu = n * 4 + 1, nv = 6;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = (TAU * i) / (nu - 1), t = j / (nv - 1), r = mix(r0, r1, t) * (1 - 0.055 * Math.abs(Math.sin((a * n) / 2)));
      const top = broken ? y1 + 0.42 * Math.sin(a + 0.6) + 0.16 * Math.sin(a * 5) : y1;
      b.vtx([x + Math.sin(a) * r, mix(y0, top, t), z + Math.cos(a) * r], i / (nu - 1), t, MAT.MARBLE);
    }
  b.grid(s, nu, nv), b.smoothNormals(is, nu);
  if (!broken) return;
  const c = [x, y1 - 0.12, z], e = s + (nv - 1) * nu;
  for (let i = 0; i < nu - 1; i += 2) b.facet(b.v[e + i].p, b.v[e + Math.min(i + 2, nu - 1)].p, c, MAT.STONE);
}
function banner(b, x, top, z, w, len) {
  const rows = 9, s0 = b.nv;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= 4; i++) {
      const u = i / 2 - 1, v = j / rows, y = top - v * len * (1 - 0.16 * Math.abs(u) * v);
      b.vtx([x + u * w, y, z + 0.05 * Math.sin(u * 3 + v * 4)], u, 1 - v * 2, MAT.BANNER, 9, 1, V.norm([0.1 * Math.cos(u * 3 + v * 4), 0, 1]));
    }
  b.grid(s0, 5, rows + 1, true);
  b.box([x, top + 0.05, z], [w + 0.14, 0.05, 0.05], MAT.GOLD);
  for (const s of [-1, 1]) b.octa([x + s * (w + 0.2), top + 0.05, z], [0.09, 0.09, 0.09], MAT.GOLD);
}
/** 무너진 벽 하나: 받침, 금띠, 새김판, 들쭉날쭉한 윗돌, 양 끝의 기둥 */
function brokenWall(b, w) {
  const M = MAT, long = w.hd > w.hw, L = Math.max(w.hw, w.hd), T = Math.min(w.hw, w.hd), yaw = long ? Math.PI / 2 : 0;
  const k = new Builder();
  k.box([0, 0.06, 0], [L + 0.06, 0.14, T + 0.06], M.STONE, 0, 0.04);
  k.box([0, 0.56, 0], [L - 0.05, 0.38, T - 0.05], M.MARBLE);
  k.box([0, 0.27, 0], [L - 0.02, 0.035, T - 0.02], M.GOLD);
  k.box([0, 0.93, 0], [L - 0.02, 0.035, T - 0.02], M.GOLD);
  // 윗돌: 부러진 높이가 제각각이다
  const n = Math.round((L * 2) / 0.72), step = (L * 2 - 0.9) / n;
  for (let i = 0; i < n; i++) {
    const h = [0.17, 0.3, 0.09, 0.24, 0.14, 0.32, 0.05][(i * 3 + Math.round(Math.abs(w.x) + (w.z > 0 ? 2 : 0))) % 7];
    k.box([-L + 0.45 + step * (i + 0.5), 0.96 + h, 0], [step / 2 - 0.015, h, T - 0.07], M.MARBLE, mrnd(-0.03, 0.03), h > 0.12 ? 0.04 : 0);
  }
  for (const s of [-1, 1]) {
    // 긴 면의 새김판
    const panels = Math.max(1, Math.round((L * 2 - 0.9) / 1.15)), pw = (L * 2 - 1.0) / panels;
    for (let i = 0; i < panels; i++) {
      const x = -L + 0.5 + pw * (i + 0.5), z = s * (T - 0.035), h = pw / 2 - 0.09;
      for (const q of [-1, 1]) k.box([x, 0.6 + q * 0.22, z], [h, 0.016, 0.014], M.GOLD), k.box([x + q * h, 0.6, z], [0.016, 0.236, 0.014], M.GOLD);
      const st = new Builder();
      st.star([0, 0, 0], 0.15, 0.17, 0.05, M.GOLD, 0);
      k.add(st, [x, 0.6, z + s * 0.005], 1, s > 0 ? 0 : Math.PI);
    }
    // 끝기둥
    const x = s * (L - 0.24), r = T * 0.98;
    k.box([x, 0.62, 0], [0.24, 0.62, r], M.MARBLE, 0, 0.05);
    k.box([x, 1.3, 0], [0.31, 0.075, r + 0.07], M.MARBLE, 0, 0.035);
    k.box([x, 1.43, 0], [0.2, 0.07, r * 0.66], M.STONE, 0, 0.03);
    k.octa([x, 1.72, 0], [0.13, 0.24, 0.13], M.GEM);
    const at = V.add(V.ry([x, 1.72, 0], yaw), [w.x, 0, w.z]);
    LAMPS.push([at[0], at[1], at[2], 0.7]);
  }
  // 둘레에 떨어진 돌조각
  for (let i = 0; i < 9; i++) {
    const s = mrnd(0.05, 0.14), side = i & 1 ? 1 : -1;
    k.box([mrnd(-L, L), s * 0.6, side * (T + mrnd(0.12, 0.4))], [s, s * 0.7, s * 0.8], i % 3 ? M.MARBLE : M.STONE, mrnd(0, 3), s * 0.2);
  }
  b.add(k, [w.x, 0, w.z], 1, yaw);
}
/** 떠도는 조각섬: 깨진 바닥돌과 바위 뿌리, 부러진 기둥이나 수정 */
function islet(b, x, y, z, r, kind) {
  const M = MAT, n = 11, top = [], mid = [], low = [];
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n, k = r * mrnd(0.8, 1.12);
    top.push([x + Math.sin(a) * k, y, z + Math.cos(a) * k]);
    mid.push([x + Math.sin(a) * k * 0.95, y - 0.5 - mrnd(0, 0.3), z + Math.cos(a) * k * 0.95]);
    low.push([x + Math.sin(a) * k * 0.5, y - r * mrnd(0.9, 1.3), z + Math.cos(a) * k * 0.5]);
  }
  const tip = [x + mrnd(-0.3, 0.3), y - r * 2.1, z];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.facet(top[i], top[j], [x, y + 0.02, z], M.MARBLE);
    b.facet(top[j], top[i], mid[i], M.GOLD), b.facet(top[j], mid[i], mid[j], M.STONE);
    b.facet(mid[j], mid[i], low[i], M.ROCK), b.facet(mid[j], low[i], low[j], M.ROCK), b.facet(low[j], low[i], tip, M.ROCK);
  }
  if (kind) {
    flute(b, x - r * 0.25, z - r * 0.1, y, y + mrnd(1.4, 2.4), 0.42, 0.38, 12, true);
    b.lathe([[0.6, y], [0.6, y + 0.16], [0.46, y + 0.26]], [M.MARBLE, M.GOLD], 12, 1, [x - r * 0.25, 0, z - r * 0.1]);
  } else for (let i = 0; i < 4; i++) crystal(b, [x + mrnd(-0.5, 0.5), y - 0.05, z + mrnd(-0.5, 0.5)], [mrnd(-0.5, 0.5), 1, mrnd(-0.4, 0.4)], mrnd(0.7, 1.6), mrnd(0.12, 0.2), M.CRYSTAL, 6, i * 1.7);
}

/** 맵 안의 기둥: 홈을 판 대리석 몸에 금 고리, 꼭대기에 달빛 수정 */
function buildColumn() {
  const b = new Builder(), M = MAT;
  b.lathe([[0.76, 0], [0.76, 0.16], [0.7, 0.23], [0.62, 0.32]], [M.MARBLE, M.GOLD, M.STONE], 8);
  flute(b, 0, 0, 0.32, 1.2, 0.5, 0.44, 12);
  b.lathe([[0.52, 0.32], [0.56, 0.38], [0.5, 0.45]], M.GOLD, 24);
  b.lathe([[0.45, 1.12], [0.52, 1.18], [0.47, 1.25], [0.66, 1.42], [0.7, 1.45], [0.7, 1.55], [0.57, 1.6], [0, 1.6]], [M.GOLD, M.GOLD, M.MARBLE, M.GOLD, M.GOLD, M.STONE, M.MARBLE], 8);
  b.octa([0, 2.0, 0], [0.24, 0.42, 0.24], M.GEM);
  for (let i = 0; i < 4; i++) b.octa([Math.sin((i * TAU) / 4 + 0.39) * 0.5, 1.72, Math.cos((i * TAU) / 4 + 0.39) * 0.5], [0.075, 0.17, 0.075], M.GOLD);
  return b;
}

/** 달풀 한 포기: 유리처럼 비치는 가는 잎 */
function buildReed() {
  const b = new Builder();
  meshSeed = 5511;
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39996, r = 0.62 * Math.sqrt(i / 40), h = mrnd(0.75, 1.3) * (1 - 0.18 * r), lean = 0.1 + r * 0.5 + mrnd(0, 0.16), la = a + mrnd(-0.5, 0.5), w = mrnd(0.03, 0.052), n = 5, s = b.nv;
    const x0 = Math.sin(a) * r, z0 = Math.cos(a) * r, dx = Math.sin(la), dz = Math.cos(la);
    for (let j = 0; j <= n; j++) {
      const t = j / n, k = t * t * lean * h, hw = w * (1 - t ** 1.6) + 0.002, px = x0 + dx * k, pz = z0 + dz * k, y = h * t * (1 - 0.16 * t * lean);
      const nn = V.norm([dx * 0.8, 0.45, dz * 0.8]);
      b.vtx([px + dz * hw, y, pz - dx * hw], -1, t, MAT.REED, 9, 0.35 + 0.65 * t, V.norm([nn[0] + dz * 0.5, nn[1], nn[2] - dx * 0.5]));
      b.vtx([px - dz * hw, y, pz + dx * hw], 1, t, MAT.REED, 9, 0.35 + 0.65 * t, V.norm([nn[0] - dz * 0.5, nn[1], nn[2] + dx * 0.5]));
    }
    b.grid(s, 2, n + 1);
  }
  return b;
}
/** 달풀이 심긴 자리 */
const REEDS = (() => {
  const out = [];
  for (const g of BUSHES) {
    const st = 0.86;
    let k = 0;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const x = (i + (j & 1) * 0.5) * st, z = j * st * 0.866;
      if (Math.hypot(x, z) > g.r - 0.3) continue;
      k++;
      out.push({ x: g.x + x + 0.16 * Math.sin(k * 7.1 + g.x), z: g.z + z + 0.16 * Math.sin(k * 4.7 + g.z), yaw: (k * 2.4) % TAU, s: 0.92 + 0.2 * Math.abs(Math.sin(k * 3.3)), seed: (k * 0.37 + Math.abs(g.x) * 0.13) % 1 });
    }
  }
  return out;
})();
/** 유리를 받치는 금살 하나. 길이는 가운데 구멍에서 우물의 테두리까지 */
function buildRib() {
  const b = new Builder();
  b.box([0, 0, 0], [0.05, 0.045, (WELL_R - HOLE_R) / 2 - 0.08], MAT.GOLD, 0, 0.02);
  return b;
}
/** 모래시계가 지나는 구멍의 금테 */
function buildCollar() {
  const b = new Builder(), M = MAT;
  b.lathe([[HOLE_R, -0.1], [HOLE_R, 0.02], [HOLE_R + 0.05, 0.045], [HOLE_R + 0.15, 0.045], [HOLE_R + 0.2, 0], [HOLE_R + 0.17, -0.1]], [M.GOLD, M.GOLD, M.GOLD, M.GOLD, M.STONE], 96);
  for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16; b.octa([Math.sin(a) * (HOLE_R + 0.1), 0.045, Math.cos(a) * (HOLE_R + 0.1)], i & 1 ? [0.03, 0.02, 0.03] : [0.05, 0.03, 0.05], i & 1 ? M.GOLD : M.GEM); }
  return b;
}
