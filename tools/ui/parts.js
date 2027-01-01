// 화면 부품의 도면. 캔버스에 흰색으로 그린 모양을 bake.html 이 3D로 깎는다.
// 자리는 화면 px (1600 x 900 기준), 원점은 그림 한가운데, y 는 아래쪽. css/style.css 의 자리와 짝을 이룬다.
'use strict';
const ONE = 50; // 장면의 1.0 = 화면 50px
const PARTS = {}, SHEETS = {};
const VIOL = [0.075, 0.014, 0.27], BLUE = [0.02, 0.085, 0.46], RED = [0.42, 0.016, 0.035], AMBER = [0.34, 0.1, 0.008];
const HOT = { viol: [0.72, 0.5, 1], blue: [0.35, 0.68, 1], red: [1, 0.32, 0.2], amber: [1, 0.62, 0.14] };

// ---------------------------------------------------------------- 그리는 도구
const poly = (g, pts) => { g.beginPath(), pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))), g.closePath(); };
/** 네 귀를 딴 네모 */
const cut = (g, x, y, w, h, c, cy = c) => poly(g, [[x + c, y], [x + w - c, y], [x + w, y + cy], [x + w, y + h - cy], [x + w - c, y + h], [x + c, y + h], [x, y + h - cy], [x, y + cy]]);
/** 네 귀가 안으로 둥글게 파인 네모 */
const bay = (g, x, y, w, h, r) => { g.beginPath(), g.moveTo(x + r, y), g.lineTo(x + w - r, y), g.arc(x + w, y, r, Math.PI, Math.PI / 2, true), g.lineTo(x + w, y + h - r), g.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true), g.lineTo(x + r, y + h), g.arc(x, y + h, r, 0, -Math.PI / 2, true), g.lineTo(x, y + r), g.arc(x, y, r, Math.PI / 2, 0, true), g.closePath(); };
const ring = (g, x, y, r) => { g.beginPath(), g.arc(x, y, r, 0, 7); };
const dia = (g, x, y, a, b = a) => poly(g, [[x, y - b], [x + a, y], [x, y + b], [x - a, y]]);
/** n 갈래 별. 안쪽으로 굽은 변 */
const star = (g, x, y, R, r, n = 4, turn = 0) => { g.beginPath(); for (let i = 0; i <= n; i++) { const a = turn + (i / n) * Math.PI * 2 - Math.PI / 2, m = a - Math.PI / n, X = x + Math.cos(a) * R, Y = y + Math.sin(a) * R; if (!i) g.moveTo(X, Y); else g.quadraticCurveTo(x + Math.cos(m) * r, y + Math.sin(m) * r, X, Y); } g.closePath(); };
/** 지금 길을 따라 구슬을 꿴다 */
const beads = (g, size, gap) => { g.save(), g.setLineDash([0, gap]), (g.lineCap = 'round'), (g.lineWidth = size), g.stroke(), g.restore(); };
const line = (g, w, ...pts) => { g.beginPath(), pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))), (g.lineWidth = w), (g.lineCap = 'round'), (g.lineJoin = 'round'), g.stroke(); };
/** 양 끝이 가늘어지는 선 */
const taper = (g, x0, x1, y, w) => poly(g, [[x0, y], [(x0 + x1) / 2, y - w / 2], [x1, y], [(x0 + x1) / 2, y + w / 2]]);
const text = (g, s, x, y, size, font = '800 %px NM', gap = 0, fat = 0) => { (g.font = font.replace('%', size)), (g.textAlign = 'center'), (g.textBaseline = 'middle'), (g.letterSpacing = gap + 'px'), g.fillText(s, x + gap / 2, y); if (fat) (g.lineWidth = fat), (g.lineJoin = 'round'), g.strokeText(s, x + gap / 2, y); };
const erase = (g, f) => { g.save(), (g.globalCompositeOperation = 'destination-out'), f(), g.restore(); };

/** 두건 쓴 그림자. 크기 s 가 반높이 */
function hood(g, x, y, s) {
  g.save(), g.translate(x, y), g.scale(s, s), g.beginPath();
  for (const m of [1, -1]) {
    g.moveTo(0, -1.02);
    g.bezierCurveTo(0.3 * m, -0.86, 0.5 * m, -0.5, 0.48 * m, -0.08), g.bezierCurveTo(0.7 * m, 0.04, 0.96 * m, 0.34, 1.0 * m, 0.86);
    g.lineTo(0.72 * m, 0.7), g.lineTo(0.52 * m, 0.96), g.lineTo(0.26 * m, 0.76), g.lineTo(0, 1.02), g.closePath();
  }
  g.fill();
  erase(g, () => { g.beginPath(), g.moveTo(0, -0.7), g.bezierCurveTo(0.24, -0.5, 0.34, -0.18, 0.2, 0.14), g.quadraticCurveTo(0.08, 0.24, 0, 0.32), g.quadraticCurveTo(-0.08, 0.24, -0.2, 0.14), g.bezierCurveTo(-0.34, -0.18, -0.24, -0.5, 0, -0.7), g.fill(); (g.lineWidth = 0.055), (g.lineCap = 'round'); for (const m of [1, -1]) g.beginPath(), g.moveTo(0.3 * m, 0.3), g.quadraticCurveTo(0.5 * m, 0.46, 0.56 * m, 0.78), g.stroke(); });
  g.restore();
}
const eyes = (g, x, y, s) => { for (const m of [1, -1]) poly(g, [[x + 0.05 * s * m, y - 0.12 * s], [x + 0.2 * s * m, y - 0.24 * s], [x + 0.16 * s * m, y - 0.1 * s]]), g.fill(); };

