// 새 버전 받기, 바꿔 끼우기, 지우기를 시험용 폴더에서 해 본다: care.exe <빈 폴더>
// 창은 띄우지 않고, 바탕화면과 시작 메뉴 대신 시험용 폴더를 쓴다
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <cstdio>
#include "../src/web.hpp"

static std::wstring at; // 시험용 폴더
static std::vector<std::wstring> said;
static int quiet(HWND, const wchar_t *t, const wchar_t *, UINT kind) { said.push_back(t); return kind & MB_YESNO ? (std::wstring(t).starts_with(L"저장한") && !getenv("CARE_ALL") ? IDNO : IDYES) : IDOK; }
static HRESULT links(REFKNOWNFOLDERID, DWORD, HANDLE, PWSTR *p) { const std::wstring d = getenv("CARE_LINKS") ? std::wstring(getenv("CARE_LINKS"), getenv("CARE_LINKS") + strlen(getenv("CARE_LINKS"))) : at; *p = (PWSTR)CoTaskMemAlloc((d.size() + 1) * 2); wcscpy(*p, d.c_str()); return S_OK; }
static string list;
static int asked = 0;
namespace Web {
static Later<Reply> fakeFetch(string) { const Later<Reply> r; r.ok({200, list}); return r; }
static Later<bool> fakeSave(string url, std::wstring to, string hash, std::wstring) {
  asked++;
  const Later<bool> r;
  const string body = "새 파일 " + url;
  FILE *f = _wfopen(to.c_str(), L"wb");
  if (url.ends_with(".exe")) { wchar_t me[1024]; fclose(f), GetModuleFileNameW(nullptr, me, 1024), CopyFileW(me, to.c_str(), FALSE); } else fwrite(body.data(), 1, body.size(), f), fclose(f);
  r.ok(hash[0] != 'f');
  return r;
}
} // namespace Web
#define MessageBoxW quiet
#define SHGetKnownFolderPath links
#define fetch fakeFetch
#define save fakeSave
#include "../src/care.cpp"
#undef MessageBoxW
#undef fetch
#undef save

static int bad = 0;
static void is(bool ok, const char *what) { printf("  %s  %s\n", ok ? "맞음" : "틀림", what), fflush(stdout), bad += !ok; }
static void put(const std::wstring &p, const char *t) { if (FILE *f = _wfopen(p.c_str(), L"wb")) fputs(t, f), fclose(f); }
static string text(const std::wstring &p) { const auto b = readFile(p); return {b.begin(), b.end()}; }
static bool wait(const std::function<bool()> &f, int ms = 8000) { for (int t = 0; t < ms; t += 20) { Jobs::drain(); if (f()) return true; Sleep(20); } return false; }
static string app(const char *version, const char *from, char mark) { const string h(64, mark); return string("{\"version\":\"") + version + "\",\"files\":[{\"name\":\"Soul of Shadows.exe\",\"url\":\"" + from + "v9/a.exe\",\"sha256\":\"" + h + "\"},{\"name\":\"game.pak\",\"url\":\"" + from + "v9/game.pak\",\"sha256\":\"" + h + "\"}]}"; }

