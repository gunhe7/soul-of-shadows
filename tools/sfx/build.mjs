// 고른 효과음을 다듬어 한 덩어리로 이어 붙이고 js/sfx.js 로 적는다.
//   node tools/sfx/build.mjs <wav 폴더>      (wav 이름: 소리이름-씨앗.wav, 만드는 법은 make.mjs)
// 하는 일: 앞의 빈 자리를 잘라 누르는 순간 들리게 하고, 길이를 줄이고, 아주 낮은 웅웅거림을 걷고, 크기를 맞춘다.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIST, PICK, MIX, SLOW } from './list.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), RATE = 44100, GAP = 0.05, MARK = 0.05;

/** 16비트나 32비트 실수 wav 를 한 줄 소리로 읽는다 */
export function read(file) {
  const b = fs.readFileSync(file); let p = 12, f = null, d = null;
  while (p + 8 <= b.length) { const id = b.toString('latin1', p, p + 4), n = b.readUInt32LE(p + 4); if (id === 'fmt ') f = { ch: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) }; if (id === 'data') d = b.subarray(p + 8, p + 8 + n); p += 8 + n + (n & 1); }
  if (f.rate !== RATE) throw new Error(`${file}: ${f.rate}Hz`);
  const w = f.bits / 8, n = Math.floor(d.length / w / f.ch), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < f.ch; c++) { const o = (i * f.ch + c) * w; s += w === 2 ? d.readInt16LE(o) / 32768 : d.readFloatLE(o); } out[i] = s / f.ch; }
  return out;
}
/** 5ms 마다의 크기 */
export const levels = (m, h = Math.round(RATE * 0.005)) => Array.from({ length: Math.floor(m.length / h) }, (_, i) => { let s = 0; for (let k = 0; k < h; k++) s += m[i * h + k] ** 2; return Math.sqrt(s / h); });
/** 2차 필터(RBJ). 낮은 쪽 선반(db), 높은 쪽 선반(db, high), 낮은 쪽만 통과(db 없음) */
function biquad(m, f, db, high = false) {
  const w = (2 * Math.PI * f) / RATE, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, out = new Float32Array(m.length); let q;
  if (db === undefined) q = [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al];
  else { const A = 10 ** (db / 40), s = 2 * Math.sqrt(A) * al; q = high ? [A * (A + 1 + (A - 1) * c + s), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - s), A + 1 - (A - 1) * c + s, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - s] : [A * (A + 1 - (A - 1) * c + s), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - s), A + 1 + (A - 1) * c + s, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - s]; }
  const [b0, b1, b2, a0, a1, a2] = q; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < m.length; i++) { const x = m[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; (x2 = x1), (x1 = x), (y2 = y1), (y1 = y), (out[i] = y); }
  return out;
}
const power = (m) => m.reduce((s, v) => s + v * v, 1e-12);
/** 거의 낮은 울림뿐인 소리는 작은 스피커에서 들리지 않는다. 배음을 살리고 150Hz 아래의 몫이 share 가 될 때까지 덜어 낸다 */
function lift(m, share = 0.55) {
  const part = (x) => power(biquad(x, 150)) / power(x);
  if (part(m) <= share + 0.08) return m;
  const top = m.reduce((v, x) => Math.max(v, Math.abs(x)), 0);
  let y = m.map((v) => Math.tanh((v / top) * 2.4) + 0.15 * Math.tanh((v / top) * 2.4) ** 2);
  for (let i = 0; i < 7 && part(y) > share; i++) y = biquad(y, 170, -2.5);
  return y;
}
/** 쉿소리에 몰린 소리는 귀에 따갑다. 7kHz 위의 몫이 share 가 될 때까지 덜어 낸다 */
function tame(m, share = 0.35) {
  const part = (x) => 1 - power(biquad(biquad(x, 7000), 7000)) / power(x);
  for (let i = 0; i < 7 && part(m) > share; i++) m = biquad(m, 5500, -2.5, true);
  return m;
}
/** 천천히 틀어 음을 내린 소리 */
const slow = (m, k) => Float32Array.from({ length: Math.floor((m.length - 3) / k) }, (_, i) => { const x = i * k + 1, j = Math.floor(x), f = x - j, [a, b, c, d] = [m[j - 1], m[j], m[j + 1], m[j + 2]]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); });
/** 앞뒤를 잘라 다듬은 소리. rate 가 1보다 작으면 그만큼 낮고 느리게 */
export function trim(src, max, strike, rate = 1) {
  let m = rate === 1 ? Float32Array.from(src) : slow(src, rate);
  // 35Hz 아래를 걷는다
  { const a = 1 / (1 + (2 * Math.PI * 35) / RATE); let x0 = 0, y0 = 0; for (let i = 0; i < m.length; i++) { const x = m[i]; (y0 = a * (y0 + x - x0)), (x0 = x), (m[i] = y0); } }
  m = tame(lift(m));
  const e = levels(m), top = Math.max(...e), on = e.findIndex((v) => v > top * (strike ? 0.12 : 0.05));
  let pk = e.findIndex((v) => v > top * 0.7); // 처음으로 크게 들리는 곳
  const from = Math.max(0, strike ? Math.max(on * 0.005 - 0.006, pk * 0.005 - 0.085) : on * 0.005 - 0.01);
  let last = e.length - 1; while (last > 0 && e[last] < top * 0.012) last--;
  const len = Math.min(max, Math.max(0.12, (last + 2) * 0.005 - from)), a = Math.round(from * RATE), n = Math.min(m.length - a, Math.round(len * RATE)), out = m.slice(a, a + n);
  const fi = Math.round(RATE * (strike ? 0.004 : 0.02)), fo = Math.round(n * (len >= max - 0.01 ? 0.45 : 0.15));
  for (let i = 0; i < fi; i++) out[i] *= i / fi;
  for (let i = 0; i < fo; i++) out[n - 1 - i] *= (0.5 - 0.5 * Math.cos((Math.PI * i) / fo)) ** 1.3;
  // 귀에 들리는 크기(낮은 쪽을 덜고 높은 쪽을 조금 올려 잰 가장 큰 100ms)를 같게 맞추고, 넘치는 봉우리는 부드럽게 누른다
  let loud = 0; const w = biquad(biquad(out, 90, -14), 1500, 4, true), h = Math.min(n, Math.round(RATE * 0.1)); for (let i = 0; i + h <= n; i += h >> 3) { let s = 0; for (let k = 0; k < h; k++) s += w[i + k] ** 2; loud = Math.max(loud, Math.sqrt(s / Math.round(RATE * 0.1))); }
  const g = 0.13 / (loud || 1); for (let i = 0; i < n; i++) { const v = out[i] * g, q = Math.abs(v); out[i] = q < 0.6 ? v : Math.sign(v) * (0.6 + 0.36 * Math.tanh((q - 0.6) / 0.36)); }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2], parts = [], map = {}; let at = 0;
  const push = (x) => (parts.push(x), (at += x.length));
  const head = new Float32Array(Math.round(RATE * 0.3)); for (let i = 0; i < RATE * 0.004; i++) head[Math.round(RATE * MARK) + i] = 0.8 * Math.cos((2 * Math.PI * 1500 * i) / RATE);
  push(head);
  for (const k of Object.keys(LIST)) {
    const [, , max, , strike] = LIST[k]; map[k] = [];
    for (const [i, s] of PICK[k].entries()) { const x = trim(read(path.join(dir, `${k}-${s}.wav`)), max, strike, SLOW[k]); map[k].push([+(at / RATE).toFixed(4), +(x.length / RATE).toFixed(3), MIX[k]?.[i] ?? 1]), push(x), push(new Float32Array(Math.round(RATE * GAP))); }
  }
  const all = Buffer.concat(parts.map((x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength))), raw = path.join(dir, 'all.f32'), m4a = path.join(dir, 'all.m4a');
  fs.writeFileSync(raw, all);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', raw, '-c:a', 'aac', '-b:a', '88k', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', m4a]), fs.unlinkSync(raw);
  const js = `// tools/sfx/build.mjs 가 적는다. 직접 고치지 않는다. 이름 -> [[시작, 길이, 크기], ...]\nconst SFX_BANK = {\n  mark: ${MARK},\n  map: ${JSON.stringify(map)},\n  data: '${fs.readFileSync(m4a).toString('base64')}',\n};\n`;
  fs.writeFileSync(path.join(HERE, '../../js/sfx.js'), js);
  console.log(`소리 ${Object.values(map).reduce((n, v) => n + v.length, 0)}개, ${(at / RATE).toFixed(1)}초, js/sfx.js ${(js.length / 1e6).toFixed(2)}MB`);
}
