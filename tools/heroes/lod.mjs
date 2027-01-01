// 유닛과 몬스터를 멀리서 볼 때 쓰는 성긴 모양을 미리 굽는다: node tools/heroes/lod.mjs
// heroes.js 와 beasts.js 의 점은 그대로 두고 면의 번호만 새로 만들어 js/lods.js 에 적는다. 모양을 고쳤으면 다시 돌린다.
// 한 점을 이웃한 점으로 합칠 때 생기는 어긋남(m)을 재서, 정해 둔 값을 넘지 않는 동안만 합친다. 자리뿐 아니라 법선, 금테, 가려짐, 무늬, 뼈의 어긋남도 함께 잰다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../js');
/** 단계마다 허락하는 어긋남(m). 게임은 화면에서 한 점보다 작게 어긋나는 단계를 고른다 */
const STEPS = [0.006, 0.012, 0.025];
const K = 10; // 법선 3, 금테까지의 거리, 가려짐, 무늬 자리 2, 뼈의 자리 3
const { hypot, abs, max, min, sqrt } = Math;

function read(D) {
  const raw = zlib.inflateRawSync(Buffer.from(D.z, 'base64')), n = D.n, wide = n > 65535, P = new Float64Array(n * 3), A = new Float64Array(n * K), mat = new Uint8Array(n), pid = new Int32Array(n), at = new Map();
  for (let i = 0; i < n; i++) {
    const o = i * 20, m = (mat[i] = raw[o + 6]), uv = D.tex ? (8000 / 32767) * 1.1 : m === 8 ? 1 : m === 6 ? 0.03 : 0.15, w = raw[o + 18] / 255, a = D.bones[raw[o + 16]], b = D.bones[raw[o + 17]];
    for (let k = 0; k < 3; k++) (P[i * 3 + k] = (raw.readInt16LE(o + k * 2) / 32767) * D.size), (A[i * K + k] = (raw.readInt8(o + 8 + k) / 127) * 0.006), (A[i * K + 7 + k] = (a[k] * (1 - w) + b[k] * w) * 0.06);
    A[i * K + 3] = (raw.readInt8(o + 11) / 127) * 4 * 0.02, A[i * K + 4] = (raw[o + 7] / 255) * 0.006, A[i * K + 5] = (raw.readInt16LE(o + 12) / 8000) * uv, A[i * K + 6] = (raw.readInt16LE(o + 14) / 8000) * uv;
    const key = raw.toString('latin1', o, o + 6);
    let q = at.get(key);
    if (q === undefined) at.set(key, (q = at.size));
    pid[i] = q;
  }
  const T = new Uint32Array(D.t * 3);
  for (let i = 0; i < T.length; i++) T[i] = wide ? raw.readUInt32LE(n * 20 + i * 4) : raw.readUInt16LE(n * 20 + i * 2);
  return { n, P, A, mat, pid, np: at.size, T };
}