int wmain(int n, wchar_t **a) {
  SetConsoleOutputCP(CP_UTF8), CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
  wchar_t me[1024];
  GetModuleFileNameW(nullptr, me, 1024);
  const std::wstring self = me, dir = self.substr(0, self.find_last_of(L'\\') + 1);
  if (n == 3 && std::wstring(a[1]) == L"/remove") { at = L"-"; Care::remove(L"/remove \"" + std::wstring(a[2]) + L"\""); return 0; }
  if (self.ends_with(Care::EXE)) { if (n == 2) { Care::remove(a[1]); return 0; } put(dir + L"started.txt", "켜졌다"); return 0; }
  if (n != 2) return puts("care.exe <빈 폴더>"), 1;
  at = std::wstring(a[1]) + L"\\";
  const std::wstring next = at + L"next\\", exe = at + Care::EXE;
  const auto fresh = [&] { CopyFileW(me, exe.c_str(), FALSE), put(at + L"game.pak", "옛 꾸러미"); };
  fresh();
  bool done = false;
  const auto look = [&](string l) { list = std::move(l), done = false, asked = 0, Care::look(at, [&] { done = true; }); wait([] { return false; }, 200); };

  look(app(Care::VERSION, Care::FROM, 'a')), is(!done && !asked, "같은 버전이면 받지 않는다");
  look(app("1.9.9", Care::FROM, 'a')), is(!done && !asked, "낮은 버전이면 받지 않는다");
  look("<html>404</html>"), is(!done && !asked, "목록이 이상하면 그대로 둔다");
  look(app("9.0.0", "https://example.com/", 'a')), is(!done && !asked && !Care::exists(next), "우리 주소가 아니면 받지 않는다");
  look(app("9.0.0", Care::FROM, 'f')), is(!done && !Care::exists(next), "해시가 틀리면 버린다");
  is(!Care::swap(at, nullptr) && text(at + L"game.pak") == "옛 꾸러미", "받아 둔 것이 없으면 바꾸지 않는다");
  look(app("10.0.0", Care::FROM, 'a')), is(done && asked == 2 && Care::exists(next + L"ready"), "높은 버전이면 받아 둔다");
  DeleteFileW((next + L"ready").c_str()), is(!Care::swap(at, nullptr) && text(at + L"game.pak") == "옛 꾸러미", "받다가 꺼진 것은 쓰지 않는다");
  put(next + L"ready", "");
  is(Care::swap(at, nullptr) && text(at + L"game.pak").starts_with("새 파일") && !Care::exists(at + L"next"), "다음에 켤 때 바꿔 끼운다");
  is(wait([&] { return Care::exists(at + L"started.txt"); }), "바꾼 프로그램이 이어서 켜진다");
  is(wait([&] { Care::swap(at, nullptr); return !Care::exists(at + L"old.exe"); }), "옛 프로그램은 다음에 치운다");

  // 지우기: 켜져 있는 프로그램이 사본을 남기고 끝나면 사본이 지운다
  CreateDirectoryW((at + L"data").c_str(), nullptr), put(at + L"data\\save.json", "{}"), put(at + L"남의 파일.txt", "그대로"), put(at + L"licenses.txt", "");
  const auto link = [&](const wchar_t *name, const std::wstring &to) {
    IShellLinkW *l = nullptr; IPersistFile *f = nullptr;
    CoCreateInstance(CLSID_ShellLink, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&l)), l->SetPath(to.c_str()), l->QueryInterface(IID_PPV_ARGS(&f)), f->Save((at + name).c_str(), TRUE), f->Release(), l->Release();
  };
  link(L"Soul of Shadows.lnk", exe), link(L"Soul of Shadows PC.lnk", L"C:\\Windows\\notepad.exe");
  Care::remove(L"/remove \"" + at + L"\"");
  is(!Care::exists(exe) && !Care::exists(at + L"game.pak") && !Care::exists(at + L"licenses.txt"), "넣은 것을 지운다");
  is(!Care::exists(at + L"Soul of Shadows.lnk") && Care::exists(at + L"Soul of Shadows PC.lnk"), "이 게임의 바로 가기만 지운다");
  is(Care::exists(at + L"data\\save.json") && Care::exists(at + L"남의 파일.txt"), "'아니요'면 기록을 남기고, 다른 파일은 건드리지 않는다");
  is(said.size() == 2 && said[1].find(L"지웠습니다") != std::wstring::npos, "끝나면 알린다");
  said.clear(), Care::remove(L"/remove \"" + at + L"\""), is(said.empty() && Care::exists(at + L"data\\save.json"), "게임이 없는 폴더는 건드리지 않는다");
  _putenv("CARE_ALL=1"), fresh();
  STARTUPINFOW s{sizeof s};
  PROCESS_INFORMATION p{};
  std::wstring cmd = L"\"" + exe + L"\" /uninstall";
  CreateProcessW(exe.c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, nullptr, &s, &p);
  is(wait([&] { return !Care::exists(at + L"data") && !Care::exists(exe); }, 15000) && Care::exists(at + L"남의 파일.txt"), "스스로를 지우고, '예'면 기록도 지운다");
  CloseHandle(p.hThread), CloseHandle(p.hProcess);

  // 실제로 받아 본다: 공개 주소의 작은 파일 하나
  const string site = "https://gunhe7.github.io/soul-of-shadows/manifest.webmanifest";
  string body, h;
  int got = -1;
  const Later<Web::Reply> r = Web::fetch(site);
  if (wait([&] { return r.done(); }, 9000) && !r.s->bad) body = r.s->v->body, h = Web::sha256(body);
  if (body.empty()) puts("  (인터넷이 없어 받기는 건너뜀)");
  else for (const string &want : {h, string(64, '0')}) {
    const Later<bool> w = Web::save(site, at + L"받은 것", want, at + L"없는 파일");
    wait([&] { return w.done(); }, 9000), got = w.done() && *w.s->v;
    is(want == h ? got == 1 && text(at + L"받은 것") == body : got == 0 && !Care::exists(at + L"받은 것"), want == h ? "받은 파일의 해시가 맞는다" : "해시가 다르면 남기지 않는다");
  }
  Web::close();
  printf("%s\n", bad ? "틀린 것이 있음" : "모두 맞음");
  return bad ? 1 : 0;
}
