// 친구 화면: 홈 오른쪽 칸의 친구 목록, 친구 추가 창, 위에서 내려오는 대전 신청 (js/social.js)
#include "net.hpp"

namespace Social {
static const std::unordered_map<string, const char *> DOING = {{"home", "접속 중"}, {"queue", "매칭 중"}, {"practice", "연습 중"}, {"match", "대전 중"}, {"", "오프라인"}};
constexpr int INVITE_MS = 30000; // 대전 신청에 답할 시간
static std::optional<Hooks> ctl;
static El *box = nullptr;
static ElP sheet;
static string opened, sent;
static bool sending = false;

const string &icon(string_view name) { return Menus["ICON"][name].str; }
static string me() { return ctl->name() + "#" + Cloud::myTag(); }
static string full(const Face &f) { return cat(esc(f.name), f.tag.empty() ? "" : cat("<i>#", f.tag, "</i>")); }
static string emblem(const Face &f) { return Ranked::emblem(Rank::rankOf(f.points)); }
static string face(const Face &f, int row = 0) { return cat("<i class=\"face", f.k < 0 ? " unk" : "", "\" style=\"--k:", std::max(0, f.k), ";--row:", row, "\"></i>"); }

// ------------------------------------------------ 오른쪽 칸의 목록
static string row(const Face &f) {
  const bool open = opened == f.uid, go = !f.state.empty() && f.state != "match";
  const string id = cat(" data-uid=\"", f.uid, "\"");
  return cat("<li class=\"fr ", f.state.empty() ? "off" : f.state, open ? " open" : "", "\"><button class=\"fr-row\" data-fr=\"open\"", id, "><span class=\"fr-em\">", emblem(f), "<i class=\"dot\"></i></span><span class=\"fr-who\"><b>", esc(f.name), "</b><small>", DOING.at(f.state), "</small></span></button>",
    go && !open ? cat("<button class=\"fr-ic go\" data-fr=\"invite\"", id, " title=\"대전 신청\">", icon("match"), "</button>") : "",
    open ? cat("<div class=\"fr-more\"><p>", Rank::rankOf(f.points).label, f.tag.empty() ? "" : cat("<i>#", f.tag, "</i>"), "</p><span>", go ? cat("<button class=\"fr-btn hot\" data-fr=\"invite\"", id, ">대전 신청</button>") : "", "<button class=\"fr-btn\" data-fr=\"cut\"", id, ">친구 끊기</button></span></div>") : "", "</li>");
}
static string askRow(const Face &f) {
  const string id = cat(" data-uid=\"", f.uid, "\"");
  return cat("<li class=\"fr ask\"><span class=\"fr-row\"><span class=\"fr-em\">", face(f), "</span><span class=\"fr-who\"><b>", full(f), "</b><small>친구가 되고 싶어 합니다</small></span></span><div class=\"fr-more\"><span><button class=\"fr-btn hot\" data-fr=\"accept\"", id, ">", icon("check"), "수락</button><button class=\"fr-btn\" data-fr=\"refuse\"", id, ">", icon("close"), "거절</button></span></div></li>");
}
static string group(const char *name, const vector<Face> &list, string (*make)(const Face &)) { return list.empty() ? "" : cat("<li class=\"fr-h\">", name, "<em>", list.size(), "</em></li>", join(list, make)); }

void render() {
  if (!ctl || !Cloud::on()) return;
  vector<Face> asks, on, off, wait;
  for (const Face &f : Friends::list()) (f.ok ? f.state.empty() ? off : on : f.mine ? wait : asks).push_back(f);
  const size_t pals = on.size() + off.size();
  const auto &why = Friends::trouble();
  if (!Cloud::in()) setHtml(box, "<li class=\"fr-none\">로그인하면 친구를 만나고<br>경쟁전을 할 수 있습니다.<button class=\"fr-btn hot\" data-fr=\"login\">로그인</button></li>");
  else setHtml(box, asks.size() + pals ? group("받은 요청", asks, askRow) + group("접속 중", on, row) + group("오프라인", off, row)
    : cat("<li class=\"fr-none\">", why ? cat(Cloud::errorText(*why), "<button class=\"fr-btn\" data-fr=\"retry\">다시 시도</button>") : Friends::ready() ? "아직 친구가 없습니다.<br>친구의 고유 코드로<br>요청을 보내 보세요." : "친구 목록을 불러오는 중", "</li>"));
  setHtml($(".sd-tab[data-fr=tab-friends]"), cat("친구", pals ? cat("<em>", on.size(), "/", pals, "</em>") : "", asks.empty() ? "" : cat("<i class=\"sd-new\">", asks.size(), "</i>")));
  const string tag = Cloud::myTag();
  $(".lb-code")->hide(tag.empty()), setText($("#lbTag"), tag.empty() ? "" : "#" + tag);
  if (!sheet || !sheet->inside(Ui::doc.body.get())) return;
  setHtml(sheet->find(".fs-tag"), tag.empty() ? "<small>코드를 받아 오는 중</small>" : cat(esc(ctl->name()), "<i>#", tag, "</i>"));
  setHtml(sheet->find(".fs-sent"), wait.empty() ? "" : cat("<h4>답을 기다리는 요청</h4><ul>", join(wait, [](const Face &x) { return cat("<li>", face(x), "<b>", full(x), "</b><button class=\"fr-btn\" data-fr=\"cancel\" data-uid=\"", x.uid, "\">취소</button></li>"); }), "</ul>"));
}
static void show(const string &t) {
  for (El *b : $$(".sd-tab")) b->on("on", b->attr("data-fr") == "tab-" + t);
  box->on("hidden", t != "friends"), $("#log")->on("hidden", t != "log");
  Store::set("side", t);
}

// ------------------------------------------------ 친구 추가 창
static void say(string_view text, string_view kind = "") { if (!sheet) return; El *p = sheet->find(".fs-status"); p->say(text), p->setClass(cat("fs-status ", kind)); }
static Later<void> send() {
  if (sending) co_return;
  sending = true;
  const ElP mine = sheet, b = mine->find("[data-fr=send]")->shared_from_this(), input = $("#fsInput")->shared_from_this();
  b->able(false), say("찾는 중입니다");
  string bad;
  try {
    const auto r = co_await Friends::add(input->value);
    say(cat(r.name, r.friendNow ? " 님도 요청을 보내 둔 상태라 바로 친구가 되었습니다." : " 님에게 친구 요청을 보냈습니다."), "good"), Ui::put(*input, "");
  } catch (const Fail &e) { bad = Friends::errorText(e); }
  if (!bad.empty()) say(bad, "bad"), Sound::no();
  sending = false, b->able(true), render();
}
void open() {
  sheet = el("div", "fs", "<section class=\"fs-mine\"><small>내 고유 코드</small><output class=\"fs-tag\"></output><button class=\"btn stone small\" data-fr=\"copy\">복사</button><p>이 코드를 친구에게 알려 주세요. 숫자는 나에게만 하나씩 주어지고, 이름을 바꿔도 그대로입니다.</p></section>"
    "<section class=\"fs-add\"><label for=\"fsInput\">친구의 코드</label><div class=\"fs-line\"><input id=\"fsInput\" maxlength=\"24\" placeholder=\"이름#12345\"><button class=\"btn violet small\" data-fr=\"send\">요청 보내기</button></div><p class=\"fs-status\" role=\"status\"></p></section><section class=\"fs-sent\"></section>");
  Modal::open("친구 추가", sheet, {.slim = true});
  $("#fsInput")->hear("keydown", [](Event &e) { if (e.code == "Enter") send(); });
  render(), Friends::look(), Ui::focus($("#fsInput"));
}

// ------------------------------------------------ 받은 대전 신청
static std::unordered_map<string, int> timers;
void invited(const Face &f) {
  uninvited(f.uid);
  const string id = cat(" data-uid=\"", f.uid, "\"");
  const ElP n = el("div", "sm", cat("<span class=\"sm-face\">", face(f, 1), "</span><div class=\"sm-text\"><b>", esc(f.name), "</b><small>대전을 신청했습니다</small></div>", emblem(f), "<span class=\"sm-btns\"><button class=\"btn violet small\" data-fr=\"yes\"", id, ">수락</button><button class=\"btn stone small\" data-fr=\"no\"", id, ">거절</button></span><span class=\"sm-bar\"><i style=\"animation-duration:", INVITE_MS, "ms\"></i></span>"));
  n->attr("data-uid", f.uid), $("#summons")->append(n);
  timers[f.uid] = Ui::after(INVITE_MS, [id = f.uid] { uninvited(id); });
  Sound::summon();
}
/** 신청이 끝났다 (답했거나, 거두었거나, 시간이 지났다) */
void uninvited(const string &uid) {
  if (const auto t = timers.find(uid); t != timers.end()) Ui::cancel(t->second), timers.erase(t);
  const vector<ElP> kids = $("#summons")->kids;
  for (const ElP &n : kids) if (n->attr("data-uid") == uid) n->remove();
}

// ------------------------------------------------ 단추
/** 서버에 적는 일: 안 되면 까닭을 알린다 */
static Later<void> save(Later<void> job, string done) {
  string bad;
  try { co_await job; } catch (const Fail &e) { bad = e.type == "denied" || e.type == "missing" ? "이미 거둔 요청입니다" : Cloud::errorText(e); }
  if (!bad.empty()) ctl->toast(bad, "warn"); else if (!done.empty()) ctl->toast(done, "good");
}
static Later<void> retry() { bool bad = false; try { co_await Friends::refresh(); } catch (const Fail &) { bad = true; } if (bad) Friends::start(); }
static void cut(const Face &who) {
  const ElP b = el("div", "", cat("<p><b>", esc(who.name), "</b> 님과 서로의 친구 목록에서 사라집니다.</p>")), r = el("div", "row");
  r->append(button("btn red", "친구 끊기", [id = who.uid] { Modal::close(), save(Friends::cut(id), ""); })), r->append(button("btn stone", "그대로 두기", [] { Modal::close(); }));
  b->append(r), Modal::open("친구를 끊을까요?", b, {.slim = true});
}
static void press(El *b) {
  const string fr = b->attr("data-fr"), uid = b->attr("data-uid");
  const auto who = uid.empty() ? std::nullopt : Friends::get(uid);
  if (!uid.empty() && !who && fr != "yes" && fr != "no") return;
  Sound::click();
  if (fr == "copy") {
    if (Cloud::myTag().empty()) return;
    if (Ui::clipboard(me())) ctl->toast("내 코드를 복사했습니다: " + me(), "good"); else ctl->toast(cat("복사하지 못했습니다. 내 코드는 ", me(), " 입니다"), "warn");
  } else if (fr.starts_with("tab-")) show(fr.substr(4)), Friends::look();
  else if (fr == "login") ctl->login();
  else if (fr == "add") open();
  else if (fr == "send") send();
  else if (fr == "retry") retry();
  else if (fr == "open") opened = opened == uid ? "" : uid, render();
  else if (fr == "invite") ctl->invite(uid);
  else if (fr == "accept") b->able(false), save(Friends::accept(uid), who->name + " 님과 친구가 되었습니다");
  else if (fr == "refuse" || fr == "cancel") b->able(false), save(Friends::cut(uid), "");
  else if (fr == "cut") cut(*who);
  else if (fr == "yes" || fr == "no") uninvited(uid), ctl->answer(uid, fr == "yes");
}
void init(Hooks h) {
  ctl = std::move(h), box = $("#lbFriends");
  if (!Cloud::on()) return $("#sdtabs")->remove(), box->remove();
  $("#logh")->remove(), show(Store::text("side") == "log" ? "log" : "friends");
  Ui::listen("click", [](Event &e) { if (El *b = e.target ? e.target->up("[data-fr]") : nullptr; b && !b->disabled) press(b); });
  render();
}
void asked(const vector<Face> &list) { Sound::ask(), ctl->toast(list.size() > 1 ? cat("친구 요청이 ", list.size(), "개 와 있습니다") : list[0].name + " 님이 친구 요청을 보냈습니다", "good"); }
void accepted(const Face &f) { ctl->toast(f.name + " 님과 친구가 되었습니다", "good"); }
} // namespace Social
