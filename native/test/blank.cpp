// 아직 옮기지 않은 것의 빈자리
#include "../src/net.hpp"
#ifndef HAS_NET
namespace Net {
bool on() { return false; }
Later<LinkP> hostRoom(Ears) { throw Fail("offline"); co_return nullptr; } Later<LinkP> joinRoom(string, Ears) { throw Fail("offline"); co_return nullptr; }
std::shared_ptr<Search> quickMatch(const string &, function<void(string)>, Ears) { auto s = std::make_shared<Search>(); s->cancel = [f = s->found] { f.no(Fail("cancelled")); }, s->busy = [] { return false; }; return s; }
string cleanCode(string_view s) { return string(s); } string errorText(const Fail &) { return "온라인 서버에 연결하지 못했습니다."; }
}
namespace Cloud {
bool on() { return false; } void init(Hooks) {} Later<void> ready() { co_return; } string uid() { return ""; } string code() { return ""; } Later<void> rename(string) { co_return; }
string cleanName(string_view s) { return string(s); } string cleanTag(string_view s) { return string(s); } string myTag() { return ""; } string showCode() { return ""; } Later<void> restore(string) { co_return; } string errorText(const Fail &) { return ""; }
}
namespace Friends {
void init(Hooks) {} Later<void> start() { co_return; } Later<void> refresh() { co_return; } void look() {} std::optional<Social::Face> get(const string &) { return {}; } vector<Social::Face> list() { return {}; } Later<Added> add(string) { co_return Added{}; } Later<void> accept(string) { co_return; } Later<void> cut(string) { co_return; }
bool say(const string &, const Json &) { return false; } string errorText(const Fail &) { return ""; } const std::optional<Fail> &trouble() { static std::optional<Fail> f; return f; } bool ready() { return false; } void leave() {}
}
namespace Ladder {
bool on() { return false; } void init(Hooks) {} Later<std::optional<Gone>> start() { co_return std::nullopt; } Later<void> prepare() { co_return; } Later<std::pair<string, Known>> open(string) { co_return std::pair<string, Known>{}; } Later<void> openBot() { co_return; } Later<void> drop() { co_return; }
Later<Known> confirm(string, string) { co_return Known{}; } Later<string> finish(bool, bool) { co_return "done"; } Later<void> saveLog() { co_return; } string uid() { return ""; } bool settling() { return false; } string errorText(const Fail &) { return ""; }
}
namespace App { Later<bool> online() { co_return false; } }
#endif