// ---------------------------------------------------------------- 시작 버튼: 메달과 화살 판
const playPlate = (g) => poly(g, [[-150, -43], [10, -43], [26, -52], [43, -57], [60, -52], [76, -43], [166, -43], [210, -3], [166, 37], [76, 37], [60, 46], [43, 51], [26, 46], [10, 37], [-150, 37]]);
const play = (hot) => ({
  w: 440, h: 140, D: 0.27, k: 0.8, floor: 20, puff: 0.15, ring: 1, tint: hot ? [0.42, 0.1, 1.5] : [0.17, 0.035, 0.66], hot: HOT.viol, glow: hot ? 0.42 : 0.12, fine: 3, soft: 3, bloom: hot ? 0.26 : 0.14, top: 0.7, gold: [1.35, 0.2], second: [1.6, 0.1, 27],
  discs: [{ x: -153, y: -3, r: 61, z: 0.14, k: 1.12, D: 0.42, floor: 20 }],
  gems: [[-153, -61, 6.5, 8], [-153, 55, 6.5, 8], [-211, -3, 6.5, 8], [178, -3, 9, 12], [43, -46, 7, 7], [43, 40, 7, 7]],
  draw: {
    plate: (g) => (playPlate(g), g.fill()),
    gold(g) {
      text(g, '대전 시작', 43, 0, 44, '800 %px NM', 4, 2.4);
      hood(g, -153, -1, 28);
      ring(g, -153, -3, 40), beads(g, 3.6, 7.18);
      for (const s of [-1, 1]) star(g, 43 + s * 116, -3, 10, 2), g.fill();
    },
    second: (g) => eyes(g, -153, 0, 28),
  },
});
(PARTS.play = play(false)), (PARTS.playhot = play(true));
SHEETS.play = { parts: ['play', 'playhot'], cols: 1 };
// ---------------------------------------------------------------- 아이콘 스물두 개
// 차례는 js/hud.js 의 ICON 과 같다: 유닛 다섯의 스킬과 궁극기, 집합, 귀환, 금화, 영혼, 원판, 균열, 강화 넷(방어, 공격, 회복, 이동), 점멸, 회복
const at = (g, x, y, a, f, k = 1) => (g.save(), g.translate(x, y), g.rotate(a), g.scale(k, k), f(), g.restore());
const TEAL = [0.008, 0.13, 0.17], ROSE = [0.3, 0.01, 0.1], GREEN = [0.012, 0.17, 0.04];
Object.assign(HOT, { teal: [0.42, 1, 0.92], rose: [1, 0.34, 0.58], green: [0.5, 1, 0.45] });
const blade = (g, L, w) => (poly(g, [[-w, 0], [-w * 0.9, -L * 0.76], [0, -L], [w * 0.9, -L * 0.76], [w, 0]]), g.fill());
const hilt = (g, w, n = 17) => (poly(g, [[-w * 2.7, 1], [-w * 1.4, 4], [0, -3], [w * 1.4, 4], [w * 2.7, 1], [w * 1.8, 10], [0, 8], [-w * 1.8, 10]]), g.fill(), line(g, w * 0.95, [0, 8], [0, n]), dia(g, 0, n + 4, w * 0.95), g.fill());
/** 휘어진 단검. 끝이 위로 */
const fang = (g, L, w) => { g.beginPath(), g.moveTo(-w, 0), g.quadraticCurveTo(-w * 2.1, -L * 0.55, w * 0.9, -L), g.quadraticCurveTo(w * 0.7, -L * 0.5, w * 0.9, 0), g.closePath(), g.fill(); };
const buckler = (g, x, y, k) => { g.beginPath(), g.moveTo(x, y - 34 * k), g.quadraticCurveTo(x + 14 * k, y - 26 * k, x + 29 * k, y - 26 * k), g.quadraticCurveTo(x + 31 * k, y + 14 * k, x, y + 38 * k), g.quadraticCurveTo(x - 31 * k, y + 14 * k, x - 29 * k, y - 26 * k), g.quadraticCurveTo(x - 14 * k, y - 26 * k, x, y - 34 * k), g.closePath(); };
const moon = (g, x, y, R, d, k = 0.86) => { ring(g, x, y, R), g.fill(), erase(g, () => (ring(g, x + d[0], y + d[1], R * k), g.fill())); };
const flame = (g, x, y, k) => { g.beginPath(), g.moveTo(x + 2 * k, y - 34 * k), g.bezierCurveTo(x + 4 * k, y - 16 * k, x + 24 * k, y - 10 * k, x + 22 * k, y + 10 * k), g.bezierCurveTo(x + 20 * k, y + 30 * k, x - 20 * k, y + 30 * k, x - 22 * k, y + 8 * k), g.bezierCurveTo(x - 23 * k, y - 4 * k, x - 12 * k, y - 8 * k, x - 12 * k, y - 20 * k), g.bezierCurveTo(x - 4 * k, y - 16 * k, x - 3 * k, y - 26 * k, x + 2 * k, y - 34 * k), g.closePath(), g.fill(); };
const heart = (g, x, y, k) => { g.beginPath(), g.moveTo(x, y + 28 * k); for (const m of [1, -1]) g.bezierCurveTo(x + (m > 0 ? 12 : -38) * k, y + (m > 0 ? 16 : -4) * k, x + (m > 0 ? 38 : -26) * k, y + (m > 0 ? -4 : -36) * k, x + (m > 0 ? 30 : 0) * k, y + (m > 0 ? -18 : -14) * k), m > 0 && g.bezierCurveTo(x + 22 * k, y - 34 * k, x + 6 * k, y - 28 * k, x, y - 14 * k), m > 0 && g.moveTo(x, y + 28 * k); g.fill(); };
const chev = (g, x, y, k, w) => line(g, w, [x - 7 * k, y - 13 * k], [x + 7 * k, y], [x - 7 * k, y + 13 * k]);
const wake = (g, list) => list.forEach(([x0, x1, y, w]) => (taper(g, x0, x1, y, w), g.fill()));
const ico = (tint, hot, draw, o = {}) => ({ part: 1, w: 96, h: 96, px: 2, fine: 3, soft: 2, floor: 1, bloom: 0.26, exp: 1.02, tint, hot: HOT[hot], glow: 1.35, gold: [1.25, 0.12], steel: [1.1, 0.17], cloth: [0.8, 0.14], light: 0.1, draw: Object.fromEntries(Object.entries(draw).map(([k, f]) => [k, (g) => (g.scale(1.07, 1.07), f(g))])), ...o });
const ICONS = [
  // 세라포트: 방패 돌진
  ico(AMBER, 'amber', {
    second: (g) => (buckler(g, 9, 0, 0.92), g.fill()),
    gold: (g) => { buckler(g, 9, 0, 0.98), (g.lineWidth = 7), (g.lineJoin = 'round'), g.stroke(), star(g, 9, -2, 17, 5), g.fill(); },
    light: (g) => wake(g, [[-46, -10, -21, 6], [-48, -16, -2, 8], [-44, -6, 18, 6]]),
  }, { gems: [[9, -2, 5, 7]], steel: [0.6, 0.12], pattern: 3 }),
  // 성벽 강림: 땅에 꽂히는 검과 퍼지는 충격
  ico(AMBER, 'amber', {
    second: (g) => at(g, 0, -13, Math.PI, () => blade(g, 48, 7.5)),
    gold: (g) => at(g, 0, -15, Math.PI, () => hilt(g, 8, 19)),
    light(g) { for (const [r, w] of [[17, 4.5], [31, 3.6]]) g.beginPath(), g.ellipse(0, 27, r, r * 0.34, 0, 0.1, Math.PI - 0.1), (g.lineWidth = w), (g.lineCap = 'round'), g.stroke(); for (const [x, y, a, L] of [[-24, 18, -0.75, 19], [24, 18, 0.75, 19], [-36, 21, -1.15, 11], [36, 21, 1.15, 11]]) at(g, x, y, a, () => (poly(g, [[-3.4, 0], [0, -L], [3.4, 0]]), g.fill())); },
  }, { gems: [[0, -14, 5, 6]] }),
  // 블레이드러너: 초승달 베기
  ico(BLUE, 'blue', {
    light: (g) => moon(g, -4, 1, 39, [13, -9], 0.94),
    second: (g) => at(g, -2, 20, 0.62, () => fang(g, 56, 7)),
    gold: (g) => at(g, -3, 21, 0.62, () => hilt(g, 6, 15)),
  }),
  // 천 개의 잔광
  ico(BLUE, 'blue', {
    light: (g) => [-1.1, -0.62, 0.62, 1.1, 0].forEach((a, i) => at(g, 0, 0, a, () => (taper(g, -45, 45, 0, i === 4 ? 4 : 6), g.fill()))),
    second: (g) => [-1, 1].forEach((m) => at(g, m * 17, 20, m * -0.72, () => fang(g, 54, 6 * 1))),
    gold: (g) => [-1, 1].forEach((m) => at(g, m * 18, 21, m * -0.72, () => hilt(g, 5, 13))),
  }),
  // 아카르칸: 룬 결계
  ico(VIOL, 'viol', {
    gold: (g) => { g.beginPath(), g.ellipse(0, 18, 38, 19, 0, 0, 7), (g.lineWidth = 5.5), g.stroke(); },
    light: (g) => { for (const [x, y, a, L, w] of [[0, 21, 0, 62, 8.5], [-13, 24, -0.36, 46, 6.4], [13, 24, 0.36, 46, 6.4], [-24, 21, -0.78, 27, 4.8], [24, 21, 0.78, 27, 4.8]]) at(g, x, y, a, () => (poly(g, [[-w * 0.62, 0], [-w, -L * 0.6], [0, -L], [w, -L * 0.6], [w * 0.62, 0]]), g.fill())); },
  }, { light: 0.2, bloom: 0.3 }),
  // 별의 심판: 별에서 쏟아지는 빛기둥
  ico(VIOL, 'viol', {
    light: (g) => (poly(g, [[-6, -14], [6, -14], [15, 46], [-15, 46]]), g.fill(), [-1, 1].forEach((m) => (poly(g, [[m * 13, -6], [m * 16, -7], [m * 31, 44], [m * 25, 45]]), g.fill()))),
    gold: (g) => { star(g, 0, -17, 29, 6), g.fill(), star(g, 0, -17, 17, 5, 4, Math.PI / 4), g.fill(), ring(g, 0, -17, 21), (g.lineWidth = 3), g.stroke(); },
  }, { gems: [[0, -17, 6, 8]], pattern: 1 }),
  // 스타스톰: 관통 표창
  ico(TEAL, 'teal', {
    light: (g) => at(g, 0, 0, -0.62, () => (taper(g, -58, 8, 0, 11), g.fill(), taper(g, -46, 0, -11, 4), g.fill(), taper(g, -46, 0, 11, 4), g.fill(), taper(g, 10, 54, 0, 4), g.fill())),
    second: (g) => (star(g, 9, -7, 35, 8, 4, 0.32), g.fill(), erase(g, () => (ring(g, 9, -7, 5), g.fill()))),
    gold: (g) => (ring(g, 9, -7, 9.5), (g.lineWidth = 5), g.stroke()),
  }, { gems: [[9, -7, 5, 5]] }),
  // 유성 표창: 꼬리를 끄는 커다란 별
  ico(TEAL, 'teal', {
    light: (g) => { for (const [d, L, w] of [[0, 78, 20], [-14, 58, 9], [14, 58, 9]]) at(g, 12, 12, -0.785, () => (poly(g, [[d - w / 2, 0], [d * 1.5, -L], [d + w / 2, 0]]), g.fill())); },
    second: (g) => (star(g, 9, 9, 33, 11, 6, 0.2), g.fill()),
    gold: (g) => (star(g, 9, 9, 20, 6, 6, 0.2), g.fill(), ring(g, 9, 9, 13), (g.lineWidth = 3.4), g.stroke()),
  }, { gems: [[9, 9, 6, 6]] }),
  // 섀도우스트라이커: 그림자 이동
  ico(ROSE, 'rose', {
    plate: (g) => hood(g, 9, 2, 40),
    light(g) { eyes(g, 9, 1, 52); wake(g, [[-46, -14, -17, 7], [-47, -20, 2, 9], [-46, -18, 21, 7]]); },
  }, { cloth: [1.1, 0.24], glow: 1.7 }),
  // 그림자 처형
  ico(ROSE, 'rose', {
    light: (g) => { at(g, 0, 0, 0.79, () => (taper(g, -50, 50, 0, 9), g.fill())), at(g, 0, 0, -0.79, () => (taper(g, -44, 44, 0, 5), g.fill())); },
    second: (g) => at(g, 0, -12, Math.PI, () => blade(g, 52, 8)),
    gold: (g) => at(g, 0, -14, Math.PI, () => hilt(g, 8, 18)),
  }, { gems: [[0, -13, 5, 6]] }),
  // 집합: 네 방향에서 가운데 별로 모인다
  ico(AMBER, 'amber', {
    light: (g) => [0, 1, 2, 3].forEach((i) => at(g, 0, 0, (i * Math.PI) / 2 + Math.PI / 4, () => (line(g, 6, [-9, -37], [0, -27], [9, -37]), line(g, 4, [-6, -47], [0, -41], [6, -47])))),
    gold: (g) => (star(g, 0, 0, 27, 7), g.fill(), ring(g, 0, 0, 17), (g.lineWidth = 3.4), g.stroke()),
  }, { gems: [[0, 0, 7, 7]], pattern: 2 }),
  // 귀환: 빛의 문
  ico(BLUE, 'blue', {
    gold: (g) => { g.beginPath(), g.moveTo(-24, 30), g.lineTo(-24, -6), g.arc(0, -6, 24, Math.PI, 0), g.lineTo(24, 30), (g.lineWidth = 7), (g.lineJoin = 'round'), g.stroke(), line(g, 7, [-33, 33], [33, 33]), star(g, 0, -31, 10, 3), g.fill(); },
    light: (g) => (poly(g, [[0, -20], [15, -1], [6, -1], [6, 25], [-6, 25], [-6, -1], [-15, -1]]), g.fill()),
  }, { pattern: 2 }),
  // 금화
  { w: 96, h: 96, px: 2, fine: 3, soft: 2, D: 0.3, k: 1.05, floor: 24, puff: 0.1, ring: 1, tint: AMBER, hot: HOT.amber, gold: [1.3, 0.15], bloom: 0.08, exp: 1.2, draw: { plate: (g) => (ring(g, 0, 0, 40), g.fill()), gold: (g) => (star(g, 0, 0, 25, 7), g.fill()) } },
  // 영혼
  ico(AMBER, 'amber', {
    light: (g) => (flame(g, 0, 0, 1), erase(g, () => [-1, 1].forEach((m) => (g.beginPath(), g.ellipse(m * 8, 7, 3.6, 5.4, m * 0.3, 0, 7), g.fill())))),
    gold: (g) => (ring(g, 0, 0, 41), (g.lineWidth = 6), g.stroke()),
  }, { light: 0.16, bloom: 0.4 }),
  // 원판
  ico(VIOL, 'viol', {
    gold(g) { ring(g, 0, 0, 39), (g.lineWidth = 7), g.stroke(), ring(g, 0, 0, 12), (g.lineWidth = 5), g.stroke(); for (let i = 0; i < 7; i++) at(g, 0, 0, (i / 7) * Math.PI * 2, () => line(g, 3.4, [0, -13], [0, -37])); },
    light(g) { for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * Math.PI * 2; ring(g, Math.sin(a) * 26, -Math.cos(a) * 26, 5.4), g.fill(); } },
  }, { gems: [[0, 0, 8, 8]] }),
  // 균열
  ico(VIOL, 'viol', {
    light(g) { poly(g, [[2, -43], [9, -20], [5, -14], [14, 4], [8, 10], [3, 43], [-6, 18], [-2, 12], [-13, -6], [-6, -12]]), g.fill(); for (const [r, a, b] of [[30, -0.9, 0.7], [30, 2.2, 3.9]]) g.beginPath(), g.arc(0, 0, r, a, b), (g.lineWidth = 3.6), (g.lineCap = 'round'), g.stroke(); },
    second: (g) => [[-30, -22, -0.7, 15], [31, 21, 2.4, 15], [27, -29, 0.8, 11], [-27, 30, -2.4, 11]].forEach(([x, y, a, L]) => at(g, x, y, a, () => (poly(g, [[0, -L], [L * 0.45, 0], [0, L * 0.6], [-L * 0.45, 0]]), g.fill()))),
  }, { glow: 1.9, light: 0.05, bloom: 0.4, hot: [0.85, 0.5, 1.2] }),
  // 강화: 방어, 공격, 회복, 이동
  ico(BLUE, 'blue', { second: (g) => (buckler(g, 0, -1, 0.9), g.fill()), gold: (g) => (buckler(g, 0, -1, 0.95), (g.lineWidth = 7), (g.lineJoin = 'round'), g.stroke()), light: (g) => (star(g, 0, -2, 17, 5), g.fill()) }, { steel: [0.6, 0.08], light: 0.2 }),
  ico(RED, 'red', { second: (g) => at(g, 0, 13, 0, () => blade(g, 54, 8.5)), gold: (g) => at(g, 0, 14, 0, () => hilt(g, 8.5, 17)), light: (g) => [-1, 1].forEach((m) => at(g, m * 23, 12, m * 0.2, () => (poly(g, [[-4, 0], [0, -34], [4, 0], [0, 10]]), g.fill()))) }),
  ico(GREEN, 'green', { light: (g) => (heart(g, 0, 2, 0.98), erase(g, () => (line(g, 9, [0, -10], [0, 14]), line(g, 9, [-12, 2], [12, 2])))), gold: (g) => (line(g, 5, [0, -9], [0, 13]), line(g, 5, [-11, 2], [11, 2])) }, { light: 0.15 }),
  ico(TEAL, 'teal', { gold: (g) => (chev(g, 5, 0, 1.6, 9), chev(g, 25, 0, 1.6, 9)), light: (g) => (wake(g, [[-46, -8, -18, 6], [-48, -4, 0, 8], [-46, -8, 18, 6]])) }),
  // 점멸: 자리를 건너뛴 별과 두고 온 잔상
  ico(BLUE, 'blue', {
    light(g) { star(g, -26, 25, 19, 5.5), (g.lineWidth = 3.4), (g.lineJoin = 'round'), g.stroke(); at(g, -6, 6, -0.785, () => { for (const [y, l, w] of [[0, 19, 7], [-12, 13, 4.4], [12, 13, 4.4]]) taper(g, -l, l, y, w), g.fill(); }); },
    gold: (g) => (star(g, 16, -15, 31, 8), g.fill()),
  }, { gems: [[16, -15, 6, 8]], light: 0.16 }),
  // 회복: 빛의 십자
  ico(GREEN, 'green', {
    light: (g) => (line(g, 14, [0, -17], [0, 17]), line(g, 14, [-17, 0], [17, 0])),
    gold(g) { ring(g, 0, 0, 36), (g.lineWidth = 6), g.stroke(); for (let i = 0; i < 4; i++) at(g, 0, 0, (i * Math.PI) / 2, () => (star(g, 0, -37, 10, 3), g.fill())); },
  }, { light: 0.2, bloom: 0.32 }),
];
ICONS.forEach((q, i) => (PARTS['ico' + i] = q));
SHEETS.icons = { parts: ICONS.map((q, i) => 'ico' + i), cols: 5, cell: [160, 160], quality: 0.9 };

