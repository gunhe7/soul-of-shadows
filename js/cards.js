// 카드: 구슬 도감, 유닛 고르기, 가운데 원판의 발동 장면. SHADOWS 원본의 카드(four-shadows/src 의 ui.js, theme-fx.css, cine.css)와 같은 모습이다.
// 금테와 구슬은 대장간(forge.js)이 그려 그림으로 찍어 붙이고, 안 되는 기기에서는 CSS 카드가 그대로 보인다.
// 이름: 구슬은 'chain' 처럼, 원판의 구슬은 'fate:over', 유닛은 'unit:<자리>:<편>'
'use strict';
const Cards = (() => {
  const css = (c, k = 1) => `rgb(${c.map((v) => Math.round(255 * clamp(v * k) ** (1 / 2.2))).join()})`;
  function info(type) {
    const [a, b] = type.split(':');
    if (a === 'fate') { const F = FATES.find((f) => f.id === b); return { name: F.name, kind: '공용 원판', text: `${F.text}.`, art: `background: url(${FATE_TEX}) ${(FATES.indexOf(F) % FATE_COLS) * (100 / (FATE_COLS - 1))}% ${Math.floor(FATES.indexOf(F) / FATE_COLS) * 100}% / ${FATE_COLS * 100}% ${FATE_ROWS * 100}%` }; }
    if (a === 'unit') { const K = KINDS[b]; return { name: K.name, kind: K.role, text: `${K.text}.` }; }
    const O = ORBS[type], i = orbIndex(type);
    return { name: O.name, kind: `${TIERS[O.tier].name} · ${O.group}`, text: `${orbText(type, 1)}.`, up: `3단계: ${orbText(type, 3)}`, art: `background: url(assets/orbs-20.webp) ${(i % ORB_COLS) * 25}% ${Math.floor(i / ORB_COLS) * (100 / 3)}% / 500% 400%` };
  }
  const tint = (type) => css(Forge.artOf(type).tint, 1.2);
  /** 카드 앞면의 글과 그림 */
  function front(type) {
    const d = info(type), [a, k, p] = type.split(':');
    return `<div class="cc-name">${d.name}</div><div class="cc-art">${a === 'unit' ? `<i class="cc-hero" style="--k:${k};--row:${p}"></i>` : `<span class="cc-orb" style="${Forge.on ? '' : d.art}"></span>`}</div><div class="cc-type">${d.kind}</div><div class="cc-desc"><span>${d.text}</span>${d.up ? `<span class="up">${d.up}</span>` : ''}</div>`;
  }
  /** 늘어놓는 카드 하나 */
  function make(type, label = info(type).name) {
    const n = el('button', 'cutin-card cx-card', front(type));
    (n.dataset.card = type), n.style.setProperty('--tint', tint(type)), n.setAttribute('aria-label', label);
    n.addEventListener('pointermove', (e) => { const r = n.getBoundingClientRect(); n.style.setProperty('--mx', ((e.clientX - r.left) / r.width).toFixed(3)), n.style.setProperty('--my', ((e.clientY - r.top) / r.height).toFixed(3)); });
    return n;
  }
  const faces = new Map(); // 종류와 크기 -> 찍어 둔 그림
  /** box 안의 카드를 한 장씩 찍는다. 그리는 동안은 자리를 비워 두고, 한 장씩 뒤집혀 나온다 */
  async function cast(box) {
    box.classList.add('casting');
    try {
      await Forge.load();
      for (const n of box.querySelectorAll('.cx-card:not(.cast)')) {
        const id = `${n.dataset.card}|${n.offsetWidth}x${n.offsetHeight}`;
        if (!Forge.api || !n.offsetWidth) break;
        if (!faces.has(id)) {
          const c = await Forge.api.face(n, n.dataset.card);
          if (!c) break;
          (c.className = 'cx-face'), faces.set(id, c);
        }
        n.prepend(faces.get(id)), n.classList.add('cast');
      }
    } catch (e) { console.warn('cards', e); }
    box.classList.remove('casting');
  }

  // ------------------------------------------------ 도감
  function codex() {
    const box = el('div', 'codex'), grid = (list) => { const g = el('div', 'codex-grid'); g.append(...list.map((t) => { const n = make(t, `${info(t).name} 크게 보기`); n.onclick = () => view(t); return n; })); return g; };
    box.append(grid(ORB_ORDER), el('h3', '', '공용 원판의 구슬'), grid(FATES.map((F) => 'fate:' + F.id)));
    const f = Forge.api;
    f?.homeRest(); // 홈의 단추를 그리던 렌더러를 카드가 쓴다
    Modal.open('구슬 도감', box, { wide: true, onClose: () => (stop(), f?.homeWake()) });
    cast(box);
  }

  // ------------------------------------------------ 크게 나오는 카드
  let now = null;
  const stop = () => now?.end();
  /** cls = 'view' (도감에서 고른 카드) | 'fate' (원판의 발동). ms = 떠 있는 시간. 0 이면 누를 때까지 */
  function show(type, { cls, who = '', ms = 0 }) {
    stop();
    const box = $('#cutin'), t0 = performance.now(), me = { leave: null, timer: 0 }, live = Forge.api;
    now = me;
    (box.hidden = false), (box.className = `cutin ${cls}${live ? ' fg' : ''}`);
    box.innerHTML = `<div class="cutin-band"></div>${who}<div class="cutin-card" style="--tint:${tint(type)}">${front(type)}</div>${ms ? '' : '<div class="cutin-skip">누르면 닫힙니다</div>'}`;
    if (live) live.card(box, { type, side: 2 }).catch(() => box.classList.remove('fg'));
    me.end = () => {
      if (now !== me) return;
      now = null;
      clearTimeout(me.timer), live?.cardEnd();
      (box.hidden = true), (box.innerHTML = ''), (box.onclick = null);
    };
    me.leave = () => {
      if (me.left) return;
      me.left = true;
      clearTimeout(me.timer), box.classList.add('out'), live?.cardLeave();
      me.timer = setTimeout(me.end, 260);
    };
    if (ms) me.timer = setTimeout(me.leave, Math.max(0, ms - 270 - (performance.now() - t0)));
    else box.onclick = me.leave;
  }
  const view = (type) => (Sound.card(), show(type, { cls: 'view' }));
  /** 가운데 원판이 멈춘 칸의 구슬이 힘을 낸다 */
  const fate = (i, s) => (Sound.cutin(), show('fate:' + FATES[i].id, { cls: 'fate', ms: s * 1000, who: '<div class="cutin-who"><small>공용 원판</small><b>발동</b></div>' }));
  return { make, cast, codex, fate, stop, close: () => now?.leave(), get shown() { return !!now; } };
})();
