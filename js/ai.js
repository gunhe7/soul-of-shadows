// 스스로 싸우는 유닛의 머리(Brain)와, 영혼을 대신 맡는 컴퓨터 상대(Bot).
// Brain 은 두 진영이 똑같이 쓴다. 낀 구슬에 따라 서는 자리가 달라진다: 철갑 가시와 중력 와류는 앞으로, 저격수와 황금 수확은 뒤로.
'use strict';
const Brain = {
  /** 한 걸음: 가끔 생각하고, 정한 대로 움직이며 때린다 */
  drive(S, u, dt) {
    if (u.think <= 0 || !u.want) {
      (u.think = 0.15 + S.rng() * 0.12), (u.want = Brain.think(S, u));
      if (!u.want.recall && !u.want.run && u.skT < S.age) Brain.skills(S, u, u.want);
      if (u.cast || u.dash || u.flurry) return S.move(u, dt, 0, 0);
    }
    const w = u.want, far = S.ranged(u), R0 = S.range(u);
    if (w.recall) { if (S.recall(u) || u.rec > 0) return S.move(u, dt, 0, 0); } else if (u.rec > 0) S.unrecall(u);
    let gx = w.gx, gz = w.gz;
    const e = S.ent(w.to), d = e && S.fair(u, e) ? dist(u, e) - e.r : 99, to = d < 99 ? Math.atan2(e.x - u.x, e.z - u.z) : 0;
    const open = d <= R0 && !S.walled(u, e); // 엄폐물 너머로 헛되이 때리지 않고 돌아서 다가간다
    if (open && u.wait <= 0 && !(u.veil > 0.4 && !e.unit) && (!w.flee || d < (far ? R0 * 0.8 : 1.6)) && (e.unit || u.ammo >= 2 || e.hp < S.power(u) * 1.1 || !Brain.close(S, u))) S.attack(u, Brain.lead(S, u, e, d), true);
    if (u.atk > 0 && !far && d < 99) u.way = dampAng(u.way, to, 5, dt); // 휘두르는 동안 칼끝을 조금만 고쳐 겨눈다
    const side = Brain.dodge(S, u), look = u.atk > 0 || u.face > 0 ? u.way : d < R0 + 1.2 && !w.flee ? to : null, turn = (y, k) => u.stun <= 0 && (u.yaw = dampAng(u.yaw, y, k, dt));
    if (side) (gx = u.x + side[0] * 2), (gz = u.z + side[1] * 2);
    // 칼이 닿으면 곁에 붙어 있는다. 달아나면 때리면서도 쫓아간다
    else if (!far && open && d <= R0 - 0.35 && !w.flee) return turn(look ?? to, 18), S.move(u, dt, 0, 0);
    const [mx, mz] = S.head(u, gx, gz, dt, w.stop || 0.35);
    if (look !== null) turn(look, 20);
    else if (Math.hypot(mx, mz) > 0.15 && u.root <= 0) turn(Math.atan2(mx, mz), 12);
    S.move(u, dt, mx, mz);
  },
  /** 움직이는 상대의 앞을 겨눈다. 솜씨가 낮으면 빗나간다 */
  lead(S, u, e, d) { // 기본 공격
    const K = KINDS[u.k], k = S.skill[u.p], t = K.hit / S.pace(u) + (S.ranged(u) ? Math.max(0, d - 0.5) / ((K.fly || 15) * (S.lv(u, 'sniper') ? 1.4 : 1)) : 0), m = e.tower ? 0 : Math.min(1, 0.45 + 0.3 * k);
    return Math.atan2(e.x + (e.mx || 0) * t * m - u.x, e.z + (e.mz || 0) * t * m - u.z) + (e.unit ? ((S.rng() - 0.5) * 0.36) / k : 0);
  },
  /** 적 유닛이 가까이 있는지. 그러면 미니언에게 마지막 한 발까지 쓰지는 않는다 */
  close(S, u) { return S.skill[u.p] > 0.7 && S.units.some((q) => q.p !== u.p && q.alive && dist(q, u) < 7.5 && S.sees(u.p, q)); },
  /** 곧게 날아오는 스킬을 옆으로 비킨다. 솜씨가 좋을수록 자주 */
  dodge(S, u) {
    if (u.dodge && u.dodge[2] > S.age) return u.dodge;
    u.dodge = null;
    const k = S.skill[u.p];
    for (const q of S.shots) {
      if (q.p === u.p || q.to !== undefined || q.home || (q.seen ||= {})[u.id]) continue;
      const sx = Math.sin(q.yaw), sz = Math.cos(q.yaw), dx = u.x - q.x, dz = u.z - q.z, a = dx * sx + dz * sz, o = dx * sz - dz * sx;
      if (a < 0 || a > 7 || Math.abs(o) > q.w + 0.9) continue;
      q.seen[u.id] = true;
      if (S.rng() > (q.main ? 0.32 : 0.45) * k) continue; // 기본 공격은 가끔만 비킨다
      const s = o >= 0 ? 1 : -1;
      return (u.dodge = [sz * s, -sx * s, S.age + 0.42]);
    }
    // 몬스터가 바닥에 예고한 자리에서 벗어난다
    for (const h of S.hazards) {
      const dx = u.x - h.x, dz = u.z - h.z, d = Math.hypot(dx, dz) || 0.01;
      if ((h.seen ||= {})[u.id] || d > h.r + 0.3 || h.t < 0.12) continue;
      const off = h.arc ? angDiff(h.yaw, Math.atan2(dx, dz)) : 0;
      if (h.arc && Math.abs(off) > h.arc + 0.12) continue;
      h.seen[u.id] = true;
      if (S.rng() > 0.55 * k) continue;
      const s = off >= 0 ? 1 : -1, [ox, oz] = h.arc && h.r > 4 ? [Math.cos(h.yaw) * s, -Math.sin(h.yaw) * s] : [dx / d, dz / d];
      return (u.dodge = [ox, oz, S.age + Math.min(h.t + 0.1, 0.8)]);
    }
    return null;
  },

  /** 다음에 향할 자리. 곧 무너질 다리 위라면 우선 벗어난다. 유령 질주는 짧은 틈을 곧장 건넌다 */
  route(S, u, gx, gz) {
    const g = S.g;
    (u.ngx = gx), (u.ngz = gz), (u.navT = 0.3 + S.rng() * 0.2), (u.ver = g.ver);
    const man = S.held(u) && !S.bot[u.p]; // 사람이 고른 길은 말리지 않는다
    if (S.nextOpen && !man && g.bad(u.x, u.z) && g.isle(u.x, u.z) < 0) return ([u.nx, u.nz] = g.free(u.x, u.z)), (u.via = true);
    if (S.drifts(u)) {
      const d = Math.hypot(gx - u.x, gz - u.z), n = Math.ceil(d / 0.6);
      let gap = 0, most = 0;
      for (let i = 1; i <= n; i++) (gap = g.on(u.x + ((gx - u.x) * i) / n, u.z + ((gz - u.z) * i) / n) ? 0 : gap + 0.6), (most = Math.max(most, gap));
      if (most < 11 && g.on(gx, gz)) return (u.nx = gx), (u.nz = gz), (u.via = false);
    }
    [u.nx, u.nz] = g.next(u.x, u.z, gx, gz) || g.slide(u.x, u.z, gx, gz); // 길이 끊겼으면 가장자리까지
    u.via = Math.hypot(u.nx - gx, u.nz - gz) > 0.05;
  },

  /** 어디로 가서 누구를 때릴지 */
  think(S, u) {
    const p = u.p, s = S.side[p], K = KINDS[u.k], st = S.stance(u), R0 = S.range(u), far = S.ranged(u), pw = S.power(u) * (1 + (S.lv(u, 'giant') ? 0.25 : 0)), dir = p ? -1 : 1;
    const hp = (u.hp + u.shield) / u.max, core = S.towers[p * 4 + 3], hx = S.spring(p), foes = [], small = [], big = [], wild = [], hunt = s.hunt.includes(u.slot);
    for (const e of S.foes(p)) {
      const d = dist(u, e);
      if (e.unit) { if (d < 12 && !e.hop && S.sees(p, e)) foes.push([e, d]); } else if (e.tower) { if (d < R0 + 7 && S.open(e)) big.push([e, d]); } else if (e.beast) { if (d < R0 + 8) wild.push([e, d]); } else if (d < R0 + 4.5) small.push([e, d]);
    }
    const force = (e) => (0.35 + (0.65 * e.hp) / e.max) * (1 + 0.075 * (e.lv - 1)) * (1 + 0.14 * e.o.reduce((a, o) => a + (ORBS[o.t].tier + 1) * 0.5 + o.l * 0.5, 0));
    const pals = S.units.filter((v) => v.p === p && v.alive && dist(v, u) < 8.5), mine = pals.reduce((a, v) => a + force(v), 0);
    const theirs = foes.reduce((a, [e, d]) => a + (d < 9.5 ? force(e) : 0), 0), edge = theirs ? mine / theirs : 9;
    const near = wild.reduce((a, [e, d]) => (e.to === u.id || d < 4.5 ? Math.min(a, d) : a), foes.reduce((a, [, d]) => Math.min(a, d), 99)), home = S.atHome(u);
    const soul = S.bot[p] && s.sel === u.slot, errand = s.errand && soul; // 컴퓨터 상대의 영혼: 막타가 금화가 되고, 구슬을 사러 다녀온다

    // 집합: 부름을 받으면 하던 일을 멈추고 영혼에게 달려간다. 칼을 든 유닛은 앞에, 던지는 유닛은 뒤에 선다
    const call = S.leader(u);
    let post = null;
    if (call) {
      const kin = S.units.filter((v) => v.p === p && v.slot !== s.sel && S.ranged(v) === far), a = (far ? -dir : dir) * (Math.PI / 2) + (kin.indexOf(u) - (kin.length - 1) / 2) * 1.15;
      post = S.g.free(call.x + Math.sin(a) * 2.2, call.z + Math.cos(a) * 2.2);
      if (dist(call, u) > 7) return { run: true, gx: post[0], gz: post[1], to: -1, stop: 0.6 };
    }

    // 집에서는 다 나을 때까지 쉰다
    if (home && !call && ((hp < 0.93 && s.guard !== core.id) || errand) && near > 9) return { gx: hx + dir * 1.2, gz: (u.slot - 2) * 1.3, to: -1, stop: 0.5 };

    // 물러설 때: 체력이 낮거나, 수에서 크게 밀린다. 앞라인일수록 오래 버틴다
    const low = clamp(0.42 - 0.12 * st - (S.lv(u, 'drain') ? 0.05 : 0) - (S.lv(u, 'will') && !u.willed ? 0.1 : 0), 0.18, 0.55) * (call ? 0.5 : 1);
    if (u.flee) {
      if (hp > 0.9 || (hp > 0.62 && near > 9 && u.calm > 4)) u.flee = false;
    } else if (hp < low && (near < 8.5 || hp < low * 0.8)) u.flee = true;
    const danger = S.peril(u, u.x, u.z);
    if (u.flee || errand) {
      const e = foes.sort((a, b) => a[1] - b[1])[0];
      // 아무도 쫓아오지 않으면 그 자리에서 귀환한다
      const shaky = S.nextOpen && S.g.bad(u.x, u.z) && S.g.isle(u.x, u.z) < 0;
      if (!danger && !shaky && !home && (near > 10.5 || (u.rec > RULE.RECALL * 0.6 && near > 7)) && u.calm > (u.rec > 0 ? 0 : 1.2) && !small.some(([m, d]) => d < 5.5 && m.p !== p) && Math.abs(u.x - hx) > 21) return { recall: true, gx: u.x, gz: u.z, to: -1 };
      let to = [hx, (u.slot - 2) * 1.1];
      if (!S.lv(u, 'ghost') && !S.g.linked(u, { x: to[0], z: to[1] })) {
        // 본진으로 가는 다리가 끊겼다: 이어진 내 타워로, 그것도 없으면 적에게서 멀리
        const t = S.towers.find((q) => q.alive && q.p === p && !q.core && S.g.linked(u, { x: q.x - dir * 2.4, z: q.z }));
        if (t) to = [t.x - dir * 2.4, t.z];
        else if (e) to = S.g.slide(u.x, u.z, u.x * 2 - e[0].x, u.z * 2 - e[0].z);
      }
      return { flee: true, gx: to[0], gz: to[1], to: e ? e[0].id : -1, stop: 0.6 };
    }
    // 타워를 함께 덮칠 만한지
    const dive = (t) => t && ((t.hp < t.max * 0.2 && pals.length >= 3) || (call && dist(call, t) < RULE.TOWER_R + 1) || (edge > 2 && pals.length >= 4 && hp > 0.6)) && S.open(t) && !(t.to === u.id && hp < 0.6);
    if (danger && !dive(danger)) {
      // 타워의 사거리 밖으로, 걸어갈 수 있는 가장 가까운 자리
      const e = foes.concat(small).filter(([, d]) => d < R0 + 0.3).sort((x, y) => x[1] - y[1])[0], R1 = RULE.TOWER_R + 1.6;
      let out = [hx, 0], bd = 1e9;
      for (let i = 0; i < 16; i++) {
        const x = danger.x + Math.sin((i * TAU) / 16) * R1, z = danger.z + Math.cos((i * TAU) / 16) * R1, d = Math.hypot(x - u.x, z - u.z) - dir * (danger.x - x) * 0.25;
        if (d < bd && !S.g.bad(x, z) && S.g.linked(u, { x, z })) (bd = d), (out = [x, z]);
      }
      return { gx: out[0], gz: out[1], to: e ? e[0].id : -1 };
    }

    // 맡을 길: 모이는 때면 모이고, 황금 수확은 끝까지 길에 남아 미니언을 거둔다
    const farm = S.lv(u, 'gold') && S.age < RULE.LATE, lane = s.focus >= 0 && !farm ? s.focus : u.lane;
    let goal = Brain.front(S, u, lane, far ? 2.9 - 1.9 * st : 1.3 - 1.7 * st);
    if (s.guard >= 0) {
      const t = S.ent(s.guard), rank = S.units.filter((v) => v.p === p && v.alive && !v.flee).sort((a, b) => dist(a, t) - dist(b, t)).indexOf(u);
      if (rank >= 0 && rank < (t.lane < 0 ? 5 : 3)) goal = [t.x + dir * (t.r + 1.3), t.z + (u.slot - 2) * 0.9];
    }
    if (hunt) goal = S.g.free(S.rift.x - dir * (far ? 5 : 2.6), S.rift.z + (u.slot - 2) * 1.1); // 균열로 간다
    if (post) goal = post;
    const drift = S.drifts(u), cut = (e) => !drift && !S.g.linked(u, e); // 걸어서 닿을 수 없는 자리

    // 때릴 상대 고르기
    let best = null, bs = 0.05;
    const reach = R0 + (far ? 2 : 3.6) + st * 0.8, rate = (e, v) => v > bs && ((bs = v), (best = e));
    // 투사체는 처음 닿은 적에게 맞는다: 앞을 막고 선 미니언이 있는지
    const shut = (e, d) => { if (S.walled(u, e)) return true; if (!far || d < 1) return false; const sx = (e.x - u.x) / d, sz = (e.z - u.z) / d; return small.some(([m]) => { if (m === e) return false; const mx = m.x - u.x, mz = m.z - u.z, a = mx * sx + mz * sz; return a > 0.2 && a < d - e.r && Math.abs(mx * sz - mz * sx) < m.r + 0.3; }); };
    const mark = call && S.age - call.foeT < 2.5 ? call.foe : -1; // 영혼이 때리고 있는 적
    const wise = clamp(S.skill[p] - 0.7), aimed = (e) => pals.reduce((a, v) => a + (v !== u && v.want?.to === e.id ? 1 : 0), 0); // 솜씨가 좋을수록 한 적을 함께 노리고, 밀리는 싸움을 피한다
    for (const [e, d] of foes) {
      if (d > reach + 1.5) continue;
      let v = 2.7 + (1 - e.hp / e.max) * 3.2 - d * 0.3 + st * 0.5 + (e.id === u.want?.to ? 0.5 : 0) + (KINDS[e.k].range ? 0.4 : 0) + clamp(edge - 1, -0.5, 1) * 0.8 + (e.stun > 0 || e.root > 0 ? 1 : 0);
      if (wise) v += wise * 0.8 * Math.min(3, aimed(e));
      const brave = 0.8 + 0.15 * wise;
      if (edge < brave && d > R0 + 0.5) v -= (brave - edge) * 9 * (1 - st * 0.35);
      if (e.inv > 0.2) v -= 3;
      if (S.atHome(e)) v -= 12; // 상대의 집까지 쫓아 들어가지 않는다
      const t = S.peril(u, mix(e.x, u.x, Math.min(1, (R0 * 0.8) / (d || 1))), mix(e.z, u.z, Math.min(1, (R0 * 0.8) / (d || 1))));
      if (t && !dive(t) && !(e.hp < pw * 1.6)) v -= 7;
      if (farm && !call) v -= 1.2;
      if (call) v += (mark === e.id ? 2.5 : 0) - (dist(e, call) > 9 ? 6 : 0); // 영혼이 때리는 적을 함께 때린다
      if (shut(e, d)) v -= 1.3;
      if (d > R0 + 0.4 && cut(e)) v -= 8;
      rate(e, v);
    }
    for (const [e, d] of small) {
      if (e.hp <= 0) continue;
      // 마지막 한 대를 노린다. 곧 쓰러뜨릴 수 있는 미니언이 있으면 헛손질을 아낀다
      const kill = e.hp <= pw * 1.02;
      let v = (kill ? 3.7 + (farm || soul ? 1.8 : 0) : 1.4 + (S.lv(u, 'chain') ? 0.4 : 0) - (e.hp < pw * 2 ? 0.7 : 0)) + (e.type === 2 ? 0.5 : 0) - d * 0.24;
      if ((d > R0 && (S.peril(u, e.x, e.z) || cut(e))) || (call && dist(e, call) > 6)) v -= 5;
      if (kill && shut(e, d)) v -= 1.6;
      rate(e, v);
    }
    for (const [e, d] of wild) { // 균열의 몬스터: 맡은 유닛이 잡고, 지나가던 유닛은 저를 노릴 때만 맞선다
      if (!(hunt || call || e.to === u.id || d <= R0)) continue;
      let v = 2.7 + (hunt ? 1.3 : 0) + (1 - e.hp / e.max) * 1.7 - d * 0.18;
      if (e.hp < pw * 3) v += 2.5; // 마지막 한 대가 모든 것을 가른다
      if (call) v += mark === e.id ? 2.5 : dist(e, call) > 9 ? -6 : 0;
      if (shut(e, d)) v -= 0.8;
      if (d > R0 + 0.4 && cut(e)) v = -1;
      rate(e, v);
    }
    for (const [e, d] of big) {
      const cover = S.covered(e), sg = S.lv(u, 'siege');
      let v = 2.8 + (cover ? 0.6 : 0) + (sg ? 1.6 : 0) + (e.core ? 1 : 0) + (1 - e.hp / e.max) * 1.8 - (near < 7 ? 0.8 : 0) - d * 0.06;
      if ((!cover && !dive(e)) || (d > R0 + 1 && cut({ x: e.x - dir * (e.r + 0.8), z: e.z }))) v = -1;
      else if (call) v += mark === e.id ? 2.5 : dist(e, call) > 9 ? -6 : 0;
      if (shut(e, d)) v -= 0.8;
      rate(e, v);
    }
    const strafe = Math.sin(S.age * 1.2 + u.wob) * (far ? 1.3 : 0.5);
    if (!best) return { gx: goal[0], gz: goal[1] + strafe * 0.5, to: -1, stop: 0.6 };

    // 설 자리: 던지는 유닛은 거리를 두고, 앞라인 구슬을 낀 유닛은 파고든다
    const d = dist(u, best) || 0.01, D = far ? (R0 + best.r) * clamp(0.88 - 0.28 * Math.max(0, st), 0.4, 0.92) : R0 * 0.6 + best.r;
    let gx = best.x + ((u.x - best.x) / d) * D - ((u.z - best.z) / d) * strafe, gz = best.z + ((u.z - best.z) / d) * D + ((u.x - best.x) / d) * strafe;
    if (far) {
      const m = foes.find(([e, q]) => !KINDS[e.k].range && q < 3.3 - st);
      if (m) (gx = u.x + (u.x - m[0].x) * 1.4 - dir * 1.5), (gz = u.z + (u.z - m[0].z) * 1.4);
    }
    if (S.lv(u, 'vortex') && u.vorT < 1.2 && foes.length > 1) {
      const c = foes.filter(([, q]) => q < 7);
      if (c.length) (gx = c.reduce((a, [e]) => a + e.x, 0) / c.length), (gz = c.reduce((a, [e]) => a + e.z, 0) / c.length);
    }
    if (S.walled(u, best)) (gx = best.x), (gz = best.z); // 엄폐물을 돌아서 간다
    const t = S.peril(u, gx, gz);
    if (t && !dive(t)) {
      const q = Math.hypot(u.x - t.x, u.z - t.z) || 1, R1 = RULE.TOWER_R + 1.2;
      if (dist(t, best) - best.r > R0 + 0.4) (gx = t.x + ((u.x - t.x) / q) * R1), (gz = t.z + ((u.z - t.z) / q) * R1);
    }
    // 섬 밖으로 물러서지는 않는다: 갈 수 있는 데까지만
    if (!drift && S.g.bad(gx, gz)) {
      if (far || d < R0 + 0.3) [gx, gz] = S.g.slide(u.x, u.z, gx, gz); else (gx = best.x), (gz = best.z);
    }
    return { gx, gz, to: best.id, stop: 0.3, edge };
  },

  /** 스킬을 쓸 만한 때인지 살펴 쓴다 */
  skills(S, u, w) {
    const p = u.p, k = S.skill[p], id = KINDS[u.k].id, has = (q) => u.sk[q] > 0 && u.cds[q] <= 0;
    if (u.stun > 0 || !SKILL_KEYS.some(has)) return;
    const foes = S.units.filter((e) => e.p !== p && S.fair(u, e) && !S.atHome(e) && dist(e, u) < 16).map((e) => [e, dist(e, u)]).sort((a, b) => a[1] - b[1]);
    const t0 = S.ent(w.to), hp = (u.hp + u.shield) / u.max, near = foes[0]?.[1] ?? 99, count = (r) => foes.filter(([, d]) => d < r).length, edge = w.edge ?? 1;
    const mobs = (x, z, r) => S.foes(p).filter((e) => !e.unit && !e.tower && Math.hypot(e.x - x, e.z - z) < r).length;
    const aim = t0 && (t0.unit || t0.beast) && S.fair(u, t0) && !S.walled(u, t0) ? t0 : foes.find(([e]) => !S.walled(u, e))?.[0], d = aim ? dist(aim, u) : 99, safe = aim && !S.peril(u, aim.x, aim.z), wave = u.lv >= 3 && hp > 0.35 && t0 && !t0.unit && !t0.tower;
    /** 움직이는 상대의 앞을 겨눈다. 솜씨가 낮으면 빗나간다 */
    const lead = (e, sp, wait) => { const t = wait + (sp ? dist(e, u) / sp : 0), m = Math.min(1, 0.35 + 0.4 * k), off = (S.rng() - 0.5) * 1.5 / k; return { x: e.x + (e.mx || 0) * t * m + off, z: e.z + (e.mz || 0) * t * m + off * (S.rng() < 0.5 ? 1 : -1), id: e.id }; };
    const away = { x: w.gx, z: w.gz }, use = (q, at = {}) => { const r = S.cast(u, q, at); if (r === true) u.skT = S.age + (0.25 + S.rng() * 0.5) / k; return r === true; };
    if (S.rng() > 0.3 + 0.35 * k) return;
    switch (id) {
      case 'guard':
        if (has('r') && (count(4) >= 2 || (d < 3.4 && aim.hp < aim.max * 0.45)) && edge > 0.5 && use('r')) return;
        if (has('q') && w.flee) { if (near < 4) use('q', away); return; }
        if (has('q') && aim && d < 5.4 && (edge > 0.9 || hp < 0.5) && safe && use('q', lead(aim, 17, 0.1))) return;
        if (has('q') && wave && !aim && dist(t0, u) < 4 && mobs(t0.x, t0.z, 1.8) >= 3) use('q', t0);
        return;
      case 'blade':
        if (has('r') && aim && d < 6.6 && aim.hp < aim.max * 0.62 && edge > 0.7 && !w.flee && use('r', lead(aim, 24, 0.12))) return;
        if (w.flee) { if (has('q') && near < 5) use('q', away); return; }
        if (has('q') && ((aim && d < 4.8 && safe && edge > 0.75) || (wave && dist(t0, u) < 4 && mobs(t0.x, t0.z, 1.6) >= 3))) use('q', aim && d < 4.8 ? lead(aim, 21, 0.06) : t0);
        return;
      case 'mage':
        if (has('r') && aim && d < 13 && !w.flee && (aim.hp < aim.max * 0.5 || S.strip(u, Math.atan2(aim.x - u.x, aim.z - u.z), 14, 1.15).filter((e) => e.unit).length > 1) && use('r', lead(aim, 0, 0.62))) return;
        if (has('q') && aim && d < 8.4 && use('q', lead(aim, 0, 0.85))) return;
        if (has('q') && wave && u.lv >= 4 && mobs(t0.x, t0.z, 2.2) >= 4) use('q', t0);
        return;
      case 'star':
        if (has('r') && aim && d < 15 && aim.hp < aim.max * 0.5 && use('r', lead(aim, 19, 0.45))) return;
        if (has('q') && aim && d < 8.6 && use('q', lead(aim, 15, 0.2))) return;
        if (has('q') && wave && u.lv >= 3 && S.strip(u, Math.atan2(t0.x - u.x, t0.z - u.z), 9, 0.6).length >= 3) use('q', t0);
        return;
      default:
        if (has('r') && aim && d < 6.2 && (aim.hp < aim.max * 0.42 || aim.hp < (S.vals(u, 'r').d + (aim.max - aim.hp) * 0.25) * 1.15) && use('r', lead(aim, 20, 0.18))) return;
        if (w.flee) { if (has('q') && near < 6) use('q', away); return; }
        if (has('q') && aim && d < 6 && safe && edge > 0.85 && (aim.hp < aim.max * 0.8 || edge > 1.4) && use('q', { x: aim.x - Math.sin(aim.yaw) * 1.1, z: aim.z - Math.cos(aim.yaw) * 1.1 })) return;
        if (has('q') && wave && !aim && dist(t0, u) < 5 && mobs(t0.x, t0.z, 1.6) >= 3) use('q', t0);
    }
  },
  /** 컴퓨터 상대의 영혼만 쓰는 주문 */
  spells(S, p) {
    const s = S.side[p], u = S.unit(p, s.sel), w = u.want;
    if (s.fly > 0 || !u.alive || !w || S.rng() > 0.05 * S.skill[p]) return;
    const hp = u.hp / u.max, ready = (id) => s.spell[SPELL[id]] <= 0, use = (id, at = {}) => S.act(p, { t: 'spell', i: SPELL[id], x: at.x, z: at.z });
    const near = S.units.filter((q) => q.p !== p && q.alive && S.sees(p, q) && dist(q, u) < 9).sort((a, b) => dist(a, u) - dist(b, u)), e = near[0];
    // 회복: 싸우다 많이 다쳤을 때. 점멸: 달아나는데 상대가 바짝 붙었거나, 곧 쓰러질 상대가 조금 멀 때
    if (ready('heal') && e && hp < 0.42) return use('heal');
    if (ready('flash') && e && S.rng() < 0.35) {
      const d = dist(e, u), far = S.range(u);
      if (w.flee && hp < 0.35 && d < 4.5) return use('flash', { x: w.gx, z: w.gz });
      if (!w.flee && hp > 0.5 && near.length < 3 && e.hp < S.power(u) * 1.6 && d > far + 1 && d < far + 4.4 && !S.peril(u, e.x, e.z)) return use('flash', e);
    }
    // 집합: 싸움이 붙었거나, 본진 타워를 칠 수 있거나, 내 본진이 위태로울 때
    if (!ready('rally') || hp < 0.55 || w.flee) return;
    const pals = S.units.filter((q) => q.p === p && q.alive && q !== u), far = pals.filter((q) => dist(q, u) > 9).length, foes = S.units.filter((q) => q.p !== p && q.alive && S.sees(p, q) && dist(q, u) < 11).length;
    const core = S.towers[(1 - p) * 4 + 3], own = S.towers[p * 4 + 3];
    if (pals.length >= 3 && far >= 2 && (foes >= 2 || (S.open(core) && dist(core, u) < 16) || (s.guard === own.id && dist(own, u) < 18))) use('rally');
  },

  /** 길의 앞자리: 가장 앞선 아군 미니언의 뒤(back)만큼. 미니언이 없으면 내 타워 곁 */
  front(S, u, lane, back) {
    const dir = u.p ? -1 : 1, f = S.flow(u.p, lane), off = (u.slot % 3) - 1;
    let m = null, bd = 1e8;
    for (const q of S.minions) if (q.p === u.p && q.lane === lane && q.type !== 3) { const d = S.g.far(f, q.x, q.z); if (d < bd) (bd = d), (m = q); }
    if (m && Math.abs(m.x) < HOME_X - 11) return S.g.slide(m.x, m.z, m.x - Math.sin(m.yaw) * back + Math.cos(m.yaw) * off * 0.9, m.z - Math.cos(m.yaw) * back - Math.sin(m.yaw) * off * 0.9);
    const t = S.towers.find((q) => q.p === u.p && q.lane === lane);
    if (t.alive) return S.g.free(t.x + dir * (2.6 - back * 0.4), t.z + off * 1.7);
    const c = S.towers[u.p * 4 + 3];
    return S.g.free(c.x + dir * 5, c.z + (lane - 1) * 3 + off);
  },
};

