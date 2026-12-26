// 컴퓨터끼리 대전을 돌려 규칙을 검사한다: node test/selfplay.mjs [판 수] [왼쪽 난이도] [오른쪽 난이도] [씨앗]
import { seeded } from './load.mjs';
const [games, la, lb, seed] = [Number(process.argv[2]) || 20, process.argv[3] || '보통', process.argv[4] || '보통', Number(process.argv[5]) || 20261225];
const rng = seeded(seed);
const wins = [0, 0], lens = [], use = {}, gains = {}, why = {}, no = {}, dmg = {}, by = {};
let duel = {}, ttk = [], blows = [], rifts = {}, boonWin = [0, 0], swaps = [0, 0], kills = 0, gold = 0, last = 0, drawn = 0, falls = 0, merged = 0, frame = 0, most = 0, bytes = 0, views = 0, firstTower = [], cost = 0, levels = [0, 0, 0], lastGap = [], early = 0, fates = {}, lvAt = {}, casts = {}, backs = 0, turnout = [], purse = {}, soulLv = [], restLv = [], lead = [], left = 0, purses = [], shots = 0, hits = 0, calls = 0, meet = [], came = 0, could = 0;
const winners = [], takes = [0, 0, 0], warps = [0, 0, 0], hold = [], postWin = [0, 0];
const add = (o, k, n = 1) => (o[k] = (o[k] || 0) + n);
for (let g = 0; g < games; g++) {
  const bots = [new Bot(0, la, rng), new Bot(1, lb, rng)], sim = new Sim({ rng });
  bots.forEach((b) => b.join(sim));
  let first = 0, soulAt = 0;
  const t0 = performance.now();
  while (sim.phase !== 'end') {
    if (frame++ % 3 === 0) {
      const min = Math.floor(sim.age / 300); if (sim.age > 0 && Math.abs(sim.age - min * 300) < 0.06 && min) (lvAt[min * 5] ||= []).push(sim.units.reduce((a, u) => a + u.lv, 0) / 10);
      const ev = sim.drain();
      for (const e of ev[0]) {
        if (e.k === 'hit') { const u = sim.units[e.by]; if (u) add(dmg, KINDS[u.k].name, e.d); add(by, e.kind, e.d); }
        if (e.k === 'hit' && e.id < 10 && e.by >= 0) { const q = duel[e.id]; if (!q || sim.age - q.at > 4) duel[e.id] = { t0: sim.age, at: sim.age, n: 1, by: new Set([e.by]), hp: (sim.units[e.id].hp + e.d) / sim.units[e.id].max }; else (q.at = sim.age), q.n++, q.by.add(e.by); }
        if (e.k === 'die' && duel[e.id]) { const q = duel[e.id]; if (e.by >= 0) ttk.push([sim.age - q.t0, q.by.size, q.hp, q.n]), blows.push(q.n); delete duel[e.id]; }
        if (e.k === 'cast') add(casts, KINDS[e.id % 5].name + ' ' + e.s.toUpperCase());
        if (e.k === 'back') backs++;
        if (e.k === 'take') takes[e.i]++, (hold[e.i] ||= []).push(sim.age - (sim.took?.[e.i] || 0)), ((sim.took ||= {})[e.i] = sim.age), (sim.lead ||= [0, 0])[e.p]++;
        if (e.k === 'warp') warps[e.i]++;
        if (e.k === 'slash' && e.far) shots++;
        if (e.k === 'hit' && e.kind === 'atk' && e.by >= 0 && KINDS[sim.units[e.by].k].range) hits++;
        if (e.k === 'soul') { if (e.why === 'move') { lastGap.push(sim.age - soulAt); soulAt = sim.age; swaps[0]++; } else swaps[1]++; }
        if (e.k === 'fall' && !first) (first = sim.age), firstTower.push(first), turnout.push(e.p);
        if (e.k === 'fall') falls++;
        if (e.k === 'fate') add(fates, FATES[e.i].name);
        if (e.k === 'over') add(why, e.why);
        if (e.k === 'breach') (sim.t9 = sim.age), add(rifts, '열림');
        if (e.k === 'seal') add(rifts, '그냥 닫힘 ' + BEASTS[e.i].name);
        if (e.k === 'boon') add(rifts, BEASTS[e.i].name), add(rifts, '걸린 초', Math.round(sim.age - sim.t9));
        if (e.k === 'die' && e.void) add(rifts, '몬스터에게 쓰러짐');
      }
      for (let p = 0; p < 2; p++) {
        for (const e of ev[p]) {
          if (e.k === 'no') add(no, e.why);
          if (e.k === 'equip') add(use, ORBS[e.t].name), e.up && merged++;
          if (e.k === 'merge') merged++;
        }
        for (const e of ev[p]) { if (e.k === 'gold') add(purse, e.why, e.n); if (e.k === 'rally') calls++, sim.time && meet.push([sim, sim.units[e.id], e.ids.map((i) => sim.units[i]), sim.age + 8]); }
        for (const m of meet) if (m[0] === sim && m[3] && sim.age >= m[3]) (m[3] = 0), (came += m[2].filter((u) => u.alive && dist(u, sim.unit(u.p, sim.side[u.p].sel)) < 9).length), (could += m[2].length);
        const v = sim.view(p);
        if (frame % 300 === 1) (bytes += JSON.stringify(v).length), views++;
        // 상대의 비밀이 새지 않는지: 금화, 원판, 영혼의 자리, 달풀 속의 자리
        for (const u of v.u) if (u.p !== p && ('cd' in u || 'sk' in u || 'hide' in u || (u.hid && ('x' in u || 'hp' in u)) || (sim.phase === 'fight' && !u.hid && u.alive && !sim.sight(p, sim.units[u.id].x, sim.units[u.id].z)))) throw new Error('상대의 비밀이 보입니다');
        if (sim.phase === 'fight' && v.m.some((m) => { const q = sim.minions.find((x) => x.id === m[0]); return !sim.sight(p, q.x, q.z); })) throw new Error('화면 밖의 미니언이 보입니다');
        if (sim.phase === 'fight' && v.w.some((m) => { const q = sim.ent(m[0]); return !sim.sight(p, q.x, q.z); })) throw new Error('화면 밖의 몬스터가 보입니다');
        for (const e of ev[p]) if (['soul', 'rally', 'draw', 'gold', 'equip', 'learn'].includes(e.k) && e.id >= 0 && Math.floor(e.id / 5) !== p) throw new Error('상대의 소식이 샜습니다');
        const r = bots[p].think(v, 1 / 10);
        if (r.arrange) sim.arrange(p, r.arrange);
        sim.control(p, null, r.acts);
      }
      most = Math.max(most, sim.minions.length);
      for (const u of [...sim.units, ...sim.minions, ...sim.beasts]) {
        if (![u.x, u.z, u.hp, u.yaw].every(Number.isFinite)) throw new Error('숫자가 깨졌습니다 ' + JSON.stringify(u));
        if (!sim.g.on(u.x, u.z) && u.alive !== false) throw new Error('땅 밖에 서 있습니다 ' + JSON.stringify([u.id, u.x, u.z, u.type, sim.age]));
      }
      for (const s of sim.side) if (!(s.gold >= 0) || s.bag.length > RULE.BAG) throw new Error('주머니나 금화가 어긋났습니다');
      for (const u of sim.units) if (SKILL_KEYS.some((k) => u.sk[k] !== skillAt(k, u.lv)) || u.hp > u.max + 0.01) throw new Error('레벨이 어긋났습니다 ' + JSON.stringify([u.lv, u.sk, u.hp, u.max]));
      for (const u of sim.units) if (u.o.length > RULE.SLOTS || new Set(u.o.map((o) => o.t)).size !== u.o.length) throw new Error('장착이 어긋났습니다');
    }
    sim.step(1 / 30);
  }
  cost += (performance.now() - t0) / 1000 / sim.time;
  wins[sim.win]++, winners.push(sim.win);
  lens.push(sim.age);
  if (sim.age < 480) early++;
  { const own = [0, 1].map((p) => sim.posts.filter((q) => q.own === p).length); if (own[0] !== own[1]) postWin[own[sim.win] > own[1 - sim.win] ? 0 : 1]++; }
  if (sim.side[0].rifts !== sim.side[1].rifts) boonWin[sim.side[sim.win].rifts > sim.side[1 - sim.win].rifts ? 0 : 1]++;
  sim.side.forEach((s) => ((kills += s.kills), (last += s.last), (drawn += s.drawn), (gold += s.earned), (left += s.gold)));
  for (const u of sim.units) (purses[u.k] = (purses[u.k] || 0) + u.earned);
  for (const u of sim.units) for (const o of u.o) (levels[o.l - 1]++), add(gains, o.t, u.p === sim.win ? 1 : -1);
  for (let p = 0; p < 2; p++) { // 막타와 킬을 가장 많이 챙긴 유닛이 레벨도 앞서는지
    const t = sim.units.filter((u) => u.p === p).sort((a, b) => b.cs + b.kda[0] * 6 - a.cs - a.kda[0] * 6);
    soulLv.push(t[0].lv), restLv.push(t[4].lv);
  }
}
const avg = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1), n = games * 2, mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
lens.sort((a, b) => a - b);
console.log(`\n${games}판. 승 ${la} ${wins[0]} : ${wins[1]} ${lb}. 길이 평균 ${mmss(avg(lens))} (${mmss(lens[0])} ~ ${mmss(lens.at(-1))}), 첫 타워 ${mmss(avg(firstTower))}, 끝낸 방법 ${JSON.stringify(why)}`);
console.log(`한쪽 평균: 처치 ${(kills / n).toFixed(1)}, 막타 ${(last / n).toFixed(0)}, 금화 ${(gold / n).toFixed(0)}, 뽑기 ${(drawn / n).toFixed(1)}, 합성 ${(merged / n).toFixed(1)}, 끝날 때 장착 단계 ${levels.map((l) => (l / n).toFixed(1)).join('/')}, 영혼 교대 ${swaps[0]}번(평균 ${avg(lastGap).toFixed(0)}초) + 쓰러져서 ${swaps[1]}번`);
console.log(`금화의 출처: 유닛마다 ${purses.map((g, k) => `${KINDS[k].name} ${(g / n).toFixed(0)}`).join(', ')}, 쓰지 않고 남은 금화 ${(left / n).toFixed(0)}, 던진 공격이 맞은 비율 ${((100 * hits) / (shots || 1)).toFixed(0)}% | ${Object.entries(purse).map(([k, v]) => `${k} ${(v / n).toFixed(0)}`).join(', ')}`);
console.log(`피해: ${Object.entries(dmg).map(([k, v]) => `${k} ${(v / n).toFixed(0)}`).join(', ')} | ${Object.entries(by).map(([k, v]) => `${k} ${(v / n).toFixed(0)}`).join(', ')}`);
console.log(`장착: ${Object.entries(use).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`이긴 쪽 장착 - 진 쪽 장착: ${Object.entries(gains).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${ORBS[k].name} ${v}`).join(', ')}`);
console.log(`원판 ${JSON.stringify(fates)}`);
console.log(`레벨 ${Object.entries(lvAt).map(([k, a]) => `${k}분 ${avg(a).toFixed(1)}`).join(', ')}, 가장 많이 챙긴 유닛 ${avg(soulLv).toFixed(1)} 가장 적게 챙긴 유닛 ${avg(restLv).toFixed(1)}, 집합 ${(calls / n).toFixed(1)}번(8초 뒤 곁에 있는 유닛 ${((100 * came) / (could || 1)).toFixed(0)}%), 귀환 ${(backs / games).toFixed(0)}번, 첫 타워를 부순 쪽이 이김 ${turnout.length}판 중 ${turnout.filter((p, i) => p !== winners[i]).length}`);
{ const mid = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0, solo = ttk.filter((q) => q[1] === 1).map((q) => q[0]), many = ttk.filter((q) => q[1] > 1).map((q) => q[0]); console.log(`교전: 첫 대에서 쓰러질 때까지 가운데값 혼자 ${mid(solo).toFixed(1)}초(${solo.length}번), 여럿이 ${mid(many).toFixed(1)}초(${many.length}번), 맞은 횟수 ${mid(blows)}`); const full = ttk.filter((q) => q[2] > 0.85); console.log(`교전: 성한 몸으로 시작하면 혼자 ${mid(full.filter((q) => q[1] === 1).map((q) => q[0])).toFixed(1)}초(${full.filter((q) => q[1] === 1).length}번), 여럿이 ${mid(full.filter((q) => q[1] > 1).map((q) => q[0])).toFixed(1)}초(${full.filter((q) => q[1] > 1).length}번), 맞은 횟수 ${mid(full.map((q) => q[3]))}`); }
console.log(`균열 ${JSON.stringify(rifts)}, 균열을 더 많이 차지한 쪽이 이김 ${boonWin[0]} 짐 ${boonWin[1]}`);
console.log(`거점: 한 판에 점령 위 ${(takes[0] / games).toFixed(1)}, 가운데 ${(takes[1] / games).toFixed(1)}, 아래 ${(takes[2] / games).toFixed(1)}번, 주인이 바뀌기까지 ${hold.map((a) => avg(a).toFixed(0)).join('/')}초, 포탈 ${warps.map((w) => (w / games).toFixed(1)).join('/')}번, 끝날 때 거점이 더 많은 쪽이 이김 ${postWin[0]} 짐 ${postWin[1]}`);
console.log(`스킬: ${Object.entries(casts).map(([k, v]) => `${k} ${(v / games).toFixed(0)}`).sort().join(', ')}`);
console.log(`거절 ${JSON.stringify(no)}, 미니언 가장 많을 때 ${most}, 화면 자료 ${(bytes / views / 1024).toFixed(1)}KB, 1초 계산에 ${((cost / games) * 1000).toFixed(1)}ms`);
