// 아직 옮기지 않은 것의 빈자리
#include "../src/net.hpp"
#ifndef HAS_FORGE
namespace Forge {
bool on = false;
V3 tintOf(const string &c) { for (const OrbArt &o : A.orbs) if (o.id == c) return o.tint; for (const FateArt &f : A.fates) if (c == "fate:" + f.id) return f.tint; return c.ends_with("1") ? V3{1, 0.4, 0.4} : V3{0.4, 0.6, 1}; }
void home() {} void homeEnd() {} void homeRest() {} void homeWake() {} void size() {} void frame(double) {}
Later<void *> face(ElP, string) { co_return nullptr; }
void card(El &, const string &, int) {} void cardLeave() {} void cardEnd() {}
Later<void> intro(ElP, Show, Later<void>, function<void()> f) { f(); co_return; }
}
namespace Desk {
void load(El *) {} void open() {} void close() {} void sync(State) {} void frame(double) {}
std::optional<Spot> where(int, int) { return {}; }
bool hides(int) { return false; } bool drawn(int, const string &, int) { return false; } bool sold(int, std::optional<Spot>) { return false; } void loosed(int, std::optional<Spot>, int) {} bool fitted(int, int, int, std::optional<Spot>, int, int) { return false; } void fused(int, std::optional<Spot>, std::optional<Spot>, int) {}
}
#endif
#ifndef HAS_SOUND
namespace Sound {
void unlock() {} void music(const char *) {} void volumes(double, double) {} double intro() { return 0; }
void slash(int, int, double, double, bool) {} void hit(bool, double, double, bool) {} void block(double) {} void skill(const string &, const char *, double, double) {} void charge(double, double, double) {} void daze(double, double) {} void level() {} void learn() {} void flash(double, double) {} void heal(double, double) {} void rally() {} void recall(double, double) {} void pop(double, double, bool) {} void die(double, double) {} void rise(double, double) {} void thud(double, double) {} void puff(double, double) {} void crack(double, double) {} void orb(const char *, double, double) {} void tower(double, double) {} void aimed() {} void coreCrack() {} void burst(double, double) {} void towerFall(double, double, bool, bool) {} void soul(const string &) {} void warn() {} void shift() {} void spin(double) {} void notch(double, double) {} void fate(const string &) {} void seat(int) {} void rite(const char *) {} void omen() {} void breach(double) {} void beast(const string &, int, double, double) {} void boon(bool) {} void take(bool) {} void warp(double, double) {} void gold(bool) {} void wave(bool, bool) {} void count() {} void fight() {} void over(bool) {}
void open() {} void draw(int) {} void equip(bool) {} void merge(int) {} void no() {} void select() {} void tick() {} void click() {} void scoop(int) {} void pouch() {} void lock(bool, bool) {} void cutin() {} void card() {} void place() {} void meet() {} void summon() {} void ask() {}
}
#endif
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
