// 온라인 대전의 연결 (js/net.js). 방장의 컴퓨터가 규칙을 돌리고, 참가자에게는 그 사람이 봐도 되는 것만 보낸다
#include <set>
#include "../build/seal.hpp"
#include "play.hpp"
#include "web.hpp"
#include "peer.hpp"

namespace Net {
const string PREFIX = "soul-of-shadows-" SEAL_RULES "-"; // 규칙의 지문 (tools/build.mjs). 규칙이나 주고받는 방식이 다른 판끼리는 만나지 않는다
constexpr double PING_MS = 2000, DEAD_MS = 8000; // 살아 있다는 신호. 이만큼 아무 소식이 없으면 끊긴 것으로 보고 다시 잇기 시작한다
constexpr size_t PIECE = 4000; // 한 번에 보내는 글자 수 (자바스크립트가 세는 대로)
bool on() { return names.has_value(); }
static string makeCode() {
  u8 b[5];
  Web::luck(b, 5);
  string o;
  for (const u8 q : b) o += "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[q % 32]; // 헷갈리는 0/O, 1/I 제외
  return o;
}
string cleanCode(string_view s) { string o; for (const char c : s) if (isalnum((u8)c) && o.size() < 5) o += (char)toupper((u8)c); return o; }
static Json tag(const char *t) { Json j = Json::object(); j.set("t", t); return j; }

/** 끊겨도 이어지는 연결. 연결이 끊기면 참가자가 방장의 이름으로 다시 찾아가고, 서로 어디까지 받았는지 맞춘 뒤 못 받은 말만 다시 보낸다.
 *  그래서 게임 쪽은 끊긴 동안 보낸 말도 순서대로 정확히 한 번씩 받는다 */
struct Lasting : Link, std::enable_shared_from_this<Lasting> {
  PeerP peer;
  string other;
  bool host;
  Ears ears;
  ConnP conn;
  bool ready = false; // 서로 받은 곳을 맞췄다 (이때부터 바로 보낸다)
  bool back = false;  // 한 번이라도 이어진 적이 있다: 다음부터는 '다시 이은 것'
  bool closed = false, chasing = false;
  double lost = 0, heard = epoch(), beat = epoch(), trip = 0; // lost = 끊긴 시각
  int seq = 0, got = 0, timer = 0; // 내가 매긴 마지막 번호, 끝까지 받은 상대의 마지막 번호
  struct Said { int n; string text; };
  vector<Said> out; // 상대가 받았다고 하지 않은 말
  string parts;

