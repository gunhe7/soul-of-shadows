// 화면 표시: 아래의 조작판, 양쪽 유닛 목록, 작은 지도, 본진 상점, 점수판, 준비 화면, 창
'use strict';
const $ = (q, el = document) => el.querySelector(q);
const el = (tag, cls = '', html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** 구슬 그림. 2단계부터 아래에 별이 붙는다 */
const orbHtml = (t, l = 1) => (t ? `<i class="orb t${ORBS[t].tier}" data-l="${l > 1 ? '★'.repeat(l) : ''}" style="--c:${orbIndex(t) % ORB_COLS};--r:${Math.floor(orbIndex(t) / ORB_COLS)}" title="${esc(`${ORBS[t].name} ${l}단계: ${orbText(t, l)}`)}"></i>` : '<i class="orb none"></i>');
const standing = (t) => (ORBS[t].stance >= 0.5 ? '앞에서 버팁니다' : ORBS[t].stance >= 0.25 ? '조금 앞으로 나섭니다' : ORBS[t].stance <= -0.5 ? '멀리 물러나 싸웁니다' : ORBS[t].stance <= -0.15 ? '조금 물러나 싸웁니다' : '');
/** 받침이 있으면 앞의 조사, 없으면 뒤의 조사 */
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 44032; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
/** 바뀌었을 때만 고친다 */
const setText = (n, t) => n._t !== t && (n.textContent = n._t = t);
const setHtml = (n, t) => n._h !== t && ((n._h = t), (n.innerHTML = t));
const setCls = (n, t) => n._c !== t && (n.className = n._c = t);
const setVar = (n, k, v) => { const c = (n._v ||= {}); if (c[k] !== v) (c[k] = v), n.style.setProperty(k, v); };
/** 3D 로 구운 그림 묶음(assets/ui/icons.webp)에서 i 번째 그림 */
const ICON = { rally: 10, recall: 11, coin: 12, soul: 13, wheel: 14, rift: 15, boon: 16, flash: 20, heal: 21 }, ICON_COLS = 5; // boon 부터 네 칸이 균열의 강화
const iconAt = (i) => `--ic:${i % ICON_COLS};--ir:${Math.floor(i / ICON_COLS)}`;
const skillIcon = (k, s) => k * 2 + s;

const Store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('soul-of-shadows-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('soul-of-shadows-' + k, JSON.stringify(v)); } catch { /* 저장이 막힌 창 */ } },
};

// ---------------------------------------------------------------- 창
const Modal = {
  open(title, body, { slim = false, mid = false, wide = false, onClose = null } = {}) {
    const m = $('#modal'), was = this.shown && this.onClose;
    (this.onClose = null), was && was();
    $('h2', m).textContent = title;
    $('.box', m).classList.toggle('slim', slim), $('.box', m).classList.toggle('mid', mid), $('.box', m).classList.toggle('wide', wide);
    $('.body', m).replaceChildren(...[body].flat());
    (m.hidden = false), (this.onClose = onClose);
  },
  close() {
    if ($('#modal').hidden) return;
    $('#modal').hidden = true;
    const f = this.onClose;
    (this.onClose = null), f?.();
  },
  get shown() { return !$('#modal').hidden; },
};
/** 스킬 설명 창에 들어가는 글 */
function skillTip(k, s, l, lv) {
  const id = KINDS[k].id, key = SKILL_KEYS[s], Q = SKILLS[id][key], pow = KINDS[k].dmg * (1 + 0.05 * (lv - 1)), top = Q.cd.length, now = Math.max(1, l);
  return `<h4>${Q.name}${Keys.cap(key)}</h4><small>${SKILL_KIND[s]}${l ? ` ${l}단계` : ''} · 재사용 ${Q.cd[now - 1]}초${Q.range ? ` · 사거리 ${Q.range}` : ''}</small><p>${Q.say(skillVal(id, key, now, pow))}</p>${l && l < top ? `<p class="up">다음 단계: ${Q.say(skillVal(id, key, l + 1, pow))} (재사용 ${Q.cd[l]}초)</p>` : ''}${l ? '' : `<p class="up">${ULT_AT[0]}레벨에 열립니다</p>`}`;
}

/** 유닛의 역할을 보이는 표식: 방패, 엇갈린 칼, 펼친 책, 조준점, 단검. 24 x 24 */
const ROLES = [
  '<path stroke="none" fill-rule="evenodd" d="M12 4.6c2.2 1.5 4.3 2.1 6.6 2.2.3 5.8-1.9 10-6.6 12.6-4.7-2.6-6.9-6.8-6.6-12.6 2.3-.1 4.4-.7 6.6-2.2zM12 6.7c-1.6.9-3.2 1.4-4.9 1.6.1 4.2 1.6 7.2 4.9 9.3z"/>',
  '<path stroke="none" d="M5.3 5l8.6 8.9-1.2 1.2L4.9 7zM18.7 5l.4 2-7.8 8.1-1.2-1.2z"/><path fill="none" stroke-width="1.3" stroke-linecap="round" d="M12.3 16.9l3.7-3.7M14.7 15.7l3.3 3.2M11.7 16.9L8 13.2M9.3 15.7L6 18.9"/>',
  '<path stroke="none" d="M4.6 6.9c2.7-.8 5-.5 7 .9v9.5c-2-1.3-4.3-1.6-7-.9zM19.4 6.9c-2.7-.8-5-.5-7 .9v9.5c2-1.3 4.3-1.6 7-.9z"/><path fill="none" stroke-width=".9" d="M4 8.3v10c3.2-.8 5.7-.6 8 .6 2.3-1.2 4.8-1.4 8-.6v-10"/>',
  '<g fill="none" stroke-width="1.4"><circle cx="12" cy="12" r="5.2"/><path stroke-linecap="round" d="M12 4.3v4M12 15.7v4M4.3 12h4M15.7 12h4"/></g><circle stroke="none" cx="12" cy="12" r="1.2"/>',
  '<path stroke="none" d="M19 5c-1 3.6-3.7 6.7-7.2 9.4l-2.2-2.2C12.3 8.7 15.4 6 19 5z"/><path fill="none" stroke-width="1.4" stroke-linecap="round" d="M8 11.7l4.3 4.3M9.7 14.3l-3.6 3.6"/>',
].map((d) => `<svg viewBox="0 0 24 24">${d}</svg>`);
/** 점수판에 놓는 타워의 차례: 본진, 쌍둥이 둘, 길 셋 */
const FORTS = [0, 1].map((p) => TOWERS.map((t, i) => i).filter((i) => TOWERS[i].p === p).sort((a, b) => TOWERS[b].core - TOWERS[a].core || !!TOWERS[b].twin - !!TOWERS[a].twin || a - b));
// ---------------------------------------------------------------- 대전 화면
const HUD = (() => {
  let drag = null, me = 0, forts = [[], []], allies = [], foes = [], skills = [], spells = [], marks = [], toastT = 0, hintT = 0, newsT = 0, send = () => {}, feed = [], beat = 0, tip = null, V = null, pick = -1, worn = null, left = null; // pick = 고른 보유 구슬, worn = 고른 장착 구슬 { i: 유닛, n: 자리 }. left = 방금 보낸 구슬이 떠난 자리와 칸

  // ------------------------------------------------ 짓기
  function build() {
        const C = $('#console'), at = (x, y, w, h) => `left:calc(${x}*var(--u));top:calc(${y}*var(--u));width:calc(${w}*var(--u));height:calc(${h}*var(--u))`;
    // 조작판. 자리는 tools/ui/parts.js 의 그림과 짝을 이룬다
    C.innerHTML = `<i class="bust" id="c-bust" style="${at(17, 15, 62, 62)}"></i>
<b id="c-dead" style="${at(17, 15, 62, 62)}"></b>
<div class="gauge hp" id="c-hp" style="${at(104.5, 66.8, 297, 9.2)}"><i></i><u></u></div><div class="gauge xp" id="c-xp" style="${at(104.5, 76.9, 297, 2.4)}"><i></i></div>
<i class="art" id="c-art"></i>
<b id="c-hpt" style="${at(104.5, 66.1, 297, 9.2)}"></b><b id="c-lv" style="${at(66, 62, 24, 24)}"></b>
<div id="c-orbs"></div>
<button id="c-shop" style="${at(422, 52, 118, 31)}"><i class="icon" style="${iconAt(ICON.coin)}"></i><b></b><span>상점</span>${Keys.cap('shop')}</button>`;
    skills = SKILL_KEYS.map((k, s) => {
      const b = el('button', 'skill', `<i class="icon"></i><i class="sweep"></i><b class="cd"></b>${Keys.cap(k)}<span class="pips"></span>`);
      b.style.cssText = s ? at(162, 10, 52, 52) : at(104, 12, 48, 48);
      b.onclick = () => App.cast(k), hover(b, () => { const q = mineNow(); return q ? skillTip(q.slot, s, q.sk[s], q.lv) : ''; });
      C.append(b);
      return { b, s };
    });
    spells = SPELLS.map((S, i) => {
      const b = el('button', 'skill small', `<i class="icon" style="${iconAt(ICON[S.id])}"></i><i class="sweep"></i><b class="cd"></b>${Keys.cap(S.id)}`);
      b.style.cssText = at(224 + i * 47, 15, 42, 42);
      b.onclick = () => App.spell(i), hover(b, () => `<h4>${S.name}${Keys.cap(S.id)}</h4><small>영혼의 주문 · 재사용 ${S.cd >= 180 ? `${S.cd / 60}분` : `${S.cd}초`}</small><p>${S.text}</p>`);
      C.append(b);
      return b;
    });
    const rec = el('button', 'skill round', `<i class="icon" style="${iconAt(ICON.recall)}"></i><i class="sweep"></i>${Keys.cap('recall')}`);
    (rec.id = 'c-recall'), (rec.style.cssText = at(367, 18, 36, 36)), (rec.onclick = () => send({ t: 'recall' }));
    hover(rec, () => `<h4>귀환${Keys.cap('recall')}</h4><small>${RULE.RECALL}초</small><p>움직이지 않고 기다리면 집으로 돌아갑니다. 맞거나 움직이면 끊깁니다.</p>`);
    C.append(rec);
    $('#c-orbs').append(...[0, 1, 2].map((i) => { const n = el('span'); n.style.cssText = at(424 + i * 42, 12, 32, 32); return n; }));
    $('#c-shop').onclick = () => shop();
    for (const q of ['#b0', '#b1']) $(q).append(...BOONS.map((B, i) => { const n = el('span', 'boon', `<i class="icon ${B.id}" style="${iconAt(ICON.boon + i)}"></i><b></b>`); hover(n, () => `<h4>${B.name}</h4><p>${B.text}</p>`); return n; }));
    // 거점 셋: 바깥 고리는 점령도, 안쪽 색은 주인
    marks = POSTS.map((_, i) => {
      const n = el('span', 'post', `<i></i><svg viewBox="0 0 24 24"><path d="${['M5 15l7-7 7 7', 'M12 6l6 6-6 6-6-6z', 'M5 9l7 7 7-7'][i]}"/></svg>`);
      hover(n, () => { const [own, by, k, busy] = V.po[i]; return `<h4>${LANE_NAMES[i]} 거점</h4><p>${own < 0 ? '아직 주인이 없습니다' : own === me ? '우리 거점입니다. 집의 포탈로 갈 수 있고 둘레가 보입니다' : '상대의 거점입니다'}${busy ? '. 두 편이 다투는 중입니다' : k ? `. ${by === me ? '우리' : '상대'}가 ${k}% 점령했습니다` : ''}</p>`; });
      $('#posts').append(n);
      return n;
    });
    // 점수판의 타워 여섯: 바깥에 본진의 문장, 이름 아래에 쌍둥이와 길의 타워. 오른쪽은 거울처럼 놓인다
    forts = [0, 1].map((n) => Array.from({ length: 6 }, (_, j) => {
      const b = el('span', 'fort', '<i></i>');
      hover(b, () => { const p = n ? 1 - me : me, i = FORTS[p][j], t = TOWERS[i], [hp, max, , open] = V.b[i]; return `<h4>${n ? '상대' : '우리'} ${t.core ? '본진' : t.twin ? '쌍둥이' : LANE_NAMES[t.lane]} 타워</h4><p>${hp > 0 ? `남은 체력 ${Math.ceil((hp / max) * 100)}%${open ? '' : t.core && TOWERS.some((q, k) => q.p === p && q.lane >= 0 && V.b[k][0] <= 0) ? '. 쌍둥이 타워를 모두 부숴야 열립니다' : '. 바깥 타워를 하나 부숴야 열립니다'}` : '무너졌습니다'}</p>`; });
      $('#f' + n).append(b);
      return { b, hp: 0, t: 0 };
    }));
    // 양쪽 유닛 목록
    const row = (k, side) => {
      const b = el('button', 'mate', `<i class="bust"></i><b class="down"></b><span class="who">${KINDS[k].name}</span><span class="hp"><i></i></span><b class="lv"></b><span class="orbs"><i></i><i></i><i></i></span><i class="ult">${ROLES[k]}</i>${Keys.cap(`soul${k + 1}`)}`);
      if (side === '#allies') { // 누르고 있으면 그 유닛의 시점, 숫자를 누르면 영혼이 옮겨 간다. 깃든 유닛이 쓰러졌을 때는 어디를 눌러도 옮겨 간다
        b.onpointerdown = (e) => { if (e.button) return; if (e.target.tagName === 'KBD' || !mineNow()?.alive) App.soul(k); else App.gaze('mouse', { i: k }); };
        hover($('kbd', b), () => `<h4>영혼 옮기기${Keys.cap(`soul${k + 1}`)}</h4><small>재사용 ${RULE.SWAP / 60}분</small><p>${KINDS[k].name}에게 영혼이 옮겨 갑니다. 깃든 유닛이 쓰러졌을 때는 기다리지 않습니다.</p>`);
      }
      $(side).append(b);
      return b;
    };
    (allies = KINDS.map((_, k) => row(k, '#allies'))), (foes = KINDS.map((_, k) => row(k, '#foes')));
    // 상점
    $('#b-draw').onclick = () => send({ t: 'draw' });
    $('#b-merge').onclick = () => merge(pick);
    $('#b-off').onclick = () => worn && takeOff(worn);
    $('#b-sell').onclick = () => (worn ? sellWorn(worn) : sell(pick));
    $('#shop .x').onclick = () => shop(false);
    $('#mapbox').onpointerdown = (e) => { if (!e.button && e.target.id === 'mini') App.gaze('mouse', spot(e)); };
    $('#mapbox kbd').onclick = () => mapSize(), mapSize(0);
    $('#mapbox').onpointermove = (e) => { if (e.buttons & 1) App.gaze('mouse', spot(e), true); };
    $('#bag').append(...Array.from({ length: RULE.BAG }, (_, i) => { const b = el('button', 'slot'); b.onclick = () => ((pick = i), (worn = null), Sound.select()); b.onpointerdown = (e) => grab(e, i); return b; }));
    addEventListener('pointermove', pull), addEventListener('pointerup', drop), addEventListener('pointercancel', () => letGo()), addEventListener('blur', () => letGo());
    $('#fit').append(...KINDS.map((K, i) => {
      const r = el('div', 'fit', `<i class="bust"></i><div><b>${K.name}</b><small></small></div><span>${'<button class="slot"></button>'.repeat(RULE.SLOTS)}</span>`);
      r.querySelectorAll('.slot').forEach((s, n) => ((s.onclick = (e) => (e.stopPropagation(), wornAt({ i, n }) ? choose({ i, n }) : equip(i, n))), (s.onpointerdown = (e) => grab(e, -1, { i, n }))));
      r.onclick = () => equip(i);
      return r;
    }));
  }
  const mineNow = () => V && V.u[me * RULE.TEAM + V.me.sel];
  /** 지도의 크기: 작게, 크게, 아주 크게를 차례로 바꾼다. 고른 크기는 다음에도 그대로다 */
  function mapSize(step = 1) {
    size = ((Store.get('map', 0) | 0) + step) % 3;
    $('#mapbox').className = `m${size}`;
    if (step) Store.set('map', size), Sound.select();
  }
  /** 작은 지도에서 누른 곳이 전장의 어디인지 */
  const spot = (e) => { const r = $('#mini').getBoundingClientRect(), k = Math.min(r.width / MAP_W, r.height / MAP_H); return { x: +clamp((e.clientX - r.left - r.width / 2) / k, -ARENA.hw, ARENA.hw).toFixed(1), z: +clamp((e.clientY - r.top - r.height / 2) / k, -ARENA.hd, ARENA.hd).toFixed(1) }; };
  /** 마우스를 올리면 설명이 뜬다 */
  function hover(n, f) {
    n.addEventListener('pointerenter', () => ((tip = { n, f }), drawTip()));
    n.addEventListener('pointerleave', () => tip?.n === n && ((tip = null), drawTip()));
  }
  function drawTip() {
    const t = $('#tip'), h = tip && !tip.n.hidden ? tip.f() : '';
    t.hidden = !h;
    if (!h) return;
    setHtml(t, h);
    const r = tip.n.getBoundingClientRect(), w = t.offsetWidth;
    (t.style.left = `${clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8)}px`), (t.style.top = `${Math.max(8, r.top - t.offsetHeight - 14)}px`);
  }
  // ------------------------------------------------ 구슬 끌기: 유닛에 놓으면 장착, 같은 구슬에 놓으면 합성, 팔기에 놓으면 팔린다. 장착한 구슬은 보유 구슬에 놓으면 빠진다
  /** 유닛 i 의 n 번째 자리에 낀 구슬 */
  const wornAt = (w) => V?.u[me * RULE.TEAM + w.i].o[w.n];
  const choose = (w) => ((worn = worn && worn.i === w.i && worn.n === w.n ? null : w), Sound.select());
  /** 끌기 시작. i = 보유 구슬의 칸, w = 장착한 구슬의 자리 */
  function grab(e, i, w = null) {
    if (e.button || !V || !(w ? wornAt(w) && w.i !== V.me.sel : V.me.bag[i])) return;
    e.preventDefault(), (drag = { i, w, x: e.clientX, y: e.clientY, n: null, to: null });
    if (!w) (pick = i), (worn = null);
  }
  const held = () => (drag.w ? wornAt(drag.w) : V.me.bag[drag.i]);
  /** 마우스 아래의 놓을 자리 */
  function under(x, y) {
    const t = document.elementFromPoint(x, y), M = V.me, o = held(), w = drag.w, fit = t?.closest('.fit'), ally = t?.closest('#allies .mate'), slot = t?.closest('#bag .slot');
    if (!o || !t) return null;
    const out = t.closest('#b-sell, #b-draw'); // 주머니에 도로 넣으면 팔린다
    if (w) {
      const other = fit && [...fit.parentNode.children].indexOf(fit) !== w.i;
      return t.closest('#bag, #b-off') ? { n: $('#bag'), go: () => takeOff(w) } : out ? { n: out, go: () => sellWorn(w) } : other || ally ? { n: fit || ally, bad: true, go: () => (toast('먼저 보유 구슬로 뺀 다음에 끼우세요', '#ff9b86'), Sound.no()) } : null;
    }
    if (fit || ally) {
      const n = fit || ally, i = [...n.parentNode.children].indexOf(n), s = fit && t.closest('.slot'), k = s ? [...s.parentNode.children].indexOf(s) : undefined;
      return i === M.sel ? { n, bad: true, go: () => (toast('조종 중인 유닛에게는 끼울 수 없습니다', '#ff9b86'), Sound.no()) } : { n: s || n, go: () => equip(i, k) };
    }
    if (slot) {
      const j = [...slot.parentNode.children].indexOf(slot), q = M.bag[j];
      return j !== drag.i && q && q[0] === o[0] && q[1] === o[1] && o[1] < RULE.LEVEL ? { n: slot, go: () => merge(drag.i) } : null;
    }
    return t.closest('#b-merge') ? { n: $('#b-merge'), go: () => merge(drag.i) } : out ? { n: out, go: () => sell(drag.i) } : null;
  }
  function pull(e) {
    if (!drag) return;
    if (!drag.n) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      if (!held()) return letGo();
      (drag.n = el('div', 'carry', orbHtml(...held()))), document.body.append(drag.n), document.body.classList.add('carrying'), Sound.select();
      if (!drag.w) $('#bag').children[drag.i].classList.add('gone');
    }
    (drag.n.style.left = `${e.clientX}px`), (drag.n.style.top = `${e.clientY}px`);
    const to = under(e.clientX, e.clientY);
    if (drag.to?.n !== to?.n) drag.to?.n.classList.remove('over', 'no'), to?.n.classList.add(to.bad ? 'no' : 'over');
    drag.to = to;
  }
  function drop(e) {
    if (!drag) return;
    const to = drag.n ? under(e.clientX, e.clientY) : null;
    to?.go(), letGo();
  }
  function letGo() {
    if (!drag) return;
    drag.to?.n.classList.remove('over', 'no'), drag.n?.remove(), document.body.classList.remove('carrying');
    for (const b of $('#bag').children) b.classList.remove('gone'), (b._c = null);
    drag = null;
  }
  /** 구슬이 떠나는 자리: 끌고 있으면 손끝, 아니면 받침의 홈 (r = -1) 이나 장착판의 홈 */
  function from(i, r = -1) {
    const p = Desk.where(r, i);
    left = { i, bag: V.me.bag.map((o) => o[0]), at: p && drag?.n ? { x: drag.n.getBoundingClientRect().x + drag.n.offsetWidth / 2, y: drag.n.getBoundingClientRect().y + drag.n.offsetHeight / 2, r: p.r * 1.15 } : p };
  }
  const sell = (i) => (V.me.bag[i] && from(i), send({ t: 'sell', b: i }));
  const sellWorn = (w) => (from(w.n, w.i), send({ t: 'sell', i: w.i, n: w.n }));
  const takeOff = (w) => (from(w.n, w.i), send({ t: 'off', i: w.i, n: w.n }));
  function merge(i) {
    const M = V.me.bag, o = M[i], j = o ? M.findIndex((q, k) => k !== i && q[0] === o[0] && q[1] === o[1]) : -1;
    if (j >= 0) from(i), (left.j = j), (left.mate = Desk.where(-1, j));
    send({ t: 'merge', b: i });
  }
  function equip(i, n) {
    if (pick < 0 || !V.me.bag[pick]) return toast('주머니에서 구슬을 먼저 고르세요', '#ff9b86'), Sound.no();
    from(pick), send({ t: 'equip', b: pick, i, ...(n !== undefined && V.u[me * RULE.TEAM + i].o.length > n ? { n } : {}) });
  }

  function start(p, names, sender) {
    (me = p), (send = sender);
    // 긴 이름은 글자를 줄여 한 줄에 다 보인다
    [names[p], names[1 - p]].forEach((s, i) => { const n = $('#n' + i), em = [...String(s)].reduce((w, c) => w + (c > '\u1100' ? 1 : 0.55), 0); (n.textContent = s), n.style.setProperty('--fs', clamp(118 / em, 9.5, 13.5).toFixed(1)); });
    $('#foes').classList.add('red'), (base = null); // 내 편은 언제나 파랑, 상대는 언제나 빨강
    allies.forEach((b, k) => setVar($('.bust', b), '--k', k)), foes.forEach((b, k) => setVar($('.bust', b), '--k', k));
    [...$('#fit').children].forEach((b, k) => setVar($('.bust', b), '--k', k));
    $('#hud').hidden = false;
    fresh();
  }
  /** 새 대전: 지난 소식을 지운다 */
  function fresh() {
    (feed = []), (toastT = hintT = newsT = 0), (pick = -1), (worn = tip = null);
    $('#feed').replaceChildren(), shop(false), board(false), drawTip();
    for (const q of ['#toast', '#hint', '#news']) $(q).classList.remove('on');
  }

  // ------------------------------------------------ 지도: 땅과 타워와 미니언은 다 보이지만, 유닛은 내 화면에 들어온 것만 보인다
  const MAP_W = ARENA.hw * 2 + 9, MAP_H = ARENA.hd * 2 + 8;
  let base = null, size = 0, mapT = 0;
  function mini(v) {
    const now = performance.now();
    if (base && now - mapT < 32) return; // 지도는 1초에 서른 번이면 충분하다
    mapT = now;
    const c = $('#mini'), dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr), r = dpr * [1, 1.35, 1.9][size]; // r = 표시의 크기: 지도를 키우면 함께 커진다
    if (!W) return;
    if (c.width !== W || c.height !== H || !base) (c.width = W), (c.height = H), (base = null);
    const g = c.getContext('2d'), k = Math.min(W / MAP_W, H / MAP_H), k1 = k, X = (x) => W / 2 + x * k, Y = (z) => H / 2 + z * k, disc = (q, x, z, R0) => (q.beginPath(), q.arc(X(x), Y(z), R0, 0, TAU));
    if (!base) {
      base = Object.assign(document.createElement('canvas'), { width: W, height: H });
      const q = base.getContext('2d');
      ISLES.forEach((s, n) => { // 대륙의 해안과 그 안의 광장
        q.beginPath();
        for (let j = 0; j < 72; j++) { const a = (j * TAU) / 72, d = coast(n, a); q.lineTo(X(s.x + Math.sin(a) * d), Y(s.z + Math.cos(a) * d)); }
        q.closePath(), (q.fillStyle = '#26364f'), q.fill(), (q.strokeStyle = '#0a0618'), (q.lineWidth = 1.6 * r), q.stroke();
        disc(q, s.x, s.z, s.r * k), (q.fillStyle = s.kind === 'spring' ? (s.p !== me ? '#9a2c44' : '#2f45b8') : s.kind === 'home' ? (s.p !== me ? '#60182a' : '#1a2468') : '#33205c'), q.fill(), (q.strokeStyle = '#c99a4a'), (q.lineWidth = 1.1 * r), q.stroke();
      });
      (q.lineWidth = BRIDGE_W * 2 * k), (q.strokeStyle = '#5b4591');
      for (const b of BRIDGES) q.beginPath(), q.moveTo(X(b.x0), Y(b.z0)), q.lineTo(X(b.x1), Y(b.z1)), q.stroke();
      for (const b of BUSHES) disc(q, b.x, b.z, b.r * k), (q.fillStyle = 'rgba(66,70,210,.6)'), q.fill();
      q.fillStyle = '#a793cf'; // 엄폐물
      for (const w of WALLS) q.fillRect(X(w.x - w.hw), Y(w.z - w.hd), Math.max(1.6 * r, w.hw * 2 * k), Math.max(1.6 * r, w.hd * 2 * k));
      for (const o of OBSTACLES) if (o.kind !== 'altar') disc(q, o.x, o.z, Math.max(1.1 * r, o.r * k)), q.fill();
    }
    g.clearRect(0, 0, W, H);
    const blink = 0.55 + 0.45 * Math.sin(performance.now() / 110);
    g.drawImage(base, 0, 0);
    // 가운데 원판과 남은 시간
    disc(g, 0, 0, 5.2 * k), (g.fillStyle = v.fate.spin > 0 ? `rgba(255,214,120,${blink})` : 'rgba(110,70,190,.75)'), g.fill(), (g.strokeStyle = '#e9c77f'), (g.lineWidth = r), g.stroke();
    if (v.ph === 'fight' && v.fate.spin <= 0) (g.fillStyle = '#ffe9b8'), (g.font = `700 ${Math.round(10 * r)}px Cinzel, serif`), (g.textAlign = 'center'), (g.textBaseline = 'middle'), g.fillText(String(Math.max(0, Math.ceil(v.fate.in))), X(0), Y(0) + r);
    // 거점: 주인의 색으로 채운 원, 테두리에 점령도. 우리 거점은 보이는 둘레까지 옅게
    if (v.ph === 'fight') v.po.forEach(([own, by, k, busy], i) => {
      const p = POSTS[i], tone = (w) => (w < 0 ? '#b9aed6' : w === me ? '#4f86ff' : '#ff4a3c');
      if (own === me) disc(g, p.x, p.z, POST.SEE * k1), (g.fillStyle = 'rgba(110,155,255,.10)'), g.fill();
      disc(g, p.x, p.z, p.r * k1), (g.fillStyle = own < 0 ? 'rgba(200,188,232,.14)' : own === me ? 'rgba(46,98,255,.42)' : 'rgba(240,40,34,.42)'), i !== 1 && g.fill();
      (g.strokeStyle = 'rgba(6,3,16,.9)'), (g.lineWidth = 3.4 * r), g.stroke(), (g.strokeStyle = busy && blink > 0.55 ? '#ffd98a' : tone(own)), (g.lineWidth = 1.8 * r), g.stroke();
      if (k > 0) g.beginPath(), g.arc(X(p.x), Y(p.z), p.r * k1, -Math.PI / 2, -Math.PI / 2 + (TAU * k) / 100), (g.strokeStyle = tone(by)), (g.lineWidth = 3 * r), g.stroke();
    });
    // 균열: 별 모양. 조짐일 때는 깜박인다
    const [rs, rx, rz] = v.rf || [0];
    if (rs) {
      const x = X(rx), y = Y(rz), R1 = (rs === 1 ? 7 + 3 * blink : 9) * r;
      disc(g, rx, rz, R1 * 1.25), (g.fillStyle = 'rgba(150,60,255,.38)'), g.fill();
      g.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16, d = i % 2 ? R1 * 0.36 : i % 4 ? R1 * 0.68 : R1 * 1.15; g.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d); }
      g.closePath(), (g.fillStyle = rs === 1 ? '#e6bcff' : '#c07bff'), g.fill(), (g.strokeStyle = '#1a0730'), (g.lineWidth = r), g.stroke();
    }
    const col = me ? ['#ff6a56', '#7ea6ff'] : ['#7ea6ff', '#ff6a56'], deep = me ? ['#e01022', '#1246ff'] : ['#1246ff', '#e01022']; // 유닛은 미니언과 헷갈리지 않게 더 진한 색
    const all = v.ph !== 'fight';
    for (let i = 0; i < (v.mm || []).length; i += 3) {
      const [x, z, f] = v.mm.slice(i, i + 3), R0 = (f & 2 ? 2.5 : f & 4 ? 2.1 : 1.5) * r;
      disc(g, x, z, R0), (g.fillStyle = f & 2 ? '#ffd76a' : col[f & 1]), g.fill();
      if (f & 2) (g.strokeStyle = col[f & 1]), (g.lineWidth = 1.2 * r), g.stroke(); // 황금 미니언: 금빛 점에 편의 색 테두리
    }
    TOWERS.forEach((t, i) => {
      const [hp, max] = v.b[i], x = X(t.x), y = Y(t.z), s = (t.core ? 5.6 : t.twin ? 3.2 : 4.4) * r;
      g.beginPath(), g.moveTo(x, y - s), g.lineTo(x + s * 0.8, y), g.lineTo(x, y + s), g.lineTo(x - s * 0.8, y), g.closePath();
      (g.fillStyle = hp > 0 ? col[t.p] : '#3a3150'), g.fill(), (g.strokeStyle = hp > 0 ? '#ffe9b8' : '#6d5f8a'), (g.lineWidth = r), g.stroke();
      if (hp > 0 && hp < max) (g.fillStyle = 'rgba(8,4,18,.8)'), g.fillRect(x - s, y + s + r, 2 * s, 2 * r), (g.fillStyle = col[t.p]), g.fillRect(x - s, y + s + r, (2 * s * hp) / max, 2 * r);
    });
    const cam = View.cam(), hw = cam.dist * 0.46;
    (g.strokeStyle = 'rgba(255,243,210,.6)'), (g.lineWidth = r), g.strokeRect(X(cam.x - hw), Y(cam.z - hw * 0.62), hw * 2 * k, hw * 1.2 * k);
    const team = [];
    for (const q of v.u) {
      if (!q.alive || q.hid || (q.p !== me && !all && !View.inView(q.x, q.z) && !v.po.some(([own], i) => own === me && Math.hypot(q.x - POSTS[i].x, q.z - POSTS[i].z) < POST.SEE))) continue; // 아군과 우리 거점 둘레는 화면 밖에 있어도 보인다
      if (q.p === me) { team.push({ i: q.slot, x: X(q.x), y: Y(q.z), sel: v.me.sel === q.slot }); continue; }
      disc(g, q.x, q.z, 5.7 * r), (g.fillStyle = 'rgba(6,3,16,.95)'), g.fill();
      disc(g, q.x, q.z, 4.6 * r), (g.fillStyle = deep[q.p]), g.fill(), (g.strokeStyle = '#ffffff'), (g.lineWidth = 1.3 * r), g.stroke();
    }
    crew(g, team, r, W, H);
  }

  /** 우리 유닛: 왼쪽 목록과 같은 번호를 단 표시. 조종하는 유닛은 금빛이고 제자리에 그린다. 겹치면 번호가 읽히도록 나머지를 조금 벌린다 */
  function crew(g, team, r, W, H) {
    const R0 = 6.1 * r, gap = R0 * 1.95;
    for (let n = 0; n < 20; n++) for (let a = 0; a < team.length; a++) for (let b = a + 1; b < team.length; b++) {
      const A = team[a], B = team[b], d = Math.hypot(B.x - A.x, B.y - A.y), w = gap - d;
      if (w <= 0) continue;
      const t = a * 2.4 + b, ux = d > 1 ? (B.x - A.x) / d : Math.cos(t), uy = d > 1 ? (B.y - A.y) / d : Math.sin(t), k = A.sel ? 0 : B.sel ? 1 : 0.5;
      (A.x -= ux * w * k), (A.y -= uy * w * k), (B.x += ux * w * (1 - k)), (B.y += uy * w * (1 - k));
    }
    (g.textAlign = 'center'), (g.textBaseline = 'middle'), (g.font = `800 ${(9.6 * r).toFixed(1)}px Cinzel, serif`);
    for (const q of team.sort((a, b) => a.sel - b.sel)) {
      const x = clamp(q.x, R0 + 2 * r, W - R0 - 2 * r), y = clamp(q.y, R0 + 2 * r, H - R0 - 2 * r), key = Keys.name(`soul${q.i + 1}`);
      g.beginPath(), g.arc(x, y, R0 + (q.sel ? 2.4 : 1.1) * r, 0, TAU), (g.fillStyle = q.sel ? '#fff0c4' : 'rgba(6,3,16,.95)'), g.fill();
      if (q.sel) g.beginPath(), g.arc(x, y, R0 + 1.1 * r, 0, TAU), (g.fillStyle = 'rgba(8,4,18,.95)'), g.fill();
      g.beginPath(), g.arc(x, y, R0, 0, TAU), (g.fillStyle = q.sel ? '#ffd05a' : '#1246ff'), g.fill();
      if (!q.sel) (g.strokeStyle = 'rgba(255,255,255,.9)'), (g.lineWidth = r), g.stroke();
      (g.fillStyle = q.sel ? '#241203' : '#ffffff'), g.fillText(key.length === 1 ? key : String(q.i + 1), x, y + 0.7 * r);
    }
  }

  // ------------------------------------------------ 상점과 점수판
  function shop(on = $('#shop').hidden) {
    if ($('#shop').hidden === !on) return;
    $('#shop').hidden = !on;
    if (!on) (worn = null), letGo(), Desk.close();
    if (on) Sound.open(), board(false), V && drawShop(V), Desk.open(), V && drawShop(V);
  }
  function drawShop(v) {
    const M = v.me, here = !!M.shop, mixed = v.fx[4] > 0, rows = [];
    if (pick >= M.bag.length) pick = M.bag.length - 1;
    if (pick < 0 && M.bag.length) pick = 0;
    if (worn && !wornAt(worn)) worn = null;
    const o = worn ? wornAt(worn) : Desk.hides(pick) ? null : M.bag[pick], pair = o && !worn && o[1] < RULE.LEVEL && M.bag.some((x, i) => i !== pick && x[0] === o[0] && x[1] === o[1]);
    $('#shop').classList.toggle('away', !here);
    setText($('#shopnote'), here ? (mixed ? '영혼 혼선이 끝나야 구슬을 끼울 수 있습니다' : '') : `집에 있을 때만 쓸 수 있습니다. ${Keys.name('recall')} 키를 눌러 귀환하세요`);
    setText($('#shopgold'), String(M.gold));
    $('#b-draw').classList.toggle('off', !here || M.gold < M.cost || M.bag.length >= RULE.BAG), setText($('#b-draw small'), String(M.cost));
    setText($('#bagn'), `${M.bag.length} / ${RULE.BAG}`);
    [...$('#bag').children].forEach((b, i) => { setHtml(b, M.bag[i] ? orbHtml(...M.bag[i]) : ''); setCls(b, `slot${i === pick && !worn && M.bag[i] ? ' on' : ''}${drag?.n && drag.i === i ? ' gone' : ''}${drag?.to?.n === b ? ' over' : ''}`); });
    setHtml($('#picked'), o ? `<i class="orb big t${ORBS[o[0]].tier}" data-l="${'★'.repeat(o[1])}" style="--c:${orbIndex(o[0]) % ORB_COLS};--r:${Math.floor(orbIndex(o[0]) / ORB_COLS)}"></i><div><h4 class="t${ORBS[o[0]].tier}">${ORBS[o[0]].name}</h4><small>${TIERS[ORBS[o[0]].tier].name} · ${o[1]}단계</small><p>${orbText(...o)}.</p>${standing(o[0]) ? `<p class="stand">끼운 유닛이 ${standing(o[0])}</p>` : ''}</div>` : !worn && Desk.hides(pick) ? '' : '<p class="none">뽑은 구슬을 끌어다 유닛에게 놓으세요</p>');
    const fixed = worn && (mixed || worn.i === M.sel); // 조종하는 유닛의 구슬과 혼선 중인 구슬은 손대지 못한다
    ($('#b-merge').hidden = !!worn), ($('#b-off').hidden = !worn), $('#b-off').classList.toggle('off', !here || !!fixed || M.bag.length >= RULE.BAG);
    $('#b-merge').classList.toggle('off', !here || !pair), $('#b-sell').classList.toggle('off', !here || !o || !!fixed), $('#bag').classList.toggle('over', drag?.to?.n === $('#bag'));
    setText($('#b-sell small'), o ? `+${orbSell(...o)}` : ''), setText($('#b-merge small'), o && o[1] < RULE.LEVEL ? `${o[1] + 1}단계` : '');
    [...$('#fit').children].forEach((r, i) => {
      const q = v.u[me * RULE.TEAM + i], sel = M.sel === i, same = o && q.o.find((x) => x[0] === o[0]), up = same && same[1] === o[1] && o[1] < RULE.LEVEL, can = here && o && !worn && !sel && !mixed && !(same && same[1] >= o[1] && !up);
      setCls(r, `fit${sel ? ' sel' : ''}${can ? ' can' : ''}${drag?.to?.n === r ? (drag.to.bad ? ' no' : ' over') : ''}`);
      setText($('small', r), sel ? '조종 중에는 끼울 수 없습니다' : can && up ? `같은 구슬 · ${o[1] + 1}단계로 합성` : `${KINDS[i].role} · 레벨 ${q.lv}`);
      r.querySelectorAll('.slot').forEach((s, n) => (setHtml(s, q.o[n] ? orbHtml(...q.o[n]) : ''), setCls(s, `slot${worn?.i === i && worn.n === n ? ' on' : ''}${drag?.n && drag.w?.i === i && drag.w.n === n ? ' gone' : ''}${drag?.to?.n === s ? ' over' : ''}`)));
      rows.push({ o: q.o, can, sel, on: worn?.i === i ? worn.n : -1, gone: drag?.n && drag.w?.i === i ? drag.w.n : -1 });
    });
    Desk.sync({ bag: M.bag, pick: o && !worn ? pick : -1, drag: drag?.n ? drag.i : null, rows, draw: here && M.gold >= M.cost && M.bag.length < RULE.BAG, price: M.cost, here });
  }
  function board(on) {
    if ($('#board').hidden === !on) return;
    $('#board').hidden = !on;
    if (on && V) drawBoard(V);
  }
  function drawBoard(v) {
    const side = (p) => `<table class="${p !== me ? 'red' : 'blue'}"><thead><tr><th colspan="2">${esc(v.names[p])}</th><th>레벨</th><th>처치 / 죽음 / 도움</th><th>막타</th><th>구슬</th></tr></thead><tbody>${v.u.slice(p * RULE.TEAM, p * RULE.TEAM + RULE.TEAM).map((q) => `<tr class="${q.alive ? '' : 'dead'}${p === me && v.me.sel === q.slot ? ' sel' : ''}"><td><i class="bust${p !== me ? ' red' : ''}" style="--k:${q.slot}"></i></td><td>${KINDS[q.slot].name}${q.alive ? '' : `<small>${Math.ceil(q.down)}초</small>`}</td><td>${q.lv}</td><td>${q.kda.join(' / ')}</td><td>${q.cs}</td><td class="orbs">${q.o.map((o) => orbHtml(...o)).join('')}</td></tr>`).join('')}</tbody></table>`;
    setHtml($('#board .body'), side(me) + side(1 - me));
  }

  // ------------------------------------------------ 한 장면
  const effects = (v) => [v.fx[0] > 0 && `암전 ${Math.ceil(v.fx[0])}초. 내 유닛과 타워, 우리 거점 둘레만 보입니다`, v.fx[1] > 0 && `과부하 ${Math.ceil(v.fx[1])}초. 스킬과 구슬이 두 배로 빨리 돌아옵니다`, v.fx[2] && '다음 미니언은 금화를 두 배로 줍니다', v.fx[3] > 0 && `역전 방벽 ${Math.ceil(v.fx[3])}초`, v.fx[4] > 0 && `영혼 혼선 ${Math.ceil(v.fx[4])}초. 조종하지 않는 유닛의 구슬이 서로 바뀌었습니다`].filter(Boolean).join(' · ');
  /** 재사용 시간을 어둠이 도는 바늘과 숫자로 보인다 */
  function cool(b, left, all) {
    setVar($('.sweep', b), '--f', clamp(left / all).toFixed(3));
    setText($('.cd', b), left > 0.05 ? (left < 1 ? left.toFixed(1) : String(Math.ceil(left))) : '');
  }
  function mates(list, us, v, own) {
    list.forEach((b, i) => {
      const q = us[i], sel = own && v.me.sel === i, L = own ? App.look : null;
      setCls(b, `mate${sel ? ' sel' : ''}${L && L.i === i ? ' seen' : ''}${own && !sel && q.alive && (v.me.so <= 0 || !us[v.me.sel].alive) ? ' go' : ''}${q.alive ? '' : ' dead'}${q.mix ? ' mix' : ''}${own && q.hide ? ' hide' : ''}${q.hid ? ' unseen' : ''}${q.call ? ' call' : ''}${drag?.to?.n === b ? (drag.to.bad ? ' no' : ' over') : ''}`);
      setText($('.lv', b), String(q.lv)), setText($('.down', b), q.alive ? '' : String(Math.ceil(q.down)));
      if (q.hp !== undefined) setVar($('.hp', b), '--k', (q.hp / q.max).toFixed(3)); // 보이지 않는 상대는 마지막으로 본 체력
      const os = $('.orbs', b).children;
      for (let n = 0; n < 3; n++) setHtml(os[n], q.o[n] ? orbHtml(...q.o[n]) : '');
      if (own) setCls($('.ult', b), `ult${q.sk[1] && q.cd[1] <= 0 ? ' on' : ''}`);
    });
  }
  /** aim = 지금 겨누고 있는 스킬 자리 */
  function draw(v, dt, aim = '') {
    V = v;
    const mine = v.u.slice(me * 5, me * 5 + 5), theirs = v.u.slice((1 - me) * 5, (1 - me) * 5 + 5), fight = v.ph === 'fight', M = v.me, q = mine[M.sel], K = KINDS[M.sel];
    if ($('#hud').dataset.ph !== v.ph) $('#hud').dataset.ph = v.ph;
    for (const n of [0, 1]) forts[n].forEach((f, j) => {
      const p = n ? 1 - me : me, i = FORTS[p][j], t = TOWERS[i], [hp, max] = v.b[i];
      if (hp < f.hp) f.t = 1.2; // 맞고 있는 타워는 깜박인다
      (f.hp = hp), (f.t = Math.max(0, f.t - dt)), setCls(f.b, `fort${n ? ' red' : ''}${t.core ? ' core' : t.twin ? ' twin' : ''}${hp <= 0 ? ' x' : `${hp < max ? ' low' : ''}${f.t > 0 ? ' hit' : ''}`}`), setVar(f.b, '--h', `${Math.ceil((hp / max) * 50) * 2}%`);
    });
    setText($('#k0'), String(v.kills[me])), setText($('#k1'), String(v.kills[1 - me]));
    // 시계
    const left = RULE.TIME - v.c, sec = Math.floor(v.c), hurry = fight && left < 61, show = hurry ? Math.ceil(left) : sec;
    setText($('#clock'), fight ? `${Math.floor(show / 60)}:${String(show % 60).padStart(2, '0')}` : '');
    // 영혼을 다시 옮길 수 있을 때, 원판이 발동할 때, 균열이 열릴 때까지
    const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`, until = (n, s, name, hot) => { setText($('b', n), mmss(Math.ceil(s))), setText($('span', n), name), setCls(n, `until${hot ? ' hot' : ''}`); };
    $('#untils').hidden = !fight;
    if (fight) {
      until($('#u-soul'), M.so, '영혼 이동');
      if (M.so <= 0) setText($('#u-soul b'), '가능'), setCls($('#u-soul'), 'until ready');
      until($('#u-wheel'), v.fate.in, v.fate.spin > 0 ? '도는 중' : '원판 발동', v.fate.in <= 5);
      const [st, , , t, k] = v.rf;
      until($('#u-rift'), t, st === 2 ? BEASTS[k].name : st ? '균열 열림' : '공허의 균열', st === 1);
    }
    // 거점
    const at = q.alive && fight ? POSTS.findIndex((p) => Math.hypot(q.x - p.x, q.z - p.z) < p.r) : -1;
    $('#posts').hidden = !fight;
    v.po.forEach(([own, by, k, busy], i) => { setCls(marks[i], `post${own < 0 ? '' : own === me ? ' us' : ' them'}${by < 0 ? '' : by === me ? ' up' : ' down'}${busy ? ' busy' : ''}${i === at ? ' here' : ''}`), setVar(marks[i], '--k', `${k}%`); });
    const held = (i) => { const [own, by, k, busy] = v.po[i], name = `${LANE_NAMES[i]} 거점`; return busy ? `${name}: 상대가 함께 있어 점령이 멈췄습니다` : by === 1 - me ? `${name}: 상대가 채운 ${k}%를 걷어 내는 중` : own === me ? '' : `${name} 점령 중 ${k}%`; };
    const gate = q.ga ? DOORS[me].findIndex((d) => Math.hypot(q.x - d.x, q.z - d.z) < POST.DOOR + 0.3) : -1;
    // 가운데 위의 알림 한 줄
    const L = App.look, lost = fight && !q.alive && M.fly <= 0 && mine.some((u) => u.alive);
    const text = !fight ? '' : lost ? `영혼이 옮겨 갈 유닛을 고르세요. ${Keys.span('soul')}` : L ? (L.i >= 0 ? `${KINDS[L.i].name}의 시점` : '지도로 보는 중') : M.ral > 0 ? `집합! 아군이 ${Math.ceil(M.ral)}초 동안 곁에서 함께 싸웁니다` : gate >= 0 ? `${LANE_NAMES[gate]} 거점으로 이동합니다` : at >= 0 && held(at) ? held(at) : v.fate.spin > 0 ? '가운데 제단의 원판이 돌고 있습니다' : effects(v) || (hurry ? '곧 달이 집니다. 타워가 더 온전한 쪽이 이깁니다' : '');
    setText($('#band'), text);
    setCls($('#top'), hurry ? 'danger' : lost || L || M.ral > 0 || v.fate.spin > 0 ? 'day' : '');
    mates(allies, mine, v, true), mates(foes, theirs, v, false);
    for (const [q, p] of [['#b0', me], ['#b1', 1 - me]]) [...$(q).children].forEach((n, i) => { const t = fight ? v.bn[p][i] : 0; n.hidden = t <= 0; if (t > 0) setText($('b', n), String(t)), setVar(n, '--f', (t / RIFT.BOON).toFixed(3)); });

    // 조작판
    setVar($('#c-bust'), '--k', M.sel);
    setCls($('#console'), q.alive ? '' : 'dead');
    setText($('#c-dead'), q.alive ? '' : String(Math.ceil(q.down)));
    setText($('#c-lv'), String(q.lv));
    const full = Math.max(q.max, q.hp + (q.sh || 0));
    setVar($('#c-hp'), '--h', `${((100 * q.hp) / full).toFixed(1)}%`), setVar($('#c-hp'), '--s', `${((100 * (q.sh || 0)) / full).toFixed(1)}%`), setCls($('#c-hp'), `gauge hp${q.hp < q.max * 0.3 ? ' low' : ''}`);
    setText($('#c-hpt'), q.alive ? `${q.hp} / ${q.max}${q.sh ? `  +${q.sh}` : ''}` : '쓰러짐');
    setVar($('#c-xp'), '--h', `${Math.round(q.xp * 100)}%`);
    skills.forEach(({ b, s }) => {
      const k = SKILL_KEYS[s], Q = SKILLS[K.id][k], l = q.sk[s], cd = q.cd[s];
      setVar($('.icon', b), '--ic', String(skillIcon(M.sel, s) % ICON_COLS)), setVar($('.icon', b), '--ir', String(Math.floor(skillIcon(M.sel, s) / ICON_COLS)));
      setCls(b, `skill${l ? '' : ' raw'}${l && cd <= 0 && q.alive ? ' live' : ''}${aim === k ? ' aim' : ''}${s ? ' ult' : ''}`);
      cool(b, l ? cd : 0, Q.cd[Math.max(0, l - 1)]);
      setHtml($('.pips', b), Array.from({ length: Q.cd.length }, (_, i) => `<i${i < l ? ' class="on"' : ''}></i>`).join(''));
    });
    spells.forEach((b, i) => { cool(b, M.sp[i], SPELLS[i].cd), setCls(b, `skill small${M.sp[i] <= 0 ? ' live' : ''}${SPELLS[i].id === 'rally' ? ` rally${M.ral > 0 ? ' aim' : ''}` : ''}`); });
    setVar($('#c-recall .sweep'), '--f', q.rec ? (1 - q.rec).toFixed(3) : '0'), setCls($('#c-recall'), `skill round live${q.rec ? ' aim' : ''}`);
    [...$('#c-orbs').children].forEach((x, i) => setHtml(x, q.o[i] ? orbHtml(...q.o[i]) : ''));
    beat = Math.max(0, beat - dt * 3);
    setText($('#c-shop b'), String(M.gold)), setCls($('#c-shop'), `${M.shop ? 'here' : ''}${M.shop && (M.gold >= M.cost || M.bag.length) ? ' live' : ''}${M.gold > 999 ? ' big' : ''}`), setVar($('#c-shop b'), 'scale', (1 + beat * 0.14).toFixed(3));
    if (!$('#shop').hidden) drawShop(v);
    if (!$('#board').hidden) drawBoard(v);
    if (tip) drawTip();
    if (v.ph !== 'prep') mini(v);
    if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').classList.remove('on');
    if (hintT > 0 && (hintT -= dt) <= 0) $('#hint').classList.remove('on');
    if (newsT > 0 && (newsT -= dt) <= 0) $('#news').classList.remove('on');
    for (const f of feed) if ((f.t -= dt) <= 0) f.n.remove();
    feed = feed.filter((f) => f.t > 0);
  }

  // ------------------------------------------------ 소식
  const who = (id) => `<b class="${Math.floor(id / RULE.TEAM) !== me ? 'r' : 'b'}">${KINDS[id % RULE.TEAM].name}</b>`;
  function line(html) {
    const n = el('li', '', html);
    $('#feed').prepend(n), feed.unshift({ n, t: 7 });
    while (feed.length > 5) feed.pop().n.remove();
  }
  function hear(e) {
    if (e.k === 'die') line(e.void ? `<b>균열의 몬스터</b> <i>⚔</i> ${who(e.id)}` : e.by >= 0 ? `${who(e.by)} <i>⚔</i> ${who(e.id)}` : `${who(e.id)} 쓰러짐`);
    else if (e.k === 'fall') {
      const own = e.p === me;
      line(`<b class="${e.p !== me ? 'r' : 'b'}">${e.core ? '본진' : e.twin ? '쌍둥이' : LANE_NAMES[e.lane]} 타워</b> 무너짐`);
      if (!e.core) {
        const rest = TOWERS.filter((t, i) => t.p === e.p && !t.core && !!t.twin === !!e.twin && i !== e.id - 10 && V?.b[i][0] > 0).length, whose = own ? '우리' : '상대의';
        news(own ? '타워를 잃었습니다' : '타워를 부쉈습니다', e.twin ? (rest ? `${whose} 쌍둥이 타워가 하나 남았습니다` : `${whose} 본진 타워가 열렸습니다`) : rest === 2 ? `${whose} 쌍둥이 타워가 열렸습니다` : `${whose} 바깥 타워가 ${rest ? '하나 남았습니다' : '모두 무너졌습니다'}`, own ? '#ff8a72' : '#ffe2a0');
      }
    } else if (e.k === 'card') Cards.fate(e.i, RULE.FATE_SHOW);
    else if (e.k === 'fate') {
      const F = FATES[e.i], c = FATE_ART[F.id].tint, side = F.id !== 'ward' || e.p === 2 ? '' : e.p === me ? ' 이번에는 우리 편입니다' : ' 이번에는 상대 편입니다';
      news(F.name, F.text + '.' + side, `rgb(${c.map((x) => Math.round(120 + 135 * Math.min(1, x))).join()})`, 3.6);
    } else if (e.k === 'take') {
      const own = e.p === me, name = `${LANE_NAMES[e.i]} 거점`;
      line(`<b class="${own ? 'b' : 'r'}">${own ? '우리' : '상대'}</b> ${name} 점령`);
      if (own) news(`${name} 점령`, '집의 포탈로 이곳에 순간이동할 수 있습니다', '#a9c6ff', 2.8);
      else if (e.o === me) news(`${name}을 빼앗겼습니다`, '이곳으로 가는 포탈이 닫혔습니다', '#ff8a72', 2.8);
    } else if (e.k === 'siege') toast(`상대가 ${LANE_NAMES[e.i]} 거점을 빼앗고 있습니다`, '#ff9b86');
    else if (e.k === 'omen') news('공허의 균열', '보랏빛 별이 가리키는 곳에서 곧 몬스터가 나옵니다', '#d9b0ff', 3.4);
    else if (e.k === 'breach') news(BEASTS[e.i].name, BEASTS[e.i].text, '#d9b0ff', 3.6);
    else if (e.k === 'seal') toast(`${josa(BEASTS[e.i].name, '이', '가')} 균열 너머로 돌아갔습니다`, '#d9b0ff');
    else if (e.k === 'boon') {
      const own = e.p === me, B = BOONS[e.b];
      line(`${who(e.id)} <i>⚔</i> <b>${BEASTS[e.i].name}</b>`), news(`${B.name}${own ? '' : ' (상대)'}`, `${own ? '우리' : '상대'} 편이 ${josa(BEASTS[e.i].name, '을', '를')} 쓰러뜨렸습니다. ${RIFT.BOON}초 동안 ${B.text}`, own ? '#ffe2a0' : '#ff8a72', 3.8);
    } else if (e.k === 'unmix') toast('구슬이 원래 주인에게 돌아왔습니다', '#9ff0b8');
    else if (e.k === 'soul') toast(`${e.why === 'down' ? '깃든 유닛이 쓰러져 ' : ''}영혼이 ${KINDS[e.to].name}에게 옮겨 갔습니다`, '#ffe08a');
    else if (e.k === 'draw') {
      (pick = 99), (worn = null);
      const show = Desk.drawn(e.t, ORBS[e.t].name, V.me.bag.length), tier = ORBS[e.t].tier;
      show ? Sound.scoop(tier) : Sound.draw(tier);
      if (!show) toast(`${TIERS[ORBS[e.t].tier].name} 구슬 '${josa(ORBS[e.t].name, "'을", "'를")} 뽑았습니다`, ['#e6dcf7', '#9fd0ff', '#ffcf72'][tier]);
    } else if (e.k === 'merge') Desk.fused(e.t, left?.at, left?.mate, (left?.i || 0) - (left?.j < left?.i)), Sound.merge(e.l), toast(`'${ORBS[e.t].name}' ${e.l}단계로 합성했습니다`, '#ffcf72');
    else if (e.k === 'equip') Desk.fitted(e.slot, e.n, e.t, left?.at, { old: e.back || (e.up ? e.t : null), back: e.back ? left.i : -1 }) ? Sound.lock(e.back, e.up) : Sound.equip(e.up), toast(`${KINDS[e.slot].name}: '${ORBS[e.t].name}' ${e.up ? `${e.l}단계로 강해졌습니다` : '장착'}`, '#e6dcf7');
    else if (e.k === 'gold') { if (V && e.id === me * RULE.TEAM + V.me.sel) beat = 1; }
    else if (e.k === 'off') (worn = null), Desk.loosed(e.t, left?.at, V.me.bag.length), Sound.equip(0), toast(`${KINDS[e.slot].name}: '${josa(ORBS[e.t].name, "'을", "'를")} 뺐습니다`, '#e6dcf7');
    else if (e.k === 'sell') (beat = 1), (worn = null), Desk.sold(e.t, left?.at) ? Sound.pouch() : 0, Sound.gold(true), toast(`'${josa(ORBS[e.t].name, "'을", "'를")} 팔아 ${e.n}금화를 얻었습니다`);
    else if (e.k === 'no') toast(e.why, '#ff9b86');
  }
  function toast(t, c = '#ffd9a8') {
    setText($('#toast'), t);
    ($('#toast').style.color = c), $('#toast').classList.add('on');
    toastT = 1.9;
  }
  function news(title, text, c = '#ffe2a0', s = 3) {
    const n = $('#news');
    ($('b', n).textContent = title), ($('b', n).style.color = c), ($('p', n).textContent = text);
    n.classList.remove('on'), void n.offsetWidth, n.classList.add('on');
    newsT = s;
  }
  function hint(t, s = 6) {
    setText($('#hint'), t);
    $('#hint').classList.add('on');
    hintT = s;
  }
  function banner(title, text, { lose = false, big = false, acts = [], stat = null, names = [], extra = null } = {}) {
    const b = $('#banner');
    shop(false), board(false);
    (b.className = [lose ? 'lose' : 'victor', big && 'big'].filter(Boolean).join(' ')), (b.hidden = false);
    ($('h1 span', b).textContent = title), ($('p', b).textContent = text);
    const rows = [['쓰러뜨린 유닛', 'kills'], ['부순 타워', 'tow'], ['잡은 미니언', 'last'], ['모은 금화', 'gold'], ['뽑은 구슬', 'drawn']], n = (p, k) => Math.round(stat[p][k]);
    const side = (p) => `<b class="${p === me ? 'us' : 'them'}">${esc(names[p])}</b>${rows.map(([, k]) => `<em class="${n(p, k) >= n(1 - p, k) ? 'top' : ''}">${n(p, k).toLocaleString('en')}</em>`).join('')}`;
    $('.stat', b).innerHTML = stat ? `<i></i>${rows.map(([t]) => `<span>${t}</span>`).join('')}${side(me)}${side(1 - me)}` : '';
    $('.rr', b)?.remove(), extra && $('.fate', b).prepend(extra);
    $('.acts', b).replaceChildren(...acts.map(([name, f, cls]) => Object.assign(el('button', `pill ${cls || ''}`, name), { onclick: f })));
  }
  return {
    build, start, fresh, draw, hear, toast, hint, news, banner, shop, board, mapSize, equip: (i) => equip(i),
    get shopping() { return !$('#shop').hidden; },
    /** 마지막 장면: 정보를 모두 걷고 위아래를 가린다 */
    curtain: (win) => (shop(false), board(false), document.body.classList.add('fin', win ? 'won' : 'lost')),
    veil() { const q = $('#veil'); (q.className = ''), void q.offsetWidth, (q.className = 'on'); },
    hideBanner: () => (($('#banner').hidden = true), document.body.classList.remove('fin', 'won', 'lost'), ($('#veil').className = '')),
    hide() {
      document.body.classList.remove('fin', 'won', 'lost'), ($('#veil').className = ''); Cards.stop(); for (const q of ['#hud', '#banner', '#prep', '#count', '#shop', '#board', '#tip']) $(q).hidden = true; (tip = null), $('#hint').classList.remove('on'); },
  };
})();

