// 자세(손, 발, 허리, 가슴의 자리)를 적으면 팔꿈치와 무릎은 스스로 굽는다. 달릴 때 짚은 발은 땅에서 미끄러지지 않고, 몸은 나아가고 도는 쪽으로 쏠린다. 공격은 크게 감았다가 허리, 가슴, 손의 차례로 풀린다.
#include "motion.hpp"

using std::abs, std::atan2, std::cos, std::max, std::min, std::sin, std::sqrt;

Art A;
static double roll() { // xorshift
  static uint64_t s = 0x9E3779B97F4A7C15ull ^ (uint64_t)std::hash<string>()(std::to_string((uintptr_t)&s)) ^ (uint64_t)clock();
  s ^= s << 13, s ^= s >> 7, s ^= s << 17;
  return (double)(s >> 11) / 9007199254740992.0;
}
double (*dice)() = roll;

// ------------------------------------------------ 표 읽기
static Pose pose(const Json &j) { Pose p{}; for (int i = 0; i < NP; i++) p[i] = j[i].n(); return p; }
void Art::load(const Json &j) {
  for (const Json &f : j["FLAMES"].arr) flames.push_back({f["x"].n(), f["y"].n(), f["z"].n(), f["s"].n(), f["k"].n(), f["r"].n(), f["p"].i()});
  for (const Json &l : j["LAMPS"].arr) lamps.push_back({l[0].n(), l[1].n(), l[2].n(), l[3].n(), (bool)l[4]});
  for (const Json &o : j["SHOP"]["orbs"].arr) shop.push_back({o[0].n(), o[1].n(), o[2].n(), o[3].n(), o[4].i()});
  for (const Json &o : j["SHOP"]["keeper"].arr) keepers.push_back({o[0].n(), o[1].n(), o[2].n(), o[3].n(), false});
  for (int i = 0; i < 2; i++) statues[i] = j["STATUES"][i].v3();
  gate = j["GATE_AT"].v3();
  for (const Json &h : j["HEROES_AT"].arr) heroes.push_back({h["x"].n(), h["y"].n(), h["z"].n(), h["p"].i(), h["k"].i(), h["yaw"].n()});
  for (const Json &w : j["WOODS"].arr) woods.push_back({w[0].i(), w[1].n(), w[2].n(), w[3].n(), w[4].n(), w[5].n(), w[6].v3(), w[7].n()});
  for (size_t i = 0; i < j["WOOD_KIT"].arr.size(); i++) kit.push_back({j["WOOD_KIT"][i].str, j["WOOD_BALL"][i][0].n(), j["WOOD_BALL"][i][1].n()});
  for (const Json &r : j["REEDS"].arr) reeds.push_back({r["x"].n(), r["z"].n(), r["yaw"].n(), r["s"].n(), r["seed"].n()});
  for (const Json &n : j["NECK_OF"].arr) neck.push_back(n.str);
  HALL_R = j["HALL_R"].n(), PORT_R = j["PORT_R"].n(), PORT_HOME = j["PORT_HOME"].n(), ORB_Y = j["ORB_Y"].n();
  for (int i = 0; i < ORBN; i++) { const Json &o = j["ORB_ART"][i]; orbs[i] = {o["id"].str, o["tint"].v3(), o["hot"].v3(), o["s"].str, o["f"].str}; }
  for (int i = 0; i < 7; i++) { const Json &o = j["FATE_ART"][i]; fates[i] = {o["id"].str, o["tint"].v3(), {o["orb"][0].v3(), o["orb"][1].v3()}, o["s"].str, o["f"].str}; }
  for (int k = 0; k < TEAM; k++) {
    const Json &h = j["HEROES"][k], &r = h["run"];
    HeroArt &H = hero[k];
    H.id = h["id"].str, H.idle = pose(h["idle"]), H.show = pose(h["show"]), H.kneel = pose(h["kneel"]), H.limp = pose(h["limp"]), H.top = h["top"].n();
    H.run = {pose(r["p"]), r["cyc"].n(), r["hold"].n(), r["reach"].n(), r["lift"].n(), r["kick"].n(), r["wide"].n(), r["bob"].n(), r["roll"].n(), r["sway"].n(), r["swing"].n()};
    for (const auto &[name, list] : h["act"].obj) for (const Json &f : list.arr) H.act[name[0] - 'a'].emplace_back(f[0].n(), pose(f[1]));
    for (int i = 0; i < BONES; i++) H.bone[i] = h["bones"][i].v3();
  }
  for (int k = 0; k < 5; k++) {
    const Json &b = j["BEASTS"][k];
    BeastArt &B = beast[k];
    B.id = b["id"].str, B.top = b["top"].n();
    for (const Json &n : b["names"].arr) B.names.push_back(n.str);
    for (const Json &v : b["bones"].arr) B.bone.push_back(v.v3());
    for (const Json &p : b["par"].arr) B.par.push_back(p.i());
    for (const auto &[name, list] : b["act"].obj)
      for (const Json &f : list.arr) {
        BeastArt::Frame q{f[0].n(), vector<Joint>(B.names.size())};
        for (const auto &[bone, v] : f[1].obj) for (int i = 0; i < 6; i++) q.q[B.at(bone)][i] = v[i].n();
        B.act[name].push_back(std::move(q));
      }
  }
}

