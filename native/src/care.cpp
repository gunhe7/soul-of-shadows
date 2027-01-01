// 옛 프로그램의 기록 가져오기, 새 버전 받기, 지우기
#include "care.hpp"
#include <map>
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>

namespace Care {
using std::wstring;
const char *VERSION = "2.3.0"; // 내보낼 때마다 올린다 (tools/app/build.ps1 이 여기서 읽는다)
constexpr const wchar_t *TITLE = L"Soul of Shadows", *EXE = L"Soul of Shadows.exe", *PAK = L"game.pak", *KEY = L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SoulOfShadows";
static bool exists(const wstring &p) { return GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES; }
static vector<wstring> files(const wstring &dir, const wchar_t *what) {
  vector<wstring> l;
  WIN32_FIND_DATAW d;
  const HANDLE h = FindFirstFileW((dir + what).c_str(), &d);
  if (h == INVALID_HANDLE_VALUE) return l;
  do if (!(d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) l.push_back(dir + d.cFileName); while (FindNextFileW(h, &d));
  FindClose(h);
  return l;
}
/** 폴더와 그 안의 것을 모두 지운다. 이어 붙인 폴더(junction)는 따라 들어가지 않는다 */
static void wipe(const wstring &dir) {
  WIN32_FIND_DATAW d;
  const HANDLE h = FindFirstFileW((dir + L"\\*").c_str(), &d);
  if (h == INVALID_HANDLE_VALUE) return;
  do {
    const wstring n = d.cFileName, p = dir + L"\\" + n;
    if (n == L"." || n == L"..") continue;
    if (d.dwFileAttributes & FILE_ATTRIBUTE_READONLY) SetFileAttributesW(p.c_str(), FILE_ATTRIBUTE_NORMAL);
    if (!(d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) DeleteFileW(p.c_str());
    else if (d.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) RemoveDirectoryW(p.c_str());
    else wipe(p);
  } while (FindNextFileW(h, &d));
  FindClose(h), RemoveDirectoryW(dir.c_str());
}

// ------------------------------------------------ 옛 기록. 크롬의 localStorage 는 LevelDB 파일에 적혀 있다
struct Bytes { // 끝을 넘어 읽지 않는다
  const u8 *p, *end;
  bool bad = false;
  size_t left() const { return (size_t)(end - p); }
  u8 one() { if (p >= end) { bad = true; return 0; } return *p++; }
  u32 fixed(int n) { u32 v = 0; for (int i = 0; i < n; i++) v |= (u32)one() << (8 * i); return v; }
  uint64_t var() { uint64_t v = 0; for (int s = 0; s < 64; s += 7) { const u8 c = one(); v |= (uint64_t)(c & 127) << s; if (!(c & 128)) return v; } bad = true; return 0; }
  std::string_view take(uint64_t n) { if (n > left()) { bad = true; return {}; } const std::string_view s((const char *)p, (size_t)n); p += n; return s; }
};
struct Found { uint64_t seq = 0; bool there = false; string value; };
using All = std::map<string, Found>;
static void note(All &all, std::string_view key, uint64_t seq, bool there, std::string_view value) { Found &f = all[string(key)]; if (seq >= f.seq) f = {seq, there, string(value)}; }

/** 아직 표로 묶지 않은 것 (.log) */
static void readLog(const vector<u8> &d, All &all) {
  string whole;
  for (size_t block = 0; block < d.size(); block += 32768) {
    Bytes b{d.data() + block, d.data() + std::min(d.size(), block + 32768)};
    while (b.left() >= 7) {
      b.fixed(4);
      const u32 n = b.fixed(2);
      const u8 type = b.one();
      const auto part = b.take(n);
      if (b.bad || !type) break;
      if (type == 1 || type == 2) whole.clear();
      whole += part;
      if (type != 1 && type != 4) continue;
      Bytes w{(const u8 *)whole.data(), (const u8 *)whole.data() + whole.size()};
      uint64_t seq = w.fixed(4);
      seq |= (uint64_t)w.fixed(4) << 32;
      for (u32 k = w.fixed(4); k-- && !w.bad; seq++) {
        const bool put = w.one() == 1;
        const auto key = w.take(w.var());
        const auto value = put ? w.take(w.var()) : std::string_view();
        if (!w.bad) note(all, key, seq, put, value);
      }
    }
  }
}
static bool unsnap(std::string_view s, string &o) {
  Bytes b{(const u8 *)s.data(), (const u8 *)s.data() + s.size()};
  const uint64_t size = b.var();
  if (b.bad || size > 64 << 20) return false;
  while (b.left() && !b.bad) {
    const u8 t = b.one();
    size_t n = t >> 2, back = 0;
    if ((t & 3) == 0) {
      if (n >= 60) n = b.fixed((int)n - 59);
      o += b.take(n + 1);
      continue;
    }
    if ((t & 3) == 1) back = (size_t)(t >> 5) << 8 | b.one(), n = (n & 7) + 4; else back = b.fixed((t & 3) == 2 ? 2 : 4), n++;
    if (!back || back > o.size() || o.size() + n > size) return false;
    for (size_t i = 0; i < n; i++) o += o[o.size() - back];
  }
  return !b.bad && o.size() == size;
}
/** 표의 한 덩이를 읽어 열쇠와 값을 차례로 넘긴다 */
static void readBlock(const vector<u8> &d, uint64_t at, uint64_t size, const std::function<void(const string &, std::string_view)> &f) {
  if (at > d.size() || size + 5 > d.size() - at || size > 64 << 20) return;
  string s((const char *)&d[(size_t)at], (size_t)size), plain;
  if (d[(size_t)(at + size)] == 1) { if (!unsnap(s, plain)) return; s = std::move(plain); }
  if (s.size() < 4) return;
  u32 n;
  memcpy(&n, &s[s.size() - 4], 4);
  if (s.size() < 4 + (size_t)n * 4) return;
  Bytes b{(const u8 *)s.data(), (const u8 *)s.data() + s.size() - 4 - (size_t)n * 4};
  for (string key; b.left() && !b.bad;) {
    const uint64_t same = b.var(), more = b.var(), len = b.var();
    const auto tail = b.take(more), value = b.take(len);
    if (b.bad || same > key.size()) return;
    key.resize((size_t)same), key += tail, f(key, value);
  }
}
static void readTable(const vector<u8> &d, All &all) {
  if (d.size() < 48) return;
  Bytes foot{&d[d.size() - 48], &d[d.size() - 48] + 40};
  foot.var(), foot.var();
  const uint64_t at = foot.var(), size = foot.var();
  readBlock(d, at, size, [&](const string &, std::string_view v) {
    Bytes h{(const u8 *)v.data(), (const u8 *)v.data() + v.size()};
    const uint64_t a = h.var(), n = h.var();
    if (!h.bad) readBlock(d, a, n, [&](const string &key, std::string_view value) {
      if (key.size() < 8) return;
      uint64_t tail;
      memcpy(&tail, &key[key.size() - 8], 8);
      note(all, std::string_view(key).substr(0, key.size() - 8), tail >> 8, (tail & 255) == 1, value);
    });
  });
}
/** 크롬이 적은 글: 첫 바이트가 1 이면 한 바이트 글자, 0 이면 두 바이트 글자 */
static string words(std::string_view s) {
  if (s.empty()) return "";
  std::wstring w;
  if (s[0]) for (const char c : s.substr(1)) w += (wchar_t)(u8)c;
  else for (size_t i = 1; i + 1 < s.size(); i += 2) w += (wchar_t)((u8)s[i] | (u8)s[i + 1] << 8);
  string o((size_t)WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), nullptr, 0, nullptr, nullptr), 0);
  WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), o.data(), (int)o.size(), nullptr, nullptr);
  return o;
}
Json old(const wstring &folder) {
  const wstring dir = folder + L"data\\web\\EBWebView\\Default\\Local Storage\\leveldb\\";
  All all;
  for (const wstring &f : files(dir, L"*.ldb")) readTable(readFile(f), all);
  for (const wstring &f : files(dir, L"*.log")) readLog(readFile(f), all);
  const string home = string("_https://soul-of-shadows.example") + '\0', game = "soul-of-shadows-";
  Json out = Json::object();
  for (const auto &[key, f] : all) {
    if (!f.there || !key.starts_with(home)) continue;
    const string k = words(std::string_view(key).substr(home.size()));
    const string name = k == "shadows-account" ? "account" : k.starts_with(game) && k != "soul-of-shadows-cloud-dev" ? k.substr(game.size()) : "";
    if (!name.empty()) if (Json v = Json::parse(words(f.value)); v.kind != Json::Null) out.set(name, std::move(v));
  }
  if (!out.size()) return out;
  const auto memo = readFile(folder + L"data\\window.txt");
  int a[5]{};
  if (sscanf(string(memo.begin(), memo.end()).c_str(), "%d,%d,%d,%d,%d", a, a + 1, a + 2, a + 3, a + 4) == 5) {
    Json w = Json::object();
    w.set("full", a[0] == 1), w.set("x", a[1]), w.set("y", a[2]), w.set("w", a[3]), w.set("h", a[4]), out.set("window", w);
  }
  return out;
}

