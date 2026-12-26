// 거점과 포탈 (js/post.js)
#include "sim.hpp"

static double toPost(const Ent &u, const Post &q) { return hypotv(u.x - q.x, u.z - q.z); }

/** 세 거점의 점령도 */
void Sim::claim(double dt) {
  const PostRules &P = D.post;
  for (int i = 0; i < (int)posts.size(); i++) {
    Post &q = posts[i];
    int *n = q.n;
    n[0] = n[1] = 0;
    for (const Ent &u : units) if (u.alive && !u.hop && u.veil <= 0 && toPost(u, q) < q.r) n[u.p]++; // 은신한 유닛은 세지 않는다
    q.busy = n[0] > 0 && n[1] > 0;
    if (q.busy) continue;
    const int p = n[0] ? 0 : n[1] ? 1 : -1;
    if (p < 0) q.k = std::max(0.0, q.k - (100 / P.FADE) * dt);
    else {
      const double k = (100 / P.TAKE) * (1 + P.MORE * (std::min((double)n[p], P.MOST) - 1)) * dt;
      if (q.by != p && q.k > 0) q.k = std::max(0.0, q.k - k * 2); // 상대가 채운 만큼 먼저 걷어 낸다
      else if (q.own != p) {
        q.by = p, q.k += k;
        if (q.own == 1 - p && age - q.cry > P.CRY) q.cry = age, emit(Ev("siege")("i", i), 1 - p);
        if (q.k >= 100) emit(Ev("take")("i", i)("p", p)("o", q.own)("x", q.x)("z", q.z)), q.own = p, q.k = 0;
      }
    }
    if (q.k <= 0) q.by = -1;
  }
}
/** (x, z) 가 p 가 가진 거점 둘레라서 보이는지. 암전 때는 타워의 빛만큼만 */
bool Sim::watched(int p, double x, double z) const {
  const double r = dark > 0 ? RULE.TOWER_R : D.post.SEE;
  return std::any_of(posts.begin(), posts.end(), [&](const Post &q) { return q.own == p && hypotv(q.x - x, q.z - z) < r; });
}
/** 집의 포탈: 열린 포탈 안에 잠깐 서 있으면 그 거점으로 간다. 거점에서 집으로는 오지 못한다 */
void Sim::through(Ent &u, double dt) {
  int i = -1;
  if (!(u.stun > 0 || u.cast || u.dash || u.hop || u.flurry || !atHome(u)))
    for (int n = 0; n < 3 && i < 0; n++) if (posts[n].own == u.p && dist(u, D.doors[u.p][n]) < D.post.DOOR) i = n;
  if (i < 0 || i != u.gateTo) { u.gate = 0, u.gateTo = i; return; }
  if ((u.gate += dt) < D.post.WAIT) return;
  const Post &q = posts[i];
  const double x0 = r2(u.x), z0 = r2(u.z);
  const Pt to = g.free(q.x + (u.slot - 2) * 0.7, q.pz + 1.9);
  u.x = to.x, u.z = to.z, u.vx = u.vz = u.mx = u.mz = 0, u.navT = 0, u.gate = 0, u.gateTo = -1, u.want.reset(), u.yaw = 0;
  emit(Ev("warp")("id", u.id)("i", i)("x", u.x)("z", u.z)("x0", x0)("z0", z0));
}

// ------------------------------------------------ 유닛 AI 가 쓰는 것
/** 집에서 (x, z) 로 갈 때 지나면 훨씬 빠른 포탈. 없으면 -1 */
int Sim::door(int p, double x, double z) const {
  int best = -1;
  double bd = hypotv(x - spring(p), z) * 0.8 - 10;
  for (int i = 0; i < (int)posts.size(); i++) { const double d = hypotv(posts[i].x - x, posts[i].z - z); if (posts[i].own == p && d < bd) bd = d, best = i; }
  return best;
}
/** 거점을 맡을 유닛을 정한다: 비었거나, 빼앗겼거나, 빼앗기고 있는 곳으로 가까운 유닛이 간다 */
void Sim::assign(int p) {
  const Side &s = side[p];
  const double dir = p ? -1 : 1;
  for (Ent &u : units) if (u.p == p) u.duty = -1;
  if (s.guard >= 0) return;
  for (int i = 0; i < (int)posts.size(); i++) {
    const Post &q = posts[i];
    int foes = 0;
    for (const Ent &e : units) if (e.p != p && e.alive && sees(p, e) && toPost(e, q) < q.r + 4) foes++;
    if (q.own == p && q.k <= 0 && !q.n[1 - p]) continue;
    vector<std::pair<double, Ent *>> list;
    for (Ent &u : units) {
      if (u.p != p || !u.alive || u.flee || u.duty >= 0 || !(u.hp > u.max * 0.55) || s.hunts(u.slot) || (!bot[p] && held(u))) continue;
      const double d = (q.own == p && atHome(u) ? 8 : dir * u.x < -22 ? 99 : toPost(u, q)) + (u.lane == i ? 0 : 9);
      if (d < (q.own == 1 - p || foes ? 28 : 34)) list.emplace_back(d, &u);
    }
    std::stable_sort(list.begin(), list.end(), [](auto &a, auto &b) { return a.first < b.first; });
    if (foes <= (int)list.size()) for (int k = 0; k < std::min((int)list.size(), std::clamp(foes, 1, 3)); k++) list[k].second->duty = i;
  }
}
