// C++ 게임을 컴파일한다: node native/tools/build.mjs [game|scenes|rules|trace ...] [--zig <zig.exe>]
// 컴파일러는 Zig 에 들어 있는 것을 쓴다. 바뀐 파일만 다시 컴파일하고, 결과는 native/build 에 둔다.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(HOME, 'build'), args = process.argv.slice(2), zi = args.indexOf('--zig');
const winget = path.join(process.env.LOCALAPPDATA || '', 'Microsoft/WinGet/Packages');
const find = () => { for (const d of fs.existsSync(winget) ? fs.readdirSync(winget).filter((q) => q.startsWith('zig.zig')) : []) for (const e of fs.readdirSync(path.join(winget, d))) { const f = path.join(winget, d, e, 'zig.exe'); if (fs.existsSync(f)) return f; } return 'zig'; };
const ZIG = zi >= 0 ? args.splice(zi, 2)[1] : process.env.ZIG || find();
if (args.includes('--where')) console.log(ZIG), process.exit(0); // 컴파일러의 자리만 알린다 (tools/app/build.ps1)
const LIBS = ['opengl32', 'gdi32', 'user32', 'shell32', 'ole32', 'dwrite', 'd2d1', 'd3d11', 'dxgi', 'windowscodecs', 'winhttp', 'advapi32', 'dwmapi', 'winmm', 'uuid', 'imm32', 'comctl32', 'dbghelp', 'avrt', 'bcrypt', 'ws2_32', 'secur32', 'ncrypt', 'crypt32', 'iphlpapi'];
const FLAGS = ['-target', 'x86_64-windows-gnu', '-std=c++20', '-O2', '-DNDEBUG', '-DUNICODE', '-D_UNICODE', '-Wall', '-Wno-missing-braces', '-Wno-unused-function', '-Wno-reorder-init-list', '-Wno-c++11-narrowing', '-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_FAST', '-fno-math-errno', '-ffp-contract=off'];
const files = (d) => fs.readdirSync(path.join(HOME, d)).filter((f) => f.endsWith('.cpp')).map((f) => `${d}/${f}`);
const engine = files('src').filter((f) => f !== 'src/main.cpp');
const RULES = ['test/rules.cpp', ...engine.filter((f) => /\/(data|sim|map|ai|rift|post|skills)\.cpp$/.test(f))];
const TARGETS = { game: { name: 'SoulOfShadows', src: ['src/main.cpp', ...engine], more: ['-municode', '-Wl,--subsystem,windows'] }, scenes: { name: 'scenes', src: ['test/scenes.cpp', 'src/render.cpp', 'src/wheel.cpp', 'src/camera.cpp', 'src/window.cpp'] }, rules: { name: 'rules', src: RULES }, trace: { name: 'trace', src: RULES, trace: true }, view: { name: 'view', src: ['test/view.cpp', ...['data', 'map', 'camera', 'motion', 'seen', 'view', 'frame', 'finale', 'figures', 'scenery'].map((f) => `src/${f}.cpp`)] }, ui: { name: 'ui', more: ['-municode'], src: ['test/ui.cpp', ...['dom', 'css', 'flow', 'text', 'draw', 'input', 'paint', 'panel', 'camera'].map((f) => `src/${f}.cpp`)] } };
TARGETS.sound = { name: 'sound', src: ['test/sound.cpp', 'src/sound.cpp', 'src/synth.cpp', 'src/audio.cpp', 'src/data.cpp'] }; // 소리를 웹 게임과 견주는 것
TARGETS.care = { name: 'care', src: ['test/care.cpp', 'src/web.cpp', 'src/keys.cpp', 'src/data.cpp', ...TARGETS.ui.src.slice(1)], more: ['-municode'] }; // 새 버전 받기와 지우기
TARGETS.rtc = { name: 'rtc', src: ['test/rtc.cpp', 'src/rtc.cpp', 'src/dtls.cpp', 'src/sctp.cpp', ...TARGETS.care.src.slice(1)] }; // 직접 잇는 줄
TARGETS.witness = { name: 'witness', src: ['test/witness.cpp', 'src/witness.cpp', ...RULES.slice(1).filter((f) => f !== 'src/data.cpp'), ...TARGETS.care.src.slice(1)] }; // 대전 기록을 되짚어 보는 것
TARGETS.models = { name: 'models', src: ['test/models.cpp', ...['data', 'motion', 'render', 'wheel', 'camera', 'window'].map((f) => `src/${f}.cpp`)] }; // 유닛을 가까이서 찍는 것
TARGETS.play = { ...TARGETS.game, name: 'play', src: ['test/drive.cpp', 'test/blank.cpp', ...TARGETS.game.src] }; // trace 는 웹 게임의 규칙과 한 걸음씩 견주는 것

