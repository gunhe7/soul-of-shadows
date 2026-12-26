// 대전 규칙. 화면과 소리를 전혀 모르는 순수한 계산이라, 방장의 브라우저와 자동 시험(test/selfplay.mjs)이 같은 파일을 쓴다.
//
// 한쪽에 유닛 다섯. 플레이어는 그중 하나에 깃든 '영혼'이다. 나머지 넷은 스스로 싸운다.
// 조작은 넷이다: 어느 쪽으로 걸을지, 어느 쪽을 칠지, 스킬과 궁극기를 어디에 쓸지. 공격은 겨눈 쪽으로 곧게 나가고, 적이 없어도 나가며, 걸음을 늦추지 않는다.
// 75~100초마다 영혼은 아무 유닛으로나 옮겨 가고, 그 순간 붙어 있던 대륙의 일부가 갈라지고 다른 대륙이 와서 붙는다.
// 유닛은 18레벨까지 자란다. 미니언의 막타와 킬을 챙긴 유닛이 경험치를 거의 다 가져가고, 스킬은 레벨을 따라 저절로 오른다.
// 금화는 한편 다섯이 지갑 하나를 함께 쓴다. 누가 벌든 거기에 쌓이고, 구슬은 그 금화로 뽑는다. 뽑을수록 비싸진다.
// 금화로 구슬을 뽑고 끼우는 일은 영혼이 깃든 유닛이 본진에 있을 때만 할 수 있다.
// 바깥 타워를 하나라도 부수면 본진의 쌍둥이 타워가 열리고, 쌍둥이를 모두 부수면 본진 타워가 열린다. 본진 타워를 부수면 이긴다.
'use strict';
const RULE = {
  TEAM: 5, BAG: 6, SLOTS: 3, LEVEL: 3, MAX: 18, R: 0.38,
  PREP: 45, COUNT: 9.8, OVER: 6.4, FINALE: 10.4,
  SWAP: 120, LOST: 3, FLY: 0.7, LAND: [75, 100], LAND_WARN: 5,
  GOLD: 300, DRAW: 300, DRAW_UP: 45, SELL: 90, KILL: 95, STREAK: 35, TOWER_GOLD: 560, INCOME: 1.5, INCOME_AT: 30,
  WAVE_FIRST: 12, WAVE_EVERY: 36, MINIONS: 120,
  REGEN_WAIT: 5, REGEN: 0.03, HOME: 0.2, HOME_R: 6.5, BURN: 0.22, RECALL: 7,
  DOWN: 8, DOWN_LV: 1.5, DOWN_LATE: 1.2, XP: 110, XP_LV: 72, XP_R: 15, XP_HELP: 0.3, XP_NEAR: 0.03, ARC: 0.85, CLEAVE: 0.4, AMMO: 5,
  TOWER_R: 8, TOWER_EVERY: 1, TOWER_DMG: 840, TOWER_GROW: 55, TOWER_HP: 36000, TWIN_HP: 20000, CORE_HP: 44000, BARE: 0.35, WARD: 18000, NIP: 0.65,
  SEEN: 2.6, SEEN_DARK: 5.2, SIGHT: [18.5, 13.4, 10], AIR: 3, EARLY: 300, FIRM: 0.35, LATE: 720, WANE: 0.7, TIME: 2100,
  FATE_EVERY: 120, FATE_SPIN: 3.4, FATE_SHOW: 1.8,
};
/** n 개를 뽑은 뒤의 뽑기 값 */
const drawCost = (n) => RULE.DRAW + RULE.DRAW_UP * n;
/** 다음 레벨까지 필요한 경험치 */
const xpNeed = (lv) => RULE.XP + RULE.XP_LV * lv;
/** 가운데 섬의 공용 원판. t 는 이어지는 시간 */
const FATES = [
  { id: 'eclipse', name: '암전', t: 18, text: '온 세상이 어둠에 덮입니다. 내 유닛과 타워 둘레만 보입니다' },
  { id: 'over', name: '과부하', t: 15, text: '모든 구슬과 스킬의 재사용 시간이 절반이 됩니다' },
  { id: 'rich', name: '황금 미니언', t: 0, text: '다음에 나오는 미니언은 금화를 두 배로 줍니다' },
  { id: 'force', name: '강제 교대', t: 0, text: '두 진영의 영혼이 지금 바로 옮겨 가고 대륙도 움직입니다' },
  { id: 'ward', name: '역전 방벽', t: 15, text: '밀리고 있는 쪽의 타워에 보호막이 생깁니다' },
  { id: 'titan', name: '거인화', t: 20, text: '지금 영혼이 깃든 유닛이 1.3배로 커지고 튼튼해집니다' },
  { id: 'scramble', name: '영혼 혼선', t: 15, text: '조종하지 않는 유닛 넷의 구슬이 무작위로 서로 뒤바뀝니다' },
];

/** 다섯 유닛. load 는 탄 한 발이 다시 차는 시간, gap 은 잇달아 쏠 때의 사이, hit 은 휘두르기 시작해 맞기까지, haste 는 레벨마다 빨라지는 정도. range 가 있으면 멀리서 던진다 */
const KINDS = [
  { id: 'guard', name: '세라포트', tag: '경계를 지키는 수호의 벽', role: '수호', hp: 13000, speed: 2.75, dmg: 620, load: 1.5, gap: 0.5, hit: 0.2, haste: 0.012, reach: 1.65, acts: 'ab', stance: 0.55, size: 1.14, lane: 0, text: '가장 튼튼합니다. 방패로 앞을 막고 적을 기절시킵니다' },
  { id: 'blade', name: '블레이드러너', tag: '순간을 베어내는 쌍검의 춤', role: '검사', hp: 9800, speed: 3.0, dmg: 720, load: 1.2, gap: 0.36, hit: 0.14, haste: 0.024, reach: 1.6, acts: 'abc', stance: 0.3, size: 1.03, lane: 0, text: '두 자루의 칼로 빠르게 파고들어 여럿을 벱니다' },
  { id: 'mage', name: '아카르칸', tag: '원소를 다루는 비전의 지배자', role: '마법', hp: 7600, speed: 2.75, dmg: 700, load: 1.6, gap: 0.52, hit: 0.16, haste: 0.012, range: 6.6, shot: 'orb', fly: 10.5, wide: 0.42, acts: 'ab', stance: -0.45, size: 1.04, lane: 1, text: '먼 곳에서 룬과 별빛으로 적을 묶고 태웁니다' },
  { id: 'star', name: '스타스톰', tag: '별을 꿰뚫는 투척의 달인', role: '사수', hp: 7600, speed: 2.8, dmg: 650, load: 1.3, gap: 0.4, hit: 0.12, haste: 0.028, range: 7.2, shot: 'star', fly: 13.5, wide: 0.34, acts: 'ab', stance: -0.3, size: 1, lane: 2, text: '표창으로 멀리서 끊임없이 공격합니다. 타워를 가장 빨리 부숩니다' },
  { id: 'rogue', name: '섀도우스트라이커', tag: '그림자 속에서 끝을 내는 암살자', role: '암살', hp: 8600, speed: 3.15, dmg: 790, load: 1.2, gap: 0.36, hit: 0.12, haste: 0.022, reach: 1.5, back: 1.3, acts: 'abc', stance: 0.1, size: 1, lane: 2, text: '모습을 감추고 다가가 약해진 적을 끝냅니다. 등 뒤를 치면 더 아픕니다' },
];
const kindOf = (id) => KINDS.findIndex((K) => K.id === id);

const TIERS = [{ name: '일반', odds: 0.6 }, { name: '희귀', odds: 0.3 }, { name: '전설', odds: 0.1 }];
const pct = (v) => `${Math.round(v * 100)}%`;
/** 구슬 20종. tier 등급, stance 는 이 구슬을 낀 AI 가 서는 자리(+ 앞라인, - 뒷라인), v 는 합성 단계(1~3)마다의 수치 */
const ORBS = {
  chain: { name: '연쇄 번개', tier: 0, group: '공격', stance: 0, v: { k: [0.35, 0.5, 0.7] }, say: (v) => `기본 공격이 주변의 적 셋에게 튕겨 피해의 ${pct(v.k)}를 줍니다` },
  giant: { name: '거인 학살자', tier: 1, group: '공격', stance: 0.1, v: { k: [0.04, 0.055, 0.08], t: [250, 350, 500] }, say: (v) => `때릴 때마다 대상 현재 체력의 ${pct(v.k)}만큼 더 아프고, 타워에는 ${v.t}만큼 더 아픕니다. 레벨이 오르면 커집니다` },
  bounce: { name: '도탄 표창', tier: 0, group: '공격', stance: -0.2, v: { k: [0.45, 0.6, 0.75] }, say: (v) => `기본 공격이 가까운 다른 적에게 두 번까지 튕깁니다. 튕길 때마다 피해는 ${pct(v.k)}가 됩니다` },
  heat: { name: '과열 폭발', tier: 0, group: '공격', stance: 0.2, v: { d: [420, 600, 850] }, say: (v) => `같은 대상을 세 번 잇달아 때리면 불꽃이 터져 둘레에 피해 ${v.d}를 줍니다. 레벨이 오르면 더 아픕니다` },
  sniper: { name: '저격수', tier: 1, group: '공격', stance: -1, v: { k: [0.25, 0.32, 0.4] }, say: (v) => `사거리가 ${pct(v.k)} 늘고 투사체가 훨씬 빨라집니다. 공격은 조금 느려집니다. 칼을 쓰는 유닛은 검기를 날립니다` },
  shade: { name: '그림자 밟기', tier: 2, group: '기동', stance: 0.4, v: { cd: [12, 10, 8] }, say: (v) => `${v.cd}초마다 기본 공격을 할 때 가장 약해진 적의 등 뒤로 순간이동해 60% 더 아프게 벱니다` },
  rush: { name: '처치 가속', tier: 0, group: '기동', stance: 0.2, v: { s: [0.25, 0.35, 0.45], a: [0.3, 0.45, 0.6] }, say: (v) => `적을 쓰러뜨리면 3초 동안 이동이 ${pct(v.s)}, 공격이 ${pct(v.a)} 빨라집니다` },
  ghost: { name: '유령 질주', tier: 1, group: '기동', stance: 0.2, v: { k: [0.25, 0.35, 0.45] }, say: (v) => `다른 유닛을 뚫고 지나갑니다. 지나간 자리의 잔상에 닿은 적은 ${pct(v.k)} 느려집니다` },
  leap: { name: '이탈 도약', tier: 0, group: '기동', stance: 0.05, v: { cd: [40, 30, 22] }, say: (v) => `체력이 35% 아래로 떨어지면 가까운 아군 타워 쪽으로 크게 물러납니다. ${v.cd}초마다 한 번` },
  thorn: { name: '철갑 가시', tier: 1, group: '생존', stance: 1, v: { k: [0.15, 0.22, 0.3], r: [0.2, 0.3, 0.45] }, say: (v) => `받는 피해가 ${pct(v.k)} 줄고, 칼에 맞으면 피해의 ${pct(v.r)}를 되돌려 줍니다` },
  drain: { name: '흡혈 낫', tier: 1, group: '생존', stance: 0.4, v: { k: [0.14, 0.2, 0.28] }, say: (v) => `입힌 피해의 ${pct(v.k)}만큼 체력을 되찾습니다` },
  ward: { name: '수호 방벽', tier: 0, group: '생존', stance: 0.3, v: { k: [0.2, 0.28, 0.36] }, say: (v) => `5초 동안 싸우지 않으면 최대 체력 ${pct(v.k)}의 보호막이 생깁니다` },
  will: { name: '불굴의 의지', tier: 2, group: '생존', stance: 0.7, v: { t: [1, 1.4, 1.8] }, say: (v) => `쓰러질 피해를 입어도 한 번은 체력 1로 버티며 ${v.t}초 동안 다치지 않습니다` },
  frost: { name: '빙결 장판', tier: 0, group: '제어', stance: -0.1, v: { k: [0.2, 0.28, 0.35], t: [0.7, 0.9, 1.1] }, say: (v) => `맞은 적이 ${pct(v.k)} 느려지고, 세 번 겹치면 ${v.t}초 동안 얼어붙습니다` },
  vortex: { name: '중력 와류', tier: 2, group: '제어', stance: 0.9, v: { cd: [7, 6, 5] }, say: (v) => `${v.cd}초마다 둘레의 적을 한곳으로 끌어모읍니다` },
  push: { name: '밀쳐내기 충격파', tier: 1, group: '제어', stance: 0.4, v: { n: [4, 3, 3], d: [260, 360, 560] }, say: (v) => `${v.n}번 공격할 때마다 앞의 적을 멀리 밀어내고 피해 ${v.d}를 줍니다. 레벨이 오르면 더 아픕니다` },
  hush: { name: '침묵 낙인', tier: 2, group: '제어', stance: 0, v: { cd: [10, 8, 6] }, say: (v) => `적 유닛을 처음 때리면 3초 동안 그 유닛의 구슬을 봉인합니다. 같은 적에게는 ${v.cd}초마다` },
  siege: { name: '공성 폭격', tier: 1, group: '전략', stance: 0.1, v: { k: [0.6, 0.9, 1.3], a: [0.3, 0.4, 0.5] }, say: (v) => `타워에 주는 피해가 ${pct(v.k)} 늘고, 아군 미니언이 타워 곁에 있으면 공격이 ${pct(v.a)} 빨라집니다` },
  gold: { name: '황금 수확', tier: 0, group: '전략', stance: -0.8, v: { k: [0.5, 0.75, 1] }, say: (v) => `이 유닛이 막타를 친 미니언에게서 금화를 ${pct(v.k)} 더 얻습니다` },
  clone: { name: '그림자 분신', tier: 2, group: '전략', stance: 0.2, v: { k: [0.25, 0.35, 0.45] }, say: (v) => `체력이 절반으로 떨어지는 순간 5초 동안 피해 ${pct(v.k)}를 주는 분신이 나타납니다` },
};
const ORB_IDS = Object.keys(ORBS);
const orbVal = (t, l) => Object.fromEntries(Object.entries(ORBS[t].v).map(([k, a]) => [k, a[clamp(l, 1, 3) - 1]]));
const orbText = (t, l = 1) => ORBS[t].say(orbVal(t, l));
const orbSell = (t, l) => RULE.SELL * (ORBS[t].tier + 1) * l;

