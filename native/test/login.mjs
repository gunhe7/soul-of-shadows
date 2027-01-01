// SHADOW 아이디로 들어오기를 시험한다: 가짜 기록 서버를 켜고, C++ 게임을 화면 밖에서 켜 로그인 창을 눌러 본다. 인터넷에는 닿지 않는다
//   node native/test/login.mjs [처음 | 오감 | 옛사람 | 이어짐 | 풀림 ...] [--shots 폴더]
// 기록 서버는 옆 폴더의 four-shadows, 아이디를 다루는 상대편은 옆 폴더의 shadow-net 의 것을 그대로 쓴다. 한쪽에서 만든 아이디가 다른 쪽에서도 열려야 한다
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startNames } from './names.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.join(HERE, '../build'), SIDE = path.join(HERE, '../../..');
const { startFake } = await import(pathToFileURL(path.join(SIDE, 'four-shadows/tools/fake-firebase.mjs')));
const { cloudOf } = await import(pathToFileURL(path.join(SIDE, 'shadow-net/native/test/lab.mjs')));
const args = process.argv.slice(2), si = args.indexOf('--shots'), shots = si >= 0 ? args.splice(si, 2)[1] : '';
const cloud = await startFake(), names = await startNames(0), net = await cloudOf(cloud.cloud.hosts.auth), kids = new Set();
process.on('exit', () => kids.forEach((p) => p.kill()));
let bad = 0, line = Promise.resolve();
/** SHADOW.net 쪽은 한 번에 한 사람이라 차례로 부른다 */
const C = new Proxy({}, { get: (_, k) => (...a) => { const r = line.then(() => net[k](...a)); line = r.catch(() => {}); return r; } });
const doc = (f) => [...cloud.docs].filter(([k]) => k.startsWith(f)).map(([k, v]) => ({ id: k.split('/')[1], ...v }));
const sha = (s) => createHash('sha256').update(s).digest('hex');

/** 게임 하나를 켠다. lines = 시킬 일 (test/drive.cpp). 다 끝나면 { said, save } 를 준다 */
async function play(name, lines, save, keep = false) {
  const dir = path.join(BUILD, 'login', name), data = path.join(dir, 'data'), log = path.join(dir, 'log.txt'), kept = path.join(data, 'save.json');
  fs.mkdirSync(data, { recursive: true });
  if (!keep) {
    fs.copyFileSync(path.join(BUILD, 'play.exe'), path.join(dir, 'play.exe'));
    try { fs.unlinkSync(path.join(dir, 'game.pak')); } catch { /* 처음 */ }
    fs.linkSync(path.join(BUILD, 'game.pak'), path.join(dir, 'game.pak')); // 큰 파일이라 복사하지 않는다
    for (const f of fs.readdirSync(data)) fs.unlinkSync(path.join(data, f));
    if (save) fs.writeFileSync(kept, JSON.stringify(save));
  }
  fs.writeFileSync(path.join(dir, 'do.txt'), ['until #home', 'until #load.gone', ...lines, 'quit'].map((l) => l.replace(/^shot (\S+)$/, (_, n) => `shot ${path.join(dir, `${n}.bgra`)}`)).join('\n') + '\n');
  const p = spawn(path.join(dir, 'play.exe'), [], { cwd: dir, env: { ...process.env, SOUL_DRIVE: path.join(dir, 'do.txt'), SOUL_DRIVE_LOG: log, SOUL_SIZE: process.env.SOUL_SIZE || '1280x720', SOUL_STRICT: '1', SOUL_CLOUD: cloud.cloud.hosts.db, SOUL_PEER: names.url } });
  kids.add(p);
  const timer = setTimeout(() => { console.log(`${name}: 시간이 다 되어 끕니다`), p.kill(); }, 80000), code = await new Promise((r) => p.on('close', r));
  clearTimeout(timer), kids.delete(p);
  const text = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  if (shots) for (const q of fs.readdirSync(dir).filter((q) => q.endsWith('.bgra'))) fs.renameSync(path.join(dir, q), path.join(shots, `${name}-${q}`));
  return { code, text, said: (k) => text.split(/\r?\n/).filter((l) => l.startsWith(`${k}: `)).map((l) => l.slice(k.length + 2)), save: () => JSON.parse(fs.readFileSync(kept, 'utf8')) };
}
/** 아이디 없이 하던 사람: 무작위 값으로 연 계정만 있다 */
async function guest(code, name, tag) {
  const r = await (await fetch(`${cloud.cloud.hosts.auth}/accounts:signUp`, { method: 'POST', body: JSON.stringify({ email: `${sha(`shadows-id:${code}`).slice(0, 24)}@players.shadows.invalid`, password: sha(`shadows-key:${code}`).slice(0, 48) }) })).json();
  cloud.docs.set(`players/${r.localId}`, { name, tag, hidden: 1400, points: 1400, placed: 5, wins: 9, losses: 3, streak: 1, guard: false, peak: 1400, voids: 0, open: null, last: null, made: 1 }), cloud.docs.set(`tags/${tag}`, { uid: r.localId });
  return { uid: r.localId, code, tag, refresh: r.refreshToken };
}
const ID = 'input[name=id]', WORD = 'input[name=word]', NAME = 'input[name=name]', MSG = '.lg .msg', HEAD = '#modal h2', WHO = '.acct output';
const made = (n) => ['until .lg .btn.gold[data-v=later]', 'wait 0.4', `shot ${n}`, 'text .lg .fs-tag', 'text .lg-lead', 'click .lg .btn.gold[data-v=later]', 'wait 0.4']; // 아이디를 만든 뒤의 안내
const see = ['text #say', 'until #lbTag', 'text #lbTag'], wipe = (n) => Array(n).fill('tap Backspace'), set = ['click [data-do=settings]', `until ${WHO}`, `text ${WHO}`];

