// 화면 표시: 아래의 조작판, 양쪽 유닛 목록, 작은 지도, 본진 상점, 점수판, 준비 화면 (js/hud.js)
#include "game.hpp"
#include "render.hpp"
#include "panel.hpp"

static const char *const SKILL_KIND[2] = {"스킬", "궁극기"};
static const char *standing(int t) { const double s = D.orbs[t].stance; return s >= 0.5 ? "앞에서 버팁니다" : s >= 0.25 ? "조금 앞으로 나섭니다" : s <= -0.5 ? "멀리 물러나 싸웁니다" : s <= -0.15 ? "조금 물러나 싸웁니다" : ""; }
static int skillIcon(int k, int s) { return k * 2 + s; }
static double levelPower(int k, int lv) { return D.kinds[k].dmg * (1 + 0.05 * (lv - 1)); }
/** 스킬 설명 창에 들어가는 글 */
static string skillTip(int k, int s, int l, int lv) {
  const Skill &Q = D.skills[k][s];
  const double pow = levelPower(k, lv);
  const int top = (int)Q.cd.size(), now = std::max(1, l);
  return cat("<h4>", Q.name, Keys::cap(SKILL_KEYS[s]), "</h4><small>", SKILL_KIND[s], l ? cat(" ", l, "단계") : "", " · 재사용 ", Q.cd[now - 1], "초", Q.range ? cat(" · 사거리 ", Q.range) : "", "</small><p>", skillText(k, s, now, pow), "</p>",
    l && l < top ? cat("<p class=\"up\">다음 단계: ", skillText(k, s, l + 1, pow), " (재사용 ", Q.cd[l], "초)</p>") : "", l ? "" : cat("<p class=\"up\">", D.ult[0], "레벨에 열립니다</p>"));
}
static const string &roleIcon(int k) { return Menus["ROLES"][k].str; }
static El *kept(const char *sel) { static std::unordered_map<const char *, El *> all; El *&e = all[sel]; if (!e) e = $(sel); return e; } // 문서에 늘 있는 요소. 한 번 찾은 것을 다시 쓴다