  void raw(const Json &m) { if (conn && conn->open) conn->send(m); }
  void post(const Said &x) {
    vector<string> cut;
    size_t from = 0, count = 0;
    for (size_t i = 0; i < x.text.size();) {
      const u8 c = (u8)x.text[i];
      const size_t n = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4, w = n == 4 ? 2 : 1;
      if (count + w > PIECE) cut.push_back(x.text.substr(from, i - from)), from = i, count = 0;
      count += w, i += n;
    }
    cut.push_back(x.text.substr(from));
    for (size_t i = 0; i < cut.size(); i++) { Json j = Json::object(); j.set("n", x.n), j.set("left", (int)(cut.size() - 1 - i)), j.set("p", cut[i]), raw(j); }
  }
  void seen(int n) { std::erase_if(out, [n](const Said &x) { return x.n <= n; }); }
  void end(const string &why) {
    if (closed) return;
    const auto me = shared_from_this();
    closed = true, Ui::cancel(timer);
    if (ears.closed) ears.closed(why);
    Jobs::soon([me] { me->ears = {}; });
  }
  void drop(const ConnP &c) {
    if (closed || !c || c != conn) return;
    const auto me = shared_from_this();
    conn.reset(), ready = false;
    if (c->open) c->close();
    if (lost) return;
    lost = epoch();
    if (ears.lost) ears.lost();
    if (!host && !chasing) chase(me);
  }
  void hear(const ConnP &c, const Json &m) {
    if (closed || c != conn || !m) return;
    const auto me = shared_from_this();
    heard = epoch();
    if (m["n"]) {
      if (m["n"].i() != got + 1) return; // 이미 받은 말
      parts += m["p"].str;
      if (parts.size() > 8 << 20) return end("lost");
      if (m["left"]) return;
      const string text = std::move(parts);
      parts.clear(), got = m["n"].i();
      if (ears.data) ears.data(Json::parse(text));
      return;
    }
    const string &t = m["t"].str;
    if (t == "f") { if (ears.data) ears.data(m["m"]); } // 빠른 말: 놓쳐도 다음 것이 곧 온다
    else if (t == "ping") { if (m["at"]) { Json j = tag("pong"); j.set("at", m["at"]), raw(j); } seen(m["got"].i()); }
    else if (t == "pong") { const double d = epoch() - m["at"].n(); trip = trip ? trip * 0.7 + d * 0.3 : d; }
    else if (t == "bye") end("left");
    else if (t == "full") { if (ears.data) ears.data(m); }
    else if (t == "sync") {
      seen(m["got"].i());
      const bool again = lost || back;
      lost = 0, ready = true;
      const auto list = out;
      for (const Said &x : list) post(x);
      if (again && ears.back) ears.back();
      back = true;
    }
  }
  /** 열린 연결을 지금 연결로 삼는다 */
  void adopt(const ConnP &c) {
    const ConnP old = conn;
    const std::weak_ptr<Lasting> w = weak_from_this();
    const std::weak_ptr<Conn> cw = c;
    conn = c, ready = false, parts.clear(), heard = epoch();
    if (old && old != c) old->close();
    const auto gone = [w, cw] { if (const auto q = w.lock()) q->drop(cw.lock()); };
    c->data.on([w, cw](const Json &m) { if (const auto q = w.lock()) q->hear(cw.lock(), m); });
    c->closed.on(gone), c->error.on([gone](const Fail &) { gone(); });
    Json j = tag("sync");
    j.set("got", got), raw(j);
  }
  /** 참가자: 방장을 다시 찾아간다 */
  static Later<void> chase(std::shared_ptr<Lasting> q) {
    q->chasing = true;
    while (q->lost && !q->closed) {
      if (!q->conn && q->peer->open) {
        const ConnP c = q->peer->connect(q->other);
        const Later<bool> ok;
        // 열리는 그 자리에서 바로 잇는다. 상대의 첫 말(sync)이 곧바로 뒤따라오므로 다음 차례까지 미루면 놓친다
        if (c) c->opened.on([ok, w = std::weak_ptr<Lasting>(q), cw = std::weak_ptr<Conn>(c)] { const auto l = w.lock(); const auto k = cw.lock(); if (!ok.done() && l && k && !l->closed && !l->conn) l->adopt(k); ok.ok(true); }), c->error.on([ok](const Fail &) { ok.ok(false); });
        else ok.ok(false);
        Ui::after(5000, [ok] { ok.ok(false); });
        co_await ok;
        if (q->closed) break;
        if (c && q->conn != c) c->close();
        for (int i = 0; i < 40 && c && q->lost && q->conn == c && !q->closed; i++) co_await wait(100); // 첫 말을 기다린다. 오지 않으면 처음부터 다시 잇는다
        if (c && q->lost && q->conn == c && !q->closed) q->conn.reset(), c->close();
      }
      if (!q->lost || q->closed) break;
      co_await wait(700);
    }
    q->chasing = false;
  }
  void tick() {
    const double now = epoch();
    if (now - beat > PING_MS * 2.5) heard = std::max(heard, now - PING_MS); // 이 창이 멈춰 있었다: 밀린 소식을 읽을 틈을 준다
    beat = now;
    if (peer->disconnected && !peer->destroyed) peer->reconnect(); // 이름표 서버와도 붙어 있어야 다시 찾을 수 있다
    if (lost) { if (now - lost > ears.grace) end("lost"); return; }
    Json j = tag("ping");
    j.set("got", got), j.set("at", now), raw(j);
    if (now - heard > DEAD_MS) drop(conn);
  }

