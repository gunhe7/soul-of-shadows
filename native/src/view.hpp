// 보여 주기 (js/view.js): 규칙이 내준 모습과 소식을 3D 장면과 효과로 바꾼다. 규칙은 하나도 바꾸지 않는다
#pragma once
#include "canvas.hpp"
#include "motion.hpp"
#include "seen.hpp"

extern V3 TEAM_COL[3], TEAM_HOT[3]; // 내 편은 언제나 파랑, 상대는 언제나 빨강, 그리고 균열의 보라
extern const char *const BOON_HEX[4];
V3 orbCol(int t, double k = 0.45);
V3 orbCol(const char *t, double k = 0.45);

namespace View {
struct Camera { double x = 0, z = 0, dist = 27; };
/** 겨누는 스킬 (k 0 스킬, 1 궁극기) */
struct Aim { double x, z; int k; };
/** 들여다보는 아군(i)이나 지도의 한 곳(i 가 -1) */
struct Gaze { int i = -1; double x = 0, z = 0; };
struct Tag { double x = 0, y = 0, a = 0; }; // 홈에서 머리 위에 뜨는 이름: 자리와 짙기
struct More { std::optional<Aim> aim; double zoom = 1, fire = 0; std::optional<Gaze> look; bool range = false; double way = 0; bool bare = false; const Tag *tags = nullptr; };
/** 홈: sel 고른 유닛, mx my 마우스(-1 에서 1), dive 대전으로 빨려 드는 정도, side 오른쪽 명패와 왼쪽 단추들이 차지하는 너비의 차이, over 마우스가 올라간 유닛 */
struct Hall { int sel = 0; double mx = 0, my = 0, dive = 0, side = 0; int over = -1; };

void init(Canvas *over, std::function<void(const char *)> stage = {});
void reset(int p, bool keep = false);
void hear(const Json &e);
void frame(const SeenP &v, double dt, const More &more = {});
void home(double dt, const Hall &h);
void ready(); // 다음 장면에서 자주 쓸 글자를 미리 만들어 둔다
/** 홈에서 다른 유닛을 고르면 영혼이 그리로 날아간다 */
void moveTo(int a, int b);
int pickAt(double px, double py);
/** 내 유닛에게서 화면의 (px, py) 를 보는 방향 */
double way(double px, double py);
bool inView(double x, double z);
double dark();
const Camera &camera();
/** 화면에 보이는 유닛의 자리 */
struct Spot { double x, z, yaw, gone; };
Spot unit(int id);
extern double ratio; // 화면 배율 (devicePixelRatio)
extern unsigned target; // 그림을 남길 곳 (0 = 창)
} // namespace View
