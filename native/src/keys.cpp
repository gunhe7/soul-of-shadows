// 함께 쓰는 도구, 저장, 키 설정, 창 (js/keys.js 와 hud.js 의 앞부분)
#include <mutex>
#include "game.hpp"
#include "gl.hpp"

// ------------------------------------------------ 기다리는 일
namespace Jobs {
void (*wake)() = nullptr;
static vector<function<void()>> now, far;
static std::mutex gate;
void soon(function<void()> f) { now.push_back(std::move(f)); }
void fromAfar(function<void()> f) { { std::lock_guard<std::mutex> l(gate); far.push_back(std::move(f)); } if (wake) wake(); }
void drain() {
  { std::lock_guard<std::mutex> l(gate); for (auto &f : far) now.push_back(std::move(f)); far.clear(); }
  for (int n = 0; n < 1000 && !now.empty(); n++) { const auto list = std::move(now); now.clear(); for (const auto &f : list) safely(f); }
}
} // namespace Jobs
Later<void> wait(double ms) { Later<void> p; Ui::after(ms, [p] { p.ok(); }); return p; }

// ------------------------------------------------ 글
string num(double v) { return Json(v).dump(); }
string fixed(double v, int n) { char b[64]; snprintf(b, sizeof b, "%.*f", n, v); return b; }
string comma(double v) { string s = num(jround(v)); for (int i = (int)s.size() - 3; i > (s[0] == '-' ? 1 : 0); i -= 3) s.insert(i, ","); return s; }
size_t letters(string_view s) { size_t n = 0; for (const char c : s) n += ((u8)c & 0xC0) != 0x80; return n; }
string josa(const string &w, const char *a, const char *b) {
  size_t i = w.size();
  while (i && ((u8)w[--i] & 0xC0) == 0x80) {}
  const int c = w.empty() ? 0 : Ui::decode(w, i) - 44032;
  return w + (c >= 0 && c < 11172 && c % 28 ? a : b);
}

// ------------------------------------------------ 요소
Json Menus;
ElP button(string_view cls, string_view html, function<void()> f) { ElP b = el("button", cls, html); if (f) b->click([f = std::move(f)](Event &) { f(); }); return b; }
void setHtml(El *n, const string &t) { if (n->raw != t) n->html(t), n->raw = t; }
int indexOf(const El *n) { int i = 0; for (const ElP &k : n->parent->kids) { if (k.get() == n) return i; i += !k->isText(); } return -1; }
void again(El *n, string_view cls) { n->drop(cls), Ui::settle(), n->add(cls); }
double wideOf(El *n) { Ui::settle(); return n->shown ? jround(n->w) : 0; }
double tallOf(El *n) { Ui::settle(); return n->shown ? jround(n->h) : 0; }
string iconAt(int i) { return cat("--ic:", i % 5, ";--ir:", i / 5); }
/** 구슬 그림. 2단계부터 아래에 별이 붙는다 */
string orbHtml(int t, int l) {
  if (t < 0) return "<i class=\"orb none\"></i>";
  const OrbKind &O = D.orbs[t];
  return cat("<i class=\"orb t", O.tier, "\" data-l=\"", l == 2 ? "★★" : l == 3 ? "★★★" : "", "\" style=\"--c:", t % 5, ";--r:", t / 5, "\" title=\"", esc(cat(O.name, " ", l, "단계: ", O.text[l - 1])), "\"></i>");
}

// ------------------------------------------------ 저장
namespace Store {
static Json all = Json::object();
static std::wstring file;
void open(const std::wstring &f) {
  file = f;
  const auto d = readFile(f);
  if (!d.empty()) if (Json j = Json::parse({(const char *)d.data(), d.size()}); j.kind == Json::Obj) all = std::move(j);
}
const Json &get(string_view k) { return all[k]; }
double num(string_view k, double other) { return all[k].n(other); }
string text(string_view k, string_view other) { const Json &j = all[k]; return j.kind == Json::Str ? j.str : string(other); }
void set(string_view k, Json v) {
  all.set(string(k), std::move(v));
  if (file.empty()) return;
  const std::wstring tmp = file + L".new"; // 적다가 꺼져도 옛 기록이 남게, 새 파일에 다 적은 뒤에 바꾼다
  FILE *f = _wfopen(tmp.c_str(), L"wb");
  if (!f) return;
  const string s = all.dump();
  const bool ok = fwrite(s.data(), 1, s.size(), f) == s.size();
  if (fclose(f) == 0 && ok) MoveFileExW(tmp.c_str(), file.c_str(), MOVEFILE_REPLACE_EXISTING);
}
} // namespace Store

