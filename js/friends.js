// 친구: 누가 누구의 친구인지는 서버(cloud.js)에 적고, 접속 여부, 지금 하는 일, 대전 신청은 친구끼리 직접 이은 연결(PeerJS)로 주고받는다.
// SHADOWS 원본(four-shadows/src/friends.js)을 옮겼다. 다른 점: 이 게임의 티어와 고른 유닛을 친구가 직접 알려 온다(서버에 보이는 티어는 SHADOWS 의 것이라 쓰지 않는다). 접속 표시는 이 게임을 켠 친구끼리만 보인다.
//   - 게임을 켜면 친구 모두에게 한 번씩 연결해 본다. 닿으면 접속 중이다. 나중에 켠 친구는 그쪽에서 나를 찾아온다.
//   - 이어지면 서로 번호표(n)를 주고, 두 사람만 아는 값으로 계산한 답을 받아 진짜 친구인지 확인한다.
//   - 모르는 사람의 연결은 '서버를 다시 보라'는 노크로만 여긴다 (새 요청이나 수락을 바로 알 수 있게).
'use strict';
const Friends = (() => {
  const MAX = 50, CARDS = 'friends'; // { me, cards: { uid: { name, tag, k, points, at } } } 접속하지 않은 친구도 바로 보여 주려고 기억한다
  const CARD_MS = 30 * 60000, PING_MS = 5000, DEAD_MS = 17000, KNOCK_GAP = 8000, REDIAL_MS = 120000, RELOAD_MS = 10 * 60000;
  const STATES = ['home', 'queue', 'practice', 'match'];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const idOf = (uid) => `${Net.PREFIX}u-${uid}`;
  const face = (k) => (Number.isInteger(k) && k >= 0 && k < 5 ? k : -1);
  const score = (n) => (Number.isFinite(n) ? clamp(Math.round(n), 0, 4000) : null);
  const fail = (type, more) => Object.assign(new Error(type), { type, ...more });

  let hooks = null; // { name(), unit(), points(), state(), onChange(), onAsk(소개들), onAccepted(소개), onMessage(uid, m) }
  let me = ''; // 내 계정. 비어 있으면 아직 시작하지 않은 것
  let rows = [], cards = new Map(), trouble = null, loaded = false;
  const lines = new Set(); // 살아 있는 연결 { c, uid, ok, key, nonce, heard, state, turn }
  const calling = new Map(); // 연결해 보는 중: 상대 이름 -> 그만두기
  const notes = new Map(); // 내 이름표가 서기 전에 건네려던 말: 상대 -> 말. 서는 대로 건넨다
  let peer = null, plugTimer = 0, backoff = 4000, wake = null;

  const rowOf = (uid) => rows.find((r) => r.uid === uid);
  const isFriend = (uid) => !!rowOf(uid)?.ok;
  const lineOf = (uid) => [...lines].filter((l) => l.ok && l.uid === uid).at(-1);
  const blank = { name: '불러오는 중', tag: '', k: -1, points: null };

  // ------------------------------------------------ 소개 (이름, 고유 코드, 고른 유닛, 티어)
  function recall() {
    const kept = Store.get(CARDS, null);
    cards = new Map(kept?.me === me ? Object.entries(kept.cards).map(([uid, c]) => [uid, { name: Cloud.cleanName(c.name) || '이름 없음', tag: Cloud.cleanTag(c.tag), k: face(c.k), points: score(c.points), at: Number(c.at) || 0 }]) : []);
  }
  function remember() {
    for (const uid of cards.keys()) if (!rowOf(uid)) cards.delete(uid);
    Store.set(CARDS, { me, cards: Object.fromEntries([...cards].map(([uid, { name, tag, k, points, at }]) => [uid, { name, tag, k, points, at }])) });
  }

  // ------------------------------------------------ 서버의 목록
  let reading = null, readAt = 0, knock = null;
  const refresh = () => (reading ||= load().finally(() => (reading = null)));
  async function load() {
    const who = me;
    readAt = Date.now();
    try {
      const next = new Map();
      for (const r of await Cloud.links()) if (!next.get(r.uid)?.ok) next.set(r.uid, r);
      if (who !== me) return;
      const before = rows;
      rows = [...next.values()];
      await Promise.all(rows.filter((r) => !(cards.get(r.uid)?.at > Date.now() - CARD_MS) && !lineOf(r.uid)).map((r) => Cloud.playerCard(r.uid).then((c) => cards.set(r.uid, { ...c, k: cards.get(r.uid)?.k ?? -1, points: cards.get(r.uid)?.points ?? null, at: Date.now() }), () => {})));
      if (who !== me) return;
      trouble = null;
      remember();
      for (const l of lines) if (l.uid && !isFriend(l.uid)) drop(l); // 그사이 친구를 끊었다
      const card = (r) => ({ ...blank, ...cards.get(r.uid), uid: r.uid }), asks = rows.filter((r) => !r.ok && !r.mine && !before.some((b) => b.uid === r.uid));
      if (asks.length) hooks.onAsk(asks.map(card));
      if (loaded) for (const r of rows) if (r.ok && r.mine && before.some((b) => b.uid === r.uid && !b.ok)) hooks.onAccepted(card(r));
      loaded = true;
    } catch (e) {
      if (who === me) trouble = e;
      throw e;
    } finally {
      if (who === me) hooks.onChange(), dialAll();
    }
  }
  /** 누가 문을 두드렸다: 서버를 다시 본다 (너무 자주는 아니게) */
  const knocked = () => (knock ||= sleep(Math.max(0, readAt + KNOCK_GAP - Date.now())).then(() => ((knock = null), refresh())).catch(() => {}));

  // ------------------------------------------------ 연결
  /** 내 이름표를 단다. 다른 창이 이미 달고 있으면, 이름 없이라도 친구를 찾아갈 수 있게 한다 */
  function plug(named = true) {
    clearTimeout(plugTimer);
    if (!me || !Net.Peer) return;
    const who = me, p = named ? new Net.Peer(idOf(me), Net.OPTS) : new Net.Peer(Net.OPTS);
    let tries = 0;
    p.on('open', () => {
      if (who !== me) return Net.quit(p);
      tries = 0;
      if (peer && peer !== p) peer.removeAllListeners('disconnected'), peer.disconnect(); // 이름 없이 맺은 연결은 그대로 산다
      peer = p;
      if (named) backoff = 4000;
      for (const [uid, m] of notes) dial(uid, m);
      notes.clear(), wake?.(), dialAll();
    });
    p.on('connection', (c) => c.on('open', () => greet(c)));
    p.on('disconnected', () => setTimeout(() => who === me && p.disconnected && !p.destroyed && p.reconnect(), Math.min(2000 * 2 ** tries++, 60000)));
    p.on('error', (e) => {
      if (e.type === 'peer-unavailable') return calling.get(/(\S+)$/.exec(e.message)?.[1])?.();
      setTimeout(() => { // 한 번도 서지 못한 이름표는 이 소식 바로 뒤에 없어진다
        if (!p.destroyed || who !== me) return; // 이름표 서버와 잠깐 끊긴 것은 다시 잇는다
        if (peer === p) peer = null;
        if (named && e.type === 'unavailable-id' && !peer) plug(false);
        clearTimeout(plugTimer), (plugTimer = setTimeout(plug, backoff)), (backoff = Math.min(backoff * 2, 60000));
      });
    });
  }
  /** 친구를 불러 본다. only = 이 말만 건네고 끊는다 */
  function dial(uid, only = null) {
    const id = idOf(uid);
    if (only && !peer?.open) return void notes.set(uid, only);
    if (!peer?.open || calling.has(id) || (!only && lineOf(uid))) return;
    const c = peer.connect(id, Net.CONN);
    if (!c) return;
    const stop = () => { clearTimeout(timer), calling.delete(id); if (!c.open) c.close(); }, timer = setTimeout(stop, 12000);
    calling.set(id, stop);
    c.on('open', () => {
      stop();
      if (!only) return greet(c, uid);
      c.send(only), setTimeout(() => c.close(), 1500);
    });
  }
  let dialed = 0;
  async function dialAll() {
    dialed = Date.now();
    for (const r of rows) {
      if (!r.ok || lineOf(r.uid)) continue;
      dial(r.uid);
      await sleep(120); // 한꺼번에 몰리지 않게
    }
  }
  function drop(l) {
    if (!lines.delete(l)) return;
    if (l.c.open) l.c.close();
    if (l.ok) hooks.onChange();
  }
  const tell = (l, m) => l.c.open && l.c.send(m);
  const hello = () => ({ t: 'card', name: hooks.name(), k: hooks.unit(), points: hooks.points(), tag: Cloud.myTag(), state: hooks.state() });

  /** 연결이 열렸다: 서로 누구인지 확인한다. expect = 내가 찾아간 사람 */
  function greet(c, expect = '') {
    const l = { c, uid: '', ok: false, key: '', nonce: crypto.randomUUID(), heard: Date.now(), state: 'home', turn: Promise.resolve() };
    lines.add(l);
    c.on('data', (m) => (l.turn = l.turn.then(() => hear(l, m, expect)).catch(() => drop(l)))); // 온 차례대로 하나씩
    c.on('close', () => drop(l));
    c.on('error', () => drop(l));
    c.on('iceStateChanged', (st) => ['failed', 'closed'].includes(st) && drop(l));
    setTimeout(() => l.ok || drop(l), 20000);
    tell(l, { t: 'hi', uid: me, n: l.nonce });
  }
  async function hear(l, m, expect) {
    if (!m || typeof m !== 'object' || !lines.has(l)) return;
    l.heard = Date.now();
    if (m.t === 'knock') return void (await knocked(), drop(l));
    if (m.t === 'hi' && !l.uid) {
      const uid = String(m.uid);
      if (expect && uid !== expect) return drop(l);
      for (let i = 0; i < 2 && !isFriend(uid); i++) await knocked(); // 방금 수락했을 수 있다. 마침 서버를 읽던 중이었으면 한 번 더 본다
      if (!isFriend(uid)) return drop(l);
      (l.uid = uid), (l.key = rowOf(uid).key);
      return void tell(l, { t: 'me', p: await Cloud.proof(l.key, String(m.n).slice(0, 64), me) });
    }
    if (m.t === 'me' && l.uid && !l.ok) {
      if (m.p !== (await Cloud.proof(l.key, l.nonce, l.uid))) return drop(l);
      l.ok = true;
      tell(l, hello());
      return hooks.onChange();
    }
    if (!l.ok || m.t === 'ping') return;
    if (m.t === 'bye') return drop(l);
    if (m.t === 'gone') return void knocked();
    if (m.t !== 'card') return hooks.onMessage(l.uid, m);
    cards.set(l.uid, { uid: l.uid, name: Cloud.cleanName(m.name) || '이름 없음', k: face(m.k), points: score(m.points), tag: Cloud.cleanTag(m.tag), at: Date.now() });
    l.state = STATES.includes(m.state) ? m.state : 'home';
    remember(), hooks.onChange();
  }
  /** 이름, 유닛, 티어, 하는 일이 바뀌면 친구들에게 알린다 */
  let told = '', beat = Date.now(), beats = 0;
  function announce() {
    const now = JSON.stringify(hello());
    if (now === told) return;
    told = now;
    for (const l of lines) if (l.ok) tell(l, hello());
  }
  function pulse() {
    if (!me) return;
    announce();
    const now = Date.now(), slept = now - beat > PING_MS * 2; // 이 창이 멈춰 있었다: 밀린 소식을 읽을 틈을 준다
    beat = now;
    if (++beats % (PING_MS / 1000) === 0)
      for (const l of [...lines]) {
        if (slept) l.heard = Math.max(l.heard, now - PING_MS);
        if (now - l.heard > DEAD_MS) drop(l);
        else if (l.ok) tell(l, { t: 'ping' });
      }
    if (document.hidden) return;
    if (now - readAt > RELOAD_MS) refresh().catch(() => {});
    else if (now - dialed > REDIAL_MS) dialAll();
  }

  // ------------------------------------------------ 쓰는 쪽
  let starting = null;
  /** 내 코드를 받고 친구를 찾기 시작한다. 이미 하고 있으면 아무 일도 없다 */
  function start() {
    if (me || !hooks || !Cloud.on()) return Promise.resolve();
    return (starting ||= (async () => {
      try {
        await Cloud.ensureTag();
        me = Cloud.account().uid;
        recall(), plug();
        await Promise.race([new Promise((r) => (wake = r)), sleep(2500)]); // 이름표를 먼저 단다. 그 뒤에 온 요청은 노크로 안다
        await refresh();
      } catch (e) {
        (trouble = e), hooks.onChange();
      } finally {
        starting = null;
      }
    })());
  }
  function init(h) {
    hooks = h;
    setInterval(pulse, 1000);
    addEventListener('pagehide', () => {
      for (const l of lines) if (l.ok) tell(l, { t: 'bye' });
      if (peer) Net.quit(peer); // 새로 고쳐도 바로 같은 이름표를 달 수 있게
    });
    addEventListener('pageshow', (e) => e.persisted && me && plug()); // 뒤로 가기로 되살아난 창
    document.addEventListener('visibilitychange', () => document.hidden || look());
  }
  /** 창을 다시 보고 있을 때: 닿지 않던 친구를 다시 불러 본다 */
  const look = () => (me ? Date.now() - dialed > 20000 && dialAll() : start());
  /** state 가 '' 이면 접속하지 않은 것 */
  const get = (uid) => { const r = rowOf(uid); return r && { ...blank, ...cards.get(uid), uid, ok: r.ok, mine: r.mine, state: r.ok ? (lineOf(uid)?.state ?? '') : '' }; };
  /** 접속한 친구부터, 이름 순서로 */
  const list = () => rows.map((r) => get(r.uid)).sort((a, b) => !a.state - !b.state || a.name.localeCompare(b.name, 'ko'));

  /** 고유 코드로 친구 요청. 상대가 먼저 보낸 요청이 있으면 바로 친구가 된다. 돌려주는 값: { card, friend } */
  async function add(text) {
    const tag = Cloud.cleanTag(text);
    if (!tag) throw fail('form');
    await start();
    if (!me) throw trouble || fail('offline');
    if (tag === Cloud.myTag()) throw fail('self');
    const card = await Cloud.findByTag(tag);
    await refresh();
    const r = rowOf(card.uid);
    if (r?.ok) throw fail('already', { card });
    if (r?.mine) throw fail('sent', { card });
    if (rows.length >= MAX) throw fail('full');
    if (r) return await accept(card.uid), { card, friend: true };
    await Cloud.askLink(card.uid);
    cards.set(card.uid, { ...card, k: -1, at: Date.now() });
    await refresh();
    dial(card.uid, { t: 'knock' });
    return { card, friend: false };
  }
  async function accept(uid) {
    const r = rowOf(uid);
    if (!r || r.ok) return;
    try { await Cloud.acceptLink(r.id); } catch (e) {
      refresh().catch(() => {}); // 상대가 그사이 거두었을 수 있다
      throw e;
    }
    r.ok = true;
    hooks.onChange(), dial(uid);
  }
  /** 거절, 요청 취소, 친구 끊기 */
  async function cut(uid) {
    const r = rowOf(uid);
    if (!r) return;
    await Cloud.cutLink(r.id);
    rows = rows.filter((x) => x !== r);
    const l = lineOf(uid);
    l ? tell(l, { t: 'gone' }) : dial(uid, { t: 'knock' });
    for (const x of [...lines]) if (x.uid === uid) setTimeout(() => drop(x), 600);
    remember(), hooks.onChange();
  }
  /** 접속해 있는 친구에게 말을 보낸다. 닿지 않으면 false */
  function say(uid, m) {
    const l = lineOf(uid);
    if (!l?.c.open) return false;
    l.c.send(m);
    return true;
  }
  /** 친구 추가가 안 된 까닭을 사람이 읽을 문장으로 */
  function errorText(e) {
    switch (e?.type) {
      case 'form': return '친구의 코드를 숫자까지 넣어 주세요. 예: 이름#12345';
      case 'self': return '내 코드입니다. 친구의 코드를 넣어 주세요.';
      case 'already': return `${e.card.name} 님과는 이미 친구입니다.`;
      case 'sent': return `${e.card.name} 님에게 이미 요청을 보냈습니다.`;
      case 'full': return `친구와 요청을 합쳐 ${MAX}명까지 둘 수 있습니다.`;
      default: return Cloud.errorText(e);
    }
  }
  return { init, start, refresh, look, get, list, add, accept, cut, say, errorText, trouble: () => trouble, ready: () => loaded };
})();
