// 구슬 20종과 규칙이 적힌 대로 움직이는지 하나씩 확인한다: node test/orbs.mjs
import { seeded } from './load.mjs';
const rng = seeded(7);
let bad = 0, all = 0;
const ok = (name, yes, info = '') => { all++, console.log(`${yes ? '  ' : '!!'} ${name}${info !== '' ? ` (${info})` : ''}`); if (!yes) bad++; }, near = (a, b, e = 1.5) => Math.abs(a - b) <= e;
const V = (t, l = 1) => Object.fromEntries(Object.entries(ORBS[t].v).map(([k, v]) => [k, v[l - 1]])), HP = KINDS[1].hp, HIT = KINDS[1].dmg;
/** 아무도 스스로 움직이지 않는 빈 경기장. 모두 제 본진에 두고, 가운데 섬에 a(내 쪽)와 e(상대)만 세운다 */
function stage(kind = 1) {
  const S = new Sim({ rng });
  (S.phase = 'fight'), (S.waveAt = S.fate.at = S.rift.at = 1e9);
  S.units.forEach((u) => ((u.inv = 0), S.home(u)));
  Brain.drive = (s, u, dt) => { if (u.go) s.attack(u, Math.atan2(u.go.x - u.x, u.go.z - u.z), false); s.move(u, dt, ...(u.walk || [0, 0])); };
  S.guard = () => {}, S.plan = () => {}, S.bot = [true, true];
  const a = S.units[kind], e = S.units[5 + 1];
  Object.assign(a, { x: -4, z: 0.6, yaw: Math.PI / 2 }), Object.assign(e, { x: -2.4, z: 0.6, yaw: -Math.PI / 2 });
  S.side[0].sel = kind === 4 ? 3 : 4, S.side[1].sel = 4;
  S.log = [];
  const run = (t) => { for (let i = 0; i < t * 60; i++) { S.step(1 / 60); S.log.push(...S.events); S.events = []; } }, saw = (k) => S.log.filter((q) => q.k === k);
  const foe = (x, z, type = 0, p = 1) => { S.recruit(p, 1, type); const m = S.minions.at(-1); Object.assign(m, { x, z, cd: 1e9, i: 1, side: 0 }), (m.speed = 0); return m; };
  const act = (a, p = 0) => { S.events = []; S.act(p, a); const n = S.events.find((e) => e.k === 'no'); S.log.push(...S.events); S.events = []; return n && n.why; };
  return { S, a, e, run, saw, foe, act, give: (u, t, l = 1) => u.o.push({ t, l }) };
}
S0: {
  // ------------------------------------------------ 구슬
  { const q = stage(); q.give(q.a, 'chain'); q.foe(-1.4, 2.2), q.foe(0.6, 3), q.foe(2.6, 3), q.foe(4.8, 3); q.a.go = q.e; q.run(0.3); const z = q.saw('zap')[0]; ok('연쇄 번개: 셋에게 튕긴다', z && z.pts.length === 4, z?.pts.length - 1); }
  { const h = (t) => { const q = stage(); if (t) q.give(q.a, 'giant'); q.a.go = q.e; q.run(0.3); return q.e.max - q.e.hp; }, [a, b] = [h(0), h(1)]; ok('거인 학살자: 현재 체력의 7%만큼 더 아프다', near(b - a, HP * V('giant').k), `${a} -> ${b}`); }
  { const q = stage(3); q.give(q.a, 'bounce'); Object.assign(q.a, { x: -6 }); const m = q.foe(-0.5, 3); q.a.go = q.e; q.run(0.9); ok('도탄 표창: 맞은 뒤 다른 적에게 튕긴다', q.saw('ping').length > 0 && m.hp < m.max, q.saw('ping').length); }
  { const q = stage(); q.give(q.a, 'heat'); q.a.go = q.e; q.e.max = q.e.hp = 99999; q.run(1.2); ok('과열 폭발: 세 번째마다 터진다', q.saw('heat').length === 1 && q.saw('hit').some((h) => h.kind === 'heat' && h.d === V('heat').d), q.saw('heat').length); }
  { const q = stage(3), k = V('sniper').k; const r0 = q.S.range(q.a); q.give(q.a, 'sniper'); ok('저격수: 사거리가 늘고 조금 느려진다', near(q.S.range(q.a), r0 * (1 + k), 0.01) && q.S.pace(q.a) < 1, `${r0} -> ${q.S.range(q.a)}`); const r = stage(1); r.give(r.a, 'sniper'); r.e.x = -0.6; r.a.go = r.e; r.run(0.8); ok('저격수: 칼잡이는 검기를 날린다', r.e.hp < r.e.max); }
  { const q = stage(4); q.give(q.a, 'shade'); q.a.shadeT = 0; q.e.x = 1.6; q.e.z = 3; q.e.hp = 900; const g = q.S.units[5]; (g.x = -1), (g.z = 3); q.a.go = q.e; q.run(0.2); const s = q.saw('shade')[0], h = q.saw('hit').find((e) => e.crit); ok('그림자 밟기: 가장 약한 적의 등 뒤에서 치명타', s && s.x > 1.6 && h && h.id === q.e.id, h && h.d); }
  { const q = stage(); q.give(q.a, 'rush'); const m = q.foe(-2.6, 0.6); m.hp = 5; q.e.x = 9; const v = q.S.speed(q.a); q.a.go = m; q.run(0.2); q.a.go = null; q.run(0.1); ok('처치 가속: 이동과 공격이 빨라진다', q.S.speed(q.a) > v * 1.2 && q.S.pace(q.a) > 1.25); q.run(3.1); ok('처치 가속: 3초 뒤 끝난다', q.S.pace(q.a) === 1); }
  { const q = stage(); q.give(q.a, 'ghost'); q.a.walk = [1, 0]; q.run(0.9); ok('유령 질주: 뚫고 지나가며 느리게 한다', q.a.x > q.e.x - 0.2 && q.e.slowK > 0.2, q.e.slowK); }
  { const q = stage(); q.give(q.a, 'leap'); q.a.hp = HP * 0.37; q.e.go = q.a; q.run(0.2); q.e.go = null; q.run(0.8); ok('이탈 도약: 아군 타워 쪽으로 크게 물러난다', q.a.alive && q.a.x < -11 && q.saw('hop').length === 1, q.a.x.toFixed(1)); }
  { const q = stage(), v = V('thorn'); q.give(q.a, 'thorn'); q.e.go = q.a; q.run(0.3); ok('철갑 가시: 덜 다치고 되돌려 준다', near(q.a.max - q.a.hp, HIT * (1 - v.k)) && near(q.e.max - q.e.hp, HIT * v.r), `${(q.a.max - q.a.hp).toFixed(0)} / ${(q.e.max - q.e.hp).toFixed(0)}`); }
  { const q = stage(); q.give(q.a, 'drain'); q.a.hp = 1000; q.a.go = q.e; q.run(0.3); ok('흡혈 낫: 준 피해만큼 되찾는다', near(q.a.hp - 1000, HIT * V('drain').k), (q.a.hp - 1000).toFixed(0)); }
  { const q = stage(); q.give(q.a, 'ward'); q.run(4.5); const none = q.a.shield; q.run(1); ok('수호 방벽: 5초 쉬면 20% 보호막', none === 0 && near(q.a.shield, HP * 0.2), q.a.shield); }
  { const q = stage(); q.give(q.a, 'will'); q.a.hp = 10; q.e.go = q.a; q.run(0.6); ok('불굴의 의지: 체력 1로 버틴다', q.a.alive && q.a.hp >= 1 && q.a.inv > 0, q.a.hp.toFixed(0)); q.run(2.4); ok('불굴의 의지: 한 번뿐이다', !q.a.alive); }
  { const q = stage(4); q.give(q.a, 'frost'); q.e.max = q.e.hp = 99999; q.a.go = q.e; q.run(0.2); const s = q.e.slowK; q.run(1); ok('빙결 장판: 느려지고 세 번이면 언다', s === 0.2 && q.saw('freeze').length === 1, s); }
  { const q = stage(0); q.give(q.a, 'vortex'); q.a.vorT = 0; q.e.x = -0.5; q.e.z = 3; const d = dist(q.a, q.e); q.run(0.8); ok('중력 와류: 끌어모은다', dist(q.a, q.e) < d - 1, `${d.toFixed(1)} -> ${dist(q.a, q.e).toFixed(1)}`); }
  { const q = stage(); q.give(q.a, 'push'); q.e.max = q.e.hp = 99999; q.a.go = q.e; q.run(2.4); const s = q.saw('push'); q.a.go = null; q.run(0.4); ok('밀쳐내기 충격파: 네 번째 공격에 밀어낸다', s.length === 1 && dist(q.a, q.e) > 2.6 && q.saw('hit').some((h) => h.kind === 'push' && h.d === V('push').d), dist(q.a, q.e).toFixed(1)); }
  { const q = stage(); q.give(q.a, 'hush'); q.give(q.e, 'thorn'); q.a.go = q.e; q.run(0.3); ok('침묵 낙인: 3초 봉인', q.e.sil > 2.5 && q.S.lv(q.e, 'thorn') === 0, q.e.sil.toFixed(1)); q.a.go = null; q.run(3.1); ok('침묵 낙인: 풀린다', q.S.lv(q.e, 'thorn') === 1); }
  { const h = (t) => { const q = stage(); if (t) q.give(q.a, 'siege'); const w = q.S.towers[5]; q.foe(w.x - 2, 1.5, 0, 0); Object.assign(q.a, { x: w.x - 2.4, z: 0 }); q.e.x = 50; q.a.go = w; q.run(0.25); return [w.max - w.hp, q.S.pace(q.a)]; }; const [a, b] = [h(0), h(1)]; ok('공성 폭격: 타워에 더 아프고 빨라진다', near(b[0] / a[0], 1 + V('siege').k, 0.02) && b[1] > 1.25, `${a[0].toFixed(0)} -> ${b[0].toFixed(0)}`); }
  { const g = (t) => { const q = stage(); if (t) q.give(q.a, 'gold'); const m = q.foe(-2.6, 0.6); m.hp = 5; q.e.x = 9; q.a.go = m; q.run(0.3); return Math.round(q.S.side[0].gold - RULE.GOLD); }; ok('황금 수확: 막타 금화 1.5배', g(0) === MINION[0].gold && g(1) === MINION[0].gold * 1.5, `${g(0)} -> ${g(1)}`); }
  { const q = stage(); q.give(q.a, 'clone'); q.a.hp = HP / 2 + 3; q.e.go = q.a; q.run(0.2); q.e.go = null; q.run(0.6); const c = q.S.minions.find((m) => m.type === 3); ok('그림자 분신: 절반에서 나타난다', c && c.owner === q.a.id, c && c.dmg.toFixed(0)); q.run(5); ok('그림자 분신: 5초 뒤 사라진다', !q.S.minions.length); }
}

