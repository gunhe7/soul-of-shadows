// 게임을 끝내는 창. 실제로 끝내는 일은 윈도우 프로그램(native/src/main.cpp)이 한다
'use strict';
const Install = {
  open() {
    const b = document.createElement('div');
    b.append(Object.assign(document.createElement('button'), { className: 'btn red', textContent: '끝내기', onclick: () => Modal.close() })), Modal.open('게임을 끝낼까요?', b, { slim: true });
  },
};
