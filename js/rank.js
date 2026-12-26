// 경쟁전의 점수와 티어. 화면과 상관없는 계산이다. SHADOWS 원본(four-shadows/src/rank.js)과 같은 식을 쓴다.
// 서버의 규칙이 같은 식으로 검사하므로 여기의 숫자를 고치면 서버가 결과를 받아 주지 않는다.
//
// 티어 8개 x 5단계(5가 가장 낮고 1이 가장 높다), 한 단계는 진행도 0~100%.
// 점수 한 줄로 저장한다: 0 = 브론즈 5 0%, 500 = 실버 5 0% ... 3500 = 챔피언 5, 4000 = 챔피언 1 100%.
'use strict';
const Rank = (() => {
  const TIERS = [['bronze', '브론즈'], ['silver', '실버'], ['gold', '골드'], ['platinum', '플래티넘'], ['diamond', '다이아'], ['master', '마스터'], ['grandmaster', '그랜드마스터'], ['champion', '챔피언']].map(([id, name]) => ({ id, name }));
  const STEP = 100, TIER_SPAN = STEP * 5, MAX_POINTS = TIER_SPAN * TIERS.length;
  const PLACEMENTS = 5; // 배치 경기 수
  const BOT_TOP = TIER_SPAN * 3; // 여기부터(플래티넘)는 AI 가 상대로 나서지 않는다
  const START = 1250; // 처음 온 사람의 실력 추정치 (골드 3)
  const K_PLACE = 230, K = 46; // 비슷한 상대면 배치 경기는 한 판에 115, 평소에는 23%

  /** 점수 -> 티어. points 가 null 이면 아직 배치 전 */
  function rankOf(points) {
    if (points === null || points === undefined || !Number.isFinite(points)) return { tier: -1, id: 'none', name: '배치 전', div: 0, pct: 0, label: '배치 전' };
    const p = clamp(Math.round(points), 0, MAX_POINTS), tier = Math.min(TIERS.length - 1, Math.floor(p / TIER_SPAN)), step = Math.min(4, Math.floor((p - tier * TIER_SPAN) / STEP)), div = 5 - step;
    return { tier, id: TIERS[tier].id, name: TIERS[tier].name, div, pct: p - tier * TIER_SPAN - step * STEP, label: `${TIERS[tier].name} ${div}` };
  }

  /** 서버가 검사하는 점수 칸 */
  const RATING = ['points', 'hidden', 'placed', 'wins', 'losses', 'streak', 'guard', 'peak'];
  const fresh = () => ({ points: null, hidden: START, placed: 0, wins: 0, losses: 0, streak: 0, guard: false, peak: null });
  /** 이길 확률 (둘의 실력 추정치 차이로) */
  const expected = (me, foe) => 1 / (1 + 10 ** ((foe - me) / 600));

  /**
   * 한 판의 결과를 반영한다. 원래 기록은 건드리지 않고 새 기록과 바뀐 내용을 돌려준다.
   * foe = 상대 실력 추정치, left = 중간에 끊긴 경기, bot = AI 와 겨룬 판
   */
  function apply(st, { win, foe, left, bot }) {
    const s = { ...st }, mine = s.points === null ? s.hidden : s.points, foeR = Number.isFinite(foe) ? clamp(foe, 0, MAX_POINTS) : mine, exp = expected(mine, foeR), tags = [], before = rankOf(s.points);
    s.streak = win ? Math.max(1, s.streak + 1) : Math.min(-1, s.streak - 1);
    win ? s.wins++ : s.losses++;

    if (s.points === null) {
      // 배치 경기: 진행도 대신 숨은 점수를 크게 움직이고, 다섯 판이 끝나면 티어를 정한다
      const d = Math.round(K_PLACE * ((win ? 1 : 0) - exp)), top = win && bot ? Math.max(s.hidden, BOT_TOP - 1) : MAX_POINTS - 1; // AI 만 이겨서는 골드까지만 배치된다
      s.hidden = clamp(s.hidden + d, 0, top);
      s.placed++;
      const done = s.placed >= PLACEMENTS;
      if (done) (s.points = Math.round(s.hidden)), (s.peak = s.points);
      return { state: s, change: { placing: true, placed: s.placed, done, win, delta: 0, before, after: rankOf(s.points), tags: left ? [win ? '상대 기권' : '중도 이탈'] : [], points: s.points } };
    }

    let d = Math.round(K * ((win ? 1 : 0) - exp));
    d = win ? clamp(d, 8, 40) : clamp(d, -40, -8);
    if (win && foeR - mine >= 120) tags.push('강한 상대');
    if (!win && mine - foeR >= 120) tags.push('약한 상대에게 패배');
    if (win && s.streak >= 3) (d += Math.min(10, 2 + (s.streak - 2) * 2)), tags.push(`${s.streak}연승`);
    if (left) tags.push(win ? '상대 기권' : '중도 이탈');

    let next = clamp(s.points + d, 0, MAX_POINTS), guarded = false;
    const floor = Math.min(MAX_POINTS - STEP, Math.floor(s.points / STEP) * STEP); // 지금 단계의 0%
    if (win) s.guard = false;
    else if (next < floor) {
      // 강등 보호: 처음 0% 아래로 떨어질 때는 0% 에서 멈추고, 그다음에 또 지면 내려간다
      if (!s.guard) (next = floor), (s.guard = guarded = true), tags.push('강등 보호');
      else s.guard = false;
    }
    const delta = next - s.points, after = rankOf(next), rank = (r) => r.tier * 5 + (5 - r.div);
    (s.points = s.hidden = next), (s.peak = Math.max(s.peak ?? 0, next));
    return { state: s, change: { placing: false, win, delta, before, after, tags, guarded, promoted: rank(after) > rank(before), demoted: rank(after) < rank(before), tierUp: after.tier > before.tier, tierDown: after.tier < before.tier, points: next } };
  }

  // ------------------------------------------------ 이 브라우저의 기록
  const KEY = 'rank', PENDING = 'rank-open';
  /** 저장된 값이 깨졌거나 손으로 고쳐졌어도 화면이 멈추지 않게 하나씩 확인한다 */
  function sanitize(x) {
    const f = fresh();
    if (!x || typeof x !== 'object') return f;
    const int = (v, a, b, def) => (Number.isFinite(v) ? clamp(Math.round(v), a, b) : def), placed = int(x.placed, 0, PLACEMENTS, 0);
    return {
      points: placed >= PLACEMENTS ? int(x.points, 0, MAX_POINTS, f.hidden) : null, hidden: int(x.hidden, 0, MAX_POINTS, f.hidden), placed,
      wins: int(x.wins, 0, 1e6, 0), losses: int(x.losses, 0, 1e6, 0), streak: int(x.streak, -1e6, 1e6, 0), guard: !!x.guard, peak: x.peak === null || x.peak === undefined ? null : int(x.peak, 0, MAX_POINTS, null),
    };
  }
  let cache = null;
  const profile = () => (cache ||= sanitize(Store.get(KEY, null)));
  const save = (p) => (Store.set(KEY, (cache = sanitize(p))), cache);

  /** 상대에게 보내는 내 점수 */
  const card = () => { const p = profile(); return { points: p.points, rating: p.points === null ? p.hidden : p.points }; };
  /** 상대가 보낸 소개 (믿을 수 없는 값이라 다시 거른다) */
  function readCard(x) {
    const n = (v) => (Number.isFinite(v) ? clamp(Math.round(v), 0, MAX_POINTS) : null);
    return { name: Cloud.cleanName(x?.name) || '상대', points: n(x?.points), rating: n(x?.rating), k: Number.isInteger(x?.u) && x.u >= 0 && x.u < 5 ? x.u : 1, uid: /^[A-Za-z0-9]{10,128}$/.test(x?.uid) ? x.uid : null };
  }
  /** 사람을 못 만났을 때 AI 가 대신 나서는지: 배치 경기 중이거나 골드까지 */
  const botPlays = (p = profile()) => p.points === null || p.points < BOT_TOP;
  /** AI 의 소개. 티어는 나와 같게 두어 이기고 질 때 비슷한 상대만큼 움직인다 */
  const botCard = () => ({ ...card(), name: 'AI 그림자', k: Math.floor(Math.random() * 5), uid: null, bot: true });

  /** 끝난 한 판을 점수에 반영하고 바뀐 내용을 돌려준다 */
  function record({ win, foe = null, left = false }) {
    const { state, change } = apply(profile(), { win, foe: foe?.rating, left, bot: !!foe?.bot });
    Store.set(PENDING, null), save(state);
    return change;
  }
  /** 서버 없이 겨룰 때: 시작을 적어 둔다. 끝나기 전에 창을 닫으면 다음에 켤 때 패배로 처리한다 */
  const open = (foe) => Store.set(PENDING, { foe, at: Date.now() });
  function settleAbandoned() {
    const o = Store.get(PENDING, null);
    return o && typeof o === 'object' ? { foe: o.foe, change: record({ win: false, foe: o.foe, left: true }) } : null;
  }
  return { TIERS, TIER_SPAN, PLACEMENTS, BOT_TOP, RATING, rankOf, fresh, apply, sanitize, profile, save, card, readCard, botPlays, botCard, record, open, settleAbandoned };
})();
