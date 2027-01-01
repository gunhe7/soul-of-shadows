// 게임을 끝내는 창. 실제로 끝내는 일은 윈도우 프로그램(native/src/main.cpp)이 한다
'use strict';
const Install = {
  open() {
    const b = document.createElement('div');
    const r = Object.assign(document.createElement('div'), { className: 'row' });
    for (const [c, t] of [['btn red', '끝내기'], ['btn stone', '계속하기']]) r.append(Object.assign(document.createElement('button'), { className: c, textContent: t, onclick: () => Modal.close() }));
    b.append(r), Modal.open('게임을 끝낼까요?', b, { slim: true });
  },
};
