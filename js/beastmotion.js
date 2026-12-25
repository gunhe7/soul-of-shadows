// 균열의 몬스터 넷과 돌문의 움직임. 뼈마다 부모가 있고, 자세는 [좌우, 앞뒤, 기울기, 옮김 x y z] 로 적는다.
// motion.js 와 같은 모양의 뼈 행렬을 만들어 내므로 그리는 쪽(R.hero)은 둘을 가리지 않는다.
'use strict';
const BEAST_IDS = ['golem', 'wyvern', 'shaman', 'hound', 'gate'], BEAST_AT = Object.fromEntries(BEAST_IDS.map((k, i) => [k, HERO_IDS.length + i]));
const VOID_COL = [0.6, -1, 1]; // 초록이 음수면 셰이더가 공허의 보랏빛으로 칠한다

const Beasts = (() => {
  const { sin, cos, PI, abs, min, max, hypot } = Math;
  const both = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (k.includes('*') ? [[k.replace('*', 'R'), v.replace('*', 'R')], [k.replace('*', 'L'), v.replace('*', 'L')]] : [[k, v]])));
  const legs = { 'fu*': 'chest', 'fl*': 'fu*', 'fp*': 'fl*', 'hu*': 'hips', 'hl*': 'hu*', 'hp*': 'hl*' };
  const PARENT = {
    golem: both({ hips: 'root', chest: 'hips', head: 'chest', 'ua*': 'chest', 'fa*': 'ua*', 'ha*': 'fa*', 'th*': 'root', 'ft*': 'th*' }),
    hound: both({ hips: 'root', chest: 'hips', neck: 'chest', head: 'neck', jaw: 'head', ...legs, t1: 'hips', t2: 't1', t3: 't2' }),
    wyvern: both({ hips: 'root', chest: 'hips', n1: 'chest', n2: 'n1', head: 'n2', jaw: 'head', ...legs, t1: 'hips', t2: 't1', t3: 't2', t4: 't3', wr1: 'chest', wr2: 'wr1', wr3: 'wr2', wl1: 'chest', wl2: 'wl1', wl3: 'wl2' }),
    shaman: both({ hips: 'root', chest: 'hips', head: 'chest', 'ua*': 'chest', 'fa*': 'ua*', 'ha*': 'fa*', 'th*': 'hips', 'sh*': 'th*', 'ft*': 'sh*', 'pr*': 'root', a1: 'chest', a2: 'a1', a3: 'a2', a4: 'a3', b1: 'chest', b2: 'b1', b3: 'b2', b4: 'b3', sf: 'hips', sb: 'hips', sl: 'hips', sr: 'hips' }),
    gate: { ring: 'root', arc1: 'ring', arc2: 'ring', ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [`f${i}`, 'ring'])) },
  };
  const RIG = Object.fromEntries(BEAST_IDS.map((id) => { const D = BEAST_DATA[id], N = D.names; return [id, { N, J: D.bones, par: N.map((n) => (n === 'root' ? -1 : N.indexOf(PARENT[id][n]))), at: Object.fromEntries(N.map((n, i) => [n, i])) }]; }));

  // ------------------------------------------------ 몸짓. [때, 자세] 의 줄이고 1 이 맞는 순간이다. 쉬는 자세에 더한다
  const ACT = {
    golem: {
      slam: [[0.7, { chest: [0, -0.42, 0], hips: [0, -0.1, 0, 0, 0.05, -0.06], uaR: [0.2, -2.5, 0.1], uaL: [-0.2, -2.5, -0.1], faR: [0, -0.5, 0], faL: [0, -0.5, 0], head: [0, -0.2, 0] }], [0.86, { chest: [0, -0.5, 0], hips: [0, -0.12, 0, 0, 0.09, -0.08], uaR: [0.2, -2.8, 0.1], uaL: [-0.2, -2.8, -0.1], faR: [0, -0.6, 0], faL: [0, -0.6, 0] }], [1, { chest: [0, 0.62, 0], hips: [0, 0.22, 0, 0, -0.16, 0.12], uaR: [0.12, -1.05, 0.05], uaL: [-0.12, -1.05, -0.05], faR: [0, 0.1, 0], faL: [0, 0.1, 0], head: [0, -0.3, 0] }], [1.35, { chest: [0, 0.6, 0], hips: [0, 0.22, 0, 0, -0.17, 0.12], uaR: [0.12, -1.0, 0.05], uaL: [-0.12, -1.0, -0.05], head: [0, -0.3, 0] }], [2, {}]],
      swipe: [[0.65, { chest: [-0.75, -0.05, 0], hips: [-0.25, 0, 0], uaR: [-0.4, -0.9, -0.9], faR: [0, -0.9, 0], uaL: [0, 0.4, 0.2] }], [1, { chest: [0.6, 0.2, 0], hips: [0.25, 0.05, 0], uaR: [0.7, -1.35, -0.2], faR: [0, -0.3, 0], uaL: [0, 0.3, 0.35] }], [1.3, { chest: [0.75, 0.2, 0], hips: [0.25, 0.05, 0], uaR: [0.9, -1.2, 0], uaL: [0, 0.3, 0.35] }], [1.9, {}]],
      roar: [[0.4, { chest: [0, 0.3, 0], uaR: [0, -0.3, 0.2], uaL: [0, -0.3, -0.2] }], [1, { chest: [0, -0.5, 0], uaR: [0, 0.2, -1.1], uaL: [0, 0.2, 1.1], faR: [0, -0.8, 0], faL: [0, -0.8, 0], head: [0, -0.4, 0] }], [2, { chest: [0, -0.45, 0], uaR: [0, 0.2, -1.05], uaL: [0, 0.2, 1.05], faR: [0, -0.8, 0], faL: [0, -0.8, 0], head: [0, -0.4, 0] }], [2.6, {}]],
    },
    hound: {
      bite: [[0.6, { root: [0, 0, 0, 0, -0.08, -0.16], chest: [0, -0.12, 0], neck: [0, -0.35, 0], head: [0, 0.1, 0], jaw: [0, 0.55, 0] }], [1, { root: [0, 0, 0, 0, 0.02, 0.4], chest: [0, 0.1, 0], neck: [0, 0.3, 0], head: [0, -0.15, 0], jaw: [0, -0.05, 0] }], [1.6, {}]],
      leap: [[0.45, { root: [0, 0.05, 0, 0, -0.2, -0.1], chest: [0, 0.1, 0], neck: [0, -0.2, 0], fuR: [0, 0.4, 0], fuL: [0, 0.4, 0], huR: [0, -0.5, 0], huL: [0, -0.5, 0], hlR: [0, 0.6, 0], hlL: [0, 0.6, 0], flR: [0, -0.6, 0], flL: [0, -0.6, 0] }], [0.7, { root: [0, -0.2, 0, 0, 0.55, 0], neck: [0, -0.1, 0], jaw: [0, 0.6, 0], fuR: [0, -1.1, 0], fuL: [0, -1.1, 0], huR: [0, 0.9, 0], huL: [0, 0.9, 0] }], [1, { root: [0, 0.2, 0, 0, 0.05, 0.1], chest: [0, 0.1, 0], neck: [0, 0.3, 0], jaw: [0, 0, 0], fuR: [0, -0.5, 0], fuL: [0, -0.5, 0], huR: [0, 0.3, 0], huL: [0, 0.3, 0] }], [1.6, {}]],
      roar: [[0.5, { chest: [0, 0.15, 0], neck: [0, 0.4, 0] }], [1, { chest: [0, -0.2, 0], neck: [0, -0.7, 0], head: [0, -0.4, 0], jaw: [0, 0.6, 0] }], [2, { chest: [0, -0.2, 0], neck: [0, -0.72, 0], head: [0, -0.4, 0], jaw: [0, 0.55, 0] }], [2.5, {}]],
    },
    wyvern: {
      breath: [[0.7, { chest: [0, -0.12, 0], n1: [0, -0.55, 0], n2: [0, -0.35, 0], head: [0, 0.7, 0], jaw: [0, 0.2, 0], wr1: [0, 0, -0.35], wl1: [0, 0, 0.35] }], [1, { chest: [0, 0.12, 0], n1: [0, 0.45, 0], n2: [0, 0.35, 0], head: [0, -0.35, 0], jaw: [0, 0.75, 0], wr1: [0, 0, 0.25], wl1: [0, 0, -0.25] }], [2.1, { chest: [0, 0.12, 0], n1: [0, 0.45, 0], n2: [0, 0.35, 0], head: [0, -0.3, 0], jaw: [0, 0.7, 0], wr1: [0, 0, 0.2], wl1: [0, 0, -0.2] }], [2.7, {}]],
      gust: [[0.7, { root: [0, -0.18, 0, 0, 0.25, 0], n1: [0, 0.2, 0], wr1: [0.3, 0, -0.75], wl1: [-0.3, 0, 0.75], wr2: [0, 0, -0.3], wl2: [0, 0, 0.3], wr3: [0, 0, -0.3], wl3: [0, 0, 0.3], fuR: [0, -0.5, 0], fuL: [0, -0.5, 0] }], [1, { root: [0, 0.1, 0, 0, 0.02, 0], wr1: [-0.5, 0, 0.75], wl1: [0.5, 0, -0.75], wr2: [-0.3, 0, 0.3], wl2: [0.3, 0, -0.3], n1: [0, 0.1, 0], jaw: [0, 0.5, 0] }], [1.4, { wr1: [-0.4, 0, 0.6], wl1: [0.4, 0, -0.6] }], [2, {}]],
      roar: [[0.5, { n1: [0, 0.3, 0], wr1: [0, 0, 0.3], wl1: [0, 0, -0.3] }], [1, { root: [0, -0.15, 0], n1: [0, -0.35, 0], n2: [0, -0.3, 0], head: [0, -0.1, 0], jaw: [0, 0.7, 0], wr1: [0, 0, -0.5], wl1: [0, 0, 0.5], wr3: [-0.4, 0, -0.2], wl3: [0.4, 0, 0.2] }], [2, { root: [0, -0.15, 0], n1: [0, -0.35, 0], n2: [0, -0.3, 0], jaw: [0, 0.65, 0], wr1: [0, 0, -0.45], wl1: [0, 0, 0.45] }], [2.6, {}]],
    },
    shaman: {
      bolt: [[0.65, { chest: [-0.35, -0.12, 0], uaR: [0, 0.35, -0.5], faR: [0, -1.1, 0], uaL: [0, -0.7, 0.1], faL: [0, 0.2, 0] }], [1, { chest: [0.4, 0.2, 0], uaR: [0.1, -1.35, 0.4], faR: [0, 0.6, 0], uaL: [0, 0.3, 0.3] }], [1.35, { chest: [0.4, 0.2, 0], uaR: [0.1, -1.25, 0.4], faR: [0, 0.6, 0], uaL: [0, 0.3, 0.3] }], [2, {}]],
      call: [[0.6, { root: [0, 0, 0, 0, 0.12, 0], chest: [0, 0.2, 0], uaR: [0, -0.5, 0.4], uaL: [0, -0.5, -0.4], faR: [0, -0.4, 0], faL: [0, -0.4, 0] }], [1, { root: [0, 0, 0, 0, 0.4, 0], chest: [0, -0.3, 0], head: [0, -0.25, 0], uaR: [0, -1.6, -0.9], uaL: [0, -1.6, 0.9], faR: [0, 0.3, 0], faL: [0, 0.3, 0] }], [1.7, { root: [0, 0, 0, 0, 0.42, 0], chest: [0, -0.3, 0], head: [0, -0.25, 0], uaR: [0, -1.7, -0.95], uaL: [0, -1.7, 0.95], faR: [0, 0.3, 0], faL: [0, 0.3, 0] }], [2.4, {}]],
    },
    gate: {},
  };
  ACT.shaman.roar = ACT.shaman.call;

  function make(id) {
    const R = RIG[id];
    return { id, k: BEAST_AT[id], out: new Float32Array(BONE.N * 12), p: R.N.map(() => [0, 0, 0, 0, 0, 0]), ph: 0, run: 0, act: null, t: 0, sp: 1, from: null, t0: Math.random() * 9, lag: [0, 0], fresh: true, J: R.J, idx: R.at };
  }
  /** 몸짓을 시작한다. hit 은 맞는 순간까지의 시간(초) */
  function begin(m, name, hit = 0.6) { if (ACT[m.id][name]) (m.act = name), (m.t = 0), (m.sp = 1 / max(0.05, hit)); }

  /** 쉬거나 걷는 동안의 자세 */
  const POSE = {
    golem(q, m, T, ru) {
      const a = sin(m.ph), b = cos(m.ph), br = sin(T * 1.6);
      q('hips', 0.1 * a * ru, 0.05 * ru, 0.05 * b * ru, 0, 0.02 * br + 0.05 * abs(b) * ru, 0), q('chest', -0.16 * a * ru, 0.06 + 0.02 * br + 0.1 * ru, -0.04 * b * ru), q('head', 0.12 * sin(T * 0.5) * (1 - ru), -0.05 * br - 0.1 * ru, 0);
      for (const [R, s] of [['R', -1], ['L', 1]]) q(`ua${R}`, 0, -0.12 + 0.03 * br - s * 0.42 * a * ru, s * (0.06 + 0.02 * br)), q(`fa${R}`, 0, -0.28 - 0.1 * ru, -s * 0.05), q(`th${R}`, 0, s * 0.55 * a * ru, 0, 0, 0.09 * max(0, -s * b) * ru, 0), q(`ft${R}`, 0, -s * 0.4 * a * ru, 0);
    },
    hound(q, m, T, ru) {
      const g = m.ph, br = sin(T * 2.2);
      q('root', 0, 0.05 * sin(g) * ru, 0, 0, -0.05 + 0.07 * abs(sin(g)) * ru + 0.012 * br, 0), q('chest', 0, 0.05 + 0.02 * br - 0.12 * sin(g) * ru, 0), q('hips', 0, 0.1 * sin(g) * ru, 0), q('neck', 0.15 * sin(T * 0.7) * (1 - ru), 0.18 + 0.03 * br - 0.14 * ru, 0), q('head', 0.12 * sin(T * 0.7 + 0.5) * (1 - ru), -0.12, 0), q('jaw', 0, 0.12 + 0.05 * br, 0);
      const leg = (f, R, p, k) => { const s = sin(p), c = cos(p); q(`${f}u${R}`, 0, (f === 'f' ? 0.02 : -0.04) - 0.75 * s * ru, 0), q(`${f}l${R}`, 0, (f === 'f' ? 1 : -1) * -0.8 * max(0, c) * ru * k, 0), q(`${f}p${R}`, 0, 0.6 * max(0, c) * ru, 0); };
      leg('f', 'R', g, 1), leg('f', 'L', g + 0.7, 1), leg('h', 'R', g + PI, 1), leg('h', 'L', g + PI + 0.7, 1);
      for (let i = 1; i < 4; i++) q(`t${i}`, 0.16 * sin(T * 1.8 - i * 0.8), 0.05 * sin(T * 1.3 - i) + 0.1 * ru, 0);
    },
    wyvern(q, m, T, ru) {
      const g = m.ph, br = sin(T * 1.7), f = sin(T * 1.7 + 0.6);
      q('root', 0, 0, 0, 0, 0.012 * br + 0.04 * abs(sin(g)) * ru, 0), q('chest', 0.06 * sin(g) * ru, 0.02 * br, 0), q('n1', 0.12 * sin(T * 0.6), 0.06 * br + 0.2 * ru, 0), q('n2', 0.1 * sin(T * 0.6 + 0.5), -0.03 * br + 0.1 * ru, 0), q('head', 0.12 * sin(T * 0.6 + 0.9), 0.1 - 0.05 * br, 0), q('jaw', 0, 0.1 + 0.04 * br, 0);
      for (const [R, s] of [['r', -1], ['l', 1]]) q(`w${R}1`, s * 0.1, 0, s * (0.5 + 0.09 * f)), q(`w${R}2`, s * 0.15, 0, s * (0.3 + 0.05 * f)), q(`w${R}3`, s * 0.35, 0, -s * (0.55 - 0.1 * f));
      const leg = (a, R, p) => { const s = sin(p), c = cos(p); q(`${a}u${R}`, 0, -0.5 * s * ru, 0), q(`${a}l${R}`, 0, (a === 'f' ? 1 : -1) * -0.6 * max(0, c) * ru, 0), q(`${a}p${R}`, 0, 0.4 * max(0, c) * ru, 0); };
      leg('f', 'R', g), leg('h', 'L', g + 0.3), leg('f', 'L', g + PI), leg('h', 'R', g + PI + 0.3);
      for (let i = 1; i < 5; i++) q(`t${i}`, (0.18 + 0.05 * i) * sin(T * 1.2 - i * 0.7), 0.04 * sin(T * 1.1 - i), 0);
    },
    shaman(q, m, T, ru) {
      const br = sin(T * 1.8);
      q('root', 0, 0.06 + 0.28 * ru, 0, 0, 0.16 + 0.07 * br, 0), q('chest', 0.06 * sin(T * 0.7), 0.04 * br, 0), q('head', 0.12 * sin(T * 0.6), 0.1 - 0.2 * ru, 0);
      for (const [R, s] of [['R', -1], ['L', 1]]) q(`ua${R}`, 0, -0.35 + 0.5 * ru + 0.05 * br, s * (0.78 + 0.06 * br)), q(`fa${R}`, s * 0.2, -0.75 + 0.4 * ru, s * 0.25), q(`ha${R}`, 0, 0.3, s * 0.35), q(`pr${R}`, T * 1.3 * s, 0, 0, s * 0.06 * sin(T), 0.12 * sin(T * 1.5 + s), 0);
      const [lx, lz] = m.lag;
      q('sf', 0, -0.1 + lz * 0.5 + 0.06 * sin(T * 2.1), lx * 0.6), q('sb', 0, 0.12 + lz * 0.9 + 0.06 * sin(T * 2.1 + 2), lx * 0.6), q('sl', 0, lz * 0.7, 0.12 + lx * 0.6 + 0.05 * sin(T * 2.4 + 1)), q('sr', 0, lz * 0.7, -0.12 + lx * 0.6 + 0.05 * sin(T * 2.4 + 3));
      for (const [c, w] of [['a', 0], ['b', 1.7]]) for (let i = 1; i < 5; i++) q(`${c}${i}`, 0, (i === 1 ? 0.1 + lz * 0.55 : 0.06 + lz * 0.12) + 0.1 * sin(T * 2.7 - i * 0.9 + w), 0.07 * sin(T * 1.9 - i + w));
    },
    gate(q, m, T, ru, o) {
      const k = 1 - (o.open ?? 1), e = k * k;
      q('ring', 0, -0.62, 0, 0, 0.12 + 0.05 * sin(T * 0.9), 0), q('arc1', 0, 0, 0.03 * sin(T * 0.7) + e * 1.1, -e * 2.2, 0.04 * sin(T * 0.9) + e * 2.4, 0), q('arc2', 0, 0, 0.04 * sin(T * 0.8 + 1) - e * 1.4, e * 2.4, 0.05 * sin(T + 2) + e * 1.2, 0);
      for (let i = 0; i < 8; i++) q(`f${i}`, T * (0.2 + 0.05 * i) * (i & 1 ? 1 : -1), 0.3 * sin(T * 0.5 + i), 0, 0, 0.12 * sin(T * 1.1 + i * 1.9) - e * 3, 0);
    },
  };

  /** o: { dt, time, yaw, vx, vz, s, y, flat(쓰러지는 정도), open(문) } */
  function step(m, o) {
    const R = RIG[m.id], n = R.N.length, dt = min(o.dt, 0.05), T = o.time + m.t0, cy = cos(o.yaw), sy = sin(o.yaw), lf = ((o.vx || 0) * sy + (o.vz || 0) * cy) / o.s, ls = ((o.vx || 0) * cy - (o.vz || 0) * sy) / o.s, sp = hypot(lf, ls);
    m.run = damp(m.run, clamp(sp / 1.1), 9, dt), m.ph = (m.ph + sp * dt * (m.id === 'golem' ? 3.4 : m.id === 'hound' ? 3.6 : 4.2)) % TAU;
    m.lag[1] = damp(m.lag[1], clamp(lf * 0.2, -0.6, 0.8), 5, dt), m.lag[0] = damp(m.lag[0], clamp(-ls * 0.2, -0.6, 0.6), 5, dt);
    const w = R.N.map(() => [0, 0, 0, 0, 0, 0]), q = (k, ...v) => { const a = w[R.at[k]]; for (let i = 0; i < v.length; i++) a[i] += v[i]; };
    POSE[m.id](q, m, T, m.run, o);
    let rate = 14;
    if (m.act) {
      const K = ACT[m.id][m.act], end = K.at(-1)[0];
      m.t += dt * m.sp * (m.t > 1 ? min(1, 1.6 / m.sp) : 1);
      if (m.t >= end) m.act = null;
      else {
        let i = 0;
        while (m.t > K[i][0]) i++;
        const a = i ? K[i - 1][1] : {}, b = K[i][1], t0 = i ? K[i - 1][0] : 0, x = (m.t - t0) / (K[i][0] - t0), t = K[i][0] === 1 ? x * x : x * x * (3 - 2 * x);
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) q(k, ...[0, 1, 2, 3, 4, 5].map((j) => mix(a[k]?.[j] || 0, b[k]?.[j] || 0, t)));
        rate = 45;
      }
    }
    if (o.flat) q(m.id === 'golem' ? 'chest' : 'root', 0, o.flat * (m.id === 'golem' ? 0.9 : 0.25), o.flat * 0.3, 0, -o.flat * 0.5, 0);
    const e = m.fresh ? 1 : 1 - Math.exp(-rate * dt);
    (m.fresh = false);
    const W = new Array(n), O = m.out;
    for (let i = 0; i < n; i++) {
      const a = m.p[i];
      for (let j = 0; j < 6; j++) a[j] += (w[i][j] - a[j]) * e;
      const [ay, ax, az, tx, ty, tz] = a, c1 = cos(ay), s1 = sin(ay), c2 = cos(ax), s2 = sin(ax), c3 = cos(az), s3 = sin(az), J = R.J[i];
      // 좌우 x 앞뒤 x 기울기, 뼈의 자리를 가운데로
      const r = [c1 * c3 + s1 * s2 * s3, -c1 * s3 + s1 * s2 * c3, s1 * c2, c2 * s3, c2 * c3, -s2, -s1 * c3 + c1 * s2 * s3, s1 * s3 + c1 * s2 * c3, c1 * c2];
      const t = [J[0] + tx - (r[0] * J[0] + r[1] * J[1] + r[2] * J[2]), J[1] + ty - (r[3] * J[0] + r[4] * J[1] + r[5] * J[2]), J[2] + tz - (r[6] * J[0] + r[7] * J[1] + r[8] * J[2])];
      const P = R.par[i] < 0 ? [cy, 0, sy, 0, 1, 0, -sy, 0, cy, 0, 0, 0] : W[R.par[i]], M = new Array(12);
      for (let y = 0; y < 3; y++) { for (let x = 0; x < 3; x++) M[y * 3 + x] = P[y * 3] * r[x] + P[y * 3 + 1] * r[3 + x] + P[y * 3 + 2] * r[6 + x]; M[9 + y] = P[y * 3] * t[0] + P[y * 3 + 1] * t[1] + P[y * 3 + 2] * t[2] + P[9 + y]; }
      W[i] = M;
      for (let y = 0; y < 3; y++) { const s = i * 12 + y * 4; (O[s] = M[y * 3]), (O[s + 1] = M[y * 3 + 1]), (O[s + 2] = M[y * 3 + 2]), (O[s + 3] = M[9 + y]); }
    }
    return m;
  }
  /** 뼈에 붙은 점이 유닛에서 얼마나 떨어져 있는지 (크기를 곱하기 전) */
  const at = (m, bone, x = 0, y = 0, z = 0) => { const s = m.idx[bone] * 12, b = m.J[m.idx[bone]], O = m.out; return [0, 1, 2].map((r) => O[s + r * 4] * (b[0] + x) + O[s + r * 4 + 1] * (b[1] + y) + O[s + r * 4 + 2] * (b[2] + z) + O[s + r * 4 + 3]); };
  return { make, begin, step, at, ACT };
})();
