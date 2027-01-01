// C++ 로 옮긴 몸짓과 효과가 웹 게임과 똑같이 그리는지 장면마다 견준다. 그리지는 않고, 무엇을 어디에 그리라고 했는지(모양, 유닛의 뼈, 효과, 빛, 소리, 글자)를 받아 적어 맞춰 본다
// node native/test/view.mjs [이름 ...]     먼저: node native/tools/data.mjs, node native/tools/build.mjs view
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(ME), '../..'), B = path.join(ROOT, 'native/build');
// 이름: [너비, 높이, 내 편, 씨앗, 한 장의 시간, 장면 수, 하는 일]
const PLAYS = {
  start: [1920, 1080, 0, 5, 1 / 60, 3600, { home: 420 }], // 홈, 의식, 첫 싸움
  long: [1920, 1080, 0, 11, 1 / 30, 9000, {}],
  other: [2560, 1080, 1, 12, 1 / 30, 9000, { slow: 1 }],
  tour: [1280, 1024, 0, 13, 1 / 30, 8000, { tour: 1 }], // 지도와 아군을 들여다보며 겨눈다
  win: [1920, 1080, 0, 21, 1 / 60, 3400, { end: 1, at: 8 }],
  lose: [1920, 1080, 1, 22, 1 / 60, 3400, { end: 0, at: 8 }],
  all: [1920, 1080, 0, 31, 1 / 60, 7000, { forge: 1 }], // 소식을 종류마다 일부러 보낸다
};
const names = process.argv.slice(2).filter((a) => a !== '--one');

if (!process.argv.includes('--one')) {
  const todo = names.length ? names : Object.keys(PLAYS), heard = {};
  let bad = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (todo.length) {
      const n = todo.shift(), p = spawn(process.execPath, [ME, n, '--one'], { cwd: ROOT }), bits = [];
      p.stdout.on('data', (b) => bits.push(b)), p.stderr.on('data', (b) => bits.push(b));
      const code = await new Promise((ok) => p.on('close', ok)), s = Buffer.concat(bits).toString(), at = s.lastIndexOf('\nHEARD ');
      if (code) bad++;
      console.log((at < 0 ? s : s.slice(0, at)).trim());
      if (at >= 0) for (const [k, c] of Object.entries(JSON.parse(s.slice(at + 7)))) heard[k] = (heard[k] || 0) + c;
    }
  }));
  const kinds = [...new Set([...fs.readFileSync(path.join(ROOT, 'js/view.js'), 'utf8').matchAll(/case '(\w+)':/g)].map((m) => m[1]))].filter((k) => !['slam', 'swipe', 'gust', 'breath', 'bolt', 'call', 'bite', 'leap'].includes(k) && !/^(guard|blade|mage|star|rogue)/.test(k));
  console.log(`받은 소식 ${Object.keys(heard).length}가지. 한 번도 없던 것: ${kinds.filter((k) => !heard[k]).join(', ') || '없음'}`);
  process.exit(bad ? 1 : 0);
}

