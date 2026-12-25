// 상점의 3D 모듈을 만든다: tools/desk/desk.cpp -> js/deskwasm.js
// 쓰기: node tools/desk/build.mjs [zig 의 경로]   (zig 0.14 이상. 없으면 winget install zig.zig)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'desk-'));
const wasm = join(dir, 'desk.wasm');
execFileSync(process.argv[2] || 'zig', ['c++', '-target', 'wasm32-wasi', '-mexec-model=reactor', '-std=c++20', '-O3', '-ffast-math', '-fno-exceptions', '-fno-rtti', '-Wall', '-Wno-unused-value', '-Wno-comma', '-Wno-unused-const-variable', '-Wno-unused-function', '-Wl,--strip-all', '-o', wasm, join(here, 'desk.cpp')], { stdio: 'inherit' });
const b = readFileSync(wasm);
rmSync(dir, { recursive: true });
writeFileSync(join(here, '../../js/deskwasm.js'), `// 상점의 3D 모듈 (tools/desk/desk.cpp). 더블클릭해 열어도 읽히게 글자로 담았다\nconst DESK_WASM = '${b.toString('base64')}';\n`);
console.log(`js/deskwasm.js ${b.length} B`);
