// 업데이트를 처음부터 끝까지: node native/test/update.mjs [받기|끊김|취소] [--look <그림을 둘 폴더>]
// 가짜 서버에 새 버전을 올려 두고, 창이 뜨는지, 받아서 바꿔 끼우고 다시 켜지는지 본다. 진짜 서버에는 닿지 않는다
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BUILD = path.join(path.dirname(fileURLToPath(import.meta.url)), '../build'), args = process.argv.slice(2), li = args.indexOf('--look'), look = li >= 0 ? path.resolve(args.splice(li, 2)[1]) : null;
const which = args[0] || '받기', dir = path.join(BUILD, 'update', { 받기: 'a', 끊김: 'b', 취소: 'c' }[which]), EXE = 'Soul of Shadows.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), sha = (b) => createHash('sha256').update(b).digest('hex'), at = (f) => path.join(dir, f), text = (f) => (fs.existsSync(at(f)) ? fs.readFileSync(at(f), 'utf8') : '');
let bad = 0;
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(`${yes ? '  맞음' : '✗ 틀림'}  ${what}${more ? `  (${more})` : ''}`); };

fs.rmSync(dir, { recursive: true, force: true }), fs.mkdirSync(at('data'), { recursive: true });
fs.copyFileSync(path.join(BUILD, 'play.exe'), at(EXE)), fs.linkSync(path.join(BUILD, 'game.pak'), at('game.pak'));
fs.writeFileSync(at('data/save.json'), JSON.stringify({ version: '1.0.0', name: '영혼' }));
const next = { 'SoulOfShadows.exe': Buffer.concat([fs.readFileSync(path.join(BUILD, 'play.exe')), Buffer.from('새것')]), 'game.pak': Buffer.concat([fs.readFileSync(path.join(BUILD, 'game.pak')), Buffer.from('새것')]) };