// ---------------------------------------------------------------- 조작판: 558 x 92. 싸움터를 가리지 않게 한 줄로 낮게 깐다. 자리는 js/hud.js 의 build 와 짝을 이룬다
const CX = (x) => x - 279, CY = (y) => y - 46;
const socket = (g, x, y, w, h, c, lw, out = lw / 2 + 0.3) => { cut(g, CX(x) - out, CY(y) - out, w + out * 2, h + out * 2, c + out * 0.6), (g.lineWidth = lw), (g.lineJoin = 'round'), g.stroke(); };
PARTS.console = {
  w: 558, h: 92, px: 3, fine: 1.5, soft: 2, D: 0.2, k: 0.42, floor: 20, puff: 0.04, ring: 0, tint: [0.05, 0.016, 0.17], hot: HOT.viol, glow: 0.02, gold: [1.5, 0.08], bloom: 0.08, top: 0.8, exp: 1.15,
  discs: [{ x: CX(48), y: CY(46), r: 41, z: 0.08, k: 0.46, D: 0.32, floor: 20 }, { x: CX(385), y: CY(36), r: 23.5, z: 0.02, k: 0.26, D: 0.14, floor: 20 }, ...[0, 1, 2].map((i) => ({ x: CX(440 + 42 * i), y: CY(28), r: 20.5, z: 0.015, k: 0.22, D: 0.14, floor: 20 }))],
  gems: [[CX(551), 0, 4, 6], [CX(413), CY(46), 3.4, 6]],
  draw: {
    plate: (g) => (poly(g, [[-228, -41], [262, -41], [274, -29], [274, 28], [262, 41], [-228, 41]]), g.fill()),
    gold(g) {
      socket(g, 104, 12, 48, 48, 3, 3.6), socket(g, 162, 10, 52, 52, 4, 4), [224, 271, 318].forEach((x) => socket(g, x, 15, 42, 42, 3, 3.4)), socket(g, 104, 68, 298, 11, 2, 2.8);
      line(g, 1.6, [CX(413), CY(14)], [CX(413), CY(38)]), line(g, 1.6, [CX(413), CY(54)], [CX(413), CY(78)]);
    },
  },
};
SHEETS.console = { parts: ['console'], quality: 0.92 };

