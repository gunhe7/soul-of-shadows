// 보여 주기: 규칙(sim.js)이 내준 모습(view)과 소식(events)을 3D 장면과 효과로 바꾼다. 규칙은 하나도 바꾸지 않는다.
'use strict';
// 내 편은 언제나 파랑, 상대는 언제나 빨강, 그리고 균열의 보라. 어느 쪽에서 시작했든 그렇게 보이도록 대전마다 맞춘다 (View.reset)
const COOL = [[0.16, 0.36, 1.0], [0.45, 0.66, 1.4]], WARM = [[1.0, 0.1, 0.08], [1.5, 0.16, 0.12]];
const TEAM_COL = [COOL[0], WARM[0], [0.55, 0.16, 1.0]];
const TEAM_HOT = [COOL[1], WARM[1], [0.95, 0.36, 1.9]];
const FOE = [1.7, 0.05, 0.05]; // 상대와 몬스터의 공격. 어두운 테두리와 밝은 심을 함께 그려 바닥과 갈라 보이게 한다
const BOON_COL = [[0.35, 0.65, 1.7], [1.7, 0.4, 0.25], [0.45, 1.5, 0.6], [0.4, 1.3, 1.6]], BOON_HEX = ['#7fb0ff', '#ff7a5e', '#7dea94', '#7fe6f2']; // 방어, 공격, 회복, 이동
const SOUL = [1.6, 1.05, 0.35], SOUL_V = [0.75, 0.32, 1.9], SOUL_W = [1.9, 1.6, 1.15], HEAL = [0.3, 1.35, 0.55]; // 영혼의 금빛, 꼬리에 감기는 보랏빛, 한가운데의 흰빛, 회복의 초록빛
const orbIndex = (t) => ORB_ORDER.indexOf(t);
const orbCol = (t, k = 0.45) => ORB_ART[t].tint.map((v, i) => mix(v, ORB_ART[t].hot[i], k) * 1.25);

