// 장면 위에 얹는 판: 메뉴와 글자(Direct2D)를 그려 OpenGL 의 화면에 합친다
#pragma once
#include "canvas.hpp"
#include "draw.hpp"
#include "gl.hpp"

/** 웹의 <canvas> 하나 (paint.cpp) */
class Board final : public Canvas {
public:
  /** 그릴 곳을 바깥에서 준다. 주지 않으면 스스로 만든다 */
  void onto(ID2D1Bitmap1 *b) { given = b; }
  ID2D1Bitmap1 *image() const { return given ? given : own.get(); }
  void done(); // 그리기를 마친다. 이 뒤에 화면에 내놓을 수 있다
  int width() const { return w; }
  int height() const { return h; }
  /** 다른 판을 그대로 옮겨 그린다 */
  void stamp(Board &b, double x, double y);

  void size(int w, int h, double scale) override;
  void save() override;
  void restore() override;
  void translate(double x, double y) override;
  void rotate(double a) override;
  void scale(double x, double y) override;
  void beginPath() override;
  void moveTo(double x, double y) override;
  void lineTo(double x, double y) override;
  void arc(double x, double y, double r, double a0, double a1, bool back = false) override;
  void rect(double x, double y, double w, double h) override;
  void closePath() override;
  void fill() override;
  void stroke() override;
  void clip() override;
  void fillRect(double x, double y, double w, double h) override;
  void strokeRect(double x, double y, double w, double h) override;
  void clearRect(double x, double y, double w, double h) override;
  void fillText(const string &s, double x, double y) override;
  void strokeText(const string &s, double x, double y) override;
  double measure(const string &s) override;
  void drawImage(const Picture *p, double sx, double sy, double sw, double sh, double x, double y, double w, double h) override;

private:
  struct Step { char k; float x, y, r, a, b; bool back; };
  struct Kept { Style fill, stroke; double line, alpha, px; int weight; string family; Align ta; Base tb; bool rj, rc; D2D1::Matrix3x2F m; size_t clips; };
  Ref<ID2D1DeviceContext> c;
  Ref<ID2D1Bitmap1> own;
  ID2D1Bitmap1 *given = nullptr;
  Ref<ID2D1SolidColorBrush> solid;
  int w = 0, h = 0;
  bool open = false;
  D2D1::Matrix3x2F M = D2D1::Matrix3x2F::Identity();
  vector<Step> path;
  vector<Kept> stack;
  vector<bool> clips; // 참이면 층(layer), 거짓이면 네모
  Ref<ID2D1Brush> brush(const Style &s);
  Ref<ID2D1Geometry> shape();
  ID2D1StrokeStyle *pen();
  D2D1_POINT_2F place(const string &s, double x, double y, std::shared_ptr<const Ui::Shaped> &run);
};

/** Direct3D 와 OpenGL 이 함께 쓰는 그림 한 장 (panel.cpp) */
struct Glass {
  int w = 0, h = 0;
  Ref<ID3D11Texture2D> tx;
  Ref<ID2D1Bitmap1> bmp;
  GLuint tex = 0, fbo = 0;
  bool drawn = false; // OpenGL 이 그리고 Direct2D 가 읽는 판. size 보다 먼저 정한다
  void size(int w, int h);
  /** Direct2D 가 쓰기 전에 부른다 */
  void mine();
  /** OpenGL 이 쓰기 전에 부른다. at 은 바뀐 곳 (함께 쓰기가 안 되는 컴퓨터에서만 본다) */
  void theirs(const vector<Ui::Rect> &at);
  /** 그 번호의 그림을 가진 판 */
  static Glass *of(GLuint tex);
  ~Glass();
private:
  void *link = nullptr;
  bool lent = false;
  Ref<ID3D11Texture2D> copy;
  void alone(), dress();
};
namespace Panel {
void init(const Pack &pack);
extern int apart; // 시험할 때: 1 이면 판을 함께 쓸 수 없는 컴퓨터, 2 면 되는 듯하다가 안 되는 컴퓨터
/** 뒤에 비치는 장면을 흐리게 화면으로 옮긴다. s = 흐린 정도(점), lift = 화면의 아래쪽에 비워 둘 줄 */
void haze(GLuint from, int w, int h, double s, int lift);
/** 그림 한 장을 화면 가득 얹는다 (투명도를 미리 곱한 것) */
void lay(GLuint tex, double alpha = 1);
/** 그림을 화면의 네모(점)에 얹는다. H 는 화면의 높이, upright 는 Direct2D 가 그린 것 */
void hang(GLuint tex, const Ui::Rect &at, int H, double alpha, bool upright);
} // namespace Panel