// ---------------------------------------------------------------- 홈: 양옆 판, 메달, 상대 고르기, 위쪽 시간표
PARTS.panel = {
  w: 372, h: 252, px: 2, fine: 2, soft: 2, D: 0.3, k: 1.05, floor: 20, puff: 0.05, ring: 1, tint: [0.04, 0.012, 0.14], hot: HOT.viol, glow: 0.015, gold: [1.5, 0.07], bloom: 0.08, top: 0.7, exp: 1.15,
  gems: [[-172, 0, 7, 11], [172, 0, 7, 11], [0, -114, 11, 7], [0, 114, 11, 7]],
  draw: {
    plate: (g) => (poly(g, [[-172, -96], [-152, -114], [152, -114], [172, -96], [172, 96], [152, 114], [-152, 114], [-172, 96]]), g.fill()),
    gold(g) { taper(g, -140, 140, -52, 3.4), g.fill(), star(g, 0, -52, 9, 2.4), g.fill(); for (const x of [-1, 1]) for (const y of [-1, 1]) star(g, x * 146, y * 91, 7, 2), g.fill(); },
  },
};
SHEETS.panel = { parts: ['panel'] };
const medal = (glyph) => ({ w: 56, h: 56, px: 4, fine: 2, soft: 2, D: 0.24, k: 0.62, floor: 20, puff: 0.08, ring: 0, tint: VIOL, hot: HOT.viol, glow: 0.16, gold: [1.5, 0.1], bloom: 0.1, draw: { plate: (g) => (ring(g, 0, 0, 24), g.fill()), gold: glyph } });
PARTS.medal0 = medal((g) => (line(g, 4.6, [0, -9], [0, 9]), line(g, 4.6, [-9, 0], [9, 0])));
PARTS.medal1 = medal((g) => { g.beginPath(), g.arc(0, -4.5, 6, -2.9, 0.75), g.quadraticCurveTo(0, 2, 0, 4), (g.lineWidth = 4.2), (g.lineCap = 'round'), g.stroke(), ring(g, 0, 10, 2.6), g.fill(); });
PARTS.medal2 = medal((g) => { for (let i = 0; i < 8; i++) at(g, 0, 0, (i * Math.PI) / 4, () => (poly(g, [[-2.8, -7], [-2, -12.5], [2, -12.5], [2.8, -7]]), g.fill())); ring(g, 0, 0, 7), (g.lineWidth = 4.4), g.stroke(); });
SHEETS.medals = { parts: ['medal0', 'medal1', 'medal2'], cols: 3 };
const chip = (w, h, on) => ({ w, h, px: 3, fine: 2, soft: 2, D: 0.2, k: 0.46, floor: on ? 21 : 20, puff: 0.05, ring: 0, tint: on ? [0.1, 0.025, 0.42] : [0.03, 0.01, 0.1], hot: HOT.viol, glow: on ? 0.2 : 0.02, bloom: 0.1, exp: 1.15, draw: { plate: (g) => (poly(g, [[-w / 2 + 4, 0], [-w / 2 + 13, -h / 2 + 5], [w / 2 - 13, -h / 2 + 5], [w / 2 - 4, 0], [w / 2 - 13, h / 2 - 5], [-w / 2 + 13, h / 2 - 5]]), g.fill()) } });
(PARTS.tab0 = chip(132, 46, false)), (PARTS.tab1 = chip(132, 46, true));
SHEETS.tabs = { parts: ['tab0', 'tab1'], cols: 1 };
/** 점수판 아래의 시간표: 156 x 36. 왼쪽의 메달과 끝이 뾰족한 낮은 판 */
const plaque = (o) => ({ w: 156, h: 36, px: 4, fine: 2, soft: 2, D: 0.1, k: 0.2, floor: 21, puff: 0, ring: 0, tint: [0.02, 0.009, 0.075], hot: HOT.viol, glow: 0, lip: 0.5, pale: 0.75, rim: [0.86, 0.6, 0.36], bloom: 0.05, exp: 1.15, discs: [{ x: -60, y: 0, r: 15.6, z: 0.05, k: 0.22, D: 0.14, floor: 20 }], draw: { plate: (g) => (poly(g, [[-60, -12.5], [65, -12.5], [72.5, -5.5], [75, 0], [72.5, 5.5], [65, 12.5], [-60, 12.5]]), g.fill()) }, ...o });
/** 위쪽 점수판: 712 x 80. 뒤에서부터 날개, 푸르고 붉은 판, 가운데 육각 시계와 보석을 포갠다. 자리는 css/style.css 의 .crest 와 짝을 이룬다 */
const board = (o) => ({ w: 712, h: 80, px: 3, fine: 2, soft: 5, D: 0.09, k: 0.23, floor: 21, puff: 0, ring: 0, hot: HOT.viol, glow: 0, pale: 1, rim: [1, 0.69, 0.38], bloom: 0.05, top: 0.8, exp: 1.1, ...o });
/** 좌우를 뒤집어 한 번씩. y 는 그림의 위에서부터 잰다 */
const both = (g, f) => { for (const m of [1, -1]) g.save(), g.translate(0, -36), g.scale(m, 1), g.beginPath(), f(), g.closePath(), g.fill(), g.restore(); };
PARTS.board0 = board({
  gold: [0.95, 0.3], draw: {
    gold(g) {
      both(g, () => (g.moveTo(-352, 10), g.bezierCurveTo(-330, 10, -310, 17, -290, 21), g.lineTo(-274, 28), g.lineTo(-268, 47), g.quadraticCurveTo(-286, 38, -303, 41), g.bezierCurveTo(-313, 30, -327, 20.5, -352, 10)));
      both(g, () => (g.moveTo(-236, 60), g.lineTo(-60, 58), g.lineTo(-38, 60), g.lineTo(-40, 73), g.quadraticCurveTo(-62, 69.5, -104, 67.6), g.lineTo(-236, 63)));
    },
  },
});
PARTS.board1 = board({
  tint: [0.008, 0.015, 0.105], tint2: [0.115, 0.004, 0.016], split: 0.2, lip: 1.7, draw: {
    plate: (g) => both(g, () => (g.moveTo(-287, 9), g.lineTo(-86, 9), g.bezierCurveTo(-70, 9, -62, 18, -54, 28), g.lineTo(-20, 30), g.lineTo(-20, 61), g.lineTo(-228, 61), g.bezierCurveTo(-250, 56, -262, 47, -268, 33), g.bezierCurveTo(-272, 22, -278, 14, -287, 9))),
  },
});
PARTS.board2 = board({
  k: 0.3, D: 0.12, tint: [0.013, 0.007, 0.055], lip: 0.7, gold: [1.0, 0.22], gems: [[0, -22, 9, 12]], gemz: 0.12, draw: {
    plate: (g) => (poly(g, [[-59, 7], [-43, -21], [43, -21], [59, 7], [43, 35], [-43, 35]]), g.fill()),
    gold(g) {
      both(g, () => (g.moveTo(-294, 3), g.bezierCurveTo(-291, 14, -284, 27, -278, 35), g.bezierCurveTo(-267, 50, -250, 58, -224, 63.4), g.bezierCurveTo(-246, 53, -260, 46, -266.5, 33), g.bezierCurveTo(-270, 22, -272, 16, -280, 10.5), g.quadraticCurveTo(-288, 7, -294, 3)));
      both(g, () => (g.moveTo(-59, 3), g.bezierCurveTo(-44, 5, -34, 4, -20, 7.6), g.lineTo(-10, 12), g.lineTo(-14, 18), g.bezierCurveTo(-28, 13, -44, 12, -59, 3)));
      both(g, () => (g.moveTo(-34, -1), g.quadraticCurveTo(-22, 1, -13, 8), g.lineTo(-16, 12), g.quadraticCurveTo(-24, 5, -34, -1)));
      both(g, () => (g.moveTo(-68, 11), g.quadraticCurveTo(-54, 14, -46, 20), g.lineTo(-53, 32), g.quadraticCurveTo(-56, 20, -68, 11)));
      dia(g, 0, -22, 14.5, 18.5), g.fill();
    },
  },
});
SHEETS.score = { parts: ['board0', 'board1', 'board2'], stack: 3, quality: 0.92 };
/** 점수판의 줄: 908 x 60. 위에서부터 우리 편, 상대, 영혼이 깃든 유닛. 길고 낮은 판 위에 초상의 틀과 레벨 고리를 얹는다. 자리는 css/style.css 의 .mate 와 짝을 이룬다 */
const plank = (rim, tint) => ({ w: 908, h: 60, px: 2.5, fine: 2, soft: 4, D: 0.08, k: 0.15, floor: 21, puff: 0, ring: 0, tint, hot: HOT.viol, glow: 0, lip: 1.5, pale: 1, rim, bloom: 0.04, exp: 1.15, draw: { plate: (g) => (poly(g, [[-438, -23.5], [430, -23.5], [442, -16], [449, 0], [442, 16], [430, 23.5], [-438, 23.5]]), g.fill()) } });
(PARTS.row0 = plank([0.13, 0.36, 1], [0.008, 0.017, 0.11])), (PARTS.row1 = plank([1, 0.17, 0.17], [0.105, 0.005, 0.017])), (PARTS.row2 = plank([1, 0.66, 0.27], [0.13, 0.048, 0.006]));
PARTS.rowtop = { ...PARTS.row0, D: 0.1, k: 0.2, tint: [0.02, 0.008, 0.07], rim: [1, 0.69, 0.38], discs: [{ x: -384, y: 0, r: 11, z: 0.05, k: 0.16, D: 0.14, floor: 21 }], draw: { plate: (g) => (poly(g, [[-435.3, -26], [-406.7, -26], [-397.5, -15.1], [-393.3, 0], [-397.5, 15.1], [-406.7, 26], [-435.3, 26], [-444.5, 15.1], [-448.7, 0], [-444.5, -15.1]]), g.fill()) } };
SHEETS.rows = { parts: ['row0', 'rowtop', 'row1', 'rowtop', 'row2', 'rowtop'], stack: 2, quality: 0.92 };
/** 카드 바깥의 기둥: 36 x 352. 위의 보석, 수정 조각, 아래로 가늘어지는 쇠줄. 왼쪽이 우리 편 */
const flank = (m, o) => ({ w: 36, h: 352, px: 2.5, fine: 2, soft: 3, D: 0.1, k: 0.2, pale: 1, rim: [1, 0.69, 0.38], gold: [1, 0.14], second: [1.1, 0.12, 21], gems: [[m * -3, -158, 7, 9]], gemc: 1, gemz: 0.09, bloom: 0.05, exp: 1.25, ...o, draw: {
  gold: (g) => { g.scale(m, 1), star(g, -3, -158, 17, 6.5), g.fill(), dia(g, -3, -158, 11.5, 13.5), g.fill(), poly(g, [[4, -138], [7, -141], [7, 40], [5.6, 172], [4.4, 40]]), g.fill(), poly(g, [[-7, -142], [0, -146], [7, -140], [4, -132], [-4, -128]]), g.fill(); },
  second: (g) => { g.scale(m, 1), poly(g, [[-9, -130], [-3, -124], [2.6, -128], [2.6, -84], [-4, -68], [-9, -82]]), g.fill(), poly(g, [[-5, -62], [2.6, -78], [2.6, 14], [-2, -6], [-7, -24]]), g.fill(); },
} });
(PARTS.flank0 = flank(1, { tint: [0.02, 0.16, 0.85], hot: HOT.blue })), (PARTS.flank1 = flank(-1, { tint: [0.85, 0.05, 0.06], hot: HOT.red }));
SHEETS.flanks = { parts: ['flank0', 'flank1'], cols: 2, quality: 0.93 };
/** 타워 표시: 위 줄은 길의 타워와 쌍둥이, 아래 줄은 본진의 문장. 왼쪽부터 푸른 편, 붉은 편, 무너진 모습 */
const fort = (t, big) => ({
  w: 44, h: 48, px: 4, fine: 2, soft: 2, D: 0.12, k: 0.125, floor: 21, puff: 0.12, ring: 0, tint: [[0.03, 0.12, 0.62], [0.62, 0.03, 0.04], [0.05, 0.045, 0.075]][t], hot: [HOT.blue, HOT.red, HOT.viol][t], glow: t < 2 ? 0.75 : 0, gold: [1.5, 0.08], pale: 1, rim: [[0.5, 0.68, 1], [1, 0.52, 0.45], [0.3, 0.29, 0.38]][t], bloom: 0.08, exp: t < 2 ? 1.5 : 0.9,
  draw: t > 1 ? {
    plate: (g) => (poly(g, big ? [[-20, 22], [20, 22], [19, 16], [15, 14], [14, 7], [10, 3], [8, 8], [5, 2], [1, 6], [-3, -3], [-7, 1], [-9, 8], [-13, 6], [-16, 14], [-19, 16]] : [[-14, 22], [14, 22], [13, 17], [9, 15], [8, 6], [4, 1], [1, 6], [-3, -3], [-6, 3], [-9, 3], [-9, 15], [-13, 17]]), g.fill()),
  } : {
    plate(g) {
      if (!big) return poly(g, [[-16, 22], [16, 22], [16, 16.5], [11.5, 12.5], [8.6, 5], [8, -4], [12, -8.5], [14, -21], [8.4, -18.6], [7.8, -14.4], [3.6, -14.4], [3.6, -18.6], [-3.6, -18.6], [-3.6, -14.4], [-7.8, -14.4], [-8.4, -18.6], [-14, -21], [-12, -8.5], [-8, -4], [-8.6, 5], [-11.5, 12.5], [-16, 16.5]]), g.fill();
      g.beginPath(), g.moveTo(0, 16.5); for (const m of [1, -1]) { const q = [[12, 15.5, 21, 6, 20.5, -15], [16, -8, 14, -6, 11, -3.5], [10, -10, 6.5, -15, 0, -16.5]]; m > 0 ? q.forEach((a) => g.bezierCurveTo(...a)) : [[-6.5, -15, -10, -10, -11, -3.5], [-14, -6, -16, -8, -20.5, -15], [-21, 6, -12, 15.5, 0, 16.5]].forEach((a) => g.bezierCurveTo(...a)); } g.closePath(), g.fill();
    },
    gold(g) {
      if (!big) return line(g, 2.2, [-11, 16.4], [11, 16.4]), line(g, 2.2, [-9, -8.6], [9, -8.6]);
      poly(g, [[0, -24], [2.7, -18], [2.1, 4], [-2.1, 4], [-2.7, -18]]), g.fill(), line(g, 2.6, [-6.4, 4.4], [0, 6], [6.4, 4.4]), line(g, 2.4, [0, 6], [0, 11]);
      for (const m of [1, -1]) line(g, 1.9, [m * 15.6, -4], [m * 6.6, 11.4]);
      g.beginPath(), g.moveTo(-15.5, 13.5), g.quadraticCurveTo(0, 21, 15.5, 13.5), g.lineTo(13.4, 19.4), g.quadraticCurveTo(0, 26.4, -13.4, 19.4), g.closePath(), g.fill();
    },
  },
});
for (const t of [0, 1, 2]) (PARTS['fort' + t] = fort(t, false)), (PARTS['core' + t] = fort(t, true));
SHEETS.forts = { parts: ['fort0', 'fort1', 'fort2', 'core0', 'core1', 'core2'], cols: 3, quality: 0.95 };
(PARTS.until0 = plaque({})), (PARTS.until1 = plaque({ tint: [0.15, 0.052, 0.006], hot: HOT.amber }));
SHEETS.until = { parts: ['until0', 'until1'], cols: 1 };