/** 미니언: 0 칼, 1 불, 2 거신, 3 분신(그림자 분신 구슬) */
const MINION = [
  { name: '칼 미니언', hp: 2000, dmg: 108, every: 1.15, reach: 1.05, speed: 2.2, r: 0.3, gold: 20, xp: 30 },
  { name: '불 미니언', hp: 1270, dmg: 156, every: 1.5, reach: 5, speed: 2.2, r: 0.28, gold: 15, xp: 20 },
  { name: '거신 미니언', hp: 5000, dmg: 336, every: 1.8, reach: 1.55, speed: 2.1, r: 0.5, gold: 55, xp: 55 },
  { name: '분신', hp: 1, dmg: 0, every: 0.9, reach: 1.9, speed: 3, r: 0.36, gold: 0, xp: 0 },
];

class Sim {
  constructor({ names = ['나', '상대'], skill = [1, 1], rng = Math.random } = {}) {
    this.rng = rng;
    this.names = names;
    this.might = [1, 1]; // 난이도에 따라 컴퓨터 쪽 유닛의 피해에 곱한다. 사람끼리는 언제나 1
    this.skill = skill; // 컴퓨터 상대의 난이도. 스스로 싸우는 유닛의 손 빠르기에 쓴다
    this.events = [];
    this.time = 0;
    this.queue = [[], []];
    this.phase = 'prep', this.clock = RULE.PREP, this.age = 0;
    this.ready = [false, false];
    this.bot = [false, false]; // 이 쪽의 영혼을 컴퓨터가 움직이는지
    this.side = [0, 1].map(() => ({ sel: 0, soulT: 0, look: null, fly: 0, lost: 0, bag: [], gold: RULE.GOLD, earned: 0, spell: SPELLS.map(() => 0), rally: 0, boons: [0, 0, 0, 0], rifts: 0, hunt: [], errand: false, buf: null, dir: [0, 0], aim: 0, fire: 0, ease: 0, told: 0, kills: 0, last: 0, drawn: 0, focus: -1, guard: -1, planT: 0 }));
    this.landAt = this.landGap();
    this.waveAt = RULE.WAVE_FIRST, this.wave = 0, this.spawn = [];
    this.g = new Ground(), this.nextOpen = null, this.shiftAt = 0;
    this.fate = { at: RULE.FATE_EVERY, spin: 0, k: -1, bag: [], show: 0 };
    this.dark = this.over = this.wardT = this.mixT = 0, this.rich = false;
    const flip = rng() < 0.5; // 위아래 길을 뒤집어 매번 다른 자리에서 싸운다. 두 진영이 똑같이 뒤집힌다
    this.units = [];
    for (let p = 0; p < 2; p++)
      KINDS.forEach((K, i) => {
        const lane = K.lane === 1 || !flip ? K.lane : 2 - K.lane;
        this.units.push({ id: p * RULE.TEAM + i, p, slot: i, k: i, unit: true, r: RULE.R, lane, o: [], x: 0, z: 0, yaw: 0, hp: K.hp, max: K.hp, lv: 1, xp: 0, sk: { q: 1, r: 0 }, cds: { q: 0, r: 0 }, kda: [0, 0, 0], cs: 0, streak: 0, by: {}, earned: 0, ...this.freshUnit() });
        this.home(this.units.at(-1));
      });
    this.towers = TOWERS.map((t) => { const hp = t.core ? RULE.CORE_HP : t.twin ? RULE.TWIN_HP : RULE.TOWER_HP; return { ...t, tower: true, hp, max: hp, alive: true, cd: 0, to: -1, ramp: 0, shield: 0 }; });
    this.minions = [], this.mid = 100;
    this.shots = [], this.sid = 1, this.zones = [];
    this.beasts = [], this.bid = 0, this.hazards = [], this.rift = { st: 0, at: RIFT.FIRST, t: 0, x: 0, z: 0, spot: -1, kind: 0, id: -1, bag: [] };
    this.relist();
  }
  landGap() { return RULE.LAND[0] + this.rng() * (RULE.LAND[1] - RULE.LAND[0]); }
  /** 한 번 쓰러지면 사라지는 것들. 레벨과 스킬, 구슬은 여기에 없다 */
  freshUnit() {
    return {
      alive: true, down: 0, vx: 0, vz: 0, mx: 0, mz: 0, stun: 0, root: 0, fz: 0, frost: 0, frostT: 0, frostNo: 0, slow: 0, slowK: 0, sil: 0, inv: 0,
      atk: 0, way: 0, face: 0, foe: -1, foeT: -99, wait: 0, ammo: RULE.AMMO, step: 0, rest: 0, cast: null, dash: null, hop: null, flurry: null, rec: 0,
      shield: 0, shT: 0, emp: 0, empT: 0, veil: 0,
      calm: 0, loud: 0, rush: 0, haste: 0, crit: 0, heatId: -1, heatN: 0, pushN: 0, shadeT: 2, vorT: 2, leapT: 0, cloneT: 0, willed: false, hush: {}, trail: [], trailT: 0, bully: 0, burn: 0, air: 0, titan: 0, hid: false, lastBy: -1, lastT: -99,
      think: this.rng() * 0.3, want: null, flee: false, wob: this.rng() * 9, navT: 0, skT: 0,
    };
  }
  /** 본진 뒤 집의 가운데 */
  spring(p) { return (p ? 1 : -1) * SPRING_X; }
  /** 집으로 */
  home(u) {
    const d = u.p ? 1 : -1;
    (u.x = d * (SPRING_X - 0.6 - (u.slot === 2 ? 1.4 : u.slot % 2 ? 0.6 : 0))), (u.z = (u.slot - 2) * 1.7), (u.yaw = (-d * Math.PI) / 2);
  }
  emit(e, only) {
    if (only !== undefined) e.only = only;
    for (const k of ['x', 'z', 'yaw']) if (e[k] !== undefined) e[k] = Math.round(e[k] * 100) / 100;
    this.events.push(e);
  }
  unit(p, slot) { return this.units[p * RULE.TEAM + slot]; }
  ent(id) { return id < 0 ? null : id < 10 ? this.units[id] : id < 30 ? this.towers[id - 10] : id < 100 ? this.beasts.find((b) => b.id === id) || null : this.minions.find((m) => m.id === id) || null; }
  /** 이 유닛에 영혼이 깃들어 있는지 */
  held(u) { const s = this.side[u.p]; return s.sel === u.slot && s.fly <= 0; }
  /** 유닛이 낀 구슬의 단계. 없거나 봉인되었으면 0 */
  lv(u, t) {
    if (!u.o || u.sil > 0) return 0;
    for (const o of u.o) if (o.t === t) return o.l;
    return 0;
  }
  val(u, t) { const l = this.lv(u, t); return l ? orbVal(t, l) : null; }
  /** 앞라인(+)과 뒷라인(-) 가운데 어디에 설지: 유닛의 성격에 낀 구슬의 성격을 더한다 */
  stance(u) { return clamp(u.o.reduce((s, o) => s + ORBS[o.t].stance * 0.75, KINDS[u.k].stance), -1, 1.2); }

  // ------------------------------------------------ 준비와 조작
  arrange(p, m) {
    if (this.phase !== 'prep') return;
    if (Number.isInteger(m.sel) && m.sel >= 0 && m.sel < RULE.TEAM) this.side[p].sel = m.sel;
    if (m.ready !== undefined) this.ready[p] = !!m.ready;
  }
  control(p, _, acts = []) { for (const a of acts) if (a && this.queue[p].length < 16) this.queue[p].push(a); }
  step(dt) {
    if (this.fate.show > 0 && this.phase === 'fight') return this.reveal(dt);
    this.time += dt;
    if (this.phase === 'prep') {
      this.clock -= dt;
      if ((this.ready[0] && this.ready[1]) || this.clock <= 0) (this.phase = 'count'), (this.clock = RULE.COUNT), this.emit({ k: 'count' });
    } else if (this.phase === 'count') {
      this.queue = [[], []];
      if ((this.clock -= dt) <= 0) (this.phase = 'fight'), (this.clock = 0), this.emit({ k: 'fight' });
    } else if (this.phase === 'fight') this.fight(dt);
    else if (this.phase === 'over') {
      for (const u of this.units) if (u.alive) this.move(u, dt, 0, 0);
      if ((this.clock -= dt) <= 0) (this.phase = 'end'), this.emit({ k: 'end', win: this.win });
    }
  }
  fight(dt) {
    this.age += dt;
    this.clock = this.age;
    this.spin(dt);
    this.swap(dt);
    this.bridges();
    this.waves(dt);
    this.rifts(dt);
    // 어느 쪽도 먼저 움직이는 이득을 보지 않게, 걸음마다 순서를 뒤집는다
    this.odd = !this.odd;
    const turn = (list) => (this.odd ? [...list].reverse() : list);
    for (const p of turn([0, 1])) {
      const acts = this.queue[p], s = this.side[p];
      this.queue[p] = [];
      s.spell.forEach((t, i) => t > 0 && (s.spell[i] = Math.max(0, t - dt)));
      if (s.rally > 0) s.rally = Math.max(0, s.rally - dt);
      // 다른 동작 중에 누른 스킬은 잠깐 기억했다가 쓴다
      if (s.buf && (s.buf.t -= dt) <= 0) s.buf = null;
      if (s.buf && this.cast(this.unit(p, s.sel), s.buf.k, s.buf) === true) s.buf = null;
      for (const a of acts) this.act(p, a);
    }
    if (this.age > RULE.INCOME_AT) for (const s of this.side) (s.gold += RULE.INCOME * dt), (s.earned += RULE.INCOME * dt);
    this.relist();
    for (const u of this.units) u.hid = u.alive && this.lurks(u);
    this.plan(dt);
    for (const u of turn(this.units)) this.tick(u, dt);
    for (const u of turn(this.units)) if (u.alive && this.phase === 'fight') this.drive(u, dt);
    for (const m of turn(this.minions)) if (m.hp > 0 && this.phase === 'fight') this.march(m, dt);
    for (const b of turn(this.beasts)) if (b.hp > 0 && this.phase === 'fight') this.prowl(b, dt);
    for (const t of turn(this.towers)) if (t.alive && this.phase === 'fight') this.guard(t, dt);
    this.fly(dt);
    this.zones = this.zones.filter((z) => ((z.t -= dt) <= 0 ? (this.phase === 'fight' && z.f(), false) : true));
    this.hazards = this.hazards.filter((h) => (h.t -= dt) > 0 && h.b.hp > 0);
    this.minions = this.minions.filter((m) => m.hp > 0), (this.beasts = this.beasts.filter((b) => b.hp > 0));
    this.settle();
    if (this.age >= RULE.TIME && this.phase === 'fight') {
      const sum = [0, 1].map((p) => this.towers.filter((t) => t.p === p).reduce((s, t) => s + (t.alive ? t.hp / t.max + 0.5 : 0), 0) + this.side[p].kills * 0.001);
      this.finish(sum[0] >= sum[1] ? 0 : 1, 'time');
    }
  }
  /** 이번 걸음에서 서로 때릴 수 있는 것들의 목록 */
  relist() {
    this.live = [[], []];
    for (const l of [this.units, this.minions, this.towers]) for (const e of l) if (e.alive !== false && e.hp > 0) this.live[e.p].push(e);
    for (const b of this.beasts) if (b.hp > 0) this.live[0].push(b), this.live[1].push(b); // 몬스터는 두 진영 모두의 적이다
    this.solid = [...OBSTACLES, ...this.towers.filter((t) => t.alive)];
  }
  foes(p) { return p < 2 ? this.live[1 - p] : this.prey(() => true); }
  /** 때릴 수 있는지: 바깥 타워가 다 서 있으면 본진의 타워들은 끄떡없고, 쌍둥이가 하나라도 서 있으면 본진 타워는 끄떡없다 */
  open(e) {
    if (!e.tower || e.lane >= 0) return true;
    return this.towers.some((t) => t.p === e.p && t.lane >= 0 && !t.alive) && !(e.core && this.towers.some((t) => t.p === e.p && t.twin && t.alive));
  }
  sees(p, e) { return !(e.unit && this.hidden(e)); }

  // ------------------------------------------------ 자라기
  /** 레벨에 따른 기본 공격의 피해 */
  power(u) { return KINDS[u.k].dmg * (1 + 0.05 * (u.lv - 1)); }
  /** 레벨에 따라 커지는 정도 (구슬의 정해진 피해에 곱한다) */
  grow(u) { return 1 + 0.07 * (u.lv - 1); }
  /** 최대 체력을 다시 셈한다. 늘어난 만큼 체력도 찬다 */
  refit(u) {
    const was = u.max;
    u.max = Math.round(KINDS[u.k].hp * (1 + 0.06 * (u.lv - 1)) * (u.titan > 0 ? 1.3 : 1));
    if (u.alive) u.hp = u.max > was ? u.hp + u.max - was : Math.max(1, (u.hp * u.max) / was);
  }
  /** 쓰러뜨린 유닛이 경험치를 온전히 받는다. 도운 유닛은 절반, 곁에만 있던 유닛은 조금 */
  reap(p, x, z, xp, by, helpers = []) {
    for (const u of this.units) {
      if (u.p !== p) continue;
      if (u === by) this.learn(u, xp);
      else if (helpers.includes(u)) this.learn(u, xp * RULE.XP_HELP);
      else if (u.alive && Math.hypot(u.x - x, u.z - z) < RULE.XP_R) this.learn(u, xp * RULE.XP_NEAR);
    }
  }
  learn(u, xp) {
    if (u.lv >= RULE.MAX) return;
    u.xp += xp;
    while (u.lv < RULE.MAX && u.xp >= xpNeed(u.lv)) {
      (u.xp -= xpNeed(u.lv)), u.lv++;
      const up = SKILL_KEYS.filter((k) => skillAt(k, u.lv) > u.sk[k]);
      for (const k of up) u.sk[k] = skillAt(k, u.lv);
      this.refit(u);
      this.emit({ k: 'level', id: u.id, l: u.lv, x: u.x, z: u.z, up: up.join('') });
    }
    if (u.lv >= RULE.MAX) u.xp = 0;
  }
  vals(u, k) { return skillVal(KINDS[u.k].id, k, u.sk[k], this.power(u)); }

