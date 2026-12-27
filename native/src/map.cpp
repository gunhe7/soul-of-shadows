#include <mutex>
#include "map.hpp"

static double sq(double x) { return x * x; }
static double sgn(double x) { return x > 0 ? 1 : x < 0 ? -1 : 0; }

Way laneAt(int p, int lane, double s) {
  const Lane &L = D.lanes[lane];
  const double d = p ? -1 : 1;
  size_t i = 1;
  while (i < L.pts.size() - 1 && L.far[i] < s) i++;
  const Pt a = L.pts[i - 1], b = L.pts[i];
  const double l = L.far[i] - L.far[i - 1], k = clampd((s - L.far[i - 1]) / l);
  return {d * mix(a.x, b.x, k), mix(a.z, b.z, k), (d * (b.x - a.x)) / l, (b.z - a.z) / l};
}
Pt laneOf(int p, int lane, double x, double z) {
  const Lane &Q = D.lanes[lane];
  const double X = p ? -x : x;
  double s = 0, off = 1e9;
  for (size_t i = 1; i < Q.pts.size(); i++) {
    const double x0 = Q.pts[i - 1].x, z0 = Q.pts[i - 1].z, L = Q.far[i] - Q.far[i - 1], dx = (Q.pts[i].x - x0) / L, dz = (Q.pts[i].z - z0) / L, t = clampd((X - x0) * dx + (z - z0) * dz, 0, L), d = hypotv(X - x0 - dx * t, z - z0 - dz * t);
    if (d < off) off = d, s = Q.far[i - 1] + t;
  }
  return {s, off};
}
double wallAt(double x0, double z0, double x1, double z1, double pad) {
  const double dx = x1 - x0, dz = z1 - z0, lx = std::min(x0, x1) - 2, hx = std::max(x0, x1) + 2, lz = std::min(z0, z1) - 2, hz = std::max(z0, z1) + 2, a = dx * dx + dz * dz;
  const auto off = [&](double x, double z) { return x < lx || x > hx || z < lz || z > hz; };
  double best = 2;
  for (const Round &o : D.obstacles) {
    if (off(o.x, o.z)) continue;
    const double fx = x0 - o.x, fz = z0 - o.z, r = o.r + pad, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, d = b * b - a * c;
    if (b >= 0 || d < 0) continue; // 멀어지거나 비껴간다
    best = std::min(best, c <= 0 ? 0 : (-b - std::sqrt(d)) / a);
  }
  for (const Wall &w : D.walls) {
    if (off(w.x, w.z)) continue;
    double t0 = 0, t1 = 1;
    const double q[2][3] = {{x0 - w.x, dx, w.hw + pad}, {z0 - w.z, dz, w.hd + pad}};
    for (const auto &[p, d, h] : q) {
      if (std::fabs(d) < 1e-9) { if (std::fabs(p) > h) t0 = 9; continue; }
      t0 = std::max(t0, (-sgn(d) * h - p) / d), t1 = std::min(t1, (sgn(d) * h - p) / d);
    }
    if (t0 <= t1) best = std::min(best, t0);
  }
  return best > 1 ? 2 : best;
}