// ---------------------------------------------------------------- 유닛 위의 체력과 탄창. 자리는 js/view.js 의 BAR 와 짝을 이룬다
/** 체력: 132 x 24. 금테 홈과 양 끝의 보석. 위에서부터 빈 홈, 금, 파랑, 빨강, 보라, 방벽. 그릴 때 채운 그림을 체력만큼만 잘라 빈 홈 위에 얹는다 */
const vial = (tint, hot, full = true) => ({
  w: 132, h: 24, px: 4, fine: 2, soft: 2, D: 0.13, k: 0.165, floor: full ? 21 : 20, puff: full ? 0.1 : 0, ring: 0, tint, hot, glow: full ? 0.5 : 0.01, gold: [1.5, 0.08], bloom: 0.08, exp: full ? 1.45 : 1.15, gemc: 1, gemz: 0.06,
  gems: [[-60, 0, 4.2, 6.6], [60, 0, 4.2, 6.6]],
  draw: { plate: (g) => (poly(g, [[-59, 0], [-53, -7], [53, -7], [59, 0], [53, 7], [-53, 7]]), g.fill()) },
});
[[[0.03, 0.01, 0.09], HOT.viol, false], [[0.95, 0.36, 0.03], HOT.amber], [[0.04, 0.15, 0.8], HOT.blue], [[0.8, 0.045, 0.04], HOT.red], [[0.26, 0.05, 0.85], HOT.viol], [[0.5, 0.66, 0.9], [0.8, 0.95, 1]]].forEach((a, i) => (PARTS['vial' + i] = vial(...a)));
SHEETS.vials = { parts: [0, 1, 2, 3, 4, 5].map((i) => 'vial' + i), cols: 1, quality: 0.95 };
/** 레벨 메달과 탄: 36 x 24. 메달(아군, 조종하는 유닛, 적), 빈 탄 자리, 찬 탄, 바닥난 탄 자리 */
const stud = (o) => ({ w: 36, h: 24, px: 4, fine: 2, soft: 2, D: 0.13, k: 0.17, floor: 20, puff: 0.05, ring: 0, tint: [0.045, 0.014, 0.16], hot: HOT.viol, glow: 0.03, gold: [1.5, 0.08], bloom: 0.08, exp: 1.2, gemz: 0.05, draw: {}, ...o });
const coin = { plate: (g) => (ring(g, 0, 0, 10.4), g.fill()) }, seat = { plate: (g) => (dia(g, 0, 0, 16.5, 8.4), g.fill()) };
(PARTS.stud0 = stud({ draw: coin, tint: [0.02, 0.05, 0.24] })), (PARTS.stud1 = stud({ draw: coin, tint: [0.26, 0.09, 0.01], hot: HOT.amber, glow: 0.12 })), (PARTS.stud2 = stud({ draw: coin, tint: [0.24, 0.012, 0.02] }));
(PARTS.stud3 = stud({ draw: seat, puff: 0 })), (PARTS.stud4 = stud({ gems: [[0, 0, 15, 7.4]], gemc: 1, tint: [0.96, 0.26, 0.022], hot: [1.5, 0.62, 0.1], exp: 1.5, bloom: 0.16 })), (PARTS.stud5 = stud({ draw: seat, floor: 21, puff: -0.02, tint: [0.5, 0.02, 0.02], hot: HOT.red, glow: 0.35 }));
SHEETS.studs = { parts: [0, 1, 2, 3, 4, 5].map((i) => 'stud' + i), cols: 3, quality: 0.95 };