// ------------------------------------------------ 회전 (세 축을 줄로 적은 9칸)
using M3 = std::array<double, 9>;
static M3 mulM(const M3 &a, const M3 &b) { M3 r; for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; }
static V3 ap(const M3 &m, double x, double y, double z) { return {m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z}; }
static V3 ap(const M3 &m, V3 v) { return ap(m, v.x, v.y, v.z); }
static M3 RY(double a) { const double c = cos(a), s = sin(a); return {c, 0, s, 0, 1, 0, -s, 0, c}; }
static M3 RX(double a) { const double c = cos(a), s = sin(a); return {1, 0, 0, 0, c, -s, 0, s, c}; }
static M3 RZ(double a) { const double c = cos(a), s = sin(a); return {c, -s, 0, s, c, 0, 0, 0, 1}; }
static M3 euler(double y, double x, double z) { return mulM(RY(y), mulM(RX(x), RZ(z))); }
/** 세 축이 가는 곳으로 만든 회전 */
static M3 axes(V3 X, V3 Y, V3 Z) { return {X.x, Y.x, Z.x, X.y, Y.y, Z.y, X.z, Y.z, Z.z}; }
static V3 orth(V3 v, V3 n) { const double d = dot(v, n); return norm({v.x - n.x * d, v.y - n.y * d, v.z - n.z * d}); }
static M3 down(V3 a, V3 b, V3 back) { const V3 Y = norm(a - b), Z = orth(back, Y); return axes(cross(Y, Z), Y, Z); }

