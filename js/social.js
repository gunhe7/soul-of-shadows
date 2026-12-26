// 친구 화면: 홈 오른쪽 칸의 친구 목록, 친구 추가 창, 위에서 내려오는 대전 신청. SHADOWS 원본(four-shadows/src/social.js)과 같은 모양이다.
// 자료와 연결은 friends.js 가, 대전을 여는 일은 main.js 가 맡는다. 서버를 쓰지 않는 곳(파일로 연 게임)에서는 최근 전적만 남는다.
'use strict';
const Social = (() => {
  const L = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  const ic = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    ai: ic(`<path d="M12 3l7 4v8l-7 6-7-6V7z" ${L}/><path d="M8.500 11.500l2.500 1M15.500 11.500l-2.500 1" ${L}/>`),
    match: ic(`<path d="M5 4l10 11M19 4L9 15M4 15l5 5M20 15l-5 5M6.500 17.500L4 20M17.500 17.500L20 20" ${L}/>`),
    online: ic(`<circle cx="8.500" cy="9" r="3" ${L}/><circle cx="16.500" cy="10" r="2.400" ${L}/><path d="M3.500 19c0-3 2-5 5-5s5 2 5 5M15 14.500c3 0 5 1.700 5 4.500" ${L}/>`),
    add: ic(`<circle cx="9.500" cy="8.500" r="3.500" ${L}/><path d="M3.500 19.500c0-3.300 2.500-5.500 6-5.500 1.600 0 3 .4 4 1.200M17.500 13.500v7M14 17h7" ${L}/>`),
    copy: ic(`<path d="M9 8.500h10.500V20H9z" ${L}/><path d="M15 8.500V4H4.500v11.500H9" ${L}/>`),
    check: ic('<path d="M5 12.500l4.700 4.700L19 7.500" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/>'),
    ranked: ic(`<path d="M4 8l4 3 4-6 4 6 4-3-2 9H6z" ${L}/><path d="M7 20h10" ${L}/>`),
    shield: ic(`<path d="M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z" ${L}/>`),
    flame: ic(`<path d="M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3.300 2-4.500.3 1.500 1 2 1.700 2C11.500 8.500 11 6 12 3z" ${L}/>`),
    bars: ic(`<path d="M5 20v-5M10 20v-8M15 20V8.500M20 20V4" ${L}/>`),
    exit: ic(`<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" ${L}/>`),
    close: ic('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>'),
  };
  const DOING = { home: '접속 중', queue: '매칭 중', practice: '연습 중', match: '대전 중', '': '오프라인' };
  const INVITE_MS = 30000; // 대전 신청에 답할 시간
  let ctl = null, box = null, sheet = null, opened = '', drawn = '', sent = '', tab = 'friends', sending = false;
  const F = Friends, me = () => `${ctl.name()}#${Cloud.myTag()}`;
  const full = (f) => `${esc(f.name)}${f.tag ? `<i>#${f.tag}</i>` : ''}`;
  const rank = (f) => Rank.rankOf(f.points), emblem = (f) => Ranked.emblem(rank(f));
  const face = (f, row = 0) => `<i class="face${f.k < 0 ? ' unk' : ''}" style="--k:${Math.max(0, f.k)};--row:${row}"></i>`;

  // ------------------------------------------------ 오른쪽 칸의 목록
  function row(f) {
    const open = opened === f.uid, go = f.state && f.state !== 'match';
    return `<li class="fr ${f.state || 'off'}${open ? ' open' : ''}">
      <button class="fr-row" data-fr="open" data-uid="${f.uid}" aria-expanded="${open}"><span class="fr-em">${emblem(f)}<i class="dot"></i></span><span class="fr-who"><b>${esc(f.name)}</b><small>${DOING[f.state]}</small></span></button>
      ${go && !open ? `<button class="fr-ic go" data-fr="invite" data-uid="${f.uid}" title="대전 신청" aria-label="대전 신청">${ICON.match}</button>` : ''}
      ${open ? `<div class="fr-more"><p>${rank(f).label}${f.tag ? `<i>#${f.tag}</i>` : ''}</p><span>${go ? `<button class="fr-btn hot" data-fr="invite" data-uid="${f.uid}">대전 신청</button>` : ''}<button class="fr-btn" data-fr="cut" data-uid="${f.uid}">친구 끊기</button></span></div>` : ''}
    </li>`;
  }
  const askRow = (f) => `<li class="fr ask"><span class="fr-row"><span class="fr-em">${face(f)}</span><span class="fr-who"><b>${full(f)}</b><small>친구가 되고 싶어 합니다</small></span></span>
      <div class="fr-more"><span><button class="fr-btn hot" data-fr="accept" data-uid="${f.uid}">${ICON.check}수락</button><button class="fr-btn" data-fr="refuse" data-uid="${f.uid}">${ICON.close}거절</button></span></div></li>`;
  const group = (name, list, make) => (list.length ? `<li class="fr-h">${name}<em>${list.length}</em></li>${list.map(make).join('')}` : '');

  function render() {
    if (!ctl || !Cloud.on()) return;
    const all = F.list(), asks = all.filter((x) => !x.ok && !x.mine), pals = all.filter((x) => x.ok), on = pals.filter((x) => x.state), why = F.trouble();
    const html = asks.length || pals.length
      ? group('받은 요청', asks, askRow) + group('접속 중', on, row) + group('오프라인', pals.filter((x) => !x.state), row)
      : `<li class="fr-none">${why ? `${Cloud.errorText(why)}<button class="fr-btn" data-fr="retry">다시 시도</button>` : F.ready() ? '아직 친구가 없습니다.<br>친구의 고유 코드로<br>요청을 보내 보세요.' : '친구 목록을 불러오는 중'}</li>`;
    if (html !== drawn) box.innerHTML = drawn = html;
    setHtml($('.sd-tab[data-fr=tab-friends]'), `친구${pals.length ? `<em>${on.length}/${pals.length}</em>` : ''}${asks.length ? `<i class="sd-new">${asks.length}</i>` : ''}`);
    // 내 코드
    const tag = Cloud.myTag();
    ($('.lb-code').hidden = !tag), setText($('#lbTag'), tag ? `#${tag}` : '');
    if (!sheet?.isConnected) return;
    setHtml($('.fs-tag', sheet), tag ? `${esc(ctl.name())}<i>#${tag}</i>` : '<small>코드를 받아 오는 중</small>');
    const wait = all.filter((x) => !x.ok && x.mine), out = wait.length ? `<h4>답을 기다리는 요청</h4><ul>${wait.map((x) => `<li>${face(x)}<b>${full(x)}</b><button class="fr-btn" data-fr="cancel" data-uid="${x.uid}">취소</button></li>`).join('')}</ul>` : '';
    if (out !== sent) $('.fs-sent', sheet).innerHTML = sent = out;
  }
  function show(t) {
    tab = t;
    document.querySelectorAll('.sd-tab').forEach((b) => { const on = b.dataset.fr === `tab-${t}`; b.classList.toggle('on', on), b.setAttribute('aria-selected', on); });
    box.classList.toggle('hidden', t !== 'friends'), $('#log').classList.toggle('hidden', t !== 'log');
    Store.set('side', t);
  }

  // ------------------------------------------------ 친구 추가 창
  function say(text = '', kind = '') { const p = $('.fs-status', sheet); (p.textContent = text), (p.className = `fs-status ${kind}`); }
  function open() {
    sheet = el('div', 'fs', `<section class="fs-mine"><small>내 고유 코드</small><output class="fs-tag"></output><button class="btn stone small" data-fr="copy">복사</button><p>이 코드를 친구에게 알려 주세요. 숫자는 나에게만 하나씩 주어지고, 이름을 바꿔도 그대로입니다.</p></section>
      <section class="fs-add"><label for="fsInput">친구의 코드</label><div class="fs-line"><input id="fsInput" maxlength="24" autocomplete="off" spellcheck="false" placeholder="이름#12345"><button class="btn violet small" data-fr="send">요청 보내기</button></div><p class="fs-status" role="status"></p></section><section class="fs-sent"></section>`);
    sent = '';
    Modal.open('친구 추가', sheet, { slim: true });
    $('#fsInput').onkeydown = (e) => e.key === 'Enter' && !e.isComposing && send();
    render(), F.look(), $('#fsInput').focus();
  }
  async function send() {
    if (sending) return;
    sending = true;
    const b = $('[data-fr=send]', sheet), input = $('#fsInput');
    b.disabled = true;
    say('찾는 중입니다');
    try {
      const { card, friend } = await F.add(input.value);
      say(friend ? `${card.name} 님도 요청을 보내 둔 상태라 바로 친구가 되었습니다.` : `${card.name} 님에게 친구 요청을 보냈습니다.`, 'good');
      input.value = '';
    } catch (e) { say(F.errorText(e), 'bad'), Sound.no(); }
    (b.disabled = sending = false), render();
  }

  // ------------------------------------------------ 받은 대전 신청
  const timers = new Map();
  function invited(f) {
    uninvited(f.uid);
    const n = el('div', 'sm', `<span class="sm-face">${face(f, 1)}</span><div class="sm-text"><b>${esc(f.name)}</b><small>대전을 신청했습니다</small></div>${emblem(f)}
      <span class="sm-btns"><button class="btn violet small" data-fr="yes" data-uid="${f.uid}">수락</button><button class="btn stone small" data-fr="no" data-uid="${f.uid}">거절</button></span><span class="sm-bar"><i style="animation-duration:${INVITE_MS}ms"></i></span>`);
    (n.dataset.uid = f.uid), n.setAttribute('role', 'alertdialog'), $('#summons').append(n);
    timers.set(f.uid, setTimeout(() => uninvited(f.uid), INVITE_MS));
    Sound.summon();
  }
  /** 신청이 끝났다 (답했거나, 거두었거나, 시간이 지났다) */
  function uninvited(uid) {
    clearTimeout(timers.get(uid)), timers.delete(uid);
    for (const n of [...$('#summons').children]) if (n.dataset.uid === uid) n.remove();
  }

  // ------------------------------------------------ 단추
  /** 서버에 적는 일: 안 되면 까닭을 알린다 */
  const save = (job, done) => job.then(() => done && ctl.toast(done, 'good'), (e) => ctl.toast(e.type === 'denied' || e.type === 'missing' ? '이미 거둔 요청입니다' : Cloud.errorText(e), 'warn'));
  function press(b) {
    const { fr, uid } = b.dataset, who = uid && F.get(uid);
    Sound.unlock();
    if (uid && !who && fr !== 'yes' && fr !== 'no') return;
    Sound.click();
    switch (fr) {
      case 'copy':
        if (!Cloud.myTag()) return;
        return void (navigator.clipboard?.writeText(me()) || Promise.reject()).then(() => ctl.toast(`내 코드를 복사했습니다: ${me()}`, 'good'), () => ctl.toast(`복사하지 못했습니다. 내 코드는 ${me()} 입니다`, 'warn'));
      case 'tab-friends': case 'tab-log': return show(fr.slice(4)), F.look();
      case 'add': return open();
      case 'send': return void send();
      case 'retry': return void F.refresh().catch(() => F.start());
      case 'open': return (opened = opened === uid ? '' : uid), render();
      case 'invite': return ctl.invite(uid);
      case 'accept': return (b.disabled = true), void save(F.accept(uid), `${who.name} 님과 친구가 되었습니다`);
      case 'refuse': case 'cancel': return (b.disabled = true), void save(F.cut(uid));
      case 'cut': return cut(uid, who);
      case 'yes': case 'no': return uninvited(uid), ctl.answer(uid, fr === 'yes');
    }
  }
  function cut(uid, who) {
    const b = el('div', '', `<p><b>${esc(who.name)}</b> 님과 서로의 친구 목록에서 사라집니다.</p>`), r = el('div', 'row');
    r.append(Object.assign(el('button', 'btn red', '친구 끊기'), { onclick: () => (Modal.close(), save(F.cut(uid))) }), Object.assign(el('button', 'btn stone', '그대로 두기'), { onclick: () => Modal.close() }));
    b.append(r), Modal.open('친구를 끊을까요?', b, { slim: true });
  }
  /** c = { name(), toast(글, 'good' | 'warn'), invite(uid), answer(uid, 수락) } */
  function init(c) {
    (ctl = c), (box = $('#lbFriends'));
    if (!Cloud.on()) return void ($('#sdtabs').remove(), box.remove());
    $('#logh').remove(), show(Store.get('side', '') === 'log' ? 'log' : 'friends');
    document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-fr]'); if (b && !b.disabled) press(b); });
    render();
  }
  return {
    ICON, init, render, open, invited, uninvited,
    asked: (list) => (Sound.ask(), ctl.toast(list.length > 1 ? `친구 요청이 ${list.length}개 와 있습니다` : `${list[0].name} 님이 친구 요청을 보냈습니다`, 'good')),
    accepted: (f) => ctl.toast(`${f.name} 님과 친구가 되었습니다`, 'good'),
  };
})();
