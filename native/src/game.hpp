// 게임의 화면과 진행이 함께 쓰는 것. 이름은 웹 게임의 js 와 같다 (hud.js, keys.js, cards.js, rank.js, main.js ...)
#pragma once
#include "art.hpp"
#include "input.hpp"
#include "seen.hpp"
#include "sound.hpp"
#include "task.hpp"
#include "view.hpp"

using std::function;
using std::string_view;
using Ui::$, Ui::$$, Ui::El, Ui::ElP, Ui::esc, Ui::Event;

// ------------------------------------------------ 글
string num(double v); // 자바스크립트가 적는 수
string fixed(double v, int n);
string comma(double v); // 1,234
inline void piece(string &o, string_view s) { o += s; }
inline void piece(string &o, const string &s) { o += s; }
inline void piece(string &o, const char *s) { o += s; }
inline void piece(string &o, char c) { o += c; }
template <class N> requires(std::is_arithmetic_v<N> && !std::is_same_v<N, bool>) void piece(string &o, N v) { o += num((double)v); }
template <class... A> string cat(const A &...a) { string o; (piece(o, a), ...); return o; }
template <class L, class F> string join(const L &list, F f, string_view gap = "") { string o; bool first = true; for (const auto &q : list) { if (!first) o += gap; first = false, o += f(q); } return o; }
/** 받침이 있으면 앞의 조사, 없으면 뒤의 조사 */
string josa(const string &w, const char *a, const char *b);
size_t letters(string_view s); // 글자의 수

// ------------------------------------------------ 요소
inline ElP el(string_view tag, string_view cls = "", string_view html = "") { return Ui::make(tag, cls, html); }
ElP button(string_view cls, string_view html, function<void()> f);
inline void setText(El *n, string_view t) { n->say(t); }
void setHtml(El *n, const string &t); // 바뀌었을 때만 고친다
inline void setCls(El *n, string_view t) { n->setClass(t); }
int indexOf(const El *n); // 형제 가운데 몇 번째인지
void again(El *n, string_view cls); // 움직임을 처음부터 다시 튼다
double wideOf(El *n), tallOf(El *n); // offsetWidth, offsetHeight
string iconAt(int i); // 3D 로 구운 그림 묶음(assets/ui/icons.webp)에서 i 번째 그림
string orbHtml(int t, int l = 1);
inline string orbHtml(const OrbAt &o) { return orbHtml(o.t, o.l); }
namespace Icon { enum { rally = 10, recall, coin, soul, wheel, rift, boon, flash = 20, heal }; }
extern Json Menus; // 웹에서 뽑아 온 메뉴의 글과 그림 (native/tools/data.mjs 의 ui)

// ------------------------------------------------ 저장
namespace Store {
void open(const std::wstring &file); // 부르지 않으면 적어 두지 않는다
const Json &get(string_view k);
double num(string_view k, double other);
string text(string_view k, string_view other = "");
void set(string_view k, Json v);
} // namespace Store

// ------------------------------------------------ 키
namespace Keys {
struct Item { string id, name, first; };
struct Group { string name; vector<Item> list; };
void load();
const vector<Group> &groups();
string name(string_view id);
string act(const string &code); // 눌린 키가 하는 동작. 없으면 빈 글
bool dir(const string &code, double &x, double &z);
/** 이미 다른 동작이 쓰는 키면 맞바꾼다. 바뀐 다른 동작의 id, 없으면 빈 글, 쓸 수 없는 키면 값이 없다 */
std::optional<string> set(const string &id, const string &code);
void reset();
string span(string_view kind);
string cap(string_view id);
void paint();
string title(string_view id);
bool changed();
} // namespace Keys

// ------------------------------------------------ 창
namespace Modal {
struct How { bool slim = false, mid = false, wide = false; function<void()> onClose; };
extern function<void()> onClose;
void open(string_view title, const vector<ElP> &body, How how = {});
inline void open(string_view title, const ElP &body, How how = {}) { open(title, vector<ElP>{body}, std::move(how)); }
void close();
bool shown();
} // namespace Modal

