// 거점: 가운데 세 대륙에 하나씩 있다. 안에 서서 점령도를 100%까지 채우면 그 편의 것이 된다.
// 가진 편에게는 거점에 포탈이 솟고, 집에서 그 거점으로 순간이동할 수 있으며, 거점 둘레가 늘 보인다. 규칙만 있다 (그리는 일은 view.js).
//
// 점령도: 한 편만 안에 있으면 찬다. 두 편이 함께 있으면 멈춘다. 상대가 채워 둔 것은 먼저 걷어 내야 한다. 아무도 없으면 천천히 빠진다.
// 이미 주인이 있는 거점은 상대가 100%를 채우는 순간에 넘어간다
'use strict';
const POST = { TAKE: 10, MORE: 0.5, MOST: 3, FADE: 20, SEE: 13, DOOR: 1.05, WAIT: 1, CRY: 14 }; // TAKE 혼자 채우는 시간, MORE 한 명 더 있을 때 빨라지는 정도, MOST 함께 셈하는 유닛, FADE 저절로 다 빠지는 시간, SEE 보이는 거리, DOOR 집의 포탈에 들어선 거리, WAIT 포탈에 서 있는 시간

Object.assign(Sim.prototype, {
  /** 세 거점의 점령도 */
  claim(dt) {
    this.posts.forEach((q, i) => {
      const n = (q.n = [0, 0]);
      for (const u of this.units) if (u.alive && !u.hop && u.veil <= 0 && dist(u, q) < q.r) n[u.p]++; // 은신한 유닛은 세지 않는다
      q.busy = n[0] > 0 && n[1] > 0;
      if (q.busy) return;
      const p = n[0] ? 0 : n[1] ? 1 : -1;
      if (p < 0) q.k = Math.max(0, q.k - (100 / POST.FADE) * dt);
      else {
        const k = (100 / POST.TAKE) * (1 + POST.MORE * (Math.min(n[p], POST.MOST) - 1)) * dt;
        if (q.by !== p && q.k > 0) q.k = Math.max(0, q.k - k * 2); // 상대가 채운 만큼 먼저 걷어 낸다
        else if (q.own !== p) {
          (q.by = p), (q.k += k);
          if (q.own === 1 - p && this.age - q.cry > POST.CRY) (q.cry = this.age), this.emit({ k: 'siege', i }, 1 - p);
          if (q.k >= 100) this.emit({ k: 'take', i, p, o: q.own, x: q.x, z: q.z }), (q.own = p), (q.k = 0);
        }
      }
      if (q.k <= 0) q.by = -1;
    });
  },
  /** (x, z) 가 p 가 가진 거점 둘레라서 보이는지. 암전 때는 타워의 빛만큼만 */
  watched(p, x, z) { const r = this.dark > 0 ? RULE.TOWER_R : POST.SEE; return this.posts.some((q) => q.own === p && Math.hypot(q.x - x, q.z - z) < r); },
  /** 집의 포탈: 열린 포탈 안에 잠깐 서 있으면 그 거점으로 간다. 거점에서 집으로는 오지 못한다 */
  through(u, dt) {
    const i = u.stun > 0 || u.cast || u.dash || u.hop || u.flurry || !this.atHome(u) ? -1 : DOORS[u.p].findIndex((d, n) => this.posts[n].own === u.p && dist(u, d) < POST.DOOR);
    if (i < 0 || i !== u.gateTo) return void ((u.gate = 0), (u.gateTo = i));
    if ((u.gate += dt) < POST.WAIT) return;
    const q = this.posts[i], x0 = r2(u.x), z0 = r2(u.z);
    [u.x, u.z] = this.g.free(q.x + (u.slot - 2) * 0.7, q.pz + 1.9);
    Object.assign(u, { vx: 0, vz: 0, mx: 0, mz: 0, navT: 0, gate: 0, gateTo: -1, want: null, yaw: 0 });
    this.emit({ k: 'warp', id: u.id, i, x: u.x, z: u.z, x0, z0 });
  },

  // ------------------------------------------------ 유닛 AI 가 쓰는 것
  /** 집에서 (x, z) 로 갈 때 지나면 훨씬 빠른 포탈. 없으면 -1 */
  door(p, x, z) {
    let best = -1, bd = Math.hypot(x - this.spring(p), z) * 0.8 - 10;
    this.posts.forEach((q, i) => { const d = Math.hypot(q.x - x, q.z - z); if (q.own === p && d < bd) (bd = d), (best = i); });
    return best;
  },
  /** 거점을 맡을 유닛을 정한다: 비었거나, 빼앗겼거나, 빼앗기고 있는 곳으로 가까운 유닛이 간다 */
  assign(p) {
    const s = this.side[p], dir = p ? -1 : 1, team = this.units.filter((u) => u.p === p);
    for (const u of team) u.duty = -1;
    if (s.guard >= 0) return;
    this.posts.forEach((q, i) => {
      const foes = this.units.filter((e) => e.p !== p && e.alive && this.sees(p, e) && dist(e, q) < q.r + 4).length;
      if (q.own === p && q.k <= 0 && !q.n[1 - p]) return;
      const list = team.filter((u) => u.alive && !u.flee && u.duty < 0 && u.hp > u.max * 0.55 && !s.hunt.includes(u.slot) && (this.bot[p] || !this.held(u)))
        .map((u) => [u, (q.own === p && this.atHome(u) ? 8 : dir * u.x < -22 ? 99 : dist(u, q)) + (u.lane === i ? 0 : 9)]).filter(([, d]) => d < (q.own === 1 - p || foes ? 28 : 34)).sort((a, b) => a[1] - b[1]);
      if (foes <= list.length) for (const [u] of list.slice(0, clamp(foes, 1, 3))) u.duty = i;
    });
  },
});