namespace Motion {
Body make(int k) {
  Body m;
  const HeroArt &H = A.hero[k];
  const auto chain = [&](Knot *c, int n) { for (int i = 0; i < 5; i++) { const V3 a = H.bone[n + min(i, 3)]; c[i] = {a.x, a.y - (i > 3 ? 0.25 : 0), a.z - 0.1 * i}; } };
  m.k = k, m.p = H.idle, m.ph = dice(), m.t0 = dice() * 9, chain(m.a, 18), chain(m.b, 22);
  return m;
}
void begin(Body &m, char name, double hit, double stay) {
  if (name < 'a' || A.hero[m.k].act[name - 'a'].empty()) return;
  m.act = name, m.t = 0, m.sp = 1 / max(0.03, hit), m.stay = stay, m.from = m.p;
}

/** 두 마디의 팔다리: 어깨 a 에서 손 b 까지, 마디가 튀어나올 쪽 pole */
struct Limb { V3 e, b; };
static Limb limb(V3 a, V3 b, double l1, double l2, V3 pole) {
  V3 d = b - a;
  double l = hypotv(d.x, d.y, d.z);
  const double r = l1 + l2 - 0.002;
  if (l > r) d = d * (r / l), l = r, b = a + d;
  if (l < 0.06) d = {0, -0.06, 0}, l = 0.06, b = a + d;
  const V3 n = d * (1 / l), q = orth(pole, n);
  const double x = clampd((l1 * l1 - l2 * l2 + l * l) / (2 * l), -l1, l1), h = sqrt(max(0.0, l1 * l1 - x * x));
  return {a + (n * x + q * h), b};
}

/** 손목이 편한 각도: 팔뚝과 쥔 것이 이루는 각 {아래, 위}, 유닛마다 오른손과 왼손 (js/motion.js 의 GRIP 과 같다) */
struct Wrist { double lo, hi; };
static constexpr Wrist SWORD = {0.61, 1.31}, THROW = {0.35, 1.05}, WRIST[5][2] = {{SWORD, {0.91, 1.6}}, {SWORD, SWORD}, {SWORD, SWORD}, {THROW, THROW}, {SWORD, SWORD}};
/** 쥔 것의 방향 d 를 손목이 꺾일 수 있는 데까지만 꺾는다. 팔뚝과 나란해질 때에는 팔꿈치가 접히는 쪽(pole 의 반대)으로 기울여 손이 뒤집히지 않게 한다 */
static V3 ease(V3 fore, V3 d, V3 pole, Wrist w) {
  const double c = dot(fore, d);
  const V3 e = d - fore * c;
  const double s = hypotv(e.x, e.y, e.z), a = atan2(s, c), b = a < w.lo ? w.lo - (w.lo - a) / 8 : a > w.hi ? w.hi + (a - w.hi) / 8 : a;
  return fore * cos(b) + norm(e - orth(pole, fore) * max(0.0, 0.4 - s)) * sin(b);
}

/** 발 하나의 걸음. u 는 0 에서 짚고, hold 에서 떼고, 1 에서 다시 짚는다. S 는 짚은 발이 밀고 가는 거리. {앞뒤, 높이, 발끝 내리기} */
static V3 tread(double u, const RunPose &G, double S) {
  const double D = G.hold;
  if (u < D) { const double q = u / D, a = max(0.0, 1 - q * 5), b = max(0.0, (q - 0.55) / 0.45); return {S * (0.5 - q), 0, 0.85 * b * b - 0.3 * a * a}; }
  const double q = (u - D) / (1 - D), e = q * q * (3 - 2 * q), up = sin(PI * q);
  return {S * (e - 0.5) - G.kick * up * (1 - q) + 0.07 * up * q, G.lift * sin(PI * q) + G.kick * 0.6 * up * (1 - q), q < 0.3 ? mix(0.85, 1.3, smooth(0, 0.3, q)) : q < 0.75 ? mix(1.3, -0.05, smooth(0.3, 0.75, q)) : mix(-0.05, -0.3, smooth(0.75, 1, q))};
}
/** 자세 사이를 잇는 값 하나. 감은 자세와 다 휘두른 자세에서는 멈추고, 그 사이(맞는 순간)는 멈추지 않고 지나간다 */
static double between(const Frames &K, const Pose &from, const Pose &rest, int j, double t) {
  const int n = (int)K.size() - 1;
  int i = 0;
  while (i < n && t > K[i].first) i++;
  const double t0 = i ? K[i - 1].first : 0, L = K[i].first - t0, x = clampd((t - t0) / L), a = i ? K[i - 1].second[j] : from[j], b = i == n ? rest[j] : K[i].second[j];
  if (!i) return b + (a - b) * (1 - x) * (1 - x) * (1 - x);
  if (i == n) return mix(a, b, x * x * (3 - 2 * x));
  const auto slope = [&](int q) { return !q || K[q].first > 1 ? 0 : (K[q + 1].second[j] - K[q - 1].second[j]) / (K[q + 1].first - K[q - 1].first) * L; };
  const double x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * a + (x3 - 2 * x2 + x) * slope(i - 1) + (3 * x2 - 2 * x3) * b + (x3 - x2) * slope(i);
}

void step(Body &m, const Step &o) {
  const int k = m.k;
  const HeroArt &H = A.hero[k];
  const V3 *J = H.bone;
  const auto len = [&](int a, int b) { return hypotv(J[a].x - J[b].x, J[a].y - J[b].y, J[a].z - J[b].z); };
  const double Lua = len(4, 5), Lfa = len(5, 6), Lth = len(10, 11), Lsh = len(11, 12);
  const double dt = min(o.dt, 0.05), T = o.time + m.t0, f0 = o.still ? 0 : 1, cy = cos(o.yaw), sy = sin(o.yaw);
  const double lf = (o.vx * sy + o.vz * cy) / o.s, ls = (o.vx * cy - o.vz * sy) / o.s, sp = hypotv(lf, ls);
  m.run = damp(m.run, clampd(sp / 1.4), 13, dt), m.show = damp(m.show, o.show, 7, dt), m.kneel = damp(m.kneel, o.kneel, 9, dt);
  // 몸의 쏠림: 빠르기가 바뀐 쪽(ahead, aside)과 도는 쪽(m.tn). 나아가는 쪽(m.wy)으로 허리와 발이 먼저 돌고, 뒤로 가면 걸음을 거꾸로 밟는다
  if (m.fresh) m.yw = o.yaw, m.ax = o.vx, m.az = o.vz, m.tn = m.wy = 0;
  m.ax = damp(m.ax, o.vx, 5, dt), m.az = damp(m.az, o.vz, 5, dt);
  if (dt > 0) m.tn = damp(m.tn, clampd(atan2(sin(o.yaw - m.yw), cos(o.yaw - m.yw)) / dt, -9, 9), 8, dt), m.yw = o.yaw;
  const double ex = (o.vx - m.ax) / o.s, ez = (o.vz - m.az) / o.s, ahead = clampd(ex * sy + ez * cy, -3, 3), aside = clampd(ex * cy - ez * sy, -3, 3);
  double way = sp > 0.3 ? atan2(ls, lf) : 0, back0 = 1;
  if (abs(way) > 1.85) back0 = -1, way -= way > 0 ? PI : -PI;
  m.wy = damp(m.wy, way, 14, dt);
  // 쉬는 자세 + 숨쉬기
  Pose w;
  for (int i = 0; i < NP; i++) w[i] = mix(H.idle[i], H.show[i], m.show);
  const double br = sin(T * 1.9) * f0, br2 = sin(T * 1.9 - 0.7) * f0;
  w[1] += 0.012 * br, w[7] += 0.022 * br2, w[12] += 0.012 * br2, w[19] += 0.012 * br2, w[10] -= 0.014 * br, w[0] += 0.014 * sin(T * 0.62) * f0, w[5] += 0.016 * sin(T * 0.62 + 0.5) * f0, w[8] -= 0.022 * sin(T * 0.62 + 0.2) * f0, w[6] += 0.03 * sin(T * 0.8) * f0, w[9] += 0.06 * sin(T * 0.47) * f0, w[13] += 0.014 * sin(T * 0.95) * f0, w[20] += 0.014 * sin(T * 0.95 + 1) * f0, w[15] += 0.03 * sin(T * 1.9 - 1.2) * f0, w[22] += 0.03 * sin(T * 1.9 - 1.5) * f0;
  if (k == 2) w[1] += 0.03 + 0.025 * br, w[36] += 0.03 * sin(T * 1.3) * f0;
  // 달리기: 짚은 발이 땅을 미는 빠르기가 몸의 빠르기와 같도록 걸음의 길이와 빠르기를 정한다
  const RunPose &G = H.run;
  const double ru = m.run, cyc = clampd(G.reach / (G.hold * max(sp, 0.1)), G.cyc * 0.62, G.cyc * mix(1.25, 1, clampd(sp / 2.6))), S = min(sp * G.hold * cyc, G.reach);
  m.ph = std::fmod(m.ph + (back0 * dt * f0 * ru) / cyc + 1, 1);
  if (ru > 0.01) for (int i = 0; i < 25; i++) w[i] = mix(w[i], G.p[i], ru);
  if (m.kneel > 0.01) for (int i = 0; i < 35; i++) if (i < 11 || i > 24) w[i] = mix(w[i], H.kneel[i], m.kneel);
  // 몸짓: 허리가 먼저 풀리고, 가슴과 손이 뒤따른다
  double acting = 0, legs = ru;
  if (m.act) {
    const Frames &K = H.act[m.act - 'a'];
    const bool whole = m.act == 'q' || m.act == 'r';
    m.t += dt * m.sp * f0 * (m.t > 1 ? (m.stay ? m.stay : 1) * (m.t > 1.5 && !whole ? 1 + 0.4 * ru : 1) : 1);
    const double end = K.back().first;
    if (m.t >= end) m.act = 0;
    else {
      const double t = m.t, lead = clampd((t - 0.25) * 3) * clampd((1.7 - t) * 2), last = K[K.size() - 2].first;
      acting = t < K[0].first ? t / K[0].first : t > last ? 1 - (t - last) / (end - last) : 1, legs = whole ? ru * (1 - acting) : ru;
      for (int j = 0; j < NP; j++) {
        const double v = between(K, m.from, w, j, t + lead * (j < 6 ? 0.1 : j < 9 ? 0.05 : 0)), old = m.p[j];
        m.p[j] = j < 3 ? mix(v, w[j], legs * 0.5) : v;
        if (dt > 0) m.v[j] = clampd((m.p[j] - old) / dt, -6, 6) * 0.5;
      }
      const double twist = (m.p[3] - w[3]) * legs * 0.75; // 달리는 동안에는 허리 대신 가슴이 튼다
      m.p[3] -= twist, m.p[6] += twist;
    }
  }
  if (o.limp) for (int j = 0; j < NP; j++) w[j] = mix(w[j], H.limp[j], o.limp);
  if (m.fresh) m.p = w, m.v.fill(0);
  else if (!m.act || o.limp) {
    // 쉬는 자세로는 용수철처럼 조금 넘었다가 돌아온다 (발과 무기의 크기는 곧바로)
    const double e = 1 - std::exp(-(ru > 0.5 ? 16 : 11) * dt), calm = std::exp(-17 * dt);
    for (int i = 0; i < NP; i++) {
      if ((i > 24 && i < 35) || i == 38) { m.p[i] += (w[i] - m.p[i]) * e; continue; }
      m.v[i] = (m.v[i] + (w[i] - m.p[i]) * 210 * dt) * calm, m.p[i] += m.v[i] * dt;
    }
  }
  // 걸음마다 오르내리고 흔들리는 것, 쏠림은 자세 위에 더한다
  Pose p = m.p;
  const double rr = o.ra - o.yaw, rk = o.rec, free_ = ru * (1 - acting), an_ = TAU * m.ph, c1 = cos(an_), s1 = sin(an_), cr = cos(an_ - 0.35), c2 = cos(2 * an_ - 1.6), fa = max(0.0, -cr), fb = max(0.0, cr);
  p[0] -= 0.5 * G.roll * s1 * ru, p[1] -= G.bob * c2 * ru, p[2] -= 0.02 * ahead;
  p[3] += ru * (0.7 * G.sway * c1 + 0.8 * m.wy), p[4] += 0.03 * c2 * ru + 0.05 * ahead, p[5] -= G.roll * s1 * ru + 0.05 * aside + 0.022 * m.tn * ru;
  p[6] -= 1.7 * G.sway * c1 * free_ + 0.8 * m.wy * ru, p[7] += 0.045 * cos(2 * an_ - 0.6) * ru + 0.055 * ahead, p[8] += 1.4 * G.roll * s1 * ru - 0.03 * aside - 0.018 * m.tn * ru;
  p[9] += G.sway * c1 * free_ + 0.045 * m.tn * ru, p[10] -= 0.05 * c2 * ru + 0.06 * ahead;
  p[13] -= G.swing * cr * free_, p[20] += G.swing * cr * free_, p[11] += 0.25 * G.swing * fa * free_, p[18] -= 0.25 * G.swing * fb * free_;
  p[12] += (G.swing * (0.55 * fa + 0.1 * fb) + 0.4 * G.bob * c2) * free_, p[19] += (G.swing * (0.55 * fb + 0.1 * fa) + 0.4 * G.bob * c2) * free_;
  p[15] += 0.09 * sin(2 * an_ - 1.9) * free_, p[22] += 0.09 * sin(2 * an_ - 2.2) * free_;
  if (legs > 0.01) {
    const double cw = cos(m.wy), sw = sin(m.wy), wide = abs(J[10].x) * G.wide;
    for (int n = 0; n < 2; n++) {
      const double side = n ? 1 : -1;
      const V3 t = tread(std::fmod(m.ph + (n ? 0.5 : 0), 1), G, S);
      const double q = t.x + 0.05, foot[5] = {side * wide * cw + q * sw, t.y, q * cw - side * wide * sw, t.z, 0.9 * m.wy + side * 0.08};
      for (int j = 0; j < 5; j++) p[(n ? 30 : 25) + j] = mix(p[(n ? 30 : 25) + j], foot[j], legs);
    }
  }

  // 허리, 가슴, 머리 (유닛의 앞을 보는 좌표)
  const M3 RH = euler(p[3], p[4] + 0.25 * rk * cos(rr), p[5] - 0.25 * rk * sin(rr));
  const V3 h = {J[1].x + p[0] + sin(rr) * rk * 0.08, J[1].y + p[1], J[1].z + p[2] + cos(rr) * rk * 0.08};
  const M3 RC = mulM(RH, euler(p[6], p[7] + 0.35 * rk * cos(rr), p[8] - 0.35 * rk * sin(rr)));
  const V3 chest = h + ap(RH, J[2] - J[1]);
  const M3 RN = mulM(RC, euler(p[9], p[10], 0));
  const auto inC = [&](V3 v) { return chest + ap(RC, v - J[2]); };
  V3 pos[BONES];
  M3 rot[BONES];
  bool free[BONES] = {}; // 이미 세상 쪽으로 놓인 뼈 (망토와 스카프)
  pos[0] = {0, 0, 0}, rot[0] = {1, 0, 0, 0, 1, 0, 0, 0, 1}, pos[1] = h, rot[1] = RH, pos[2] = chest, rot[2] = RC, pos[3] = inC(J[3]), rot[3] = RN;
  // 팔과 손
  for (int n = 0; n < 2; n++) {
    const double s = n ? 1 : -1;
    const int ua = n ? 7 : 4, i = n ? 18 : 11, pr = n ? 17 : 16;
    const V3 a = inC(J[ua]), t = inC({p[i], p[i + 1], p[i + 2]});
    const double high = clampd((p[i + 1] - J[ua].y + 0.1) * 2.5);
    const V3 pole = ap(RC, s * (0.55 + 0.45 * high), -0.5 + 0.35 * high, -0.65 + 0.3 * high);
    const auto [el, wr] = limb(a, t, Lua, Lfa, pole);
    const V3 fore = norm(wr - el), want = norm(ap(RC, p[i + 3], p[i + 4], p[i + 5])), d = k == 2 ? want : ease(fore, want, pole, WRIST[k][n]);
    V3 y = orth(fore, d) * -1;
    if (abs(dot(fore, d)) > 0.96) y = orth(ap(RC, 0, 1, -0.3), d);
    M3 R = axes(cross(y, d), y, d);
    if (p[i + 6]) R = mulM(R, RZ(p[i + 6]));
    pos[ua] = a, rot[ua] = down(a, el, pole * -1), pos[ua + 1] = el, rot[ua + 1] = down(el, wr, k == 2 ? pole * -1 : d), pos[ua + 2] = wr, rot[ua + 2] = R;
    pos[pr] = wr + ap(R, J[pr] - J[ua + 2]), rot[pr] = R;
    if (n && k == 0) { const V3 up = orth(ap(RC, p[35], p[36], p[37]), d); rot[pr] = axes(cross(up, d), up, d); }
    if (n && k == 2) pos[pr] = (wr + ap(R, 0, -0.06, 0)) + ap(RC, p[35], p[36], p[37]), rot[pr] = RC, m.orb = pos[pr];
  }
  // 다리
  double thigh[2][2];
  for (int n = 0; n < 2; n++) {
    const double s = n ? 1 : -1;
    const int th = n ? 13 : 10, i = n ? 30 : 25;
    const V3 a = h + ap(RH, J[th] - J[1]);
    const double yw = p[i + 4], pt = p[i + 3];
    const M3 RF = mulM(RY(yw), RX(pt));
    V3 an = {p[i], max(0.0, p[i + 1]) + J[th + 2].y, p[i + 2]};
    if (pt > 0) an.y += sin(pt) * 0.13, an.z += (1 - cos(pt)) * 0.1; // 발끝을 짚고 뒤꿈치를 든다
    const V3 fw = {sin(yw * 0.7 + s * 0.12), 0, cos(yw * 0.7)};
    const auto [kn, ft] = limb(a, an, Lth, Lsh, {fw.x, 0.1, fw.z});
    pos[th] = a, rot[th] = down(a, kn, fw), pos[th + 1] = kn, rot[th + 1] = down(kn, ft, fw), pos[th + 2] = ft, rot[th + 2] = RF;
    const V3 l = ap({RH[0], RH[3], RH[6], RH[1], RH[4], RH[7], RH[2], RH[5], RH[8]}, norm(kn - a));
    thigh[n][0] = atan2(l.z, -l.y), thigh[n][1] = atan2(l.x, -l.y);
  }
  // 옷자락: 허벅지에 밀리고, 달리면 뒤로 날린다
  const double fw = max(thigh[0][0], thigh[1][0]), bk = min(thigh[0][0], thigh[1][0]), robe = k == 2 ? 0.42 : 1, lag = clampd(lf * 0.085, -0.5, 0.75), slag = clampd(ls * 0.08, -0.5, 0.5);
  const auto wv = [&](double q) { return 0.035 * sin(T * 2.3 + q) * f0; };
  m.wx = damp(m.wx, lag, 7, dt), m.wz = damp(m.wz, slag, 7, dt);
  const double skirt[4][2] = {
    {-(max(0.0, fw) * 0.72 * robe - m.wx * (k == 2 ? 0.6 : 0.28)) - 0.03 + wv(0), m.wz * 0.6},
    {max(0.0, -bk) * 0.6 * robe + max(0.0, m.wx) * 0.95 + 0.05 + wv(2), m.wz * 0.6},
    {m.wx * 0.5 - max(0.0, thigh[1][0]) * 0.35 * robe, max(0.0, thigh[1][1]) * 0.7 * robe + 0.03 + wv(4) - m.wz * 0.7},
    {m.wx * 0.5 - max(0.0, thigh[0][0]) * 0.35 * robe, min(0.0, thigh[0][1]) * 0.7 * robe - 0.03 + wv(5) - m.wz * 0.7}};
  for (int i = 0; i < 4; i++) pos[26 + i] = h + ap(RH, J[26 + i] - J[1]), rot[26 + i] = mulM(RY(p[3]), mulM(RX(clampd(skirt[i][0], -1.5, 1.5)), RZ(clampd(skirt[i][1], -1.2, 1.2))));

  // 세상 쪽으로 돌린다
  const M3 YW = RY(o.yaw);
  const auto world = [&](V3 q) { return ap(YW, q); };
  // 망토와 스카프: 매듭 다섯을 실로 이어 바람과 무게를 준다
  const bool cloth = k != 2, fly = k == 1 || k == 4;
  const V3 back = world({0, 0, -1}) - world({0, 0, 0});
  for (int n = 0; n < 2; n++) {
    Knot *ch = n ? m.b : m.a;
    const int b0 = n ? 22 : 18;
    const bool soft = fly && n; // 망토는 무겁게 늘어지고, 두건에 달린 띠만 바람에 날린다
    if (!cloth || (n && !fly)) { for (int i = 0; i < 4; i++) pos[b0 + i] = inC(J[b0 + i]), rot[b0 + i] = RC; continue; }
    const V3 a = world(inC(J[b0])), W = {o.x / o.s + a.x, a.y + o.y / o.s, o.z / o.s + a.z};
    const double seg = n && k == 4 ? 0.2 : 0.25, floor = 0.06 + o.y / o.s;
    const V3 H = world(h);
    const double seat = max(0.0, (H.x - a.x) * back.x + (H.z - a.z) * back.z + J[1].z - J[b0].z + 0.02), fall = max(0.1, a.y - H.y); // 숙인 몸의 엉덩이에 걸쳐 내려온다
    if (m.fresh || hypotv(W.x - ch[0].x, W.z - ch[0].z) > 1.6) for (int i = 0; i < 5; i++) { Knot &q = ch[i]; q.x = W.x + back.x * i * seg * (soft ? 0.7 : 0.3), q.y = W.y - i * seg * (soft ? 0.5 : 0.92), q.z = W.z + back.z * i * seg * (soft ? 0.7 : 0.3), q.px = q.x, q.py = q.y, q.pz = q.z; }
    const double g = soft ? -4.6 : -8.5, dr = std::exp(-(soft ? 5.5 : 3.6) * dt), wind = soft ? 2.6 : 0.9, ph = b0 * 1.7 + m.t0;
    ch[0].x = W.x, ch[0].y = W.y, ch[0].z = W.z;
    for (int i = 1; i < 5; i++) {
      Knot &q = ch[i];
      const double fast = min(1.0, (6.5 * dt) / (hypotv(q.x - q.px, q.y - q.py, q.z - q.pz) + 1e-9)) * dr, vx = (q.x - q.px) * fast, vy = (q.y - q.py) * fast, vz = (q.z - q.pz) * fast; // 너무 빨리 날지 않게
      q.px = q.x, q.py = q.y, q.pz = q.z;
      const double wa = sin(T * 3.1 - i * 1.35 + ph) * wind, wb = cos(T * 2.3 - i * 1.1 + ph) * wind;
      q.x += vx + (back.x * wind * 0.95 + wa * (soft ? 1.5 : 0.7) * cy + o.gust.x) * dt * dt * 4, q.y += vy + (g + wb * (soft ? 1.7 : 0.4) + (soft ? 1.4 : 0) + o.gust.y) * dt * dt * 4, q.z += vz + (back.z * wind * 0.95 - wa * (soft ? 1.5 : 0.7) * sy + o.gust.z) * dt * dt * 4;
    }
    for (int it = 0; it < 4; it++) for (int i = 1; i < 5; i++) {
      Knot &u = ch[i - 1], &q = ch[i];
      const double dx = q.x - u.x, dy = q.y - u.y, dz = q.z - u.z, l0 = hypotv(dx, dy, dz), l = l0 ? l0 : 1e-4, c = (l - seg) / l, ka = i == 1 ? 0 : 0.5;
      u.x += dx * c * ka, u.y += dy * c * ka, u.z += dz * c * ka, q.x -= dx * c * (1 - ka), q.y -= dy * c * (1 - ka), q.z -= dz * c * (1 - ka);
      // 몸 앞으로 넘어오지 않게, 땅에 닿지 않게
      const double bx = q.x - W.x, bz = q.z - W.z, b = bx * back.x + bz * back.z, need = max(0.03 * i + (soft ? 0.02 : 0), seat * clampd((W.y - q.y) / fall));
      if (b < need) q.x += back.x * (need - b), q.z += back.z * (need - b);
      q.y = min(q.y, u.y + (soft ? 0.08 - 0.14 * i : -0.35) * seg); // 망토가 어깨 위로 뒤집히지 않게
      if (q.y < floor) q.y = floor;
    }
    // 위쪽은 가슴이 튼 만큼 함께 돌고, 아래로 갈수록 몸이 가는 쪽을 본다
    const V3 cw = world({RC[2], 0, RC[8]});
    for (int i = 0; i < 4; i++) {
      const Knot &u = ch[i], &q = ch[i + 1];
      const double t = 0.95 - 0.28 * i, tw = soft ? sin(T * 2.7 - i * 1.15 + ph) * 0.3 * i : 0; // 띠는 물결치며 비틀린다
      const V3 fwd = cw * t - back * (1 - t) + V3{back.z * tw, 0, -back.x * tw};
      pos[b0 + i] = {u.x - o.x / o.s, u.y - o.y / o.s, u.z - o.z / o.s}, rot[b0 + i] = down({u.x, u.y, u.z}, {q.x, q.y, q.z}, fwd), free[b0 + i] = true;
    }
  }
  m.fresh = false, m.posed = true;
  // 뼈 행렬 = 돌리기 x (서 있던 자리를 원점으로)
  for (int i = 0; i < BONES; i++) {
    const M3 R = free[i] ? rot[i] : mulM(YW, rot[i]);
    const V3 q = free[i] ? pos[i] : world(pos[i]), b = J[i];
    const double g = i == 16 || (i == 17 && (k == 1 || k == 2)) ? p[38] * (i == 16 && o.bare ? 0.001 : 1) : 1;
    for (int r = 0; r < 3; r++) {
      float *f = &m.out[i * 12 + r * 4];
      for (int c = 0; c < 3; c++) f[c] = (float)(R[r * 3 + c] * g);
      f[3] = (float)(q[r] - (R[r * 3] * b.x + R[r * 3 + 1] * b.y + R[r * 3 + 2] * b.z) * g);
    }
  }
}
static V3 point(const Bones &O, int bone, V3 b) { V3 v; for (int r = 0; r < 3; r++) { const float *f = &O[bone * 12 + r * 4]; v[r] = f[0] * b.x + f[1] * b.y + f[2] * b.z + f[3]; } return v; }
V3 at(const Body &m, int bone, double x, double y, double z) { return point(m.out, bone, A.hero[m.k].bone[bone] + V3{x, y, z}); }
} // namespace Motion