// ---------------------------------------------------------------- 마지막 장면: 승리와 패배의 글씨, 그 아래 버튼. 자리는 css/style.css 의 #banner 와 짝을 이룬다
/** 560 x 236. 위에 작은 영문과 양옆의 금선, 가운데 큰 글씨, 아래에 가는 매듭 */
const verdict = (big, small, o) => {
  const fine = (g) => { text(g, small, 0, -88, 24, '700 %px Cz', 13, 0.2); for (const s of [-1, 1]) taper(g, s * 122, s * 266, -88, 2.6), g.fill(), star(g, s * 122, -88, 9, 2.4), g.fill(), taper(g, s * 16, s * 168, 100, 2.6), g.fill(), dia(g, s * 27, 100, 2.6, 4), g.fill(); star(g, 0, 100, 13, 3.4), g.fill(); };
  const word = (g) => text(g, big, 0, 10, 146, '800 %px NM', 30, 0.6);
  return { w: 560, h: 236, px: 2.5, fine: 3, soft: 14, floor: 0, D: 0.2, k: 0.4, puff: 0, bloom: 0.1, draw: { gold: fine, second: word }, ...o };
};
PARTS.win = verdict('승리', 'VICTORY', { second: [0.95, 0.42, 30], gold: [0.95, 0.42], tint: [1.0, 0.63, 0.22], hot: HOT.amber, exp: 1.2 });
PARTS.lose = verdict('패배', 'DEFEAT', { second: [0.95, 0.42, 30], gold: [0.95, 0.42], tint: [0.62, 0.05, 0.045], hot: HOT.red, exp: 1.15 });
SHEETS.finale = { parts: ['win', 'lose'], cols: 1, quality: 0.93 };
/** 버튼 208 x 48: 금판, 검보라 */
const pill = (o) => ({ w: 208, h: 48, px: 3, fine: 2, soft: 2, D: 0.12, k: 0.13, floor: 20, puff: 0, ring: 0, tint: [0.045, 0.014, 0.17], hot: HOT.viol, glow: 0.05, bloom: 0.06, exp: 1.15, draw: { plate: (g) => (poly(g, [[-100, 0], [-84, -20], [84, -20], [100, 0], [84, 20], [-84, 20]]), g.fill()) }, ...o });
(PARTS.pill0 = pill({ floor: 30, tint: [1.0, 0.66, 0.26], puff: 0.05, exp: 1.45 })), (PARTS.pill1 = pill({}));
SHEETS.pills = { parts: ['pill0', 'pill1'], cols: 1, quality: 0.93 };

