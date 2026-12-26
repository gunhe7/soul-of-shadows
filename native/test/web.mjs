// C++ 게임과 크롬의 웹 게임이 서로 겨룰 수 있는지: node native/test/web.mjs [앱먼저 | 웹먼저] [--turn]
// 진짜 WebRTC 로 이 컴퓨터 안에서 잇는다. 이름표와 기록 서버는 가짜를 쓰므로 진짜 서버에는 닿지 않는다
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startNames } from './names.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '../..'), BUILD = path.join(HERE, '../build');
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((f) => f && fs.existsSync(f));
const { startFake } = await import(pathToFileURL(path.join(ROOT, '../four-shadows/tools/fake-firebase.mjs')));
const which = process.argv[2] || '앱먼저', cloud = await startFake(), names = await startNames();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(`${yes ? '  맞음' : '✗ 틀림'}  ${what}${more ? `  (${more})` : ''}`); };

// 웹 게임: 페이지에 끼워 넣은 대본이 스스로 누르고 결과를 돌려준다
const script = `<script>
addEventListener('error', (e) => tell('오류 ' + e.message));
const tell = (t) => navigator.sendBeacon('/tell', String(t));
localStorage.setItem('soul-of-shadows-cloud-dev', ${JSON.stringify(JSON.stringify(cloud.cloud))});
localStorage.setItem('soul-of-shadows-name', '"크롬"'), localStorage.setItem('soul-of-shadows-hints', '9');
{
  const Old = RTCPeerConnection;
  window.RTCPeerConnection = class extends Old { constructor(c) { super({ ...c, iceServers: [] }), this.addEventListener('connectionstatechange', () => tell('줄 ' + this.connectionState)); } };
}
addEventListener('DOMContentLoaded', async () => {
  Object.assign(Net.OPTS, { host: '127.0.0.1', port: ${new URL(names.url).port}, path: '/', secure: false, key: 'peerjs' });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, s = 40) => { for (const t = Date.now(); Date.now() - t < s * 1000; await wait(50)) { const v = f(); if (v) return v; } tell('나타나지 않음 ' + f); return null; };
  const $$ = (q) => { const e = document.querySelector(q); return e && e.offsetParent !== null ? e : null; }, click = async (q) => { const e = await until(() => $$(q)); e?.click(); };
  await until(() => document.querySelector('#load')?.classList.contains('gone')), tell('홈');
  if (${which === '앱먼저'}) await until(() => window.goNow), await 0;
  await click('[data-do=play]'), await wait(400), await click('#modes .mode-card:nth-child(2)');
  await until(() => document.body.dataset.screen === 'match', 60), tell('만남');
  await click('#prep .btn.gold');
  await until(() => App.match?.v?.ph === 'fight', 60), tell('싸움');
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', key: 's' })), await wait(2500), dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS', key: 's' }));
  await wait(3500);
  const v = App.match.v;
  tell('판 ' + JSON.stringify({ ph: v.ph, units: Object.values(v.units || v.u || []).slice(0, 10).map((u) => [Math.round(u.x * 10) / 10, Math.round((u.y ?? u.z) * 10) / 10]) }));
  await until(() => /나갔습니다|끊겼습니다/.test(document.querySelector('#modal')?.textContent || ''), 40), tell('끝 ' + document.querySelector('#modal')?.textContent);
});
setInterval(async () => { if (!window.goNow && (await (await fetch('/go')).text()) === '1') window.goNow = true; }, 200);
</script>`;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const told = [];
let go = false;
const server = createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/tell') { let s = ''; q.on('data', (b) => (s += b)), q.on('end', () => { told.push(s), process.env.SHOW && console.log(`[크롬] ${s}`), r.end(); }); return; }
  if (p === '/go') return void r.end(go ? '1' : '0');
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (p === '/sw.js' || !f.startsWith(path.resolve(ROOT)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return void ((r.statusCode = 404), r.end());
  r.setHeader('content-type', TYPES[path.extname(f).slice(1)] || 'application/octet-stream');
  if (p === '/') return void r.end(fs.readFileSync(f, 'utf8').replace(/<script/, script.replace(/\$/g, '$$$$') + '<script'));
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'soul-web-')), dir = path.join(BUILD, 'net', which === '앱먼저' ? 'w1' : 'w2');
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--mute-audio', '--window-size=1000,600', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--user-data-dir=${tmp}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
for (const f of fs.readdirSync(path.join(dir, 'data'))) fs.unlinkSync(path.join(dir, 'data', f));
fs.copyFileSync(path.join(BUILD, 'play.exe'), path.join(dir, 'play.exe'));
try { fs.unlinkSync(path.join(dir, 'game.pak')); } catch { /* 처음 */ }
fs.linkSync(path.join(BUILD, 'game.pak'), path.join(dir, 'game.pak'));
fs.writeFileSync(path.join(dir, 'data/save.json'), JSON.stringify({ name: '하늘', unit: 1, hints: 9 }));
fs.writeFileSync(path.join(dir, 'do.txt'), ['until #home', 'until #load.gone', 'wait 0.5', 'click [data-do=play]', 'until #modes', 'wait 0.4', 'click #modes .mode-card:nth-child(2)', 'until body[data-screen=match]', 'until #prep', 'wait 0.5', 'text #prep', 'click #prep .btn.gold', 'wait 12', 'stat', 'down KeyW', 'wait 2.5', 'up KeyW', 'wait 3', 'stat', 'fps 3', 'leave', 'wait 3'].join('\n') + '\n');
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms; await wait(100)) if (f()) return true; return false; };
const log = path.join(dir, 'log.txt');
fs.rmSync(log, { force: true });
let app = null;
const late = setTimeout(() => (console.log('시간이 다 되었다\n' + told.join('\n')), done(2)), 95000);
function done(code) { clearTimeout(late), app?.kill(), chrome.kill(), names.close(), cloud.close(), server.close(), server.closeAllConnections(), setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* 다음에 */ } process.exit(code); }, 800); }
await until(() => told.includes('홈'), 40000);
if (which === '웹먼저') await until(() => names.log.some((l) => /^\+ .*quickmatch/.test(l)), 15000), await wait(500);
app = spawn(path.join(dir, 'play.exe'), [], { cwd: dir, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, SOUL_DRIVE: path.join(dir, 'do.txt'), SOUL_DRIVE_LOG: log, SOUL_SIZE: '1280x720', SOUL_STRICT: '1', SOUL_CLOUD: cloud.cloud.hosts.db, SOUL_PEER: names.url } });
let err = '';
app.stderr.on('data', (b) => (err += b));
if (which === '앱먼저') await until(() => names.log.some((l) => /^\+ .*quickmatch/.test(l)), 25000), await wait(300), (go = true);
await new Promise((r) => app.on('close', r)), await until(() => told.some((t) => t.startsWith('끝')), 6000);
const l = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '', stat = [...l.matchAll(/^판: (.*)$/gm)].map((m) => m[1]);
console.log(`— ${which}`);
ok('크롬과 C++ 게임이 이어졌다', told.includes('줄 connected'), told.filter((t) => t.startsWith('줄')).join(', '));
ok('C++ 쪽이 싸웠다', stat[1]?.startsWith('fight'), stat[1]);
ok('크롬 쪽이 싸웠다', told.some((t) => t.startsWith('판 {"ph":"fight"')), told.find((t) => t.startsWith('판')));
ok('C++ 쪽이 나가면 크롬이 안다', told.some((t) => t.startsWith('끝') && /나갔습니다/.test(t)), told.find((t) => t.startsWith('끝')));
ok('크롬에 오류가 없다', !told.some((t) => t.startsWith('오류')), told.filter((t) => t.startsWith('오류')).slice(0, 3).join(' | '));
if (bad) console.log([...told, '--- C++', l, err.slice(-2500), '--- 이름표', ...names.log.slice(-20)].join('\n'));
console.log(bad ? `틀린 것 ${bad}가지` : '모두 맞음');
done(bad ? 1 : 0);