// ---------------------------------------------------------------- 컴퓨터 상대
/** wait 한 번 생각하는 시간, skill 유닛들의 손 빠르기와 협공, wits 구슬을 알맞게 끼우는 정도, might 유닛의 피해에 곱하는 값 */
const AI_LEVEL = {
  쉬움: { wait: 1.6, skill: 0.4, wits: 0.2, might: 0.85 },
  보통: { wait: 0.8, skill: 1, wits: 0.75, might: 1 },
  어려움: { wait: 0.4, skill: 1.7, wits: 1, might: 1.12 },
};
/** 구슬마다 어울리는 유닛: [세라포트, 블레이드러너, 아카르칸, 스타스톰, 섀도우스트라이커] */
const FIT = {
  chain: [0.9, 1.05, 1, 1.25, 1.2], giant: [0.8, 1, 0.9, 1.2, 1.2], bounce: [0.7, 0.9, 1.1, 1.35, 0.9], heat: [0.8, 1.05, 0.8, 1.3, 1.25], sniper: [0.4, 0.5, 1.3, 1.35, 0.4],
  shade: [0.8, 1.15, 0.6, 0.6, 1.45], rush: [0.7, 1.1, 0.9, 1.1, 1.2], ghost: [0.8, 0.9, 0.7, 0.8, 1], leap: [0.8, 0.9, 1.15, 1.1, 1.05], thorn: [1.45, 1.2, 0.7, 0.7, 0.9],
  drain: [1.05, 1.25, 1, 1.05, 1.15], ward: [1.2, 1, 1, 1, 0.9], will: [1.3, 1.2, 0.9, 0.9, 1.1], frost: [0.9, 1.05, 0.95, 1.3, 1.1], vortex: [1.45, 1.1, 0.4, 0.4, 0.7],
  push: [1.2, 1.05, 0.9, 1, 0.8], hush: [0.9, 1, 1, 1.1, 1.1], siege: [0.8, 1.05, 1, 1.25, 1.1], gold: [0.6, 0.8, 1.15, 1.25, 0.9], clone: [1.1, 1.1, 0.9, 1, 1],
};
const orbWorth = (t, l, k) => [1, 1.35, 1.9][ORBS[t].tier] * (1 + 0.5 * (l - 1)) * FIT[t][k];