// ---------------------------------------------------------------- 준비 화면
const Prep = (() => {
  let st = null, tell = null;
  function draw() {
    const K = KINDS[st.sel];
    [...$('#roles').children].forEach((b, i) => (b.classList.toggle('on', st.sel === i), b.setAttribute('aria-pressed', st.sel === i)));
    $('#kit').replaceChildren(...SKILL_KEYS.map((k, s) => { const Q = SKILLS[K.id][k]; return el('div', '', `<i class="icon" style="${iconAt(skillIcon(st.sel, s))}"></i><div><small>${SKILL_KIND[s]}</small><b>${Q.name}${Keys.cap(k)}</b><p>${Q.say(skillVal(K.id, k, 1, K.dmg))}</p></div>`); }));
    const go = $('#prepgo');
    (go.textContent = st.ready ? '준비 취소' : '준비 완료'), go.classList.toggle('gold', !st.ready);
  }
  return {
    open(v, sender, sel) {
      (st = { sel, ready: false }), (tell = sender), tell({ sel });
      $('#prepgo').onclick = () => ((st.ready = !st.ready), Sound.click(), draw(), tell({ sel: st.sel, ready: st.ready }));
      $('#prepmore').onclick = () => (Sound.click(), Cards.codex());
      $('#roles').replaceChildren(...KINDS.map((K, i) => {
        const b = Cards.make(`unit:${i}:0`);
        b.insertAdjacentHTML('beforeend', Keys.cap(`soul${i + 1}`));
        b.onclick = () => ((st.sel = i), Sound.select(), draw(), tell({ sel: i }));
        return b;
      }));
      draw();
      $('#prep').classList.remove('out'), ($('#prep').hidden = false);
      Cards.cast($('#roles'));
    },
    pick(i) { if (st && !$('#prep').hidden && !$('#prep').classList.contains('out')) (st.sel = i), Sound.select(), draw(), tell({ sel: i }); },
    update(v) {
      setText($('#prepclock'), String(Math.max(0, Math.ceil(v.c))));
      setText($('#prepfoe'), v.ready[1 - v.p] ? '상대는 준비를 마쳤습니다' : '상대가 준비하고 있습니다');
    },
    close() { const n = $('#prep'); if (n.hidden) return; n.classList.add('out'), Modal.close(), setTimeout(() => n.classList.contains('out') && (n.hidden = true), 420); },
  };
})();
