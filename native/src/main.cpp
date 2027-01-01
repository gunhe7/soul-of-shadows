// 윈도우의 창: 키와 마우스를 받고, 모니터의 박자에 맞춰 장면과 메뉴를 그려 내보낸다
#include "pass.hpp"
#include "care.hpp"
#include "sanctum.hpp"
#include "game.hpp"
#include "panel.hpp"
#include "peer.hpp"
#include "play.hpp"
#include "render.hpp"
#include "web.hpp"
#include "window.hpp"
#include "../build/seal.hpp"
#include <commctrl.h>
#include <deque>
#include <dwmapi.h>
#include <dxgi1_2.h>
#include <imm.h>
#include <shellapi.h>
#include <windowsx.h>

void (*afterFrame)(double now) = nullptr; // 시험할 때 장면마다 부르는 것 (native/test/drive.cpp)
double laps[8];                           // 한 장면의 마디마다 든 시간의 합 (ms)
vector<Ui::Rect> painted;                 // 이번 장면에 다시 그린 자리
static void lap(int i) { static double was = 0; if (!afterFrame) return; const double t = nowMs(); if (i >= 0) laps[i] += t - was; was = t; }
static const wchar_t *TITLE = L"Soul of Shadows";
static std::wstring folder; // 프로그램이 있는 곳
static const char *trial = nullptr;  // 새 버전 받기를 시험할 때: 진짜 주소 대신 볼 곳
static double ratio = 1;
static int W = 0, H = 0;
static bool leaving = false, shown = false, sized = false, afresh = false;

