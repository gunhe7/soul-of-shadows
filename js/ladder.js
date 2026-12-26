// 경쟁전의 서버 기록. SHADOWS 원본(four-shadows/src/cloud.js)의 경쟁전 부분을 옮겼다. 같은 서버, 같은 검사 규칙(firestore.rules)을 쓴다.
//   - 점수는 이 게임만의 계정에 적는다. 내 복구 코드에서 계산한 두 번째 계정이라, 코드가 같으면 다른 컴퓨터에서도 같은 티어가 나오고 SHADOWS 의 티어와는 섞이지 않는다.
//   - 경기를 시작할 때 방장이 서버에 경기를 열고(open) 상대가 들어온다(confirm). 끝나면 각자 승패를 적고, 서로 맞을 때만 점수가 움직인다.
//   - 이긴 쪽은 상대가 패배를 적기를 기다린다. 상대가 나가 버렸으면 30초 뒤 승리로 친다. 둘 다 이겼다고 하면 무효다.
//   - 끝내지 않은 경기가 서버에 남아 있으면 다음에 켤 때 패배로 적는다.
'use strict';
const Ladder = (() => {
  const { put, fail } = Cloud, BOT = 'ai', SILENCE_MS = 31000;
  const RESULT = 'rank-result'; // 결과는 났는데 서버에 아직 다 적지 못한 판 { id, win, left }
  const NONE = 'rank-none'; // 경쟁전 계정이 없다고 확인한 내 계정
  const door = Cloud.door('soul-of-shadows-rank-account', 'soul-of-shadows', () => Cloud.account().code), me = () => door.account();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let server = null; // 서버에 있는 내 경쟁전 문서
  let job = null; // 정산하는 중
  let hooks = { name: () => '영혼', gone() {} }; // gone({ change, foe }) = 끝내지 않고 나간 경기를 패배로 적었다
  const name = () => hooks.name();

  const pick = (x) => Object.fromEntries(Rank.RATING.map((k) => [k, x[k]]));
  /** 서버의 점수를 화면이 쓰는 기록에 옮긴다 */
  const adopt = (doc) => ((server = doc), Rank.save(pick(doc)));

  // ------------------------------------------------ 계정
  /** 경쟁전 계정을 연다. make = 없으면 만든다 */
  async function ensure(make) {
    await Cloud.ready();
    const own = Cloud.account();
    if (me() && me().of !== own.uid) { // 복구 코드로 다른 계정이 되었다
      door.forget(), (server = null), Rank.save(Rank.fresh()), Store.set(RESULT, null);
      Store.set('log', Store.get('log', []).filter((g) => g.m !== 'ranked'));
    }
    if (server) return;
    const more = { of: own.uid };
    if (!me()) {
      try { await door.enter(make ? 'signUp' : 'signInWithPassword', own.code, more); } catch (e) {
        if (!make || !/EMAIL_EXISTS/.test(e.message)) throw e;
        await door.enter('signInWithPassword', own.code, more);
      }
    }
    const path = `players/${me().uid}`;
    let doc;
    try { doc = await door.read(path); } catch (e) {
      if (e.type !== 'missing') throw e;
      (doc = Cloud.fresh(name())), await door.commit(put(path, doc, { now: ['made'], isNew: true }));
    }
    adopt(doc);
    await fetchLog().catch(() => {});
  }
  let opening = null;
  const ready = (make = true) => (opening ||= ensure(make).finally(() => (opening = null)));

  // ------------------------------------------------ 최근 전적: 다른 컴퓨터에서도 보이게 함께 적어 둔다
  let kept = '';
  async function fetchLog() {
    let far = [];
    try { far = JSON.parse((await door.read(`logs/${me().uid}`)).log); } catch (e) { if (e.type && e.type !== 'missing') throw e; }
    const row = (g) => g && ['ai', 'match', 'ranked', 'online'].includes(g.m) && Number.isFinite(g.at) && { w: g.w ? 1 : 0, f: Cloud.cleanName(g.f) || '상대', m: g.m, at: g.at, ...(Number.isFinite(g.d) ? { d: g.d } : {}) };
    const all = new Map([...far.map(row).filter(Boolean), ...Store.get('log', [])].map((g) => [g.at, g]));
    Store.set('log', [...all.values()].sort((a, b) => b.at - a.at).slice(0, 20));
  }
  async function saveLog() {
    if (!Cloud.on() || !server) return;
    const log = JSON.stringify(Store.get('log', []));
    if (log === kept || log.length > 5500) return;
    const { currentDocument, updateMask, ...write } = put(`logs/${me().uid}`, { log }); // 처음이면 만들고, 있으면 덮어쓴다
    await door.commit(write);
    kept = log;
  }

  // ------------------------------------------------ 경기
  // 한 창에서 경쟁전을 하는 동안 다른 창이 '끝내지 않은 경기'로 잘못 처리하지 않게 이름표를 걸어 둔다
  const LOCK = 'soul-of-shadows-ranked', locks = navigator.locks;
  let release = null;
  const hold = () => new Promise((got) => (locks ? locks.request(LOCK, { ifAvailable: true }, (l) => (got(), l && new Promise((r) => (release = r)))) : got()));
  const letGo = () => (release?.(), (release = null));
  const busyElsewhere = async () => (locks && !release ? locks.request(LOCK, { ifAvailable: true }, (l) => !l) : false);

  /** 상대를 찾기 전에: 계정과 기록을 준비하고 지난 결과 정산을 마친다 */
  async function prepare() {
    await ready();
    if (job) await job.catch(() => {});
    adopt(await door.read(`players/${me().uid}`)); // 다른 컴퓨터에서 바뀌었을 수 있다
    if (server.open) await resume();
    if (job) await job;
    if (server.open) throw fail('busy');
    if (name() !== server.name) await door.commit(put(`players/${me().uid}`, { name: name() })), (server.name = name());
  }
  const newId = () => Cloud.random(20);
  const known = (uid, d) => ({ uid, name: Cloud.cleanName(d.name) || '상대', points: d.points, rating: d.hidden });
  const blank = { ca: '', cb: '', ta: null, tb: null };
  /** 방장: 경기를 연다. 상대의 이름과 점수는 상대가 보낸 말이 아니라 서버에서 읽는다 */
  async function open(uid) {
    const foe = await door.read(`players/${uid}`), id = newId();
    await door.commit(put(`matches/${id}`, { a: me().uid, b: uid, ra: server.hidden, rb: foe.hidden, ok: false, ...blank }, { now: ['at'], isNew: true }), put(`players/${me().uid}`, { open: id }));
    server.open = id;
    await hold();
    return { id, foe: known(uid, foe) };
  }
  /** AI 와 겨루는 경기를 연다. 열자마자 시작한 것이라 도중에 나가면 패배다 */
  async function openBot() {
    const id = newId();
    await door.commit(put(`matches/${id}`, { a: me().uid, b: BOT, ra: server.hidden, rb: server.hidden, ok: true, ...blank }, { now: ['at'], isNew: true }), put(`players/${me().uid}`, { open: id }));
    server.open = id;
    await hold();
  }
  /** 참가자: 방장이 연 경기에 들어간다 */
  async function confirm(id, host) {
    if (!/^[A-Z0-9]{20}$/.test(id)) throw fail('bad');
    const [m, foe] = await Promise.all([door.read(`matches/${id}`), door.read(`players/${host}`)]);
    if (m.a !== host || m.b !== me().uid) throw fail('bad');
    await door.commit(put(`matches/${id}`, { ok: true }), put(`players/${me().uid}`, { open: id }));
    server.open = id;
    await hold();
    return { ...known(host, foe), rating: m.ra };
  }
  /** 방장: 상대가 끝내 들어오지 않았다 */
  async function drop() {
    if (!server?.open) return;
    await door.commit(put(`players/${me().uid}`, { open: null }));
    server.open = null;
    letGo();
  }

  // ------------------------------------------------ 결과
  const side = (m) => (m.a === me().uid ? { mine: m.ca, theirs: m.cb, rival: m.rb, claim: 'ca', time: 'ta' } : { mine: m.cb, theirs: m.ca, rival: m.ra, claim: 'cb', time: 'tb' });
  /** 서버의 점수에 결과를 반영한 새 점수. 서버의 규칙이 같은 계산으로 검사한다 */
  const next = (win, rival, left, bot) => Rank.apply(pick(server), { win, foe: rival, left, bot });
  /** 결과를 적고 점수를 옮긴다. 돌려주는 값: 'done' | 'void'(서로 이겼다고 해서 무효) */
  async function settle(id, win, left) {
    let m = await door.read(`matches/${id}`);
    const s = side(m), bot = m.b === BOT, { silence = SILENCE_MS, pace } = Cloud.pace;
    const move = async (w, ...first) => {
      // 패배를 스스로 인정하면 쌓인 무효가 하나 줄어든다 (규칙의 voidsAfter)
      const voids = !w && (first.length || s.mine === 'loss') ? Math.max(0, server.voids - 1) : server.voids, done = { ...pick(next(w, s.rival, left, bot).state), voids, open: null, last: m.at };
      await door.commit(...first, put(`players/${me().uid}`, done));
      Object.assign(server, done);
    };
    const claim = (how) => put(`matches/${id}`, { [s.claim]: how }, { now: [s.time] });
    if (!s.mine && !win) await move(false, claim('loss'));
    else if (s.mine === 'loss') await move(false);
    else if (bot) await move(true, ...(s.mine ? [] : [claim('win')])); // 기다릴 상대가 없다
    else {
      if (!s.mine) await door.commit(claim('win'));
      // 상대가 패배를 적기를 기다린다. 나가 버렸다면 30초 뒤 승리로 친다
      for (let i = 0, t0 = Date.now(); ; i++) {
        m = await door.read(`matches/${id}`);
        const { theirs } = side(m);
        if (theirs === 'win') {
          if (server.voids >= 5) return await move(false), 'done';
          const none = { open: null, last: m.at, voids: server.voids + 1 };
          await door.commit(put(`players/${me().uid}`, none)), Object.assign(server, none);
          return 'void';
        }
        if (theirs === 'loss' || Date.now() - t0 > silence) { await move(true); break; }
        await wait(pace ?? (i < 5 ? 1200 : 4000));
      }
    }
    return 'done';
  }
  /** 정산이 끝나면 화면의 점수를 서버와 맞춘다 */
  function run(id, win, left) {
    Store.set(RESULT, { id, win, left });
    job = (async () => {
      try {
        for (let i = 0; ; i++) {
          try {
            const how = await settle(id, win, left);
            Store.set(RESULT, null), adopt(server);
            return how;
          } catch (e) {
            if (e.type !== 'offline' || i >= 5) throw e;
            await wait(2000 * 2 ** i); // 잠깐 끊긴 것이면 이어서 적는다
          }
        }
      } finally { (job = null), letGo(); }
    })();
    return job;
  }
  /** 끝난 판의 결과를 서버에 적는다. 화면은 기다리지 않아도 된다 */
  const finish = (win, left = false) => (server?.open ? run(server.open, win, left) : Promise.resolve('none'));

  /** 서버에 열려 있는 경기를 정리한다: 안 열린 경기는 취소, 이겼다고 적어 둔 경기는 마저 정산, 나머지는 도중에 나간 것이라 패배 */
  let resuming = null;
  const resume = () => (resuming ||= tidy().finally(() => (resuming = null)));
  async function tidy() {
    if (!server.open || job || (await busyElsewhere())) return null;
    const id = server.open, m = await door.read(`matches/${id}`);
    if (!m.ok) return void (await drop());
    const s = side(m), was = Store.get(RESULT, null);
    if (was?.id === id) return void run(id, !!was.win, !!was.left).catch(() => {}); // 결과는 났는데 서버에 다 적지 못했다
    if (s.mine === 'win') return void run(id, true, false).catch(() => {});
    const { change } = next(false, s.rival, true);
    await run(id, false, true);
    if (s.mine) return null; // 패배는 이미 적었고 점수만 남아 있었다
    const x = { change, foe: { name: m.b === BOT ? 'AI 그림자' : '상대' } };
    return hooks.gone(x), x;
  }

  /** 게임을 켰을 때: 전에 경쟁전을 한 적이 있으면 기록을 가져온다. 지난번에 끝내지 않은 경기가 있으면 패배로 적고 바뀐 내용을 돌려준다 */
  async function start() {
    if (!Cloud.on()) return null;
    await Cloud.ready();
    const own = Cloud.account().uid;
    if (me()?.of !== own && Store.get(NONE, '') === own) return null;
    try { await ready(false); } catch (e) {
      if (e.type === 'bad' && !me()) Store.set(NONE, own); // 아직 경쟁전을 한 적이 없는 계정
      throw e;
    }
    return resume();
  }

  /** 오류를 사람이 읽을 문장으로 */
  const errorText = (e) => ({ offline: '기록 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.', busy: '지난 경쟁전 결과를 정리하는 중입니다. 잠시 뒤 다시 시도하세요.' }[e?.type] || '기록 서버가 요청을 받아들이지 않았습니다. 잠시 뒤 다시 시도하세요.');
  return { on: Cloud.on, init: (h) => (hooks = h), start, prepare, open, openBot, confirm, drop, finish, saveLog, uid: () => me()?.uid, settling: () => !!job, errorText };
})();
