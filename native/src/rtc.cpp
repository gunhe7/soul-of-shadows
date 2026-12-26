// 두 컴퓨터를 직접 잇는 줄 (WebRTC)
#include "peer.hpp"
namespace Net {
struct Never : Rtc { void remote(const string &, const string &) override {} void add(const Json &) override {} void send(const string &) override {} void close() override {} };
static std::shared_ptr<Rtc> real(const string &) { const auto q = std::make_shared<Never>(); Jobs::soon([w = std::weak_ptr<Rtc>(q)] { if (const auto l = w.lock(); l && l->ice) l->ice("failed"); }); return q; }
std::shared_ptr<Rtc> (*rtc)(const string &) = real;
void rtcClose() {}
}
