// 온라인을 시험한다: 가짜 기록 서버와 가짜 이름표 서버를 켜고, C++ 게임 두 개를 화면 밖에서 켜 서로 만나게 한다. 인터넷에는 닿지 않는다
//   node native/test/net.mjs [친구 | 경쟁전 | 증인 | 반칙 | 빠른] [--shots 폴더]
// 기록 서버의 규칙은 SHADOWS 의 것(옆 폴더의 four-shadows)을 그대로 읽어 쓴다
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startNames } from './names.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.join(HERE, '../build'), FAKE = path.join(HERE, '../../../four-shadows/tools/fake-firebase.mjs');
const { startFake } = await import(pathToFileURL(FAKE));
const real = process.argv.includes('--real'), args = process.argv.slice(2).filter((a) => a !== '--real'), si = args.indexOf('--shots'), shots = si >= 0 ? args.splice(si, 2)[1] : '';
const cloud = await startFake(), names = await startNames(0, args.includes('비틀기') ? 0.5 : 0);
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), kids = new Set();
process.on('exit', () => kids.forEach((p) => p.kill()));
let bad = 0, now = '';
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(`${yes ? '  맞음' : '✗ 틀림'}  ${what}${more ? `  (${more})` : ''}`); };
const until = async (f, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(100)) { const v = f(); if (v) return v; } return null; };

const sha = (s) => createHash('sha256').update(s).digest('hex');
let who = {}; // 이번 시험의 사람들. 이미 아이디로 로그인해 둔 것으로 친다 (로그인 창은 login.mjs 가 시험한다)
async function person(name) {
  const code = sha(`${now}-${name}`).toUpperCase().replace(/[01]/g, 'X').slice(0, 16);
  const r = await (await fetch(`${cloud.cloud.hosts.auth}/accounts:signUp`, { method: 'POST', body: JSON.stringify({ email: `${sha(`shadows-id:${code}`).slice(0, 24)}@players.shadows.invalid`, password: sha(`shadows-key:${code}`).slice(0, 48) }) })).json();
  return { uid: r.localId, code, refresh: r.refreshToken, id: `tester_${name.toLowerCase()}` };
}
/** 게임 하나를 켠다. lines = 시킬 일 (test/drive.cpp). 창의 크기는 작게 한다 */
function play(name, lines, { save = null, keep = false, secs = 100, env = {} } = {}) {
  const dir = path.join(BUILD, 'net', `${process.env.TAG || ''}${now}-${name}`), data = path.join(dir, 'data'), log = path.join(dir, 'log.txt');
  fs.mkdirSync(data, { recursive: true });
  if (!keep) {
    fs.copyFileSync(path.join(BUILD, 'play.exe'), path.join(dir, 'play.exe'));
    try { fs.unlinkSync(path.join(dir, 'game.pak')); } catch { /* 처음 */ }
    fs.linkSync(path.join(BUILD, 'game.pak'), path.join(dir, 'game.pak')); // 큰 파일이라 복사하지 않는다
  }
  if (!keep) for (const f of fs.readdirSync(data)) fs.unlinkSync(path.join(data, f));
  if (save) fs.writeFileSync(path.join(data, 'save.json'), JSON.stringify({ account: who[name], ...save }));
  fs.writeFileSync(path.join(dir, 'do.txt'), ['until #home', 'until #load.gone', 'wait 0.5', ...lines].map((l) => l.replace(/^shot (\S+)$/, (_, n) => `shot ${path.join(dir, `${n}.bgra`)}`)).join('\n') + '\n');
  const p = spawn(path.join(dir, 'play.exe'), [], { cwd: dir, env: { ...process.env, ...env, SOUL_DRIVE: path.join(dir, 'do.txt'), SOUL_DRIVE_LOG: log, SOUL_SIZE: process.env.SOUL_SIZE || '1280x720', SOUL_STRICT: '1', ...(real ? {} : { SOUL_WIRE: '1' }), SOUL_CLOUD: cloud.cloud.hosts.db, SOUL_PEER: names.url } });
  kids.add(p);
  const timer = setTimeout(() => { console.log(`${name}: 시간이 다 되어 끕니다`), p.kill(); }, secs * 1000);
  const done = new Promise((r) => p.on('close', (code) => { clearTimeout(timer), kids.delete(p), r(code); }));
  return { name, dir, done, log: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''), store: () => { try { return JSON.parse(fs.readFileSync(path.join(data, 'save.json'), 'utf8')); } catch { return {}; } } };
}
const doc = (f) => [...cloud.docs].filter(([k]) => k.startsWith(f)).map(([k, v]) => ({ id: k.split('/')[1], ...v }));
const said = (g, k) => [...g.log().matchAll(new RegExp(`^${k.replace(/[.#[\]()=*+-]/g, '\\$&')}: (.*)$`, 'gm'))].map((m) => m[1]);

