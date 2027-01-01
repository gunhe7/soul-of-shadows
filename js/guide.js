// 게임 방법: 게임 안에서 찍은 장면(assets/guide)과 짧은 글. 한 장씩 넘겨 본다. 짜임과 모양은 SHADOWS 의 게임 방법을 따른다.
'use strict';
const Guide = (() => {
  // -- 그림 조각 ------------------------------------
  /** 그림 위의 이름표. 자리는 그림에 대한 백분율, kind = gold | dark | blue | red */
  const tag = (x, y, text, kind = 'dark') => `<span class="gd-tag ${kind}" style="left:${x}%;top:${y}%">${text}</span>`;
  /** 그림 아래쪽의 설명 띠 */
  const note = (title, sub = '', head = '') => `<figcaption class="gd-note">${head}<span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span></figcaption>`;
  const shot = (file, inner = '', cls = '') => `<figure class="gd-shot ${cls}"><img src="assets/guide/${file}.webp" alt="" loading="lazy" decoding="async" draggable="false">${inner}</figure>`;
  const fate = (i) => `<i class="gd-orb" style="background:url(${FATE_TEX}) ${(i % FATE_COLS) * (100 / (FATE_COLS - 1))}% ${Math.floor(i / FATE_COLS) * 100}% / ${FATE_COLS * 100}% ${FATE_ROWS * 100}%"></i>`;
  const icon = (n) => `<i class="icon ${n}"></i>`, key = (t) => `<kbd${/[가-힣]{3}|.{5}/.test(t) ? ' class="s"' : ''}>${esc(t)}</kbd>`, min = (s) => (s % 60 ? `${s}초` : `${s / 60}분`);

  const PAGES = [
    {
      title: '목표', lead: '상대의 본진 타워를 부숴라', art: 'one',
      pics: () => shot('goal', tag(66.4, 20.5, '본진 타워', 'gold') + tag(39, 18, '쌍둥이 타워', 'red') + tag(37.3, 54, '쌍둥이 타워', 'red') + note('본진 타워가 무너지면 승리', '바깥 타워 하나, 쌍둥이 둘, 본진 타워의 차례로 열립니다.')),
      lines: () => [
        [icon('soul'), '한편은 유닛 <b>다섯</b>입니다. 하나를 직접 조종하고, 나머지 넷은 스스로 싸웁니다.'],
        [icon('atk'), '바깥 타워를 <b>하나</b> 부수면 쌍둥이 타워가, 쌍둥이를 <b>모두</b> 부수면 본진 타워가 다칩니다.'],
        [icon('def'), `타워는 미니언을 먼저 쏩니다. 사거리 안에서 적 유닛을 때리면 <b>나를</b> 겨눕니다.`],
      ],
    },
    {
      title: '영혼', lead: '다섯 그림자를 옮겨 다닌다', art: 'one',
      pics: () => shot('soul', tag(50, 32.5, '영혼이 깃든 유닛', 'gold') + tag(21.6, 31, '스스로 싸운다') + tag(78.4, 31, '스스로 싸운다') + note('원하는 유닛으로 옮겨 간다', `한 번 옮기면 ${min(RULE.SWAP)} 동안 옮길 수 없습니다.`)),
      lines: () => [
        [key(Keys.span('soul')), '이 키를 누르면 그 번호의 유닛으로 옮겨 갑니다. 번호와 상태는 <b>점수판</b>에서 봅니다.'],
        [icon('soul'), `깃든 유닛이 쓰러지면 기다리지 않고 <b>${RULE.LOST}초</b> 안에 고릅니다. 고르지 않으면 가장 가까운 유닛으로 갑니다.`],
        [key(Keys.name('rally')), '<b>집합</b>하면 20초 동안 넷이 모두 달려와 함께 싸웁니다. 다시 쓰려면 <b>6분</b>이 걸립니다.'],
        [icon('move'), '상대는 영혼이 어디에 깃들었는지 모릅니다. 움직임을 보고 알아내야 합니다.'],
      ],
    },
    {
      title: '싸움', lead: '겨누고, 쏘고, 숨는다', art: 'three',
      pics: () => shot('aim', note('마우스 쪽으로 공격', '클릭 한 번에 한 발')) + shot('cover', note('엄폐물', '공격이 막힌다')) + shot('tower', note('타워 사거리', '붉은 원 밖은 안전')),
      lines: () => [
        [key('클릭'), `탄은 <b>${RULE.AMMO}발</b>까지 다시 찹니다. 적이 없어도 나가고, 저절로 맞지는 않습니다.`],
        [key('우클릭'), '누르는 동안 공격 범위가 보입니다. <b>두 번</b> 누르면 계속 보입니다.'],
        [icon('def'), '무너진 벽과 기둥은 날아오는 공격도, 칼도, 폭발도 막습니다. <b>타워의 빛</b>만 넘어옵니다.'],
        [key(`${Keys.name('q')} ${Keys.name('r')}`), `<b>스킬</b>과 <b>궁극기</b>. 궁극기는 ${ULT_AT[0]}레벨에 열리고, 누르고 있는 동안 겨눕니다.`],
        [key(`${Keys.name('heal')} ${Keys.name('flash')}`), '<b>회복</b>은 나와 가까운 아군의 체력을 채우고, <b>점멸</b>은 누르고 있는 이동 키 쪽으로 순간이동해 엄폐물도 넘습니다.'],
      ],
    },
    {
      title: '성장', lead: '마지막 한 대를 노려라', art: 'big',
      pics: () => shot('last', note('마지막 한 대', '미니언은 직접 쓰러뜨려야 금화를 준다')) + shot('golden', note('황금 미니언', '금화 두 배'), 'good') + shot('kill', note('적 유닛과 타워', '더 많은 금화와 경험치')),
      lines: () => [
        [icon('coin'), '금화는 다섯이 <b>함께</b> 씁니다. 누가 벌든 한 지갑에 모입니다.'],
        [icon('atk'), '쓰러뜨린 유닛이 경험치를 거의 다 받습니다. 많이 쓰러뜨린 유닛이 먼저 자랍니다.'],
        [icon('heal'), '레벨이 오르면 체력과 공격, 스킬이 저절로 강해집니다.'],
      ],
    },
    {
      title: '구슬', lead: '뽑고, 끼우고, 합친다', art: 'big',
      pics: () => shot('draw', note('주머니에서 뽑는다', '뽑을수록 값이 오른다')) + shot('fit', note('끌어서 끼우고 뺀다', '조종하지 않는 유닛만')) + shot('merge', note('같은 구슬은 합친다', '3단계까지 강해진다'), 'good'),
      lines: () => [
        [key(Keys.name('recall')), '구슬은 <b>집</b>에서만 뽑고 끼웁니다. 집은 본진 타워 뒤의 <b>구슬 상점</b>입니다.'],
        [key(Keys.name('shop')), '집에서 <b>상점</b>을 엽니다. 주머니를 눌러 뽑고, 필요 없는 구슬은 주머니에 떨어뜨려 팝니다.'],
        [icon('soul'), `구슬은 유닛마다 <b>${RULE.SLOTS}개</b>. 지금 조종하는 유닛에게는 끼울 수 없습니다. 끼운 구슬을 누르면 <b>빼거나 팔</b> 수 있습니다.`],
        [icon('rift'), `구슬은 모두 ${Object.keys(ORBS).length}가지입니다. <button class="gd-link" data-guide-codex>구슬 도감</button>`],
      ],
    },
    {
      title: '거점', lead: '가운데 세 곳을 차지하라', art: 'two',
      pics: () => shot('post', note('둘레 안에 서서 100%까지 점령', '점령하면 포탈이 솟는다')) + shot('door', note('집의 포탈', '점령한 거점으로 가는 문만 열린다')),
      lines: () => [
        [icon('move'), `위, 가운데, 아래에 하나씩 있습니다. 혼자 서면 <b>${POST.TAKE}초</b>, 여럿이 서면 더 빨리 찹니다. 미니언은 점령하지 못합니다.`],
        [icon('atk'), '적과 함께 있으면 점령이 <b>멈춥니다</b>. 상대가 채운 점령도는 먼저 걷어 내야 합니다.'],
        [icon('rift'), `<b>집</b>의 포탈 안에 ${POST.WAIT}초 서 있으면 그 거점으로 순간이동합니다. 거점에서 집으로는 올 수 없습니다.`],
        [icon('wheel'), '점령한 거점의 <b>둘레</b>는 내 화면 밖에 있어도 보입니다. 달풀에 숨은 적은 보이지 않습니다.'],
      ],
    },
    {
      title: '공용 원판', lead: '모두에게 닥치는 일곱 가지 일', art: 'one',
      pics: () => shot('wheel', `<ul class="gd-fates">${FATES.map((f, i) => `<li>${fate(i)}<span><b>${f.name}</b><small>${f.text}</small></span></li>`).join('')}</ul>`, 'dim'),
      lines: () => [
        [icon('wheel'), '가운데 제단의 원판은 <b>2분</b>마다 돌아, 멈춘 칸의 일이 두 편 <b>모두</b>에게 닥칩니다.'],
        [icon('rift'), '남은 시간은 모래시계와 위쪽 시간표에 보입니다.'],
        [icon('coin'), '영혼 혼선 동안에는 구슬을 끼울 수 없습니다.'],
      ],
    },
    {
      title: '균열', lead: '공허의 몬스터를 먼저 잡아라', art: 'four',
      pics: () => [['golem', '골렘', 'def', '방어'], ['wyvern', '와이번', 'atk', '공격'], ['shaman', '주술사', 'heal', '체력 회복'], ['hound', '사냥개', 'move', '이동 속도']].map(([f, n, i, w]) => shot(f, note(`${n}`, `편 전체의 ${w}`, icon(i)))).join(''),
      lines: () => [
        [icon('rift'), `두 진영에서 똑같이 먼 곳에 열립니다. <b>${RIFT.WARN}초</b> 전부터 보랏빛 별이 자리를 가리키고, 몬스터가 나올 때만 문이 열렸다 닫힙니다.`],
        [icon('atk'), '<b>마지막 한 대</b>를 친 쪽이 금화와 경험치, 강화를 모두 가져갑니다.'],
        [icon('heal'), `강화는 다섯 모두에게 <b>${RIFT.BOON}초</b> 동안 이어집니다.`],
      ],
    },
    {
      title: '시야', lead: '보이는 만큼만 안다', art: 'two',
      pics: () => shot('bush', note('달풀', '들어가면 밖에서 보이지 않는다')) + shot('gaze', note('아군의 시점', '누르고 있는 동안 본다')),
      lines: () => [
        [icon('soul'), '적 유닛은 <b>내 화면</b>과 <b>우리 거점</b> 둘레에 들어온 것만 보입니다. 작은 지도에는 미니언이 늘 보이고, 적 유닛은 보이는 만큼만 나옵니다.'],
        [key(Keys.span('look')), '누르는 동안 그 아군의 시점으로 봅니다. 점수판에서 아군을 <b>누르고 있어도</b> 됩니다.'],
        [icon('wheel'), '작은 지도를 누르면 그곳을 봅니다. 곁에 아군이 없으면 <b>땅만</b> 보입니다.'],
      ],
    },
  ];
  const KEYS = () => [['이동', Keys.span('move')], ...['q', 'r', 'heal', 'flash', 'rally', 'recall', 'shop', 'map', 'board'].map((id) => [Keys.title(id), Keys.name(id)])];

  /** 창에 넣을 한 벌을 만든다. codex: 구슬 도감 열기 */
  function make(codex) {
    const root = el('div', 'guide', `<nav class="gd-tabs" aria-label="차례">${PAGES.map((p, i) => `<button class="gd-tab" data-guide="${i}"><i>${i + 1}</i>${p.title}</button>`).join('')}</nav>
<div class="gd-pages">${PAGES.map((p) => `<section class="gd-page"><div class="gd-art a-${p.art}">${p.pics()}</div><div class="gd-text"><h4>${p.title}</h4><p>${p.lead}</p><ul>${p.lines().map(([i, t]) => `<li><i class="gd-ico">${i}</i><span>${t}</span></li>`).join('')}</ul></div></section>`).join('')}</div>
<div class="gd-nav"><button class="btn stone small" data-step="-1">이전</button><p class="gd-keys">${KEYS().map(([n, k]) => `<span>${n} <kbd>${esc(k)}</kbd></span>`).join('')}</p><button class="btn gold small" data-step="1">다음</button></div>`);
    const tabs = [...root.querySelectorAll('.gd-tab')], pages = [...root.querySelectorAll('.gd-page')], [prev, next] = root.querySelectorAll('[data-step]');
    let cur = 0;
    const show = (i) => {
      cur = clamp(i, 0, PAGES.length - 1);
      tabs.forEach((t, k) => t.classList.toggle('on', k === cur)), pages.forEach((p, k) => p.classList.toggle('on', k === cur));
      for (const p of [pages[cur], pages[cur + 1]]) p?.querySelectorAll('img').forEach((m) => (m.loading = 'eager')); // 다음 장 그림은 미리 받아 둔다
      (prev.disabled = cur === 0), (next.textContent = cur === PAGES.length - 1 ? '처음으로' : '다음');
    };
    root.onclick = (e) => {
      const t = e.target.closest('[data-guide], [data-step], [data-guide-codex]');
      if (!t) return;
      Sound.click();
      if (t.hasAttribute('data-guide-codex')) return codex?.(cur);
      if (t.dataset.guide) return show(+t.dataset.guide);
      const d = +t.dataset.step;
      show(d > 0 && cur === PAGES.length - 1 ? 0 : cur + d);
    };
    root.turn = (d) => show(cur + d);
    show(0);
    return root;
  }
  return { make, PAGES };
})();
