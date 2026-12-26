#include "seen.hpp"

vector<OrbAt> orbsOf(const Json &j) {
  vector<OrbAt> l;
  for (const Json &o : j.arr) if (const int t = orbOf(o[0].str); t >= 0) l.push_back({t, std::clamp(o[1].i(1), 1, LEVELS)});
  return l;
}
static UnitSeen unit(const Json &j) {
  UnitSeen u;
  for (const auto &[k, v] : j.obj) {
    switch (k.size()) {
      case 1: if (k == "p") u.p = v.i(); else if (k == "o") u.o = orbsOf(v); else if (k == "x") u.x = v.n(); else if (k == "z") u.z = v.n(); break;
      case 2:
        if (k == "id") u.id = v.i(); else if (k == "lv") u.lv = v.i(); else if (k == "cs") u.cs = v.i(); else if (k == "xp") u.xp = v.n(); else if (k == "hp") u.hp = v.n(); else if (k == "mx") u.mx = v.n(); else if (k == "mz") u.mz = v.n();
        else if (k == "sk") u.sk[0] = v[0].i(), u.sk[1] = v[1].i(); else if (k == "cd") u.cd[0] = v[0].n(), u.cd[1] = v[1].n();
        else if (k == "fz") u.fz = (bool)v; else if (k == "fr") u.fr = v.i(); else if (k == "sh") u.sh = v.n(); else if (k == "ti") u.ti = (bool)v; else if (k == "gh") u.gh = (bool)v; else if (k == "am") u.am = v.n(); else if (k == "ga") u.ga = v.n();
        break;
      case 3:
        if (k == "yaw") u.yaw = v.n(); else if (k == "max") u.max = v.n(); else if (k == "mix") u.mix = (bool)v; else if (k == "hid") u.hid = (bool)v; else if (k == "kda") for (int i = 0; i < 3; i++) u.kda[i] = v[i].i();
        else if (k == "sil") u.sil = v.n(); else if (k == "inv") u.inv = (bool)v; else if (k == "emp") u.emp = (bool)v; else if (k == "flu") u.flu = (bool)v; else if (k == "rec") u.rec = v.n(); else if (k == "hop") u.hop = v.n();
        break;
      default:
        if (k == "alive") u.alive = (bool)v; else if (k == "slot") u.slot = v.i(); else if (k == "down") u.down = v.n(); else if (k == "dash") u.dash = (bool)v; else if (k == "stun") u.stun = (bool)v; else if (k == "root") u.root = (bool)v;
        else if (k == "slow") u.slow = (bool)v; else if (k == "rush") u.rush = (bool)v; else if (k == "hide") u.hide = (bool)v; else if (k == "flee") u.flee = (bool)v; else if (k == "call") u.call = (bool)v;
    }
  }
  return u;
}

Seen Seen::of(const Json &j) {
  Seen s;
  s.t = j["t"].n(), s.c = j["c"].n(), s.wave = j["wave"].n(), s.ph = j["ph"].str, s.p = j["p"].i(), s.win = j["win"].i(-1), s.ho = (bool)j["ho"];
  for (int i = 0; i < 2; i++) {
    s.names[i] = j["names"][i].str, s.ready[i] = (bool)j["ready"][i], s.kills[i] = j["kills"][i].i();
    for (int b = 0; b < 4; b++) s.bn[i][b] = j["bn"][i][b].n();
  }
  const Json &f = j["fate"], &m = j["me"], &r = j["rf"];
  s.fate = {f["in"].n(), f["k"].i(-1), f["spin"].n()};
  for (int i = 0; i < 5; i++) s.fx[i] = j["fx"][i].n();
  s.me = {m["gold"].n(), orbsOf(m["bag"]), m["sel"].i(), m["fly"].n(), m["so"].n(), m["last"].i(), {m["sp"][0].n(), m["sp"][1].n(), m["sp"][2].n()}, m["ral"].n(), (bool)m["shop"], m["cost"].n(), m["v"].n()};
  for (const Json &q : j["u"].arr) s.u.push_back(unit(q));
  for (const Json &q : j["mm"].arr) s.mm.push_back(q.i());
  for (const Json &q : j["m"].arr) s.m.push_back({q[0].i(), q[1].i(), q[2].i(), q[3].n(), q[4].n(), q[5].n(), q[6].n(), q[7].i(), q[8].i()});
  for (const Json &q : j["w"].arr) s.w.push_back({q[0].i(), q[1].i(), q[2].n(), q[3].n(), q[4].n(), q[5].n(), q[6].n(), q[7].i(), q[8].n(-1)});
  for (const Json &q : j["s"].arr) s.s.push_back({q[0].i(), q[1].str, q[2].i(), q[3].n(), q[4].n(), q[5].n()});
  for (const Json &q : j["b"].arr) s.b.push_back({q[0].n(), q[1].n(), q[2].i(-1), q[3].i(), q[4].n()});
  for (const Json &q : j["po"].arr) s.po.push_back({q[0].i(-1), q[1].i(-1), q[2].n(), (bool)q[3]});
  if (r.size()) s.rf = {r[0].i(), r[1].n(), r[2].n(), r[3].n(), r[4].i(-1)};
  return s;
}