const asked = [];
let cut = which === '끊김';
const server = createServer(async (q, r) => {
  const f = q.url.slice(1), site = `http://127.0.0.1:${server.address().port}/`;
  asked.push(f);
  if (which === '취소') for (const t = Date.now(); Date.now() - t < 11000 && !/닫았다/.test(text('기록.txt')); ) await wait(50); // 다른 창을 보다가 닫은 뒤에 알게 되는 때
  if (f === 'app.json') return void r.end(JSON.stringify({ version: '9.8.7', notes: ['새 유닛 하나가 늘었습니다', '설정에서 게임이 꺼지던 문제를 고쳤습니다'], files: Object.entries(next).map(([n, b]) => ({ name: n === 'game.pak' ? n : EXE, url: site + n, size: b.length, sha256: sha(b) })) }));
  const b = next[f];
  if (!b) return void ((r.statusCode = 404), r.end());
  r.setHeader('content-length', b.length);
  for (let i = 0; i < b.length; i += 1 << 20) { // 받는 모습이 보이게 나눠 준다
    if (cut && f === 'game.pak' && i > b.length / 3) { cut = false; return void r.destroy(); }
    if (r.destroyed) return;
    r.write(b.subarray(i, i + (1 << 20))), await wait(f === 'game.pak' ? 45 : 5);
  }
  r.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

if (look) fs.mkdirSync(look, { recursive: true });
const shot = (n) => (look ? [`shot ${path.join(look, `${path.basename(dir)}-${n}.bgra`)}`] : []), start = ['until #home', 'until #load.gone', 'until .fresh', 'text #say', 'text .fresh', ...shot('ask')], done = ['until #home', 'until #load.gone', 'wait 3', 'text #home .lb-play', 'say 다시켜짐', ...shot('again'), 'quit'];
const steps = {
  받기: [...start, 'click .fresh .btn.gold', 'wait 1', 'text .fresh .row', ...shot('take'), 'wait 60', 'say 안바뀜', 'quit'],
  끊김: [...start, 'click .fresh .btn.gold', 'until .fresh .bad', 'text .fresh .bad', ...shot('cut'), 'click .fresh .btn.gold', 'wait 60', 'say 안바뀜', 'quit'],
  취소: ['until #home', 'until #load.gone', 'click [data-do=orbs]', 'wait 0.6', 'text #modal h2', 'click #modal .x', 'say 닫았다', ...start.slice(2), 'click .fresh .btn.gold', 'wait 1', 'text .fresh .row', 'click .fresh .btn.stone', 'wait 3', 'text #modal h2', 'check', 'click [data-do=how]', 'wait 1', 'text #modal h2', 'quit'],
}[which];
const todo = at('할일.txt'), log = at('기록.txt');
fs.writeFileSync(todo, steps.join('\n') + '\n');
const p = spawn(at(EXE), [], { cwd: dir, env: { ...process.env, SOUL_DRIVE: todo, SOUL_DRIVE_LOG: log, SOUL_SIZE: '1600x900', SOUL_NEWS: `http://127.0.0.1:${server.address().port}/` }, stdio: 'ignore' });
p.on('error', (e) => (ok('켜진다', false, e.message), process.exit(1)));
let gone = false;
p.on('close', () => { gone = true; if (which !== '취소') fs.writeFileSync(todo, done.join('\n') + '\n'); });
const says = () => text('기록.txt');
if (which !== '취소') { // 다시 켜진 것은 이 프로그램의 자식이 아니므로 적은 것을 보고 안다. 끝내며 바꿔 끼우기 전에 새 할 일을 놓는다
  for (const t = Date.now(); Date.now() - t < 70000 && !fs.existsSync(at('next/ready')) && !gone; ) await wait(5);
  fs.writeFileSync(todo, done.join('\n') + '\n');
  for (const t = Date.now(); Date.now() - t < 40000 && !/끝\s*$/.test(says()); ) await wait(100);
} else for (const t = Date.now(); Date.now() - t < 70000 && !gone; ) await wait(100);

const s = says(), pak = asked.filter((f) => f === 'game.pak').length, exe = asked.filter((f) => f === 'SoulOfShadows.exe').length;
ok('업데이트한 뒤 처음 켜면 알린다', /#say: \S+ 버전으로 업데이트했습니다/.test(s));
ok('새 버전과 바뀐 점과 크기가 보인다', /9\.8\.7.*새 유닛 하나가.*업데이트.*나중에.*\d\dMB/s.test(s));
if (which === '취소') {
  ok('받는 만큼 보인다', /받는 중 \d+ \/ \d\dMB/.test(s));
  ok('취소하면 받지 않고 창이 다시 뜨지 않는다', !fs.existsSync(at('next/ready')) && sha(fs.readFileSync(at('game.pak'))) !== sha(next['game.pak']) && /#modal h2: 게임 방법/.test(s)), ok('다른 창을 닫은 뒤에 알아도 창이 뜬다', /구슬 도감[\s\S]*닫았다[\s\S]*9\.8\.7/.test(s));
} else {
  if (which === '받기') ok('받는 만큼 보인다', /받는 중 \d+ \/ \d\dMB/.test(s)), ok('한 번씩만 받는다', pak === 1 && exe === 1, `${exe}, ${pak}`);
  else ok('끊기면 알리고, 다시 누르면 못 받은 것만 받는다', /\.bad: 받지 못했습니다/.test(s) && pak === 2 && exe === 1, `${exe}, ${pak}`);
  ok('새 파일로 바뀌었다', sha(fs.readFileSync(at(EXE))) === sha(next['SoulOfShadows.exe']) && sha(fs.readFileSync(at('game.pak'))) === sha(next['game.pak']) && !fs.existsSync(at('next')));
  ok('새 버전으로 다시 켜지고, 창은 다시 뜨지 않는다', /다시켜짐/.test(s) && s.split('9.8.7').length === 2);
}
if (bad) console.log(s);
server.close(), server.closeAllConnections(), p.kill();
await wait(500);
fs.rmSync(dir, { recursive: true, force: true });
console.log(bad ? '틀린 것이 있음' : '모두 맞음'), process.exit(bad ? 1 : 0);
