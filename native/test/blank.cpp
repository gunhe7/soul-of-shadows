// 시험용 줄: 두 컴퓨터를 직접 잇는 대신 시험 서버(test/names.mjs)가 말을 건네준다. 줄이 끊기는 것까지 흉내 낸다
#include "../src/peer.hpp"
namespace Net {
struct Wire : Rtc, std::enable_shared_from_this<Wire> {
  bool caller = false;
  string key;
  std::shared_ptr<Web::Socket> s;
  bool up = false;
  void open(const char *side) {
    const std::weak_ptr<Wire> w = weak_from_this();
    s = Web::socket(cat(names->ws, "/wire?key=", key, "&side=", side));
    s->text = [w](const string &t) {
      const auto q = w.lock();
      if (!q) return;
      if (!q->up) { q->up = true; if (q->opened) q->opened(); return; } // 첫 말은 두 쪽이 다 왔다는 뜻이다
      if (q->data) q->data(t);
    };
    s->closed = [w] { if (const auto q = w.lock(); q && q->closed) q->closed(); };
  }
  void remote(const string &type, const string &sdp) override {
    if (type != "offer") return;
    key = sdp, open("b");
    if (local) local("answer", sdp);
  }
  void add(const Json &) override {}
  void send(const string &t) override { if (s) s->send(t); }
  void close() override { if (s) s->close(), s.reset(); }
};
static std::shared_ptr<Rtc> wire(const string &label) {
  const auto q = std::make_shared<Wire>();
  if (label.empty()) return q;
  q->key = Web::uuid(), q->open("a");
  Jobs::soon([w = std::weak_ptr<Wire>(q)] { if (const auto q = w.lock(); q && q->local) q->local("offer", q->key); });
  return q;
}
static const bool wired = getenv("SOUL_WIRE") && (rtc = wire);
}