// ------------------------------------------------ 공격: 겨눈 쪽으로만 나가고, 탄창이 있다
{
  const q = stage(3); q.a.x = -10; q.e.x = -5; q.S.attack(q.a, Math.PI / 2); q.run(0.8); const hit = q.e.hp < q.e.max; q.e.hp = q.e.max; q.S.attack(q.a, 0); q.run(0.8); ok('겨눈 쪽으로만 나간다: 맞히면 다치고 빗나가면 멀쩡하다', hit && q.e.hp === q.e.max);
  const w = stage(1), n = Array.from({ length: RULE.AMMO + 1 }, () => { const r = w.S.attack(w.a, 0); w.run(KINDS[1].gap + 0.02), (w.a.ammo = Math.floor(w.a.ammo)); return r; }); ok('탄창: 다섯 번 잇달아 때리면 여섯 번째는 기다린다', RULE.AMMO === 5 && n.join() === 'true,true,true,true,true,false', n.join()); w.run(KINDS[1].load * RULE.AMMO); ok('탄창: 다시 찬다', w.a.ammo === RULE.AMMO); ok('허공에도 때릴 수 있다', w.saw('slash').length === RULE.AMMO);
}
{
  const q = stage(1); q.S.side[0].sel = 1; q.S.bot[0] = false; const n = () => q.saw('slash').length, a0 = q.a.ammo; q.act({ t: 'aim', a: Math.PI / 2 }); q.run(1.1); ok('클릭 한 번에 탄 하나만 쓴다', n() === 1, `${n()}번`); for (let i = 0; i < 2; i++) q.act({ t: 'aim', a: 0 }), q.run(0.2); q.run(0.6); ok('잇달아 누르면 누른 만큼만 나간다', n() === 3, `${n()}번`); const full = q.a.ammo; q.run(KINDS[1].load * 3 + 0.5); ok('손을 떼면 다시 차고 저절로 쏘지 않는다', full < a0 && q.a.ammo === RULE.AMMO && n() === 3);
}
// ------------------------------------------------ 회복과 점멸
{
  const q = stage(1), s = q.S.side[0]; s.sel = 1; q.S.bot[0] = false; q.a.x = -5; q.a.z = 14; q.a.hp = q.a.max * 0.4; q.act({ t: 'spell', i: SPELL.heal }); ok('회복: 체력의 25%를 바로 되찾는다', Math.abs(q.a.hp / q.a.max - 0.65) < 0.02, (q.a.hp / q.a.max).toFixed(2)); const hp = q.a.hp; q.act({ t: 'spell', i: SPELL.heal }); ok('회복: 재사용을 기다려야 한다', q.a.hp === hp && s.spell[SPELL.heal] > 120);
  const go = (mx, mz, yaw = 0, at = {}) => { Object.assign(q.a, { x: 0, z: 14, yaw }), (s.spell[SPELL.flash] = 0), q.act({ t: 'dir', mx, mz }), q.act({ t: 'spell', i: SPELL.flash, ...at }); return [q.a.x, q.a.z - 14]; }, near = ([x, z], X, Z) => Math.hypot(x - X, z - Z) < 0.6, F = SPELLS[SPELL.flash].range, say = (v) => v.map((n) => n.toFixed(1)).join(', ');
  { const v = go(1, 0, Math.PI), w = go(-1, 0, 0), d = go(0.7071, -0.7071, 0); ok('점멸: 바라보는 쪽이 달라도 누르고 있는 이동 키 쪽으로 간다', near(v, F, 0) && near(w, -F, 0) && near(d, F * 0.7071, -F * 0.7071), [v, w, d].map(say).join(' / ')); }
  { const v = go(0, 0, -Math.PI / 2); ok('점멸: 서 있으면 바라보는 쪽으로 간다', near(v, -F, 0), say(v)); }
  { const v = go(0, 0, 0, { x: 15, z: 14 }); ok('점멸: 컴퓨터는 정한 자리 쪽으로 정해진 거리만 간다', near(v, F, 0), say(v)); }
}
// ------------------------------------------------ 엄폐물
{
  const W = WALLS.find((w) => w.hd > w.hw && w.x < 0), at = (kind, dx, dz = 0) => { const q = stage(kind); Object.assign(q.a, { x: W.x - 1.6, z: W.z }), Object.assign(q.e, { x: W.x + dx, z: W.z + dz }); return q; }, lost = (q) => q.e.max - q.e.hp;
  { const q = at(3, 3); q.S.attack(q.a, Math.PI / 2); q.run(1); const o = at(3, 3); o.a.z = o.e.z = W.z + 4.2; o.S.attack(o.a, Math.PI / 2); o.run(1); ok('엄폐물: 날아가는 공격이 막힌다', lost(q) === 0 && !q.S.shots.length && lost(o) > 0, `${lost(q)} / ${lost(o).toFixed(0)}`); }
  { const q = at(1, 0.95); q.a.x = W.x - 0.95; q.S.attack(q.a, Math.PI / 2); q.run(0.6); ok('엄폐물: 칼이 벽을 넘지 못한다', dist(q.a, q.e) < 2.2 && lost(q) === 0); }
  { const q = at(2, 3); q.S.blast(q.a, W.x - 1, W.z, 5, 500); const o = at(2, 3); o.S.blast(o.a, W.x + 1.5, W.z, 5, 500); ok('엄폐물: 폭발이 벽 뒤에 닿지 않는다', lost(q) === 0 && lost(o) > 0); }
  { const q = at(2, 4); q.a.lv = 8; q.a.sk = { q: 4, r: 1 }; q.S.cast(q.a, 'r', { x: q.e.x, z: q.e.z }); q.run(1.2); ok('엄폐물: 곧은 궁극기도 막힌다', lost(q) === 0); }
  { const q = at(3, 3); q.S.shoot({ p: 1, by: -1, kind: 'tower', x: W.x + 3, z: W.z, sp: 15, dmg: 100, to: q.a.id, src: 14 }); q.run(1); ok('엄폐물: 높은 데서 쏘는 타워의 빛은 넘어온다', q.a.hp < q.a.max); }
  const G = new Ground(); G.spread(G.from, G.cell(-60, 1)); ok('엄폐물을 둘러 갈 수 있다', ISLES.every((s) => G.from[G.cell(s.x - s.r * 0.6, s.z)] >= 0) && WALLS.every((w) => BUSHES.every((b) => Math.hypot(Math.max(0, Math.abs(b.x - w.x) - w.hw), Math.max(0, Math.abs(b.z - w.z) - w.hd)) > b.r)), `벽 ${WALLS.length}, 기둥과 수정 ${OBSTACLES.length - 1}`);
}
// ------------------------------------------------ 미니언의 세 갈래 길
{
  const G = new Ground(), each = (f) => LANES.every((L, lane) => { for (let s = 0; s <= L.len; s += 0.3) if (!f(laneAt(0, lane, s), lane, s)) return false; return true; });
  ok('길: 땅 위로만 나 있고 타워와 엄폐물에 닿지 않는다', each(([x, z]) => !G.shut(x, z, 1)));
  ok('길: 두 편이 같은 길을 마주 걷는다', each(([x, z], lane) => { const [s, off] = laneOf(1, lane, x, z), [X, Z] = laneAt(1, lane, s); return off < 0.01 && Math.hypot(X - x, Z - z) < 0.01; }) && LANES[0].len === LANES[2].len);
  const isle = (m) => ISLES.findIndex((s) => Math.hypot(m.x - s.x, m.z - s.z) < s.r - 0.5);
  /** 한 편의 미니언만 내보내 끝까지 걷게 한다. down = 상대의 바깥 타워가 모두 무너진 뒤 */
  const go = (p, down) => {
    const q = stage(), S = q.S, went = [new Set(), new Set(), new Set()]; let off = 0;
    S.units.forEach((u) => S.home(u)), (S.guard = () => {}); for (const t of S.towers) if (down && t.lane >= 0) (t.hp = 0), (t.alive = false);
    for (let lane = 0; lane < 3; lane++) for (let i = 0; i < 6; i++) S.recruit(p, lane, i % 3);
    for (let i = 0; i < 380; i++) { q.run(0.2); for (const m of S.minions) { (m.hp = m.max), went[m.lane].add(isle(m)); if (m.to < 0) off = Math.max(off, laneOf(p, m.lane, m.x, m.z)[1]); } for (const t of S.towers) if (t.alive) t.hp = t.max; }
    return { off, went: went.map((s) => [...s].filter((i) => i >= 0).sort((a, b) => a - b).join()), to: [0, 1, 2].map((l) => [...new Set(S.minions.filter((m) => m.lane === l).map((m) => m.to))]) };
  };
  const a = go(0, false), b = go(1, false), c = go(0, true), d = go(1, true);
  ok('길: 위, 가운데, 아래로 갈라져 제 길의 타워까지 간다', a.went.join(' ') === '0,1,4,8 0,2,5,9 0,3,6,10' && b.went.join(' ') === '1,4,7,8 2,5,7,9 3,6,7,10' && a.to.join(' ') === '14 15 16' && b.to.join(' ') === '10 11 12', [a, b].map((t) => t.went.join(' / ')).join(' | '));
  ok('길: 바깥 타워가 무너져도 길이 섞이지 않는다', c.went.join(' ') === '0,1,4,7,8 0,2,5,7,9 0,3,6,7,10' && d.went.join(' ') === c.went.join(' ') && [...c.to, ...d.to].every((t) => t.every((i) => i >= 18)), [c, d].map((t) => t.to.join(' / ')).join(' | '));
  ok('길: 싸우지 않을 때는 길에서 벗어나지 않는다', Math.max(a.off, b.off, c.off, d.off) < 1.8, [a, b, c, d].map((t) => t.off.toFixed(1)).join(', '));
  { const q = stage(); q.S.units.forEach((u) => q.S.home(u)); q.S.recruit(0, 0, 0); const m = q.S.minions[0]; Object.assign(m, { x: 0, z: -14 }); q.run(14); const [, off] = laneOf(0, 0, m.x, m.z); ok('길: 멀리 밀려나도 제 길로 돌아온다', off < 1.5, off.toFixed(1)); }
  { const q = stage(), [x, z] = laneAt(0, 0, LANES[0].len / 2); q.S.units.forEach((u) => q.S.home(u)); q.S.recruit(0, 0, 0); const m = q.S.minions[0]; Object.assign(m, { x, z }), Object.assign(q.e, { x: x + 1, z: z + 3 }); q.run(0.6); const near = m.to; Object.assign(m, { x, z: z + 4.6 }), Object.assign(q.e, { x: x + 1, z: z + 7 }); q.run(0.5); ok('길: 길가의 유닛은 때리지만 멀리 벗어난 유닛은 쫓지 않는다', near === q.e.id && m.to < 0, `${near} -> ${m.to}`); }
}
// ------------------------------------------------ 본진 뒤의 집
{
  const q = stage(1), S = q.S, u = q.a; Object.assign(u, { x: -SPRING_X, z: 0, hp: 500 }); q.run(1); ok('집에서는 체력이 빨리 찬다', u.hp > 500 + u.max * RULE.HOME * 0.8, `${u.hp.toFixed(0)}`); Object.assign(u, { x: -HOME_X, z: 5 }); ok('본진 타워 곁은 집이 아니다', !S.atHome(u) && Math.abs(SPRING_X) > HOME_X + 13);
  Object.assign(u, { x: SPRING_X, z: 0, hp: u.max }); q.run(0.6); const lost = u.max - u.hp; ok('상대의 집에 들어가면 불탄다', q.saw('burn').length > 0 && lost >= u.max * RULE.BURN - 1, `${lost.toFixed(0)}`);
}
// ------------------------------------------------ 수풀은 두 편에 똑같이
{
  const has = (x, z) => BUSHES.some((b) => near(b.x, x, 0.01) && near(b.z, z, 0.01)); ok('수풀이 좌우로 똑같이 놓였다', BUSHES.length >= 20 && BUSHES.every((b) => has(-b.x, b.z) && has(b.x, -b.z)), `${BUSHES.length}곳`);
}
// ------------------------------------------------ 금화는 한편의 지갑 하나, 상점은 집에서만
{
  const q = stage(), S = q.S, s = S.side[0], u = S.unit(0, s.sel), six = [0, 1, 2, 3, 4, 5].reduce((a, n) => a + drawCost(n), 0);
  s.gold = 299; ok('금화가 모자라면 뽑지 못한다', !!q.act({ t: 'draw' }));
  s.gold = six; for (let i = 0; i < 6; i++) q.act({ t: 'draw' }); ok('뽑을수록 비싸지고, 함께 쓰는 지갑에서 나간다', s.bag.length === 6 && s.gold === 0 && drawCost(5) > drawCost(0), `여섯 번에 ${six}`);
  S.pay(0, 100, 0, 0, 'minion', S.units[2]); S.pay(0, 50, 0, 0, 'minion', S.units[4]); ok('누가 벌든 한편의 지갑에 모이고 상대에게는 들어가지 않는다', s.gold === 150 && S.side[1].gold === RULE.GOLD && S.view(0).me.gold === 150);
  s.gold = 9999; ok('주머니가 가득 차면 거절한다', !!q.act({ t: 'draw' }) && s.bag.length === 6);
  s.bag = [{ t: 'chain', l: 1 }, { t: 'thorn', l: 1 }, { t: 'chain', l: 1 }]; ok('같은 구슬 둘을 합성한다', !q.act({ t: 'merge', b: 0 }) && s.bag.length === 2 && s.bag[0].l === 2);
  ok('조종하는 유닛에게는 장착하지 못한다', !!q.act({ t: 'equip', i: s.sel, b: 0 }) && s.bag.length === 2);
  ok('조종하지 않는 유닛에게 장착한다', !q.act({ t: 'equip', i: 0, b: 0 }) && S.units[0].o[0].t === 'chain' && S.units[0].o[0].l === 2);
  s.bag = [{ t: 'chain', l: 2 }]; q.act({ t: 'equip', i: 0, b: 0 }); ok('끼운 구슬과 합성된다', S.units[0].o[0].l === 3 && S.units[0].o.length === 1);
  S.units[0].o = [{ t: 'will', l: 2 }, { t: 'heat', l: 1 }, { t: 'thorn', l: 2 }], (s.bag = [{ t: 'frost', l: 2 }]); q.act({ t: 'equip', i: 0, b: 0 }); ok('세 자리가 차면 가장 약한 것과 맞바꾼다', S.units[0].o[1].t === 'frost' && s.bag[0].t === 'heat');
  s.gold = 0; s.bag = [{ t: 'thorn', l: 1 }]; q.act({ t: 'sell', b: 0 }); ok('구슬을 판다', s.gold === orbSell('thorn', 1), s.gold);
  // 장착한 구슬 빼기와 팔기
  S.units[0].o = [{ t: 'will', l: 2 }, { t: 'heat', l: 1 }], (s.bag = []), (s.gold = 0);
  ok('장착한 구슬을 빼면 보유 구슬로 돌아온다', !q.act({ t: 'off', i: 0, n: 0 }) && S.units[0].o.length === 1 && S.units[0].o[0].t === 'heat' && s.bag.length === 1 && s.bag[0].t === 'will' && s.bag[0].l === 2);
  ok('장착한 채로 판다', !q.act({ t: 'sell', i: 0, n: 0 }) && !S.units[0].o.length && s.bag.length === 1 && s.gold === orbSell('heat', 1));
  ok('빈 자리와 없는 유닛은 거절한다', !!q.act({ t: 'off', i: 0, n: 0 }) && !!q.act({ t: 'sell', i: 9, n: 0 }) && !!q.act({ t: 'off', i: 0, n: 'length' }) && s.bag.length === 1);
  u.o = [{ t: 'thorn', l: 1 }]; ok('조종하는 유닛의 구슬은 빼지도 팔지도 못한다', !!q.act({ t: 'off', i: s.sel, n: 0 }) && !!q.act({ t: 'sell', i: s.sel, n: 0 }) && u.o.length === 1); u.o = [];
  S.units[0].o = [{ t: 'will', l: 1 }], (s.bag = Array.from({ length: RULE.BAG }, () => ({ t: 'heat', l: 1 })));
  ok('보유 구슬이 가득 차면 빼지 못하고, 팔 수는 있다', !!q.act({ t: 'off', i: 0, n: 0 }) && S.units[0].o.length === 1 && !q.act({ t: 'sell', i: 0, n: 0 }) && !S.units[0].o.length);
  S.units[0].o = [{ t: 'will', l: 1 }], (s.bag = []);
  u.x = -30; s.gold = 9999; ok('본진 밖에서는 뽑지 못한다', !!q.act({ t: 'draw' }));
  ok('본진 밖에서는 장착한 구슬도 빼거나 팔지 못한다', !!q.act({ t: 'off', i: 0, n: 0 }) && !!q.act({ t: 'sell', i: 0, n: 0 }) && S.units[0].o.length === 1);
}
// ------------------------------------------------ 자라기: 막타와 처치를 챙긴 유닛이 앞선다
{
  const q = stage(), S = q.S, near1 = S.units[0], m = q.foe(-2.6, 0.6); Object.assign(near1, { x: -6, z: 2 }); q.e.x = 9; m.hp = 5; q.a.go = m; q.run(0.3);
  ok('막타를 친 유닛이 경험치를 거의 다 받는다', q.a.xp === MINION[0].xp && near(near1.xp, MINION[0].xp * RULE.XP_NEAR, 0.01) && !S.units[2].xp, `${q.a.xp} / ${near1.xp}`);
  ok('미니언은 막타를 쳐야 금화를 준다', S.side[0].gold - RULE.GOLD === MINION[0].gold); { const p = stage(), m = p.foe(-2.6, 0.6); p.S.hurt(m, 1e6, null, 'minion'); ok('막타를 놓치면 금화가 없다', p.S.side[0].gold === RULE.GOLD); }
  const w = stage(), h = w.S.units[0]; Object.assign(h, { x: -4, z: 2.4 }); w.S.hurt(w.e, 10, h, 'atk'); w.S.hurt(w.e, 1e6, w.a, 'atk'); ok('처치: 금화는 한 번 들어오고 도운 유닛은 도움을 얻는다', w.a.kda[0] === 1 && h.kda[2] === 1 && w.saw('gold').length + w.S.events.filter((e) => e.k === 'gold').length === 1 && w.S.side[0].gold > RULE.GOLD, w.S.side[0].gold - RULE.GOLD);
  ok('처치가 막타보다 경험치가 많다', w.a.xp + (w.a.lv > 1 ? xpNeed(1) : 0) > MINION[0].xp && h.xp > 0);
}
// ------------------------------------------------ 영혼과 집합
{
  const q = stage(), S = q.S, s = S.side[0];
  const was = s.sel; q.run(200); ok('영혼은 저절로 옮겨 가지 않는다', s.sel === was);
  q.act({ t: 'soul', i: 2 }); ok('고른 유닛으로 옮겨 간다', s.sel === 2 && near(s.soulT, RULE.SWAP, 0.1)); q.run(1); ok('한 번 옮기면 오래 기다려야 한다', !!q.act({ t: 'soul', i: 3 }) && s.sel === 2); q.run(RULE.SWAP); ok(`${RULE.SWAP}초 뒤 다시 옮긴다`, !q.act({ t: 'soul', i: 3 }) && s.sel === 3); q.run(1);
  const left = s.soulT; S.hurt(S.units[3], 1e6, null, 'tower'); q.act({ t: 'soul', i: 1 }); ok('깃든 유닛이 쓰러지면 기다리지 않고 고른다', s.sel === 1 && near(s.soulT, left, 0.1)); q.run(1); q.act({ t: 'soul', i: 3 }); ok('쓰러진 유닛으로는 옮기지 못한다', s.sel === 1);
  S.units.slice(0, 5).forEach((u, i) => ((u.x = -20 - i * 6), (u.z = 0))); S.hurt(S.units[1], 1e6, null, 'tower'); q.run(RULE.LOST - 0.5); const wait = s.sel; q.run(1); ok(`${RULE.LOST}초 안에 고르지 않으면 가장 가까운 유닛으로 간다`, wait === 1 && (s.sel === 0 || s.sel === 2), s.sel);
  q.run(1); ok('집합: 살아 있는 아군이 모두 부름을 받는다', !q.act({ t: 'spell', i: SPELL.rally }) && s.rally > 0 && q.saw('rally')[0].ids.length === S.units.filter((u) => u.p === 0 && u.alive).length - 1); ok('집합: 상대에게는 알리지 않는다', q.saw('rally')[0].only === 0); ok('집합: 재사용 대기 시간이 길다', !!q.act({ t: 'spell', i: SPELL.rally }) && s.spell[SPELL.rally] > 350, s.spell[SPELL.rally].toFixed(0));
}
// ------------------------------------------------ 타워
{
  const q = stage(), S = q.S, blow = (t, age, cover) => { const w = stage(), T = w.S.towers[t]; w.S.age = age; if (t === 7) for (const i of [4, 10, 11]) w.S.towers[i].alive = false; if (cover) w.foe(T.x - 2, T.z, 0, 0); w.S.hurt(T, 1000, w.a, 'atk'); return T.max - T.hp; };
  const hit = (i, d = 100) => !!S.hurt(S.towers[i], d, q.a, 'atk');
  ok('바깥 타워가 다 서 있으면 쌍둥이와 본진 타워는 다치지 않는다', !hit(10) && !hit(11) && !hit(7)); hit(4, 1e9); ok('바깥 타워가 하나 무너지면 쌍둥이 타워가 열린다', !S.towers[4].alive && hit(10) && hit(11) && !hit(7));
  hit(10, 1e9); ok('쌍둥이가 하나라도 서 있으면 본진 타워는 다치지 않는다', !S.towers[10].alive && !hit(7)); hit(11, 1e9); ok('쌍둥이가 모두 무너지면 본진 타워가 열린다', hit(7) && S.phase === 'fight'); hit(7, 1e9); ok('본진 타워를 부수면 이긴다', S.phase === 'over' && S.win === 0);
  ok('본진 타워는 본진 한가운데, 쌍둥이는 그 앞에 나란히 있다', [0, 1].every((p) => { const c = TOWERS[p * 4 + 3], t = TOWERS.filter((t) => t.twin && t.p === p), d = p ? 1 : -1; return c.core && c.x === d * HOME_X && c.z === 0 && t.length === 2 && t[0].x === t[1].x && Math.abs(t[0].x) < HOME_X && t[0].z === -t[1].z; }));
  ok('미니언 없이 치면 덜 부서진다', near(blow(5, 300, false), 1000 * RULE.BARE)); ok('처음 5분은 타워가 단단하다', near(blow(5, 0, true), 1000 * RULE.FIRM) && near(blow(5, 300, true), 1000), `${blow(5, 0, true).toFixed(0)} -> ${blow(5, 300, true)}`); ok('밤이 깊으면 타워가 약해진다', near(blow(5, RULE.LATE + 600, true), 1000 * (1 + RULE.WANE * 10)), blow(5, RULE.LATE + 600, true).toFixed(0));
}
// ------------------------------------------------ 시야: 내 화면에 든 것만 보인다
{
  const q = stage(), S = q.S, seen = () => 'x' in S.view(0).u[6]; S.side[0].sel = 1; q.run(0.02); ok('화면에 든 적은 보인다', seen());
  q.e.x = -4 + RULE.SIGHT[0] + 1; q.run(0.02); ok('화면 밖의 적은 보이지 않는다', !seen()); const m = S.units[0]; Object.assign(m, { x: q.e.x - 2, z: 0.6 }); q.run(0.02); ok('아군이 곁에 있어도 내 화면 밖이면 보이지 않는다', !seen()); ok('화면 밖에 있는 적은 상대도 나를 보지 못한다', !('x' in S.view(1).u[1]));
  { const w = stage(); w.a.x = -55; w.foe(40, 3); w.foe(-20, 3, 0, 0); w.run(0.02); const v = w.S.view(0); w.S.dark = 5; const n = w.S.view(0).mm.length; ok('작은 지도에는 화면 밖의 두 편 미니언이 다 보인다. 암전 때는 상대 것이 가려진다', v.mm.length === 6 && !v.m.some((m) => m[1] === 1) && n === 3); }
  q.act({ t: 'look', i: 0 }); q.run(0.02); ok('다른 아군의 시점으로 보면 그 화면의 적이 보인다', seen()); q.act({ t: 'look' }); q.run(0.02); ok('시점을 거두면 다시 보이지 않는다', !seen());
  q.act({ t: 'look', x: q.e.x, z: 0 }); q.run(0.02); ok('지도로 본 곳은 곁에 아군이 있으면 보인다', seen()); m.x = -60; q.run(0.02); ok('지도로 본 곳에 아군이 없으면 적은 보이지 않는다', !seen()); q.act({ t: 'look' });
}
// ------------------------------------------------ 땅: 다리는 늘 이어져 있고, 아무도 땅 밖으로 나가지 못한다
{
  const G = new Ground(); G.spread(G.from, G.cell(-60, 1));
  ok('모든 대륙이 다리로 늘 이어져 있다', ISLES.every((s) => G.from[G.cell(s.x - s.r * 0.6, s.z)] >= 0) && BRIDGES.length === SPANS.length * 2 - 2, `다리 ${BRIDGES.length}개`);
  /** 가운데 타워 대륙과 위쪽 들에서 32방향으로 내보내, 걸음마다 발밑에 땅이 있는지 본다 */
  const roam = (go, orb) => { let out = 0; for (let i = 0; i < 32; i++) { const q = stage(), a = (i * Math.PI) / 16, [x, z] = i & 1 ? [-32, 0] : [0, -33]; if (orb) q.give(q.a, orb); Object.assign(q.a, { x, z }), go(q, Math.sin(a), Math.cos(a)); for (let j = 0; j < 30; j++) { q.run(0.05); if (!q.a.alive || !G.on(q.a.x, q.a.z)) out++; } } return out; };
  const walk = (q, x, z) => (q.a.walk = [x, z]);
  ok('걸어서는 땅 밖으로 나가지 못한다', !roam(walk)); ok('유령 질주를 껴도 땅 밖으로 나가지 못한다', !roam(walk, 'ghost'));
  ok('집합에 달려올 때도 땅 위로만 온다', !roam((q, x, z) => (walk(q, x, z), (q.S.side[0].rally = 20), q.S.rushing(q.a) || bad++)));
  ok('밀려나도 땅 밖으로 나가지 않는다', !roam((q, x, z) => ((q.a.x += x * 9), (q.a.z += z * 9), (q.a.vx = x * 40), (q.a.vz = z * 40)))); ok('돌진해도 땅 밖으로 나가지 않는다', !roam((q, x, z) => q.S.lunge(q.a, Math.atan2(x, z), 14, 24, 1, null), 'ghost'));
  ok('이탈 도약은 땅 위로만 뛴다', !roam((q, x, z) => { q.give(q.a, 'leap'), (q.a.x += x * 9), (q.a.z += z * 9), q.S.g.keep(q.a), (q.a.hp = HP * 0.36), q.S.hurt(q.a, HP * 0.03, q.e, 'atk'), q.a.hop || bad++; }));
  ok('점멸은 늘 땅 위에 내린다', !roam((q, x, z) => q.S.blink(q.a, q.a.x + x * 13, q.a.z + z * 13, 'flash')));
}
// ------------------------------------------------ 공용 원판 일곱 칸
{
  const F = (id) => FATES.findIndex((f) => f.id === id), T = (id) => FATES[F(id)].t, hit = (id, f) => { const q = stage(); f && f(q); q.S.befall(F(id)); return q; };
  { const q = hit('eclipse', (q) => { q.S.side[0].sel = 1; q.e.x = 6; }), hid = () => !('x' in q.S.view(0).u[6]); q.run(0.05); ok('암전: 화면 안이라도 멀면 보이지 않는다', hid()); q.e.x = 0; q.run(0.05); ok('암전: 곁에 있으면 보인다', !hid()); q.e.x = 6; q.run(T('eclipse') + 0.1); ok(`암전: ${T('eclipse')}초 뒤 걷힌다`, !hid()); }
  { const q = hit('over', (q) => (q.a.shadeT = 10)); q.run(2); ok('과부하: 재사용 시간이 두 배로 빨리 준다', near(q.a.shadeT, 6, 0.1), q.a.shadeT.toFixed(1)); }
  { const q = hit('rich'); q.S.waveAt = 0; q.run(0.05); q.S.waveAt = 1e9; const m = q.S.minions[0], u = q.S.units[(1 - m.p) * 5]; q.S.hurt(m, 1e6, u, 'atk'); const g = q.S.side[u.p].gold - RULE.GOLD; ok('황금 미니언: 금화 두 배, 금빛으로 보인다', g === MINION[m.type].gold * 2 && !q.S.rich && m.rich, g); }
  { const q = hit('force'), s = q.S.events.filter((e) => e.k === 'soul'); ok('강제 교대: 두 영혼이 바로 옮겨 간다', s.length === 2); }
  { const q = hit('ward', (q) => (q.S.towers[4].hp -= 500)); q.S.minions = []; const w = q.S.towers[5], h = w.hp; q.S.hurt(w, 300, q.a, 'atk'); ok('역전 방벽: 밀리는 쪽 타워를 지킨다', w.hp === h && q.S.towers[0].shield === 0 && w.shield > 0); q.run(T('ward') + 0.1); ok(`역전 방벽: ${T('ward')}초 뒤 사라진다`, w.shield === 0); }
  { const q = hit('titan'), u = q.S.unit(0, q.S.side[0].sel); ok('거인화: 영혼이 깃든 유닛만 체력 1.3배', u.max === Math.round(KINDS[u.k].hp * 1.3) && q.a.max === HP, u.max); q.run(T('titan') + 0.1); ok(`거인화: ${T('titan')}초 뒤 돌아온다`, u.max === KINDS[u.k].hp); }
  {
    const q = stage(0), O = ['chain', 'thorn', 'drain', 'frost', 'will'], S = q.S, t = (p) => S.units.slice(p * 5, p * 5 + 5).map((u) => u.o.map((o) => o.t).join()); S.units.forEach((u) => q.give(u, O[u.slot]));
    S.befall(F('scramble')); q.run(0.1); const a = t(0), b = t(1);
    ok('영혼 혼선: 조종하지 않는 넷의 구슬이 모두 바뀐다', [a, b].every((x) => x[4] === 'will' && x.slice(0, 4).every((o, i) => o !== O[i]) && [...x].sort().join() === [...O].sort().join()), a.join(' '));
    ok('영혼 혼선: 바뀐 구슬의 힘을 쓴다', S.units.slice(0, 5).every((u, i) => S.lv(u, a[i]) === 1 && (i === 4 || !S.lv(u, O[i]))));
    S.side[0].bag = [{ t: 'gold', l: 1 }]; ok('영혼 혼선 동안에는 장착하지 못한다', !!q.act({ t: 'equip', i: 0, b: 0 }) && S.side[0].bag.length === 1 && t(0).join() === a.join()); ok('영혼 혼선 동안에는 빼거나 팔지도 못한다', !!q.act({ t: 'off', i: 0, n: 0 }) && !!q.act({ t: 'sell', i: 0, n: 0 }) && t(0).join() === a.join());
    q.run(T('scramble')); ok('영혼 혼선: 15초 뒤 원래 주인에게 돌아온다', t(0).join() === O.join() && t(1).join() === O.join() && q.saw('unmix').length === 1); q.act({ t: 'equip', i: 0, b: 0 }); ok('영혼 혼선: 끝나면 다시 장착한다', S.units[0].o.length === 2);
  }
  { const q = stage(); q.S.fate.at = 5; q.run(1); ok('원판은 멈추기 전에 돈다', !q.saw('spin').length); q.run(1); ok('원판이 돈다', q.saw('spin').length === 1 && !q.saw('fate').length); q.run(3.1); const S = q.S, age = S.age, x = q.a.x; q.a.walk = [1, 0]; ok('원판이 멈추면 발동 카드가 나온다', q.saw('card').length === 1 && !q.saw('fate').length && S.view(0).ho === 1); q.run(1); ok('카드가 나와 있는 동안 모두 멈춘다', S.age === age && q.a.x === x); q.run(1); ok('카드가 걷히면 다시 움직인다', q.a.x > x && !S.view(0).ho); ok('원판이 멈추면 효과가 퍼진다', q.saw('fate').length === 1 && q.saw('fate')[0].i === q.saw('spin')[0].i && near(q.S.fate.at, 5 + RULE.FATE_EVERY, 0.01)); }
}
// ------------------------------------------------ 공허의 균열
{
  const got = new Set(), side = []; let one = true;
  for (let k = 0; k < 4; k++) {
    const q = stage(), S = q.S; S.rift.at = RIFT.WARN + 0.5; S.rift.bag = [k]; q.run(0.6); const o = q.saw('omen')[0]; if (!k) ok('균열: 두 진영에서 똑같이 먼 자리에 조짐이 보인다', o && Math.abs(o.x) < 0.1 && !q.saw('breach').length, o && `${o.x}, ${o.z}`); side.push(o.x);
    S.beasts.length = 0; q.run(RIFT.WARN); const b = S.beasts[0]; if (!b || b.kind !== k) { ok(`균열: ${BEASTS[k].name}`, false); continue; }
    one &&= S.beasts.length === 1; q.run(0.2); S.hurt(b, 1e9, q.a, 'atk'); q.run(0.1); const n = BEASTS[k].boon, own = S.side[0].boons[n]; if (own > RIFT.BOON - 1 && !S.side[1].boons[n] && S.side[0].gold > RULE.GOLD) got.add(n); if (k === 3) q.run(RIFT.BOON), ok(`균열: 강화는 ${RIFT.BOON}초 뒤 풀린다`, !S.side[0].boons[n]);
  }
  ok('균열: 몬스터는 한 마리만 나온다', one);
  ok('균열: 네 몬스터가 저마다 다른 강화를 쓰러뜨린 쪽에만 준다', got.size === 4, [...got].map((i) => BOONS[i].name).join(', '));
  { const q = stage(), S = q.S; S.side[0].boons[1] = 9; S.hurt(q.e, 1000, q.a, 'atk'); const x = q.e.max - q.e.hp; S.side[1].boons[0] = 9; q.e.hp = q.e.max; S.hurt(q.e, 1000, q.a, 'atk'); ok('균열: 공격 강화와 방어 강화', near(x, 1200) && near(q.e.max - q.e.hp, 960), `${x} / ${q.e.max - q.e.hp}`); }
  { const q = stage(), S = q.S; S.rift.at = RIFT.WARN; q.run(RIFT.WARN + 0.5); const n = S.beasts.length; q.run(RIFT.STAY + 7); ok('균열: 아무도 싸우지 않으면 닫힌다', n > 0 && !S.beasts.length && q.saw('seal').length === 1); }
}
// ------------------------------------------------ 거점
{
  const at = (i, z = 0) => ({ x: POSTS[i].x, z: POSTS[i].z + z }), own = (S) => S.posts.map((q) => q.own).join(), away = { x: 30, z: 0 };
  ok('거점: 가운데 세 대륙에 하나씩, 두 진영에서 똑같이 멀고 서 있을 수 있는 땅이다', POSTS.length === 3 && POSTS.every((q) => { const g = new Sim({ rng }).g, f = g.free(q.x, q.pz + 1.9); return q.x === 0 && Math.hypot(f[0] - q.x, f[1] - q.pz - 1.9) < 0.1; }));
  ok('거점: 집마다 포탈 셋이 마주 보게 놓인다', DOORS[0].every((d, i) => d.x === -DOORS[1][i].x && d.z === DOORS[1][i].z && dist(d, { x: -SPRING_X, z: 0 }) < SPRING_R));
  { const q = stage(), S = q.S; Object.assign(q.a, at(2)), Object.assign(q.e, away); q.run(POST.TAKE - 0.4); const k = S.posts[2].k; ok('거점: 혼자 서 있으면 10초에 찬다', k > 90 && own(S) === '-1,-1,-1', k.toFixed(0)); q.run(0.6); ok('거점: 100%가 되면 점령한다', own(S) === '-1,-1,0' && q.saw('take').length === 1 && q.saw('take')[0].p === 0);
    q.a.x = -30; Object.assign(q.e, at(2)); q.run(POST.TAKE - 0.4); ok('거점: 빼앗기 전까지는 주인이 그대로다', own(S) === '-1,-1,0' && q.saw('siege').length === 1); q.run(0.6); ok('거점: 상대가 100%를 채우면 빼앗는다', own(S) === '-1,-1,1' && q.saw('take')[1].o === 0); }
  { const q = stage(), S = q.S, b = S.units[2]; Object.assign(q.a, at(0)), Object.assign(b, at(0, 1.5)), Object.assign(q.e, away); q.run(POST.TAKE / (1 + POST.MORE) + 0.1); ok('거점: 둘이 서면 더 빨리 찬다', own(S) === '0,-1,-1'); }
  { const q = stage(), S = q.S; Object.assign(q.a, at(2)), Object.assign(q.e, away); q.run(5); const k = S.posts[2].k; Object.assign(q.e, at(2, 3)), (q.a.hp = q.a.max = q.e.hp = q.e.max = 1e6); q.run(2); ok('거점: 두 편이 함께 있으면 멈춘다', near(S.posts[2].k, k, 0.01) && S.posts[2].busy && S.view(0).po[2][3] === 1, k.toFixed(0));
    q.a.x = -30; q.run(1); const d = S.posts[2]; ok('거점: 상대가 채운 만큼 먼저 걷어 낸다', d.by === 0 && d.k < k - 15, d.k.toFixed(0)); q.run(2.5); ok('거점: 다 걷어 내면 제 것을 채운다', d.by === 1 && d.k > 0 && d.own === -1); q.e.x = 30; const j = d.k; q.run(1); ok('거점: 아무도 없으면 천천히 빠진다', d.k < j && d.k > j - 8); }
  { const q = stage(), S = q.S; q.a.x = -30, q.e.x = 30; const m = q.foe(0, 33); q.run(3); ok('거점: 미니언은 점령하지 못한다', S.posts[2].k === 0 && m.hp > 0); q.a.veil = 9; Object.assign(q.a, at(1)); q.run(1); ok('거점: 은신한 유닛은 세지 않는다', S.posts[1].k === 0); }
  { const go = (o, i, u = 1, t = POST.WAIT + 0.1) => { const q = stage(), w = q.S.units[u]; q.S.posts.forEach((p, n) => (p.own = o[n])); Object.assign(w, DOORS[w.p][i]); q.run(t); return [q, w]; }, near2 = (w, i) => dist(w, { x: POSTS[i].x, z: POSTS[i].pz }) < 3.5;
    ok('거점: 집의 포탈 셋은 저마다 짝이 되는 거점으로 간다', [0, 1, 2].every((i) => { const [q, w] = go([0, 0, 0], i); return near2(w, i) && q.saw('warp').length === 1; }) && [0, 1, 2].every((i) => near2(go([1, 1, 1], i, 6)[1], i)));
    ok('거점: 점령하지 못한 거점의 포탈은 닫혀 있다', dist(go([-1, 1, 1], 0)[1], DOORS[0][0]) < 0.5 && dist(go([1, 1, 1], 1)[1], DOORS[0][1]) < 0.5); ok('거점: 스치기만 하면 옮겨 가지 않는다', dist(go([0, 0, 0], 2, 1, POST.WAIT - 0.2)[1], DOORS[0][2]) < 0.5);
    const [q, w] = go([0, 0, 0], 2); Object.assign(w, { x: 0, z: POSTS[2].pz }); q.run(3); ok('거점: 거점에서 집으로는 오지 못한다', Math.abs(w.x) < 1 && q.saw('warp').length === 1); }
  { const q = stage(), S = q.S, seen = (p, i) => 'x' in S.view(p).u[i]; S.side[0].sel = 1; q.a.x = -60; Object.assign(q.e, at(2, 5)); q.run(0.02); const no = seen(0, 6); S.posts[2].own = 0; q.run(0.02); ok('거점: 점령하면 화면 밖에 있어도 둘레가 보인다', !no && seen(0, 6)); ok('거점: 상대에게는 내 유닛이 보이지 않는다', !seen(1, 1));
    q.e.z = POSTS[2].z - POST.SEE - 3; q.run(0.02); ok('거점: 둘레 밖의 적은 보이지 않는다', !seen(0, 6)); S.dark = 5; Object.assign(q.e, at(2, RULE.TOWER_R - 1)); q.run(0.02); const lit = seen(0, 6); Object.assign(q.e, at(2, RULE.TOWER_R + 1)); q.run(0.02); ok('거점: 암전 때는 타워의 빛만큼만 보인다', lit && !seen(0, 6)); S.dark = 0;
    const g = BUSHES.find((b) => dist(b, POSTS[2]) < POST.SEE - 1); Object.assign(q.e, { x: g.x, z: g.z }); q.run(0.2); ok('거점: 달풀에 숨은 적은 거점의 시야로도 보이지 않는다', !seen(0, 6)); }
  { const S = new Sim({ rng }); S.phase = 'fight'; S.posts[0].own = 0; ok('거점: AI 는 가까운 거점의 포탈을 고른다', S.door(0, 2, -30) === 0 && S.door(0, -70, 0) === -1 && S.door(1, 2, -30) === -1); }
}
for (const t of ORB_IDS) for (let l = 1; l <= 3; l++) if (/undefined|NaN/.test(orbText(t, l))) ok(`설명 ${t}`, false);
console.log(bad ? `\n${bad}가지가 어긋났습니다` : `\n구슬 ${ORB_IDS.length}종과 공격, 지갑, 성장, 영혼, 타워, 시야, 땅, 원판, 균열, 거점의 규칙 ${all}가지가 모두 맞습니다`);
process.exit(bad ? 1 : 0);
