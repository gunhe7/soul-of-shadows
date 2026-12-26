// 유닛마다의 스킬과 궁극기가 터지는 순간 하는 일 (js/skills.js 의 go). 이름과 수치와 글은 표에서 온다
#include "sim.hpp"

void Sim::go(Ent &u, const Cast &c, const Val &v) {
  Ent *U = &u;
  const auto strikeWith = [this, U, v](Ent *e) { hurt(*e, v.d, U, "skill", {.big = true}); };
  switch (u.k * 2 + c.k) {
    case GUARD * 2: // 방패 돌진
      cover(u, v.h, 3);
      lunge(u, c.yaw, 5.6, 17, 0.75, [=, this, yaw = c.yaw](Ent *e) {
        strikeWith(e);
        if (!e->unit && !e->beast) { e->vx += mcos(yaw) * 7, e->vz -= msin(yaw) * 7; return false; }
        daze(*e, v.t);
        return true;
      });
      break;
    case GUARD * 2 + 1: // 성벽 강림
      blast(u, u.x, u.z, 4.3, v.d, {.stun = v.t, .big = true});
      for (Ent &q : units) if (q.p == u.p && q.alive && dist(q, u) < 7) cover(q, v.h, 4);
      break;
    case BLADE * 2: // 초승달 베기
      lunge(u, c.yaw, 4.2, 21, 1.05, [=, l = c.l](Ent *e) {
        strikeWith(e);
        if (e->hp <= 0) U->cds[0] = std::min(U->cds[0], D.skills[BLADE][0].cd[l - 1] * 0.5);
        return false;
      });
      break;
    case BLADE * 2 + 1: // 천 개의 잔광
      lunge(u, c.yaw, 6.5, 24, 0.85, [=](Ent *e) {
        if (!e->unit && !e->beast) return false;
        U->flurry = std::make_shared<Flurry>(Flurry{e->id, 5, 0, v.d}), U->inv = std::max(U->inv, 1.3);
        return true;
      });
      u.dash->miss = [U] { U->cds[1] *= 0.5; };
      break;
    case MAGE * 2: // 룬 결계
      zone(u, c.x, c.z, 2.4, 0.65, [=, this, x = c.x, z = c.z] { blast(*U, x, z, 2.4, v.d, {.root = v.t, .big = true}); });
      break;
    case MAGE * 2 + 1: // 별의 심판
      for (Ent *e : strip(u, c.yaw, 14, 1.15)) strikeWith(e);
      break;
    case STAR * 2: { // 관통 표창
      Shot s;
      s.kind = "disc", s.sp = 15, s.far = 9, s.w = 0.6, s.back = true, s.on = [=](Ent *e, Shot &) { strikeWith(e); return false; };
      fling(u, c.yaw, std::move(s));
      break;
    }
    case STAR * 2 + 1: { // 유성 표창
      Shot s;
      s.kind = "meteor", s.sp = 19, s.far = 24, s.w = 0.85, s.unit = true;
      s.on = [=, this](Ent *e, Shot &q) { strikeWith(e), daze(*e, v.t), blast(*U, q.x, q.z, 2.4, v.d * 0.5, {.but = e}), emit(Ev("boom")("x", q.x)("z", q.z)("p", q.p)); return true; };
      fling(u, c.yaw, std::move(s));
      break;
    }
    case ROGUE * 2: // 그림자 이동
      blink(u, c.x, c.z, "shade"), blast(u, u.x, u.z, 1.8, v.d, {.big = true}), u.veil = 1.5, u.loud = 0, u.emp = v.e, u.empT = 4;
      break;
    case ROGUE * 2 + 1: { // 그림자 처형
      Shot s;
      s.kind = "wave", s.sp = 20, s.far = 7, s.w = 0.5, s.unit = true, s.miss = [U] { U->cds[1] *= 0.5; };
      s.on = [=, this](Ent *e, Shot &) {
        if (!U->alive) return true;
        blink(*U, e->x - msin(e->yaw) * 1.1, e->z - mcos(e->yaw) * 1.1, "shade"), U->yaw = matan2(e->x - U->x, e->z - U->z);
        hurt(*e, v.d + std::min(e->beast ? 2500 : 1e9, (e->max - e->hp) * v.m), U, "skill", {.crit = true, .big = true});
        if (e->hp <= 0) U->cds[1] = 1, emit(Ev("again")("id", U->id));
        return true;
      };
      fling(u, c.yaw, std::move(s));
      break;
    }
  }
}