// ------------------------------------------------ 균열의 몬스터 넷과 돌문. 자세는 [좌우, 앞뒤, 기울기, 옮김 x y z] 로 적는다
namespace Beasts {
Body make(int id) {
  Body m;
  m.id = id, m.k = TEAM + id, m.p.resize(A.beast[id].names.size()), m.t0 = dice() * 9;
  return m;
}
void begin(Body &m, const string &name, double hit) {
  const auto f = A.beast[m.id].act.find(name);
  if (f != A.beast[m.id].act.end()) m.act = &f->second, m.t = 0, m.sp = 1 / max(0.05, hit);
}

/** 쉬거나 걷는 동안의 자세. q(뼈, 값 여섯) 은 더하기 */
template <class Q> static void rest(const Body &m, double T, double open, const Q &q) {
  const double ru = m.run, g = m.ph;
  char name[8];
  const auto n = [&](const char *f, auto... v) { snprintf(name, 8, f, v...); return (const char *)name; };
  switch (m.id) {
    case GOLEM: {
      const double a = sin(g), b = cos(g), br = sin(T * 1.6);
      q("hips", 0.1 * a * ru, 0.05 * ru, 0.05 * b * ru, 0, 0.02 * br + 0.05 * abs(b) * ru, 0), q("chest", -0.16 * a * ru, 0.06 + 0.02 * br + 0.1 * ru, -0.04 * b * ru), q("head", 0.12 * sin(T * 0.5) * (1 - ru), -0.05 * br - 0.1 * ru, 0);
      for (double s : {-1.0, 1.0}) {
        const char R = s < 0 ? 'R' : 'L';
        q(n("ua%c", R), 0, -0.12 + 0.03 * br - s * 0.42 * a * ru, s * (0.06 + 0.02 * br)), q(n("fa%c", R), 0, -0.28 - 0.1 * ru, -s * 0.05), q(n("th%c", R), 0, s * 0.55 * a * ru, 0, 0, 0.09 * max(0.0, -s * b) * ru, 0), q(n("ft%c", R), 0, -s * 0.4 * a * ru, 0);
      }
      break;
    }
    case HOUND: {
      const double br = sin(T * 2.2);
      q("root", 0, 0.05 * sin(g) * ru, 0, 0, -0.05 + 0.07 * abs(sin(g)) * ru + 0.012 * br, 0), q("chest", 0, 0.05 + 0.02 * br - 0.12 * sin(g) * ru, 0), q("hips", 0, 0.1 * sin(g) * ru, 0), q("neck", 0.15 * sin(T * 0.7) * (1 - ru), 0.18 + 0.03 * br - 0.14 * ru, 0), q("head", 0.12 * sin(T * 0.7 + 0.5) * (1 - ru), -0.12, 0), q("jaw", 0, 0.12 + 0.05 * br, 0);
      const auto leg = [&](char f, char R, double p) { const double s = sin(p), c = cos(p); q(n("%cu%c", f, R), 0, (f == 'f' ? 0.02 : -0.04) - 0.75 * s * ru, 0), q(n("%cl%c", f, R), 0, (f == 'f' ? 1 : -1) * -0.8 * max(0.0, c) * ru, 0), q(n("%cp%c", f, R), 0, 0.6 * max(0.0, c) * ru, 0); };
      leg('f', 'R', g), leg('f', 'L', g + 0.7), leg('h', 'R', g + PI), leg('h', 'L', g + PI + 0.7);
      for (int i = 1; i < 4; i++) q(n("t%d", i), 0.16 * sin(T * 1.8 - i * 0.8), 0.05 * sin(T * 1.3 - i) + 0.1 * ru, 0);
      break;
    }
    case WYVERN: {
      const double br = sin(T * 1.7), f = sin(T * 1.7 + 0.6);
      q("root", 0, 0, 0, 0, 0.012 * br + 0.04 * abs(sin(g)) * ru, 0), q("chest", 0.06 * sin(g) * ru, 0.02 * br, 0), q("n1", 0.12 * sin(T * 0.6), 0.06 * br + 0.2 * ru, 0), q("n2", 0.1 * sin(T * 0.6 + 0.5), -0.03 * br + 0.1 * ru, 0), q("head", 0.12 * sin(T * 0.6 + 0.9), 0.1 - 0.05 * br, 0), q("jaw", 0, 0.1 + 0.04 * br, 0);
      for (double s : {-1.0, 1.0}) { const char R = s < 0 ? 'r' : 'l'; q(n("w%c1", R), s * 0.1, 0, s * (0.5 + 0.09 * f)), q(n("w%c2", R), s * 0.15, 0, s * (0.3 + 0.05 * f)), q(n("w%c3", R), s * 0.35, 0, -s * (0.55 - 0.1 * f)); }
      const auto leg = [&](char a, char R, double p) { const double s = sin(p), c = cos(p); q(n("%cu%c", a, R), 0, -0.5 * s * ru, 0), q(n("%cl%c", a, R), 0, (a == 'f' ? 1 : -1) * -0.6 * max(0.0, c) * ru, 0), q(n("%cp%c", a, R), 0, 0.4 * max(0.0, c) * ru, 0); };
      leg('f', 'R', g), leg('h', 'L', g + 0.3), leg('f', 'L', g + PI), leg('h', 'R', g + PI + 0.3);
      for (int i = 1; i < 5; i++) q(n("t%d", i), (0.18 + 0.05 * i) * sin(T * 1.2 - i * 0.7), 0.04 * sin(T * 1.1 - i), 0);
      break;
    }
    case SHAMAN: {
      const double br = sin(T * 1.8), lx = m.lag[0], lz = m.lag[1];
      q("root", 0, 0.06 + 0.28 * ru, 0, 0, 0.16 + 0.07 * br, 0), q("chest", 0.06 * sin(T * 0.7), 0.04 * br, 0), q("head", 0.12 * sin(T * 0.6), 0.1 - 0.2 * ru, 0);
      for (double s : {-1.0, 1.0}) { const char R = s < 0 ? 'R' : 'L'; q(n("ua%c", R), 0, -0.35 + 0.5 * ru + 0.05 * br, s * (0.78 + 0.06 * br)), q(n("fa%c", R), s * 0.2, -0.75 + 0.4 * ru, s * 0.25), q(n("ha%c", R), 0, 0.3, s * 0.35), q(n("pr%c", R), T * 1.3 * s, 0, 0, s * 0.06 * sin(T), 0.12 * sin(T * 1.5 + s), 0); }
      q("sf", 0, -0.1 + lz * 0.5 + 0.06 * sin(T * 2.1), lx * 0.6), q("sb", 0, 0.12 + lz * 0.9 + 0.06 * sin(T * 2.1 + 2), lx * 0.6), q("sl", 0, lz * 0.7, 0.12 + lx * 0.6 + 0.05 * sin(T * 2.4 + 1)), q("sr", 0, lz * 0.7, -0.12 + lx * 0.6 + 0.05 * sin(T * 2.4 + 3));
      for (int c = 0; c < 2; c++) for (int i = 1; i < 5; i++) { const double w = c ? 1.7 : 0; q(n("%c%d", 'a' + c, i), 0, (i == 1 ? 0.1 + lz * 0.55 : 0.06 + lz * 0.12) + 0.1 * sin(T * 2.7 - i * 0.9 + w), 0.07 * sin(T * 1.9 - i + w)); }
      break;
    }
    case GATE: {
      const double k = 1 - open, e = k * k;
      q("ring", 0, -0.62, 0, 0, 0.12 + 0.05 * sin(T * 0.9), 0), q("arc1", 0, 0, 0.03 * sin(T * 0.7) + e * 1.1, -e * 2.2, 0.04 * sin(T * 0.9) + e * 2.4, 0), q("arc2", 0, 0, 0.04 * sin(T * 0.8 + 1) - e * 1.4, e * 2.4, 0.05 * sin(T + 2) + e * 1.2, 0);
      for (int i = 0; i < 8; i++) q(n("f%d", i), T * (0.2 + 0.05 * i) * (i & 1 ? 1 : -1), 0.3 * sin(T * 0.5 + i), 0, 0, 0.12 * sin(T * 1.1 + i * 1.9) - e * 3, 0);
      break;
    }
  }
}

void step(Body &m, const Step &o) {
  const BeastArt &R = A.beast[m.id];
  const size_t n = R.names.size();
  const double dt = min(o.dt, 0.05), T = o.time + m.t0, cy = cos(o.yaw), sy = sin(o.yaw), lf = (o.vx * sy + o.vz * cy) / o.s, ls = (o.vx * cy - o.vz * sy) / o.s, sp = hypotv(lf, ls);
  m.run = damp(m.run, clampd(sp / 1.1), 9, dt), m.ph = std::fmod(m.ph + sp * dt * (m.id == GOLEM ? 3.4 : m.id == HOUND ? 3.6 : 4.2), TAU);
  m.lag[1] = damp(m.lag[1], clampd(lf * 0.2, -0.6, 0.8), 5, dt), m.lag[0] = damp(m.lag[0], clampd(-ls * 0.2, -0.6, 0.6), 5, dt);
  Joint w[BONES] = {};
  const auto q = [&](std::string_view k, double a, double b, double c, double x = 0, double y = 0, double z = 0) { Joint &j = w[R.at(k)]; j[0] += a, j[1] += b, j[2] += c, j[3] += x, j[4] += y, j[5] += z; };
  rest(m, T, o.open, q);
  double rate = 14;
  if (m.act) {
    const auto &K = *m.act;
    m.t += dt * m.sp * (m.t > 1 ? min(1.0, 1.6 / m.sp) : 1);
    if (m.t >= K.back().t) m.act = nullptr;
    else {
      size_t i = 0;
      while (m.t > K[i].t) i++;
      const double t0 = i ? K[i - 1].t : 0, x = (m.t - t0) / (K[i].t - t0), t = K[i].t == 1 ? x * x : x * x * (3 - 2 * x);
      for (size_t b = 0; b < n; b++) for (int j = 0; j < 6; j++) w[b][j] += mix(i ? K[i - 1].q[b][j] : 0, K[i].q[b][j], t);
      rate = 45;
    }
  }
  if (o.flat) q(m.id == GOLEM ? "chest" : "root", 0, o.flat * (m.id == GOLEM ? 0.9 : 0.25), o.flat * 0.3, 0, -o.flat * 0.5, 0);
  const double e = m.fresh ? 1 : 1 - std::exp(-rate * dt);
  m.fresh = false;
  std::array<double, 12> W[BONES];
  for (size_t i = 0; i < n; i++) {
    Joint &a = m.p[i];
    for (int j = 0; j < 6; j++) a[j] += (w[i][j] - a[j]) * e;
    const double c1 = cos(a[0]), s1 = sin(a[0]), c2 = cos(a[1]), s2 = sin(a[1]), c3 = cos(a[2]), s3 = sin(a[2]);
    const V3 J = R.bone[i];
    // 좌우 x 앞뒤 x 기울기, 뼈의 자리를 가운데로
    const M3 r = {c1 * c3 + s1 * s2 * s3, -c1 * s3 + s1 * s2 * c3, s1 * c2, c2 * s3, c2 * c3, -s2, -s1 * c3 + c1 * s2 * s3, s1 * s3 + c1 * s2 * c3, c1 * c2};
    const V3 t = V3{J.x + a[3], J.y + a[4], J.z + a[5]} - ap(r, J);
    const std::array<double, 12> root = {cy, 0, sy, 0, 1, 0, -sy, 0, cy, 0, 0, 0}, &P = R.par[i] < 0 ? root : W[R.par[i]];
    auto &M = W[i];
    for (int y = 0; y < 3; y++) { for (int x = 0; x < 3; x++) M[y * 3 + x] = P[y * 3] * r[x] + P[y * 3 + 1] * r[3 + x] + P[y * 3 + 2] * r[6 + x]; M[9 + y] = P[y * 3] * t.x + P[y * 3 + 1] * t.y + P[y * 3 + 2] * t.z + P[9 + y]; }
    for (int y = 0; y < 3; y++) { float *f = &m.out[i * 12 + y * 4]; for (int x = 0; x < 3; x++) f[x] = (float)M[y * 3 + x]; f[3] = (float)M[9 + y]; }
  }
}
V3 at(const Body &m, std::string_view bone, double x, double y, double z) { const int i = A.beast[m.id].at(bone); return Motion::point(m.out, i, A.beast[m.id].bone[i] + V3{x, y, z}); }
} // namespace Beasts