class Bot {
  constructor(p, level = '보통', rng = Math.random) {
    this.p = p, this.rng = rng, this.k = AI_LEVEL[level] || AI_LEVEL.보통;
    this.readyIn = 1.5 + rng() * 2.5, this.wait = 0.6, this.done = false, this.taste = rng() * 9, this.out = false;
  }
  /** 규칙에 자리를 잡는다: 이 쪽의 영혼은 컴퓨터가 움직인다 */
  join(sim) { (this.sim = sim), (sim.bot[this.p] = true), (sim.skill[this.p] = this.k.skill), (sim.might[this.p] = this.k.might); }
  /** @returns {{ arrange?: object, acts: object[] }} */
  think(v, dt) {
    const acts = [];
    if (v.ph === 'prep') {
      if (this.done || (this.readyIn -= dt) > 0) return { acts };
      this.done = true;
      return { arrange: { sel: Math.floor(this.rng() * RULE.TEAM), ready: true }, acts };
    }
    if (v.ph !== 'fight') return { acts };
    Brain.spells(this.sim, this.p);
    if ((this.wait -= dt) > 0) return { acts };
    this.wait = this.k.wait * (0.7 + this.rng() * 0.6);
    const a = this.choose(v), M = v.me, me = v.u[this.p * RULE.TEAM + M.sel];
    // 금화가 넉넉히 모이면 집에 다녀온다. 할 일을 마치면 다시 나선다
    const on = M.shop ? !!a : M.gold >= M.cost * (me.hp > me.max * 0.5 ? 1.6 : 1.05) || (this.out && M.gold >= M.cost);
    if (on !== this.out) (this.out = on), acts.push({ t: 'errand', on });
    if (M.shop && a) acts.push(a);
    const to = this.flit(v);
    if (to >= 0) acts.push({ t: 'soul', i: to });
    return { acts };
  }
  /** 영혼을 옮길 유닛의 자리. 옮길 까닭이 없으면 -1 */
  flit(v) {
    const M = v.me, team = v.u.slice(this.p * RULE.TEAM, this.p * RULE.TEAM + RULE.TEAM), me = team[M.sel], live = team.filter((u) => u.alive && u.slot !== M.sel);
    if (M.fly > 0 || !live.length || (me.alive && M.so > 0)) return -1;
    const home = M.gold >= M.cost && !M.shop ? live.find((u) => Math.hypot(u.x - this.sim.spring(this.p), u.z) < RULE.HOME_R) : null; // 뽑을 돈이 있고 마침 집에 있는 아군
    if (home) return home.slot;
    const best = live.sort((a, b) => b.hp / b.max + b.lv * 0.08 - a.hp / a.max - a.lv * 0.08)[0];
    if (!me.alive || (me.hp < me.max * 0.25 && !M.shop && best.hp > best.max * 0.6)) return best.slot;
    return me.o.length < RULE.SLOTS && live.length === RULE.TEAM - 1 && live.every((u) => u.o.length >= RULE.SLOTS) ? best.slot : -1; // 남은 자리가 제 몸뿐이면 비켜 준다
  }
  choose(v) {
    const W = v.me.bag, mine = v.u.slice(this.p * RULE.TEAM, this.p * RULE.TEAM + RULE.TEAM), noise = (t, k) => (1 - this.k.wits) * ((ORB_IDS.indexOf(t) * 7.31 + k * 3.77 + this.taste) % 1) * 2; // 솜씨가 낮을수록 취향대로 고른다
    const mixed = v.fx[4] > 0; // 영혼 혼선 동안에는 끼울 수 없다
    // 주머니 안의 합성
    for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) if (W[i][0] === W[j][0] && W[i][1] === W[j][1] && W[i][1] < RULE.LEVEL) return { t: 'merge', b: i };
    // 가장 이득인 장착
    let best = null, bs = 0.28;
    W.forEach((o, i) => {
      if (mixed) return;
      for (const u of mine) {
        if (u.slot === v.me.sel) continue;
        const same = u.o.find((x) => x[0] === o[0]);
        let g, n = -1;
        if (same) g = same[1] === o[1] && o[1] < RULE.LEVEL ? orbWorth(o[0], o[1] + 1, u.slot) - orbWorth(o[0], o[1], u.slot) + 0.35 : same[1] < o[1] ? 0.5 : -1;
        else if (u.o.length < RULE.SLOTS) g = orbWorth(o[0], o[1], u.slot);
        else {
          // 지금 낀 것 가운데 가장 덜 아쉬운 것과 견준다. 바꿀 때마다 반드시 나아지므로 같은 구슬을 되풀이해 맞바꾸지 않는다
          const like = (x) => orbWorth(x[0], x[1], u.slot) + noise(x[0], u.slot);
          n = u.o.map((x, k) => [like(x), k]).sort((a, b) => a[0] - b[0])[0][1];
          g = like(o) - like(u.o[n]) - 0.15;
        }
        if (g > 0 && (same || n < 0)) g += noise(o[0], u.slot);
        if (g > bs) (bs = g), (best = { i, slot: u.slot, n });
      }
    });
    if (best) return { t: 'equip', b: best.i, i: best.slot, n: best.n };
    if (v.me.gold >= v.me.cost && W.length < RULE.BAG) return { t: 'draw' };
    if (!mixed && W.length >= RULE.BAG && v.me.gold >= v.me.cost) return { t: 'sell', b: W.map((o, k) => [(ORBS[o[0]].tier + 1) * o[1], k]).sort((a, b) => a[0] - b[0])[0][1] };
    return null;
  }
}
