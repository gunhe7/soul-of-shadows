// 가운데 섬의 공용 원판. 모양은 SHADOWS 원본의 원판(four-shadows/cpp/wheel.hpp)을 그대로 옮겼다:
// 금테를 두른 흑요석 원반, 구슬이 앉는 그릇 일곱 개, 구슬을 무는 발톱, 룬이 도는 고리, 숫자 단추와 발동 명패가 달린 돌 받침.
// 원판의 좌표: 반지름 = 1, x 오른쪽 / y 위 / z 보는 사람 쪽. 12시는 -z. 칸 h 의 각도는 12시에서 시계 방향으로 h * 360/7 도.
'use strict';
const FateWheel = (() => {
  const HOLES = 7, STEP = TAU / HOLES, PI = Math.PI;
  const SLOT_R = 0.585, RING_R = 0.232, BOWL_R = 0.215, ORB_R = 0.207, ORB_Y = 0.08;
  const W = { GOLD: 0, MARBLE: 1, RUNE: 2, BOWL: 3, SIDE: 4, BASE: 5, HUB: 6, STUD: 7, PLAQUE: 8, GEM: 9, ROPE: 10, BEAD: 11 };
  const { sin, cos, exp, sqrt } = Math;

  // ---------------------------------------------------------------- 도형
  /** 고리. u = 둘레(0~1), v = 단면의 각. id = 칸 번호 (9 = 칸과 상관없음) */
  function torus(b, c, R, r, mat, seg, sides, id = 9, flat = 1) {
    const s = b.nv;
    for (let j = 0; j <= sides; j++)
      for (let i = 0; i <= seg; i++) {
        const a = (TAU * i) / seg, k = (TAU * j) / sides, w = R + cos(k) * r;
        b.vtx([c[0] + sin(a) * w, c[1] + sin(k) * r * flat, c[2] - cos(a) * w], i / seg, k, mat, id, 1, V.norm([sin(a) * cos(k), sin(k), -cos(a) * cos(k)]));
      }
    b.grid(s, seg + 1, sides + 1);
  }
  /** 납작한 고리판: 안쪽 r0 -> 바깥쪽 r1. v = 0..1 */
  function ringPlate(b, r0, r1, y, mat, seg, rows) {
    const s = b.nv;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= seg; i++) {
        const a = (TAU * i) / seg, w = mix(r0, r1, j / rows);
        b.vtx([sin(a) * w, y, -cos(a) * w], i / seg, j / rows, mat, 9, 1, [0, 1, 0]);
      }
    b.grid(s, seg + 1, rows + 1);
  }
  /** 회전체의 매끈한 면. p 는 [반지름, 높이], 법선은 이웃 점에서 */
  function bowl(b, c, p, mat, seg, id, maxR) {
    const s = b.nv, n = p.length;
    for (let j = 0; j < n; j++) {
      const a = p[j ? j - 1 : 0], q = p[j < n - 1 ? j + 1 : n - 1], dx = q[0] - a[0], dy = q[1] - a[1];
      for (let i = 0; i <= seg; i++) {
        const t = (TAU * i) / seg;
        b.vtx([c[0] + sin(t) * p[j][0], c[1] + p[j][1], c[2] - cos(t) * p[j][0]], i / seg, p[j][0] / maxR, mat, id, 1, V.norm([sin(t) * -dy, dx, -cos(t) * -dy]));
      }
    }
    b.grid(s, seg + 1, n);
  }
  /** 방금 만든 정점들을 숙이고 옮긴다 */
  const place = (b, from, at, pitch) => { for (let i = from; i < b.nv; i++) (b.v[i].p = V.add(V.rx(b.v[i].p, pitch), at)), (b.v[i].n = V.rx(b.v[i].n, pitch)); };
  /** 끝이 비스듬히 깎인 판: 앞면(+z)에 그림, 둘레는 금 */
  function plaque(b, w, h, t, c, mat) {
    const o = [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]];
    const at = (i, d, z) => { const q = o[i & 7]; return [q[0] - d * (q[0] > 0 ? 1 : -1), q[1] * (1 - d / h), z]; };
    for (let i = 0; i < 8; i++) {
      const A = at(i, 0, -t), C = at(i + 1, 0, -t), D = at(i, 0.012, t * 0.6), E = at(i + 1, 0.012, t * 0.6), F = at(i, 0.03, t), G = at(i + 1, 0.03, t), K = at(i, 0.036, t * 0.55), L = at(i + 1, 0.036, t * 0.55);
      for (const [p, q, r] of [[A, C, E], [A, E, D], [D, E, G], [D, G, F], [F, G, L], [F, L, K]]) b.facet(p, q, r, W.GOLD);
      const s = b.nv;
      for (const p of [[0, 0, t * 0.55], K, L]) b.vtx(p, p[0] / (w * 2) + 0.5, 0.5 - p[1] / (h * 2), mat, 9, 1, [0, 0, 1]);
      b.tri(s, s + 1, s + 2);
    }
  }
  const slotAt = (h) => [sin(h * STEP) * SLOT_R, 0, -cos(h * STEP) * SLOT_R];

  /** 도는 몸 */
  function buildTurn() {
    const b = new Builder(), O = [0, 0, 0];
    // 바깥 테: 꼬아 엮은 금 고리 / 룬이 도는 홈 / 안쪽 금 고리
    torus(b, [0, 0.02, 0], 0.97, 0.026, W.ROPE, 240, 12);
    torus(b, [0, 0.02, 0], 0.942, 0.007, W.BEAD, 220, 8);
    ringPlate(b, 0.872, 0.942, 0.012, W.RUNE, 168, 2);
    torus(b, [0, 0.016, 0], 0.862, 0.017, W.GOLD, 200, 12);
    ringPlate(b, 0.28, 0.85, 0, W.MARBLE, 160, 12);
    // 옆벽과 아래쪽 금 테
    bowl(b, O, [[0.994, 0.015], [0.986, -0.03], [0.978, -0.09]], W.SIDE, 200, 9, 1);
    torus(b, [0, -0.095, 0], 0.976, 0.016, W.GOLD, 180, 10);
    for (let h = 0; h < HOLES; h++) {
      const c = slotAt(h);
      torus(b, [c[0], 0.016, c[2]], RING_R, 0.022, W.GOLD, 72, 14, h, 1.15);
      const p = Array.from({ length: 14 }, (_, i) => { const k = i / 13; return [i ? BOWL_R * k : 0.0005, 0.01 - 0.135 * sqrt(Math.max(1 - k * k, 0))]; });
      bowl(b, c, p, W.BOWL, 48, h, BOWL_R);
    }
    torus(b, [0, 0.018, 0], 0.3, 0.02, W.GOLD, 90, 12, 9, 1.2);
    return b;
  }
  /** 움직이지 않는 돌 받침과 가운데 축 */
  function buildBase() {
    const b = new Builder(), O = [0, 0, 0];
    bowl(b, O, Array.from({ length: 10 }, (_, i) => { const k = i / 9; return [i ? 0.288 * k : 0.0005, 0.014 + 0.036 * (1 - k * k)]; }), W.HUB, 64, 9, 0.288);
    bowl(b, O, [[1.0, -0.105], [1.05, -0.1], [1.105, -0.104]], W.BASE, 180, 9, 1.105);
    bowl(b, O, [[1.122, -0.12], [1.122, -0.19], [1.138, -0.215]], W.SIDE, 200, 9, 1.138);
    torus(b, [0, -0.108, 0], 1.112, 0.019, W.GOLD, 200, 12);
    torus(b, [0, -0.098, 0], 1.012, 0.008, W.BEAD, 200, 8);
    torus(b, [0, -0.215, 0], 1.132, 0.017, W.GOLD, 180, 10);
    // 숫자 단추 여섯 개 (칸 1..6 옆, 보는 사람 쪽으로 살짝 숙인다)
    for (let i = 1; i < HOLES; i++) {
      const s = b.nv;
      torus(b, O, 0.078, 0.013, W.GOLD, 40, 10);
      const t = b.nv;
      bowl(b, O, Array.from({ length: 6 }, (_, k) => { const q = k / 5; return [0.074 * q + 0.0003, 0.004 + 0.016 * (1 - q * q)]; }), W.STUD, 32, HOLES - i - 1, 0.074);
      for (let k = t; k < b.nv; k++) (b.v[k].u = b.v[k].p[0] / 0.074), (b.v[k].v = b.v[k].p[2] / 0.074);
      const back = cos(i * STEP) > 0.3 ? 1 : 0, R = 1.062 + 0.022 * back;
      place(b, s, [sin(i * STEP) * R, -0.062 + 0.072 * back, -cos(i * STEP) * R], 0.42);
    }
    // 별 장식 셋, 작은 보석 넷 (단추 사이)
    const ST = (-57 * PI) / 180;
    for (const k of [1.5, 3.5, 5.5]) {
      const a = k * STEP;
      b.star([sin(a) * 1.085, -0.062, -cos(a) * 1.085], 0.115, 0.115, 0.048, W.GOLD, ST);
      b.star([sin(a) * 1.085, -0.04, -cos(a) * 1.085 + 0.01], 0.036, 0.044, 0.04, W.GEM, ST);
    }
    for (let k = 0.5; k < 7; k += 2) b.octa([sin(k * STEP) * 1.056, -0.074, -cos(k * STEP) * 1.056], [0.026, 0.03, 0.026], W.GEM);
    // 12시: 발동 명패와, 칸을 가리키는 수정 화살촉
    let s = b.nv;
    plaque(b, 0.215, 0.088, 0.022, 0.04, W.PLAQUE), place(b, s, [0, 0.085, -1.075], -0.62);
    s = b.nv;
    const t = [0, -0.115, 0.004], l = [-0.058, 0.01, 0], r = [0.058, 0.01, 0], u = [0, 0.04, 0], f = [0, -0.01, 0.034];
    b.facet(f, l, t, W.GEM), b.facet(f, t, r, W.GEM), b.facet(f, u, l, W.GEM), b.facet(f, r, u, W.GEM);
    place(b, s, [0, 0.085, -0.955], -0.8);
    return b;
  }
  /** 발톱 하나: x = 옆, y = 위, z = 칸 바깥쪽 (경첩이 원점) */
  function buildClaw() {
    const b = new Builder(), k = [[0.004, -0.012], [0.006, 0.042], [-0.01, 0.082], [-0.036, 0.124]], N = 11, ring = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), u = 1 - t, B = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t], x = k.reduce((a, q, j) => a + q[0] * B[j], 0), y = k.reduce((a, q, j) => a + q[1] * B[j], 0);
      const w = mix(0.024, 0.002, t ** 1.4), th = mix(0.017, 0.003, t);
      ring.push([[0, y, x + th], [w, y, x], [0, y, x - th * 0.5], [-w, y, x]]);
    }
    for (let f = 0; f < 4; f++) {
      b.part();
      const is = b.ni, s = b.nv;
      for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) b.vtx(ring[i][(f + j) & 3], j, i / N, W.GOLD, 9, i < 2 ? 0.6 : 1);
      b.grid(s, 2, N), b.smoothNormals(is);
    }
    return b;
  }

  // ---------------------------------------------------------------- 상태
  let gl = null, turn, base, claw, clawBuf, empty, tile, tag, orbTex;
  const claws = Array.from({ length: HOLES }, () => ({ ext: 0.3, open: 0.3, twist: 0 })), clawData = new Float32Array(HOLES * 6 * 8);
  const S = { yaw: 0, now: 0, slot: -1, lit: 0, live: 0, flare: 0, stud: -1, seatHole: -1, seatT: 0, seatGlow: [1, 1, 1], show: false, lift: 0, fly: null }; // lift: 솟은 높이(세상 단위), fly: 칸마다 떠 있는 구슬의 자리 [x, y, z, 크기] (원판 좌표). 자리에 앉아 있으면 null
  /** 칸마다 놓인 것. 칸마다 전장의 일을 담은 구슬이 하나씩 있다 */
  const ids = () => FATES.map((F) => F.id);
  const tints = () => ids().map((id) => FATE_ART[id].orb[0].map((v, k) => v * 0.7 + FATE_ART[id].orb[1][k] * 0.3));
  const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const span = (a, b) => clamp((S.seatT - a) / (b - a));
  const hole = (h) => { const a = h * STEP + S.yaw; return [sin(a) * SLOT_R, 0, -cos(a) * SLOT_R]; };
  /** 구슬이 자리에 잠길 때 원판이 눌리는 정도 */
  function dip() {
    if (S.seatHole < 0) return 0;
    const t = S.seatT, a = t > 0.5 ? exp(-(t - 0.5) / 0.105) * cos((t - 0.5) / 0.017) : 0, b = t > 0.7 ? exp(-(t - 0.7) / 0.12) * cos((t - 0.7) / 0.013) : 0;
    return 0.02 * a + 0.009 * b;
  }
  /** o: yaw 돈 각(위에서 볼 때 시계 방향), slot 12시에 멈춘 칸, lit 발동 중, turning 도는 중, stud 불을 켤 숫자 단추(-1 없음) */
  function step(dt, o) {
    S.now += dt, (S.yaw = o.yaw), (S.slot = o.slot), (S.stud = o.stud);
    S.flare += ((o.turning ? 0.9 : 0) - S.flare) * Math.min(1, dt * (o.turning ? 12 : 3));
    S.lit += ((o.lit ? 1 : 0) - S.lit) * Math.min(1, dt * 7);
    S.live += ((o.lit ? 0.55 + 0.45 * sin(S.now * 4.5) : 0) - S.live) * Math.min(1, dt * 8);
    if (S.seatHole >= 0 && (S.seatT += dt) > 1.4) S.seatHole = -1;
    claws.forEach((c, h) => {
      const on = h < FATES.length && !S.fly?.[h];
      let ext = on ? 1 : 0.3, open = on ? 0 : 0.34, tw = 0, k = 9;
      if (h === S.seatHole) { if (S.seatT < 0.575) (ext = 1.12), (open = -0.1), (tw = -0.42), (k = 42); else (ext = 1.04), (open = -0.04), (tw = S.seatT < 0.7 ? 0.12 : 0), (k = 24); }
      const f = 1 - exp(-dt * k);
      (c.ext += (ext - c.ext) * f), (c.open += (open - c.open) * f), (c.twist += (tw - c.twist) * f);
    });
  }
  /** 멈춘 칸의 구슬이 철컥 잠기고 기운이 가운데로 흐른다 */
  const seat = (h, glow) => { (S.seatHole = h), (S.seatT = 0.5), (S.seatGlow = glow); };

  // ---------------------------------------------------------------- 그리기
  function load(compile) {
    const G = WHEEL_GLSL;
    compile('wheel', G.VS, G.FS), compile('claw', G.CLAW_VS, G.FS), compile('orb', G.ORB_VS, G.ORB_FS), compile('tile', GLSL.FULL_VS, G.TILE_FS);
  }
  function upload(b, inst = false) {
    const d = b.data(), vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 3, 32]].forEach(([l, n, o]) => (gl.enableVertexAttribArray(l), gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o)));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW);
    if (inst) {
      gl.bindBuffer(gl.ARRAY_BUFFER, (clawBuf = gl.createBuffer()));
      gl.bufferData(gl.ARRAY_BUFFER, clawData.byteLength, gl.DYNAMIC_DRAW);
      for (let k = 0; k < 2; k++) (gl.enableVertexAttribArray(4 + k), gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, 32, k * 16), gl.vertexAttribDivisor(4 + k, 1));
    }
    return { vao, n: d.i.length };
  }
  function picture(src, old) {
    if (old) gl.deleteTexture(old);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  }
  async function init(context, prog) {
    gl = context, empty = gl.createVertexArray();
    turn = upload(buildTurn()), base = upload(buildBase()), claw = upload(buildClaw(), true);
    // 돌결과 금의 얼룩
    tile = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, tile);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f), gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tile, 0);
    gl.disable(gl.BLEND), gl.disable(gl.DEPTH_TEST), gl.viewport(0, 0, 512, 512), gl.useProgram(prog.tile), gl.bindVertexArray(empty), gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null), gl.deleteFramebuffer(f);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    // 단추의 숫자와 발동 명패. 글꼴이 다 오면 한 번 더 새긴다
    const carve = () => (tag = picture(Engrave.tags(), tag));
    carve(), Engrave.fonts().then(carve, () => {});
    const img = Object.assign(new Image(), { src: FATE_TEX });
    await img.decode();
    orbTex = picture(img);
  }

  /** c: { VP, eye, right, up, fwd } 카메라, L: { VP, shadow, n, P, C } 빛, k: 밝기 */
  function camera(c) {
    const K = WHEEL_K, y = WHEEL_Y + S.lift, d = V.mul(V.sub(c.eye, [0, y, 0]), 1 / K);
    return {
      VP: M4.mul(c.VP, [K, 0, 0, 0, 0, K, 0, 0, 0, 0, K, 0, 0, y, 0, 1]),
      view: [c.right[0], c.up[0], -c.fwd[0], 0, c.right[1], c.up[1], -c.fwd[1], 0, c.right[2], c.up[2], -c.fwd[2], 0, 0, 0, 0, 1],
      eye: [V.dot(c.right, d), V.dot(c.up, d), -V.dot(c.fwd, d)], fwd: c.fwd,
    };
  }
  function common(p, cam, T, k) {
    const u = p.u, ph = (S.now % 7.5) / 2.1;
    gl.useProgram(p);
    gl.uniformMatrix4fv(u.uVP, false, cam.VP), gl.uniformMatrix4fv(u.uView, false, cam.view), gl.uniformMatrix4fv(u.uTurn ?? null, false, T);
    gl.uniform3fv(u.uEye ?? null, cam.eye), gl.uniform3f(u.uKey ?? null, -1.25, 1.55, 1.85), gl.uniform4f(u.uD ?? null, 0, 0, 0, 0.16);
    gl.uniform1f(u.uTime ?? null, S.now), gl.uniform1f(u.uAlpha ?? null, 1), gl.uniform1f(u.uLit ?? null, S.lit), gl.uniform1f(u.uLin ?? null, 1), gl.uniform1f(u.uDim ?? null, k), gl.uniform1f(u.uGray ?? null, 0);
    gl.uniform1f(u.uSweep ?? null, ph > 1 ? 9 : -1.3 + 2.6 * ph), gl.uniform1f(u.uStud ?? null, S.stud), gl.uniform4f(u.uHeap ?? null, 0, 0, 0, 0);
    gl.uniform1i(u.uTex ?? null, 4), gl.uniform1i(u.uTag ?? null, 5), gl.uniform1i(u.uTile ?? null, 6);
  }
  function effects(p, drop) {
    const u = p.u, H = new Float32Array(28), C = new Float32Array(28), t = tints();
    for (let h = 0; h < HOLES; h++) {
      const c = hole(h), on = h < FATES.length && !S.fly?.[h];
      H.set([c[0], c[2], on ? 1 : 0, ORB_Y - drop], h * 4), C.set([...(on ? t[h] : t[0]), h === S.slot ? S.live : 0], h * 4);
    }
    gl.uniform4fv(u.uHole, H), gl.uniform4fv(u.uHi, new Float32Array(28)), gl.uniform4fv(u.uCol, C);
    let a = 0, run0 = 0, run1 = -1, e = 0, amp = 0;
    if (S.seatHole >= 0) {
      a = S.seatHole * STEP + S.yaw;
      const r = span(0.7, 0.9), hum = span(0.88, 0.9) * (1 - span(0.9, 1.24)), sw = span(0.74, 1.21), q = SLOT_R - RING_R;
      if (r > 0 && r < 1) (run0 = mix(q, 0.3, ease(r))), (run1 = mix(q, 0.3, ease(r - 0.38)));
      (e = ease(sw) * PI), (amp = Math.max(hum, sw > 0 && sw < 1 ? sin(PI * Math.min(1, sw * 1.05)) : 0));
    }
    gl.uniform4f(u.uRun, sin(a), -cos(a), run0, run1), gl.uniform4f(u.uRing, a, e, amp, S.flare), gl.uniform3fv(u.uGlow, S.seatGlow);
  }
  function lamps(p, L) {
    const u = p.u;
    gl.uniform4f(u.uPlace, 0, WHEEL_Y + S.lift, 0, WHEEL_K), gl.uniformMatrix4fv(u.uLightVP, false, L.VP), gl.uniform1i(u.uShadow, 3);
    gl.uniform1i(u.uNL, L.n), gl.uniform4fv(u.uLP, L.P), gl.uniform3fv(u.uLC, L.C);
  }
  function sprite(p, type, c, r, alpha, col = [0, 0, 0], k = 0, cell = 0) {
    const u = p.u;
    gl.uniform1i(u.uType, type), gl.uniform4f(u.uPos, c[0], c[1], c[2], r), gl.uniform1f(u.uAlpha, alpha), gl.uniform4f(u.uB, col[0], col[1], col[2], k);
    gl.uniform4f(u.uA, cell % FATE_COLS, Math.floor(cell / FATE_COLS), FATE_COLS, FATE_ROWS);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const texture = (unit, t) => (gl.activeTexture(gl.TEXTURE0 + unit), gl.bindTexture(gl.TEXTURE_2D, t));
  /** 몸과 발톱과 구슬 */
  function body(prog, view, L, k) {
    const cam = camera(view), dp = dip(), cs = cos(S.yaw), sn = sin(S.yaw), T = [cs, 0, sn, 0, 0, 1, 0, 0, -sn, 0, cs, 0, 0, -dp, 0, 1];
    texture(3, L.shadow), texture(4, orbTex), texture(5, tag), texture(6, tile);
    common(prog.wheel, cam, T, k), effects(prog.wheel, dp), lamps(prog.wheel, L);
    gl.bindVertexArray(turn.vao), gl.drawElements(gl.TRIANGLES, turn.n, gl.UNSIGNED_INT, 0);
    gl.uniformMatrix4fv(prog.wheel.u.uTurn, false, ID);
    gl.bindVertexArray(base.vao), gl.drawElements(gl.TRIANGLES, base.n, gl.UNSIGNED_INT, 0);
    for (let h = 0, n = 0; h < HOLES; h++) for (let i = 0; i < 6; i++) { const c = slotAt(h), q = claws[h]; clawData.set([c[0], c[2], h * STEP + ((i + 0.5) * PI) / 3 + q.twist, q.open, q.ext, h, 0, 0], n++ * 8); }
    common(prog.claw, cam, T, k), effects(prog.claw, dp), lamps(prog.claw, L);
    gl.bindVertexArray(claw.vao), gl.bindBuffer(gl.ARRAY_BUFFER, clawBuf), gl.bufferSubData(gl.ARRAY_BUFFER, 0, clawData);
    gl.drawElementsInstanced(gl.TRIANGLES, claw.n, gl.UNSIGNED_INT, 0, HOLES * 6);
    gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    common(prog.orb, cam, ID, k), gl.bindVertexArray(empty);
    tints().forEach((t, h) => { const f = S.fly?.[h], c = f || hole(h), lv = f ? 0.5 : h === S.slot ? S.live : 0; sprite(prog.orb, 0, [c[0], f ? f[1] : ORB_Y - dp, c[2]], ORB_R * (f ? f[3] : 1), 1, [t[0] + 0.35 * lv, t[1] + 0.28 * lv, t[2] + 0.2 * lv], 0.55 * lv, h); });
    gl.disable(gl.BLEND);
  }
  /** 바닥의 그늘과 번지는 빛. 우물의 벽까지 그린 뒤에 얹는다 */
  function glows(prog, view, k) {
    const cam = camera(view), at = (x, y, z, q = 0.12) => [x - cam.fwd[0] * q, y - cam.fwd[1] * q, z - cam.fwd[2] * q], t = tints();
    gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), gl.depthMask(false);
    texture(4, orbTex);
    common(prog.orb, cam, ID, k), gl.bindVertexArray(empty);
    sprite(prog.orb, 2, [0.02, -0.226, 0.05], 1.62, 1);
    if (S.slot >= 0 && S.live > 0.01) { const c = hole(S.slot), q = t[S.slot]; sprite(prog.orb, 1, at(c[0], ORB_Y, c[2], 0.24), 0.46, 1, [q[0] * 0.8 + 0.3, q[1] * 0.8 + 0.24, q[2] * 0.8 + 0.12], 0.42 * S.live); }
    if (S.lit > 0.01) sprite(prog.orb, 1, at(0, 0.1, -1.12), 0.4, 1, [1, 0.52, 0.16], 0.3 * S.lit * (0.8 + 0.2 * sin(S.now * 2.6)));
    sprite(prog.orb, 1, at(0, 0.05, 0), 0.42, 1, [0.32, 0.18, 0.85], 0.2 + 0.05 * sin(S.now * 1.6) + 0.25 * S.flare);
    gl.depthMask(true), gl.disable(gl.BLEND);
  }
  return { HOLES, STEP, SLOT_R, ORB_Y, load, init, step, seat, body, glows, state: S };
})();