const View = (() => {
  let time = 0, tickNo = 0, me = 0, units = [], towers = [], mobs = new Map(), shots = new Map(), bodies = [], fx = [], jobs = [], nums = [], hand = 1;
  const clip = { id: -1, am: 0, pop: [] }; // 탄창의 마지막 모습: 칸이 다 차는 순간 반짝이게
  let props = [], echoes = [], zones = [], range = TOWERS.map(() => 0), stones = null, spots = [];
  let gazed = '', shake = 0, stop = 0, flash = 0, flashC = [6, 5, 7], hurt = 0, gray = 0, nightK = 0, altarK = 0.1, wavy = 0, reachK = 0;
  let cam = { x: 0, z: 0, dist: 27 }, over = null, g = null, lastV = null, cine = null, wreck = [], stage = () => {}, snap = true, soul = null, spans = [], openK = [...START_OPEN], rubble = [], quake = 5;
  let hearth = 0, tilt = [0.98, 0], lift0 = 0; // 마지막 장면에서 카메라가 기우는 정도와 바라보는 높이
  let shine = 1; // 빛의 세기: 의식과 홈에서는 1, 싸움에서는 유닛이 잘 보이도록 낮춘다
  let rite = null, left0 = false; // 시작 의식의 상태, 홈의 유닛들이 흩어지기 시작했는지
  let fate = null, wild = new Map(), corpses = [], newborn = new Set(), gate = null;
  const BEAST_S = [2.35, 2.2, 2, 2.1], GATE_S = 2.05, GATE_Z = 3.4; // 몬스터의 크기, 돌문의 크기, 문이 균열보다 뒤에 서는 거리
  const K = 0.86, K0 = 1.12, CORE_Y = 5.9, CAM = 31; // 유닛의 크기, 효과의 크기를 맞춘 기준, 본진 수정의 높이, 카메라의 거리
  const sizeOf = (u) => K * KINDS[u.k].size * u.big;

  const GLOW = 0.6; // 싸움에서의 빛의 세기
  /** keep: 홈에서 이어질 때. 원판의 각도와 흩어지는 연기를 그대로 둔다 */
  function reset(p, keep = false) {
    (me = p), (R.state.side = p ? -1 : 1);
    for (const q of [0, 1]) [TEAM_COL[q], TEAM_HOT[q]] = q === p ? COOL : WARM;
    const yaw = keep && fate ? fate.yaw : 0;
    units = Array.from({ length: RULE.TEAM * 2 }, (_, i) => ({ id: i, p: Math.floor(i / RULE.TEAM), k: i % RULE.TEAM, mo: Motion.make(i % RULE.TEAM), seed: ((i * 7.31) % 10) / 10, x: 0, z: 0, yaw: 0, fresh: true, flash: 0, real: 0, big: 1, rec: 0, recA: 0, puff: Math.random(), lift: 0, hp: 1, hpLag: 1, vx: 0, vz: 0, gone: 0, toss: 1, leap: null, wt: 0, foot: 0 }));
    towers = TOWERS.map((t) => ({ ...t, flash: 0, hot: 0, lag: 0, dead: false }));
    spans = BRIDGES.map((b) => ({ on: !!START_OPEN[b.g], t: 99, k: START_OPEN[b.g], from: START_OPEN[b.g], w: 0 })), (rubble = []);
    fate = { yaw, from: 0, to: 0, t: 1, T: 0, slot: -1, hot: 0, last: 0, sp: 0, lit: 0 };
    mobs.clear(), shots.clear(), wild.clear(), newborn.clear(), (corpses = []), (gate = { k: 0, mark: 0, x: 0, z: 0, mo: Beasts.make('gate') });
    (bodies = []), keep || (fx = []), (jobs = []), (rite = null), (left0 = false), (nums = []), (props = []), (echoes = []), (zones = []), range.fill(0), (shake = stop = flash = hurt = gray = nightK = 0), (cine = soul = lastV = null), (wreck = []), (snap = true);
  }

  // ------------------------------------------------ 효과의 재료
  /** 화면에 보일 만큼 가까운지 */
  const near = (x, z, m = 1) => Math.abs(x - cam.x) < cam.dist * 0.62 * m && Math.abs(z - cam.z) < cam.dist * 0.5 * m;
  /** 암전 때 빛이 닿는 곳인지 */
  const lit = (x, z) => nightK < 0.45 || spots.some(([a, b, r]) => Math.hypot(x - a, z - b) < r - 0.4);
  /** 지금 내 화면에 보이는 자리인지 (작은 지도가 쓴다) */
  function inView(x, z) { const p = R.screen(x, 0.8, z); return p.x > 0 && p.y > 0 && p.x < innerWidth && p.y < innerHeight && lit(x, z); }
  /** 효과 하나. m 방식, t 종류, life 수명. 시간에 따라: size a->b, 밝기는 처음 in 과 끝 out 비율 */
  function put(o) {
    if (fx.length > 1700) return null;
    const e = { m: 1, x: 0, y: 0.5, z: 0, rot: 0, spin: 0, s0: 1, s1: null, w: 1, c: [1, 1, 1], a: 1, life: 0.5, age: 0, vx: 0, vy: 0, vz: 0, g: 0, dr: 0, in: 0.08, out: 0.6, q1: Math.random(), q2: 0, q3: 0, ex: 0, ey: 0, ez: 0, ...o };
    fx.push(e);
    return e;
  }
  const later = (s, f) => jobs.push({ t: s, f });
  const glow = (x, y, z, c, s = 1, life = 0.4, a = 1) => put({ t: FXT.GLOW, x, y, z, c, s0: s, s1: s * 0.7, life, a, in: 0.05 });
  const ring = (x, z, c, r0, r1, life = 0.5, a = 1, w = 0.16) => put({ m: 0, t: FXT.SHOCK, x, y: 0.07, z, c, s0: r0, s1: r1, life, a, in: 0.02, out: 0.75, q2: w, ease: 1 });
  function sparks(x, y, z, c, n, sp = 5, size = 0.07, life = 0.55, up = 0.8) {
    for (let i = 0; i < n; i++) {
      const a = rand(TAU), v = sp * rand(0.35, 1), u = rand(-0.2, 1) * sp * up;
      put({ m: 2, t: FXT.SPARK, x, y, z, c, s0: size * rand(0.7, 1.4), life: life * rand(0.6, 1.3), vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: u, g: 9, dr: 1.8, trail: 0.07, in: 0 });
    }
  }
  function smoke(x, y, z, c, n, r = 0.4, size = 0.8, life = 0.9, a = 0.55) {
    for (let i = 0; i < n; i++) put({ t: FXT.SMOKE, x: x + rand(-r, r), y: y + rand(0, r), z: z + rand(-r, r), c, a, s0: size * rand(0.4, 0.8), s1: size * rand(1.2, 1.9), rot: rand(TAU), spin: rand(-0.6, 0.6), life: life * rand(0.7, 1.3), vx: rand(-0.6, 0.6), vz: rand(-0.6, 0.6), vy: rand(0.2, 0.9), q1: Math.random() });
  }
  const motes = (x, z, c, n, r = 0.4, h = 1.4) => { for (let i = 0; i < n; i++) put({ t: FXT.GLOW, x: x + rand(-r, r), y: rand(0.2, h), z: z + rand(-r, r), c, s0: rand(0.06, 0.16), life: rand(0.7, 1.7), vy: rand(0.8, 2.6), vx: rand(-0.6, 0.6), vz: rand(-0.6, 0.6), dr: 0.6, in: 0.02 }); };
  const flat = (t, x, z, c, r0, r1, life, a = 1, o = {}) => put({ m: 0, t, x, y: 0.06, z, c, s0: r0, s1: r1, life, a, ...o });
  const beam = (t, a, b, c, w, life, al = 1) => put({ m: 2, t, x: a[0], y: a[1], z: a[2], ex: b[0], ey: b[1], ez: b[2], c, s0: w, s1: w * 0.4, life, a: al, in: 0.02, out: 0.7 });
  const pillar = (x, z, c, w, h, life, a = 1, o = {}) => put({ t: FXT.PILLAR, x, y: h * 0.86, z, c, s0: w, sy: h, life, a, ...o });
  /** 구슬이 떠올라 빛나며 유닛에게 스며든다 */
  function orbRise(orb, id, life = 0.7) {
    const u = units[id], c = orbCol(orb);
    put({ t: FXT.ORB, x: u.x, y: 1.5, z: u.z, c, s0: 0.12, s1: 0.56, vy: 1.7, dr: 3, life, a: 1, in: 0.12, out: 0.8, tq: orbIndex(orb), q2: 1.1, ease: 1, stick: id });
    flat(FXT.RUNE, u.x, u.z, c, 0.4, 1.5, life + 0.25, 0.9, { ease: 1, spin: 1.4, follow: id });
    later(life * 0.92, () => (sparks(u.x, 2, u.z, c, 12, 3.4, 0.05, 0.5), glow(u.x, 1.6, u.z, c, 1.7, 0.3, 0.9)));
  }

  /** 구슬이 [받는 유닛, 준 유닛] 사이를 포물선으로 날아간다. 보이지 않는 유닛의 자리는 드러내지 않는다 */
  function trade(list, c) {
    const V0 = lastV, on = (id) => { const q = V0?.u[id]; return q && q.alive && !q.hid && near(units[id].x, units[id].z, 1.6); };
    for (const [to, from] of list) {
      if (!on(to)) continue;
      const b = units[to], T = 0.75;
      ring(b.x, b.z, c, 1.7, 0.3, 0.45, 0.9), motes(b.x, b.z, c, 8);
      if (on(from)) V0.u[from].o.slice(0, 2).forEach(([t], i) => {
        const a = units[from], g = 13, col = orbCol(t);
        put({ t: FXT.ORB, x: a.x, y: 1.5, z: a.z, c: col, s0: 0.3, s1: 0.3, life: T, vx: (b.x - a.x) / T, vz: (b.z - a.z) / T, vy: (g * T) / 2 + i * 0.6, g, in: 0.02, out: 0.95, tq: orbIndex(t), q2: 1.2 });
      });
      later(T, () => (glow(b.x, 1.5, b.z, c, 1.8, 0.35), flat(FXT.RUNE, b.x, b.z, c, 0.4, 1.5, 0.8, 0.9, { ease: 1, spin: -2, follow: to }), sparks(b.x, 1.5, b.z, c, 9, 3.4, 0.05, 0.45)));
    }
  }
  /** 몸짓을 시작한다. hit 은 맞는 순간까지의 시간 */
  const begin = (u, name, hit = 0.25, stay = 1) => Motion.begin(u.mo, name, hit, stay);
  /** 몸이 지나간 자리에 남는 잔상 */
  function echo(u, c, life = 0.35, x = u.x, z = u.z) {
    if (echoes.length > 14 || u.gone || u.hid || !near(x, z)) return;
    echoes.push({ k: u.k, x, y: u.y || 0, z, s: sizeOf(u), c, seed: u.seed, t: 0, life, b: Float32Array.from(u.mo.out) });
  }
  /** 땅에서 솟았다 가라앉는 수정 */
  const spike = (x, z, c, s, life, yaw = rand(TAU), at = 0) => props.length < 90 && props.push({ x, z, c, s, life, yaw, t: -at, r: Math.random() });
  function trails(d) {
    for (let i = echoes.length - 1; i >= 0; i--) {
      const e = echoes[i];
      if ((e.t += d) > e.life) { echoes.splice(i, 1); continue; }
      const k = e.t / e.life;
      R.hero(e.k, { x: e.x, y: e.y, z: e.z, s: e.s, c: e.c, seed: e.seed, ghost: 0.5 + 0.49 * k, hot: 1, flash: 0.5 * (1 - k) }, e.b);
    }
    for (let i = props.length - 1; i >= 0; i--) {
      const e = props[i];
      if ((e.t += d) > e.life) { props.splice(i, 1); continue; }
      if (e.t < 0) continue;
      const up = Math.min(1, e.t / 0.1), k = smooth(e.life - 0.35, e.life, e.t);
      R.inst('crystal', { x: e.x, y: -1.3 * e.s * (1 - up) - 1.2 * e.s * k * k, z: e.z, s: e.s, yaw: e.yaw, pitch: 0.24 * (e.r - 0.2), c: e.c, seed: e.r, kind: 3, hot: 1 - k });
    }
    for (let i = zones.length - 1; i >= 0; i--) {
      const e = zones[i], c = TEAM_HOT[e.p], k = clamp((e.t += d) / e.T);
      if (e.t > e.T) { zones.splice(i, 1); continue; }
      if (e.p !== me) { // 상대와 몬스터가 때릴 자리: 어두운 바닥에 붉은 테두리, 안쪽부터 붉게 차오른다
        R.quad(0, FXT.DANGER, e.x, 0.055, e.z, e.yaw || 0, e.r, e.r, FOE, 1, k, 0, e.arc || 0);
        continue;
      }
      R.quad(0, FXT.CIRCLE, e.x, 0.055, e.z, 0, e.r, e.r, c, 0.7, k), R.quad(0, FXT.RUNE, e.x, 0.06, e.z, 0, e.r * 0.96, e.r * 0.96, c, 0.4 + 0.4 * k, time * 1.6 + k * 2);
      R.light(e.x, 0.8, e.z, c, 1 + 3 * k, 5);
    }
  }
  /** 두 자리 사이에 선을 긋는 베기 */
  const slit = (a, b, y, c, w = 0.34, life = 0.24) => (beam(FXT.LASER, [a[0], y, a[1]], [b[0], y, b[1]], c, w, life, 1.1), beam(FXT.LASER, [a[0], y, a[1]], [b[0], y, b[1]], [1.6, 1.6, 1.7], w * 0.3, life * 0.8, 1));
  const crescent = (u, yaw, r, arc, c, dir = 1, life = 0.26, y = 0.8, o = {}) => put({ m: 0, t: u.p === me ? FXT.SLASH : FXT.SLASH_FOE, x: u.x, y, z: u.z, rot: yaw, c, s0: r, s1: r * 1.08, life, a: 1, in: 0, out: 0.45, q2: arc, q3: dir, follow: u.id, ...o });
  // ------------------------------------------------ 숫자와 글
  const say = (x, y, z, text, color = '#fff3d2', size = 22, life = 0.95, up = 1.1, side = 0) => nums.length < 90 && nums.push({ x: x + rand(-0.12, 0.12), y, z, text, color, size, life, age: 0, up, side }); // side: 체력바를 가리지 않게 옆으로 비키는 쪽

  // ------------------------------------------------ 소식
  const body = (id) => (id < 10 ? units[id] : id < 30 ? towers[id - 10] : id < 100 ? wild.get(id) : mobs.get(id));
  function hear(e) {
    const V0 = lastV, mineId = V0 && V0.me.fly <= 0 ? me * RULE.TEAM + V0.me.sel : -1, x = e.x, z = e.z;
    const pan = clamp((x - cam.x) / 15, -0.85, 0.85), vol = x === undefined ? 1 : clamp(1.15 - Math.hypot(x - cam.x, z - cam.z) / 27), seen = x === undefined || near(x, z, 1.15);
    switch (e.k) {
      case 'slash': {
        const u = units[e.id], c = TEAM_HOT[u.p], Q = KINDS[u.k], name = Q.acts[e.c], hit = e.t, sz = sizeOf(u) / K0, mine = e.id === mineId, dir = e.c === 1 ? 1 : -1;
        (u.yaw0 = e.yaw), begin(u, name, hit);
        if (!seen) break;
        if (u.k === 3) later(hit, () => (u.toss = 0));
        if (u.k === 2) later(hit, () => { const o = e.c === 1 ? orbAt(u) : tipAt(u); glow(...o, c, 1.3, 0.22), sparks(...o, c, 5, 3, 0.05, 0.3); });
        if (Q.reach) {
          const r = (Q.reach + 0.45) * sz, arc = u.k === 0 ? 1.15 : 1;
          later(Math.max(0, hit - 0.05), () => {
            crescent(u, e.yaw, r, arc * (e.c === 2 ? 0.7 : 1), c, dir, u.k === 0 ? 0.28 : 0.2, 0.75 * sz);
            if (u.k === 1) crescent(u, e.yaw, r * 0.86, arc, c, -dir, 0.18, 0.95 * sz, { a: 0.8 });
          });
          if (e.c === 2) later(hit + 0.02, () => ring(u.x + Math.sin(u.yaw) * 0.8, u.z + Math.cos(u.yaw) * 0.8, c, 0.2, 1.4 * sz, 0.35, 0.7));
        }
        Sound.slash(u.k, e.c, pan, vol * (mine ? 1 : 0.34), mine);
        break;
      }
      case 'hold': units[e.id].mo.t > 0 && units[e.id].mo.t < 1 && (units[e.id].mo.act = null); break;
      case 'hit': {
        const u = body(e.id), byMine = e.by === mineId && mineId >= 0, toMine = e.id === mineId, unit = e.id < 10, mob = e.id >= 100, tp = u?.p, beast = e.id >= 30 && !mob;
        if (!u) break;
        if (e.stop) { if (seen) ring(x, z, [0.3, 0.8, 1.4], 0.4, 1.3, 0.3, 0.9); if (byMine || toMine) say(x, 2.1, z, '막음', '#9fe4ff', 18), Sound.block(pan); }
        if (!e.d) break;
        u.flash = 1;
        if (e.id >= 10 && !mob) u.hot = 1;
        if (!seen) break;
        const c = TEAM_HOT[e.kind === 'beast' ? 1 - me : beast ? units[e.by]?.p ?? 0 : 1 - (tp ?? 0)], big = e.big || e.crit, side = unit ? (hand = -hand) : 0, y = unit ? 1.25 * sizeOf(u) / K0 : mob ? 1.4 : beast ? 1 + u.s : 3.2, by = e.by >= 0 ? units[e.by] : null;
        if (byMine || toMine) say(x, y, z, String(e.d) + (e.crit ? '!' : ''), toMine ? '#ff9b86' : e.crit ? '#ffd76a' : e.kind === 'skill' ? '#b9d2ff' : '#fff6e0', big ? 26 : 20, 0.95, unit ? 0.9 : 1.1, side);
        else if (unit && (by || e.kind === 'tower' || e.kind === 'beast')) say(x, y, z, String(e.d), tp === me ? '#e58d7c' : '#cfc4e6', 14, 0.7, 0.7, side);
        if (e.kind !== 'minion' || toMine) {
          const a = by ? Math.atan2(x - by.x, z - by.z) : rand(TAU), n = byMine || toMine ? (big ? 14 : 8) : 4;
          put({ t: FXT.STAR, x, y: 0.95, z, c, s0: big ? 1.5 : 0.95, s1: 0.2, rot: rand(TAU), life: 0.16, in: 0, a: byMine || toMine ? 1 : 0.6 });
          for (let i = 0; i < n; i++) {
            const b = a + rand(-0.7, 0.7), v = rand(3, 9);
            put({ m: 2, t: FXT.SPARK, x, y: 0.9, z, c: i % 3 ? c : [1.4, 1.2, 0.8], s0: 0.06, life: rand(0.2, 0.5), vx: Math.sin(b) * v, vz: Math.cos(b) * v, vy: rand(0, 4), g: 12, dr: 2, trail: 0.06, in: 0 });
          }
          (u.rec = 1), (u.recA = a);
        }
        if (toMine) (hurt = Math.min(1, hurt + 0.06 + (e.d / (V0.u[mineId]?.max || 800)) * 2.4)), (shake = Math.max(shake, big ? 0.32 : 0.12));
        if (byMine) (stop = Math.max(stop, big ? 0.045 : 0.012)), (shake = Math.max(shake, big ? 0.22 : 0.05));
        Sound.hit(!!big, pan, vol * (byMine || toMine ? 1 : 0.35), byMine || toMine);
        break;
      }
      // -- 스킬 --
      case 'cast': {
        const u = units[e.id], c = TEAM_HOT[u.p], id = KINDS[u.k].id, mine = e.id === mineId, way = [Math.sin(e.yaw), Math.cos(e.yaw)];
        begin(u, e.s, Math.max(e.t, id === 'blade' && e.s === 'q' ? 0.12 : 0.14), 1);
        if (id === 'guard' && e.s === 'r') u.leap = { t: 0, T: e.t, h: 1.7 };
        if (!seen) break;
        if (e.t > 0.3) {
          Sound.charge(e.t, pan, vol * (mine ? 1 : 0.5));
          for (let i = 0; i < 14; i++) later(rand(0, e.t * 0.6), () => { const a = rand(TAU), r = rand(1.2, 2.2); put({ t: FXT.GLOW, x: u.x + Math.sin(a) * r, y: rand(0.3, 2), z: u.z + Math.cos(a) * r, c, s0: 0.14, s1: 0.04, life: 0.28, vx: (-Math.sin(a) * r) / 0.28, vz: (-Math.cos(a) * r) / 0.28, in: 0.1 }); });
        }
        const lane = (far, w, a) => put({ m: 0, t: u.p === me ? FXT.GROUND : FXT.DANGER, x: x + way[0] * far, y: 0.055, z: z + way[1] * far, rot: e.yaw, c: u.p === me ? c : FOE, s0: w, s1: w, sy: far, life: e.t, a: u.p === me ? a : 1, in: 0.1, out: 0.95, q2: u.p === me ? 0 : -1 });
        if (id === 'guard' && e.s === 'r') put({ m: 0, t: u.p === me ? FXT.CIRCLE : FXT.DANGER, x, y: 0.055, z, c: u.p === me ? c : FOE, s0: 4.3, s1: 4.3, life: e.t, a: 1, in: 0.05, out: 0.95 });
        if (id === 'mage' && e.s === 'r') lane(7, 1.15, 1.1), flat(FXT.RUNE, x, z, c, 0.6, 1.9, e.t + 0.2, 1, { ease: 1, spin: 3 });
        if (id === 'star' && e.s === 'r') lane(6, 0.85, 0.9);
        break;
      }
      case 'fire': {
        const u = units[e.id], c = TEAM_HOT[u.p], id = KINDS[u.k].id, mine = e.id === mineId, sx = Math.sin(e.yaw), cz = Math.cos(e.yaw), sz = sizeOf(u) / K0, on = (r) => [x + sx * r, z + cz * r];
        if (!seen) break;
        if (mine) shake = Math.max(shake, e.s === 'r' ? 0.45 : 0.16);
        Sound.skill(id, e.s, pan, vol * (mine ? 1 : 0.5));
        switch (id + e.s) {
          case 'guardq': ring(x, z, c, 0.4, 2, 0.45, 1); for (let i = 0; i < 6; i++) later(i * 0.05, () => (echo(u, TEAM_COL[u.p], 0.28), smoke(u.x, 0.1, u.z, [0.24, 0.2, 0.42], 2, 0.3, 0.8, 0.6, 0.6), glow(u.x + sx * 0.7, 1, u.z + cz * 0.7, c, 1.6, 0.2, 0.7))); break;
          case 'guardr': {
            for (let i = 0; i < 3; i++) later(i * 0.07, () => ring(x, z, i || u.p !== me ? c : [1.5, 1.2, 0.7], 0.4, 4.6 - i * 0.6, 0.55, 1.3, 0.2));
            for (let i = 0; i < 14; i++) { const a = (i * TAU) / 14; spike(x + Math.sin(a) * 4, z + Math.cos(a) * 4, TEAM_COL[u.p].map((q) => q * 0.7), 1.25, 1.5, a, 0.05 + i * 0.012); }
            pillar(x, z, c, 1.6, 4, 0.8, 1.2), flat(FXT.SCORCH, x, z, c, 3.4, 3.4, 2.4, 1), smoke(x, 0.2, z, [0.24, 0.2, 0.42], 16, 2.2, 1.4, 1.2, 0.8), sparks(x, 0.4, z, c, 34, 10, 0.1, 0.8), (shake = Math.max(shake, 0.6 * vol));
            break;
          }
          case 'bladeq': {
            const a = on(-0.4), b = on(4.4);
            slit(a, b, 0.8, c, 0.5, 0.32);
            for (let i = 0; i < 5; i++) later(i * 0.035, () => (echo(u, TEAM_COL[u.p], 0.3), crescent(u, e.yaw + (i % 2 ? 0.5 : -0.5), 1.9, 1.3, c, i % 2 ? 1 : -1, 0.22, 0.6 + i * 0.1)));
            break;
          }
          case 'blader': case 'roguer': glow(x, 1, z, c, 2.4, 0.25), smoke(x, 0.4, z, TEAM_COL[u.p].map((q) => q * 0.3), 8, 0.5, 1, 0.7, 0.8); break;
          case 'mageq': glow(e.tx, 0.6, e.tz, c, 2, 0.4), beam(FXT.LASER, orbAt(u), [e.tx, 0.2, e.tz], c, 0.12, 0.3, 0.8); break;
          case 'mager': {
            const o = tipAt(u), far = 14.4 * Math.min(1, wallAt(x, z, x + sx * 14.4, z + cz * 14.4)), b = [x + sx * far, 1, z + cz * far], h = c.map((q) => q * 0.5 + 0.8);
            if (u.p !== me) beam(FXT.DART, o, b, FOE, 1.25, 0.42);
            beam(FXT.LASER, o, b, c, 2.4, 0.55, 1.4), beam(FXT.LASER, o, b, h, 1.0, 0.45, 1.5), beam(FXT.BOLT, o, b, h, 1.7, 0.4, 1.2);
            for (let i = 0; i < 12; i++) { const r = 1 + i * 1.12; if (r > far) break; const px = x + sx * r, pz = z + cz * r; ring(px, pz, c, 0.3, 1.5, 0.5, 0.6), sparks(px, 0.8, pz, c, 5, 6, 0.08), i % 2 && smoke(px, 0.2, pz, TEAM_COL[u.p].map((q) => q * 0.3 + 0.05), 2, 0.6, 1, 0.9, 0.6); }
            put({ m: 0, t: FXT.GROUND, x: x + sx * far / 2, y: 0.055, z: z + cz * far / 2, rot: e.yaw, c, s0: 1.2, s1: 0.3, sy: far / 2, life: 0.5, a: 1.4, in: 0, out: 0.3 }), (flash = Math.max(flash, 0.16 * vol)), (flashC = c.map((q) => q * 5)), (shake = Math.max(shake, 0.5 * vol));
            break;
          }
          case 'starq': (u.toss = 0), crescent(u, e.yaw, 1.6, 1, c, -1, 0.2, 1); break;
          case 'starr': (u.toss = 0), glow(x + sx, 1.2, z + cz, c, 4, 0.3), ring(x, z, c, 0.4, 2.6, 0.4, 1.1), sparks(x + sx, 1.1, z + cz, c, 24, 8, 0.1); break;
          case 'rogueq': smoke(x, 0.5, z, [0.12, 0.09, 0.22], 16, 0.5, 1.2, 1.1, 0.9), echo(u, TEAM_COL[u.p], 0.6), ring(x, z, [0.4, 0.3, 1], 0.4, 1.8, 0.5, 0.7); break;
        }
        break;
      }
      case 'cone': zones.push({ x, z, r: e.r, yaw: e.yaw, arc: e.arc, p: 2, t: 0, T: e.t }); break;
      case 'zone': zones.push({ x, z, r: e.r, p: e.p, t: 0, T: e.t }), later(e.t, () => {
        if (e.p > 1 || !near(x, z, 1.15)) return; // 몬스터의 것은 몸짓(bact)이 그린다
        const c = TEAM_HOT[e.p];
        for (let i = 0; i < 9; i++) { const a = i * 2.4, r = Math.sqrt(i / 9) * e.r * 0.85; spike(x + Math.sin(a) * r, z + Math.cos(a) * r, TEAM_COL[e.p].map((q) => q * 0.8), rand(0.7, 1.1), 1.1, a, i * 0.012); }
        pillar(x, z, c, 1.7, 3, 0.7, 1.1), ring(x, z, c, 0.4, e.r + 0.4, 0.45, 1.2, 0.2), sparks(x, 0.3, z, c, 24, 7, 0.08), Sound.skill('mage', 'burst', pan, vol);
      }); break;
      case 'boom': if (seen) ring(x, z, TEAM_HOT[e.p], 0.4, 3, 0.5, 1.4, 0.22), ring(x, z, e.p === me ? [1.5, 1.2, 0.8] : TEAM_HOT[e.p], 0.2, 2, 0.35, 1), glow(x, 1, z, TEAM_HOT[e.p], 4.5, 0.4), sparks(x, 0.8, z, TEAM_HOT[e.p], 34, 10, 0.1), smoke(x, 0.4, z, TEAM_COL[e.p].map((q) => q * 0.25 + 0.06), 12, 0.8, 1.3, 1, 0.8), flat(FXT.SCORCH, x, z, TEAM_HOT[e.p], 2, 2, 2, 1), (shake = Math.max(shake, 0.4 * vol)), Sound.skill('star', 'burst', pan, vol); break;
      case 'cover': { const u = units[e.id]; if (near(u.x, u.z)) glow(u.x, 1, u.z, [0.3, 0.8, 1.4], 2, 0.35, 0.8), ring(u.x, u.z, [0.3, 0.8, 1.4], 1.5, 0.7, 0.35, 0.8); break; }
      case 'daze': if (seen) ring(x, z, [1.5, 1.2, 0.6], 0.3, 1.3, 0.3, 0.9), sparks(x, 1.5, z, [1.5, 1.3, 0.7], 8, 4, 0.06, 0.4), e.id === mineId && say(x, 2.3, z, '기절', '#ffe08a', 20, 0.9), Sound.daze(pan, vol * (e.id === mineId ? 1 : 0.5)); break;
      case 'root': if (seen && e.id < 10) for (let i = 0; i < 5; i++) spike(x + Math.sin(i * 1.26) * 0.62, z + Math.cos(i * 1.26) * 0.62, [0.4, 0.35, 1.2], 0.62, e.t, i * 1.26); break;
      case 'again': { const u = units[e.id]; if (near(u.x, u.z)) ring(u.x, u.z, SOUL, 0.3, 1.8, 0.4), e.id === mineId && say(u.x, 2.4, u.z, '다시 쓸 수 있음', '#ffe08a', 18, 1.1); break; }
      case 'level': {
        const u = units[e.id];
        if (seen) pillar(x, z, SOUL, 0.9, 2.8, 0.9, u.p === me ? 1 : 0.6, { follow: e.id }), ring(x, z, SOUL, 0.3, 1.9, 0.55, 0.9), motes(x, z, SOUL, 12);
        if (e.id === mineId) say(x, 2.5, z, `레벨 ${e.l}`, '#ffe08a', 26, 1.3), Sound.level(), e.up && later(0.35, () => (say(u.x, 2.2, u.z, `${e.up.includes('r') ? '궁극기' : '스킬'} 강화`, '#d9c2ff', 19, 1.2), Sound.learn()));
        break;
      }
      case 'recall': if (seen) flat(FXT.RUNE, x, z, TEAM_HOT[units[e.id].p], 0.3, 1.5, 0.6, 1, { ease: 1, spin: 2 }), Sound.recall(pan, vol * (e.id === mineId ? 1 : 0.3)); break;
      case 'unrecall': { const u = units[e.id]; if (near(u.x, u.z)) smoke(u.x, 0.3, u.z, [0.2, 0.16, 0.4], 5, 0.4, 0.7, 0.5, 0.5), e.id === mineId && Sound.no(); break; }
      case 'back': {
        const u = units[e.id], c = TEAM_HOT[u.p];
        for (const [a, b] of [[e.x0, e.z0], [x, z]]) if (near(a, b, 1.15)) pillar(a, b, c, 1, 3.4, 0.8, 1.2), ring(a, b, c, 1.6, 0.3, 0.4), motes(a, b, c, 18);
        u.fresh = true;
        if (e.id === mineId) (snap = true), Sound.rise(0, 0.9);
        break;
      }
      case 'die': {
        const u = units[e.id], c = TEAM_COL[u.p];
        Object.assign(u, { gone: 0.001, x, z, yaw: e.yaw, fall: e.fall ? 0.001 : 0 }), (u.mo.act = null);
        if (e.id === mineId) (stop = 0.16), (shake = 0.6), (hurt = 0.8);
        else if (e.by === mineId && mineId >= 0) (stop = 0.12), (shake = 0.4);
        Sound.die(pan, Math.max(vol, u.p === me ? 0.25 : 0.12), !!e.fall);
        if (!seen) break;
        if (e.fall) say(x, 1.6, z, '추락!', '#ffb08a', 26, 1.3, 0.2);
        else ring(x, z, c, 0.3, 2.8, 0.7, 1), smoke(x, 0.2, z, [0.1, 0.07, 0.18], 8, 0.5, 1, 1);
        motes(x, z, TEAM_HOT[u.p], 22);
        break;
      }
      case 'mdie': {
        const m = mobs.get(e.id);
        mobs.delete(e.id);
        if (!seen) break;
        const c = TEAM_HOT[e.p];
        if (e.type === 3) smoke(x, 0.5, z, [0.2, 0.16, 0.34], 7, 0.4, 0.8, 0.7, 0.8);
        else bodies.push({ x, z, yaw: m ? m.yaw : 0, s: mobSize(e.type), c: m?.rich ? RICH : TEAM_COL[e.p], seed: m ? m.seed : 0.5, t: 0, fall: e.fall, rich: m && m.rich, r: Math.random() });
        if (!e.fall) motes(x, z, c, e.type === 2 ? 14 : 6, 0.3, 0.9), sparks(x, 0.6, z, c, e.type === 2 ? 12 : 5, 4);
        Sound.pop(pan, vol * (e.by === mineId ? 0.9 : 0.25), e.type === 2);
        break;
      }
      case 'fall': { // 타워가 무너진다
        const t = towers[e.id - 10], c = TEAM_HOT[e.p], y = 3.4, k = 1;
        t.dead = true;
        if (e.core) { (cine = { id: e.id - 10, x, z, p: e.p, win: e.p !== me, t: 0 }), (flash = 0.5), (flashC = c.map((q) => q * 5)), (shake = 1), (stop = 0.3), Sound.coreCrack(); break; }
        (flash = near(x, z) ? 0.7 : 0.15), (flashC = c.map((v) => v * 6)), (shake = near(x, z) ? 1 : 0.35);
        for (let i = 0; i < 4; i++) later(i * 0.12, () => ring(x, z, i & 1 ? c : [1.5, 1, 0.5], 0.5, (4 + i * 1.6) * k, 0.8, 1.2, 0.2));
        pillar(x, z, c, 1.7 * k, 5 * k, 1.6, 1.3);
        sparks(x, y, z, c, 60, 11, 0.12, 1.1), sparks(x, 1.2, z, [1.4, 1, 0.6], 40, 8, 0.1, 0.9), smoke(x, 0.4, z, [0.22, 0.17, 0.3], 26, 1.6 * k, 1.7, 1.8, 0.9), motes(x, z, c, 40, 1.4, 4);
        flat(FXT.SCORCH, x, z, c, 3 * k, 3 * k, 6, 1);
        Sound.towerFall(pan, Math.max(0.5, vol), false, e.p === me);
        break;
      }
      case 'aim':
        if (e.to === mineId) { const t = towers[e.id - 10]; ring(t.x, t.z, [1.5, 0.3, 0.1], RULE.TOWER_R, 1, 0.45, 0.9, 0.06), Sound.aimed(); }
        break;
      case 'tshot': { const t = towers[e.id - 10]; if (near(t.x, t.z)) glow(t.x, t.core ? CORE_Y : 3.6, t.z, TEAM_HOT[t.p], t.core ? 5 : 2.6, 0.25), Sound.tower(clamp((t.x - cam.x) / 15, -0.8, 0.8), clamp(1.1 - Math.hypot(t.x - cam.x, t.z - cam.z) / 26)); break; }
      case 'rise': {
        const c = TEAM_COL[units[e.id].p];
        if (seen) pillar(x, z, c, 0.8, 2, 0.9), ring(x, z, c, 0.3, 1.6, 0.6, 0.9), motes(x, z, TEAM_HOT[units[e.id].p], 10);
        if (units[e.id].p === me) Sound.rise(pan, 0.4 + vol * 0.4);
        break;
      }

      // -- 구슬의 힘 --
      case 'ward': { const u = units[e.id]; if (near(u.x, u.z)) ring(u.x, u.z, orbCol('ward'), 1.6, 0.8, 0.4), glow(u.x, 1, u.z, orbCol('ward', 0.7), 1.8, 0.45), Sound.orb('ward', 0, 0.35); break; }
      case 'crack': if (seen) ring(x, z, [0.4, 0.9, 1.4], 0.6, 1.8, 0.4), sparks(x, 0.9, z, [0.5, 1, 1.5], 14, 5), Sound.crack(pan, vol); break;
      case 'pull':
        if (!seen) break;
        put({ m: 0, t: FXT.SWIRL, x, y: 0.09, z, c: orbCol('vortex'), s0: 4.4, s1: 0.8, life: 0.7, a: 1.1, in: 0.05, ease: 1 });
        for (let i = 0; i < 3; i++) later(i * 0.08, () => ring(x, z, orbCol('vortex', 0.7), 4.6, 0.6, 0.45, 0.8, 0.08));
        glow(x, 0.9, z, orbCol('vortex'), 2.6, 0.7), (shake = Math.max(shake, 0.22 * vol)), Sound.orb('vortex', pan, vol);
        break;
      case 'thud': if (seen) ring(x, z, [0.8, 0.7, 1.3], 0.3, 1.7, 0.4, 0.8), smoke(x, 0.1, z, [0.24, 0.2, 0.36], 7, 0.5, 0.7, 0.6, 0.6), Sound.thud(pan, vol); break;
      case 'hop': if (seen) smoke(x, 0.2, z, orbCol('leap').map((v) => v * 0.3), 8, 0.4, 0.9, 0.7, 0.7), beam(FXT.LASER, [x, 0.5, z], [e.x1, 0.5, e.z1], orbCol('leap'), 0.24, 0.4, 0.8), Sound.orb('leap', pan, vol); break;
      case 'shade': case 'cut': case 'flash': {
        const u = units[e.id], c = e.k === 'flash' ? SOUL : e.k === 'cut' ? TEAM_HOT[u.p] : u.k === 4 ? TEAM_HOT[u.p] : orbCol('shade', 0.3);
        echo(u, TEAM_COL[u.p], 0.4, e.x0, e.z0);
        (u.x = x), (u.z = z), (u.jump = 1);
        if (!near(x, z, 1.2)) break;
        if (e.k === 'cut') {
          begin(u, 'abc'[Math.floor(rand(3))], 0.07), slit([e.x0, e.z0], [x, z], 0.9, c, 0.4, 0.26);
          put({ m: 0, t: u.p === me ? FXT.SLASH : FXT.SLASH_FOE, x, y: rand(0.6, 1.2), z, rot: rand(TAU), c, s0: 1.9, s1: 2.2, life: 0.24, a: 1, in: 0, out: 0.45, q2: 1.2, q3: rand() < 0.5 ? 1 : -1 });
          Sound.slash(1, 1, pan, vol, true);
          break;
        }
        for (const [a, b] of [[e.x0, e.z0], [x, z]]) smoke(a, 0.5, b, c.map((v) => v * 0.3), 9, 0.4, 0.9, 0.7, 0.85), put({ m: 0, t: FXT.SWIRL, x: a, y: 0.08, z: b, c, s0: 0.4, s1: 1.6, life: 0.6, a: 1 });
        beam(FXT.LASER, [e.x0, 0.9, e.z0], [x, 0.9, z], c, 0.3, 0.4, 0.9);
        if (e.k === 'flash') ring(x, z, c, 0.3, 2, 0.4, 0.8), sparks(x, 0.9, z, c, 14, 5), Sound.flash(pan, vol); else Sound.orb('shade', pan, vol);
        break;
      }
      case 'push':
        if (!seen) break;
        put({ m: 0, t: FXT.ARC, x, y: 0.1, z, rot: e.yaw, c: orbCol('push'), s0: 4.3, life: 0.45, a: 1.5, in: 0, out: 0.7, q2: 1.0 });
        later(0.03, () => put({ m: 0, t: FXT.ARC, x, y: 0.5, z, rot: e.yaw, c: orbCol('push', 0.8), s0: 3.9, life: 0.38, a: 1.1, in: 0, out: 0.7, q2: 0.85 }));
        smoke(x + Math.sin(e.yaw) * 1.4, 0.1, z + Math.cos(e.yaw) * 1.4, [0.26, 0.22, 0.34], 8, 0.9, 0.9, 0.6, 0.6), (shake = Math.max(shake, 0.3 * vol)), Sound.orb('push', pan, vol);
        break;
      case 'zap': {
        const P = e.pts, c = orbCol('chain'), h = ORB_ART.chain.hot.map((v) => v * 1.5);
        if (!P.length || !near(P[0][0], P[0][1], 1.2)) break;
        P.forEach((q, i) => i && later((i - 1) * 0.04, () => (beam(FXT.BOLT, [P[i - 1][0], 1, P[i - 1][1]], [q[0], 0.9, q[1]], h, 0.6, 0.3), sparks(q[0], 0.9, q[1], h, 6, 4, 0.05, 0.35), glow(q[0], 0.9, q[1], c, 1.2, 0.25))));
        Sound.orb('chain', clamp((P[0][0] - cam.x) / 15, -0.8, 0.8), units[e.id].p === me && e.id === mineId ? 1 : 0.4);
        break;
      }
      case 'heat':
        if (!seen) break;
        ring(x, z, orbCol('heat'), 0.3, 2.3, 0.4, 1.3, 0.24), glow(x, 0.9, z, orbCol('heat', 0.7), 3, 0.4), sparks(x, 0.8, z, orbCol('heat', 0.8), 22, 8, 0.09), smoke(x, 0.5, z, [0.3, 0.12, 0.06], 8, 0.5, 1, 0.8, 0.8), flat(FXT.SCORCH, x, z, orbCol('heat'), 1.7, 1.7, 2.6, 1);
        (shake = Math.max(shake, 0.25 * vol)), Sound.orb('heat', pan, vol);
        break;
      case 'freeze': if (seen) ring(x, z, orbCol('frost', 0.7), 0.3, 1.8, 0.45), sparks(x, 0.8, z, orbCol('frost', 0.8), 16, 4, 0.07), say(x, 2.3, z, '빙결', '#a8ecff', 19, 1), Sound.orb('frost', pan, vol); break;
      case 'hush': if (seen) flat(FXT.MARK, x, z, orbCol('hush', 0.6), 1.9, 0.9, 0.9, 1.2, { follow: e.id, ease: 1 }), say(x, 2.3, z, '구슬 봉인', '#d9a8ff', 19, 1.1), Sound.orb('hush', pan, vol); break;
      case 'will': if (seen) pillar(x, z, orbCol('will'), 0.9, 2.2, 0.8, 1.2), ring(x, z, orbCol('will', 0.7), 0.4, 2.2, 0.5, 1.2), say(x, 2.4, z, '불굴!', '#ffe08a', 24, 1.2), Sound.orb('will', pan, vol); break;
      case 'clone': if (seen) smoke(x, 0.6, z, orbCol('clone').map((v) => v * 0.3), 12, 0.8, 1, 0.8, 0.8), flat(FXT.RUNE, x, z, orbCol('clone'), 0.6, 1.9, 0.7, 1, { ease: 1, spin: 2 }), Sound.orb('clone', pan, vol); break;
      case 'rush': { const u = units[e.id]; if (near(u.x, u.z)) ring(u.x, u.z, orbCol('rush'), 0.3, 1.8, 0.4), Sound.orb('rush', 0, 0.4); break; }
      case 'fade': mobs.delete(e.id); if (seen) smoke(x, 0.5, z, [0.2, 0.16, 0.34], 8, 0.4, 0.9, 0.8, 0.8); break;
      case 'chip': if (seen) sparks(x, 0.9, z, [1, 0.8, 0.6], 6, 4, 0.05, 0.3); break;
      case 'puff': if (seen) ring(x, z, TEAM_HOT[e.p], 0.2, 1.5, 0.32, 0.9, 0.24), glow(x, 0.9, z, TEAM_HOT[e.p], 1.7, 0.25), sparks(x, 0.9, z, TEAM_HOT[e.p], 9, 5, 0.06, 0.4), smoke(x, 0.6, z, TEAM_COL[e.p].map((v) => v * 0.25 + 0.05), 3, 0.3, 0.8, 0.5, 0.5), Sound.puff(pan, vol * 0.7); break;
      case 'ping': if (seen) sparks(x, 0.9, z, orbCol('bounce', 0.7), 7, 6, 0.05, 0.3), glow(x, 0.9, z, orbCol('bounce'), 0.9, 0.2), Sound.orb('bounce', pan, vol * 0.6); break;

      // -- 영혼과 대륙 --
      case 'heal':
        if (near(x, z, 1.2)) ring(x, z, HEAL, 0.5, 5, 0.6, 0.55, 0.08), Sound.heal(pan, vol);
        for (const [i, n] of e.ids) { const q = units[i]; if (q && !q.gone) pillar(q.x, q.z, HEAL, 0.6, 2.4, 0.8, 0.7, { follow: i }), motes(q.x, q.z, HEAL, 12), n > 0 && say(q.x, 2.6, q.z, `+${n}`, '#9dffb8', i === e.id ? 24 : 18, 1.1); }
        break;
      case 'rally': {
        ring(x, z, SOUL, 0.5, 3.4, 0.6, 0.55, 0.07), later(0.16, () => ring(x, z, SOUL, 0.5, 6, 0.7, 0.35, 0.05));
        pillar(x, z, SOUL, 0.8, 4, 0.9, 0.6, { follow: e.id }), flat(FXT.RUNE, x, z, SOUL, 0.6, 2.6, 1.4, 0.8, { ease: 1, spin: 1.6, follow: e.id }), motes(x, z, SOUL, 18), say(x, 3, z, '집합', '#ffe08a', 34, 1.5);
        for (const i of e.ids) { const q = units[i]; if (q && !q.gone) pillar(q.x, q.z, SOUL, 0.6, 2.6, 0.8, 0.6, { follow: i }), motes(q.x, q.z, SOUL, 8); }
        shake = Math.max(shake, 0.3), Sound.rally();
        break;
      }
      case 'soul': {
        const to = units[me * RULE.TEAM + e.to];
        soul = { x: x, z: z, x0: x, z0: z, to: to.id, t: 0, bend: rand(-1, 1) > 0 ? 1 : -1 };
        depart(units[me * RULE.TEAM + e.from], x, z, e.why === 'down'), Sound.soul(e.why);
        break;
      }
      case 'tremble':
        quake = e.t;
        BRIDGES.forEach((b, j) => { if (e.now[b.g] === '1' && e.next[b.g] !== '1') for (const s of SEAMS[j]) if (near(s.x, s.z, 1.2)) smoke(s.x, -0.1, s.z, [0.2, 0.15, 0.3], 1, 0.4, 0.8, 0.9, 0.5), sparks(s.x, 0.1, s.z, [1.8, 0.6, 0.2], 3, 3); });
        (shake = Math.max(shake, 0.2)), Sound.tremble(e.t);
        break;
      case 'shift':
        BRIDGES.forEach((b, j) => {
          if (e.was[b.g] === e.now[b.g]) return;
          const split = e.was[b.g] === '1', mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2, close = near(mx, mz, 1.3);
          if (split) {
            for (let i = 0; i < 9 && rubble.length < 160; i++) { const s = pick(SEAMS[j]), n = Math.random() < 0.5 ? 1 : -1; rubble.push({ x: s.x, y: rand(-0.7, 0), z: s.z, vx: b.dx * n * rand(-0.4, 1) + rand(-0.6, 0.6), vz: b.dz * n * rand(-0.4, 1) + rand(-0.6, 0.6), vy: rand(0.5, 3.4), a: rand(TAU), w: rand(-4, 4), u: rand(-4, 4), s: rand(0.3, 0.95), t: -rand(0, 0.25) }); }
            if (close) { glow(mx, 0.3, mz, [2.2, 0.8, 0.3], 4.5, 0.4, 0.9); for (const s of SEAMS[j]) pillar(s.x, s.z, [1.2, 0.5, 1.5], 0.35, 1.9, 0.6, 0.6), smoke(s.x, -0.2, s.z, [0.26, 0.19, 0.36], 3, 0.7, 1.3, 1.5, 0.65), sparks(s.x, 0.2, s.z, [1.9, 0.8, 0.3], 4, 5); }
          } else later(0.3, () => {
            if (!close) return;
            (shake = Math.max(shake, 0.55)), ring(mx, mz, [0.9, 0.7, 1.7], 0.5, 5.4, 0.6, 0.9, 0.1), Sound.meet?.();
            for (const s of SEAMS[j]) smoke(s.x, 0, s.z, [0.3, 0.24, 0.42], 2, 0.5, 1.1, 1.1, 0.6), sparks(s.x, 0.15, s.z, [1.5, 1.1, 1.9], 6, 5, 0.06, 0.6), motes(s.x, s.z, [1.4, 1, 0.6], 2, 0.4, 0.8);
          });
        });
        (shake = Math.max(shake, 0.5)), Sound.shift();
        break;
      case 'unmix': trade(e.mx, FATE_ART.scramble.tint), Sound.equip(false); break;
      case 'spin': {
        const a = fate.yaw % TAU, d = (((-e.i * FateWheel.STEP - a) % TAU) + TAU) % TAU;
        Object.assign(fate, { from: a, to: a + d + TAU * 5, t: 0, T: e.t, slot: e.i, hot: 0, lit: 0 });
        Sound.spin(clamp(1.2 - Math.hypot(cam.x, cam.z) / 40, 0.3, 1));
        break;
      }
      case 'fate': {
        const F = FATES[e.i], c = FATE_ART[F.id].tint.map((v) => v * 1.5);
        (fate.hot = 1), (flash = 0.22), (flashC = c.map((v) => v * 5)), (shake = Math.max(shake, near(0, 0) ? 0.6 : 0.2));
        (fate.lit = Math.max(6, F.t)), FateWheel.seat(e.i, F0(F.id));
        later(0.35, () => (pillar(0, -FateWheel.SLOT_R * WHEEL_K, c, 1, 4.2, 1.2, 0.6), ring(0, 0, c, 1, WELL_R + 1, 0.7, 0.55, 0.09)));
        for (let i = 0; i < 3; i++) later(i * 0.22, () => ring(0, 0, c, 3, 58, 2.4, 0.7 - i * 0.15, 0.04));
        motes(0, 0, c, 40, 5, 1);
        if (F.id === 'ward') for (const t of towers) if (!t.dead && (e.p === 2 || t.p === e.p)) ring(t.x, t.z, c, 0.5, 3.4, 0.8), pillar(t.x, t.z, c, 1.4, 3.4, 1.1);
        if (F.id === 'titan') for (const id of e.ids || []) { const u = units[id]; ring(u.x, u.z, c, 0.4, 2.8, 0.7), pillar(u.x, u.z, c, 1.1, 2.8, 1.1, 1, { follow: id }); }
        if (F.id === 'over') for (const u of units) if (!u.gone) later(rand(0.1, 0.5), () => near(u.x, u.z) && (beam(FXT.BOLT, [u.x, 5, u.z], [u.x, 0.8, u.z], c, 0.5, 0.35), sparks(u.x, 1, u.z, c, 8, 4)));
        if (F.id === 'scramble') for (const m of e.mx) later(0.25, () => trade(m, c));
        Sound.fate(F.id);
        break;
      }

      // -- 균열 --
      case 'omen': Sound.omen(), near(x, z) && (ring(x, z, TEAM_HOT[2], 0.3, 5, 0.9, 0.9, 0.08), (shake = Math.max(shake, 0.25))); break;
      case 'burn': if (near(e.x, e.z)) beam(FXT.LASER, [(e.p ? 1 : -1) * (SPRING_X + HALL_R - 0.25), 2.05, 0], [e.x, 0.9, e.z], TEAM_HOT[e.p], 0.2, 0.4), glow(e.x, 0.9, e.z, TEAM_HOT[e.p], 1.8, 0.3), sparks(e.x, 0.6, e.z, TEAM_HOT[e.p], 10, 4); break;
      case 'breach': {
        const c = TEAM_HOT[2];
        newborn.add(e.id), Sound.breach(Math.max(0.3, vol));
        later(1, () => { const b = wild.get(e.id); if (b) Beasts.begin(b.mo, 'roar', 0.5), Sound.beast('roar', e.i, pan, vol); });
        if (!near(x, z, 1.2)) break;
        (flash = Math.max(flash, 0.12)), (flashC = [3, 1, 6]), (shake = Math.max(shake, 0.7));
        for (let i = 0; i < 2; i++) later(i * 0.16, () => ring(x, z, c, 0.4, 7 + i * 2, 0.8, 0.5, 0.06));
        pillar(x, z - GATE_Z, c, 1.6, 7, 0.9, 0.5), sparks(x, 1.4, z - 1.4, c, 46, 10, 0.1, 0.9), smoke(x, 0.3, z - 1, [0.17, 0.08, 0.3], 22, 1.8, 1.7, 1.7, 0.85);
        for (let i = 0; i < 9; i++) { const a = (i * TAU) / 9; spike(x + Math.sin(a) * 4.2, z + Math.cos(a) * 3.8, [0.5, 0.14, 1], rand(0.8, 1.4), 2.6, a, i * 0.03); }
        break;
      }
      case 'spire': if (seen) { for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + 0.3, r = i % 2 ? 0.95 : 0.4; spike(x + Math.sin(a) * r, z + Math.cos(a) * r, WARM[0], rand(0.9, 1.4), 0.9, a, i * 0.015); } ring(x, z, FOE, 0.3, 2, 0.45, 1), sparks(x, 0.4, z, FOE, 14, 7), smoke(x, 0.2, z, [0.16, 0.03, 0.05], 7, 0.7, 1, 0.9, 0.85), Sound.thud(pan, vol); } break;
      case 'bact': bact(e, seen, pan, vol); break;
      case 'bdie': {
        const b = wild.get(e.id), c = TEAM_HOT[2];
        wild.delete(e.id);
        if (!seen) break;
        if (b) corpses.push(Object.assign(b, { x, z, yaw: e.yaw, t: 0, gone2: e.gone })), (b.mo.act = null);
        if (e.gone) { smoke(x, 1.2, z, [0.2, 0.09, 0.34], 22, 1.4, 2, 1.3, 0.8); break; }
        ring(x, z, c, 0.3, 6, 0.8, 0.55, 0.07), sparks(x, 1.4, z, c, 36, 11, 0.1, 0.9), motes(x, z, c, 40, 1.8, 3.4), smoke(x, 0.6, z, [0.17, 0.08, 0.3], 24, 1.7, 2.1, 1.5, 0.85);
        (shake = Math.max(shake, 0.6 * vol)), (stop = Math.max(stop, e.by === mineId ? 0.12 : 0)), pillar(x, z, c, 1.3, 5.5, 0.9, 0.5), flat(FXT.SCORCH, x, z, c, 3.8, 3.8, 4, 0.7);
        Sound.beast('die', e.i, pan, vol);
        break;
      }
      case 'seal': if (near(x, z, 1.2)) ring(x, z, TEAM_HOT[2], 4, 0.3, 0.7, 0.8), smoke(x, 0.4, z - 1.4, [0.2, 0.09, 0.34], 12, 1.4, 1.4, 1.2, 0.8), Sound.shift(); break;
      case 'boon': {
        const c = BOON_COL[e.b];
        for (const q of V0?.u || []) if (q.p === e.p && q.alive && !q.hid && near(q.x, q.z)) pillar(q.x, q.z, c, 0.8, 2.8, 1, 0.9, { follow: q.id }), ring(q.x, q.z, c, 0.3, 1.7, 0.6, 0.9), motes(q.x, q.z, c, 14);
        Sound.boon(e.p === me);
        break;
      }

      // -- 자원 --
      case 'gold': {
        const big = e.n >= 100, own = e.id === mineId;
        if (!own) { if (seen) sparks(x, 0.7, z, [1.6, 1.1, 0.35], 3, 2.4, 0.04, 0.4); break; } // 다른 유닛이 벌어 온 금화
        if (seen) say(x, big ? 2.6 : 1.5, z, `+${e.n}`, '#ffd76a', big ? 24 : 17, 1, 0.9), glow(x, 0.8, z, [1.5, 1, 0.3], 1, 0.4, 0.7), sparks(x, 0.7, z, [1.6, 1.1, 0.35], big ? 12 : 5, 3, 0.05, 0.5);
        Sound.gold(big);
        break;
      }
      case 'equip': orbRise(e.t, e.id), e.up && glow(units[e.id].x, 1.4, units[e.id].z, orbCol(e.t), 2.6, 0.6); break;
      case 'armed': { const u = units[e.id], q = V0?.u[e.id]; if (q && q.alive && !q.hid && near(u.x, u.z)) orbRise(e.t, e.id); break; }
      case 'wave': Sound.wave(e.big, e.rich); break;
      case 'count': break; // 의식의 소리는 ritual 이 낸다
      case 'fight': Sound.fight(); break;
      case 'no': Sound.no(); break;
      case 'over': if (!cine) { const t = towers[me * 4 + 3]; cine = { id: -1, x: t.x, z: t.z, p: 1 - me, win: e.win === me, t: POSE - 1 }; } break; // 시간이 다 되어 끝났으면 무너지는 장면 없이 우리 본대 앞에 선다
    }
  }

  // ------------------------------------------------ 마지막 장면
  // 본대 타워에 금이 가며 빛이 새어 나온다 -> BOOM 에 수정이 터지고 성채가 주저앉는다 -> POSE 부터 다섯 유닛이 그 앞에 모인다.
  // 이긴 쪽은 무기를 치켜들고 하늘에 불꽃이 터진다. 진 쪽은 무릎을 꿇은 채 재가 되어 흩어진다.
  const BOOM = 2.7, POSE = 4.8, GILT = [1.6, 1.1, 0.4], LINE = [[0, 6.2], [-2.7, 5.2], [2.7, 5.2], [-5.1, 3.9], [5.1, 3.9]];
  const toss = (n, x, y, z, v, up, o = {}) => { const a = o.a ?? rand(TAU); wreck.length < 130 && wreck.push({ n, x: x + Math.sin(a) * 0.5, y, z: z + Math.cos(a) * 0.5, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: up, a: rand(TAU), b: rand(TAU), w: rand(-6, 6), u: rand(-6, 6), s: 0.6, c: [0.5, 0.4, 1], k: 4, r: Math.random(), ...o }); };
  /** 터지는 순간 */
  function shatter(F) {
    const { x, z } = F, c = TEAM_HOT[F.p], dim = TEAM_COL[F.p], W = [1.9, 1.7, 1.4];
    (flash = 1.1), (flashC = c.map((q) => q * 4 + 2.5)), (shake = 1.5), (stop = 0.24);
    for (let i = 0; i < 7; i++) later(i * 0.09, () => ring(x, z, i % 3 === 1 ? GILT : i ? c : W, 0.8, 9 + i * 3.4, 1.1, 1.2, 0.12));
    pillar(x, z, W, 1.5, 15, 0.7, 1.3), pillar(x, z, c, 3.4, 13, 1.9, 1.2), beam(FXT.LASER, [x, 0, z], [x, 34, z - 9], c, 2.6, 1.5, 1.2), beam(FXT.LASER, [x, 0, z], [x, 34, z - 9], W, 0.9, 1, 1.2);
    for (let i = 0; i < 14; i++) { const a = (i * TAU) / 14 + 0.1, L = rand(7, 13); beam(FXT.LASER, [x, CORE_Y - 1, z], [x + Math.sin(a) * L, rand(0.2, 7), z + Math.cos(a) * L], i & 1 ? c : GILT, 0.42, 0.6, 1); }
    sparks(x, CORE_Y, z, c, 90, 17, 0.16, 1.4), sparks(x, CORE_Y, z, GILT, 60, 13, 0.12, 1.5), sparks(x, 1.5, z, W, 40, 11, 0.1, 0.9), glow(x, CORE_Y, z, W, 9, 0.5, 1.2), motes(x, z, c, 60, 2.6, 7);
    for (let i = 0; i < 40; i++) { const a = (i * TAU) / 40, s = rand(4, 9); put({ t: FXT.SMOKE, x: x + Math.sin(a) * 1.8, y: rand(0.2, 1), z: z + Math.cos(a) * 1.8, c: [0.24, 0.19, 0.33], a: 0.85, s0: rand(1, 1.7), s1: rand(2.8, 4.4), rot: rand(TAU), spin: rand(-0.5, 0.5), life: rand(1.6, 2.8), vx: Math.sin(a) * s, vz: Math.cos(a) * s, vy: rand(0.3, 1.8), dr: 2.1 }); }
    for (let i = 0; i < 14; i++) smoke(x, rand(1, 4.5), z, [0.2, 0.15, 0.28], 1, 1.6, 2.6, 2.2, 0.8);
    flat(FXT.SCORCH, x, z, c, 7.5, 7.5, 30, 1);
    for (let i = 0; i < 34; i++) toss('crystal', x, CORE_Y + rand(-1, 1), z, rand(3, 12), rand(1, 10), { s: rand(0.4, 1.3), c: dim, k: 3 });
    for (let i = 0; i < 40; i++) toss('chunk', x, rand(0.8, 4), z, rand(2, 8), rand(3, 10), { s: rand(0.4, 1.25), c: [0.45, 0.3, 1.2], k: 2 });
    [1.28, 2.12].forEach((s, i) => toss('halo', x, CORE_Y, z, rand(3, 4), rand(6, 9), { a: Math.PI + (i ? 0.9 : -0.9), s, w: rand(2, 4), u: rand(3, 5), k: 4, c: dim })); // 고리는 유닛이 설 앞쪽을 피해 뒤로 날아간다
    for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16; spike(x + Math.sin(a) * 4.4, z + Math.cos(a) * 4.4, dim.map((q) => q * 0.7), rand(1.2, 2), 2.6, a, 0.05 + i * 0.012); }
    Sound.towerFall(0, 1, true, F.p === me);
  }
  /** 한 장면. 카메라가 볼 곳을 돌려준다 */
  function finale(v, d, dt) {
    const F = cine, was = F.t, { x, z } = F, c = TEAM_HOT[F.p], pass = (s) => was < s && F.t >= s, t = (F.t += dt);
    if (t < BOOM) { // 금이 가고, 새어 나온 빛이 사방으로 뻗고, 돌이 떨어진다
      const k = t / BOOM;
      shake = Math.max(shake, 0.2 + 0.42 * k * k);
      for (let i = 0; i < 16; i++) {
        const on = smooth(i * 0.055, i * 0.055 + 0.14, k); if (on <= 0) continue;
        const a = i * 2.4 + 0.3 * Math.sin(time * 0.8 + i), e = -0.35 + ((i * 0.618) % 1) * 1.5, L = (2.2 + 8.5 * k) * on, w = (0.1 + 0.3 * k) * (0.75 + 0.25 * Math.sin(time * 27 + i * 3));
        R.quad(2, FXT.LASER, x, CORE_Y, z, 0, w, w, i % 3 ? c : GILT, 0.95 * on, 0, 0, 0, 0, x + Math.sin(a) * Math.cos(e) * L, Math.max(0.1, CORE_Y + Math.sin(e) * L), z + Math.cos(a) * Math.cos(e) * L);
      }
      R.quad(1, FXT.GLOW, x, CORE_Y, z, 0, 3 + 6 * k * k, 3 + 6 * k * k, c, 0.5 + 0.7 * k), R.quad(1, FXT.STAR, x, CORE_Y, z, time * 2, 2 + 3.4 * k, 2 + 3.4 * k, GILT, 0.8 * k), R.light(x, CORE_Y, z, c, 8 + 26 * k * k, 16);
      R.quad(0, FXT.RUNE, x, 0.06, z, 0, 4.2 + 2 * k, 4.2 + 2 * k, c, 0.4 + 0.6 * k, time * (0.6 + 5 * k));
      for (let n = d * (30 + 110 * k); n > Math.random(); n--) { const a = rand(TAU), r = rand(5, 9), h = rand(0.3, 9), T = 0.6; put({ t: FXT.GLOW, x: x + Math.sin(a) * r, y: h, z: z + Math.cos(a) * r, c: Math.random() < 0.3 ? GILT : c, s0: 0.12, s1: 0.42, life: T, vx: (-Math.sin(a) * r) / T, vz: (-Math.cos(a) * r) / T, vy: (CORE_Y - h) / T, in: 0.3, out: 0.9 }); }
      if (Math.random() < d * (6 + 26 * k)) toss('chunk', x, rand(2.5, 4.4), z, rand(1, 3), rand(0, 2), { s: rand(0.25, 0.7), c: [0.45, 0.3, 1.2], k: 2 }), smoke(x + rand(-1.8, 1.8), 0.3, z + rand(-1, 1.8), [0.24, 0.19, 0.33], 2, 0.6, 1.4, 1.2, 0.7);
      for (const s of [0.35, 1, 1.55, 2, 2.35]) if (pass(s)) ring(x, z, s > 1.8 ? GILT : c, 0.6, 4 + s * 2, 0.6, 0.9, 0.1), sparks(x, CORE_Y - 1, z, c, 16, 7, 0.09, 0.7), (shake = Math.max(shake, 0.7)), Sound.thud(0, 0.7);
    }
    if (F.id >= 0 && pass(BOOM)) shatter(F);
    if (pass(POSE - 0.24)) stage('veil');
    if (pass(POSE)) { // 다섯 유닛이 모인 자리로
      (snap = true), (shake = 0), mobs.clear(), wild.clear(), shots.clear(), (zones = []), (nums = []), (fx = fx.filter((e) => e.t === FXT.SCORCH)), (wreck = wreck.filter((p) => p.z < z + 2 || LINE.every(([a, b]) => Math.hypot(p.x - x - a, p.z - z - b) > 1.7))), Sound.over(F.win), stage('pose');
      for (const u of units) (u.fresh = true), (u.gone = 0), (u.leap = null), (u.fade = 0), (u.mo.act = null);
      LINE.forEach(([dx, dz], i) => { const X = x + dx, Z = z + dz, s = 0.1 + i * 0.09; later(s, () => (F.win ? (pillar(X, Z, i ? COOL[1] : GILT, 0.9, 5, 0.8, 0.8), ring(X, Z, i ? COOL[1] : GILT, 0.3, 2.2, 0.6, 0.8, 0.1), motes(X, Z, GILT, 16, 0.6, 3)) : smoke(X, 0.2, Z, [0.13, 0.1, 0.2], 8, 0.7, 1.2, 1.6, 0.7))); });
    }
    if (t >= POSE) F.win ? cheer(F, t - POSE, d, pass) : mourn(F, t - POSE, d);
    for (const p of wreck) {
      (p.vy -= 14 * d), (p.x += p.vx * d), (p.y += p.vy * d), (p.z += p.vz * d), (p.a += p.w * d), (p.b += p.u * d);
      const low = p.n === 'halo' ? 0.3 : 0.16 * p.s;
      if (p.y < low && p.vy < 0) (p.y = low), (p.vy *= -0.3), (p.vx *= 0.5), (p.vz *= 0.5), (p.w *= 0.4), (p.u *= 0.4);
      R.inst(p.n, { x: p.x, y: p.y, z: p.z, yaw: p.a, pitch: p.b, s: p.s, c: p.c, seed: p.r, kind: p.k, hot: p.k === 3 ? 0.6 : 0.4 });
    }
    // 카메라: 무너질 때는 올려다보고, 터지면 물러난다. 마지막에는 낮은 곳에서 유닛들을 비춘다
    if (t < BOOM) { const k = smooth(0, BOOM, t); return { x, z: z + 0.5, d: mix(29, 25, k), p: mix(0.86, 0.6, k), y: mix(2.4, 3.9, k), k: 5 }; }
    if (t < POSE) return { x, z: z + 1, d: 30, p: 0.64, y: 2.6, k: 5 };
    const q = t - POSE, e = 1 - Math.exp(-q * 0.55);
    return F.win ? { x, z: z + 3.6, d: mix(20, 15.5, e), p: mix(0.36, 0.44, e), y: 1.5, k: 5 } : { x, z: z + 3.8, d: mix(15.5, 21, e), p: mix(0.46, 0.7, e), y: 1.1, k: 5 };
  }
  /** 마지막에 서는 다섯: 영혼이 깃든 유닛이 가운데 앞 */
  function lineup(v) {
    const F = cine, q = cine.t - POSE, order = [v.me.sel, ...[0, 1, 2, 3, 4].filter((i) => i !== v.me.sel)];
    return order.map((s, i) => {
      const [dx, dz] = LINE[i], b = v.u[me * RULE.TEAM + s];
      units[b.id].fade = F.win ? 0 : smooth(2.4 + i * 0.3, 4.6 + i * 0.3, q) * 0.98;
      return { id: b.id, p: me, slot: s, lv: b.lv, o: F.win ? b.o || [] : [], alive: true, big: i ? 1.12 : 1.3, x: F.x + dx, z: F.z + dz, yaw: -dx * 0.07, hp: 1, max: 1 };
    });
  }
  /** 승리: 무기를 치켜들고, 부서진 성채에서 빛이 솟고, 하늘에 불꽃이 터진다 */
  function cheer(F, q, d, pass) {
    const { x, z } = F, C = COOL[1];
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.23 + 0.05 * Math.sin(time * 0.5 + i), L = 17, on = smooth(0.1 + Math.abs(i - 4) * 0.08, 0.8 + Math.abs(i - 4) * 0.08, q); R.quad(2, FXT.LASER, x, 0.5, z - 0.6, 0, 0.55 + 0.2 * (i & 1), 0.5, i & 1 ? C : GILT, 0.34 * on, 0, 0, 0, 0, x + Math.sin(a) * L, 0.5 + Math.cos(a) * L, z - 2.5); }
    R.quad(0, FXT.RUNE, x, 0.05, z + 4.8, 0, 6.6, 6.6, GILT, 0.42 * smooth(0, 1, q), time * 0.12), R.quad(1, FXT.GLOW, x, 2, z, 0, 9, 9, GILT, 0.32), R.light(x, 3.4, z + 8.5, [1.3, 1.05, 0.75], 9, 13), R.light(x, 3, z, GILT, 8, 12);
    LINE.forEach((_, i) => { if (pass(POSE + 0.4 + i * 0.13)) { const o = [lastV.me.sel, ...[0, 1, 2, 3, 4].filter((k) => k !== lastV.me.sel)][i], u = units[me * RULE.TEAM + o]; begin(u, 'r', 0.45), later(0.45, () => (ring(u.x, u.z, i ? C : GILT, 0.3, 2.6, 0.5, 0.9, 0.1), sparks(u.x, 2.4, u.z, i ? C : GILT, 22, 7, 0.09, 0.9))); } });
    for (let n = d * 26; n > Math.random(); n--) put({ t: Math.random() < 0.3 ? FXT.STAR : FXT.GLOW, x: x + rand(-9, 9), y: rand(6, 9), z: z + rand(-1, 8), c: Math.random() < 0.6 ? GILT : C, s0: rand(0.07, 0.2), life: rand(2.2, 3.4), vy: rand(-2.6, -1.2), vx: rand(-0.6, 0.6), rot: rand(TAU), spin: rand(-3, 3), a: 0.9 }); // 내려앉는 빛 조각
    if ((F.fire = (F.fire ?? 0.5) - d) <= 0) { // 하늘의 불꽃
      F.fire = q < 5 ? rand(0.16, 0.42) : rand(0.6, 1.3);
      const X = x + rand(-9, 9), Y = rand(5.4, 8.8), Z = z - rand(1, 5), w = Math.random(), k = w < 0.45 ? GILT : w < 0.8 ? C : [1.1, 0.5, 1.7], n = 26;
      beam(FXT.LASER, [X, 0.4, Z], [X, Y, Z], k, 0.12, 0.3, 0.7), glow(X, Y, Z, k, 4, 0.4, 0.9), Sound.burst(clamp((X - x) / 10, -0.8, 0.8), q < 5 ? 0.6 : 0.22);
      for (let i = 0; i < n; i++) { const a = (i * TAU) / n, s = rand(3.6, 5.4), e = rand(-0.4, 1); put({ m: 2, t: FXT.SPARK, x: X, y: Y, z: Z, c: k, s0: rand(0.07, 0.13), life: rand(0.9, 1.5), vx: Math.sin(a) * s, vz: Math.cos(a) * s * 0.5, vy: Math.cos(a) * s * 0.6 + e * 2, g: 3.2, dr: 1.3, trail: 0.09, in: 0 }); }
    }
  }
  /** 패배: 무릎을 꿇은 유닛들이 재와 영혼의 빛으로 흩어진다 */
  function mourn(F, q, d) {
    const { x, z } = F;
    R.light(x, 3, z + 8, [0.6, 0.55, 0.9], 5, 11), R.quad(1, FXT.GLOW, x, 1.2, z, 0, 5.5, 5.5, WARM[1], 0.22 + 0.08 * Math.sin(time * 2)), R.light(x, 1, z, WARM[1], 4, 8);
    for (let n = d * 22; n > Math.random(); n--) put({ t: FXT.GLOW, x: x + rand(-8, 8), y: rand(0, 3), z: z + rand(-2, 7), c: [1.5, 0.4, 0.14], s0: rand(0.04, 0.11), life: rand(1.6, 3), vy: rand(0.5, 1.6), vx: rand(0.2, 1), a: 0.8 }); // 불티
    for (let n = d * 16; n > Math.random(); n--) put({ t: FXT.SMOKE, x: x + rand(-9, 9), y: rand(4, 7), z: z + rand(-1, 8), c: [0.2, 0.18, 0.24], s0: rand(0.07, 0.17), life: rand(2.4, 4), vy: rand(-1.8, -0.8), vx: rand(0.1, 0.8), a: 0.9, rot: rand(TAU), spin: rand(-2, 2) }); // 내리는 재
    if (Math.random() < d * 5) smoke(x + rand(-1.6, 1.6), 0.6, z + rand(-1, 1), [0.12, 0.09, 0.17], 1, 0.9, 1.6, 2.6, 0.55);
    LINE.forEach(([dx, dz], i) => { const k = (q - 2.4 - i * 0.3) / 2.2; if (k > 0 && k < 1) for (let n = d * 46; n > Math.random(); n--) put({ t: FXT.GLOW, x: x + dx + rand(-0.4, 0.4), y: rand(0.1, 1.7), z: z + dz + rand(-0.3, 0.3), c: i ? [0.4, 0.55, 1.4] : [1.4, 1.05, 0.5], s0: rand(0.06, 0.17), s1: 0.02, life: rand(1.2, 2.4), vy: rand(0.8, 2.2), vx: rand(0, 0.9) }); });
  }

  // ------------------------------------------------ 한 장면
  /** v = view, more = { aim: {x,z} | null, bare: 글자를 그리지 않음 } */
  function frame(v, dt, more = {}) {
    lastV = v;
    time += dt, tickNo++;
    let d = dt;
    if (stop > 0) (stop -= dt), (d = dt * 0.12);
    (shake = Math.max(0, shake - dt * 1.9)), (flash = Math.max(0, flash - dt * 1.4)), (hurt = Math.max(0, hurt - dt * 1.4));
    for (let i = jobs.length - 1; i >= 0; i--) if ((jobs[i].t -= d) <= 0) jobs.splice(i, 1)[0].f();
    const sel = me * RULE.TEAM + v.me.sel, fight = v.ph === 'fight', mine = v.me.fly <= 0 ? sel : -1;

    // 영혼이 날아가는 동안에는 카메라도 영혼을 따라간다
    const s = units[sel];
    // 화면은 내 유닛을 따라간다
    let tx = s.x, tz = s.z, td = CAM * (more.zoom || 1), kc = 11;
    if (soul) {
      const to = soul.to, [x, z] = flySoul(dt);
      (tx = x), (tz = z);
      if (!soul) (tx = units[to].x), (tz = units[to].z);
    }
    // 다른 아군이나 지도의 한 곳을 들여다보는 동안에는 그곳을 비춘다
    const L = fight ? more.look : null, W = L ? (L.i >= 0 ? units[me * RULE.TEAM + L.i] : L) : null, kind = L ? (L.i >= 0 ? 'u' + L.i : 'map') : '';
    if (W) (tx = W.x), (tz = W.z);
    if (kind !== gazed) (gazed = kind), Math.hypot(tx - cam.x, tz - cam.z) > 9 && (cam.x = tx, cam.z = tz);
    (tx = clamp(tx, 6 - ARENA.hw, ARENA.hw - 6)), (tz = clamp(tz, 4 - ARENA.hd, ARENA.hd - 4) + 0.3);
    // 집에 있는 동안에는 북쪽의 상점까지 한눈에 들어오게 조금 물러난다
    const home = fight && v.me.shop && !W && !soul && s.z > -8 ? 1 : 0;
    (hearth = snap ? home : damp(hearth, home, 2.4, dt)), (tz -= 3 * hearth), (td *= 1 + 0.14 * hearth);
    const shot = cine && finale(v, d, dt), posed = shot && cine.t >= POSE;
    if (shot) (tx = shot.x), (tz = shot.z), (td = shot.d), (kc = shot.k);
    const asp = innerWidth / innerHeight;
    if (asp < 1.6) td *= Math.min(1.7, 1.6 / asp);
    if (snap) (cam.x = tx), (cam.z = tz), (cam.dist = td);
    (cam.x = damp(cam.x, tx, kc, dt)), (cam.z = damp(cam.z, tz, kc, dt)), (cam.dist = damp(cam.dist, td, 2.6, dt));
    const sh = shake * shake * 0.6, pose = ritual(v, d, dt, { x: tx, z: tz, d: td, p: 0.98 });
    if (pose) (cam.x = pose.x), (cam.z = pose.z), (cam.dist = pose.d);
    R.cam.pitch = pose ? pose.p : shot ? (tilt[0] = snap ? shot.p : damp(tilt[0], shot.p, 4, dt)) : (tilt[0] = 0.98);
    R.cam.lift = shot ? (tilt[1] = snap ? shot.y : damp(tilt[1], shot.y, 4, dt)) : (tilt[1] = lift0);
    R.look(cam.x, cam.z, cam.dist, sh * Math.sin(time * 71), sh * Math.cos(time * 57));

    nightK = damp(nightK, v.fx[0] > 0 && fight ? 1 : 0, 3.2, dt);
    // 암전: 내 유닛(옮겨 가는 동안에는 영혼)과 서 있는 타워의 빛만 남는다
    spots = nightK < 0.01 ? [] : [...(W ? v.u.filter((q) => q.p === me && q.alive && (L.i === undefined || q.slot === L.i)).map((q) => units[q.id]) : [soul || s]).map((q) => [q.x, q.z, RULE.SEEN_DARK + 0.5]), ...towers.filter((t) => !t.dead && near(t.x, t.z, 1.7)).map((t) => [t.x, t.z, RULE.TOWER_R + 0.6])].slice(0, 9);
    for (const q of posed ? lineup(v) : v.u) figure(v, q, d, dt, sel, mine);
    posed || (crowd(v, d, dt), rift(v, d), pack(v, d, dt));
    trails(d);
    fallen(d);
    cine || missiles(v, d);
    forts(v, d, mine);
    crossings(v, d);
    altar(v, d, dt);
    scenery(v, d);
    cine || guide(v, more, mine);
    effects(d);
    snap = false;

    const lost = cine && !cine.win, fk = fate.slot >= 0 ? FATE_ART[FATES[fate.slot].id].tint : [0.45, 0.35, 0.9];
    gray = damp(gray, lost ? (posed ? 0.78 : cine.t > BOOM ? 0.35 : 0) : 0, 2, dt);
    altarK = damp(altarK, fate.t < fate.T || rite?.hot ? 1 : 0.12 + 0.6 * fate.hot, 4, dt);
    const F = [mix(0.55, 0.3, nightK), mix(0.2, 0.1, nightK), mix(1.35, 0.8, nightK)];
    shine = snap || rite ? 1 : damp(shine, 0, 2.5, dt);
    R.frame({ time, glow: mix(GLOW, 1, shine), night: nightK, spots, open: openK, lid: rite ? rite.lid : 1, flame: F, altar: altarK, altarCol: fk, gray, hurt: hurt * 0.5, shift: shake * 0.004, tint: flashC.map((c) => c * flash) });
    overlay(v, more, dt);
  }
  /** 영혼을 한 걸음 옮기고 그 자리를 돌려준다. 다 왔으면 깃든다 */
  function flySoul(dt) {
    const a = units[soul.to], S = soul, was = clamp(S.t / RULE.FLY), t = clamp((S.t += dt) / RULE.FLY), dx = a.x - S.x0, dz = a.z - S.z0, l = Math.hypot(dx, dz) || 1, wide = Math.min(3.2, l * 0.2) * S.bend, tall = 1.5 + Math.min(1.4, l * 0.05);
    /** k 만큼 갔을 때의 자리: 옆으로 휘며 떠올랐다가 새 몸의 가슴께로 내리꽂힌다 */
    const at = (k) => { const e = k * k * (3 - 2 * k), b = Math.sin(e * Math.PI); return [S.x0 + dx * e + (dz / l) * b * wide, 1.15 + b * tall, S.z0 + dz * e - (dx / l) * b * wide]; };
    const p = at(t), beat = 1 + 0.12 * Math.sin(time * 38);
    (S.x = p[0]), (S.z = p[2]);
    // 머리: 흰 핵, 금빛 불꽃, 서로 엇갈려 도는 두 별
    R.quad(1, FXT.GLOW, ...p, 0, 2.8, 2.8, SOUL_V, 0.4), R.quad(1, FXT.GLOW, ...p, 0, 1.5 * beat, 1.5 * beat, SOUL, 0.75), R.quad(1, FXT.GLOW, ...p, 0, 0.6, 0.6, SOUL_W, 1.2);
    R.quad(1, FXT.STAR, ...p, time * 5, 1.25, 1.25, SOUL, 0.8), R.quad(1, FXT.STAR, ...p, -time * 3.4, 0.85, 0.85, SOUL_V, 0.8), R.light(...p, SOUL, 7, 7);
    R.quad(0, FXT.GLOW, p[0], 0.06, p[2], 0, 2.2, 2.2, SOUL, 0.28); // 지나가는 땅이 물든다
    // 꼬리: 굵은 빛줄기에 금빛과 보랏빛 두 가닥이 감긴다. 느린 화면에서도 끊기지 않게 지나온 만큼 이어 그린다
    const n = clamp(Math.ceil((l * (t - was)) / 0.22), 1, 26);
    for (let i = 1; i <= n; i++) {
      const k = mix(was, t, i / n), q = at(k), w = k * Math.max(9, l * 0.9), r = 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.15 + 0.05)), nx = dz / l, nz = -dx / l;
      put({ t: FXT.GLOW, x: q[0], y: q[1], z: q[2], c: SOUL, s0: 0.75, s1: 0.12, life: 0.5, a: 0.34, in: 0 }), put({ t: FXT.GLOW, x: q[0], y: q[1], z: q[2], c: SOUL_W, s0: 0.24, s1: 0.05, life: 0.36, a: 0.6, in: 0 });
      for (const [m, c] of [[1, SOUL], [-1, SOUL_V]]) put({ t: FXT.GLOW, x: q[0] + nx * Math.cos(w) * r * m, y: q[1] + Math.sin(w) * r * m, z: q[2] + nz * Math.cos(w) * r * m, c, s0: 0.3, s1: 0.05, life: 0.7, a: 0.75, vy: 0.25, in: 0 });
      if (i % 4 === 1) put({ m: 2, t: FXT.SPARK, x: q[0], y: q[1], z: q[2], c: i % 8 > 1 ? SOUL_V : SOUL, s0: rand(0.05, 0.1), life: rand(0.5, 0.9), vx: rand(-2, 2), vz: rand(-2, 2), vy: rand(-0.5, 2.5), g: 5, dr: 1.4, trail: 0.08, in: 0 });
    }
    if (Math.floor(t * 7) > Math.floor(was * 7) && t < 0.95) ring(p[0], p[2], SOUL, 0.2, 1.3, 0.4, 0.35);
    if (!S.call && t > 0.42) (S.call = true), flat(FXT.RUNE, a.x, a.z, SOUL, 2.7, 1.1, RULE.FLY * 0.62, 0.8, { ease: 1, spin: -3, follow: a.id }), ring(a.x, a.z, SOUL_V, 3, 0.5, RULE.FLY * 0.58, 1); // 새 몸이 영혼을 부른다
    if (t >= 1) arrive(a), (soul = null);
    return [p[0], p[2]];
  }
  /** 영혼이 떠나는 순간: 몸에서 빛이 뽑혀 나오고, 빈 자리에 껍데기 같은 잔상이 남는다 */
  function depart(u, x, z, dead = false) {
    if (!near(x, z, 1.4)) return;
    if (u && !dead) for (let i = 0; i < 3; i++) later(i * 0.07, () => echo(u, i % 2 ? SOUL_V : SOUL, 0.55));
    flat(FXT.RUNE, x, z, SOUL, 2, 0.4, 0.5, 0.8, { ease: 1, spin: 5 }), ring(x, z, SOUL, 2.6, 0.2, 0.32, 0.8), later(0.1, () => ring(x, z, SOUL_V, 0.3, 2.6, 0.55, 0.6, 0.1));
    pillar(x, z, SOUL, 0.7, 3.4, 0.4, 0.55), glow(x, 1.2, z, SOUL, 1.8, 0.22, 0.6), motes(x, z, SOUL, 16), motes(x, z, SOUL_V, 10);
    for (let i = 0; i < 12; i++) { const s = (i * TAU) / 12; put({ t: FXT.GLOW, x: x + Math.sin(s) * 1.7, y: 0.25, z: z + Math.cos(s) * 1.7, c: i % 2 ? SOUL_V : SOUL, s0: 0.34, s1: 0.08, life: 0.3, vx: -Math.sin(s) * 5.2, vz: -Math.cos(s) * 5.2, vy: 2.6, in: 0 }); }
  }
  /** 새 몸에 깃드는 순간: 빛기둥이 서고 파동이 세 겹으로 번지며, 문양이 몸을 감고 한동안 빛이 피어오른다 */
  function arrive(a) {
    const x = a.x, z = a.z, on = { follow: a.id };
    pillar(x, z, SOUL, 0.95, 6, 0.42, 0.6, on), pillar(x, z, SOUL_W, 0.3, 7, 0.3, 0.7, on), pillar(x, z, SOUL_V, 1.7, 3.6, 0.7, 0.32, on);
    [[SOUL_W, 2.2, 0], [SOUL, 3.5, 0.06], [SOUL_V, 4.8, 0.14]].forEach(([c, r, s]) => later(s, () => ring(a.x, a.z, c, 0.3, r, 0.6, 0.62, 0.07)));
    flat(FXT.RUNE, x, z, SOUL, 0.5, 2.3, 1.4, 0.6, { ease: 1, spin: 2.2, ...on }), flat(FXT.RUNE, x, z, SOUL_V, 0.3, 1.4, 1.2, 0.55, { ease: 1, spin: -3.2, ...on });
    glow(x, 1.2, z, SOUL, 2.6, 0.2, 0.7), sparks(x, 1.1, z, SOUL, 34, 8, 0.09, 0.8), sparks(x, 1.1, z, SOUL_V, 18, 6, 0.08, 0.9), motes(x, z, SOUL, 22, 0.6, 2), motes(x, z, SOUL_V, 12, 0.8, 1.6);
    for (let i = 0; i < 8; i++) { const s = (i * TAU) / 8 + 0.2, L = i % 2 ? 2.4 : 3.6; beam(FXT.LASER, [x + Math.sin(s) * 0.5, 0.35, z + Math.cos(s) * 0.5], [x + Math.sin(s) * L, 0.1, z + Math.cos(s) * L], i % 2 ? SOUL_V : SOUL, 0.2, 0.32, 0.7); }
    for (let i = 0; i < 10; i++) later(0.1 + i * 0.09, () => { const s = i * 1.9; put({ t: FXT.GLOW, x: a.x + Math.sin(s) * 0.75, y: 0.15, z: a.z + Math.cos(s) * 0.75, c: i % 3 ? SOUL : SOUL_V, s0: 0.3, s1: 0.05, life: 0.9, vy: 2.4, vx: Math.cos(s) * 1.6, vz: -Math.sin(s) * 1.6, dr: 0.8, in: 0 }); });
    for (let i = 0; i < 3; i++) later(i * 0.08, () => echo(a, i % 2 ? SOUL_V : SOUL, 0.4));
    shake = Math.max(shake, 0.28);
  }

  // ------------------------------------------------ 홈 화면
  // 맵 한가운데의 원판을 다섯 유닛이 둘러싸고, 그 사이로 영혼의 빛이 흐른다
  const HOME_R0 = 7.7, HOME_BIG = (1.75 * K0) / K, seatAt = (i) => [Math.sin((i * TAU) / 5) * HOME_R0, -Math.cos((i * TAU) / 5) * HOME_R0];
  const HOME_V = { ph: 'home', p: 0, fate: { in: 0, k: -1, spin: 0 }, fx: [0, 0, 0, 0, 0], br: START_OPEN.map(Number).join(''), b: TOWERS.map(() => [1000, 1000, -1, 1, 0]), m: [], s: [] };
  /** sel 고른 유닛, mx my 마우스(-1 에서 1), dive 대전으로 빨려 드는 정도(0 에서 1), orbs 유닛마다 도는 구슬 */
  function home(dt, { sel, mx = 0, my = 0, dive = 0, side = 0, orbs = [] }) {
    time += dt, tickNo++;
    for (let i = jobs.length - 1; i >= 0; i--) if ((jobs[i].t -= dt) <= 0) jobs.splice(i, 1)[0].f();
    if (soul) flySoul(dt), soul || begin(units[sel], units[sel].k ? 'b' : 'q', 0.34);
    const e = dive * dive * (3 - 2 * dive), asp = (innerWidth - side) / innerHeight, td = 38 * Math.max(1, 1.5 / asp), H = hallPose(), off = (side * td * Math.tan(R.cam.fov / 2)) / innerHeight; // side = 오른쪽 기둥의 너비(px). 원판이 남은 자리의 가운데에 온다
    (cam.x = (mx * 0.5 + off) * (1 - e)), (cam.z = (my * 0.35 + 1.7) * (1 - e)), (cam.dist = mix(td, H.d, e));
    R.cam.pitch = H.p;
    R.look(cam.x, cam.z + H.z, cam.dist);
    if (dive && !left0) {
      left0 = true;
      units.slice(0, 5).forEach((u, i) => {
        const mine = i === sel, c = mine ? SOUL : [0.5, 0.62, 1.8];
        later(mine ? 0.12 : 0.05 * i, () => (smoke(u.x, 0.9, u.z, [0.2, 0.15, 0.38], 7, 0.6, 1.3, 1, 0.4), motes(u.x, u.z, c, 26, 0.8, 2.8), ring(u.x, u.z, c, 0.3, 2.6, 0.6, 0.4)));
        for (let k = 0; k < 16; k++) later(0.1 + k * 0.03, () => { const t = k / 15, s = t * t; put({ t: FXT.GLOW, x: u.x * (1 - s), y: 1.2 + Math.sin(t * 3.1) * 1.5, z: u.z * (1 - s), c, s0: mine ? 1.1 : 0.5, s1: 0.1, life: 0.55, in: 0 }); });
      });
    }
    for (const u of units) u.fade = Math.min(0.98, Math.max(0, dive * 1.5 - 0.1));
    if (snap) units.forEach((u) => (u.big = HOME_BIG));
    const v = { ...HOME_V, me: { sel, fly: soul ? 1 : 0 }, u: KINDS.map((K, i) => {
      const [x, z] = seatAt(i);
      return { id: i, p: 0, slot: i, alive: true, big: HOME_BIG, x, z, yaw: Math.atan2(x * 0.55, 9), hp: K.hp, max: K.hp, o: orbs[i] || [] };
    }) };
    lastV = v;
    for (const q of v.u) {
      figure(v, q, dt, dt, sel, soul ? -1 : sel);
      if (q.id !== sel) R.quad(0, FXT.CIRCLE, q.x, 0.05, q.z, 0, 1.5, 1.5, [0.3, 0.34, 1.2], 0.42 * (1 - e), 0);
    }
    // 이웃한 두 유닛을 잇는 빛줄기 둘
    const N = 15, cool = [0.42, 0.55, 1.7], pt = (i, t, k) => {
      const a = ((i + mix(0.17, 0.83, t)) * TAU) / 5, w = Math.sin(t * Math.PI), r = HOME_R0 + (0.55 * w + 0.26 * w * Math.sin(t * 7 + i * 2 + k * 2.6 - time * 1.7)) * 1;
      return [Math.sin(a) * r, 0.42 + 0.2 * w * Math.sin(t * 5 + k * 3 + time * 1.3 + i), -Math.cos(a) * r];
    };
    for (let i = 0; i < 5; i++) {
      for (let k = 0; k < 2; k++) for (let j = 0; j < N; j++) {
        const a = pt(i, j / N, k), b = pt(i, (j + 1.12) / N, k), s = k ? 0.05 : 0.09;
        R.quad(2, FXT.LASER, ...a, 0, s, s, cool, (k ? 0.5 : 0.85) * (1 - e), 0, 0, 0, 0, ...b);
      }
      const g = pt(i, (time * 0.22 + i * 0.2) % 1, 0);
      R.quad(1, FXT.GLOW, ...g, 0, 0.75, 0.75, cool, 0.9 * (1 - e)), R.light(g[0], 0.6, g[2], cool, 1.6, 3.6);
    }
    crossings(v, dt), forts(v, dt, -1);
    fate.yaw += dt * 0.1;
    altar(v, dt, dt);
    scenery(v, dt), effects(dt);
    snap = false;
    altarK = damp(altarK, 0.3, 4, dt);
    R.frame({ time, night: 0, open: openK, flame: [0.55, 0.2, 1.35], altar: altarK, altarCol: [0.45, 0.35, 0.9], gray: 0, hurt: 0, shift: 0, tint: [0, 0, 0] });
    overlay(v, { dive }, dt);
  }
  /** 홈에서 다른 유닛을 고르면 영혼이 그리로 날아간다 */
  function moveTo(a, b) {
    const u = units[a];
    soul = { x: u.x, z: u.z, x0: u.x, z0: u.z, to: b, t: 0, bend: b > a ? 1 : -1 };
    depart(u, u.x, u.z);
  }
  /** 기본 공격이 닿는 거리 (sim.js 의 range 와 같은 셈) */
  function attackRange(q) { const Q = KINDS[q.slot], s = q.sil > 0 ? null : q.o.find(([t]) => t === 'sniper'), k = s ? orbVal('sniper', s[1]).k : 0; return Q.range ? Q.range * (1 + k) : k ? 3.6 * (1 + k) : Q.reach; }
  /** 내 유닛에게서 화면의 (px, py) 를 보는 방향. 투사체가 나는 높이로 재므로, 쏜 것이 마우스가 가리키는 점을 지나간다 */
  function way(px, py) {
    const u = lastV && units[me * RULE.TEAM + lastV.me.sel], t = R.ground(px, py, 0.95);
    return u ? Math.atan2(t.x - u.x, t.z - u.z) : 0;
  }

  /** 홈에서 화면의 (px, py) 에 서 있는 유닛. 없으면 -1 */
  function pickAt(px, py) {
    let best = -1, bd = innerHeight * 0.075;
    for (let i = 0; i < 5; i++) { const p = R.screen(units[i].x, 1.4, units[i].z), d = Math.hypot(p.x - px, p.y - py); if (d < bd) (bd = d), (best = i); }
    return best;
  }

  // ------------------------------------------------ 유닛
  /** 무기 끝, 떠 있는 구슬의 자리 (세상 좌표) */
  const spot = (u, a) => { const S = sizeOf(u); return [u.x + a[0] * S, (u.y || 0) + a[1] * S, u.z + a[2] * S]; };
  const tipAt = (u) => (u.mo.at ? spot(u, u.mo.at(BONE.prR, 0, 0, u.k === 2 ? 0.62 : 0.7)) : [u.x, 1.2, u.z]);
  const orbAt = (u) => (u.mo.at ? spot(u, u.mo.orb) : [u.x, 1.2, u.z]);
  function figure(v, q, d, dt, sel, mine) {
    const u = units[q.id], own = q.p === me, c = TEAM_COL[q.p], h = TEAM_HOT[q.p], m = u.mo;
    if (!q.alive) {
      if (!u.gone) u.gone = 2;
      if (u.gone < 1.9) {
        u.gone += d * 0.75;
        const f = u.fall ? (u.fall += d) : 0, S = sizeOf(u), y = -f * f * 7;
        Motion.step(m, { dt: d, time, yaw: u.yaw + f * 3, x: u.x, y, z: u.z, vx: 0, vz: 0, s: S, limp: clamp(u.gone * 3.4), flip: f * 1.6 });
        R.hero(u.k, { x: u.x, y, z: u.z, s: S, c, seed: u.seed, dz: f ? Math.max(0, u.gone - 0.6) : Math.max(0, u.gone - 0.35) * 0.95, flash: Math.max(0, 1 - u.gone * 3), hot: 1, real: u.real }, m.out);
      }
      return;
    }
    if (u.gone) (u.fresh = true), (u.gone = 0), (u.fall = 0);
    if (q.hid) { (u.hid = 1), (u.fresh = true); return; }
    if (u.hid) (u.hid = 0), near(q.x, q.z, 0.75) && smoke(q.x, 0.4, q.z, [0.24, 0.22, 0.34], 5, 0.4, 0.8, 0.6);
    if (u.fresh) Object.assign(u, { x: q.x, z: q.z, yaw: q.yaw, fresh: false, hpLag: q.hp, vx: 0, vz: 0, jump: 0 }), Motion.reset(m);
    const ox = u.x, oz = u.z, jump = Math.hypot(q.x - u.x, q.z - u.z) > 3.5;
    (u.x = jump ? q.x : damp(u.x, q.x, 32, d)), (u.z = jump ? q.z : damp(u.z, q.z, 32, d)), (u.yaw = dampAng(u.yaw, q.yaw, 20, d));
    const vx = d > 0 && !jump && !u.jump ? (u.x - ox) / d : 0, vz = d > 0 && !jump && !u.jump ? (u.z - oz) / d : 0;
    u.jump = 0;
    if (d > 0.001) (u.vx = damp(u.vx, clamp(vx, -9, 9), 14, d)), (u.vz = damp(u.vz, clamp(vz, -9, 9), 14, d));
    const sp = Math.hypot(u.vx, u.vz), frozen = q.fz ? 0 : 1;
    (u.big = damp(u.big, q.big || (q.ti ? 1.3 : 1), 5, d)), (u.flash = Math.max(0, u.flash - d * 6)), (u.toss = Math.min(1, u.toss + d * 2.6)), (u.rec = Math.max(0, u.rec - d * 5.5));
    (u.hpLag = q.hp < u.hpLag ? damp(u.hpLag, q.hp, 4, dt) : q.hp), (u.hp = q.hp), (u.real = damp(u.real, q.id === mine ? 1 : 0, 6, dt));
    // 뛰어오르기
    if (u.leap && (u.leap.t += d) >= u.leap.T) u.leap = null;
    const S = sizeOf(u), k = S / K0, ghost = own && q.hide ? 0.45 : q.air ? 0.35 : 0;
    u.lift = damp(u.lift, q.air ? 0.6 : 0, 6, d);
    const Y = (u.y = u.lift + (q.hop !== undefined ? Math.sin(clamp(q.hop) * Math.PI) * 2.1 : 0) + (u.leap ? Math.sin(Math.min(1, u.leap.t / u.leap.T) ** 0.8 * Math.PI) * u.leap.h : 0)), X = u.x, Z = u.z, homeV = v.ph === 'home';
    const shot = u.k === 3 && u.toss < 0.95;
    Motion.step(m, { dt: d, time, yaw: u.yaw, x: X, y: Y, z: Z, vx: u.vx, vz: u.vz, s: S, still: q.fz, show: homeV || v.ph === 'prep' || (cine?.win && cine.t >= POSE) ? 1 : 0, kneel: q.rec || (cine && !cine.win && cine.t >= POSE) ? 1 : 0, limp: q.stun && !q.fz ? 0.32 + 0.06 * Math.sin(time * 13) : 0, rec: u.rec * u.rec, ra: u.recA, bare: shot, gust: homeV || cine?.t >= POSE ? [-3 + Math.sin(time * 0.7) * 1.4, 1.2, 0] : undefined });
    R.hero(u.k, { x: X, y: Y, z: Z, s: S, c, seed: u.seed + (q.p !== me && !homeV ? 8 : 0), flash: u.flash, real: u.real, hot: q.emp || u.fade ? 1 : m.act ? 0.45 : 0, ghost, dz: u.fade || 0 }, m.out);
    if (u.fade > 0.55) return;
    const sk = ghost ? 0.4 : 1, r0 = u.real, sc = [mix(mix(0.42, c[0], 0.2), 0.66, r0), mix(mix(0.34, c[1], 0.16), 0.5, r0), mix(mix(0.68, c[2], 0.2), 0.42, r0)];
    if (near(X, Z)) {
      if (u.k === 2) { // 술사의 구슬과 둘레의 룬
        const o = orbAt(u), b = 0.8 + 0.2 * Math.sin(time * 2.2 + u.seed * 9);
        R.quad(1, FXT.GLOW, ...o, 0, 0.95 * k, 0.95 * k, h, 0.5 * b * sk), R.quad(1, FXT.RUNE, ...o, 0, 0.36 * k, 0.36 * k, h, 0.75 * sk, time * 0.9), R.light(o[0], o[1], o[2], h, 0.9, 2.6);
      }
      if (q.emp) { const t = tipAt(u); R.quad(1, FXT.GLOW, ...t, 0, 0.8 * k, 0.8 * k, h, 0.8), Math.random() < d * 26 && put({ t: FXT.GLOW, x: t[0], y: t[1], z: t[2], c: h, s0: 0.14, s1: 0.02, life: 0.4, vy: 0.6 }); }
      orbiters(u, q, X, Y, Z, k, v);
      // 발밑에서 퍼지는 연기: 움직이면 뒤에 길게 남는다
      u.puff -= d * (5 + sp * 1.6 + (q.dash ? 26 : 0));
      while (u.puff < 0) {
        u.puff += rand(0.7, 1.3);
        const a = rand(TAU), r = rand(0.1, 0.34) * k, w = rand(0.2, 0.6);
        put({ m: 0, t: FXT.SMOKE, x: X + Math.sin(a) * r, y: rand(0.05, 0.16), z: Z + Math.cos(a) * r, c: sc, a: 0.5 * sk, s0: 0.28, s1: rand(0.7, 1.2) * k, rot: rand(TAU), spin: rand(-0.5, 0.5), life: rand(0.8, 1.3), vx: Math.sin(a) * w, vz: Math.cos(a) * w, dr: 1.2, in: 0.18, out: 0.25 });
      }
      R.quad(0, FXT.FOG, X, 0.08, Z, u.seed * 9 + time * 0.35, 0.72 * k, 0.72 * k, sc, 0.5 * sk, 0, u.seed * 3);
    }
    R.light(X, 1.2, Z, q.id === mine ? [1.1, 0.85, 0.6] : c, (q.id === mine ? 1.4 : 0.55) * (1 + nightK * (q.id === mine ? 1.2 : 0)), q.id === mine ? 3.4 + nightK * 2 : 2.8);
    const far = clamp(1 - Y * 0.7, 0.4, 1);
    R.quad(0, FXT.BLOB, X, 0.03, Z, 0, 0.85 * k * (1.25 - far * 0.25), 0.85 * k * (1.25 - far * 0.25), [0, 0, 0], 0.6 * far);
    if (own && q.hide) R.quad(0, FXT.CIRCLE, X, 0.06, Z, 0, 0.78 * k, 0.78 * k, [0.35, 0.55, 1.5], 0.6, 0);
    if (q.id === mine || (v.ph === 'prep' && q.id === sel)) R.quad(0, FXT.SELECT, X, 0.055, Z, u.yaw, 0.95 * k, 0.95 * k, SOUL, 0.5);
    if (q.sh) R.quad(1, FXT.BUBBLE, X, Y + 0.95 * k, Z, 0, 1.2 * k, 1.2 * k, [0.25, 0.75, 1.3], 0.7);
    if (q.inv && !q.dash && !q.flu) R.quad(1, FXT.BUBBLE, X, Y + 0.95 * k, Z, 0, 1.15 * k, 1.15 * k, orbCol('will'), 0.75);
    if (q.rush) R.quad(0, FXT.SWIRL, X, 0.05, Z, 0, 0.95, 0.95, orbCol('rush'), 0.7, time);
    if (q.ti) R.quad(0, FXT.RUNE, X, 0.05, Z, 0, 1.5, 1.5, FATE_ART.titan.tint, 0.8, time * 0.7);
    if (q.rec) { // 귀환: 빛기둥이 차오른다
      const e = q.rec, f = h.map((x) => x * 0.9 + 0.1);
      R.quad(0, FXT.RUNE, X, 0.06, Z, 0, 1.6, 1.6, f, 0.5 + 0.7 * e, time * (1 + 3 * e)), R.quad(0, FXT.CIRCLE, X, 0.055, Z, 0, 1.75, 1.75, f, 0.9, e), R.quad(1, FXT.PILLAR, X, 2.4 * (0.3 + e) * 0.86, Z, 0, 0.8 + 0.3 * e, 2.4 * (0.3 + e), f, 0.25 + 0.5 * e), R.light(X, 1.2, Z, f, 1 + 4 * e, 5);
      if (Math.random() < d * (10 + 40 * e)) { const a = rand(TAU); put({ t: FXT.GLOW, x: X + Math.sin(a) * 1.3, y: 0.1, z: Z + Math.cos(a) * 1.3, c: f, s0: rand(0.06, 0.14), life: 0.9, vy: 2 + 3 * e }); }
    }
    if (v.bn) v.bn[q.p].forEach((t, i) => t > 0 && Math.random() < d * 3 && near(X, Z) && put({ t: FXT.GLOW, x: X + rand(-0.4, 0.4), y: rand(0.1, 0.6), z: Z + rand(-0.4, 0.4), c: BOON_COL[i], s0: rand(0.07, 0.12), life: 0.9, vy: rand(0.8, 1.5) }));
    if (q.gh && sp > 2 && Math.random() < d * 22) put({ t: FXT.GLOW, x: X, y: 0.7, z: Z, c: orbCol('ghost'), s0: 0.9, s1: 0.3, life: 0.5, a: 0.4 });
    if (q.slow) R.quad(0, FXT.HEX, X, 0.05, Z, 0, 0.9, 0.9, orbCol('frost'), 0.5, 1);
    if (q.root) R.quad(0, FXT.RUNE, X, 0.055, Z, 0, 1.1, 1.1, [0.6, 0.5, 1.6], 1, -time);
    if (q.fr) for (let i = 0; i < q.fr; i++) R.quad(1, FXT.STAR, X + (i - (q.fr - 1) / 2) * 0.28, 2.15 * k, Z, time, 0.14, 0.14, orbCol('frost', 0.7), 1);
    if (q.fz) for (let i = 0; i < 3; i++) R.inst('crystal', { x: X + Math.sin(i * 2.1 + u.seed) * 0.5, y: -0.15, z: Z + Math.cos(i * 2.1 + u.seed) * 0.5, s: 0.95, yaw: i * 2.1, pitch: 0.2, c: [0.35, 0.85, 1.4], seed: i * 0.3, kind: 3, hot: 1 });
    else if (q.stun) for (let i = 0; i < 3; i++) R.quad(1, FXT.STAR, X + Math.cos(time * 5 + i * 2.1) * 0.42, 1.9 * k, Z + Math.sin(time * 5 + i * 2.1) * 0.25, 0, 0.18, 0.18, [1.5, 1.2, 0.5], 1);
  }
  /** 장착한 구슬이 둘레를 돈다. 단계가 높으면 크고 밝다. 봉인되면 빛을 잃는다 */
  function orbiters(u, q, X, Y, Z, k, v) {
    q.o.forEach(([t, l], i) => {
      const a = time * (v.fx[1] > 0 ? 2.6 : 1.05) + (i * TAU) / Math.max(2, q.o.length) + u.seed * 9, r = 0.92 * k, x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r, y = Y + (1.42 + 0.08 * Math.sin(time * 2.1 + i * 2)) * k, c = orbCol(t), off = q.sil > 0, s = 0.16 + l * 0.032;
      R.quad(1, FXT.ORB, x, y, z, 0, s, s, c, off ? 0.4 : 1, 0, orbIndex(t), off ? 0 : 0.42 + l * 0.12);
      if (!off) R.quad(1, FXT.GLOW, x, y, z, 0, s * (2 + l * 0.35), s * (2 + l * 0.35), c, 0.16 + l * 0.07);
      if (!off && l > 2) R.quad(1, FXT.STAR, x, y, z, time, s * 1.7, s * 1.7, c, 0.5);
      if (v.fx[1] > 0 && Math.random() < 0.06) beam(FXT.BOLT, [x, y, z], [X, Y + 0.9, Z], FATE_ART.over.tint, 0.22, 0.16);
    });
    if (q.sil > 0) R.quad(0, FXT.MARK, X, 0.07, Z, time * 0.6, 0.95 * k, 0.95 * k, orbCol('hush', 0.6), 0.8);
  }

  // ------------------------------------------------ 미니언
  const art = (f) => Object.assign(new Image(), { src: `assets/ui/${f}.webp` }), vials = art('vials'), studs = art('studs'), HEX = ['#160b28', '#f0a83a', '#4b82f0', '#dc3a30', '#9a45e6', '#dff0ff'];
  const mobSize = (t) => (t === 2 ? 0.92 : 0.57), RICH = [1, 0.62, 0.1];
  function crowd(v, d, dt) {
    for (const [id, p, type, x, z, yaw, hp, fl, kind] of v.m) {
      let m = mobs.get(id);
      if (!m) mobs.set(id, (m = { id, p, type, k: kind, x, z, yaw, hp, lag: hp, seed: (id * 0.618) % 1, flash: 0, lun: 0, was: 0, vx: 0, vz: 0, rec: 0, born: 0, mo: type === 3 ? Motion.make(kind) : null }));
      const ox = m.x, oz = m.z, jump = Math.hypot(x - ox, z - oz) > 3;
      (m.no = tickNo), (m.hp = hp), (m.rich = fl & 8), (m.born += d);
      (m.x = jump ? x : damp(ox, x, 28, d)), (m.z = jump ? z : damp(oz, z, 28, d)), (m.yaw = dampAng(m.yaw, yaw, 12, d));
      if (!near(m.x, m.z, 1.08)) continue;
      if (d > 0.001) (m.vx = damp(m.vx, clamp((m.x - ox) / d, -9, 9), 9, d)), (m.vz = damp(m.vz, clamp((m.z - oz) / d, -9, 9), 9, d));
      if (fl & 1 && !m.was) m.lun = 1;
      m.was = fl & 1;
      (m.flash = Math.max(0, m.flash - d * 6)), (m.lun = Math.max(0, m.lun - d * 3)), (m.rec = Math.max(0, m.rec - d * 5));
      m.lag = hp < m.lag ? damp(m.lag, hp, 4, dt) : hp;
      const s = mobSize(type) * smooth(0, 0.4, m.born + 0.1), c = m.rich ? RICH : TEAM_COL[p], sp = Math.hypot(m.vx, m.vz), hit = Math.sin(clamp(1 - m.lun) * Math.PI) * (m.lun > 0 ? 1 : 0);
      const bob = 0.1 + 0.05 * Math.sin(time * 2.6 + m.seed * 40) + 0.05 * Math.abs(Math.sin(time * 7 + m.seed * 9)) * clamp(sp / 2), step = hit * 0.28, X = m.x + Math.sin(m.yaw) * step, Z = m.z + Math.cos(m.yaw) * step;
      const lean = clamp(sp * 0.05, 0, 0.2) + hit * 0.45 - m.rec * 0.35;
      if (type === 3) { // 그림자 분신
        const S = K * KINDS[kind].size, o = m.mo;
        if (fl & 1 && !m.hits) Motion.begin(o, 'ab'[(m.n = (m.n || 0) + 1) % 2], 0.12);
        m.hits = fl & 1;
        Motion.step(o, { dt: d, time, yaw: m.yaw, x: X, y: 0, z: Z, vx: m.vx, vz: m.vz, s: S, rec: m.rec * m.rec, ra: m.yaw + Math.PI });
        R.hero(kind, { x: X, y: 0, z: Z, s: S, c, seed: m.seed + (p !== me ? 8 : 0), ghost: 0.35, hot: 1, flash: m.flash }, o.out);
        R.quad(0, FXT.BLOB, X, 0.03, Z, 0, 0.8, 0.8, [0, 0, 0], 0.4);
        R.quad(0, FXT.RUNE, X, 0.05, Z, 0, 0.9, 0.9, orbCol('clone'), 0.6, time);
        continue;
      }
      R.inst('minion', { x: X, y: bob, z: Z, yaw: m.yaw, s, c, seed: m.seed + (p !== me ? 8 : 0), // 8 을 더하면 붉은 테두리가 둘린다
        pitch: lean, roll: 0.05 * Math.sin(time * 3 + m.seed * 20), flash: m.flash, real: m.rich ? 2 : 0, drag: clamp(sp * 0.2, 0, 1), hot: type === 2 ? 0.5 : 0 });
      const sd = m.seed + (p !== me ? 8 : 0), wx = X + Math.sin(m.yaw + 0.95) * 0.44 * s, wz = Z + Math.cos(m.yaw + 0.95) * 0.44 * s;
      if (type === 1) R.inst('staff', { x: wx, y: bob + 0.62 * s, z: wz, yaw: m.yaw, pitch: mix(-1.25, -0.45, hit), s: 0.62, c, seed: sd, kind: 4, real: m.rich ? 2 : 0 }); // 빛나지 않는 지팡이
      else R.inst(type === 2 ? 'sword' : 'dagger', { x: wx + Math.sin(m.yaw) * hit * 0.4, y: bob + 0.62 * s, z: wz + Math.cos(m.yaw) * hit * 0.4, yaw: m.yaw + 0.2 - hit * 0.5, pitch: mix(-0.7, 0.2, hit), s: type === 2 ? 0.92 : 0.8, c, seed: sd, kind: 4, hot: hit, real: m.rich ? 2 : 0 });
      R.quad(0, FXT.BLOB, X, 0.03, Z, 0, 0.72 * s, 0.72 * s, [0, 0, 0], 0.5);
      if (m.rich) R.quad(0, FXT.CIRCLE, X, 0.05, Z, 0, 0.95 * s, 0.95 * s, TEAM_HOT[p], 0.8, 1), R.quad(1, FXT.GLOW, X, 0.6 * s, Z, 0, 1.5 * s, 1.5 * s, [1.5, 0.95, 0.25], 0.32 + 0.08 * Math.sin(time * 5 + m.seed * 30));
      R.quad(0, FXT.FOG, X, 0.09, Z, m.seed * 9 + time * 0.4, 0.7 * s, 0.7 * s, [mix(0.4, c[0], 0.25), mix(0.32, c[1], 0.2), mix(0.62, c[2], 0.2)], 0.5, 0, m.seed * 5);
      if (m.rich && Math.random() < d * 9) put({ t: FXT.GLOW, x: X + rand(-0.4, 0.4), y: rand(0.2, 1.1), z: Z + rand(-0.3, 0.3), c: [1.6, 1.1, 0.35], s0: rand(0.05, 0.1), life: 0.7, vy: 0.9 });
      if (fl & 2) R.inst('crystal', { x: X, y: -0.2, z: Z, s: 0.95 * s, yaw: m.seed * 6, c: [0.35, 0.85, 1.4], seed: m.seed, kind: 3, hot: 1 });
      else if (fl & 16) R.quad(0, FXT.RUNE, X, 0.06, Z, 0, 0.75 * s, 0.75 * s, [0.5, 0.45, 1.5], 0.8, time);
      else if (fl & 4) R.quad(0, FXT.HEX, X, 0.05, Z, 0, 0.6 * s, 0.6 * s, orbCol('frost'), 0.45, 1);
    }
    for (const [id, m] of mobs) if (m.no !== tickNo) mobs.delete(id);
  }
  /** 쓰러진 미니언: 흩어지거나 구름 아래로 떨어진다 */
  function fallen(d) {
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      if ((b.t += d) > 1.3) { bodies.splice(i, 1); continue; }
      const f = b.fall ? b.t : 0;
      R.inst('minion', { x: b.x, y: 0.1 - f * f * 8, z: b.z, yaw: b.yaw + f * 4 * (b.r - 0.5), pitch: f ? f * 3 * (b.r - 0.4) : -b.t * 0.7, roll: f * 2 * (b.r - 0.6), s: b.s, c: b.c, seed: b.seed, dz: f ? Math.max(0, b.t - 0.6) * 1.4 : b.t * 1.1 + 0.05, flash: Math.max(0, 0.8 - b.t * 3), hot: 1, real: b.rich ? 2 : 0 });
    }
  }

  // ------------------------------------------------ 공허의 균열과 몬스터
  /** 조짐의 별, 그리고 몬스터가 걸어 나오는 동안에만 열리는 돌문과 소용돌이 */
  const GATE_OPEN = 0.9, GATE_CLOSE = 1.7; // 몬스터가 나오기 몇 초 전에 열리고, 나온 지 몇 초 뒤에 닫히는지
  function rift(v, d) {
    const G = gate, C = TEAM_HOT[2], [st, x, z, left] = v.rf || [0, 0, 0, 0];
    if (st) (G.x = x), (G.z = z);
    const wide = (st === 1 && left < GATE_OPEN) || (st === 2 && RIFT.STAY - left < GATE_CLOSE);
    G.k = snap ? 0 : clamp(G.k + (wide ? d / 0.8 : -d / 0.8)), (G.mark = snap ? +(st === 1) : damp(G.mark, st === 1 || wide ? 1 : 0, 4, d));
    if ((G.k <= 0 && G.mark < 0.01) || !near(G.x, G.z, 1.35)) return;
    const q = st === 1 ? clamp(1 - left / RIFT.WARN) : 1, b = 0.85 + 0.15 * Math.sin(time * (2 + 9 * q * (st === 1)));
    R.quad(0, FXT.OMEN, G.x, 0.05, G.z, 0, 5.2, 5.2, C, G.mark * b, q);
    if (st === 1) { const w = 1 - ((time * 0.9) % 1); R.quad(0, FXT.CIRCLE, G.x, 0.06, G.z, 0, 1 + 5 * w, 1 + 5 * w, C, 0.8 * (1 - w) + 0.15, 0); } // 별로 모여드는 고리
    R.light(G.x, 0.8, G.z, C, 2.2 * G.mark * b, 8);
    if (Math.random() < d * 16 * G.mark) { const a = rand(TAU), r = rand(0.4, 4.6); put({ t: FXT.GLOW, x: G.x + Math.sin(a) * r, y: 0.1, z: G.z + Math.cos(a) * r, c: C, s0: rand(0.05, 0.13), life: rand(0.9, 1.8), vy: rand(0.6, 1.8) }); }
    if (st === 1) R.quad(2, FXT.LASER, G.x, 0.05, G.z, 0, 0.1 + 0.12 * q, 0.1, C, 0.55 * b, 0, 0, 0, 0, G.x, 12, G.z - 3), R.quad(1, FXT.PILLAR, G.x, 3.4, G.z, 0, 0.7 + 0.5 * q, 4, C, 0.2 * b);
    if (G.k <= 0) return;
    const e = 1 - (1 - G.k) ** 3, gz = G.z - GATE_Z, S = GATE_S, at = (a, r, h) => { const p = Beasts.at(G.mo, 'ring', Math.sin(a) * r, Math.cos(a) * r, h); return [G.x + p[0] * S, p[1] * S, gz + p[2] * S]; };
    Beasts.step(G.mo, { dt: d, time, yaw: 0, s: S, open: e });
    R.hero(G.mo.k, { x: G.x, y: 0, z: gz, s: S, c: VOID_COL, seed: 0.3, dz: (1 - e) * 0.8 }, G.mo.out);
    const c = at(0, 0, 0);
    R.quad(1, FXT.GLOW, ...c, 0, 5.2 * e, 5.2 * e, C, 0.4), R.quad(1, FXT.PORTAL, ...c, 0, 1.52 * S, 1.42 * S, C, 1, e), R.light(c[0], 1.6, c[2] + 1.2, C, 8 * e, 8);
    for (let i = 0; i < 7; i++) { const a = -2 + i * 0.67, p = at(a, 1.5, 0.12), s = (0.75 + 0.33 * Math.sin(i * 2.3)) * e; R.quad(1, FXT.FLAME, p[0], p[1] + s * 0.6, p[2], 0, s * 0.55, s, C, 0.8, 0, i * 0.37); }
    R.quad(0, FXT.BLOB, G.x, 0.03, gz + 0.4, 0, 3.9, 2.2, [0, 0, 0], 0.6 * e);
    if (Math.random() < d * 12) { const a = rand(TAU), p = at(a, 1.3, 0.1); put({ t: FXT.GLOW, x: p[0], y: p[1], z: p[2], c: C, s0: rand(0.08, 0.2), s1: 0.02, life: 0.8, vx: (c[0] - p[0]) * 1.1, vy: (c[1] - p[1]) * 1.1, vz: (c[2] - p[2]) * 1.1 }); }
  }
  const headOf = (b, x = 0, y = 0, z = 0) => { const p = Beasts.at(b.mo, b.kind === 2 ? 'haR' : 'head', x, y, z); return [b.x + p[0] * b.s, (b.y || 0) + p[1] * b.s, b.z + p[2] * b.s]; };
  function pack(v, d, dt) {
    for (const [id, kind, x, z, yaw, hp, max, fl, hop] of v.w || []) {
      let b = wild.get(id);
      if (!b) wild.set(id, (b = { id, p: 2, kind, x, z, y: 0, yaw, hp, max, lag: hp, seed: (id * 0.618) % 1, flash: 0, hot: 0, rec: 0, vx: 0, vz: 0, born: newborn.delete(id) ? 0 : 9, puff: 0, s: BEAST_S[kind], mo: Beasts.make(BEASTS[kind].id) }));
      const ox = b.x, oz = b.z;
      (b.no = tickNo), (b.hp = hp), (b.max = max), (b.born += d);
      (b.x = damp(ox, x, 26, d)), (b.z = damp(oz, z, 26, d)), (b.yaw = dampAng(b.yaw, yaw, 12, d));
      if (d > 0.001) (b.vx = damp(b.vx, clamp((b.x - ox) / d, -8, 8), 10, d)), (b.vz = damp(b.vz, clamp((b.z - oz) / d, -8, 8), 10, d));
      (b.flash = Math.max(0, b.flash - d * 6)), (b.hot = Math.max(0, b.hot - d * 2)), (b.lag = hp < b.lag ? damp(b.lag, hp, 4, dt) : hp);
      if (!near(b.x, b.z, 1.2)) continue;
      // 문에서 걸어 나온다
      const k = smooth(0, 1.3, b.born), Z = b.z - GATE_Z * (1 - k), y = (b.y = 1.9 * (1 - k) + (hop >= 0 ? Math.sin(hop * Math.PI) * 2.4 : 0)), S = b.s * mix(0.4, 1, k), r = BEASTS[kind].r;
      Beasts.step(b.mo, { dt: fl & 2 ? d * 0.15 : d, time, yaw: b.yaw, vx: b.vx, vz: b.vz - (k < 1 ? 0.6 : 0), s: S });
      R.hero(b.mo.k, { x: b.x, y, z: Z, s: S, c: VOID_COL, seed: b.seed, flash: b.flash * 0.7, dz: (1 - k) * 0.7, hot: b.mo.act ? 0.5 : 0 }, b.mo.out);
      const far = clamp(1 - y * 0.5, 0.4, 1);
      R.quad(0, FXT.BLOB, b.x, 0.03, Z, 0, r * 2, r * 2, [0, 0, 0], 0.65 * far * k), R.quad(0, FXT.FOG, b.x, 0.08, Z, b.seed * 9 + time * 0.3, r * 1.9, r * 1.9, [0.42, 0.2, 0.85], 0.45 * k, 0, b.seed * 3);
      R.light(b.x, 2, Z, TEAM_HOT[2], 3, 6.5);
      b.puff -= d * (7 + (hop >= 0 ? 50 : 0));
      while (b.puff < 0) { b.puff += rand(0.7, 1.3); const a = rand(TAU), q = rand(0.2, 1) * r; put({ m: 0, t: FXT.SMOKE, x: b.x + Math.sin(a) * q, y: rand(0.05, 0.2), z: Z + Math.cos(a) * q, c: [0.36, 0.16, 0.7], a: 0.5, s0: 0.35, s1: rand(1.3, 2.2), rot: rand(TAU), spin: rand(-0.5, 0.5), life: rand(0.8, 1.4), vx: Math.sin(a) * 0.4, vz: Math.cos(a) * 0.4, dr: 1.2, in: 0.18, out: 0.25 }); }
      if (kind === 2) { const o = headOf(b, 0, -0.1, 0.1); R.quad(1, FXT.GLOW, ...o, 0, 1.3, 1.3, TEAM_HOT[2], 0.6 + 0.2 * Math.sin(time * 3)); }
      if (fl & 2) for (let i = 0; i < 3; i++) R.quad(1, FXT.STAR, b.x + Math.cos(time * 5 + i * 2.1) * 0.7 * r, 2.1 * b.s, b.z + Math.sin(time * 5 + i * 2.1) * 0.4 * r, 0, 0.24, 0.24, [1.5, 1.2, 0.5], 1);
      if (fl & 4) R.quad(0, FXT.HEX, b.x, 0.05, b.z, 0, r * 1.5, r * 1.5, orbCol('frost'), 0.4, 1);
    }
    for (const [id, b] of wild) if (b.no !== tickNo) wild.delete(id);
    // 쓰러진 몬스터는 무릎을 꿇고 보랏빛 재로 흩어진다
    for (let i = corpses.length - 1; i >= 0; i--) {
      const b = corpses[i], T = b.gone2 ? 0.8 : 1.9;
      if ((b.t += d) > T) { corpses.splice(i, 1); continue; }
      Beasts.step(b.mo, { dt: d, time, yaw: b.yaw, vx: 0, vz: 0, s: b.s, flat: b.gone2 ? 0 : smooth(0, 0.7, b.t) });
      R.hero(b.mo.k, { x: b.x, y: 0, z: b.z, s: b.s, c: VOID_COL, seed: b.seed, flash: Math.max(0, 0.7 - b.t * 2), dz: b.gone2 ? b.t * 1.2 : Math.max(0, b.t - 0.55) * 0.72, hot: 1 }, b.mo.out);
      if (!b.gone2 && Math.random() < d * 40) put({ t: FXT.GLOW, x: b.x + rand(-1, 1) * b.s, y: rand(0.2, 2) * b.s, z: b.z + rand(-0.8, 0.8) * b.s, c: TEAM_HOT[2], s0: rand(0.06, 0.18), life: rand(0.7, 1.5), vy: rand(0.6, 2) });
    }
  }
  /** 몬스터의 몸짓과 그 순간의 효과. t 초 뒤에 맞는다 */
  function bact(e, seen, pan, vol) {
    const b = wild.get(e.id), c = FOE, dark = [0.16, 0.03, 0.05];
    if (!b) return;
    Beasts.begin(b.mo, e.a, e.t);
    if (!seen) return;
    const sx = Math.sin(e.yaw), sz = Math.cos(e.yaw), on = (r) => [b.x + sx * r, b.z + sz * r], alive = (f) => () => wild.has(e.id) && f();
    if (e.t > 0.5) Sound.charge(e.t, pan, vol * 0.4);
    later(Math.max(0, e.t - 0.03), alive(() => {
      Sound.beast(e.a, b.kind, pan, vol);
      switch (e.a) {
        case 'slam': {
          const [x, z] = on(2);
          ring(x, z, [1.9, 1.2, 0.9], 0.3, 3.7, 0.4, 0.8, 0.1), ring(x, z, c, 0.4, 4.2, 0.6, 1.1, 0.18), flat(FXT.SCORCH, x, z, c, 3.5, 3.5, 3, 1), smoke(x, 0.2, z, dark, 16, 2.4, 1.7, 1.1, 0.8), sparks(x, 0.3, z, c, 26, 9, 0.09, 0.7), (shake = Math.max(shake, 0.55 * vol));
          for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10 + 0.2; spike(x + Math.sin(a) * 2.9, z + Math.cos(a) * 2.9, WARM[0], rand(0.8, 1.3), 1.2, a, i * 0.01); }
          break;
        }
        case 'swipe': put({ m: 0, t: FXT.SLASH_FOE, x: b.x, y: 1.2, z: b.z, rot: e.yaw, c, s0: 4.3, s1: 4.6, life: 0.3, a: 1, in: 0, out: 0.45, q2: 1.1, q3: 1 }), smoke(...on(2.5).flatMap((q, i) => (i ? [0.1, q] : [q])), dark, 7, 0.9, 1.1, 0.6, 0.6); break;
        case 'gust':
          for (let i = 0; i < 3; i++) later(i * 0.07, () => ring(b.x, b.z, c, 0.8, 5.1, 0.5, 0.8, 0.1));
          put({ m: 0, t: FXT.SWIRL, x: b.x, y: 0.09, z: b.z, c, s0: 1, s1: 5.1, life: 0.6, a: 0.8, in: 0.05, ease: 1 });
          for (let i = 0; i < 18; i++) { const a = (i * TAU) / 18; put({ t: FXT.SMOKE, x: b.x + Math.sin(a), y: 0.3, z: b.z + Math.cos(a), c: [0.4, 0.05, 0.07], a: 0.7, s0: 0.5, s1: 1.5, life: 0.7, vx: Math.sin(a) * 7, vz: Math.cos(a) * 7, dr: 2.5, rot: rand(TAU) }); }
          shake = Math.max(shake, 0.4 * vol);
          break;
        case 'breath':
          for (let i = 0; i < 26; i++) later(i * 0.034, alive(() => {
            const o = headOf(b, 0, -0.05, 0.45);
            for (let j = 0; j < 3; j++) { const y = e.yaw + rand(-0.34, 0.34), w = rand(9.5, 14.5); put({ t: j ? FXT.GLOW : FXT.SMOKE, x: o[0], y: o[1], z: o[2], c: j ? (j > 1 ? [1.9, 0.75, 0.3] : c) : [0.3, 0.03, 0.04], a: j ? 0.95 : 0.9, s0: 0.35, s1: j ? 1 : 1.7, life: rand(0.45, 0.62), vx: Math.sin(y) * w, vz: Math.cos(y) * w, vy: -o[1] / 0.55, in: 0.05, out: 0.55, rot: rand(TAU), spin: rand(-2, 2) }); }
            i % 6 || (R.light(...o, c, 7, 7), glow(...o, c, 1.8, 0.2, 0.9)), i % 4 || smoke(...on(rand(3, 8)).flatMap((q, n) => (n ? [0.15, q] : [q])), dark, 1, 0.8, 1, 0.9, 0.6);
          }));
          break;
        case 'bolt': glow(...headOf(b), c, 1.8, 0.25), sparks(...headOf(b), c, 10, 4, 0.06, 0.4); break;
        case 'call': flat(FXT.RUNE, b.x, b.z, c, 0.8, 3.4, 1, 1, { ease: 1, spin: 2 }), ring(b.x, b.z, c, 0.4, 3.6, 0.6, 0.9), motes(b.x, b.z, c, 16, 1); break;
        case 'bite': put({ m: 0, t: FXT.SLASH_FOE, x: b.x, y: 0.7, z: b.z, rot: e.yaw, c, s0: 3, s1: 3.2, life: 0.2, a: 0.9, in: 0, out: 0.45, q2: 0.8, q3: e.n % 2 ? 1 : -1 }); break;
        case 'leap': smoke(b.x, 0.2, b.z, dark, 7, 0.5, 0.9, 0.7, 0.7), later(0.33, alive(() => (ring(b.x, b.z, c, 0.3, 3, 0.4, 1), smoke(b.x, 0.1, b.z, dark, 11, 1.1, 1.4, 0.8, 0.7), (shake = Math.max(shake, 0.25 * vol)), Sound.thud(pan, vol)))); break;
      }
    }));
  }

  // ------------------------------------------------ 날아가는 것
  function missiles(v, d) {
    for (const [id, kind, p, x, z, yaw] of v.s) {
      let s = shots.get(id);
      if (!s) shots.set(id, (s = { x, z, t: 0, seed: (id * 0.618) % 1 }));
      const ox = s.x, oz = s.z, foe = p !== me, c = TEAM_HOT[foe ? 1 - me : p], dim = foe ? 1 : 0.72;
      (s.no = tickNo), (s.t += d), (s.x = x), (s.z = z);
      if (!near(x, z, 1.1)) continue;
      /** 상대의 탄: 어두운 테두리, 새빨간 몸, 하얗게 타는 심. 길이 k, 반폭 w */
      const dart = (y, w, k) => foe && R.quad(2, FXT.DART, x - Math.sin(yaw) * k, y, z - Math.cos(yaw) * k, 0, w, w, FOE, 1, 0, 0, 0, 0, x + Math.sin(yaw) * w * 1.25, y, z + Math.cos(yaw) * w * 1.25);
      const tail = (y, w, a, k = 1) => foe || R.quad(2, FXT.SPARK, x - Math.sin(yaw) * k, y, z - Math.cos(yaw) * k, 0, w, w, c, a, 0, 0, 0, 0, x, y, z);
      if (kind === 'orb') {
        const y = 0.95 + 0.06 * Math.sin(s.t * 20);
        dart(y, 0.36, 1.25), R.quad(1, FXT.GLOW, x, y, z, 0, 1.15, 1.15, c, foe ? 0.5 : 0.8), foe || (R.quad(1, FXT.DOT, x, y, z, 0, 0.42, 0.42, c, 0.9), R.quad(1, FXT.STAR, x, y, z, s.t * 9, 0.5, 0.5, c, 0.6));
        tail(y, 0.3, 0.75, 1.3), R.light(x, y, z, c, 3 * dim, 3.6);
        if (d > 0) put({ t: FXT.GLOW, x: mix(ox, x, rand()), y, z: mix(oz, z, rand()), c, s0: 0.5, s1: 0.1, life: 0.3, a: 0.7, in: 0 });
      } else if (kind === 'star' || kind === 'mini') {
        const b = kind === 'mini';
        dart(0.72, b ? 0.24 : 0.32, b ? 0.8 : 1.15);
        R.inst('shuriken', { x, y: 0.92, z, yaw: s.t * 30, roll: 0.12, s: b ? 0.6 : 0.85, c: b && !foe ? orbCol('bounce') : TEAM_COL[foe ? 1 - me : p], seed: s.seed, kind: 4, hot: 1 });
        tail(0.92, b ? 0.09 : 0.13, 0.85, 1.1), foe || R.quad(1, FXT.GLOW, x, 0.92, z, 0, 0.6, 0.6, b ? orbCol('bounce') : c, 0.45);
      } else if (kind === 'wave') {
        for (const i of [1, -1]) R.quad(0, foe ? FXT.SLASH_FOE : FXT.SLASH, x - Math.sin(yaw) * 0.6, 0.855 + i * 0.005, z - Math.cos(yaw) * 0.6, yaw, 1.15, 1.15, foe ? FOE : c, foe ? 1 : 0.95, 0.5, s.seed, 0.95, i);
        R.light(x, 0.9, z, c, 1.6, 2.6);
      } else if (kind === 'disc' || kind === 'meteor') { // 꿰뚫는 큰 표창, 유성 표창
        const big = kind === 'meteor', y = big ? 1.1 : 0.85, w = big ? 2.5 : 1.7;
        dart(y - 0.25, w * 0.36, big ? 3.4 : 1.9);
        R.inst('shuriken', { x, y, z, yaw: s.t * (big ? 22 : 26), roll: 0.1, s: w, c: TEAM_COL[foe ? 1 - me : p], seed: s.seed, kind: 4, hot: 1 });
        R.quad(1, FXT.GLOW, x, y, z, 0, w * 1.2, w * 1.2, c, big ? 0.9 : 0.6), R.quad(0, FXT.SWIRL, x, 0.1, z, 0, w * 0.75, w * 0.75, c, 0.7, s.t * 4), R.light(x, y, z, c, big ? 6 : 3, big ? 6 : 4);
        tail(y, big ? 0.6 : 0.3, 1, big ? 4.2 : 2);
        if (d > 0) for (let i = 0; i < (big ? 3 : 1); i++) put({ t: big && i ? FXT.STAR : FXT.GLOW, x: mix(ox, x, rand()) + rand(-0.4, 0.4), y: y + rand(-0.2, 0.2), z: mix(oz, z, rand()) + rand(-0.4, 0.4), c, s0: big ? 0.5 : 0.4, s1: 0.06, life: big ? 0.7 : 0.35, a: 0.9, in: 0, rot: rand(TAU) });
      } else if (kind === 'void') { // 주술사의 탄: 큰 붉은 불덩이와 검은 연기
        dart(0.95, 0.46, 1.5), R.quad(1, FXT.GLOW, x, 0.95, z, 0, 1.5, 1.5, c, 0.6), R.light(x, 0.95, z, c, 3, 4);
        if (d > 0) put({ t: FXT.SMOKE, x: mix(ox, x, rand()), y: 0.85, z: mix(oz, z, rand()), c: [0.2, 0.03, 0.04], s0: 0.32, s1: 0.6, life: 0.45, a: 0.7, in: 0 });
      } else if (kind === 'fire') {
        dart(0.8, 0.2, 0.6), foe || (R.quad(1, FXT.GLOW, x, 0.8, z, 0, 0.62, 0.62, c, 0.7), R.quad(1, FXT.DOT, x, 0.8, z, 0, 0.2, 0.2, c, 0.8)), tail(0.8, 0.12, 0.65, 0.7);
      } else { // 타워의 빛덩이: 꼭대기에서 내려온다
        s.y0 ??= towers.some((t) => t.core && Math.hypot(t.x - x, t.z - z) < 4) ? CORE_Y : 3.4;
        const y = mix(s.y0, 1, clamp(s.t / 0.32));
        dart(y, 0.5, 1.7), R.quad(1, FXT.GLOW, x, y, z, 0, 1.7, 1.7, c, foe ? 0.6 : 0.9), foe || R.quad(1, FXT.DOT, x, y, z, 0, 0.5, 0.5, c, 1), R.light(x, y, z, c, 5 * dim, 5);
        if (d > 0) for (let i = 0; i < 2; i++) put({ t: FXT.GLOW, x: mix(ox, x, rand()), y: y + rand(-0.1, 0.1), z: mix(oz, z, rand()), c, s0: 0.75, s1: 0.1, life: 0.35, a: 0.8, in: 0 });
      }
    }
    for (const [id, s] of shots) if (s.no !== tickNo) shots.delete(id);
  }

  // ------------------------------------------------ 타워
  function forts(v, d, mine) {
    v.b.forEach(([hp, max, to, open, shield], i) => {
      const t = towers[i], c = TEAM_COL[t.p], h = TEAM_HOT[t.p], on = near(t.x, t.z, 1.2);
      (t.hp = hp), (t.max = max), (t.open = open), (t.shield = shield), (t.lag = hp < t.lag ? damp(t.lag, hp, 4, d) : hp);
      (t.flash = Math.max(0, t.flash - d * 6)), (t.hot = Math.max(0, t.hot - d * 2));
      if (hp <= 0) {
        t.dead = true;
        if (!on) return;
        if (cine?.id === i && cine.t < BOOM + 1.7) {
          const q = cine.t, k = clamp(q / BOOM), e = q > BOOM ? (q - BOOM) / 1.7 : 0, j = e ? 0 : 0.03 + 0.09 * k * k, f = Math.sin(time * 88), y = -5.2 * e * e;
          R.inst('core', { x: t.x + f * j, y, z: t.z + Math.cos(time * 73) * j, s: 1, yaw: t.p ? Math.PI : 0, c, seed: 0.2 + i * 0.11, kind: 4, flash: e ? 0 : k * k * (0.5 + 0.5 * Math.sin(time * (14 + 26 * k))) * 0.9, hot: 1, roll: 0.35 * e * e + 0.02 * k * f, pitch: -0.22 * e * e, dz: smooth(0.45, 1, e) });
          if (!e) for (const [s, w, a, o] of [[1.28, 0.5, 0.42, 0], [2.12, -0.32, -0.3, 2]]) R.inst('halo', { x: t.x, y: CORE_Y + 0.3 * k * Math.sin(time * 9 + o), z: t.z, s: s * (1 + 0.25 * k * k), yaw: time * w * 3, pitch: (a + 1.1 * k) * Math.cos(time * (0.4 + 5 * k) + o), roll: (a + 1.1 * k) * Math.sin(time * (0.4 + 5 * k) + o), c, seed: 0.4, kind: 4, hot: 1, flash: k * 0.5 });
          if (!e) return;
        }
        R.inst('ruin', { x: t.x, z: t.z, s: t.core ? 1.9 : 1, yaw: t.lane, c, seed: 0.3, kind: 4 });
        if (Math.random() < d * 5) smoke(t.x, 0.6, t.z, [0.16, 0.12, 0.24], 1, 0.7, 1.1, 1.8, 0.5);
        if (Math.random() < d * 4) put({ t: FXT.GLOW, x: t.x + rand(-0.9, 0.9), y: 0.4, z: t.z + rand(-0.9, 0.9), c: h, s0: 0.08, life: 1.4, vy: 0.8 });
        return;
      }
      t.dead = false;
      const y = t.core ? CORE_Y : 3.62, beat = 0.8 + 0.2 * Math.sin(time * 2 + i), night = 1 + nightK * 1.1;
      R.light(t.x, y * 0.75, t.z, h, (t.core ? 7 : t.twin ? 2.6 : 3.4) * beat * night, (t.core ? 10 : 6.4) + nightK * 2.4);
      if (!on) return;
      R.inst(t.core ? 'core' : 'tower', { x: t.x, z: t.z, s: 1, yaw: t.p ? Math.PI : 0, c, seed: 0.2 + i * 0.11, kind: 4, flash: t.flash * 0.7, hot: t.hot });
      R.quad(1, FXT.GLOW, t.x, y, t.z, 0, t.core ? 4.6 : 2.1, t.core ? 4.6 : 2.1, h, ((t.core ? 0.32 : 0.48) + t.hot * 0.4) * beat);
      if (t.twin && open < 2) { const e = towers[t.p * 4 + 3]; if (!e.dead) R.quad(2, FXT.LASER, t.x, y, t.z, 0, 0.045, 0.045, h, 0.22 * beat, 0, 0, 0, 0, e.x, CORE_Y, e.z); } // 쌍둥이가 본진 타워를 지키는 빛줄기
      if (t.core) { // 수정 둘레를 도는 두 고리, 바닥의 룬, 하늘로 오르는 빛
        for (const [s, w, a, q] of [[1.28, 0.5, 0.42, 0], [2.12, -0.32, -0.3, 2]]) R.inst('halo', { x: t.x, y: y + 0.12 * Math.sin(time * 0.9 + q), z: t.z, s, yaw: time * w, pitch: a * Math.cos(time * 0.4 + q), roll: a * Math.sin(time * 0.4 + q), c, seed: 0.4, kind: 4, hot: t.hot, flash: t.flash * 0.5 });
        R.quad(0, FXT.RUNE, t.x, 0.05, t.z, 0, 3.5, 3.5, h, 0.34 * beat, time * 0.18), R.quad(0, FXT.CIRCLE, t.x, 0.05, t.z, 0, 3.9, 3.9, h, 0.2, 0);
        R.quad(1, FXT.PILLAR, t.x, y + 2.2, t.z, 0, 0.9, 3.4, h, 0.2 * beat);
        for (let j = 0; j < 4; j++) { const an = (j * TAU) / 4 + TAU / 8; R.quad(1, FXT.GLOW, t.x + Math.sin(an) * 1.98, 3.66, t.z + Math.cos(an) * 1.98, 0, 1, 1, h, 0.34 * beat); }
      }
      R.quad(0, FXT.BLOB, t.x, 0.02, t.z, 0, t.r * 2, t.r * 2, [0, 0, 0], 0.7);
      if (Math.random() < d * (t.core ? 8 : 4)) put({ t: FXT.GLOW, x: t.x + rand(-1, 1) * t.r, y: rand(0.4, 2), z: t.z + rand(-1, 1) * t.r, c: h, s0: rand(0.05, 0.1), life: 1.6, vy: rand(0.5, 1.2) });
      if (hp < max * 0.4 && Math.random() < d * 6) smoke(t.x, 1.8, t.z, [0.14, 0.1, 0.2], 1, 0.5, 0.9, 1.4, 0.7);
      if (shield > 0) { const w = FATE_ART.ward.tint; R.quad(1, FXT.BUBBLE, t.x, t.core ? 3.4 : 2, t.z, 0, t.core ? 5 : 2.5, t.core ? 5 : 2.5, w, 0.9), R.quad(0, FXT.RUNE, t.x, 0.06, t.z, 0, t.core ? 3.4 : 2.6, t.core ? 3.4 : 2.6, w, 0.8, time * 0.5); }
      else if (!open) R.quad(0, FXT.CIRCLE, t.x, 0.06, t.z, 0, 2.7, 2.7, [0.7, 0.55, 1.3], 0.45, 0);
      // 사거리: 롤처럼 적 타워에 다가가면 바닥에 테두리가 보이고, 나를 노리면 붉게 타오른다
      const u = mine >= 0 ? units[mine] : null, m = u && !u.gone ? Math.hypot(u.x - t.x, u.z - t.z) : 99, aimed = to === mine && mine >= 0;
      range[i] = damp(range[i], t.p !== me && open && (reachK > 0.5 || m < RULE.TOWER_R + 3.4) ? 1 : 0, 9, d);
      if (range[i] > 0.02) {
        const hot = m < RULE.TOWER_R + 0.3, C = aimed ? [1.5, 0.16, 0.08] : hot ? [1.35, 0.3, 0.1] : [1.1, 0.14, 0.14];
        R.quad(0, FXT.RANGE, t.x, 0.05, t.z, 0, RULE.TOWER_R, RULE.TOWER_R, C, range[i]);
      }
      if (aimed) R.quad(0, FXT.MARK, u.x, 0.08, u.z, time * 1.6, 1.25, 1.25, [1.8, 0.2, 0.08], 1.1), R.quad(1, FXT.EYE, u.x, 2.75, u.z, 0, 0.34, 0.34, [1.8, 0.3, 0.1], 0.9 + 0.3 * Math.sin(time * 12));
      const e = to >= 0 ? body(to) : null;
      if (e && (to < 10 ? !e.gone && !e.hid : true)) R.quad(2, FXT.LASER, t.x, y, t.z, 0, to === mine ? 0.11 : 0.06, to === mine ? 0.11 : 0.06, to === mine ? [1.8, 0.22, 0.08] : h, to === mine ? 1.1 : 0.4, 0, 0, 0, 0, e.x, 0.9, e.z);
    });
  }

  // ------------------------------------------------ 대륙: 금을 따라 갈라져 멀어지고, 다가와 맞물린다
  /** 땅목 하나의 두 절반을 놓는다. k 는 붙은 정도(1 = 맞물림, 0 = 다 물러남), hot 은 갈라진 면의 달아오름 */
  function halves(b, j, k, hot, rock) {
    const back = PULL[j] * (1 - k), sink = 0.42 * smooth(0, 0.35, 1 - k), far = 1 - k;
    for (const [n, x, z, dx, dz] of [[0, b.x0, b.z0, b.dx, b.dz], [1, b.x1, b.z1, -b.dx, -b.dz]]) {
      const w = j * 2.3 + n * 4.1, bob = 0.07 * far * Math.sin(time * 0.8 + w);
      R.inst(NECK_OF[j], { x: x - dx * back + rock * Math.sin(time * 41 + w), y: bob - sink + rock * 0.8 * Math.sin(time * 37 + w * 2), z: z - dz * back + rock * Math.cos(time * 43 + w), yaw: Math.atan2(dx, dz), pitch: 0.045 * far + rock * 0.12 * Math.sin(time * 29 + w), roll: 0.02 * far * Math.sin(time * 0.6 + w), s: 1, seed: (j * 0.173 + n * 0.41) % 1, c: [0.45, 0.3, 1.2], kind: 2, hot });
    }
  }
  function crossings(v, d) {
    BRIDGES.forEach((b, j) => {
      const st = v.br[b.g], on = st === '1' || st === '2', B = spans[j];
      if (B.on !== on) (B.on = on), (B.t = 0), (B.from = B.k);
      B.t += d, (B.w = st === '2' || st === '3' ? (B.w || 0) + d : 0);
      // 붙은 정도: 붙기 전에는 다가오다가 끝에 와서 부딪히고, 갈라지면 처음에 튕기듯 벌어져 천천히 멀어진다
      if (on) B.k = B.t < 0.32 ? mix(B.from, 1, (B.t / 0.32) ** 2.2) : 1 - (st === '2' ? 0.05 * smooth(0, 5, B.w) : 0);
      else if (st === '3') B.k = Math.max(B.k, 0.84 * smooth(0, 1, B.w / Math.max(1, quake)) ** 1.6);
      else { const q = clamp(B.t / 2.4); B.k = Math.min(B.from ?? 0, 1) * (1 - (0.42 * (1 - (1 - Math.min(1, q * 4)) ** 3) + 0.58 * q * q * (3 - 2 * q))); }
      if (snap) (B.k = on ? 1 : 0), (B.t = 99);
      const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
      if (!near(mx, mz, 1.6)) return;
      const fresh = Math.max(0, 1 - B.t / 1.6), pulse = 0.5 + 0.5 * Math.sin(time * 9), hot = st === '2' ? 0.3 + 0.5 * smooth(0, 4, B.w) + 0.2 * pulse : fresh * 0.9;
      halves(b, j, B.k, hot, st === '2' ? 0.03 : st === '3' ? 0.012 : B.t < 0.9 ? 0.05 * (1 - B.t / 0.9) : 0);
      // 금을 따라 새는 빛
      const seam = SEAMS[j], c = st === '2' ? [2.2, 0.5, 0.12] : on ? [mix(0.55, 1.5, fresh), mix(0.4, 1.1, fresh), mix(1.4, 0.6, fresh)] : [0.5, 0.35, 1.5], al = st === '2' ? 0.6 + 0.6 * pulse : on ? 0.16 + fresh : 0;
      if (al > 0.02) for (let i = 0; i + 1 < seam.length; i++) R.quad(2, FXT.LASER, seam[i].x, 0.05, seam[i].z, 0, st === '2' ? 0.13 : 0.08, 0.08, c, al, 0, 0, 0, 0, seam[i + 1].x, 0.05, seam[i + 1].z);
      if (hot > 0.05) R.light(mx, 0.6, mz, st === '2' ? [1.6, 0.4, 0.12] : [0.8, 0.5, 1.7], 5 * hot, 7);
      const yaw = Math.atan2(b.dx, b.dz);
      if (st === '2') {
        R.quad(0, FXT.RECT, mx, 0.09, mz, yaw, BRIDGE_W, b.len / 2 - 0.9, [1.6, 0.28, 0.08], 0.4 + 0.45 * pulse, 0);
        if (Math.random() < d * 10) { const s = pick(seam); smoke(s.x, -0.1, s.z, [0.24, 0.17, 0.3], 1, 0.4, 0.8, 0.9, 0.6), sparks(s.x, 0.1, s.z, [1.8, 0.7, 0.25], 3, 3, 0.05, 0.5); }
      } else if (st === '3') {
        R.quad(0, FXT.RECT, mx, 0.05, mz, yaw, BRIDGE_W, b.len / 2 - 0.9, [0.45, 0.6, 1.6], 0.3 + 0.25 * pulse, 0);
        if (Math.random() < d * 5) { const n = Math.random() < 0.5 ? 1 : -1, back = PULL[j] * (1 - B.k) * n, s = pick(seam); smoke(s.x - b.dx * back, -0.9, s.z - b.dz * back, [0.2, 0.16, 0.34], 1, 0.4, 1, 1.1, 0.45); }
      }
    });
    // 갈라질 때 떨어져 나간 조각
    for (const p of rubble) {
      if ((p.t += d) < 0) continue;
      (p.vy -= 11 * d), (p.x += p.vx * d), (p.y += p.vy * d), (p.z += p.vz * d);
      if (near(p.x, p.z, 1.3)) R.inst('chunk', { x: p.x, y: p.y, z: p.z, yaw: p.a + p.t * p.w, pitch: p.t * p.w * 0.8, roll: p.t * p.u, s: p.s, seed: p.a % 1, dz: smooth(0.9, 1.9, p.t) * 0.95, c: [0.45, 0.3, 1.2], kind: 2, hot: 0.5 });
    }
    rubble = rubble.filter((p) => p.t < 1.9);
    openK = openK.map((k, g) => (snap ? +(v.br[g] === '1' || v.br[g] === '2') : damp(k, v.br[g] === '1' || v.br[g] === '2' ? 1 : 0, 3, d)));
  }

  // ------------------------------------------------ 가운데 제단: 공용 원판과 모래시계
  const F0 = (id) => FATE_ART[id].orb[0].map((x, i) => x * 0.6 + FATE_ART[id].orb[1][i] * 0.5);
  // 모래시계는 원판 한가운데의 원에 꼭 맞는 굵기로, 원판 위에 똑바로 서서 유리를 뚫고 올라온다. 틀의 반지름은 0.8, 키의 절반은 1.25
  const GLASS_S = (HOLE_R - 0.06) / 0.8, GLASS_Q = 0.8, GLASS_Y = WHEEL_Y + 0.2 + 1.25 * GLASS_S * GLASS_Q;
  function altar(v, d, dt) {
    // 유리를 받치는 금살과 가운데 금테: 의식 동안 금살은 바깥으로 빠지고, 금테는 원판이 밀어 올린다
    const out = rite ? rite.ribs : 0, up = rite ? rite.lift : 0, rr = (HOLE_R + WELL_R) / 2 + 0.08 + (WELL_R - HOLE_R) * 1.03 * out, hub = WHEEL_Y + up + 0.05 * WHEEL_K;
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * TAU) / 8; R.inst('rib', { x: Math.sin(a) * rr, y: -0.035 - 0.14 * smooth(0, 0.12, out), z: Math.cos(a) * rr, yaw: a, c: [0.55, 0.2, 1.35], kind: 2 }); }
    R.inst('collar', { x: 0, y: Math.max(0, hub), z: 0, c: [0.55, 0.2, 1.35], kind: 2 });
    const F = v.fate, live = v.ph === 'fight', spin = fate.t < fate.T;
    if (spin) {
      fate.t = Math.min(fate.T, fate.t + dt);
      const q = fate.t / fate.T, e = 1 - (1 - q) ** 3, y = mix(fate.from, fate.to, e);
      (fate.sp = dt > 0 ? Math.abs(y - fate.yaw) / dt : 0), (fate.yaw = y);
      const n = Math.floor(y / FateWheel.STEP + 0.5);
      if (n !== fate.last) (fate.last = n), Sound.notch(clamp(1.1 - Math.hypot(cam.x, cam.z) / 40, 0.2, 1), fate.sp);
    } else {
      fate.sp = 0;
      if (snap && F.k >= 0) (fate.slot = F.k), (fate.yaw = -F.k * FateWheel.STEP);
      const rest = v.fx.some((x) => x > 0) ? 0.55 : 0.12;
      fate.lit = Math.max(0, fate.lit - dt);
      fate.hot = damp(fate.hot, rest, fate.hot > rest ? 0.6 : 3, dt);
    }
    const tint = fate.slot >= 0 && !spin ? FATE_ART[FATES[fate.slot].id].tint : [0.55, 0.4, 1.2], left = live ? F.in : RULE.FATE_EVERY, last = live && !spin && left < RULE.FATE_SPIN + 8 ? 0.5 + 0.5 * Math.sin(time * 8) : 0;
    R.light(0, 1.8, 0, tint, spin ? 5 : 2.2 + fate.hot * 4, 7.5);
    // 숫자 단추는 남은 시간을 20초씩 센다: 6에서 1까지 시계 방향으로
    FateWheel.step(dt, { yaw: fate.yaw, slot: spin ? -1 : fate.slot, lit: !spin && fate.lit > 0, turning: (spin && fate.sp > 0.6) || !!rite?.turn, stud: live && !spin ? Math.ceil((left - RULE.FATE_SPIN) / 20) - 1 : -1 });
    FateWheel.state.show = near(0, 0, 1.5);
    if (!FateWheel.state.show) return;
    if (spin && Math.random() < d * 26) { const a = rand(TAU), q = WHEEL_K; put({ t: FXT.GLOW, x: Math.sin(a) * q, y: 0.05, z: -Math.cos(a) * q, c: [1.4, 1, 0.5], s0: 0.1, life: 0.8, vy: rand(0.6, 1.6), vx: Math.cos(a) * 2, vz: Math.sin(a) * 2 }); }
    // 모래시계: 원판이 도는 동안 유리 위로 솟아올라 뒤집히고, 다시 내려앉는다
    let top = 1, low = 0, roll = 0, lift = 0;
    if (live && F.spin > 0) {
      const k = 1 - F.spin / RULE.FATE_SPIN;
      (top = 0), (low = 1), (roll = smooth(0.2, 0.74, k) * Math.PI), (lift = 2.3 * smooth(0, 0.24, k) * (1 - smooth(0.74, 0.96, k) ** 2));
      if (k > 0.95 && !fate.down) (fate.down = true), (shake = Math.max(shake, near(0, 0) ? 0.3 : 0)), ring(0, 0, SOUL, HOLE_R, HOLE_R + 2.4, 0.5, 0.7, 0.08), sparks(0, 0.1, 0, SOUL, 14, 4);
    } else { fate.down = false; if (live) (top = clamp((left - RULE.FATE_SPIN) / (RULE.FATE_EVERY - RULE.FATE_SPIN))), (low = 1 - top); }
    if (rite) (lift = up + rite.sky), (roll = rite.roll);
    if (rite?.sky > 20) return;
    const cy = GLASS_Y + lift, S = GLASS_S * GLASS_Q, at = { x: 0, y: cy, z: 0, s: GLASS_S, sq: GLASS_Q, roll, c: [1, 0.7, 0.3], seed: 0.5 };
    R.inst('frame', { ...at, kind: 4 }), R.inst('glass', { ...at, kind: 4 });
    R.inst('sand', { ...at, kind: 3, crown: top, hot: 0 }), R.inst('sand', { ...at, kind: 3, crown: low, hot: 1 });
    const amber = [1.6, 0.95, 0.3];
    R.light(0, cy + 0.6, 1.5, amber, 1.4 + 2 * last, 5);
    if (!roll && top > 0.003 && live) {
      const y0 = cy + 0.05 * S, y1 = cy - (0.97 - 0.8 * low ** 0.75) * S;
      R.quad(2, FXT.LASER, 0, y0, 0, 0, 0.09, 0.09, amber, 0.95, 0, 0, 0, 0, 0, y1, 0);
      R.quad(1, FXT.GLOW, 0, y1 + 0.03, 0, 0, 0.6, 0.6, amber, 0.6);
      if (Math.random() < d * 14) put({ t: FXT.GLOW, x: 0, y: y1 + 0.04, z: 0, c: amber, s0: 0.07, life: 0.35, vx: rand(-0.9, 0.9), vz: rand(-0.9, 0.9), vy: rand(0.2, 0.8), g: 3 });
    }
    if (last) R.quad(1, FXT.GLOW, 0, cy + 0.6, 0, 0, 3.4, 3.4, amber, 0.35 * last);
  }

  // ------------------------------------------------ 시작 의식
  // 준비를 마치면 유리가 열리고 원판이 솟는다. 일곱 구슬이 떠올라 돌다가 하나씩 제자리에 박히며 일곱 갈래 별을 그리고,
  // 모래시계가 내리꽂히면 원판이 돌며 유리 밑으로 가라앉는다. 화면은 그대로 본진까지 날아간다. 시각은 모두 남은 시간(v.c)에서 셈한다
  const RITE = { UP: 2.0, HIT: [1.65, 2.15, 2.6, 3.0, 3.35, 3.65, 3.95], SEQ: [0, 3, 6, 2, 5, 1, 4], GLASS: 4.75, SINK: [5.45, 6.5], SHUT: [6.25, 6.95] };
  const hallPose = () => ({ x: 0, z: -0.95, d: 33.5 * Math.max(1, 1.5 / (innerWidth / innerHeight)), p: 0.8 });
  function ritual(v, d, dt, base) {
    if (v.ph !== 'prep' && v.ph !== 'count') { if (rite) (rite = null), Object.assign(FateWheel.state, { lift: 0, fly: null }); return null; }
    const T = v.ph === 'prep' ? 0 : RULE.COUNT - v.c, q = (rite ||= { t: T, lift: 0, lid: 1, ribs: 0, sky: 0, roll: 0, turn: false, hot: false }), was = q.t;
    q.t = Math.abs(T - q.t) > 0.3 ? T : Math.max(q.t, q.t + dt + (T - q.t - dt) * 0.15);
    const t = q.t, hit = (at) => was < at && t >= at && t - was < 0.3, W = FateWheel.state, K1 = WHEEL_K, wide = Math.max(1, 1.5 / (innerWidth / innerHeight));
    // 원판: 솟았다가 가라앉는다. 구슬이 박힐 때마다 조금 눌린다
    const rise = smooth(0.25, 1.35, t), sink = smooth(RITE.SINK[0], RITE.SINK[1], t) ** 1.5, knock = [...RITE.HIT, RITE.GLASS].reduce((a, h) => a + (t > h ? Math.exp(-(t - h) * 9) * Math.cos((t - h) * 26) * (h === RITE.GLASS ? 0.34 : 0.13) : 0), 0);
    (q.lift = Math.max(0, RITE.UP * rise * (1 - sink) - knock * (1 - sink) + 0.06 * Math.sin(t * 2) * rise * (1 - sink))), (W.lift = q.lift);
    (q.ribs = smooth(0, 0.5, t) * (1 - smooth(...RITE.SHUT, t))), (q.lid = 1 - smooth(0, 0.45, t) + smooth(RITE.SHUT[0] + 0.12, RITE.SHUT[1] + 0.1, t));
    (q.turn = t > RITE.GLASS && t < RITE.SINK[1]), (q.hot = t > 0.4 && t < RITE.SINK[1]);
    // 도는 빠르기: 홈에서처럼 천천히, 모래시계가 꽂히면 힘차게
    fate.yaw += dt * (0.1 * (1 - smooth(5.6, 6.3, t)) + 8.5 * smooth(RITE.GLASS, RITE.GLASS + 0.25, t) * (1 - smooth(5.5, 6.4, t)));
    if (t > 6.4) fate.yaw = damp(fate.yaw, Math.round(fate.yaw / FateWheel.STEP) * FateWheel.STEP, 9, dt);
    // 모래시계: 하늘로 솟았다가 내리꽂힌다
    const go = clamp((t - 0.1) / 0.9), come = clamp((t - RITE.GLASS + 0.5) / 0.5);
    (q.sky = t < RITE.GLASS ? (come > 0 ? 17 * (1 - come * come) : 24 * go ** 3) : 0), (q.roll = t < RITE.GLASS && !come ? go * go * 3 : come < 1 && come > 0 ? (1 - come) * 4 : 0);
    const top = WHEEL_Y + q.lift, seat = (h) => { const a = h * FateWheel.STEP + fate.yaw; return [Math.sin(a) * FateWheel.SLOT_R * K1, top + FateWheel.ORB_Y * K1, -Math.cos(a) * FateWheel.SLOT_R * K1]; }, tint = (h, k = 1.5) => FATE_ART[FATES[h].id].tint.map((x) => x * k + 0.12);
    // 일곱 구슬
    let done = 0;
    W.fly = Array(FateWheel.HOLES).fill(null);
    RITE.SEQ.forEach((h, i) => {
      const at = RITE.HIT[i], from = 0.15 + i * 0.05, s = seat(h), c = tint(h);
      if (t >= at) done++;
      if (t > from && t < at) {
        const e = t - from, k = smooth(0, 1.1, e), a = h * FateWheel.STEP + fate.yaw + 1.0 * e + 0.42 * e * e, r = mix(FateWheel.SLOT_R * K1, 4.4, k), y = mix(s[1], 3.9 + 0.3 * Math.sin(t * 2.3 + h * 2), k), n = clamp((t - at + 0.46) / 0.46), f = n ** 3;
        const x = mix(Math.sin(a) * r, s[0], f), z = mix(-Math.cos(a) * r, s[2], f), Y = mix(y, s[1], f) + 1.1 * Math.sin(Math.min(1, n * 1.5) * Math.PI) * (1 - f), g = 1 + 0.25 * k * (1 - f);
        W.fly[h] = [x / K1, (Y - top) / K1, z / K1, g];
        R.quad(1, FXT.GLOW, x, Y, z, 0, 1.9 * g, 1.9 * g, c, 0.3 * k), R.light(x, Y, z, c, 3.2 * k, 5);
        if (d > 0) for (let j = 0; j < 2; j++) put({ t: j ? FXT.SPARK : FXT.GLOW, m: j ? 2 : 1, x: x + rand(-0.3, 0.3), y: Y + rand(-0.3, 0.3), z: z + rand(-0.3, 0.3), c, s0: j ? 0.05 : 0.42 * k, s1: 0.04, a: 0.7, life: rand(0.25, 0.5), vx: rand(-1, 1), vy: rand(-1, 0.5), vz: rand(-1, 1), g: j ? 4 : 0, trail: 0.05, in: 0 });
      }
      if (!hit(at)) return;
      // 박힌다
      FateWheel.seat(h, F0(FATES[h].id)), Sound.seat(i);
      (shake = Math.max(shake, 0.42 + i * 0.05)), (flash = Math.max(flash, 0.035 + i * 0.006)), (flashC = c.map((x) => x * 3));
      const Y = top + 0.16 * K1;
      for (const [r1, life, al] of [[2.3, 0.4, 0.7], [5.2, 0.6, 0.28]]) put({ m: 0, t: FXT.SHOCK, x: s[0], y: Y, z: s[2], c, s0: 0.5, s1: r1, life, a: al, in: 0.02, out: 0.75, q2: 0.07, ease: 1 });
      put({ t: FXT.PILLAR, x: s[0], y: Y + 3.2, z: s[2], c, s0: 0.62, sy: 3.8, life: 0.5, a: 0.5 }), glow(s[0], Y + 0.3, s[2], c, 2.6, 0.22, 0.6), sparks(s[0], Y, s[2], c, 34, 8, 0.08, 0.8), sparks(s[0], Y, s[2], [1.6, 1.1, 0.4], 18, 7, 0.07, 0.7);
      ring(0, 0, c, 5.4, 10.5 + i, 0.8, 0.2, 0.035);
      if (i) { const b = seat(RITE.SEQ[i - 1]); beam(FXT.BOLT, [b[0], Y + 0.2, b[2]], [s[0], Y + 0.2, s[2]], c, 0.6, 0.35); }
    });
    // 박힌 구슬끼리 이어지는 별: 일곱이 모두 박히면 일곱 갈래 별이 닫힌다
    const glowK = clamp((RITE.SINK[0] + 0.5 - t) / 0.7);
    if (done > 1 && glowK > 0) for (let i = 1; i <= (done === 7 ? 7 : done - 1); i++) {
      const A = seat(RITE.SEQ[i - 1]), h = RITE.SEQ[i % 7], B = seat(h), y = top + 0.27 * K1, b = 1 + 1.4 * Math.exp(-(t - (RITE.HIT[i] ?? RITE.HIT[6])) * 5);
      R.quad(2, FXT.LASER, A[0], y, A[2], 0, 0.1, 0.1, tint(h, 1.2), 0.75 * glowK * b, 0, 0, 0, 0, B[0], y, B[2]);
    }
    // 가운데에서 치솟는 빛기둥. 구슬이 박힐수록 세진다
    const col = clamp((t - 0.5) / 0.6) * clamp((RITE.GLASS + 0.35 - t) / 0.4) * (0.1 + 0.028 * done);
    if (col > 0) R.quad(1, FXT.PILLAR, 0, top + 5, 0, 0, 1.3 + 0.1 * done, 6, [0.75, 0.42, 1.8], col), R.quad(1, FXT.GLOW, 0, top + 0.6, 0, 0, 3.4, 3.4, [0.75, 0.42, 1.8], col * 0.5), R.light(0, top + 2, 0, [0.75, 0.45, 1.8], 16 * col, 11);
    if (hit(0.02)) Sound.rite('open'), ring(0, 0, SOUL, HOLE_R, WELL_R + 5, 0.9, 1, 0.08);
    if (hit(0.3)) Sound.rite('rise'), (shake = Math.max(shake, 0.4));
    if (t > 0.25 && t < 1.3 || t > RITE.SINK[0] && t < RITE.SINK[1]) { // 우물 가장자리에서 먼지가 인다
      shake = Math.max(shake, 0.3);
      if (Math.random() < d * 60) { const a = rand(TAU), r = WELL_R - 0.3; put({ m: 0, t: FXT.SMOKE, x: Math.sin(a) * r, y: 0.12, z: Math.cos(a) * r, c: [0.3, 0.24, 0.5], a: 0.55, s0: 0.5, s1: 1.8, life: 1.1, rot: rand(TAU), vx: Math.sin(a) * 1.5, vz: Math.cos(a) * 1.5, dr: 1 }), put({ t: FXT.GLOW, x: Math.sin(a) * r, y: 0.1, z: Math.cos(a) * r, c: [1.4, 0.95, 0.4], s0: rand(0.06, 0.14), life: 1, vy: rand(1, 3) }); }
    }
    if (hit(RITE.GLASS)) { // 모래시계가 내리꽂힌다
      const c = [1.7, 1.05, 0.4], Y = top + 0.1 * K1;
      Sound.rite('glass'), (shake = 1), (flash = 0.16), (flashC = [5, 3.4, 1.8]);
      for (let i = 0; i < 4; i++) later(i * 0.09, () => (put({ m: 0, t: FXT.SHOCK, x: 0, y: Y, z: 0, c: i % 2 ? [0.8, 0.45, 1.9] : c, s0: 1.4, s1: 6 + i * 4.5, life: 0.9, a: 0.5 - i * 0.07, in: 0.02, out: 0.75, q2: 0.045, ease: 1 })));
      sparks(0, Y, 0, c, 90, 13, 0.11, 1.1);
      for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = 5.5, w = rand(3, 5.5); put({ m: 0, t: FXT.SMOKE, x: Math.sin(a) * r, y: 0.3, z: Math.cos(a) * r, c: [0.26, 0.2, 0.46], a: 0.38, s0: 0.6, s1: 2.2, life: rand(0.8, 1.3), rot: rand(TAU), vx: Math.sin(a) * w, vz: Math.cos(a) * w, dr: 2 }); }
      put({ t: FXT.PILLAR, x: 0, y: Y + 5, z: 0, c, s0: 1.7, sy: 6, life: 0.55, a: 0.4 });
      RITE.SEQ.forEach((h) => { const s = seat(h); beam(FXT.LASER, [0, Y + 0.6, 0], [s[0], Y + 0.4, s[2]], tint(h), 0.12, 0.6), glow(s[0], Y + 0.3, s[2], tint(h), 2.4, 0.45, 0.6); });
    }
    if (hit(RITE.SINK[0])) Sound.rite('sink');
    if (hit(RITE.COUNTDOWN)) Sound.count();
    if (hit(RITE.SHUT[1])) Sound.rite('shut'), (shake = Math.max(shake, 0.45)), ring(0, 0, SOUL, HOLE_R, 15, 1, 0.4, 0.03), ring(0, 0, [0.8, 0.5, 1.9], WELL_R, WELL_R + 3, 0.5, 0.35, 0.05);
    // 카메라: 홈의 자리에서 낮게 다가가고, 가라앉는 원판을 내려다본 뒤 본진으로 날아간다
    const H = hallPose(), keys = [[0, H], [1.4, { x: 0, z: -1.9, d: 27.5 * wide, p: 0.62 }], [3.95, { x: 0, z: -1.2, d: 24 * wide, p: 0.58 }], [4.6, { x: 0, z: -1.3, d: 24.5 * wide, p: 0.6 }], [5.4, { x: 0, z: -0.5, d: 27 * wide, p: 0.78 }], [6.5, { x: 0, z: 0, d: 25 * wide, p: 0.94 }], [7, { x: 0, z: 0, d: 25 * wide, p: 0.95 }], [9.6, base]];
    let i = keys.findIndex(([at]) => at > t);
    if (i < 0) return base;
    if (i < 1) return H;
    const [t0, A] = keys[i - 1], [t1, B] = keys[i], u = clamp((t - t0) / (t1 - t0)), e = u * u * (3 - 2 * u), P = {};
    for (const k of ['x', 'z', 'd', 'p']) P[k] = mix(A[k], B[k], e);
    if (B === base) P.d += Math.sin(e * Math.PI) * 9;
    return P;
  }
  RITE.COUNTDOWN = RULE.COUNT - 3;

  // ------------------------------------------------ 배경
  const AMBER = [1.5, 0.72, 0.2], ORB_TINT = [[1.2, 0.7, 0.3], [0.4, 0.7, 1.5], [0.9, 0.4, 1.4], [0.4, 1.2, 0.8], [1.3, 0.5, 0.7]], idols = [];
  /** 기둥, 석상, 화로, 수정, 차원문, 달풀 */
  function scenery(v, d) {
    const violet = [mix(0.55, 0.3, nightK), mix(0.2, 0.1, nightK), 1.4], dim = 1 - 0.45 * nightK;
    for (const [i, f] of FLAMES.entries()) {
      const s = f.s, k = 0.9 + 0.12 * Math.sin(time * 11 + i * 4) + 0.08 * Math.sin(time * 17 + i), c = f.p < 0 ? violet : f.p !== me ? [1.5, 0.35, 0.16] : [0.25, 0.5, 1.6];
      R.light(f.x * 0.97, f.y + 0.8, f.z * 0.97, c, f.k * k * dim, f.r);
      if (!near(f.x, f.z, 1.2)) continue;
      R.quad(1, FXT.FLAME, f.x, f.y + s * 0.75, f.z, 0, s * 0.6, s, c, 1, 0, i * 0.37);
      R.quad(1, FXT.FLAME, f.x + 0.12, f.y + s * 0.5, f.z + 0.1, 0, s * 0.42, s * 0.66, c, 0.8, 0, i * 0.37 + 0.5);
      R.quad(1, FXT.GLOW, f.x, f.y + 0.5, f.z, 0, s * 2.1, s * 2.1, c, 0.14 * k);
      if (Math.random() < d * 5) put({ t: FXT.GLOW, x: f.x + rand(-0.3, 0.3), y: f.y + 0.6, z: f.z + rand(-0.3, 0.3), c, s0: rand(0.04, 0.09), life: rand(0.8, 1.8), vy: rand(0.8, 1.8), vx: rand(-0.3, 0.3), a: 1 });
    }
    if (near(0, GATE_AT[2] + 6, 1.5)) {
      R.quad(1, FXT.GLOW, GATE_AT[0], GATE_AT[1], GATE_AT[2] + 0.6, 0, 6.4, 6.4, [0.4, 0.2, 1.1], 0.5);
      R.light(0, 3.4, GATE_AT[2] + 3.1, [0.45, 0.25, 1.2], 9, 11);
      stones ??= [0, 1].map((i) => { const o = Motion.make(i ? 1 : 0); for (let n = 0; n < 40; n++) Motion.step(o, { dt: 1 / 60, time: n / 60, yaw: i ? -0.25 : 0.25, x: 0, y: 0, z: 0, vx: 0, vz: 0, s: 2.5, show: 1 }); return o; });
      for (const i of [0, 1]) { // 북쪽 단의 두 석상
        const [x, y, z] = STATUES[i];
        R.hero(i ? 1 : 0, { x, y, z, s: 2.5, c: TEAM_COL[i], seed: 0.3 + i * 0.2, hot: -1 }, stones[i].out);
      }
    }
    for (const p of [0, 1]) if (near((p ? 1 : -1) * SPRING_X, 0, 1.6)) { const x = (p ? 1 : -1) * (SPRING_X + HALL_R - 0.25), b = 0.85 + 0.15 * Math.sin(time * 1.6 + p); R.quad(1, FXT.GLOW, x, 2.05, 0, 0, 2.4, 2.4, TEAM_HOT[p], 0.5 * b), R.light(x * 0.985, 2.2, 0, TEAM_HOT[p], 3.4 * b, 7.5); } // 집의 생명 수정
    for (const [i, l] of LAMPS.entries()) if (near(l[0], l[2])) R.quad(1, FXT.GLOW, l[0], l[1], l[2], 0, 0.8 * l[3], 0.8 * l[3], l[4] ? AMBER : violet, (0.34 + 0.08 * Math.sin(time * 2 + i)) * l[3] ** 0.5 * dim);
    // 구슬 상점: 진열대의 구슬 스무 가지, 저마다 조금씩 떠서 돈다. 주인은 SHADOWS 의 말이다
    for (const [i, [x, y, z, r, n]] of SHOP.orbs.entries()) if (near(x, z, 1.7)) R.quad(1, FXT.ORB, x, y + (r < 0.5 ? 0.035 * Math.sin(time * 1.5 + i * 1.3) : 0), z, 0, r, r, ORB_TINT[n % 5], 0.88, 0, n, 0.05);
    for (const [x, y, z, p] of SHOP.keeper) if (near(x, z, 1.7)) {
      const s = Math.sin(time * 0.9 + p);
      R.inst('piece', { x, y: y + 0.02 + 0.015 * s, z, s: 1.05, yaw: (p ? 1 : -1) * 0.35 + 0.18 * s, c: [0.62, 0.3, 1.5], seed: 0.3, kind: 0 }), R.quad(0, FXT.BLOB, x, y + 0.03, z, 0, 0.8, 0.8, [0, 0, 0], 0.7);
      R.light(x, 2.6, z + 1.2, AMBER, 5, 8.5);
    }
    // 본대: 영웅의 석상
    for (const h of HEROES_AT) if (near(h.x, h.z, 2.1)) {
      const o = (idols[h.k] ??= (() => { const m = Motion.make(h.k); for (let n = 0; n < 40; n++) Motion.step(m, { dt: 1 / 60, time: n / 60, yaw: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, s: 1.7, show: 1 }); return m; })());
      R.hero(h.k, { x: h.x, y: h.y, z: h.z, s: 1.7, c: TEAM_COL[h.p], seed: 0.2 + h.k * 0.13, hot: -1 }, o.out);
    }
    // 대륙 사이를 떠도는 등불
    for (const [i, [x, y, z, s]] of FLOATS.entries()) if (near(x, z, 1.25)) {
      const X = x + 0.7 * Math.sin(time * 0.11 + i * 2), Y = y + 0.4 * Math.sin(time * 0.4 + i * 1.7), Z = z + 0.5 * Math.cos(time * 0.13 + i);
      R.inst('lamp', { x: X, y: Y, z: Z, s, yaw: time * 0.2 + i, roll: 0.08 * Math.sin(time * 0.7 + i), kind: 5, seed: 0.5 }), R.quad(1, FXT.GLOW, X, Y, Z, 0, 1.1 * s, 1.1 * s, AMBER, 0.3 * dim);
    }
    // 달풀: 내 유닛이 들어가면 옆으로 눕고 비쳐 보인다
    const own = v.u.filter((q) => q.p === me && q.alive && !q.hid).map((q) => units[q.id]);
    for (const r of REEDS) {
      if (!near(r.x, r.z, 1.1)) continue;
      let push = 0, a = 0;
      for (const u of own) { const m = Math.hypot(r.x - u.x, r.z - u.z); if (m < 1.25 && 1 - m / 1.25 > push) (push = 1 - m / 1.25), (a = Math.atan2(r.x - u.x, r.z - u.z)); }
      r.push = damp(r.push || 0, push, 9, d);
      if (push) r.a = a;
      R.inst('reed', { x: r.x, z: r.z, s: r.s, yaw: r.push > 0.02 ? r.a : r.yaw, pitch: r.push * 0.75, sq: 1 - r.push * 0.45, seed: r.seed, ghost: clamp(r.push * 1.1, 0, 0.5), c: [0.3, 0.3, 1], kind: 5 });
    }
    for (const o of OBSTACLES) {
      if (o.kind === 'altar' || !near(o.x, o.z, 1.2)) continue;
      if (o.kind === 'crystal') R.inst('crystal', { x: o.x, z: o.z, s: 1.75, yaw: o.x, c: [0.4, 0.2, 1], seed: 0.4 + Math.abs(o.x) * 0.02, kind: 3 }), R.quad(1, FXT.GLOW, o.x, 1.1, o.z, 0, 1.5, 1.5, [0.45, 0.25, 1.2], 0.35);
      else if (o.kind === 'orrery') { // 큰 구슬과 그 둘레를 도는 금고리
        const p = o.x < 0 ? 0 : 1, y = ORB_Y;
        R.inst('orrery', { x: o.x, z: o.z, s: 1, c: TEAM_COL[p], seed: 0.4, kind: 2 });
        for (const [s, w, a] of [[0.7, 0.6, 0.5], [0.86, -0.4, -0.7]]) R.inst('halo', { x: o.x, y, z: o.z, s, yaw: time * w, pitch: a, roll: a * 0.6, c: TEAM_COL[p], seed: 0.4, kind: 4 });
        R.quad(1, FXT.GLOW, o.x, y, o.z, 0, 1.5, 1.5, TEAM_COL[p], 0.4 + 0.08 * Math.sin(time * 1.4 + o.z));
      } else R.inst('column', { x: o.x, z: o.z, s: 1, c: [0.5, 0.35, 1], seed: 0.2 + Math.abs(o.x) * 0.05, kind: 2 }), R.quad(1, FXT.GLOW, o.x, 2.0, o.z, 0, 1.1, 1.1, [0.5, 0.3, 1.3], (0.8 + 0.2 * Math.sin(time * 2 + o.x)) * 0.55);
      R.quad(0, FXT.BLOB, o.x, 0.02, o.z, 0, o.r * 1.9, o.r * 1.9, [0, 0, 0], 0.75);
    }
    if (Math.random() < d * 14) put({ t: FXT.GLOW, x: cam.x + rand(-14, 14), y: rand(-2, 2), z: cam.z + rand(-9, 9), c: [0.5, 0.35, 1.2], s0: rand(0.03, 0.07), life: rand(2.5, 5), vy: rand(0.1, 0.35), vx: rand(-0.2, 0.2), a: 0.9, in: 0.3 });
  }

  // ------------------------------------------------ 겨누는 곳과 다음 유닛
  function guide(v, more, mine) {
    if (v.ph !== 'fight') return;
    const u = mine >= 0 ? units[mine] : null, a = more.aim, q = u && v.u[mine], C = [0.45, 0.85, 1.7];
    if (u && a && q.alive && !u.gone) {
      const Q = SKILLS[KINDS[u.k].id][a.k], y = Math.atan2(a.x - u.x, a.z - u.z), l = Math.hypot(a.x - u.x, a.z - u.z), R0 = (Q.range || 0) * (Q.type === 'line' ? Math.min(1, wallAt(u.x, u.z, u.x + Math.sin(y) * Q.range, u.z + Math.cos(y) * Q.range)) : 1);
      if (Q.type === 'line' || Q.type === 'dir') R.quad(0, FXT.GROUND, u.x + Math.sin(y) * (R0 / 2 + 0.3), 0.05, u.z + Math.cos(y) * (R0 / 2 + 0.3), y, Math.max(Q.width || 0.5, 0.45), R0 / 2, C, 1);
      else {
        R.quad(0, FXT.RANGE, u.x, 0.05, u.z, 0, R0, R0, C, 1);
        if (Q.type === 'spot') { const k = Math.min(1, R0 / (l || 1)), r = Q.radius || 0.8; R.quad(0, FXT.RANGE, u.x + (a.x - u.x) * k, 0.06, u.z + (a.z - u.z) * k, 0, r, r, C, 1.3), R.quad(0, FXT.RANGE, u.x + (a.x - u.x) * k, 0.06, u.z + (a.z - u.z) * k, 0, r, r, C, 1, 0, 0, 3.2); }
      }
    }
    // 오른쪽 단추를 누르는 동안: 내 공격이 닿는 범위, 보이는 적 타워의 사거리
    reachK = damp(reachK, more.range && u && !u.gone && q.alive ? 1 : 0, 16, 1 / 60);
    if (reachK > 0.02 && u) {
      const r = attackRange(q) + 0.2;
      R.quad(0, FXT.RANGE, u.x, 0.055, u.z, 0, r * (0.85 + 0.15 * reachK), r * (0.85 + 0.15 * reachK), C, reachK);
      if (more.range) { // 공격이 나갈 쪽: 던지는 유닛은 곧은 길, 칼을 쓰는 유닛은 앞쪽
        const K2 = KINDS[u.k], y = more.way || 0;
        const l = r * Math.min(1, wallAt(u.x, u.z, u.x + Math.sin(y) * r, u.z + Math.cos(y) * r));
        if (K2.range || r > 3.6) R.quad(0, FXT.GROUND, u.x + Math.sin(y) * (l / 2 + 0.2), 0.058, u.z + Math.cos(y) * (l / 2 + 0.2), y, Math.max(0.42, K2.wide || 0.55), l / 2, C, 0.9 * reachK);
        else R.quad(0, FXT.RANGE, u.x, 0.058, u.z, y, r, r, C, reachK, 0, 0, RULE.ARC);
      }
    }
  }

  function effects(d) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i];
      if ((e.age += d) >= e.life) { fx.splice(i, 1); continue; }
      const t = e.age / e.life, w = e.ease ? 1 - (1 - t) ** 3 : t, sz = e.s1 === null ? e.s0 : mix(e.s0, e.s1, w);
      const k = Math.min(1, e.in ? t / e.in : 1) * (1 - smooth(e.out, 1, t)) * e.a, fr = Math.exp(-e.dr * d);
      (e.vx *= fr), (e.vz *= fr), (e.vy = e.vy * fr - e.g * d);
      (e.x += e.vx * d), (e.y += e.vy * d), (e.z += e.vz * d);
      if (e.g && e.y < 0.04 && e.y > -0.4) (e.y = 0.04), (e.vy *= -0.35);
      if (e.follow !== undefined) (e.x = units[e.follow].x), (e.z = units[e.follow].z);
      if (e.stick !== undefined) (e.x = units[e.stick].x), (e.z = units[e.stick].z);
      const rot = e.rot + e.spin * e.age, q0 = e.tq !== undefined ? 0 : e.t === FXT.RUNE ? e.age * (e.spin || 1) : t;
      if (e.m === 2) {
        const T = e.trail;
        if (T) R.quad(2, e.t, e.x - e.vx * T, e.y - e.vy * T, e.z - e.vz * T, 0, sz, sz, e.c, k, 0, 0, 0, 0, e.x, e.y, e.z);
        else R.quad(2, e.t, e.x, e.y, e.z, 0, sz, sz, e.c, k, t, e.q1, 0, 0, e.ex, e.ey, e.ez);
      } else R.quad(e.m, e.t, e.x, e.y, e.z, e.t === FXT.RUNE && e.m === 0 ? 0 : rot, sz, e.sy || sz, e.c, k, q0, e.tq !== undefined ? e.tq : e.q1, e.q2, e.q3);
      if ((e.t === FXT.GLOW || e.t === FXT.LASER || e.t === FXT.PILLAR) && sz > 0.6) R.light(e.x, clamp(e.y, 0.4, 2.4), e.z, e.c, 2.4 * k, 4.5);
    }
  }

  // ------------------------------------------------ 유닛 위의 글자 (2D)
  function overlay(v, more, dt) {
    const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 2);
    if (over.width !== Math.round(w * r) || over.height !== Math.round(h * r)) Object.assign(over, { width: Math.round(w * r), height: Math.round(h * r) });
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, h);
    if (more.bare || cine) return;
    const z = clamp(h / 900, 0.72, 1.35), text = (t, x, y, size, color, weight = 700, align = 'center') => {
      g.font = `${weight} ${Math.round(size * z)}px Cinzel, 'Nanum Myeongjo', serif`;
      (g.textAlign = align), (g.textBaseline = 'middle'), (g.lineJoin = 'round');
      (g.lineWidth = 4 * z), (g.strokeStyle = 'rgba(8,4,20,.88)');
      g.strokeText(t, x, y), (g.fillStyle = color), g.fillText(t, x, y);
    };
    /** 깎은 체력 틀 (assets/ui/vials.webp). x, y 는 홈의 가운데, W 는 홈의 길이, H 는 홈의 굵기, row 는 채움의 색 */
    const strip = (row, x, y, W, H, a, b) => { // 채움의 a ~ b 만 보이게, 양 끝의 보석은 늘리지 않고 그린다
      const q = H / 36, e = 40, L = x - W / 2 - e * q, y0 = y - 47 * q, h1 = 96 * q, cut = b - a < 1;
      if (cut) g.save(), g.beginPath(), g.rect(a > 0 ? x - W / 2 + W * a : L - 9, y0, W * (b - a) + (a > 0 ? 0 : e * q + 9), h1), g.clip();
      g.drawImage(vials, 0, row * 96, e + 16, 96, L, y0, (e + 16) * q, h1), g.drawImage(vials, 528 - e - 16, row * 96, e + 16, 96, x + W / 2 - 16 * q, y0, (e + 16) * q, h1);
      g.drawImage(vials, e + 16, row * 96, 416, 96, L + (e + 16) * q - 0.5, y0, W - 32 * q + 1, h1);
      if (cut) g.restore();
    };
    const bar = (x, y, W, H, k, lag, row, sh = 0) => {
      (k = clamp(k)), (lag = clamp(lag));
      if (!vials.naturalWidth) return (g.fillStyle = 'rgba(8,4,18,.85)'), g.fillRect(x - W / 2 - 2, y - H / 2 - 2, W + 4, H + 4), (g.fillStyle = HEX[row]), g.fillRect(x - W / 2, y - H / 2, W * k, H);
      strip(0, x, y, W, H, 0, 1), strip(row, x, y, W, H, 0, k);
      if (sh > 0) strip(5, x, y, W, H, k, Math.min(1, k + sh));
      if (lag > k + sh) (g.fillStyle = 'rgba(255,243,206,.92)'), g.fillRect(x - W / 2 + W * (k + sh), y - H * 0.36, W * (lag - k - sh), H * 0.72);
    };
    const mark = (i, x, y, s, a = 1, k = 1) => { if (!studs.naturalWidth || k <= 0) return; (g.globalAlpha = a), g.drawImage(studs, (i % 3) * 144, Math.floor(i / 3) * 96, 144 * k, 96, x - 18 * s, y - 11.6 * s, 36 * s * k, 24 * s), (g.globalAlpha = 1); };
    /** 탄창: 체력바와 같은 너비의 바를 탄 수만큼 칸으로 나눈다. 다 찬 칸은 밝은 주황, 차오르는 칸은 왼쪽부터 어둡게. x 는 가운데, y 는 위쪽 끝 */
    const rack = (id, x, y, W, H, am, dry) => {
      const n = RULE.AMMO, line = Math.max(1, Math.round(1.2 * z)), gap = Math.max(1, Math.round(1.2 * z)), w = Math.round((W - gap * (n - 1)) / n), all = w * n + gap * (n - 1), L = Math.round(x - all / 2), T = Math.round(y), h = Math.round(H), pad = gap + line;
      if (clip.id !== id) (clip.id = id), (clip.am = am), clip.pop.fill(0);
      for (let i = Math.floor(clip.am); i < Math.floor(am); i++) clip.pop[i] = 1;
      clip.am = am;
      const plate = (e, c) => { const a = L - e, b = L + all + e, t = T - e, u = T + h + e, m = (t + u) / 2, k = e * 0.9; g.beginPath(), g.moveTo(a, t), g.lineTo(b, t), g.lineTo(b + k, m), g.lineTo(b, u), g.lineTo(a, u), g.lineTo(a - k, m), g.closePath(), (g.fillStyle = c), g.fill(); };
      plate(pad + line, 'rgba(8,4,18,.9)'), plate(pad, dry ? '#ff5a4a' : '#c79a4e'), plate(pad - line, '#150b22');
      const full = g.createLinearGradient(0, T, 0, T + h);
      full.addColorStop(0, '#ffd08a'), full.addColorStop(0.3, '#ff9d2f'), full.addColorStop(1, '#e06a10');
      for (let i = 0; i < n; i++) {
        const X = L + i * (w + gap), f = clamp(am - i), p = (clip.pop[i] = Math.max(0, (clip.pop[i] || 0) - dt * 4));
        (g.fillStyle = dry ? '#5a1c22' : '#35244a'), g.fillRect(X, T, w, h);
        if (f > 0) (g.fillStyle = f >= 1 ? full : '#a35f2a'), g.fillRect(X, T, f >= 1 ? w : Math.max(1, Math.round(w * f)), h);
        if (p > 0) (g.fillStyle = `rgba(255,250,232,${(p * 0.9).toFixed(2)})`), g.fillRect(X, T, w, h);
      }
    };
    const TC = me ? [3, 2, 4] : [2, 3, 4], GOLD = 1, prep = v.ph === 'prep', live = v.ph === 'fight' || v.ph === 'count';
    const mine = v.me.fly <= 0 ? me * RULE.TEAM + v.me.sel : -1;
    // 타워
    if (live) for (const t of towers) {
      if (t.dead || !near(t.x, t.z, 1.1) || !lit(t.x, t.z)) continue;
      const p = R.screen(t.x, t.core ? 8.1 : 4.75, t.z), W = (t.core ? 168 : 96) * z;
      bar(p.x, p.y, W, (t.core ? 11 : 8.5) * z, t.hp / t.max, t.lag / t.max, TC[t.p]);
      if (t.shield > 0) bar(p.x, p.y - 15 * z, W * 0.7, 5 * z, t.shield / RULE.WARD, 0, 5);
      if (!t.open && t.p !== me) text(t.core && towers.some((q) => q.p === t.p && q.lane >= 0 && q.dead) ? '쌍둥이 타워를 먼저 부수세요' : '바깥 타워를 먼저 부수세요', p.x, p.y - (t.shield > 0 ? 31 : 20) * z, 13, '#f3e2bd');
    }
    // 미니언
    if (live) for (const m of mobs.values()) {
      if (m.hp >= 100 || m.type === 3 || !near(m.x, m.z) || !lit(m.x, m.z)) continue;
      const p = R.screen(m.x, m.type === 2 ? 1.75 : 1.2, m.z);
      bar(p.x, p.y, (m.type === 2 ? 40 : 26) * z, 4 * z, m.hp / 100, m.lag / 100, m.rich ? GOLD : TC[m.p]);
    }
    if (live) riftSign(v, z, text);
    // 균열의 몬스터
    if (live) for (const b of wild.values()) {
      if (b.born < 1 || !near(b.x, b.z, 1.1) || !lit(b.x, b.z)) continue;
      const p = R.screen(b.x, b.y + (BEAST_DATA[BEASTS[b.kind].id].top + 0.25) * b.s, b.z), W = 190 * z;
      if (p.y < 138 * z) p.y = 138 * z; // 위쪽 시계에 가리지 않게
      bar(p.x, p.y, W, 13 * z, b.hp / b.max, b.lag / b.max, TC[2]);
      text(BEASTS[b.kind].name, p.x, p.y - 21 * z, 15, '#e9d2ff'), text(String(Math.ceil(b.hp)), p.x, p.y + z, 11, '#fff3ff');
    }
    // 유닛: 왼쪽 메달에 레벨
    for (const q of v.u) {
      if (!q.alive || q.hid) continue;
      const u = units[q.id], own = q.p === me, k = sizeOf(u) / K0;
      if (!near(u.x, u.z, 1.1) || !lit(u.x, u.z)) continue;
      const p = R.screen(u.x, (u.y || 0) + 2.25 * k + 0.2, u.z), x = p.x, on = q.id === mine;
      if (v.ph === 'home') {
        const p = R.screen(u.x, 0, u.z), on = q.slot === v.me.sel;
        (g.globalAlpha = clamp(1 - more.dive * 3)), text(KINDS[q.slot].name, p.x, p.y + 30 * z, on ? 21 : 18, on ? '#ffe08a' : '#d6cbf0', 700), (g.globalAlpha = 1);
        continue;
      }
      if (prep) { if (own) text(KINDS[q.slot].name, x, p.y, q.slot === v.me.sel ? 19 : 15, q.slot === v.me.sel ? '#ffe08a' : '#cfc4e6'); continue; }
      // 머리 꼭대기에서 조금 띄우고, 그 위로 탄창, 체력, 이름의 차례로 쌓는다
      const W = (on ? 66 : 54) * z, H = (on ? 6.5 : 5.5) * z, full = Math.max(q.max, q.hp + (q.sh || 0)), y = R.screen(u.x, (u.y || 0) + 2 * k, u.z).y - (on ? 23 : 13) * z;
      bar(x, y, W, H, q.hp / full, Math.max(u.hpLag, q.hp) / full, on ? GOLD : TC[q.p], (q.sh || 0) / full);
      if (on) rack(q.id, x, y + H / 2 + 5 * z, W, 3.6 * z, q.am, more.fire && q.am < 1); // 빈 채로 누르면 테두리가 붉게
      g.fillStyle = 'rgba(20,8,34,.5)'; // 2000마다 새긴 눈금
      for (let n = 2000; n < full; n += 2000) g.fillRect(x - W / 2 + (W * n) / full - 0.5, y - H * 0.4, 1, H * 0.8);
      const B = (on ? 0.8 : 0.7) * z, bx = x - W / 2 - 7 * z;
      mark(on ? 1 : own ? 0 : 2, bx, y, B), text(String(q.lv), bx, y + 0.5 * z, 11, '#fff3d2');
      if (v.bn) v.bn[q.p].reduce((n, t, i) => { if (t <= 0) return n; const cx = x + W / 2 + (13 + n * 9) * z, s = 4 * z; g.beginPath(), g.moveTo(cx, y - s), g.lineTo(cx + s, y), g.lineTo(cx, y + s), g.lineTo(cx - s, y), g.closePath(), (g.fillStyle = BOON_HEX[i]), g.fill(), (g.strokeStyle = 'rgba(8,4,18,.9)'), (g.lineWidth = 1.5), g.stroke(); return n + 1; }, 0);
      if (q.stun) text(q.fz ? '빙결' : '기절', x, y - 13 * z, 12, '#ffe08a');
      else if (q.root) text('속박', x, y - 13 * z, 12, '#c3b0ff');
      else if (q.sil > 0) text('봉인', x, y - 13 * z, 12, '#d9a8ff');
      else if (on || (own && gazed)) text(KINDS[q.slot].name, x, y - 13 * z, 12, on ? '#ffe9b8' : '#cfdcff');
    }
    // 모래시계의 남은 시간
    if (v.ph === 'fight' && near(0, 0) && lit(0, 0) && v.fate.spin <= 0) {
      const p = R.screen(0, GLASS_Y + 1.25 * GLASS_S * GLASS_Q + 0.75, 0), n = Math.ceil(v.fate.in);
      if (n > 0) text(String(n), p.x, p.y, n <= 5 ? 26 : 19, n <= 5 ? '#ffb347' : '#ffe2a0', 700);
    }
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = nums[i];
      if ((n.age += dt) >= n.life) { nums.splice(i, 1); continue; }
      if (!lit(n.x, n.z)) continue;
      const t = n.age / n.life, p = R.screen(n.x, n.y + n.up * (1 - (1 - t) ** 2), n.z), s = t < 0.12 ? 0.6 + (t / 0.12) * 0.7 : 1.3 - Math.min(0.3, (t - 0.12) * 1.6);
      g.globalAlpha = 1 - smooth(0.65, 1, t);
      text(n.text, p.x + n.side * (30 + n.size * 0.6 + 8 * t) * z, p.y, n.size * s, n.color, 900);
      g.globalAlpha = 1;
    }
  }
  /** 화면 밖의 자리를 가장자리에서 화살촉으로 가리키고, 글을 적을 자리를 돌려준다. out 은 가운데에서 화살촉까지 */
  function edge(X, Z, z, out, fill, dark) {
    const w = innerWidth, h = innerHeight, p = R.screen(X, 1, Z), cx = w / 2, cy = h / 2 - 4 * z, a = Math.atan2(p.y - cy, p.x - cx), mx = w / 2 - 262 * z, my = h / 2 - 158 * z, k = Math.min(mx / Math.max(1e-3, Math.abs(Math.cos(a))), my / Math.max(1e-3, Math.abs(Math.sin(a)))), x = cx + Math.cos(a) * k, y = cy + Math.sin(a) * k;
    g.save(), g.translate(x, y), g.rotate(a);
    g.beginPath(), g.moveTo((out + 18) * z, 0), g.lineTo(out * z, -13 * z), g.lineTo((out + 5) * z, 0), g.lineTo(out * z, 13 * z), g.closePath();
    (g.fillStyle = fill), (g.strokeStyle = dark), (g.lineWidth = 2), g.fill(), g.stroke(), g.restore();
    return [x, y];
  }
  /** 균열의 표시: 화면 안이면 그 자리 위에, 밖이면 가장자리에서 가리킨다. 둘레의 고리는 남은 시간 */
  function riftSign(v, z, text) {
    const [st, X, Z, left, kind] = v.rf || [0];
    if (!st) return;
    const w = innerWidth, h = innerHeight, q = R.screen(X, 1, Z), inside = q.x > 60 * z && q.x < w - 60 * z && q.y > 150 * z && q.y < h - 120 * z;
    if (inside && st === 2) return; // 문과 몬스터가 보인다
    const beat = 0.5 + 0.5 * Math.sin(time * (st === 1 ? 7 : 3)), p = inside ? R.screen(X, 3.6, Z) : null, [x, y] = p ? [p.x, Math.max(p.y, 160 * z)] : edge(X, Z, z, 33, '#d3a2ff', '#1a0730'), r = 25 * z, f = clamp(left / (st === 1 ? RIFT.WARN : RIFT.STAY));
    g.beginPath(), g.arc(x, y, r + (3 + 5 * beat) * z, 0, TAU), (g.fillStyle = `rgba(160,70,255,${0.18 + 0.2 * beat})`), g.fill();
    g.beginPath(), g.arc(x, y, r, 0, TAU), (g.fillStyle = 'rgba(24,8,48,.92)'), g.fill(), (g.lineWidth = 4 * z), (g.strokeStyle = '#3c1c66'), g.stroke();
    g.beginPath(), g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * f), (g.strokeStyle = '#d9a8ff'), g.stroke();
    g.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16, d = r * (i % 2 ? 0.26 : i % 4 ? 0.5 : 0.8); g.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d); }
    g.closePath(), (g.fillStyle = st === 1 ? `rgba(150,70,240,${0.55 + 0.3 * beat})` : '#b566ff'), g.fill();
    if (st === 1) text(String(Math.max(1, Math.ceil(left))), x, y + z, 23, '#fff6ff', 900);
    text(st === 1 ? '공허의 균열' : BEASTS[kind].name, x, y + r + 15 * z, 15, '#efd8ff', 800);
  }

  return {
    init(canvas, onStage = () => {}) { (over = canvas), (g = over.getContext('2d')), (stage = onStage), (lift0 = R.cam.lift || 0); },
    reset, hear, frame, home, moveTo, pickAt, way, say, inView, dark: () => nightK, units: () => units, towers: () => towers, cam: () => cam, mobs: () => mobs, wild: () => wild, fate: () => fate,
  };
})();
