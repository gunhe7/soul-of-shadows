// C++ 로 옮긴 소리를 웹 게임의 소리와 견준다. 같은 주사위로 두 쪽의 소리를 하나씩 파일에 담아 파형과 크기를 맞춰 본다 (스피커로는 나오지 않는다)
// node native/test/sound.mjs [이름의 일부]     먼저: node native/tools/pack.mjs, node native/tools/build.mjs sound
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), B = path.join(ROOT, 'native/build'), only = process.argv[2] || '';
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((f) => f && fs.existsSync(f));
const spots = ['daze', 'flash', 'heal', 'recall', 'die', 'rise', 'thud', 'puff', 'crack', 'tower', 'burst', 'warp'].map((n, i) => `${n} ${[-0.6, 0, 0.4][i % 3]} ${i % 2 ? 0.45 : 0.9}`);
const plain = ['level', 'learn', 'rally', 'aimed', 'coreCrack', 'warn', 'shift', 'omen', 'count', 'fight', 'open', 'no', 'select', 'tick', 'click', 'pouch', 'cutin', 'card', 'place', 'meet', 'summon', 'ask'];
const more = [0, 1, 2, 3, 4].map((k) => `slash ${k} ${k % 3} ${k * 0.3 - 0.6} 0.9 1`).concat(['hit 1 0.3 1 1', 'hit 0 -0.3 0.4 0', 'block 0.2', 'charge 0.8 0.3 0.7', 'pop 0.3 0.8 1', 'pop -0.2 0.5 0', 'towerFall 0.3 0.8 0 0', 'towerFall 0 1 1 1', 'soul down', 'soul free', 'spin 0.8', 'notch 0.8 9', 'seat 0', 'seat 6', 'breach 0.8', 'boon 1', 'boon 0', 'take 1', 'take 0', 'gold 1', 'gold 0', 'wave 1 1', 'wave 0 0', 'over 1', 'over 0', 'draw 2', 'draw 0', 'equip 1', 'merge 3', 'scoop 2', 'lock 1 1'],
  ['guardq', 'guardr', 'bladeq', 'blader', 'mageq', 'mageburst', 'mager', 'starq', 'starr', 'starburst', 'rogueq', 'roguer'].map((k) => `skill ${k.replace(/(q|r|burst)$/, ' $1')} 0.25 0.9`),
  ['chain', 'bounce', 'heat', 'shade', 'rush', 'leap', 'ward', 'will', 'frost', 'vortex', 'push', 'hush', 'clone'].map((k) => `orb ${k} -0.35 0.85`), ['eclipse', 'over', 'rich', 'force', 'scramble', 'ward', 'titan'].map((k) => `fate ${k}`), ['open', 'rise', 'glass', 'sink', 'shut'].map((k) => `rite ${k}`),
  ['roar 0', 'die 1', 'slam 0', 'swipe 0', 'breath 1', 'gust 1', 'bolt 2', 'call 2', 'bite 3'].map((k) => `beast ${k} 0.2 0.8`));
const all = [...spots, ...plain, ...more].filter((n) => n.includes(only)), GROUP = 8, SR = 48000, SLOT = 5;
const groups = [];
for (const bank of [0, 1]) for (let i = 0; i < all.length; i += GROUP) groups.push({ bank, list: all.slice(i, i + GROUP).map((n, k) => ({ n, seed: 1000 + i + k })) });