// ------------------------------------------------ 창의 모습
static RECT room{}; // 창으로 볼 때의 자리
static void remember() {
  Json j = Json::object();
  j.set("full", Install::wide), j.set("x", (int)room.left), j.set("y", (int)room.top), j.set("w", (int)(room.right - room.left)), j.set("h", (int)(room.bottom - room.top)), Store::set("window", j);
}
/** 전체 화면은 모니터보다 한 줄 길게 놓는다. 꼭 맞게 놓으면 그래픽 드라이버가 화면을 통째로 차지해서, 켜질 때 모니터가 깜박이고 화면 캡처에는 멈춘 그림이 찍힌다 */
static void place(bool full) {
  if (afterFrame) { Install::wide = full; return; } // 시험하는 창은 화면 밖에 그대로 둔다
  const HWND w = Window::hwnd;
  if (full) {
    if (!Install::wide && shown) { WINDOWPLACEMENT p{sizeof p}; GetWindowPlacement(w, &p), GetWindowRect(w, &room); if (p.showCmd != SW_SHOWNORMAL) room = p.rcNormalPosition; }
    MONITORINFO m{sizeof m};
    GetMonitorInfoW(MonitorFromRect(&room, MONITOR_DEFAULTTONEAREST), &m);
    SetWindowLongPtrW(w, GWL_STYLE, WS_POPUP | (shown ? WS_VISIBLE : 0));
    SetWindowPos(w, HWND_TOP, m.rcMonitor.left, m.rcMonitor.top, m.rcMonitor.right - m.rcMonitor.left, m.rcMonitor.bottom - m.rcMonitor.top + 1, SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
  } else {
    SetWindowLongPtrW(w, GWL_STYLE, WS_OVERLAPPEDWINDOW | (shown ? WS_VISIBLE : 0));
    SetWindowPos(w, HWND_TOP, room.left, room.top, room.right - room.left, room.bottom - room.top, SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
  }
  Install::wide = full, Window::lift = full, sized = true;
}
namespace Install {
bool wide = false, focused = true;
void full(bool on) { if (on != wide) place(on), remember(); }
void link(const string &url) { if (!afterFrame && url.starts_with("https://")) ShellExecuteW(nullptr, L"open", std::wstring(url.begin(), url.end()).c_str(), nullptr, nullptr, SW_SHOWNORMAL); }
void quit() { if (leaving) return; leaving = true, App::leave(), Ui::after(200, [] { DestroyWindow(Window::hwnd); }); } // 상대에게 나간다는 말이 갈 틈을 준다
void again() { if (!leaving) afresh = true, quit(); }
/** 숨겨 두었던 창을 보인다. 첫 장면이 그려질 때까지 빈 창이 비치지 않게, 검게 칠한 다음에 가린 것을 걷는다 */
void show() {
  if (shown) return;
  const auto cloak = [](BOOL on) { DwmSetWindowAttribute(Window::hwnd, 13 /* DWMWA_CLOAK */, &on, sizeof on); };
  shown = true, cloak(TRUE), ShowWindow(Window::hwnd, SW_SHOW), SetForegroundWindow(Window::hwnd);
  glBindFramebuffer(GL_FRAMEBUFFER, 0), glClearColor(0, 0, 0, 1), glClear(GL_COLOR_BUFFER_BIT), Window::present(), DwmFlush(), cloak(FALSE);
}
void open() {
  const ElP b = el("div"), r = el("div", "row");
  r->append(button("btn red", "끝내기", quit)), r->append(button("btn stone", "계속하기", [] { Modal::close(); })), b->append(r);
  Modal::open("게임을 끝낼까요?", b, {.slim = true});
}

// 에임 감도를 바꿨을 때: 윈도우 커서를 가운데에 붙잡아 두고, 움직인 만큼에 감도를 곱해 게임의 커서를 옮긴다
static bool held = false;
static double gx = 0, gy = 0, speed = 1;
static POINT middle() { POINT p{W / 2, H / 2}; ClientToScreen(Window::hwnd, &p); return p; }
static void point() { $("#cursor")->style("transform", cat("translate(", fixed(gx, 1), "px, ", fixed(gy, 1), "px)")); }
void grip(bool on, double sens) {
  speed = sens;
  if (on == held) return;
  held = on, Ui::doc.body->on("grip", on);
  if (on) { gx = Ui::mouseX(), gy = Ui::mouseY(), point(); const POINT m = middle(); RECT r{m.x - 200, m.y - 200, m.x + 200, m.y + 200}; ClipCursor(&r), SetCursorPos(m.x, m.y), SetCursor(nullptr); }
  else { ClipCursor(nullptr); if (focused) { POINT p{(int)(gx * ratio), (int)(gy * ratio)}; ClientToScreen(Window::hwnd, &p), SetCursorPos(p.x, p.y); } }
}
} // namespace Install

// ------------------------------------------------ 커서와 말풍선
HCURSOR cursorOf(const string &css) {
  static std::unordered_map<string, HCURSOR> made;
  if (const auto f = made.find(css); f != made.end()) return f->second;
  HCURSOR &c = made[css];
  c = LoadCursorW(nullptr, IDC_ARROW);
  vector<string> url;
  for (size_t a = 0; (a = css.find("url(", a)) != string::npos;) { const size_t b = css.find(')', a); url.push_back(css.substr(a + 4, b - a - 4)), a = b; }
  if (url.empty()) return c = LoadCursorW(nullptr, css == "pointer" ? IDC_HAND : css == "text" ? IDC_IBEAM : css == "not-allowed" ? IDC_NO : IDC_ARROW);
  const bool big = ratio > 1.2 && url.size() > 1;
  int w = 0, h = 0, x = 0, y = 0;
  auto px = Draw::pixels(url[big], w, h);
  for (size_t i = 0; i + 3 < px.size(); i += 4) std::swap(px[i], px[i + 2]);
  const vector<u8> none((size_t)((w + 15) / 16 * 2) * h); // 빈 가림판
  sscanf(css.c_str() + css.rfind(')') + 1, "%d %d", &x, &y);
  BITMAPV5HEADER d{};
  d.bV5Size = sizeof d, d.bV5Width = w, d.bV5Height = -h, d.bV5Planes = 1, d.bV5BitCount = 32, d.bV5Compression = BI_BITFIELDS, d.bV5RedMask = 0xFF0000, d.bV5GreenMask = 0xFF00, d.bV5BlueMask = 0xFF, d.bV5AlphaMask = 0xFF000000; // 다른 차례로 넣으면 윈도우가 옮기면서 투명한 정도를 잃는다
  void *to = nullptr;
  const HDC dc = GetDC(nullptr);
  ICONINFO i{};
  i.fIcon = FALSE, i.xHotspot = x * (big ? 2 : 1), i.yHotspot = y * (big ? 2 : 1), i.hbmColor = CreateDIBSection(dc, (BITMAPINFO *)&d, DIB_RGB_COLORS, &to, nullptr, 0), i.hbmMask = CreateBitmap(w, h, 1, 1, none.data());
  ReleaseDC(nullptr, dc);
  if (to && (int)px.size() >= w * h * 4) { memcpy(to, px.data(), (size_t)w * h * 4); if (HCURSOR k = (HCURSOR)CreateIconIndirect(&i)) c = k; }
  DeleteObject(i.hbmColor), DeleteObject(i.hbmMask);
  return c;
}
static void showCursor() { SetCursor(Install::held ? nullptr : cursorOf(Ui::cursor())); }
/** title 이 적힌 것 위에 잠깐 머물면 윈도우의 말풍선을 띄운다 */
static void bubble(double now) {
  static HWND tip = nullptr;
  static string text;
  static double since = 0, x = 0, y = 0;
  static bool up = false;
  static std::wstring wide;
  El *e = Install::focused && !Ui::buttons() && !Install::held ? Ui::pick(Ui::mouseX(), Ui::mouseY()) : nullptr;
  while (e && e->attr("title").empty()) e = e->parent;
  const string t = e ? e->attr("title") : "";
  TTTOOLINFOW q{};
  q.cbSize = TTTOOLINFOW_V1_SIZE, q.uFlags = TTF_TRACK | TTF_ABSOLUTE, q.hwnd = Window::hwnd, q.uId = 1;
  if (t != text) { text = t, since = now; if (up) SendMessageW(tip, TTM_TRACKACTIVATE, FALSE, (LPARAM)&q), up = false; }
  if (x != Ui::mouseX() || y != Ui::mouseY()) { x = Ui::mouseX(), y = Ui::mouseY(); if (!up) since = now; }
  if (text.empty() || up || now - since < 500) return;
  wide.resize(MultiByteToWideChar(CP_UTF8, 0, text.data(), (int)text.size(), nullptr, 0)), MultiByteToWideChar(CP_UTF8, 0, text.data(), (int)text.size(), wide.data(), (int)wide.size());
  q.lpszText = wide.data();
  if (!tip) {
    tip = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TRANSPARENT, TOOLTIPS_CLASSW, nullptr, WS_POPUP | TTS_NOPREFIX | TTS_ALWAYSTIP, 0, 0, 0, 0, Window::hwnd, nullptr, GetModuleHandleW(nullptr), nullptr);
    SendMessageW(tip, TTM_SETMAXTIPWIDTH, 0, 400), SendMessageW(tip, TTM_ADDTOOLW, 0, (LPARAM)&q);
  } else SendMessageW(tip, TTM_UPDATETIPTEXTW, 0, (LPARAM)&q);
  POINT p;
  GetCursorPos(&p), SendMessageW(tip, TTM_TRACKPOSITION, 0, MAKELPARAM(p.x + 2, p.y + 21)), SendMessageW(tip, TTM_TRACKACTIVATE, TRUE, (LPARAM)&q), up = true;
}

// ------------------------------------------------ 키와 마우스
/** 자판의 자리 -> 웹의 이름. 한글 자판이든 영문 자판이든 같다 */
static string codeOf(LPARAM l) {
  const int s = l >> 16 & 0xFF;
  static const char *PLAIN[] = {"", "Escape", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal", "Backspace", "Tab", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Enter", "ControlLeft", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "Backquote", "ShiftLeft", "Backslash", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash", "ShiftRight", "NumpadMultiply", "AltLeft", "Space", "CapsLock", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "Pause", "ScrollLock", "Numpad7", "Numpad8", "Numpad9", "NumpadSubtract", "Numpad4", "Numpad5", "Numpad6", "NumpadAdd", "Numpad1", "Numpad2", "Numpad3", "Numpad0", "NumpadDecimal", "", "", "IntlBackslash", "F11", "F12"};
  if (l >> 24 & 1) switch (s) {
    case 0x1C: return "NumpadEnter"; case 0x1D: return "ControlRight"; case 0x35: return "NumpadDivide"; case 0x37: return "PrintScreen"; case 0x38: return "AltRight"; case 0x45: return "NumLock"; case 0x47: return "Home"; case 0x48: return "ArrowUp"; case 0x49: return "PageUp";
    case 0x4B: return "ArrowLeft"; case 0x4D: return "ArrowRight"; case 0x4F: return "End"; case 0x50: return "ArrowDown"; case 0x51: return "PageDown"; case 0x52: return "Insert"; case 0x53: return "Delete"; default: return "";
  }
  return s < (int)std::size(PLAIN) ? PLAIN[s] : "";
}
static bool down(int vk) { return GetKeyState(vk) < 0; }
static struct { bool any = false; double x = 0, y = 0; } moved; // 한 장면에 여러 번 움직여도 마지막 자리만 본다
static void flush() { if (moved.any) moved.any = false, Ui::moved(moved.x, moved.y); }
static void press(int b, LPARAM l, bool on, int clicks) {
  flush();
  double x = GET_X_LPARAM(l) / ratio, y = GET_Y_LPARAM(l) / ratio;
  if (Install::held) x = Install::gx, y = Install::gy;
  if (on) SetCapture(Window::hwnd), Ui::pressed(b, x, y, clicks); else Ui::released(b, x, y);
  if (!on && !Ui::buttons()) ReleaseCapture();
}
static void blur() {
  Install::focused = false, Install::grip(false, 1), moved.any = false, Ui::away();
  Event e;
  e.type = "blur", Ui::shout(e);
}
static void compose(LPARAM what) {
  const HIMC c = ImmGetContext(Window::hwnd);
  if (!c) return;
  const auto text = [&](DWORD k) { std::wstring s(std::max(0L, ImmGetCompositionStringW(c, k, nullptr, 0)) / 2, 0); ImmGetCompositionStringW(c, k, s.data(), (DWORD)s.size() * 2); return s; };
  if (what & GCS_RESULTSTR) Ui::typed(text(GCS_RESULTSTR));
  if (what & GCS_COMPSTR) Ui::composed(text(GCS_COMPSTR));
  double x, y, h;
  if (Ui::caret(x, y, h)) { CANDIDATEFORM f{0, CFS_CANDIDATEPOS, {(int)(x * ratio), (int)((y + h) * ratio)}, {}}; ImmSetCandidateWindow(c, &f); }
  ImmReleaseContext(Window::hwnd, c);
}
static void frame();
static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM l) {
  if (!App::ready && !shown) return DefWindowProcW(w, m, a, l);
  switch (m) {
    case WM_CLOSE: if (!App::ready || leaving) return DestroyWindow(w), 0; App::asking() ? Install::open() : Install::quit(); return 0;
    case WM_DESTROY: return PostQuitMessage(0), 0;
    case WM_ERASEBKGND: return 1;
    case WM_PAINT: ValidateRect(w, nullptr); return 0;
    case WM_SIZE: sized = true; return 0;
    case WM_DPICHANGED: { const RECT &r = *(RECT *)l; if (!Install::wide) SetWindowPos(w, nullptr, r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_NOZORDER | SWP_NOACTIVATE); sized = true; return 0; }
    case WM_GETMINMAXINFO: ((MINMAXINFO *)l)->ptMinTrackSize = {(LONG)(960 * ratio), (LONG)(600 * ratio)}; return 0;
    case WM_ENTERSIZEMOVE: SetTimer(w, 1, 15, nullptr); return 0; // 창을 끄는 동안에도 게임이 이어진다
    case WM_EXITSIZEMOVE: KillTimer(w, 1); if (!Install::wide) GetWindowRect(w, &room), remember(); return 0;
    case WM_TIMER: if (a == 1) frame(); return 0;
    case WM_SETFOCUS: Install::focused = true; return 0;
    case WM_KILLFOCUS: blur(); return 0;
    case WM_SETCURSOR: if (LOWORD(l) != HTCLIENT) break; showCursor(); return TRUE;
    case WM_MOUSEMOVE:
      if (Install::held) {
        POINT p, c = Install::middle();
        GetCursorPos(&p);
        if (p.x == c.x && p.y == c.y) return 0;
        Install::gx = clampd(Install::gx + (p.x - c.x) / ratio * Install::speed, 0, Ui::doc.w - 1), Install::gy = clampd(Install::gy + (p.y - c.y) / ratio * Install::speed, 0, Ui::doc.h - 1);
        SetCursorPos(c.x, c.y), moved = {true, Install::gx, Install::gy}, Install::point();
        return 0;
      }
      moved = {true, GET_X_LPARAM(l) / ratio, GET_Y_LPARAM(l) / ratio};
      { TRACKMOUSEEVENT t{sizeof t, TME_LEAVE, w, 0}; TrackMouseEvent(&t); }
      return 0;
    case WM_MOUSELEAVE: moved.any = false; if (!Ui::buttons() && !Install::held) Ui::away(); return 0;
    case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK: press(0, l, true, m == WM_LBUTTONDBLCLK ? 2 : 1); return 0;
    case WM_RBUTTONDOWN: case WM_RBUTTONDBLCLK: press(2, l, true, 1); return 0;
    case WM_MBUTTONDOWN: case WM_MBUTTONDBLCLK: press(1, l, true, 1); return 0;
    case WM_LBUTTONUP: press(0, l, false, 1); return 0;
    case WM_RBUTTONUP: press(2, l, false, 1); return 0;
    case WM_MBUTTONUP: press(1, l, false, 1); return 0;
    case WM_CAPTURECHANGED: return 0;
    case WM_MOUSEWHEEL: flush(), Ui::turned(-GET_WHEEL_DELTA_WPARAM(a) / 120.0 * 100); return 0;
    case WM_KEYDOWN: case WM_SYSKEYDOWN: {
      if (a == VK_PROCESSKEY) break; // 한글을 짓는 키
      const string c = codeOf(l);
      const bool again = l >> 30 & 1;
      if (c == "F4" && m == WM_SYSKEYDOWN) break;
      if (c == "F11") { if (!again) Install::full(!Install::wide); return 0; }
      flush();
      if (!c.empty()) Ui::keyed(true, c, again, down(VK_SHIFT), down(VK_CONTROL), down(VK_MENU));
      return 0;
    }
    case WM_KEYUP: case WM_SYSKEYUP: { const string c = codeOf(l); if (!c.empty()) Ui::keyed(false, c, false, down(VK_SHIFT), down(VK_CONTROL), down(VK_MENU)); return 0; }
    case WM_CHAR: if (a >= 32 && a != 127) Ui::typed(std::wstring(1, (wchar_t)a)); return 0;
    case WM_SYSCHAR: return 0;
    case WM_SYSCOMMAND: if ((a & 0xFFF0) == SC_KEYMENU || (a & 0xFFF0) == SC_SCREENSAVE || (a & 0xFFF0) == SC_MONITORPOWER) return 0; break;
    case WM_IME_SETCONTEXT: return DefWindowProcW(w, m, a, l & ~ISC_SHOWUICOMPOSITIONWINDOW);
    case WM_IME_STARTCOMPOSITION: return 0;
    case WM_IME_COMPOSITION: compose(l); return 0;
    case WM_IME_ENDCOMPOSITION: Ui::composed(L""); return 0;
  }
  return DefWindowProcW(w, m, a, l);
}

// ------------------------------------------------ 모니터의 박자
// 프레임 제한 '자동': 모니터 신호 n 번에 한 장을 그린다(n = 4/3 이면 네 번에 세 장). 그래픽 장치를 꽉 채워 돌리면 조금만 무거워져도 끊기므로, 대전은 1초에 165장, 홈은 125장까지만 그린다.
// 그래도 밀리면 한 단계 늦추고, 한동안 밀리지 않으면 다시 당겨 본다. 당겼다가 곧 밀리면 다음에는 두 배 오래 기다린다
static struct { const void *at = nullptr; bool prep = false; double n = 1, tick = 17; vector<double> gaps; double was = 0, drawn = 0, phase = 0, sum = 0; int count = 0; double late = 0; int bad = 0; double calm = 0, hold = 12000, tried = 0; } beat;
static Ref<IDXGIOutput> screen;
static double period = 16; // 모니터가 스스로 밝힌 주기 (ms)
static void findScreen() {
  Ref<IDXGIFactory1> f;
  screen = nullptr;
  const HMONITOR want = afterFrame ? MonitorFromPoint({0, 0}, MONITOR_DEFAULTTOPRIMARY) : MonitorFromWindow(Window::hwnd, MONITOR_DEFAULTTONEAREST);
  MONITORINFOEXW info{};
  info.cbSize = sizeof info;
  DEVMODEW mode{};
  mode.dmSize = sizeof mode;
  if (GetMonitorInfoW(want, &info) && EnumDisplaySettingsW(info.szDevice, ENUM_CURRENT_SETTINGS, &mode) && mode.dmDisplayFrequency > 20) period = 1000.0 / mode.dmDisplayFrequency;
  if (FAILED(CreateDXGIFactory1(__uuidof(IDXGIFactory1), (void **)f.out()))) return;
  Ref<IDXGIAdapter1> a;
  for (UINT i = 0; f->EnumAdapters1(i, a.out()) == S_OK; i++) { Ref<IDXGIOutput> o; for (UINT k = 0; a->EnumOutputs(k, o.out()) == S_OK; k++) { DXGI_OUTPUT_DESC d; if (SUCCEEDED(o->GetDesc(&d)) && d.Monitor == want) { screen = o; return; } } }
}
static void vblank() {
  static double was = 0;
  static int quick = 0;
  static const HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, 2 /* HIGH_RESOLUTION */, TIMER_ALL_ACCESS);
  const double from = nowMs();
  if (!screen || FAILED(screen->WaitForVBlank())) DwmFlush();
  quick = nowMs() - from < 0.05 ? std::min(quick + 1, 20) : std::max(quick - 4, 0);
  if (const double left = was + period - nowMs(); quick > 9 && left > 0.2) { // 모니터가 꺼져 있으면 기다리지 않고 바로 돌아온다. 그때는 시계로 박자를 맞춘다
    LARGE_INTEGER t;
    t.QuadPart = -(LONGLONG)(left * 10000);
    if (timer && SetWaitableTimer(timer, &t, 0, nullptr, nullptr, FALSE)) WaitForSingleObject(timer, 50); else Sleep((DWORD)left);
  }
  was = nowMs();
}
static vector<double> paces() {
  vector<double> s;
  for (const double n : {1.0, 4 / 3.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0}) if (n * beat.tick >= (App::fighting() ? 6 : 8) - 0.3 && n * beat.tick < 17.5) s.push_back(n);
  if (s.empty()) s.push_back(1);
  return s;
}
/** 아무것도 그리지 않는 동안 모니터의 주기를 잰다 */
static void findBeat() {
  vector<double> g;
  vblank();
  for (double was = nowMs(); g.size() < 11;) { vblank(); const double t = nowMs(); g.push_back(t - was), was = t; }
  std::sort(g.begin(), g.end()), beat.tick = std::max(clampd(g[5], 2, 17), period * 0.98), beat.was = nowMs();
}
static bool onBeat(double t) {
  const double gap = t - beat.was;
  auto list = paces();
  const bool prep = App::match && App::match->v && App::match->v->ph == "prep";
  if (beat.at != App::fighting() || beat.prep != prep) beat.at = App::fighting(), beat.prep = prep, beat.n = list[0], beat.sum = 0, beat.count = 0, beat.late = 0, beat.bad = 0, beat.calm = 0, beat.hold = 12000, beat.tried = 0; // 홈, 준비, 대전은 무게가 다르므로 새로 고른다
  beat.was = t;
  if (gap > 1 && gap < 60 && (beat.gaps.push_back(gap), beat.gaps.size() >= 90)) { // 매번 그리면서 밀리는 동안에는 주기가 실제보다 길게 재어지므로, 짧아졌을 때만 믿는다
    std::sort(beat.gaps.begin(), beat.gaps.end());
    if (const double g = std::max(beat.gaps[18], period * 0.98); g < beat.tick || beat.n > 1) beat.tick = g;
    beat.gaps.clear();
  }
  const double tick = beat.tick, ms = t - beat.drawn;
  int i = -1;
  for (int k = 0; k < (int)list.size(); k++) if (list[k] == beat.n) i = k;
  if (i < 0) { i = (int)list.size() - 1; for (int k = i; k >= 0; k--) if (list[k] > beat.n) i = k; beat.n = list[i]; } // 주기를 새로 재어 단계가 달라졌을 때
  beat.phase += std::max(1.0, jround(gap / tick));
  if (beat.phase < beat.n - 0.01) return false;
  beat.phase = std::min(beat.phase - beat.n, 1.0), beat.drawn = t;
  if (ms > 90) return true; // 화면을 옮기거나 창이 가려졌던 것
  const double cost = std::min(ms, 3 * beat.n * tick); // 한 번 길게 멈춘 것은 장면 수를 낮춘다고 나아지지 않으므로 조금만 친다
  beat.sum += cost, beat.count++, beat.late += ms > ceil(beat.n - 0.01) * tick + std::max(4.0, tick * 0.6) ? cost : 0;
  if (beat.sum < 1000) return true;
  const double bad = std::max(beat.late / beat.sum, 0.9 - beat.count * beat.n * tick / beat.sum); // 늦은 장면이 차지한 몫과, 그리지 못한 장면의 몫 가운데 큰 것
  beat.bad = bad > 0.12 ? beat.bad + 1 : 0; // 한 번 버벅인 것은 넘기고, 이어서 밀릴 때만 늦춘다
  beat.calm = bad < 0.05 ? beat.calm + beat.sum : 0, beat.tried -= beat.sum, beat.sum = beat.late = beat.count = 0;
  if (beat.bad > 1 && i < (int)list.size() - 1) beat.n = list[i + 1], beat.bad = 0, beat.calm = 0, beat.hold = beat.tried > 0 ? std::min(beat.hold * 2, 600000.0) : 12000;
  else if (beat.calm > beat.hold && i > 0) beat.n = list[i - 1], beat.calm = 0, beat.tried = 6000;
  return true;
}
void pulse(double &n, double &tick, double &gap) { n = beat.n, tick = beat.tick, gap = beat.gaps.empty() ? 0 : beat.gaps.back(); }
double App::wish() { return std::max(gfx.cap > 0 ? 1000.0 / gfx.cap : gfx.cap ? beat.n * beat.tick : 0, 16.0); }