const name = names[0], [WIDE, HIGH, side, seed, DT, FRAMES, job] = PLAYS[name];
// ------------------------------------------------ 받아 적기
const enc = new TextEncoder(), hashes = new Map();
const fnv = (s) => { let h = hashes.get(s); if (h === undefined) { h = 2166136261; for (const c of enc.encode(s)) h = Math.imul(h ^ c, 16777619) >>> 0; h >>>= 0, hashes.set(s, h); } return h; };
let out = [];
const flat = (o, a) => { for (const v of a) if (typeof v === 'string') o.push(fnv(v)); else if (v && typeof v === 'object') flat(o, v); else o.push(+(v ?? 0)); };
const rec = (tag, ...a) => { const at = out.length + 1; out.push(tag, 0), flat(out, a), (out[at] = out.length - at - 1); };
const css = (s) => {
  if (typeof s !== 'string') return s.stops ? [s.at, s.stops] : s;
  if (s[0] === '#') { const h = s.length < 6 ? [...s.slice(1)].map((c) => c + c).join('') : s.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).concat(1); }
  const n = s.match(/[\d.]+/g).map(Number);
  return [n[0] / 255, n[1] / 255, n[2] / 255, n[3] ?? 1];
};
const ALIGN = { left: 0, center: 1, right: 2 }, BASE = { alphabetic: 0, middle: 1, top: 2, bottom: 3 };
const g = {
  fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, font: '400 10px x', textAlign: 'left', textBaseline: 'alphabetic', lineJoin: '',
  setTransform() {}, clearRect() {}, save: () => rec(40), restore: () => rec(41), translate: (x, y) => rec(42, x, y), rotate: (a) => rec(43, a), beginPath: () => rec(45), moveTo: (x, y) => rec(46, x, y), lineTo: (x, y) => rec(47, x, y),
  arc: (...a) => rec(48, ...a), rect: (...a) => rec(49, ...a), closePath: () => rec(50), fill: () => rec(51, css(g.fillStyle), g.globalAlpha), stroke: () => rec(52, css(g.strokeStyle), g.lineWidth, g.globalAlpha), clip: () => rec(53),
  fillRect: (...a) => rec(54, ...a, css(g.fillStyle), g.globalAlpha), drawImage: (p, ...a) => rec(56, p.src, ...a, g.globalAlpha),
  createLinearGradient: (...at) => ({ at, stops: [], addColorStop(k, c) { this.stops.push(k, css(c)); } }),
};
for (const [n, op] of [['fillText', 30], ['strokeText', 31]]) g[n] = (s, x, y) => { const [w, px] = g.font.split(' '); rec(op, s, x, y, +w, parseFloat(px), ALIGN[g.textAlign], BASE[g.textBaseline], op === 31 ? g.lineWidth : 0, g.globalAlpha, css(op === 31 ? g.strokeStyle : g.fillStyle)); };

// ------------------------------------------------ 웹 게임을 브라우저 없이
const js = (f) => fs.readFileSync(path.join(ROOT, 'js', `${f}.js`), 'utf8').replace(/'use strict';/g, '');
const cv = { clientWidth: WIDE, clientHeight: HIGH, width: 0, height: 0, getContext: () => g };
const once = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('바꿀 곳이 없음: ' + a); return s.replace(a, () => b); };
const files = ['util', 'map', 'mesh', 'arena', 'decor', 'shaders', 'heroglsl', 'heroes', 'motion', 'beasts', 'lods', 'beastmotion', 'orbart', 'orbtex', 'skills', 'sim', 'rift', 'post', 'fate', 'fatetex', 'engrave', 'wheelglsl', 'wheelart', 'ai'].map(js);
files.push(once(once(js('render'), 'let gl, cv,', 'let gl, cv = CV,'), 'W = 0, H = 0, float', 'W = CV.clientWidth, H = CV.clientHeight, float'), js('view'));
let luck = 0;
const ctx = vm.createContext({ console, atob, performance, CV: cv, Image: class { naturalWidth = 1; }, document: { createElement: () => ({ getContext: () => null, style: {} }), body: {} }, innerWidth: WIDE, innerHeight: HIGH, devicePixelRatio: 1, window: {}, luck: () => luck, Sound: new Proxy({}, { get: (_, k) => (...a) => rec(10, k, ...a) }) });
const { R, View, Sim, Bot, FateWheel, KINDS, ORB_IDS, RULE, BEASTS, FATES } = vm.runInContext(`${files.join('\n;\n')}\n;buildAll(); Math.random = luck; ({ R, View, Sim, Bot, FateWheel, KINDS, ORB_IDS, RULE, BEASTS, FATES })`, ctx);
const WHITE = [1, 1, 1], S = FateWheel.state;
Object.assign(R, {
  inst: (n, o) => rec(1, n, o.x, o.y, o.z, o.s || 1, o.c || WHITE, o.seed, o.yaw, o.pitch, o.roll, o.sq || 1, o.flash, o.dz, o.real, o.ghost, o.crown, o.hot, o.kind, o.drag),
  hero: (k, o, b) => (rec(2, k, o.x, o.y, o.z, o.s || 1, o.c || WHITE, o.seed, o.flash, o.dz, o.real, o.ghost, o.hot, o.sq || 1), rec(20, [...b])),
  quad: (m, t, x, y, z, rot, sx, sy, c, a, q0, q1, q2, q3, ex, ey, ez) => rec(3, m, t, x, y, z, rot, sx, sy, c, a, q0, q1, q2, q3, ex, ey, ez),
  light: (...a) => rec(4, ...a), near: (x, y, z, r) => Math.hypot(x - View.cam().x, z - View.cam().z) < 24 + r,
  frame: (m) => {
    rec(5, m.time, m.glow ?? 1, m.night, m.altar, m.gray, m.hurt, m.shift, m.lid ?? 1, m.altarCol, m.tint, m.flame);
    for (const s of m.spots || []) rec(6, s);
    rec(7, R.cam.eye, R.cam.at, R.cam.pitch, R.cam.lift);
    rec(8, S.yaw, S.now, S.slot, S.lit, S.live, S.flare, S.stud, S.seatHole, S.seatT, S.seatGlow, S.show, S.lift);
    for (let h = 0; h < 7; h++) if (S.fly?.[h]) rec(9, h, S.fly[h]);
  },
});
View.init(cv, (n) => rec(11, n));