int Ground::NX, Ground::NZ;
vector<u8> Ground::block;
Ground::Ground() {
  static std::once_flag once; // 끝난 대전을 다른 가닥에서 되짚는 동안 새 대전이 열릴 수 있다
  std::call_once(once, [] {
    NX = (int)std::ceil((D.hw * 2) / S), NZ = (int)std::ceil((D.hd * 2) / S);
    vector<u8> b(NX * NZ);
    for (int c = 0; c < NX * NZ; c++) b[c] = shut(cx(c % NX), cz(c / NX));
    block = std::move(b);
  });
  from.resize(NX * NZ), que.resize(NX * NZ);
}
bool Ground::on(double x, double z, double m) {
  for (const Isle &s : D.isles) if (sq(x - s.x) + sq(z - s.z) < sq(s.r - m)) return true;
  for (const Bridge &b : D.bridges) {
    const double px = x - b.x0, pz = z - b.z0, t = px * b.dx + pz * b.dz;
    if (t > -0.2 && t < b.len + 0.2 && std::fabs(px * b.dz - pz * b.dx) < D.BRIDGE_W - m) return true;
  }
  return false;
}
bool Ground::shut(double x, double z, double p) {
  if (!on(x, z, 0.62)) return true;
  for (const Wall &r : D.walls) if (std::fabs(x - r.x) < r.hw + p && std::fabs(z - r.z) < r.hd + p) return true;
  for (const Round &o : D.obstacles) if (sq(x - o.x) + sq(z - o.z) < sq(o.r + p)) return true;
  for (const TowerSpot &o : D.towers) if (sq(x - o.x) + sq(z - o.z) < sq(o.r + p)) return true;
  return false;
}
bool Ground::keep(double &ux, double &uz, double m) {
  if (on(ux, uz, m)) return false;
  double bd = 1e9, bx = ux, bz = uz;
  for (const Isle &s : D.isles) {
    double dx = ux - s.x, dz = uz - s.z, d = hypotv(dx, dz);
    if (!d) d = 1e-6;
    const double k = std::min(1.0, (s.r - m) / d), e = d - (s.r - m);
    if (e < bd) bd = e, bx = s.x + dx * k, bz = s.z + dz * k;
  }
  for (const Bridge &b : D.bridges) {
    const double px = ux - b.x0, pz = uz - b.z0, t = clampd(px * b.dx + pz * b.dz, 0, b.len), o = clampd(px * b.dz - pz * b.dx, m - D.BRIDGE_W, D.BRIDGE_W - m);
    const double x = b.x0 + b.dx * t + b.dz * o, z = b.z0 + b.dz * t - b.dx * o, e = hypotv(ux - x, uz - z);
    if (e < bd) bd = e, bx = x, bz = z;
  }
  ux = bx, uz = bz;
  return true;
}
int Ground::cellAt(double x, double z) { return (int)clampd(std::floor((z + D.hd) / S), 0, NZ - 1) * NX + (int)clampd(std::floor((x + D.hw) / S), 0, NX - 1); }
bool Ground::clear(double x, double z, double gx, double gz) {
  const double d = hypotv(gx - x, gz - z), n = std::ceil(d / 0.4);
  for (int i = 1; i < n; i++) if (bad(x + ((gx - x) * i) / n, z + ((gz - z) * i) / n)) return false;
  return true;
}
Pt Ground::slide(double x, double z, double gx, double gz) {
  const double d = hypotv(gx - x, gz - z), n = std::ceil(d / 0.35);
  double k = 0;
  for (int i = 1; i <= n; i++) { if (bad(x + ((gx - x) * i) / n, z + ((gz - z) * i) / n)) break; k = i / n; }
  return {x + (gx - x) * k, z + (gz - z) * k};
}
Pt Ground::land(double x, double z, double gx, double gz) {
  const double n = std::ceil(hypotv(gx - x, gz - z) / 0.35);
  double k = 0;
  for (int i = 1; i <= n && on(x + ((gx - x) * i) / n, z + ((gz - z) * i) / n, 0.5); i++) k = i / n;
  return free(x + (gx - x) * k, z + (gz - z) * k);
}
int Ground::cell(double x, double z) {
  const int c = cellAt(x, z);
  if (!block[c]) return c;
  const int i = c % NX, j = c / NX;
  int best = c;
  double bd = 1e9;
  for (int r = 1; r < 9 && bd > 1e8; r++)
    for (int b = -r; b <= r; b++)
      for (int a = -r; a <= r; a++) {
        const int p = i + a, q = j + b;
        if (p < 0 || q < 0 || p >= NX || q >= NZ || block[q * NX + p]) continue;
        const double d = sq(cx(p) - x) + sq(cz(q) - z);
        if (d < bd) bd = d, best = q * NX + p;
      }
  return best;
}
Pt Ground::free(double x, double z) {
  if (!bad(x, z)) return {x, z};
  const int c = cell(x, z);
  return {cx(c % NX), cz(c / NX)};
}
/** s 칸에서 물이 번지듯 모든 칸의 다음 칸을 적는다. e 에 닿으면 그만둔다 */
void Ground::spread(int s, int e) {
  static const int DX[] = {1, -1, 0, 0, 1, 1, -1, -1}, DZ[] = {0, 0, 1, -1, 1, -1, 1, -1};
  std::fill(from.begin(), from.end(), -1);
  int h = 0, t = 0;
  que[t++] = s, from[s] = s;
  while (h < t && (e < 0 || from[e] < 0)) {
    const int c = que[h++], i = c % NX, j = c / NX;
    for (int n = 0; n < 8; n++) {
      const int a = DX[n], b = DZ[n], p = i + a, q = j + b, k = q * NX + p;
      if (p < 0 || q < 0 || p >= NX || q >= NZ || from[k] >= 0 || block[k] || (a && b && (block[j * NX + p] || block[q * NX + i]))) continue;
      from[k] = c, que[t++] = k;
    }
  }
}
Pt Ground::next(double x, double z, double gx, double gz) {
  if (clear(x, z, gx, gz) && !bad(gx, gz)) return {gx, gz};
  const int s = cell(gx, gz), e = cell(x, z);
  const auto at = [](int c) { return Pt{cx(c % NX), cz(c / NX)}; };
  if (s == e) return at(s);
  spread(s, e);
  if (from[e] < 0) return at(e);
  // 눈에 보이는 가장 먼 자리까지 곧장
  int c = e;
  Pt best = at(from[e]);
  for (int n = 0; n < 48 && c != s; n++) {
    c = from[c];
    const Pt p = at(c);
    if (!clear(x, z, p.x, p.z)) break;
    best = p;
  }
  return best;
}
