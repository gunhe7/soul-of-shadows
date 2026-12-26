// 계정, 고유 코드, 친구 목록. SHADOWS 와 같은 서버와 같은 계정을 쓴다 (four-shadows/src/cloud.js 에서 필요한 것만 옮겼다).
// 그래서 같은 브라우저에서는 두 게임의 고유 코드와 친구가 같다. 이 게임은 이름, 고유 코드, 친구 관계만 읽고 쓰며 SHADOWS 의 점수와 전적은 건드리지 않는다.
// 이 게임의 경쟁전 점수는 같은 코드에서 계산한 두 번째 계정에 따로 적는다 (ladder.js).
//
// 계정: 가입 화면이 없다. 무작위 코드 하나를 만들고, 그 코드에서 계산한 값으로 계정을 연다. 서버에는 이메일 같은 개인정보를 보내지 않는다.
// 고유 코드: 계정마다 하나뿐인 숫자. 친구에게 알려 주는 코드다.
'use strict';
const Cloud = (() => {
  // 여기의 key 는 비밀번호가 아니라 '어느 프로젝트인지' 알리는 공개 값이다. 지키는 일은 서버의 규칙(firestore.rules)이 한다
  let cfg = { project: 'shadows-hex-sxt6o', key: 'AIzaSyDetDWBgHMrKjWzdewnSeI8eQ61yi0I64E' };
  if (location.protocol !== 'https:') {
    // 파일로 열었거나 개발 중일 때는 서버 없이 돈다. 시험용 서버의 설정을 넣어 두면 그 서버를 쓴다
    try { cfg = JSON.parse(localStorage.getItem('soul-of-shadows-cloud-dev')); } catch { cfg = null; }
  }
  try { localStorage.getItem('shadows-account'); } catch { cfg = null; } // 저장이 막힌 창에서는 켤 때마다 새 계정이 생기므로 쓰지 않는다
  const HOSTS = { auth: 'https://identitytoolkit.googleapis.com/v1', token: 'https://securetoken.googleapis.com/v1', db: 'https://firestore.googleapis.com/v1', ...cfg?.hosts };
  const on = () => !!cfg;

  const KEY = 'shadows-account'; // { uid, code, refresh, tag }. SHADOWS 와 함께 쓴다
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', CODE_LEN = 16, NAME_MAX = 10;
  const fail = (type, message = type) => Object.assign(new Error(message), { type });
  const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % ALPHABET.length]).join('');

  let server = null; // 서버에 있는 내 문서
  let hooks = { name: () => '영혼', adopt() {} };

  // ------------------------------------------------ 통신
  async function call(url, body, headers = {}) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
    let res;
    try {
      res = await fetch(url, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body), signal: stop.signal });
    } catch { throw fail('offline'); } finally { clearTimeout(timer); }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    const text = data.error?.message || String(res.status), s = res.status;
    throw fail(s === 403 ? 'denied' : s === 404 ? 'missing' : s === 409 || s === 412 ? 'conflict' : s === 429 || s >= 500 ? 'offline' : 'bad', text);
  }
  const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  // ------------------------------------------------ 문서 읽고 쓰기
  // 시각은 서버가 준 글자 그대로 { ts } 로 들고 있다가 그대로 돌려준다 (아주 작은 단위까지 같아야 한다)
  const enc = (v) => (Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'string' ? { stringValue: v } : { timestampValue: v.ts });
  const dec = (v) => ('arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'integerValue' in v ? Number(v.integerValue) : 'timestampValue' in v ? { ts: v.timestampValue } : 'nullValue' in v ? null : (v.stringValue ?? v.booleanValue ?? null));
  const root = () => `projects/${cfg.project}/databases/(default)/documents`;
  const plain = (d) => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, dec(v)]));
  /** now = 서버 시각을 적을 칸, isNew = 없을 때만 만든다 */
  const put = (path, data, { now = [], isNew = false } = {}) => ({
    update: { name: `${root()}/${path}`, fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) },
    ...(isNew ? {} : { updateMask: { fieldPaths: Object.keys(data) } }),
    ...(now.length ? { updateTransforms: now.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })) } : {}),
    currentDocument: { exists: !isNew },
  });

  /**
   * 계정 하나의 문. KEY = 이 브라우저에 적어 두는 자리, salt = 코드에서 계정 이름과 암호를 만들 때 섞는 말, codeOf = 다시 로그인할 때 쓸 코드.
   * 코드 -> 이름과 암호는 되돌릴 수 없는 값이라 서버는 코드를 알 수 없다
   */
  function door(KEY, salt, codeOf = (a) => a.code) {
    let me = null; // { uid, refresh, token, until, ...함께 적어 둘 것 }
    const account = () => { if (!me) try { me = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* 저장 공간을 못 쓰는 창 */ } return me; };
    const keep = () => { const { token, until, ...rest } = me; try { localStorage.setItem(KEY, JSON.stringify(rest)); } catch { /* 이번 접속 동안만 기억한다 */ } };
    function signed(d, more) {
      const uid = d.localId || d.user_id, was = account();
      me = { ...(was?.uid === uid ? was : {}), ...more, uid, refresh: d.refreshToken || d.refresh_token, token: d.idToken || d.id_token, until: Date.now() + (Number(d.expiresIn || d.expires_in) - 120) * 1000 };
      keep();
      return me;
    }
    const enter = async (way, code, more) => signed(await call(`${HOSTS.auth}/accounts:${way}?key=${cfg.key}`, { email: `${(await hex(`${salt}-id:${code}`)).slice(0, 24)}@players.shadows.invalid`, password: (await hex(`${salt}-key:${code}`)).slice(0, 48), returnSecureToken: true }), more);
    async function token() {
      const a = account();
      if (!a) throw fail('nobody');
      if (a.token && Date.now() < a.until) return a.token;
      try {
        return signed(await call(`${HOSTS.token}/token?key=${cfg.key}`, { grant_type: 'refresh_token', refresh_token: a.refresh })).token;
      } catch (e) {
        if (e.type !== 'bad') throw e;
        return (await enter('signInWithPassword', codeOf(a))).token; // 오래된 로그인은 코드로 다시 연다
      }
    }
    const auth = async () => ({ Authorization: `Bearer ${await token()}` });
    return {
      account, keep, enter, forget: () => { me = null; try { localStorage.removeItem(KEY); } catch { /* 없던 일 */ } },
      read: async (path) => plain(await call(`${HOSTS.db}/${root()}/${path}`, null, await auth())),
      /** 여러 문서를 한 번에 (전부 되거나 전부 안 되거나) */
      commit: async (...writes) => call(`${HOSTS.db}/${root()}:commit`, { writes }, await auth()),
      query: async (q) => call(`${HOSTS.db}/${root()}:runQuery`, { structuredQuery: q }, await auth()),
    };
  }
  const mine = door(KEY, 'shadows'), { account, keep, read, commit } = mine;

  // ------------------------------------------------ 내 계정
  /** 한글, 영문, 숫자, 빈칸, 밑줄만 열 글자까지 */
  const cleanName = (s) => String(s ?? '').replace(/[^0-9A-Za-z_\uAC00-\uD7A3\u3131-\u318E ]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  /** 처음 만드는 계정. SHADOWS 의 새 계정과 똑같은 모양이라야 서버가 받아 준다 */
  const fresh = (name) => ({ name, points: null, hidden: 1250, placed: 0, wins: 0, losses: 0, streak: 0, guard: false, peak: null, voids: 0, open: null, last: null });
  const NAMED = 'named'; // 서버와 마지막으로 맞춘 이름. 지금 이름과 다르면 인터넷 없이 바꾼 것이다
  async function rename(name) {
    if (!cfg || !server || name === server.name) return;
    await commit(put(`players/${account().uid}`, { name }));
    (server.name = name), Store.set(NAMED, name);
  }
  /** 아직 고유 코드가 없으면 하나 차지한다. 다섯 자리에서 고르고, 자꾸 겹치면 자리를 늘린다 */
  async function claimTag() {
    for (let i = 0; i < 8 && !server.tag; i++) {
      const lo = 10 ** (i < 5 ? 4 : 6), tag = String(lo + (crypto.getRandomValues(new Uint32Array(1))[0] % (lo * 9)));
      try {
        await read(`tags/${tag}`); // 이미 누가 쓰고 있다
      } catch (e) {
        if (e.type !== 'missing') throw e;
        try {
          await commit(put(`tags/${tag}`, { uid: account().uid }, { isNew: true }), put(`players/${account().uid}`, { tag }));
          server.tag = tag;
        } catch (x) {
          if (x.type !== 'conflict' && x.type !== 'denied') throw x;
          server.tag = (await read(`players/${account().uid}`)).tag; // 그사이 누가 차지했거나, 다른 창에서 이미 정했다
        }
      }
    }
    if (!server.tag) throw fail('denied');
  }
  /** 계정을 (없으면 만들어) 연다. 이미 있는 계정이면 서버의 이름을 따른다 */
  async function ensure() {
    if (server) return;
    const isNew = !account(), now = hooks.name(), was = Store.get(NAMED, '');
    if (isNew) { const code = random(CODE_LEN); await mine.enter('signUp', code, { code }); }
    const me = account();
    let doc;
    try {
      if (isNew) throw fail('missing');
      doc = await read(`players/${me.uid}`);
    } catch (e) {
      if (e.type !== 'missing') throw e;
      doc = fresh(now);
      await commit(put(`players/${me.uid}`, doc, { now: ['made'], isNew: true }));
    }
    server = doc;
    if (was && now !== was && now !== doc.name) await rename(now).catch(() => {});
    Store.set(NAMED, server.name), hooks.adopt(server.name);
    if (!server.tag) await claimTag().catch(() => {}); // 코드가 없어도 게임은 할 수 있다. 다음에 다시 받는다
    if (server.tag !== me.tag) (me.tag = server.tag), keep();
  }
  let opening = null;
  const ready = () => (opening ||= ensure().finally(() => (opening = null)));

  // ------------------------------------------------ 고유 코드와 친구
  const myTag = () => (cfg && account()?.tag) || '';
  async function ensureTag() {
    await ready();
    const me = account();
    if (!server.tag) await claimTag();
    if (server.tag !== me.tag) (me.tag = server.tag), keep();
    return me.tag;
  }
  /** '이름#12345', '#12345', '12345' 에서 숫자만 */
  const cleanTag = (s) => /(?:^|#)\s*([1-9]\d{4,6})\s*$/.exec(String(s ?? '').trim())?.[1] || '';
  async function playerCard(uid) {
    const d = await read(`players/${uid}`);
    return { uid, name: cleanName(d.name) || '이름 없음', tag: cleanTag(d.tag) };
  }
  async function findByTag(tag) {
    await ready();
    try { return await playerCard((await read(`tags/${tag}`)).uid); } catch (e) { throw e.type === 'missing' ? fail('tag') : e; }
  }
  /** 나와 이어진 사람 모두: { id, uid: 상대, mine: 내가 보낸 요청인지, ok: 친구인지, key } */
  async function links() {
    await ready();
    const me = account(), rows = await mine.query({ from: [{ collectionId: 'links' }], where: { fieldFilter: { field: { fieldPath: 'who' }, op: 'ARRAY_CONTAINS', value: enc(me.uid) } }, limit: 200 });
    return rows.filter((r) => r.document).map((r) => {
      const d = plain(r.document);
      return { id: r.document.name.split('/').pop(), uid: d.who.find((u) => u !== me.uid), mine: d.from === me.uid, ok: d.ok, key: d.key };
    });
  }
  async function askLink(uid) {
    await ready();
    const me = account(), who = [me.uid, uid].sort();
    await commit(put(`links/${who.join('_')}`, { who, from: me.uid, ok: false, key: random(32) }, { now: ['at'], isNew: true }));
  }
  const acceptLink = (id) => commit(put(`links/${id}`, { ok: true }));
  /** 거절, 요청 취소, 친구 끊기 */
  const cutLink = (id) => commit({ delete: `${root()}/links/${id}` });
  /** 두 사람만 아는 값으로 내가 진짜임을 보인다 (값 자체는 보내지 않는다) */
  const proof = (key, nonce, uid) => hex(`shadows-link:${key}:${nonce}:${uid}`);

  // ------------------------------------------------ 복구 코드
  /** 네 글자씩 끊어 읽기 쉽게 */
  const showCode = () => (account()?.code || '').replace(/(.{4})(?=.)/g, '$1-');
  /** 다른 컴퓨터의 복구 코드로 바꾼다. 이 브라우저의 계정은 그 계정으로 바뀐다. 부른 쪽이 이어서 게임을 새로 연다 */
  async function restore(raw) {
    const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== CODE_LEN) throw fail('code');
    if (account()?.code === code) return;
    try { await mine.enter('signInWithPassword', code, { code }); } catch (e) { throw e.type === 'bad' ? fail('code') : e; }
    (server = null), Store.set(NAMED, '');
    await ready();
  }

  /** 오류를 사람이 읽을 문장으로 */
  const errorText = (e) => ({ offline: '친구 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.', tag: '그 코드를 쓰는 사람이 없습니다. 숫자를 다시 확인하세요.', code: '맞는 기록이 없습니다. 코드를 다시 확인하세요.' }[e?.type] || '친구 서버가 요청을 받아들이지 않았습니다. 잠시 뒤 다시 시도하세요.');
  return {
    on, init: (h) => (hooks = h), ready, account, rename, cleanName, myTag, ensureTag, cleanTag, playerCard, findByTag, links, askLink, acceptLink, cutLink, proof, showCode, restore, errorText,
    door, put, fresh, fail, random, get pace() { return { silence: cfg?.silence, pace: cfg?.pace }; }, // 경쟁전(ladder.js)이 쓴다
  };
})();
