// 유닛 고르기: 카드 앞에 진짜 3D 모델이 선다. 몸을 마우스 쪽으로 틀고, 고르면 무기를 휘두른다
#include "game.hpp"
#include "motion.hpp"
#include "panel.hpp"
#include "render.hpp"

namespace Stand {
static ElP el;
static Glass g;
static struct One { Motion::Body m; double born = -1, lit = 0.6, on = 0, yaw = 0, next = 0; } who[TEAM];
static bool live = false;
static int sel = 0, turn = 0;
static double last = 0, pan = 0;
// 카드의 그림 칸에서 유닛 하나가 차지하는 자리 (카드의 단위 --p). 옆과 위로 조금 튀어나온다
constexpr double CARD = 276, SIDE = 46, ROOF = 84, FOOT = 8, ART = 246;
constexpr double SIZE[TEAM] = {1.0, 1.08, 0.88, 1.04, 1.28}, FACE[TEAM] = {-0.16, 0.14, 0, -0.12, 0.16}, MOVE[TEAM] = {0, 0, -12, 0, 0}; // 키가 고르게 보이도록, 그리고 저마다 서는 쪽

void open(int s) {
  if (!el) el = Ui::make("canvas", "forge-canvas"), Ui::doc.panes.insert(Ui::doc.panes.begin(), el);
  if (!live) for (int k = 0; k < TEAM; k++) who[k] = {.m = Motion::make(k), .yaw = FACE[k]};
  live = true, sel = s, turn = 0, last = 0;
  $("#roles")->add("live"), $("#prep")->append(el);
}
void choose(int s) {
  sel = s;
  One &o = who[s];
  Motion::begin(o.m, 'a', D.kinds[s].hit), o.next = 0, turn = 0;
}
static void close() { live = false, el->remove(), g.mine(); }
void frame(double now) {
  if (!live) return;
  if ($("#prep")->hidden) return close();
  if (now - last < 10.5 || (last && Modal::shown())) return; // 도감이 위에 열려 있는 동안은 멈춘 그림으로 둔다
  const double dt = last ? std::min((now - last) / 1000, 0.05) : 0.016, time = now / 1000;
  El *const roles = $("#roles");
  const auto cards = roles->all(".cx-card");
  if (cards.size() != TEAM || wideOf(cards[0]) <= 0) return;
  last = now;
  // 판의 자리와 크기
  const double p = wideOf(cards[0]) / CARD;
  const Ui::Rect R0 = roles->rect(), host = $("#prep")->rect(), box{std::floor(R0.x - SIDE * p), std::floor(R0.y - 40 * p), std::ceil(R0.w + SIDE * 2 * p), std::ceil(400 * p)};
  el->style("left", cat(box.x - host.x, "px")).style("top", cat(box.y - host.y, "px")).style("width", cat(box.w, "px")).style("height", cat(box.h, "px"));
  const double k = std::min(std::max(Ui::doc.ratio, 1.0), std::sqrt(4.2e6 / (box.w * box.h)));
  const int W = std::max(2, (int)jround(box.w * k)), H = std::max(2, (int)jround(box.h * k));
  g.drawn = true;
  if (W != g.w || H != g.h) g.mine(), g.size(W, H);
  el->hold = g.bmp.get(), el->glass = g.tex;
  // 몸짓
  const double mx = Ui::mouseX();
  pan = damp(pan, clampd((mx - Ui::doc.w / 2) / Ui::doc.w, -0.5, 0.5) * 0.26, 4, dt);
  vector<R::Stand> list;
  for (int q = 0; q < TEAM; q++) {
    const int i = q == TEAM - 1 ? sel : q < sel ? q : q + 1; // 고른 유닛을 맨 나중에, 맨 위에
    One &o = who[i];
    El *card = cards[i], *art = card->find(".cc-art");
    if (o.born < 0) { if (!card->has("cast")) continue; o.born = time + 0.16; }
    const double age = time - o.born, on = i == sel;
    if (age < 0) continue;
    if (on && (o.next ? time > o.next : (o.next = time + 7, false))) Motion::begin(o.m, "bca"[turn++ % 3], D.kinds[i].hit), o.next = time + 8;
    const Ui::Rect a = art->rect();
    const double z = a.h / std::max(1.0, tallOf(art)), cx = a.x + a.w / 2, near_ = std::exp(-std::pow((mx - cx) / (CARD * p * 1.4), 2));
    o.yaw = dampAng(o.yaw, FACE[i] + clampd((mx - cx) / (CARD * p), -1, 1) * 0.42 * (on ? 1 : 0.35 + 0.65 * near_) + 0.05 * std::sin(time * 0.6 + i), 5, dt);
    o.lit = damp(o.lit, on ? 1.04 : card->hover ? 0.94 : 0.62, 10, dt), o.on = damp(o.on, on, 8, dt);
    Motion::step(o.m, {.dt = dt, .time = time + i * 1.7, .yaw = o.yaw, .s = SIZE[i], .show = 1, .gust = {-1.2 + 1.1 * std::sin(time * 0.7 + i), 0.5, -0.4}});
    const double w = (CARD + SIDE * 2) * p * z * k, h = (ART + ROOF + FOOT) * p * z * k;
    list.push_back({.k = i, .bones = o.m.out.data(), .x = (cx + MOVE[i] * p * z - box.x) * k - w / 2, .y = H - (a.y + a.h - box.y + FOOT * p * z) * k, .w = w, .h = h, .s = SIZE[i], .pan = pan, .lit = o.lit, .on = o.on, .dz = 1 - smooth(0, 0.75, age), .alpha = smooth(0, 0.3, age)});
  }
  g.theirs({}), glBindFramebuffer(GL_FRAMEBUFFER, g.fbo), glClearColor(0, 0, 0, 0), glClear(GL_COLOR_BUFFER_BIT);
  const double fine = k < 1.3 ? 1.5 : 1.1; // 배율이 낮은 화면에서는 더 곱게 그려 줄인다
  if (!list.empty()) R::stands(list, g.fbo, (int)std::ceil((CARD + SIDE * 2) * p * k * fine), (int)std::ceil((ART + ROOF + FOOT) * p * k * fine), time);
  glBindFramebuffer(GL_FRAMEBUFFER, 0);
  if (!el->apart) g.mine(), el->paint();
}
} // namespace Stand
