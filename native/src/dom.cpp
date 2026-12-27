// 요소, HTML 읽기, 선택자
#include "select.hpp"

namespace Ui {
Doc doc;

// ------------------------------------------------ 요소
static void later(El &e) { doc.styleDirty = true, e.dirty = true; }
/** 이 요소에 얽힌 규칙이 다시 골라져야 한다. 뒤따르는 형제(~, +)와 위의 요소(:has)까지 */
static void stale(El &e, string_view name) {
  later(e);
  if (Rules::sideNames.contains(string(name)) && e.parent) { bool past = false; for (const ElP &k : e.parent->kids) { if (past) later(*k); past |= k.get() == &e; } }
  if (Rules::hasNames.contains(string(name)) && doc.html) later(*doc.html);
}
void El::touch() { later(*this); }
void El::loosen() {
  const auto drop = [](El &e) { e.memo.clear(), e.state = -1, e.due = false, e.intrEra = 0; };
  for (const ElP &k : kids) if (k->anon) drop(*k->anon);
  for (El *q = this; q; q = q->parent) { drop(*q); if (q->anon) drop(*q->anon); if (!q->isText() && q->now && q->f().pos >= Pos::absolute) break; }
}
void El::stir() {
  loosen();
  const El *root = this;
  while (root->parent) root = root->parent;
  if (root != doc.html.get()) return; // 화면에 붙지 않은 것은 놓을 자리가 없다. 붙일 때 그 부모가 자리를 다시 잡는다
  for (El *q : doc.stirred) if (q == this) return;
  doc.stirred.push_back(this);
}
void El::paint() { if (shown) stain(ink); }
static void wake(El &e) { // 새로 들어오거나 나간 자식의 이름이 :has 에 걸리는지
  if (Rules::hasNames.empty()) return;
  bool hit = !e.id.empty() && Rules::hasNames.contains("#" + e.id);
  for (const string &c : e.cls) hit |= Rules::hasNames.contains("." + c);
  if (hit && doc.html) return later(*doc.html);
  for (const ElP &k : e.kids) if (!k->isText()) wake(*k);
}
El &El::on(string_view c, bool yes) {
  for (size_t i = 0; i < cls.size(); i++) if (cls[i] == c) { if (!yes) cls.erase(cls.begin() + i), stale(*this, "." + string(c)); return *this; }
  if (yes) cls.emplace_back(c), stale(*this, "." + string(c));
  return *this;
}
static vector<string> split(string_view s) { vector<string> v; for (size_t i = 0; i < s.size();) { while (i < s.size() && isspace((u8)s[i])) i++; const size_t a = i; while (i < s.size() && !isspace((u8)s[i])) i++; if (i > a) v.emplace_back(s.substr(a, i - a)); } return v; }
El &El::setClass(string_view s) { auto v = split(s); if (v == cls) return *this; const auto old = cls; cls = std::move(v); for (const string &c : old) stale(*this, "." + c); for (const string &c : cls) stale(*this, "." + c); return *this; }
string El::attr(string_view k) const { for (const auto &[a, v] : attrs) if (a == k) return v; return k == "id" ? id : ""; }
bool El::hasAttr(string_view k) const { if (k == "hidden") return hidden; if (k == "disabled") return disabled; for (const auto &[a, v] : attrs) if (a == k) return true; return false; }
El &El::attr(string_view k, string_view v) {
  if (k == "class") return setClass(v);
  if (k == "id") { id = v, later(*this); return *this; }
  if (k == "hidden") return hide(true);
  if (k == "disabled") return able(false);
  if (k == "checked") { checked = true; return *this; }
  if (k == "value") { value = v, fresh = true, stir(); return *this; }
  if (k == "style") { inl.clear(); for (auto &[p, q] : Rules::pairs(v)) inl.emplace_back(p, q); later(*this); return *this; }
  for (auto &[a, w] : attrs) if (a == k) { if (w != v) w = v, loosen(), stale(*this, "[" + string(k)); return *this; }
  attrs.emplace_back(k, v), loosen(), stale(*this, "[" + string(k));
  return *this;
}
El &El::dropAttr(string_view k) {
  if (k == "hidden") return hide(false);
  if (k == "disabled") return able(true);
  for (size_t i = 0; i < attrs.size(); i++) if (attrs[i].first == k) { attrs.erase(attrs.begin() + i), loosen(), stale(*this, "[" + string(k)); break; }
  return *this;
}
El &El::hide(bool yes) { if (hidden != yes) hidden = yes, stale(*this, "[hidden"); return *this; }
El &El::style(string_view k, string_view v) {
  for (size_t i = 0; i < inl.size(); i++) if (inl[i].first == k) {
    if (v.empty()) inl.erase(inl.begin() + i), later(*this);
    else if (inl[i].second != v) inl[i].second = v, later(*this);
    return *this;
  }
  if (!v.empty()) inl.emplace_back(k, v), later(*this);
  return *this;
}
El &El::style(string_view k, double v) { char b[40]; snprintf(b, sizeof b, "%.6g", v); return style(k, b); }
El &El::html(string_view s) { clear(); for (const ElP &e : Ui::parse(s)) append(e); return *this; }
El &El::say(string_view s) {
  if (kids.size() == 1 && kids[0]->isText()) { if (kids[0]->data == s) return *this; kids[0]->data = s, kids[0]->fresh = true, stir(); if (s.empty()) clear(); return *this; }
  if (s.empty() && kids.empty()) return *this;
  clear();
  if (s.empty()) return *this;
  const ElP t = std::make_shared<El>("#text");
  t->data = s, append(t);
  return *this;
}
string El::words() const { if (isText()) return data; string s; for (const ElP &k : kids) s += k->words(); return s; }
static void gone(El &e) {
  if (doc.focus == &e) doc.focus = nullptr, e.focus = e.ring = false;
  std::erase(doc.stirred, &e);
  e.shown = e.hover = e.active = false, e.mine = e.ink = {}, e.memo.clear(), e.state = -1, e.due = false, e.intrEra = 0;
  if (e.anon) std::erase(doc.stirred, e.anon.get());
  for (const ElP &q : {e.before, e.after}) if (q) gone(*q);
  for (const ElP &k : e.kids) gone(*k);
}
El &El::append(const ElP &e, int at) {
  if (e->parent) e->remove();
  e->parent = this, kids.insert(at < 0 ? kids.end() : kids.begin() + std::min<size_t>(at, kids.size()), e);
  if (e->isText()) { if (now) stir(); } else wake(*e);
  later(Rules::empties || !e->isText() ? *this : *e), stir();
  return *this;
}
El &El::clear() { raw.clear(); if (kids.empty()) return *this; for (const ElP &k : kids) k->paint(), wake(*k), gone(*k), k->parent = nullptr; kids.clear(), later(*this), stir(); return *this; }
void El::remove() {
  if (!parent) return;
  const ElP me = shared_from_this();
  El *p = parent;
  paint(), wake(*this), gone(*this), std::erase(p->kids, me), parent = nullptr, later(*p), p->stir();
}
El *El::up(string_view sel) { for (El *q = this; q; q = q->parent) if (!q->isText() && matches(*q, sel)) return q; return nullptr; }
bool El::is(string_view sel) const { return matches(*this, sel); }
static void collect(El &e, const vector<Rules::Complex> &list, vector<El *> &out, bool one) {
  for (const ElP &k : e.kids) {
    if (k->isText()) continue;
    for (const auto &c : list) if (Rules::hits(*k, c)) { out.push_back(k.get()); if (one) return; break; }
    collect(*k, list, out, one);
    if (one && !out.empty()) return;
  }
}
El *El::find(string_view sel) { vector<El *> v; collect(*this, Rules::selector(sel), v, true); return v.empty() ? nullptr : v[0]; }
vector<El *> El::all(string_view sel) { vector<El *> v; collect(*this, Rules::selector(sel), v, false); return v; }
static El *byId(El &e, string_view id) { for (const ElP &k : e.kids) { if (k->isText()) continue; if (k->id == id) return k.get(); if (El *f = byId(*k, id)) return f; } return nullptr; }
El *$(string_view sel) { if (sel[0] == '#' && sel.find_first_of(" .:[>,") == sel.npos) return byId(*doc.html, sel.substr(1)); if (sel == "body") return doc.body.get(); return doc.html->find(sel); }
vector<El *> $$(string_view sel) { return doc.html->all(sel); }

// ------------------------------------------------ HTML
static void utf8(string &s, u32 c) { if (c < 128) s += (char)c; else if (c < 0x800) s += (char)(0xC0 | c >> 6), s += (char)(0x80 | (c & 63)); else if (c < 0x10000) s += (char)(0xE0 | c >> 12), s += (char)(0x80 | (c >> 6 & 63)), s += (char)(0x80 | (c & 63)); else s += (char)(0xF0 | c >> 18), s += (char)(0x80 | (c >> 12 & 63)), s += (char)(0x80 | (c >> 6 & 63)), s += (char)(0x80 | (c & 63)); }
static string plain(string_view s) { // &amp; 따위를 푼다
  static const std::unordered_map<string, u32> NAMES = {{"amp", '&'}, {"lt", '<'}, {"gt", '>'}, {"quot", '"'}, {"apos", '\''}, {"nbsp", 0xA0}, {"times", 0xD7}, {"middot", 0xB7}, {"rarr", 0x2192}, {"larr", 0x2190}, {"hellip", 0x2026}, {"ndash", 0x2013}, {"mdash", 0x2014}};
  string o;
  for (size_t i = 0; i < s.size(); i++) {
    if (s[i] == '&') if (const size_t e = s.find(';', i); e != s.npos && e - i < 10) {
      const string n(s.substr(i + 1, e - i - 1));
      if (n[0] == '#') { utf8(o, n[1] == 'x' ? strtoul(n.c_str() + 2, nullptr, 16) : strtoul(n.c_str() + 1, nullptr, 10)), i = e; continue; }
      if (const auto f = NAMES.find(n); f != NAMES.end()) { utf8(o, f->second), i = e; continue; }
    }
    o += s[i];
  }
  return o;
}
string esc(string_view s) { string o; for (const char c : s) c == '&' ? o += "&amp;" : c == '<' ? o += "&lt;" : c == '>' ? o += "&gt;" : c == '"' ? o += "&quot;" : o += c; return o; }
vector<ElP> parse(string_view s) {
  static const std::unordered_set<string> ALONE = {"br", "img", "input", "hr", "meta", "link"};
  vector<ElP> top, open;
  size_t i = 0;
  const auto put = [&](const ElP &e) { if (open.empty()) top.push_back(e); else e->parent = open.back().get(), open.back()->kids.push_back(e); };
  while (i < s.size()) {
    if (s[i] != '<') {
      const size_t e = std::min(s.find('<', i), s.size());
      const ElP t = std::make_shared<El>("#text");
      t->data = plain(s.substr(i, e - i)), put(t), i = e;
      continue;
    }
    if (s.substr(i, 4) == "<!--") { i = s.find("-->", i) + 3; continue; }
    if (s[i + 1] == '/') {
      const size_t e = s.find('>', i);
      const string_view n = s.substr(i + 2, e - i - 2);
      for (size_t k = open.size(); k--;) if (open[k]->tag == n) { open.resize(k); break; }
      i = e + 1;
      continue;
    }
    size_t e = ++i;
    while (e < s.size() && !isspace((u8)s[e]) && s[e] != '>' && s[e] != '/') e++;
    const ElP q = std::make_shared<El>(s.substr(i, e - i));
    i = e;
    bool shut = false;
    while (i < s.size() && s[i] != '>') {
      if (isspace((u8)s[i])) { i++; continue; }
      if (s[i] == '/') { shut = true, i++; continue; }
      e = i;
      while (e < s.size() && s[e] != '=' && s[e] != '>' && s[e] != '/' && !isspace((u8)s[e])) e++;
      const string_view k = s.substr(i, e - i);
      string v;
      i = e;
      if (i < s.size() && s[i] == '=') {
        const char c = s[++i];
        if (c == '"' || c == '\'') e = s.find(c, i + 1), v = plain(s.substr(i + 1, e - i - 1)), i = e + 1;
        else { e = i; while (e < s.size() && !isspace((u8)s[e]) && s[e] != '>') e++; v = plain(s.substr(i, e - i)), i = e; }
      }
      q->attr(k, v);
    }
    i++;
    if ((q->tag == "li" || q->tag == "dt" || q->tag == "dd" || q->tag == "p") && !open.empty() && open.back()->tag == q->tag) open.pop_back();
    put(q);
    if (!shut && !ALONE.contains(q->tag)) open.push_back(q);
  }
  return top;
}
ElP make(string_view tag, string_view cls, string_view html) { const ElP e = std::make_shared<El>(tag); e->cls = split(cls); if (!html.empty()) e->html(html); return e; }

// ------------------------------------------------ 선택자
namespace Rules {
std::unordered_set<string> sideNames, hasNames;
bool empties = false;
static bool word(char c) { return isalnum((u8)c) || c == '-' || c == '_' || (u8)c > 127; }
static string name(string_view s, size_t &i) { const size_t a = i; while (i < s.size() && word(s[i])) i++; return string(s.substr(a, i - a)); }
static Compound compound(string_view s, size_t &i) {
  Compound c;
  while (i < s.size()) {
    if (s[i] == '*') { i++; continue; }
    if (s[i] == '#') { c.id = name(s, ++i), c.b += 1 << 20; continue; }
    if (s[i] == '.') { c.cls.push_back(name(s, ++i)), c.b += 1 << 10; continue; }
    if (s[i] == '[') {
      size_t e = s.find(']', i);
      string_view q = s.substr(i + 1, e - i - 1);
      const size_t k = q.find('=');
      Attr a{string(q.substr(0, k == q.npos ? q.size() : k)), "", k != q.npos};
      if (a.eq) { string_view v = q.substr(k + 1); if (v[0] == '"' || v[0] == '\'') v = v.substr(1, v.size() - 2); a.val = v; }
      c.attrs.push_back(a), c.b += 1 << 10, i = e + 1;
      continue;
    }
    if (s[i] == ':') {
      if (s[i + 1] == ':') { i += 2, c.pseudo = name(s, i), c.b += 1; continue; }
      Pseudo p;
      p.name = name(s, ++i);
      if (i < s.size() && s[i] == '(') {
        int d = 1;
        size_t e = i + 1;
        while (e < s.size() && d) { if (s[e] == '(') d++; if (s[e] == ')') d--; e++; }
        const string_view in = s.substr(i + 1, e - i - 2);
        if (p.name == "nth-child") p.n = in == "odd" ? -1 : in == "even" ? -2 : atoi(string(in).c_str()), c.b += 1 << 10;
        else { p.of = parseList(in); int most = 0; for (const Complex &q : p.of) most = std::max(most, q.weight); c.b += most; }
        i = e;
      } else if (p.name == "root") c.root = true, c.b += 1 << 10;
      else c.b += 1 << 10;
      if (p.name != "root") c.pseudos.push_back(std::move(p));
      continue;
    }
    if (word(s[i])) { c.tag = name(s, i), c.b += 1; continue; }
    break;
  }
  return c;
}
vector<Complex> parseList(string_view s) {
  vector<Complex> out;
  size_t i = 0;
  while (i < s.size()) {
    Complex q;
    char comb = ' ';
    while (i < s.size() && s[i] != ',') {
      while (i < s.size() && isspace((u8)s[i])) i++;
      if (i < s.size() && (s[i] == '>' || s[i] == '~' || s[i] == '+')) { comb = s[i++]; continue; }
      if (i >= s.size() || s[i] == ',') break;
      const size_t was = i;
      Compound c = compound(s, i);
      if (i == was) { i++; continue; }
      c.comb = comb, comb = ' ', q.weight += c.b, q.parts.push_back(std::move(c));
    }
    i++;
    if (!q.parts.empty()) q.pseudo = q.parts.back().pseudo, out.push_back(std::move(q));
  }
  return out;
}
const vector<Complex> &selector(string_view s) { static std::unordered_map<string, vector<Complex>> all; auto [at, fresh] = all.try_emplace(string(s)); if (fresh) at->second = parseList(s); return at->second; }
static const El *side(const El &e, int by, bool type = false) { // 앞이나 뒤의 형제
  if (!e.parent) return nullptr;
  const auto &k = e.parent->kids;
  int i = 0;
  while (k[i].get() != &e) i++;
  for (i += by; i >= 0 && i < (int)k.size(); i += by) if (!k[i]->isText() && (!type || k[i]->tag == e.tag)) return k[i].get();
  return nullptr;
}
static bool anyBelow(const El &e, const El &top, const Complex &c) { for (const ElP &k : e.kids) if (!k->isText() && (hits(*k, c) || anyBelow(*k, top, c))) return true; return false; }
static bool one(const El &e, const Pseudo &p) {
  const string &n = p.name;
  if (n == "hover") return e.hover;
  if (n == "active") return e.active;
  if (n == "focus") return e.focus;
  if (n == "focus-visible") return e.focus && e.ring;
  if (n == "disabled") return e.disabled;
  if (n == "checked") return e.checked;
  if (n == "empty") { for (const ElP &k : e.kids) if (!k->isText() || !k->data.empty()) return false; return true; }
  if (n == "not") { for (const Complex &c : p.of) if (hits(e, c)) return false; return true; }
  if (n == "is" || n == "where") { for (const Complex &c : p.of) if (hits(e, c)) return true; return false; }
  if (n == "has") { for (const Complex &c : p.of) if (anyBelow(e, e, c)) return true; return false; }
  if (n == "first-child") return !side(e, -1);
  if (n == "last-child") return !side(e, 1);
  if (n == "first-of-type") return !side(e, -1, true);
  if (n == "nth-child") { int i = 1; for (const El *q = &e; (q = side(*q, -1));) i++; return p.n > 0 ? i == p.n : p.n == -1 ? i % 2 == 1 : i % 2 == 0; }
  return false;
}
bool hitsOne(const El &e, const Compound &c, bool still) {
  if (!c.tag.empty() && c.tag != e.tag) return false;
  if (!c.id.empty() && c.id != e.id) return false;
  for (const string &q : c.cls) if (!e.has(q)) return false;
  if (c.root && e.parent) return false;
  for (const Attr &a : c.attrs) { if (!e.hasAttr(a.key)) return a.key == "type" && a.val == "text" && e.tag == "input" && !e.hasAttr("type"); if (a.eq && e.attr(a.key) != a.val) return false; }
  for (const Pseudo &p : c.pseudos) if (!(still && (p.name == "hover" || p.name == "active")) && !one(e, p)) return false;
  return true;
}
static bool climb(const El &e, const Complex &c, int i) {
  if (!hitsOne(e, c.parts[i])) return false;
  if (!i) return true;
  switch (c.parts[i].comb) {
    case '>': return e.parent && climb(*e.parent, c, i - 1);
    case '+': { const El *q = side(e, -1); return q && climb(*q, c, i - 1); }
    case '~': for (const El *q = &e; (q = side(*q, -1));) if (climb(*q, c, i - 1)) return true; return false;
    default: for (const El *q = e.parent; q; q = q->parent) if (climb(*q, c, i - 1)) return true; return false;
  }
}
bool hits(const El &e, const Complex &c) { return climb(e, c, (int)c.parts.size() - 1); }
} // namespace Rules
bool matches(const El &e, string_view sel) { for (const auto &c : Rules::selector(sel)) if (Rules::hits(e, c)) return true; return false; }
} // namespace Ui