// ---------------------------------------------------------------- 경쟁전: 티어 휘장 뒤의 날개
/** 깃 하나. (x, y) 에서 a 쪽으로 L 만큼 뻗는 굽은 칼날이고 끝이 위로 휜다 */
const quill = (g, x, y, a, L, w, bend) => at(g, x, y, a, () => (g.beginPath(), g.moveTo(0, w * 0.34), g.bezierCurveTo(L * 0.16, -w * 0.5, L * 0.52, -w * 0.62 - bend * 0.1, L, -bend), g.bezierCurveTo(L * 0.8, w * 0.1 - bend * 0.34, L * 0.5, w * 0.62, 0, w * 0.34), g.closePath(), g.fill()));
const wide = (g, f) => { for (const m of [1, -1]) g.save(), g.scale(m, 1), f(), g.restore(); };
const mix = (a, b, k) => a + (b - a) * k;
/** 820 x 540. 뒤에서부터 긴 깃, 짧은 깃, 어깨의 쇠장식을 포갠다. 티어가 오를수록 깃이 많아지고 커진다. 휘장(가로세로 340)은 css 가 가운데에 얹는다 */
const WINGS = [
  { n: 4, L: 176, c: [0.56, 0.25, 0.1], rim: [0.9, 0.5, 0.26] }, { n: 5, L: 200, c: [0.5, 0.56, 0.68], rim: [0.86, 0.91, 1] }, { n: 5, L: 222, c: [0.86, 0.5, 0.13], rim: [1, 0.72, 0.34] }, { n: 6, L: 240, c: [0.07, 0.56, 0.45], rim: [0.84, 0.95, 0.95] },
  { n: 6, L: 256, c: [0.1, 0.27, 0.95], rim: [0.72, 0.86, 1] }, { n: 7, L: 272, c: [0.36, 0.08, 0.82], rim: [1, 0.7, 0.4] }, { n: 7, L: 286, c: [0.8, 0.045, 0.05], rim: [1, 0.68, 0.34] }, { n: 8, L: 300, c: [0.82, 0.78, 1], rim: [1, 0.72, 0.34] },
  { n: 4, L: 158, c: [0.13, 0.12, 0.19], rim: [0.42, 0.42, 0.52] },
];
WINGS.forEach(({ n, L, c, rim }, t) => {
  const grand = L / 300, base = { w: 820, h: 540, px: 1.5, fine: 2, soft: 3, floor: 0, D: 0.2, k: 0.4, puff: 0, tint: c, rim, pale: 1, bloom: 0.05, exp: 1.2, top: 0.8 };
  // 위에서 둘째 깃이 가장 길고 아래로 갈수록 짧아진다
  const fan = (k, a0, a1) => mix(a0, a1, k / (n - 1)), ray = (k) => { const u = k / (n - 1); return u < 0.2 ? mix(0.86, 1, u / 0.2) : mix(1, 0.46, ((u - 0.2) / 0.8) ** 1.15); };
  const row = (len, w, bend, a0, a1, x, y) => (g) => wide(g, () => { for (let k = n - 1; k >= 0; k--) quill(g, x, y - 58 * grand + k * (118 * grand / n), fan(k, a0, a1), len * ray(k), w * mix(1, 0.78, k / (n - 1)), bend * ray(k)); });
  PARTS['wing' + t + 'a'] = { ...base, second: [0.75, 0.3, 30], draw: { second: row(L, 38 + 12 * grand, 44 * grand, -0.98, 0.5, 92, 22) } };
  PARTS['wing' + t + 'b'] = { ...base, second: [0.85, 0.26, 30], tint: c.map((v) => v * 0.66 + 0.03), draw: { second: row(L * 0.68, 36 + 9 * grand, 26 * grand, -0.84, 0.6, 86, 26) } };
  PARTS['wing' + t + 'c'] = { ...base, gold: [1.1, 0.22], gems: t > 1 && t < 8 ? [[150, 4, 9, 15], [-150, 4, 9, 15]] : [], gemc: 1, gemz: 0.24, hot: c.map((v) => Math.min(1.4, v * 1.3 + 0.3)), draw: { gold: row(L * 0.4, 26 + 6 * grand, 12, -0.92, 0.56, 88, 28) } };
  SHEETS['wing' + t] = { parts: ['a', 'b', 'c'].map((q) => 'wing' + t + q), stack: 3, quality: 0.9 };});

