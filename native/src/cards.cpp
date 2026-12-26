// 카드: 구슬 도감, 유닛 고르기, 가운데 원판의 발동 장면 (js/cards.js). 그리고 게임 방법 (js/guide.js)
// 이름: 구슬은 'chain' 처럼, 원판의 구슬은 'fate:over', 유닛은 'unit:<자리>:<편>'
#include "game.hpp"

namespace Cards {
struct Info { string name, kind, text, up, art; };
static vector<string> cutAt(const string &s) { vector<string> l; size_t a = 0; for (size_t b; (b = s.find(':', a)) != string::npos; a = b + 1) l.push_back(s.substr(a, b - a)); l.push_back(s.substr(a)); return l; }
static int fateOf(const string &id) { for (int i = 0; i < (int)D.fates.size(); i++) if (D.fates[i].id == id) return i; return 0; }
static Info info(const string &type) {
  const auto l = cutAt(type);
  if (l[0] == "fate") { const int i = fateOf(l[1]); const Fate &F = D.fates[i]; return {F.name, "공용 원판", F.text + ".", "", cat("background: url(fate) ", i % 4 * (100 / 3.0), "% ", i / 4 * 100, "% / 400% 200%")}; }
  if (l[0] == "unit") { const Kind &K = D.kinds[atoi(l[1].c_str())]; return {K.name, K.role, K.text + ".", "", ""}; }
  const int i = std::max(0, orbOf(type));
  const OrbKind &O = D.orbs[i];
  return {O.name, cat(D.tiers[O.tier], " · ", O.group), O.text[0] + ".", "3단계: " + O.text[2], cat("background: url(assets/orbs-20.webp) ", i % 5 * 25, "% ", i / 5 * (100 / 3.0), "% / 500% 400%")};
}
static string tint(const string &type) {
  const V3 c = Forge::tintOf(type);
  const auto one = [](double v) { return jround(255 * pow(clampd(v * 1.2), 1 / 2.2)); };
  return cat("rgb(", one(c.x), ",", one(c.y), ",", one(c.z), ")");
}
/** 카드 앞면의 글과 그림 */
static string front(const string &type) {
  const Info d = info(type);
  const auto l = cutAt(type);
  return cat("<div class=\"cc-name\">", d.name, "</div><div class=\"cc-art\">", l[0] == "unit" ? cat("<i class=\"cc-hero\" style=\"--k:", l[1], ";--row:", l[2], "\"></i>") : cat("<span class=\"cc-orb\" style=\"", Forge::on ? "" : d.art, "\"></span>"), "</div><div class=\"cc-type\">", d.kind, "</div><div class=\"cc-desc\"><span>", d.text, "</span>", d.up.empty() ? "" : cat("<span class=\"up\">", d.up, "</span>"), "</div>");
}
/** 늘어놓는 카드 하나 */
ElP make(const string &type, string_view label) {
  const ElP n = el("button", "cutin-card cx-card", front(type));
  n->attr("data-card", type).style("--tint", tint(type)).attr("aria-label", label.empty() ? info(type).name : string(label));
  n->hear("pointermove", [n = n.get()](Event &e) { const Ui::Rect r = n->rect(); n->style("--mx", fixed((e.x - r.x) / r.w, 3)).style("--my", fixed((e.y - r.y) / r.h, 3)); });
  return n;
}
static std::unordered_map<string, void *> faces; // 종류와 크기 -> 찍어 둔 그림
/** box 안의 카드를 한 장씩 찍는다. 그리는 동안은 자리를 비워 두고, 한 장씩 뒤집혀 나온다 */
static Later<void> casting(ElP box) {
  box->add("casting");
  for (;;) {
    El *next = nullptr;
    for (El *n : box->all(".cx-card")) if (!n->has("cast")) { next = n; break; }
    if (!next || !Forge::on || wideOf(next) <= 0) break;
    const ElP n = next->shared_from_this();
    const string type = n->attr("data-card"), id = cat(type, "|", wideOf(next), "x", tallOf(next));
    if (!faces.contains(id)) { void *f = co_await Forge::face(n, type); if (!f) break; faces[id] = f; }
    const ElP c = el("canvas", "cx-face");
    c->hold = faces[id], n->prepend(c), n->add("cast");
  }
  box->drop("casting");
}
void cast(El *box) { casting(box->shared_from_this()); }

// ------------------------------------------------ 도감
static void view(const string &type);
void codex() {
  const ElP box = el("div", "codex");
  const auto grid = [](const vector<string> &list) { const ElP g = el("div", "codex-grid"); for (const string &t : list) { const ElP n = make(t, info(t).name + " 크게 보기"); n->click([t](Event &) { view(t); }), g->append(n); } return g; };
  vector<string> orbs, fates;
  for (const OrbArt &o : A.orbs) orbs.push_back(o.id);
  for (const Fate &f : D.fates) fates.push_back("fate:" + f.id);
  box->append(grid(orbs)), box->append(el("h3", "", "공용 원판의 구슬")), box->append(grid(fates));
  Forge::homeRest(); // 홈의 단추를 그리던 것을 카드가 쓴다
  Modal::open("구슬 도감", box, {.wide = true, .onClose = [] { stop(), Forge::homeWake(); }});
  casting(box);
}

// ------------------------------------------------ 크게 나오는 카드
static int now = 0, count = 0, timer = 0;
static bool leaving = false, waits = false; // waits: 누를 때까지 떠 있다
static void end(int me) {
  if (now != me) return;
  now = 0, Ui::cancel(timer), Forge::cardEnd();
  $("#cutin")->hide(true).clear();
}
static void leave(int me) {
  if (now != me || leaving) return;
  leaving = true, Ui::cancel(timer), $("#cutin")->add("out"), Forge::cardLeave();
  timer = Ui::after(260, [me] { end(me); });
}
void stop() { end(now); }
void close() { leave(now); }
bool shown() { return now != 0; }
/** cls = 'view' (도감에서 고른 카드) | 'fate' (원판의 발동). ms = 떠 있는 시간. 0 이면 누를 때까지 */
static void show(const string &type, const char *cls, string_view who, double ms) {
  static bool wired = false;
  stop();
  El *box = $("#cutin");
  if (!wired) wired = true, box->click([](Event &) { if (waits) close(); });
  const int me = now = ++count;
  leaving = false, waits = !ms;
  box->hide(false).setClass(cat("cutin ", cls, Forge::on ? " fg" : ""));
  box->html(cat("<div class=\"cutin-band\"></div>", who, "<div class=\"cutin-card\" style=\"--tint:", tint(type), "\">", front(type), "</div>", ms ? "" : "<div class=\"cutin-skip\">누르면 닫힙니다</div>"));
  if (Forge::on) Forge::card(*box, type, 2);
  if (ms) timer = Ui::after(std::max(0.0, ms - 270), [me] { leave(me); });
}
static void view(const string &type) { Sound::card(), show(type, "view", "", 0); }
/** 가운데 원판이 멈춘 칸의 구슬이 힘을 낸다 */
void fate(int i, double s) { Sound::cutin(), show("fate:" + D.fates[i].id, "fate", "<div class=\"cutin-who\"><small>공용 원판</small><b>발동</b></div>", s * 1000); }
} // namespace Cards