const run = (a) => new Promise((ok) => { const p = spawn(ZIG, a, { cwd: HOME }); let s = ''; p.stdout.on('data', (b) => (s += b)), p.stderr.on('data', (b) => (s += b)), p.on('close', (code) => ok({ code, s })), p.on('error', (e) => ok({ code: 1, s: String(e) })); });
for (const d of ['obj', 'obj/trace']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
/** 지문 두 가지를 build/seal.hpp 에 적는다: 꾸러미(game.pak)가 바뀌었는지 켤 때 보는 것과, 같은 규칙으로 노는 사람끼리만 만나게 하는 것 */
{
  const pak = path.join(OUT, 'game.pak'), d = fs.existsSync(pak) ? fs.readFileSync(pak) : null, sha = (list) => { const h = createHash('sha256'); for (const x of list) h.update(x), h.update('\0'); return h.digest('hex'); };
  let table = Buffer.alloc(0);
  if (d) for (let o = 8, n = d.readUInt32LE(4); n--; ) { const l = d.readUInt16LE(o), name = d.toString('utf8', o + 2, o + 2 + l), at = d.readUInt32LE(o + 2 + l), size = d.readUInt32LE(o + 6 + l); o += 14 + l; if (name === 'data.json') table = d.subarray(at, at + size); }
  const parts = ['base.hpp', 'data.hpp', 'map.hpp', 'sim.hpp', 'witness.hpp', 'data.cpp', 'sim.cpp', 'map.cpp', 'ai.cpp', 'rift.cpp', 'post.cpp', 'skills.cpp', 'witness.cpp'].map((f) => fs.readFileSync(path.join(HOME, 'src', f)));
  const text = `#pragma once\n#define SEAL_PAK "${d ? createHash('sha256').update(d).digest('hex') : ''}"\n#define SEAL_RULES "${sha([...parts, table, FLAGS.join(' '), path.basename(path.dirname(ZIG || ''))]).slice(0, 10)}"\n`, to = path.join(OUT, 'seal.hpp');
  if (!fs.existsSync(to) || fs.readFileSync(to, 'utf8') !== text) fs.writeFileSync(to, text);
}
/** 파일과 그 파일이 불러 쓰는 머리글(hpp) 가운데 가장 나중에 고친 때 */
const seen = new Map(), age = (f) => { if (seen.has(f)) return seen.get(f); seen.set(f, 0); const t = Math.max(fs.statSync(f).mtimeMs, ...[...fs.readFileSync(f, 'utf8').matchAll(/^#include "([^"]+)"/gm)].map((m) => age(path.resolve(path.dirname(f), m[1])))); return seen.set(f, t), t; };
const want = args.length ? args : ['game'], srcs = [...new Set(want.flatMap((t) => TARGETS[t].src.map((f) => (TARGETS[t].trace ? 'trace:' : '') + f)))];
const file = (f) => f.replace('trace:', ''), obj = (f) => `build/obj/${f.replace('trace:', 'trace/').replace(/^(trace\/)?(.*)\.cpp$/, (_, a = '', b) => a + b.replace(/[/\\]/g, '_') + '.o')}`;
const todo = srcs.filter((f) => { const o = path.join(HOME, obj(f)); return !fs.existsSync(o) || fs.statSync(o).mtimeMs < age(path.join(HOME, file(f))); }).sort((a, b) => fs.statSync(path.join(HOME, file(b))).size - fs.statSync(path.join(HOME, file(a))).size); // 큰 것부터
let bad = 0;
await Promise.all(Array.from({ length: 7 }, async () => { while (todo.length) { const f = todo.shift(), r = await run(['c++', ...FLAGS, ...(file(f) === f ? [] : ['-DTRACE']), '-c', file(f), '-o', obj(f)]); if (r.s.trim()) console.log(r.s.trim()); if (r.code) bad++; } }));
if (bad) process.exit(1);
for (const t of want) {
  const { name, src, trace, more = [] } = TARGETS[t], res = path.join(OUT, 'app.res');
  const r = await run(['c++', ...FLAGS, ...(t === 'play' ? [] : ['-s']), ...src.map((f) => obj((trace ? 'trace:' : '') + f)), ...(t === 'game' && fs.existsSync(res) ? ['build/app.res'] : []), '-o', `build/${name}.exe`, ...more, ...LIBS.map((l) => `-l${l}`)]);
  if (r.code) console.log(r.s), process.exit(1);
  console.log(`${name}.exe ${(fs.statSync(path.join(OUT, `${name}.exe`)).size / 1024).toFixed(0)}KB`);
}
