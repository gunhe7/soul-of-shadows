// 소리 (js/sound.js 의 Sound 와 같은 이름). pan 은 왼쪽 -1 에서 오른쪽 1, v 는 크기
#pragma once
#include "base.hpp"

namespace Sound {
void init(const Pack &pack);
void close();
void music(const char *which);
void volumes(double sfx, double bgm);
void hidden(bool on); // 창을 내려 두면 음악을 멈춘다
void intro();         // 시작 로고의 음악
void hush();          // 로고를 넘기면 빨리 줄인다
void bare(double sfx);
void bankOf(const vector<u8> &file, const Json &map);
extern double (*ticks)();

// 대전
void slash(int kind, int k, double pan, double v, bool mine);
void hit(bool big, double pan, double v, bool mine);
void block(double pan);
void skill(const string &unit, const char *s, double pan, double v);
void charge(double t, double pan, double v);
void daze(double pan, double v);
void level();
void learn();
void flash(double pan, double v);
void heal(double pan, double v);
void rally();
void recall(double pan, double v);
void pop(double pan, double v, bool big);
void die(double pan, double v);
void rise(double pan, double v);
void thud(double pan, double v);
void puff(double pan, double v);
void crack(double pan, double v);
void orb(const char *t, double pan, double v);
void tower(double pan, double v);
void aimed();
void coreCrack();
void burst(double pan, double v);
void towerFall(double pan, double v, bool core, bool own);
void soul(const string &why);
void warn();
void shift();
void spin(double v);
void notch(double v, double sp);
void fate(const string &id);
void seat(int i);
void rite(const char *k);
void omen();
void breach(double v);
void beast(const string &act, int kind, double pan, double v);
void boon(bool own);
void take(bool own);
void warp(double pan, double v);
void gold(bool big);
void wave(bool big, bool rich);
void count();
void fight();
void over(bool win);

// 상점과 메뉴
void open();
void draw(int tier);
void equip(bool up);
void merge(int l);
void no();
void select();
void tick();
void click();
void scoop(int tier);
void pouch();
void lock(bool old, bool up);
void cutin();
void card();
void place();
void meet();
void summon();
void ask();
} // namespace Sound
