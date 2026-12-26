#include "data.hpp"

Data D;

static Val values(const Json &v, int l) {
  Val o;
  o.on = true;
  for (const auto &[n, a] : v.obj) {
    double *at = n == "k" ? &o.k : n == "t" ? &o.t : n == "d" ? &o.d : n == "cd" ? &o.cd : n == "s" ? &o.s : n == "a" ? &o.a : n == "r" ? &o.r : n == "n" ? &o.n : n == "h" ? &o.h : n == "e" ? &o.e : n == "m" ? &o.m : nullptr;
    if (!at) throw std::runtime_error("모르는 수치: " + n);
    *at = a[std::min(l, (int)a.size() - 1)].n();
  }
  return o;
}

void Data::load(const Json &j) {
  const Json &R = j["RULE"], &P = j["POST"], &F = j["RIFT"];
#define X(name) if (!R.has(#name)) throw std::runtime_error("규칙에 없음: " #name); rule.name = R[#name].n();
  NUMS(X)
#undef X
  if (R["TEAM"].i() != TEAM || R["SLOTS"].i() != SLOTS || R["BAG"].i() != BAG || R["LEVEL"].i() != LEVELS || j["ORBS"].size() != ORBN) throw std::runtime_error("규칙의 크기가 다릅니다");
  for (int i = 0; i < 3; i++) rule.SIGHT[i] = R["SIGHT"][i].n(), ult[i] = j["ULT_AT"][i].i();
  post = {P["TAKE"].n(), P["MORE"].n(), P["MOST"].n(), P["FADE"].n(), P["SEE"].n(), P["DOOR"].n(), P["WAIT"].n(), P["CRY"].n()};
  rift = {F["FIRST"].n(), F["EVERY"].n(), F["WARN"].n(), F["STAY"].n(), F["LEASH"].n(), F["GROW"].n(), F["FURY"].n(), F["BOON"].n(), {F["XP"][0].n(), F["XP"][1].n()}, {F["GOLD"][0].n(), F["GOLD"][1].n()}, F["HIT"].n()};
  hw = j["ARENA"]["hw"].n(), hd = j["ARENA"]["hd"].n(), HOME_X = j["HOME_X"].n(), SPRING_X = j["SPRING_X"].n(), SPRING_R = j["SPRING_R"].n(), MOUTH_HOME = j["MOUTH"]["home"].n(), MOUTH_SPRING = j["MOUTH"]["spring"].n(), BRIDGE_W = j["BRIDGE_W"].n(), HOLE_R = j["HOLE_R"].n(), WELL_R = j["WELL_R"].n(), WHEEL_K = j["WHEEL_K"].n(), WHEEL_Y = j["WHEEL_Y"].n();
  for (const Json &s : j["ISLES"].arr) isles.push_back({s["x"].n(), s["z"].n(), s["r"].n(), s["kind"].str, s["p"].i(-1), s["lane"].i(-1)});
  for (const Json &b : j["BRIDGES"].arr) bridges.push_back({b["g"].i(), b["a"].i(), b["b"].i(), b["dx"].n(), b["dz"].n(), b["x0"].n(), b["z0"].n(), b["x1"].n(), b["z1"].n(), b["len"].n()});
  for (const Json &t : j["TOWERS"].arr) towers.push_back({t["id"].i(), t["p"].i(), t["x"].n(), t["z"].n(), t["r"].n(), t["lane"].i(), (bool)t["core"], (bool)t["twin"]});
  for (const Json &q : j["POSTS"].arr) posts.push_back({q["x"].n(), q["z"].n(), q["r"].n(), q["pz"].n()});
  for (int p = 0; p < 2; p++) for (int i = 0; i < 3; i++) doors[p][i] = {j["DOORS"][p][i]["x"].n(), j["DOORS"][p][i]["z"].n()};
  for (const Json &o : j["OBSTACLES"].arr) obstacles.push_back({o["x"].n(), o["z"].n(), o["r"].n(), o["kind"].str});
  for (const Json &o : j["BUSHES"].arr) bushes.push_back({o["x"].n(), o["z"].n(), o["r"].n(), ""});
  for (const Json &w : j["WALLS"].arr) walls.push_back({w["x"].n(), w["z"].n(), w["hw"].n(), w["hd"].n()});
  for (const Json &l : j["LANES"].arr) {
    Lane q;
    for (const Json &p : l["pts"].arr) q.pts.push_back({p[0].n(), p[1].n()});
    for (const Json &p : l["far"].arr) q.far.push_back(p.n());
    q.len = l["len"].n(), lanes.push_back(std::move(q));
  }
  for (const Json &n : j["LANE_NAMES"].arr) laneNames.push_back(n.str);
  for (const Json &f : j["FATES"].arr) fates.push_back({f["id"].str, f["name"].str, f["text"].str, f["t"].n()});
  for (const Json &k : j["KINDS"].arr) kinds.push_back({k["id"].str, k["name"].str, k["tag"].str, k["role"].str, k["shot"].str, k["acts"].str, k["text"].str, k["hp"].n(), k["speed"].n(), k["dmg"].n(), k["load"].n(), k["gap"].n(), k["hit"].n(), k["haste"].n(), k["reach"].n(), k["range"].n(), k["fly"].n(), k["wide"].n(), k["back"].n(), k["stance"].n(), k["size"].n(), k["lane"].i()});
  for (const Json &o : j["ORBS"].arr) {
    OrbKind q{o["id"].str, o["name"].str, o["group"].str, o["tier"].i(), o["stance"].n(), {}, {}, {}};
    for (int l = 0; l < LEVELS; l++) q.v[l] = values(o["v"], l), q.text[l] = o["text"][l].str;
    for (int k = 0; k < TEAM; k++) q.fit[k] = o["fit"][k].n();
    orbs.push_back(std::move(q));
  }
  for (int i = 0; i < 3; i++) tiers.push_back(j["TIERS"][i]["name"].str), odds[i] = j["TIERS"][i]["odds"].n();
  for (const Json &m : j["MINION"].arr) minions.push_back({m["name"].str, m["hp"].n(), m["dmg"].n(), m["every"].n(), m["reach"].n(), m["speed"].n(), m["r"].n(), m["gold"].n(), m["xp"].n()});
  for (const Json &b : j["BOONS"].arr) boons.push_back({b["id"].str, b["name"].str, b["text"].str, b["k"].n()});
  for (const Json &b : j["BEASTS"].arr) beasts.push_back({b["id"].str, b["name"].str, b["text"].str, b["hp"].n(), b["r"].n(), b["speed"].n(), b["sight"].n(), b["near"].n(), b["boon"].i()});
  for (int k = 0; k < TEAM; k++)
    for (int i = 0; i < 2; i++) {
      const Json &q = j["SKILLS"][k][SKILL_KEYS[i]];
      const string &t = q["type"].str;
      Skill s{q["name"].str, t == "line" ? LINE : t == "spot" ? SPOT : t == "dir" ? DIR : SELF, q["range"].n(), q["width"].n(), q["radius"].n(), q["cast"].n(), q["p"].n(), (bool)q["move"], {}, {}, {}, q["v"].has("d")};
      for (int l = 0; l < (int)q["cd"].size(); l++) s.cd.push_back(q["cd"][l].n()), s.v.push_back(values(q["v"], l)), s.text.push_back(q["text"][l].str);
      skills[k][i] = std::move(s);
    }
  for (const Json &s : j["SPELLS"].arr) spells.push_back({s["id"].str, s["name"].str, s["text"].str, s["cd"].n(), s["r"].n(), s["own"].n(), s["ally"].n(), s["range"].n(), s["t"].n()});
  for (const Json &a : j["AI"].arr) ai.push_back({a["name"].str, a["wait"].n(), a["skill"].n(), a["wits"].n(), a["might"].n()});
}

int orbOf(std::string_view id) {
  for (int i = 0; i < (int)D.orbs.size(); i++) if (D.orbs[i].id == id) return i;
  return -1;
}
Val skillVal(int kind, int k, int l, double power) {
  const Skill &Q = D.skills[kind][k];
  Val v = Q.v[std::clamp(l, 1, (int)Q.v.size()) - 1];
  if (Q.hits) v.d = jround(v.d + Q.p * power);
  return v;
}
string skillText(int kind, int k, int l, double power) {
  const Skill &Q = D.skills[kind][k];
  string s = Q.text[std::clamp(l, 1, (int)Q.text.size()) - 1];
  if (const auto at = s.find("{d}"); at != string::npos) s.replace(at, 3, std::to_string((int)skillVal(kind, k, l, power).d));
  return s;
}