  // ------------------------------------------------ 영혼의 이동
  /** 영혼은 고른 유닛으로 옮겨 가고, 한 번 옮기면 오래 기다린다. 깃든 유닛이 쓰러졌을 때는 기다리지 않고 고를 수 있고, 고르지 않으면 가장 가까운 유닛으로 간다 */
  swap(dt) {
    for (let p = 0; p < 2; p++) {
      const s = this.side[p], cur = this.unit(p, s.sel);
      if (s.fly > 0) s.fly = Math.max(0, s.fly - dt);
      if (s.soulT > 0) s.soulT = Math.max(0, s.soulT - dt);
      if (cur.alive) { s.lost = 0; continue; }
      if ((s.lost += dt) <= RULE.LOST) continue;
      const near = this.units.filter((u) => u.p === p && u.alive).sort((a, b) => dist(a, cur) - dist(b, cur))[0];
      if (near) this.soul(p, near.slot, 'down');
    }
  }
  soul(p, slot, why) {
    const s = this.side[p], a = this.unit(p, s.sel), b = this.unit(p, slot);
    if (s.sel === slot) return;
    (s.sel = slot), (s.fly = RULE.FLY), (s.lost = 0), (s.buf = null), (s.fire = s.ease = 0);
    (a.think = 0), (a.rest = 0), (b.flee = false), (b.navT = 0);
    this.emit({ k: 'soul', from: a.slot, to: slot, x: a.x, z: a.z, why }, p);
  }

  // ------------------------------------------------ 대륙
  /** 대륙은 저 혼자 때때로 움직인다. 5초 전에 어느 땅이 갈라지고 붙을지 정해 두고 떤다 */
  bridges() {
    if (!this.nextOpen && this.landAt - this.age <= RULE.LAND_WARN) this.tremble(this.landAt);
    if (this.nextOpen && this.age >= this.shiftAt) this.shift();
  }
  tremble(at) {
    const now = this.g.open;
    if (!this.nextOpen) this.nextOpen = nextSpans(now, this.rng);
    this.shiftAt = at;
    this.g.set(now, now.map((v, i) => (v && this.nextOpen[i] ? 1 : 0)));
    this.emit({ k: 'tremble', now: now.join(''), next: this.nextOpen.join(''), t: Math.round((at - this.age) * 10) / 10 });
  }
  shift() {
    const was = this.g.open;
    this.g.set(this.nextOpen);
    this.emit({ k: 'shift', was: was.join(''), now: this.nextOpen.join('') });
    (this.nextOpen = null), (this.landAt = this.age + this.landGap());
    for (const u of this.units) if (u.alive && !u.hop && !this.drifts(u) && !this.g.on(u.x, u.z, -0.35)) this.slain(u, this.age - u.lastT < 5 && u.lastBy >= 0 ? this.units[u.lastBy] : null, 'fall');
    for (const b of this.beasts) if (!b.hop && !this.g.on(b.x, b.z, -0.3)) [b.x, b.z] = this.g.free(b.x, b.z);
    for (const m of this.minions) if (m.hp > 0 && !this.g.on(m.x, m.z, -0.3)) (m.hp = 0), this.emit({ k: 'mdie', id: m.id, p: m.p, type: m.type, x: m.x, z: m.z, by: -1, fall: 1 });
  }