// ------------------------------------------------ 그려서 내보내기
Glass ui;                 // 메뉴의 판
static std::deque<Glass> above; // OpenGL 이 그린 그림판(대장간, 상점)이 있으면 그 위의 메뉴는 여기에
/** 메뉴를 칠할 판들. 앞의 것은 그림판의 뒤에, 다음 것은 그 앞에 놓인다 */
vector<Glass *> pages(size_t n) {
  vector<Glass *> v{&ui};
  while (above.size() < n) above.emplace_back();
  for (size_t i = 0; i < n; i++) { if (above[i].w != W || above[i].h != H) above[i].mine(), above[i].size(W, H); v.push_back(&above[i]); }
  return v;
}
void ink(const vector<Ui::Rect> &at) {
  const auto to = pages(Ui::split().size());
  vector<ID2D1Bitmap1 *> b;
  for (Glass *g : to) g->mine(), b.push_back(g->bmp.get());
  for (const ElP &e : Ui::doc.panes) if (!e->apart && e->shown) if (Glass *g = Glass::of(e->glass)) g->mine(); // 메뉴에 섞어 그리는 그림판
  Ui::paint(b, at);
  vector<Ui::Rect> dots; // 화면의 점으로
  for (const Ui::Rect &r : at) dots.push_back({r.x * ratio, r.y * ratio, r.w * ratio, r.h * ratio});
  for (Glass *g : to) g->theirs(dots);
}
static Glass veil;        // 장면 위 글자의 판
static Board words;       // 장면 위에 쓰는 글자 (웹의 #over)
static struct { Tex t; GLuint f = 0; } still, fog; // still: 장면을 따로 남겨 둘 때 (뒤를 흐리게 하는 창이 떴거나, 장면이 멈춰 있을 때). fog: 흐릴 그림 (장면과 그 위의 글자)
static double haze = 0;
static void resize() {
  RECT r;
  GetClientRect(Window::hwnd, &r), r.bottom -= Window::lift;
  sized = false;
  if (r.right < 8 || r.bottom < 8) return;
  const char *fake = afterFrame ? getenv("SOUL_DPI") : nullptr; // 시험할 때만: 화면 배율을 흉내 낸다
  const double k = fake ? atof(fake) : GetDpiForWindow(Window::hwnd) / 96.0;
  if (r.right == W && r.bottom == H && k == ratio) return;
  if (k != ratio) Ui::doc.mediaDirty = true; // 배율이 바뀌면 테두리의 두께부터 다시 잰다
  W = r.right, H = r.bottom, ratio = Ui::doc.ratio = View::ratio = k;
  R::size(W / k, H / k, k), Ui::size(W / k, H / k);
  ui.mine(), ui.size(W, H), veil.mine(), veil.size(W, H), words.onto(veil.bmp.get());
  for (auto *q : {&still, &fog}) {
    if (q->f) glDeleteFramebuffers(1, &q->f), glDeleteTextures(1, &q->t.id);
    q->t = makeTex(W, H, GL_RGBA8, GL_RGBA, GL_UNSIGNED_BYTE), q->f = makeFbo({q->t.id});
  }
  ui.mine(), Draw::context()->Flush();
  Ui::doc.stains = {{0, 0, W / k, H / k}};
  Forge::size(), findScreen();
}
static bool busy = false;
static void frame() {
  if (busy) return; // 창을 끄는 동안의 타이머
  busy = true;
  if (sized) resize();
  const double now = nowMs();
  lap(-1), flush(), Jobs::drain(), Ui::pulse(now);
  const bool keep = haze > 0 || App::paused();
  View::target = keep ? still.f : 0;
  veil.mine(), lap(0);
  Jobs::safely([&] { App::frame(now); }), lap(1), words.done(), Jobs::drain();
  Forge::frame(now), Desk::frame(now), Stand::frame(now), lap(2);
  Ui::tick(now / 1000), Ui::settle(), lap(3);
  const auto &panes = Ui::split();
  haze = Ui::haze();
  if (haze > 0) for (Ui::Rect &r : Ui::doc.stains) r = {r.x - haze * 3, r.y - haze * 3, r.w + haze * 6, r.h + haze * 6}; // 흐려진 뒤쪽은 둘레로 번진다
  // 메뉴를 고칠 때마다 그래픽카드를 기다린다. 싸우는 동안 점수판이 깜빡이는 것처럼 줄곧 바뀌는 곳은 1초에 예순 번 남짓이면 충분하니, 장면이 그보다 자주 나올 때는 모아 두었다가 그린다
  static double inked = 0;
  const bool later = App::fighting() && !App::paused() && haze <= 0 && panes.empty() && now - inked < 13;
  if (afterFrame) painted = later ? vector<Ui::Rect>{} : Ui::doc.stains;
  if (!later && !Ui::doc.stains.empty()) { const auto at = std::move(Ui::doc.stains); Ui::doc.stains.clear(), ink(at), inked = now; }
  lap(4), veil.theirs({{0, 0, (double)W, (double)H}});
  const El &over = *$("#over");
  const bool said = over.shown && over.l().opacity > 0;
  if (keep) {
    const GLuint to = haze > 0 ? fog.f : 0;
    const int up = to ? 0 : Window::lift;
    glBindFramebuffer(GL_READ_FRAMEBUFFER, still.f), glBindFramebuffer(GL_DRAW_FRAMEBUFFER, to), glBlitFramebuffer(0, 0, W, H, 0, up, W, H + up, GL_COLOR_BUFFER_BIT, GL_NEAREST);
    if (to) glBindFramebuffer(GL_FRAMEBUFFER, to), glViewport(0, 0, W, H), said ? Panel::lay(veil.tex, over.l().opacity) : void(), Panel::haze(fog.t.id, W, H, haze * ratio, Window::lift);
  }
  glBindFramebuffer(GL_FRAMEBUFFER, 0), glViewport(0, Window::lift, W, H);
  if (Window::lift) glEnable(GL_SCISSOR_TEST), glScissor(0, 0, W, Window::lift), glClearColor(0, 0, 0, 1), glClear(GL_COLOR_BUFFER_BIT), glDisable(GL_SCISSOR_TEST); // 모니터 아래로 나간 줄
  if (said && !(keep && haze > 0)) Panel::lay(veil.tex, over.l().opacity);
  Panel::lay(ui.tex);
  for (size_t i = 0; i < panes.size(); i++) { // 그림판과 그 위의 메뉴
    const El &e = *panes[i];
    const Ui::Rect r = Ui::snapped(e);
    if (Glass *g = Glass::of(e.glass)) g->theirs({{0, 0, (double)g->w, (double)g->h}});
    if (e.l().opacity > 0) Panel::hang(e.glass, {jround(r.x * ratio), jround(r.y * ratio), jround(r.w * ratio), jround(r.h * ratio)}, H, e.l().opacity, e.upright);
    Panel::lay(above[i].tex);
  }
  lap(5);
  if (afterFrame) afterFrame(now), lap(-1);
  Window::present(), lap(6);
  static string cur;
  if (Ui::cursor() != cur) { cur = Ui::cursor(); POINT p; GetCursorPos(&p); if (WindowFromPoint(p) == Window::hwnd && ScreenToClient(Window::hwnd, &p) && p.x >= 0 && p.y >= 0 && p.x < W && p.y < H) showCursor(); }
  bubble(now);
  static bool typing = true;
  if (Ui::hangul() != typing) { typing = Ui::hangul(); if (typing) ImmAssociateContextEx(Window::hwnd, nullptr, IACE_DEFAULT); else ImmAssociateContext(Window::hwnd, nullptr); } // 글을 쓰지 않을 때는 한글 자판이어도 키가 그대로 온다
  busy = false;
}
/** 창이 가려져 있는 동안: 그리지 않고, 방장의 계산과 온라인만 잇는다 */
static void rest() { Jobs::drain(), Ui::pulse(nowMs()), App::behind(), MsgWaitForMultipleObjects(0, nullptr, FALSE, 50, QS_ALLINPUT); }

