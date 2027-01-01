// 규칙의 수치와 글(data.json), 몸짓과 꾸밈의 표(art.json), 메뉴의 뼈대와 글(ui.json)을 웹 게임에서 뽑아 native/build 에 적는다.
// C++ 는 표를 따로 갖지 않고 이것을 읽으므로, 웹에서 수치를 고치면 그대로 따라온다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(ROOT, 'native/build');
const read = (list) => list.map((f) => fs.readFileSync(path.join(ROOT, 'js', `${f}.js`), 'utf8')).join('\n;\n').replace(/'use strict';/g, '');
const RULES = ['util', 'map', 'skills', 'sim', 'rift', 'post', 'ai'];
export const data = JSON.parse(vm.runInNewContext(`${read(RULES)}
JSON.stringify({
  RULE, POST, RIFT, ARENA, HOME_X, SPRING_X, SPRING_R, MOUTH, LANE_NAMES, WHEEL_K, WHEEL_Y, WELL_R, HOLE_R, BRIDGE_W, ULT_AT, SKILL_KIND,
  ISLES, BRIDGES, TOWERS, POSTS, DOORS, OBSTACLES, WALLS, LANES, BUSHES,
  FATES, KINDS, TIERS, MINION, BOONS, BEASTS, SPELLS,
  ORBS: ORB_IDS.map((id) => ({ id, ...ORBS[id], fit: FIT[id], text: [1, 2, 3].map((l) => orbText(id, l)) })),
  SKILLS: KINDS.map((K) => Object.fromEntries(SKILL_KEYS.map((k) => { const Q = SKILLS[K.id][k]; return [k, { ...Q, text: Q.cd.map((_, l) => Q.say({ ...Object.fromEntries(Object.entries(Q.v).map(([n, a]) => [n, a[l]])), d: '{d}' })) }]; }))),
  AI: Object.entries(AI_LEVEL).map(([name, q]) => ({ name, ...q })),
})`));

// 몬스터의 몸짓은 beastmotion.js 안에 숨어 있어서, 밖으로 꺼내는 한 줄만 보탠다. 꾸밈의 자리는 맵을 한 번 지어야 채워진다
const scene = read(['util', 'map', 'mesh', 'arena', 'decor', 'shaders', 'heroglsl', 'heroes', 'motion', 'beasts', 'lods', 'beastmotion', 'orbart', 'skills', 'sim', 'rift', 'post', 'fate']).replace('return { make, begin, step, at, ACT };', 'return { make, begin, step, at, ACT, RIG };');
export const art = JSON.parse(vm.runInNewContext(`${scene}
;buildAll();
JSON.stringify({
  FXT, FLAMES, LAMPS, SHOP, STATUES, HEROES_AT, WOODS, WOOD_KIT, WOOD_BALL, REEDS, GATE_AT, HALL_R, NECK_OF, PORT_R, PORT_HOME, ORB_Y,
  ORB_ART: ORB_ORDER.map((id) => ({ id, ...ORB_ART[id] })), FATE_ART: FATES.map((f) => ({ id: f.id, ...FATE_ART[f.id] })),
  HEROES: Motion.HERO.map((h) => ({ ...h, bones: HERO_DATA[h.id].bones, top: HERO_DATA[h.id].top })),
  BEASTS: BEAST_IDS.map((id) => ({ id, names: Beasts.RIG[id].N, bones: Beasts.RIG[id].J, par: Beasts.RIG[id].par, act: Beasts.ACT[id], top: BEAST_DATA[id].top })),
})`, { atob, performance }));

// 메뉴: index.html 의 몸통, 게임 방법의 쪽들, 그림 단추. 키 이름은 설정에서 바뀌므로 ‹s:soul› 같은 자리표로 적어 두고 게임이 채운다
const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), cut = (name, from, to) => { const s = fs.readFileSync(path.join(ROOT, 'js', name), 'utf8'), a = s.indexOf(from); return s.slice(a, s.indexOf(to, a) + to.length); };
export const ui = JSON.parse(vm.runInNewContext(`${read([...RULES, 'fate'])}
;${cut('hud.js', 'const ROLES = [', '`);')}
const FATE_TEX = 'fate', esc = String, Sound = {}, got = {};
const Keys = { span: (k) => '‹s:' + k + '›', name: (k) => '‹n:' + k + '›', title: (k) => '‹t:' + k + '›' };
const el = (tag, cls, html) => { got.guide = html; throw got; };
;${read(['guide'])}
try { Guide.make(); } catch (e) { if (e !== got) throw e; }
const Social = (() => { ${cut('social.js', "const L = 'fill", '\n  };')} return { ICON }; })();
JSON.stringify({ GUIDE: got.guide, PAGES: Guide.PAGES.length, ROLES, ICON: Social.ICON, COAST: ISLES.map((_, i) => Array.from({ length: 72 }, (_, j) => +coast(i, (j * TAU) / 72).toFixed(4))) })`));
ui.BODY = page.slice(page.indexOf('<body'), page.indexOf('<script src=')).trim();

fs.mkdirSync(out, { recursive: true });
for (const [name, d] of [['data', data], ['art', art], ['ui', ui]]) fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(d));
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const name of ['data', 'art', 'ui']) console.log(`${name}.json ${(fs.statSync(path.join(out, `${name}.json`)).size / 1024).toFixed(0)}KB`);