  void send(const Json &m) override { if (closed) return; out.push_back({++seq, m.dump()}); if (ready) post(out.back()); }
  void fast(const Json &m) override { if (!ready) return; Json j = tag("f"); j.set("m", m), raw(j); } // 끊긴 동안의 것은 버려도 되는 말 (그림자들의 자리, 조작)
  double rtt() const override { return trip; }
  void close() override { // 나간다. 상대가 기다리지 않게 알리고 닫는다
    const bool alive = !closed && conn && conn->open;
    closed = true, Ui::cancel(timer);
    const auto me = shared_from_this();
    Jobs::soon([me] { me->ears = {}; });
    if (!alive) return quit(peer);
    raw(tag("bye")), Ui::after(400, [p = peer] { quit(p); });
  }
  void bye() override { raw(tag("bye")); } // 창이 닫힌다: 남길 말만 급히 보낸다
};
static void refuse(const ConnP &c, const char *why, double ms) { c->send(tag(why)), Ui::after(ms, [c] { c->close(); }); }
static std::shared_ptr<Lasting> lasting(const PeerP &peer, const ConnP &first, const Ears &ears, bool host) {
  const auto q = std::make_shared<Lasting>();
  q->peer = peer, q->other = first->peer, q->host = host, q->ears = ears;
  const std::weak_ptr<Lasting> w = q;
  q->timer = Ui::every(PING_MS, [w] { if (const auto l = w.lock()) l->tick(); });
  if (host) peer->connection.on([w](const ConnP &c) {
    c->opened.on([w, cw = std::weak_ptr<Conn>(c)] {
      const auto l = w.lock();
      const auto c = cw.lock();
      if (!c) return;
      if (!l || l->closed) return c->close();
      if (c->peer == l->other) l->adopt(c); else refuse(c, "full", 400); // 다른 사람은 거절
    });
  });
  q->adopt(first);
  return q;
}

// ------------------------------------------------ 방
struct Room : Link {
  PeerP peer;
  std::shared_ptr<Lasting> link;
  void send(const Json &m) override { if (link) link->send(m); }
  void fast(const Json &m) override { if (link) link->fast(m); }
  double rtt() const override { return link ? link->rtt() : 0; }
  void close() override { if (link) link->close(); else quit(peer); }
  void bye() override { if (link) link->bye(); }
};
Later<LinkP> hostRoom(Ears e) {
  const Later<LinkP> out;
  const string code = makeCode();
  const auto room = std::make_shared<Room>();
  const PeerP peer = Peer::make(PREFIX + code);
  room->code = code, room->peer = peer;
  const std::weak_ptr<Room> w = room;
  const std::weak_ptr<Peer> pw = peer;
  const auto lobby = std::make_shared<int>(0), again = std::make_shared<int>(0);
  *lobby = peer->connection.on([=](const ConnP &c) {
    c->opened.on([=, cw = std::weak_ptr<Conn>(c)] {
      const auto r = w.lock();
      const auto c = cw.lock();
      const auto p = pw.lock();
      if (!r || !c || !p) return;
      if (r->link) return refuse(c, "full", 400);
      p->connection.off(*lobby), p->dropped.off(*again), r->link = lasting(p, c, e, true);
      if (e.join) e.join();
    });
  });
  *again = peer->dropped.on([pw] { Ui::after(1000, [pw] { if (const auto p = pw.lock()) p->reconnect(); }); });
  peer->opened.on([out, room] { out.ok(room); });
  peer->error.on([out, pw](const Fail &f) { if (out.done()) return; if (const auto p = pw.lock()) quit(p); out.no(f); });
  return out;
}
Later<LinkP> joinRoom(string code, Ears e) {
  const Later<LinkP> out;
  const PeerP peer = Peer::make();
  const std::weak_ptr<Peer> pw = peer;
  const auto fail = [out, pw](const Fail &f) { if (out.done()) return; if (const auto p = pw.lock()) p->destroy(); out.no(f); };
  const int timer = Ui::after(15000, [fail, peer] { fail(Fail("timeout")); });
  const auto asked = std::make_shared<bool>(false);
  peer->opened.on([=] {
    const auto p = pw.lock();
    if (!p || *asked) return;
    *asked = true;
    const ConnP c = p->connect(PREFIX + code);
    if (!c) return;
    c->opened.on([=, cw = std::weak_ptr<Conn>(c)] {
      const auto c = cw.lock();
      const auto p = pw.lock();
      if (out.done() || !c || !p) return;
      Ui::cancel(timer), out.ok(lasting(p, c, e, false));
    });
    c->error.on(fail);
  });
  peer->error.on([fail, timer](const Fail &f) { Ui::cancel(timer), fail(f); });
  return out;
}

// ------------------------------------------------ 실시간 매칭
// 서버 없이 이름 하나(대기실)를 '먼저 차지한 사람'이 기다리는 쪽이 된다
//  1) 내 게임용 연결(무작위 이름)을 연다
//  2) 대기실 이름을 차지해 본다. 성공 = 기다리는 사람(방장). 이미 누가 있으면 = 그 사람에게 연결(참가자)
//  3) 기다리던 사람은 처음 온 한 명에게만 자기 게임용 이름을 알려 주고 대기실 이름을 바로 내놓는다. 늦게 온 사람은 '자리 없음'을 받고 처음부터 다시 시도한다
struct Quick {
  string queue;
  function<void(string)> status;
  Ears ears;
  bool cancelled = false, meeting = false; // meeting = 누가 찾아왔거나, 만날 사람이 정해져 연결하는 중
  vector<PeerP> peers;
  void killAll() { const auto list = std::move(peers); peers.clear(); for (const PeerP &p : list) quit(p); }
};
using QuickP = std::shared_ptr<Quick>;
static Later<PeerP> openPeer(QuickP q, string id) {
  const PeerP p = Peer::make(id);
  q->peers.push_back(p);
  const Later<bool> ok;
  p->opened.on([ok] { ok.ok(true); }), p->error.on([ok](const Fail &f) { ok.no(f); });
  try { co_await ok; } catch (const Fail &f) { if (!id.empty() && f.type == "unavailable-id") { if (!p->destroyed) p->destroy(); co_return nullptr; } throw; } // 대기실을 이미 누가 차지했다
  co_return p;
}
using MetQ = std::optional<Met>;
/** 대기실을 차지했다: 처음 온 사람에게 게임용 이름을 알려 주고 그 사람의 연결을 기다린다 */
static Later<MetQ> waitAsHost(QuickP q, PeerP game, PeerP lobby) {
  if (q->status) q->status("매칭중");
  const Later<MetQ> out;
  const auto promised = std::make_shared<bool>(false), joined = std::make_shared<bool>(false);
  const std::weak_ptr<Peer> gw = game, lw = lobby;
  lobby->connection.on([=](const ConnP &c) {
    q->meeting = true;
    c->opened.on([=, cw = std::weak_ptr<Conn>(c)] {
      const auto c = cw.lock();
      const auto g = gw.lock();
      if (!c || !g) return;
      if (*promised) return refuse(c, "mm-busy", 300);
      *promised = true;
      Json j = tag("mm-go");
      j.set("id", g->id), c->send(j);
      Ui::after(800, [lw] { if (const auto l = lw.lock()) quit(l); }); // 대기실 이름을 곧바로 내놓는다 (다음 사람들이 기다릴 수 있게)
      Ui::after(10000, [out, joined] { if (!*joined) out.ok(MetQ()); }); // 약속한 사람이 10초 안에 오지 않으면 다시 기다린다
    });
  });
  const auto arrive = std::make_shared<int>(0);
  *arrive = game->connection.on([=](const ConnP &c) {
    const auto g = gw.lock();
    *joined = true;
    if (g) g->connection.off(*arrive);
    c->opened.on([=, cw = std::weak_ptr<Conn>(c)] { const auto c = cw.lock(); const auto g = gw.lock(); if (c && g && !out.done()) out.ok(Met{"host", lasting(g, c, q->ears, true)}); });
  });
  lobby->dropped.on([lw] { if (const auto l = lw.lock()) l->reconnect(); });
  return out;
}
/** 누군가 기다리고 있다: 그 사람에게 붙어 게임용 이름을 받고 거기로 연결한다 */
static Later<MetQ> joinWaiting(QuickP q, PeerP game) {
  if (q->status) q->status("상대와 연결하는 중");
  const Later<MetQ> out;
  const std::weak_ptr<Peer> gw = game;
  Ui::after(8000, [out] { out.ok(MetQ()); });
  game->error.on([out](const Fail &e) { if (e.type == "peer-unavailable") out.ok(MetQ()); else out.no(e); });
  const ConnP ask = game->connect(PREFIX + q->queue + "-4"); // 끝 숫자: 옛 버전이 이름을 붙잡고 있을 수 있어 올렸다
  if (!ask) { out.ok(MetQ()); return out; }
  ask->data.on([=, aw = std::weak_ptr<Conn>(ask)](const Json &m) {
    const string &t = m["t"].str;
    if (t == "mm-busy") return out.ok(MetQ());
    const auto g = gw.lock();
    const auto a = aw.lock();
    if (t != "mm-go" || !g || q->meeting) return;
    q->meeting = true;
    if (a) a->close();
    const ConnP c = g->connect(m["id"].str);
    if (c) c->opened.on([=, cw = std::weak_ptr<Conn>(c)] { const auto c = cw.lock(); const auto g = gw.lock(); if (c && g && !out.done()) out.ok(Met{"guest", lasting(g, c, q->ears, false)}); });
  });
  return out;
}
/** 한 번 시도: 매칭되면 결과, 아니면 빈 값 (다시 시도) */
static Later<MetQ> attempt(QuickP q) {
  q->meeting = false;
  const PeerP game = co_await openPeer(q, ""); // 내 게임용 연결
  if (q->cancelled) co_return MetQ();
  const PeerP lobby = co_await openPeer(q, PREFIX + q->queue + "-4");
  if (q->cancelled) co_return MetQ();
  co_return co_await (lobby ? waitAsHost(q, game, lobby) : joinWaiting(q, game));
}
static Later<Met> seek(QuickP q) {
  static const std::set<string> BAD = {"network", "server-error", "socket-error", "socket-closed", "browser-incompatible", "invalid-key"};
  while (!q->cancelled) {
    MetQ r;
    try { r = co_await attempt(q); } catch (const Fail &e) { if (BAD.contains(e.type)) { q->killAll(); throw; } }
    if (q->cancelled) break;
    if (r) { q->peers.clear(); co_return *r; } // 대기실 이름은 이미 내놓았고, 게임 연결만 남아 있다
    q->killAll();
    co_await wait(400 + dice() * 900); // 동시에 다시 시도해 부딪히지 않게
  }
  q->killAll();
  throw Fail("cancelled");
}
std::shared_ptr<Search> quickMatch(const string &queue, function<void(string)> status, Ears e) {
  const auto q = std::make_shared<Quick>();
  q->queue = queue, q->status = std::move(status), q->ears = std::move(e);
  const auto s = std::make_shared<Search>();
  s->found = seek(q), s->busy = [q] { return q->meeting; }, s->cancel = [q] { q->cancelled = true, q->status = nullptr, q->killAll(); };
  return s;
}

/** 연결 오류를 사람이 읽을 문장으로 */
string errorText(const Fail &e) {
  const string &t = e.type;
  if (t == "peer-unavailable") return "그 코드의 방을 찾을 수 없습니다. 코드를 확인하세요.";
  if (t == "timeout") return "연결 시간이 초과되었습니다. 네트워크를 확인하고 다시 시도하세요.";
  if (t == "network" || t == "server-error" || t == "socket-error" || t == "socket-closed") return "연결 서버에 접속하지 못했습니다. 잠시 뒤 다시 시도하세요.";
  if (t == "cancelled") return "매칭을 취소했습니다.";
  return "연결에 실패했습니다. 다시 시도하세요.";
}
} // namespace Net

/** 내 인터넷이 살아 있는지: 게임이 올라와 있는 곳에 닿는지 본다 */
Later<bool> App::online() {
  if (!Net::names) co_return false;
  try { const Web::Reply r = co_await Web::fetch(Net::names->http.starts_with("https") ? "https://gunhe7.github.io/soul-of-shadows/app.json" : Net::names->http + "/", {}, {}, 5000); co_return r.status == 200; } catch (const Fail &) { co_return false; }
}
