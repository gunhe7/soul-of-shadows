// 발 디딜 곳과 길 (js/map.js)
#pragma once
#include "data.hpp"

struct Way { double x, z, dx, dz; };
/** p 편의 본진에서 길을 따라 s 만큼 간 자리와 나아가는 방향 */
Way laneAt(int p, int lane, double s);
/** 길에서 (x, z) 에 가장 가까운 곳: x 는 p 편의 본진에서 그곳까지의 거리, z 는 길에서 벗어난 거리 */
Pt laneOf(int p, int lane, double x, double z);
/** (x0, z0) 에서 (x1, z1) 로 곧게 나아갈 때 엄폐물에 닿는 곳까지의 비율. 닿지 않으면 2 */
double wallAt(double x0, double z0, double x1, double z1, double pad = 0.08);

/** 발 디딜 곳: 광장과 다리. 길 찾기와 가장자리를 맡는다 */
struct Ground {
  static constexpr double S = 0.9;
  static int NX, NZ;
  static vector<u8> block; // 땅은 바뀌지 않는다: 한 번만 잰다
  vector<int> from, que;
  Ground();
  static double cx(int i) { return -D.hw + (i + 0.5) * S; }
  static double cz(int j) { return -D.hd + (j + 0.5) * S; }
  /** 광장이나 다리 위인지. m 만큼 안쪽이어야 한다 */
  static bool on(double x, double z, double m = 0);
  static bool shut(double x, double z, double p = 0.62);
  /** 가장자리 안으로 끌어들인다. 옮겼으면 true */
  static bool keep(double &x, double &z, double m = 0.5);
  static int cellAt(double x, double z);
  static bool bad(double x, double z) { return block[cellAt(x, z)]; }
  /** 두 점 사이가 끊기지 않고 트여 있는지 */
  static bool clear(double x, double z, double gx, double gz);
  /** (gx, gz) 쪽으로 곧게 갈 수 있는 데까지 */
  static Pt slide(double x, double z, double gx, double gz);
  /** (gx, gz) 쪽으로 뛰어 내릴 자리. 엄폐물은 넘지만 발밑에 땅이 없는 곳은 넘지 않는다 */
  static Pt land(double x, double z, double gx, double gz);
  static int cell(double x, double z);
  /** 막히지 않은 가장 가까운 자리 */
  static Pt free(double x, double z);
  /** (x, z) 에서 (gx, gz) 로 갈 때 바로 향할 자리 */
  Pt next(double x, double z, double gx, double gz);

private:
  void spread(int s, int e);
};