// ------------------------------------------------ 키
namespace Keys {
static vector<Group> GROUPS;
using Map = vector<std::pair<string, string>>; // 동작 -> 키. 차례를 지킨다
static Map first, map;
static const std::unordered_map<string, string> ALSO = {{"ArrowUp", "up"}, {"ArrowDown", "down"}, {"ArrowLeft", "left"}, {"ArrowRight", "right"}, {"Numpad1", "soul1"}, {"Numpad2", "soul2"}, {"Numpad3", "soul3"}, {"Numpad4", "soul4"}, {"Numpad5", "soul5"}}; // 설정에서 고르지 않은 동안에는 이 키로도 된다
static const std::unordered_map<string, string> NAMES = {{"Space", "Space"}, {"Tab", "Tab"}, {"Enter", "Enter"}, {"NumpadEnter", "Enter"}, {"Backspace", "Back"}, {"CapsLock", "Caps"}, {"ShiftLeft", "Shift"}, {"ShiftRight", "Shift"}, {"ArrowUp", "↑"}, {"ArrowDown", "↓"}, {"ArrowLeft", "←"}, {"ArrowRight", "→"}, {"Backquote", "`"}, {"Minus", "-"}, {"Equal", "="}, {"BracketLeft", "["}, {"BracketRight", "]"}, {"Backslash", "\\"}, {"IntlBackslash", "\\"}, {"Semicolon", ";"}, {"Quote", "'"}, {"Comma", ","}, {"Period", "."}, {"Slash", "/"}, {"Insert", "Ins"}, {"Delete", "Del"}, {"Home", "Home"}, {"End", "End"}, {"PageUp", "PgUp"}, {"PageDown", "PgDn"}, {"NumpadAdd", "Num+"}, {"NumpadSubtract", "Num-"}, {"NumpadMultiply", "Num*"}, {"NumpadDivide", "Num/"}, {"NumpadDecimal", "Num."}};
/** 키의 이름. 게임이 받을 수 없는 키(Esc, Ctrl, Alt, 한영 등)는 빈 글 */
static string label(const string &c) {
  if (const auto f = NAMES.find(c); f != NAMES.end()) return f->second;
  if (c.size() == 4 && c.starts_with("Key")) return c.substr(3);
  if (c.size() == 6 && c.starts_with("Digit")) return c.substr(5);
  if (c.size() == 7 && c.starts_with("Numpad") && isdigit((u8)c[6])) return "Num" + c.substr(6);
  if (c[0] == 'F' && c.size() < 4 && atoi(c.c_str() + 1) >= 1 && atoi(c.c_str() + 1) <= 10) return c;
  return "";
}
static string *find(Map &m, string_view id) { for (auto &[k, v] : m) if (k == id) return &v; return nullptr; }
static string owner(string_view code) { for (const auto &[k, v] : map) if (v == code) return k; return ""; }
void load() {
  GROUPS = {
    {"움직이기", {{"up", "위", "KeyW"}, {"left", "왼쪽", "KeyA"}, {"down", "아래", "KeyS"}, {"right", "오른쪽", "KeyD"}}},
    {"화면", {{"shop", "상점", "KeyP"}, {"map", "지도 크기", "KeyM"}, {"board", "점수판", "Tab"}, {"skip", "시작 연출 건너뛰기", "Space"}}},
    {"싸움", {{"q", "스킬", "KeyQ"}, {"r", "궁극기", "KeyR"}, {"heal", "회복", "KeyE"}, {"flash", "점멸", "KeyF"}, {"rally", "집합", "KeyG"}, {"recall", "귀환", "KeyB"}}},
    {"영혼 옮기기", {}},
    {"아군 시점", {}},
  };
  for (int i = 0; i < TEAM; i++) GROUPS[3].list.push_back({cat("soul", i + 1), D.kinds[i].name, cat("Digit", i + 1)}), GROUPS[4].list.push_back({cat("look", i + 1), D.kinds[i].name, cat("F", i + 1)});
  first.clear();
  for (const Group &g : GROUPS) for (const Item &q : g.list) first.emplace_back(q.id, q.first);
  map = first;
  const Json &kept = Store::get("keys");
  Map next = first;
  for (auto &[id, code] : next) if (const string &c = kept[id].str; !c.empty() && !label(c).empty()) code = c;
  std::unordered_set<string> all;
  for (const auto &[id, code] : next) all.insert(code);
  if (all.size() == next.size()) map = next; // 겹치는 키가 있으면 처음 키로
}
static void save() {
  Json o = Json::object();
  for (size_t i = 0; i < map.size(); i++) if (map[i].second != first[i].second) o.set(map[i].first, map[i].second);
  Store::set("keys", o), paint();
}
const vector<Group> &groups() { return GROUPS; }
string name(string_view id) { const string *c = find(map, id); return c ? label(*c) : ""; }
string act(const string &code) { if (const string o = owner(code); !o.empty()) return o; const auto f = ALSO.find(code); return f == ALSO.end() ? "" : f->second; }
bool dir(const string &code, double &x, double &z) {
  const string a = act(code);
  x = a == "left" ? -1 : a == "right" ? 1 : 0, z = a == "up" ? -1 : a == "down" ? 1 : 0;
  return x || z;
}
std::optional<string> set(const string &id, const string &code) {
  if (label(code).empty()) return std::nullopt;
  string other = owner(code);
  if (other == id) other = "";
  if (!other.empty()) *find(map, other) = *find(map, id);
  *find(map, id) = code, save();
  return other;
}
void reset() { map = first, save(); }
/** 여러 키를 짧게: WASD, 1~5, F1~F5 */
string span(string_view kind) {
  vector<string> l;
  if (kind == "move") { for (const char *q : {"up", "left", "down", "right"}) l.push_back(name(q)); bool one = true; for (const string &s : l) one &= letters(s) == 1; return join(l, [](const string &s) { return s; }, one ? "" : " "); }
  bool run = true;
  int was = 0;
  for (int i = 1; i <= TEAM; i++) {
    l.push_back(name(cat(kind, i)));
    const string &s = l.back(), d = s.substr(s[0] == 'F');
    const bool ok = !d.empty() && d.find_first_not_of("0123456789") == string::npos;
    const int n = ok ? atoi(d.c_str()) : -9;
    run &= ok && (i == 1 || n == was + 1) && (s[0] == 'F') == (l[0][0] == 'F'), was = n;
  }
  return run ? l[0] + "~" + l[4] : join(l, [](const string &s) { return s; }, " ");
}
/** 화면에 놓는 키 이름. 키를 바꾸면 따라 바뀐다 */
string cap(string_view id) { return cat("<kbd data-key=\"", id, "\">", esc(name(id)), "</kbd>"); }
void paint() { for (El *n : $$("kbd[data-key]")) setText(n, name(n->attr("data-key"))); }
string title(string_view id) { for (const Group &g : GROUPS) for (const Item &q : g.list) if (q.id == id) return id.starts_with("soul") || id.starts_with("look") ? q.name + " " + g.name : q.name; return ""; }
bool changed() { return map != first; }
} // namespace Keys

// ------------------------------------------------ 창
namespace Modal {
function<void()> onClose;
bool shown() { return !$("#modal")->hidden; }
void open(string_view title, const vector<ElP> &body, How how) {
  El *m = $("#modal");
  const auto was = shown() ? onClose : nullptr;
  onClose = nullptr;
  if (was) was();
  m->find("h2")->say(title);
  m->find(".box")->on("slim", how.slim).on("mid", how.mid).on("wide", how.wide);
  El *b = m->find(".body");
  b->clear(), b->scroll = 0;
  for (const ElP &e : body) b->append(e);
  m->hide(false), onClose = std::move(how.onClose);
}
void close() {
  if (!shown()) return;
  $("#modal")->hide(true);
  const auto f = std::move(onClose);
  onClose = nullptr;
  if (f) f();
}
} // namespace Modal
