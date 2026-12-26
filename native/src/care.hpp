// 프로그램을 돌보는 일: 옛 프로그램의 기록 가져오기, 새 버전 받기, 지우기
#pragma once
#include "base.hpp"

namespace Care {
extern const char *VERSION;
/** 크롬 엔진으로 돌던 옛 프로그램이 적어 둔 것(이름, 설정, 전적, 계정)을 읽는다. 없으면 빈 것 */
Json old(const std::wstring &folder);
/** 받아 둔 새 버전이 있으면 바꿔 끼우고 새 프로그램을 켠다. true 면 이 프로그램은 바로 끝나야 한다 */
bool swap(const std::wstring &folder, void *one);
/** 새 버전이 있는지 뒤에서 보고 받아 둔다. 다 받으면 게임의 가닥에서 done 을 부른다 */
void look(const std::wstring &folder, std::function<void()> done);
/** 지우기: /uninstall 과 /remove. 다른 일로 켰으면 false */
bool remove(const std::wstring &line);
} // namespace Care
