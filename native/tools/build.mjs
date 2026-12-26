// C++ 게임을 컴파일한다: node native/tools/build.mjs [game|scenes|rules ...] [--zig <zig.exe>]
// 컴파일러는 Zig 에 들어 있는 것을 쓴다. 바뀐 파일만 다시 컴파일하고, 결과는 native/build 에 둔다.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(HOME, 'build'), args = process.argv.slice(2), zi = args.indexOf('--zig');
const winget = path.join(process.env.LOCALAPPDATA || '', 'Microsoft/WinGet/Packages');
const find = () => { for (const d of fs.existsSync(winget) ? fs.readdirSync(winget).filter((q) => q.startsWith('zig.zig')) : []) for (const e of fs.readdirSync(path.join(winget, d))) { const f = path.join(winget, d, e, 'zig.exe'); if (fs.existsSync(f)) return f; } return 'zig'; };
const ZIG = zi >= 0 ? args.splice(zi, 2)[1] : process.env.ZIG || find();
const LIBS = ['opengl32', 'gdi32', 'user32', 'shell32', 'ole32', 'dwrite', 'windowscodecs', 'winhttp', 'advapi32', 'dwmapi', 'winmm', 'uuid'];
const FLAGS = ['-target', 'x86_64-windows-gnu', '-std=c++20', '-O2', '-DNDEBUG', '-DUNICODE', '-D_UNICODE', '-Wall', '-Wno-missing-braces', '-Wno-unused-function', '-fno-math-errno', '-ffp-contract=off'];
const files = (d) => fs.readdirSync(path.join(HOME, d)).filter((f) => f.endsWith('.cpp')).map((f) => `${d}/${f}`);
const engine = files('src').filter((f) => f !== 'src/main.cpp');
const TARGETS = { game: { name: 'SoulOfShadows', src: ['src/main.cpp', ...engine], more: ['-Wl,--subsystem,windows'] }, scenes: { name: 'scenes', src: ['test/scenes.cpp', 'src/render.cpp', 'src/wheel.cpp', 'src/window.cpp'] }, rules: { name: 'rules', src: ['test/rules.cpp', ...engine.filter((f) => /\/(sim|map|ai|rift|post|skills|num)\.cpp$/.test(f))] } };

const run = (a) => new Promise((ok) => { const p = spawn(ZIG, a, { cwd: HOME }); let s = ''; p.stdout.on('data', (b) => (s += b)), p.stderr.on('data', (b) => (s += b)), p.on('close', (code) => ok({ code, s })), p.on('error', (e) => ok({ code: 1, s: String(e) })); });
fs.mkdirSync(path.join(OUT, 'obj'), { recursive: true });
const newest = Math.max(...fs.readdirSync(path.join(HOME, 'src')).filter((f) => f.endsWith('.hpp')).map((f) => fs.statSync(path.join(HOME, 'src', f)).mtimeMs));
const want = args.length ? args : ['game'], srcs = [...new Set(want.flatMap((t) => TARGETS[t].src))];
const obj = (f) => `build/obj/${f.replace(/[/\\]/g, '_').replace('.cpp', '.o')}`;
const todo = srcs.filter((f) => { const o = path.join(HOME, obj(f)); return !fs.existsSync(o) || fs.statSync(o).mtimeMs < Math.max(newest, fs.statSync(path.join(HOME, f)).mtimeMs); });
let bad = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (todo.length) { const f = todo.shift(), r = await run(['c++', ...FLAGS, '-c', f, '-o', obj(f)]); if (r.s.trim()) console.log(r.s.trim()); if (r.code) bad++; } }));
if (bad) process.exit(1);
for (const t of want) {
  const { name, src, more = [] } = TARGETS[t], res = path.join(OUT, 'app.res');
  const r = await run(['c++', ...FLAGS, '-s', ...src.map(obj), ...(t === 'game' && fs.existsSync(res) ? ['build/app.res'] : []), '-o', `build/${name}.exe`, ...more, ...LIBS.map((l) => `-l${l}`)]);
  if (r.code) console.log(r.s), process.exit(1);
  console.log(`${name}.exe ${(fs.statSync(path.join(OUT, `${name}.exe`)).size / 1024).toFixed(0)}KB`);
}