function simplify({ n, P, A, mat, pid, np, T }, steps) {
  const pos = new Float64Array(np * 3), wedges = Array.from({ length: np }, () => []);
  for (let i = 0; i < n; i++) wedges[pid[i]].push(i), pos.set(P.subarray(i * 3, i * 3 + 3), pid[i] * 3);
  let tri = [];
  for (let t = 0; t < T.length; t += 3) { const a = pid[T[t]], b = pid[T[t + 1]], c = pid[T[t + 2]]; if (a !== b && b !== c && a !== c) tri.push([T[t], T[t + 1], T[t + 2]]); }
  // Q: 자리의 이차식 10개와 넓이, G: 꼴(법선 등)의 이차식 10개와 넓이와 기울기 K x 4
  const Q = new Float64Array(np * 11), GN = 11 + K * 4, G = new Float64Array(n * GN);
  const plane = (o, x, y, z, w, k, count) => { const d = [x * x, y * y, z * z, x * y, x * z, y * z, x * w, y * w, z * w, w * w]; for (let i = 0; i < 10; i++) Q[o + i] += d[i] * k; Q[o + 10] += count; };
  const edges = new Map(), cross = (t, r = [0, 0, 0]) => { const a = pid[t[0]] * 3, b = pid[t[1]] * 3, c = pid[t[2]] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]; (r[0] = uy * vz - uz * vy), (r[1] = uz * vx - ux * vz), (r[2] = ux * vy - uy * vx); return r; };
  for (const t of tri) {
    const N = cross(t), l = hypot(...N);
    if (l < 1e-12) continue;
    const [x, y, z] = N.map((v) => v / l), p0 = pid[t[0]] * 3, area = l / 2;
    for (const v of t) plane(pid[v] * 11, x, y, z, -(x * pos[p0] + y * pos[p0 + 1] + z * pos[p0 + 2]), area, area);
    const p1 = pid[t[1]] * 3, p2 = pid[t[2]] * 3, u = [0, 1, 2].map((k) => pos[p1 + k] - pos[p0 + k]), v = [0, 1, 2].map((k) => pos[p2 + k] - pos[p0 + k]), d00 = u[0] * u[0] + u[1] * u[1] + u[2] * u[2], d01 = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], d11 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], den = 1 / (d00 * d11 - d01 * d01);
    const g1 = u.map((q, k) => (d11 * q - d01 * v[k]) * den), g2 = v.map((q, k) => (d00 * q - d01 * u[k]) * den), S = new Float64Array(GN);
    S[10] = area;
    for (let k = 0; k < K; k++) {
      const a0 = A[t[0] * K + k], a1 = A[t[1] * K + k] - a0, a2 = A[t[2] * K + k] - a0, gx = g1[0] * a1 + g2[0] * a2, gy = g1[1] * a1 + g2[1] * a2, gz = g1[2] * a1 + g2[2] * a2, gw = a0 - (pos[p0] * gx + pos[p0 + 1] * gy + pos[p0 + 2] * gz), d = [gx * gx, gy * gy, gz * gz, gx * gy, gx * gz, gy * gz, gx * gw, gy * gw, gz * gw, gw * gw];
      for (let i = 0; i < 10; i++) S[i] += d[i] * area;
      (S[11 + k * 4] = gx * area), (S[12 + k * 4] = gy * area), (S[13 + k * 4] = gz * area), (S[14 + k * 4] = gw * area);
    }
    for (const w of t) for (let i = 0, o = w * GN; i < GN; i++) G[o + i] += S[i];
    for (let e = 0; e < 3; e++) { const a = pid[t[e]], b = pid[t[(e + 1) % 3]], key = a < b ? a * np + b : b * np + a; (edges.get(key) || edges.set(key, []).get(key)).push([a, b, mat[t[0]], x, y, z]); }
  }
  // 열린 가장자리와 재질이 갈리는 줄은 제자리를 지킨다
  for (const list of edges.values()) {
    if (list.length === 2 && list[0][2] === list[1][2]) continue;
    for (const [a, b, , x, y, z] of list) { const d = [0, 1, 2].map((k) => pos[b * 3 + k] - pos[a * 3 + k]), L = hypot(...d); if (L < 1e-9) continue; const m = [(d[1] * z - d[2] * y) / L, (d[2] * x - d[0] * z) / L, (d[0] * y - d[1] * x) / L], w = -(m[0] * pos[a * 3] + m[1] * pos[a * 3 + 1] + m[2] * pos[a * 3 + 2]), k = L * L * (list.length === 1 ? 6 : 2); plane(a * 11, ...m, w, k, 0), plane(b * 11, ...m, w, k, 0); }
  }
  const quad = (M, o, x, y, z) => M[o] * x * x + M[o + 1] * y * y + M[o + 2] * z * z + 2 * (M[o + 3] * x * y + M[o + 4] * x * z + M[o + 5] * y * z + M[o + 6] * x + M[o + 7] * y + M[o + 8] * z) + M[o + 9];
  const around = Array.from({ length: np }, () => []);
  tri.forEach((t) => t.forEach((v) => around[pid[v]].push(t)));
  const has = (t, q) => pid[t[0]] === q || pid[t[1]] === q || pid[t[2]] === q, N0 = [0, 0, 0], N1 = [0, 0, 0];
  /** 점 a 를 점 b 로 합칠 때의 어긋남(제곱)과, a 의 꼭짓점마다 갈 곳. 합칠 수 없으면 null */
  function test(a, b, limit) {
    const o = b * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2];
    let cost = max(0, quad(Q, a * 11, x, y, z)) / max(Q[a * 11 + 10], 1e-12);
    if (cost > limit) return null;
    const go = new Map(), near = new Set();
    let shared = 0;
    for (const t of around[a]) if (has(t, b)) { shared++; let w, v; for (const q of t) pid[q] === a ? (w = q) : pid[q] === b && (v = q); if (!go.has(w)) go.set(w, v); }
    for (const t of around[a]) for (const q of t) near.add(pid[q]);
    let common = 0;
    const seen = new Set();
    for (const t of around[b]) for (const q of t) { const p = pid[q]; if (p !== a && p !== b && near.has(p) && !seen.has(p)) seen.add(p), common++; }
    if (common > shared) return null;
    for (const t of around[a]) {
      if (has(t, b)) continue;
      let i = pid[t[0]] === a ? 0 : pid[t[1]] === a ? 1 : 2, w = t[i];
      if (!go.has(w)) { let best = -1, bd = 1e9; for (const v of wedges[b]) { if (mat[v] !== mat[w]) continue; let d = 0; for (let k = 0; k < K; k++) d += (A[v * K + k] - A[w * K + k]) ** 2; if (d < bd) (bd = d), (best = v); } if (best < 0) return null; go.set(w, best); }
      if (mat[go.get(w)] !== mat[w]) return null;
      // 뒤집히는 면이 없어야 한다
      cross(t, N0);
      const q = [t[0], t[1], t[2]];
      (q[i] = go.get(w)), cross(q, N1);
      const l0 = hypot(...N0), l1 = hypot(...N1);
      if (l1 < 1e-12 || N0[0] * N1[0] + N0[1] * N1[1] + N0[2] * N1[2] < 0.35 * l0 * l1) return null;
    }
    let worst = 0;
    for (const [w, v] of go) {
      const g = w * GN;
      let r = quad(G, g, x, y, z);
      for (let k = 0; k < K; k++) { const q = A[v * K + k], h = g + 11 + k * 4; r += q * (q * G[g + 10] - 2 * (G[h] * x + G[h + 1] * y + G[h + 2] * z + G[h + 3])); }
      worst = max(worst, max(0, r) / max(G[g + 10], 1e-12));
    }
    cost += worst;
    return cost <= limit ? { a, b, cost, go } : null;
  }
  const out = [];
  let count = tri.length;
  for (const step of steps) {
    const limit = step * step;
    for (let pass = 0; pass < 200; pass++) {
      const list = [], done = new Set();
      for (const t of tri) if (t.length) for (let e = 0; e < 3; e++) {
        const a = pid[t[e]], b = pid[t[(e + 1) % 3]], key = a < b ? a * np + b : b * np + a;
        if (done.has(key)) continue;
        done.add(key);
        const p = test(a, b, limit), q = test(b, a, limit), c = !p ? q : !q ? p : p.cost <= q.cost ? p : q;
        if (c) list.push(c);
      }
      if (!list.length) break;
      list.sort((p, q) => p.cost - q.cost);
      const locked = new Uint8Array(np);
      let made = 0;
      for (const { a, b, go } of list) {
        if (locked[a] || locked[b]) continue;
        for (const t of [...around[a], ...around[b]]) for (const v of t) locked[pid[v]] = 1;
        for (const t of around[a]) {
          if (has(t, b)) { for (const v of t) if (pid[v] !== a) { const L = around[pid[v]], i = L.indexOf(t); if (i >= 0) L.splice(i, 1); } t.length = 0, count--; continue; }
          const i = pid[t[0]] === a ? 0 : pid[t[1]] === a ? 1 : 2;
          (t[i] = go.get(t[i])), around[b].push(t);
        }
        around[a] = [];
        for (let i = 0; i < 11; i++) Q[b * 11 + i] += Q[a * 11 + i];
        for (const [w, v] of go) for (let i = 0; i < GN; i++) G[v * GN + i] += G[w * GN + i];
        made++;
      }
      if (made < 3) break;
    }
    tri = tri.filter((t) => t.length);
    out.push(order(tri.map((t) => [...t]), n)); // 아래 단계는 이 단계에서 이어서 합친다
  }
  return out;
}