/** 시험할 때는 화면 밖에 창을 놓아, 쓰는 사람을 가리지 않는다 */
static void testing() {
  int w = 1920, h = 1080;
  if (const char *s = getenv("SOUL_SIZE")) sscanf(s, "%dx%d", &w, &h);
  SetWindowLongPtrW(Window::hwnd, GWL_STYLE, WS_POPUP), SetWindowLongPtrW(Window::hwnd, GWL_EXSTYLE, WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW);
  if (getenv("SOUL_LIFT")) Window::lift = 1; // 전체 화면처럼 한 줄 긴 창
  SetWindowPos(Window::hwnd, HWND_BOTTOM, GetSystemMetrics(SM_XVIRTUALSCREEN) - w - 200, 0, w, h + Window::lift, SWP_FRAMECHANGED | SWP_NOACTIVATE), ShowWindow(Window::hwnd, SW_SHOWNOACTIVATE);
}
static int run() {
  static Pack pack; // 다른 가닥들도 본다
  if (!pack.open(folder + L"game.pak")) throw std::runtime_error("게임 파일(game.pak)이 없습니다.");
  std::future<bool> whole; // 꾸러미가 원래 것인지 다른 가닥에서 본다
  if (!afterFrame || getenv("SOUL_SEAL")) whole = std::async(std::launch::async, [] { return Web::sha256({(const char *)pack.file.data(), pack.file.size()}) == SEAL_PAK; });
  // 오래 걸리는 것은 여러 가닥에서 한꺼번에: 소리, D3D 장치, 모형을 푸는 일
  Sound::init(pack), Draw::ahead(), Forge::ahead(pack), pack.ahead([](const string &n) { return !n.starts_with("img/") && !n.starts_with("snd/"); });
  const bool first = GetFileAttributesW((folder + L"data\\save.json").c_str()) == INVALID_FILE_ATTRIBUTES;
  Store::open(folder + L"data\\save.json");
  if (first) for (const auto &[k, v] : Care::old(folder).obj) Store::set(k, v); // 크롬 엔진으로 돌던 옛 프로그램에서 이어 간다
  const Json &m = Store::get("window");
  RECT area;
  SystemParametersInfoW(SPI_GETWORKAREA, 0, &area, 0);
  const int aw = area.right - area.left, ah = area.bottom - area.top, cx = std::min(aw * 4 / 5, ah * 4 / 5 * 16 / 9), cy = cx * 9 / 16;
  room = {area.left + (aw - cx) / 2, area.top + (ah - cy) / 2, area.left + (aw + cx) / 2, area.top + (ah + cy) / 2};
  if (const RECT r{m["x"].i(), m["y"].i(), m["x"].i() + m["w"].i(), m["y"].i() + m["h"].i()}; m["w"].i() >= 960 && m["h"].i() >= 600 && MonitorFromRect(&r, MONITOR_DEFAULTTONULL)) room = r; // 지난번의 자리
  Window::open(TITLE, 1280, 720, true, proc);
  Ui::window = Window::hwnd;
  const BOOL dark = TRUE;
  DwmSetWindowAttribute(Window::hwnd, 20, &dark, sizeof dark);
  if (afterFrame) testing(), shown = true;
  else place(m["full"].n(1) != 0); // 창은 시작 로고를 그릴 수 있을 때 보인다 (Install::show)
  Ui::Text::open(pack);
  if (!Draw::open(pack, (const char *)glGetString(GL_VENDOR))) throw std::runtime_error("메뉴를 그릴 장치를 열지 못했습니다.");
  Panel::init(pack), R::init(pack), Sanctum::init(pack);
  D.load(pack.json("data.json")), A.load(pack.json("art.json")), Menus = pack.json("ui.json");
  for (const char *f : {"style", "guide", "social", "rank", "cursor"}) { const auto d = pack.get(cat("css/", f, ".css")); Ui::sheet({(const char *)d.data(), d.size()}); }
  Ui::doc.html = Ui::make("html", Forge::on ? "forge-on" : "");
  for (const ElP &e : Ui::parse(Menus["BODY"].str)) if (e->tag == "body") Ui::doc.body = e, Ui::doc.html->append(e);
  Ui::doc.html->style("background", "transparent"), Ui::doc.body->style("background", "transparent"); // 메뉴의 판 뒤에는 장면이 보인다
  Ui::doc.mediaDirty = true;
  Jobs::wake = [] { PostMessageW(Window::hwnd, WM_NULL, 0, 0); };
  resize(), View::init(&words, App::scene);
  Window::vsync(1), findBeat();
  App::boot();
  if (!afterFrame || trial) App::updates(folder);
  double due = 0;
  for (MSG msg;;) {
    if (whole.valid() && whole.wait_for(std::chrono::seconds(0)) == std::future_status::ready && !whole.get()) throw std::runtime_error("게임 파일(game.pak)이 원래 것과 다릅니다.");
    while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) { if (msg.message == WM_QUIT) return Install::wide ? 0 : 0; TranslateMessage(&msg), DispatchMessageW(&msg); }
    const bool low = IsIconic(Window::hwnd);
    Sound::hidden(low);
    if (low) { rest(); continue; }
    vblank();
    const double t = nowMs();
    if (App::gfx.cap < 0) { if (!onBeat(t)) continue; }
    else if (App::gfx.cap) { if (t < due - 1) continue; due = std::max(due + 1000.0 / App::gfx.cap, t); }
    static int bad = 0;
    try { frame(), bad = 0; } catch (const std::exception &e) { if (busy = false, ++bad > 60) throw; Jobs::slip(e.what()); }
  }
}
// ------------------------------------------------ 말썽을 적어 둔다: data\\error.txt. 줄마다 때, 버전, 까닭, 그때 지나던 곳(프로그램 처음부터의 거리)
static struct { void *at[24]; int n = 0; } trail;
static string steps() {
  static const auto base = (uintptr_t)GetModuleHandleW(nullptr);
  static const auto size = ((IMAGE_NT_HEADERS *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew))->OptionalHeader.SizeOfImage;
  string s;
  for (int i = 0; i < trail.n; i++) if (const uintptr_t a = (uintptr_t)trail.at[i]; a > base && a < base + size) { char b[24]; snprintf(b, sizeof b, " %llx", (unsigned long long)(a - base)); s += b; }
  return s;
}
static LONG CALLBACK thrown(EXCEPTION_POINTERS *p) { if (p->ExceptionRecord->ExceptionCode == 0xE06D7363) trail.n = RtlCaptureStackBackTrace(0, 24, trail.at, nullptr); return EXCEPTION_CONTINUE_SEARCH; }
static void slipped(const char *what) {
  static string last;
  static int same = 0;
  const string where = steps();
  if (afterFrame) fprintf(stderr, "말썽! %s%s\n", what, where.c_str()), fflush(stderr);
  if (last == what + where && ++same > 3) return; // 같은 것이 되풀이되면 몇 번만
  if (last != what + where) last = what + where, same = 0;
  const std::wstring to = folder + L"data\\error.txt";
  WIN32_FILE_ATTRIBUTE_DATA a{};
  if (GetFileAttributesExW(to.c_str(), GetFileExInfoStandard, &a) && a.nFileSizeLow > 100000) DeleteFileW(to.c_str());
  SYSTEMTIME t;
  GetLocalTime(&t);
  if (FILE *f = _wfopen(to.c_str(), L"ab")) fprintf(f, "%04d-%02d-%02d %02d:%02d:%02d %s %s |%s\r\n", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, Care::VERSION, what, where.c_str()), fclose(f);
}
static LONG WINAPI fell(EXCEPTION_POINTERS *p) {
  char b[60];
  snprintf(b, sizeof b, "0x%08lx", p->ExceptionRecord->ExceptionCode);
  trail.n = RtlCaptureStackBackTrace(0, 23, trail.at + 1, nullptr) + 1, trail.at[0] = p->ExceptionRecord->ExceptionAddress, slipped(b);
  if (!afterFrame) MessageBoxW(nullptr, L"게임에 문제가 생겨 닫습니다. 다시 열어 주세요.", TITLE, MB_ICONERROR | MB_TOPMOST);
  ExitProcess(3);
}
/** 켜져 있는 게임의 창을 앞으로 가져온다 */
static void raise() { if (HWND w = FindWindowW(nullptr, TITLE)) { if (IsIconic(w)) ShowWindow(w, SW_RESTORE); SetForegroundWindow(w); } }
int WINAPI wWinMain(HINSTANCE, HINSTANCE, PWSTR line, int) {
  if (line && *line && !afterFrame) { CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED); if (Care::remove(line)) return 0; }
  if (!afterFrame && !Pass::good(line ? line : L"")) { // SHADOW.net 을 거치지 않고 직접 켰다. 이미 하고 있었으면 그 창으로, 아니면 SHADOW.net 으로 간다
    if (const HANDLE on = OpenMutexW(SYNCHRONIZE, FALSE, L"SoulOfShadows.Game")) CloseHandle(on), raise(); else Pass::away();
    return 0;
  }
  const HANDLE one = CreateMutexW(nullptr, TRUE, L"SoulOfShadows.Game");
  if (GetLastError() == ERROR_ALREADY_EXISTS && !afterFrame) { raise(); return 0; }
  wchar_t me[MAX_PATH * 4];
  GetModuleFileNameW(nullptr, me, (DWORD)std::size(me));
  folder = me, folder.resize(folder.find_last_of(L'\\') + 1);
  if (afterFrame && (trial = getenv("SOUL_NEWS"))) Care::trial(trial);
  if ((!afterFrame || trial) && Care::swap(folder, one)) return 0;
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED), CreateDirectoryW((folder + L"data").c_str(), nullptr);
  Jobs::slip = slipped, AddVectoredExceptionHandler(1, thrown), SetUnhandledExceptionFilter(fell);
  int out = 0;
  try { out = run(); } catch (const std::exception &e) {
    slipped((shown && App::ready ? string(e.what()) : e.what() + (" [" + Window::card + "]")).c_str());
    const bool paint = strstr(e.what(), "셰이더") || strstr(e.what(), "그래픽 드라이버");
    const bool altered = strstr(e.what(), "원래 것과 다릅니다");
    std::wstring s(MultiByteToWideChar(CP_UTF8, 0, e.what(), -1, nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, e.what(), -1, s.data(), (int)s.size());
    if (!afterFrame) MessageBoxW(Window::hwnd, ((altered ? L"게임을 열 수 없습니다. SHADOW.net의 게임 관리에서 파일 검사를 누르면 고쳐집니다.\n\n" : shown && App::ready ? L"게임에 문제가 생겨 닫습니다. 다시 열어 주세요.\n\n" : paint ? L"이 컴퓨터의 그래픽 드라이버로 게임을 열지 못했습니다. 그래픽 드라이버를 새로 설치하면 고쳐질 수 있습니다.\n\n" : L"게임을 열지 못했습니다. SHADOW.net의 게임 관리에서 파일 검사를 누르면 고쳐질 수 있습니다.\n\n") + s).c_str(), TITLE, MB_ICONERROR), out = 1;
  }
  Sound::close(), Net::rtcClose(), Web::close();
  if (afresh) { if (!Care::swap(folder, one)) Care::start(folder, one); ExitProcess(0); } // 바꾸지 못했으면 있던 것으로 다시 켠다
  if (one) CloseHandle(one);
  ExitProcess(out); // 남은 것은 윈도우가 거둔다
}
