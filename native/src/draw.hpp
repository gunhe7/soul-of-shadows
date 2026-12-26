// 메뉴를 칠한다 (Direct2D). 문서의 요소를 크롬과 같은 차례와 방법으로 그린다
#pragma once
#include "text.hpp"
#include <d2d1_3.h>
#include <d2d1_1helper.h>
#include <d3d11_1.h>

/** COM 물건의 손잡이 */
template <class T> struct Ref {
  T *p = nullptr;
  Ref() = default;
  Ref(T *q) : p(q) {}
  Ref(const Ref &o) : p(o.p) { if (p) p->AddRef(); }
  Ref(Ref &&o) noexcept : p(o.p) { o.p = nullptr; }
  Ref &operator=(Ref o) noexcept { std::swap(p, o.p); return *this; }
  ~Ref() { if (p) p->Release(); }
  T *operator->() const { return p; }
  T *get() const { return p; }
  T **out() { if (p) p->Release(); p = nullptr; return &p; }
  explicit operator bool() const { return p != nullptr; }
};

namespace Draw {
/** 꾸러미의 그림. 작게 그릴 때 쓰는 반씩 줄인 것들도 함께 갖는다 */
struct Pic { int w = 0, h = 0; vector<Ref<ID2D1Bitmap1>> mip; };
extern Ref<ID3D11Device> d3d;
extern Ref<ID3D11DeviceContext> d3dc;
extern Ref<ID2D1Factory1> d2d;
extern Ref<ID2D1Device> dev;
/** 그리기 장치를 연다. 글꼴(Text::open)보다 뒤에 부른다 */
bool open(const Pack &pack);
Pic *pic(const string &name);
bool sizeOf(const string &name, int &w, int &h); // 풀지 않고 크기만
/** 꾸러미의 그림을 점으로 푼다 (커서와 아이콘에 쓴다) */
vector<u8> pixels(const string &name, int &w, int &h);
Ref<ID2D1DeviceContext> context();
Ref<ID2D1Bitmap1> canvas(int w, int h, const void *px = nullptr); // 그릴 수 있는 판
} // namespace Draw

namespace Ui {
/** 문서를 칠한다. 고칠 곳(at)만 지우고 다시 그린다 */
void paint(ID2D1Bitmap1 *to, const vector<Rect> &at);
/** 뒤를 흐리게 하는 창(backdrop-filter)이 떠 있으면 그 정도 */
double haze();
Rect innerOf(const El &e); // 테두리와 안쪽 여백을 뺀 자리 (변형 없이)
} // namespace Ui
