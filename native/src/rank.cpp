// 경쟁전: 점수와 티어의 셈(js/rank.js), 휘장과 화면과 결과(js/ranked.js)
#include "net.hpp"

// ------------------------------------------------ 점수. 서버의 규칙이 같은 식으로 검사하므로 숫자를 고치면 서버가 결과를 받아 주지 않는다
namespace Rank {
const std::pair<const char *, const char *> TIERS[8] = {{"bronze", "브론즈"}, {"silver", "실버"}, {"gold", "골드"}, {"platinum", "플래티넘"}, {"diamond", "다이아"}, {"master", "마스터"}, {"grandmaster", "그랜드마스터"}, {"champion", "챔피언"}};
constexpr int K_PLACE = 230, K = 46; // 비슷한 상대면 배치 경기는 한 판에 115, 평소에는 23%
static int cl(double v, int a, int b) { return (int)clampd(v, a, b); }

Of rankOf(Points q) {
  if (!q) return {};
  const int p = cl(*q, 0, MAX_POINTS), tier = std::min(7, p / TIER_SPAN), step = std::min(4, (p - tier * TIER_SPAN) / STEP);
  return {tier, TIERS[tier].first, TIERS[tier].second, 5 - step, p - tier * TIER_SPAN - step * STEP, cat(TIERS[tier].second, " ", 5 - step)};
}
std::pair<State, Change> apply(const State &st, const Game &g) {
  State s = st;
  Change c;
  const double mine = s.points ? *s.points : s.hidden, foe = g.foe ? clampd(*g.foe, 0, MAX_POINTS) : mine, exp = 1 / (1 + pow(10, (foe - mine) / 600));
  c.win = g.win, c.before = rankOf(s.points);
  s.streak = g.win ? std::max(1, s.streak + 1) : std::min(-1, s.streak - 1);
  g.win ? s.wins++ : s.losses++;
  const char *left = g.win ? "상대 기권" : "중도 이탈";
  if (!s.points) { // 배치 경기: 숨은 점수를 크게 움직이고, 다섯 판이 끝나면 티어를 정한다
    const double d = jround(K_PLACE * ((g.win ? 1 : 0) - exp));
    const int top = g.win && g.bot ? std::max(s.hidden, BOT_TOP - 1) : MAX_POINTS - 1; // AI 만 이겨서는 골드까지만 배치된다
    s.hidden = cl(s.hidden + d, 0, top), s.placed++;
    c.placing = true, c.placed = s.placed, c.done = s.placed >= PLACEMENTS;
    if (c.done) s.points = s.peak = s.hidden;
    c.after = rankOf(s.points);
    if (g.left) c.tags.push_back(left);
    return {s, c};
  }
  double d = jround(K * ((g.win ? 1 : 0) - exp));
  d = g.win ? clampd(d, 8, 40) : clampd(d, -40, -8);
  if (g.win && foe - mine >= 120) c.tags.push_back("강한 상대");
  if (!g.win && mine - foe >= 120) c.tags.push_back("약한 상대에게 패배");
  if (g.win && s.streak >= 3) d += std::min(10, 2 + (s.streak - 2) * 2), c.tags.push_back(cat(s.streak, "연승"));
  if (g.left) c.tags.push_back(left);
  int next = cl(*s.points + d, 0, MAX_POINTS);
  const int floor = std::min(MAX_POINTS - STEP, *s.points / STEP * STEP); // 지금 단계의 0%
  if (g.win) s.guard = false;
  else if (next < floor) { // 강등 보호: 처음 0% 아래로 떨어질 때는 0% 에서 멈추고, 그다음에 또 지면 내려간다
    if (!s.guard) next = floor, s.guard = c.guarded = true, c.tags.push_back("강등 보호");
    else s.guard = false;
  }
  c.delta = next - *s.points, c.after = rankOf(next);
  const auto at = [](const Of &r) { return r.tier * 5 + (5 - r.div); };
  c.promoted = at(c.after) > at(c.before), c.demoted = at(c.after) < at(c.before), c.tierUp = c.after.tier > c.before.tier, c.tierDown = c.after.tier < c.before.tier;
  s.points = s.hidden = next, s.peak = std::max(s.peak.value_or(0), next);
  return {s, c};
}

static Json opt(Points p) { return p ? Json(*p) : Json(); }
Json State::json() const { Json j = Json::object(); j.set("points", opt(points)), j.set("hidden", hidden), j.set("placed", placed), j.set("wins", wins), j.set("losses", losses), j.set("streak", streak), j.set("guard", guard), j.set("peak", opt(peak)); return j; }
State sanitize(const Json &x) {
  State s;
  if (x.kind != Json::Obj) return s;
  const auto whole = [&](const char *k, int a, int b, int other) { const Json &v = x[k]; return v.kind == Json::Num ? cl(jround(v.num), a, b) : other; };
  s.placed = whole("placed", 0, PLACEMENTS, 0), s.hidden = whole("hidden", 0, MAX_POINTS, START), s.wins = whole("wins", 0, 1000000, 0), s.losses = whole("losses", 0, 1000000, 0), s.streak = whole("streak", -1000000, 1000000, 0), s.guard = (bool)x["guard"];
  if (s.placed >= PLACEMENTS) s.points = whole("points", 0, MAX_POINTS, START);
  if (x["peak"].kind == Json::Num) s.peak = whole("peak", 0, MAX_POINTS, 0);
  return s;
}
static std::optional<State> cache;
const State &profile() { if (!cache) cache = sanitize(Store::get("rank")); return *cache; }
void save(const State &s) { cache = s, Store::set("rank", s.json()); }

Json Card::json() const { Json j = Json::object(); j.set("name", name), j.set("points", opt(points)), j.set("rating", opt(rating)), j.set("k", k), j.set("bot", bot); return j; }
Card Card::of(const Json &j) { Card c = readCard(j); c.k = j["k"].i(1), c.bot = (bool)j["bot"]; return c; }
/** 상대에게 보내는 내 점수 */
Card card() { const State &p = profile(); Card c; c.points = p.points, c.rating = p.points ? *p.points : p.hidden; return c; }
/** 상대가 보낸 소개 (믿을 수 없는 값이라 다시 거른다) */
Card readCard(const Json &x) {
  const auto n = [&](const char *k) -> Points { const Json &v = x[k]; return v.kind == Json::Num ? Points(cl(jround(v.num), 0, MAX_POINTS)) : std::nullopt; };
  Card c;
  if (const string s = Cloud::cleanName(x["name"].str); !s.empty()) c.name = s;
  c.points = n("points"), c.rating = n("rating");
  if (const Json &u = x["u"]; u.kind == Json::Num && u.num == floor(u.num) && u.num >= 0 && u.num < TEAM) c.k = u.i();
  const string &id = x["uid"].str;
  if (id.size() >= 10 && id.size() <= 128 && std::all_of(id.begin(), id.end(), [](char q) { return isalnum((u8)q); })) c.uid = id;
  return c;
}
bool botPlays() { const State &p = profile(); return !p.points || *p.points < BOT_TOP; }
/** AI 의 소개. 티어는 나와 같게 두어 이기고 질 때 비슷한 상대만큼 움직인다 */
Card botCard() { Card c = card(); c.name = "AI 그림자", c.k = (int)(dice() * TEAM), c.bot = true; return c; }

Change record(bool win, const Card *foe, bool left) {
  Game g{win, left, foe && foe->bot};
  if (foe && foe->rating) g.foe = *foe->rating;
  const auto [state, change] = apply(profile(), g);
  Store::set("rank-open", Json()), save(state);
  return change;
}
/** 서버 없이 겨룰 때: 시작을 적어 둔다. 끝나기 전에 창을 닫으면 다음에 켤 때 패배로 처리한다 */
void open(const Card &foe) { Json j = Json::object(); j.set("foe", foe.json()), j.set("at", epoch()), Store::set("rank-open", j); }
std::optional<std::pair<Card, Change>> settleAbandoned() {
  const Json o = Store::get("rank-open");
  if (o.kind != Json::Obj) return std::nullopt;
  const Card foe = Card::of(o["foe"]);
  return std::pair{foe, record(false, &foe, true)};
}
} // namespace Rank

