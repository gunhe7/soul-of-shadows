// 규칙의 수치와 글을 웹 게임에서 뽑아 native/build/data.json 에 적는다. C++ 는 표를 따로 갖지 않고 이것을 읽으므로, 웹에서 수치를 고치면 그대로 따라온다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = ['util.js', 'map.js', 'skills.js', 'sim.js', 'rift.js', 'post.js', 'ai.js'].map((f) => fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')).join('\n').replace(/'use strict';/g, '');
export const data = JSON.parse(vm.runInNewContext(`${src}
JSON.stringify({
  RULE, POST, RIFT, ARENA, HOME_X, SPRING_X, SPRING_R, MOUTH, LANE_NAMES, WHEEL_K, WHEEL_Y, WELL_R, HOLE_R, BRIDGE_W, ULT_AT, SKILL_KIND,
  ISLES, BRIDGES, TOWERS, POSTS, DOORS, OBSTACLES, WALLS, LANES, BUSHES,
  FATES, KINDS, TIERS, MINION, BOONS, BEASTS, SPELLS,
  ORBS: ORB_IDS.map((id) => ({ id, ...ORBS[id], fit: FIT[id], text: [1, 2, 3].map((l) => orbText(id, l)) })),
  SKILLS: KINDS.map((K) => Object.fromEntries(SKILL_KEYS.map((k) => { const Q = SKILLS[K.id][k]; return [k, { ...Q, text: Q.cd.map((_, l) => Q.say({ ...Object.fromEntries(Object.entries(Q.v).map(([n, a]) => [n, a[l]])), d: '{d}' })) }]; }))),
  AI: Object.entries(AI_LEVEL).map(([name, q]) => ({ name, ...q })),
})`));
const out = path.join(ROOT, 'native/build');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'data.json'), JSON.stringify(data));
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`data.json ${(fs.statSync(path.join(out, 'data.json')).size / 1024).toFixed(0)}KB`);
