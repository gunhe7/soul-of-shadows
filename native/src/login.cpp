// SHADOW 아이디로 들어오는 창: 로그인, 새 아이디, 비밀번호를 잊었을 때. 설정의 계정 칸도 여기서 만든다
#include "net.hpp"

namespace Login {
static Hooks ctl;
static ElP sheet; // 지금 놓인 양식
static bool busy = false;
static string typed, want; // 적던 아이디, 홈이 한가해지면 띄울 창
static const char *EYE = "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2.500 12c2.300-4.300 5.500-6.500 9.500-6.500s7.200 2.200 9.500 6.500c-2.300 4.300-5.500 6.500-9.500 6.500s-7.200-2.200-9.500-6.500z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>";

void init(Hooks h) { ctl = std::move(h); }
static string value(const ElP &f, const char *n) { El *i = f->find(cat("input[name=", n, "]")); return i ? i->value : ""; }
static Fail wrong(const string &text, const char *at) { return Fail("say", text, at); }
static string field(const char *name, const char *label, const char *hint, int most, const string &now = "", bool secret = false, bool plain = true) {
  return cat("<div class=\"lg-field\"><label>", label, *hint ? cat("<small>", hint, "</small>") : "", "</label><div class=\"lg-in", secret ? " secret" : "", "\"><input name=\"", name, "\" maxlength=\"", most, "\"", secret ? " type=\"password\"" : "", plain ? " data-plain" : "", now.empty() ? "" : cat(" value=\"", esc(now), "\""), ">", secret ? cat("<button class=\"lg-see\" aria-label=\"비밀번호 보기\" title=\"비밀번호 보기\">", EYE, "</button>") : "", "</div></div>");
}

using Go = Later<void> (*)(ElP f);
static Later<void> run(ElP f, Go go) {
  if (busy || sheet != f) co_return;
  const ElP b = f->find(".lg-go")->shared_from_this(), msg = f->find(".msg")->shared_from_this();
  const string was = b->words();
  busy = true, b->able(false), b->say(b->attr("data-busy")), msg->say("");
  std::optional<Fail> bad;
  try { co_await go(f); } catch (const Fail &e) { bad = e; }
  busy = false, b->able(true), b->say(was);
  if (!bad || sheet != f || !Modal::shown()) co_return;
  msg->say(bad->type == "say" ? string(bad->what()) : Cloud::errorText(*bad)), Sound::no();
  const string at = bad->type == "say" ? bad->name : bad->type == "id" || bad->type == "taken" ? "id" : "word"; // 고쳐 쓸 칸으로
  if (El *i = f->find(cat("input[name=", at, "]"))) Ui::pickAll(*i);
}
static void done(const string &text) { if (sheet && sheet->inside(Ui::doc.body.get())) Modal::close(); sheet = nullptr, typed.clear(), ctl.changed(), ctl.say(text, "good"); }

static void show(const string &v, const string &told = "");
static Later<void> enter(ElP f) {
  typed = Cloud::cleanId(value(f, "id"));
  const string word = value(f, "word");
  if (typed.empty()) throw wrong("아이디를 넣어 주세요.", "id");
  if (word.empty()) throw wrong("비밀번호를 넣어 주세요.", "word");
  co_await Cloud::signIn(typed, word);
  done(cat(ctl.name(), " 님, 반갑습니다"));
}
static Later<void> create(ElP f) {
  typed = Cloud::cleanId(value(f, "id"));
  const string word = value(f, "word");
  if (!Cloud::goodId(typed)) throw Fail("id");
  if (word.size() < 8) throw wrong("비밀번호는 여덟 자 이상으로 정해 주세요.", "word");
  if (!Cloud::in()) {
    const string name = Cloud::cleanName(value(f, "name"));
    if (name.empty()) throw wrong("게임에서 쓸 이름을 넣어 주세요.", "name");
    ctl.rename(name);
  }
  const string who = typed;
  co_await Cloud::signUp(who, word);
  if (!Modal::shown() || !sheet || !sheet->inside(Ui::doc.body.get())) co_return done(cat("SHADOW 아이디를 만들었습니다: ", who));
  typed.clear(), ctl.changed(), show("made");
}
/** 양식 하나를 창에 놓는다: in 로그인, up 새 아이디, made 아이디를 만든 뒤, lost 비밀번호를 잊었을 때. told = 위에 적을 말 */
static void show(const string &v, const string &told) {
  const bool had = Cloud::in() && Cloud::id().empty(); // 아이디 없이 하던 기록이 있다
  const auto tabs = [&] { return cat("<div class=\"lg-tabs\" role=\"tablist\"><button class=\"lg-tab", v == "in" ? " on" : "", "\" role=\"tab\" data-v=\"in\">로그인</button><button class=\"lg-tab", v == "up" ? " on" : "", "\" role=\"tab\" data-v=\"up\">새 아이디</button></div>"); };
  const auto card = [&](const char *text) { const string tag = Cloud::myTag(); return cat("<section class=\"fs-mine\"><small>지금 이 컴퓨터의 기록</small><output class=\"fs-tag\">", esc(ctl.name()), tag.empty() ? "" : cat("<i>#", tag, "</i>"), "</output><p>", text, "</p></section>"); };
  const string lead = told.empty() ? "" : cat("<p class=\"lg-lead\">", esc(told), "</p>"), foot = "<div class=\"lg-foot\"><button class=\"lg-link\" data-v=\"lost\">비밀번호를 잊었습니다</button><button class=\"lg-link\" data-v=\"later\">나중에</button></div>";
  string s;
  if (v == "in") s = cat(lead, tabs(), had ? card("로그인하면 이 기록 대신 그 아이디의 기록으로 바뀝니다. 이 기록을 이어 가려면 새 아이디를 만드세요.") : "", field("id", "아이디", "", 16, typed), field("word", "비밀번호", "", 64, "", true), "<p class=\"msg\" role=\"alert\"></p><button class=\"btn gold lg-go\" data-busy=\"확인하는 중\">로그인</button>", foot);
  else if (v == "up") s = cat(lead, tabs(), had ? card("아이디를 만들면 이름, 티어, 전적, 친구가 그대로 이어집니다.") : "", field("id", "아이디", "영문 소문자로 시작하는 4~16자", 16, typed), field("word", "비밀번호", "여덟 자 이상", 64, "", true), had ? "" : field("name", "게임에서 쓸 이름", "한글, 영문, 숫자로 열 자까지", 10, ctl.name(), false, false), "<p class=\"msg\" role=\"alert\"></p><button class=\"btn gold lg-go\" data-busy=\"만드는 중\">아이디 만들기</button><div class=\"lg-foot\"><button class=\"lg-link\" data-v=\"later\">나중에</button></div>");
  else if (v == "made") s = cat("<section class=\"fs-mine\"><small>만든 아이디</small><output class=\"fs-tag\">", esc(Cloud::id()), "</output><p>SHADOW.net과 두 게임에 이 아이디로 로그인합니다.</p></section><p class=\"lg-lead\">비밀번호를 잊으면 복구 코드로 되찾습니다. 코드는 SHADOW.net의 설정에서 볼 수 있으니 미리 적어 두세요.</p><div class=\"lg-foot\"><button class=\"btn gold\" data-v=\"later\">확인</button></div>");
  else s = "<p class=\"lg-lead\">비밀번호는 SHADOW.net 앱의 로그인 화면에서 ‘비밀번호 찾기’를 눌러 다시 정합니다. 앱에 로그인해 두었으면 먼저 앱의 설정에서 복구 코드를 적어 두고, 게임을 끈 다음 로그아웃하세요. 비밀번호를 다시 정할 때 그 코드를 넣습니다.</p><div class=\"lg-foot\"><button class=\"btn stone\" data-v=\"in\">돌아가기</button></div>";
  const ElP f = sheet = el("div", "lg", s);
  const std::weak_ptr<El> w = f;
  const Go go = v == "up" ? create : enter;
  for (El *b : f->all("[data-v]")) b->click([w, to = b->attr("data-v")](Event &) {
    if (busy) return;
    Sound::click();
    if (const auto f = w.lock(); f && f->find("input[name=id]")) typed = Cloud::cleanId(value(f, "id"));
    Ui::soon([to] { if (to == "later") Modal::close(); else show(to); });
  });
  if (El *b = f->find(".lg-go")) b->click([w, go](Event &) { Sound::click(); if (const auto f = w.lock()) run(f, go); });
  for (El *b : f->all(".lg-see")) b->click([b](Event &) { El *i = b->parent->find("input"); const bool open = i->attr("type") == "password"; if (open) i->dropAttr("type"); else i->attr("type", "password"); b->on("on", open), b->attr("title", open ? "비밀번호 가리기" : "비밀번호 보기"), Ui::focus(i); });
  const vector<El *> in = f->all("input");
  for (El *i : in) i->hear("keydown", [w, go, i](Event &e) {
    if (e.code != "Enter" && e.code != "NumpadEnter") return;
    e.prevented = true;
    const auto f = w.lock();
    if (!f || e.repeat) return;
    const vector<El *> all = f->all("input");
    const size_t at = (size_t)(std::find(all.begin(), all.end(), i) - all.begin());
    if (at + 1 < all.size() && all[at + 1]->value.empty()) Ui::focus(all[at + 1]); else run(f, go);
  });
  Modal::open(v == "lost" ? "비밀번호 찾기" : v == "made" ? "아이디를 만들었습니다" : "SHADOW 아이디", f, {.slim = true});
  for (El *i : in) if (i->value.empty()) { Ui::focus(i); break; }
}
/** 로그인이 있어야 하는 것을 눌렀다 */
void open() { show(Cloud::in() ? "up" : "in"); }

/** 켠 뒤: 로그인하지 않았거나 아이디 없이 하던 사람이면 창을 띄운다. 홈에서 아무것도 하고 있지 않을 때 부른다 */
static Later<void> claim() {
  bool none = false;
  try { none = !co_await Cloud::findId(); } catch (const Fail &) { /* 인터넷이 없다. 다음에 켤 때 다시 본다 */ }
  if (none && Cloud::in()) want = "up";
}
void greet() {
  static bool asked = false;
  if (!asked) { asked = true; if (!want.empty()) {} else if (!Cloud::in()) want = "in"; else if (Cloud::id().empty()) claim(); }
  if (want.empty()) return;
  const string v = std::move(want);
  want.clear();
  if (v == "gone") show("in", "다른 곳에서 비밀번호가 바뀌어 로그아웃했습니다. 새 비밀번호로 로그인해 주세요.");
  else show(v, v == "in" ? "SHADOW 아이디 하나로 SHADOW.net과 두 게임을 함께 씁니다." : "SHADOW 아이디를 만들면 다른 컴퓨터에서도 이어 할 수 있습니다.");
}
void gone() { want = "gone"; }

// ------------------------------------------------ 설정의 계정 칸
static void leave() {
  if (!ctl.idle()) return ctl.say("상대를 찾거나 결과를 적는 중에는 로그아웃할 수 없습니다", "warn");
  const ElP b = el("div", "", "<p>이 컴퓨터에서 이름, 티어, 전적, 친구가 사라집니다. 다시 로그인하면 이름, 티어, 친구가 이어집니다. 최근 전적은 경쟁전을 한 적이 있을 때만 이어집니다.</p>"), r = el("div", "row");
  r->append(button("btn red", "로그아웃", [] { Sound::click(), Modal::close(), ctl.out(), ctl.say("로그아웃했습니다", "good"); })), r->append(button("btn stone", "취소", [] { Sound::click(), Modal::close(); }));
  b->append(r), Modal::open("로그아웃할까요?", b, {.slim = true});
}
ElP card() {
  const string who = Cloud::id();
  const ElP b = el("section", "acct", who.empty() ? cat("<div><b>SHADOW 아이디</b><p>", Cloud::in() ? "아이디를 만들면 지금 기록이 그대로 이어지고, 다른 컴퓨터에서도 할 수 있습니다." : "로그인하면 경쟁전과 친구를 쓸 수 있고, 다른 컴퓨터에서도 이어집니다.", "</p></div>") : cat("<div><b>SHADOW 아이디</b><output>", esc(who), "</output><p>SHADOW.net과 SHADOWS에서도 같은 아이디를 씁니다. 비밀번호는 SHADOW.net에서 바꿉니다.</p></div>"));
  b->append(button("btn stone small", who.empty() ? Cloud::in() ? "아이디 만들기" : "로그인" : "로그아웃", [out = !who.empty()] { Sound::click(), Ui::soon([out] { if (out) leave(); else open(); }); }));
  return b;
}
} // namespace Login
