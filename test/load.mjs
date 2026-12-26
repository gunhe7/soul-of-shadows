// 규칙 파일들을 브라우저 없이 불러온다. 같은 씨앗이면 언제나 같은 대전이 된다
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
vm.runInThisContext(['util.js', 'map.js', 'skills.js', 'sim.js', 'rift.js', 'post.js', 'ai.js'].map(read).join('\n').replace(/'use strict';/g, '') + '\nObject.assign(globalThis,{Sim,Bot,Brain,AI_LEVEL,ORBS,ORB_IDS,orbText,KINDS,MINION,RULE,TOWERS,WALLS,OBSTACLES,BUSHES,dist,ARENA,Ground,ISLES,BRIDGES,SPANS,FATES,RIFT,POST,POSTS,DOORS,BEASTS,BOONS,SKILLS,SKILL_KEYS,SPELLS,skillVal,skillAt,drawCost,xpNeed,orbSell,HOME_X,SPRING_X,SPRING_R,wallAt});');
Object.assign(RULE, JSON.parse(process.env.RULES || '{}')); // 수치를 바꿔 견줄 때: RULES='{"KILL":120}'
export function seeded(seed) {
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 5; i++) rng();
  Math.random = rng;
  return rng;
}