namespace HUD {
struct Worn { int i, n; bool operator==(const Worn &) const = default; };
struct To { El *n; bool bad; function<void()> go; };
struct Drag { int i; std::optional<Worn> w; double x, y; ElP n; std::optional<To> to; };
struct Left { int i = 0, j = 1 << 20; std::optional<Desk::Spot> at, mate; };
struct Fort { El *b; double hp = 0, t = 0; };
struct Mate { El *b, *bust, *down, *hp, *lv, *orb[3], *ult; };
struct Knob { El *b, *icon, *sweep, *cd, *pips; };
struct Line { ElP n; double t; };
struct Tip { El *n; function<string()> f; };
static std::optional<Drag> drag;
static int me = 0, pick = -1; // pick = 고른 보유 구슬
static std::optional<Worn> worn; // 고른 장착 구슬
static Left left; // 방금 보낸 구슬이 떠난 자리와 칸
static vector<Fort> forts[2];
static vector<int> FORTS[2]; // 점수판에 놓는 타워의 차례: 본진, 쌍둥이 둘, 길 셋
static vector<Mate> allies, foes;
static Knob skills[2], spells[3];
static vector<El *> marks;
static double toastT = 0, hintT = 0, newsT = 0, beat = 0;
static function<void(Json)> send = [](Json) {};
static vector<Line> feed;
static std::optional<Tip> tip;
static SeenP V;
static std::unique_ptr<Board> base, face;
static int mapN = 0;
static double mapT = -1e9;

static Json msg(const char *t, std::initializer_list<std::pair<const char *, int>> l = {}) { Json j = Json::object(); j.set("t", t); for (const auto &[k, v] : l) j.set(k, v); return j; }
static const UnitSeen *mineNow() { return V ? &V->u[me * TEAM + V->me.sel] : nullptr; }

// ------------------------------------------------ 마우스를 올리면 뜨는 설명
static void drawTip() {
  El *t = kept("#tip");
  const string h = tip && !tip->n->hidden ? tip->f() : "";
  t->hide(h.empty());
  if (h.empty()) return;
  setHtml(t, h);
  const double w = wideOf(t), H = tallOf(t);
  const Ui::Rect r = tip->n->rect();
  t->style("left", cat(clampd(r.x + r.w / 2 - w / 2, 8, Ui::doc.w - w - 8), "px")).style("top", cat(std::max(8.0, r.y - H - 14), "px"));
}
static void hover(El *n, function<string()> f) {
  n->hear("pointerenter", [n, f](Event &) { tip = Tip{n, f}, drawTip(); });
  n->hear("pointerleave", [n](Event &) { if (tip && tip->n == n) tip.reset(), drawTip(); });
}

// ------------------------------------------------ 구슬 끌기: 유닛에 놓으면 장착, 같은 구슬에 놓으면 합성, 팔기에 놓으면 팔린다. 장착한 구슬은 보유 구슬에 놓으면 빠진다
static const OrbAt *wornAt(const Worn &w) { if (!V) return nullptr; const auto &o = V->u[me * TEAM + w.i].o; return w.n < (int)o.size() ? &o[w.n] : nullptr; }
static void choose(const Worn &w) { if (worn == w) worn.reset(); else worn = w; Sound::select(); }
static const OrbAt *bagAt(int i) { return V && i >= 0 && i < (int)V->me.bag.size() ? &V->me.bag[i] : nullptr; }
/** 끌기 시작. i = 보유 구슬의 칸, w = 장착한 구슬의 자리 */
static void grab(Event &e, int i, std::optional<Worn> w = {}) {
  if (e.button || !V || !(w ? wornAt(*w) && w->i != V->me.sel : bagAt(i) != nullptr)) return;
  e.prevented = true, drag = Drag{i, w, e.x, e.y, nullptr, {}};
  if (!w) pick = i, worn.reset();
}
static const OrbAt *held() { return drag->w ? wornAt(*drag->w) : bagAt(drag->i); }
/** 구슬이 떠나는 자리: 끌고 있으면 손끝, 아니면 받침의 홈 (r = -1) 이나 장착판의 홈 */
static void from(int i, int r = -1) {
  const auto p = Desk::where(r, i);
  left = {i, 1 << 20, p, {}};
  if (p && drag && drag->n) { const Ui::Rect q = drag->n->rect(); left.at = Desk::Spot{q.x + drag->n->w / 2, q.y + drag->n->h / 2, p->r * 1.15}; }
}
static void sell(int i) { if (bagAt(i)) from(i); send(msg("sell", {{"b", i}})); }
static void sellWorn(Worn w) { from(w.n, w.i), send(msg("sell", {{"i", w.i}, {"n", w.n}})); }
static void takeOff(Worn w) { from(w.n, w.i), send(msg("off", {{"i", w.i}, {"n", w.n}})); }
static void merge(int i) {
  if (const OrbAt *o = bagAt(i)) for (int k = 0; k < (int)V->me.bag.size(); k++) if (const OrbAt &q = V->me.bag[k]; k != i && q.t == o->t && q.l == o->l) { from(i), left.j = k, left.mate = Desk::where(-1, k); break; }
  send(msg("merge", {{"b", i}}));
}
static void put(int i, int n = -1) {
  if (!bagAt(pick)) return toast("주머니에서 구슬을 먼저 고르세요", "#ff9b86"), Sound::no();
  from(pick);
  Json a = msg("equip", {{"b", pick}, {"i", i}});
  if (n >= 0 && (int)V->u[me * TEAM + i].o.size() > n) a.set("n", n);
  send(std::move(a));
}
void equip(int i) { put(i); }
/** 마우스 아래의 놓을 자리 */
static std::optional<To> under(double x, double y) {
  El *t = Ui::pick(x, y);
  const OrbAt *o = held();
  if (!o || !t) return {};
  El *fit = t->up(".fit"), *ally = t->up("#allies .mate"), *slot = t->up("#bag .slot"), *out = t->up("#b-sell, #b-draw"); // 주머니에 도로 넣으면 팔린다
  if (drag->w) {
    const Worn w = *drag->w;
    if (t->up("#bag, #b-off")) return To{kept("#bag"), false, [w] { takeOff(w); }};
    if (out) return To{out, false, [w] { sellWorn(w); }};
    if ((fit && indexOf(fit) != w.i) || ally) return To{fit ? fit : ally, true, [] { toast("먼저 보유 구슬로 뺀 다음에 끼우세요", "#ff9b86"), Sound::no(); }};
    return {};
  }
  if (fit || ally) {
    El *n = fit ? fit : ally, *s = fit ? t->up(".slot") : nullptr;
    const int i = indexOf(n), k = s ? indexOf(s) : -1;
    if (i == V->me.sel) return To{n, true, [] { toast("조종 중인 유닛에게는 끼울 수 없습니다", "#ff9b86"), Sound::no(); }};
    return To{s ? s : n, false, [i, k] { put(i, k); }};
  }
  const int at = drag->i;
  if (slot) {
    const int j = indexOf(slot);
    const OrbAt *q = bagAt(j);
    if (j != at && q && q->t == o->t && q->l == o->l && o->l < LEVELS) return To{slot, false, [at] { merge(at); }};
    return {};
  }
  if (t->up("#b-merge")) return To{kept("#b-merge"), false, [at] { merge(at); }};
  if (out) return To{out, false, [at] { sell(at); }};
  return {};
}
static void letGo() {
  if (!drag) return;
  if (drag->to) drag->to->n->drop("over").drop("no");
  if (drag->n) drag->n->remove();
  Ui::doc.body->drop("carrying");
  for (const ElP &b : kept("#bag")->kids) b->drop("gone");
  drag.reset();
}
static void pull(Event &e) {
  if (!drag) return;
  if (!drag->n) {
    if (hypotv(e.x - drag->x, e.y - drag->y) < 6) return;
    const OrbAt *o = held();
    if (!o) return letGo();
    drag->n = el("div", "carry", orbHtml(*o)), Ui::doc.body->append(drag->n), Ui::doc.body->add("carrying"), Sound::select();
    if (!drag->w) kept("#bag")->kid(drag->i)->add("gone");
  }
  drag->n->style("left", cat(e.x, "px")).style("top", cat(e.y, "px"));
  const auto to = under(e.x, e.y);
  if ((drag->to ? drag->to->n : nullptr) != (to ? to->n : nullptr)) { if (drag->to) drag->to->n->drop("over").drop("no"); if (to) to->n->add(to->bad ? "no" : "over"); }
  drag->to = to;
}
static void dropAt(Event &e) {
  if (!drag) return;
  const auto to = drag->n ? under(e.x, e.y) : std::nullopt;
  if (to) to->go();
  letGo();
}

// ------------------------------------------------ 짓기
constexpr double GAP_W = 9, GAP_H = 8;
/** 작은 지도에서 누른 곳이 전장의 어디인지 */
static Pt spot(const Event &e) {
  const Ui::Rect r = kept("#mini")->rect();
  const double k = std::min(r.w / (D.hw * 2 + GAP_W), r.h / (D.hd * 2 + GAP_H));
  const auto tenth = [](double v) { return jround(v * 10) / 10; };
  return {tenth(clampd((e.x - r.x - r.w / 2) / k, -D.hw, D.hw)), tenth(clampd((e.y - r.y - r.h / 2) / k, -D.hd, D.hd))};
}
void mapSize(int step) {
  mapN = ((int)Store::num("map", 0) + step) % 3;
  kept("#mapbox")->setClass(cat("m", mapN));
  if (step) Store::set("map", mapN), Sound::select();
}
static Mate rowOf(int k, const char *side) {
  const ElP b = el("button", "mate", cat("<i class=\"bust\"></i><b class=\"down\"></b><span class=\"who\">", D.kinds[k].name, "</span><span class=\"hp\"><i></i></span><b class=\"lv\"></b><span class=\"orbs\"><i></i><i></i><i></i></span><i class=\"ult\">", roleIcon(k), "</i>", Keys::cap(cat("soul", k + 1))));
  if (side[1] == 'a') { // 누르고 있으면 그 유닛의 시점, 숫자를 누르면 영혼이 옮겨 간다. 깃든 유닛이 쓰러졌을 때는 어디를 눌러도 옮겨 간다
    b->hear("pointerdown", [k](Event &e) { if (e.button) return; const UnitSeen *q = mineNow(); if (e.target->tag == "kbd" || !q || !q->alive) App::soul(k); else App::gaze("mouse", k); });
    hover(b->find("kbd"), [k] { return cat("<h4>영혼 옮기기", Keys::cap(cat("soul", k + 1)), "</h4><small>재사용 ", RULE.SWAP / 60, "분</small><p>", D.kinds[k].name, "에게 영혼이 옮겨 갑니다. 깃든 유닛이 쓰러졌을 때는 기다리지 않습니다.</p>"); });
  }
  $(side)->append(b);
  Mate m{b.get(), b->find(".bust"), b->find(".down"), b->find(".hp"), b->find(".lv"), {}, b->find(".ult")};
  for (int i = 0; i < 3; i++) m.orb[i] = b->find(".orbs")->kid(i);
  return m;
}
void build() {
  El *C = kept("#console");
  const auto at = [](double x, double y, double w, double h) { return cat("left:calc(", x, "*var(--u));top:calc(", y, "*var(--u));width:calc(", w, "*var(--u));height:calc(", h, "*var(--u))"); };
  // 조작판. 자리는 tools/ui/parts.js 의 그림과 짝을 이룬다
  C->html(cat("<i class=\"bust\" id=\"c-bust\" style=\"", at(17, 15, 62, 62), "\"></i>\n<b id=\"c-dead\" style=\"", at(17, 15, 62, 62), "\"></b>\n<div class=\"gauge hp\" id=\"c-hp\" style=\"", at(104.5, 66.8, 297, 9.2), "\"><i></i><u></u></div><div class=\"gauge xp\" id=\"c-xp\" style=\"", at(104.5, 76.9, 297, 2.4),
    "\"><i></i></div>\n<i class=\"art\" id=\"c-art\"></i>\n<b id=\"c-hpt\" style=\"", at(104.5, 66.1, 297, 9.2), "\"></b><b id=\"c-lv\" style=\"", at(66, 62, 24, 24), "\"></b>\n<div id=\"c-orbs\"></div>\n<button id=\"c-shop\" style=\"", at(422, 52, 118, 31), "\"><i class=\"icon\" style=\"", iconAt(Icon::coin), "\"></i><b></b><span>상점</span>", Keys::cap("shop"), "</button>"));
  const auto knob = [&](const ElP &b, const string &style) { b->attr("style", style), C->append(b); return Knob{b.get(), b->find(".icon"), b->find(".sweep"), b->find(".cd"), b->find(".pips")}; };
  for (int s = 0; s < 2; s++) {
    const ElP b = el("button", "skill", cat("<i class=\"icon\"></i><i class=\"sweep\"></i><b class=\"cd\"></b>", Keys::cap(SKILL_KEYS[s]), "<span class=\"pips\"></span>"));
    b->click([s](Event &) { App::cast(s); }), hover(b.get(), [s] { const UnitSeen *q = mineNow(); return q ? skillTip(q->slot, s, q->sk[s], q->lv) : string(); });
    skills[s] = knob(b, s ? at(162, 10, 52, 52) : at(104, 12, 48, 48));
  }
  for (int i = 0; i < 3; i++) {
    const Spell &S = D.spells[i];
    const ElP b = el("button", "skill small", cat("<i class=\"icon\" style=\"", iconAt(S.id == "rally" ? Icon::rally : S.id == "flash" ? Icon::flash : Icon::heal), "\"></i><i class=\"sweep\"></i><b class=\"cd\"></b>", Keys::cap(S.id)));
    b->click([i](Event &) { App::spell(i); }), hover(b.get(), [i] { const Spell &S = D.spells[i]; return cat("<h4>", S.name, Keys::cap(S.id), "</h4><small>영혼의 주문 · 재사용 ", S.cd >= 180 ? cat(S.cd / 60, "분") : cat(S.cd, "초"), "</small><p>", S.text, "</p>"); });
    spells[i] = knob(b, at(224 + i * 47, 15, 42, 42));
  }
  const ElP rec = el("button", "skill round", cat("<i class=\"icon\" style=\"", iconAt(Icon::recall), "\"></i><i class=\"sweep\"></i>", Keys::cap("recall")));
  rec->id = "c-recall", rec->click([](Event &) { send(msg("recall")); });
  hover(rec.get(), [] { return cat("<h4>귀환", Keys::cap("recall"), "</h4><small>", RULE.RECALL, "초</small><p>움직이지 않고 기다리면 집으로 돌아갑니다. 맞거나 움직이면 끊깁니다.</p>"); });
  knob(rec, at(367, 18, 36, 36));
  for (int i = 0; i < 3; i++) { const ElP n = el("span"); n->attr("style", at(424 + i * 42, 12, 32, 32)), $("#c-orbs")->append(n); }
  $("#c-shop")->click([](Event &) { shop(); });
  for (const char *q : {"#b0", "#b1"}) for (int i = 0; i < 4; i++) { const Boon &B = D.boons[i]; const ElP n = el("span", "boon", cat("<i class=\"icon ", B.id, "\" style=\"", iconAt(Icon::boon + i), "\"></i><b></b>")); hover(n.get(), [i] { return cat("<h4>", D.boons[i].name, "</h4><p>", D.boons[i].text, "</p>"); }), $(q)->append(n); }
  // 거점 셋: 바깥 고리는 점령도, 안쪽 색은 주인
  static const char *const MARK[3] = {"M5 15l7-7 7 7", "M12 6l6 6-6 6-6-6z", "M5 9l7 7 7-7"};
  for (int i = 0; i < 3; i++) {
    const ElP n = el("span", "post", cat("<i></i><svg viewBox=\"0 0 24 24\"><path d=\"", MARK[i], "\"/></svg>"));
    hover(n.get(), [i] { const PostSeen &p = V->po[i]; return cat("<h4>", D.laneNames[i], " 거점</h4><p>", p.own < 0 ? "아직 주인이 없습니다" : p.own == me ? "우리 거점입니다. 집의 포탈로 갈 수 있고 둘레가 보입니다" : "상대의 거점입니다", p.busy ? ". 두 편이 다투는 중입니다" : p.k ? cat(". ", p.by == me ? "우리" : "상대", "가 ", p.k, "% 점령했습니다") : "", "</p>"); });
    $("#posts")->append(n), marks.push_back(n.get());
  }
  // 점수판의 타워 여섯: 바깥에 본진의 문장, 이름 아래에 쌍둥이와 길의 타워. 오른쪽은 거울처럼 놓인다
  for (int p = 0; p < 2; p++) {
    for (int i = 0; i < (int)D.towers.size(); i++) if (D.towers[i].p == p) FORTS[p].push_back(i);
    const auto rank = [](int i) { return D.towers[i].core * 2 + D.towers[i].twin; };
    std::stable_sort(FORTS[p].begin(), FORTS[p].end(), [&](int a, int b) { return rank(a) > rank(b); });
  }
  for (int n = 0; n < 2; n++) for (int j = 0; j < 6; j++) {
    const ElP b = el("span", "fort", "<i></i>");
    hover(b.get(), [n, j] {
      const int p = n ? 1 - me : me, i = FORTS[p][j];
      const TowerSpot &t = D.towers[i];
      const TowerSeen &q = V->b[i];
      bool outer = false;
      for (size_t k = 0; k < D.towers.size(); k++) outer |= D.towers[k].p == p && D.towers[k].lane >= 0 && V->b[k].hp <= 0;
      return cat("<h4>", n ? "상대" : "우리", " ", t.core ? string("본진") : t.twin ? string("쌍둥이") : D.laneNames[t.lane], " 타워</h4><p>", q.hp > 0 ? cat("남은 체력 ", ceil(q.hp / q.max * 100), "%", q.open ? "" : t.core && outer ? ". 쌍둥이 타워를 모두 부숴야 열립니다" : ". 바깥 타워를 하나 부숴야 열립니다") : string("무너졌습니다"), "</p>");
    });
    $(n ? "#f1" : "#f0")->append(b), forts[n].push_back({b.get()});
  }
  for (int k = 0; k < TEAM; k++) allies.push_back(rowOf(k, "#allies"));
  for (int k = 0; k < TEAM; k++) foes.push_back(rowOf(k, "#foes"));
  // 상점
  $("#b-draw")->click([](Event &) { send(msg("draw")); });
  $("#b-merge")->click([](Event &) { merge(pick); });
  $("#b-off")->click([](Event &) { if (worn) takeOff(*worn); });
  $("#b-sell")->click([](Event &) { worn ? sellWorn(*worn) : sell(pick); });
  $("#shop .x")->click([](Event &) { shop(false); });
  const auto look = [](const Event &e, bool on) { const Pt p = spot(e); App::gaze("mouse", -1, p.x, p.z, on); };
  $("#mapbox")->hear("pointerdown", [look](Event &e) { if (!e.button && e.target->id == "mini") look(e, false); });
  $("#mapbox")->hear("pointermove", [look](Event &e) { if (e.buttons & 1) look(e, true); });
  $("#mapbox kbd")->click([](Event &) { mapSize(); }), mapSize(0);
  for (int i = 0; i < BAG; i++) { const ElP b = el("button", "slot"); b->click([i](Event &) { pick = i, worn.reset(), Sound::select(); }), b->hear("pointerdown", [i](Event &e) { grab(e, i); }), kept("#bag")->append(b); }
  Ui::listen("pointermove", pull), Ui::listen("pointerup", dropAt), Ui::listen("blur", [](Event &) { letGo(); });
  for (int i = 0; i < TEAM; i++) {
    const ElP r = el("div", "fit", cat("<i class=\"bust\"></i><div><b>", D.kinds[i].name, "</b><small></small></div><span><button class=\"slot\"></button><button class=\"slot\"></button><button class=\"slot\"></button></span>"));
    int n = 0;
    for (El *s : r->all(".slot")) { const Worn w{i, n++}; s->click([w](Event &e) { e.stopped = true; wornAt(w) ? choose(w) : put(w.i, w.n); }), s->hear("pointerdown", [w](Event &e) { grab(e, -1, w); }); }
    r->click([i](Event &) { put(i); }), $("#fit")->append(r);
  }
}
void start(int p, const string names[2], function<void(Json)> sender) {
  me = p, send = std::move(sender);
  for (int i = 0; i < 2; i++) { // 긴 이름은 글자를 줄여 한 줄에 다 보인다
    const string &s = names[i ? 1 - p : p];
    double em = 0;
    for (size_t k = 0; k < s.size();) em += Ui::decode(s, k) > 0x1100 ? 1 : 0.55;
    $(i ? "#n1" : "#n0")->say(s).style("--fs", fixed(em ? clampd(118 / em, 9.5, 13.5) : 13.5, 1));
  }
  kept("#foes")->add("red"), base = nullptr; // 내 편은 언제나 파랑, 상대는 언제나 빨강
  for (int k = 0; k < TEAM; k++) allies[k].bust->style("--k", k), foes[k].bust->style("--k", k), $("#fit")->kid(k)->find(".bust")->style("--k", k);
  kept("#hud")->hide(false);
  fresh();
}
/** 새 대전: 지난 소식을 지운다 */
void fresh() {
  feed.clear(), toastT = hintT = newsT = 0, pick = -1, worn.reset(), tip.reset();
  kept("#feed")->clear(), shop(false), board(false), drawTip();
  for (const char *q : {"#toast", "#hint", "#news"}) $(q)->drop("on");
}

// ------------------------------------------------ 지도: 땅과 타워와 미니언은 다 보이지만, 유닛은 내 화면에 들어온 것만 보인다
struct Crew { int i; double x, y; bool sel; };
/** 우리 유닛: 왼쪽 목록과 같은 번호를 단 표시. 조종하는 유닛은 금빛이고 제자리에 그린다. 겹치면 번호가 읽히도록 나머지를 조금 벌린다 */
static void crew(Canvas &g, vector<Crew> team, double r, double W, double H) {
  const double R0 = 6.1 * r, gap = R0 * 1.95;
  for (int n = 0; n < 20; n++) for (size_t a = 0; a < team.size(); a++) for (size_t b = a + 1; b < team.size(); b++) {
    Crew &A = team[a], &B = team[b];
    const double d = hypotv(B.x - A.x, B.y - A.y), w = gap - d;
    if (w <= 0) continue;
    const double t = a * 2.4 + b, ux = d > 1 ? (B.x - A.x) / d : cos(t), uy = d > 1 ? (B.y - A.y) / d : sin(t), k = A.sel ? 0 : B.sel ? 1 : 0.5;
    A.x -= ux * w * k, A.y -= uy * w * k, B.x += ux * w * (1 - k), B.y += uy * w * (1 - k);
  }
  g.textAlign = Align::center, g.textBaseline = Base::middle, g.font(800, atof(fixed(9.6 * r, 1).c_str()), "Cinzel, serif");
  std::stable_sort(team.begin(), team.end(), [](const Crew &a, const Crew &b) { return a.sel < b.sel; });
  const auto dot = [&](double x, double y, double q) { g.beginPath(), g.arc(x, y, q, 0, TAU); };
  for (const Crew &q : team) {
    const double x = clampd(q.x, R0 + 2 * r, W - R0 - 2 * r), y = clampd(q.y, R0 + 2 * r, H - R0 - 2 * r);
    const string key = Keys::name(cat("soul", q.i + 1));
    dot(x, y, R0 + (q.sel ? 2.4 : 1.1) * r), g.fillStyle = q.sel ? "#fff0c4" : "rgba(6,3,16,.95)", g.fill();
    if (q.sel) dot(x, y, R0 + 1.1 * r), g.fillStyle = "rgba(8,4,18,.95)", g.fill();
    dot(x, y, R0), g.fillStyle = q.sel ? "#ffd05a" : "#1246ff", g.fill();
    if (!q.sel) g.strokeStyle = "rgba(255,255,255,.9)", g.lineWidth = r, g.stroke();
    g.fillStyle = q.sel ? "#241203" : "#ffffff", g.fillText(letters(key) == 1 ? key : num(q.i + 1), x, y + 0.7 * r);
  }
}
static void mini(const Seen &v) {
  const double now = nowMs();
  if (base && now - mapT < 32) return; // 지도는 1초에 서른 번이면 충분하다
  El *c = kept("#mini");
  Ui::settle();
  if (!c->shown || c->w < 1) return;
  mapT = now;
  const double dpr = std::min(Ui::doc.ratio, 2.0), r = dpr * (mapN == 2 ? 1.9 : mapN ? 1.35 : 1); // r = 표시의 크기: 지도를 키우면 함께 커진다
  const int W = (int)jround(jround(c->w) * dpr), H = (int)jround(jround(c->h) * dpr);
  const double k = std::min(W / (D.hw * 2 + GAP_W), H / (D.hd * 2 + GAP_H));
  const auto X = [&](double x) { return W / 2.0 + x * k; };
  const auto Y = [&](double z) { return H / 2.0 + z * k; };
  const auto disc = [&](Canvas &q, double x, double z, double R0) { q.beginPath(), q.arc(X(x), Y(z), R0, 0, TAU); };
  if (base && (base->width() != W || base->height() != H)) base = nullptr;
  if (!base) {
    base = std::make_unique<Board>();
    Board &q = *base;
    q.size(W, H, 1);
    for (size_t n = 0; n < D.isles.size(); n++) { // 대륙의 해안과 그 안의 광장
      const Isle &s = D.isles[n];
      const Json &far = Menus["COAST"][n];
      q.beginPath();
      for (int j = 0; j < 72; j++) { const double a = j * TAU / 72, d = far[j].n(); q.lineTo(X(s.x + sin(a) * d), Y(s.z + cos(a) * d)); }
      q.closePath(), q.fillStyle = "#26364f", q.fill(), q.strokeStyle = "#0a0618", q.lineWidth = 1.6 * r, q.stroke();
      disc(q, s.x, s.z, s.r * k), q.fillStyle = s.kind == "spring" ? (s.p != me ? "#9a2c44" : "#2f45b8") : s.kind == "home" ? (s.p != me ? "#60182a" : "#1a2468") : "#33205c", q.fill(), q.strokeStyle = "#c99a4a", q.lineWidth = 1.1 * r, q.stroke();
    }
    q.lineWidth = D.BRIDGE_W * 2 * k, q.strokeStyle = "#5b4591";
    for (const Bridge &b : D.bridges) q.beginPath(), q.moveTo(X(b.x0), Y(b.z0)), q.lineTo(X(b.x1), Y(b.z1)), q.stroke();
    for (const Round &b : D.bushes) disc(q, b.x, b.z, b.r * k), q.fillStyle = "rgba(66,70,210,.6)", q.fill();
    q.fillStyle = "#a793cf"; // 엄폐물
    for (const Wall &w : D.walls) q.fillRect(X(w.x - w.hw), Y(w.z - w.hd), std::max(1.6 * r, w.hw * 2 * k), std::max(1.6 * r, w.hd * 2 * k));
    for (const Round &o : D.obstacles) if (o.kind != "altar") disc(q, o.x, o.z, std::max(1.1 * r, o.r * k)), q.fill();
    q.done();
  }
  if (!face) face = std::make_unique<Board>();
  Board &g = *face;
  g.size(W, H, 1);
  const double blink = 0.55 + 0.45 * sin(now / 110);
  g.stamp(*base, 0, 0);
  // 가운데 원판과 남은 시간
  disc(g, 0, 0, 5.2 * k), g.fillStyle = v.fate.spin > 0 ? Color{1, 214 / 255., 120 / 255., blink} : css("rgba(110,70,190,.75)"), g.fill(), g.strokeStyle = "#e9c77f", g.lineWidth = r, g.stroke();
  if (v.ph == "fight" && v.fate.spin <= 0) g.fillStyle = "#ffe9b8", g.font(700, jround(10 * r), "Cinzel, serif"), g.textAlign = Align::center, g.textBaseline = Base::middle, g.fillText(num(std::max(0.0, ceil(v.fate.in))), X(0), Y(0) + r);
  // 거점: 주인의 색으로 채운 원, 테두리에 점령도. 우리 거점은 보이는 둘레까지 옅게
  if (v.ph == "fight") for (size_t i = 0; i < v.po.size(); i++) {
    const PostSpot &p = D.posts[i];
    const PostSeen &q = v.po[i];
    const auto tone = [](int w) { return w < 0 ? "#b9aed6" : w == me ? "#4f86ff" : "#ff4a3c"; };
    if (q.own == me) disc(g, p.x, p.z, D.post.SEE * k), g.fillStyle = "rgba(110,155,255,.10)", g.fill();
    disc(g, p.x, p.z, p.r * k), g.fillStyle = q.own < 0 ? "rgba(200,188,232,.14)" : q.own == me ? "rgba(46,98,255,.42)" : "rgba(240,40,34,.42)";
    if (i != 1) g.fill();
    g.strokeStyle = "rgba(6,3,16,.9)", g.lineWidth = 3.4 * r, g.stroke(), g.strokeStyle = q.busy && blink > 0.55 ? "#ffd98a" : tone(q.own), g.lineWidth = 1.8 * r, g.stroke();
    if (q.k > 0) g.beginPath(), g.arc(X(p.x), Y(p.z), p.r * k, -PI / 2, -PI / 2 + TAU * q.k / 100), g.strokeStyle = tone(q.by), g.lineWidth = 3 * r, g.stroke();
  }
  // 균열: 별 모양. 조짐일 때는 깜박인다
  if (v.rf.st) {
    const double x = X(v.rf.x), y = Y(v.rf.z), R1 = (v.rf.st == 1 ? 7 + 3 * blink : 9) * r;
    disc(g, v.rf.x, v.rf.z, R1 * 1.25), g.fillStyle = "rgba(150,60,255,.38)", g.fill(), g.beginPath();
    for (int i = 0; i < 16; i++) { const double a = i * TAU / 16, d = i % 2 ? R1 * 0.36 : i % 4 ? R1 * 0.68 : R1 * 1.15; g.lineTo(x + sin(a) * d, y - cos(a) * d); }
    g.closePath(), g.fillStyle = v.rf.st == 1 ? "#e6bcff" : "#c07bff", g.fill(), g.strokeStyle = "#1a0730", g.lineWidth = r, g.stroke();
  }
  const char *const col[2] = {me ? "#ff6a56" : "#7ea6ff", me ? "#7ea6ff" : "#ff6a56"}, *const deep[2] = {me ? "#e01022" : "#1246ff", me ? "#1246ff" : "#e01022"}; // 유닛은 미니언과 헷갈리지 않게 더 진한 색
  const bool all = v.ph != "fight";
  for (size_t i = 0; i + 2 < v.mm.size(); i += 3) {
    const int f = v.mm[i + 2];
    disc(g, v.mm[i], v.mm[i + 1], (f & 2 ? 2.5 : f & 4 ? 2.1 : 1.5) * r), g.fillStyle = f & 2 ? "#ffd76a" : col[f & 1], g.fill();
    if (f & 2) g.strokeStyle = col[f & 1], g.lineWidth = 1.2 * r, g.stroke(); // 황금 미니언: 금빛 점에 편의 색 테두리
  }
  for (size_t i = 0; i < D.towers.size(); i++) {
    const TowerSpot &t = D.towers[i];
    const TowerSeen &q = v.b[i];
    const double x = X(t.x), y = Y(t.z), s = (t.core ? 5.6 : t.twin ? 3.2 : 4.4) * r;
    g.beginPath(), g.moveTo(x, y - s), g.lineTo(x + s * 0.8, y), g.lineTo(x, y + s), g.lineTo(x - s * 0.8, y), g.closePath();
    g.fillStyle = q.hp > 0 ? col[t.p] : "#3a3150", g.fill(), g.strokeStyle = q.hp > 0 ? "#ffe9b8" : "#6d5f8a", g.lineWidth = r, g.stroke();
    if (q.hp > 0 && q.hp < q.max) g.fillStyle = "rgba(8,4,18,.8)", g.fillRect(x - s, y + s + r, 2 * s, 2 * r), g.fillStyle = col[t.p], g.fillRect(x - s, y + s + r, 2 * s * q.hp / q.max, 2 * r);
  }
  const View::Camera &cam = View::camera();
  const double hw = cam.dist * 0.46;
  g.strokeStyle = "rgba(255,243,210,.6)", g.lineWidth = r, g.strokeRect(X(cam.x - hw), Y(cam.z - hw * 0.62), hw * 2 * k, hw * 1.2 * k);
  vector<Crew> team;
  for (const UnitSeen &q : v.u) {
    if (!q.alive || q.hid) continue;
    if (q.p == me) { team.push_back({q.slot, X(q.x), Y(q.z), v.me.sel == q.slot}); continue; }
    bool seen = all || View::inView(q.x, q.z); // 아군과 우리 거점 둘레는 화면 밖에 있어도 보인다
    for (size_t i = 0; !seen && i < v.po.size(); i++) seen = v.po[i].own == me && hypotv(q.x - D.posts[i].x, q.z - D.posts[i].z) < D.post.SEE;
    if (!seen) continue;
    disc(g, q.x, q.z, 5.7 * r), g.fillStyle = "rgba(6,3,16,.95)", g.fill();
    disc(g, q.x, q.z, 4.6 * r), g.fillStyle = deep[q.p], g.fill(), g.strokeStyle = "#ffffff", g.lineWidth = 1.3 * r, g.stroke();
  }
  crew(g, team, r, W, H);
  g.done(), c->hold = g.image(), c->paint();
}

// ------------------------------------------------ 상점과 점수판
bool shopping() { return !kept("#shop")->hidden; }
static void drawShop(const Seen &v) {
  const auto &M = v.me;
  const bool here = M.shop, mixed = v.fx[4] > 0;
  const int n = (int)M.bag.size();
  if (pick >= n) pick = n - 1;
  if (pick < 0 && n) pick = 0;
  if (worn && !wornAt(*worn)) worn.reset();
  const OrbAt *o = worn ? wornAt(*worn) : Desk::hides(pick) ? nullptr : bagAt(pick);
  bool pair = false;
  if (o && !worn && o->l < LEVELS) for (int i = 0; i < n; i++) pair |= i != pick && M.bag[i].t == o->t && M.bag[i].l == o->l;
  const bool lift = drag && drag->n;
  const El *over = drag && drag->to ? drag->to->n : nullptr;
  kept("#shop")->on("away", !here);
  setText(kept("#shopnote"), here ? (mixed ? "영혼 혼선이 끝나야 구슬을 끼울 수 있습니다" : "") : cat("집에 있을 때만 쓸 수 있습니다. ", Keys::name("recall"), " 키를 눌러 귀환하세요"));
  setText(kept("#shopgold"), num(M.gold));
  kept("#b-draw")->on("off", !here || M.gold < M.cost || n >= BAG), setText(kept("#b-draw small"), num(M.cost));
  setText(kept("#bagn"), cat(n, " / ", BAG));
  for (int i = 0; i < BAG; i++) { El *b = kept("#bag")->kid(i); setHtml(b, i < n ? orbHtml(M.bag[i]) : ""), setCls(b, cat("slot", i == pick && !worn && i < n ? " on" : "", lift && drag->i == i ? " gone" : "", over == b ? " over" : "")); }
  if (o) {
    const OrbKind &O = D.orbs[o->t];
    const char *s = standing(o->t);
    setHtml(kept("#picked"), cat("<i class=\"orb big t", O.tier, "\" data-l=\"", o->l == 1 ? "★" : o->l == 2 ? "★★" : "★★★", "\" style=\"--c:", o->t % 5, ";--r:", o->t / 5, "\"></i><div><h4 class=\"t", O.tier, "\">", O.name, "</h4><small>", D.tiers[O.tier], " · ", o->l, "단계</small><p>", O.text[o->l - 1], ".</p>", *s ? cat("<p class=\"stand\">끼운 유닛이 ", s, "</p>") : "", "</div>"));
  } else setHtml(kept("#picked"), !worn && Desk::hides(pick) ? "" : "<p class=\"none\">뽑은 구슬을 끌어다 유닛에게 놓으세요</p>");
  const bool stuck = worn && (mixed || worn->i == M.sel); // 조종하는 유닛의 구슬과 혼선 중인 구슬은 손대지 못한다
  kept("#b-merge")->hide(!!worn).on("off", !here || !pair), kept("#b-off")->hide(!worn).on("off", !here || stuck || n >= BAG);
  kept("#b-sell")->on("off", !here || !o || stuck), kept("#bag")->on("over", over && over == kept("#bag"));
  setText(kept("#b-sell small"), o ? cat("+", orbSell(o->t, o->l)) : ""), setText(kept("#b-merge small"), o && o->l < LEVELS ? cat(o->l + 1, "단계") : "");
  vector<Desk::Row> rows;
  for (int i = 0; i < TEAM; i++) {
    El *r = kept("#fit")->kid(i);
    const UnitSeen &q = v.u[me * TEAM + i];
    const OrbAt *same = nullptr;
    if (o) for (const OrbAt &x : q.o) if (x.t == o->t) { same = &x; break; }
    const bool sel = M.sel == i, up = same && same->l == o->l && o->l < LEVELS, can = here && o && !worn && !sel && !mixed && !(same && same->l >= o->l && !up);
    setCls(r, cat("fit", sel ? " sel" : "", can ? " can" : "", over == r ? (drag->to->bad ? " no" : " over") : ""));
    setText(r->find("small"), sel ? "조종 중에는 끼울 수 없습니다" : can && up ? cat("같은 구슬 · ", o->l + 1, "단계로 합성") : cat(D.kinds[i].role, " · 레벨 ", q.lv));
    El *box = r->kid(2);
    for (int k = 0; k < SLOTS; k++) { El *s = box->kid(k); setHtml(s, k < (int)q.o.size() ? orbHtml(q.o[k]) : ""), setCls(s, cat("slot", worn == Worn{i, k} ? " on" : "", lift && drag->w == Worn{i, k} ? " gone" : "", over == s ? " over" : "")); }
    rows.push_back({q.o, can, sel, worn && worn->i == i ? worn->n : -1, lift && drag->w && drag->w->i == i ? drag->w->n : -1});
  }
  Desk::sync({M.bag, o && !worn ? pick : -1, lift ? drag->i : -9, std::move(rows), here && M.gold >= M.cost && n < BAG, here, M.cost});
}
void shop() { shop(!shopping()); }
void shop(bool on) {
  if (shopping() == on) return;
  kept("#shop")->hide(!on);
  if (!on) { worn.reset(), letGo(), Desk::close(); return; }
  Sound::open(), board(false);
  if (V) drawShop(*V);
  Desk::open();
  if (V) drawShop(*V);
}
static void drawBoard(const Seen &v) {
  const auto side = [&](int p) {
    string o = cat("<table class=\"", p != me ? "red" : "blue", "\"><thead><tr><th colspan=\"2\">", esc(v.names[p]), "</th><th>레벨</th><th>처치 / 죽음 / 도움</th><th>막타</th><th>구슬</th></tr></thead><tbody>");
    for (int i = 0; i < TEAM; i++) {
      const UnitSeen &q = v.u[p * TEAM + i];
      o += cat("<tr class=\"", q.alive ? "" : "dead", p == me && v.me.sel == q.slot ? " sel" : "", "\"><td><i class=\"bust", p != me ? " red" : "", "\" style=\"--k:", q.slot, "\"></i></td><td>", D.kinds[q.slot].name, q.alive ? "" : cat("<small>", ceil(q.down), "초</small>"), "</td><td>", q.lv, "</td><td>", q.kda[0], " / ", q.kda[1], " / ", q.kda[2], "</td><td>", q.cs, "</td><td class=\"orbs\">", join(q.o, [](const OrbAt &a) { return orbHtml(a); }), "</td></tr>");
    }
    return o + "</tbody></table>";
  };
  setHtml(kept("#board .body"), side(me) + side(1 - me));
}
void board(bool on) {
  if (kept("#board")->hidden == !on) return;
  kept("#board")->hide(!on);
  if (on && V) drawBoard(*V);
}

// ------------------------------------------------ 한 장면
static string effects(const Seen &v) {
  vector<string> l;
  if (v.fx[0] > 0) l.push_back(cat("암전 ", ceil(v.fx[0]), "초. 내 유닛과 타워, 우리 거점 둘레만 보입니다"));
  if (v.fx[1] > 0) l.push_back(cat("과부하 ", ceil(v.fx[1]), "초. 스킬과 구슬이 두 배로 빨리 돌아옵니다"));
  if (v.fx[2]) l.push_back("다음 미니언은 금화를 두 배로 줍니다");
  if (v.fx[3] > 0) l.push_back(cat("역전 방벽 ", ceil(v.fx[3]), "초"));
  if (v.fx[4] > 0) l.push_back(cat("영혼 혼선 ", ceil(v.fx[4]), "초. 조종하지 않는 유닛의 구슬이 서로 바뀌었습니다"));
  return join(l, [](const string &s) { return s; }, " · ");
}
/** 재사용 시간을 어둠이 도는 바늘과 숫자로 보인다 */
static void cool(const Knob &b, double left, double all) {
  b.sweep->style("--f", fixed(clampd(left / all), 3));
  setText(b.cd, left > 0.05 ? (left < 1 ? fixed(left, 1) : num(ceil(left))) : "");
}
static void mates(vector<Mate> &list, const UnitSeen *us, const Seen &v, bool own) {
  for (int i = 0; i < TEAM; i++) {
    const Mate &b = list[i];
    const UnitSeen &q = us[i];
    const bool sel = own && v.me.sel == i, seen = own && App::look && App::look->i == i, over = drag && drag->to && drag->to->n == b.b;
    setCls(b.b, cat("mate", sel ? " sel" : "", seen ? " seen" : "", own && !sel && q.alive && (v.me.so <= 0 || !us[v.me.sel].alive) ? " go" : "", q.alive ? "" : " dead", q.mix ? " mix" : "", own && q.hide ? " hide" : "", q.hid ? " unseen" : "", q.call ? " call" : "", over ? (drag->to->bad ? " no" : " over") : ""));
    setText(b.lv, num(q.lv)), setText(b.down, q.alive ? "" : num(ceil(q.down)));
    if (q.max > 0) b.hp->style("--k", fixed(q.hp / q.max, 3)); // 보이지 않는 상대는 마지막으로 본 체력
    for (int n = 0; n < 3; n++) setHtml(b.orb[n], n < (int)q.o.size() ? orbHtml(q.o[n]) : "");
    if (own) setCls(b.ult, q.sk[1] && q.cd[1] <= 0 ? "ult on" : "ult");
  }
}
static string mmss(double s) { char b[24]; snprintf(b, sizeof b, "%d:%02d", (int)(s / 60), (int)ceil(s) % 60); return b; }
static void until(const char *b, const char *span, const char *box, double s, string_view name, bool hot) { setText(kept(b), mmss(ceil(s))), setText(kept(span), name), setCls(kept(box), hot ? "until hot" : "until"); }
/** aim = 지금 겨누고 있는 스킬 자리 */
void draw(const SeenP &p, double dt, int aim) {
  V = p;
  const Seen &v = *p;
  const UnitSeen *mine = &v.u[me * TEAM], *theirs = &v.u[(1 - me) * TEAM];
  const auto &M = v.me;
  const UnitSeen &q = mine[M.sel];
  const bool fight = v.ph == "fight";
  kept("#hud")->attr("data-ph", v.ph);
  for (int n = 0; n < 2; n++) for (int j = 0; j < 6; j++) {
    Fort &f = forts[n][j];
    const int i = FORTS[n ? 1 - me : me][j];
    const TowerSpot &t = D.towers[i];
    const TowerSeen &b = v.b[i];
    if (b.hp < f.hp) f.t = 1.2; // 맞고 있는 타워는 깜박인다
    f.hp = b.hp, f.t = std::max(0.0, f.t - dt), setCls(f.b, cat("fort", n ? " red" : "", t.core ? " core" : t.twin ? " twin" : "", b.hp <= 0 ? " x" : cat(b.hp < b.max ? " low" : "", f.t > 0 ? " hit" : ""))), f.b->style("--h", cat(ceil(b.hp / b.max * 50) * 2, "%"));
  }
  setText(kept("#k0"), num(v.kills[me])), setText(kept("#k1"), num(v.kills[1 - me]));
  // 시계
  const double rest = RULE.TIME - v.c;
  const bool hurry = fight && rest < 61;
  setText(kept("#clock"), fight ? mmss(hurry ? ceil(rest) : floor(v.c)) : "");
  // 영혼을 다시 옮길 수 있을 때, 원판이 발동할 때, 균열이 열릴 때까지
  kept("#untils")->hide(!fight);
  if (fight) {
    if (M.so <= 0) setText(kept("#u-soul span"), "영혼 이동"), setText(kept("#u-soul b"), "가능"), setCls(kept("#u-soul"), "until ready"); else until("#u-soul b", "#u-soul span", "#u-soul", M.so, "영혼 이동", false);
    until("#u-wheel b", "#u-wheel span", "#u-wheel", v.fate.in, v.fate.spin > 0 ? "도는 중" : "원판 발동", v.fate.in <= 5);
    until("#u-rift b", "#u-rift span", "#u-rift", v.rf.left, v.rf.st == 2 ? string_view(D.beasts[v.rf.kind].name) : v.rf.st ? "균열 열림" : "공허의 균열", v.rf.st == 1);
  }
  // 거점
  int at = -1, gate = -1;
  if (q.alive && fight) for (int i = 0; i < 3 && at < 0; i++) if (hypotv(q.x - D.posts[i].x, q.z - D.posts[i].z) < D.posts[i].r) at = i;
  kept("#posts")->hide(!fight);
  for (size_t i = 0; i < v.po.size(); i++) { const PostSeen &o = v.po[i]; setCls(marks[i], cat("post", o.own < 0 ? "" : o.own == me ? " us" : " them", o.by < 0 ? "" : o.by == me ? " up" : " down", o.busy ? " busy" : "", (int)i == at ? " here" : "")), marks[i]->style("--k", cat(o.k, "%")); }
  if (q.ga) for (int i = 0; i < 3 && gate < 0; i++) if (hypotv(q.x - D.doors[me][i].x, q.z - D.doors[me][i].z) < D.post.DOOR + 0.3) gate = i;
  string holding;
  if (at >= 0) { const PostSeen &o = v.po[at]; const string name = D.laneNames[at] + " 거점"; holding = o.busy ? name + ": 상대가 함께 있어 점령이 멈췄습니다" : o.by == 1 - me ? cat(name, ": 상대가 채운 ", o.k, "%를 걷어 내는 중") : o.own == me ? "" : cat(name, " 점령 중 ", o.k, "%"); }
  // 가운데 위의 알림 한 줄
  bool some = false;
  for (int i = 0; i < TEAM; i++) some |= mine[i].alive;
  const bool lost = fight && !q.alive && M.fly <= 0 && some;
  string text;
  if (!fight) {}
  else if (lost) text = "영혼이 옮겨 갈 유닛을 고르세요. " + Keys::span("soul");
  else if (App::look) text = App::look->i >= 0 ? D.kinds[App::look->i].name + "의 시점" : "지도로 보는 중";
  else if (M.ral > 0) text = cat("집합! 아군이 ", ceil(M.ral), "초 동안 곁에서 함께 싸웁니다");
  else if (gate >= 0) text = D.laneNames[gate] + " 거점으로 이동합니다";
  else if (!holding.empty()) text = holding;
  else if (v.fate.spin > 0) text = "가운데 제단의 원판이 돌고 있습니다";
  else if (text = effects(v); text.empty() && hurry) text = "곧 달이 집니다. 타워가 더 온전한 쪽이 이깁니다";
  setText(kept("#band"), text);
  setCls(kept("#top"), hurry ? "danger" : lost || App::look || M.ral > 0 || v.fate.spin > 0 ? "day" : "");
  mates(allies, mine, v, true), mates(foes, theirs, v, false);
  for (int s = 0; s < 2; s++) for (int i = 0; i < 4; i++) { El *n = kept(s ? "#b1" : "#b0")->kid(i); const double t = fight ? v.bn[s ? 1 - me : me][i] : 0; n->hide(t <= 0); if (t > 0) setText(n->find("b"), num(t)), n->style("--f", fixed(t / D.rift.BOON, 3)); }

  // 조작판
  kept("#c-bust")->style("--k", M.sel);
  setCls(kept("#console"), q.alive ? "" : "dead");
  setText(kept("#c-dead"), q.alive ? "" : num(ceil(q.down))), setText(kept("#c-lv"), num(q.lv));
  const double full = std::max(q.max, q.hp + q.sh);
  kept("#c-hp")->style("--h", fixed(100 * q.hp / full, 1) + "%").style("--s", fixed(100 * q.sh / full, 1) + "%"), setCls(kept("#c-hp"), q.hp < q.max * 0.3 ? "gauge hp low" : "gauge hp");
  setText(kept("#c-hpt"), q.alive ? cat(q.hp, " / ", q.max, q.sh ? cat("  +", q.sh) : "") : "쓰러짐");
  kept("#c-xp")->style("--h", cat(jround(q.xp * 100), "%"));
  for (int s = 0; s < 2; s++) {
    const Knob &b = skills[s];
    const Skill &Q = D.skills[M.sel][s];
    const int l = q.sk[s], ic = skillIcon(M.sel, s);
    b.icon->style("--ic", ic % 5).style("--ir", ic / 5);
    setCls(b.b, cat("skill", l ? "" : " raw", l && q.cd[s] <= 0 && q.alive ? " live" : "", aim == s ? " aim" : "", s ? " ult" : ""));
    cool(b, l ? q.cd[s] : 0, Q.cd[std::max(0, l - 1)]);
    string pips;
    for (int i = 0; i < (int)Q.cd.size(); i++) pips += i < l ? "<i class=\"on\"></i>" : "<i></i>";
    setHtml(b.pips, pips);
  }
  for (int i = 0; i < 3; i++) cool(spells[i], M.sp[i], D.spells[i].cd), setCls(spells[i].b, cat("skill small", M.sp[i] <= 0 ? " live" : "", D.spells[i].id == "rally" ? (M.ral > 0 ? " rally aim" : " rally") : ""));
  kept("#c-recall .sweep")->style("--f", q.rec ? fixed(1 - q.rec, 3) : "0"), setCls(kept("#c-recall"), q.rec ? "skill round live aim" : "skill round live");
  for (int i = 0; i < 3; i++) setHtml(kept("#c-orbs")->kid(i), i < (int)q.o.size() ? orbHtml(q.o[i]) : "");
  beat = std::max(0.0, beat - dt * 3);
  setText(kept("#c-shop b"), num(M.gold)), setCls(kept("#c-shop"), cat(M.shop ? "here" : "", M.shop && (M.gold >= M.cost || !M.bag.empty()) ? " live" : "", M.gold > 999 ? " big" : "")), kept("#c-shop b")->style("scale", fixed(1 + beat * 0.14, 3));
  if (shopping()) drawShop(v);
  if (!kept("#board")->hidden) drawBoard(v);
  if (tip) drawTip();
  if (v.ph != "prep") mini(v);
  if (toastT > 0 && (toastT -= dt) <= 0) kept("#toast")->drop("on");
  if (hintT > 0 && (hintT -= dt) <= 0) kept("#hint")->drop("on");
  if (newsT > 0 && (newsT -= dt) <= 0) kept("#news")->drop("on");
  for (Line &f : feed) if ((f.t -= dt) <= 0) f.n->remove();
  std::erase_if(feed, [](const Line &f) { return f.t <= 0; });
}

// ------------------------------------------------ 소식
static string who(int id) { return cat("<b class=\"", id / TEAM != me ? "r" : "b", "\">", D.kinds[id % TEAM].name, "</b>"); }
static void line(const string &html) {
  const ElP n = el("li", "", html);
  kept("#feed")->prepend(n), feed.insert(feed.begin(), {n, 7});
  while (feed.size() > 5) feed.back().n->remove(), feed.pop_back();
}
void hear(const Json &e) {
  const string &k = e["k"].str;
  const auto is = [&](const char *s) { return k == s; };
  const int id = e["id"].i(-1), by = e["by"].i(-1), i = e["i"].i(), p = e["p"].i();
  const auto beast = [&]() -> const BeastKind & { return D.beasts[i]; };
  const auto orb = [&]() -> const OrbKind & { return D.orbs[std::max(0, orbOf(e["t"].str))]; };
  const auto quoted = [&](const char *a, const char *b) { return josa(orb().name, a, b); };
  if (is("die")) line(e["void"] ? "<b>균열의 몬스터</b> <i>⚔</i> " + who(id) : by >= 0 ? who(by) + " <i>⚔</i> " + who(id) : who(id) + " 쓰러짐");
  else if (is("fall")) {
    const bool own = p == me, core = (bool)e["core"], twin = (bool)e["twin"];
    line(cat("<b class=\"", own ? "b" : "r", "\">", core ? string("본진") : twin ? string("쌍둥이") : D.laneNames[e["lane"].i()], " 타워</b> 무너짐"));
    if (core) return;
    int rest = 0;
    for (int t = 0; t < (int)D.towers.size(); t++) rest += D.towers[t].p == p && !D.towers[t].core && D.towers[t].twin == twin && t != id - 10 && V && V->b[t].hp > 0;
    const string whose = own ? "우리" : "상대의";
    news(own ? "타워를 잃었습니다" : "타워를 부쉈습니다", twin ? whose + (rest ? " 쌍둥이 타워가 하나 남았습니다" : " 본진 타워가 열렸습니다") : rest == 2 ? whose + " 쌍둥이 타워가 열렸습니다" : cat(whose, " 바깥 타워가 ", rest ? "하나 남았습니다" : "모두 무너졌습니다"), own ? "#ff8a72" : "#ffe2a0");
  } else if (is("card")) Cards::fate(i, RULE.FATE_SHOW);
  else if (is("fate")) {
    const Fate &F = D.fates[i];
    const V3 c = A.fates[i].tint;
    const auto tone = [](double x) { return jround(120 + 135 * std::min(1.0, x)); };
    news(F.name, cat(F.text, ".", F.id != "ward" || p == 2 ? "" : p == me ? " 이번에는 우리 편입니다" : " 이번에는 상대 편입니다"), cat("rgb(", tone(c.x), ",", tone(c.y), ",", tone(c.z), ")"), 3.6);
  } else if (is("take")) {
    const bool own = p == me;
    const string name = D.laneNames[i] + " 거점";
    line(cat("<b class=\"", own ? "b" : "r", "\">", own ? "우리" : "상대", "</b> ", name, " 점령"));
    if (own) news(name + " 점령", "집의 포탈로 이곳에 순간이동할 수 있습니다", "#a9c6ff", 2.8);
    else if (e["o"].i(-1) == me) news(name + "을 빼앗겼습니다", "이곳으로 가는 포탈이 닫혔습니다", "#ff8a72", 2.8);
  } else if (is("siege")) toast(cat("상대가 ", D.laneNames[i], " 거점을 빼앗고 있습니다"), "#ff9b86");
  else if (is("omen")) news("공허의 균열", "보랏빛 별이 가리키는 곳에서 곧 몬스터가 나옵니다", "#d9b0ff", 3.4);
  else if (is("breach")) news(beast().name, beast().text, "#d9b0ff", 3.6);
  else if (is("seal")) toast(josa(beast().name, "이", "가") + " 균열 너머로 돌아갔습니다", "#d9b0ff");
  else if (is("boon")) {
    const bool own = p == me;
    const Boon &B = D.boons[e["b"].i()];
    line(cat(who(id), " <i>⚔</i> <b>", beast().name, "</b>")), news(B.name + (own ? "" : " (상대)"), cat(own ? "우리" : "상대", " 편이 ", josa(beast().name, "을", "를"), " 쓰러뜨렸습니다. ", D.rift.BOON, "초 동안 ", B.text), own ? "#ffe2a0" : "#ff8a72", 3.8);
  } else if (is("unmix")) toast("구슬이 원래 주인에게 돌아왔습니다", "#9ff0b8");
  else if (is("soul")) toast(cat(e["why"].str == "down" ? "깃든 유닛이 쓰러져 " : "", "영혼이 ", D.kinds[e["to"].i()].name, "에게 옮겨 갔습니다"), "#ffe08a");
  else if (is("draw")) {
    pick = 99, worn.reset();
    const int tier = orb().tier;
    if (Desk::drawn(orbOf(e["t"].str), orb().name, V ? (int)V->me.bag.size() : 0)) return Sound::scoop(tier);
    static const char *const TONE[3] = {"#e6dcf7", "#9fd0ff", "#ffcf72"};
    Sound::draw(tier), toast(cat(D.tiers[tier], " 구슬 '", quoted("'을", "'를"), " 뽑았습니다"), TONE[tier]);
  } else if (is("merge")) Desk::fused(orbOf(e["t"].str), left.at, left.mate, left.i - (left.j < left.i)), Sound::merge(e["l"].i()), toast(cat("'", orb().name, "' ", e["l"].i(), "단계로 합성했습니다"), "#ffcf72");
  else if (is("equip")) {
    const int slot = e["slot"].i(), t = orbOf(e["t"].str), back = orbOf(e["back"].str);
    const bool up = (bool)e["up"];
    if (Desk::fitted(slot, e["n"].i(), t, left.at, back >= 0 ? back : up ? t : -1, back >= 0 ? left.i : -1)) Sound::lock(back >= 0, up); else Sound::equip(up);
    toast(cat(D.kinds[slot].name, ": '", orb().name, "' ", up ? cat(e["l"].i(), "단계로 강해졌습니다") : "장착"), "#e6dcf7");
  } else if (is("gold")) { if (V && id == me * TEAM + V->me.sel) beat = 1; }
  else if (is("off")) worn.reset(), Desk::loosed(orbOf(e["t"].str), left.at, V ? (int)V->me.bag.size() : 0), Sound::equip(false), toast(cat(D.kinds[e["slot"].i()].name, ": '", quoted("'을", "'를"), " 뺐습니다"), "#e6dcf7");
  else if (is("sell")) {
    beat = 1, worn.reset();
    if (Desk::sold(orbOf(e["t"].str), left.at)) Sound::pouch();
    Sound::gold(true), toast(cat("'", quoted("'을", "'를"), " 팔아 ", e["n"].n(), "금화를 얻었습니다"));
  } else if (is("no")) toast(e["why"].str, "#ff9b86");
}
void toast(string_view t, string_view c) { setText(kept("#toast"), t), kept("#toast")->style("color", c).add("on"), toastT = 1.9; }
void news(string_view title, string_view text, string_view c, double s) { El *n = kept("#news"); n->find("b")->say(title).style("color", c), n->find("p")->say(text), again(n, "on"), newsT = s; }
void hint(string_view t, double s) { setText(kept("#hint"), t), kept("#hint")->add("on"), hintT = s; }
void banner(string_view title, string_view text, End o) {
  El *b = kept("#banner");
  shop(false), board(false);
  b->setClass(cat(o.lose ? "lose" : "victor", o.big ? " big" : "")).hide(false);
  b->find("h1 span")->say(title), b->find("p")->say(text);
  static const std::pair<const char *, const char *> ROWS[] = {{"쓰러뜨린 유닛", "kills"}, {"부순 타워", "tow"}, {"잡은 미니언", "last"}, {"모은 금화", "gold"}, {"뽑은 구슬", "drawn"}};
  string s;
  if (o.stat.size()) {
    const auto n = [&](int p, const char *k) { return jround(o.stat[p][k].n()); };
    const auto side = [&](int p) { return cat("<b class=\"", p == me ? "us" : "them", "\">", esc(o.names[p]), "</b>", join(ROWS, [&](const auto &r) { return cat("<em class=\"", n(p, r.second) >= n(1 - p, r.second) ? "top" : "", "\">", comma(n(p, r.second)), "</em>"); })); };
    s = cat("<i></i>", join(ROWS, [](const auto &r) { return cat("<span>", r.first, "</span>"); }), side(me), side(1 - me));
  }
  b->find(".stat")->html(s);
  if (El *r = b->find(".rr")) r->remove();
  if (o.extra) b->find(".fate")->prepend(o.extra);
  El *acts = b->find(".acts");
  acts->clear();
  for (Act &a : o.acts) acts->append(button(cat("pill ", a.cls), a.name, std::move(a.f)));
}
/** 마지막 장면: 정보를 모두 걷고 위아래를 가린다 */
void curtain(bool win) { shop(false), board(false), Ui::doc.body->add("fin").add(win ? "won" : "lost"); }
void veil() { El *q = kept("#veil"); q->setClass(""), Ui::settle(), q->setClass("on"); }
static void unveil() { Ui::doc.body->drop("fin").drop("won").drop("lost"), kept("#veil")->setClass(""); }
void hideBanner() { kept("#banner")->hide(true), unveil(); }
void hide() {
  unveil(), Cards::stop();
  for (const char *q : {"#hud", "#banner", "#prep", "#count", "#shop", "#board", "#tip"}) $(q)->hide(true);
  tip.reset(), kept("#hint")->drop("on");
}
} // namespace HUD

