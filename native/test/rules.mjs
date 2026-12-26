// C++ 로 옮긴 규칙이 웹 게임의 규칙과 똑같이 도는지 걸음마다 견준다
// node native/test/rules.mjs [판 수] [씨앗] [한 판의 걸음 수]     먼저: node native/tools/data.mjs, node native/tools/build.mjs trace
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { seeded } from '../../test/load.mjs';

const B = path.join(path.dirname(fileURLToPath(import.meta.url)), '../build'), [games, seed0, steps] = [Number(process.argv[2]) || 6, Number(process.argv[3]) || 100, Number(process.argv[4]) || 90000];
// 두 쪽의 셈을 같은 눈금으로 끊는다 (base.hpp 의 TRACE)
const grid = (f) => (...a) => Math.floor(f(...a) * 67108864 + 0.5) / 67108864;
for (const k of ['sin', 'cos', 'asin', 'atan2', 'exp']) Math[k] = grid(Math[k]);
Math.hypot = (...a) => { let m = 0; for (let i = 0; i < a.length; i++) (a[i] = Math.abs(a[i])), a[i] > m && (m = a[i]); if (!m) return 0; let sum = 0, c = 0; for (const x of a) { const n = x / m, y = n * n - c, t = sum + y; c = t - sum - y, sum = t; } return Math.sqrt(sum) * m; };

