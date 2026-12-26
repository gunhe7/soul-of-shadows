// 공허의 균열: 두 진영에서 똑같이 먼 자리(x = 0)에 가끔 균열이 열리고, 네 몬스터 가운데 한 마리만 나온다.
// 쓰러뜨린 쪽은 경험치와 금화, 그리고 편 전체가 한동안 누리는 강화를 얻는다. 규칙만 있다 (그리는 일은 view.js).
//
// 흐름: 0 잠잠하다 -> 1 조짐(별 모양 금과 가는 빛줄기) -> 2 문이 열리고 몬스터가 나온다 -> 쓰러뜨리거나, 아무도 싸우지 않으면 닫힌다
'use strict';
const RIFT = { FIRST: 150, EVERY: 140, WARN: 12, STAY: 80, LEASH: 9, GROW: 0.085, FURY: 0.05, BOON: 90, XP: [120, 13], GOLD: [420, 16], HIT: 11 }; // HIT: 아래에 적힌 피해에 곱하는 값
/** 편 전체가 얻는 강화. k 는 세기 */
const BOONS = [
  { id: 'def', name: '방어 강화', k: 0.2, text: '받는 피해가 20% 줄어듭니다' },
  { id: 'atk', name: '공격 강화', k: 0.2, text: '주는 피해가 20% 늘어납니다' },
  { id: 'heal', name: '체력 회복', k: 0.01, text: '싸우는 중에도 1초마다 최대 체력의 1%를 되찾습니다' },
  { id: 'move', name: '이동 속도 증가', k: 0.18, text: '이동이 18% 빨라집니다' },
];
/** 네 몬스터. boon 은 쓰러뜨리면 얻는 강화, near 는 상대와 두려는 거리 */
const BEASTS = [
  { id: 'golem', name: '균열 골렘', hp: 46000, r: 1.6, speed: 1.55, sight: 7.5, near: 2.4, boon: 0, text: '체력이 높고 한 방이 무겁습니다. 땅을 내려치면 둘레가 흔들립니다' },
  { id: 'wyvern', name: '공허 와이번', hp: 35000, r: 1.35, speed: 2.1, sight: 8.5, near: 4.2, boon: 1, text: '부채꼴로 공허의 숨을 내뿜고 날갯짓으로 밀쳐냅니다' },
  { id: 'shaman', name: '균열의 주술사', hp: 32000, r: 0.95, speed: 1.8, sight: 9, near: 5.6, boon: 2, text: '멀리서 공허의 탄을 쏘고 발밑에서 가시를 솟게 합니다' },
  { id: 'hound', name: '그림자 사냥개', hp: 29000, r: 1.05, speed: 3.5, sight: 9, near: 2, boon: 3, text: '멀리서 뛰어들어 잇달아 물어뜯습니다' },
];

