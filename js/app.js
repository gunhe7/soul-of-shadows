// 컴퓨터에 설치하기. 윈도우에서는 홈 위쪽의 내려받기 단추로 설치 파일(tools/app)을 받는다.
// 다른 컴퓨터에서는 브라우저가 주는 설치 창을 띄운다. 그렇게 설치한 앱은 sw.js 가 저장해 둔 파일로 인터넷 없이도 열린다.
// 윈도우 프로그램 안에서는 host 로 창과 말을 주고받고, 내려받기 단추 자리에 끝내기 단추가 놓인다.
'use strict';
const Install = (() => {
  const HOME = 'https://gunhe7.github.io/soul-of-shadows/', SETUP = 'https://github.com/gunhe7/soul-of-shadows/releases/latest/download/SoulOfShadows-Setup.exe';
  const host = window.chrome?.webview || null, windows = /Windows/.test(navigator.userAgent);
  let ask = null, ready = null; // ask: 브라우저의 설치 창, ready: 안내를 읽는 동안 설치 창이 준비되면 할 일
  const inApp = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement;
  const done = () => document.querySelector('.v-install')?.remove(); // 앱에서는 설치 단추가 필요 없다
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(), (ask = e), ready?.(); });
  addEventListener('appinstalled', () => { (ask = null), Modal.close(), done(); });
  if (inApp()) done();

  let wide = false; // 프로그램의 창이 전체 화면인지
  const full = (on) => host.postMessage(`full:${+(wide = on)}`);
  if (host) {
    host.addEventListener('message', (e) => /^full:/.test(e.data) && (wide = e.data === 'full:1')), host.postMessage('full?');
    addEventListener('keydown', (e) => { // 창이 할 일을 게임의 키보다 먼저 받는다
      const close = e.altKey && e.code === 'F4';
      if (!close && e.code !== 'F11') return;
      e.preventDefault(), e.stopImmediatePropagation(), e.repeat || (close ? host.postMessage('close') : full(!wide));
    }, true);
    const b = document.querySelector('.v-install');
    (b.ariaLabel = b.title = '게임 끝내기'), b.querySelectorAll('path').forEach((p, i) => p.setAttribute('d', ['M12 3.8v7.6', 'M7.4 6.6a7.6 7.6 0 1 0 9.2 0'][i]));
  }
  const button = (text, kind, onclick) => Object.assign(document.createElement('button'), { className: `btn ${kind}`, textContent: text, onclick });

  async function prompt() {
    const p = ask;
    ask = null;
    try { await p.prompt(); } catch { open(); } // 브라우저가 막으면 손으로 설치하는 길을 알려 준다
  }
  function open() {
    const b = document.createElement('div'), say = (html) => { const p = document.createElement('p'); (p.innerHTML = html), b.append(p); };
    if (host) return b.append(button('끝내기', 'red', () => (dispatchEvent(new Event('pagehide')), host.postMessage('quit')))), Modal.open('게임을 끝낼까요?', b, { slim: true });
    if (windows) {
      say('받은 파일을 열면 설치되고 바탕화면에 아이콘이 생깁니다.'), say('파란 <b>PC 보호</b> 창이 뜨면 <b>추가 정보</b>, <b>실행</b>을 차례로 누르세요.'), b.append(button('내려받기 (20MB)', 'gold', () => location.assign(SETUP)));
      return Modal.open('컴퓨터에 설치', b, { slim: true });
    }
    if (ask) return void prompt();
    if (location.protocol === 'file:') {
      say(`앱 설치는 인터넷 주소로 열었을 때 할 수 있습니다.`), say(`<a class="link" href="${HOME}" target="_blank" rel="noopener">${HOME.slice(8, -1)}</a>`);
      return Modal.open('앱 설치', b, { slim: true });
    }
    say('주소창 오른쪽 끝의 <b>설치</b> 아이콘을 누르세요. 크롬과 엣지에서 할 수 있습니다.'), say('이미 설치했다면 바탕화면이나 시작 메뉴의 <b>Soul of Shadows</b>로 여세요.');
    ready = () => { // 안내를 보는 사이에 준비되면 단추 하나로 끝낸다
      (ready = null), b.replaceChildren(button('설치하기', 'gold', () => (Modal.close(), ask && prompt())));
    };
    Modal.open('앱 설치', b, { slim: true, onClose: () => (ready = null) });
  }
  /** 프로그램의 창을 닫으려 할 때 창이 부른다. 싸우는 중이면 한 번 묻고, 아니면 상대에게 나간다고 알린다 */
  function leave() {
    const ok = dispatchEvent(new Event('beforeunload', { cancelable: true }));
    ok ? dispatchEvent(new Event('pagehide')) : open();
    return ok;
  }
  /** 홈이 뜬 다음에 부른다. 처음 여는 동안에는 게임이 먼저 받도록 비켜 준다 */
  function keep() {
    if (!host && 'serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]app\b/.test(location.search))) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  return { open, keep, leave, host, full, get wide() { return wide; } };
})();
