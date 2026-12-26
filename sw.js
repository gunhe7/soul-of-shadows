// 설치한 앱이 인터넷 없이도 열리도록 게임 파일을 모두 저장해 둔다.
// 파일마다 내용에서 뽑은 짧은 이름표(해시)를 붙여 저장하므로, 새 버전이 나오면 바뀐 파일만 다시 받고 옛것과 섞이지 않는다.
// 아래 목록은 node tools/stamp.mjs 가 적는다. 파일을 고쳤으면 올리기 전에 꼭 돌린다.
'use strict';
/* 목록 시작 */
const FILES = {
  'assets/bgm-home.m4a': '11e9689b09',
  'assets/bgm.m4a': 'ac74ce2d73',
  'assets/card-ranked.webp': 'eff7740558',
  'assets/cards.webp': '0eaf30c992',
  'assets/faces.webp': '0ad617a484',
  'assets/fonts/cinzel-latin-500-normal.woff2': '2864b2c9db',
  'assets/fonts/cinzel-latin-700-normal.woff2': '8efa224fe7',
  'assets/fonts/nanum-myeongjo-korean-400-normal.woff2': '561e9193a6',
  'assets/fonts/nanum-myeongjo-korean-700-normal.woff2': 'f2c95c35d7',
  'assets/fonts/nanum-myeongjo-latin-400-normal.woff2': 'e1c889a6e7',
  'assets/fonts/nanum-myeongjo-latin-700-normal.woff2': '84a60324a3',
  'assets/guide/aim.webp': '19c044dc3b',
  'assets/guide/bush.webp': 'cae5889621',
  'assets/guide/cover.webp': 'b3aad25184',
  'assets/guide/door.webp': 'ae629d570f',
  'assets/guide/draw.webp': '819fed531c',
  'assets/guide/fit.webp': 'dd467168da',
  'assets/guide/gaze.webp': '6348db6c33',
  'assets/guide/goal.webp': 'a12f354880',
  'assets/guide/golden.webp': '7e133bd11d',
  'assets/guide/golem.webp': '7c336e56a3',
  'assets/guide/hound.webp': '44d491fce0',
  'assets/guide/kill.webp': '86d02944e5',
  'assets/guide/last.webp': '6bdf20c2a2',
  'assets/guide/merge.webp': 'e672348593',
  'assets/guide/post.webp': '3fc10ce41f',
  'assets/guide/shaman.webp': '9ea555b4a5',
  'assets/guide/soul.webp': '53c2dd71af',
  'assets/guide/tower.webp': '22fdcbe7c3',
  'assets/guide/wheel.webp': '9c0b5586eb',
  'assets/guide/wyvern.webp': 'ea6cc6f978',
  'assets/icons/apple-touch-180.png': 'bbd18503e0',
  'assets/icons/icon-192.png': 'd7f21f074c',
  'assets/icons/icon-32.png': '865a54f7db',
  'assets/icons/icon-512.png': 'c866f1dd67',
  'assets/icons/icon-64.png': 'd1948c0683',
  'assets/icons/maskable-512.png': 'e32e672e1f',
  'assets/intro.m4a': '0953ec7cda',
  'assets/kit-amber.webp': '931233d362',
  'assets/kit-gold.webp': 'ed35e3b0a7',
  'assets/kit-hex-s.webp': '2220d55fcf',
  'assets/kit-hex.webp': 'f3177b419f',
  'assets/kit-plate-blue.webp': 'ac3a1108d7',
  'assets/kit-plate-red.webp': '12d655cc52',
  'assets/kit-red.webp': '0970e15edb',
  'assets/kit-stone.webp': '5ee1e67bdf',
  'assets/kit-tag-blue.webp': '5f82f78ef6',
  'assets/kit-tag-dark.webp': '8435549663',
  'assets/kit-tag-gold.webp': 'c4a47598bd',
  'assets/kit-tag-live.webp': '319f1ea701',
  'assets/kit-tag-red.webp': 'f7df8de73f',
  'assets/kit-tag-tier.webp': '8a7dd66fed',
  'assets/kit-violet.webp': 'f07737ed25',
  'assets/logo-soul.webp': 'd41dab55a3',
  'assets/orbs-20-s.webp': '5476a613a6',
  'assets/orbs-20.webp': '134cff3dd0',
  'assets/rank-bronze.webp': 'a89b0be5da',
  'assets/rank-champion.webp': '181e9c8ee9',
  'assets/rank-diamond.webp': 'd958043d18',
  'assets/rank-gold.webp': 'a92c118c5f',
  'assets/rank-grandmaster.webp': '9687573a48',
  'assets/rank-master.webp': '53d4bd6344',
  'assets/rank-none.webp': 'ecfd85bf98',
  'assets/rank-platinum.webp': '4385a926fd',
  'assets/rank-silver.webp': '7fef1a4fc5',
  'assets/ui-band.webp': '78424dacae',
  'assets/ui-crest-violet.webp': 'c7d5289d29',
  'assets/ui-crest.webp': 'c95a3fc4cf',
  'assets/ui-frame.webp': '6a2c479b3a',
  'assets/ui-round.webp': 'e17751bdf6',
  'assets/ui-tab.webp': '68c672f77a',
  'assets/ui/cards.webp': '554c39fc58',
  'assets/ui/console.webp': '755ad3bff1',
  'assets/ui/finale.webp': '0f3f926884',
  'assets/ui/flanks.webp': '3a05cdf82d',
  'assets/ui/forts.webp': 'a22109ab5e',
  'assets/ui/icons.webp': '613a1f2cf2',
  'assets/ui/pills.webp': 'cb3ac551bf',
  'assets/ui/score.webp': 'd9fb427aa5',
  'assets/ui/studs.webp': '4bb3d07cd1',
  'assets/ui/tabs.webp': '46ca5a267d',
  'assets/ui/until.webp': 'd054a67c95',
  'assets/ui/vials.webp': 'eaf0daa624',
  'css/cursor.css': 'a9b510f243',
  'css/guide.css': '14e2bd52bb',
  'css/rank.css': '6f014bf8d0',
  'css/social.css': '463fc5f19d',
  'css/style.css': 'bb2bc1f9d3',
  'js/ai.js': 'a5c40f063f',
  'js/app.js': '603dc79b38',
  'js/arena.js': 'e9a1561086',
  'js/beastmotion.js': 'c155bd3c4f',
  'js/beasts.js': 'e178ad0856',
  'js/cards.js': 'bc64aec4da',
  'js/cloud.js': '0c5cda42c9',
  'js/decor.js': 'bf565cf08b',
  'js/desk3d.js': 'd6886dde41',
  'js/deskwasm.js': '935661f986',
  'js/engrave.js': '3563ba850b',
  'js/fate.js': '598ee6a078',
  'js/fatetex.js': '977ff9222c',
  'js/forge.js': '697ab3052a',
  'js/forgewasm.js': '5d493eb06b',
  'js/friends.js': 'a28af2f508',
  'js/glbridge.js': 'f747ae3db5',
  'js/guide.js': '343ca2ca7c',
  'js/heroes.js': '13cf5356ea',
  'js/heroglsl.js': 'c72d2042ba',
  'js/hud.js': 'cc37810a3b',
  'js/keys.js': '0f19277287',
  'js/ladder.js': 'd2f8be35f9',
  'js/lods.js': '1a015c8f67',
  'js/main.js': '4a9a14b215',
  'js/map.js': '3965f4e6d0',
  'js/mesh.js': '7cc221f686',
  'js/motion.js': '3aa6bec2fe',
  'js/net.js': '9dbb7cb693',
  'js/orbart.js': '59afcedb20',
  'js/orbtex.js': '4638114a78',
  'js/peerjs.min.js': '7604d8c31b',
  'js/post.js': 'caa9639466',
  'js/rank.js': '0d60fe7d5c',
  'js/ranked.js': 'c028dc58ca',
  'js/render.js': 'e51c6f0d56',
  'js/rift.js': '81a88c2ac1',
  'js/sfx.js': '49106def37',
  'js/shaders.js': '83ae404053',
  'js/sim.js': '16ba6f663e',
  'js/skills.js': '9648b61d38',
  'js/social.js': 'a220aec572',
  'js/sound.js': '046d76d1f6',
  'js/synth.js': '5f571fb0bb',
  'js/util.js': '018fef9d05',
  'js/view.js': '92375b05a9',
  'js/wheelart.js': '7348af350e',
  'js/wheelglsl.js': '801569eadc',
  'manifest.webmanifest': 'f6eb45cab3',
  'index.html': 'c57e59fbb9',
};
/* 목록 끝 */

