// 계정, 고유 코드, 친구 목록 (js/cloud.js). 웹 게임, SHADOWS 와 같은 서버와 같은 계정 방식을 쓴다
//   계정: 가입 화면이 없다. 무작위 코드 하나를 만들고, 그 코드에서 계산한 값으로 계정을 연다. 서버에는 이메일 같은 개인정보를 보내지 않는다
//   고유 코드: 계정마다 하나뿐인 숫자. 친구에게 알려 주는 코드다
#include "server.hpp"

namespace Cloud {
// 여기의 key 는 비밀번호가 아니라 '어느 프로젝트인지' 알리는 공개 값이다. 지키는 일은 서버의 규칙이 한다
std::optional<Setting> cfg = Setting{"shadows-hex-sxt6o", "AIzaSyDetDWBgHMrKjWzdewnSeI8eQ61yi0I64E", "https://identitytoolkit.googleapis.com/v1", "https://securetoken.googleapis.com/v1", "https://firestore.googleapis.com/v1"};
bool on() { return cfg.has_value(); }

constexpr size_t CODE_LEN = 16, NAME_MAX = 10;
static Json server; // 서버에 있는 내 문서
static Hooks hooks;

string random(int n) {
  static const char *ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  vector<u8> b((size_t)n);
  Web::luck(b.data(), b.size());
  string o;
  for (const u8 q : b) o += ABC[q % 32];
  return o;
}
Json obj(std::initializer_list<std::pair<const char *, Json>> l) { Json j = Json::object(); for (const auto &[k, v] : l) j.set(k, v); return j; }

// ------------------------------------------------ 통신
static Later<Json> call(string url, std::optional<Json> body, string bearer = "") {
  vector<std::pair<string, string>> head;
  if (!bearer.empty()) head.push_back({"Authorization", "Bearer " + bearer});
  const Web::Reply r = co_await Web::fetch(url, body ? std::optional(body->dump()) : std::nullopt, head);
  const Json data = Json::parse(r.body);
  const int s = r.status;
  if (s >= 200 && s < 300) co_return data;
  const string &text = data["error"]["message"].str;
  throw Fail(s == 403 ? "denied" : s == 404 ? "missing" : s == 409 || s == 412 ? "conflict" : s == 429 || s >= 500 ? "offline" : "bad", text.empty() ? num(s) : text);
}

// ------------------------------------------------ 문서 읽고 쓰기
// 시각은 서버가 준 글자 그대로 { ts } 로 들고 있다가 그대로 돌려준다 (아주 작은 단위까지 같아야 한다)
static Json enc(const Json &v) {
  switch (v.kind) {
    case Json::Arr: { Json a = Json::array(); for (const Json &q : v.arr) a.arr.push_back(enc(q)); return obj({{"arrayValue", obj({{"values", a}})}}); }
    case Json::Null: return obj({{"nullValue", Json()}});
    case Json::Bool: return obj({{"booleanValue", v}});
    case Json::Num: return obj({{"integerValue", num(v.num)}});
    case Json::Str: return obj({{"stringValue", v}});
    default: return obj({{"timestampValue", v["ts"]}});
  }
}
static Json dec(const Json &v) {
  if (v.has("arrayValue")) { Json a = Json::array(); for (const Json &q : v["arrayValue"]["values"].arr) a.arr.push_back(dec(q)); return a; }
  if (const Json *n = v.find("integerValue")) return n->kind == Json::Num ? *n : Json(strtod(n->str.c_str(), nullptr));
  if (const Json *t = v.find("timestampValue")) return obj({{"ts", *t}});
  if (const Json *s = v.find("stringValue")) return *s;
  if (const Json *b = v.find("booleanValue")) return *b;
  return {};
}
static string root() { return cat("projects/", cfg->project, "/databases/(default)/documents"); }
static Json plain(const Json &d) { Json o = Json::object(); for (const auto &[k, v] : d["fields"].obj) o.set(k, dec(v)); return o; }
Json put(const string &path, const Json &data, const How &how) {
  Json fields = Json::object(), keys = Json::array(), w = Json::object(), times = Json::array();
  for (const auto &[k, v] : data.obj) fields.set(k, enc(v)), keys.arr.push_back(k);
  w.set("update", obj({{"name", cat(root(), "/", path)}, {"fields", fields}}));
  if (!how.isNew) w.set("updateMask", obj({{"fieldPaths", keys}}));
  for (const string &k : how.now) times.arr.push_back(obj({{"fieldPath", k}, {"setToServerValue", "REQUEST_TIME"}}));
  if (!how.now.empty()) w.set("updateTransforms", times);
  w.set("currentDocument", obj({{"exists", !how.isNew}}));
  return w;
}

// ------------------------------------------------ 계정의 문. 코드 -> 이름과 암호는 되돌릴 수 없는 값이라 서버는 코드를 알 수 없다
const Json &Door::account() {
  if (!looked) looked = true, me = Store::get(key);
  if (me.kind != Json::Obj || me["uid"].str.empty()) me = Json();
  return me;
}
void Door::note(const char *k, Json v) { me.set(k, std::move(v)), Store::set(key, me); }
void Door::forget() { me = Json(), looked = true, access.clear(), until = 0, Store::set(key, Json()); }
void Door::sign(const Json &d, const Json &more) {
  const auto pick = [&](const char *a, const char *b) -> const Json & { return d.has(a) ? d[a] : d[b]; };
  const Json uid = pick("localId", "user_id"), life = pick("expiresIn", "expires_in");
  Json n = account().kind == Json::Obj && account()["uid"].str == uid.str ? me : Json::object();
  for (const auto &[k, v] : more.obj) n.set(k, v);
  n.set("uid", uid), n.set("refresh", pick("refreshToken", "refresh_token"));
  access = pick("idToken", "id_token").str, until = epoch() + ((life.kind == Json::Num ? life.num : strtod(life.str.c_str(), nullptr)) - 120) * 1000;
  me = n, Store::set(key, me);
}
Later<void> Door::enter(string way, string code, Json more) {
  const Json d = co_await call(cat(cfg->auth, "/accounts:", way, "?key=", cfg->key), obj({{"email", Web::sha256(cat(salt, "-id:", code)).substr(0, 24) + "@players.shadows.invalid"}, {"password", Web::sha256(cat(salt, "-key:", code)).substr(0, 48)}, {"returnSecureToken", true}}));
  sign(d, more);
}
Later<string> Door::token() {
  if (account().kind != Json::Obj) throw Fail("nobody");
  if (!access.empty() && epoch() < until) co_return access;
  bool old = false;
  try {
    const Json d = co_await call(cat(cfg->token, "/token?key=", cfg->key), obj({{"grant_type", "refresh_token"}, {"refresh_token", me["refresh"]}}));
    sign(d, {});
  } catch (const Fail &e) { if (e.type != "bad") throw; old = true; }
  if (old) co_await enter("signInWithPassword", codeOf(), {}); // 오래된 로그인은 코드로 다시 연다
  co_return access;
}
Later<Json> Door::read(string path) { const string t = co_await token(); const Json d = co_await call(cat(cfg->db, "/", root(), "/", path), std::nullopt, t); co_return plain(d); }
Later<void> Door::commit(vector<Json> writes) { const string t = co_await token(); co_await call(cat(cfg->db, "/", root(), ":commit"), obj({{"writes", Json::array(writes)}}), t); }
Later<Json> Door::query(Json q) { const string t = co_await token(); const Json d = co_await call(cat(cfg->db, "/", root(), ":runQuery"), obj({{"structuredQuery", q}}), t); co_return d; }

static Door mine{"account", "shadows", [] { return mine.account()["code"].str; }};
string uid() { return mine.account()["uid"].str; }
string code() { return mine.account()["code"].str; }
static string self() { return "players/" + uid(); }

// ------------------------------------------------ 내 계정
/** 한글, 영문, 숫자, 빈칸, 밑줄만 열 글자까지 */
string cleanName(string_view s) {
  vector<string> o;
  const auto blank = [&] { return o.empty() || o.back() == " "; };
  for (size_t i = 0; i < s.size();) {
    const u8 c = (u8)s[i];
    const size_t n = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4;
    if (n == 3 && i + 2 < s.size()) {
      const u32 u = (u32)(c & 15) << 12 | (u32)(s[i + 1] & 63) << 6 | (u32)(s[i + 2] & 63);
      if ((u >= 0xAC00 && u <= 0xD7A3) || (u >= 0x3131 && u <= 0x318E)) o.emplace_back(s.substr(i, 3));
    } else if (c == ' ') { if (!blank()) o.emplace_back(" "); }
    else if (n == 1 && (isalnum(c) || c == '_')) o.emplace_back(1, (char)c);
    i += n;
  }
  if (o.size() > NAME_MAX) o.resize(NAME_MAX);
  while (!o.empty() && o.back() == " ") o.pop_back();
  return join(o, [](const string &q) { return q; });
}
/** '이름#12345', '#12345', '12345' 에서 숫자만 */
string cleanTag(string_view s) {
  const auto white = [](char c) { return c == ' ' || (c >= 9 && c <= 13); };
  while (!s.empty() && white(s.back())) s.remove_suffix(1);
  size_t a = s.size();
  while (a && isdigit((u8)s[a - 1])) a--;
  const string_view n = s.substr(a);
  if (n.size() < 5 || n.size() > 7 || n[0] == '0') return "";
  while (a && white(s[a - 1])) a--;
  return a == 0 || s[a - 1] == '#' ? string(n) : "";
}
/** 처음 만드는 계정. SHADOWS 의 새 계정과 똑같은 모양이라야 서버가 받아 준다 */
Json fresh(const string &name) { return obj({{"name", name}, {"points", Json()}, {"hidden", 1250}, {"placed", 0}, {"wins", 0}, {"losses", 0}, {"streak", 0}, {"guard", false}, {"peak", Json()}, {"voids", 0}, {"open", Json()}, {"last", Json()}}); }

void init(Hooks h) { hooks = std::move(h); }
Later<void> rename(string name) { // named: 서버와 마지막으로 맞춘 이름. 지금 이름과 다르면 인터넷 없이 바꾼 것이다
  if (!cfg || !server || name == server["name"].str) co_return;
  vector<Json> w{put(self(), obj({{"name", name}}))};
  co_await mine.commit(w);
  server.set("name", name), Store::set("named", name);
}
/** 아직 고유 코드가 없으면 하나 차지한다. 다섯 자리에서 고르고, 자꾸 겹치면 자리를 늘린다 */
static Later<void> claimTag() {
  for (int i = 0; i < 8 && !server["tag"]; i++) {
    const u32 lo = i < 5 ? 10000 : 1000000;
    u32 r = 0;
    Web::luck(&r, 4);
    const string tag = num(lo + r % (lo * 9));
    bool open = false, late = false;
    try { co_await mine.read("tags/" + tag); } catch (const Fail &e) { if (e.type != "missing") throw; open = true; }
    if (!open) continue; // 이미 누가 쓰고 있다
    vector<Json> w{put("tags/" + tag, obj({{"uid", uid()}}), {.isNew = true}), put(self(), obj({{"tag", tag}}))};
    try { co_await mine.commit(w); server.set("tag", tag); } catch (const Fail &e) { if (e.type != "conflict" && e.type != "denied") throw; late = true; }
    if (late) { const Json d = co_await mine.read(self()); server.set("tag", d["tag"]); } // 그사이 누가 차지했거나, 다른 곳에서 이미 정했다
  }
  if (!server["tag"]) throw Fail("denied");
}
static void keepTag() { if (server["tag"] && server["tag"].str != mine.account()["tag"].str) mine.note("tag", server["tag"]); }
/** 계정을 (없으면 만들어) 연다. 이미 있는 계정이면 서버의 이름을 따른다 */
static Later<void> ensure() {
  if (server) co_return;
  bool isNew = mine.account().kind != Json::Obj;
  const string now = hooks.name(), was = Store::text("named");
  if (isNew) { const string c = random((int)CODE_LEN); co_await mine.enter("signUp", c, obj({{"code", c}})); }
  Json doc;
  if (!isNew) try { doc = co_await mine.read(self()); } catch (const Fail &e) { if (e.type != "missing") throw; isNew = true; }
  if (isNew) {
    doc = fresh(now);
    vector<Json> w{put(self(), doc, {{"made"}, true})};
    co_await mine.commit(w);
  }
  server = doc;
  if (!was.empty() && now != was && now != doc["name"].str) try { co_await rename(now); } catch (const Fail &) { /* 다음에 다시 올린다 */ }
  Store::set("named", server["name"].str), hooks.adopt(server["name"].str);
  if (!server["tag"]) try { co_await claimTag(); } catch (const Fail &) { /* 코드가 없어도 게임은 할 수 있다. 다음에 다시 받는다 */ }
  keepTag();
}
static std::optional<Later<void>> opening;
static Later<void> openUp() {
  std::exception_ptr bad;
  try { co_await ensure(); } catch (...) { bad = std::current_exception(); }
  opening.reset();
  if (bad) std::rethrow_exception(bad);
}
Later<void> ready() {
  if (opening) return *opening;
  const Later<void> l = openUp();
  if (!l.done()) opening = l;
  return l;
}

// ------------------------------------------------ 고유 코드와 친구
string myTag() { return cfg ? mine.account()["tag"].str : ""; }
Later<string> ensureTag() {
  co_await ready();
  if (!server["tag"]) co_await claimTag();
  keepTag();
  co_return myTag();
}
Later<Person> playerCard(string who) {
  const Json d = co_await mine.read("players/" + who);
  const string n = cleanName(d["name"].str);
  co_return Person{who, n.empty() ? "이름 없음" : n, cleanTag(d["tag"].str)};
}
Later<Person> findByTag(string tag) {
  co_await ready();
  Person p;
  try { const Json t = co_await mine.read("tags/" + tag); p = co_await playerCard(t["uid"].str); } catch (const Fail &e) { if (e.type == "missing") throw Fail("tag"); throw; }
  co_return p;
}
/** 나와 이어진 사람 모두 */
Later<vector<Bond>> links() {
  co_await ready();
  const string me = uid();
  const Json rows = co_await mine.query(obj({{"from", Json::array({obj({{"collectionId", "links"}})})}, {"where", obj({{"fieldFilter", obj({{"field", obj({{"fieldPath", "who"}})}, {"op", "ARRAY_CONTAINS"}, {"value", enc(me)}})}})}, {"limit", 200}}));
  vector<Bond> out;
  for (const Json &r : rows.arr) {
    if (!r.has("document")) continue;
    const Json d = plain(r["document"]);
    const string &name = r["document"]["name"].str;
    Bond b;
    b.id = name.substr(name.rfind('/') + 1), b.mine = d["from"].str == me, b.ok = (bool)d["ok"], b.key = d["key"].str;
    for (const Json &u : d["who"].arr) if (u.str != me) { b.uid = u.str; break; }
    if (!b.uid.empty()) out.push_back(b);
  }
  co_return out;
}
Later<void> askLink(string who) {
  co_await ready();
  const string me = uid(), a = std::min(me, who), b = std::max(me, who);
  vector<Json> w{put(cat("links/", a, "_", b), obj({{"who", Json::array({a, b})}, {"from", me}, {"ok", false}, {"key", random(32)}}), {{"at"}, true})};
  co_await mine.commit(w);
}
Later<void> acceptLink(string id) { vector<Json> w{put("links/" + id, obj({{"ok", true}}))}; return mine.commit(w); }
/** 거절, 요청 취소, 친구 끊기 */
Later<void> cutLink(string id) { vector<Json> w{obj({{"delete", cat(root(), "/links/", id)}})}; return mine.commit(w); }
/** 두 사람만 아는 값으로 내가 진짜임을 보인다 (값 자체는 보내지 않는다) */
string proof(const string &key, const string &nonce, const string &who) { return Web::sha256(cat("shadows-link:", key, ":", nonce, ":", who)); }

// ------------------------------------------------ 복구 코드
/** 네 글자씩 끊어 읽기 쉽게 */
string showCode() { const string c = code(); string o; for (size_t i = 0; i < c.size(); i++) { if (i && i % 4 == 0) o += '-'; o += c[i]; } return o; }
/** 다른 컴퓨터의 복구 코드로 바꾼다. 이 컴퓨터의 계정은 그 계정으로 바뀐다 */
Later<void> restore(string raw) {
  string c;
  for (const char q : raw) if (isalnum((u8)q)) c += (char)toupper((u8)q);
  if (c.size() != CODE_LEN) throw Fail("code");
  if (code() == c) co_return;
  try { co_await mine.enter("signInWithPassword", c, obj({{"code", c}})); } catch (const Fail &e) { if (e.type == "bad") throw Fail("code"); throw; }
  server = Json(), Store::set("named", "");
  co_await ready();
}

/** 오류를 사람이 읽을 문장으로 */
string errorText(const Fail &e) {
  return e.type == "offline" ? "친구 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요." : e.type == "tag" ? "그 코드를 쓰는 사람이 없습니다. 숫자를 다시 확인하세요." : e.type == "code" ? "맞는 기록이 없습니다. 코드를 다시 확인하세요." : "친구 서버가 요청을 받아들이지 않았습니다. 잠시 뒤 다시 시도하세요.";
}
} // namespace Cloud