// ------------------------------------------------ 견주기
const cpp = spawn(path.join(B, 'view.exe'), [B, WIDE, HIGH].map(String), { stdio: ['pipe', 'pipe', 'inherit'] });
const TAG = { 1: '모양', 2: '유닛', 3: '효과', 4: '빛', 5: '장면', 6: '빛 닿는 곳', 7: '카메라', 8: '원판', 9: '뜬 구슬', 10: '소리', 11: '알림', 12: '방향', 20: '뼈', 30: '글', 31: '글의 테두리', 56: '그림' };
const word = (h) => { for (const [s, v] of hashes) if (v === h) return s; return h; };
const show = (a, i) => (i < a.length ? `${TAG[a[i]] || a[i]} [${[1, 10, 11, 30, 31, 56].includes(a[i]) ? word(a[i + 2]) + ', ' : ''}${Array.from(a.slice(i + ([1, 10, 11, 30, 31, 56].includes(a[i]) ? 3 : 2), i + 2 + Math.min(24, a[i + 1])), (v) => +v.toFixed(5)).join(', ')}]` : '없음');
const queue = [], heard = {};
let worst = 0, wrong = null, count = 0, marks = 0;
/** 두 줄을 맞춰 본다. 소리는 값이 적힌 만큼만 (빠진 값은 0) */
function match(a, b, at) {
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    const n = a[i + 1], m = b[j + 1];
    marks++;
    if (a[i] !== b[j] || (n !== m && a[i] !== 10)) return (wrong = { at, i, j, a, b });
    for (let k = 0; k < Math.max(n, m); k++) {
      const p = k < n ? a[i + 2 + k] : 0, q = k < m ? b[j + 2 + k] : 0, e = Math.abs(p - q) / Math.max(1, Math.abs(p) * 0.02);
      if (!(e < (a[i] > 50 && a[i] < 55 ? 0.011 : 2e-3))) return (wrong = { at, i, j, a, b, k });
      if (e > worst && !(a[i] > 50 && a[i] < 55)) worst = e;
    }
    i += 2 + n, j += 2 + m;
  }
}
let have = Buffer.alloc(0), wake = null, dead = false;
cpp.stdout.on('data', (d) => {
  have = have.length ? Buffer.concat([have, d]) : d;
  while (have.length >= 8 && !wrong) {
    const n = have.readDoubleLE(0), size = 8 + n * 8;
    if (have.length < size) break;
    const b = new Float64Array(n);
    Buffer.from(b.buffer).set(have.subarray(8, size)), (have = have.subarray(size));
    const q = queue.shift();
    match(q.out, b, q.at), count++;
  }
  wake?.();
});
cpp.on('close', () => { (dead = true), wake?.(); });
const until = async (f) => { while (!f() && !dead && !wrong) await new Promise((ok) => (wake = ok)); };
const send = (o) => cpp.stdin.write(JSON.stringify(o) + '\n');
let frameNo = 0;
async function shown(o, note) {
  const px = WIDE * (0.5 + 0.4 * Math.sin(frameNo * 0.031)), py = HIGH * (0.5 + 0.4 * Math.cos(frameNo * 0.017)), c = View.cam(), qx = c.x + 13 * Math.sin(frameNo), qz = c.z + 9 * Math.cos(frameNo * 1.7);
  rec(12, View.way(px, py), View.pickAt(px, py), View.inView(qx, qz));
  send({ ...o, px, py, qx, qz }), queue.push({ out, at: `${frameNo}번째 장면 (${note})` }), (out = []), frameNo++;
  if (queue.length > 24) await until(() => queue.length <= 12);
}
const dice = () => (luck = (frameNo * 0.6180339887 + 0.137) % 1);
let rs = seed;
const rng = () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296);
for (let i = 0; i < 5; i++) rng();