// ------------------------------------------------ 대장간: 금속으로 깎은 판과 글씨, 카드의 금테, 시작 로고 (forge.cpp). 상점의 3D (desk.cpp)
namespace Forge {
extern bool on; // 쓸 수 있는지
V3 tintOf(const string &card);
void ahead(const Pack &pack); // 시작 로고의 밑그림을 다른 가닥에서 미리 푼다
void home(), homeEnd(), homeRest(), homeWake();
void size(); // 창의 크기가 바뀌었다
void frame(double ms); // 한 장면마다
/** 카드 앞면을 찍는다. 준비가 안 됐으면 null */
Later<void *> face(ElP card, string type);
void card(El &box, const string &type, int side);
void cardLeave(), cardEnd();
struct Show { double hit, swell, end; };
Later<void> intro(ElP box, Show s, Later<void> skip, function<void()> onStart);
/** 돌고 있는 구슬 한 알의 그림 (Direct2D 의 것, 위아래가 뒤집혀 있다). 다른 장면을 그리는 중이면 null */
void *brush(int type, double yaw, double tilt, double t, double hot);
} // namespace Forge
/** 유닛 고르기 카드 앞에 서는 3D 유닛들 (stand.cpp) */
namespace Stand { void open(int sel), choose(int i), frame(double ms); }
namespace Desk {
struct Spot { double x, y, r; };
struct Row { vector<OrbAt> o; bool can, sel; int on, gone; };
struct State { vector<OrbAt> bag; int pick, drag; vector<Row> rows; bool draw, here; double price; };
void load(El *shop);
void open(), close();
void sync(State s);
void frame(double ms);
std::optional<Spot> where(int row, int i);
bool hides(int pick);
bool drawn(int t, const string &name, int n);
bool sold(int t, std::optional<Spot> at);
void loosed(int t, std::optional<Spot> at, int n);
bool fitted(int slot, int n, int t, std::optional<Spot> at, int old, int back);
void fused(int t, std::optional<Spot> at, std::optional<Spot> mate, int i);
} // namespace Desk

// ------------------------------------------------ 카드와 도움말
namespace Cards {
ElP make(const string &type, string_view label = "");
void cast(El *box);
void codex();
void fate(int i, double s);
void stop(), close();
bool shown();
} // namespace Cards
namespace Guide {
ElP make(function<void(int)> codex);
void turn(El *guide, int d);
void show(El *guide, int i);
} // namespace Guide

// ------------------------------------------------ 대전 화면
namespace HUD {
struct Act { string name; function<void()> f; string cls; };
struct End { bool lose = false, big = false; vector<Act> acts; Json stat; string names[2]; ElP extra; };
void build();
void start(int p, const string names[2], function<void(Json)> send);
void fresh();
void draw(const SeenP &v, double dt, int aim = -1);
void hear(const Json &e);
void toast(string_view t, string_view color = "#ffd9a8");
void hint(string_view t, double s = 6);
void news(string_view title, string_view text, string_view color = "#ffe2a0", double s = 3);
void banner(string_view title, string_view text, End o = {});
void shop(bool on), shop();
void board(bool on);
void mapSize(int step = 1);
void equip(int i);
bool shopping();
void curtain(bool win);
void veil();
void hideBanner();
void hide();
} // namespace HUD
namespace Prep {
void open(const Seen &v, function<void(Json)> tell, int sel);
void pick(int i);
void update(const Seen &v);
void close();
} // namespace Prep

// ------------------------------------------------ 경쟁전의 점수
namespace Rank {
using Points = std::optional<int>;
constexpr int STEP = 100, TIER_SPAN = 500, MAX_POINTS = 4000, PLACEMENTS = 5, BOT_TOP = 1500, START = 1250;
struct Of { int tier = -1; string id = "none", name = "배치 전"; int div = 0, pct = 0; string label = "배치 전"; };
struct State { Points points; int hidden = START, placed = 0, wins = 0, losses = 0, streak = 0; bool guard = false; Points peak; Json json() const; };
struct Game { bool win = false, left = false, bot = false; std::optional<double> foe; };
struct Change { bool placing = false, done = false, win = false, guarded = false, promoted = false, demoted = false, tierUp = false, tierDown = false; int placed = 0, delta = 0; Of before, after; vector<string> tags; };
/** 사람의 소개 */
struct Card { string name = "상대"; Points points, rating; int k = 1; string uid; bool bot = false; Json json() const; static Card of(const Json &j); };
extern const std::pair<const char *, const char *> TIERS[8];
Of rankOf(Points p);
std::pair<State, Change> apply(const State &st, const Game &g);
State sanitize(const Json &x);
const State &profile();
void save(const State &s);
Card card();
Card readCard(const Json &x);
bool botPlays();
Card botCard();
Change record(bool win, const Card *foe, bool left);
void open(const Card &foe);
std::optional<std::pair<Card, Change>> settleAbandoned();
} // namespace Rank
namespace Ranked {
string emblem(const Rank::Of &r, string_view cls = "");
void render();
void meet(string_view title = "", const Rank::Card &me = {}, const Rank::Card *foe = nullptr);
ElP result(const Rank::Change &c);
string pct(int d);
} // namespace Ranked