const enc = new TextEncoder(), fnv = (s, h) => { for (const c of enc.encode(s)) h = Math.imul(h ^ c, 16777619) >>> 0; return h; };
const whim = (S, v, r) => {
  const o = [], go = (t) => (o.push({ t }), o[0]), a = r(), n = (k) => Math.floor(r() * k);
  if (a < 0.3) { const j = go('dir'); j.mx = n(3) - 1, j.mz = n(3) - 1; }
  else if (a < 0.55) go('aim').a = r() * 12 - 6;
  else if (a < 0.67) { const j = go('cast'), u = S.unit(0, v.me.sel); j.k = r() < 0.6 ? 'q' : 'r', j.x = u.x + r() * 16 - 8, j.z = u.z + r() * 16 - 8; }
  else if (a < 0.7) go('spell').i = n(4);
  else if (a < 0.72) go('soul').i = n(6);
  else if (a < 0.75) { const j = go('look'), q = r(); if (q < 0.4) j.i = n(5); else if (q < 0.7) j.x = r() * 80 - 40, j.z = r() * 80 - 40; }
  else if (a < 0.77) go('recall');
  else if (a < 0.84) go('draw');
  else if (a < 0.9) { const j = go('equip'); j.b = n(6), j.i = n(5); if (r() < 0.5) j.n = n(3); }
  else if (a < 0.92) go('merge').b = n(6);
  else if (a < 0.94) go('sell').b = n(6);
  else if (a < 0.96) { const j = go('off'); j.i = n(5), j.n = n(3); }
  else if (a < 0.97) { const j = go('sell'); j.i = n(5), j.n = n(3); }
  return o;
};
const raw = (S) => ({
  u: S.units.map((e) => [e.x, e.z, e.yaw, e.hp, e.max, e.vx, e.vz, e.mx, e.mz, e.shield, e.think, e.want ? e.want.gx : 0, e.want ? e.want.gz : 0, e.want ? (e.want.to ?? -1) : -1, !!e.flee, e.xp, e.ammo, e.atk, e.wait, e.navT, e.duty ?? -1, e.calm, e.stun, e.slowK, e.root, e.earned]),
  m: S.minions.map((e) => [e.id, e.x, e.z, e.yaw, e.hp, e.mx, e.mz, e.vx, e.vz, e.to, e.think, e.cd]),
  b: S.beasts.map((e) => [e.id, e.x, e.z, e.yaw, e.hp, e.to, e.cd, e.cd2, e.n, !!e.act]),
  s: S.shots.map((e) => [e.id, e.x, e.z, e.yaw, e.to ?? -1, e.gone, e.hit?.length ?? e.hit?.size ?? 0]),
  t: S.towers.map((e) => [e.hp, e.shield || 0, e.to, e.cd, e.ramp]),
  g: S.side.map((e) => [e.gold, e.sel, e.focus, e.guard, [...e.hunt], e.planT, !!e.fire, e.aim]),
  z: S.zones.length, h: S.hazards.length,
});
/** 웹 게임의 규칙으로 한 판. want 와 지문이 달라진 걸음을 돌려준다. show 걸음에서는 그 글을 돌려준다 */
function play(seed, la, lb, human, want, show = -1) {
  const rng = seeded(seed), x = new Bot(0, la, rng), y = new Bot(1, lb, rng), S = new Sim({ rng });
  if (!human) x.join(S);
  y.join(S);
  let h = 0, n = 0;
  for (let i = 0; i < steps && S.phase !== 'end'; i++) {
    if (i % 3 === 0) {
      const ev = S.drain(), v = [S.view(0), S.view(1)], text = JSON.stringify([v[0], v[1], ev[0], ev[1], raw(S)]);
      if (show === i) return text;
      h = fnv(text, h || 2166136261);
      if (want && want[n] !== `${i} ${h}`) return i;
      n++;
      for (let p = 0; p < 2; p++) {
        if (human && !p) { if (v[0].ph === 'prep') S.arrange(0, { sel: 1, ready: true }); else S.control(0, null, whim(S, v[0], rng)); continue; }
        const q = [x, y][p].think(v[p], 0.1);
        if (q.arrange) S.arrange(p, q.arrange);
        S.control(p, null, q.acts);
      }
    }
    S.step(1 / 30);
  }
  return want && want.length !== n ? n * 3 : { age: S.age, win: S.win, kills: S.side.map((s) => s.kills), n };
}
const cpp = (...a) => { const r = spawnSync(path.join(B, 'trace.exe'), [path.join(B, 'data.json'), ...a.map(String)], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status) throw new Error(`trace.exe ${r.status} ${r.stderr}`); return r.stdout.trim().split(/\r?\n/); };
/** 다른 곳을 찾아 적는다 */
const diff = (a, b, at = '', out = []) => {
  if (out.length > 24) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object') { const ka = Object.keys(a), kb = Object.keys(b); if (ka.join() !== kb.join()) out.push(`${at} 이름: 웹 ${ka.join().slice(0, 160)} | C++ ${kb.join().slice(0, 160)}`); for (const k of ka) if (k in b) diff(a[k], b[k], `${at}.${k}`, out); } else if (a !== b) out.push(`${at}: 웹 ${JSON.stringify(a)} | C++ ${JSON.stringify(b)}`);
  return out;
};
const near = (a, b) => { let i = 0; while (a[i] === b[i]) i++; return `  글만 다름\n  웹  ${a.slice(Math.max(0, i - 60), i + 60)}\n  C++ ${b.slice(Math.max(0, i - 60), i + 60)}`; };
const LV = Object.keys(AI_LEVEL);
let bad = 0;
for (let g = 0; g < games && !bad; g++) {
  const seed = seed0 + g, human = seed % 3 === 2, la = LV[seed % LV.length], lb = LV[(seed >> 2) % LV.length], want = cpp(seed, LV.indexOf(la), LV.indexOf(lb), steps, +human), r = play(seed, la, lb, human, want);
  if (typeof r === 'object') { console.log(`씨앗 ${seed} ${human ? '사람 흉내' : la} : ${lb} 똑같음 (${r.n}번 견줌, ${Math.floor(r.age / 60)}분 ${Math.floor(r.age % 60)}초, 처치 ${r.kills.join(' : ')}, 이긴 쪽 ${r.win})`); continue; }
  bad++;
  console.log(`씨앗 ${seed} ${human ? '사람 흉내' : la} : ${lb} ${r}걸음(${(r / 30).toFixed(1)}초)에서 달라짐`);
  const A = play(seed, la, lb, human, null, r), C = cpp(seed, LV.indexOf(la), LV.indexOf(lb), steps, +human, r).join('\n');
  if (typeof A !== 'string') { console.log('  끝나는 때가 다름', A, C.slice(0, 200)); continue; }
  try { const d = diff(JSON.parse(A), JSON.parse(C)); console.log(d.map((q) => '  ' + q).join('\n') || near(A, C)); } catch (e) { console.log(String(e), C.slice(0, 500)); }
}
process.exit(bad ? 1 : 0);