const TESTS = {
  /** 처음 켠 사람: 창이 뜨고, 잘못 적으면 알려 주고, 아이디를 만들면 친구와 경쟁전이 열린다. 나갔다가 다시 들어온다 */
  async 처음(ok) {
    const g = await play('new', ['until .lg', 'wait 0.6', 'shot in', 'text .lg-lead', 'text #lbFriends', `click ${ID}`, 'type nobody_1', 'tap Enter', 'type password-1', 'shot filled', 'tap Enter', 'wait 2', `text ${MSG}`, 'shot wrong',
      'click .lg-tab:nth-child(2)', 'wait 0.4', 'shot up', `click ${ID}`, 'tap End', 'type __가힣A', `click ${WORD}`, 'type short', 'click .lg-see', 'shot seen', 'click .lg-go', 'wait 0.5', `text ${MSG}`, 'tap Backspace', 'type password-1', `click ${NAME}`, 'tap End', ...wipe(10), 'type 새바람', 'click .lg-go', ...made('made'), 'until #lbTag', ...see, 'shot home',
      ...set, 'wait 0.3', 'shot settings', 'click .acct .btn', 'wait 0.4', `text ${HEAD}`, 'shot out', 'click #modal .btn.red', 'wait 0.6', 'text #say', 'text #lbFriends', 'shot bye',
      'click [data-do=rank]', 'until [data-ranked]', 'wait 0.5', 'click [data-ranked]', 'until .lg', 'wait 0.3', 'click .lg-link', 'wait 0.4', `text ${HEAD}`, 'shot lost', 'click .lg .btn', 'wait 0.3', `click ${ID}`, 'type nobody_1__a', `click ${WORD}`, 'type password-1', 'tap Enter', 'until #lbTag', 'text #lbTag'], { unit: 2 });
    const me = doc('players/').find((p) => p.name === '새바람');
    ok('켜면 로그인 창이 뜬다', /SHADOW 아이디 하나로/.test(g.said('.lg-lead')[0] || ''));
    ok('로그인 전에는 친구 칸이 로그인을 권한다', /로그인하면 친구를/.test(g.said('#lbFriends')[0] || ''));
    ok('없는 아이디를 알려 준다', /맞지 않습니다/.test(g.said(MSG)[0] || ''), g.said(MSG)[0]);
    ok('짧은 비밀번호를 알려 준다', /여덟 자/.test(g.said(MSG)[1] || ''), g.said(MSG)[1]);
    ok('아이디를 만들었다', !!me?.tag && g.said('#lbTag')[0] === `#${me.tag}`, `${g.said('#say')[0]} ${g.said('#lbTag')[0]}`);
    ok('만든 뒤 복구 코드가 어디에 있는지 알려 준다', g.said('.lg .fs-tag')[0] === 'nobody_1__a' && g.said('.lg-lead').some((l) => /복구 코드로 되찾습니다/.test(l)), g.said('.lg-lead')[1]);
    ok('설정에 아이디가 보인다', g.said(WHO)[0] === 'nobody_1__a', g.said(WHO)[0]);
    ok('로그아웃하면 친구가 사라진다', /로그인하면 친구를/.test(g.said('#lbFriends')[1] || ''));
    ok('비밀번호 찾기는 앱으로 안내한다', g.said(HEAD)[1] === '비밀번호 찾기', g.said(HEAD).join(' | '));
    ok('나갔다 들어와도 같은 계정이다', g.said('#lbTag')[1] === g.said('#lbTag')[0] && g.said('#lbTag')[1], g.said('#lbTag')[1]);
    const a = await C.signIn('nobody_1__a', 'password-1', false);
    ok('SHADOW.net에서도 같은 계정이 열린다', a.uid === me.id && a.tag === me.tag);
    ok('비밀번호를 다시 정할 준비가 되어 있다', (await C.findId(a.code)).id === 'nobody_1__a');
    ok('서버에는 비밀번호도 여는 값도 없다', ![...cloud.docs.values()].some((d) => JSON.stringify(d).includes(a.code)) && ![...cloud.users.values()].some((u) => u.password.includes('password')));
    return g;
  },
  /** SHADOW.net 에서 만든 아이디로 새 컴퓨터의 게임에 들어간다 */
  async 오감(ok) {
    const a = await C.signUp('hong_gil', 'password-7', { name: '홍길동' });
    const g = await play('net', ['until .lg', `click ${ID}`, 'type Hong_Gil', `click ${WORD}`, 'type password-7', 'click .lg-go', ...see, 'wait 1'], null), s = g.save();
    const again = await play('net', ['wait 2.5', `text ${HEAD}`, ...see], null, true);
    ok('SHADOW.net에서 만든 아이디로 들어간다', s.account?.uid === a.uid && s.account.code === a.code && s.account.id === 'hong_gil' && g.said('#lbTag')[0] === `#${a.tag}` && s.name === '홍길동', `${g.said('#lbTag')[0]} ${s.name}`);
    ok('다시 켜도 그대로다', again.said('#lbTag')[0] === `#${a.tag}` && !again.said(HEAD)[0], again.said('#lbTag')[0]);
    return g;
  },
  /** 아이디 없이 하던 사람: 지금 기록에 아이디를 붙인다 */
  async 옛사람(ok) {
    const me = await guest('QRSTUVWXYZ234567', '옛손님', '77777');
    const g = await play('old', ['until .lg', 'wait 0.6', 'text .lg-lead', 'text .lg .fs-tag', 'shot up', 'click .lg-tab:nth-child(1)', 'wait 0.3', 'shot in', 'click .lg-tab:nth-child(2)', 'wait 0.3', `click ${ID}`, 'type old_guest', `click ${WORD}`, 'type password-2', 'tap Enter', ...made('made'), ...see, ...set], { name: '옛손님', named: '옛손님', account: me, unit: 1 }), s = g.save();
    ok('지금 기록을 보여 주며 아이디를 권한다', /옛손님#77777/.test(g.said('.lg .fs-tag')[0] || ''), g.said('.lg .fs-tag')[0]);
    ok('같은 계정에 아이디가 붙는다', s.account?.uid === me.uid && s.account.id === 'old_guest' && g.said('#lbTag')[0] === '#77777', g.said(WHO)[0]);
    const a = await C.signIn('old_guest', 'password-2', false);
    ok('SHADOW.net에서 그 기록으로 열린다', a.uid === me.uid && a.code === me.code && a.name === '옛손님');
    return g;
  },
  /** 게임에는 아이디가 적혀 있지 않지만, SHADOW.net 에서 이 기록으로 이미 아이디를 만들었다 */
  async 이어짐(ok) {
    const me = await guest('ABCDEFGHJKLMNPQR', '이어진이', '88888');
    await C.signUp('linked_one', 'password-3', { code: me.code });
    const g = await play('linked', ['wait 3', `text ${HEAD}`, ...see, ...set], { name: '이어진이', named: '이어진이', account: me });
    ok('묻지 않고 그 아이디를 따른다', !g.said(HEAD)[0] && g.said(WHO)[0] === 'linked_one', g.said(WHO)[0]);
    return g;
  },
  /** 금고까지 만들고 인터넷이 끊겼던 사람이 같은 아이디와 비밀번호로 다시 누른다 */
  async 다시(ok) {
    const a = await C.signUp('half_way', 'password-6', { name: '끊긴이' });
    const g = await play('half', ['until .lg', 'click .lg-tab:nth-child(2)', 'wait 0.3', `click ${ID}`, 'type half_way', `click ${WORD}`, 'type password-0', 'click .lg-go', 'wait 2', `text ${MSG}`, `click ${WORD}`, 'tap End', 'tap Backspace', 'type 6', 'click .lg-go', ...made('made'), ...see], null), s = g.save();
    ok('비밀번호가 다르면 남의 아이디다', /이미 있는 아이디/.test(g.said(MSG)[0] || ''), g.said(MSG)[0]);
    ok('비밀번호가 맞으면 그 기록으로 이어진다', s.account?.uid === a.uid && s.account.code === a.code && g.said('#lbTag')[0] === `#${a.tag}` && s.name === '끊긴이', g.said('#lbTag')[0]);
    return g;
  },
  /** 만드는 사이 창을 닫았다: 창은 다시 뜨지 않고 알림만 나온다 (대전이 시작된 뒤에 뜨면 움직이지 못한다) */
  async 닫음(ok) {
    const g = await play('shut', ['until .lg', 'click .lg-tab:nth-child(2)', 'wait 0.3', `click ${ID}`, 'type shut_it', `click ${WORD}`, 'type password-5', 'click .lg-go', 'click #modal .x', 'until #lbTag', 'wait 0.6', 'text #say', 'text #lbTag', 'text #modal:not([hidden]) h2', 'shot shut'], null), s = g.save();
    ok('아이디는 만들어졌다', s.account?.id === 'shut_it' && /^#\d+$/.test(g.said('#lbTag')[0] || ''), g.said('#lbTag')[0]);
    ok('창 대신 알림만 나온다', /아이디를 만들었습니다: shut_it/.test(g.said('#say')[0] || '') && g.said('#modal:not([hidden]) h2')[0] === '(없음)', `${g.said('#say')[0]} | ${g.said('#modal:not([hidden]) h2')[0]}`);
    return g;
  },
  /** 함께 쓰는 컴퓨터: 경쟁전을 한 적 없는 사람의 화면에 앞사람의 티어가 남지 않는다 */
  async 앞사람(ok) {
    const b = await C.signUp('second_b', 'password-6', { name: '뒷사람' }), me = { uid: b.uid, code: b.code, refresh: b.refresh, tag: b.tag, id: b.id, login: b.login };
    const g = await play('turns', ['wait 3', ...see], { account: me, name: '뒷사람', 'rank-none': b.uid, 'rank-account': { uid: 'someone-else', of: 'first-a', refresh: 'x' }, rank: { points: 1800, peak: 1800, hidden: 1800, placed: 5, wins: 30, losses: 10, streak: 2, guard: false } }), s = g.save();
    ok('앞사람의 경쟁전 계정과 티어를 지운다', !s['rank-account']?.uid && s.rank?.points == null && !s.rank?.wins, JSON.stringify([s['rank-account'], s.rank]).slice(0, 160));
    return g;
  },
  /** 이 컴퓨터에서 로그인해 둔 사이 다른 곳에서 비밀번호가 바뀌었다 */
  async 풀림(ok) {
    const a = await C.signUp('moved_on', 'password-4', { name: '떠난이' });
    await play('gone', ['until .lg', `click ${ID}`, 'type moved_on', `click ${WORD}`, 'type password-4', 'click .lg-go', ...see, 'wait 1'], null);
    await C.reset(a.code, 'password-5', false);
    const g = await play('gone', ['until .lg', 'wait 0.5', 'text .lg-lead', 'shot gone', `click ${ID}`, 'type moved_on', `click ${WORD}`, 'type password-4', 'click .lg-go', 'wait 2', `text ${MSG}`, `click ${WORD}`, 'tap End', ...wipe(12), 'type password-5', 'click .lg-go', ...see], null, true);
    ok('로그인이 풀리고 까닭을 알린다', /비밀번호가 바뀌어/.test(g.said('.lg-lead')[0] || ''), g.said('.lg-lead')[0]);
    ok('옛 비밀번호는 막히고 새 비밀번호로 들어간다', /맞지 않습니다/.test(g.said(MSG)[0] || '') && g.said('#lbTag')[0] === `#${a.tag}`, `${g.said(MSG)[0]} ${g.said('#lbTag')[0]}`);
    return g;
  },
};
const t0 = Date.now(), list = Object.entries(TESTS).filter(([n]) => !args.length || args.includes(n));
await Promise.all([0, 1, 2].map(async () => { // 셋씩 함께
  for (let q; (q = list.shift()); ) {
    const [n, f] = q, out = [], was = Date.now();
    let wrong = 0;
    const ok = (what, yes, more = '') => { if (!yes) wrong++; out.push(`${yes ? '  맞음' : '✗ 틀림'}  ${what}${more ? `  (${more})` : ''}`); };
    try { const g = await f(ok); if (g.code) ok(`끝난 값 ${g.code}`, false); if (wrong || process.env.SHOW) out.push(g.text); } catch (e) { ok(e.stack, false); }
    bad += wrong, console.log(`— ${n} ${((Date.now() - was) / 1000).toFixed(0)}초\n${out.join('\n')}`);
  }
}));
if (cloud.log.length) bad++, console.log('서버가 거절한 것', cloud.log.slice(0, 8));
console.log(`${bad ? `틀린 것 ${bad}가지` : '모두 맞음'}, ${((Date.now() - t0) / 1000).toFixed(0)}초`);
names.close(), cloud.close(), process.exit(bad ? 1 : 0);
