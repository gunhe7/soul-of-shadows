// 그리기: WebGL2. 말과 무기는 인스턴스로 한꺼번에, 기술 효과는 네모 한 장씩, 마지막에 빛 번짐과 색을 맞춘다.
'use strict';

const R = (() => {
  const ROWS = 56, IF = 20, MAXI = 420, MAXQ = 5600, TILE = 1.2;
  const MESHES = { piece: buildPiece, minion: buildMinion, sword: buildSword, dagger: () => buildSword(0.55, 0.07), lance: buildLance, shuriken: buildShuriken, staff: buildStaff, shield: buildShield, crystal: buildBarrier, column: buildColumn, reed: buildReed, tower: buildTower, core: buildCore, halo: buildHalo, portal: buildPortal, ruin: buildRuin, ...NECKS, chunk: buildChunk, frame: buildGlassFrame, sand: buildSand, glass: buildGlass, rib: buildRib, collar: buildCollar, lamp: buildLamp, orrery: buildOrrery, env: buildArena };
  let gl, cv, prog = {}, mesh = {}, heroes = [], boneTex, boneBuf = new Float32Array(BONE.N * 12 * ROWS), boneK = 0, fxVao, fxBuf, floor, lid, back, empty, T = {}, F = {}, W = 0, H = 0, float = false;
  const flat = { a: new Float32Array(MAXQ * IF), n: 0 }, bill = { a: new Float32Array(MAXQ * IF), n: 0 }, WHITE = [1, 1, 1];
  const cam = { eye: [0, 14, 12], at: [0, 0, 0], VP: null, right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], fov: 0.52, dist: 25, pitch: 0.98 };
  const lights = [];
  const state = { scale: 1, dpr: 1, ms: 16, calm: false, fill: 0.5 };
  /** 그래픽 설정. auto: 느리면 해상도를 스스로 낮춘다, res: 해상도, shadow: 그림자 그림의 크기(0 = 끔), aa: 계단 현상 줄이기 */
  const gfx = { auto: true, res: 1, shadow: 2048, refl: true, bloom: true, aa: 4 };
  let bare = { shadow: false, refl: false }; // 꺼 둔 그림을 한 번 비웠는지

  // ------------------------------------------------ 준비
  function compile(name, vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, GLSL.HEAD + s);
      gl.compileShader(h);
      gl.attachShader(p, h);
      p[t === gl.VERTEX_SHADER ? 'vs' : 'fs'] = h;
    }
    gl.linkProgram(p);
    prog[name] = p;
  }
  function finish() {
    for (const [name, p] of Object.entries(prog)) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`셰이더 ${name}: ${gl.getShaderInfoLog(p.vs) || ''} ${gl.getShaderInfoLog(p.fs) || ''} ${gl.getProgramInfoLog(p) || ''}`);
      p.u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(p, i), key = a.name.replace('[0]', '');
        p.u[key] = gl.getUniformLocation(p, a.name);
      }
      if (p.u.uHash) gl.useProgram(p), gl.uniform1i(p.u.uHash, 7);
    }
  }
  /** 넓은 땅은 네모 칸으로 나누어, 화면에 드는 칸만 그린다 */
  function tiles(d, size = 13) {
    const cells = new Map(), n = d.i.length, at = (k, o) => d.v[d.i[k] * 11 + o];
    for (let k = 0; k < n; k += 3) {
      const key = Math.floor((at(k, 0) + at(k + 1, 0) + at(k + 2, 0)) / 3 / size) * 1000 + Math.floor((at(k, 2) + at(k + 1, 2) + at(k + 2, 2)) / 3 / size);
      let c = cells.get(key);
      if (!c) cells.set(key, (c = { list: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }));
      c.list.push(d.i[k], d.i[k + 1], d.i[k + 2]);
      for (let q = 0; q < 3; q++) for (let o = 0; o < 3; o++) { const x = at(k + q, o); if (x < c.lo[o]) c.lo[o] = x; if (x > c.hi[o]) c.hi[o] = x; }
    }
    let off = 0;
    return [...cells.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => { d.i.set(c.list, off); const o = { off, n: c.list.length, lo: c.lo, hi: c.hi }; off += o.n; return o; });
  }
  /** 칸이 VP 가 보는 곳에 드는지. flip 이면 바닥에 비친 모습 */
  function seen(VP, c, flip) {
    let out = 63;
    for (let i = 0; i < 8 && out; i++) {
      const x = i & 1 ? c.hi[0] : c.lo[0], y = (i & 2 ? c.hi[1] : c.lo[1]) * (flip ? -1 : 1), z = i & 4 ? c.hi[2] : c.lo[2];
      const X = VP[0] * x + VP[4] * y + VP[8] * z + VP[12], Y = VP[1] * x + VP[5] * y + VP[9] * z + VP[13], Z = VP[2] * x + VP[6] * y + VP[10] * z + VP[14], w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
      out &= (X < -w ? 1 : 0) | (X > w ? 2 : 0) | (Y < -w ? 4 : 0) | (Y > w ? 8 : 0) | (Z < -w ? 16 : 0) | (Z > w ? 32 : 0);
    }
    return !out;
  }
  function upload(name, b) {
    const d = b.data(), parts = name === 'env' ? tiles(d) : null, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), inst = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 3, 32]].forEach(([l, n, o]) => (gl.enableVertexAttribArray(l), gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o)));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.bufferData(gl.ARRAY_BUFFER, MAXI * IF * 4, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 5; k++) {
      gl.enableVertexAttribArray(4 + k);
      gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, IF * 4, k * 16);
      gl.vertexAttribDivisor(4 + k, 1);
    }
    mesh[name] = { vao, inst, parts, n: d.i.length, data: new Float32Array(MAXI * IF), k: 0 };
  }
  /** 구워 둔 유닛의 모양을 풀어 올린다 */
  async function hatch(id) {
    const D = HERO_DATA[id] || BEAST_DATA[id], raw = new Response(new Blob([b64bytes(D.z)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))), buf = await raw.arrayBuffer();
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), inst = gl.createBuffer(), wide = D.n > 65535;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 0, D.n * 20), gl.STATIC_DRAW);
    for (const [l, n, t, norm, o] of [[0, 3, gl.SHORT, true, 0], [1, 2, gl.UNSIGNED_BYTE, false, 6], [2, 4, gl.BYTE, true, 8], [3, 2, gl.SHORT, true, 12]]) gl.enableVertexAttribArray(l), gl.vertexAttribPointer(l, n, t, norm, 20, o);
    gl.enableVertexAttribArray(9), gl.vertexAttribIPointer(9, 4, gl.UNSIGNED_BYTE, 20, 16);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(buf, D.n * 20), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.bufferData(gl.ARRAY_BUFFER, 12 * 64, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 4; k++) gl.enableVertexAttribArray(4 + k), gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, 64, k * 16), gl.vertexAttribDivisor(4 + k, 1);
    gl.bindVertexArray(null);
    return { vao, inst, n: D.t * 3, type: wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, size: D.size, data: new Float32Array(12 * 16), k: 0 };
  }
  function tex(w, h, ifmt, fmt, type, min = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mag = gl.LINEAR) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return Object.assign(t, { w, h });
  }
  function fbo(...ts) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    if (ts.length > 1) gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return f;
  }
  const full = () => (gl.bindVertexArray(empty), gl.drawArrays(gl.TRIANGLES, 0, 3));
  const bind = (unit, t) => (gl.activeTexture(gl.TEXTURE0 + unit), gl.bindTexture(gl.TEXTURE_2D, t));

  /** 바닥돌을 한 번 굽는다. 대리석과 금 줄눈은 원본 판의 재질 그대로다 */
  function bake() {
    const N = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const A = tex(N, N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT), tmp = tex(N, N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST, gl.REPEAT, gl.NEAREST), B = tex(N, N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    // 무늬 값과 구조물까지의 거리. 7번 자리와 8번 자리는 이 둘만 쓴다
    const paint = (t, p) => { const f = fbo(t); gl.viewport(0, 0, t.w, t.h), gl.useProgram(p), full(), gl.deleteFramebuffer(f); };
    T.hash = tex(HASH_N, HASH_N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST, gl.REPEAT, gl.NEAREST), paint(T.hash, prog.hash);
    T.place = tex(512, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), paint(T.place, prog.place);
    bind(7, T.hash), bind(8, T.place);
    gl.viewport(0, 0, N, N);
    const f1 = fbo(A, tmp);
    gl.useProgram(prog.bake);
    full();
    const f2 = fbo(B);
    gl.useProgram(prog.bake2);
    bind(0, tmp);
    gl.uniform1i(prog.bake2.u.uT, 0);
    full();
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    for (const t of [A, B]) {
      bind(0, t);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    gl.deleteFramebuffer(f1), gl.deleteFramebuffer(f2), gl.deleteTexture(tmp);
    Object.assign(T, { A, B });
  }

  async function init(canvas) {
    cv = canvas;
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('이 브라우저에서는 WebGL2 를 쓸 수 없습니다.');
    float = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    compile('hash', GLSL.FULL_VS, GLSL.HASH_FS);
    compile('place', GLSL.FULL_VS, GLSL.PLACE_FS);
    compile('bake', GLSL.FULL_VS, GLSL.BAKE_FS);
    compile('bake2', GLSL.FULL_VS, GLSL.BAKE2_FS);
    compile('floor', GLSL.FLOOR_VS, GLSL.FLOOR_FS);
    compile('lid', GLSL.FLOOR_VS, GLSL.LID_FS);
    compile('back', GLSL.BACK_VS, GLSL.BACK_FS);
    FateWheel.load(compile);
    compile('piece', GLSL.PIECE_VS, GLSL.PIECE_FS);
    compile('depth', GLSL.PIECE_VS, GLSL.DEPTH_FS);
    compile('pieceE', GLSL.PIECE_VS, GLSL.PIECE_EDGE_FS);
    compile('hero', GLSL.HERO_VS, GLSL.HERO_FS);
    compile('heroD', GLSL.HERO_VS, GLSL.HERO_DEPTH_FS);
    compile('heroE', GLSL.HERO_VS, GLSL.HERO_EDGE_FS);
    compile('fx', GLSL.FX_VS, GLSL.FX_FS);
    compile('down', GLSL.FULL_VS, GLSL.DOWN_FS);
    compile('up', GLSL.FULL_VS, GLSL.UP_FS);
    compile('final', GLSL.FULL_VS, GLSL.FINAL_FS);
    const par = gl.getExtension('KHR_parallel_shader_compile');
    while (par && !Object.values(prog).every((p) => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 20));
    finish();
    empty = gl.createVertexArray();
    bake();
    for (const [k, f] of Object.entries(MESHES)) upload(k, f());
    heroes = await Promise.all([...HERO_IDS, ...BEAST_IDS].map(hatch));
    boneTex = tex(BONE.N * 3, ROWS, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, gl.CLAMP_TO_EDGE, gl.NEAREST);
    // 광장의 바닥 (가운데 대륙은 원판의 우물만큼 비어 있다) 과 그 아래 구름 바다
    const pos = (list) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      return { vao, n: list.length / 3 };
    };
    const f = [], id = [], N = 80;
    ISLES.forEach((s, k) => {
      const r0 = s.kind === 'moon' ? WELL_R : 0, at = (r, i) => [s.x + Math.sin((i * TAU) / N) * r, 0, s.z + Math.cos((i * TAU) / N) * r];
      for (let i = 0; i < N; i++) {
        f.push(...at(r0, i), ...at(s.r, i), ...at(s.r, i + 1)), id.push(k, k, k);
        if (r0) f.push(...at(r0, i), ...at(s.r, i + 1), ...at(r0, i + 1)), id.push(k, k, k);
      }
    });
    floor = pos(f);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(id), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1), gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0);
    { const w = [], at = (r, i) => [Math.sin((i * TAU) / N) * r, 0, Math.cos((i * TAU) / N) * r]; for (let i = 0; i < N; i++) w.push(...at(HOLE_R, i), ...at(WELL_R, i), ...at(WELL_R, i + 1), ...at(HOLE_R, i), ...at(WELL_R, i + 1), ...at(HOLE_R, i + 1)); lid = pos(w); }
    back = pos([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, -1, 1, 0, 1, -1, 0, 1]);
    fxVao = gl.createVertexArray();
    fxBuf = gl.createBuffer();
    gl.bindVertexArray(fxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, flat.a.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 5; k++) (gl.enableVertexAttribArray(k), gl.vertexAttribPointer(k, 4, gl.FLOAT, false, IF * 4, k * 16), gl.vertexAttribDivisor(k, 1));
    shade();
    await FateWheel.init(gl, prog);
    // 구슬 그림
    const img = Object.assign(new Image(), { src: ORB_TEX });
    await img.decode();
    T.orb = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, T.orb);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    resize();
  }

  /** 그림자 그림을 만든다 */
  function shade() {
    const n = gfx.shadow || 16;
    if (T.shadow) gl.deleteFramebuffer(F.shadow), gl.deleteTexture(T.shadow);
    T.shadow = gl.createTexture(), (bare.shadow = false);
    gl.activeTexture(gl.TEXTURE3), gl.bindTexture(gl.TEXTURE_2D, T.shadow);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, n, n, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    F.shadow = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.shadow);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.shadow, 0);
    gl.drawBuffers([gl.NONE]);
  }
  /** 그래픽 설정을 바꾼다. 준비되기 전에 불러도 된다 */
  function quality(q) {
    const was = { ...gfx };
    Object.assign(gfx, q), (state.scale = 1), (slow = calmT = rises = 0);
    if (!T.main) return;
    if (gfx.shadow !== was.shadow) shade();
    if (gfx.refl !== was.refl) bare.refl = false;
    resize(gfx.aa !== was.aa);
  }

  function targets() {
    for (const k of ['msaa', 'main', 'refl']) F[k] && gl.deleteFramebuffer(F[k]);
    for (const k of ['main', 'refl']) T[k] && gl.deleteTexture(T[k]);
    (T.bloom || []).forEach((t) => gl.deleteTexture(t));
    (F.bloom || []).forEach((f) => gl.deleteFramebuffer(f));
    for (const k of ['rbC', 'rbD', 'rbR']) T[k] && gl.deleteRenderbuffer(T[k]);
    const [ifmt, type] = float ? [gl.RGBA16F, gl.HALF_FLOAT] : [gl.RGBA8, gl.UNSIGNED_BYTE];
    const most = gl.getInternalformatParameter(gl.RENDERBUFFER, ifmt, gl.SAMPLES), n = Math.min(gfx.aa, most && most.length ? most[0] : 0);
    const rb = (samples, fmt, w, h) => {
      const r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
      return r;
    };
    T.rbC = rb(n, ifmt, W, H);
    T.rbD = rb(n, gl.DEPTH_COMPONENT24, W, H);
    F.msaa = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.msaa);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T.rbC);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.rbD);
    T.main = tex(W, H, ifmt, gl.RGBA, type);
    F.main = fbo(T.main);
    const w2 = W >> 1, h2 = H >> 1;
    T.refl = tex(w2, h2, ifmt, gl.RGBA, type, gl.LINEAR_MIPMAP_LINEAR);
    F.refl = fbo(T.refl), (bare.refl = false);
    T.rbR = rb(0, gl.DEPTH_COMPONENT24, w2, h2);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.rbR);
    T.bloom = [], F.bloom = [];
    for (let i = 0, w = w2, h = h2; i < 6 && w > 8 && h > 8; i++, w >>= 1, h >>= 1) {
      T.bloom.push(tex(w, h, ifmt, gl.RGBA, type));
      F.bloom.push(fbo(T.bloom[i]));
    }
  }
  function resize(force = false) {
    const w0 = cv.clientWidth || innerWidth, h0 = cv.clientHeight || innerHeight;
    state.dpr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2.6e6 / (w0 * h0))) * state.scale * gfx.res;
    const w = Math.max(64, Math.round(w0 * state.dpr)), h = Math.max(64, Math.round(h0 * state.dpr));
    if (w === W && h === H && force !== true) return;
    W = w, H = h;
    Object.assign(cv, { width: W, height: H });
    targets();
  }

  // ------------------------------------------------ 장면에 물건 놓기
  /** o: { x, y, z, s, c: [r, g, b], seed, yaw, pitch, roll, sq, flash, dz, real, ghost, crown, hot, kind, drag } */
  function inst(name, o) {
    const m = mesh[name];
    if (m.k >= MAXI) return;
    const c = o.c || WHITE, d = m.data;
    let i = m.k++ * IF;
    (d[i++] = o.x), (d[i++] = o.y || 0), (d[i++] = o.z), (d[i++] = o.s || 1), (d[i++] = c[0]), (d[i++] = c[1]), (d[i++] = c[2]), (d[i++] = o.seed || 0), (d[i++] = o.yaw || 0), (d[i++] = o.pitch || 0), (d[i++] = o.roll || 0), (d[i++] = o.sq || 1);
    (d[i++] = o.flash || 0), (d[i++] = o.dz || 0), (d[i++] = o.real || 0), (d[i++] = o.ghost || 0), (d[i++] = o.crown || 0), (d[i++] = o.hot || 0), (d[i++] = o.kind || 0), (d[i] = o.drag || 0);
  }
  /** 유닛 하나. o: { x, y, z, s, c, seed, flash, dz, real, ghost, hot, sq }, bones 는 motion.js 가 만든 행렬 */
  function hero(k, o, bones) {
    const m = heroes[k];
    if (!m || m.k >= 12 || boneK >= ROWS) return;
    boneBuf.set(bones, boneK * BONE.N * 12);
    const c = o.c || [1, 1, 1];
    m.data.set([o.x, o.y || 0, o.z, o.s || 1, c[0], c[1], c[2], o.seed || 0, o.flash || 0, o.dz || 0, o.real || 0, o.ghost || 0, boneK++, o.hot || 0, o.y || 0, o.sq || 1], m.k++ * 16);
  }
  /** 적(씨앗이 7 이상)을 앞으로 모아, 테두리는 적에게만 두른다. n = 하나의 크기 */
  const swapped = new Float32Array(IF);
  function foesFirst(m, n) {
    const d = m.data;
    m.foes = 0;
    for (let i = 0; i < m.k; i++) {
      if (d[i * n + 7] < 7) continue;
      const a = i * n, b = m.foes++ * n;
      if (a !== b) swapped.set(d.subarray(a, a + n)), d.copyWithin(a, b, b + n), d.set(n === IF ? swapped : swapped.subarray(0, n), b);
    }
  }
  /** 유닛을 모두 그린다. p 는 셰이더, VP 는 보는 행렬 */
  function drawHeroes(p, VP, mirror, part = 'k') {
    if (!boneK) return;
    gl.useProgram(p);
    gl.uniformMatrix4fv(p.u.uVP, false, VP), gl.uniform1f(p.u.uMirror, mirror), gl.uniform1f(p.u.uFill, state.fill);
    bind(5, boneTex), gl.uniform1i(p.u.uBones, 5);
    for (const m of heroes) if (m.k && m[part]) gl.uniform1f(p.u.uSize, m.size), gl.bindVertexArray(m.vao), gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.type, 0, m[part]);
  }
  /** 효과 한 장. mode 0 바닥, 1 화면, 2 두 점. q = [t, seed, a, b], e = 끝점 */
  function quad(mode, type, x, y, z, rot, sx, sy, c, a, q0 = 0, q1 = 0, q2 = 0, q3 = 0, ex = 0, ey = 0, ez = 0) {
    if (a <= 0.002 || flat.n + bill.n >= MAXQ) return;
    const L = mode === 0 ? flat : bill, d = L.a;
    let i = L.n++ * IF;
    (d[i++] = x), (d[i++] = y), (d[i++] = z), (d[i++] = rot), (d[i++] = sx), (d[i++] = sy), (d[i++] = mode), (d[i++] = type), (d[i++] = c[0]), (d[i++] = c[1]), (d[i++] = c[2]), (d[i++] = a);
    (d[i++] = q0), (d[i++] = q1), (d[i++] = q2), (d[i++] = q3), (d[i++] = ex), (d[i++] = ey), (d[i++] = ez), (d[i] = 0);
  }
  const light = (x, y, z, c, k, r) => lights.push({ x, y, z, c, k, r });

  // ------------------------------------------------ 카메라
  function look(x, z, dist, dx = 0, dy = 0) {
    const s = Math.sin(cam.pitch), c = Math.cos(cam.pitch);
    cam.at = [x + dx, cam.lift || 0, z + dy];
    cam.eye = [x + dx, (cam.lift || 0) + s * dist, z + dy + c * dist];
    const V0 = M4.lookAt(cam.eye, cam.at, [0, 1, 0]);
    cam.VP = M4.mul(M4.perspective(cam.fov, W / H, 2, 130), V0);
    cam.right = [V0[0], V0[4], V0[8]], cam.up = [V0[1], V0[5], V0[9]], cam.fwd = [-V0[2], -V0[6], -V0[10]];
  }
  /** 화면 자리(px) -> 높이 y 의 바닥 */
  function ground(px, py, y = 0.4) {
    const w = cv.clientWidth, h = cv.clientHeight, t = Math.tan(cam.fov / 2), nx = ((px / w) * 2 - 1) * t * (w / h), ny = (1 - (py / h) * 2) * t;
    const d = V.add(cam.fwd, V.add(V.mul(cam.right, nx), V.mul(cam.up, ny))), k = (y - cam.eye[1]) / d[1];
    return { x: cam.eye[0] + d[0] * k, z: cam.eye[2] + d[2] * k };
  }
  function screen(x, y, z) {
    const p = M4.point(cam.VP, [x, y, z]);
    return { x: (p[0] * 0.5 + 0.5) * cv.clientWidth, y: (0.5 - p[1] * 0.5) * cv.clientHeight, w: p[2] };
  }

  // ------------------------------------------------ 한 장
  function drawMeshes(list, VP, flip = false, part = 'k') {
    for (const k of list) {
      const m = mesh[k];
      if (!m.k || !m[part]) continue;
      gl.bindVertexArray(m.vao);
      if (m.parts && VP) { // 이어진 칸은 한 번에
        for (let i = 0; i < m.parts.length; ) {
          if (!seen(VP, m.parts[i], flip)) { i++; continue; }
          const off = m.parts[i].off;
          let n = 0;
          while (i < m.parts.length && seen(VP, m.parts[i], flip)) n += m.parts[i++].n;
          gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_INT, off * 4, m.k);
        }
        continue;
      }
      gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, m[part]);
    }
  }
  function common(p, time, LVP) {
    const u = p.u;
    gl.uniform3fv(u.uEye, cam.eye);
    gl.uniform3fv(u.uKeyDir, KEY);
    gl.uniformMatrix4fv(u.uLightVP, false, LVP);
    gl.uniform1f(u.uTime, time), gl.uniform1f(u.uNight, night), gl.uniform1f(u.uGlow, glow), gl.uniform1f(u.uSide, state.side ?? 1);
    gl.uniform1f(u.uShadowPx, 1 / (gfx.shadow || 16));
    bind(3, T.shadow);
    gl.uniform1i(u.uShadow, 3);
    const { n, P, C } = lamp;
    gl.uniform1i(u.uNL, n);
    gl.uniform4fv(u.uLP, P);
    gl.uniform3fv(u.uLC, C);
  }
  /** 이번 장면의 빛 16개를 셰이더가 읽는 모양으로 */
  let lamp = { n: 0, P: new Float32Array(64), C: new Float32Array(48) };
  function gather() {
    lamp.n = Math.min(16, lights.length);
    for (let i = 0; i < lamp.n; i++) { const l = lights[i], k = l.k * mix(0.45, 1, glow); lamp.P.set([l.x, l.y, l.z, l.r], i * 4), lamp.C.set([l.c[0] * k, l.c[1] * k, l.c[2] * k], i * 3); }
  }
  const KEY = V.norm([-0.46, 0.86, -0.34]);
  let night = 0, glow = 1;

  /** opt: { time, glow 빛의 세기(1 이 온전함), night, spots[[x, z, r]] 암전 때 빛이 남는 곳, open[12], altar, altarCol, gray, hurt, shift, tint } */
  const SMALL = ['minion', 'sword', 'dagger', 'staff'];
  function frame(opt) {
    if (gl.isContextLost()) return;
    clock(true);
    const time = opt.time;
    (night = opt.night || 0), (glow = opt.glow ?? 1);
    inst('env', { x: 0, z: 0, kind: 2, c: opt.flame || [0.5, 0.2, 1.3] });
    // 화면에 가깝고 센 빛 16개만
    for (const l of lights) l.w = (l.k * l.r) / (1 + Math.max(0, Math.hypot(l.x - cam.at[0], (l.z - cam.at[2]) * 1.3) - 9) * 0.5);
    lights.sort((a, b) => b.w - a.w);
    gather();
    for (const k of SMALL) foesFirst(mesh[k], IF);
    for (const m of heroes) foesFirst(m, 16);
    for (const m of Object.values(mesh)) {
      if (!m.k) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data.subarray(0, m.k * IF));
    }
    if (boneK) {
      bind(5, boneTex), gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BONE.N * 3, boneK, gl.RGBA, gl.FLOAT, boneBuf);
      for (const m of heroes) if (m.k) gl.bindBuffer(gl.ARRAY_BUFFER, m.inst), gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data.subarray(0, m.k * 16));
    }
    const all = Object.keys(mesh).filter((k) => k !== 'glass'), small = SMALL, movers = all.filter((k) => k !== 'env' && !small.includes(k)); // small 은 테두리를 두르려고 땅 다음에 그린다
    const px = 50 / (gfx.shadow || 2048), at = [Math.round(cam.at[0] / px) * px, 0, Math.round((cam.at[2] - 1.5) / px) * px], LVP = M4.mul(M4.ortho(25, 21, 1, 90), M4.lookAt(V.add(at, V.mul(KEY, 38)), at, [0, 0, -1]));
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    // 그림자
    bind(3, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.shadow);
    gl.useProgram(prog.depth);
    gl.uniform1f(prog.depth.u.uTime, time);
    gl.uniform1f(prog.depth.u.uMirror, 0);
    if (gfx.shadow || !bare.shadow) gl.viewport(0, 0, gfx.shadow || 16, gfx.shadow || 16), gl.clear(gl.DEPTH_BUFFER_BIT), (bare.shadow = !gfx.shadow);
    if (gfx.shadow) {
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.6, 3);
      gl.uniformMatrix4fv(prog.depth.u.uVP, false, LVP);
      drawMeshes(all, LVP);
      drawHeroes(prog.heroD, LVP, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    // 바닥에 비친 모습
    const pc = prog.piece;
    bind(2, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.refl);
    gl.viewport(0, 0, W >> 1, H >> 1);
    gl.clearColor(0, 0, 0, 0);
    if (gfx.refl || !bare.refl) gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pc);
    common(pc, time, LVP);
    gl.uniformMatrix4fv(pc.u.uVP, false, cam.VP);
    gl.uniform1f(pc.u.uMirror, 1);
    if (gfx.refl) drawMeshes(all, cam.VP, true);
    if (boneK) gl.useProgram(prog.hero), common(prog.hero, time, LVP), gfx.refl && drawHeroes(prog.hero, cam.VP, 1);
    bind(2, T.refl);
    if (gfx.refl || !bare.refl) gl.generateMipmap(gl.TEXTURE_2D), (bare.refl = !gfx.refl);
    // 본 장면
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.msaa);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0.004, 0.003, 0.01, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const wheel = FateWheel.state.show, bright = 1 - 0.55 * night;
    if (wheel) FateWheel.body(prog, cam, { ...lamp, VP: LVP, shadow: T.shadow }, bright);
    gl.useProgram(pc);
    gl.uniform1f(pc.u.uMirror, 0);
    drawMeshes(movers);
    // 땅의 깊이를 먼저 깔아, 가려진 바닥과 구조물은 칠하지 않는다
    gl.useProgram(prog.depth);
    gl.uniformMatrix4fv(prog.depth.u.uVP, false, cam.VP);
    gl.colorMask(false, false, false, false);
    drawMeshes(['env'], cam.VP);
    gl.colorMask(true, true, true, true);
    const fl = prog.floor;
    gl.useProgram(fl);
    common(fl, time, LVP);
    gl.uniformMatrix4fv(fl.u.uVP, false, cam.VP);
    bind(0, T.A), bind(1, T.B), bind(2, T.refl);
    gl.uniform1i(fl.u.uA, 0), gl.uniform1i(fl.u.uB, 1), gl.uniform1i(fl.u.uRefl, 2), gl.uniform1i(fl.u.uPlace, 8);
    gl.uniform2f(fl.u.uRes, W, H);
    gl.uniform1f(fl.u.uTile, TILE);
    gl.uniform1f(fl.u.uAltar, opt.altar || 0);
    gl.uniform3fv(fl.u.uAltarCol, opt.altarCol || [1, 1, 1]);
    gl.bindVertexArray(floor.vao);
    gl.drawArrays(gl.TRIANGLES, 0, floor.n);
    gl.useProgram(pc);
    gl.depthFunc(gl.LEQUAL);
    drawMeshes(['env'], cam.VP);
    gl.depthFunc(gl.LESS);
    const bk = prog.back;
    gl.useProgram(bk);
    gl.uniformMatrix4fv(bk.u.uVP, false, cam.VP);
    gl.uniform1f(bk.u.uTime, time), gl.uniform3fv(bk.u.uEye, cam.eye);
    gl.uniform1f(bk.u.uNight, night);
    gl.bindVertexArray(back.vao);
    gl.drawArrays(gl.TRIANGLES, 0, back.n);
    // 유닛. 적은 조금 부푼 붉은 모습을 먼저 깔아 테두리를 두른다
    gl.depthMask(false);
    if (boneK) gl.useProgram(prog.heroE), gl.uniform1f(prog.heroE.u.uGrow, 0.05), drawHeroes(prog.heroE, cam.VP, 0, 'foes');
    if (SMALL.some((k) => mesh[k].foes)) {
      const pe = prog.pieceE, w = 0.088 / Math.tan(cam.fov / 2);
      gl.useProgram(pe), gl.uniformMatrix4fv(pe.u.uVP, false, cam.VP), gl.uniform1f(pe.u.uTime, time), gl.uniform1f(pe.u.uMirror, 0);
      for (let i = 0; i < 8; i++) gl.uniform2f(pe.u.uOff, (Math.cos((i * TAU) / 8) * w * H) / W, Math.sin((i * TAU) / 8) * w), drawMeshes(small, null, false, 'foes');
    }
    gl.depthMask(true);
    if (boneK) drawHeroes(prog.hero, cam.VP, 0);
    gl.useProgram(pc), drawMeshes(small);
    // 유리
    if (wheel) {
      FateWheel.glows(prog, cam, bright);
      const q = prog.lid;
      gl.useProgram(q);
      common(q, time, LVP);
      gl.uniformMatrix4fv(q.u.uVP, false, cam.VP);
      bind(2, T.refl), gl.uniform1i(q.u.uRefl, 2), gl.uniform2f(q.u.uRes, W, H), gl.uniform1f(q.u.uLid, opt.lid ?? 1);
      gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), gl.depthMask(false);
      gl.bindVertexArray(lid.vao), gl.vertexAttrib1f(1, 0), gl.drawArrays(gl.TRIANGLES, 0, lid.n);
      gl.depthMask(true), gl.disable(gl.BLEND);
    }
    if (mesh.glass.k) {
      gl.useProgram(pc);
      gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), gl.depthMask(false);
      drawMeshes(['glass']);
      gl.depthMask(true), gl.disable(gl.BLEND);
    }
    // 효과
    const n = flat.n + bill.n;
    if (n) {
      gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
      if (flat.n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, flat.a, 0, flat.n * IF);
      if (bill.n) gl.bufferSubData(gl.ARRAY_BUFFER, flat.n * IF * 4, bill.a, 0, bill.n * IF);
      const f = prog.fx;
      gl.useProgram(f);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniformMatrix4fv(f.u.uVP, false, cam.VP);
      gl.uniform3fv(f.u.uEye, cam.eye), gl.uniform3fv(f.u.uCR, cam.right), gl.uniform3fv(f.u.uCU, cam.up);
      gl.uniform1f(f.u.uTime, time), gl.uniform1f(f.u.uGain, mix(0.35, 1, glow));
      bind(0, T.orb);
      gl.uniform1i(f.u.uOrb, 0);
      gl.bindVertexArray(fxVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.msaa);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.main);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // 빛 번짐
    gl.disable(gl.DEPTH_TEST);
    const dn = prog.down, up = prog.up, B = T.bloom;
    gl.useProgram(dn);
    gl.uniform1i(dn.u.uT, 0);
    for (let i = 0; gfx.bloom && i < B.length; i++) {
      const s = i ? B[i - 1] : T.main;
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.bloom[i]);
      gl.viewport(0, 0, B[i].w, B[i].h);
      bind(0, s);
      gl.uniform2f(dn.u.uPx, 0.5 / B[i].w, 0.5 / B[i].h);
      gl.uniform1f(dn.u.uFirst, i ? 0 : 1);
      full();
    }
    gl.useProgram(up);
    gl.uniform1i(up.u.uT, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = B.length - 1; gfx.bloom && i > 0; i--) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.bloom[i - 1]);
      gl.viewport(0, 0, B[i - 1].w, B[i - 1].h);
      bind(0, B[i]);
      gl.uniform2f(up.u.uPx, 0.5 / B[i].w, 0.5 / B[i].h);
      gl.uniform1f(up.u.uK, 0.86);
      full();
    }
    gl.disable(gl.BLEND);
    const fi = prog.final;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(fi);
    bind(0, T.main), bind(1, B[0]);
    gl.uniform1i(fi.u.uT, 0), gl.uniform1i(fi.u.uBloom, 1);
    gl.uniform1f(fi.u.uTime, time), gl.uniform1f(fi.u.uGray, opt.gray || 0), gl.uniform1f(fi.u.uHurt, opt.hurt || 0), gl.uniform1f(fi.u.uShift, opt.shift || 0), gl.uniform1f(fi.u.uBloomK, gfx.bloom ? 0.32 * glow : 0);
    gl.uniform3fv(fi.u.uTint, (gfx.bloom && opt.tint) || [0, 0, 0]);
    const lit = opt.spots || [], tn = Math.tan(cam.fov / 2);
    gl.uniform1f(fi.u.uDark, lit.length ? night : 0), gl.uniform1i(fi.u.uNS, lit.length);
    if (lit.length) gl.uniform3fv(fi.u.uSpot, lit.flat()), gl.uniform3fv(fi.u.uEye, cam.eye), gl.uniform3fv(fi.u.uF, cam.fwd), gl.uniform3fv(fi.u.uR, V.mul(cam.right, (tn * W) / H)), gl.uniform3fv(fi.u.uU, V.mul(cam.up, tn));
    full();
    clock(false);
    for (const m of Object.values(mesh)) m.k = 0;
    for (const m of heroes) m.k = 0;
    boneK = 0;
    flat.n = bill.n = lights.length = 0;
  }

  // 느린 기기에서는 해상도를 스스로 낮춘다
  // 창이 가려져 느려진 것과 헷갈리지 않도록, 잴 수 있으면 그래픽 장치가 실제로 쓴 시간을 본다
  let slow = 0, calmT = 0, rises = 0, timer = null, asked = null;
  function clock(begin) {
    timer ??= gl.getExtension('EXT_disjoint_timer_query_webgl2') || false;
    if (!timer) return;
    if (!begin) return void (asked && !asked.done && (gl.endQuery(timer.TIME_ELAPSED_EXT), (asked.done = true)));
    if (asked) {
      if (!gl.getQueryParameter(asked.q, gl.QUERY_RESULT_AVAILABLE)) return;
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) state.gpu = mix(state.gpu ?? 8, gl.getQueryParameter(asked.q, gl.QUERY_RESULT) / 1e6, 0.1);
      gl.deleteQuery(asked.q);
    }
    asked = { q: gl.createQuery(), done: false };
    gl.beginQuery(timer.TIME_ELAPSED_EXT, asked.q);
  }
  function pace(ms) {
    state.ms = state.ms * 0.95 + ms * 0.05;
    if (!gfx.auto) return;
    // 한가해지면 낮춘 해상도를 되돌린다. 오르내리기를 되풀이하지 않게 세 번까지만
    calmT = state.scale < 1 && rises < 3 && timer && state.gpu < 7 ? calmT + ms : 0;
    if (calmT > 5000) return (calmT = slow = 0), rises++, (state.scale = Math.min(1, state.scale / 0.85)), resize();
    const late = timer ? (state.gpu || 0) > 15 : ms > 24 && ms < 90;
    slow = late ? slow + 1 : Math.max(0, slow - 0.6);
    if (slow > (state.scale === 1 ? 45 : 70) && state.scale > 0.42) {
      state.scale *= 0.85;
      slow = 0;
      resize();
    }
  }
  return { init, resize, quality, gfx, inst, hero, quad, light, look, ground, screen, frame, pace, cam, state, get gl() { return gl; } };
})();