// ------------------------------------------------ 준비 화면
namespace Prep {
static int sel = -1;
static bool ready = false;
static function<void(Json)> tell;
static void draw() {
  El *roles = kept("#roles"), *kit = kept("#kit"), *go = kept("#prepgo");
  for (int i = 0; i < roles->count(); i++) roles->kid(i)->on("on", sel == i).attr("aria-pressed", sel == i ? "true" : "false");
  kit->clear();
  for (int s = 0; s < 2; s++) kit->append(el("div", "", cat("<i class=\"icon\" style=\"", iconAt(skillIcon(sel, s)), "\"></i><div><small>", SKILL_KIND[s], "</small><b>", D.skills[sel][s].name, Keys::cap(SKILL_KEYS[s]), "</b><p>", skillText(sel, s, 1, D.kinds[sel].dmg), "</p></div>")));
  go->say(ready ? "준비 취소" : "준비 완료").on("gold", !ready);
}
static void choose(int i) { sel = i, Sound::select(), draw(); Json j = Json::object(); j.set("sel", i), tell(std::move(j)); }
void open(const Seen &, function<void(Json)> sender, int first) {
  static bool made = false;
  sel = first, ready = false, tell = std::move(sender);
  Json j = Json::object();
  j.set("sel", sel), tell(std::move(j));
  if (!made) {
    made = true;
    kept("#prepgo")->click([](Event &) { ready = !ready, Sound::click(), draw(); Json j = Json::object(); j.set("sel", sel), j.set("ready", ready), tell(std::move(j)); });
    kept("#prepmore")->click([](Event &) { Sound::click(), Cards::codex(); });
  }
  kept("#roles")->clear();
  for (int i = 0; i < TEAM; i++) {
    const ElP b = Cards::make(cat("unit:", i, ":0"));
    b->append(Ui::parse(Keys::cap(cat("soul", i + 1)))[0]), b->click([i](Event &) { choose(i); });
    kept("#roles")->append(b);
  }
  draw();
  kept("#prep")->drop("out").hide(false);
  Cards::cast(kept("#roles"));
}
void pick(int i) { if (sel >= 0 && !kept("#prep")->hidden && !kept("#prep")->has("out")) choose(i); }
void update(const Seen &v) {
  setText(kept("#prepclock"), num(std::max(0.0, ceil(v.c))));
  setText(kept("#prepfoe"), v.ready[1 - v.p] ? "상대는 준비를 마쳤습니다" : "상대가 준비하고 있습니다");
}
void close() {
  El *n = kept("#prep");
  if (n->hidden) return;
  n->add("out"), Modal::close(), Ui::after(420, [n] { if (n->has("out")) n->hide(true); });
}
} // namespace Prep