Object.assign(Sim.prototype, {
  // ------------------------------------------------ 균열
  rifts(dt) {
    const f = this.rift;
    for (const s of this.side) s.boons.forEach((t, i) => t > 0 && (s.boons[i] = Math.max(0, t - dt)));
    if (!f.st) return void (this.age >= f.at - RIFT.WARN && this.omen());
    f.t -= dt;
    if (f.t > 0) return;
    if (f.st === 1) return this.breach();
    const b = this.ent(f.id);
    if (!b || b.calm > 6 || f.t < -45) this.seal(); // 싸우는 중이면 닫히지 않고 기다린다
  },
  /** 조짐: 두 진영이 모두 걸어서 갈 수 있는 자리를 고른다. 같은 자리가 잇달아 나오지 않는다 */
  omen() {
    const f = this.rift, all = [[0, -33], [0, 33], [0, -11.4], [0, 11.4]].map(([x, z], i) => [x, z + (this.rng() - 0.5) * (i < 2 ? 5 : 1.2), i]).filter((q) => q[2] !== f.spot);
    const open = all.filter(([x, z]) => [-40, 40].every((h) => this.g.linked({ x: h, z: 0 }, { x, z }))), list = open.length ? open : all, [x, z, i] = list[Math.floor(this.rng() * list.length)];
    if (!f.bag.length) f.bag = BEASTS.map((_, k) => [this.rng(), k]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); // 넷이 고루 나온다
    Object.assign(f, { st: 1, t: Math.max(0.1, f.at - this.age), x, z, spot: i, kind: f.bag.pop(), id: -1 });
    this.emit({ k: 'omen', x, z, t: r2(f.t) });
  },
  breach() {
    const f = this.rift, b = this.hatch(f.kind, f.x, f.z);
    (f.st = 2), (f.t = RIFT.STAY), (f.id = b.id);
    this.emit({ k: 'breach', i: f.kind, id: b.id, x: f.x, z: f.z });
  },
  /** 균열이 닫힌다. 남은 몬스터는 균열과 함께 사라진다 */
  seal(won = false) {
    const f = this.rift;
    for (const b of this.beasts) if (b.hp > 0) (b.hp = 0), (b.alive = false), this.emit({ k: 'bdie', id: b.id, i: b.kind, x: b.x, z: b.z, yaw: b.yaw, by: -1, gone: 1 });
    if (!won) this.emit({ k: 'seal', i: f.kind, x: f.x, z: f.z });
    (f.st = 0), (f.at = this.age + RIFT.EVERY), (f.id = -1);
  },
  hatch(kind, x, z) {
    const K = BEASTS[kind], m = this.age / 60, hp = Math.round(K.hp * (1 + RIFT.GROW * m));
    do this.bid = (this.bid + 1) % 70; while (this.beasts.some((q) => q.id === 30 + this.bid));
    const b = { id: 30 + this.bid, p: 2, beast: true, alive: true, kind, r: K.r, x, z, x0: this.rift.x, z0: this.rift.z, yaw: this.rng() * TAU, hp, max: hp, pow: 1 + RIFT.FURY * m, born: 0, calm: 0, cd: 0.6, cd2: 2, n: 0, act: null, hop: null, to: -1, think: 0, by: {}, lastBy: -1, vx: 0, vz: 0, mx: 0, mz: 0, stun: 0, root: 0, fz: 0, slow: 0, slowK: 0, frost: 0, frostT: 0, frostNo: 0 };
    this.beasts.push(b);
    return b;
  },

  // ------------------------------------------------ 몬스터의 걸음
  prowl(b, dt) {
    const K = BEASTS[b.kind];
    this.chill(b, dt), (b.vx = b.vz = b.root = b.fz = 0); // 밀리거나 묶이지 않는다
    (b.born += dt), (b.calm += dt), (b.cd -= dt), (b.cd2 -= dt);
    if (b.hop) {
      const h = b.hop, t = clamp((h.t += dt) / h.T);
      (b.x = mix(h.x0, h.x1, t)), (b.z = mix(h.z0, h.z1, t));
      if (t >= 1) (b.hop = null), h.f();
      return;
    }
    if (b.born < 1.5) return this.glide(b, dt, 0, 0); // 문에서 걸어 나오는 중
    if (b.act) {
      if ((b.act.t -= dt) <= 0) { const f = b.act.f; (b.act = null), f?.(); }
      return this.glide(b, dt, 0, 0);
    }
    if (b.stun > 0) return this.glide(b, dt, 0, 0);
    if ((b.think -= dt) <= 0) (b.think = 0.3), (b.to = this.scent(b, K));
    const e = this.ent(b.to), far = Math.hypot(b.x - b.x0, b.z - b.z0);
    let gx = b.x0, gz = b.z0, stop = 0.8;
    if (e && e.alive && e.hp > 0) {
      const d = dist(b, e) - e.r, a = Math.atan2(e.x - b.x, e.z - b.z);
      if (b.cd <= 0 && HUNT[K.id](this, b, e, d, a)) return this.glide(b, dt, 0, 0);
      b.yaw = dampAng(b.yaw, a, 9, dt);
      if (d < K.near + 0.15) return K.near > 3 && d < K.near * 0.55 && far < RIFT.LEASH * 0.7 ? this.glide(b, dt, -Math.sin(a) * K.speed * 0.8, -Math.cos(a) * K.speed * 0.8) : this.glide(b, dt, 0, 0);
      (gx = e.x), (gz = e.z), (stop = 0.2);
    } else if (b.calm > 4 && b.hp < b.max) b.hp = Math.min(b.max, b.hp + b.max * 0.05 * dt); // 아무도 없으면 돌아가 상처를 메운다
    const [mx, mz] = this.steer(b, gx, gz, stop, b.r);
    if ((mx || mz) && !(e && e.hp > 0)) b.yaw = dampAng(b.yaw, Math.atan2(mx, mz), 6, dt);
    this.glide(b, dt, mx * K.speed, mz * K.speed);
    const h = Math.hypot(b.x - b.x0, b.z - b.z0);
    if (h > RIFT.LEASH) (b.x = b.x0 + ((b.x - b.x0) / h) * RIFT.LEASH), (b.z = b.z0 + ((b.z - b.z0) / h) * RIFT.LEASH);
  },
  /** 노릴 유닛: 가까운 쪽, 방금 때린 쪽을 먼저. 균열에서 멀리 벗어난 유닛은 쫓지 않는다 */
  scent(b, K) {
    let best = -1, bs = 1e9;
    for (const u of this.units) {
      if (!u.alive || u.inv > 0 || u.hop || Math.hypot(u.x - b.x0, u.z - b.z0) > RIFT.LEASH + 1.5) continue;
      const d = dist(b, u), hot = this.age - (b.by[u.id] ?? -99) < 4;
      if (d > K.sight && !hot) continue;
      if (u.hid && !hot && d > 2.5) continue;
      const s = d - (hot ? 2.5 : 0) - (u.id === b.to ? 1 : 0);
      if (s < bs) (bs = s), (best = u.id);
    }
    return best;
  },
  /** 몸짓을 시작한다. t 초 뒤에 f, 그다음 공격까지 cd 초 */
  windup(b, name, t, cd, f, o = {}) {
    (b.act = { t: o.stay || t, f: o.stay ? null : f }), (b.cd = cd);
    if (o.stay) this.zones.push({ t, f: () => b.hp > 0 && f() });
    this.emit({ k: 'bact', id: b.id, a: name, t, x: b.x, z: b.z, yaw: b.yaw });
  },
  /** 몬스터가 때릴 수 있는 것들 */
  prey(test) { return [...this.units, ...this.minions].filter((e) => e.hp > 0 && e.alive !== false && !(e.unit && (e.hop || e.inv > 0)) && test(e)); },
  around(x, z, r) { return this.prey((e) => Math.hypot(e.x - x, e.z - z) < r + e.r * 0.6 && !this.walled({ x, z }, e)); },
  ahead2(b, yaw, r, arc) { return this.prey((e) => { const d = dist(b, e); return d < r + e.r * 0.6 && (d < b.r + 0.3 || Math.abs(angDiff(yaw, Math.atan2(e.x - b.x, e.z - b.z))) < arc) && !this.walled(b, e); }); },
  maul(b, list, d, o = {}) {
    for (const e of list) {
      if (!this.hurt(e, d * RIFT.HIT * b.pow * (e.unit ? 1 : 1.6), null, 'beast', { from: b, melee: o.melee, big: o.big }) || e.hp <= 0) continue;
      if (o.stun && e.unit) this.daze(e, o.stun);
      if (o.slow) this.slowed(e, o.slow, 1.2);
      if (o.push) { const q = dist(b, e) || 1; (e.vx += ((e.x - b.x) / q) * o.push), (e.vz += ((e.z - b.z) / q) * o.push); }
    }
  },
  /** 바닥에 부채꼴을 예고한다 */
  cone(b, yaw, r, arc, t) { this.hazards.push({ b, x: b.x, z: b.z, yaw, r, arc, t }), this.emit({ k: 'cone', x: b.x, z: b.z, yaw, r, arc, t }); },
  /** 바닥에 둥근 자리를 예고한다 */
  round(b, x, z, r, t) { this.hazards.push({ b, x, z, r, t }), this.emit({ k: 'zone', p: 2, x, z, r, t }); },

  // ------------------------------------------------ 보상
  felled(b, by) {
    b.alive = false;
    this.emit({ k: 'bdie', id: b.id, i: b.kind, x: b.x, z: b.z, yaw: b.yaw, by: by ? by.id : -1 });
    if (!by && b.lastBy >= 0) by = this.units[b.lastBy];
    if (by) {
      const m = this.age / 60, n = Math.round(RIFT.GOLD[0] + RIFT.GOLD[1] * m), xp = RIFT.XP[0] + RIFT.XP[1] * m, B = BEASTS[b.kind].boon;
      this.side[by.p].boons[B] = RIFT.BOON;
      this.side[by.p].rifts++;
      this.pay(by.p, n, b.x, b.z, 'beast', by);
      for (const u of this.units) {
        if (u.p !== by.p) continue;
        const kin = u !== by && this.age - (b.by[u.id] ?? -99) < 15;
        this.learn(u, xp * (u === by ? 2 : kin ? 1.4 : 0.8));
      }
      this.emit({ k: 'boon', p: by.p, b: B, i: b.kind, id: by.id, x: b.x, z: b.z });
    }
    this.seal(true);
  },
  /** 편이 지금 누리는 강화의 세기. 없으면 0 */
  boon(p, i) { return p < 2 && this.side[p].boons[i] > 0 ? BOONS[i].k : 0; },
  /** 균열로 보낼 유닛을 고른다: 몸이 성하고 가까운 셋. 본진이 위태롭거나 상대가 훨씬 많으면 가지 않는다 */
  scout(p) {
    const f = this.rift, s = this.side[p], was = s.hunt;
    s.hunt = [];
    if (!f.st || (f.st === 1 && f.t > 8) || (s.guard >= 0 && this.ent(s.guard).lane < 0)) return;
    const at = { x: f.x, z: f.z }, list = this.units.filter((u) => u.p === p && u.alive && !u.flee && u.hp > u.max * (was.includes(u.slot) ? 0.35 : 0.6) && (!this.held(u) || this.bot[p]) && !this.leader(u) && dist(u, at) < 48 && (this.drifts(u) || this.g.linked(u, at)));
    const foes = this.units.filter((u) => u.p !== p && u.alive && dist(u, at) < 10 && this.sees(p, u)).length;
    list.sort((a, b) => dist(a, at) - dist(b, at) - (this.held(a) ? 12 : 0) + (this.held(b) ? 12 : 0));
    const go = list.slice(0, 3);
    if (go.length + 1 < foes || go.length < 2) return;
    s.hunt = go.map((u) => u.slot);
  },
});