// ------------------------------------------------ 새 버전. 목록(app.json)의 버전이 높으면 게임이 창을 띄운다. 누르면 바뀐 파일만 next 폴더에 받고, 게임을 끝내며 바꿔 끼운 다음 새것을 켠다
static string site = "https://gunhe7.github.io/soul-of-shadows/app.json", from = "https://github.com/gunhe7/soul-of-shadows/releases/download/";
void trial(const string &s) { site = s + "app.json", from = s; }
bool start(const wstring &folder, void *one) {
  if (one) CloseHandle((HANDLE)one);
  STARTUPINFOW s{sizeof s};
  PROCESS_INFORMATION p{};
  const wstring mine = folder + EXE;
  wstring line = L"\"" + mine + L"\"";
  if (!CreateProcessW(mine.c_str(), line.data(), nullptr, nullptr, FALSE, 0, nullptr, folder.c_str(), &s, &p)) return false;
  AllowSetForegroundWindow(p.dwProcessId), CloseHandle(p.hThread), CloseHandle(p.hProcess);
  return true;
}
/** 다른 프로그램(백신 따위)이 잠깐 쥐고 있을 수 있어 조금 기다려 가며 옮긴다 */
static bool put(const wstring &a, const wstring &b) {
  for (int i = 0; i < 20; i++) { if (MoveFileExW(a.c_str(), b.c_str(), MOVEFILE_REPLACE_EXISTING)) return true; Sleep(100); }
  return false;
}
bool swap(const wstring &folder, void *one) {
  const wstring next = folder + L"next\\", mine = folder + EXE, was = folder + L"old.exe";
  DeleteFileW(was.c_str());
  if (!exists(next + L"ready")) return false;
  const bool fresh = exists(next + EXE);
  if (fresh) { // 켜져 있는 프로그램은 지울 수 없지만 이름은 바꿀 수 있다
    if (!put(mine, was)) return false;
    if (!put(next + EXE, mine)) { put(was, mine); return false; }
  }
  if (exists(next + PAK) && !put(next + PAK, folder + PAK)) { // 하나라도 못 바꾸면 모두 되돌린다. 다음에 켤 때 다시 한다
    if (fresh) put(mine, next + EXE), put(was, mine);
    return false;
  }
  wipe(folder + L"next");
  if (fresh) start(folder, one);
  return fresh;
}
static vector<int> parts(const string &v) { vector<int> n; for (const char *p = v.c_str(); *p;) { char *e; n.push_back((int)strtol(p, &e, 10)); p = e == p ? p + 1 : *e ? e + 1 : e; } return n; }
Later<std::optional<News>> ask(wstring folder) {
  string body;
  try { const Web::Reply r = co_await Web::fetch(site); if (r.status == 200) body = r.body; } catch (const Fail &) { /* 인터넷이 없으면 가진 것으로 한다 */ }
  const Json j = Json::parse(body);
  News n;
  n.version = j["version"].str;
  if (parts(n.version) < parts(VERSION)) co_return std::nullopt;
  static bool seen = false; // 가진 파일은 켤 때 한 번만 본다
  if ((n.altered = parts(n.version) == parts(VERSION)) && std::exchange(seen, true)) co_return std::nullopt;
  for (const Json &t : j["notes"].arr) if (n.notes.size() < 8 && !t.str.empty()) n.notes.push_back(t.str);
  for (const Json &f : j["files"].arr) {
    const string name = f["name"].str, url = f["url"].str, hash = f["sha256"].str;
    const wchar_t *to = name == "game.pak" ? PAK : name == "Soul of Shadows.exe" ? EXE : nullptr;
    if (!to || !url.starts_with(from) || hash.size() != 64) co_return std::nullopt; // 우리 것이 아니면 받지 않는다
    if (co_await Web::hash(folder + to) != hash) n.files.push_back({to, url, hash}), n.size += f["size"].n();
  }
  if (n.files.empty()) co_return std::nullopt;
  co_return n;
}
Later<bool> take(wstring folder, News n, std::shared_ptr<Web::Flow> flow) {
  const wstring next = folder + L"next\\", ready = next + L"ready";
  CreateDirectoryW(next.c_str(), nullptr), DeleteFileW(ready.c_str());
  for (const wchar_t *f : {EXE, PAK}) { bool want = false; for (const File &q : n.files) want |= q.to == f; if (!want) DeleteFileW((next + f).c_str()); } // 지난번에 받다 만 다른 버전의 것
  for (const File &f : n.files) if (!co_await Web::save(f.url, next + f.to, f.hash, flow) || flow->stop) co_return false;
  FILE *f = _wfopen(ready.c_str(), L"wb");
  co_return f && fclose(f) == 0;
}

