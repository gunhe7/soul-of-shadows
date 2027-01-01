// 경쟁전의 서버 기록 (js/ladder.js). 웹 게임과 같은 서버, 같은 검사 규칙을 쓴다
//   - 점수는 이 게임만의 계정에 적는다. 내 계정을 여는 값에서 계산한 두 번째 계정이라, 같은 SHADOW 아이디로 로그인하면 다른 컴퓨터에서도 같은 티어가 나온다
//   - 경기를 시작할 때 방장이 서버에 경기를 열고(open) 상대가 들어온다(confirm). 끝나면 각자 승패를 적고, 서로 맞을 때만 점수가 움직인다
//   - 이긴 쪽은 상대가 패배를 적기를 기다린다. 상대가 나가 버렸으면 30초 뒤 승리로 친다. 둘 다 이겼다고 하면 무효다
//   - 끝내지 않은 경기가 서버에 남아 있으면 다음에 켤 때 패배로 적는다
#include <map>
#include "server.hpp"

namespace Ladder {
using Cloud::obj, Cloud::put;
constexpr const char *BOT = "ai", *RESULT = "rank-result", *NONE = "rank-none"; // 결과는 났는데 서버에 아직 다 적지 못한 판 { id, win, left }, 경쟁전 계정이 없다고 확인한 내 계정
static Cloud::Door door{"rank-account", "soul-of-shadows", Cloud::code};
static Json server; // 서버에 있는 내 경쟁전 문서
static std::optional<Later<string>> job; // 정산하는 중
static Hooks hooks;

bool on() { return Cloud::on(); }
void init(Hooks h) { hooks = std::move(h); }
string uid() { return door.account()["uid"].str; }
bool settling() { return job && !job->done(); }
static string self() { return "players/" + uid(); }
static Rank::State state() { // 서버의 점수. 서버의 규칙이 같은 계산으로 검사하므로 고치지 않고 그대로 읽는다
  Rank::State s;
  const auto may = [](const Json &j) -> Rank::Points { return j.kind == Json::Num ? Rank::Points(j.i()) : std::nullopt; };
  s.points = may(server["points"]), s.peak = may(server["peak"]), s.hidden = server["hidden"].i(Rank::START), s.placed = server["placed"].i(), s.wins = server["wins"].i(), s.losses = server["losses"].i(), s.streak = server["streak"].i(), s.guard = (bool)server["guard"];
  return s;
}
/** 서버의 점수를 화면이 쓰는 기록에 옮긴다 */
static void adopt(const Json &doc) { server = doc, Rank::save(state()); }

// ------------------------------------------------ 최근 전적: 다른 컴퓨터에서도 보이게 함께 적어 둔다
static string kept;
static Later<void> fetchLog() {
  Json far;
  try { const Json d = co_await door.read("logs/" + uid()); far = Json::parse(d["log"].str); } catch (const Fail &e) { if (e.type != "missing") throw; }
  std::map<double, Json, std::greater<>> all;
  for (const Json &g : far.arr) {
    const string &m = g["m"].str;
    if ((m != "ai" && m != "match" && m != "ranked" && m != "online") || g["at"].kind != Json::Num) continue;
    const string f = Cloud::cleanName(g["f"].str);
    Json r = obj({{"w", g["w"] ? 1 : 0}, {"f", f.empty() ? "상대" : f}, {"m", m}, {"at", g["at"]}});
    if (g["d"].kind == Json::Num) r.set("d", g["d"]);
    all[g["at"].num] = r;
  }
  for (const Json &g : Store::get("log").arr) all[g["at"].num] = g;
  Json out = Json::array();
  for (const auto &[at, g] : all) if (out.arr.size() < 20) out.arr.push_back(g);
  Store::set("log", out);
}
Later<void> saveLog() {
  if (!on() || !server) co_return;
  const Json &l = Store::get("log");
  const string log = l.kind == Json::Arr ? l.dump() : "[]";
  size_t wide = 0; // 자바스크립트가 세는 글자 수
  for (const char c : log) wide += ((u8)c & 0xC0) != 0x80;
  if (log == kept || wide > 5500) co_return;
  const Json whole = put("logs/" + uid(), obj({{"log", log}}));
  vector<Json> w{obj({{"update", whole["update"]}})}; // 처음이면 만들고, 있으면 덮어쓴다
  co_await door.commit(w);
  kept = log;
}

// ------------------------------------------------ 계정
/** 경쟁전 계정을 연다. make = 없으면 만든다 */
static Later<void> ensure(bool make) {
  co_await Cloud::ready();
  const string own = Cloud::uid();
  if (door.account() && door.account()["of"].str != own) { // 다른 아이디로 들어왔다
    door.forget(), server = Json(), kept.clear(), Rank::save({}), Store::set(RESULT, Json());
    Json log = Json::array();
    for (const Json &g : Store::get("log").arr) if (g["m"].str != "ranked") log.arr.push_back(g);
    Store::set("log", log);
  }
  if (server) co_return;
  if (!door.account()) {
    const Json more = obj({{"of", own}});
    bool there = false;
    try { co_await door.enter(make ? "signUp" : "signInWithPassword", Cloud::code(), more); } catch (const Fail &e) { if (!make || !strstr(e.what(), "EMAIL_EXISTS")) throw; there = true; }
    if (there) co_await door.enter("signInWithPassword", Cloud::code(), more);
    if (Cloud::uid() != own) { door.forget(); throw Fail("nobody"); } // 그사이 로그아웃했다
  }
  Json doc;
  bool none = false;
  try { doc = co_await door.read(self()); } catch (const Fail &e) { if (e.type != "missing") throw; none = true; }
  if (none) {
    doc = Cloud::fresh(hooks.name());
    vector<Json> w{put(self(), doc, {{"made"}, true})};
    co_await door.commit(w);
  }
  if (Cloud::uid() != own) throw Fail("nobody");
  adopt(doc);
  try { co_await fetchLog(); } catch (const Fail &) { /* 다음에 다시 본다 */ }
}
/** 로그아웃: 이 컴퓨터에 적어 둔 경쟁전 계정과 점수를 지운다 */
void leave() { door.forget(), server = Json(), kept.clear(), Rank::save({}), Store::set(NONE, Json()); }
static std::optional<Later<void>> opening;
static Later<void> openUp(bool make) {
  std::exception_ptr bad;
  try { co_await ensure(make); } catch (...) { bad = std::current_exception(); }
  opening.reset();
  if (bad) std::rethrow_exception(bad);
}
static Later<void> ready(bool make) {
  if (opening) return *opening;
  const Later<void> l = openUp(make);
  if (!l.done()) opening = l;
  return l;
}

// ------------------------------------------------ 결과
struct Side { string mine, theirs, claim, time; double rival = 0; };
static Side side(const Json &m) { return m["a"].str == uid() ? Side{m["ca"].str, m["cb"].str, "ca", "ta", m["rb"].n()} : Side{m["cb"].str, m["ca"].str, "cb", "tb", m["ra"].n()}; }
/** 서버의 점수에 결과를 반영한 새 점수. 서버의 규칙이 같은 계산으로 검사한다 */
static std::pair<Rank::State, Rank::Change> next(bool win, double rival, bool left, bool bot) { return Rank::apply(state(), {win, left, bot, rival}); }
/** 점수를 옮긴다. first = 함께 적을 것 */
static Later<void> move(bool win, Json m, bool left, std::optional<Json> first) {
  const Side s = side(m);
  // 패배를 스스로 인정하면 쌓인 무효가 하나 줄어든다 (규칙의 voidsAfter)
  const int voids = !win && (first || s.mine == "loss") ? std::max(0, server["voids"].i() - 1) : server["voids"].i();
  Json done = next(win, s.rival, left, m["b"].str == BOT).first.json();
  done.set("voids", voids), done.set("open", Json()), done.set("last", m["at"]);
  vector<Json> w;
  if (first) w.push_back(*first);
  w.push_back(put(self(), done));
  co_await door.commit(w);
  for (const auto &[k, v] : done.obj) server.set(k, v);
}
/** 결과를 적고 점수를 옮긴다. 돌려주는 값: 'done' | 'void'(서로 이겼다고 해서 무효) */
static Later<string> settle(string id, bool win, bool left) {
  Json m = co_await door.read("matches/" + id);
  const Side s = side(m);
  const Json claim = put("matches/" + id, obj({{s.claim.c_str(), win ? "win" : "loss"}}), {{s.time}});
  if (s.mine.empty() && !win) co_await move(false, m, left, claim);
  else if (s.mine == "loss") co_await move(false, m, left, {});
  else if (m["b"].str == BOT) co_await move(true, m, left, s.mine.empty() ? std::optional(claim) : std::nullopt); // 기다릴 상대가 없다
  else {
    if (s.mine.empty()) { vector<Json> w{claim}; co_await door.commit(w); }
    // 상대가 패배를 적기를 기다린다. 나가 버렸다면 30초 뒤 승리로 친다
    const double t0 = epoch();
    for (int i = 0;; i++) {
      m = co_await door.read("matches/" + id);
      const string theirs = side(m).theirs;
      if (theirs == "win") {
        if (server["voids"].i() >= 5) { co_await move(false, m, left, {}); co_return "done"; }
        const Json none = obj({{"open", Json()}, {"last", m["at"]}, {"voids", server["voids"].i() + 1}});
        vector<Json> w{put(self(), none)};
        co_await door.commit(w);
        for (const auto &[k, v] : none.obj) server.set(k, v);
        co_return "void";
      }
      if (theirs == "loss" || epoch() - t0 > Cloud::cfg->silence) { co_await move(true, m, left, {}); break; }
      co_await wait(Cloud::cfg->pace >= 0 ? Cloud::cfg->pace : i < 5 ? 1200 : 4000);
    }
  }
  co_return "done";
}
/** 정산이 끝나면 화면의 점수를 서버와 맞춘다 */
static Later<string> work(string id, bool win, bool left) {
  for (int i = 0;; i++) {
    bool later = false;
    try {
      const string how = co_await settle(id, win, left);
      Store::set(RESULT, Json()), adopt(server);
      co_return how;
    } catch (const Fail &e) { if (e.type != "offline" || i >= 5) throw; later = true; }
    if (later) co_await wait(2000 * (1 << i)); // 잠깐 끊긴 것이면 이어서 적는다
  }
}
static Later<string> run(string id, bool win, bool left) { Store::set(RESULT, obj({{"id", id}, {"win", win}, {"left", left}})); job = work(id, win, left); return *job; }
static Later<void> hushed(Later<string> l) { try { co_await l; } catch (const Fail &) { /* 다음에 다시 적는다 */ } }
/** 끝난 판의 결과를 서버에 적는다. 화면은 기다리지 않아도 된다 */
Later<string> finish(bool win, bool left) {
  if (server["open"]) return run(server["open"].str, win, left);
  Later<string> l;
  l.ok("none");
  return l;
}

/** 서버에 열려 있는 경기를 정리한다: 안 열린 경기는 취소, 이겼다고 적어 둔 경기는 마저 정산, 나머지는 도중에 나간 것이라 패배 */
static Later<std::optional<Gone>> tidy() {
  if (!server["open"] || settling()) co_return std::nullopt;
  const string id = server["open"].str;
  const Json m = co_await door.read("matches/" + id);
  if (!m["ok"]) { co_await drop(); co_return std::nullopt; }
  const Side s = side(m);
  const Json was = Store::get(RESULT);
  if (was["id"].str == id) { hushed(run(id, (bool)was["win"], (bool)was["left"])); co_return std::nullopt; } // 결과는 났는데 서버에 다 적지 못했다
  if (s.mine == "win") { hushed(run(id, true, false)); co_return std::nullopt; }
  Gone x{next(false, s.rival, true, false).second, m["b"].str == BOT ? "AI 그림자" : "상대"};
  co_await run(id, false, true);
  if (!s.mine.empty()) co_return std::nullopt; // 패배는 이미 적었고 점수만 남아 있었다
  hooks.gone(x);
  co_return x;
}
static std::optional<Later<std::optional<Gone>>> resuming;
static Later<std::optional<Gone>> resumeUp() {
  std::exception_ptr bad;
  std::optional<Gone> x;
  try { x = co_await tidy(); } catch (...) { bad = std::current_exception(); }
  resuming.reset();
  if (bad) std::rethrow_exception(bad);
  co_return x;
}
static Later<std::optional<Gone>> resume() {
  if (resuming) return *resuming;
  const auto l = resumeUp();
  if (!l.done()) resuming = l;
  return l;
}

// ------------------------------------------------ 경기
/** 상대를 찾기 전에: 계정과 기록을 준비하고 지난 결과 정산을 마친다 */
Later<void> prepare() {
  co_await ready(true);
  if (settling()) { const auto j = *job; co_await hushed(j); }
  const Json doc = co_await door.read(self()); // 다른 컴퓨터에서 바뀌었을 수 있다
  adopt(doc);
  if (server["open"]) co_await resume();
  if (settling()) { const auto j = *job; co_await j; }
  if (server["open"]) throw Fail("busy");
  if (const string name = hooks.name(); name != server["name"].str) {
    vector<Json> w{put(self(), obj({{"name", name}}))};
    co_await door.commit(w);
    server.set("name", name);
  }
}
static Known known(const string &uid, const Json &d) {
  const string n = Cloud::cleanName(d["name"].str);
  return {uid, n.empty() ? "상대" : n, d["points"].kind == Json::Num ? Rank::Points(d["points"].i()) : std::nullopt, d["hidden"].i(Rank::START)};
}
static Json fight(const string &b, const Json &rb, bool ok) { return obj({{"a", uid()}, {"b", b}, {"ra", server["hidden"]}, {"rb", rb}, {"ok", ok}, {"ca", ""}, {"cb", ""}, {"ta", Json()}, {"tb", Json()}}); }
static Later<string> begin(Json match) {
  const string id = Cloud::random(20);
  vector<Json> w{put("matches/" + id, match, {{"at"}, true}), put(self(), obj({{"open", id}}))};
  co_await door.commit(w);
  server.set("open", id);
  co_return id;
}
/** 방장: 경기를 연다. 상대의 이름과 점수는 상대가 보낸 말이 아니라 서버에서 읽는다 */
Later<std::pair<string, Known>> open(string who) {
  const Json foe = co_await door.read("players/" + who);
  const string id = co_await begin(fight(who, foe["hidden"], false));
  co_return std::pair{id, known(who, foe)};
}
/** AI 와 겨루는 경기를 연다. 열자마자 시작한 것이라 도중에 나가면 패배다 */
Later<void> openBot() { co_await begin(fight(BOT, server["hidden"], true)); }
/** 참가자: 방장이 연 경기에 들어간다 */
Later<Known> confirm(string id, string host) {
  if (id.size() != 20 || !std::all_of(id.begin(), id.end(), [](char c) { return isdigit((u8)c) || (c >= 'A' && c <= 'Z'); }) || host.empty()) throw Fail("bad");
  const auto a = door.read("matches/" + id), b = door.read("players/" + host);
  const Json m = co_await a, foe = co_await b;
  if (m["a"].str != host || m["b"].str != uid()) throw Fail("bad");
  vector<Json> w{put("matches/" + id, obj({{"ok", true}})), put(self(), obj({{"open", id}}))};
  co_await door.commit(w);
  server.set("open", id);
  Known k = known(host, foe);
  k.rating = m["ra"].i(k.rating);
  co_return k;
}
/** 방장: 상대가 끝내 들어오지 않았다 */
Later<void> drop() {
  if (!server["open"]) co_return;
  vector<Json> w{put(self(), obj({{"open", Json()}}))};
  co_await door.commit(w);
  server.set("open", Json());
}

/** 게임을 켰을 때: 전에 경쟁전을 한 적이 있으면 기록을 가져온다. 지난번에 끝내지 않은 경기가 있으면 패배로 적고 바뀐 내용을 돌려준다 */
Later<std::optional<Gone>> start() {
  if (!on() || !Cloud::in()) co_return std::nullopt;
  co_await Cloud::ready();
  const string own = Cloud::uid();
  if (!door.account() && Store::text(NONE) == own) co_return std::nullopt; // 다른 사람의 경쟁전 계정이 남아 있으면 아래에서 지운다
  try { co_await ready(false); } catch (const Fail &e) {
    if (e.type == "bad" && !door.account()) Store::set(NONE, own); // 아직 경쟁전을 한 적이 없는 계정
    throw;
  }
  co_return co_await resume();
}

/** 오류를 사람이 읽을 문장으로 */
string errorText(const Fail &e) { return e.type == "nobody" ? "SHADOW 아이디로 로그인해 주세요." : e.type == "offline" ? "기록 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요." : e.type == "busy" ? "지난 경쟁전 결과를 정리하는 중입니다. 잠시 뒤 다시 시도하세요." : "기록 서버가 요청을 받아들이지 않았습니다. 잠시 뒤 다시 시도하세요."; }
} // namespace Ladder
