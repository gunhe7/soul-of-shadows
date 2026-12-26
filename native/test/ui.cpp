// 메뉴의 자리를 크롬과 견준다: ui.exe <game.pak> <받아 둔 화면.json> ...
// 크롬이 적어 준 HTML 을 그대로 세우고, 요소와 글줄의 자리가 같은지 본다
#include <algorithm>
#include "../src/draw.hpp"

using namespace Ui;
/** 칠한 것을 파일로: 너비, 높이, RGBA */
static void save(const std::wstring &file, int w, int h) {
  Ref<ID2D1Bitmap1> to = Draw::canvas(w, h), out;
  paint(to.get(), {{0, 0, (double)w, (double)h}});
  LARGE_INTEGER t0, t1, hz;
  QueryPerformanceFrequency(&hz), QueryPerformanceCounter(&t0);
  for (int i = 0; i < 5; i++) paint(to.get(), {{0, 0, (double)w, (double)h}});
  Draw::context()->CreateBitmap({(UINT32)w, (UINT32)h}, nullptr, 0, D2D1::BitmapProperties1(D2D1_BITMAP_OPTIONS_CPU_READ | D2D1_BITMAP_OPTIONS_CANNOT_DRAW, D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED), 96, 96), out.out());
  out->CopyFromBitmap(nullptr, to.get(), nullptr);
  D2D1_MAPPED_RECT m;
  out->Map(D2D1_MAP_OPTIONS_READ, &m);
  QueryPerformanceCounter(&t1);
  printf("  칠하기 %.1fms\n", 1000.0 * (t1.QuadPart - t0.QuadPart) / hz.QuadPart / 5);
  FILE *f = _wfopen(file.c_str(), L"wb");
  const int head[2] = {w, h};
  fwrite(head, 4, 2, f);
  for (int y = 0; y < h; y++) fwrite(m.bits + y * m.pitch, 4, w, f);
  fclose(f), out->Unmap();
}
static string label(const El &e) { string s = e.tag; if (!e.id.empty()) s += "#" + e.id; for (const string &c : e.cls) s += "." + c; return s; }
int wmain(int n, wchar_t **a) {
  SetConsoleOutputCP(65001);
  Pack pack;
  if (n < 3 || !pack.open(a[1])) return printf("꾸러미가 없습니다\n"), 1;
  Text::open(pack);
  if (!Draw::open(pack)) return printf("그리기 장치를 열지 못했습니다\n"), 1;
  std::wstring folder;
  for (const char *f : {"style", "guide", "social", "rank", "cursor"}) if (pack.has(string("css/") + f + ".css")) { const auto d = pack.get(string("css/") + f + ".css"); sheet({(const char *)d.data(), d.size()}); }
  bool all = true;
  int most = 14;
  for (int i = 2; i < n; i++) {
    if (std::wstring(a[i]).starts_with(L"-p")) { folder = a[i] + 2; continue; }
    if (std::wstring(a[i]).starts_with(L"-")) { most = _wtoi(a[i] + 1); continue; }
    const auto raw = readFile(a[i]);
    const Json j = Json::parse({(const char *)raw.data(), raw.size()});
    doc.stirred.clear(), doc.html = make("html", "forge-on"), doc.html->attr("style", j["root"].str), doc.still = true;
    for (const ElP &e : parse(j["html"].str)) if (e->tag == "body") doc.body = e, doc.html->append(e);
    if (El *q = $("#load")) q->style("display", "none");
    doc.html->style("background", "transparent"), doc.body->style("background", "transparent");
    doc.mediaDirty = true;
    LARGE_INTEGER t0, t1, hz;
    QueryPerformanceFrequency(&hz), QueryPerformanceCounter(&t0);
    size(j["w"].n(), j["h"].n()), settle();
    if (std::wstring(a[i]).find(L"codex2") != std::wstring::npos) $("#modal .body")->scroll = 500;
    if (most > 90) for (const auto &r : shape($(".logo-en")->f(), "SHADOWS")->runs) for (size_t q = 0; q < r.g.size(); q++) printf("%d %.3f %.3f\n", r.g[q], r.adv[q], r.off[q].advanceOffset);
    QueryPerformanceCounter(&t1);
    vector<El *> el;
    vector<int> depth;
    const std::function<void(El &, int)> walk = [&](El &e, int d) { for (const ElP &k : e.kids) if (!k->isText()) el.push_back(k.get()), depth.push_back(d), walk(*k, d + 1); };
    walk(*doc.body, 0);
    const auto &box = j["box"].arr;
    std::unordered_map<const El *, bool> off;
    int bad = 0, said = 0, shownN = 0;
    string out;
    for (size_t k = 0; k < std::min(el.size(), box.size()); k++) {
      const El &e = *el[k];
      const Json &b = box[k];
      const Rect r = el[k]->rect();
      const bool shown = b[1].i() != 0, mine = e.shown;
      shownN += shown;
      double d = 0;
      if (shown && mine) d = std::max({std::fabs(r.x - b[2].n()), std::fabs(r.y - b[3].n()), std::fabs(r.w - b[4].n()), std::fabs(r.h - b[5].n())});
      if (e.tag == "path" || e.tag == "g" || e.tag == "circle" || e.tag == "br") continue; // 그림의 속은 그리기 시험에서 본다
      const bool wrong = shown != mine || d > 0.35;
      if (!wrong) continue;
      off[&e] = true, bad++;
      const auto up = off.find(e.parent);
      if (up != off.end() && std::fabs(d) < 1e9 && said > 3 && false) continue;
      if (said++ < most) { char t[600]; snprintf(t, sizeof t, "  %*s%s%s\n      크롬 %d %.2f %.2f %.2f %.2f\n      여기 %d %.2f %.2f %.2f %.2f\n", std::min(depth[k], 12), "", label(e).c_str(), up != off.end() ? " (위도 다름)" : "", b[1].i(), b[2].n(), b[3].n(), b[4].n(), b[5].n(), mine, r.x, r.y, r.w, r.h), out += t; }
    }
    // 글줄
    vector<El *> tx;
    const std::function<void(El &)> texts = [&](El &e) { for (const ElP &k : e.kids) if (k->isText()) { if (k->data.find_first_not_of(" \t\r\n") != string::npos) tx.push_back(k.get()); } else texts(*k); };
    texts(*doc.body);
    int tbad = 0;
    const auto &text = j["text"].arr;
    for (size_t k = 0; k < std::min(tx.size(), text.size()); k++) {
      El &t = *tx[k];
      const auto &want = text[k][1].arr;
      if (off.contains(t.parent)) continue;
      const size_t got = t.shown ? t.boxes.size() : 0;
      double d = want.size() == got ? 0 : 99;
      double ox = 0, oy = 0;
      if (got) { const Rect r = t.rect(); ox = r.x - t.x, oy = r.y - t.y; }
      bool bent = false;
      for (El *q = t.parent; q; q = q->parent) bent |= warped(*q);
      if (d == 0 && !bent) for (size_t q = 0; q < got; q++) { const Rect &r = t.boxes[q]; const Json &b = want[q]; d = std::max({d, std::fabs(r.x + ox - b[0].n()), std::fabs(r.y + oy - b[1].n()), std::fabs(r.w - b[2].n()), std::fabs(r.h - b[3].n())}); }
      if (d <= 0.35) continue;
      tbad++;
      if (said++ < most) { char q[900]; string g; for (size_t m = 0; m < std::min<size_t>(3, got); m++) { char z[90]; const Rect &r = t.boxes[m]; snprintf(z, 90, "[%.2f %.2f %.2f %.2f] ", r.x + ox, r.y + oy, r.w, r.h), g += z; } snprintf(q, sizeof q, "  글 '%s' in %s\n      크롬 %d %s\n      여기 %d %s\n", text[k][0].str.c_str(), label(*t.parent).c_str(), (int)want.size(), text[k][1].dump().substr(0, 160).c_str(), (int)got, g.c_str()), out += q; }
    }
    std::wstring name = a[i];
    name = name.substr(name.find_last_of(L"/\\") + 1);
    printf("%ls 요소 %zu/%zu (보임 %d) 다름 %d, 글 %zu/%zu 다름 %d, %.1fms\n%s", name.c_str(), el.size(), box.size(), shownN, bad, tx.size(), text.size(), tbad, 1000.0 * (t1.QuadPart - t0.QuadPart) / hz.QuadPart, out.c_str());
    if (!folder.empty()) save(folder + L"/" + name.substr(0, name.find(L".json")) + L".bgra", (int)j["w"].n(), (int)j["h"].n());
    all &= !bad && !tbad && el.size() == box.size();
  }
  return all ? 0 : 1;
}
