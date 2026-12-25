// 게임의 js/orbart.js 를 모듈에서도 쓸 수 있게 잇는다
const get = (0, eval);
const A = get('ORB_ART'), O = get('ORB_ORDER'), C = get('ORB_COLS'), R = get('ORB_ROWS');
export { A as ORB_ART, O as ORB_ORDER, C as ORB_COLS, R as ORB_ROWS };