/** 그래픽 장치가 방금 셈한 점을 다시 쓰도록 면의 차례를 잡는다 (Forsyth) */
function order(tri, n) {
  const live = new Int32Array(n), at = Array.from({ length: n }, () => null), score = (v, p) => (live[v] ? (p < 0 ? 0 : p < 3 ? 0.75 : ((1 - (p - 3) / 29) ** 1.5)) + 2 / sqrt(live[v]) : -1);
  tri.forEach((t, i) => t.forEach((v) => (live[v]++, (at[v] ||= []).push(i))));
  const S = new Float64Array(n), used = new Uint8Array(tri.length), out = [];
  for (let v = 0; v < n; v++) S[v] = score(v, -1);
  let cache = [], from = 0;
  for (let k = 0; k < tri.length; k++) {
    let best = -1, bs = -1;
    for (const v of cache) for (const i of at[v]) { if (used[i]) continue; const s = S[tri[i][0]] + S[tri[i][1]] + S[tri[i][2]]; if (s > bs) (bs = s), (best = i); }
    if (best < 0) { while (used[from]) from++; best = from; }
    used[best] = 1;
    const t = tri[best];
    out.push(t);
    for (const v of t) live[v]--;
    const old = cache;
    cache = [...t, ...cache.filter((v) => !t.includes(v))];
    for (const v of cache.splice(32)) S[v] = score(v, -1);
    cache.forEach((v, i) => (S[v] = score(v, i)));
    void old;
  }
  return out;
}

