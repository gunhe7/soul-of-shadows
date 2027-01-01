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
import { data, art, ui } from './data.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'native/build');
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((f) => f && fs.existsSync(f));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const got = new Map();
// 메뉴의 스타일과 그림. 스타일 안에 글로 적힌 그림(커서, 돌결)은 떼어 내 이름을 붙인다. 귀퉁이 무늬(orn)는 게임이 직접 그린다
const pictures = [], styles = ['style', 'guide', 'social', 'rank', 'cursor'].filter((f) => fs.existsSync(path.join(ROOT, `css/${f}.css`))).map((f) => {
  const s = fs.readFileSync(path.join(ROOT, `css/${f}.css`), 'utf8').replace(/url\((?:"(data:image\/[^"]+)"|(data:image\/[^)]+))\)/g, (all, a, b) => { const src = a || b; if (/viewBox/.test(src)) return all; const name = `${f}-${pictures.length}`; pictures.push([name, src]); return `url(${name})`; });
  return [`css/${f}.css`, Buffer.from(s)];
});
for (const d of ['assets', 'assets/ui', 'assets/guide']) for (const f of fs.readdirSync(path.join(ROOT, d))) if (f.endsWith('.webp')) pictures.push([`${d}/${f}`, `/${d}/${f}`]);
pictures.push(['fate', /data:image[^']+/.exec(fs.readFileSync(path.join(ROOT, 'js/fatetex.js'), 'utf8'))[0]]); // 게임 방법에 놓이는 원판의 구슬
/** 점마다 이웃과의 차이로 바꿔 더 작게 눌리게 한다 (PNG 의 거르개와 같다). 줄마다 가장 고른 것을 고른다 */
function sieve(b) {
  const w = b.readUInt16LE(0) * 4, h = b.readUInt16LE(2), out = Buffer.alloc(4 + h * (w + 1)), tries = [0, 1, 2, 3].map(() => Buffer.alloc(w));
  b.copy(out, 0, 0, 4);
  for (let y = 0; y < h; y++) {
    const at = 4 + y * w, sum = [0, 0, 0, 0];
    for (let x = 0; x < w; x++) {
      const v = b[at + x], l = x > 3 ? b[at + x - 4] : 0, u = y ? b[at + x - w] : 0, c = y && x > 3 ? b[at + x - w - 4] : 0, p = l + u - c, pl = Math.abs(p - l), pu = Math.abs(p - u), pc = Math.abs(p - c);
      const g = [v, v - l, v - u, v - (pl <= pu && pl <= pc ? l : pu <= pc ? u : c)];
      for (let k = 0; k < 4; k++) { const q = g[k] & 255; tries[k][x] = q, sum[k] += q < 128 ? q : 256 - q; }
    }
    const best = sum.indexOf(Math.min(...sum)), o = 4 + y * (w + 1);
    out[o] = best, tries[best].copy(out, o + 1);
  }
  return out;
}
let finish;
const done = new Promise((ok) => (finish = ok));

const server = http.createServer((q, r) => {
  const url = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST') {
    const bits = [];
    q.on('data', (b) => bits.push(b)).on('end', () => { const b = Buffer.concat(bits); url === '/done' ? finish(b.toString()) : got.set(url.slice(6), b); r.end('ok'); });
    return;
  }
  if (url === '/pictures') return void r.end(JSON.stringify(pictures));
  const f = path.join(ROOT, url);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return void ((r.statusCode = 404), r.end());
  r.setHeader('Content-Type', TYPE[path.extname(f)] || 'application/octet-stream'), fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sos-pack-'));
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--use-angle=d3d11', `--user-data-dir=${home}`, `http://127.0.0.1:${server.address().port}/native/tools/pack.html`], { stdio: 'ignore' });
const late = setTimeout(() => finish('시간 초과'), 150000);
const said = await done;
clearTimeout(late), chrome.kill(), server.close(), server.closeAllConnections();
await new Promise((ok) => (chrome.exitCode === null ? chrome.on('exit', ok) : ok()));
try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch {}
if (said !== 'ok') console.error('굽지 못했습니다:', said), process.exit(1);

for (const [name, d] of [['data.json', data], ['art.json', art], ['ui.json', ui]]) got.set(name, Buffer.from(JSON.stringify(d)));
for (const [name, d] of got) if (name.startsWith('img/')) got.set(name, sieve(d));
for (const [name, d] of styles) got.set(name, d);
for (const f of fs.readdirSync(path.join(ROOT, 'assets/hall'))) got.set(`hall/${f}`, fs.readFileSync(path.join(ROOT, 'assets/hall', f))); // 홈의 배경: 이미 그래픽 장치가 읽는 꼴이다
for (const f of ['intro', 'bgm', 'bgm-home']) got.set(`snd/${f}.m4a`, fs.readFileSync(path.join(ROOT, `assets/${f}.m4a`)));
{ const { data: song, ...map } = new Function(`${fs.readFileSync(path.join(ROOT, 'js/sfx.js'), 'utf8')}; return SFX_BANK`)(); got.set('snd/bank.m4a', Buffer.from(song, 'base64')), got.set('snd/bank.json', Buffer.from(JSON.stringify(map))); }
for (const f of fs.readdirSync(path.join(ROOT, 'assets/fonts'))) if (f.endsWith('.woff2')) got.set(`font/${f}`, fs.readFileSync(path.join(ROOT, 'assets/fonts', f)));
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
