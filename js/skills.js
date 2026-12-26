// 유닛마다 스킬 하나(Q)와 궁극기 하나(R). 수치와 하는 일을 한 자리에 적는다. 규칙(sim.js)이 부르고, 화면(hud.js, view.js)은 이름과 사거리를 읽는다.
'use strict';
const SKILL_KEYS = ['q', 'r'], SKILL_KIND = ['스킬', '궁극기'];
/** type: line 곧게 뻗는 줄, spot 바닥 한 곳, dir 몸이 나아가는 쪽, self 제자리. 모두 겨눈 곳으로 나가고 빗나갈 수 있다
 *  cast 는 힘을 모으는 시간(그동안 멈춘다), p 는 공격력을 얼마나 더하는지, v 는 단계마다의 수치, go 는 터지는 순간 하는 일 */
const SKILLS = {
  guard: {
    q: { name: '방패 돌진', type: 'dir', range: 5.6, width: 0.75, cast: 0.1, move: true, cd: [12, 11, 10, 9, 8], p: 0.8, v: { d: [260, 400, 540, 680, 820], t: [0.8, 0.9, 1, 1.1, 1.2], h: [900, 1450, 2000, 2550, 3100] },
      say: (v) => `방패를 앞세워 돌진하며 3초 동안 체력 ${v.h}만큼의 보호막을 두릅니다. 부딪힌 적 유닛은 피해 ${v.d}를 입고 ${v.t}초 동안 기절합니다`,
      go(S, u, c, v) { S.cover(u, v.h, 3), S.lunge(u, c.yaw, 5.6, 17, 0.75, (e) => { S.hurt(e, v.d, u, 'skill', { big: true }); if (!e.unit && !e.beast) return void ((e.vx += Math.cos(c.yaw) * 7), (e.vz -= Math.sin(c.yaw) * 7)); S.daze(e, v.t); return true; }); } },
    r: { name: '성벽 강림', type: 'self', radius: 4.3, cast: 0.55, cd: [90, 78, 66], p: 1.4, v: { d: [600, 1040, 1480], t: [1, 1.25, 1.5], h: [1800, 2900, 4000] },
      say: (v) => `높이 뛰어올라 땅에 검을 꽂습니다. 둘레의 적은 피해 ${v.d}를 입고 ${v.t}초 동안 기절하고, 가까운 아군은 체력 ${v.h}만큼의 보호막을 얻습니다`,
      go(S, u, c, v) { S.blast(u, u.x, u.z, 4.3, v.d, { stun: v.t, big: true }); for (const q of S.units) if (q.p === u.p && q.alive && dist(q, u) < 7) S.cover(q, v.h, 4); } },
  },
  blade: {
    q: { name: '초승달 베기', type: 'dir', range: 4.2, width: 1.05, cast: 0.06, move: true, cd: [7.5, 7, 6.5, 6, 5.5], p: 0.9, v: { d: [260, 400, 540, 680, 820] },
      say: (v) => `앞으로 미끄러지며 지나간 자리의 적을 모두 베어 피해 ${v.d}를 줍니다. 적을 쓰러뜨리면 재사용 시간이 절반으로 줄어듭니다`,
      go(S, u, c, v) { S.lunge(u, c.yaw, 4.2, 21, 1.05, (e) => { S.hurt(e, v.d, u, 'skill', { big: true }); if (e.hp <= 0) u.cds.q = Math.min(u.cds.q, SKILLS.blade.q.cd[c.l - 1] * 0.5); }); } },
    r: { name: '천 개의 잔광', type: 'dir', range: 6.5, width: 0.85, cast: 0.12, move: true, cd: [90, 76, 62], p: 0.4, v: { d: [120, 220, 320] },
      say: (v) => `겨눈 쪽으로 파고들어 처음 닿은 적 유닛을 다섯 번 벱니다. 한 번마다 피해 ${v.d}를 주며, 가까운 적도 함께 베입니다. 베는 동안에는 다치지 않습니다. 빗나가면 재사용 시간의 절반이 돌아옵니다`,
      go(S, u, c, v) { S.lunge(u, c.yaw, 6.5, 24, 0.85, (e) => { if (!e.unit && !e.beast) return; (u.flurry = { id: e.id, n: 5, t: 0, d: v.d }), (u.inv = Math.max(u.inv, 1.3)); return true; }), (u.dash.miss = () => (u.cds.r *= 0.5)); } },
  },
  mage: {
    q: { name: '룬 결계', type: 'spot', range: 7.8, radius: 2.4, cast: 0.2, cd: [9.5, 9, 8.5, 8, 7.5], p: 0.6, v: { d: [220, 336, 452, 568, 684], t: [0.8, 0.9, 1, 1.1, 1.2] },
      say: (v) => `바닥에 룬을 그립니다. 잠시 뒤 룬이 솟구쳐 위에 있던 적에게 피해 ${v.d}를 주고 ${v.t}초 동안 발을 묶습니다`,
      go(S, u, c, v) { S.zone(u, c.x, c.z, 2.4, 0.65, () => S.blast(u, c.x, c.z, 2.4, v.d, { root: v.t, big: true })); } },
    r: { name: '별의 심판', type: 'line', range: 14, width: 1.15, cast: 0.62, cd: [95, 82, 68], p: 1.4, v: { d: [720, 1120, 1520] },
      say: (v) => `힘을 모아 별빛 기둥을 쏩니다. 줄 위의 모든 적이 피해 ${v.d}를 입습니다`,
      go(S, u, c, v) { for (const e of S.strip(u, c.yaw, 14, 1.15)) S.hurt(e, v.d, u, 'skill', { big: true }); } },
  },
  star: {
    q: { name: '관통 표창', type: 'line', range: 9, width: 0.6, cast: 0.2, cd: [9, 8.5, 8, 7.5, 7], p: 0.45, v: { d: [152, 228, 304, 380, 456] },
      say: (v) => `모든 적을 꿰뚫는 큰 표창을 던집니다. 끝까지 날아간 표창은 손으로 돌아오며, 갈 때와 올 때 저마다 피해 ${v.d}를 줍니다`,
      go(S, u, c, v) { S.fling(u, c.yaw, { kind: 'disc', sp: 15, far: 9, w: 0.6, back: true, on(e) { S.hurt(e, v.d, u, 'skill', { big: true }); } }); } },
    r: { name: '유성 표창', type: 'line', range: 24, width: 0.85, cast: 0.45, cd: [95, 82, 70], p: 1.2, v: { d: [720, 1160, 1600], t: [0.9, 1.2, 1.5] },
      say: (v) => `아주 멀리 날아가는 거대한 표창을 던집니다. 처음 닿은 적 유닛은 피해 ${v.d}를 입고 ${v.t}초 동안 기절하고, 곁의 적은 절반을 입습니다`,
      go(S, u, c, v) { S.fling(u, c.yaw, { kind: 'meteor', sp: 19, far: 24, w: 0.85, unit: true, on(e, s) { S.hurt(e, v.d, u, 'skill', { big: true }), S.daze(e, v.t), S.blast(u, s.x, s.z, 2.4, v.d * 0.5, { but: e }), S.emit({ k: 'boom', x: s.x, z: s.z, p: s.p }); return true; } }); } },
  },
  rogue: {
    q: { name: '그림자 이동', type: 'spot', range: 5.4, cast: 0.05, move: true, cd: [12, 11, 10, 9, 8], p: 0.7, v: { d: [240, 380, 520, 660, 800], e: [160, 260, 360, 460, 560] },
      say: (v) => `그림자를 타고 순식간에 옮겨 갑니다. 갈라진 틈도 건넙니다. 내린 자리의 적은 피해 ${v.d}를 입고, 1.5초 동안 모습이 보이지 않으며 다음 기본 공격이 ${v.e}만큼 더 아픕니다`,
      go(S, u, c, v) { S.blink(u, c.x, c.z, 'shade'), S.blast(u, u.x, u.z, 1.8, v.d, { big: true }), (u.veil = 1.5), (u.loud = 0), (u.emp = v.e), (u.empT = 4); } },
    r: { name: '그림자 처형', type: 'line', range: 7, width: 0.5, cast: 0.18, cd: [85, 70, 55], p: 1.2, v: { d: [480, 820, 1160], m: [0.14, 0.19, 0.24] },
      say: (v) => `그림자 칼날을 던집니다. 처음 닿은 적 유닛의 등 뒤로 나타나 찌릅니다. 피해 ${v.d}에 잃은 체력의 ${pct(v.m)}를 더해 줍니다. 쓰러뜨리면 바로 다시 쓸 수 있고, 빗나가면 재사용 시간의 절반이 돌아옵니다`,
      go(S, u, c, v) {
       S.fling(u, c.yaw, { kind: 'wave', sp: 20, far: 7, w: 0.5, unit: true, miss: () => (u.cds.r *= 0.5), on(e) {
        if (!u.alive) return true;
        S.blink(u, e.x - Math.sin(e.yaw) * 1.1, e.z - Math.cos(e.yaw) * 1.1, 'shade'), (u.yaw = Math.atan2(e.x - u.x, e.z - u.z));
        S.hurt(e, v.d + Math.min(e.beast ? 2500 : 1e9, (e.max - e.hp) * v.m), u, 'skill', { big: true, crit: true });
        if (e.hp <= 0) (u.cds.r = 1), S.emit({ k: 'again', id: u.id });
        return true;
       } });
      } },
  },
};
/** 레벨이 오르면 스킬도 저절로 오른다. 스킬은 1, 3, 5, 7, 9레벨에, 궁극기는 6, 11, 16레벨에 */
const ULT_AT = [6, 11, 16];
const skillAt = (k, lv) => (k === 'r' ? ULT_AT.filter((l) => lv >= l).length : Math.min(5, Math.ceil(lv / 2)));
/** l 단계의 수치. power 는 그 유닛의 공격력 */
function skillVal(id, k, l, power) {
  const Q = SKILLS[id][k], v = Object.fromEntries(Object.entries(Q.v).map(([n, a]) => [n, a[clamp(l, 1, a.length) - 1]]));
  if (v.d !== undefined) v.d = Math.round(v.d + Q.p * power);
  return v;
}
/** 영혼의 주문: 유닛이 아니라 영혼이 지니고 다닌다 */
const SPELLS = [
  { id: 'heal', name: '회복', key: 'E', cd: 130, r: 7, own: 0.25, ally: 0.12, text: '내 유닛은 체력의 25%, 가까운 아군은 12%를 바로 되찾고 잠시 빨라집니다' },
  { id: 'flash', name: '점멸', key: 'F', cd: 150, range: 4.6, text: '마우스 쪽으로 짧게 순간이동합니다. 엄폐물과 갈라진 틈도 건넙니다' },
  { id: 'rally', name: '집합', key: 'G', cd: 360, t: 20, text: '흩어진 아군 유닛 넷이 하던 일을 멈추고 내게 달려와 20초 동안 곁에서 함께 싸웁니다. 갈라진 틈도 건너옵니다' },
];
const SPELL = Object.fromEntries(SPELLS.map((q, i) => [q.id, i]));
