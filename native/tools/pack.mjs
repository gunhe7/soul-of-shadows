// C++ 게임이 읽는 꾸러미(native/build/game.pak)를 굽는다: node native/tools/pack.mjs
// 보이지 않는 크롬에서 pack.html 을 열어 게임의 js 로 모양, 셰이더, 그림을 만들고, 받은 것을 한 파일로 묶는다.
// 묶는 법: 'SOSP', 개수, [이름 길이, 이름, 자리, 담긴 크기, 푼 크기] ..., 그 뒤에 deflate 로 눌러 담은 것들
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { data, art } from './data.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'native/build');
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((f) => f && fs.existsSync(f));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const got = new Map();
let finish;
const done = new Promise((ok) => (finish = ok));

const server = http.createServer((q, r) => {
  const url = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST') {
    const bits = [];
    q.on('data', (b) => bits.push(b)).on('end', () => { const b = Buffer.concat(bits); url === '/done' ? finish(b.toString()) : got.set(url.slice(6), b); r.end('ok'); });
    return;
  }
  const f = path.join(ROOT, url);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return void ((r.statusCode = 404), r.end());
  r.setHeader('Content-Type', TYPE[path.extname(f)] || 'application/octet-stream'), fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sos-pack-'));
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--use-angle=d3d11', `--user-data-dir=${home}`, `http://127.0.0.1:${server.address().port}/native/tools/pack.html`], { stdio: 'ignore' });
const late = setTimeout(() => finish('시간 초과'), 90000);
const said = await done;
clearTimeout(late), chrome.kill(), server.close(), server.closeAllConnections();
await new Promise((ok) => (chrome.exitCode === null ? chrome.on('exit', ok) : ok()));
try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch {}
if (said !== 'ok') console.error('굽지 못했습니다:', said), process.exit(1);

for (const [name, d] of [['data.json', data], ['art.json', art]]) got.set(name, Buffer.from(JSON.stringify(d)));
const items = [...got].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, raw]) => ({ name: Buffer.from(name), raw, z: zlib.deflateRawSync(raw, { level: 9 }) }));
let at = 8 + items.reduce((s, i) => s + 14 + i.name.length, 0);
const head = Buffer.alloc(at);
head.write('SOSP', 0), head.writeUInt32LE(items.length, 4);
let o = 8;
for (const i of items) (o = head.writeUInt16LE(i.name.length, o)), (o += i.name.copy(head, o)), (o = head.writeUInt32LE(at, o)), (o = head.writeUInt32LE(i.z.length, o)), (o = head.writeUInt32LE(i.raw.length, o)), (at += i.z.length);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'game.pak'), Buffer.concat([head, ...items.map((i) => i.z)]));
console.log(`game.pak ${(at / 1e6).toFixed(1)}MB, ${items.length}개 (푼 크기 ${(items.reduce((s, i) => s + i.raw.length, 0) / 1e6).toFixed(1)}MB)`);
process.exit(0);