dice(), View.reset(0), send({ op: 'reset', p: 0, r: luck });
// 홈
for (let i = 0; i < (job.home || 0) && !wrong && !dead; i++) {
  const r = dice(), sel = i < 90 ? 0 : i < 200 ? 3 : 2, orbs = KINDS.map((_, k) => (k % 2 ? [[ORB_IDS[(k * 5 + 2) % 20], 1 + (k % 3)], [ORB_IDS[(k * 3) % 20], 3]] : []));
  if (i === 90 || i === 200) View.moveTo(i === 90 ? 0 : 3, sel), send({ op: 'move', a: i === 90 ? 0 : 3, b: sel, r });
  const h = { sel, mx: Math.sin(i * 0.02), my: Math.cos(i * 0.03), side: 340, dive: Math.max(0, (i - 340) / 80), orbs };
  View.home(DT, h), await shown({ op: 'home', dt: DT, r, ...h }, `홈 ${i}`);
}
// 대전
const S0 = new Sim({ rng }), bots = [new Bot(0, job.slow ? '초보' : undefined, rng), new Bot(1, undefined, rng)];
for (const b of bots) b.join(S0);
dice(), View.reset(side, !!job.home), send({ op: 'reset', p: side, keep: !!job.home, r: luck });
let v = null, acc = 0, turn = 0, over = 0;
const more = {};
/** 화면 가까이에서 온갖 소식을 하나씩 */
function forged(n) {
  const c = View.cam(), at = () => ({ x: +(c.x + rng() * 12 - 6).toFixed(2), z: +(c.z + rng() * 8 - 4).toFixed(2) }), id = Math.floor(rng() * 10), by = Math.floor(rng() * 10), yaw = +(rng() * 6 - 3).toFixed(3), u = v.u[id], p = id > 4 ? 1 : 0, a = at(), b = at(), beast = v.w[0], kind = Math.floor(rng() * 4), orb = () => ORB_IDS[Math.floor(rng() * 20)];
  const list = [
    ...[0, 1, 2].map((k) => ({ k: 'slash', id, c: k, t: 0.2, yaw, ...a })), { k: 'hold', id }, ...[0, 1, 2, 3].map((k) => ({ k: 'hit', id: [id, 10 + (id % 8), beast?.[0] ?? id, id][k], by: k === 3 ? undefined : by, d: 120 + k * 90, kind: ['slash', 'skill', 'skill', 'tower'][k], crit: k & 1, big: k >> 1, stop: k === 3 ? 1 : 0, ...a })),
    ...[0, 1, 2, 3, 4].flatMap((k) => ['q', 'r'].flatMap((s) => [0, 5].flatMap((o) => [{ k: 'cast', id: o + k, s, t: 0.2 + 0.3 * rng(), yaw, ...a }, { k: 'fire', id: o + k, s, yaw, tx: b.x, tz: b.z, ...a }]))),
    { k: 'zone', p: p ? 2 : 0, r: 2.4, t: 0.5, ...a }, { k: 'zone', p: 1, r: 2, t: 0.4, ...b }, { k: 'cone', r: 5, yaw, arc: 0.7, t: 0.6, ...a }, { k: 'boom', p, ...a }, { k: 'cover', id }, { k: 'daze', id, ...a }, { k: 'root', id, t: 1.2, ...a }, { k: 'again', id }, { k: 'level', id, l: 6, up: 'qr', ...a }, { k: 'level', id: v.me.sel + side * 5, l: 7, up: 'q', ...a },
    { k: 'recall', id, ...a }, { k: 'unrecall', id }, { k: 'back', id, x0: b.x, z0: b.z, ...a }, { k: 'take', i: id % 3, p }, { k: 'siege', i: 0, p }, { k: 'warp', id, x0: b.x, z0: b.z, ...a }, { k: 'aim', id: 10 + (id % 8), to: v.me.sel + side * 5 }, { k: 'tshot', id: 10 + (id % 8) }, { k: 'rise', id, ...a },
    { k: 'ward', id }, { k: 'crack', id, ...a }, { k: 'pull', ...a }, { k: 'thud', id, ...a }, { k: 'hop', id, x1: b.x, z1: b.z, ...a }, { k: 'shade', id, x0: b.x, z0: b.z, ...a }, { k: 'cut', id, x0: b.x, z0: b.z, ...a }, { k: 'flash', id, x0: b.x, z0: b.z, ...a }, { k: 'push', id, yaw, ...a }, { k: 'zap', id, pts: [[a.x, a.z], [b.x, b.z], [c.x, c.z]] }, { k: 'heat', ...a }, { k: 'freeze', id, ...a }, { k: 'hush', id, ...a }, { k: 'will', id, ...a }, { k: 'clone', ...a }, { k: 'rush', id }, { k: 'chip', ...a }, { k: 'puff', p, ...a }, { k: 'ping', ...a },
    { k: 'heal', id, ids: [[id, 220], [by, 90]], ...a }, { k: 'rally', id, ids: [id, by, 2], ...a }, { k: 'soul', from: id % 5, to: (id + 1 + (by % 4)) % 5, why: ['pick', 'down', 'lost'][by % 3], ...a }, { k: 'unmix', mx: [[id, by], [by, id]] }, { k: 'spin', i: id % 7, t: 4 }, ...FATES.map((_, i) => ({ k: 'fate', i, p: i === 4 ? 2 : p, ids: [id, by], mx: [[[id, by]], [[by, id]]] })),
    { k: 'omen', ...a }, { k: 'burn', id, p, ...a }, { k: 'spire', ...a }, { k: 'seal', ...a }, { k: 'boon', p, b: id % 4, i: kind, id, ...a }, { k: 'gold', id: v.me.sel + side * 5, n: 21, ...a }, { k: 'gold', id: v.me.sel + side * 5, n: 210, ...a }, { k: 'gold', id, n: 20, ...a }, { k: 'equip', id, t: orb(), l: 2, up: id & 1 }, { k: 'armed', id, t: orb(), l: 1 }, { k: 'wave', big: id & 1, rich: by & 1 }, { k: 'fight' }, { k: 'no' }, { k: 'fade', id: v.m[0]?.[0] ?? 0, ...a },
    ...['slam', 'swipe', 'gust', 'breath', 'bolt', 'call', 'bite', 'leap'].map((q, i) => beast && { k: 'bact', id: beast[0], a: q, t: 0.2 + 0.1 * i, yaw, n: i }),
  ];
  const e = list[n % list.length];
  return !e || (u.hid && e.id === id) ? null : e;
}
for (let i = 0; i < FRAMES && !wrong && !dead; i++) {
  const r = dice(), hear = (e) => ((heard[e.k] = (heard[e.k] || 0) + 1), View.hear(e), send({ op: 'hear', e, r }));
  let fresh = false;
  acc += DT;
  while (acc > 1 / 30 - 1e-9 || !v) {
    acc = Math.max(0, acc - 1 / 30);
    if (S0.phase !== 'end') {
      if (turn++ % 3 === 0) for (const p of [0, 1]) { const q = bots[p].think(S0.view(p), 0.1); if (q.arrange) S0.arrange(p, q.arrange); S0.control(p, null, q.acts); }
      if (job.end !== undefined && S0.phase === 'fight' && S0.age > job.at) for (const t of S0.towers) if (t.p === (job.end ? 1 - side : side) && t.alive) t.hp = Math.min(t.hp, 1);
      if (job.end !== undefined && S0.age > job.at + 12 && S0.phase === 'fight') { const t = S0.towers.find((q) => q.core && q.p === (job.end ? 1 - side : side)); for (const q of S0.towers) if (q.p === t.p && !q.core && q.alive) S0.hurt?.(q, 1e6, null, 'slash'); S0.hurt?.(t, 1e6, null, 'slash'); }
      S0.step(1 / 30);
    }
    (v = S0.view(side)), (fresh = true);
    for (const e of S0.drain()[side]) hear(e);
  }
  if (v.ph === 'end') over++;
  if (job.forge && v.ph === 'fight' && i % 14 === 0) { const e = forged(i / 14); e && hear(e); }
  const q = v.u[side * 5 + v.me.sel], t = i * DT;
  more.zoom = job.tour ? 1 + 0.3 * Math.sin(t * 0.3) : 1, (more.fire = Math.sin(t) > 0.3), (more.range = i % 200 > 120), (more.way = 3 * Math.sin(t * 1.3));
  more.aim = i % 150 > 100 && v.ph === 'fight' ? { x: q.x + 7 * Math.sin(t), z: q.z + 5 * Math.cos(t), k: i % 300 > 150 ? 'r' : 'q' } : undefined;
  more.look = job.tour && i % 240 > 110 ? (i % 720 > 400 ? { i: Math.floor(i / 240) % 5 } : { x: 40 * Math.sin(i * 0.004), z: 20 * Math.cos(i * 0.006) }) : null;
  const dt = i % 611 === 600 ? 0 : DT;
  View.frame(v, dt, more), await shown({ op: 'frame', dt, r, more, ...(fresh ? { v } : {}) }, `${v.ph} ${S0.age.toFixed(1)}초`);
}
cpp.stdin.end();
await until(() => !queue.length);
if (wrong) {
  const { at, i, j, a, b, k } = wrong;
  let n = 0, p = i, q = j;
  console.log(`${name}: ${at}에서 달라짐${k === undefined ? '' : ` (${k}번째 값)`}`);
  let back = 0; for (let e = 0; e < i; e += 2 + a[e + 1]) back = e;
  if (i) console.log(`   앞   ${show(a, back)}`);
  for (; n < 3; n++) { console.log(`   웹   ${show(a, p)}\n   C++  ${show(b, q)}`); if (p < a.length) p += 2 + a[p + 1]; if (q < b.length) q += 2 + b[q + 1]; }
  if (a[i] === 20 && b[j] === 20) console.log(`   뼈 ${Math.floor(k / 12)}의 ${k % 12}번째: 웹 ${a[i + 2 + k]} C++ ${b[j + 2 + k]}`);
} else console.log(`${name}: ${dead && queue.length ? 'C++ 이 멈췄습니다' : '똑같음'} (장면 ${count}장, 견준 것 ${marks}개, 가장 큰 차이 ${worst.toExponential(1)}${over ? `, 끝난 뒤 ${over}장` : ''}, 처치 ${S0.side.map((s) => s.kills).join(':')})`);
console.log(`\nHEARD ${JSON.stringify(heard)}`);
cpp.kill();
process.exit(wrong || queue.length ? 1 : 0);
