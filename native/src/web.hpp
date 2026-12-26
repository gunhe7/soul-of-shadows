// 인터넷에 묻고 답을 받는 길: 웹 주소 부르기, 웹소켓, 해시와 무작위 값. 통신은 다른 가닥에서 하고 답은 게임의 가닥에서 받는다
#pragma once
#include "base.hpp"
#include "task.hpp"

namespace Web {
struct Reply { int status = 0; string body; };
/** 답을 받지 못하면 Fail("offline") */
Later<Reply> fetch(string url, std::optional<string> body = {}, vector<std::pair<string, string>> headers = {}, double ms = 12000);

/** 큰 파일을 곧바로 적는다. 다 받아 해시까지 맞으면 true. have 에 같은 것이 이미 있으면 받지 않는다 */
Later<bool> save(string url, std::wstring to, string sha256, std::wstring have);

struct Socket {
  std::function<void()> opened, closed; // closed 는 한 번만, 내가 닫으면 부르지 않는다
  std::function<void(const string &)> text;
  virtual ~Socket() = default;
  virtual void send(string s) = 0;
  virtual void close() = 0;
};
std::shared_ptr<Socket> socket(const string &url);

string sha256(std::string_view s); // 16진수
void luck(void *to, size_t n); // 짐작할 수 없는 무작위 값
string uuid();
/** 게임이 끝난다: 하던 통신을 모두 그친다 */
void close();
} // namespace Web
