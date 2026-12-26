// 키 설정: 어느 동작에 어느 키를 쓰는지. 화면과 글에 나오는 키 이름은 모두 여기서 읽는다
'use strict';
const Keys = (() => {
  /** 동작 묶음: [이름, [[id, 이름, 처음 키], ...]] */
  const GROUPS = [
    ['움직이기', [['up', '위', 'KeyW'], ['left', '왼쪽', 'KeyA'], ['down', '아래', 'KeyS'], ['right', '오른쪽', 'KeyD']]],
    ['화면', [['shop', '상점', 'KeyP'], ['map', '지도 크기', 'KeyM'], ['board', '점수판', 'Tab'], ['skip', '시작 연출 건너뛰기', 'Space']]],
    ['싸움', [['q', '스킬', 'KeyQ'], ['r', '궁극기', 'KeyR'], ['heal', '회복', 'KeyE'], ['flash', '점멸', 'KeyF'], ['rally', '집합', 'KeyG'], ['recall', '귀환', 'KeyB']]],
    ['영혼 옮기기', KINDS.map((K, i) => [`soul${i + 1}`, K.name, `Digit${i + 1}`])],
    ['아군 시점', KINDS.map((K, i) => [`look${i + 1}`, K.name, `F${i + 1}`])],
  ];
  const FIRST = Object.fromEntries(GROUPS.flatMap(([, list]) => list.map(([id, , code]) => [id, code])));
  /** 설정에서 고르지 않은 동안에는 이 키로도 된다 */
  const ALSO = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Numpad1: 'soul1', Numpad2: 'soul2', Numpad3: 'soul3', Numpad4: 'soul4', Numpad5: 'soul5' };
  const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const NAMES = { Space: 'Space', Tab: 'Tab', Enter: 'Enter', NumpadEnter: 'Enter', Backspace: 'Back', CapsLock: 'Caps', ShiftLeft: 'Shift', ShiftRight: 'Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Insert: 'Ins', Delete: 'Del', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn', NumpadAdd: 'Num+', NumpadSubtract: 'Num-', NumpadMultiply: 'Num*', NumpadDivide: 'Num/', NumpadDecimal: 'Num.' };
  /** 키의 이름. 게임이 받을 수 없는 키(Esc, Ctrl, Alt, 한영 등)는 빈 글자 */
  const label = (code) => NAMES[code] || (/^Key([A-Z])$/.exec(code) || /^Digit(\d)$/.exec(code) || /^(F(?:[1-9]|10))$/.exec(code) || [])[1] || code.replace(/^Numpad(\d)$|.*/, (_, n) => (n ? `Num${n}` : ''));

  let map = { ...FIRST }, back = {};
  const index = () => (back = Object.fromEntries(Object.entries(map).map(([id, code]) => [code, id])));
  {
    const kept = Store.get('keys', {}), next = { ...FIRST };
    for (const id in next) if (typeof kept?.[id] === 'string' && label(kept[id])) next[id] = kept[id];
    if (new Set(Object.values(next)).size === Object.keys(next).length) map = next; // 겹치는 키가 있으면 처음 키로
    index();
  }
  const save = () => (index(), Store.set('keys', Object.fromEntries(Object.entries(map).filter(([id, code]) => FIRST[id] !== code))), paint());

  const name = (id) => label(map[id]);
  /** 눌린 키가 하는 동작의 id. 없으면 '' */
  const act = (code) => back[code] || ALSO[code] || '';
  /** 이 키로 걷는 쪽 [x, z] */
  const dir = (code) => WAYS[act(code)] || null;
  /** 이미 다른 동작이 쓰는 키면 두 동작의 키를 맞바꾼다. 돌려주는 값: 바뀐 다른 동작의 id, 없으면 '', 쓸 수 없는 키면 null */
  function set(id, code) {
    if (!label(code)) return null;
    const other = back[code] && back[code] !== id ? back[code] : '';
    if (other) map[other] = map[id];
    (map[id] = code), save();
    return other;
  }
  const reset = () => ((map = { ...FIRST }), save());
  /** 여러 키를 짧게: WASD, 1~5, F1~F5 */
  function span(kind) {
    const list = (kind === 'move' ? ['up', 'left', 'down', 'right'] : [1, 2, 3, 4, 5].map((n) => kind + n)).map(name);
    if (kind === 'move') return list.every((t) => t.length === 1) ? list.join('') : list.join(' ');
    const n = list.map((t) => +/^F?(\d+)$/.exec(t)?.[1]);
    return n.every((v, i) => !i || v === n[i - 1] + 1) && new Set(list.map((t) => t[0] === 'F')).size === 1 ? `${list[0]}~${list[4]}` : list.join(' ');
  }
  /** 화면에 놓는 키 이름. 키를 바꾸면 따라 바뀐다 */
  const cap = (id) => `<kbd data-key="${id}">${esc(name(id))}</kbd>`;
  const paint = () => document.querySelectorAll('kbd[data-key]').forEach((n) => setText(n, name(n.dataset.key)));
  const title = (id) => { for (const [g, list] of GROUPS) for (const [k, t] of list) if (k === id) return /^(soul|look)/.test(id) ? `${t} ${g}` : t; return ''; };
  return { GROUPS, name, act, dir, set, reset, span, cap, paint, title, label, codes: () => Object.values(map), get changed() { return Object.keys(FIRST).some((id) => map[id] !== FIRST[id]); } };
})();
