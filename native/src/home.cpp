// 홈: 화면 옮기기, 설정, 전적, 상대 찾기, 친구의 신청, 첫 화면 (js/main.js 의 뒷부분)
#include <ctime>
#include "care.hpp"
#include "play.hpp"
#include "render.hpp"

namespace App {
View::Hall hall;
string hallView = "main", level = "보통", going;
Graphics gfx;
bool ready = false, seeking = false;
static bool muted = false;
static std::function<void()> hold; // 열어 둔 방을 닫는 일
string myName() { const string s = Cloud::cleanName($("#myname")->value); return s.empty() ? "영혼" : s; }
static string ro(const string &w) { // 받침에 맞춘 '로'와 '으로'
  size_t i = w.size();
  while (i && ((u8)w[--i] & 0xC0) == 0x80) {}
  const int c = w.empty() ? 0 : Ui::decode(w, i) - 44032;
  return w + (c >= 0 && c < 11172 && c % 28 && c % 28 != 8 ? "으로" : "로");
}

// ------------------------------------------------ 화면 옮기기
/** 멀리 떨어진 자리로 화면이 옮겨 갈 때: 어둠에서 서서히 밝아진다 */
void veil() { El *f = $("#fade"); f->style("transition", "none").style("opacity", "1"), Ui::settle(), f->style("transition", "").style("opacity", "0"); }
void note(string_view title, string_view text) { Modal::open(title, el("p", "", esc(text)), {.slim = true}); }
/** 닫으면 앞의 창으로 돌아가는 창까지 모두 닫는다 */
void shut() { for (int i = 0; i < 4 && Modal::shown(); i++) Modal::close(); }
/** 어느 화면에서든 위쪽에 잠깐 뜨는 알림 */
void say(string_view text, string_view kind) {
  static int timer = 0;
  El *n = $("#say");
  n->say(text), n->setClass(cat("on ", kind));
  Ui::cancel(timer), timer = Ui::after(3600, [] { $("#say")->drop("on"); });
}
/** 홈의 가운데를 바꾼다 */
void view(const string &v) {
  if (hallView == v) return;
  hallView = v, $("#home")->attr("data-view", v);
  for (El *n : $$(".lb-view")) n->on("hidden", n->attr("data-view") != v);
  setText($(".section-title"), v == "play" ? "모드 선택" : v == "level" ? "난이도 선택" : v == "rank" ? "경쟁전" : "");
  if (v == "rank") Ranked::render();
}
static void record();
void enterHall() { hall.dive = 0, View::reset(0), record(); if (!match) Forge::home(); }

/** 게임 방법. 구슬 도감에 갔다가 닫으면 보던 쪽으로, 대전의 메뉴에서 열었으면 닫을 때 메뉴로 돌아온다 */
void showHow(int page, function<void()> back) {
  const ElP g = Guide::make([back](int p) {
    Modal::onClose = nullptr, Cards::codex();
    Modal::onClose = [was = Modal::onClose, p, back] { if (was) was(); showHow(p, back); };
  });
  Guide::turn(g.get(), page), Modal::open("게임 방법", g, {.wide = true, .onClose = back});
}

// ------------------------------------------------ 설정
/** 소리를 끄거나 켠다. 음량은 기억해 둔다 */
static double vol(const char *k) { const Json &v = Store::get("vol"); return v[k].n(string_view(k) == "sfx" ? 0.8 : 0.5); }
static void quiet(bool on) {
  muted = on, Store::set("mute", on);
  on ? Sound::volumes(0, 0) : Sound::volumes(vol("sfx"), vol("bgm"));
  $("#mute")->html(cat("<svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 9.5h3.5L12 5.5v13l-4.5-4H4z\"/>", on ? "<path d=\"M16 9.5l5 5M21 9.500l-5 5\"/>" : "<path d=\"M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11\"/>", "</svg>"));
}
using Pick = std::pair<string, string>; // 값과 이름
/** 고르는 단추 한 줄 */
static ElP picks(const vector<Pick> &list, const string &now, function<void(string)> on, string_view cls = "") {
  const ElP b = el("div", cat("picks ", cls));
  for (const auto &[v, name] : list) {
    const ElP x = button("", name, nullptr);
    x->click([on, v = v, x = x.get(), b = b.get()](Event &) { Sound::click(); for (const ElP &n : b->kids) n->attr("aria-checked", n.get() == x ? "true" : "false"); const auto f = on; f(v); });
    x->attr("aria-checked", v == now ? "true" : "false"), b->append(x);
  }
  return b;
}
/** 켜고 끄는 단추 */
static ElP flip(const string &name, bool now, function<void(bool)> on) {
  const ElP x = button("sw", "<i></i>", nullptr);
  x->attr("aria-label", name), x->attr("aria-checked", now ? "true" : "false");
  x->click([on, x = x.get()](Event &) { const bool v = x->attr("aria-checked") != "true"; Sound::click(), x->attr("aria-checked", v ? "true" : "false"); const auto f = on; f(v); });
  return x;
}
static ElP line(const string &name, const vector<ElP> &n) { const ElP r = el("div", "row", cat("<label>", name, "</label>")); for (const ElP &e : n) r->append(e); return r; }
static ElP range(double min, double max, double step, double now) { return Ui::parse(cat("<input type=\"range\" min=\"", min, "\" max=\"", max, "\" step=\"", step, "\" value=\"", now, "\">"))[0]; }
static string percent(double v) { return cat(jround(v * 100), "%"); }
/** 막대 하나. text = 오른쪽에 적는 값 */
static ElP bar(const string &name, double min, double max, double step, double now, function<void(double)> on) {
  const ElP i = range(min, max, step, now), t = el("output", "", percent(now));
  i->hear("input", [on, i = i.get(), t = t.get()](Event &) { const double v = atof(i->value.c_str()); t->say(percent(v)), on(v); });
  return line(name, {i, t});
}
static void saveGfx() { Json j = Json::object(); j.set("auto", gfx.autoRes), j.set("res", gfx.res), j.set("shadow", gfx.shadow), j.set("refl", gfx.refl), j.set("bloom", gfx.bloom), j.set("aa", gfx.aa), j.set("cap", gfx.cap), j.set("fps", gfx.fps), j.set("v", 2), Store::set("gfx", j); }
void setGfx() { saveGfx(), R::quality({gfx.autoRes, gfx.res, gfx.shadow, gfx.refl, gfx.bloom, gfx.aa}), $("#fps")->hide(!gfx.fps); }
// 그래픽 설정. 처음에는 '자동': 모습은 '높음'과 같고, 느려질 때만 해상도를 스스로 낮춘다
struct Preset { const char *id, *name; bool autoRes; double res; int shadow; bool refl, bloom; int aa; };
static const Preset PRESETS[] = {{"auto", "자동", true, 1, 2048, true, true, 4}, {"high", "높음", false, 1, 2048, true, true, 4}, {"mid", "보통", false, 0.85, 1024, true, true, 2}, {"low", "낮음", false, 0.65, 1024, false, true, 0}};

static string page = "base"; // 보고 있던 설정 쪽
using Redo = function<void(string)>;
static vector<ElP> basePage() {
  vector<ElP> l;
  for (const auto &[k, name] : {std::pair{"sfx", "효과음"}, {"bgm", "배경 음악"}})
    l.push_back(bar(name, 0, 1, 0.05, muted ? 0 : vol(k), [k = k](double to) { Json v = Json::object(); v.set("sfx", vol("sfx")), v.set("bgm", vol("bgm")), v.set(k, to), Store::set("vol", v), quiet(false); }));
  l.push_back(bar("에임 감도", 0.3, 3, 0.05, opt.sens, [](double v) { opt.sens = jround(v * 100) / 100, setOpt(); }));
  l.push_back(line("스킬 쓰기", {picks({{"1", "키를 떼면 바로"}, {"0", "키를 누르고 클릭"}}, opt.smart ? "1" : "0", [](const string &v) { opt.smart = v == "1", setOpt(); })}));
  l.push_back(line("크기", {picks({{"0", "창"}, {"1", "전체 화면"}}, Install::wide ? "1" : "0", [](const string &v) { Install::full(v == "1"); })}));
  return l;
}
static vector<ElP> gfxPage(const Redo &redo) {
  string now = "";
  vector<Pick> names;
  for (const Preset &q : PRESETS) {
    names.push_back({q.id, q.name});
    if (now.empty() && (gfx.autoRes ? q.autoRes : !q.autoRes && gfx.res == q.res && gfx.shadow == q.shadow && gfx.refl == q.refl && gfx.bloom == q.bloom && gfx.aa == q.aa)) now = q.id;
  }
  vector<ElP> l = {line(gfx.autoRes ? "품질<small>느려질 때만 해상도를 잠시 낮춥니다</small>" : "품질", {picks(names, now, [redo](const string &k) { for (const Preset &q : PRESETS) if (k == q.id) gfx.autoRes = q.autoRes, gfx.res = q.res, gfx.shadow = q.shadow, gfx.refl = q.refl, gfx.bloom = q.bloom, gfx.aa = q.aa; setGfx(), redo(""); })})};
  l.push_back(bar("해상도", 0.5, 1, 0.05, gfx.res, [redo](double v) { static int timer = 0; Ui::cancel(timer), timer = Ui::after(180, [redo, v] { gfx.res = v, setGfx(), redo(""); }); }));
  l.push_back(line("그림자", {picks({{"2048", "높음"}, {"1024", "보통"}, {"0", "끄기"}}, num(gfx.shadow), [redo](const string &v) { gfx.shadow = atoi(v.c_str()), setGfx(), redo(""); })}));
  l.push_back(line("바닥에 비친 모습", {flip("바닥에 비친 모습", gfx.refl, [redo](bool v) { gfx.refl = v, setGfx(), redo(""); })}));
  l.push_back(line("빛 번짐", {flip("빛 번짐", gfx.bloom, [redo](bool v) { gfx.bloom = v, setGfx(), redo(""); })}));
  l.push_back(line("프레임 제한", {picks({{"-1", "자동"}, {"144", "144"}, {"60", "60"}, {"0", "없음"}}, num(gfx.cap), [](const string &v) { gfx.cap = atoi(v.c_str()), setGfx(); })}));
  l.push_back(line("프레임 보기", {flip("프레임 보기", gfx.fps, [](bool v) { gfx.fps = v, setGfx(); })}));
  return l;
}
/** 키: 단추를 누른 뒤 새 키를 누른다. 이미 쓰는 키면 두 동작의 키를 맞바꾼다 */
static vector<ElP> keyPage(const Redo &redo) {
  static const char *HOW = "바꿀 키를 누른 다음 새 키를 누르세요. Esc는 취소입니다.";
  static function<void()> stop;
  const ElP grid = el("div", "keyset"), told = el("p", "dim", HOW), reset = button("btn stone small", "처음 키로", [redo] { Sound::click(), Keys::reset(), redo(""); });
  reset->able(Keys::changed());
  const auto listen = [told, redo](El *b, string id) {
    if (const auto was = stop; was) was(); // 부르는 동안 stop 이 비워지므로 옮겨 두고 부른다
    b->add("on"), b->say("새 키");
    const auto ears = std::make_shared<std::array<int, 2>>();
    const ElP keep = b->shared_from_this();
    const auto end = [=] { Ui::unlisten((*ears)[0]), Ui::unlisten((*ears)[1]), stop = nullptr, keep->drop("on"), keep->say(Keys::name(id)), told->say(HOW); };
    (*ears)[0] = Ui::listen("keydown", [=](Event &e) {
      e.prevented = e.halted = true;
      if (e.repeat) return;
      const auto done = end; // 듣기를 그만두면 이 귀도 사라지므로 먼저 옮겨 둔다
      const auto keys = redo;
      const ElP say = told;
      const string me = id;
      if (e.code == "Escape" || !keep->inside(Ui::doc.body.get())) return done();
      const auto other = Keys::set(me, e.code);
      if (!other) return Sound::no(), (void)say->say("이 키는 쓸 수 없습니다. 다른 키를 누르세요.");
      done(), Sound::select(), keys(other->empty() ? "" : cat(Keys::title(*other), " 키가 ", ro(Keys::name(*other)), " 바뀌었습니다."));
    }, true);
    (*ears)[1] = Ui::listen("pointerdown", [=](Event &e) { if (e.target != keep.get()) { const auto done = end; done(); } }, true);
    stop = end;
  };
  const auto cap = [listen](const string &id) { const ElP b = el("button", "cap", esc(Keys::name(id))); b->attr("aria-label", Keys::title(id)); b->click([listen, id, b = b.get()](Event &) { Sound::click(), listen(b, id); }); return b; };
  const auto row = [cap](const string &name, const vector<string> &ids) { const ElP r = el("div", "ks", cat("<span>", name, "</span>")); for (const string &id : ids) r->append(cap(id)); return r; };
  const auto group = [&](const Keys::Group &g) {
    const bool two = g.name == "영혼 옮기기";
    const ElP s = el("section", two ? "two" : "", cat("<h4>", two ? "유닛<em>영혼 옮기기</em><em>시점 보기</em>" : g.name, "</h4>"));
    for (const Keys::Item &q : g.list) s->append(row(q.name, two ? vector<string>{q.id, "look" + q.id.substr(4)} : vector<string>{q.id}));
    return s;
  };
  for (const int i : {0, 2, 1, 3}) grid->append(group(Keys::groups()[i]));
  const ElP foot = el("div", "row ks-foot");
  foot->append(told), foot->append(reset);
  return {grid, foot};
}
/** 설정: 기본, 그래픽, 키 */
ElP options(const ElP &more) {
  const ElP d = el("div", "set"), body = el("div", "set-page");
  const std::weak_ptr<El> to = body;
  struct Draw {
    static void now(std::weak_ptr<El> to, ElP more, string told) {
      const ElP b = to.lock();
      if (!b) return;
      const Redo redo = [to, more](string t) { Ui::soon([to, more, t] { now(to, more, t); }); };
      const auto list = page == "gfx" ? gfxPage(redo) : page == "keys" ? keyPage(redo) : basePage();
      b->clear();
      for (const ElP &e : list) b->append(e);
      if (page == "base" && more) b->append(more);
      if (!told.empty()) if (El *p = b->find(".ks-foot p")) p->say(told);
    }
  };
  static const char *BASE = "<svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3.5 7h8.500M16 7h4.500M3.500 12h2.500M10 12h10.500M3.500 17h10M17.500 17h3M12 5v4M16 5v4M12 5h4v4h-4M6 10v4M10 10v4M6 10h4v4h-4M13.500 15v4M17.500 15v4M13.500 15h4v4h-4\"/></svg>", *GFX = "<svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4.500 5h15a1 1 0 0 1 1 1v9.500a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.500 20h7M12 16.500V20M7 13l3-3.500 2.500 2.500 2-2 2.500 3\"/></svg>", *KEYS = "<svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4.500 6.500h15A1.500 1.500 0 0 1 21 8v8a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 16V8a1.500 1.500 0 0 1 1.500-1.500zM6.500 10.300h.01M10.200 10.300h.01M13.800 10.300h.01M17.500 10.300h.01M8 14h8\"/></svg>";
  d->append(picks({{"base", cat(BASE, "기본")}, {"gfx", cat(GFX, "그래픽")}, {"keys", cat(KEYS, "키")}}, page, [to, more](const string &v) { page = v, Draw::now(to, more, ""); }, "set-tabs")), d->append(body), Draw::now(to, more, "");
  return d;
}

// ------------------------------------------------ 전적
static const char *modeName(const string &m) { return m == "ai" ? "컴퓨터" : m == "ranked" ? "경쟁전" : m == "online" ? "친구 대전" : "빠른 대전"; }
static string ago(double at) { const double m = floor((epoch() - at) / 60000); return m < 1 ? "방금" : m < 60 ? cat(m, "분 전") : m < 1440 ? cat(floor(m / 60), "시간 전") : cat(floor(m / 1440), "일 전"); }
/** 오른쪽 기둥의 티어와 최근 열두 판 */
static void record() {
  Ranked::render();
  string o;
  int n = 0;
  for (const Json &g : Store::get("log").arr) {
    if (n++ == 12) break;
    const string &f = g["f"].str;
    string m = g["m"].str, who = f;
    if (m.empty()) m = f.starts_with("떠도는 영혼") ? "ai" : "match";
    if (m == "ai") { const size_t a = f.find('('), b = f.rfind(')'); who = a != string::npos && b != string::npos && b > a ? f.substr(a + 1, b - a - 1) : "보통"; }
    o += cat("<li class=\"", g["w"] ? "won" : "lost", "\">", Social::icon(m), "<span><b>", g["w"] ? "승리" : "패배", "</b><small>", modeName(m), " / ", esc(who), "</small></span>", g["d"].kind == Json::Num ? cat("<em>", Ranked::pct(g["d"].i()), "</em>") : "", "<time>", ago(g["at"].n()), "</time></li>");
  }
  setHtml($("#log"), o.empty() ? "<li class=\"none\">아직 전적이 없습니다.<br>첫 게임을 시작해 보세요.</li>" : o);
}
static void row(const string &mode, const string &foe, bool win, const std::optional<Rank::Change> &c) {
  Json g = Json::object();
  g.set("w", win ? 1 : 0), g.set("f", foe), g.set("m", mode), g.set("at", epoch());
  if (c && !c->placing) g.set("d", c->delta);
  Json log = Json::array({g});
  for (const Json &q : Store::get("log").arr) if (log.arr.size() < 20) log.arr.push_back(q);
  Store::set("log", log);
}
static void tally(int w, int l) { const Json &r = Store::get("record"); Json n = Json::object(); n.set("w", r["w"].i() + w), n.set("l", r["l"].i() + l), Store::set("record", n); }
/** 무효가 된 경쟁전은 전적에서도 뺀다 */
static void unrow(const string &mode, bool win) {
  Json log = Store::get("log");
  for (size_t i = 0; i < log.arr.size(); i++) if (log.arr[i]["m"].str == mode) { log.arr.erase(log.arr.begin() + i), Store::set("log", log), tally(win ? -1 : 0, win ? 0 : -1); return; }
}
static Later<void> report(string mode, bool win, bool left, std::optional<Later<string>> check) {
  const std::weak_ptr<Match> at = match;
  const auto tell = [at](const string &text) { // 결과 화면이 아직이면 그때 보인다
    say(text, "warn");
    if (const auto m = at.lock(); m && m == match) if (m->voided = text; m->over) m->finale();
  };
  const string why = check ? co_await *check : "", odd = "상대 컴퓨터의 계산이 게임 규칙과 달라 ";
  if (!why.empty() && Jobs::slip) Jobs::slip(("대전 기록이 규칙과 다름: " + why).c_str());
  if (mode == "ranked" && Ladder::on()) { // 상대가 규칙을 어겨 이긴 판은 졌다고 인정하지 않는다. 두 사람의 말이 달라 서버가 무효로 한다
    string bad;
    try { if (co_await Ladder::finish(win || !why.empty(), left) == "void") unrow(mode, win), tell(why.empty() ? "두 사람의 결과가 서로 달라 이번 경쟁전은 무효로 했습니다" : odd + "이번 경쟁전은 무효로 했습니다"); } catch (const Fail &e) { bad = "경쟁전 결과를 아직 서버에 적지 못했습니다. " + Ladder::errorText(e); }
    if (!bad.empty()) say(bad, "warn");
    record();
  } else if (!why.empty()) unrow(mode, win), record(), tell(odd + "이 판은 전적에 넣지 않았습니다");
  try { co_await Ladder::saveLog(); } catch (const Fail &) { /* 못 올렸으면 다음 판이 끝날 때 함께 올린다 */ }
}
/** 끝난 한 판을 전적에 적는다. 경쟁전이면 점수도 옮기고 바뀐 내용을 돌려준다. 화면은 서버를 기다리지 않는다 */
std::optional<Rank::Change> settle(const string &mode, const Rank::Card &foe, bool win, bool left, std::optional<Later<string>> check) {
  std::optional<Rank::Change> c;
  if (mode == "ranked") c = Rank::record(win, &foe, left);
  tally(win, !win), row(mode, foe.name, win, c), report(mode, win, left, check), record();
  return c;
}
/** 상대나 내가 도중에 나간 경쟁전. old = 지난번에 창을 닫고 나간 판 */
void forfeit(bool win, const std::optional<Rank::Change> &c, bool old) {
  const ElP b = el("div", win ? "forfeit" : "forfeit lose", win ? "<h1>승리</h1>" : "<h1>패배</h1>"), r = el("div", "row");
  if (old) r->append(button("btn gold", "확인", [] { Modal::close(); }));
  else r->append(button("btn gold", "새 상대 찾기", [] { Modal::close(), find("ranked"); })), r->append(button("btn stone", "홈으로", [] { Modal::close(); }));
  if (c) b->append(Ranked::result(*c));
  b->append(el("p", "", old ? "지난 경쟁전을 끝내지 않고 나가 패배로 기록했습니다." : win ? "상대가 경쟁전에서 나갔습니다." : "인터넷 연결이 끊겨 패배로 기록했습니다.")), b->append(r);
  Modal::open("경쟁전", b, {.slim = true}), Sound::over(win);
}

// ------------------------------------------------ 온라인
// 이어지면 서로 소개를 주고받고(hi), 방장은 두 사람이 소개를 볼 시간을 준 뒤 시작을 알린다(go). 경쟁전은 그사이에 서버에 경기를 연다(match, agree)
constexpr double VS_MS = 2600, BOT_WAIT_MS = 60000, INVITE_MS = 30000;
struct Seek { string mode, text; double since; std::shared_ptr<Net::Search> q; bool bad = false; };
using SeekP = std::shared_ptr<Seek>;
static SeekP seek; // 상대를 찾는 중이거나 찾지 못한 것
/** 상대와 이어질 연결 하나. mode = 'match'(빠른 대전) | 'ranked'(경쟁전) | 'online'(친구). 대전이 시작되기 전에 온 대전의 말은 모아 둔다 */
struct Pair { string mode, role; LinkP link; Json hi; std::optional<Rank::Card> foe; std::optional<Ladder::Known> sure; std::optional<bool> agreed; vector<Json> inbox; Witness::Oath oath; bool met = false, gone = false, begun = false; SeekP seek; function<void()> none; };
using PairP = std::shared_ptr<Pair>;
static PairP pair; // 상대와 이어져 시작을 준비하는 중인 연결
struct Sent { string uid; LinkP link; int timer = 0; };
static std::shared_ptr<Sent> sentTo; // 내가 보낸 대전 신청
static std::unordered_map<string, string> calls; // 내가 받은 신청: 친구 -> 방 코드
bool paired() { return !!pair; }
bool busy() { return pair || (match && !match->over && (match->link || match->mode == "ranked")) || (!going.empty() && going != "solo"); }
static Json word(const char *k) { Json j = Json::object(); j.set("k", k); return j; }

static void offer();
/** 고친 파일로는 온라인 대전을 할 수 없다 */
static bool genuine();
// -- 상대 찾기: 찾는 동안은 위쪽에 작은 표시만 띄워 다른 화면을 보거나 연습할 수 있다 --
static void tock() {
  offer();
  if (!seek || seek->bad) return;
  const int s = (int)((epoch() - seek->since) / 1000);
  setText($("#pill time"), cat(s / 60, ":", s % 60 < 10 ? "0" : "", s % 60));
}
static void pill(const string &text = "") {
  El *n = $("#pill");
  n->hide(!seek), seeking = seek && !seek->bad;
  if (!seek) return;
  if (!text.empty()) seek->text = text;
  n->on("bad", seek->bad);
  setText(n->find("b"), modeName(seek->mode)), setText(n->find("span"), seek->bad ? "매칭 실패" : seek->text), n->find("[data-seek=again]")->hide(!seek->bad), setText(n->find("[data-seek=stop]"), seek->bad ? "닫기" : "취소"), tock();
}
static void unseek() { const SeekP x = seek; seek.reset(); if (x && x->q) x->q->cancel(); pill(); }
static void fail(const SeekP &x, const string &text) {
  if (seek != x) return;
  x->bad = true;
  if (x->q) x->q->cancel(), x->q.reset();
  pill(), say(text, "warn");
}
/** 신청을 거둔다. why = 화면에 알릴 까닭 */
static void withdraw(const string &why = "") {
  const auto x = sentTo;
  if (!x) return;
  sentTo.reset(), Ui::cancel(x->timer);
  if (x->link) x->link->close();
  Json j = Json::object();
  j.set("t", "uninvite"), Friends::say(x->uid, j);
  Modal::close();
  if (!why.empty()) say(why, "warn");
}

/** 홈으로. stay = 연습하던 중에 상대를 만나 자리만 비우는 것 */
void home(bool stay) {
  if (match && match->mode == "ranked" && !match->noted) match->write(false, true); // 경쟁전 도중에 나가면 패배
  if (!stay && pair) { const LinkP l = pair->link; pair.reset(), Ranked::meet(); if (l) l->close(); }
  if (match) veil();
  const auto m = match;
  match.reset();
  if (m) m->close();
  clearActs(), HUD::hide(), shut();
  Install::grip(false, 1);
  El *b = Ui::doc.body.get();
  b->attr("data-screen", "home"), view("main");
  b->drop("dive").drop("rite").attr("data-cur", "");
  enterHall();
  Sound::music("home");
}
static Later<void> open(string kind, Start s, PairP p) {
  if (!going.empty()) co_return;
  going = kind;
  shut(), withdraw();
  if (!p) Sound::meet();
  Ui::doc.body->add("dive"), hall.dive = 0.001; // 유닛들이 흩어지고, 화면은 원판을 비춘 채 그대로 이어진다
  co_await wait(980);
  if (p && pair != p) { going = "", home(); co_return; } // 시작하는 사이에 상대가 나갔다
  pair.reset(), Ranked::meet();
  Ui::doc.body->attr("data-screen", "match"), Ui::doc.body->drop("dive");
  Forge::homeEnd();
  match = Match::open(kind, s);
  if (p) { p->begun = true; const auto list = std::move(p->inbox); p->inbox.clear(); for (const Json &m : list) match->got(m); }
  going = "";
}
Later<void> begin(string kind, Start s) { return open(std::move(kind), std::move(s), nullptr); }

static Later<void> introduce(PairP P), lost(PairP P, string why), join(PairP P, string id);
static void start(const PairP &P) {
  Start s;
  s.mode = P->mode, s.link = P->link, s.foe = P->foe, s.oath = P->oath;
  if (P->mode == "ranked" && !Ladder::on()) Rank::open(*P->foe);
  s.names[P->role == "guest"] = myName(), s.names[P->role != "guest"] = P->foe->name;
  open(P->foe->bot ? "solo" : P->role, s, P);
}
static Ears wires(const PairP &P) {
  Ears e;
  const auto tell = [](const char *t) { match ? HUD::toast(t) : say(t); };
  e.data = [P](const Json &m) {
    const string &k = m["k"].str;
    if (k == "hi") { if (P->hi.kind == Json::Null) P->hi = m; if (P->link && !P->met) P->met = true, introduce(P); }
    else if (k == "match") join(P, m["id"].str);
    else if (k == "agree") { if (!P->agreed) P->agreed = m["ok"].kind == Json::Bool && m["ok"]; }
    else if (k == "salt" && !P->begun) { if (P->oath.salt.empty() && Witness::sound(m["s"].str)) P->oath.salt = m["s"].str; }
    else if (k == "go") { if (P->role == "guest" && pair == P && P->foe) start(P); }
    else if (P->begun) { if (match && match->link == P->link) match->got(m); }
    else P->inbox.push_back(m);
  };
  e.lost = [P, tell] { if (match && match->keeper && match->link == P->link) match->keeper->lost(); tell("연결이 끊겨 다시 잇는 중입니다"); }, e.back = [tell] { tell("다시 이어졌습니다"); };
  e.closed = [P](const string &why) {
    P->gone = true;
    if (match && P->link && match->link == P->link) { Match::left(match, why); return; }
    if (pair == P) lost(P, why);
  };
  return e;
}
static void use(const PairP &P, const string &role, const LinkP &link) {
  P->role = role, P->link = link;
  const Rank::Card c = Rank::card();
  Json j = word("hi");
  j.set("name", myName()), j.set("u", hall.sel), j.set("points", c.points ? Json(*c.points) : Json()), j.set("rating", *c.rating), j.set("uid", P->mode == "ranked" && Ladder::on() ? Json(Ladder::uid()) : Json());
  if (role == "host") P->oath.key = Witness::secret(), j.set("seal", Witness::sealOf(P->oath.key)); // 대전의 주사위와 기록을 잠글 열쇠 (witness.hpp)
  link->send(j);
  Ui::after(12000, [P, link] { if (P->met) return; link->close(); if (P->none) P->none(); });
  if (P->hi.kind != Json::Null && !P->met) P->met = true, introduce(P);
}

// -- 경쟁전: 서버에 경기를 열고 닫는다 --
/** 서버에 적을 수 없는 경쟁전은 시작하지 않는다 */
static void unrecorded(const PairP &P, const string &why = "상대가 기록 서버에 연결하지 못했습니다. 다시 찾아 주세요.") {
  if (pair != P) return;
  pair.reset(), Ranked::meet();
  if (P->link) Ui::after(500, [l = P->link] { l->close(); }); // 보낸 말이 상대에게 닿을 시간
  seek = std::make_shared<Seek>(Seek{"ranked", "", epoch()}), fail(seek, why);
}
static void know(Rank::Card &c, const Ladder::Known &k) { c.uid = k.uid, c.name = k.name, c.points = k.points, c.rating = k.rating; }
/** 방장: 서버에 경기를 열고 상대가 들어올 때까지 기다린다. 안 되면 없던 일로 하고 false */
static Later<bool> agree(PairP P) {
  string bad;
  try {
    if (P->foe->uid.empty()) { unrecorded(P); co_return false; }
    const auto [id, foe] = co_await Ladder::open(P->foe->uid);
    if (pair != P) { co_await Ladder::drop(); co_return false; }
    know(*P->foe, foe);
    Json j = word("match");
    j.set("id", id), P->link->send(j);
    for (int i = 0; i < 150 && pair == P && !P->agreed; i++) co_await wait(100);
    if (pair != P) co_return false; // 연결이 끊겼다: 상대가 이미 들어왔으면 lost 가, 아니면 다음 준비 때 정리한다
    if (P->agreed.value_or(false)) co_return true;
    bool in = false;
    try { co_await Ladder::drop(); } catch (const Fail &e) { if (e.type != "denied") throw; in = true; } // 답은 못 받았지만 서버에는 들어와 있다: 그대로 시작한다
    if (in) { P->agreed = true; co_return true; }
    unrecorded(P);
    co_return false;
  } catch (const Fail &e) { bad = Ladder::errorText(e); }
  unrecorded(P, bad);
  co_return false;
}
/** AI 와 겨루는 경쟁전을 서버에 연다 */
static Later<bool> agreeBot(PairP P) {
  string bad;
  try { co_await Ladder::openBot(); P->agreed = true; co_return true; } catch (const Fail &e) { bad = Ladder::errorText(e); }
  unrecorded(P, bad);
  co_return false;
}
/** 참가자: 방장이 연 경기에 들어간다 */
static Later<void> join(PairP P, string id) {
  if (P->mode != "ranked" || !Ladder::on() || P->agreed) co_return;
  string bad;
  Json j = word("agree");
  try {
    P->sure = co_await Ladder::confirm(id, Rank::readCard(P->hi).uid);
    if (P->foe) know(*P->foe, *P->sure);
    P->agreed = true, j.set("ok", true), P->link->send(j);
    co_return;
  } catch (const Fail &e) { bad = Ladder::errorText(e); }
  j.set("ok", false), P->link->send(j), unrecorded(P, bad);
}
/** 상대를 만났다: 두 사람을 나란히 보여 준 뒤 시작한다 */
static Later<void> introduce(PairP P) {
  if (P->role == "guest" && P->link) { // 봉인을 받은 다음에 소금을 건넨다
    P->oath = {"", Witness::secret(), P->hi["seal"].str};
    Json j = word("salt");
    j.set("s", P->oath.salt), P->link->send(j);
  }
  while (!going.empty()) co_await wait(100); // 마침 연습을 시작하던 참이었다
  if (P->gone) { if (P->none) P->none(); co_return; }
  if (pair || (P->seek && seek != P->seek)) { if (P->link) P->link->close(); co_return; }
  pair = P, hold = nullptr, unseek(), withdraw();
  const auto others = std::move(calls);
  calls.clear();
  for (const auto &[uid, c] : others) Social::uninvited(uid); // 다른 친구의 신청은 답하지 못한 것으로 둔다
  if (!P->foe) { P->foe = Rank::readCard(P->hi); if (P->sure) know(*P->foe, *P->sure); }
  if (match) home(true); else shut();
  Rank::Card mine = Rank::card();
  mine.name = myName(), mine.k = hall.sel;
  Ranked::meet(modeName(P->mode), mine, &*P->foe), Sound::meet();
  if (P->role == "guest") co_return;
  const auto shown = wait(VS_MS);
  bool ok = true;
  if (P->mode == "ranked" && Ladder::on()) ok = co_await (P->foe->bot ? agreeBot(P) : agree(P));
  co_await shown;
  if (pair != P || !ok) co_return;
  if (P->link) {
    for (int i = 0; i < 100 && pair == P && P->oath.salt.empty(); i++) co_await wait(50);
    if (pair != P) co_return;
    if (P->oath.salt.empty()) { P->link->close(), lost(P, "left"); co_return; }
    P->link->send(word("go"));
  }
  start(P);
}
/** 시작하기 전에 연결이 끝났다. 서버에 이미 연 경쟁전이면 나간 쪽이 패배다 */
static Later<void> lost(PairP P, string why) {
  pair.reset(), Ranked::meet();
  if (P->mode == "ranked" && P->agreed.value_or(false)) {
    const bool win = why == "left" || co_await online();
    const auto c = settle(P->mode, *P->foe, win, true);
    while (!going.empty()) co_await wait(100);
    forfeit(win, c);
    co_return;
  }
  while (!going.empty()) co_await wait(100);
  say(why == "left" ? "상대가 나갔습니다" : "상대와 연결이 끊어졌습니다", "warn");
}

/** 1분 동안 사람을 못 만나면 AI 와 시작한다. 마침 누군가와 이어지는 중이면 조금 더 기다린다 */
static Later<void> callBot(SeekP x) {
  for (;;) {
    co_await wait(500);
    if (seek != x || !x->q) co_return;
    const double over = epoch() - x->since - BOT_WAIT_MS;
    if (over >= 0 && (!x->q->busy() || over > 12000)) break;
  }
  x->q->cancel(), x->q.reset();
  const auto P = std::make_shared<Pair>();
  P->mode = "ranked", P->role = "host", P->seek = x, P->foe = Rank::botCard();
  introduce(P);
}
static Later<void> search(SeekP x) {
  const bool server = x->mode == "ranked" && Ladder::on();
  string bad;
  if (server) { // 경쟁전은 서버에 적는다: 먼저 내 기록을 맞추고, 안 되면 시작하지 않는다
    pill(Ladder::settling() ? "지난 경기 결과를 확인하는 중" : "기록 서버에 연결하는 중");
    try { co_await Ladder::prepare(); } catch (const Fail &e) { bad = Ladder::errorText(e); }
    if (!bad.empty()) { fail(x, bad); co_return; }
    if (seek != x) co_return;
    record(), pill("매칭중");
  }
  const auto P = std::make_shared<Pair>();
  P->mode = x->mode, P->seek = x, P->none = [x] { fail(x, "상대와 연결이 끊어졌습니다. 다시 찾아 주세요."); };
  x->q = Net::quickMatch(server ? "ranked-s1" : x->mode == "ranked" ? "ranked" : "quickmatch", [x](string t) { if (seek == x) pill(t); }, wires(P));
  if (x->mode == "ranked" && Rank::botPlays()) callBot(x);
  std::optional<Net::Met> r;
  const auto q = x->q;
  try { r = co_await q->found; } catch (const Fail &e) { bad = e.type == "cancelled" ? "" : Net::errorText(e); }
  if (!r) { if (!bad.empty()) fail(x, bad); co_return; }
  if (seek != x) { r->link->close(); co_return; }
  x->q.reset(), use(P, r->role, r->link);
}
void find(const string &mode) {
  if (busy() || !genuine()) return;
  if (seek && seek->mode == mode && !seek->bad) return say(cat("이미 ", modeName(mode), " 상대를 찾고 있습니다"));
  unseek(), withdraw();
  seek = std::make_shared<Seek>(Seek{mode, "매칭중", epoch()}), pill();
  search(seek);
}

// -- 친구와 대전 --
struct Room { ElP make, go, code, msg, join; };
static Later<void> makeRoom(std::shared_ptr<Room> R) {
  if (!genuine()) co_return;
  R->make->able(false), R->go->able(false), R->msg->say("방을 여는 중입니다");
  const auto P = std::make_shared<Pair>();
  P->mode = "online";
  const auto room = std::make_shared<LinkP>();
  Ears e = wires(P);
  e.join = [P, room] { use(P, "host", *room); };
  string bad;
  try { *room = co_await Net::hostRoom(e); } catch (const Fail &f) { bad = Net::errorText(f); }
  if (!bad.empty()) { R->msg->say(bad), R->make->able(true), R->go->able(true); co_return; }
  if (!Modal::shown()) { (*room)->close(); co_return; }
  hold = [room] { (*room)->close(); };
  R->code->html(cat("<p>이 코드를 친구에게 보내세요</p><div class=\"code\">", (*room)->code, "</div>")), R->msg->say("친구를 기다리는 중입니다. 이 창을 닫으면 방도 닫힙니다");
}
static Later<void> enterRoom(std::shared_ptr<Room> R) {
  if (!genuine()) co_return;
  const string c = Net::cleanCode(R->join->find("input")->value);
  if (c.size() < 5) { R->msg->say("코드는 다섯 자리입니다"); co_return; }
  R->make->able(false), R->go->able(false), R->msg->say("들어가는 중입니다");
  const auto P = std::make_shared<Pair>();
  P->mode = "online";
  string bad;
  try { use(P, "guest", co_await Net::joinRoom(c, wires(P))); } catch (const Fail &f) { bad = Net::errorText(f); }
  if (!bad.empty()) R->msg->say(bad), R->make->able(true), R->go->able(true);
}
static void friendly() {
  const ElP b = el("div");
  const auto R = std::make_shared<Room>();
  R->make = button("btn gold", "방 만들기", [R] { makeRoom(R); }), R->go = button("btn violet", "들어가기", [R] { enterRoom(R); });
  R->code = el("div"), R->msg = el("p"), R->join = el("div", "row", "<input class=\"field\" maxlength=\"5\" placeholder=\"받은 코드 다섯 자리\">");
  R->join->append(R->go);
  for (const ElP &e : {el("p", "", "방을 만들어 코드를 친구에게 보내거나, 받은 코드로 들어가세요. 두 사람의 컴퓨터가 직접 이어집니다."), R->make, R->code, el("br"), R->join, R->msg}) b->append(e);
  Modal::open("친구와 대전", b, {.slim = true, .onClose = [] { if (const auto f = std::move(hold); f) hold = nullptr, f(); }});
}
// 신청한 쪽이 방을 열고 코드를 친구에게 보낸다. 친구가 수락하면 그 방으로 들어온다
static Later<void> answer(string uid, bool ok) {
  const auto f = calls.find(uid);
  const string code = f == calls.end() ? "" : f->second;
  if (f != calls.end()) calls.erase(f);
  Json j = Json::object();
  j.set("t", "answer");
  if (code.empty()) { if (ok) say("상대가 신청을 거두었습니다", "warn"); co_return; }
  if (!ok || busy() || !going.empty() || !genuine()) { j.set("why", ok ? "busy" : "no"), Friends::say(uid, j); co_return; }
  unseek(), withdraw(), shut(); // 상대를 찾던 중이었으면 그만둔다
  j.set("why", "yes"), Friends::say(uid, j);
  say("친구의 방으로 들어가는 중입니다");
  const auto P = std::make_shared<Pair>();
  P->mode = "online";
  string bad;
  try { const LinkP l = co_await Net::joinRoom(code, wires(P)); if (busy()) l->close(); else use(P, "guest", l); } catch (const Fail &e) { bad = e.type == "peer-unavailable" ? "상대가 신청을 거두었습니다" : Net::errorText(e); }
  if (!bad.empty()) say(bad, "warn");
}
static Later<void> invite(string uid) {
  const auto f = Friends::get(uid);
  if (!f || !f->ok || busy() || !going.empty() || !genuine()) co_return;
  if (calls.contains(uid)) { Social::uninvited(uid), answer(uid, true); co_return; } // 그 친구도 나에게 신청해 두었다
  if (f->state.empty()) { say(f->name + " 님이 접속해 있지 않습니다", "warn"); co_return; }
  if (f->state == "match") { say(f->name + " 님은 지금 대전 중입니다", "warn"); co_return; }
  unseek(), withdraw(), shut();
  const auto mine = std::make_shared<Sent>();
  mine->uid = uid, sentTo = mine;
  const ElP b = el("div", "fs-wait", cat("<p><b>", esc(f->name), "</b> 님의 답을 기다리는 중입니다</p><span class=\"sm-bar\"><i style=\"animation-duration:", INVITE_MS, "ms\"></i></span>"));
  b->append(button("btn stone", "신청 거두기", [] { Modal::close(); }));
  Modal::open("대전 신청", b, {.slim = true, .onClose = [mine] { if (sentTo == mine) withdraw(); else if (mine->link && !(pair && pair->link == mine->link)) mine->link->close(); }});
  const auto P = std::make_shared<Pair>();
  P->mode = "online";
  Ears e = wires(P);
  e.join = [P, mine] { if (sentTo != mine) return mine->link->close(); sentTo.reset(), Ui::cancel(mine->timer), use(P, "host", mine->link); };
  string bad;
  try { mine->link = co_await Net::hostRoom(e); } catch (const Fail &x) { bad = Net::errorText(x); }
  if (!bad.empty()) { if (sentTo == mine) withdraw(bad); co_return; }
  if (sentTo != mine) { mine->link->close(); co_return; }
  Json j = Json::object();
  j.set("t", "invite"), j.set("code", mine->link->code);
  if (!Friends::say(uid, j)) { withdraw(f->name + " 님과 연결이 끊어졌습니다"); co_return; }
  mine->timer = Ui::after(INVITE_MS, [mine, name = f->name] { if (sentTo == mine) withdraw(name + " 님이 답하지 않았습니다"); });
}
/** 친구가 보낸 말 */
static void fromFriend(const string &uid, const Json &m) {
  const string &t = m["t"].str;
  const auto f = Friends::get(uid);
  if (!f) return;
  if (t == "invite") {
    const string code = Net::cleanCode(m["code"].str);
    if (code.size() != 5) return;
    if (busy()) { Json j = Json::object(); j.set("t", "answer"), j.set("why", "busy"), Friends::say(uid, j); return; }
    calls[uid] = code, Social::invited(*f);
  } else if (t == "uninvite") calls.erase(uid), Social::uninvited(uid);
  else if (t == "answer" && sentTo && sentTo->uid == uid) {
    const string &why = m["why"].str;
    if (why == "yes") { Ui::cancel(sentTo->timer), sentTo->timer = Ui::after(20000, [] { withdraw("친구와 연결하지 못했습니다. 다시 신청해 주세요"); }); return; } // 곧 들어온다
    withdraw(f->name + (why == "busy" ? " 님은 지금 대전 중입니다" : " 님이 신청을 거절했습니다"));
  }
}
static Later<void> renamed(string name) { try { co_await Cloud::rename(name); } catch (const Fail &) { /* 못 올렸으면 다음에 켤 때 다시 올린다 */ } }
/** 이름을 바꾸면 서버와 친구에게도 알린다 */
static void rename() { const string name = myName(); Ui::put(*$("#myname"), name), Store::set("name", name), Social::render(), renamed(name); }
static void people() {
  Social::init({myName, say, [](string uid) { invite(uid); }, [](string uid, bool ok) { answer(uid, ok); }});
  Ladder::init({myName, [](const Ladder::Gone &x) { row("ranked", x.foe, false, x.change); }});
  if (!Cloud::on()) return setText($(".lb-friend .ft"), "친구와 대전"); // 서버 없이는 방 번호로만 만난다
  Cloud::init({myName, [](string name) { Ui::put(*$("#myname"), name), Store::set("name", name); }});
  Friends::Hooks h;
  h.name = myName, h.unit = [] { return hall.sel; }, h.points = [] { return Rank::profile().points; };
  h.state = []() -> string { return busy() ? "match" : seeking ? "queue" : match && !match->over ? "practice" : "home"; };
  h.ask = Social::asked, h.accepted = Social::accepted, h.message = fromFriend;
  h.change = [] {
    Social::render();
    if (sentTo && sentTo->link) if (const auto f = Friends::get(sentTo->uid); !f || f->state.empty()) withdraw("친구가 접속을 끊었습니다");
    vector<string> gone;
    for (const auto &[uid, c] : calls) if (const auto f = Friends::get(uid); !f || f->state.empty()) gone.push_back(uid);
    for (const string &uid : gone) calls.erase(uid), Social::uninvited(uid);
  };
  Friends::init(h);
}
/** 게임을 켰을 때: 서버의 티어를 가져오고, 지난번에 끝내지 않은 경쟁전이 있으면 알린다 */
static Later<void> climb() {
  std::optional<Rank::Change> x;
  if (Ladder::on()) { try { if (const auto g = co_await Ladder::start()) x = g->change; } catch (const Fail &) { /* 다음에 켤 때 다시 본다 */ } }
  else if (const auto o = Rank::settleAbandoned()) row("ranked", o->first.name, false, x = o->second);
  record();
  if (x) { if (match || !going.empty() || pair) say("지난 경쟁전을 끝내지 않고 나가 패배로 기록했습니다", "warn"); else forfeit(false, x, true); }
  try { co_await Ladder::saveLog(); } catch (const Fail &) { /* 다음에 올린다 */ }
}

// ------------------------------------------------ 홈의 단추
static ElP modeCard(const char *art, const char *name, const char *text, function<void()> on, const char *tag = "", const char *kind = "") {
  return button("mode-card fp", cat("<span class=\"mc-art\"><i style=\"background:url(assets/card-", art, ".webp) 50% 20% / cover no-repeat\"></i></span>", *tag ? cat("<span class=\"mode-tag ", kind, "\">", tag, "</span>") : "", "<b class=\"ft\">", name, "</b><small class=\"ft\">", text, "</small>"), [on] { Sound::click(), on(); });
}
static void cards() {
  El *m = $("#modes"), *l = $("#levels");
  const ElP r = modeCard("ranked", "경쟁전", "이기면 진행도가 오르고, 티어가 올라갑니다.", [] { view("rank"); }, "티어", "tier"), mark = el("span", "mc-rank");
  mark->attr("data-emblem", ""), r->find(".mc-art")->append(mark);
  m->append(r), m->append(modeCard("quick", "빠른 대전", "지금 접속한 사람과 바로 겨룹니다.", [] { find("match"); }, "실시간", "live")), m->append(modeCard("bot", "컴퓨터와 대전", "난이도를 골라 연습합니다.", [] { view("level"); }, "연습", "red")), m->append(modeCard("friend", "친구와 대전", "방 코드를 보내 초대합니다.", friendly, "친구", "blue"));
  for (const auto &[art, name, text] : {std::tuple{"easy", "쉬움", "손이 느리고 피해가 15% 낮습니다."}, {"normal", "보통", "제때 물러나고 구슬을 골라 씁니다."}, {"hard", "어려움", "스킬을 잘 피하고 피해가 12% 높습니다."}})
    l->append(modeCard(art, name, text, [name = string(name)] { level = name, Store::set("level", name); Start s; s.level = name, s.mode = "ai", s.names[0] = myName(), s.names[1] = cat("떠도는 영혼 (", name, ")"), begin("solo", s); }));
}
static void choose(int i) {
  if (i == hall.sel || hall.dive) return;
  Sound::select(), View::moveTo(hall.sel, i);
  hall.sel = i, Store::set("unit", i), $("#myface")->style("--k", i);
}
/** 설정의 복구 코드: 다른 컴퓨터에서 같은 이름, 티어, 전적, 친구로 이어 한다 */
static Later<void> restore(ElP go, string code) {
  go->able(false);
  string bad;
  try { co_await Cloud::restore(code); } catch (const Fail &e) { bad = Cloud::errorText(e); }
  Modal::close();
  if (!bad.empty()) { say(bad, "warn"); co_return; }
  Store::set("log", Json::array()), say("기록을 불러왔습니다", "good"), record(), Friends::leave(), Friends::start(), climb();
}
static Later<void> reveal(ElP show, ElP out, ElP msg) {
  show->able(false);
  string bad;
  try { co_await Cloud::ready(); out->say(Cloud::showCode()), show->say("복사"), msg->say(""); } catch (const Fail &e) { bad = Cloud::errorText(e); }
  if (!bad.empty()) msg->say(bad);
  show->able(true);
}
static ElP keycode() {
  const ElP b = el("section", "keycode", "<b>복구 코드</b><p>다른 컴퓨터에서 이 코드를 넣으면 이름, 티어, 전적, 친구가 이어집니다. 남에게 보여 주지 마세요. (친구에게 알려 주는 #숫자 코드와 다릅니다)</p>"
    "<div><output></output><button class=\"btn stone small\">코드 보기</button></div><div><input maxlength=\"24\" placeholder=\"다른 컴퓨터의 코드 입력\"><button class=\"btn stone small\">불러오기</button></div><p class=\"msg\" role=\"status\"></p>");
  const auto of = [&](El *e) { return e->shared_from_this(); };
  const ElP show = of(b->all(".btn")[0]), load = of(b->all(".btn")[1]), out = of(b->find("output")), msg = of(b->find(".msg"));
  show->click([=, s = std::weak_ptr<El>(show)](Event &) {
    if (out->words().empty()) { reveal(s.lock(), out, msg); return; }
    if (Ui::clipboard(out->words())) say("복구 코드를 복사했습니다", "good"); else msg->say("복사하지 못했습니다. 코드를 직접 적어 두세요.");
  });
  load->click([=, in = b->find("input")](Event &) {
    string code;
    for (const char c : in->value) if (isalnum((u8)c)) code += (char)toupper(c);
    if (code.size() != 16) return (void)msg->say("코드 16자리를 모두 입력하세요.");
    if (code == Cloud::code()) return (void)msg->say("이미 이 코드의 기록을 쓰고 있습니다.");
    if (Ladder::settling() || seek) return (void)msg->say("상대를 찾거나 결과를 적는 중에는 불러올 수 없습니다.");
    const string old = Cloud::showCode();
    const ElP ask = el("div", "", cat("<p>지금의 이름, 티어, 전적, 친구가 불러온 기록으로 바뀝니다.</p>", old.empty() ? "" : cat("<p>지금 기록으로 돌아오려면 이 코드가 필요합니다: <b style=\"user-select:all\">", old, "</b></p>"))), r = el("div", "row"), go = el("button", "btn gold", "불러오기");
    go->click([go = std::weak_ptr<El>(go), code](Event &) { restore(go.lock(), code); });
    r->append(go), r->append(button("btn stone", "취소", [] { Modal::close(); })), ask->append(r), Modal::open("이 코드의 기록을 불러올까요?", ask, {.slim = true});
  });
  return b;
}

// ------------------------------------------------ 새 버전
// 나오면 홈에서 창을 띄운다. '업데이트'를 누르면 바뀐 파일을 받아 새 버전으로 다시 켜고, '나중에'면 다음에 켤 때 다시 묻는다
static std::wstring where;
static std::optional<Care::News> news; // 아직 알리지 않은 것
static string later;                   // 나중에 하겠다고 한 버전
static std::shared_ptr<Web::Flow> taking; // 받는 중
static bool settled = false;           // 처음 켤 때의 준비가 모두 끝났다
static std::optional<Care::News> mend; // 가진 파일이 원래 것과 달라 다시 받아야 하는 것
static void offer();
static bool genuine() {
  if (!mend) return true;
  Modal::close(), news = mend, offer(), say("게임 파일이 원래 것과 달라 온라인 대전을 할 수 없습니다", "warn");
  return false;
}
static string mb(double n) { return cat(std::max(1.0, jround(n / 1048576)), "MB"); }
static Later<void> askNews() {
  if (taking) co_return;
  auto n = co_await Care::ask(where);
  if (n && n->altered) mend = n;
  if (n && (n->altered || n->version != later)) news = std::move(n);
}
void updates(const std::wstring &folder) { where = folder, askNews(), Ui::every(30 * 60000, [] { askNews(); }); }
using NewsP = std::shared_ptr<Care::News>;
static Later<void> take(NewsP n, ElP foot);
/** 창의 아래쪽: 단추들. told = 지난번에 받지 못한 까닭 */
static void choices(const NewsP &n, El *foot, const string &told = "") {
  foot->clear();
  if (!told.empty()) foot->append(el("p", "bad", told));
  const ElP r = el("div", "row");
  r->append(button("btn gold", told.empty() && !n->altered ? "업데이트" : "다시 받기", [n, to = foot->weak_from_this()] { Sound::click(), Ui::soon([n, to] { if (const auto f = to.lock()) take(n, f); }); }));
  r->append(button("btn stone", "나중에", [] { Sound::click(), Modal::close(); }));
  if (n->size) r->append(el("span", "", mb(n->size)));
  foot->append(r);
}
static Later<void> take(NewsP n, ElP foot) {
  if (taking) co_return;
  const auto flow = taking = std::make_shared<Web::Flow>();
  foot->clear();
  const ElP pipe = el("div", "pipe", "<i></i>"), r = el("div", "row"), text = el("span", "", ""), stop = button("btn stone", "취소", [] { Sound::click(), Modal::close(); });
  r->append(stop), r->append(text), foot->append(pipe), foot->append(r);
  const auto show = [flow, n, bar = pipe->find("i"), t = text.get(), pipe, text] {
    const double got = std::min((double)flow->got, n->size);
    if (n->size) bar->style("width", cat(fixed(got / n->size * 100, 1), "%"));
    setText(t, cat("받는 중 ", jround(got / 1048576), n->size ? " / " + mb(n->size) : "MB"));
  };
  show();
  const int timer = Ui::every(100, show);
  const bool ok = co_await Care::take(where, *n, flow);
  Ui::cancel(timer);
  if (taking != flow) co_return; // 그만두었다
  if (!ok) { taking.reset(), choices(n, foot.get(), "받지 못했습니다. 인터넷 연결을 확인하고 다시 누르세요."); co_return; }
  show(), stop->hide(true), setText(text.get(), n->altered ? "원래 파일로 다시 켭니다" : "새 버전으로 다시 켭니다");
  co_await wait(900);
  if (taking == flow) Install::again();
}
/** 홈에서 아무것도 하고 있지 않을 때 창을 띄운다 */
static void offer() {
  if (!news || !settled || match || seek || busy() || !going.empty() || Modal::shown() || (Ui::doc.focus && Ui::doc.focus->tag == "input") || Ui::doc.body->attr("data-screen") != "home") return;
  const NewsP n = std::make_shared<Care::News>(std::move(*news));
  news.reset();
  string list;
  for (const string &t : n->notes) list += cat("<li>", esc(t), "</li>");
  const ElP b = n->altered ? el("div", "fresh", "<ul><li>고친 파일로는 온라인 대전을 할 수 없습니다</li><li>원래 파일을 다시 받으면 고쳐집니다. 이름과 전적은 그대로입니다</li></ul>") : el("div", "fresh", cat("<p class=\"ver\"><span>", Care::VERSION, "</span><i></i><b>", esc(n->version), "</b></p>", list.empty() ? "" : cat("<ul>", list, "</ul>"))), foot = el("div");
  choices(n, foot.get()), b->append(foot);
  Modal::open(n->altered ? "게임 파일이 바뀌어 있습니다" : "새 버전이 나왔습니다", b, {.slim = true, .onClose = [v = n->altered ? later : n->version] { later = v; if (taking) taking->stop = true, taking.reset(); }});
}

static void act(const string &what) {
  if (what == "play") view("play");
  else if (what == "rank") view("rank");
  else if (what == "pal") Cloud::on() ? Social::open() : friendly();
  else if (what == "orbs") Cards::codex();
  else if (what == "how") showHow();
  else if (what == "settings") Modal::open("설정", options(Cloud::on() ? keycode() : nullptr), {.mid = true});
  else if (what == "back") view(hallView == "level" ? "play" : "main"); // 한 화면 앞으로
  else if (what == "install") Install::open();
  else if (what == "mute") quiet(!muted);
  else if (what == "rename") Ui::focus($("#myname")), Ui::pickAll(*$("#myname"));
}

// ------------------------------------------------ 첫 화면
/** 마우스가 올라간 유닛 */
static int hover() { return hallView == "main" && !hall.dive && !Modal::shown() && Ui::under() && !Ui::under()->up(".lb-side, button") ? View::pickAt(mouse.x, mouse.y) : -1; }
static void hallTick(double dt) {
  if (hall.dive) hall.dive = std::min(1.0, hall.dive + dt / 0.95);
  const double k = 1 - exp(-dt * 3);
  hall.mx = mix(hall.mx, mouse.x / Ui::doc.w * 2 - 1, k), hall.my = mix(hall.my, mouse.y / Ui::doc.h * 2 - 1, k);
  const auto s = $(".lb-side")->rect();
  const double left = s.w * 1.41, right = Ui::doc.w - s.x; // 왼쪽 단추들과 오른쪽 명패가 차지하는 너비
  hall.side = right - left, hall.over = hover(), $("#home")->on("pick", hall.over >= 0 && hall.over != hall.sel);
  View::home(dt, hall);
}
/** 경쟁전 화면에서는 그림이 장면을 덮는다. 가장자리로 비치는 만큼만 세 번에 한 번 그린다 */
static bool covered() {
  static int n = 0;
  if (hallView != "rank" || hall.dive || Ui::doc.body->has("meeting")) return n = 0;
  return ++n % 3;
}
/** 준비 화면과 전투 화면을 불러오는 막 뒤에서 한 번 그려 둔다. 처음 나타나는 순간에 멈칫하지 않는다 */
static Later<void> warm() {
  Sim s(Json::array({"영혼", "영혼"}), [] { return dice(); });
  Seen v = Seen::of(s.view(0));
  El *load = $("#load");
  load->style("opacity", "0.99"), View::ready(), hall.dive = 0.7, hallTick(0.016), hall.dive = 0, View::reset(0), hallTick(0.016), Prep::open(v, [](Json) {}, 0), $("#count")->hide(false), setText($("#count"), "3");
  co_await wait(0);
  v.ph = "fight", v.c = 1;
  const string names[2] = {"영혼", "영혼"};
  HUD::start(0, names, [](Json) {}), HUD::draw(std::make_shared<Seen>(v), 0.02);
  co_await wait(0);
  HUD::hide(), HUD::fresh(), load->style("opacity", "");
}
// 시작 로고: 어둠 속에서 금빛 로고가 드러난 뒤 홈으로 넘어간다. 시각(초)은 음악의 흐름에 맞췄다: 터지는 순간, 다시 차오르는 순간, 어두워지기 시작
static Later<void> intro() {
  const ElP box = $("#load")->shared_from_this();
  const Later<void> skip;
  const auto pass = [skip](Event &e) { if (e.repeat || e.ctrl || e.alt || (e.type == "keydown" && (e.code.starts_with("F") || e.code.starts_with("Shift") || e.code.starts_with("Alt") || e.code.starts_with("Control")))) return; e.prevented = e.stopped = e.halted = true, Sound::hush(), skip.ok(); };
  const int a = Ui::listen("keydown", pass, true), b = Ui::listen("pointerdown", pass, true);
  if (Forge::on) co_await Forge::intro(box, {1.67, 4.2, 5}, skip, [] { Install::show(), Sound::intro(); });
  Install::show();
  Ui::unlisten(a), Ui::unlisten(b);
}
Later<void> boot() {
  hall.sel = std::clamp((int)Store::num("unit", 1), 0, TEAM - 1);
  if (const string l = Store::text("level"); l == "쉬움" || l == "어려움") level = l;
  const Json &o = Store::get("opt"), &g = Store::get("gfx");
  opt.smart = o["smart"].n(1) != 0, opt.sens = clampd(o["sens"].n(1), 0.3, 3);
  if (g.kind == Json::Obj) gfx.autoRes = g["auto"].n(1) != 0, gfx.res = clampd(g["res"].n(1), 0.5, 1), gfx.shadow = g["shadow"].i(2048), gfx.refl = g["refl"].n(1) != 0, gfx.bloom = g["bloom"].n(1) != 0, gfx.aa = g["aa"].i(4), gfx.cap = g["cap"].i(-1), gfx.fps = g["fps"].n() != 0;

  mouse.x = Ui::doc.w / 2, mouse.y = Ui::doc.h / 2;
  controls(), Keys::load(), quiet((bool)Store::get("mute"));
  if (Store::text("name").empty()) Store::set("name", cat("영혼", 1000 + (int)(dice() * 9000))); // 친구 목록에서 서로 알아볼 수 있게
  El *name = $("#myname");
  Ui::put(*name, Store::text("name", "영혼"));
  name->hear("change", [](Event &) { rename(); }), name->hear("keydown", [](Event &e) { if (e.code == "Enter") Ui::focus(nullptr); });
  for (El *b : $$("[data-do]")) b->click([b](Event &) { Sound::click(), act(b->attr("data-do")); });
  $("#modal .x")->click([](Event &) { Modal::close(); });
  $("#modal")->hear("pointerdown", [](Event &e) { if (e.target->id == "modal") Modal::close(); });
  $("#pill")->click([](Event &e) { const string how = e.target->attr("data-seek"), mode = seek ? seek->mode : ""; if (how.empty()) return; Sound::click(), unseek(); if (how == "again") find(mode); });
  $(".lb-ranked")->click([](Event &e) { if (e.target->up("[data-ranked]")) Sound::click(), find("ranked"); });
  $("#home")->hear("pointerdown", [](Event &e) { const int i = hallView == "main" && !e.target->up(".lb-side, button") ? View::pickAt(e.x, e.y) : -1; if (i >= 0) choose(i); });
  Ui::every(500, tock);
  HUD::build(), Keys::paint(), setGfx();
  $("#myface")->style("--k", hall.sel), cards(), people(), View::reset(0);
  co_await warm();
  co_await intro();
  // 어둠 뒤에서 홈을 다 그린 다음 어둠을 걷는다
  Sound::music("home");
  enterHall(), ready = true, Desk::load($("#shop")); // 상점의 3D 도 어둠 속에서 준비해 둔다
  co_await wait(80);
  $("#load")->add("gone");
  co_await wait(600);
  Friends::start(), climb();
  if (const string was = Store::text("version"); was != Care::VERSION) { if (!was.empty()) say(cat(Care::VERSION, " 버전으로 업데이트했습니다"), "good"); Store::set("version", Care::VERSION); }
  settled = true;
}

// ------------------------------------------------ 한 장면
void frame(double t) {
  static double last = 0, seenAt = 0;
  static int seen = 0;
  const double ms = last ? t - last : 16;
  last = t;
  if (gfx.fps && (seen++, t - seenAt > 500)) setText($("#fps"), cat(jround(seen * 1000 / (t - seenAt)), " FPS")), seen = 0, seenAt = t;
  if (!match) { if (Ui::doc.body->attr("data-screen") == "home") { static double late = 0; late += std::min(ms / 1000, 0.05); if (!covered()) R::pace(ms, wish()), hallTick(late), late = 0; } return; }
  if (!match->v || !match->v->ho) R::pace(ms, wish());
  match->tick(std::min(ms / 1000, 0.25));
}
void behind() { if (match) match->behind(); }
bool paused() { return match && match->v && match->v->ho; }
const void *fighting() { return match.get(); }
void scene(const char *name) { if (match) match->scene(name); }
bool asking() { return match && ((match->v && (match->v->ph == "fight" || match->v->ph == "count")) || (match->mode == "ranked" && !match->noted)); }
/** 창을 닫으면 상대가 기다리지 않게 알린다 */
void leave() { const LinkP l = match && match->link ? match->link : pair ? pair->link : nullptr; if (l) l->bye(); Friends::leave(); }
} // namespace App
double epoch() { FILETIME f; GetSystemTimePreciseAsFileTime(&f); return floor(((uint64_t)f.dwHighDateTime << 32 | f.dwLowDateTime) / 10000.0) - 11644473600000.0; }