// ------------------------------------------------ 화면
namespace Ranked {
using Rank::Of, Rank::rankOf;
string emblem(const Of &r, string_view cls) { return cat("<img class=\"rk ", cls, "\" src=\"assets/rank-", r.id, ".webp\" alt=\"", r.label, "\">"); }
static string bar(const Of &r) { return cat("<span class=\"rk-bar t", r.tier, "\"><i style=\"width:", r.pct, "%\"></i></span>"); }
/** 배치 경기 결과 칸: 최근 전적에서 찾고, 오래되어 지워졌으면 끝난 표시만 한다 */
static string slots(const Rank::State &p) {
  vector<bool> done;
  for (const Json &g : Store::get("log").arr) if (g["m"].str == "ranked" && (int)done.size() < p.placed) done.push_back((bool)g["w"]);
  std::reverse(done.begin(), done.end());
  string o = "<span class=\"rk-slots\">";
  for (int i = 0; i < Rank::PLACEMENTS; i++) {
    const int at = i - (p.placed - (int)done.size());
    o += i >= p.placed ? "<i></i>" : at < 0 ? "<i class=\"d\"></i>" : done[at] ? "<i class=\"w\">승</i>" : "<i class=\"l\">패</i>";
  }
  return o + "</span>";
}
/** 오른쪽 기둥의 티어 칸 */
static string side() {
  const Rank::State &p = Rank::profile();
  const Of r = rankOf(p.points);
  const bool none = r.tier < 0;
  return cat(emblem(r), "<span><b>", none ? "배치 경기" : r.label, "</b>", none ? slots(p) : cat(bar(r), "<small>", r.pct, "%</small>"), "<small>", none ? cat("티어까지 ", Rank::PLACEMENTS - p.placed, "판") : cat(p.wins, "승 ", p.losses, "패"), "</small></span>");
}
/** 경쟁전 화면: 큰 원판 문 앞에 날개 단 휘장이 떠 있고, 아래에 티어의 길이 놓인다. 배경은 css 의 .hall-shade 가 깐다 */
static string page() {
  const Rank::State &p = Rank::profile();
  const Of r = rankOf(p.points), best = rankOf(p.peak);
  const bool placing = r.tier < 0;
  const int t = placing ? 8 : r.tier; // 8 = 배치 전
  const auto stat = [](const char *a, const string &b) { return cat("<div><dd>", b, "</dd><dt>", a, "</dt></div>"); };
  const auto rule = [](const char *i, const char *a, const char *b) { return cat("<li>", Social::icon(i), "<b>", a, "</b><small>", b, "</small></li>"); };
  string tiers, steps;
  for (int i = 0; i < 8; i++) tiers += cat("<li class=\"", placing ? "" : i == r.tier ? "on" : i < r.tier ? "past" : "far", "\">", emblem(rankOf(i * Rank::TIER_SPAN)), "<b>", Rank::TIERS[i].second, "</b></li>");
  for (int i = 0; i < 5; i++) steps += cat("<i><u style=\"width:", i < 5 - r.div ? 100 : i == 5 - r.div ? r.pct : 0, "%\"></u></i>");
  return cat("<div class=\"rk-me t", t, "\"><div class=\"rk-big\"><img class=\"rk-wing\" src=\"assets/rank-wing", t, ".webp\" alt=\"\">", emblem(r), "</div><h2 class=\"rk-name ft\">", placing ? "배치 경기" : r.label, "</h2>", placing ? slots(p) : cat("<div class=\"rk-prog\"><span class=\"rk-steps\">", steps, "</span><b>", r.pct, "%</b></div>"),
    "<p class=\"rk-line\">", placing ? cat(Rank::PLACEMENTS - p.placed, "판을 더 겨루면 티어가 정해집니다") : p.guard ? "강등 보호를 썼습니다. 다음에 지면 내려갑니다" : r.pct >= 100 ? "가장 높은 곳에 올랐습니다" : cat("다음 단계까지 ", 100 - r.pct, "%"), "</p>",
    "<div class=\"rk-act\"><dl>", stat("승", num(p.wins)), stat("패", num(p.losses)), "</dl><button class=\"v-play fp\" data-ranked><span class=\"ft\">경쟁전 시작</span></button><dl>", stat("승률", p.wins + p.losses ? cat(jround(p.wins / (double)(p.wins + p.losses) * 100), "%") : "-"), stat("최고", best.tier < 0 ? "-" : best.label), "</dl></div>",
    "<p class=\"rk-note\">", Rank::botPlays() ? "1분 동안 상대가 없으면 AI와 겨룹니다 (골드까지)" : "플래티넘부터는 사람하고만 겨룹니다", "</p></div>",
    "<ol class=\"rk-tiers t", t, "\" style=\"--at:", placing ? 0 : r.tier, "\">", tiers, "</ol><div class=\"rk-help\" tabindex=\"0\">", Social::icon("shield"), "규칙</div><ul class=\"rk-rules\">",
    rule("bars", "티어와 단계", "티어마다 5에서 1까지 다섯 단계, 1이 가장 높습니다"), rule("match", "배치 5판", "끝나면 첫 티어가 정해집니다"), rule("ranked", "진행도 100%", "가득 차면 한 단계 오릅니다"), rule("flame", "3연승부터 추가", "이어 갈수록 더 많이 오릅니다"), rule("shield", "강등 보호", "0%에서 한 번은 버텨 줍니다"), rule("exit", "나가면 패배", "도중에 나가면 진 것으로 칩니다"),
    "<li class=\"low\">", Ladder::on() ? "티어와 전적은 서버에 저장됩니다. 다른 컴퓨터에서는 설정의 복구 코드로 이어집니다." : "티어와 전적은 이 컴퓨터에만 저장됩니다.", " 상대는 티어와 관계없이 먼저 만난 사람과 이어집니다.</li></ul>");
}
/** 기록이 바뀌었을 때 홈에 보이는 티어를 모두 새로 그린다 */
void render() {
  setHtml($("#myrec"), side());
  if (El *v = $(".lb-ranked"); !v->has("hidden")) setHtml(v, page());
  for (El *n : $$("[data-emblem]")) setHtml(n, emblem(rankOf(Rank::profile().points)));
}

static string half(const Rank::Card &c, int team, const char *side) {
  const Of r = rankOf(c.points);
  return cat("<div class=\"vs-side ", side, "\"><i class=\"vs-face face\" style=\"--k:", c.k, ";--row:", team, "\"></i><div class=\"vs-body\"><b>", esc(c.name), "</b><span class=\"vs-rank\">", emblem(r), "<small>", r.label, "</small></span></div></div>");
}
/** 두 사람을 나란히 보여 준다. foe 가 없으면 닫는다. 나는 언제나 푸른 편으로 보인다 */
void meet(string_view title, const Rank::Card &me, const Rank::Card *foe) {
  El *n = $("#versus");
  Ui::doc.body->on("meeting", foe), n->hide(!foe);
  if (foe) n->html(cat("<h3>", title, "</h3><div class=\"match-vs\">", half(me, 0, "me"), "<i class=\"vs-mid\">VS</i>", half(*foe, 1, "foe"), "</div><p>", foe->bot ? "1분 동안 상대가 없어 AI와 겨룹니다" : "곧 시작합니다", "</p>"));
}

string pct(int d) { return cat(d >= 0 ? "+" : "", d, "%"); }
static bool there(const ElP &e) { return e->inside(Ui::doc.body.get()); }
static void swap(const ElP &box, const Of &r, bool up, bool tier) {
  El *old = box->find(".rk"), *in = old->parent;
  const int at = indexOf(old);
  old->remove(), in->append(Ui::parse(emblem(r))[0], at);
  box->find(".rr-name")->say(r.label), box->drop("up").drop("down").drop("tier"), Ui::settle(), box->add(up ? "up" : "down").on("tier", tier);
}
static Later<void> play(ElP box, Rank::Change ch) {
  co_await wait(500);
  if (!there(box)) co_return;
  if (ch.placing) {
    if (!ch.done) co_return;
    Of zero = ch.after;
    zero.pct = 0;
    box->find(".rr-prog")->html(cat(bar(zero), "<em>", ch.after.pct, "%</em>"));
    swap(box, ch.after, true, true), Sound::over(true);
    co_await wait(60);
    if (El *f = box->find(".rk-bar i")) f->style("width", cat(ch.after.pct, "%"));
    co_return;
  }
  El *fill = box->find(".rk-bar i");
  if (ch.promoted || ch.demoted) {
    fill->style("width", ch.promoted ? "100%" : "0%");
    co_await wait(850);
    if (!there(box)) co_return;
    box->find(".rk-bar")->setClass(cat("rk-bar t", ch.after.tier));
    fill->style("transition", "none").style("width", ch.promoted ? "0%" : "100%"), Ui::settle(), fill->style("transition", "");
    swap(box, ch.after, ch.promoted, ch.tierUp || ch.tierDown);
    box->find(".rr-tags")->prepend(el("span", ch.promoted ? "rise" : "minus", ch.tierUp ? "티어 승급" : ch.tierDown ? "티어 강등" : ch.promoted ? "승급" : "강등"));
    if (ch.promoted) Sound::over(true);
  }
  box->find(".rr-prog em")->say(cat(ch.after.pct, "%"));
  fill->style("width", cat(ch.after.pct, "%"));
}
/** 결과 칸을 만들고 진행도를 움직인다. 단계가 바뀌면 휘장이 바뀐다 */
ElP result(const Rank::Change &ch) {
  const Of r = ch.placing || ch.before.tier < 0 ? Of{} : ch.before;
  const ElP box = el("div", "rr", cat("<div class=\"rr-em\"><i class=\"rr-ray\"></i>", emblem(r), "</div><b class=\"rr-name\">", ch.placing ? "배치 경기" : r.label, "</b><div class=\"rr-prog\">", ch.placing ? slots(Rank::profile()) : cat(bar(r), "<em>", r.pct, "%</em>"),
    "</div><p class=\"rr-tags\">", ch.placing ? "" : cat("<span class=\"", ch.delta >= 0 ? "plus" : "minus", "\">", pct(ch.delta), "</span>"), join(ch.tags, [](const string &t) { return cat("<span>", t, "</span>"); }), "</p>"));
  play(box, ch);
  return box;
}
} // namespace Ranked