// ------------------------------------------------ 친구 화면
namespace Social {
struct Hooks { function<string()> name; function<void(string_view, string_view)> toast; function<void(string)> invite; function<void(string, bool)> answer; function<void()> login; };
const string &icon(string_view name);
void init(Hooks h);
void render();
void open();
struct Face { string uid, name, tag; int k = -1; Rank::Points points; bool ok = false, mine = false; string state; };
void invited(const Face &f);
void uninvited(const string &uid);
void asked(const vector<Face> &list);
void accepted(const Face &f);
} // namespace Social

// ------------------------------------------------ 윈도우의 창 (main.cpp)
namespace Install {
void show(); // 처음으로 창을 보인다
extern bool wide; // 전체 화면인지
void full(bool on);
void open(); // 끝낼지 묻는다
void quit();
void again(); // 끝내면서 받아 둔 새 버전으로 바꿔 다시 켠다
void link(const string &url); // 웹 주소를 브라우저로 연다
extern bool focused;
/** 에임 감도를 바꿨을 때 커서를 붙잡는다 */
void grip(bool on, double sens);
} // namespace Install

// ------------------------------------------------ 진행
namespace App {
struct Mouse { double x = 0, y = 0; bool r = false; double rt = 0; bool pin = false, tap = false, world = true; };
struct Options { bool smart = true; double sens = 1; };
struct Graphics { bool autoRes = true; double res = 1; int shadow = 2048; bool refl = true, bloom = true; int aa = 4, cap = -1; bool fps = false; };
struct Look { string by; int i = -1; double x = 0, z = 0; };
extern Mouse mouse;
extern Options opt;
extern Graphics gfx;
extern std::optional<Look> look;
extern View::Hall hall;
extern string hallView, level;

string myName();
// 조작 (match.cpp)
void controls(); // 키와 마우스를 듣기 시작한다
void push(Json a);
void cast(int k, bool byKey = false);
void spell(int i);
void soul(int i);
void gaze(const string &by, int i, double x = 0, double z = 0, bool drag = false);
bool playing();
void setOpt();
// 화면 (home.cpp)
void home(bool stay = false);
void view(const string &v);
void showHow(int page = 0, function<void()> back = nullptr);
ElP options(const ElP &more = nullptr);
void note(string_view title, string_view text);
void say(string_view text, string_view kind = "");
void shut();
void veil();
void enterHall();
std::optional<Rank::Change> settle(const string &mode, const Rank::Card &foe, bool win, bool left = false, std::optional<Later<string>> check = {}); // check = 상대의 셈을 되짚어 본 결과. 빈 글이면 맞다
void forfeit(bool win, const std::optional<Rank::Change> &c, bool old = false);
void setGfx();
Later<void> boot();
void frame(double t); // 한 장면
double wish();        // 이 간격(ms)보다 자주 밀리면 해상도를 낮춘다
bool busy();          // 다른 대전을 시작할 수 없는 때인지
bool asking();        // 창을 닫기 전에 물어야 하는 때인지
bool paused();        // 발동 카드가 떠 있어 장면이 멈춰 있는지
const void *fighting(); // 지금의 대전. 없으면 null
void scene(const char *name); // 마지막 장면의 박자
void leave();         // 창이 닫힌다
void behind();        // 창이 가려져 있는 동안
extern bool ready;    // 첫 화면이 떴는지
void updates(const std::wstring &folder); // 새 버전이 나오면 홈에서 창을 띄운다. folder = 프로그램이 있는 곳
} // namespace App