/** 몬스터마다의 공격. 공격을 시작했으면 true */
const HUNT = {
  golem(S, b, e, d, a) {
    if (d > 3) return false;
    (b.yaw = a), b.n++;
    if (b.n % 2) { // 두 주먹으로 땅을 내려친다
      const x = b.x + Math.sin(a) * 2, z = b.z + Math.cos(a) * 2, stun = b.n % 4 === 1 ? 0.7 : 0;
      S.round(b, x, z, 3.5, 0.95), S.windup(b, 'slam', 0.95, 2.9, () => S.maul(b, S.around(x, z, 3.5), 165, { big: true, stun, slow: 0.3 }));
    } else S.cone(b, a, 4.3, 1, 0.6), S.windup(b, 'swipe', 0.6, 2.3, () => S.maul(b, S.ahead2(b, a, 4.3, 1), 95, { melee: true, push: 6 }));
    return true;
  },
  wyvern(S, b, e, d, a) {
    const n = S.units.filter((u) => u.alive && dist(u, b) < 4).length;
    if (b.cd2 <= 0 && n && (n > 1 || S.rng() < 0.4)) {
      b.cd2 = 7;
      S.round(b, b.x, b.z, 4.7, 0.8), S.windup(b, 'gust', 0.8, 2.2, () => S.maul(b, S.around(b.x, b.z, 4.7), 80, { push: 13, slow: 0.35, big: true }));
      return true;
    }
    if (d > 7.2) return false;
    b.yaw = a;
    S.cone(b, a, 8.6, 0.4, 1);
    // 숨은 0.9초 동안 세 번 태운다. 그동안 고개를 돌리지 못한다
    S.windup(b, 'breath', 1, 3.6, () => { for (let i = 0; i < 3; i++) S.zones.push({ t: 0.02 + i * 0.32, f: () => b.hp > 0 && S.maul(b, S.ahead2(b, a, 8.6, 0.4), 62, { slow: 0.2 }) }); }, { stay: 1.9 });
    return true;
  },
  shaman(S, b, e, d, a) {
    if (b.cd2 <= 0) { // 가까운 유닛 셋의 발밑에서 가시가 솟는다
      b.cd2 = 8;
      const at = S.units.filter((u) => u.alive && !u.hop && u.inv <= 0 && dist(u, b) < 9).sort((p, q) => dist(p, b) - dist(q, b)).slice(0, 3).map((u) => [u.x + (u.mx || 0) * 0.3, u.z + (u.mz || 0) * 0.3]);
      for (const [x, z] of at) S.round(b, x, z, 1.7, 0.95);
      S.windup(b, 'call', 0.95, 1.6, () => { for (const [x, z] of at) S.emit({ k: 'spire', x, z }), S.maul(b, S.around(x, z, 1.7), 125, { big: true, slow: 0.35 }); });
      return true;
    }
    if (d > 8.5) return false;
    (b.yaw = a), b.n++;
    const fan = b.n % 3 === 0 ? [-0.26, 0, 0.26] : [0];
    S.windup(b, 'bolt', 0.55, 2, () => { const y = Math.atan2(e.x + (e.mx || 0) * 0.35 - b.x, e.z + (e.mz || 0) * 0.35 - b.z); for (const o of fan) S.shoot({ p: 2, by: -1, kind: 'void', x: b.x + Math.sin(y + o) * 0.7, z: b.z + Math.cos(y + o) * 0.7, yaw: y + o, sp: 9, far: 10, w: 0.36, on: (q) => (S.maul(b, [q], 88), true) }); });
    return true;
  },
  hound(S, b, e, d, a) {
    if (b.cd2 <= 0 && d > 3 && d < 8) {
      (b.cd2 = 5.5), (b.yaw = a);
      const x = e.x + (e.mx || 0) * 0.45, z = e.z + (e.mz || 0) * 0.45, l = Math.hypot(x - b.x, z - b.z) || 1, k = Math.max(0, l - 0.5) / l, [x1, z1] = S.g.free(b.x + (x - b.x) * k, b.z + (z - b.z) * k);
      S.round(b, x1, z1, 2.3, 0.75), S.windup(b, 'leap', 0.42, 1.3, () => (b.hop = { t: 0, T: 0.33, x0: b.x, z0: b.z, x1, z1, f: () => S.maul(b, S.around(b.x, b.z, 2.3), 105, { melee: true, slow: 0.35, big: true }) }));
      return true;
    }
    if (d > 2.3) return false;
    b.yaw = a;
    // 세 번 잇달아 문다. 물 때마다 상대 쪽으로 고개를 돌린다
    for (const [i, t] of [0.24, 0.52, 0.8].entries()) S.zones.push({ t: t - 0.23, f: () => { if (b.hp <= 0 || b.stun > 0 || b.hop) return; const q = S.ent(b.to) || e; b.yaw = Math.atan2(q.x - b.x, q.z - b.z); S.emit({ k: 'bact', id: b.id, a: 'bite', t: 0.23, x: b.x, z: b.z, yaw: b.yaw, n: i }), S.zones.push({ t: 0.22, f: () => b.hp > 0 && S.maul(b, S.ahead2(b, b.yaw, 3, 0.9), 44, { melee: true }) }); } });
    (b.act = { t: 0.85 }), (b.cd = 1.9);
    return true;
  },
};
