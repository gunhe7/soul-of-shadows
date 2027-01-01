// 친구 (js/friends.js): 누가 누구의 친구인지는 서버(cloud.cpp)에 적고, 접속 여부, 지금 하는 일, 대전 신청은 친구끼리 직접 이은 연결로 주고받는다
//   - 게임을 켜면 친구 모두에게 한 번씩 연결해 본다. 닿으면 접속 중이다. 나중에 켠 친구는 그쪽에서 나를 찾아온다
//   - 이어지면 서로 번호표(n)를 주고, 두 사람만 아는 값으로 계산한 답을 받아 진짜 친구인지 확인한다
//   - 모르는 사람의 연결은 '서버를 다시 보라'는 노크로만 여긴다 (새 요청이나 수락을 바로 알 수 있게)
#include <deque>
#include <map>
#include "peer.hpp"
#include "server.hpp"
#include "window.hpp"

namespace Friends {
using Cloud::obj, Net::ConnP, Net::PeerP;
constexpr size_t MAX = 50;
constexpr double CARD_MS = 30 * 60000, PING_MS = 5000, DEAD_MS = 17000, KNOCK_GAP = 8000, REDIAL_MS = 120000, RELOAD_MS = 10 * 60000;
static string idOf(const string &uid) { return Net::PREFIX + "u-" + uid; }
static int face(const Json &k) { return k.kind == Json::Num && k.num == floor(k.num) && k.num >= 0 && k.num < TEAM ? k.i() : -1; }
static Rank::Points score(const Json &n) { return n.kind == Json::Num ? Rank::Points((int)clampd(jround(n.num), 0, Rank::MAX_POINTS)) : std::nullopt; }
static Json may(Rank::Points p) { return p ? Json(*p) : Json(); }

struct Card { string name = "불러오는 중", tag; int k = -1; Rank::Points points; double at = 0; };
struct Line { ConnP c; string uid; bool ok = false; string key, nonce; double heard = 0; string state = "home", expect; std::deque<Json> turn; bool busy = false; };
using LineP = std::shared_ptr<Line>;
static std::optional<Hooks> hooks;
static string me; // 내 계정. 비어 있으면 아직 시작하지 않은 것
static vector<Cloud::Bond> rows;
static std::map<string, Card> cards;
static std::optional<Fail> bad;
static bool loaded = false;
static vector<LineP> lines; // 살아 있는 연결
static std::map<string, function<void()>> calling; // 연결해 보는 중: 상대 이름 -> 그만두기
static std::map<string, Json> notes; // 내 이름표가 서기 전에 건네려던 말: 상대 -> 말. 서는 대로 건넨다
static PeerP peer;
static vector<PeerP> plugs;
static int plugTimer = 0;
static double backoff = 4000, readAt = 0, dialed = 0;
static Later<void> plugged;

static Cloud::Bond *rowOf(const string &uid) { for (auto &r : rows) if (r.uid == uid) return &r; return nullptr; }
static bool isFriend(const string &uid) { const auto *r = rowOf(uid); return r && r->ok; }
static LineP lineOf(const string &uid) { for (size_t i = lines.size(); i--;) if (lines[i]->ok && lines[i]->uid == uid) return lines[i]; return nullptr; }
static bool alive(const LineP &l) { return std::find(lines.begin(), lines.end(), l) != lines.end(); }
static void change() { if (hooks) hooks->change(); }

// ------------------------------------------------ 소개 (이름, 고유 코드, 고른 유닛, 티어). 접속하지 않은 친구도 바로 보여 주려고 기억한다
static string named(const string &s) { const string n = Cloud::cleanName(s); return n.empty() ? "이름 없음" : n; }
static void recall() {
  const Json &kept = Store::get("friends");
  cards.clear();
  if (kept["me"].str == me) for (const auto &[uid, c] : kept["cards"].obj) cards[uid] = {named(c["name"].str), Cloud::cleanTag(c["tag"].str), face(c["k"]), score(c["points"]), c["at"].n()};
}
static void remember() {
  std::erase_if(cards, [](const auto &c) { return !rowOf(c.first); });
  Json all = Json::object();
  for (const auto &[uid, c] : cards) all.set(uid, obj({{"name", c.name}, {"tag", c.tag}, {"k", c.k}, {"points", may(c.points)}, {"at", c.at}}));
  Store::set("friends", obj({{"me", me}, {"cards", all}}));
}
static Social::Face person(const Cloud::Bond &r) {
  const auto f = cards.find(r.uid);
  const Card c = f == cards.end() ? Card() : f->second;
  return {r.uid, c.name, c.tag, c.k, c.points, r.ok, r.mine, ""};
}

// ------------------------------------------------ 서버의 목록
static Later<void> dialAll();
static void dial(const string &uid, std::optional<Json> only = {});
static void drop(const LineP &l);
static Later<void> learn(string uid) {
  try { const Cloud::Person p = co_await Cloud::playerCard(uid); Card &c = cards[uid]; c.name = p.name, c.tag = p.tag, c.at = epoch(); } catch (const Fail &) { /* 다음에 다시 읽는다 */ }
}
static Later<void> load() {
  const string who = me;
  std::exception_ptr wrong;
  readAt = epoch();
  try {
    const auto got = co_await Cloud::links();
    vector<Cloud::Bond> next;
    for (const auto &r : got) {
      const auto f = std::find_if(next.begin(), next.end(), [&](const auto &q) { return q.uid == r.uid; });
      if (f == next.end()) next.push_back(r); else if (!f->ok) *f = r;
    }
    if (who != me) co_return;
    const auto before = rows;
    rows = next;
    vector<Later<void>> all;
    for (const auto &r : next) if (const auto f = cards.find(r.uid); (f == cards.end() || f->second.at <= epoch() - CARD_MS) && !lineOf(r.uid)) all.push_back(learn(r.uid));
    for (const auto &l : all) co_await l;
    if (who != me) co_return;
    bad.reset(), remember();
    for (const LineP &l : vector<LineP>(lines)) if (!l->uid.empty() && !isFriend(l->uid)) drop(l); // 그사이 친구를 끊었다
    const auto was = [&](const string &uid) -> const Cloud::Bond * { for (const auto &b : before) if (b.uid == uid) return &b; return nullptr; };
    vector<Social::Face> asks;
    for (const auto &r : rows) if (!r.ok && !r.mine && !was(r.uid)) asks.push_back(person(r));
    if (!asks.empty()) hooks->ask(asks);
    if (loaded) for (const auto &r : vector<Cloud::Bond>(rows)) if (const auto *b = was(r.uid); r.ok && r.mine && b && !b->ok) hooks->accepted(person(r));
    loaded = true;
  } catch (const Fail &e) {
    if (who == me) bad = e;
    wrong = std::current_exception();
  }
  if (who == me) change(), dialAll();
  if (wrong) std::rethrow_exception(wrong);
}
static std::optional<Later<void>> reading, knock;
static Later<void> read() {
  std::exception_ptr wrong;
  try { co_await load(); } catch (...) { wrong = std::current_exception(); }
  reading.reset();
  if (wrong) std::rethrow_exception(wrong);
}
Later<void> refresh() {
  if (reading) return *reading;
  const auto l = read();
  if (!l.done()) reading = l;
  return l;
}
static Later<void> reread() { try { co_await refresh(); } catch (const Fail &) { /* 까닭은 bad 에 남는다 */ } }
static Later<void> knocking() { co_await wait(std::max(0.0, readAt + KNOCK_GAP - epoch())); knock.reset(); co_await reread(); }
/** 누가 문을 두드렸다: 서버를 다시 본다 (너무 자주는 아니게) */
static Later<void> knocked() {
  if (knock) return *knock;
  const auto l = knocking();
  if (!l.done()) knock = l;
  return l;
}

// ------------------------------------------------ 연결
static void greet(const ConnP &c, const string &expect = "");
/** 내 이름표를 단다. 다른 창이 이미 달고 있으면, 이름 없이라도 친구를 찾아갈 수 있게 한다 */
static void plug(bool name = true) {
  Ui::cancel(plugTimer), plugTimer = 0;
  if (me.empty() || !Net::on()) return;
  const string who = me;
  const PeerP p = Net::Peer::make(name ? idOf(me) : "");
  const std::weak_ptr<Net::Peer> w = p;
  std::erase_if(plugs, [](const PeerP &q) { return q->destroyed; }), plugs.push_back(p);
  const auto tries = std::make_shared<int>(0);
  p->opened.on([=] {
    const PeerP p = w.lock();
    if (!p) return;
    if (who != me) return Net::quit(p);
    *tries = 0;
    if (peer && peer != p) peer->dropped.clear(), peer->disconnect(); // 이름 없이 맺은 연결은 그대로 산다
    peer = p;
    if (name) backoff = 4000;
    const auto list = std::move(notes);
    notes.clear();
    for (const auto &[uid, m] : list) dial(uid, m);
    plugged.ok(), dialAll();
  });
  p->connection.on([](const ConnP &c) { c->opened.on([cw = std::weak_ptr<Net::Conn>(c)] { if (const auto c = cw.lock()) greet(c); }); });
  p->dropped.on([=] { Ui::after(std::min(2000.0 * (1 << std::min(5, (*tries)++)), 60000.0), [=] { if (const PeerP p = w.lock(); p && who == me) p->reconnect(); }); });
  p->error.on([=](const Fail &e) {
    if (e.type == "peer-unavailable") { if (const auto f = calling.find(e.name); f != calling.end()) { const auto stop = f->second; stop(); } return; }
    // 한 번도 서지 못한 이름표는 이 소식 바로 뒤에 없어진다
    Jobs::soon([=, type = e.type] {
      const PeerP p = w.lock();
      if ((p && !p->destroyed) || who != me) return; // 이름표 서버와 잠깐 끊긴 것은 다시 잇는다
      if (peer && peer == p) peer.reset();
      if (name && type == "unavailable-id" && !peer) plug(false);
      Ui::cancel(plugTimer), plugTimer = Ui::after(backoff, [] { plug(); }), backoff = std::min(backoff * 2, 60000.0);
    });
  });
}
/** 친구를 불러 본다. only = 이 말만 건네고 끊는다 */
static void dial(const string &uid, std::optional<Json> only) {
  const string id = idOf(uid);
  if (only && (!peer || !peer->open)) return (void)(notes[uid] = *only);
  if (!peer || !peer->open || calling.contains(id) || (!only && lineOf(uid))) return;
  const ConnP c = peer->connect(id);
  if (!c) return;
  const auto timer = std::make_shared<int>(0);
  const std::weak_ptr<Net::Conn> cw = c;
  const auto stop = [=] { Ui::cancel(*timer), calling.erase(id); if (const auto c = cw.lock(); c && !c->open) c->close(); };
  *timer = Ui::after(12000, stop), calling[id] = stop;
  c->opened.on([=] {
    const auto c = cw.lock();
    stop();
    if (!c) return;
    if (!only) return greet(c, uid);
    c->send(*only), Ui::after(1500, [c] { c->close(); });
  });
}
static Later<void> dialAll() {
  dialed = epoch();
  const auto list = rows;
  const string who = me;
  for (const auto &r : list) {
    if (!r.ok || lineOf(r.uid)) continue;
    if (who != me) co_return;
    dial(r.uid);
    co_await wait(120); // 한꺼번에 몰리지 않게
  }
}
static void drop(const LineP &l) {
  if (!alive(l)) return;
  std::erase(lines, l);
  if (l->c->open) l->c->close();
  if (l->ok) change();
}
static void tell(const LineP &l, const Json &m) { if (l->c->open) l->c->send(m); }
static Json hello() { return obj({{"t", "card"}, {"name", hooks->name()}, {"k", hooks->unit()}, {"points", may(hooks->points())}, {"tag", Cloud::myTag()}, {"state", hooks->state()}}); }

static Later<void> hear(LineP l, Json m) {
  if (m.kind != Json::Obj || !alive(l)) co_return;
  l->heard = epoch();
  const string &t = m["t"].str;
  if (t == "knock") { co_await knocked(); drop(l); co_return; }
  if (t == "hi" && l->uid.empty()) {
    const string uid = m["uid"].str;
    if (!l->expect.empty() && uid != l->expect) co_return drop(l);
    for (int i = 0; i < 2 && !isFriend(uid); i++) co_await knocked(); // 방금 수락했을 수 있다. 마침 서버를 읽던 중이었으면 한 번 더 본다
    if (!isFriend(uid)) co_return drop(l);
    l->uid = uid, l->key = rowOf(uid)->key;
    tell(l, obj({{"t", "me"}, {"p", Cloud::proof(l->key, m["n"].str.substr(0, 64), me)}}));
  } else if (t == "me" && !l->uid.empty() && !l->ok) {
    if (m["p"].str != Cloud::proof(l->key, l->nonce, l->uid)) co_return drop(l);
    l->ok = true, tell(l, hello()), change();
  } else if (!l->ok || t == "ping") co_return;
  else if (t == "bye") drop(l);
  else if (t == "gone") knocked();
  else if (t != "card") hooks->message(l->uid, m);
  else {
    static const vector<string> STATES = {"home", "queue", "practice", "match"};
    cards[l->uid] = {named(m["name"].str), Cloud::cleanTag(m["tag"].str), face(m["k"]), score(m["points"]), epoch()};
    const string &st = m["state"].str;
    l->state = std::find(STATES.begin(), STATES.end(), st) != STATES.end() ? st : "home", remember(), change();
  }
}
static Later<void> listen(LineP l) { // 온 차례대로 하나씩
  l->busy = true;
  while (!l->turn.empty() && alive(l)) {
    const Json m = std::move(l->turn.front());
    l->turn.pop_front();
    bool wrong = false;
    try { co_await hear(l, m); } catch (const Fail &) { wrong = true; }
    if (wrong) drop(l);
  }
  l->busy = false;
}
/** 연결이 열렸다: 서로 누구인지 확인한다. expect = 내가 찾아간 사람 */
static void greet(const ConnP &c, const string &expect) {
  const auto l = std::make_shared<Line>();
  l->c = c, l->nonce = Web::uuid(), l->heard = epoch(), l->expect = expect, lines.push_back(l);
  c->data.on([l](const Json &m) { if (l->turn.size() > 500) return drop(l); l->turn.push_back(m); if (!l->busy) listen(l); });
  c->closed.on([l] { drop(l); }), c->error.on([l](const Fail &) { drop(l); });
  Ui::after(20000, [l] { if (!l->ok) drop(l); });
  tell(l, obj({{"t", "hi"}, {"uid", me}, {"n", l->nonce}}));
}

/** 이름, 유닛, 티어, 하는 일이 바뀌면 친구들에게 알린다 */
static void pulse() {
  static string told;
  static double beat = epoch();
  static int beats = 0;
  static bool low = false;
  const bool was = low;
  low = Window::hwnd && IsIconic(Window::hwnd);
  if (was && !low) look();
  if (me.empty()) return;
  const Json h = hello();
  if (const string now = h.dump(); now != told) { told = now; for (const LineP &l : vector<LineP>(lines)) if (l->ok) tell(l, h); }
  const double now = epoch();
  const bool slept = now - beat > PING_MS * 2; // 이 창이 멈춰 있었다: 밀린 소식을 읽을 틈을 준다
  beat = now;
  if (++beats % (int)(PING_MS / 1000) == 0)
    for (const LineP &l : vector<LineP>(lines)) {
      if (slept) l->heard = std::max(l->heard, now - PING_MS);
      if (now - l->heard > DEAD_MS) drop(l);
      else if (l->ok) tell(l, obj({{"t", "ping"}}));
    }
  if (low) return;
  if (now - readAt > RELOAD_MS) reread();
  else if (now - dialed > REDIAL_MS) dialAll();
}

// ------------------------------------------------ 쓰는 쪽
static std::optional<Later<void>> starting;
static Later<void> open() {
  try {
    co_await Cloud::ensureTag();
    me = Cloud::uid(), recall(), plugged = Later<void>(), plug();
    Ui::after(2500, [p = plugged] { p.ok(); });
    co_await plugged; // 이름표를 먼저 단다. 그 뒤에 온 요청은 노크로 안다
    co_await refresh();
  } catch (const Fail &e) { bad = e, change(); }
  starting.reset();
}
/** 내 코드를 받고 친구를 찾기 시작한다. 이미 하고 있으면 아무 일도 없다 */
Later<void> start() {
  if (!me.empty() || !hooks || !Cloud::on() || !Cloud::in()) { Later<void> l; l.ok(); return l; }
  if (starting) return *starting;
  const auto l = open();
  if (!l.done()) starting = l;
  return l;
}
void init(Hooks h) { hooks = std::move(h), Ui::every(1000, pulse); }
/** 창을 다시 보고 있을 때: 닿지 않던 친구를 다시 불러 본다 */
void look() { if (me.empty()) start(); else if (epoch() - dialed > 20000) dialAll(); }
/** 게임을 끄거나 다른 계정으로 바꾼다: 알리고 모두 잊는다 */
void leave() {
  me.clear();
  for (const LineP &l : lines) if (l->ok) tell(l, obj({{"t", "bye"}}));
  const auto old = std::move(plugs);
  plugs.clear(), peer.reset(), lines.clear(), rows.clear(), cards.clear(), calling.clear(), notes.clear(), bad.reset(), loaded = false, reading.reset(), Ui::cancel(plugTimer);
  Ui::after(150, [old] { for (const PeerP &p : old) Net::quit(p); }); // 하던 말이 닿을 틈
  change();
}
/** state 가 비어 있으면 접속하지 않은 것 */
std::optional<Social::Face> get(const string &uid) {
  const auto *r = rowOf(uid);
  if (!r) return std::nullopt;
  Social::Face f = person(*r);
  if (const auto l = r->ok ? lineOf(uid) : nullptr) f.state = l->state;
  return f;
}
/** 이름을 견주는 차례: 빈칸, 숫자, 한글, 영문 (웹 게임의 한국어 차례와 같다) */
static vector<double> order(const string &s) {
  static const int FIRST[] = {0x3131, 0x3132, 0x3134, 0x3137, 0x3138, 0x3139, 0x3141, 0x3142, 0x3143, 0x3145, 0x3146, 0x3147, 0x3148, 0x3149, 0x314A, 0x314B, 0x314C, 0x314D, 0x314E};
  vector<double> v;
  for (size_t i = 0; i < s.size();) {
    const u8 c = (u8)s[i];
    if (c < 0x80) { v.push_back(c == '_' ? 1 : c == ' ' ? 2 : isdigit(c) ? 10 + c : 1e6 + tolower(c)), i++; continue; }
    const int u = Ui::decode(s, i);
    double k = u;
    if (u < 0xAC00) { k = 0xD7A4 + u - 0x3131; for (int q = 0; q < 19; q++) if (FIRST[q] == u) k = 0xAC00 + q * 588 - 0.5; }
    v.push_back(k), i += c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4;
  }
  return v;
}
/** 접속한 친구부터, 이름 순서로 */
vector<Social::Face> list() {
  vector<Social::Face> l;
  for (const auto &r : rows) l.push_back(*get(r.uid));
  std::stable_sort(l.begin(), l.end(), [](const auto &a, const auto &b) { if (a.state.empty() != b.state.empty()) return b.state.empty(); return order(a.name) < order(b.name); });
  return l;
}

/** 고유 코드로 친구 요청. 상대가 먼저 보낸 요청이 있으면 바로 친구가 된다 */
Later<Added> add(string text) {
  const string tag = Cloud::cleanTag(text);
  if (tag.empty()) throw Fail("form");
  co_await start();
  if (me.empty()) throw bad ? *bad : Fail("offline");
  if (tag == Cloud::myTag()) throw Fail("self");
  const Cloud::Person p = co_await Cloud::findByTag(tag);
  co_await refresh();
  if (const auto *r = rowOf(p.uid)) {
    if (r->ok) throw Fail("already", "", p.name);
    if (r->mine) throw Fail("sent", "", p.name);
  }
  if (rows.size() >= MAX) throw Fail("full");
  if (rowOf(p.uid)) { co_await accept(p.uid); co_return Added{p.name, true}; }
  co_await Cloud::askLink(p.uid);
  cards[p.uid] = {p.name, p.tag, -1, {}, epoch()};
  co_await refresh();
  dial(p.uid, obj({{"t", "knock"}}));
  co_return Added{p.name, false};
}
Later<void> accept(string uid) {
  const auto *r = rowOf(uid);
  if (!r || r->ok) co_return;
  try { const string id = r->id; co_await Cloud::acceptLink(id); } catch (const Fail &) { reread(); throw; } // 상대가 그사이 거두었을 수 있다
  if (auto *q = rowOf(uid)) q->ok = true;
  change(), dial(uid);
}
/** 거절, 요청 취소, 친구 끊기 */
Later<void> cut(string uid) {
  const auto *r = rowOf(uid);
  if (!r) co_return;
  const string id = r->id;
  co_await Cloud::cutLink(id);
  std::erase_if(rows, [&](const auto &q) { return q.uid == uid; });
  if (const auto l = lineOf(uid)) tell(l, obj({{"t", "gone"}})); else dial(uid, obj({{"t", "knock"}}));
  for (const LineP &x : vector<LineP>(lines)) if (x->uid == uid) Ui::after(600, [x] { drop(x); });
  remember(), change();
}
/** 접속해 있는 친구에게 말을 보낸다. 닿지 않으면 false */
bool say(const string &uid, const Json &m) { const auto l = lineOf(uid); if (!l || !l->c->open) return false; l->c->send(m); return true; }
/** 친구 추가가 안 된 까닭을 사람이 읽을 문장으로 */
string errorText(const Fail &e) {
  if (e.type == "form") return "친구의 코드를 숫자까지 넣어 주세요. 예: 이름#12345";
  if (e.type == "self") return "내 코드입니다. 친구의 코드를 넣어 주세요.";
  if (e.type == "already") return e.name + " 님과는 이미 친구입니다.";
  if (e.type == "sent") return e.name + " 님에게 이미 요청을 보냈습니다.";
  if (e.type == "full") return cat("친구와 요청을 합쳐 ", MAX, "명까지 둘 수 있습니다.");
  return Cloud::errorText(e);
}
const std::optional<Fail> &trouble() { return bad; }
bool ready() { return loaded; }
} // namespace Friends
