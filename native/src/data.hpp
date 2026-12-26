// 게임의 표: 수치와 이름과 글. 모두 꾸러미의 data.json 에서 읽는다 (native/tools/data.mjs 가 웹 게임에서 뽑아 적는다)
#pragma once
#include "base.hpp"

/** 구슬의 번호. 차례는 js/sim.js 의 ORBS 와 같다 */
enum Orb { CHAIN, GIANT, BOUNCE, HEAT, SNIPER, SHADE, RUSH, GHOST, LEAP, THORN, DRAIN, WARD, WILL, FROST, VORTEX, PUSH, HUSH, SIEGE, GOLD, CLONE, ORBN };
/** 유닛의 번호 */
enum KindId { GUARD, BLADE, MAGE, STAR, ROGUE };
constexpr int TEAM = 5, SLOTS = 3, BAG = 6, LEVELS = 3;

/** 구슬과 스킬의 한 단계 수치. 글자는 표의 이름 그대로 */
struct Val {
  double k = 0, t = 0, d = 0, cd = 0, s = 0, a = 0, r = 0, n = 0, h = 0, e = 0, m = 0;
  bool on = false;
  explicit operator bool() const { return on; }
};
struct Pt { double x = 0, z = 0; };
struct Round { double x = 0, z = 0, r = 0; string kind; };

struct Rules {
#define NUMS(X) X(MAX) X(R) X(PREP) X(COUNT) X(OVER) X(FINALE) X(SWAP) X(LOST) X(FLY) X(GOLD) X(DRAW) X(DRAW_UP) X(SELL) X(KILL) X(STREAK) X(TOWER_GOLD) X(INCOME) X(INCOME_AT) X(WAVE_FIRST) X(WAVE_EVERY) X(MINIONS) \
  X(REGEN_WAIT) X(REGEN) X(HOME) X(HOME_R) X(BURN) X(RECALL) X(DOWN) X(DOWN_LV) X(DOWN_LATE) X(XP) X(XP_LV) X(XP_R) X(XP_HELP) X(XP_NEAR) X(ARC) X(CLEAVE) X(AMMO) \
  X(TOWER_R) X(TOWER_EVERY) X(TOWER_DMG) X(TOWER_GROW) X(TOWER_HP) X(TWIN_HP) X(CORE_HP) X(BARE) X(WARD) X(NIP) X(SEEN) X(SEEN_DARK) X(EARLY) X(FIRM) X(LATE) X(WANE) X(TIME) X(FATE_EVERY) X(FATE_SPIN) X(FATE_SHOW)
#define X(n) double n = 0;
  NUMS(X)
#undef X
  double SIGHT[3]{};
};
struct PostRules { double TAKE, MORE, MOST, FADE, SEE, DOOR, WAIT, CRY; };
struct RiftRules { double FIRST, EVERY, WARN, STAY, LEASH, GROW, FURY, BOON, XP[2], GOLD[2], HIT; };

struct Isle { double x, z, r; string kind; int p = -1, lane = -1; };
struct Bridge { int g, a, b; double dx, dz, x0, z0, x1, z1, len; };
struct TowerSpot { int id, p; double x, z, r; int lane; bool core, twin; };
struct PostSpot { double x, z, r, pz; };
struct Wall { double x, z, hw, hd; };
struct Lane { vector<Pt> pts; vector<double> far; double len; };

struct Fate { string id, name, text; double t; };
struct Kind { string id, name, tag, role, shot, acts, text; double hp, speed, dmg, load, gap, hit, haste, reach, range, fly, wide, back, stance, size; int lane; };
struct OrbKind { string id, name, group; int tier; double stance; Val v[LEVELS]; double fit[TEAM]; string text[LEVELS]; };
struct MinionKind { string name; double hp, dmg, every, reach, speed, r, gold, xp; };
struct Boon { string id, name, text; double k; };
struct BeastKind { string id, name, text; double hp, r, speed, sight, near; int boon; };
enum Aim { LINE, SPOT, DIR, SELF };
struct Skill { string name; Aim type; double range, width, radius, cast, p; bool move; vector<double> cd; vector<Val> v; vector<string> text; bool hits; };
struct Spell { string id, name, text; double cd, r, own, ally, range, t; };
struct Level { string name; double wait, skill, wits, might; };

struct Data {
  Rules rule;
  PostRules post;
  RiftRules rift;
  double hw, hd, HOME_X, SPRING_X, SPRING_R, MOUTH_HOME, MOUTH_SPRING, BRIDGE_W, HOLE_R, WELL_R, WHEEL_K, WHEEL_Y;
  vector<Isle> isles;
  vector<Bridge> bridges;
  vector<TowerSpot> towers;
  vector<PostSpot> posts;
  Pt doors[2][3];
  vector<Round> obstacles, bushes;
  vector<Wall> walls;
  vector<Lane> lanes;
  vector<string> laneNames;
  vector<Fate> fates;
  vector<Kind> kinds;
  vector<OrbKind> orbs;
  vector<string> tiers;
  double odds[3];
  vector<MinionKind> minions;
  vector<Boon> boons;
  vector<BeastKind> beasts;
  Skill skills[TEAM][2];
  vector<Spell> spells;
  vector<Level> ai;
  int ult[3];
  void load(const Json &j);
};
extern Data D;
#define RULE D.rule

/** 이름으로 구슬 번호 찾기. 없으면 -1 */
int orbOf(std::string_view id);
inline const Val &orbVal(int t, int l) { return D.orbs[t].v[std::clamp(l, 1, 3) - 1]; }
inline double orbSell(int t, int l) { return RULE.SELL * (D.orbs[t].tier + 1) * l; }
/** n 개를 뽑은 뒤의 뽑기 값 */
inline double drawCost(int n) { return RULE.DRAW + RULE.DRAW_UP * n; }
/** 다음 레벨까지 필요한 경험치 */
inline double xpNeed(int lv) { return RULE.XP + RULE.XP_LV * lv; }
/** 스킬은 1, 3, 5, 7, 9레벨에, 궁극기는 6, 11, 16레벨에 저절로 오른다. k 0 스킬, 1 궁극기 */
inline int skillAt(int k, int lv) { return k ? (lv >= D.ult[0]) + (lv >= D.ult[1]) + (lv >= D.ult[2]) : std::min(5, (lv + 1) / 2); }
/** l 단계의 수치. power 는 그 유닛의 공격력 */
Val skillVal(int kind, int k, int l, double power);
string skillText(int kind, int k, int l, double power);
constexpr const char *SKILL_KEYS[2] = {"q", "r"};
enum SpellId { HEAL, FLASH, RALLY };