const box = {};
vm.createContext(box);
for (const f of ['heroes', 'beasts']) vm.runInContext(fs.readFileSync(`${JS}/${f}.js`, 'utf8').replace(/^const /gm, 'var '), box);
const only = process.argv[2]?.split(','), file = `${JS}/lods.js`, made = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8').match(/LOD_DATA = (\{[^]*\});/)[1]) : {};
for (const [id, D] of Object.entries({ ...box.HERO_DATA, ...box.BEAST_DATA })) {
  if (only && !only.includes(id)) continue;
  const t0 = Date.now(), M = read(D), L = simplify(M, STEPS), flat = L.flat(2), z = Buffer.alloc(flat.length * 2);
  // 앞의 번호와의 차이로 적으면 작게 눌린다
  let last = 0;
  const hi = Buffer.alloc(flat.length), lo = Buffer.alloc(flat.length);
  flat.forEach((v, i) => { const d = ((v - last) << 16) >> 16, q = ((d << 1) ^ (d >> 31)) & 0xffff; (lo[i] = q & 255), (hi[i] = q >> 8), (last = v); }); // 차이는 65536 을 한 바퀴로 친다
  for (let i = 0, v = 0; i < flat.length; i++) { const q = (hi[i] << 8) | lo[i]; if ((v = (v + ((q >> 1) ^ -(q & 1))) & 65535) !== flat[i]) throw new Error(`${id}: ${i}번째 번호가 풀 때 달라진다`); }
  hi.copy(z, 0), lo.copy(z, flat.length);
  made[id] = { t: L.map((l) => l.length), z: zlib.deflateRawSync(z, { level: 9 }).toString('base64') };
  console.log(id.padEnd(7), '면', D.t, '->', made[id].t.join(' / '), ' 점', M.n, '->', L.map((l) => new Set(l.flat()).size).join(' / '), ` ${Math.round(made[id].z.length / 1024)}KB ${((Date.now() - t0) / 1000).toFixed(1)}초`);
}
fs.writeFileSync(file, `// 유닛과 몬스터를 멀리서 볼 때 쓰는 성긴 모양. tools/heroes/lod.mjs 가 만든다 (손으로 고치지 않는다).\n// 점은 heroes.js 와 beasts.js 의 것을 그대로 쓰고, 면의 번호만 앞 번호와의 차이로 담는다. LOD_STEP 은 단계마다 어긋나는 거리(m)\n'use strict';\nconst LOD_STEP = ${JSON.stringify(STEPS)};\nconst LOD_DATA = ${JSON.stringify(made)};\n`);
console.log(`${Math.round(fs.statSync(file).size / 1024)}KB`);
