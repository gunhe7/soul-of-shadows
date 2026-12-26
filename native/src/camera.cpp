// 카메라와 원판의 움직임: 그림을 그리지 않는 셈만 모았다 (그리기는 render.cpp, wheel.cpp)
#include "render.hpp"

static double realNow() {
  static LARGE_INTEGER f = [] { LARGE_INTEGER q; QueryPerformanceFrequency(&q); return q; }(), t0 = [] { LARGE_INTEGER q; QueryPerformanceCounter(&q); return q; }();
  LARGE_INTEGER t;
  QueryPerformanceCounter(&t);
  return (double)(t.QuadPart - t0.QuadPart) * 1000.0 / (double)f.QuadPart;
}
double (*nowMs)() = realNow;

namespace R {
Cam cam;
State state;
int W = 0, H = 0;
double viewW = 1920, viewH = 1080;

void look(double x, double z, double dist, double dx, double dy) {
  const double s = std::sin(cam.pitch), c = std::cos(cam.pitch);
  cam.at = {x + dx, cam.lift, z + dy}, cam.eye = {x + dx, cam.lift + s * dist, z + dy + c * dist};
  const M4 v = lookAt(cam.eye, cam.at, {0, 1, 0});
  cam.VP = mul(perspective(cam.fov, (double)W / H, 2, 130), v), cam.ready = true;
  cam.right = {v[0], v[4], v[8]}, cam.up = {v[1], v[5], v[9]}, cam.fwd = {-v[2], -v[6], -v[10]};
}
V3 ground(double px, double py, double y) {
  const double t = std::tan(cam.fov / 2), nx = ((px / viewW) * 2 - 1) * t * (viewW / viewH), ny = (1 - (py / viewH) * 2) * t;
  const V3 d = cam.fwd + (cam.right * nx + cam.up * ny);
  const double k = (y - cam.eye.y) / d.y;
  return {cam.eye.x + d.x * k, y, cam.eye.z + d.z * k};
}
V3 screen(double x, double y, double z) {
  const V3 p = project(cam.VP, {x, y, z});
  return {(p.x * 0.5 + 0.5) * viewW, (0.5 - p.y * 0.5) * viewH, p.z};
}
} // namespace R

namespace Wheel {
State S;
Claw claws[HOLES];
void step(double dt, const Turn &o) {
  S.now += dt, S.yaw = o.yaw, S.slot = o.slot, S.stud = o.stud;
  S.flare += ((o.turning ? 0.9 : 0) - S.flare) * std::min(1.0, dt * (o.turning ? 12 : 3));
  S.lit += ((o.lit ? 1 : 0) - S.lit) * std::min(1.0, dt * 7);
  S.live += ((o.lit ? 0.55 + 0.45 * std::sin(S.now * 4.5) : 0) - S.live) * std::min(1.0, dt * 8);
  if (S.seatHole >= 0 && (S.seatT += dt) > 1.4) S.seatHole = -1;
  for (int h = 0; h < HOLES; h++) {
    const bool on = !S.up[h];
    double ext = on ? 1 : 0.3, open = on ? 0 : 0.34, tw = 0, k = 9;
    if (h == S.seatHole) {
      if (S.seatT < 0.575) ext = 1.12, open = -0.1, tw = -0.42, k = 42;
      else ext = 1.04, open = -0.04, tw = S.seatT < 0.7 ? 0.12 : 0, k = 24;
    }
    const double f = 1 - std::exp(-dt * k);
    Claw &c = claws[h];
    c.ext += (ext - c.ext) * f, c.open += (open - c.open) * f, c.twist += (tw - c.twist) * f;
  }
}
/** 멈춘 칸의 구슬이 철컥 잠기고 기운이 가운데로 흐른다 */
void seat(int h, V3 glow) { S.seatHole = h, S.seatT = 0.5, S.seatGlow = glow; }
} // namespace Wheel