// ---------------------------------------------------------------- 준비 화면의 스킬 판과 창의 장식
/** 스킬 하나의 판: 694 x 132. 왼쪽에 그림이 들어갈 큰 메달, 오른쪽으로 낮은 판. 자리는 css/style.css 의 #kit 과 짝을 이룬다 */
const sides = (g, f) => { for (const m of [1, -1]) g.save(), g.scale(1, m), g.beginPath(), f(), g.closePath(), g.fill(), g.restore(); };
const kit = (o) => ({ w: 694, h: 132, px: 2.5, fine: 2, soft: 4, D: 0.09, k: 0.2, floor: 21, puff: 0, ring: 0, hot: HOT.viol, glow: 0, pale: 1, rim: [1, 0.69, 0.38], bloom: 0.05, top: 0.8, exp: 1.12, ...o });
const kitBack = (tint) => kit({ tint, lip: 1.1, draw: { plate: (g) => (poly(g, [[-282, -52], [-188, -52], [-180, -57], [-96, -57], [-88, -52], [320, -52], [326, -45], [339, -32], [339, 32], [326, 45], [320, 52], [-282, 52]]), g.fill()) } });
const kitTop = (o, big) => kit({
  D: 0.16, k: 0.36, gold: [1.1, 0.2], floor: 20, lip: 0, discs: [{ x: -282, y: 0, r: 57, z: 0.08, k: 0.5, D: 0.26, floor: 20 }], gemc: 1, gemz: 0.2,
  gems: [[-282, -56, big ? 8 : 6.5, big ? 10 : 8], [-282, 56, 6.5, 8], [-338, 0, 6.5, 8], [-138, -56, 5, 6]], ...o,
  draw: { gold(g) {
    sides(g, () => (g.moveTo(-281, -57), g.bezierCurveTo(-250, -63, -232, -53, -216, -47.5), g.bezierCurveTo(-202, -43, -184, -47, -160, -50.5), g.bezierCurveTo(-184, -43.5, -204, -38.5, -219, -42), g.bezierCurveTo(-234, -46.5, -248, -56, -281, -55))); // 메달에서 판의 위아래로 흘러가는 가는 덩굴
    sides(g, () => (g.moveTo(300, -52), g.lineTo(321, -52), g.lineTo(339, -33), g.lineTo(339, -16), g.bezierCurveTo(335, -30, 324, -44, 300, -49)));
    dia(g, -138, -56, 9, 10), g.fill(), taper(g, -180, -96, -56.5, 2.6), g.fill(), ring(g, -282, 0, 47.5), beads(g, 2.6, 6.2);
  } },
});
(PARTS.kit0 = kitBack([0.010, 0.018, 0.115])), (PARTS.kit0t = kitTop({ tint: [0.02, 0.1, 0.55], hot: HOT.blue }, false));
(PARTS.kit1 = kitBack([0.046, 0.008, 0.125])), (PARTS.kit1t = kitTop({ tint: [0.34, 0.03, 0.62], hot: [1, 0.55, 1] }, true));
SHEETS.kit = { parts: ['kit0', 'kit0t', 'kit1', 'kit1t'], stack: 2, quality: 0.93 };
/** 창 머리의 장식: 가운데 보석에서 양옆으로 가늘어지는 금줄. 420 x 64 */
PARTS.crown = {
  w: 420, h: 64, px: 3, fine: 2, soft: 3, D: 0.1, k: 0.24, floor: 21, puff: 0, ring: 0, tint: [0.16, 0.05, 0.75], hot: HOT.viol, glow: 0, gold: [1.1, 0.2], gems: [[0, 0, 13, 18], [-62, 0, 5, 6.5], [62, 0, 5, 6.5]], gemc: 1, gemz: 0.16, bloom: 0.07, exp: 1.2,
  draw: { gold(g) {
    star(g, 0, 0, 30, 15), g.fill(), dia(g, -62, 0, 9, 10.5), g.fill(), dia(g, 62, 0, 9, 10.5), g.fill();
    for (const m of [1, -1]) for (const q of [1, -1]) {
      const f = (h) => (g.save(), g.scale(m, q), g.beginPath(), h(), g.closePath(), g.fill(), g.restore());
      f(() => (g.moveTo(14, -12), g.bezierCurveTo(26, -25, 44, -23, 56, -7), g.lineTo(53, -4), g.bezierCurveTo(44, -16, 30, -18, 20, -8)));
      f(() => (g.moveTo(68, -5), g.bezierCurveTo(84, -19, 104, -15, 118, -2), g.bezierCurveTo(104, -10, 88, -12, 74, -2)));
    }
    taper(g, 70, 208, 0, 4.4), g.fill(), taper(g, -208, -70, 0, 4.4), g.fill();
  } },
};
SHEETS.crown = { parts: ['crown'], quality: 0.95 };
/** 창의 네 모서리: 72 x 72. 가는 꺾쇠와 작은 보석 */
const nook = (x, y) => ({
  w: 72, h: 72, px: 3, fine: 2, soft: 2, D: 0.08, k: 0.2, floor: 21, puff: 0, ring: 0, tint: [0.16, 0.05, 0.75], hot: HOT.viol, glow: 0, gold: [1.1, 0.17], gems: [[x * -22, y * -22, 5.5, 5.5]], gemc: 1, gemz: 0.12, bloom: 0.05, exp: 1.2,
  draw: { gold(g) {
    g.scale(x, y), dia(g, -22, -22, 10.5), g.fill();
    for (const r of [0, 1]) {
      g.save(); if (r) g.transform(0, 1, 1, 0, 0, 0);
      poly(g, [[-29, -32], [-14, -32], [31, -30.6], [-12, -28.6], [-20, -28.6]]), g.fill();
      g.beginPath(), g.moveTo(-10, -23), g.bezierCurveTo(-2, -27, 9, -26, 15, -19), g.bezierCurveTo(8, -22.5, -1, -22.5, -9, -19), g.closePath(), g.fill();
      g.restore();
    }
  } },
});
(PARTS.nook0 = nook(1, 1)), (PARTS.nook1 = nook(-1, 1)), (PARTS.nook2 = nook(1, -1)), (PARTS.nook3 = nook(-1, -1));
SHEETS.nooks = { parts: ['nook0', 'nook1', 'nook2', 'nook3'], cols: 2, quality: 0.95 };
/** 닫기: 둥근 메달에 가위표. 44 x 44, 오른쪽은 마우스를 올렸을 때 */
const shut = (o) => ({ w: 44, h: 44, px: 4, fine: 2, soft: 2, D: 0.13, k: 0.28, floor: 20, puff: 0.05, ring: 0, tint: [0.05, 0.015, 0.2], hot: HOT.viol, glow: 0.05, gold: [1.3, 0.1], bloom: 0.08, exp: 1.2, draw: { plate: (g) => (ring(g, 0, 0, 18), g.fill()), gold: (g) => (line(g, 3.4, [-5.6, -5.6], [5.6, 5.6]), line(g, 3.4, [5.6, -5.6], [-5.6, 5.6])) }, ...o });
(PARTS.shut0 = shut({})), (PARTS.shut1 = shut({ tint: [0.42, 0.02, 0.06], hot: HOT.red, glow: 0.22, exp: 1.35 }));
SHEETS.shut = { parts: ['shut0', 'shut1'], cols: 2, quality: 0.95 };
/** 막대의 손잡이와 켜고 끄는 단추의 알: 28 x 28. 금테를 두른 보석 */
const bead = (o) => ({ w: 28, h: 28, px: 5, fine: 2, soft: 2, D: 0.12, k: 0.24, floor: 20, puff: 0.02, ring: 0, tint: [0.22, 0.07, 0.95], hot: HOT.viol, glow: 0.1, gemc: 1, gemz: 0.13, bloom: 0.08, exp: 1.25, ...o });
PARTS.bead0 = bead({ gems: [[0, -1.2, 6, 6.8]], draw: { plate: (g) => (dia(g, 0, -1.2, 11, 11.6), g.fill()) } });
PARTS.bead1 = bead({ gems: [[0, -1, 5.4, 5.4]], draw: { plate: (g) => (ring(g, 0, -1, 10.4), g.fill()) } });
PARTS.bead2 = bead({ tint: [0.03, 0.02, 0.06], hot: [0.3, 0.3, 0.36], gems: [], exp: 0.9, draw: { plate: (g) => (ring(g, 0, -1, 10.4), g.fill()) } });
SHEETS.beads = { parts: ['bead0', 'bead1', 'bead2'], cols: 3, quality: 0.95 };
/** 창의 단추: 양 끝이 뾰족한 판. 가로는 늘여 쓴다 (style.css 의 .box .btn) */
const act = (o) => pill({ k: 0.16, D: 0.13, lip: 0.4, draw: { plate: (g) => (poly(g, [[-101, 0], [-84, -21], [84, -21], [101, 0], [84, 21], [-84, 21]]), g.fill()) }, ...o });
(PARTS.act0 = act({ floor: 30, tint: [1.0, 0.66, 0.26], puff: 0.05, exp: 1.45 })), (PARTS.act1 = act({ tint: [0.1, 0.03, 0.46], glow: 0.12, exp: 1.25 })), (PARTS.act2 = act({ tint: [0.5, 0.018, 0.045], hot: HOT.red, glow: 0.1, exp: 1.2 })), (PARTS.act3 = act({ floor: 21, tint: [0.022, 0.01, 0.085], rim: [0.86, 0.6, 0.36], pale: 0.8, lip: 0.6, glow: 0 }));
['gold', 'violet', 'red', 'stone'].forEach((n, i) => (SHEETS['act-' + n] = { parts: ['act' + i], quality: 0.94 }));
