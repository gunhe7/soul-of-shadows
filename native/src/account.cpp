// SHADOW 아이디: 아이디와 비밀번호 하나로 SHADOW.net 과 두 게임이 같은 계정을 연다 (shadow-net/src/cloud.js 와 같은 계산)
//   게임 계정은 무작위 값(code) 하나로 열린다. 그 값을 비밀번호로 봉해 서버에 맡겨 두고, 로그인하면 꺼내 쓴다. 서버는 비밀번호도 그 값도 알 수 없다
//   로그인 계정  아이디에서 만든 이름, 비밀번호에서 만든 암호(auth).  logs/{나} = 비밀번호에서 만든 열쇠(key)로 봉한 code
//   되찾는 계정  code 에서 만든 이름과 암호.  logs/{나} = code 로 봉한 { id, auth }. 비밀번호를 다시 정할 때 SHADOW.net 이 읽는다
#include "server.hpp"

namespace Cloud {
constexpr int ROUNDS = 600000;
struct Key { string email, password; };
struct Seat { string uid, token, refresh; }; // 잠깐 연 계정
static string mail(const char *salt, const string &v) { return Web::sha256(cat(salt, ":", v)).substr(0, 24) + "@players.shadows.invalid"; }
static Key loginKey(const string &id, const string &auth) { return {mail("shadow-net-id", id), auth}; }
static Key backKey(const string &c) { return {mail("shadow-net-back-id", c), Web::sha256(cat("shadow-net-back-key:", c)).substr(0, 48)}; }
static string backBox(const string &c) { return Web::sha256(cat("shadow-net-back-box:", c)); }
static string label(const string &id) { return cat("shadow-net-vault:", id); }

static Later<Seat> open(string way, Key k) {
  const Json d = co_await call(cat(cfg->auth, "/accounts:", way, "?key=", cfg->key), obj({{"email", k.email}, {"password", k.password}, {"returnSecureToken", true}}));
  co_return Seat{d["localId"].str, d["idToken"].str, d["refreshToken"].str};
}
/** logs/{나} 의 글 하나. 없으면 null */
static Later<Json> note(Seat s) {
  Json d;
  try { d = co_await call(cat(cfg->db, "/projects/", cfg->project, "/databases/(default)/documents/logs/", s.uid), std::nullopt, s.token); } catch (const Fail &e) { if (e.type != "missing") throw; }
  co_return Json::parse(d["fields"]["log"]["stringValue"].str);
}
static Later<void> keepNote(Seat s, Json o) {
  const Json whole = put("logs/" + s.uid, obj({{"log", o.dump()}}));
  co_await call(cat(cfg->db, "/projects/", cfg->project, "/databases/(default)/documents:commit"), obj({{"writes", Json::array({obj({{"update", whole["update"]}})})}}), s.token);
}
static Later<Web::Keys> derive(string id, string word) { return Web::derive(std::move(word), Web::sha256(cat("shadow-net-salt:", id)), ROUNDS); }
static string sealed(const string &id, const string &key, const string &c) { return Web::seal(key, obj({{"code", c}}).dump(), label(id)); }
static string unsealed(const string &id, const string &key, const string &box) { return box.empty() ? "" : Json::parse(Web::unseal(key, box, label(id)))["code"].str; }

/** 이 기록으로 만든 아이디. 없으면 빈 글 */
static Later<string> idOf(string c) {
  Seat r;
  bool none = false;
  try { r = co_await open("signInWithPassword", backKey(c)); } catch (const Fail &e) { if (e.type != "bad") throw; none = true; }
  if (none) co_return "";
  const Json n = co_await note(r);
  co_return Json::parse(Web::unseal(backBox(c), n["box"].str, "shadow-net-back"))["id"].str;
}
/** 되찾는 계정에 아이디를 적고, 금고에 다 됐다고 적는다 */
static Later<void> finish(string id, string c, Web::Keys d, Seat l) {
  Seat r;
  bool none = false;
  try { r = co_await open("signInWithPassword", backKey(c)); } catch (const Fail &e) { if (e.type != "bad") throw; none = true; }
  if (none) r = co_await open("signUp", backKey(c));
  co_await keepNote(r, obj({{"v", 1}, {"box", Web::seal(backBox(c), obj({{"id", id}, {"auth", d.auth}, {"next", ""}}).dump(), "shadow-net-back")}}));
  co_await keepNote(l, obj({{"v", 1}, {"box", sealed(id, d.key, c)}, {"back", true}}));
}
static Later<void> finishLater(string id, string c, Web::Keys d, Seat l) { try { co_await finish(id, c, d, l); } catch (const Fail &) { /* 다음에 로그인할 때 마저 적는다 */ } }

/** 이 값으로 여는 게임 계정으로 들어온다. 없으면 만든다 */
static Later<void> take(string c, string id, Seat l) {
  const Json more = obj({{"code", c}, {"id", id}, {"login", l.refresh}});
  if (code() == c) mine.note("id", id), mine.note("login", l.refresh);
  else {
    co_await blank();
    if (in()) { // 아이디 없이 하던 기록은 이 컴퓨터에 따로 남겨 둔다
      if (mine.account()["id"].str.empty()) { Json left = Store::get("accounts-left"); if (left.kind != Json::Arr) left = Json::array(); left.arr.push_back(mine.account()), Store::set("accounts-left", left); }
      Store::set("log", Json::array());
    }
    bool none = false;
    try { co_await mine.enter("signInWithPassword", c, more); } catch (const Fail &e) { if (e.type != "bad") throw; none = true; }
    if (none) co_await mine.enter("signUp", c, more);
  }
  co_await ready();
}

// ------------------------------------------------ 쓰는 쪽
string id() { return mine.account()["id"].str; }
string cleanId(string_view s) { string o; for (const char c : s) if ((u8)c > 32) o += (char)tolower((u8)c); return o; }
bool goodId(string_view s) { return s.size() >= 4 && s.size() <= 16 && s[0] >= 'a' && s[0] <= 'z' && std::all_of(s.begin(), s.end(), [](char c) { return (c >= 'a' && c <= 'z') || isdigit((u8)c) || c == '_'; }); }

Later<void> signIn(string raw, string word) {
  const string who = cleanId(raw);
  if (!goodId(who)) throw Fail("login");
  const Web::Keys d = co_await derive(who, word);
  Seat l;
  try { l = co_await open("signInWithPassword", loginKey(who, d.auth)); } catch (const Fail &e) { if (e.type == "bad") throw Fail("login"); throw; }
  const Json n = co_await note(l);
  if (!n) throw Fail("half");
  string c = unsealed(who, d.key, n["box"].str);
  if (c.empty()) c = unsealed(who, d.key, n["old"].str);
  if (c.empty()) throw Fail("broken");
  co_await take(c, who, l);
  if (!n["back"] || n.has("old")) finishLater(who, c, d, l); // 지난번에 다 적지 못한 것을 마저 적는다
}
/** 새 아이디. 아이디 없이 하던 기록이 있으면 그 기록에 붙이고, 없으면 새 기록을 만든다 */
Later<void> signUp(string raw, string word) {
  const string who = cleanId(raw);
  if (!goodId(who)) throw Fail("id");
  const bool had = in() && id().empty();
  string c = had ? code() : random(16);
  if (had) if (const string was = co_await idOf(c); !was.empty() && was != who) throw Fail("linked", "", was);
  const Web::Keys d = co_await derive(who, word);
  const Key k = loginKey(who, d.auth);
  Seat l;
  bool there = false;
  try { l = co_await open("signUp", k); } catch (const Fail &e) { if (e.type != "bad") throw; there = true; }
  if (there) { // 내가 만들다 만 아이디면 이어서 마무리한다
    try { l = co_await open("signInWithPassword", k); } catch (const Fail &e) { if (e.type == "bad") throw Fail("taken"); throw; }
    if (const Json n = co_await note(l); n) { // 금고까지 만들고 끊겼다. 비밀번호가 맞으면 그 기록의 주인이다
      string kept = unsealed(who, d.key, n["box"].str);
      if (kept.empty()) kept = unsealed(who, d.key, n["old"].str);
      if (kept.empty() || (had && kept != c)) throw Fail("taken");
      c = kept;
    }
  }
  co_await keepNote(l, obj({{"v", 1}, {"box", sealed(who, d.key, c)}, {"back", false}}));
  co_await take(c, who, l);
  co_await finishLater(who, c, d, l);
}
/** 아이디 없이 하던 기록으로 SHADOW.net 에서 이미 아이디를 만들었으면 그 아이디를 따른다. 아이디가 없으면 false */
Later<bool> findId() {
  const string c = code();
  if (c.empty()) co_return false;
  const string was = co_await idOf(c);
  if (was.empty() || code() != c) co_return false;
  mine.note("id", was);
  co_return true;
}
/** 다른 곳에서 비밀번호가 바뀌었는지 본다. 바뀌었으면 로그인을 푼다 */
Later<void> alive() {
  const string r = mine.account()["login"].str;
  if (r.empty()) co_return;
  string next;
  bool over = false;
  try { const Json d = co_await call(cat(cfg->token, "/token?key=", cfg->key), obj({{"grant_type", "refresh_token"}, {"refresh_token", r}})); next = d["refresh_token"].str; } catch (const Fail &e) {
    if (e.type != "bad") throw;
    for (const char *w : {"TOKEN_EXPIRED", "INVALID_REFRESH_TOKEN", "USER_NOT_FOUND", "USER_DISABLED"}) over |= strstr(e.what(), w) != nullptr;
  }
  if (mine.account()["login"].str != r) co_return; // 그사이 다시 로그인했다
  if (over) { told().gone(); throw Fail("nobody"); }
  if (!next.empty() && next != r) mine.note("login", next);
}
} // namespace Cloud