  // ------------------------------------------------ 가운데 섬의 공용 원판
  spin(dt) {
    const f = this.fate;
    if (f.spin <= 0 && this.age >= f.at - RULE.FATE_SPIN) {
      if (!f.bag.length) f.bag = FATES.map((_, i) => [this.rng(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); // 일곱 칸이 고루 나온다
      (f.k = f.bag.pop()), (f.spin = RULE.FATE_SPIN);
      this.emit({ k: 'spin', i: f.k, t: RULE.FATE_SPIN });
    } else if (f.spin > 0 && (f.spin -= dt) <= 0) {
      (f.spin = 0), (f.at += RULE.FATE_EVERY), (f.show = RULE.FATE_SHOW);
      this.emit({ k: 'card', i: f.k });
    }
    for (const k of ['dark', 'over', 'wardT', 'mixT']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    if (this.wardT <= 0) for (const t of this.towers) t.shield = 0;
    if (this.mixT <= 0) this.unmix();
  }
  /** 멈춘 칸의 구슬이 카드로 나와 있는 동안: 시간이 멈춘다. 걷는 쪽을 바꾼 것만 기억한다 */
  reveal(dt) {
    for (let p = 0; p < 2; p++) for (const a of this.queue[p].splice(0)) if (a.t === 'dir') this.act(p, a);
    if ((this.fate.show -= dt) <= 0) (this.fate.show = 0), this.befall(this.fate.k);
  }
  befall(i) {
    const F = FATES[i], sum = [0, 1].map((p) => this.towers.filter((t) => t.p === p && t.alive).reduce((s, t) => s + t.hp, 0)), e = { k: 'fate', i };
    if (F.id === 'eclipse') this.dark = F.t;
    else if (F.id === 'over') this.over = F.t;
    else if (F.id === 'rich') this.rich = true;
    else if (F.id === 'force') {
      // 영혼은 바로 옮겨 가고, 다리는 2초 떨다가 바뀐다
      for (let p = 0; p < 2; p++) {
        const s = this.side[p], live = this.units.filter((u) => u.p === p && u.alive && u.slot !== s.sel);
        if (live.length) this.soul(p, live[Math.floor(this.rng() * live.length)].slot, 'force');
      }
      this.tremble(this.age + 2);
    } else if (F.id === 'ward') {
      this.wardT = F.t, (e.p = Math.abs(sum[0] - sum[1]) < 1 ? 2 : sum[0] < sum[1] ? 0 : 1);
      for (const t of this.towers) if (t.alive && (e.p === 2 || t.p === e.p)) t.shield = RULE.WARD;
    } else if (F.id === 'titan') {
      e.ids = [];
      for (let p = 0; p < 2; p++) {
        const u = this.unit(p, this.side[p].sel);
        if (!u.alive || u.titan > 0) continue;
        (u.titan = F.t), (u.r = RULE.R * 1.2), this.refit(u);
        e.ids.push(u.id);
      }
    } else if (F.id === 'scramble') (this.mixT = F.t), (e.mx = [0, 1].map((p) => this.mix(p)));
    this.emit(e);
  }
  /** 조종하지 않는 유닛 넷이 구슬을 돌려 끼운다. 아무도 제 구슬을 그대로 갖지 않는다. [받은 유닛, 원래 주인] 의 목록을 돌려준다 */
  mix(p) {
    this.unmix(p);
    const team = this.units.filter((u) => u.p === p && u.slot !== this.side[p].sel), from = [...team];
    do for (let i = from.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [from[i], from[j]] = [from[j], from[i]]; } while (from.some((u, i) => u === team[i]));
    for (const u of team) u.home = u.o;
    team.forEach((u, i) => ((u.o = from[i].home), this.rearm(u)));
    return team.map((u, i) => [u.id, from[i].id]);
  }
  /** 뒤바뀐 구슬이 원래 주인에게 돌아간다 */
  unmix(p = -1) {
    const team = this.units.filter((u) => u.home && (p < 0 || u.p === p));
    if (!team.length) return;
    const mx = team.map((u) => [team.find((q) => q.home === u.o).id, u.id]);
    for (const u of team) (u.o = u.home), (u.home = null), this.rearm(u);
    this.emit({ k: 'unmix', mx });
  }
  /** 구슬이 바뀐 유닛: 지난 구슬의 대기 시간에 묶이지 않게 한다 */
  rearm(u) { (u.leapT = 0), (u.shadeT = Math.min(u.shadeT, 2)), (u.vorT = Math.min(u.vorT, 2)); }
  shrink(u) { (u.titan = 0), (u.r = RULE.R), this.refit(u); }

  // ------------------------------------------------ 미니언
  waves(dt) {
    if (this.age >= this.waveAt) {
      this.waveAt += RULE.WAVE_EVERY;
      this.wave++;
      const n = this.wave, big = n % 3 === 0 || n > 24, list = [0, 0, 0, 1, 1, 1];
      if (big) list.splice(3, 0, 2);
      list.forEach((type, i) => { for (let p = 0; p < 2; p++) for (let lane = 0; lane < 3; lane++) this.spawn.push({ at: this.age + i * 0.7, p, lane, type, rich: this.rich }); });
      this.emit({ k: 'wave', n, big, rich: this.rich ? 1 : 0 });
      this.rich = false;
    }
    if (!this.spawn.length) return;
    this.spawn = this.spawn.filter((s) => {
      if (s.at > this.age) return true;
      if (this.minions.length < RULE.MINIONS) this.recruit(s.p, s.lane, s.type, s.rich);
      return false;
    });
  }
  recruit(p, lane, type, rich = false) {
    const K = MINION[type], d = p ? 1 : -1, n = this.wave - 1, g = 1 + 0.032 * n + 0.0012 * Math.max(0, n - 26) ** 2;
    // 상대의 바깥 타워가 무너진 길에서는 더 힘차게 민다
    const free = !this.towers.find((t) => t.p !== p && t.lane === lane).alive ? 1.25 : 1;
    const hp = Math.round(K.hp * g * free);
    this.minions.push({ id: this.mid++, p, lane, type, r: K.r, rich, x: d * (HOME_X - 3.6 + this.rng() * 0.6), z: (lane - 1) * 3 + this.rng() * 0.8 - 0.4, yaw: (-d * Math.PI) / 2, hp, max: hp, dmg: K.dmg * (1 + 0.03 * n) * free, side: this.rng() * 2 - 1, cd: 0.3, atk: 0, to: -1, think: this.rng() * 0.25, vx: 0, vz: 0, mx: 0, mz: 0, stun: 0, root: 0, fz: 0, slow: 0, slowK: 0, frost: 0, frostT: 0, frostNo: 0 });
  }
  /** 이 길의 미니언이 향하는 곳까지의 지도: 그 길의 적 타워, 무너졌으면 가까운 쌍둥이 타워, 그다음은 본진 타워 */
  flow(p, lane) {
    const far = (t) => Math.abs(t.z - (lane - 1) * 4), up = this.towers.filter((q) => q.p !== p && q.alive), t = up.find((q) => q.lane === lane) || up.filter((q) => q.twin).sort((a, b) => far(a) - far(b))[0] || this.towers[(1 - p) * 4 + 3];
    return this.g.flow(t.id, t.x, t.z);
  }
  /** 미니언 하나의 걸음: 가까운 적을 때리고, 없으면 열린 다리를 따라간다. 다리가 끊겨 있으면 기다린다 */
  march(m, dt) {
    const K = MINION[m.type];
    this.chill(m, dt);
    if (m.life !== undefined && (m.life -= dt) <= 0) return (m.hp = 0), this.emit({ k: 'fade', id: m.id, x: m.x, z: m.z, p: m.p });
    if (m.cd > 0) m.cd -= dt;
    if (m.atk > 0) m.atk -= dt;
    if (m.stun > 0) return this.glide(m, dt, 0, 0);
    if ((m.think -= dt) <= 0) {
      m.think = 0.22 + this.rng() * 0.1;
      let best = null, bs = 1e9;
      const sight = m.type === 3 ? 7 : 5.4;
      for (const e of this.foes(m.p)) {
        if (e.beast && m.type !== 3) continue; // 미니언은 몬스터를 거들떠보지 않는다
        const d = dist(m, e) - e.r;
        if (K.reach > 3 && d < 6 && this.walled(m, e)) continue; // 엄폐물 너머로는 쏘지 않는다
        if (d < 1.6 || K.reach > 3 || m.reach > 3 ? false : !this.g.clear(m.x, m.z, e.x, e.z) && !e.tower) continue; // 끊긴 틈 너머는 넘보지 않는다
        if (d > sight || e.hp <= 0 || !this.open(e) || (e.unit && (e.inv > 0 || d > (m.type === 3 ? 7 : 3.9) || !this.sees(m.p, e)))) continue;
        const s = d + (e.unit ? (m.type === 3 || e.bully > 0 ? -2 : 2.2) : e.tower ? 1.2 : 0) - (e.id === m.to ? 0.7 : 0);
        if (s < bs) (bs = s), (best = e);
      }
      m.to = best ? best.id : -1;
    }
    const e = this.ent(m.to), shaky = this.nextOpen && this.g.bad(m.x, m.z) && this.g.isle(m.x, m.z) < 0; // 곧 무너질 다리 위에서는 싸우지 않고 섬으로 피한다
    let gx, gz, stop = 0.2;
    if (shaky) [gx, gz] = this.g.free(m.x, m.z);
    else if (e && e.hp > 0 && e.alive !== false) {
      const d = dist(m, e) - e.r - m.r, a = Math.atan2(e.x - m.x, e.z - m.z);
      if (d <= (m.reach || K.reach)) {
        m.yaw = dampAng(m.yaw, a, 14, dt);
        if (m.cd <= 0) {
          (m.cd = K.every * (0.95 + this.rng() * 0.1)), (m.atk = 0.3);
          if ((m.reach || K.reach) > 3) this.shoot({ p: m.p, by: m.owner ?? -1, kind: m.type === 3 ? 'star' : 'fire', x: m.x, z: m.z, yaw: a, sp: 10, dmg: m.dmg * (e.tower ? 0.7 : 1), to: e.id, src: m.id });
          else this.hurt(e, m.dmg * (e.tower ? 0.7 : 1), m.owner !== undefined ? this.units[m.owner] : null, 'minion', { from: m });
        }
        return this.glide(m, dt, 0, 0);
      }
      (gx = e.x), (gz = e.z);
    } else {
      if (m.type === 3) return this.glide(m, dt, 0, 0);
      if (!(m.look > 0) || m.ver !== this.g.ver) (m.look = 0.3 + this.rng() * 0.15), (m.ver = this.g.ver), (m.way = this.g.ahead(this.flow(m.p, m.lane), m.x, m.z, 4));
      m.look -= dt;
      if (!m.way) return this.glide(m, dt, 0, 0);
      // 여럿이 나란히 걷는다
      const a = Math.atan2(m.way[0] - m.x, m.way[1] - m.z);
      (gx = m.way[0] + Math.cos(a) * m.side * 0.7), (gz = m.way[1] - Math.sin(a) * m.side * 0.7);
    }
    const [mx, mz] = this.steer(m, gx, gz, stop, m.r);
    if (mx || mz) m.yaw = dampAng(m.yaw, Math.atan2(mx, mz), 8, dt);
    this.glide(m, dt, mx * K.speed, mz * K.speed);
  }
  /** 얼음과 느려짐의 시간 */
  chill(u, dt) {
    for (const k of ['stun', 'root', 'fz', 'slow', 'frostT', 'frostNo']) if (u[k] > 0) u[k] = Math.max(0, u[k] - dt);
    if (u.slow <= 0) u.slowK = 0;
    if (u.frostT <= 0) u.frost = 0;
  }
  glide(m, dt, vx, vz) {
    const k = m.root > 0 ? 0 : 1 - m.slowK;
    (m.mx = damp(m.mx, vx * k, 12, dt)), (m.mz = damp(m.mz, vz * k, 12, dt));
    (m.x += (m.mx + m.vx) * dt), (m.z += (m.mz + m.vz) * dt);
    const f = Math.exp(-7 * dt);
    (m.vx *= f), (m.vz *= f);
    this.collide(m);
  }

  // ------------------------------------------------ 타워
  guard(t, dt) {
    if (t.cd > 0) t.cd -= dt;
    const inR = (e) => e && e.hp > 0 && e.alive !== false && !(e.unit && (e.inv > 0 || e.hid)) && dist(t, e) < RULE.TOWER_R + e.r;
    let cur = this.ent(t.to);
    if (!inR(cur)) (cur = null), (t.to = -1), (t.ramp = 0);
    // 내 유닛을 때린 적 유닛이 사거리 안에 있으면 그쪽부터
    if (!cur || !cur.unit) {
      const bully = this.units.find((u) => u.p !== t.p && u.alive && u.bully > 0 && inR(u));
      if (bully) (cur = bully), (t.ramp = 0);
      else if (!cur) {
        let bs = 1e9;
        for (const e of this.foes(t.p)) {
          if (e.tower || e.beast || !inR(e)) continue;
          const s = dist(t, e) + (e.unit ? 20 : 0);
          if (s < bs) (bs = s), (cur = e);
        }
      }
      if (cur && cur.id !== t.to) (t.to = cur.id), (t.ramp = 0), cur.unit && this.emit({ k: 'aim', id: t.id, to: cur.id });
    }
    if (!cur || t.cd > 0) return;
    t.cd = RULE.TOWER_EVERY;
    // 미니언은 몇 번 맞으면 쓰러질지가 정해져 있고, 유닛은 맞을수록 더 아프다
    const dmg = cur.unit ? (RULE.TOWER_DMG + (RULE.TOWER_GROW * Math.min(this.age, 1500)) / 60) * (t.core ? 1.2 : 1) * (1 + 0.35 * Math.min(4, t.ramp)) : cur.max * [0.45, 0.72, 0.15, 0.5][cur.type];
    t.ramp++;
    this.shoot({ p: t.p, by: -1, kind: 'tower', x: t.x, z: t.z, sp: 15, dmg, to: cur.id, src: t.id });
    this.emit({ k: 'tshot', id: t.id });
  }

  // ------------------------------------------------ 유닛의 시간
  tick(u, dt) {
    const fast = this.over > 0 ? 2 : 1; // 과부하: 기다리는 시간이 절반
    for (const k of SKILL_KEYS) if (u.cds[k] > 0) u.cds[k] = Math.max(0, u.cds[k] - dt * fast);
    if (!u.alive) {
      if ((u.down -= dt) > 0) return;
      const { x, z } = u;
      Object.assign(u, this.freshUnit(), { hp: u.max, inv: 1 });
      this.home(u);
      return this.emit({ k: 'rise', id: u.id, x: u.x, z: u.z, x0: x, z0: z });
    }
    for (const k of ['inv', 'rest', 'loud', 'think', 'face', 'sil', 'rush', 'haste', 'crit', 'bully', 'veil', 'wait']) if (u[k] > 0) u[k] = Math.max(0, u[k] - dt);
    for (const k of ['shadeT', 'vorT', 'leapT', 'cloneT']) if (u[k] > 0) u[k] = Math.max(0, u[k] - dt * fast);
    if (u.empT > 0 && (u.empT -= dt) <= 0) u.emp = 0;
    if (u.titan > 0 && (u.titan -= dt) <= 0) this.shrink(u);
    this.chill(u, dt);
    // 스킬로 얻은 보호막은 시간이 다하면 사라진다
    if (u.shT > 0 && (u.shT -= dt) <= 0) (u.shield = 0), (u.shT = 0);
    u.calm += dt * fast;
    u.hp = Math.min(u.max, u.hp + u.max * this.boon(u.p, 2) * dt); // 균열의 강화: 체력 회복
    if (this.atHome(u)) u.hp = Math.min(u.max, u.hp + u.max * RULE.HOME * dt);
    else if (u.calm > RULE.REGEN_WAIT) u.hp = Math.min(u.max, u.hp + u.max * RULE.REGEN * dt);
    // 상대의 집에 발을 들이면 샘의 빛에 탄다
    if (this.atHome(u, 1 - u.p) && (u.burn -= dt) <= 0) {
      u.burn = 0.5;
      this.emit({ k: 'burn', id: u.id, p: 1 - u.p, x: u.x, z: u.z }), this.hurt(u, u.max * RULE.BURN, null, 'tower');
      if (!u.alive) return;
    }
    // 귀환
    if (u.rec > 0) {
      if (u.stun > 0) this.unrecall(u);
      else if ((u.rec += dt) >= RULE.RECALL) {
        const { x, z } = u;
        (u.rec = 0), (u.navT = 0), this.home(u);
        this.emit({ k: 'back', id: u.id, x: u.x, z: u.z, x0: r2(x), z0: r2(z) });
      }
    }
    const w = this.val(u, 'ward');
    if (w && u.calm > 5 && u.shT <= 0 && u.shield < u.max * w.k * 0.98) (u.shield = u.max * w.k), this.emit({ k: 'ward', id: u.id });
    // 유령 질주의 잔상
    const g = this.val(u, 'ghost');
    if (g || u.trail.length) {
      if (g && (u.trailT -= dt) <= 0 && Math.hypot(u.mx, u.mz) > 2) (u.trailT = 0.16), u.trail.push({ x: u.x, z: u.z, t: 1.3 });
      for (const q of u.trail) q.t -= dt;
      u.trail = u.trail.filter((q) => q.t > 0);
      if (g) for (const e of this.foes(u.p)) if (!e.tower && u.trail.some((q) => Math.hypot(e.x - q.x, e.z - q.z) < 0.85)) this.slowed(e, g.k, 0.5);
    }
    // 중력 와류
    const v = this.val(u, 'vortex');
    if (v && u.vorT <= 0 && u.veil <= 0) {
      const near = this.foes(u.p).filter((e) => !e.tower && dist(e, u) < 4.6);
      if (near.some((e) => e.unit) || near.length > 1) {
        u.vorT = v.cd;
        for (const e of near) {
          const d = dist(e, u), q = Math.max(0, d - 1.3) * 4.4;
          (e.vx += ((u.x - e.x) / (d || 1)) * q), (e.vz += ((u.z - e.z) / (d || 1)) * q);
          if (e.unit) this.slowed(e, 0.3, 0.6), this.unrecall(e);
        }
        this.emit({ k: 'pull', id: u.id, x: u.x, z: u.z });
      }
    }
  }
  /** p 의 집에 있는지 */
  atHome(u, p = u.p) { return Math.hypot(u.x - this.spring(p), u.z) < RULE.HOME_R; }
  slowed(e, k, t) { if (e.beast) k *= 0.5; if (k >= e.slowK) (e.slowK = k), (e.slow = Math.max(e.slow, t)); }
  /** 기절: 하던 일을 모두 멈춘다 */
  daze(e, t) {
    if (e.beast) t *= 0.35; // 몬스터는 쉽게 기절하지 않는다
    e.stun = Math.max(e.stun, t);
    if (e.unit) (e.atk = 0), (e.cast = null), (e.dash = null), this.unrecall(e), this.emit({ k: 'daze', id: e.id, x: e.x, z: e.z, t: r2(t) });
  }
  /** 보호막을 두른다 */
  cover(u, h, t) { (u.shield = Math.max(u.shT > 0 ? u.shield : 0, h * (1 + 0.05 * (u.lv - 1)))), (u.shT = Math.max(u.shT, t)), this.emit({ k: 'cover', id: u.id }); }
  recall(u) {
    if (u.rec > 0 || !u.alive || u.stun > 0 || u.cast || u.dash || u.hop || u.flurry || this.atHome(u)) return false;
    (u.rec = 0.001), (u.atk = 0);
    this.emit({ k: 'recall', id: u.id, x: u.x, z: u.z });
    return true;
  }
  unrecall(u) { if (u.rec > 0) (u.rec = 0), this.emit({ k: 'unrecall', id: u.id }); }
  hidden(u) { return u.hid; }
  /** 상대에게 보이지 않는지: 은신 중이거나, 달풀 속이거나, 암전 때 타워의 빛 바깥에 있을 때. 곁에 상대가 있거나 공격하면 드러난다 */
  lurks(u) {
    if (u.loud > 0) return false;
    const bush = BUSHES.some((b) => Math.hypot(u.x - b.x, u.z - b.z) < b.r);
    if (u.veil <= 0 && !bush && !(this.dark > 0 && !this.towers.some((t) => t.alive && dist(t, u) < RULE.TOWER_R))) return false;
    const r = u.veil > 0 ? 1.4 : bush ? RULE.SEEN : RULE.SEEN_DARK;
    return !this.live[1 - u.p].some((e) => !e.tower && !e.beast && dist(e, u) < r);
  }
  /** p 의 화면에 (x, z) 가 들어오는지. 화면은 영혼이 깃든 유닛을 따라다니고, 다른 아군이나 지도의 다른 곳을 들여다보는 동안에는 그곳에 가 있다.
      지도로 먼 곳을 볼 때는 곁에 아군이 있어야 보인다. 암전 때는 그 유닛과 타워의 빛이 닿는 곳만 */
  sight(p, x, z) {
    const s = this.side[p], L = s.look, [w, up, low] = RULE.SIGHT, team = L ? this.units.filter((u) => u.p === p && u.alive) : null;
    const eyes = !L ? [this.unit(p, s.sel)] : L.i >= 0 ? team.filter((u) => u.slot === L.i) : team;
    const holds = (c) => { const cz = clamp(c.z, 4 - ARENA.hd, ARENA.hd - 4); return Math.abs(x - clamp(c.x, 6 - ARENA.hw, ARENA.hw - 6)) <= w && z >= cz - up && z <= cz + low; };
    if ((L && L.i === undefined && !holds(L)) || !eyes.some(holds)) return false;
    return this.dark <= 0 || eyes.some((u) => Math.hypot(x - u.x, z - u.z) < RULE.SEEN_DARK) || this.towers.some((t) => t.alive && Math.hypot(x - t.x, z - t.z) < RULE.TOWER_R);
  }
  /** 집합: 영혼의 부름을 받은 유닛이면 모일 곳에 선 유닛을 돌려준다 */
  leader(u) {
    const s = this.side[u.p], q = s.rally > 0 && s.sel !== u.slot ? this.unit(u.p, s.sel) : null;
    return q && q.alive ? q : null;
  }
  /** 부름을 받고 달려가는 중인지 */
  rushing(u) { const q = this.leader(u); return !!q && (u.air > 0 || dist(u, q) > 5); }
  /** 유령 질주와 집합: 발밑에 땅이 없어도 3초까지 떠서 건넌다 */
  drifts(u) { return !!u.o && u.air < RULE.AIR && (this.lv(u, 'ghost') > 0 || (!!u.unit && this.rushing(u))); }
  /** 막힌 곳에서 밀어낸다. 부딪혔으면 true */
  collide(u) {
    let hit = false;
    const R0 = u.r || RULE.R;
    for (const o of this.solid) {
      const dx = u.x - o.x, dz = u.z - o.z, d = Math.hypot(dx, dz), m = o.r + R0;
      if (d < m) {
        const k = d > 1e-4 ? m / d : 0;
        if (k) (u.x = o.x + dx * k), (u.z = o.z + dz * k); else u.x += m;
        hit = true;
      }
    }
    for (const o of WALLS) {
      const dx = u.x - o.x, dz = u.z - o.z, px = o.hw + R0 - Math.abs(dx), pz = o.hd + R0 - Math.abs(dz);
      if (px > 0 && pz > 0) {
        if (px < pz) u.x = o.x + (dx < 0 ? -1 : 1) * (o.hw + R0); else u.z = o.z + (dz < 0 ? -1 : 1) * (o.hd + R0);
        hit = true;
      }
    }
    if (!this.drifts(u) && this.g.keep(u)) hit = true; // 섬과 다리의 가장자리
    return hit;
  }
  speed(u) {
    const r = u.rush > 0 && this.val(u, 'rush');
    return KINDS[u.k].speed * (1 + this.boon(u.p, 3)) * (1 + 0.004 * (u.lv - 1)) * (1 - u.slowK) * (r ? 1 + r.s : 1) * (u.haste > 0 ? 1.25 : 1) * (this.lv(u, 'ghost') ? (u.air > 0 ? 1.3 : 1.08) : 1) * (this.rushing(u) ? 1.6 : 1);
  }
  /** 사람이 걷게 할 수 있는 빠르기. 참가자의 화면이 제 유닛을 앞질러 그리는 데 쓴다 */
  stride(u) { return !u.alive || u.cast || u.dash || u.hop || u.flurry || u.stun > 0 || u.root > 0 ? 0 : r2(this.speed(u)); }
  /** (mx, mz) 쪽으로 움직인다. 밀려나는 힘과 도약을 더한다 */
  move(u, dt, mx, mz) {
    if (u.hop) {
      const h = u.hop;
      h.t += dt;
      const t = clamp(h.t / h.T);
      (u.x = mix(h.x0, h.x1, t)), (u.z = mix(h.z0, h.z1, t)), (u.mx = u.mz = u.vx = u.vz = 0);
      if (t >= 1) (u.hop = null), this.emit({ k: 'thud', id: u.id, x: u.x, z: u.z });
      return;
    }
    const l = Math.hypot(mx, mz);
    if (l > 1) (mx /= l), (mz /= l);
    if (u.stun > 0 || u.root > 0) mx = mz = 0;
    const k = this.speed(u);
    (u.mx = damp(u.mx, mx * k, 45, dt)), (u.mz = damp(u.mz, mz * k, 45, dt));
    (u.x += (u.mx + u.vx) * dt), (u.z += (u.mz + u.vz) * dt);
    if (this.g.on(u.x, u.z)) u.air = 0;
    else if (this.drifts(u)) u.air += dt;
    else if (!this.g.on(u.x, u.z, -0.7)) {
      // 떠 있을 힘이 다했다: 가장 가까운 섬으로 끌려간다
      const q = { x: u.x, z: u.z };
      this.g.keep(q, 0.8);
      return void (u.hop = { t: 0, T: 0.35, x0: u.x, z0: u.z, x1: q.x, z1: q.z });
    }
    this.collide(u);
    const f = Math.exp(-7 * dt);
    (u.vx *= f), (u.vz *= f);
  }
  /** 겹친 것끼리 밀어낸다. 유령 질주는 뚫고 지나간다 */
  settle() {
    const a = [...this.units.filter((u) => u.alive && u.dash <= 0 && !u.hop && !this.lv(u, 'ghost')), ...this.minions, ...this.beasts.filter((b) => !b.hop)], heft = (e) => (e.unit ? 1 : e.beast ? 9 : 0.45);
    for (let i = 0; i < a.length; i++)
      for (let j = i + 1; j < a.length; j++) {
        const u = a[i], v = a[j], dx = v.x - u.x, m = (u.r + v.r) * 0.95;
        if (dx > m || dx < -m) continue;
        const dz = v.z - u.z, d = Math.hypot(dx, dz);
        if (d >= m) continue;
        if (d < 1e-4) { u.x += 0.02; continue; }
        const wu = heft(u), wv = heft(v), k = ((m - d) / d) * 0.5, ku = (k * wv) / (wu + wv), kv = (k * wu) / (wu + wv);
        (u.x -= dx * ku), (u.z -= dz * ku), (v.x += dx * kv), (v.z += dz * kv);
      }
    for (const u of a) this.collide(u);
  }

  // ------------------------------------------------ 조작을 따라 움직이기
  drive(u, dt) {
    if (u.stun > 0 && u.atk > 0) this.hold(u);
    if (u.ammo < RULE.AMMO) u.ammo = Math.min(RULE.AMMO, u.ammo + (dt * this.pace(u)) / KINDS[u.k].load);
    if (u.hop) return this.move(u, dt, 0, 0);
    if (u.dash) return this.dashing(u, dt);
    if (u.flurry) return this.flurry(u, dt);
    if (u.cast) {
      u.yaw = dampAng(u.yaw, u.cast.yaw, 20, dt);
      if ((u.cast.t -= dt) <= 0) this.fire(u);
      return this.move(u, dt, 0, 0);
    }
    if (u.atk > 0 && (u.atk -= dt) <= 0) (u.atk = 0), this.strike(u);
    if (this.held(u) && !this.bot[u.p]) this.obey(u, dt);
    else Brain.drive(this, u, dt);
  }
  /** 사람의 조작을 따른다: 누르는 쪽으로 걸으면서, 클릭 한 번에 한 발씩 겨눈 쪽으로 때린다. 적이 없어도 나간다 */
  obey(u, dt) {
    const s = this.side[u.p], [mx, mz] = s.dir, go = mx || mz;
    if (go && u.rec > 0) this.unrecall(u);
    if (s.ease > 0 && (s.ease -= dt) <= 0) s.fire = 0;
    if (s.fire && this.attack(u, s.aim)) s.fire = s.ease = 0;
    if (u.cast || u.dash) return this.move(u, dt, 0, 0);
    if (s.fire) u.way = s.aim;
    if (u.stun <= 0) {
      if (s.fire || u.atk > 0 || u.face > 0) u.yaw = dampAng(u.yaw, u.way, 26, dt);
      else if (go && u.root <= 0) u.yaw = dampAng(u.yaw, Math.atan2(mx, mz), 18, dt);
    }
    this.move(u, dt, mx, mz);
  }
  /** (gx, gz) 로 가는 길에서 지금 향할 방향. 길 찾기는 가끔만 하고, 다리가 바뀌면 바로 다시 찾는다 */
  head(u, gx, gz, dt, stop = 0.15) {
    if (!(u.navT > 0) || u.ver !== this.g.ver || Math.hypot(gx - u.ngx, gz - u.ngz) > 1.2) Brain.route(this, u, gx, gz);
    u.navT -= dt;
    return u.via ? this.steer(u, u.nx, u.nz, 0.1) : this.steer(u, gx, gz, stop);
  }
  /** 두 자리 사이에 엄폐물이 있는지 */
  walled(a, b) { return wallAt(a.x, a.z, b.x, b.z) < 2; }
  /** 때릴 수 있는 상대인지 */
  fair(u, e) { return !!e && e.p !== u.p && e.hp > 0 && e.alive !== false && this.open(e) && !(e.unit && (e.inv > 0 || !this.sees(u.p, e))); }

  // ------------------------------------------------ 기본 공격
  ranged(u) { return !!KINDS[u.k].range || this.lv(u, 'sniper') > 0; }
  /** 공격이 닿는 거리 (상대의 가장자리까지) */
  range(u) {
    const K = KINDS[u.k], s = this.val(u, 'sniper');
    return K.range ? K.range * (1 + (s ? s.k : 0)) : s ? 3.6 * (1 + s.k) : K.reach;
  }
  pace(u) {
    const r = u.rush > 0 && this.val(u, 'rush'), s = this.val(u, 'siege');
    let k = 1 + KINDS[u.k].haste * (u.lv - 1) + (r ? r.a : 0);
    if (this.lv(u, 'sniper')) k *= 0.85;
    if (s) { const t = this.towers.find((q) => q.alive && q.p !== u.p && dist(q, u) < this.range(u) + 4); if (t && this.covered(t)) k *= 1 + s.a; }
    return k;
  }
  /** 이 타워 곁에 때리는 쪽의 미니언이 있는지. 없으면 타워는 피해를 덜 받는다 */
  covered(t) { return this.minions.some((m) => m.p !== t.p && m.type !== 3 && dist(m, t) < RULE.TOWER_R + 0.6); }
  /** 막 시작한 공격을 거둔다. 쓰려던 탄은 돌아온다 */
  hold(u) { (u.atk = 0), (u.wait = Math.min(u.wait, 0.1)), (u.ammo = Math.min(RULE.AMMO, u.ammo + 1)); }
  /** way 쪽으로 공격을 시작한다. 겨눌 적이 없어도 된다 */
  attack(u, way, auto) {
    if (u.ammo < 1 || u.atk > 0 || u.wait > 0 || u.stun > 0 || u.dash || u.hop || u.cast || u.air > 0 || !u.alive) return false;
    const K = KINDS[u.k], n = this.pace(u);
    this.unrecall(u);
    // 그림자 밟기: 가장 약해진 적의 등 뒤로
    const sh = this.val(u, 'shade');
    if (sh && u.shadeT <= 0 && u.root <= 0) {
      const list = this.units.filter((q) => q.p !== u.p && q.alive && q.inv <= 0 && !q.hop && dist(q, u) < 7 && this.sees(u.p, q) && !(this.peril(u, q.x, q.z) && q.hp > this.power(u) * 2.4)).sort((a, b) => a.hp / a.max - b.hp / b.max);
      if (list.length) { const e = list[0]; (u.shadeT = sh.cd), this.blink(u, e.x - Math.sin(e.yaw) * 1.15, e.z - Math.cos(e.yaw) * 1.15, 'shade'), (u.crit = 1.2), (way = Math.atan2(e.x - u.x, e.z - u.z)); }
    }
    const c = (u.step = (u.step + 1) % K.acts.length);
    (u.yaw = u.way = way), (u.atk = K.hit / n), (u.wait = K.gap / Math.sqrt(n)), (u.face = u.atk + 0.22), u.ammo--;
    (u.loud = 0.9), (u.veil = 0), u.pushN++;
    if (auto) u.wait += (0.03 + this.rng() * 0.22) / this.skill[u.p];
    this.emit({ k: 'slash', id: u.id, x: u.x, z: u.z, yaw: u.yaw, c, t: r2(u.atk), far: this.ranged(u) ? 1 : 0 });
    return true;
  }
  /** 휘두른 칼이 지나가거나 투사체가 손을 떠나는 순간 */
  strike(u) {
    const K = KINDS[u.k], way = u.way, push = this.val(u, 'push'), sn = this.val(u, 'sniper');
    if (push && u.pushN >= push.n) {
      const near = this.sector(u, way, 3.9, 0.95);
      if (near.length) {
        u.pushN = 0;
        for (const q of near) (q.vx += Math.sin(way) * 17), (q.vz += Math.cos(way) * 17), (q.atk = 0), q.unit && this.unrecall(q), this.hurt(q, push.d * this.grow(u), u, 'push');
        this.emit({ k: 'push', id: u.id, x: u.x, z: u.z, yaw: way });
      }
    }
    const dmg = this.power(u);
    if (!this.ranged(u)) return this.sweep(u, way, dmg);
    // 곧게 날아가 처음 닿은 적에게 맞는다. 옆으로 비키면 빗나간다
    this.shoot({ p: u.p, by: u.id, kind: K.range ? K.shot : 'wave', x: u.x + Math.sin(way) * 0.5, z: u.z + Math.cos(way) * 0.5, yaw: way, sp: (K.fly || 15) * (sn ? 1.4 : 1), w: K.wide || 0.55, far: this.range(u) - 0.2, dmg: dmg * (K.range ? 1 : 0.85), main: true });
  }
  /** 칼이 앞을 휩쓴다: 가장 잘 겨눈 적은 온전히, 함께 닿은 적은 조금 다친다 */
  sweep(u, way, dmg) {
    const R0 = this.range(u) + 0.2, list = [];
    let shut = false;
    for (const e of this.foes(u.p)) {
      const d = dist(u, e);
      if (e.hp <= 0 || d - e.r > R0 || (e.unit && (e.inv > 0 || e.hop))) continue;
      const a = Math.max(0, Math.abs(angDiff(way, Math.atan2(e.x - u.x, e.z - u.z))) - Math.asin(Math.min(1, e.r / (d || 0.01))));
      if ((a > RULE.ARC && d > 0.7) || this.walled(u, e)) continue;
      if (!this.open(e)) shut = true; else list.push([a * 1.6 + (d - e.r) * 0.35 - (e.unit ? 0.6 : e.tower ? 0.3 : 0), e]);
    }
    if (!list.length) return void (shut && this.shutOut(u));
    list.sort((a, b) => a[0] - b[0]);
    this.land(u, list[0][1], dmg, { melee: true, first: true });
    for (const [, e] of list.slice(1)) if (!e.tower) this.hurt(e, dmg * RULE.CLEAVE, u, 'atk', { melee: true });
  }
  /** 아직 열리지 않은 본진 타워를 쳤다 */
  shutOut(u) {
    const s = this.side[u.p];
    if (this.bot[u.p] || !this.held(u) || s.told > this.age) return;
    (s.told = this.age + 5), this.emit({ k: 'no', why: this.towers.some((t) => t.p !== u.p && t.lane >= 0 && !t.alive) ? '쌍둥이 타워를 모두 부숴야 본진 타워를 칠 수 있습니다' : '바깥 타워를 하나 부숴야 본진의 타워를 칠 수 있습니다' }, u.p);
  }
  /** 기본 공격이 맞았을 때: 낀 구슬들이 차례로 힘을 낸다 */
  land(u, e, dmg, o = {}) {
    let d = dmg;
    const K = KINDS[u.k], g = this.val(u, 'giant'), s = this.val(u, 'siege'), gr = this.grow(u);
    if (u.emp > 0) (d += u.emp * (e.tower ? 0.5 : 1)), (u.emp = 0), (o.big = true);
    if (g) d += e.tower ? g.t * gr : Math.min(e.hp * g.k, e.unit ? 1e9 : 900);
    if (s && e.tower) d *= 1 + s.k;
    if (K.back && e.unit && Math.abs(angDiff(e.yaw, Math.atan2(e.x - u.x, e.z - u.z))) < 1.1) d *= K.back;
    const crit = u.crit > 0;
    if (crit) (d *= 1.6), (u.crit = 0);
    const hx = e.x, hz = e.z;
    (u.foe = e.id), (u.foeT = this.age);
    if (!this.hurt(e, d, u, 'atk', { melee: o.melee, crit, big: o.big || crit })) return;
    const ch = this.val(u, 'chain');
    if (ch) {
      const hit = [e], pts = [[hx, hz]];
      let at = { x: hx, z: hz };
      for (let i = 0; i < 3; i++) {
        const best = this.other(u.p, at, 3.6, hit);
        if (!best) break;
        hit.push(best), pts.push([best.x, best.z]), (at = { x: best.x, z: best.z });
      }
      if (pts.length > 1) {
        this.emit({ k: 'zap', id: u.id, pts: pts.map((q) => q.map((v) => Math.round(v * 10) / 10)) });
        for (const q of hit.slice(1)) this.hurt(q, dmg * ch.k, u, 'zap');
      }
    }
    const bo = this.val(u, 'bounce');
    if (bo) this.skip(u, e, dmg * bo.k, 2, bo.k);
    const ht = this.val(u, 'heat');
    if (ht) {
      if (u.heatId === e.id) u.heatN++; else (u.heatId = e.id), (u.heatN = 1);
      if (u.heatN >= 3) {
        u.heatN = 0;
        this.emit({ k: 'heat', id: u.id, x: hx, z: hz });
        for (const q of this.foes(u.p)) if (dist(q, { x: hx, z: hz }) < 2.4 + q.r && this.open(q) && !this.walled({ x: hx, z: hz }, q)) this.hurt(q, ht.d * gr, u, 'heat');
      }
    }
    if (e.hp <= 0 || e.tower) return;
    const fr = this.val(u, 'frost');
    if (fr) {
      this.slowed(e, fr.k, 1.5);
      if (e.frostNo <= 0) {
        (e.frost = Math.min(3, e.frost + 1)), (e.frostT = 3);
        if (e.frost >= 3) (e.frost = 0), (e.frostNo = fr.t + 5), (e.fz = fr.t), this.daze(e, fr.t), this.emit({ k: 'freeze', id: e.id, x: e.x, z: e.z });
      }
    }
    const hu = this.val(u, 'hush');
    if (hu && e.unit && !(u.hush[e.id] > this.age)) {
      u.hush[e.id] = this.age + hu.cd / (this.over > 0 ? 2 : 1);
      if (e.o.length) (e.sil = 3), this.emit({ k: 'hush', id: e.id, x: e.x, z: e.z });
    }
  }
  /** 목록에 없는 가장 가까운 적 */
  other(p, at, r, but) { // 엄폐물 너머로는 튀지 않는다
    let best = null, bd = r;
    for (const q of this.foes(p)) if (!but.includes(q) && q.hp > 0 && this.open(q) && !(q.unit && (q.hop || q.inv > 0 || !this.sees(p, q))) && dist(q, at) - q.r < bd && !this.walled(at, q)) (bd = dist(q, at) - q.r), (best = q);
    return best;
  }
  /** 도탄: 맞은 적에게서 가장 가까운 다른 적으로 튄다 */
  skip(u, from, dmg, n, k) {
    const e = n > 0 && this.other(u.p, from, 5, [from]);
    if (!e) return;
    this.emit({ k: 'ping', x: from.x, z: from.z, p: u.p });
    this.shoot({ p: u.p, by: u.id, kind: 'mini', x: from.x, z: from.z, sp: 15 + 4 * (2 - n), dmg, to: e.id, skip: n - 1, k });
  }

  // ------------------------------------------------ 스킬
  /** 스킬을 쓴다. at = {x, z}. 썼으면 true, 지금 쓸 수 없으면 false */
  cast(u, k, at) {
    const id = KINDS[u.k].id, Q = SKILLS[id][k], l = u.sk[k];
    if (!Q || !u.alive || l < 1 || u.cds[k] > 0 || u.stun > 0 || u.hop || u.dash || u.cast || u.flurry || (Q.move && u.root > 0)) return false;
    let x = Number.isFinite(at.x) ? at.x : u.x, z = Number.isFinite(at.z) ? at.z : u.z;
    let dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz);
    if (d < 0.05) (dx = Math.sin(u.yaw)), (dz = Math.cos(u.yaw)), (d = 1);
    if (Q.type === 'spot' && d > Q.range) (x = u.x + (dx / d) * Q.range), (z = u.z + (dz / d) * Q.range);
    const yaw = Math.atan2(dx, dz), turn = Q.type !== 'self';
    this.unrecall(u);
    if (u.atk > 0) this.hold(u);
    (u.cds[k] = Q.cd[l - 1]), (u.calm = 0);
    (u.veil = 0), (u.loud = Math.max(u.loud, 0.8));
    (u.cast = { k, l, x, z, yaw: turn ? yaw : u.yaw, t: Q.cast });
    if (turn) u.yaw = yaw;
    this.emit({ k: 'cast', id: u.id, s: k, x: u.x, z: u.z, yaw: u.cast.yaw, tx: r2(x), tz: r2(z), t: Q.cast });
    if (!Q.cast) this.fire(u);
    return true;
  }
  /** 힘을 모으기를 마쳤다 */
  fire(u) {
    const c = u.cast, id = KINDS[u.k].id;
    u.cast = null;
    this.emit({ k: 'fire', id: u.id, s: c.k, x: u.x, z: u.z, yaw: c.yaw, tx: r2(c.x), tz: r2(c.z) });
    SKILLS[id][c.k].go(this, u, c, skillVal(id, c.k, c.l, this.power(u)));
  }
  /** 앞쪽 부채꼴 안의 적 (타워는 뺀다) */
  sector(u, yaw, r, arc) {
    return this.foes(u.p).filter((e) => { const d = dist(u, e); return !e.tower && e.hp > 0 && d < r + e.r && (d < 0.8 || Math.abs(angDiff(yaw, Math.atan2(e.x - u.x, e.z - u.z))) < arc) && !(e.unit && (e.hop || e.inv > 0)) && !this.walled(u, e); });
  }
  /** 곧은 줄 위의 적 */
  strip(u, yaw, far, w) {
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    return this.foes(u.p).filter((e) => { const dx = e.x - u.x, dz = e.z - u.z, a = dx * sx + dz * cz; return !e.tower && e.hp > 0 && a > -0.3 && a < far + e.r && Math.abs(dx * cz - dz * sx) < w + e.r && !(e.unit && (e.hop || e.inv > 0)) && !this.walled(u, e); });
  }
  /** 둥근 자리의 적 모두에게 */
  blast(u, x, z, r, dmg, o = {}) {
    for (const e of [...this.foes(u.p)]) {
      if (e.tower || e === o.but || e.hp <= 0 || Math.hypot(e.x - x, e.z - z) > r + e.r || this.walled({ x, z }, e) || !this.hurt(e, dmg, u, 'skill', { big: o.big })) continue;
      if (e.hp <= 0) continue;
      if (o.stun) this.daze(e, o.stun);
      if (o.root) (e.root = Math.max(e.root || 0, o.root)), e.unit && this.unrecall(e), this.emit({ k: 'root', id: e.id, x: e.x, z: e.z, t: o.root });
      if (o.slow) this.slowed(e, o.slow, o.slowT);
    }
  }
  /** t 초 뒤에 일어날 일을 바닥에 예고한다 */
  zone(u, x, z, r, t, f) {
    this.zones.push({ t, f });
    this.emit({ k: 'zone', p: u.p, x, z, r, t });
  }
  /** 곧게 날아가는 스킬. on 이 true 를 돌려주면 거기서 멈춘다 */
  fling(u, yaw, o) { this.shoot({ p: u.p, by: u.id, x: u.x + Math.sin(yaw) * 0.6, z: u.z + Math.cos(yaw) * 0.6, yaw, ...o }); }
  /** 돌진: w 안에 든 적마다 on 을 부른다 */
  lunge(u, yaw, far, sp, w, on) { (u.dash = { dx: Math.sin(yaw), dz: Math.cos(yaw), left: far, sp, w, on, hit: [] }), (u.yaw = yaw), (u.mx = u.mz = u.vx = u.vz = 0); }
  dashing(u, dt) {
    const q = u.dash, s = Math.min(q.left, q.sp * dt);
    (u.x += q.dx * s), (u.z += q.dz * s), (q.left -= s);
    const wall = this.collide(u);
    u.air = this.g.on(u.x, u.z) ? 0 : u.air + dt; // 유령 질주를 낀 채 돌진하면 틈 위에 떠 있을 수 있다
    if (q.on) for (const e of [...this.foes(u.p)]) {
      if (e.tower || q.hit.includes(e) || e.hp <= 0 || dist(u, e) > q.w + e.r + 0.15 || this.walled(u, e) || (e.unit && (e.inv > 0 || e.hop))) continue;
      q.hit.push(e);
      if (q.on(e)) (q.left = 0), (q.miss = null);
    }
    if (q.left <= 0.001 || (wall && s > 0.05 && !this.g.on(u.x + q.dx * 0.8, u.z + q.dz * 0.8))) (u.dash = null), (u.navT = 0), q.miss?.();
  }
  /** 순간이동. 끊긴 다리 너머에도 건너간다 */
  blink(u, x, z, kind) {
    const q = { x, z, r: RULE.R }, x0 = r2(u.x), z0 = r2(u.z);
    this.collide(q);
    if (this.g.bad(q.x, q.z)) [q.x, q.z] = this.g.free(q.x, q.z);
    (u.x = q.x), (u.z = q.z), (u.vx = u.vz = u.mx = u.mz = 0), (u.navT = 0), (u.air = 0);
    this.collide(u);
    this.emit({ k: kind, id: u.id, x0, z0, x: u.x, z: u.z });
  }
  /** 천 개의 잔광: 적의 곁을 오가며 벤다 */
  flurry(u, dt) {
    const f = u.flurry, e = this.ent(f.id);
    u.inv = Math.max(u.inv, 0.15);
    if ((f.t -= dt) > 0) return this.move(u, dt, 0, 0);
    if (!e || !e.alive || e.hp <= 0 || f.n <= 0 || dist(u, e) > 11) return (u.flurry = null), this.move(u, dt, 0, 0);
    const a = f.n * 2.51 + u.wob, x = e.x + Math.sin(a) * 1.35, z = e.z + Math.cos(a) * 1.35;
    (f.t = 0.2), f.n--;
    this.blink(u, x, z, 'cut');
    u.yaw = Math.atan2(e.x - u.x, e.z - u.z);
    this.hurt(e, f.d, u, 'skill', { big: true });
    const q = this.other(u.p, e, 2.6, [e]);
    if (q && !q.tower) this.hurt(q, f.d * 0.6, u, 'skill');
  }

  // ------------------------------------------------ 투사체
  /** to 가 있으면 끝까지 따라가고, 없으면 곧게 날아간다. 엄폐물에 닿으면 거기서 막힌다. 높은 데서 쏘는 타워의 빛만 넘어간다 */
  shoot(o) {
    const u = o.by >= 0 && o.to === undefined ? this.units[o.by] : null, t = u ? wallAt(u.x, u.z, o.x, o.z) : 2;
    if (t < 2) (o.x = mix(u.x, o.x, t)), (o.z = mix(u.z, o.z, t)); // 벽에 붙어서 쏘면 벽 앞에서 막힌다
    this.shots.push({ id: this.sid++, far: 99, gone: 0, hit: [], w: 0.4, yaw: 0, ...o });
    if (this.sid > 60000) this.sid = 1;
  }
  fly(dt) {
    const keep = [];
    for (const s of this.shots) {
      const u = s.by >= 0 ? this.units[s.by] : null, k = s.sp * dt;
      let live = true;
      if (s.to !== undefined) {
        const e = this.ent(s.to);
        if (!e || e.hp <= 0 || e.alive === false) live = false;
        else {
          const d = dist(s, e);
          s.yaw = Math.atan2(e.x - s.x, e.z - s.z);
          if (d - e.r * 0.6 <= k + 0.15) {
            live = false;
            (s.x = e.x), (s.z = e.z);
            if (s.skip !== undefined) this.hurt(e, s.dmg, u, 'atk'), this.skip(u, e, s.dmg * s.k, s.skip, s.k);
            else this.hurt(e, s.dmg, u, s.kind === 'tower' ? 'tower' : 'minion', { from: this.ent(s.src) });
          } else {
            const nx = s.x + Math.sin(s.yaw) * k, nz = s.z + Math.cos(s.yaw) * k;
            if (s.kind !== 'tower' && wallAt(s.x, s.z, nx, nz) < 2) (live = false), this.emit({ k: 'chip', x: s.x, z: s.z, p: s.p });
            (s.x = nx), (s.z = nz);
          }
        }
      } else {
        if (s.home) s.yaw = Math.atan2(u.x - s.x, u.z - s.z);
        const nx = s.x + Math.sin(s.yaw) * k, nz = s.z + Math.cos(s.yaw) * k, stop = wallAt(s.x, s.z, nx, nz), f = Math.min(1, stop);
        (s.x = mix(s.x, nx, f)), (s.z = mix(s.z, nz, f)), (s.gone += k);
        for (const q of this.foes(s.p)) {
          if (s.main) { // 기본 공격은 타워에도 맞는다
            if (q.hp <= 0 || q.alive === false || (q.unit && (q.hop || q.inv > 0)) || dist(s, q) > q.r + s.w || this.walled(s, q)) continue;
            live = false;
            if (this.open(q)) this.land(u, q, s.dmg, { first: true }); else this.shutOut(u);
            this.emit({ k: s.kind === 'orb' ? 'puff' : 'chip', x: s.x, z: s.z, p: s.p });
            break;
          }
          if (q.tower || q.hp <= 0 || s.hit.includes(q.id) || (s.unit && !q.unit && !q.beast) || (q.unit && (q.hop || q.inv > 0)) || dist(s, q) > q.r + s.w || this.walled(s, q)) continue;
          s.hit.push(q.id);
          if (s.on(q, s)) { live = false; break; }
        }
        if (live && stop < 2) { if (s.back && !s.home) (s.home = true), (s.hit = []), (s.gone = 0); else (live = false), s.miss?.(); this.emit({ k: 'chip', x: s.x, z: s.z, p: s.p }); } // 엄폐물에 부딪혔다
        else if (live && s.home) { if (!u.alive || dist(s, u) < 0.7 || s.gone > 30) live = false; }
        else if (live && s.gone > s.far) { if (s.back) (s.home = true), (s.hit = []), (s.gone = 0); else (live = false), s.miss?.(), this.emit({ k: 'chip', x: s.x, z: s.z, p: s.p }); }
      }
      if (live) keep.push(s);
    }
    this.shots = keep;
  }

  // ------------------------------------------------ 피해
  /** by = 때린 유닛(미니언과 타워면 null). 실제로 닿았으면 true */
  hurt(e, amount, by, kind, o = {}) {
    if (this.phase !== 'fight' || e.hp <= 0 || e.alive === false) return false;
    let d = by ? amount * this.might[by.p] * (1 + this.boon(by.p, 1)) : amount, stop = 0;
    if (e.beast && by && by.unit) (e.calm = 0), (e.lastBy = by.id), (e.by[by.id] = this.age);
    if (e.tower) {
      if (!this.open(e)) return false;
      if (!this.covered(e)) d *= RULE.BARE;
      d *= 1 + RULE.WANE * Math.max(0, this.age - RULE.LATE) / 60; // 밤이 깊을수록 타워가 약해진다
      d *= RULE.FIRM + (1 - RULE.FIRM) * clamp(this.age / RULE.EARLY); // 처음 5분은 타워가 단단하다. 1분 만에 몰려가 부수지 못한다
      if (e.shield > 0) (stop = Math.min(e.shield, d)), (e.shield -= stop), (d -= stop);
    }
    if (e.unit) {
      if (e.inv > 0 || e.hop) return false;
      if (kind === 'minion' && !by) d *= RULE.NIP; // 미니언의 칼은 유닛에게는 가볍다
      d *= 1 - this.boon(e.p, 0);
      const th = this.val(e, 'thorn');
      if (th) {
        d *= 1 - th.k;
        const src = by && o.melee ? by : o.from && o.from.beast ? (o.melee ? o.from : null) : o.from && o.from.type !== undefined && kind === 'minion' && dist(o.from, e) < 2.5 ? o.from : null;
        if (src && kind !== 'thorn') this.hurt(src, amount * th.r, e, 'thorn');
      }
      if (e.shield > 0) {
        stop = Math.min(e.shield, d);
        (e.shield -= stop), (d -= stop);
        if (e.shield <= 0.5) (e.shield = 0), (e.shT = 0), this.emit({ k: 'crack', id: e.id, x: e.x, z: e.z });
      }
      (e.calm = 0), this.unrecall(e);
      if (by || kind === 'tower' || kind === 'beast') (e.loud = Math.max(e.loud, 0.5)), (e.veil = by ? Math.min(e.veil, 0.6) : e.veil);
      if (by && by.unit) (by.bully = 2), (e.lastBy = by.id), (e.lastT = this.age), (e.by[by.id] = this.age);
    }
    const was = e.hp;
    d = Math.max(d, 0);
    let left = e.hp - d;
    const wi = e.unit && left <= 0 && !e.willed && this.val(e, 'will');
    if (wi) (left = 1), (e.willed = true), (e.inv = wi.t), this.emit({ k: 'will', id: e.id, x: e.x, z: e.z, t: wi.t });
    e.hp = Math.max(0, left);
    const did = was - e.hp;
    if (by && by.unit && by.alive) {
      const dr = kind !== 'thorn' && this.val(by, 'drain');
      if (dr && did > 0) by.hp = Math.min(by.max, by.hp + did * dr.k * (e.tower ? 0.5 : 1));
      by.calm = 0;
    }
    if (e.unit || by) this.emit({ k: 'hit', id: e.id, by: by ? by.id : -1, d: Math.round(did), stop: Math.round(stop), x: e.x, z: e.z, kind, big: o.big ? 1 : 0, crit: o.crit ? 1 : 0 });
    if (e.hp <= 0) this.slain(e, by, kind);
    else if (e.unit) this.wounded(e, was);
    return true;
  }
  /** 다쳤을 때 깨어나는 구슬들 */
  wounded(e, was) {
    const lp = this.val(e, 'leap'), cl = this.val(e, 'clone');
    if (cl && e.cloneT <= 0 && was > e.max * 0.5 && e.hp <= e.max * 0.5) {
      e.cloneT = 20;
      const K = KINDS[e.k], a = e.yaw + 1.6, hp = Math.round(e.max * 0.3);
      this.minions.push({ id: this.mid++, p: e.p, lane: 1, type: 3, k: e.k, owner: e.id, r: 0.42, x: e.x + Math.sin(a) * 0.9, z: e.z + Math.cos(a) * 0.9, yaw: e.yaw, hp, max: hp, dmg: this.power(e) * cl.k, reach: K.range ? 6 : 1.3, root: 0, life: 5, i: 1, side: 0, cd: 0.2, atk: 0, to: -1, think: 0, vx: 0, vz: 0, mx: 0, mz: 0, stun: 0, fz: 0, slow: 0, slowK: 0, frost: 0, frostT: 0, frostNo: 0 });
      this.emit({ k: 'clone', id: e.id, x: e.x, z: e.z });
    }
    if (lp && e.leapT <= 0 && e.hp <= e.max * 0.35 && e.fz <= 0) {
      const t = this.towers.filter((q) => q.alive && q.p === e.p).sort((a, b) => dist(a, e) - dist(b, e))[0];
      if (!t) return;
      const d = dist(t, e), k = Math.min(1, 8.5 / (d || 1)) * (d < 3 ? 0 : 1), [x1, z1] = d < 3 ? [e.x, e.z] : this.g.free(e.x + (t.x - e.x) * k, e.z + (t.z - e.z) * k);
      if (d < 3) return;
      (e.leapT = lp.cd), (e.hop = { t: 0, T: 0.42, x0: e.x, z0: e.z, x1, z1 }), (e.atk = 0), (e.stun = 0), (e.cast = null), (e.dash = null), (e.flurry = null);
      this.emit({ k: 'hop', id: e.id, x: e.x, z: e.z, x1: Math.round(x1 * 10) / 10, z1: Math.round(z1 * 10) / 10 });
    }
  }
  /** 쓰러졌다 */
  slain(e, by, kind) {
    const s = by ? this.side[by.p] : null, r = by && this.val(by, 'rush');
    if (e.unit) {
      const T = RULE.DOWN + RULE.DOWN_LV * e.lv + (RULE.DOWN_LATE * Math.max(0, this.age - 600)) / 60;
      if (e.titan > 0) this.shrink(e);
      if (!by && this.age - e.lastT < 12 && e.lastBy >= 0) by = this.units[e.lastBy]; // 타워나 추락으로 쓰러져도 마지막으로 때린 유닛의 몫
      const foe = 1 - e.p, helpers = this.units.filter((q) => q.p === foe && q !== by && this.age - (e.by[q.id] ?? -99) < 10);
      Object.assign(e, { alive: false, down: T, hp: 0, atk: 0, cast: null, dash: null, hop: null, flurry: null, rec: 0, trail: [], by: {} });
      this.side[foe].kills++, e.kda[1]++;
      for (const q of helpers) q.kda[2]++;
      if (by) {
        const n = RULE.KILL + 4 * e.lv + RULE.STREAK * Math.min(5, Math.max(0, e.streak - 1));
        by.kda[0]++, by.streak++, this.pay(by.p, n, e.x, e.z, 'kill', by);
      }
      e.streak = 0;
      this.reap(foe, e.x, e.z, 55 + 18 * e.lv, by, helpers);
      this.emit({ k: 'die', id: e.id, by: by ? by.id : -1, x: e.x, z: e.z, yaw: e.yaw, fall: kind === 'fall' ? 1 : 0, void: kind === 'beast' && !by ? 1 : 0 });
      this.relist();
    } else if (e.beast) this.felled(e, by);
    else if (e.tower) {
      e.alive = false;
      this.relist();
      this.emit({ k: 'fall', id: e.id, p: e.p, core: e.core ? 1 : 0, twin: e.twin ? 1 : 0, lane: e.lane, x: e.x, z: e.z });
      if (e.core) return this.finish(1 - e.p, 'core');
      this.pay(1 - e.p, RULE.TOWER_GOLD, e.x, e.z, 'tower', by);
      for (const u of this.units) if (u.p !== e.p) this.learn(u, u === by ? 220 : 90);
    } else {
      const K = MINION[e.type];
      if (by && K.gold) {
        const h = this.val(by, 'gold');
        by.cs++, s.sel === by.slot && s.last++;
        this.pay(by.p, Math.round(K.gold * (1 + (h ? h.k : 0)) * (e.rich ? 2 : 1)), e.x, e.z, h || e.rich ? 'rich' : 'minion', by);
      }
      if (K.xp) this.reap(1 - e.p, e.x, e.z, K.xp, by);
      this.emit({ k: 'mdie', id: e.id, p: e.p, type: e.type, x: e.x, z: e.z, by: by ? by.id : -1 });
    }
    if (r && !e.tower) (by.rush = 3), this.emit({ k: 'rush', id: by.id });
  }
  /** 금화는 한편의 지갑에 들어간다. by = 벌어 온 유닛 */
  pay(p, n, x, z, why, by = null) {
    const s = this.side[p];
    (s.gold += n), (s.earned += n), by && (by.earned += n);
    this.emit({ k: 'gold', id: by ? by.id : -1, n, x, z, why }, p);
  }
  finish(win, why) {
    if (this.phase !== 'fight') return;
    (this.phase = 'over'), (this.clock = why === 'core' ? RULE.FINALE : RULE.OVER), (this.win = win); // 본대 타워가 무너지는 장면을 다 보여 준 뒤에 결과로 넘어간다
    this.emit({ k: 'over', win, why, stat: this.side.map((s, p) => ({ kills: s.kills, last: s.last, gold: Math.round(s.earned), drawn: s.drawn, tow: this.towers.filter((t) => t.p !== p && !t.alive).length })) });
  }

  // ------------------------------------------------ 조작과 상점
  /** 지금 구슬을 다룰 수 있는지: 영혼이 깃든 유닛이 집에 있어야 한다 */
  shop(p) { const s = this.side[p], u = this.unit(p, s.sel); return s.fly <= 0 && u.alive && this.atHome(u); }
  act(p, a) {
    const s = this.side[p], u = this.unit(p, s.sel), no = (why) => this.emit({ k: 'no', why }, p), here = s.fly <= 0 && u.alive;
    const at = Number.isFinite(a.x) && Number.isFinite(a.z) ? { x: clamp(a.x, -ARENA.hw, ARENA.hw), z: clamp(a.z, -ARENA.hd, ARENA.hd) } : null;
    switch (a.t) {
      case 'dir': { // 걷는 쪽. 다른 말이 올 때까지 이어진다
        const x = +a.mx || 0, z = +a.mz || 0, l = Math.hypot(x, z);
        return void (s.dir = l > 0.01 ? [x / Math.max(1, l), z / Math.max(1, l)] : [0, 0]);
      }
      case 'aim': // 클릭 한 번: 이쪽으로 한 발. 앞 공격이 끝나지 않았거나 탄이 막 차는 중이면 잠깐 기억했다가 쏜다
        if (Number.isFinite(a.a)) (s.aim = a.a % TAU), (s.fire = 1), (s.ease = 0.4);
        return;
      case 'cast': {
        if (!here || !SKILL_KEYS.includes(a.k)) return;
        const l = u.sk[a.k], cd = u.cds[a.k], q = { k: a.k, x: at ? at.x : u.x, z: at ? at.z : u.z };
        if (l < 1) return no(`궁극기는 ${ULT_AT[0]}레벨에 열립니다`);
        if (cd > 0.35) return no('아직 쓸 수 없습니다');
        if (!this.cast(u, a.k, q)) s.buf = { ...q, t: 0.45 };
        return;
      }
      case 'spell': {
        if (!here || !Number.isInteger(a.i) || !SPELLS[a.i]) return;
        if (s.spell[a.i] > 0) return no('아직 쓸 수 없습니다');
        const S = SPELLS[a.i], team = this.units.filter((q) => q.p === p && q.alive && q !== u);
        if (S.id === 'flash') { // 묶여 있어도 빠져나갈 수 있다. 기절하면 쓰지 못한다
          if (!at || u.stun > 0 || u.hop || u.flurry) return;
          const dx = at.x - u.x, dz = at.z - u.z, k = Math.min(1, S.range / (Math.hypot(dx, dz) || 1));
          this.unrecall(u), (u.dash = null), (u.root = 0), this.blink(u, u.x + dx * k, u.z + dz * k, 'flash');
        } else if (S.id === 'heal') {
          const ids = [];
          for (const q of [u, ...team]) {
            if (q !== u && dist(q, u) > S.r) continue;
            const was = q.hp;
            (q.hp = Math.min(q.max, q.hp + q.max * (q === u ? S.own : S.ally))), (q.haste = 1.5), ids.push([q.id, Math.round(q.hp - was)]);
          }
          this.emit({ k: 'heal', id: u.id, x: u.x, z: u.z, ids }, p), this.emit({ k: 'heal', id: u.id, x: u.x, z: u.z, ids: [[u.id, 0]] }, 1 - p);
        } else {
          if (!team.length) return no('부를 수 있는 아군이 없습니다');
          s.rally = S.t;
          for (const q of team) this.unrecall(q), (q.flee = false), (q.want = null), (q.navT = 0);
          this.emit({ k: 'rally', id: u.id, x: u.x, z: u.z, ids: team.map((q) => q.id) }, p); // 상대에게는 알리지 않는다. 몰려오는 모습을 보고 눈치채야 한다
        }
        s.spell[a.i] = S.cd;
        return;
      }
      case 'soul': { // 고른 유닛으로 영혼을 옮긴다
        const to = Number.isInteger(a.i) && a.i >= 0 && a.i < RULE.TEAM ? this.unit(p, a.i) : null;
        if (!to || to === u || s.fly > 0) return;
        if (!to.alive) return no('쓰러진 유닛에게는 옮겨 갈 수 없습니다');
        if (!u.alive) return this.soul(p, a.i, 'down');
        if (s.soulT > 0) return no(`영혼은 ${Math.ceil(s.soulT)}초 뒤에 옮길 수 있습니다`);
        s.soulT = RULE.SWAP;
        return this.soul(p, a.i, 'move');
      }
      case 'look': // 다른 아군(i)이나 지도의 한 곳(x, z)을 들여다본다. 비어 있으면 제 유닛으로 돌아온다
        return void (s.look = Number.isInteger(a.i) && a.i >= 0 && a.i < RULE.TEAM && a.i !== s.sel ? { i: a.i } : at);
      case 'recall':
        if (!here) return;
        if (this.atHome(u)) return no('이미 집에 있습니다');
        s.dir = [0, 0]; // 걷다가 눌러도 멈춰 서서 돌아간다
        this.recall(u);
        return;
      case 'errand': return void (s.errand = !!a.on);
    }
    // 여기부터는 본진의 상점
    if (!['draw', 'sell', 'merge', 'equip', 'off'].includes(a.t)) return;
    if (!this.shop(p)) return no('집에 있을 때만 구슬을 뽑고 끼울 수 있습니다. B로 귀환하세요');
    if (a.t === 'draw') {
      const cost = drawCost(s.drawn);
      if (s.gold < cost) return no('금화가 부족합니다');
      if (s.bag.length >= RULE.BAG) return no('주머니가 가득 찼습니다. 끼우거나 합성하거나 파세요');
      (s.gold -= cost), s.drawn++;
      const r = this.rng(), tier = r < TIERS[2].odds ? 2 : r < TIERS[2].odds + TIERS[1].odds ? 1 : 0, list = ORB_IDS.filter((t) => ORBS[t].tier === tier), t = list[Math.floor(this.rng() * list.length)];
      s.bag.push({ t, l: 1 });
      return this.emit({ k: 'draw', t, l: 1 }, p);
    }
    // 장착한 구슬 (유닛 i 의 n 번째 자리): 빼서 주머니에 넣거나, 낀 채로 판다
    if (a.t === 'off' || (a.t === 'sell' && a.i !== undefined)) {
      const e = Number.isInteger(a.i) && a.i >= 0 && a.i < RULE.TEAM ? this.unit(p, a.i) : null, q = e && Number.isInteger(a.n) ? e.o[a.n] : null;
      if (!q) return no('구슬을 먼저 고르세요');
      if (e.slot === s.sel) return no('지금 영혼이 깃든 유닛의 구슬은 뺄 수 없습니다');
      if (this.mixT > 0) return no('영혼 혼선이 끝나야 뺄 수 있습니다');
      if (a.t === 'off' && s.bag.length >= RULE.BAG) return no('주머니가 가득 차서 뺄 수 없습니다. 바로 팔 수는 있습니다');
      e.o.splice(a.n, 1), this.rearm(e);
      if (a.t === 'off') return s.bag.push(q), this.emit({ k: 'off', id: e.id, slot: e.slot, n: a.n, t: q.t, l: q.l }, p);
      const g = orbSell(q.t, q.l);
      s.gold += g;
      return this.emit({ k: 'sell', t: q.t, n: g }, p);
    }
    const o = Number.isInteger(a.b) ? s.bag[a.b] : null;
    if (!o) return no('구슬을 먼저 고르세요');
    if (a.t === 'sell') {
      const g = orbSell(o.t, o.l);
      s.bag.splice(a.b, 1), (s.gold += g);
      return this.emit({ k: 'sell', t: o.t, n: g }, p);
    }
    if (a.t === 'merge') {
      if (o.l >= RULE.LEVEL) return no('더 합성할 수 없는 구슬입니다');
      const j = s.bag.findIndex((q, i) => i !== a.b && q.t === o.t && q.l === o.l);
      if (j < 0) return no('주머니에 같은 단계의 같은 구슬이 없습니다');
      o.l++, s.bag.splice(j, 1);
      return this.emit({ k: 'merge', t: o.t, l: o.l }, p);
    }
    const e = Number.isInteger(a.i) && a.i >= 0 && a.i < RULE.TEAM ? this.unit(p, a.i) : null;
    if (!e) return;
    if (e.slot === s.sel) return no('지금 영혼이 깃든 유닛에게는 끼울 수 없습니다');
    if (this.mixT > 0) return no('영혼 혼선이 끝나야 끼울 수 있습니다');
    const same = e.o.find((x) => x.t === o.t);
    let back = null, up = false, k = -1;
    if (same && same.l === o.l && o.l < RULE.LEVEL) same.l++, (up = true), (k = e.o.indexOf(same));
    else if (same && same.l >= o.l) return no(`${KINDS[e.k].name}에게 이미 같은 구슬이 있습니다`);
    else if (same) (k = e.o.indexOf(same)), (back = same), (e.o[k] = o);
    else if (e.o.length < RULE.SLOTS) (k = e.o.length), e.o.push(o);
    else {
      // 세 자리가 다 찼으면 고른 자리, 아니면 가장 약한 구슬과 맞바꾼다
      const worth = (x) => (ORBS[x.t].tier + 1) * x.l;
      k = Number.isInteger(a.n) && a.n >= 0 && a.n < RULE.SLOTS ? a.n : e.o.map((x, i) => [worth(x), i]).sort((x, y) => x[0] - y[0])[0][1];
      (back = e.o[k]), (e.o[k] = o);
    }
    if (back) s.bag[a.b] = back; else s.bag.splice(a.b, 1);
    const now = e.o[k];
    this.rearm(e);
    this.emit({ k: 'equip', id: e.id, slot: e.slot, n: k, t: now.t, l: now.l, up: up ? 1 : 0, back: back ? back.t : 0 }, p);
    this.emit({ k: 'armed', id: e.id, t: now.t, l: now.l }, 1 - p);
  }

  // ------------------------------------------------ 유닛 AI 가 쓰는 눈
  /** (x, z) 에 서면 u 가 타워에게 맞는지: 막아 줄 미니언이 없는 상대 타워의 사거리 */
  peril(u, x, z) {
    for (const t of this.towers) {
      if (!t.alive || t.p === u.p || Math.hypot(t.x - x, t.z - z) > RULE.TOWER_R + 0.9) continue;
      if (t.hp < 6000 && this.open(t)) continue;
      let cover = 0;
      for (const m of this.minions) if (m.p === u.p && m.type !== 3 && dist(m, t) < RULE.TOWER_R) cover += m.type === 2 ? 2 : m.hp > 300 ? 1 : 0;
      if (t.to === u.id || cover < 1) return t;
    }
    return null;
  }
  /** 두 쪽이 함께 쓰는 큰 그림: 언제 모이고 어디를 지킬지 2초마다 정한다 */
  plan(dt) {
    for (let p = 0; p < 2; p++) {
      const s = this.side[p];
      if ((s.planT -= dt) > 0) continue;
      s.planT = 1.5;
      const mine = this.units.filter((u) => u.p === p && u.alive).length, theirs = this.units.filter((u) => u.p !== p && u.alive).length;
      const outer = this.towers.filter((t) => t.p !== p && t.lane >= 0 && t.alive), late = this.age > RULE.LATE * 0.7;
      // 지킬 곳: 내 타워 둘레에 적 유닛이 몰려 있다
      let danger = null, most = 1;
      for (const t of this.towers) {
        if (t.p !== p || !t.alive || !this.open(t)) continue;
        const n = this.units.filter((u) => u.p !== p && u.alive && dist(u, t) < 10).length + (t.lane < 0 ? 0.6 : 0);
        if (n > most) (most = n), (danger = t);
      }
      s.guard = danger ? danger.id : -1;
      this.scout(p);
      const open = outer.length < 3;
      if (mine - theirs >= 2 || late || open) {
        const weak = [...outer].sort((a, b) => a.hp - b.hp)[0];
        // 이미 뚫린 길이 있으면 그 길로 본진을 노린다
        const hole = this.towers.find((t) => t.p !== p && t.lane >= 0 && !t.alive);
        if (s.focus < 0 || this.rng() < 0.12 || (weak && weak.hp < weak.max * 0.4)) s.focus = hole && (late || mine - theirs >= 1) ? hole.lane : weak ? weak.lane : 1;
      } else s.focus = -1;
    }
  }
  /** 장애물을 비켜 가는 방향 */
  steer(u, gx, gz, stop = 0.3, r = RULE.R) {
    let dx = gx - u.x, dz = gz - u.z;
    const d = Math.hypot(dx, dz);
    if (d < stop) return [0, 0];
    (dx /= d), (dz /= d);
    const ux = dx, uz = dz;
    for (const o of this.solid) {
      const ox = o.x - u.x, oz = o.z - u.z, along = ox * ux + oz * uz, off = ox * uz - oz * ux, m = o.r + r + 0.2;
      if (along > 0 && along < Math.min(d + 0.4, 3) && Math.abs(off) < m) {
        const k = (1 - Math.abs(off) / m) * 1.5 + 0.35, s = off > 0 ? -1 : 1;
        (dx += uz * s * k), (dz -= ux * s * k);
      }
    }
    const l = Math.hypot(dx, dz) || 1, k = Math.min(1, d / 0.9);
    return [(dx / l) * k, (dz / l) * k];
  }

  // ------------------------------------------------ p 가 볼 수 있는 모습
  /** 상대의 금화와 주머니, 영혼이 깃든 유닛, 숨은 유닛과 화면 밖의 자리는 들어 있지 않다 */
  view(p) {
    const s = this.side[p], r = r2, r1 = (v) => Math.round(v * 10) / 10, over = this.phase === 'over' || this.phase === 'end', eye = (q) => over || this.sight(p, q.x, q.z);
    return {
      t: r(this.time), ph: this.phase, c: r(this.clock), p, names: this.names, ready: [...this.ready], win: over ? this.win : -1,
      kills: this.side.map((x) => x.kills), wave: Math.max(0, r1(this.waveAt - this.age)),
      br: this.g.open.map((v, i) => (this.nextOpen ? (v ? (this.nextOpen[i] ? 1 : 2) : this.nextOpen[i] ? 3 : 0) : v)).join(''), // 0 끊김 1 열림 2 곧 무너짐 3 곧 열림
      fate: { in: r1(Math.max(0, this.fate.at - this.age)), k: this.fate.k, spin: r(this.fate.spin) },
      ho: this.fate.show > 0 ? 1 : 0, // 원판의 카드가 나와 있어 모두 멈춰 있는지
      fx: [r1(this.dark), r1(this.over), this.rich ? 1 : 0, r1(this.wardT), r1(this.mixT)],
      me: { gold: Math.floor(s.gold), bag: s.bag.map((o) => [o.t, o.l]), sel: s.sel, fly: r(s.fly), so: r1(s.soulT), last: s.last, sp: s.spell.map(r1), ral: r1(s.rally), shop: this.shop(p) ? 1 : 0, cost: drawCost(s.drawn), v: this.stride(this.unit(p, s.sel)) },
      u: this.units.map((u) => {
        const own = u.p === p, o = u.o.map((x) => [x.t, x.l]), b = { id: u.id, p: u.p, slot: u.slot, o, lv: u.lv, kda: u.kda, cs: u.cs, max: u.max };
        if (own) (b.xp = u.lv >= RULE.MAX ? 1 : r(u.xp / xpNeed(u.lv))), (b.sk = SKILL_KEYS.map((k) => u.sk[k])), (b.cd = SKILL_KEYS.map((k) => r1(u.cds[k])));
        if (!u.alive) return { ...b, alive: false, down: r1(u.down), mix: u.home ? 1 : 0, hp: 0 };
        if (!own && !over && (this.hidden(u) || !eye(u))) return { ...b, alive: true, hid: true };
        const v = { ...b, alive: true, x: r(u.x), z: r(u.z), yaw: r(u.yaw), hp: Math.ceil(u.hp), mx: r1(u.mx + u.vx), mz: r1(u.mz + u.vz), mix: u.home ? 1 : 0 };
        if (u.dash) v.dash = 1;
        if (u.stun > 0.06) v.stun = 1;
        if (u.root > 0.06) v.root = 1;
        if (u.fz > 0) v.fz = 1;
        if (u.frost > 0) v.fr = u.frost;
        if (u.slowK > 0) v.slow = 1;
        if (u.shield > 0) v.sh = Math.ceil(u.shield);
        if (u.sil > 0) v.sil = r1(u.sil);
        if (u.inv > 0) v.inv = 1;
        if (u.rush > 0) v.rush = 1;
        if (u.emp > 0) v.emp = 1;
        if (u.flurry) v.flu = 1;
        if (u.rec > 0) v.rec = r(u.rec / RULE.RECALL);
        if (u.titan > 0) v.ti = 1;
        if (u.air > 0) v.air = 1;
        if (this.drifts(u)) v.gh = 1;
        if (u.hop) v.hop = r(clamp(u.hop.t / u.hop.T));
        if (own) {
          if (u.hid) v.hide = 1;
          if (u.flee && !this.held(u)) v.flee = 1;
          if (this.leader(u)) v.call = 1;
        }
        if (own) v.am = r(u.ammo);
        return v;
      }),
      mm: this.minions.filter((m) => m.type !== 3 && (m.p === p || !(this.dark > 0) || eye(m))).flatMap((m) => [Math.round(m.x), Math.round(m.z), m.p | (m.rich ? 2 : 0) | (m.type === 2 ? 4 : 0)]), // 작은 지도의 미니언: 화면 밖에 있어도 두 편 모두 보인다. 암전 때만 상대 것이 가려진다
      m: this.minions.filter(eye).map((m) => [m.id, m.p, m.type, r1(m.x), r1(m.z), r1(m.yaw), Math.ceil((100 * m.hp) / m.max), (m.atk > 0 ? 1 : 0) | (m.fz > 0 ? 2 : 0) | (m.slowK > 0 ? 4 : 0) | (m.rich ? 8 : 0) | (m.root > 0 ? 16 : 0), m.k ?? 0]),
      w: this.beasts.filter(eye).map((b) => [b.id, b.kind, r(b.x), r(b.z), r(b.yaw), Math.ceil(b.hp), b.max, (b.stun > 0.06 ? 2 : 0) | (b.slowK > 0 ? 4 : 0), b.hop ? r(clamp(b.hop.t / b.hop.T)) : -1]),
      rf: [this.rift.st, r(this.rift.x), r(this.rift.z), r1(this.rift.st ? Math.max(0, this.rift.t) : Math.max(0, this.rift.at - this.age)), this.rift.st === 2 ? this.rift.kind : -1], // 균열: 상태, 자리, 남은 시간, 몬스터
      bn: this.side.map((x) => x.boons.map((t) => Math.ceil(t))), // 두 편이 누리는 강화의 남은 시간
      s: this.shots.filter(eye).map((q) => [q.id, q.kind, q.p, r(q.x), r(q.z), r(q.yaw)]),
      b: this.towers.map((t) => [Math.ceil(t.hp), t.max, t.to, this.open(t) ? 1 : 0, Math.ceil(t.shield)]),
    };
  }
  /** p 의 화면 밖에서 상대가 한 일인지. 자리가 새어 나가지 않게 알리지 않는다 */
  unseen(p, e) {
    if (this.phase !== 'fight' || (e.id >= 0 && e.id < 10 && this.units[e.id].p === p) || (e.by >= 0 && this.units[e.by].p === p)) return false;
    const at = e.pts ? e.pts[0] : [e.x ?? this.units[e.id]?.x, e.z ?? this.units[e.id]?.z];
    return at[0] !== undefined && !this.sight(p, ...at);
  }
  /** 쌓인 소식을 두 사람 몫으로 나눠 꺼낸다. 화면 밖에서 상대가 하는 일은 알리지 않는다 */
  drain() {
    const out = [[], []];
    for (const e of this.events) {
      const { only, ...x } = e;
      for (let p = 0; p < 2; p++) if ((only === undefined || only === p) && !(NEARBY.has(e.k) && this.unseen(p, e))) out[p].push(x);
    }
    this.events = [];
    return out;
  }
}
/** 눈으로 봐야 아는 일들 */
const NEARBY = new Set(['slash', 'cast', 'fire', 'hit', 'zone', 'boom', 'cover', 'daze', 'root', 'again', 'level', 'recall', 'unrecall', 'back', 'rise', 'ward', 'crack', 'pull', 'thud', 'hop', 'shade', 'cut', 'flash', 'heal', 'push', 'zap', 'heat', 'freeze', 'hush', 'will', 'clone', 'rush', 'fade', 'mdie', 'chip', 'puff', 'ping', 'armed', 'bact', 'cone', 'spire', 'spawn']);
const r2 = (v) => Math.round(v * 100) / 100;
