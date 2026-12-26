// 효과음을 만든다. 이 컴퓨터 안에서 도는 sa3.cpp 서버에 부탁한다 (인터넷을 쓰지 않는다).
//   1) 서버 켜기: sa3-server.exe --model small-sfx --encoding q5_k_m --ae-encoding q5_k_m --models-dir <모델 폴더>
//      그래픽카드를 게임이 쓰고 있으면 SA3_DEVICE=cpu 로 켠다. CPU 로도 소리 하나에 3초쯤이다.
//   2) node tools/sfx/make.mjs <낼 폴더> <씨앗 처음> <씨앗 끝> [이름,이름]
//   3) 들어 보고 list.mjs 의 PICK 에 고른 씨앗을 적은 뒤 node tools/sfx/build.mjs <폴더>
import fs from 'node:fs';
import path from 'node:path';
import { LIST } from './list.mjs';
const [dir, a, b, only] = process.argv.slice(2), API = 'http://127.0.0.1:8006', wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ask = async (url, body) => (await fetch(API + url, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
fs.mkdirSync(dir, { recursive: true });
for (let s = +a; s <= +b; s++) for (const k of only ? only.split(',') : Object.keys(LIST)) {
  const file = path.join(dir, `${k}-${s}.wav`); if (fs.existsSync(file)) continue;
  const q = await ask('/generate', { prompt: LIST[k][0], duration: LIST[k][1], seed: s * 101 + k.length, steps: 8, keep_models: true, duration_padding_sec: 0 });
  for (;;) {
    const p = await ask(`/poll_status/${q.session_id}?consume=1`);
    if (p.status === 'completed') { fs.writeFileSync(file, Buffer.from(p.audio_data, 'base64')), console.log(file); break; }
    if (p.status === 'failed' || p.success === false) throw new Error(`${k}: ${JSON.stringify(p).slice(0, 200)}`);
    await wait(60);
  }
}
