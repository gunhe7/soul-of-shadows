// 올리기 전에 돌린다: node tools/stamp.mjs
// index.html 의 코드와 스타일, 앱 아이콘의 주소에 내용에서 뽑은 이름표를 붙이고, sw.js 에 저장할 파일 목록을 적는다.
// node tools/stamp.mjs --check 는 고치지 않고 맞는지만 본다. test/all.ps1 이 함께 돌린다.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), check = process.argv.includes('--check');
const at = (f) => path.join(root, f), hash = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);
const walk = (d) => fs.readdirSync(at(d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const files = Object.fromEntries([...walk('js'), ...walk('css'), ...walk('assets'), 'manifest.webmanifest'].filter((f) => !/\.(txt|db)$|\.DS_Store$/.test(f)).sort().map((f) => [f, hash(fs.readFileSync(at(f)))]));

let bad = 0;
const write = (f, now, next) => { if (now === next) return; bad++; if (!check) fs.writeFileSync(at(f), next), console.log('고침', f); };
// 아이콘을 바꾸면 주소도 달라져야 이미 설치한 앱의 아이콘이 새것으로 바뀐다
const mani = fs.readFileSync(at('manifest.webmanifest'), 'utf8'), app = mani.replace(/"src": "(assets\/[^"?]+)(?:\?v=\w+)?"/g, (all, f) => `"src": "${f}?v=${files[f]}"`);
write('manifest.webmanifest', mani, app), (files['manifest.webmanifest'] = hash(Buffer.from(app)));
const html = fs.readFileSync(at('index.html'), 'utf8');
const page = html.replace(/(src|href)="((?:js|css|assets)\/[^"?]+|manifest\.webmanifest)(?:\?v=\w+)?"/g, (all, k, f) => { if (!files[f]) throw new Error('없는 파일: ' + f); return `${k}="${f}?v=${files[f]}"`; });
write('index.html', html, page);
files['index.html'] = hash(Buffer.from(page));
const sw = fs.readFileSync(at('sw.js'), 'utf8'), body = Object.entries(files).map(([f, h]) => `  '${f}': '${h}',`).join('\n');
write('sw.js', sw, sw.replace(/(\/\* 목록 시작 \*\/\n)[\s\S]*?(\n\/\* 목록 끝 \*\/)/, (all, a, b) => `${a}const FILES = {\n${body}\n};${b}`));
const size = Object.keys(files).reduce((s, f) => s + fs.statSync(at(f)).size, 0);
if (check && bad) console.log('!! 이름표가 옛것입니다. node tools/stamp.mjs 를 돌리고 올리세요'), process.exit(1);
console.log(`이름표가 맞습니다. 파일 ${Object.keys(files).length}개, ${(size / 1e6).toFixed(1)}MB`);
