// 경쟁전 화면: 티어 휘장, 홈의 티어 칸과 경쟁전 화면, 대전 상대 소개, 진행도가 차오르는 결과. SHADOWS 원본(four-shadows/src/home.js)과 같은 모양이다.
// 점수 계산은 rank.js, 서버 기록은 ladder.js, 대전을 여는 일은 main.js 가 맡는다.
'use strict';
const Ranked = (() => {
  const { rankOf, PLACEMENTS, TIERS, TIER_SPAN } = Rank, ICON = Social.ICON;
  const url = (r) => `assets/rank-${r.id}.webp`;
  const emblem = (r, cls = '') => `<img class="rk ${cls}" src="${url(r)}" alt="${r.label}" draggable="false">`;
  const bar = (r) => `<span class="rk-bar t${r.tier}"><i style="width:${r.pct}%"></i></span>`;
  const log = () => Store.get('log', []).filter((g) => g.m === 'ranked');
  /** 배치 경기 결과 칸: 최근 전적에서 찾고, 오래되어 지워졌으면 끝난 표시만 한다 */
  function slots(p) {
    const done = log().slice(0, p.placed).reverse();
    return `<span class="rk-slots">${Array.from({ length: PLACEMENTS }, (_, i) => {
      if (i >= p.placed) return '<i></i>';
      const g = done[i - (p.placed - done.length)];
      return `<i class="${g ? (g.w ? 'w' : 'l') : 'd'}">${g ? (g.w ? '승' : '패') : ''}</i>`;
    }).join('')}</span>`;
  }
  const rate = (p) => (p.wins + p.losses ? `${Math.round((p.wins / (p.wins + p.losses)) * 100)}%` : '-');

  // ------------------------------------------------ 홈
  /** 오른쪽 기둥의 티어 칸 */
  function side() {
    const p = Rank.profile(), r = rankOf(p.points);
    return `${emblem(r)}<span><b>${r.tier < 0 ? '배치 경기' : r.label}</b>${r.tier < 0 ? slots(p) : `${bar(r)}<small>${r.pct}%</small>`}<small>${r.tier < 0 ? `티어까지 ${PLACEMENTS - p.placed}판` : `${p.wins}승 ${p.losses}패`}</small></span>`;
  }
  /** 경쟁전 화면 */
  function page() {
    const p = Rank.profile(), r = rankOf(p.points), best = rankOf(p.peak), placing = r.tier < 0;
    return `<div class="lb-panel fp rk-me">
      <div class="rk-big">${emblem(r)}</div>
      <h2 class="rk-name ft">${placing ? '배치 경기' : r.label}</h2>
      ${placing ? slots(p) : `<div class="rk-prog">${bar(r)}<b>${r.pct}%</b></div>`}
      <p class="rk-line">${placing ? `${PLACEMENTS - p.placed}판을 더 겨루면 티어가 정해집니다` : p.guard ? '강등 보호를 썼습니다. 다음에 지면 내려갑니다' : r.pct >= 100 ? '가장 높은 곳에 올랐습니다' : `다음 단계까지 ${100 - r.pct}%`}</p>
      <dl class="rk-stats"><div><dt>승</dt><dd>${p.wins}</dd></div><div><dt>패</dt><dd>${p.losses}</dd></div><div><dt>승률</dt><dd>${rate(p)}</dd></div><div><dt>최고</dt><dd>${best.tier < 0 ? '-' : best.label}</dd></div></dl>
      <button class="v-play fp" data-ranked><span class="ft">경쟁전 시작</span></button>
      <p class="rk-note">${Rank.botPlays(p) ? '1분 동안 상대가 없으면 AI와 겨룹니다 (골드까지)' : '플래티넘부터는 사람하고만 겨룹니다'}</p>
    </div>
    <div class="lb-panel fp rk-ladder">
      <h2 class="section-title ft">티어</h2>
      <ol class="rk-tiers">${TIERS.map((t, i) => `<li class="${i === r.tier ? 'on' : ''}">${emblem(rankOf(i * TIER_SPAN))}<b>${t.name}</b></li>`).join('')}</ol>
      <p class="rk-note">티어마다 5에서 1까지 다섯 단계, 1이 가장 높습니다</p>
      <ul class="rk-rules">
        <li>${ICON.match}<b>배치 5판</b><small>끝나면 첫 티어가 정해집니다</small></li>
        <li>${ICON.bars}<b>진행도 100%</b><small>가득 차면 한 단계 오릅니다</small></li>
        <li>${ICON.flame}<b>3연승부터 추가</b><small>이어 갈수록 더 많이 오릅니다</small></li>
        <li>${ICON.shield}<b>강등 보호</b><small>0%에서 한 번은 버텨 줍니다</small></li>
        <li>${ICON.exit}<b>나가면 패배</b><small>도중에 나가면 진 것으로 칩니다</small></li>
      </ul>
      <p class="rk-note low">${Ladder.on() ? '티어와 전적은 서버에 저장됩니다. 다른 컴퓨터에서는 설정의 복구 코드로 이어집니다.' : '티어와 전적은 이 브라우저에만 저장됩니다.'} 상대는 티어와 관계없이 먼저 만난 사람과 이어집니다.</p>
    </div>`;
  }
  /** 기록이 바뀌었을 때 홈에 보이는 티어를 모두 새로 그린다 */
  function render() {
    setHtml($('#myrec'), side());
    const v = $('.lb-ranked');
    if (!v.classList.contains('hidden')) setHtml(v, page());
    document.querySelectorAll('[data-emblem]').forEach((n) => setHtml(n, emblem(rankOf(Rank.profile().points))));
  }

  // ------------------------------------------------ 대전 상대 소개
  const half = (c, team, side) => { const r = rankOf(c.points); return `<div class="vs-side ${side}"><i class="vs-face face" style="--k:${c.k};--row:${team}"></i><div class="vs-body"><b>${esc(c.name)}</b><span class="vs-rank">${emblem(r)}<small>${r.label}</small></span></div></div>`; };
  /** 두 사람을 나란히 보여 준다. foe 가 없으면 닫는다. 나는 언제나 푸른 편으로 보인다 */
  function meet(title, me, foe) {
    const n = $('#versus');
    document.body.classList.toggle('meeting', !!foe), (n.hidden = !foe);
    if (foe) n.innerHTML = `<h3>${title}</h3><div class="match-vs">${half(me, 0, 'me')}<i class="vs-mid">VS</i>${half(foe, 1, 'foe')}</div><p>${foe.bot ? '1분 동안 상대가 없어 AI와 겨룹니다' : '곧 시작합니다'}</p>`;
  }

  // ------------------------------------------------ 결과
  const pct = (d) => `${d >= 0 ? '+' : ''}${d}%`;
  /** 결과 칸을 만들고 진행도를 움직인다. 단계가 바뀌면 휘장이 바뀐다 */
  function result(ch) {
    const r = ch.placing || ch.before.tier < 0 ? rankOf(null) : ch.before;
    const box = el('div', 'rr', `<div class="rr-em"><i class="rr-ray"></i>${emblem(r)}</div><b class="rr-name">${ch.placing ? '배치 경기' : r.label}</b><div class="rr-prog">${ch.placing ? slots(Rank.profile()) : `${bar(r)}<em>${r.pct}%</em>`}</div><p class="rr-tags">${ch.placing ? '' : `<span class="${ch.delta >= 0 ? 'plus' : 'minus'}">${pct(ch.delta)}</span>`}${ch.tags.map((t) => `<span>${t}</span>`).join('')}</p>`);
    play(box, ch);
    return box;
  }
  async function play(box, ch) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), swap = (r, kind) => {
      ($('.rk', box).outerHTML = emblem(r)), ($('.rr-name', box).textContent = r.label);
      box.classList.remove('up', 'down', 'tier'), void box.offsetWidth, box.classList.add(...kind);
    };
    await wait(500);
    if (!box.isConnected) return;
    if (ch.placing) {
      if (!ch.done) return;
      $('.rr-prog', box).innerHTML = `${bar({ ...ch.after, pct: 0 })}<em>${ch.after.pct}%</em>`;
      swap(ch.after, ['up', 'tier']), Sound.over(true);
      await wait(60);
      const f = $('.rk-bar i', box);
      if (f) f.style.width = `${ch.after.pct}%`;
      return;
    }
    const fill = $('.rk-bar i', box), to = async (n) => ((fill.style.width = `${n}%`), await wait(850));
    if (ch.promoted || ch.demoted) {
      await to(ch.promoted ? 100 : 0);
      if (!box.isConnected) return;
      $('.rk-bar', box).className = `rk-bar t${ch.after.tier}`;
      (fill.style.transition = 'none'), (fill.style.width = ch.promoted ? '0%' : '100%'), void fill.offsetWidth, (fill.style.transition = '');
      swap(ch.after, [ch.promoted ? 'up' : 'down', ...(ch.tierUp || ch.tierDown ? ['tier'] : [])]);
      $('.rr-tags', box).insertAdjacentHTML('afterbegin', `<span class="${ch.promoted ? 'rise' : 'minus'}">${ch.tierUp ? '티어 승급' : ch.tierDown ? '티어 강등' : ch.promoted ? '승급' : '강등'}</span>`);
      if (ch.promoted) Sound.over(true);
    }
    $('.rr-prog em', box).textContent = `${ch.after.pct}%`;
    await to(ch.after.pct);
  }
  return { emblem, rankOf, side, page, render, meet, result, pct };
})();