// ------------------------------------------------ 지우기. 설치할 때 넣은 것만 지운다
static wstring value(const wchar_t *name) { wchar_t b[1024]; DWORD n = sizeof b; return RegGetValueW(HKEY_CURRENT_USER, KEY, name, RRF_RT_REG_SZ, nullptr, b, &n) == ERROR_SUCCESS ? b : L""; }
static bool same(const wstring &a, const wstring &b) { return CompareStringOrdinal(a.c_str(), -1, b.c_str(), -1, TRUE) == CSTR_EQUAL; }
/** 이 게임을 여는 바로 가기만 지운다 */
static void shortcuts(const wstring &exe) {
  for (const KNOWNFOLDERID &id : {FOLDERID_Desktop, FOLDERID_Programs}) {
    PWSTR p = nullptr;
    if (FAILED(SHGetKnownFolderPath(id, 0, nullptr, &p))) continue;
    const wstring dir = wstring(p) + L"\\";
    CoTaskMemFree(p);
    for (const wstring &f : files(dir, L"Soul of Shadows*.lnk")) {
      IShellLinkW *l = nullptr;
      IPersistFile *file = nullptr;
      wchar_t to[MAX_PATH * 2]{};
      if (SUCCEEDED(CoCreateInstance(CLSID_ShellLink, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&l)))) {
        if (SUCCEEDED(l->QueryInterface(IID_PPV_ARGS(&file)))) { if (SUCCEEDED(file->Load(f.c_str(), STGM_READ))) l->GetPath(to, (int)std::size(to), nullptr, SLGP_RAWPATH); file->Release(); }
        l->Release();
      }
      if (same(to, exe)) DeleteFileW(f.c_str());
    }
  }
}
static void erase(wstring dir) {
  while (!dir.empty() && dir.back() == L'\\') dir.pop_back();
  const wstring exe = dir + L"\\" + EXE;
  if (dir.size() < 4 || !exists(exe) || !exists(dir + L"\\" + PAK)) return;
  bool gone = false;
  for (int i = 0; i < 40 && !gone; i++) if (!(gone = DeleteFileW(exe.c_str()))) Sleep(250);
  if (!gone) { MessageBoxW(nullptr, L"게임이 켜져 있어 지우지 못했습니다. 게임을 끄고 다시 해 주세요.", TITLE, MB_ICONINFORMATION); return; }
  for (const wchar_t *f : {PAK, L"old.exe", L"licenses.txt"}) DeleteFileW((dir + L"\\" + f).c_str());
  wipe(dir + L"\\next"), shortcuts(exe);
  if (same(value(L"InstallLocation"), dir)) RegDeleteTreeW(HKEY_CURRENT_USER, KEY);
  if (exists(dir + L"\\data") && MessageBoxW(nullptr, L"저장한 이름, 설정, 전적도 지울까요?\n다시 설치해서 이어서 하려면 '아니요'를 누르세요.", TITLE, MB_YESNO | MB_ICONQUESTION | MB_DEFBUTTON2) == IDYES) wipe(dir + L"\\data");
  RemoveDirectoryW(dir.c_str()); // 비었을 때만 지워진다
  MessageBoxW(nullptr, L"Soul of Shadows를 지웠습니다.", TITLE, MB_ICONINFORMATION);
}
bool remove(const wstring &line) {
  if (line.starts_with(L"/remove \"") && line.back() == L'"') { erase(line.substr(9, line.size() - 10)); return true; }
  if (line != L"/uninstall") return false;
  if (MessageBoxW(nullptr, L"Soul of Shadows를 이 컴퓨터에서 지울까요?", TITLE, MB_YESNO | MB_ICONQUESTION) != IDYES) return true;
  wchar_t me[MAX_PATH * 4], tmp[MAX_PATH + 1]; // 켜져 있는 파일은 스스로를 지울 수 없어 사본이 지운다
  GetModuleFileNameW(nullptr, me, (DWORD)std::size(me)), GetTempPathW(MAX_PATH, tmp);
  const wstring from = me, dir = from.substr(0, from.find_last_of(L'\\')), copy = wstring(tmp) + L"SoulOfShadows-remove.exe";
  if (!CopyFileW(me, copy.c_str(), FALSE)) return true;
  STARTUPINFOW s{sizeof s};
  PROCESS_INFORMATION p{};
  wstring cmd = L"\"" + copy + L"\" /remove \"" + dir + L"\"";
  if (CreateProcessW(copy.c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, tmp, &s, &p)) CloseHandle(p.hThread), CloseHandle(p.hProcess);
  return true;
}
} // namespace Care
