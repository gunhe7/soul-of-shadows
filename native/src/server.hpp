// 기록 서버와 이야기하는 법 (js/cloud.js 의 안쪽). 친구(friends.cpp)와 경쟁전(ladder.cpp)이 함께 쓴다
#pragma once
#include "net.hpp"
#include "web.hpp"

namespace Cloud {
struct Setting { string project, key, auth, token, db; double silence = 31000, pace = -1; };
extern std::optional<Setting> cfg; // 없으면 서버 없이 돈다

Later<Json> call(string url, std::optional<Json> body, string bearer = ""); // 안 되면 까닭을 Fail 로 던진다
Json obj(std::initializer_list<std::pair<const char *, Json>> l);
struct How { vector<string> now; bool isNew = false; }; // now = 서버 시각을 적을 칸, isNew = 없을 때만 만든다
Json put(const string &path, const Json &data, const How &how = {});
Json fresh(const string &name);
string random(int n);

/** 계정 하나의 문. key = 적어 두는 자리, salt = 코드에서 계정 이름과 암호를 만들 때 섞는 말, codeOf = 다시 로그인할 때 쓸 코드 */
struct Door {
  string key, salt;
  function<string()> codeOf;
  Door(string key, string salt, function<string()> codeOf) : key(std::move(key)), salt(std::move(salt)), codeOf(std::move(codeOf)) {}
  const Json &account(); // { uid, refresh, ...함께 적어 둘 것 }. 없으면 null
  void note(const char *k, Json v), forget();
  Later<void> enter(string way, string code, Json more);
  Later<Json> read(string path);
  Later<void> commit(vector<Json> writes); // 여러 문서를 한 번에 (전부 되거나 전부 안 되거나)
  Later<Json> query(Json q);
private:
  Json me;
  bool looked = false;
  string access;
  double until = 0;
  int turn = 0; // 로그아웃할 때마다 는다. 그 전에 물은 답은 버린다
  void sign(const Json &d, const Json &more);
  Later<string> token();
};

extern Door mine;   // 게임 계정. 함께 적어 두는 것: code(계정을 여는 값), tag(고유 코드), id(SHADOW 아이디), login(아이디로 로그인한 표)
string code();
const Hooks &told();
Later<void> blank(); // 서버에서 읽어 둔 것을 잊는다. 계정을 바꾸기 전에
Later<void> alive();

struct Person { string uid, name, tag; };
struct Bond { string id, uid; bool mine = false, ok = false; string key; }; // uid = 상대, mine = 내가 보낸 요청인지, ok = 친구인지
Later<string> ensureTag();
Later<Person> playerCard(string uid), findByTag(string tag);
Later<vector<Bond>> links();
Later<void> askLink(string uid), acceptLink(string id), cutLink(string id);
string proof(const string &key, const string &nonce, const string &uid);
} // namespace Cloud
