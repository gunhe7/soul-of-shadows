// 앱으로 설치하기. 브라우저가 주는 설치 창을 받아 두었다가 홈 위쪽의 내려받기 단추에서 띄운다.
// 설치한 앱은 sw.js 가 저장해 둔 파일로 인터넷 없이도 열린다. 인터넷이 이어져 있으면 늘 새 버전으로 연다.
'use strict';
const Install = (() => {
  const HOME = 'https://gunhe7.github.io/soul-of-shadows/';
  let ask = null, ready = null; // ask: 브라우저의 설치 창, ready: 안내를 읽는 동안 설치 창이 준비되면 할 일
  const inApp = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement;
  const done = () => document.querySelector('.v-install')?.remove(); // 앱에서는 설치 단추가 필요 없다
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(), (ask = e), ready?.(); });
  addEventListener('appinstalled', () => { (ask = null), Modal.close(), done(); });
  if (inApp()) done();

  async function prompt() {
    const p = ask;
    ask = null;
    try { await p.prompt(); } catch { open(); } // 브라우저가 막으면 손으로 설치하는 길을 알려 준다
  }
  function open() {
    if (ask) return void prompt();
    const b = document.createElement('div'), say = (html) => { const p = document.createElement('p'); (p.innerHTML = html), b.append(p); };
    if (location.protocol === 'file:') {
      say(`앱 설치는 인터넷 주소로 열었을 때 할 수 있습니다.`), say(`<a class="link" href="${HOME}" target="_blank" rel="noopener">${HOME.slice(8, -1)}</a>`);
      return Modal.open('앱 설치', b, { slim: true });
    }
    say('주소창 오른쪽 끝의 <b>설치</b> 아이콘을 누르세요. 크롬과 엣지에서 할 수 있습니다.'), say('이미 설치했다면 바탕화면이나 시작 메뉴의 <b>Soul of Shadows</b>로 여세요.');
    ready = () => { // 안내를 보는 사이에 준비되면 단추 하나로 끝낸다
      const go = Object.assign(document.createElement('button'), { className: 'btn gold', textContent: '설치하기', onclick: () => (Modal.close(), ask && prompt()) });
      (ready = null), b.replaceChildren(go);
    };
    Modal.open('앱 설치', b, { slim: true, onClose: () => (ready = null) });
  }
  /** 홈이 뜬 다음에 부른다. 처음 여는 동안에는 게임이 먼저 받도록 비켜 준다 */
  function keep() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]app\b/.test(location.search))) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  return { open, keep };
})();