const CACHE = 'soul-of-shadows'; // 같은 주소를 쓰는 다른 게임의 저장소는 건드리지 않는다
const BASE = new URL('./', self.location).pathname, keyOf = (path, v) => `${BASE}${path}?v=${v}`;

async function hash(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return [...d.subarray(0, 5)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** 내용이 이름표와 맞을 때만 저장한다. 중간에 남아 있던 옛 파일이 새 이름표로 저장되는 일을 막는다 */
async function save(c, path, v, res) {
  if (res.status !== 200) return false;
  const type = res.headers.get('Content-Type') || 'application/octet-stream', buf = await res.arrayBuffer();
  if ((await hash(buf)) !== v) return false;
  await c.put(keyOf(path, v), new Response(buf, { headers: { 'Content-Type': type, 'Content-Length': String(buf.byteLength) } }));
  return true;
}
/** 아직 없는 파일을 네 개씩 받아 채운다. 방금 게임이 받은 파일은 브라우저에 남은 것을 그대로 쓴다 */
async function fill() {
  const c = await caches.open(CACHE), have = new Set((await c.keys()).map((r) => { const u = new URL(r.url); return u.pathname + u.search; }));
  const list = Object.entries(FILES).filter(([p, v]) => !have.has(new URL(keyOf(p, v), self.location).pathname + `?v=${v}`));
  const one = async () => {
    for (let f; (f = list.shift()); ) {
      const [path, v] = f, url = /\.(js|css)$/.test(path) ? keyOf(path, v) : BASE + path;
      try { (await save(c, path, v, await fetch(url))) || (await save(c, path, v, await fetch(url, { cache: 'reload' }))); } catch { /* 못 받은 것은 다음에 열 때 다시 받는다 */ }
    }
  };
  await Promise.all([one(), one(), one(), one()]);
}
async function clean() {
  const c = await caches.open(CACHE), keep = new Set(Object.entries(FILES).map(([p, v]) => new URL(keyOf(p, v), self.location).href));
  await Promise.all((await c.keys()).filter((r) => !keep.has(r.url)).map((r) => c.delete(r)));
}

self.addEventListener('install', (e) => e.waitUntil(fill().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(clean().then(() => self.clients.claim())));

/** 첫 페이지: 늘 새것을 먼저 찾고, 인터넷이 없거나 너무 느리면 저장해 둔 것으로 연다 */
async function page() {
  const old = async () => (await caches.open(CACHE)).match(keyOf('index.html', FILES['index.html']));
  const net = fetch(BASE + 'index.html', { cache: 'no-store' }).then((r) => (r.ok ? r : Promise.reject(r.status)));
  net.catch(() => {});
  const late = new Promise((r) => setTimeout(r, 4000)).then(old).then((r) => r || net);
  return Promise.race([net.catch(async () => (await old()) || Response.error()), late]);
}
/** 배경음은 브라우저가 조각으로 나눠 달라고 한다 */
async function part(res, range) {
  const m = /bytes=(\d+)-(\d*)/.exec(range), buf = await res.arrayBuffer(), n = buf.byteLength, a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  const type = res.headers.get('Content-Type');
  if (a >= n) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  return new Response(buf.slice(a, b + 1), { status: 206, headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(b - a + 1), 'Content-Range': `bytes ${a}-${b}/${n}` } });
}
async function serve(q, path, v) {
  const range = q.headers.get('range'), c = await caches.open(CACHE), hit = await c.match(keyOf(path, v));
  if (hit) return range ? part(hit, range) : hit;
  return fetch(q);
}

self.addEventListener('fetch', (e) => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(BASE)) return;
  const path = decodeURIComponent(u.pathname.slice(BASE.length));
  if (q.mode === 'navigate') {
    if (path && path !== 'index.html') return;
    e.respondWith(page());
    e.waitUntil(fill()); // 빠진 것이 있으면 뒤에서 채운다
    return;
  }
  const v = u.searchParams.get('v') || FILES[path];
  if (v) e.respondWith(serve(q, path, v));
});
