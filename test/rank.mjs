// 경쟁전 점수 계산 시험: node test/rank.mjs  (원본이 있는 컴퓨터에서는 node test/rank.mjs <four-shadows/src/rank.js> 로 두 계산이 같은지도 본다)
import fs from 'node:fs';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
const box = {}, ctx = vm.createContext({ clamp: (v, a, b) => Math.max(a, Math.min(b, v)), Store: { get: (k, d) => box[k] ?? d, set: (k, v) => (box[k] = v) }, Cloud: { cleanName: String }, console });
vm.runInContext(`${fs.readFileSync(new URL('../js/rank.js', import.meta.url), 'utf8')}\nglobalThis.Rank = Rank;`, ctx);
const { Rank } = ctx, wrong = [];
let n = 0;
const ok = (name, a, b = true) => { n++; const [x, y] = [JSON.stringify(a), JSON.stringify(b)]; if (x !== y) wrong.push(`${name}: ${x} != ${y}`); };

ok('브론즈 5', Rank.rankOf(0).label, '브론즈 5'), ok('실버 5', Rank.rankOf(500).label, '실버 5'), ok('챔피언 1', [Rank.rankOf(4000).label, Rank.rankOf(4000).pct], ['챔피언 1', 100]), ok('배치 전', Rank.rankOf(null).tier, -1);
// 배치 다섯 판
let s = Rank.fresh();
for (let i = 0; i < 5; i++) s = Rank.apply(s, { win: true, foe: s.hidden, bot: true }).state;
ok('AI 만 이기면 골드 1 까지', [Rank.rankOf(s.points).label, s.points], ['골드 1', 1499]);
s = Rank.fresh();
for (let i = 0; i < 5; i++) s = Rank.apply(s, { win: i < 3, foe: s.hidden }).state;
ok('배치가 끝나면 티어가 정해진다', [s.placed, s.points, s.peak], [5, 1365, 1365]);
// 강등 보호: 한 번은 0% 에서 멈추고, 이어서 지면 내려간다
s = { ...Rank.fresh(), placed: 5, points: 1005, hidden: 1005, peak: 1100 };
let r = Rank.apply(s, { win: false, foe: 1005 });
ok('강등 보호', [r.state.points, r.state.guard, r.change.guarded, r.change.demoted], [1000, true, true, false]);
r = Rank.apply(r.state, { win: false, foe: 1000 });
ok('강등', [r.state.points, r.state.guard, r.change.demoted, r.change.tierDown], [977, false, true, true]);
// 연승, 승급
s = { ...Rank.fresh(), placed: 5, points: 1080, hidden: 1080, streak: 2, peak: 1100 };
r = Rank.apply(s, { win: true, foe: 1080 });
ok('3연승과 승급', [r.change.delta, r.change.promoted, r.change.tierUp, r.change.tags], [27, true, false, ['3연승']]);
// 저장된 값이 깨져도 멈추지 않는다
ok('깨진 기록', Rank.sanitize({ points: 'x', placed: 9, wins: -3, guard: 1 }), { points: 1250, hidden: 1250, placed: 5, wins: 0, losses: 0, streak: 0, guard: true, peak: null });
ok('AI 가 나서는 때', [Rank.botPlays({ points: null }), Rank.botPlays({ points: 1499 }), Rank.botPlays({ points: 1500 })], [true, true, false]);

if (process.argv[2]) {
  const old = await import(pathToFileURL(process.argv[2])), keys = Rank.RATING, rnd = (k) => Math.floor(Math.random() * k);
  for (let i = 0; i < 4000; i++) {
    const placed = rnd(6), pts = rnd(4001), st = { points: placed < 5 ? null : pts, hidden: pts, placed, wins: rnd(9), losses: rnd(9), streak: rnd(13) - 6, guard: rnd(2) === 1, peak: placed < 5 ? null : Math.min(4000, pts + rnd(300)) };
    const how = { win: rnd(2) === 1, foe: rnd(20) ? rnd(4001) : null, left: rnd(4) === 0, bot: rnd(3) === 0 }, a = Rank.apply(st, how), b = old.applyRanked({ ...old.fresh(), ...st }, how);
    ok(`원본과 같은 계산 ${JSON.stringify([st, how])}`, [keys.map((k) => a.state[k]), a.change], [keys.map((k) => b.state[k]), b.change]);
  }
}
console.log(wrong.length ? wrong.slice(0, 5).join('\n') : `${n}가지 확인: 모두 맞음`);
process.exit(wrong.length ? 1 : 0);
