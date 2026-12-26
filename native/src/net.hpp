// 인터넷: 계정과 고유 코드(js/cloud.js), 친구(js/friends.js), 경쟁전의 서버 기록(js/ladder.js), 두 컴퓨터를 직접 잇는 연결(js/net.js)
#pragma once
#include "game.hpp"

double epoch(); // Date.now()

/** 상대와 이어진 연결 하나. 끊겨도 스스로 다시 잇는다 */
struct Link {
  string code; // 방을 연 쪽의 방 번호
  virtual ~Link() = default;
  virtual void send(const Json &m) = 0; // 순서대로 빠짐없이
  virtual void fast(const Json &m) = 0; // 늦으면 버려도 되는 것
  virtual void close() = 0;
  virtual void bye() = 0; // 창이 닫힌다
  virtual double rtt() const = 0;
};
using LinkP = std::shared_ptr<Link>;
struct Ears { function<void(const Json &)> data; function<void()> lost, back, join; function<void(const string &)> closed; double grace = 12000; };
namespace Net {
bool on();
Later<LinkP> hostRoom(Ears e);
Later<LinkP> joinRoom(string code, Ears e);
struct Met { string role; LinkP link; };
struct Search { Later<Met> found; function<void()> cancel; function<bool()> busy; };
std::shared_ptr<Search> quickMatch(const string &queue, function<void(string)> status, Ears e);
string cleanCode(string_view s);
string errorText(const Fail &e);
} // namespace Net

namespace Cloud {
struct Hooks { function<string()> name; function<void(string)> adopt; };
bool on();
void init(Hooks h);
Later<void> ready();
string uid(), code();
Later<void> rename(string name);
string cleanName(string_view s); // 한글, 영문, 숫자, 빈칸, 밑줄만 열 글자까지
string cleanTag(string_view s);
string myTag();
string showCode();
Later<void> restore(string code);
string errorText(const Fail &e);
} // namespace Cloud

namespace Friends {
struct Hooks { function<string()> name; function<int()> unit; function<Rank::Points()> points; function<string()> state; function<void()> change; function<void(const vector<Social::Face> &)> ask; function<void(const Social::Face &)> accepted; function<void(const string &, const Json &)> message; };
void init(Hooks h);
Later<void> start(), refresh();
void look();
std::optional<Social::Face> get(const string &uid);
vector<Social::Face> list();
struct Added { string name; bool friendNow; };
Later<Added> add(string text);
Later<void> accept(string uid), cut(string uid);
bool say(const string &uid, const Json &m);
string errorText(const Fail &e);
const std::optional<Fail> &trouble();
bool ready();
void leave();
} // namespace Friends

namespace Ladder {
struct Gone { Rank::Change change; string foe; };
struct Hooks { function<string()> name; function<void(const Gone &)> gone; };
struct Known { string uid, name; Rank::Points points; int rating = Rank::START; };
bool on();
void init(Hooks h);
Later<std::optional<Gone>> start();
Later<void> prepare();
Later<std::pair<string, Known>> open(string uid);
Later<void> openBot(), drop();
Later<Known> confirm(string id, string host);
Later<string> finish(bool win, bool left);
Later<void> saveLog();
string uid();
bool settling();
string errorText(const Fail &e);
} // namespace Ladder
