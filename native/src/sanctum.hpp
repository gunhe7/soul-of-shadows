// 홈의 배경 '영혼의 성소'. Blender 로 미리 그린 빛의 갈래(assets/hall)를 깊이에 맞춰 되살린다.
// 축은 게임과 같다: x 오른쪽, y 위, z 앞(화면 쪽). 단위는 m
#pragma once
#include "render.hpp"

namespace Sanctum {
/** 한 사람이 선 자리. at 은 받침의 윗면 */
struct Spot { V3 at; double s = 1, yaw = 0; };
struct Candle { V3 at; double k = 1; };
struct State {
  Spot spot[5];          // 수호, 검, 마법, 별, 그림자
  V3 glass;              // 모래시계의 가운데
  double glassS = 0.5;
  vector<Candle> candles;
};
extern State S;
/** 이번 장면. mx my 마우스(-1 에서 1), side 장면의 가운데를 옆으로 미는 몫(화면 너비의 절반이 1), dive 모래시계로 빨려 드는 정도, lit 저마다 받는 빛, warm 촛불, beat 영혼의 맥박 */
struct Shot { double time = 0, mx = 0, my = 0, side = 0, dive = 0, lit[5]{}, warm = 1, beat = 0, flare = 0, shade = 1; };
void init(const Pack &pack);
/** 카메라(R::cam)를 성소에 맞춘다 */
void aim(const Shot &o);
/** 지금 묶인 곳에 k 만큼 덮어 그린다. 1 이면 깊이까지 남긴다 */
void draw(const Shot &o, double k);
/** 글씨와 판이 놓이는 가장자리를 어둡게 하는 몫. 화면의 자리는 0 에서 1, y 는 위가 0. 다 그린 위에 검은 막을 덮으면 촛불이 누렇게 죽으므로 빛일 때 줄인다 */
double shade(double x, double y, double k);
} // namespace Sanctum
