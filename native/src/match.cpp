// 조작 받기와 대전 돌리기: 컴퓨터, 방장, 참가자 (js/main.js 의 앞부분)
#include "play.hpp"
#include "render.hpp"

namespace App {
Mouse mouse;
Options opt;
std::optional<Look> look; // 누르고 있는 동안 들여다보는 아군이나 지도의 한 곳
std::shared_ptr<Match> match;

// ------------------------------------------------ 조작
// 왼쪽 단추를 한 번 누를 때마다 마우스 쪽으로 한 발 쏜다. 적이 없어도 나간다. 오른쪽 단추를 누르는 동안 공격 범위가 보인다. 걷기와 스킬, 영혼 옮기기의 키는 keys.cpp 에 있다
static std::unordered_set<string> key; // 눌려 있는 키
static double zoom = 1, firing = 0;
static string eyeSent;
static int aim = -1;
static bool viaKey = false;
struct Step { double at, x, z; };
static vector<Step> steps = {{0, 0, 0}};
static vector<Json> acts;

static Json say(const char *t) { Json j = Json::object(); j.set("t", t); return j; }
void push(Json a) { if (match && acts.size() < 12) acts.push_back(std::move(a)); }
void clearActs() { acts.clear(); }
static Json &spot(Json &j) { const V3 g = R::ground(mouse.x, mouse.y); j.set("x", r2(g.x)), j.set("z", r2(g.z)); return j; }
bool playing() { return match && match->v && match->v->ph == "fight" && !match->v->ho && !Modal::shown(); }
static const UnitSeen *unit() { return match && match->v ? &match->v->u[match->p * TEAM + match->v->me.sel] : nullptr; }
void setOpt() { Json j = Json::object(); j.set("smart", opt.smart), j.set("sens", opt.sens), Store::set("opt", j); }
void gaze(const string &by, int i, double x, double z, bool drag) { if (playing() && (!drag || (look && look->by == by))) look = Look{by, i, x, z}; }
static void unlook(const string &by = "") { if (look && (by.empty() || look->by == by)) look.reset(); }
void soul(int i) { if (!playing()) return; Json j = say("soul"); j.set("i", i), push(j); }

/** 걷는 쪽이 바뀌면 알린다 */
static void walk(bool on) {
  double x = 0, z = 0;
  if (on) for (const string &k : key) { double a, b; if (Keys::dir(k, a, b)) x += a, z += b; }
  x = (x > 0) - (x < 0), z = (z > 0) - (z < 0);
  if (x && z) x *= 0.7071, z *= 0.7071;
  if (steps.back().x == x && steps.back().z == z) return;
  const double at = nowMs();
  steps.push_back({at, x, z});
  Json j = say("dir");
  j.set("mx", x), j.set("mz", z), push(j);
  while (steps.size() > 2 && steps[1].at < at - 800) steps.erase(steps.begin());
}
static void fire(int k) { aim = -1; Json j = say("cast"); j.set("k", SKILL_KEYS[k]), push(spot(j)); }
/** 스킬을 겨누거나, 겨눌 것이 없으면 바로 쓴다 */
void cast(int k, bool byKey) {
  const UnitSeen *q = unit();
  if (!playing() || !q || !q->alive) return;
  if (!q->sk[k] || q->cd[k] > 0.35 || D.skills[q->slot][k].type == SELF) return fire(k);
  aim = k, viaKey = byKey && opt.smart;
}
/** 점멸은 걷는 쪽으로 가므로, 방금 누른 이동 키부터 알린다 */
void spell(int i) { if (!playing() || !unit() || !unit()->alive) return; walk(true); Json j = say("spell"); j.set("i", i), push(j); }

static bool grip = false, gripWas = false; // 커서를 붙잡고 있는지. 에임 감도가 100% 가 아닐 때만 붙잡는다 (main.cpp)
static bool gripWant() { return opt.sens != 1 && playing() && !match->over && !HUD::shopping() && Install::focused; }
static void gripSet(bool on) { if (grip != on) grip = on, Install::grip(on, opt.sens); }

static int digit(const string &id, const char *kind) { const string k = kind; return id.size() == k.size() + 1 && id.starts_with(k) ? id.back() - '0' : 0; }
static bool field(const Event &e) { return e.target && e.target->tag == "input"; }
static bool within(const Event &e, const char *sel) { return e.target && e.target->up(sel); }

static void down(Event &e) {
  if (e.code == "Escape") {
    if (Cards::shown() && Modal::shown()) return Cards::close();
    if (Modal::shown()) return Modal::close();
    if (aim >= 0) { aim = -1; return; }
    if (HUD::shopping()) return HUD::shop(false);
    if (match) return match->menu();
    if (hallView != "main") return view(hallView == "level" ? "play" : "main");
  }
  const string id = Keys::act(e.code);
  double wx, wz;
  const bool way = Keys::dir(e.code, wx, wz);
  if (Modal::shown() && way && wx) if (El *g = $("#modal .guide")) Guide::turn(g, (int)wx);
  if (!match || Modal::shown() || field(e)) return;
  if (e.code == "Tab" || e.code == "Space" || e.code == "AltLeft" || way || (!id.empty() && !e.ctrl)) e.prevented = true;
  if (e.repeat) return;
  key.insert(e.code);
  const int s = digit(id, "soul"), l = digit(id, "look");
  if (s && match->v && match->v->ph == "prep") return Prep::pick(s - 1);
  if (id == "skip" && match->v && match->v->ph == "count") return match->skip();
  if (!playing() || e.ctrl || e.alt) return;
  if (s) return HUD::shopping() ? HUD::equip(s - 1) : soul(s - 1);
  if (l) return gaze(e.code, l - 1);
  if (id == "q" || id == "r") cast(id == "r", true);
  else if (id == "heal") spell(HEAL);
  else if (id == "flash") spell(FLASH);
  else if (id == "rally") spell(RALLY);
  else if (id == "recall") push(say("recall"));
  else if (id == "shop") HUD::shop();
  else if (id == "map") HUD::mapSize();
  else if (id == "board") HUD::board(true);
}
void controls() {
  static const char *PANEL = "#console, #shop, #board, .mate, #mapbox, button";
  Ui::listen("keydown", down);
  Ui::listen("keyup", [](Event &e) {
    key.erase(e.code), unlook(e.code);
    const string id = Keys::act(e.code);
    if (aim >= 0 && id == SKILL_KEYS[aim] && viaKey && playing()) fire(aim);
    if (id == "board") HUD::board(false);
  });
  Ui::listen("blur", [](Event &e) { if (e.target) return; key.clear(), unlook(), HUD::board(false), mouse.r = false; if (viaKey) aim = -1; });
  Ui::listen("pointermove", [](Event &e) { mouse.x = e.x, mouse.y = e.y, mouse.world = !within(e, PANEL); });
  Ui::listen("pointerdown", [](Event &e) {
    if (!playing() || within(e, "button, input, #modal, #console, #shop, #board, #mapbox")) return;
    mouse.x = e.x, mouse.y = e.y;
    if (e.button == 2) { // 누르는 동안 공격 범위를 본다. 잇달아 두 번 누르면 계속 보이고, 다시 두 번 누르면 꺼진다
      const bool twice = nowMs() - mouse.rt < 350;
      aim = -1, mouse.r = true, mouse.rt = twice ? -1e9 : nowMs();
      if (twice) mouse.pin = !mouse.pin, Sound::click(), HUD::toast(mouse.pin ? "공격 범위를 계속 보여 줍니다" : "공격 범위 고정을 풀었습니다", "#bfe0ff");
    }
    if (e.button == 0) { if (aim >= 0) fire(aim); else mouse.tap = true; }
  });
  Ui::listen("pointerup", [](Event &e) { if (e.button == 2) mouse.r = false; if (e.button == 0) unlook("mouse"); });
  Ui::listen("wheel", [](Event &e) { if (playing() && mouse.world) zoom = clampd(zoom * (e.wheel > 0 ? 1.07 : 0.935), 0.7, 1); });
}
/** 한 장면의 조작 */
static std::optional<View::Aim> handle(double dt) {
  const bool on = playing();
  const UnitSeen &q = *unit();
  walk(on);
  const bool want = gripWant();
  if (grip ? !want : want && !gripWas) gripSet(want);
  gripWas = want;
  if (!on) aim = -1, mouse.r = mouse.tap = false, unlook();
  Json eye = say("look");
  if (look) { if (look->i >= 0) eye.set("i", look->i); else eye.set("x", look->x), eye.set("z", look->z); }
  if (const string tag = eye.dump(); tag != eyeSent && acts.size() < 12) eyeSent = tag, push(eye);
  if (aim >= 0 && !q.alive) aim = -1;
  // 클릭 한 번에 탄 하나를 마우스 쪽으로 쏜다. 누르고 있어도 더 나가지 않고, 적에게 저절로 맞춰지지도 않는다
  firing = std::max(0.0, firing - dt); // 탄이 없을 때 빈 탄창을 붉게 보여 주는 시간
  if (on && q.alive && mouse.tap) { firing = 0.3; Json j = say("aim"); j.set("a", jround(View::way(mouse.x, mouse.y) * 1000) / 1000), push(j); }
  mouse.tap = false;
  Ui::doc.body->attr("data-cur", aim >= 0 ? "aim" : on && mouse.world ? "hit" : "");
  if (aim < 0 || !on) return std::nullopt;
  const V3 g = R::ground(mouse.x, mouse.y);
  return View::Aim{r2(g.x), r2(g.z), aim};
}

// ------------------------------------------------ 대전
std::shared_ptr<Match> Match::open(const string &kind, Start s) {
  const auto m = std::make_shared<Match>();
  m->kind = kind, m->level = s.level, m->mode = s.mode, m->link = s.link, m->names[0] = s.names[0], m->names[1] = s.names[1], m->p = kind == "guest";
  if (s.foe) m->foe = *s.foe; else m->foe.name = s.names[1 - m->p];
  m->oath = s.oath;
  steps = {{0, 0, 0}}, firing = 0;
  m->newSim();
  mouse.pin = false;
  HUD::start(m->p, m->names, [](Json a) { if (playing()) push(std::move(a)); });
  return m;
}
/** 새 판. 참가자의 것은 규칙을 돌리지 않고, 내 유닛의 움직임을 앞질러 셈하는 데만 쓴다 */
void Match::newSim() {
  View::reset(p, true);
  const Json both = Json::array({names[0], names[1]});
  game++, shots = asked = 0, pulse = {}, tape.reset(), keeper.reset(), voided.clear();
  if (kind == "host") {
    tape = std::make_unique<Witness::Tape>(oath, both), sim = tape->sim();
    next = {Witness::secret()}; // 다시 겨룰 때의 약속도 미리 해 둔다
    Json j = Json::object();
    j.set("k", "next"), j.set("seal", Witness::sealOf(next.key)), link->send(j);
  } else sim = std::make_unique<Sim>(both, [] { return dice(); });
  if (kind == "guest") keeper = std::make_unique<Witness::Keeper>(oath), clearActs();
  over = ready = noted = alone = false, snaps.clear(), stat = Json(), change.reset();
  if (kind == "guest") return v.reset();
  if (kind == "solo") bot = std::make_unique<Bot>(1, level, [] { return dice(); }), bot->join(*sim);
  v = std::make_shared<Seen>(Seen::of(sim->view(0)));
}
void Match::arrange(const Json &m) {
  if (kind != "guest") return sim->arrange(0, tape ? tape->act(0, "a", -1, m) : m);
  Json j = Json::object();
  j.set("k", "arr"), j.set("g", game), j.set("q", asked++), j.set("m", m), link->send(j), keeper->sent("a", m);
}

// -- 계산하는 쪽 --
void Match::run(double dt, const vector<Json> &list) {
  if (tape) { if (!list.empty()) sim->control(0, tape->act(0, "c", -1, Json::array(list)).arr); dt = tape->beat(dt); }
  else sim->control(0, list);
  if (bot && (botT -= dt) <= 0) {
    botT = 0.1;
    const Bot::Thought r = bot->think(sim->view(1), 0.1);
    if (r.arrange) sim->arrange(1, r.arrange);
    sim->control(1, r.acts);
  }
  Witness::advance(*sim, dt);
  auto news = sim->drain();
  if (link) {
    const auto word = [&](const char *k) { Json j = Json::object(); j.set("k", k), j.set("g", game); return j; };
    if (tape) if (const string d = tape->page(*sim); !d.empty()) { Json j = word("log"); j.set("d", d), link->send(j); }
    if (!news[1].empty()) { Json j = word("e"); j.set("e", Json::array(std::move(news[1]))); if (tape && !tape->shut && sim->phase == "over") j.set("open", tape->open(*sim)); link->send(j); }
    if (pulse(dt)) { Json j = word("v"); j.set("n", shots++), j.set("v", sim->view(1)), link->fast(j); }
  }
  v = std::make_shared<Seen>(Seen::of(sim->view(0)));
  hear(news[0]);
}
// -- 받아 보는 쪽 --
template <class L> static void glide(L &now, const L &old, double t) {
  for (auto &m : now) for (const auto &o : old) if (o.id == m.id) { if (hypotv(m.x - o.x, m.z - o.z) <= 3) m.x = mix(o.x, m.x, t), m.z = mix(o.z, m.z, t); break; }
}
void Match::follow(const vector<Json> &list) {
  if (!list.empty() && link) { Json j = Json::object(), a = Json::array(list); if (a.arr.size() > 12) a.arr.resize(12); j.set("k", "a"), j.set("g", game), j.set("q", asked++), j.set("a", a), link->send(j), keeper->sent("c", a); }
  const double now = nowMs(), at = now - 80;
  while (snaps.size() > 2 && snaps[1].at <= at) snaps.pop_front();
  if (snaps.empty()) return;
  const Snap &a = snaps[0], &b = snaps.size() > 1 ? snaps[1] : a, &last = snaps.back();
  const double t = &b == &a ? 0 : clampd((at - a.at) / (b.at - a.at ? b.at - a.at : 1), 0, 1.5);
  const auto n = std::make_shared<Seen>(*b.v);
  glide(n->m, a.v->m, t), glide(n->s, a.v->s, t), glide(n->w, a.v->w, t);
  const auto there = [](const UnitSeen &q) { return q.alive && !q.hid; };
  for (size_t i = 0; i < n->u.size(); i++) {
    UnitSeen &q = n->u[i];
    const UnitSeen &o = a.v->u[i];
    if (!there(q) || !there(o) || hypotv(q.x - o.x, q.z - o.z) > 3) continue;
    q.x = mix(o.x, q.x, t), q.z = mix(o.z, q.z, t), q.yaw = o.yaw + angDiff(o.yaw, q.yaw) * t;
  }
  // 조종하는 유닛은 지난 모습을 기다리지 않는다. 마지막으로 들은 자리에, 방장이 아직 모르는 내 걸음을 이어 붙인다
  const Seen &l = *last.v;
  const int i = TEAM + l.me.sel;
  const UnitSeen &q = l.u[i];
  if (l.ph == "fight" && !l.ho && l.me.fly <= 0 && q.alive && q.hop < 0) {
    const double late = link ? link->rtt() : 0, from = std::max(now - 260, last.at - std::min(160.0, late ? late : 40)), sp = q.dash || q.rec ? 0 : l.me.v, H = 12;
    sim->solid = D.obstacles;
    for (size_t k = 0; k < D.towers.size(); k++) if (l.b[k].hp > 0) sim->solid.push_back({D.towers[k].x, D.towers[k].z, D.towers[k].r, ""});
    double x = q.x, z = q.z;
    for (double c = from; c < now; c += H) {
      const Step *w = &steps[0];
      for (const Step &s : steps) if (s.at <= c) w = &s;
      const double d = std::min(H, now - c) / 1000;
      if (sp) x += w->x * sp * d, z += w->z * sp * d; else if (c >= last.at) x += q.mx * d, z += q.mz * d;
      sim->collide(x, z, RULE.R);
    }
    n->u[i] = q, n->u[i].x = x, n->u[i].z = z;
  }
  v = n;
}
void Match::got(const Json &m) {
  const string &k = m["k"].str;
  const bool now = m["g"].i() == game; // 지난 판의 말이 늦게 올 수 있다
  if (kind == "host") {
    if (k == "a" && now && m["a"].kind == Json::Arr) { vector<Json> l = m["a"].arr; if (l.size() > 12) l.resize(12); sim->control(1, tape->act(1, "c", m["q"].i(-1), Json::array(l)).arr); }
    else if (k == "arr" && now && m["m"]) sim->arrange(1, tape->act(1, "a", m["q"].i(-1), m["m"]));
    else if (k == "salt" && next.salt.empty() && Witness::sound(m["s"].str)) next.salt = m["s"].str;
  } else if (k == "next") {
    next = {"", Witness::secret(), m["seal"].str};
    Json j = Json::object();
    j.set("k", "salt"), j.set("s", next.salt), link->send(j);
  } else if (k == "log") { if (now) keeper->page(m["d"].str); }
  else if (k == "v") {
    if (now) keeper->saw(m["n"].i(), m["v"]);
    const string &ph = m["v"]["ph"].str;
    if (v || (ph != "over" && ph != "end")) { // 다시 겨룰 때, 늦게 온 지난 판의 모습은 버린다
      const auto s = std::make_shared<Seen>(Seen::of(m["v"]));
      if (s->u.size() != TEAM * 2 || s->b.size() != D.towers.size()) return;
      s->mend(p);
      snaps.push_back({nowMs(), s});
      if (!v) v = s;
    }
  } else if (k == "e") {
    if (now) { keeper->heard(m["e"]); if (m.has("open")) keeper->open(m["open"]); }
    vector<Json> l = m["e"].arr;
    std::erase_if(l, [](Json &e) { return !fair(e); });
    if (l.size() > 400) l.resize(400);
    if (v) hear(l); else if (early.size() < 400) early.insert(early.end(), l.begin(), l.end());
  }
  if (k == "again" && mode != "ranked") again[1 - p] = true, rematch();
}

// -- 소식 --
void Match::hear(const vector<Json> &list) {
  const auto keep = shared_from_this();
  for (const Json &e : list) {
    View::hear(e), HUD::hear(e);
    const string &k = e["k"].str;
    if (k == "count") Prep::close();
    if (k == "fight") hints();
    const int mine = v ? p * TEAM + v->me.sel : -1;
    if (k == "soul") aim = -1, firing = 0, unlook();
    if (k == "take" && e["p"].i() == p) once("post", cat("집에 있는 포탈 안에 잠깐 서 있으면 ", D.laneNames[e["i"].i()], " 거점으로 순간이동합니다. 거점 둘레는 늘 보입니다"), 7);
    if (k == "spin") once("fate", "가운데 제단의 원판이 돕니다. 멈춘 칸의 일이 두 편 모두에게 닥칩니다", 6);
    if (k == "level" && e["id"].i(-1) == mine && e["l"].i() >= D.ult[0]) once("ult", "궁극기가 열렸습니다. R을 눌러 겨누고, 떼면 나갑니다", 6);
    if (k == "aim" && e["to"].i(-1) == mine) once("tower", "타워가 당신을 노립니다. 붉은 사거리 밖으로 나가면 멈춥니다", 6);
    if (k == "gold" && v && v->me.gold >= v->me.cost * 1.4) once("draw", cat("금화가 모였습니다. ", Keys::name("recall"), " 키를 눌러 집으로 돌아가고, ", Keys::name("shop"), " 키로 상점을 열어 구슬을 뽑으세요"), 7);
    if (k == "draw") once("equip", "구슬을 끌어다 조종하지 않는 유닛에게 놓으면 장착됩니다. 뽑을수록 값이 오릅니다", 7);
    if (k == "over") onOver(e);
    if (k == "end") onEnd(e["win"].i());
  }
}
void Match::onPrep() {
  ready = true;
  HUD::fresh(), HUD::hideBanner(), acts.clear(), aim = -1, look.reset(), eyeSent = "", zoom = 1;
  Prep::open(*v, [w = weak_from_this()](Json m) { if (const auto q = w.lock()) q->arrange(m); }, hall.sel);
  Sound::music("fight");
}
void Match::onOver(const Json &e) {
  const bool win = e["win"].i() == p, late = e["why"].str == "time";
  Prep::close();
  stat = e["stat"], write(win);
  words[0] = win ? "승리" : "패배", words[1] = late ? win ? "달이 질 때까지 타워를 더 온전히 지켰습니다" : "달이 질 때까지 상대가 타워를 더 온전히 지켰습니다" : win ? "상대의 본진 타워가 무너졌습니다" : "우리의 본진 타워가 무너졌습니다";
  HUD::curtain(win);
}
/** 마지막 장면의 박자 (View 가 부른다): veil 화면이 덮이고, pose 유닛들이 모인다 */
void Match::scene(const char *name) {
  if (!v || (v->ph != "over" && v->ph != "end")) return;
  if (string_view(name) == "veil") HUD::veil();
  else if (!over) HUD::banner(words[0], words[1], {.lose = !won, .big = true});
}
/** 이 판을 전적에 한 번만 적는다. left = 도중에 끝난 판 */
void Match::write(bool win, bool left) {
  if (noted) return;
  noted = true, won = win;
  std::optional<Later<string>> check; // 졌으면 방장이 규칙대로 셈했는지 되짚어 보고 나서 결과를 적는다
  if (keeper && !win && !left) check = keeper->judge();
  change = settle(mode, foe, win, left, check);
}
void Match::onEnd(int win) { over = true, write(win == p), finale(); }
/** 마지막 결과. 경쟁전은 진행도가 움직이는 것을 보여 주고, 같은 사람과 이어서 하지 않는다 */
void Match::finale() {
  const bool ranked = mode == "ranked";
  const Json &rec = Store::get("record");
  HUD::End e;
  e.lose = !won, e.stat = stat, e.names[0] = names[0], e.names[1] = names[1];
  if (ranked && change && voided.empty()) e.extra = Ranked::result(*change);
  if (ranked) e.acts.push_back({"새 상대 찾기", [] { home(), find("ranked"); }, "gold"});
  else if (!alone) e.acts.push_back({"다시 겨루기", [w = weak_from_this()] { if (const auto q = w.lock()) q->askAgain(); }, "gold"});
  e.acts.push_back({"홈으로", [] { home(); }, ""});
  HUD::banner(won ? "승리" : "패배", !voided.empty() ? voided : ranked ? "" : cat("지금까지 ", rec["w"].i(), "승 ", rec["l"].i(), "패"), e);
}
/** 상대와 연결이 끝났다. 승패가 난 뒤면 결과는 그대로 두고, 경쟁전 도중이면 나간 쪽이 패배다 */
Later<void> Match::left(std::shared_ptr<Match> m, string why) {
  if (m->noted) {
    m->alone = true, m->link.reset(), HUD::toast("상대가 나갔습니다");
    if (m->over) { if (m->mode != "ranked") m->finale(); co_return; }
    co_await wait(3000);
    if (match == m && !m->over) m->onEnd(m->won ? m->p : 1 - m->p);
    co_return;
  }
  if (m->mode != "ranked") { home(), note(why == "left" ? "상대가 나갔습니다" : "연결이 끊겼습니다", "대전을 마치지 못했습니다."); co_return; }
  m->paused = true;
  const bool win = why == "left" || co_await online(); // 끝내 다시 잇지 못했으면 인터넷이 끊긴 쪽이 패배
  if (match != m || m->noted) co_return;
  m->write(win, true);
  const auto change = m->change;
  home(), forfeit(win, change);
}
void Match::askAgain() {
  again[p] = true;
  if (kind != "solo" && link) { Json j = Json::object(); j.set("k", "again"), link->send(j), HUD::toast("상대의 대답을 기다립니다"); }
  rematch();
}
void Match::rematch() {
  if (kind != "solo" && !(again[0] && again[1])) { if (again[1 - p]) HUD::toast("상대가 다시 겨루자고 합니다"); return; }
  again[0] = again[1] = false;
  oath = std::move(next), next = {};
  veil(), newSim();
}
/** 처음 몇 판 동안의 도움말 */
void Match::hints() {
  const int seen = (int)Store::num("hints", 0);
  teach = seen < 3;
  if (!teach) return;
  Store::set("hints", seen + 1);
  const auto say = [&](double s, string t) { Ui::after(s * 1000, [w = weak_from_this(), t] { const auto q = w.lock(); if (q && match == q && q->v && q->v->ph == "fight") HUD::hint(t, 6.5); }); };
  say(0.3, cat(Keys::name("shop"), " 키를 눌러 상점을 열고 첫 구슬을 뽑아 다른 유닛에게 끌어다 놓으세요"));
  say(8, cat(Keys::span("move"), " 키로 움직이고, 왼쪽 단추를 누를 때마다 마우스 쪽으로 한 발씩 공격합니다. 움직이면서도 쏠 수 있습니다"));
  say(16, "금화는 우리 편 다섯이 함께 씁니다. 미니언의 막타를 치면 금화가 들어오고 레벨도 빨리 오릅니다");
  say(50, cat("큰 싸움에서는 ", Keys::name("rally"), " 키를 눌러 집합하세요. 아군 넷이 모두 달려옵니다. 다시 쓰려면 6분이 걸립니다"));
  say(27, cat(Keys::span("soul"), " 키를 누르면 영혼이 그 유닛으로 옮겨 갑니다. 한 번 옮기면 2분을 기다려야 합니다"));
  say(38, cat(Keys::name("board"), " 키를 누르고 있으면 양 팀의 정보가 보입니다. ", Keys::span("look"), " 키를 누르고 있으면 그 아군의 시점으로 봅니다"));
}
void Match::once(const char *key, const string &text, double s) { if (teach && told.insert(key).second) HUD::hint(text, s); }
void Match::menu() {
  if (match.get() != this) return;
  const auto me = weak_from_this();
  const ElP b = el("div"), row = el("div", "row");
  row->append(button("btn gold", "계속하기", [] { Modal::close(); }));
  row->append(button("btn stone", "게임 방법", [me] { showHow(0, [me] { if (const auto q = me.lock()) q->menu(); }); if (const auto q = me.lock()) q->paused = q->stops(); }));
  row->append(button("btn red", "그만두기", [me] { const auto q = me.lock(); if (q && q->mode == "ranked" && !q->noted) return q->leave(); Modal::close(), home(); }));
  b->append(options()), b->append(row);
  paused = stops();
  Modal::open(stops() ? "잠시 멈춤" : "메뉴", b, {.mid = true, .onClose = [me] { if (const auto q = me.lock()) q->paused = false; }});
}
void Match::leave() {
  const ElP b = el("div", "", "<p>경쟁전 도중에 나가면 패배로 기록되고 진행도가 내려갑니다.</p>"), row = el("div", "row");
  row->append(button("btn gold", "계속하기", [] { Modal::close(); })), row->append(button("btn red", "나가기", [] { Modal::close(), home(); }));
  b->append(row), Modal::open("경쟁전을 그만둘까요?", b, {.slim = true});
}
/** 시작 의식을 건너뛴다 (컴퓨터와 겨룰 때만) */
void Match::skip() { if (kind == "solo" && sim->phase == "count") sim->clock = std::min(sim->clock, 2.2); }

void Match::tick(double dt) {
  const auto me = shared_from_this();
  const auto aimed = v ? handle(dt) : std::nullopt;
  vector<Json> list;
  if (!paused) list = std::move(acts), acts.clear();
  if (!early.empty() && v) { const auto e = std::move(early); early.clear(), hear(e); }
  // 화면이 느린 컴퓨터에서도 대전의 시간은 제 속도로 흐른다: 지나간 시간을 잘게 나누어 모두 계산한다
  if (kind == "guest") follow(list);
  else if (!paused) for (double left = dt; left > 1e-4; left -= 0.05) run(std::min(left, 0.05), list), list.clear();
  if (!v || match != me) return;
  const Seen &V = *v;
  if (!ready && V.ph == "prep") onPrep();
  held = V.ho ? held + 1 : 0;
  if (held % 3 != 2 && held > 1) return; // 발동 카드가 떠 있는 동안 전장은 멈춰 있다. 세 장면에 한 번만 다시 그려 카드가 매끄럽게 움직이게 한다
  const bool range = mouse.r || mouse.pin;
  View::More m;
  m.aim = aimed, m.zoom = zoom, m.fire = firing, m.range = range, m.way = range ? View::way(mouse.x, mouse.y) : 0;
  if (look) m.look = View::Gaze{look->i, look->x, look->z};
  View::frame(v, paused || V.ho ? 0 : std::min(dt, stat ? 0.25 : 0.05), m);
  if ((inkT += dt) > 0.03 || inkPh != V.ph) HUD::draw(v, std::min(inkT, 0.1), aimed ? aimed->k : -1), inkT = 0, inkPh = V.ph; // 판의 글자와 막대는 1초에 서른 번이면 충분하다
  if (V.ph == "prep") Prep::update(V);
  El *c = $("#count");
  c->hide(V.ph != "count" || V.c > 3);
  Ui::doc.body->on("rite", V.ph == "count" && V.c > 0.9).on("solo", kind == "solo");
  if (V.ph == "count") setText(c, num(std::max(1.0, ceil(V.c))));
}
} // namespace App