const page = `<script>
// 소리를 스피커 대신 메모리에 담는 가짜 바탕
const src = {};
let pool = null; // 푼 묶음은 하나를 함께 쓴다
function dice(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const real = Math.random, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
async function one(g, i) {
  const c = new OfflineAudioContext(2, g.list.length * ${SLOT * SR}, ${SR});
  let slot = 0, opened = null;
  const open = c.decodeAudioData.bind(c);
  c.decodeAudioData = (b) => (opened = pool = pool || open(b));
  Object.defineProperty(c, 'currentTime', { get: () => slot * ${SLOT} }), Object.defineProperty(c, 'state', { get: () => 'running' });
  const win = { AudioContext: function () { return c; } }, timers = [];
  Math.random = dice(1);
  const Synth = new Function('window', 'setTimeout', src.synth.replace('return { ac,', 'return { hiss, cast, BODY, ac,') + ';return Synth')(win, () => {});
  Synth.ac(), Synth.hiss(c), Object.keys(Synth.BODY).forEach((n) => Synth.cast(c, n)), Synth.dust(c, { vol: 1e-9, dur: 0.02, rev: 0 });
  let time = 0;
  const Sound = new Function('Synth', 'RULE', 'clamp', 'Audio', 'setInterval', 'performance', g.bank ? src.sfx + src.sound : src.sound + ';return Sound', ...[])(Synth, { FLY: src.fly }, clamp, function () { return {}; }, () => {}, { now: () => time });
  const S = Sound;
  S.unlock();
  if (g.bank) await opened, await new Promise((r) => setTimeout(r, 30));
  for (const e of g.list) {
    const [f, ...a] = e.n.split(' '), v = a.map((x) => (isNaN(x) ? x : +x));
    Math.random = dice(e.seed), (time = slot * ${SLOT * 1000});
    if (['slash'].includes(f)) v[4] = !!v[4]; if (f === 'hit') (v[0] = !!v[0]), (v[3] = !!v[3]);
    if (S[f](...v) === undefined) {} slot++;
  }
  Math.random = real;
  const b = await c.startRendering(), o = new Int16Array(b.length * 2), l = b.getChannelData(0), r = b.getChannelData(1), q = (x) => Math.round(clamp(x, -1, 1) * 32767);
  for (let k = 0; k < b.length; k++) (o[k * 2] = q(l[k])), (o[k * 2 + 1] = q(r[k]));
  await fetch('/got/' + i, { method: 'POST', body: o.buffer });
}
(async () => {
  try {
    const job = await (await fetch('/job')).json();
    src.fly = job.fly;
    for (const f of ['synth', 'sound', 'sfx']) src[f] = await (await fetch('/js/' + f + '.js')).text();
    src.sound = src.sound.replace("'use strict';", '');
    src.sfx = src.sfx + ';'; src.sound += ';return Sound';
    for (let i = 0; i < job.groups.length; i += 6) await Promise.all(job.groups.slice(i, i + 6).filter((g) => !g.bank).map((g) => one(g, job.groups.indexOf(g))));
    const rest = job.groups.filter((q) => q.bank);
    await one(rest[0], job.groups.indexOf(rest[0]));
    for (let i = 1; i < rest.length; i += 5) await Promise.all(rest.slice(i, i + 5).map((g) => one(g, job.groups.indexOf(g))));
    const c = new OfflineAudioContext(2, 48000, 48000), b = await c.decodeAudioData(await (await fetch('/assets/intro.m4a')).arrayBuffer());
    await fetch('/got/intro', { method: 'POST', body: b.getChannelData(0).slice().buffer });
    await fetch('/done', { method: 'POST', body: 'ok' });
  } catch (e) { await fetch('/done', { method: 'POST', body: String(e.stack || e) }); }
})();
</script>`;
const got = new Map(), fly = +/\bFLY\s*[:=]\s*([\d.]+)/.exec(fs.readFileSync(path.join(ROOT, 'js/sim.js'), 'utf8'))[1];
let finish;
const done = new Promise((ok) => (finish = ok));
const server = http.createServer((q, r) => {
  const url = q.url.split('?')[0];
  if (q.method === 'POST') { const bits = []; q.on('data', (b) => bits.push(b)).on('end', () => { const b = Buffer.concat(bits); url === '/done' ? finish(b.toString()) : got.set(url.slice(5), b); r.end('ok'); }); return; }
  if (url === '/') return void (r.setHeader('Content-Type', 'text/html; charset=utf-8'), r.end(page));
  if (url === '/job') return void r.end(JSON.stringify({ groups, fly }));
  const f = path.join(ROOT, url);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return void ((r.statusCode = 404), r.end());
  fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sos-sound-')), began = Date.now();
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--mute-audio', `--user-data-dir=${tmp}/chrome`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
// 그동안 C++ 쪽도 담는다
const mine = [0, 1].map((bank) => new Promise((ok) => {
  const f = path.join(tmp, `list${bank}.txt`);
  fs.writeFileSync(f, groups.filter((g) => g.bank === bank).map((g) => 'clear\n' + g.list.map((e) => `${e.seed} ${e.n}\n`).join('')).join(''));
  const p = spawn(path.join(B, 'sound.exe'), [path.join(B, 'game.pak'), f, ...(bank ? [path.join(tmp, 'intro.raw')] : [])]), bits = [], said = [];
  p.stdout.on('data', (b) => bits.push(b)), p.stderr.on('data', (b) => said.push(b)), p.on('close', (code) => (console.log(Buffer.concat(said).toString().trim() + (code ? ` (끝난 값 ${code})` : '')), ok(Buffer.concat(bits))));
}));
const late = setTimeout(() => finish('시간 초과'), 100000), said = await done;
clearTimeout(late), chrome.kill(), server.close(), server.closeAllConnections();
const files = await Promise.all(mine);
console.log(`크롬 ${said}, ${((Date.now() - began) / 1000).toFixed(0)}초`);

const floats = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), shorts = (b) => new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
/** 두 파형을 밀어 가며 가장 잘 맞는 자리와 닮은 정도, 크기의 차이(dB)를 찾는다 */
function match(a, b, reach = 240) {
  let ea = 0, eb = 0, top = -2, at = 0;
  for (let i = 0; i < a.length; i++) (ea += a[i] * a[i]), (eb += b[i] * b[i]);
  if (!ea || !eb) return { r: ea === eb ? 1 : 0, at: 0, db: ea === eb ? 0 : 99 };
  const try_ = (d, step) => { let s = 0; for (let i = Math.max(0, -d); i < Math.min(a.length, b.length - d); i += step) s += a[i] * b[i + d]; return (s * step) / Math.sqrt(ea * eb); };
  let best = -2, q = 0; const near = (c) => { for (let d = c - 2; d <= c + 2; d++) { const r = try_(d, 1); if (r > best) (best = r), (q = d); } };
  near(0);
  if (best < 0.98) { for (let d = -reach; d <= reach; d++) { const r = try_(d, 7); if (r > top) (top = r), (at = d); } near(at); }
  return { r: best, at: q, db: 10 * Math.log10(eb / ea) };
}
/** 20ms 마다의 크기를 견준다: 잡음처럼 파형이 어긋나도 크기의 흐름은 같아야 한다 */
function flow(a, b) { const N = 960; let d = 0, s = 0; for (let i = 0; i + N <= a.length; i += N) { let x = 0, y = 0; for (let k = 0; k < N; k++) (x += a[i + k] ** 2), (y += b[i + k] ** 2); (x = Math.sqrt(x)), (y = Math.sqrt(y)), (d += Math.abs(x - y)), (s += x); } return s ? (100 * d) / s : 0; }
const rows = [];
for (const bank of [0, 1]) {
  const m = shorts(files[bank]), L = SLOT * SR * 2;
  let k = 0;
  groups.forEach((g, i) => {
    if (g.bank !== bank) return;
    const c = got.has(String(i)) ? shorts(got.get(String(i))) : null;
    g.list.forEach((e, j) => {
      const a = c ? c.subarray(j * L, (j + 1) * L) : new Int16Array(L), b = m.subarray(k * L, (k + 1) * L), one = (x, s) => { const o = new Float32Array(L / 2); for (let q = 0; q < o.length; q++) o[q] = (x[q * 2 + s] ?? 0) / 32768; return o; };
      // 왼쪽과 오른쪽 가운데 더 다른 쪽을 적는다
      const both = [0, 1].map((s) => { const x = one(a, s), y = one(b, s); return { n: `${bank ? '묶음' : '합성'} ${e.n}`, ...match(x, y), flow: flow(x, y), top: x.reduce((t, v) => Math.max(t, Math.abs(v)), 0) }; });
      rows.push(both[0].r < both[1].r ? both[0] : both[1]), k++;
    });
  });
}
if (got.has('intro') && fs.existsSync(path.join(tmp, 'intro.raw'))) { const a = floats(got.get('intro')), b = floats(fs.readFileSync(path.join(tmp, 'intro.raw'))); rows.push({ n: '로고의 음악', ...match(a, b, 3000), flow: 0, top: 0 }), console.log(`로고의 음악 길이 ${a.length} : ${b.length}`); }
rows.sort((x, y) => x.r - y.r);
const show = (r) => `${r.n.padEnd(26)} 닮음 ${r.r.toFixed(4)}  밀림 ${r.at}  크기 ${r.db.toFixed(2)}dB  흐름 차이 ${r.flow.toFixed(1)}%  꼭대기 ${r.top.toFixed(3)}`;
// 푸는 기계와 빠르기를 바꾸는 셈이 다르고 시작이 한 표본 안에서 어긋나기도 해서, 높은 소리의 파형은 조금 다르다. 크기는 같아야 한다
const bad = rows.filter((r) => r.r < 0.94 || Math.abs(r.db) > 0.5);
console.log(rows.filter((r) => r.n === '로고의 음악').map(show).join(''));
console.log((bad.length ? bad.slice(0, 40) : rows.slice(0, 6)).map(show).join('\n'));
console.log(`소리 ${rows.length}가지 가운데 다른 것 ${bad.length}가지. 닮음의 가운데 값 ${rows[rows.length >> 1].r.toFixed(5)}`);
if (process.argv.includes('--keep')) console.log(tmp); else try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch { /* 크롬이 아직 잡고 있다 */ }
process.exit(bad.length || said !== 'ok' ? 1 : 0);