// ------------------------------------------------ 게임 방법: 게임 안에서 찍은 장면과 짧은 글. 한 장씩 넘겨 본다
namespace Guide {
/** ‹s:soul› 같은 자리표를 지금의 키 이름으로 채운다 */
static string fill(const string &s) {
  static const string A = "‹", B = "›";
  string o;
  for (size_t at = 0;;) {
    const size_t a = s.find(A, at), b = a == string::npos ? a : s.find(B, a);
    if (b == string::npos) { o += s.substr(at); break; }
    const string k = s.substr(a + A.size() + 2, b - a - A.size() - 2);
    const char kind = s[a + A.size()];
    o += s.substr(at, a - at), o += esc(kind == 's' ? Keys::span(k) : kind == 'n' ? Keys::name(k) : Keys::title(k)), at = b + B.size();
  }
  // 긴 글만 작은 글씨로: 한글이 세 자 잇달아 있거나 다섯 자가 넘을 때
  static const string OPEN = "<kbd class=\"s\">";
  for (size_t at = 0; (at = o.find(OPEN, at)) != string::npos; at += 5) {
    const size_t a = at + OPEN.size(), b = o.find("</kbd>", a);
    int all = 0, run = 0, most = 0;
    for (size_t i = a; i < b;) { const int c = Ui::decode(o, i); all++, run = c >= 0xAC00 && c <= 0xD7A3 ? run + 1 : 0, most = std::max(most, run); }
    if (most < 3 && all < 5) o.erase(at + 4, OPEN.size() - 5);
  }
  return o;
}
static int pages() { return Menus["PAGES"].i(); }
static int current(El *g) { const auto l = g->all(".gd-tab"); for (int i = 0; i < (int)l.size(); i++) if (l[i]->has("on")) return i; return 0; }
void show(El *g, int i) {
  const int cur = std::clamp(i, 0, pages() - 1);
  int k = 0;
  for (El *t : g->all(".gd-tab")) t->on("on", k++ == cur);
  k = 0;
  for (El *p : g->all(".gd-page")) p->on("on", k++ == cur);
  g->find("[data-step=-1]")->able(cur != 0), g->find("[data-step=1]")->say(cur == pages() - 1 ? "처음으로" : "다음");
}
void turn(El *g, int d) { show(g, current(g) + d); }
/** 창에 넣을 한 벌을 만든다. codex: 구슬 도감 열기 */
ElP make(function<void(int)> codex) {
  const ElP root = el("div", "guide", fill(Menus["GUIDE"].str));
  root->click([codex, g = root.get()](Event &e) {
    El *t = e.target->up("[data-guide], [data-step], [data-guide-codex]");
    if (!t) return;
    Sound::click();
    const int cur = current(g);
    if (t->hasAttr("data-guide-codex")) { if (codex) codex(cur); return; }
    if (t->hasAttr("data-guide")) return show(g, atoi(t->attr("data-guide").c_str()));
    const int d = atoi(t->attr("data-step").c_str());
    show(g, d > 0 && cur == pages() - 1 ? 0 : cur + d);
  });
  show(root.get(), 0);
  return root;
}
} // namespace Guide
