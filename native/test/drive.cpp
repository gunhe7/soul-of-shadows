// 게임을 켜고 시키는 대로 눌러 보며 화면을 찍는다 (시험용): SOUL_DRIVE 에 적힌 파일의 줄을 차례로 한다
//   wait <초> | until <고르는 말> | click <고르는 말> | at <x> <y> | down <키> | up <키> | tap <키> | press <0|2> | release <0|2> | type <글> | shot <파일> | tree <고르는 말> | text <고르는 말> | fps <초> | quit
#include <cstdlib>
#include <fstream>
#include "../src/game.hpp"
#include "../src/gl.hpp"
#include "../src/panel.hpp"
#include "../src/window.hpp"
#include "../src/pass.hpp"
#include <dbghelp.h>

extern void (*afterFrame)(double now);
extern double laps[8];
extern vector<Ui::Rect> painted;
extern void pulse(double &n, double &tick, double &gap);
#include "../src/audio.hpp"
#include "../src/art.hpp"
#include <map>
#include <mutex>
#include <random>
// 시험하는 동안에는 스피커에 내지 않고 엿듣기만 한다: rec 로 담기 시작해 wav <이름> 으로 적는다
static std::mutex ear;
static vector<int16_t> heard;
static bool hearing = false, muffled = (Audio::deaf = true, Audio::tap = [](const float *d, int n) { std::lock_guard<std::mutex> l(ear); if (hearing) for (int i = 0; i < n * 2; i++) heard.push_back((int16_t)std::lround(clampd(d[i], -1, 1) * 32767)); }, true);
#include "../src/server.hpp"
#include "../src/peer.hpp"
#include "../src/rtc.hpp"
#include "../src/play.hpp"
/** SOUL_CLOUD = 시험용 기록 서버, SOUL_PEER = 시험용 이름표 서버의 주소 (http://127.0.0.1:포트). 없으면 인터넷 없이 돈다 */
static bool apart = [] {
  const char *c = getenv("SOUL_CLOUD"), *p = getenv("SOUL_PEER");
  Cloud::cfg.reset(), Net::names.reset(), Net::helpers = {};
  if (c) Cloud::cfg = Cloud::Setting{"fake", "fake", c, c, c, 4000, 300};
  if (p) Net::names = Net::Server{p, "ws" + string(p).substr(4)};
  return true;
}();
static vector<string> todo;
static size_t next_ = 0;
static double idle = 0, since = 0, shots = 0;
static int frames = 0;
static FILE *log_ = nullptr;
template <class... T> static void say(const char *f, T... a) { fprintf(log_, f, a...), fflush(log_); }
static void shot(const string &name) {
  RECT r;
  GetClientRect(Window::hwnd, &r);
  r.bottom -= Window::lift;
  vector<u8> px((size_t)r.right * r.bottom * 4);
  glBindFramebuffer(GL_FRAMEBUFFER, 0), glReadBuffer(GL_BACK), glPixelStorei(GL_PACK_ALIGNMENT, 1), glReadPixels(0, Window::lift, r.right, r.bottom, GL_BGRA, GL_UNSIGNED_BYTE, px.data());
  FILE *f = fopen(name.c_str(), "wb");
  if (!f) return say("쓰지 못함 %s\n", name.c_str());
  const int head[2] = {(int)r.right, (int)r.bottom};
  fwrite(head, 4, 2, f);
  for (int y = r.bottom; y--;) fwrite(&px[(size_t)y * r.right * 4], 4, r.right, f);
  fclose(f);
}
extern Glass ui;
extern vector<Glass *> pages(size_t n);
extern void ink(const vector<Ui::Rect> &at);
static vector<u8> menu() { // 메뉴의 판을 그대로 읽어 온다
  vector<u8> v;
  for (Glass *g : pages(Ui::split().size())) {
    Ref<ID3D11Texture2D> t;
    D3D11_TEXTURE2D_DESC d;
    g->mine(), g->tx->GetDesc(&d), d.Usage = D3D11_USAGE_STAGING, d.BindFlags = 0, d.MiscFlags = 0, d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    Draw::d3d->CreateTexture2D(&d, nullptr, t.out()), Draw::d3dc->CopyResource(t.get(), g->tx.get());
    D3D11_MAPPED_SUBRESOURCE m;
    const size_t at = v.size();
    v.resize(at + (size_t)d.Width * d.Height * 4);
    if (SUCCEEDED(Draw::d3dc->Map(t.get(), 0, D3D11_MAP_READ, 0, &m))) { for (UINT y = 0; y < d.Height; y++) memcpy(&v[at + (size_t)y * d.Width * 4], (u8 *)m.pData + (size_t)y * m.RowPitch, (size_t)d.Width * 4); Draw::d3dc->Unmap(t.get(), 0); }
    g->theirs({});
  }
  return v;
}
/** 바뀐 곳만 다시 그려 온 판이, 처음부터 다 그린 것과 같은지 */
static void check() {
  Ui::settle();
  const auto rest = std::move(Ui::doc.stains);
  Ui::doc.stains.clear();
  if (!rest.empty()) ink(rest);
  const auto a = menu();
  ink({{0, 0, Ui::doc.w, Ui::doc.h}});
  const auto b = menu();
  int n = 0, x0 = 1 << 30, y0 = x0, x1 = 0, y1 = 0;
  for (size_t i = 0; i < a.size(); i++) if (std::abs(a[i] - b[i]) > 6) { const int x = i / 4 % ui.w, y = i / 4 / ui.w % ui.h; n++, x0 = std::min(x0, x), y0 = std::min(y0, y), x1 = std::max(x1, x), y1 = std::max(y1, y); }
  if (n) say("메뉴가 다르게 남음 %d점 %d,%d %dx%d\n", n, x0, y0, x1 - x0 + 1, y1 - y0 + 1); else say("메뉴 같음\n");
}
static void tree(const El &e, int d) { if (e.isText()) return; string c; for (const string &q : e.cls) c += "." + q; say("%*s%s%s%s [%s] %.0f,%.0f %.0fx%.0f\n", d * 2, "", e.tag.c_str(), e.id.empty() ? "" : ("#" + e.id).c_str(), c.c_str(), e.shown ? "보임" : "숨음", const_cast<El &>(e).rect().x, const_cast<El &>(e).rect().y, e.w, e.h); for (const ElP &k : e.kids) tree(*k, d + 1); }
/** 커서를 흰 바탕과 검은 바탕에 찍어, 그림 파일대로 나오는지 본다 */
extern HCURSOR cursorOf(const string &css);
static void cursorSeen(const string &css, const string &to) {
  size_t a = css.find("url(");
  if (a == string::npos) return say("커서 그림이 없음: %s\n", css.substr(0, 60).c_str());
  a += 4;
  int w = 0, h = 0, worst = 0, off = 0;
  const auto px = Draw::pixels(css.substr(a, css.find(')', a) - a), w, h);
  BITMAPINFO b{{sizeof(BITMAPINFOHEADER), w, -h * 2, 1, 32, BI_RGB}};
  u8 *at = nullptr;
  const HDC dc = CreateCompatibleDC(nullptr);
  const HBITMAP m = CreateDIBSection(dc, &b, DIB_RGB_COLORS, (void **)&at, nullptr, 0);
  if (!m || px.empty()) return say("커서 그림을 못 읽음\n");
  const HGDIOBJ old = SelectObject(dc, m);
  memset(at, 0xFF, (size_t)w * h * 4), memset(at + (size_t)w * h * 4, 0, (size_t)w * h * 4);
  for (int k = 0; k < 2; k++) DrawIconEx(dc, 0, h * k, cursorOf(css), w, h, 0, nullptr, DI_NORMAL);
  GdiFlush();
  for (int i = 0; i < w * h * 2; i++) { const u8 *q = &px[(size_t)(i % (w * h)) * 4]; const int back = i < w * h ? 255 : 0; bool bad = false; for (int c = 0; c < 3; c++) { const int d = std::abs(at[i * 4 + 2 - c] - (q[c] * q[3] + back * (255 - q[3])) / 255); worst = std::max(worst, d), bad |= d > 4; } off += bad; }
  std::ofstream o(to, std::ios::binary);
  const BITMAPFILEHEADER head{0x4D42, (DWORD)(54 + w * h * 8), 0, 0, 54};
  o.write((const char *)&head, 14), o.write((const char *)&b.bmiHeader, 40), o.write((const char *)at, (std::streamsize)w * h * 8);
  SelectObject(dc, old), DeleteObject(m), DeleteDC(dc);
  ICONINFO i{};
  GetIconInfo(cursorOf(css), &i), DeleteObject(i.hbmColor), DeleteObject(i.hbmMask);
  say("커서 %dx%d 누르는 점 %lu,%lu 가장 큰 차이 %d, 다른 점 %d\n", w, h, i.xHotspot, i.yHotspot, worst, off);
}
/** 오래 걸린 장면을 하나씩 적는다 */
static double slowAt = 0, slowTo = 0, slowWas = 0, slowLaps[8];
static void slow(double now) {
  static int n = 0, many = 0;
  static double sum = 0, top = 0;
  if (slowWas) {
    const double ms = now - slowWas;
    n++, top = std::max(top, ms);
    if (ms > slowAt) { many++, sum += ms; say("  %.1fms:", ms); for (int i = 0; i < 7; i++) say(" %s %.1f", (const char *[]){"머리", "장면", "글자", "스타일", "메뉴", "합치기", "내보내기"}[i], laps[i] - slowLaps[i]); say("\n"); }
  }
  std::copy(laps, laps + 8, slowLaps), slowWas = now;
  if (now > slowTo) say("장면 %d, 오래 걸린 것 %d (모두 %.0fms), 가장 긴 것 %.1fms\n", n, many, sum, top), slowTo = slowWas = sum = top = 0, n = many = 0;
}
/** 아무 데나 누르고, 끌고, 키를 두드린다. 게임을 끝내는 것과 바깥 주소는 빼고 */
static void monkey(std::mt19937 &r) {
  const auto roll = [&](int n) { return (int)(r() % (unsigned)n); };
  vector<El *> can;
  const std::function<void(El &)> go = [&](El &e) {
    if (e.isText() || e.hidden) return;
    if (e.shown && !e.disabled && e.words() != "끝내기") {
      bool ear = e.tag == "button" || e.tag == "input" || e.tag == "select" || e.tag == "a";
      for (const auto &[k, f] : e.ears) ear |= k == "click" || k == "pointerdown";
      if (ear && &e != Ui::doc.body.get()) { const Ui::Rect q = e.rect(); if (q.w > 2 && q.h > 2 && q.x + q.w / 2 > 0 && q.y + q.h / 2 > 0 && q.x + q.w / 2 < Ui::doc.w && q.y + q.h / 2 < Ui::doc.h) if (El *t = Ui::pick(q.x + q.w / 2, q.y + q.h / 2); t && t->inside(&e)) can.push_back(&e); }
    }
    for (const ElP &k : e.kids) go(*k);
  };
  Ui::settle(), go(*Ui::doc.body);
  const int what = roll(100);
  const auto spot = [&](double &x, double &y) { if (can.empty() || roll(6) == 0) { x = roll((int)Ui::doc.w), y = roll((int)Ui::doc.h); return; } const Ui::Rect q = can[(size_t)roll((int)can.size())]->rect(); x = q.x + q.w * (0.1 + 0.8 * roll(100) / 100), y = q.y + q.h * (0.1 + 0.8 * roll(100) / 100); };
  double x, y;
  spot(x, y);
  if (El *t = Ui::pick(x, y); t && t->up("button") && t->up("button")->words() == "끝내기") return; // 스스로 끄지 않게
  static const char *KEYS[] = {"KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyR", "KeyE", "KeyF", "KeyM", "KeyB", "KeyG", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Space", "Tab", "Escape", "Enter", "ArrowUp", "ArrowLeft", "Backspace", "KeyP", "KeyT", "F1", "F2"};
  if (what < 70) { const int b = roll(12) ? 0 : 2; Ui::moved(x, y), Ui::pressed(b, x, y), Ui::released(b, x, y); }
  else if (what < 80) { double X, Y; spot(X, Y); if (El *t = Ui::pick(X, Y); t && t->up("button") && t->up("button")->words() == "끝내기") return; Ui::moved(x, y), Ui::pressed(0, x, y); for (int i = 1; i < 6; i++) Ui::moved(x + (X - x) * i / 5, y + (Y - y) * i / 5); Ui::released(0, X, Y); }
  else if (what < 94) { const string k = KEYS[(size_t)roll((int)std::size(KEYS))]; Ui::keyed(true, k, false, false, false, false); if (roll(4)) Ui::keyed(false, k, false, false, false, false); }
  else if (what < 97) Ui::moved(x, y), Ui::turned(roll(2) ? 100 : -100);
  else if (what < 98) Ui::typed(L"가a1");
  else Ui::moved(x, y);
}
static void step(double now) {
  frames++;
  static const char *brief = getenv("SOUL_TIME"); // 대전의 제한 시간(초)을 줄인다
  if (brief) D.rule.TIME = atof(brief);
  if (slowTo) slow(now);
  while (next_ < todo.size()) {
    if (now < idle) return;
    const string line = todo[next_];
    const size_t sp = line.find(' ');
    const string op = line.substr(0, sp), a = sp == string::npos ? "" : line.substr(sp + 1);
    if (op == "until") { El *e = $(a); if (!since) since = now; Ui::settle(); if (!(e && e->shown) && now - since < 20000) return; if (!(e && e->shown)) { say("나타나지 않음: %s\n", a.c_str()); if (getenv("SOUL_STRICT")) ExitProcess(3); } since = 0; }
    if (op == "stains") { static int n = 0; if (!n) n = atoi(a.c_str()); for (const Ui::Rect &r : painted) say("%.0f,%.0f %.0fx%.0f  ", r.x, r.y, r.w, r.h); say("\n"); if (--n) return; }
    if (op == "monkey") { static double to = 0, next = 0; static std::mt19937 dice; static std::map<string, int> seen; static int n = 0; if (!to) { double sec = 0; int seed = 1; sscanf(a.c_str(), "%lf %d", &sec, &seed), dice.seed((unsigned)seed), to = now + sec * 1000; } if (now < to) { if (now >= next) { next = now + 25, n++; El *b = Ui::doc.body.get(), *h = $("#home"), *m = $("#modal h2"); seen[b->attr("data-screen") + "/" + (h && h->shown ? h->attr("data-view") : "") + (m && m->shown ? "/" + m->words() : "")]++; monkey(dice); } return; } say("마구 누름 %d번\n", n), to = 0; for (const auto &[k, v] : seen) say("  %s %d\n", k.c_str(), v); seen.clear(); }
    if (op == "fps") { if (!since) { since = now, frames = 0, std::fill(laps, laps + 8, 0.0); return; } if (now - since < atof(a.c_str()) * 1000) return; say("fps %.1f  머리 %.2f 장면 %.2f 글자 %.2f 스타일 %.2f 메뉴 %.2f 합치기 %.2f 내보내기 %.2f ms\n", frames * 1000 / (now - since), laps[0] / frames, laps[1] / frames, laps[2] / frames, laps[3] / frames, laps[4] / frames, laps[5] / frames, laps[6] / frames), since = 0; }
    next_++;
    if (op == "wait") idle = now + atof(a.c_str()) * 1000;
    else if (op == "click") { El *e = $(a); if (!e) { say("없음: %s\n", a.c_str()); continue; } const Ui::Rect r = e->rect(); const double x = r.x + r.w / 2, y = r.y + r.h / 2; Ui::moved(x, y), Ui::pressed(0, x, y), Ui::released(0, x, y); idle = now + 30; }
    else if (op == "at") { double x = 0, y = 0; sscanf(a.c_str(), "%lf %lf", &x, &y), Ui::moved(x, y); }
    else if (op == "rec") { std::lock_guard<std::mutex> l(ear); heard.clear(), hearing = true; }
    else if (op == "wav") { // 0.5초마다의 크기도 적는다
      std::lock_guard<std::mutex> l(ear);
      hearing = false;
      const u32 n = (u32)heard.size() * 2, head[11] = {0x46464952, n + 36, 0x45564157, 0x20746d66, 16, 0x00020001, 48000, 192000, 0x00100004, 0x61746164, n};
      if (FILE *f = fopen((a + ".wav").c_str(), "wb")) fwrite(head, 4, 11, f), fwrite(heard.data(), 2, heard.size(), f), fclose(f);
      say("소리 %.1f초:", (double)heard.size() / 96000);
      for (size_t i = 0; i < heard.size(); i += 48000) { double s = 0, top = 0; size_t k = 0; for (; k < 48000 && i + k < heard.size(); k++) s += (double)heard[i + k] * heard[i + k], top = std::max(top, std::fabs((double)heard[i + k])); say(" %.3f/%.2f", std::sqrt(s / (double)k) / 32768, top / 32768); }
      say("\n");
    }
    else if (op == "press") Ui::pressed(atoi(a.c_str()), Ui::mouseX(), Ui::mouseY());
    else if (op == "release") Ui::released(atoi(a.c_str()), Ui::mouseX(), Ui::mouseY());
    else if (op == "down") Ui::keyed(true, a, false, false, false, false);
    else if (op == "up") Ui::keyed(false, a, false, false, false, false);
    else if (op == "tap") Ui::keyed(true, a, false, false, false, false), Ui::keyed(false, a, false, false, false, false);
    else if (op == "type") { std::wstring w(MultiByteToWideChar(CP_UTF8, 0, a.c_str(), -1, nullptr, 0), 0); MultiByteToWideChar(CP_UTF8, 0, a.c_str(), -1, w.data(), (int)w.size()), w.pop_back(), Ui::typed(w); }
    else if (op == "shot") { shot(a), say("찍음 %s\n", a.c_str()); idle = now + 1; return; }
    else if (op == "tree") { if (El *e = $(a)) tree(*e, 0); }
    else if (op == "text") { El *e = $(a); say("%s: %s\n", a.c_str(), e ? e->words().c_str() : "(없음)"); }
    else if (op == "pick") { double x = 0, y = 0; sscanf(a.c_str(), "%lf %lf", &x, &y); for (El *e = Ui::pick(x, y); e; e = e->parent) { string c; for (const string &q : e->cls) c += "." + q; say("%s%s%s < ", e->tag.c_str(), e->id.empty() ? "" : ("#" + e->id).c_str(), c.c_str()); } say("\n"); }
    else if (op == "check") check();
    else if (op == "say") say("%s\n", a.c_str());
    else if (op == "leave") Install::quit();
    else if (op == "stat") { // 지금의 판
      const auto &m = App::match;
      if (!m || !m->v) say("판: 없음\n");
      else { say("판: %s %.1f 나 %d 미니언 %d 처치 %d:%d 늦음 %.0fms 자리", m->v->ph.c_str(), m->v->t, m->p, (int)m->v->m.size(), m->v->kills[0], m->v->kills[1], m->link ? m->link->rtt() : 0.0); for (const UnitSeen &u : m->v->u) say(" %.1f,%.1f", u.x, u.z); say("\n"); }
    }
    else if (op == "pulse") { double n, t, g; pulse(n, t, g), say("박자 %.2f x %.2fms, 방금 %.2fms\n", n, t, g); }
    else if (op == "gl") say("GL 오류 %x\n", glGetError());
    else if (op == "rich" && App::match && App::match->sim) App::match->sim->side[App::match->p].gold += atof(a.c_str()); // 금화를 준다
    else if (op == "orb" && App::match && App::match->sim) { int k = 0, l = 1; sscanf(a.c_str(), "%d %d", &k, &l), App::match->sim->side[App::match->p].bag.push_back({k, l}); } // 구슬을 준다
    else if (op == "cheat" && App::match && App::match->tape) { // 방장이면 금화를 늘리고 상대의 본대를 무너뜨린다. 참가자에게는 아무 일도 없다
      Sim &q = *App::match->sim;
      q.side[0].gold += 5000, say("반칙함\n");
      for (Ent &e : q.towers) if (e.p == 1 && !e.core) e.alive = false, e.hp = 0;
      for (Ent &e : q.towers) if (e.p == 1 && e.core) q.hurt(e, 1e9, nullptr, "test", {});
    }
    else if (op == "witness" && App::match) { // 참가자면 이 판을 되짚어 본다
      const auto &k = App::match->keeper;
      const string why = k ? k->check() : "";
      say("증인: %s\n", !k ? "방장" : why.empty() ? "맞음" : why.c_str());
    }
    else if (op == "fate" && App::match && App::match->sim) App::match->sim->fate.at = 0.2; // 운명의 원판을 곧 돌린다
    else if (op == "end" && App::match && App::match->sim) { // 0 = 이긴다, 1 = 진다
      Sim &q = *App::match->sim;
      const int p = a == "1" ? App::match->p : 1 - App::match->p;
      for (Ent &e : q.towers) if (e.p == p && !e.core) e.alive = false, e.hp = 0;
      for (Ent &e : q.towers) if (e.p == p && e.core) say("본대 %d\n", (int)q.hurt(e, 1e9, nullptr, "test", {}));
    }
    else if (op == "size") { int w = 0, h = 0; sscanf(a.c_str(), "%dx%d", &w, &h), SetWindowPos(Window::hwnd, nullptr, 0, 0, w, h, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE); }
    else if (op == "ime") { std::wstring w(MultiByteToWideChar(CP_UTF8, 0, a.c_str(), -1, nullptr, 0), 0); MultiByteToWideChar(CP_UTF8, 0, a.c_str(), -1, w.data(), (int)w.size()), w.pop_back(), Ui::composed(w); } // 한글을 짓는 중
    else if (op == "dpi") _putenv_s("SOUL_DPI", a.c_str()); // 화면 배율을 흉내 낸다. 다음에 창의 크기를 바꿀 때부터
    else if (op == "warp" && App::match && App::match->sim) { for (int i = 0, n = (int)(atof(a.c_str()) * 30); i < n; i++) App::match->sim->step(1 / 30.0); App::match->sim->drain(); } // 시간을 건너뛴다
    else if (op == "loose") { static ElP n; n = Ui::make("div", "row", "<b>가</b>"); if (a == "2") $("#home")->append(n), Ui::settle(), n->remove(); n->say("나"), n->style("width", "10px"); if (a == "3") n = nullptr; } // 화면에 없는 요소를 고친다: 1 붙인 적 없음, 2 떼어 냄, 3 고치고 바로 버림
    else if (op == "cap") App::gfx.cap = atoi(a.c_str());
    else if (op == "join" && App::match && App::match->sim) { // 상대 유닛이 가장 많이 모인 곳으로 간다. 죽지 않게 체력도 채운다
      Sim &q = *App::match->sim;
      Ent &me = q.units[App::match->p * TEAM + q.side[App::match->p].sel];
      const Ent *to = nullptr;
      int most = -1;
      for (const Ent &e : q.units) if (e.p != me.p && e.alive) { int n = 0; for (const Ent &o : q.units) n += o.alive && std::hypot(o.x - e.x, o.z - e.z) < 22; for (const Ent *o : q.minions) n += std::hypot(o->x - e.x, o->z - e.z) < 22; if (n > most) most = n, to = &e; }
      if (to && me.alive) me.x = to->x - 5, me.z = to->z, me.hp = me.max = 90000;
      say("둘레 %d\n", most);
    }
    else if (op == "go" && App::match && App::match->sim) { Sim &q = *App::match->sim; Ent &me = q.units[App::match->p * TEAM + q.side[App::match->p].sel]; sscanf(a.c_str(), "%lf %lf", &me.x, &me.z), me.hp = me.max = 90000; } // 내 유닛을 그 자리로 옮긴다
    else if (op == "rift" && App::match && App::match->sim) { Sim &q = *App::match->sim; if (q.rift.st) q.rift.t = 0; q.step(1 / 30.0), q.rift.bag.push_back(atoi(a.c_str())), q.rift.at = q.age + 2.5; } // 그 번호의 몬스터를 곧 부른다
    else if (op == "near" && App::match && App::match->sim) { Sim &q = *App::match->sim; Ent &me = q.units[App::match->p * TEAM + q.side[App::match->p].sel]; double x = 0, z = 0; sscanf(a.c_str(), "%lf %lf", &x, &z), me.x = q.rift.x + x, me.z = q.rift.z + z, me.hp = me.max = 90000; } // 내 유닛을 균열 곁으로 옮긴다
    else if (op == "hide") { if (El *e = $(a)) e->style("visibility", "hidden"), e->style("opacity", "0"); } // 메뉴 없이 배경만 찍을 때
    else if (op == "bare") A.woods.clear(); // 숲을 걷어 낸다. 숲이 드는 시간을 잴 때
    else if (op == "cursor") { char q[200] = "", to[300] = ""; sscanf(a.c_str(), "%199s %299s", q, to); if (El *e = $(q)) cursorSeen(e->l().cursor, to); }
    else if (op == "slow") { double sec = 0; sscanf(a.c_str(), "%lf %lf", &sec, &slowAt), slowTo = now + sec * 1000, slowWas = 0; } // 오래 걸린 장면: slow <초> <ms>
    else if (op == "quit") { say("끝\n"); ExitProcess(0); }
  }
}
/** 죽은 자리를 적는다. 이름은 llvm-symbolizer 대신 함께 나온 pdb 를 dbghelp 로 읽는다 */
static LONG WINAPI died(EXCEPTION_POINTERS *x) {
  say("죽음 %lx %p\n", x->ExceptionRecord->ExceptionCode, x->ExceptionRecord->ExceptionAddress);
  SymSetOptions(SYMOPT_UNDNAME | SYMOPT_LOAD_LINES), SymInitialize(GetCurrentProcess(), nullptr, TRUE);
  CONTEXT c = *x->ContextRecord;
  for (int i = 0; i < 24 && c.Rip; i++) {
    alignas(SYMBOL_INFO) char b[sizeof(SYMBOL_INFO) + 400]{};
    SYMBOL_INFO *s = (SYMBOL_INFO *)b;
    s->SizeOfStruct = sizeof *s, s->MaxNameLen = 399;
    DWORD64 off = 0, base = 0;
    DWORD col = 0;
    IMAGEHLP_LINE64 l{sizeof l};
    const bool named = SymFromAddr(GetCurrentProcess(), c.Rip, &off, s);
    const bool lined = SymGetLineFromAddr64(GetCurrentProcess(), c.Rip, &col, &l);
    say("  %s +%llx %s:%lu\n", named ? s->Name : "?", off, lined ? l.FileName : "", lined ? l.LineNumber : 0);
    PRUNTIME_FUNCTION f = RtlLookupFunctionEntry(c.Rip, &base, nullptr);
    if (!f) { c.Rip = *(DWORD64 *)c.Rsp, c.Rsp += 8; continue; }
    void *data; DWORD64 frame_;
    RtlVirtualUnwind(UNW_FLAG_NHANDLER, base, c.Rip, f, &c, &data, &frame_, nullptr);
  }
  ExitProcess(9);
}
/** SOUL_SHADERS 폴더에 게임이 만드는 셰이더를 모두 적는다. 다른 그래픽카드의 번역기로 살펴보려는 것 (native/test/strict.mjs) */
static string shaderDir;
static PFNGLSHADERSOURCEPROC realSource;
static void APIENTRY keepShader(GLuint s, GLsizei n, const GLchar *const *p, const GLint *l) {
  static int k = 0;
  GLint type = 0;
  glGetShaderiv(s, GL_SHADER_TYPE, &type);
  std::ofstream o(cat(shaderDir, "/", 1000 + k++, type == GL_VERTEX_SHADER ? ".vert" : ".frag"), std::ios::binary);
  for (GLsizei i = 0; i < n; i++) o.write(p[i], l && l[i] >= 0 ? l[i] : (std::streamsize)strlen(p[i]));
  realSource(s, n, p, l);
}
/** 게임이 그리기 함수를 찾은 다음에 끼어든다 */
static void onGl() { if (const char *d = getenv("SOUL_SHADERS")) shaderDir = d, realSource = glShaderSource, glShaderSource = keepShader; }
static const bool on = [] {
  if (const char *a = getenv("SOUL_APART")) Panel::apart = atoi(a); // 다른 컴퓨터 흉내: 1 메뉴의 판을 함께 쓸 수 없다, 2 되는 듯하다가 안 된다
  Ui::proof = getenv("SOUL_LAYOUT") != nullptr;
  const char *f = getenv("SOUL_DRIVE"), *l = getenv("SOUL_DRIVE_LOG");
  if (!f) return false;
  log_ = fopen(l ? l : "drive.log", getenv("SOUL_NEWS") ? "ab" : "wb"); // 다시 켜져도 이어서 적는다
  std::ifstream s(f);
  for (string t; std::getline(s, t);) { while (!t.empty() && (u8)t.back() <= 32) t.pop_back(); if (!t.empty() && t[0] != '#') todo.push_back(t); }
  if (getenv("SOUL_NEWS")) { // 업데이트 시험: 켜질 때 받은 말로 문(pass.cpp)을 지날 수 있는지 적는다
    std::wstring l = GetCommandLineW();
    l.erase(0, l[0] == L'"' ? l.find(L'"', 1) + 1 : std::min(l.find(L' '), l.size()));
    while (!l.empty() && l[0] == L' ') l.erase(0, 1);
    say("문 %d\n", (int)Pass::good(l));
  }
  SetUnhandledExceptionFilter(died), afterFrame = step, Window::loaded = onGl;
  return true;
}();