const TESTS = {
  /** 서로 친구가 되고, 대전을 신청해 겨루고, 잠깐 끊겼다 이어지고, 한쪽이 나간다 */
  async 친구() {
    const a = play('A', ['until [data-fr=accept]', 'click [data-fr=accept]', 'until .fr.home [data-fr=invite]', 'text #lbFriends', 'shot friends', 'click .fr.home [data-fr=invite]', 'wait 0.6', 'text #modal h2',
      'until body[data-screen=match]', 'until #prep', 'text #prep', 'wait 1', 'click #prep .btn.gold', 'wait 8', 'at 900 300', 'down KeyW', 'wait 4', 'up KeyW', 'down KeyD', 'wait 3', 'up KeyD', 'shot fight', 'stat', 'fps 3', 'wait 7', 'text #toast', 'stat', 'wait 3', 'leave', 'wait 3'], { save: { name: '하늘', unit: 0 } });
    const tag = await until(() => doc('players/').find((p) => p.tag)?.tag);
    ok('서버가 고유 코드를 주었다', /^[1-9]\d{4,6}$/.test(tag || ''), tag);
    const b = play('B', ['click [data-do=pal]', 'until #fsInput', 'click #fsInput', `type 하늘#${tag}`, 'click [data-fr=send]', 'wait 1.2', 'text .fs-status', 'shot add', 'click #modal .x', 'until .fr.home', 'text #lbFriends',
      'until [data-fr=yes]', 'text #summons', 'shot ask', 'click [data-fr=yes]', 'until body[data-screen=match]', 'until #prep', 'wait 2', 'click #prep .btn.gold', 'wait 8', 'at 400 500', 'down KeyS', 'wait 4', 'up KeyS', 'down KeyA', 'wait 3', 'up KeyA', 'shot fight', 'stat', 'fps 3', 'until body[data-screen=home]', 'wait 0.6', 'text #modal', 'quit'], { save: { name: '바다', unit: 3 } });
    await until(() => said(a, '판').length, 70000), await until(() => said(b, '판').length, 10000);
    ok('둘 다 싸움을 시작했다', said(a, '판')[0]?.includes('fight') && said(b, '판')[0]?.includes('fight'), `${said(a, '판')[0]} | ${said(b, '판')[0]}`);
    await wait(3500), names.cut(); // 줄을 모두 끊는다
    await Promise.all([a.done, b.done]);
    const [x, y] = said(a, '판');
    ok('끊겼다가 이어서 싸운다', x && y && +y.split(' ')[1] > +x.split(' ')[1] + 5, y);
    ok('친구 요청이 갔다', /친구 요청을 보냈습니다/.test(said(b, '.fs-status')[0] || ''), said(b, '.fs-status')[0]);
    ok('서로 친구로 보인다', /바다/.test(said(a, '#lbFriends')[0] || '') && /하늘/.test(said(b, '#lbFriends')[0] || ''), said(a, '#lbFriends')[0]);
    ok('친구 관계가 서버에 적혔다', doc('links/').length === 1 && doc('links/')[0].ok);
    ok('나가면 상대에게 알린다', /나갔습니다/.test(said(b, '#modal')[0] || ''), said(b, '#modal')[0]);
    return [a, b];
  },
  /** 경쟁전: 서버에 경기를 열고, 한쪽이 나가면 진 것으로 적는다. 나간 쪽은 다음에 켤 때 안다 */
  async 경쟁전() {
    const go = ['click [data-do=rank]', 'until [data-ranked]', 'click [data-ranked]', 'until body[data-screen=match]', 'until #prep', 'wait 1', 'click #prep .btn.gold', 'wait 9', 'stat'];
    const a = play('A', [...go, 'leave', 'wait 3'], { save: { name: '하늘', unit: 1 } }), b = play('B', ['wait 0.7', ...go, 'until .forfeit', 'text .forfeit', 'shot forfeit', 'wait 7', 'quit'], { save: { name: '바다', unit: 2 } });
    until(() => doc('matches/')[0]?.cb === 'win', 60000).then(() => cloud.skip(31000)); // 상대가 30초 동안 말이 없으면 이긴 것으로 친다
    await Promise.all([a.done, b.done]);
    const m = doc('matches/');
    ok('서버에 경기가 하나 열렸다', m.length === 1 && m[0].ok, JSON.stringify(m[0] && { ca: m[0].ca, cb: m[0].cb }));
    ok('남은 쪽이 이겼다', /승리/.test(said(b, '.forfeit')[0] || ''), said(b, '.forfeit')[0]);
    const again = play('A', ['until .forfeit', 'text .forfeit', 'shot lost', 'wait 1', 'quit'], { keep: true });
    await again.done;
    const players = doc('players/').filter((p) => p.placed);
    ok('나간 쪽은 다음에 켤 때 패배로 적힌다', /패배/.test(said(again, '.forfeit')[0] || '') && players.length === 2 && players.some((p) => p.losses === 1), JSON.stringify(players.map((p) => [p.name, p.wins, p.losses, p.hidden, p.open])));
    ok('전적이 서버에도 남는다', doc('logs/').length >= 1);
    return [a, b, again];
  },
  /** 서로 엉뚱한 말을 보낸다. 겨루는 내내 멈추지 않아야 한다 */
  async 비틀기() {
    const go = ['click [data-do=play]', 'until #modes', 'wait 0.4', 'click #modes .mode-card:nth-child(2)', 'until body[data-screen=match]', 'until #prep', 'wait 0.5', 'click #prep .btn.gold', 'wait 12'], keys = ['W', 'D', 'S', 'A', 'W', 'D'].flatMap((k) => [`down Key${k}`, 'wait 2', 'tap KeyQ', 'wait 2', 'stat', `up Key${k}`, 'tap KeyB', 'wait 0.7']);
    const a = play('A', [...go, ...keys, 'quit'], { save: { name: '하늘' } }), b = play('B', ['wait 1.5', ...go, ...keys, 'quit'], { save: { name: '바다' } });
    const codes = await Promise.all([a.done, b.done]);
    ok('엉뚱한 말을 받아도 멈추지 않는다', codes.every((c) => !c) && [a, b].every((g) => /끝\s*$/.test(g.log()) || said(g, '판').length >= 6), `${codes} / ${said(a, '판').length} ${said(b, '판').length}`);
    return [a, b];
  },
  /** 정직한 방장: 끝까지 싸운 판을 참가자가 되짚어 보면 맞다. 도중에 끊겼다 이어져도 그렇다. 다시 겨루는 판도 */
  async 증인() {
    const keys = ['W', 'D', 'S', 'A', 'W', 'D'].flatMap((k) => [`down Key${k}`, 'wait 1.3', 'tap KeyQ', 'press 0', 'wait 0.7', 'release 0', `up Key${k}`]), fight = ['until #prep', 'wait 0.5', 'click #prep .btn.gold', 'wait 7', 'at 900 300', ...keys, 'stat', 'text #toast'];
    const go = ['click [data-do=play]', 'until #modes', 'wait 0.4', 'click #modes .mode-card:nth-child(2)', 'until body[data-screen=match]', ...fight, 'until .pill.gold', 'witness', 'click .pill.gold', 'wait 2', ...fight, 'until .pill.gold', 'witness', 'wait 1', 'quit'];
    const env = { SOUL_TIME: '16' }, a = play('A', go, { save: { name: '하늘' }, env, secs: 130 }), b = play('B', ['wait 1.2', ...go], { save: { name: '바다' }, env, secs: 130 });
    await until(() => said(a, '판').length, 60000), names.cut(); // 줄을 모두 끊는다
    const codes = await Promise.all([a.done, b.done]), all = [a, b].map((g) => said(g, '증인'));
    ok('끊겼다 이어진 판도, 다시 겨룬 판도 맞다고 한다', codes.every((c) => !c) && all.every((l) => l.length === 2) && all.flat().filter((s) => s === '맞음').length === 2 && all.flat().filter((s) => s === '방장').length === 2, all.join(' | '));
    return [a, b];
  },
  /** 반칙하는 방장: 참가자가 알아채고, 경쟁전은 무효가 된다 */
  async 반칙() {
    const go = ['click [data-do=rank]', 'until [data-ranked]', 'click [data-ranked]', 'until body[data-screen=match]', 'until #prep', 'wait 1', 'click #prep .btn.gold', 'wait 12', 'stat', 'cheat', 'until .pill.gold', 'witness', 'wait 2.5', 'text #banner p', 'shot void', 'wait 1', 'quit'];
    const a = play('A', go, { save: { name: '하늘', unit: 1 } }), b = play('B', ['wait 0.7', ...go], { save: { name: '바다', unit: 2 } });
    await Promise.all([a.done, b.done]);
    const guest = [a, b].find((g) => said(g, '증인')[0] !== '방장'), m = doc('matches/'), players = doc('players/').filter((p) => p.placed);
    ok('참가자가 알아챈다', /다름|끝남/.test(said(guest, '증인')[0] || ''), said(guest, '증인')[0]);
    ok('참가자에게 까닭을 알린다', /규칙과 달라 이번 경쟁전은 무효/.test(said(guest, '#banner p')[0] || ''), said(guest, '#banner p')[0]);
    ok('아무도 이기거나 지지 않는다', m.length === 1 && players.every((p) => !p.wins && !p.losses), JSON.stringify([m[0] && { ca: m[0].ca, cb: m[0].cb, end: m[0].end }, players.map((p) => [p.name, p.wins, p.losses])]));
    return [a, b];
  },
  /** 빠른 대전: 기다리는 사람과 이어진다. 한쪽은 로그인하지 않았다 */
  async 빠른() {
    const go = ['click [data-do=play]', 'until #modes', 'wait 0.4', 'click #modes .mode-card:nth-child(2)', 'wait 0.5', 'text #pill', 'shot find', 'until body[data-screen=match]', 'until #prep', 'wait 1', 'click #prep .btn.gold', 'wait 12', 'stat'];
    const a = play('A', [...go, 'wait 1', 'quit'], { save: { name: '하늘' } }), b = play('B', ['until .lg', 'wait 0.4', 'click .lg-link[data-v=later]', 'wait 0.6', ...go, 'until #modal', 'wait 14', 'text #modal', 'quit'], { save: { name: '바다', account: null } });
    await Promise.all([a.done, b.done]);
    ok('만나서 싸웠다', [a, b].every((g) => said(g, '판')[0]?.includes('fight')), said(b, '판')[0]);
    ok('상대가 말없이 사라지면 알린다', /연결이 끊겼습니다/.test(said(b, '#modal')[0] || ''), said(b, '#modal')[0]);
    return [a, b];
  },
};
for (const [n, f] of Object.entries(TESTS)) {
  if (args.length ? !args.includes(n) : n === '비틀기') continue;
  console.log(`— ${n}`), (now = 1 + Object.keys(TESTS).indexOf(n));
  who = { A: await person('A'), B: await person('B') };
  const t = Date.now(), was = bad, games = await f();
  console.log(`  ${((Date.now() - t) / 1000).toFixed(0)}초`);
  if (bad > was || process.env.SHOW) for (const g of games) console.log(`--- ${g.name}\n${g.log()}`);
  if (bad > was) console.log(names.log.slice(-40).join('\n')), console.log(cloud.log.slice(-10).join('\n'));
  if (shots) for (const g of games) for (const q of fs.readdirSync(g.dir).filter((q) => q.endsWith('.bgra'))) fs.renameSync(path.join(g.dir, q), path.join(shots, `${n}-${g.name}-${q}`));
  cloud.docs.clear(), cloud.users.clear(), (names.log.length = 0);
}
names.close(), cloud.close();
console.log(bad ? `틀린 것 ${bad}가지` : '모두 맞음');
process.exit(bad ? 1 : 0);
