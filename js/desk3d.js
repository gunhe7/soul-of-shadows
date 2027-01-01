// 상점의 3D: 구슬 주머니, 보유 구슬 받침, 유닛마다의 장착판. 몸은 C++ (tools/desk/desk.cpp -> deskwasm.js) 가 그린다.
// 구슬 뽑기, 되돌려 넣기, 끼우기 장면은 SHADOWS 원본(four-shadows/src 의 pouch.js, socket.js)을 옮겼다.
// 누르기와 끌기는 HTML 단추가 그대로 맡는다. 이 파일은 단추의 자리에 물건을 놓고, 그려진 홈의 자리에 단추를 맞춘다.
// WebGL2 나 WebAssembly 가 없으면 상점은 그림(CSS) 모습 그대로다.
const Desk = (() => {
  const HAND = 6, ROWS = 5, SLOTS = 3, RIM = 41;
  const H = { sel: 1, hover: 2, lock: 4, away: 8 };
  const GOLD = [1, 0.6, 0.2], WHITE = [1, 0.95, 0.85];
  const span = (t, a, b) => clamp((t - a) / (b - a)), ease = (t) => t * t * (3 - 2 * t), out = (t) => 1 - (1 - t) ** 3;
  const rgb = (c, a) => `rgba(${c.map((v) => Math.round(255 * clamp(v) ** (1 / 2.2))).join(',')},${clamp(a)})`;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let box = null, cv = null, gl = null, x = null, put = null, state = 0; // state: 0 없음, 1 준비 중, 2 켜짐, -1 못 씀
  let raf = 0, last = 0, busy = true, dirty = true, P = null, size = { w: 0, h: 0 };
  let sign = null, signText = '';
  const flat = Object.assign(new Image(), { src: 'assets/orbs-20.webp' });

  // ------------------------------------------------ 켜기
  const texture = (src, old) => {
    if (old) gl.deleteTexture(old);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    dirty = true;
    return t;
  };
  /** shop = 상점 창. 화면이 한가할 때 미리 준비해 두면 처음 열 때 멈칫하지 않는다 */
  async function load(shop) {
    if (state || typeof WebAssembly === 'undefined') return;
    (state = 1), (box = shop);
    try {
      cv = Object.assign(document.createElement('canvas'), { className: 'desk-canvas' });
      gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true });
      if (!gl) throw new Error('WebGL2');
      const memory = () => x.memory.buffer, g = glImports(gl, memory);
      put = g.put;
      x = (await WebAssembly.instantiate(b64bytes(DESK_WASM), { env: g.env })).instance.exports;
      x._initialize?.(), x.init();
      await g.settled();
      x.make();
      ORB_ORDER.forEach((t, i) => x.wh_color(i, ...ORB_ART[t].tint.map((v, k) => v * 0.7 + ORB_ART[t].hot[k] * 0.3)));
      const orbs = Object.assign(new Image(), { src: ORB_TEX });
      await Promise.all([orbs.decode(), Engrave.fonts().catch(() => {})]);
      x.wh_textures(put(texture(orbs)), ORB_COLS, ORB_ROWS, 0, 0, 0);
      cv.addEventListener('webglcontextlost', (e) => (e.preventDefault(), (state = -1), stop(), box.classList.remove('d3'), cv.remove()));
      box.prepend(cv), box.classList.add('d3');
      state = 2;
      if (!box.hidden) open();
    } catch (e) {
      console.warn('desk', e), (state = -1), cv?.remove();
    }
  }
  const ok = () => state === 2;

  // ------------------------------------------------ 자리: 물건을 HTML 상자에 맞춰 놓고, 홈의 자리에 단추를 옮긴다
  const q = (s) => box.querySelector(s);
  function layout() {
    const r = box.getBoundingClientRect(), w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    size = { w, h };
    const k = Math.min(Math.max(devicePixelRatio || 1, 1.3), 2, Math.sqrt(2e6 / (w * h))), W = Math.round(w * k), H2 = Math.round(h * k);
    if (cv.width !== W || cv.height !== H2) Object.assign(cv, { width: W, height: H2 });
    x.resize(w, h);
    const put2 = (i, el, px, dy = 0) => {
      const b = el.getBoundingClientRect();
      x.desk_at(i, b.left - r.left - box.clientLeft + b.width / 2, b.top - r.top - box.clientTop + b.height * (0.5 + dy), px(b));
    };
    put2(0, q('#b-draw'), (b) => Math.min(b.width / 2.72, b.height / 2.62), 0.0);
    put2(1, q('#bag'), (b) => b.width / 3.30, 0.03);
    [...q('#fit').children].forEach((n, i) => put2(2 + i, n, (b) => b.width / 3.86));
    places();
    [...q('#bag').children].forEach((b, i) => seat(b, P.hand[i], q('#bag')));
    [...q('#fit').children].forEach((n, i) => {
      n.querySelectorAll('.slot').forEach((b, j) => seat(b, P.rows[i][j], n));
      seat(n.querySelector('.bust'), P.rows[i][SLOTS], n);
    });
    dirty = true;
  }
  function seat(b, p, host) {
    const h = host.getBoundingClientRect(), r = box.getBoundingClientRect();
    b.style.cssText += `;left:${(p.x + r.left + box.clientLeft - h.left - host.clientLeft).toFixed(1)}px;top:${(p.y + r.top + box.clientTop - h.top - host.clientTop).toFixed(1)}px;width:${(p.r * 2).toFixed(1)}px;height:${(p.r * 2).toFixed(1)}px;--s:${(p.r * 2).toFixed(1)}px`;
  }
  function places() {
    const f = new Float32Array(x.memory.buffer, x.desk_places(), HAND * 3 + ROWS * (SLOTS + 1) * 3 + 12 + RIM * 2), at = (i) => ({ x: f[i], y: f[i + 1], r: f[i + 2] }), o = HAND * 3 + ROWS * (SLOTS + 1) * 3;
    P = {
      hand: Array.from({ length: HAND }, (_, i) => at(i * 3)),
      rows: Array.from({ length: ROWS }, (_, r) => Array.from({ length: SLOTS + 1 }, (_, n) => at(HAND * 3 + (r * (SLOTS + 1) + n) * 3))),
      bag: { x: f[o], y: f[o + 1], w: f[o + 2] - f[o], h: f[o + 3] - f[o + 1], mouth: [f[o + 4], f[o + 5]], rim: Array.from({ length: RIM }, (_, i) => [f[o + 12 + i * 2], f[o + 13 + i * 2]]) },
    };
  }
  /** 홈의 자리 (창의 px). 받침은 where(-1, 칸), 장착판은 where(줄, 칸) */
  function where(r, n) {
    const p = r < 0 ? P.hand[n] : P.rows[r][n], b = box.getBoundingClientRect();
    return { x: p.x + b.left + box.clientLeft, y: p.y + b.top + box.clientTop, r: p.r };
  }

  // ------------------------------------------------ 명패: 구슬 뽑기 | 값
  function engraveSign(price) {
    if (signText === price) return;
    signText = price;
    const { DIGIT, HAN } = Engrave;
    sign = texture(Engrave.engrave(1024, 256, 4, (g, w) => {
      w('보유 구슬', `800 84px ${HAN}`, 512, 64);
      for (const s of [-1, 1]) { // 글자 양옆의 가는 줄과 마름모
        g.fillRect(512 + (s > 0 ? 212 : -382), 64.5, 170, 3);
        for (const [d, r] of [[204, 9], [386, 6]]) g.beginPath(), g.moveTo(512 + s * d, 66 - r), g.lineTo(512 + s * d + r, 66), g.lineTo(512 + s * d, 66 + r), g.lineTo(512 + s * d - r, 66), g.fill();
      }
      w('구슬 뽑기', `800 78px ${HAN}`, 250, 192, 400);
      g.fillRect(474, 152, 3, 80);
      w(price, `900 92px ${DIGIT}`, 634, 190, 250);
    }), sign);
    x.wh_textures(0, 0, 0, 0, 0, put(sign));
  }

  // ------------------------------------------------ 상점의 상태를 옮긴다
  let keys = [], uid = 1, hold = null, away = new Set(), S = null;
  /** s = { bag: [[구슬, 단계]…], pick, drag, over, rows: [{ o: [[구슬, 단계]…], can, sel, on: 고른 자리, gone: 끌고 있는 자리 }…], draw: 뽑을 수 있는지, price, here } */
  function sync(s) {
    S = s;
    if (!ok()) return;
    engraveSign(String(s.price));
    // 받침: 같은 구슬은 자리를 옮겨도 이어서 굴러가게 번호를 물려준다
    const old = keys.map((k) => k), fresh = s.bag.map(([t]) => { const i = old.findIndex((k) => k && k.t === t); if (i < 0) return { t, id: uid++ }; const k = old[i]; return (old[i] = null), k; });
    if (fresh.length !== keys.length || fresh.some((k, i) => k !== keys[i])) {
      x.desk_hand_begin();
      fresh.forEach((k, i) => x.desk_hand(i, k.id, orbIndex(k.t), +(!keys.first || calm())));
      dirty = true;
    }
    keys = fresh, (keys.first = true);
    const cells = q('#bag').children;
    for (let i = 0; i < HAND; i++) x.desk_mark(i, (i === s.pick ? H.sel : 0) | (cells[i].matches(':hover') ? H.hover : 0) | (s.here ? 0 : H.lock) | (away.has(i) || s.drag === i ? H.away : 0));
    // 장착판
    const t = performance.now(), blink = 0.95 + 0.4 * Math.sin(t / 190);
    s.rows.forEach((r, i) => {
      const n = q('#fit').children[i], slots = n.querySelectorAll('.slot');
      for (let j = 0; j < SLOTS; j++) {
        const h = hold && hold.r === i && hold.n === j;
        x.row_orb(i, j, h ? hold.type : r.o[j] && r.gone !== j ? orbIndex(r.o[j][0]) : -1, +(shown && !h));
        const over = slots[j].classList.contains('over'), next = r.can && (r.o.length < SLOTS ? j === r.o.length : true);
        if (h) x.row_glow(i, j, 0, 0, 0, 0);
        else if (over || (r.on === j && r.gone !== j)) x.row_glow(i, j, 1, 0.82, 0.5, over ? 1.7 : 1.35);
        else if (next && s.pick >= 0) x.row_glow(i, j, 1, 0.5, 0.1, n.classList.contains('over') ? 1.7 : r.o.length < SLOTS ? blink : 0.45 + blink * 0.2);
        else if (r.o[j]) { const k = ORBS[r.o[j][0]].tier; k ? x.row_glow(i, j, ...(k > 1 ? [1, 0.55, 0.12, 0.42] : [0.2, 0.5, 1, 0.42])) : x.row_glow(i, j, 0, 0, 0, 0); }
        else x.row_glow(i, j, 0, 0, 0, 0);
      }
      x.desk_dim(2 + i, r.sel ? 0.42 : !s.here ? 0.6 : n.classList.contains('no') ? 0.5 : r.can && n.matches(':hover') ? 1.18 : 1);
    });
    shown = true;
    x.desk_dim(0, s.draw || job ? 1 : 0.55), x.desk_dim(1, s.here ? 1 : 0.6);
    light();
  }
  let shown = false;

  // ------------------------------------------------ 주머니의 움직임
  const N = 16; // 움직임의 마디: 0 닫힘 - 4 눌림 - 9 활짝 열림 - 16 다시 닫힘
  const DRAW_POSE = [[0, 0], [110, 1], [210, 2], [290, 3], [360, 4], [420, 5], [480, 6], [540, 7], [620, 8], [740, 9], [1240, 10], [1370, 11], [1470, 12], [1570, 13], [1670, 14], [1780, 15], [1920, 16]];
  const PUT_POSE = [[0, 0], [60, 3], [130, 5], [210, 7], [290, 9], [520, 10], [600, 11], [680, 12], [770, 13], [860, 14], [950, 15], [1060, 16]];
  const OPEN = [[0, 0], [4, -0.12], [6, 0.5], [9, 1], [10, 1], [13, 0.4], [16, 0]];
  const PRESS = [[0, 0], [2, 0.55], [4, 1], [6, -0.55], [8, 0.15], [10, 0], [12, 0.45], [14, -0.2], [16, 0]];
  const T = { rise: 380, clear: 800, face: 1040, fly: 1500, land: 1840, end: 2200 }, PUT = { land: 470, end: 1080 };
  /** 끼우기의 마디 (ms). 소리(synth.js 의 LOCK_AT), 엔진(desk.cpp 의 row_seat)과 같은 값 */
  const SEAT = { open: 90, hover: 330, drop: 430, land: 500, bite: 575, lock: 700, hub: 900, end: 1240 };
  function pose(k, t) {
    for (let i = 1; i < k.length; i++) if (t < k[i][0]) return mix(k[i - 1][1], k[i][1], span(t, k[i - 1][0], k[i][0]));
    return k[k.length - 1][1];
  }
  let f = 0, hoverRaf = 0, hi = 0, job = null;
  const body = { open: 0, press: 0, glow: 0 };
  const pose3 = (at, glow) => (Object.assign(body, { open: pose(OPEN, at), press: pose(PRESS, at), glow }), (dirty = true));
  const still = () => pose3(f, 0.3 * Math.max(0, pose(OPEN, f)));
  /** 마우스를 올리거나 구슬을 끌어 오면 입구가 열리고, 떠나면 닫힌다 */
  function lean(to, ms) {
    cancelAnimationFrame(hoverRaf);
    if (calm()) return;
    const from = f >= N ? 0 : f, t0 = performance.now();
    const go = (t) => {
      const k = clamp((t - t0) / ms);
      (f = mix(from, to, ease(k))), k === 1 && to === N && (f = 0), still();
      if (k < 1) hoverRaf = requestAnimationFrame(go);
    };
    hoverRaf = requestAnimationFrame(go);
  }
  let mood = '';
  /** 접시 둘레의 빛: 뽑을 수 있음 < 마우스를 올림 < 끌어 온 구슬을 기다림 */
  function light() {
    const b = q('#b-draw'), over = b.classList.contains('over'), hov = b.matches(':hover'), now = S.drag !== null || hov ? 'open' : '';
    hi = over ? 1.7 : S.drag !== null ? 1.1 : (S.draw ? 0.65 : 0) + (hov ? 0.45 : 0);
    if (now !== mood && !job) (mood = now), lean(now ? 9 : N, now ? 380 : 500);
  }

  // ------------------------------------------------ 그리기 주기: 움직일 때는 매 장면, 가만히 있으면 초당 30장
  function tick(t) {
    raf = requestAnimationFrame(tick);
    if (document.hidden) return void (last = t);
    if (size.w !== box.clientWidth || size.h !== box.clientHeight) layout();
    if (!busy && !dirty && !job && t - last < 32) return;
    const dt = Math.min((t - last) / 1000, 0.1);
    (last = t), (dirty = false);
    x.desk_bag(body.open, body.press, body.glow, hi);
    busy = !!x.frame(dt, cv.width, cv.height);
    places();
  }
  const stop = () => (cancelAnimationFrame(raf), (raf = 0));
  function open() {
    if (!ok() || raf) return;
    (shown = false), (keys = []), (mood = ''), (f = 0), still(), layout();
    last = performance.now(), (raf = requestAnimationFrame(tick));
  }
  function close() { finish(), stop(), cancelAnimationFrame(hoverRaf), away.clear(), (hold = null); }

  // ------------------------------------------------ 장면을 그릴 투명한 판
  function stage(draw, end, done) {
    finish();
    cancelAnimationFrame(hoverRaf);
    const k = Math.min(1.5, devicePixelRatio || 1), c = Object.assign(document.createElement('canvas'), { className: 'pouch-fx', width: Math.round(innerWidth * k), height: Math.round(innerHeight * k) });
    document.body.append(c);
    const g = c.getContext('2d'), at = { g, bits: [], last: 0 }, t0 = performance.now(), me = { raf: 0, timer: 0, stop: end2 };
    g.imageSmoothingQuality = 'high';
    const locate = () => {
      const b = P.bag, r = box.getBoundingClientRect(), ox = r.left + box.clientLeft, oy = r.top + box.clientTop;
      (at.b = { x: b.x + ox, y: b.y + oy, w: b.w, h: b.h }), (at.mouth = [b.mouth[0] + ox, b.mouth[1] + oy]), (at.rim = b.rim.map(([p, s]) => [p + ox, s + oy]));
    };
    function end2() {
      if (job !== me) return;
      job = null;
      cancelAnimationFrame(me.raf), clearTimeout(me.timer), c.remove();
      (f = 0), (mood = ''), still(), done?.();
    }
    const go = (now) => {
      const t = Math.max(0, now - t0);
      if (t >= end || box.hidden) return end2();
      g.setTransform(k, 0, 0, k, 0, 0), g.clearRect(0, 0, innerWidth, innerHeight);
      locate(), (at.R = clamp(at.b.h * 0.27, 40, 74)), draw(at, t), (at.last = t);
      if (job === me) me.raf = requestAnimationFrame(go);
    };
    job = me;
    me.timer = setTimeout(end2, end + 250); // 창이 가려져 그리지 못해도 구슬은 제자리에 놓는다
    go(t0);
  }
  const finish = () => job?.stop();
  addEventListener('resize', finish);
  /** 구슬을 주머니 속에서 그린다: 입구의 앞자락이 구슬을 가린다 */
  function inside({ g, rim }, orb) {
    g.save(), g.beginPath(), g.moveTo(-1e4, rim[0][1]);
    for (const [a, b] of rim) g.lineTo(a, b);
    g.lineTo(1e4, rim[rim.length - 1][1]), g.lineTo(1e4, -1e4), g.lineTo(-1e4, -1e4), g.clip(), orb(), g.restore();
  }
  function halo(g, px, py, r, c, a) {
    if (a <= 0.004 || r <= 0) return;
    const s = g.createRadialGradient(px, py, 0, px, py, r);
    s.addColorStop(0, rgb(c, a)), s.addColorStop(0.42, rgb(c, a * 0.35)), s.addColorStop(1, rgb(c, 0));
    (g.fillStyle = s), g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  function ring(g, px, py, r, w, c, a, squash = 1) {
    if (a <= 0.01 || r <= 0) return;
    for (const [k, b] of [[3.2, 0.22], [1, 1]]) (g.strokeStyle = rgb(c, a * b)), (g.lineWidth = w * k), g.beginPath(), g.ellipse(px, py, r, r * squash, 0, 0, 7), g.stroke();
  }
  function flatOrb(g, type, px, py, r) {
    const i = orbIndex(type), s = flat.width / ORB_COLS, h = flat.height / ORB_ROWS;
    if (flat.complete && s) g.drawImage(flat, (i % ORB_COLS) * s, Math.floor(i / ORB_COLS) * h, s, h, px - r, py - r, r * 2, r * 2);
  }
  /** 불티 n 개. rad = 이만큼 떨어진 둘레에서 튀어 나간다. dir = 쏠리는 쪽, wide = 퍼지는 각 */
  function spray(at, n, px, py, c, v, up = 0, rad = 0, dir = null, wide = 6.283) {
    for (let i = 0; i < n; i++) {
      const a = dir === null ? Math.random() * 6.283 : dir + (Math.random() - 0.5) * wide, s = v * (0.35 + Math.random());
      at.bits.push({ x: px + Math.cos(a) * rad, y: py + Math.sin(a) * rad, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up * (0.5 + Math.random()), life: 0, ttl: 380 + Math.random() * 600, r: 0.9 + Math.random() * 1.9, c: Math.random() < 0.45 ? GOLD : c });
    }
  }
  function bits(at, dt) {
    const { g } = at;
    g.lineCap = 'round';
    for (const p of at.bits) {
      p.life += dt, (p.x += (p.vx * dt) / 1000), (p.y += (p.vy * dt) / 1000), (p.vx *= 1 - Math.min(0.5, dt * 0.0022)), (p.vy = p.vy * (1 - Math.min(0.5, dt * 0.0022)) + dt * 0.11);
      const a = 1 - p.life / p.ttl;
      if (a <= 0) continue;
      halo(g, p.x, p.y, p.r * 4.5, p.c, a * 0.9);
      (g.strokeStyle = `rgba(255,250,235,${a})`), (g.lineWidth = p.r * 0.9 * (0.4 + a)), g.beginPath(), g.moveTo(p.x, p.y), g.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022), g.stroke();
    }
    at.bits = at.bits.filter((p) => p.life < p.ttl);
  }
  /** 입구에서 위로 뻗는 빛기둥. 옆과 밑동이 부드럽게 스러지는 모습을 한 장 만들어 두고 진하기만 바꾼다 */
  const shaft = { o: null, w: 0, h: 0 };
  function beam({ g, b, mouth: [px, py] }, a, h) {
    if (a <= 0.01) return;
    const w = b.w * 0.17, W = w * 6, H = h + b.h * 0.08, mix = (p, q, k) => p + (q - p) * k;
    if (!shaft.o || Math.abs(shaft.w - w) > 0.5 || Math.abs(shaft.h - h) > 0.5) {
      const X = Math.ceil(W), Y = Math.ceil(H), o = Object.assign(document.createElement('canvas'), { width: X, height: Y }), d = o.getContext('2d'), m = d.createImageData(X, Y);
      for (let y = 0; y < Y; y++) {
        const v = 1 - (y + 0.5) / Y, wide = (0.8 + 1.3 * v) / 3, lo = clamp(v / 0.35), hi = clamp((v - 0.35) / 0.65), s = (v < 0.35 ? mix(0.46, 0.28, lo) : mix(0.28, 0, hi)) * ease(clamp(v / 0.24));
        const c = [mix(mix(255, 214, lo), 140, hi), mix(mix(206, 130, lo), 80, hi), mix(mix(120, 255, lo), 255, hi)];
        for (let x = 0; x < X; x++) { const u = ((x + 0.5) / X) * 2 - 1; m.data.set([...c, 255 * s * Math.exp((-1.9 * u * u) / (wide * wide)) * (1 - u * u)], (y * X + x) * 4); }
      }
      d.putImageData(m, 0, 0), Object.assign(shaft, { o, w, h });
    }
    g.save(), (g.globalAlpha = clamp(a)), g.drawImage(shaft.o, px - W / 2, py - h, W, H), g.restore();
  }
  /** 구슬 뒤에서 도는 빛살. 부드러운 부채 무늬를 한 번 그려 두고 두 겹을 반대로 돌린다 */
  function fan(c) {
    const o = Object.assign(document.createElement('canvas'), { width: 384, height: 384 }), g = o.getContext('2d'), s = g.createConicGradient(0, 192, 192), n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.18 * Math.sin(i * 2.9)) / n, w = (0.2 + 0.16 * Math.abs(Math.sin(i * 1.7))) / n;
      s.addColorStop(clamp(a), rgb(c, 0)), s.addColorStop(clamp(a + w), rgb(c, 0.5 + 0.4 * Math.abs(Math.sin(i * 2.3)))), s.addColorStop(clamp(a + w * 2), rgb(c, 0));
    }
    (g.fillStyle = s), g.fillRect(0, 0, 384, 384);
    const m = g.createRadialGradient(192, 192, 30, 192, 192, 192);
    m.addColorStop(0, '#000'), m.addColorStop(0.45, 'rgba(0,0,0,0.42)'), m.addColorStop(1, 'rgba(0,0,0,0)');
    (g.globalCompositeOperation = 'destination-in'), (g.fillStyle = m), g.fillRect(0, 0, 384, 384);
    return o;
  }
  function rays(g, img, px, py, r, a, turn) {
    if (a <= 0.01 || r < 2) return;
    for (const k of [1, -0.62]) g.save(), (g.globalAlpha = a * (k > 0 ? 0.8 : 0.55)), g.translate(px, py), g.rotate(turn * k + (k < 0 ? 1.3 : 0)), g.drawImage(img, -r, -r, r * 2, r * 2), g.restore();
  }
  /** 살아 있는 유리 구슬을 그리는 붓. 대장간(forge.js)이 준비되지 않았으면 납작한 그림 */
  function painter(type) {
    const brush = typeof Forge !== 'undefined' ? Forge.brush(type) : null;
    return (g, px, py, r, t, yaw, tilt, lit) => {
      const live = r > 15 ? brush?.(yaw, tilt, t / 1000 + 2, lit) : null;
      if (live) g.drawImage(live, px - r, py - r, r * 2, r * 2); else flatOrb(g, type, px, py, r);
    };
  }
  const can = () => ok() && raf && P && !calm() && !document.hidden && !box.hidden;
  const glowOf = (type) => ORB_ART[type].tint.map((v, i) => clamp(v * 0.7 + ORB_ART[type].hot[i] * 0.3));

  /** 구슬 뽑기: 주머니가 꿈틀 -> 입구가 열리며 빛 -> 구슬이 돌며 솟아 앞을 보고 -> 받침의 i 번째 홈으로 날아간다 */
  function drawn(type, name, i) {
    if (!can()) return;
    finish();
    const hot = ORB_ART[type].hot, glow = glowOf(type), orb = painter(type), back = fan(glow);
    let burst = 0;
    away.clear(), away.add(i);
    stage((at, t) => {
      const { g, b, R, mouth: [mx, my] } = at, dt = t - at.last;
      const lit = ease(span(t, 260, 560)) * (1 - ease(span(t, T.fly - 60, T.land + 40))), up = ease(span(t, T.rise, T.face)), hold2 = { x: mx, y: Math.max(R * 1.5 + 34, my - R * 1.55) };
      let px = mx + Math.sin(up * 3.14) * R * 0.12; // 입구에서 머뭇거리다 쑥 솟고, 끝에서 살짝 넘쳤다 돌아온다
      const lift = span(t, T.rise, T.face + 40);
      let py = mix(my + R * 0.62, hold2.y, ease(lift) + 0.075 * Math.sin(Math.PI * span(lift, 0.62, 1))) + Math.sin(t * 0.004) * 1.5, r = mix(R * 0.4, R, ease(span(t, T.rise + 170, T.face)));
      const fly = ease(span(t, T.fly, T.land)), to = where(-1, i);
      if (fly > 0) (px = mix(hold2.x, to.x, fly) + Math.sin(fly * Math.PI) * (to.x < hold2.x ? -1 : 1) * 16), (py = mix(hold2.y, to.y, fly) - Math.sin(fly * Math.PI) * R * 0.5), (r = mix(R, to.r, fly));
      const yaw = (1 - out(span(t, T.rise, T.face + 180))) * -13.2 + fly * 6.283, tilt = 0.5 * (1 - up) + Math.sin(fly * Math.PI) * 0.4;
      const show = () => t >= T.rise && t < T.land && (halo(g, px, py, r * 2.1, glow, 0.5 * (0.55 + 0.45 * lit)), orb(g, px, py, r, t, yaw, tilt, 0.55 + 0.45 * lit));
      const dim = ease(span(t, 640, 960)) * (1 - ease(span(t, T.fly + 60, T.land))); // 구슬과 이름이 또렷하도록 뒤를 어둡게
      if (dim > 0) {
        const s = g.createRadialGradient(hold2.x, hold2.y, R * 0.6, hold2.x, hold2.y, R * 3.1);
        s.addColorStop(0, `rgba(7,3,18,${0.86 * dim})`), s.addColorStop(0.55, `rgba(7,3,18,${0.7 * dim})`), s.addColorStop(1, 'rgba(7,3,18,0)');
        (g.fillStyle = s), g.fillRect(hold2.x - R * 3.2, hold2.y - R * 3.2, R * 6.4, R * 6.4);
      }
      pose3(pose(DRAW_POSE, t), lit);
      g.globalCompositeOperation = 'lighter';
      halo(g, mx, my, b.w * 0.42, GOLD, 0.24 * lit), beam(at, lit * (0.85 + 0.15 * Math.sin(t * 0.03)), b.h * 1.1);
      rays(g, back, px, py, R * 2.8 * ease(span(t, 760, 1120)) * (1 - 0.5 * fly), ease(span(t, 760, 1060)) * (1 - ease(span(t, T.fly, T.fly + 190))), t * 0.0009);
      g.globalCompositeOperation = 'source-over';
      inside(at, () => t < T.clear && show()); // 입구 앞자락은 솟는 구슬보다 앞
      if (t >= T.clear) show();
      g.globalCompositeOperation = 'lighter';
      if (burst === 0 && t > 440) (burst = 1), spray(at, 22, mx, my, glow, 60, 120);
      if (burst === 1 && t > T.face - 40) (burst = 2), spray(at, 28, px, py, glow, 130, 0, R * 0.96);
      if (fly > 0.02 && fly < 0.86) spray(at, 1, px, py, glow, 20);
      halo(g, px, py, R * 2.5, hot, 0.36 * span(t, T.face - 60, T.face + 20) * (1 - span(t, T.face + 20, T.face + 260))); // 앞을 본 순간 한 번 번쩍
      if (t >= T.land) {
        away.delete(i);
        const k = span(t, T.land, T.end - 60);
        if (burst === 2) (burst = 3), spray(at, 16, to.x, to.y, glow, 70, 0, to.r);
        halo(g, to.x, to.y, to.r * 2.6, hot, 0.7 * (1 - k) ** 2), ring(g, to.x, to.y, to.r * (1 + 1.1 * out(k)), 2.4 * (1 - k) + 0.3, hot, 0.9 * (1 - k));
      }
      bits(at, dt), (g.globalCompositeOperation = 'source-over');
      const say = ease(span(t, T.face - 40, T.face + 130)) * (1 - span(t, T.fly - 20, T.fly + 130));
      if (say <= 0) return;
      const ty = hold2.y - R - 17 - (1 - say) * 6, s = g.createLinearGradient(0, ty - R * 0.22, 0, ty + R * 0.22);
      (g.globalAlpha = say), (g.font = `800 ${Math.round(R * 0.42)}px 'Nanum Myeongjo', serif`), (g.textAlign = 'center'), (g.textBaseline = 'middle'), (g.lineJoin = 'round'), (g.lineWidth = 5), (g.strokeStyle = 'rgba(6,2,14,0.9)');
      g.strokeText(name, hold2.x, ty), s.addColorStop(0, '#fffaf0'), s.addColorStop(0.55, '#f6dda2'), s.addColorStop(1, '#c08a3a'), (g.fillStyle = s), g.fillText(name, hold2.x, ty), (g.globalAlpha = 1);
    }, T.end, () => away.delete(i));
    return true;
  }

  /** 판 구슬이 주머니로 돌아간다. from = 떠나는 자리 (창의 px { x, y, r }) */
  function sold(type, from) {
    if (!can() || !from) return;
    finish();
    const { tint, hot } = ORB_ART[type];
    let hit = false;
    stage((at, t) => {
      const { g, b, mouth: [mx, my] } = at, k = span(t, 0, PUT.land), e = ease(k), top = Math.min(from.y, my - b.h * 0.45); // 위로 살짝 떴다가 입구로 떨어진다
      const px = mix(from.x, mx, ease(span(k, 0, 0.8))), py = (1 - e) ** 2 * from.y + 2 * (1 - e) * e * top + e * e * (my + b.h * 0.1), r = mix(from.r * 1.05, b.w * 0.066, e), lit = Math.sin(Math.PI * span(t, 120, 900));
      pose3(pose(PUT_POSE, t), lit);
      (g.globalCompositeOperation = 'lighter'), halo(g, mx, my, b.w * 0.36, GOLD, 0.4 * lit), (g.globalCompositeOperation = 'source-over');
      const orb = () => k < 1 && (halo(g, px, py, r * 1.9, tint, 0.5), flatOrb(g, type, px, py, r));
      if (k < 0.55) orb(); else inside(at, orb); // 떨어질 때는 입구의 앞자락 뒤로
      g.globalCompositeOperation = 'lighter';
      if (k >= 1 && !hit) (hit = true), spray(at, 18, mx, my, hot, 70, 110);
      bits(at, t - at.last), (g.globalCompositeOperation = 'source-over');
    }, PUT.end);
    return true;
  }

  /** 빼기: 장착판의 홈에서 떠올라 받침의 i 번째 홈에 내려앉는다 */
  function loosed(type, from, i) {
    if (!can() || !from) return;
    finish();
    const { hot } = ORB_ART[type], glow = glowOf(type), orb = painter(type), LAND = 420, END = 760;
    let hit = false;
    away.clear(), away.add(i);
    stage((at, t) => {
      const { g } = at, e = ease(span(t, 0, LAND)), to = where(-1, i), arc = Math.sin(Math.PI * e), px = mix(from.x, to.x, e), py = mix(from.y, to.y, e) - arc * to.r * 1.6, r = mix(from.r, to.r, e), k = span(t, LAND, END);
      if (t < LAND) halo(g, px, py, r * 1.9, glow, 0.5), orb(g, px, py, r, t, e * 6.283, 0.35 * arc, 0.95);
      else if (!hit) (hit = true), away.delete(i), spray(at, 14, to.x, to.y, glow, 70, 0, to.r);
      g.globalCompositeOperation = 'lighter';
      if (k > 0 && k < 1) halo(g, to.x, to.y, to.r * 2.2, hot, 0.6 * (1 - k) ** 2), ring(g, to.x, to.y, to.r * (1 + out(k)), 2 * (1 - k) + 0.3, hot, 0.8 * (1 - k));
      bits(at, t - at.last), (g.globalCompositeOperation = 'source-over');
    }, END, () => away.delete(i));
    return true;
  }

  /** 끼우기: 구슬이 날아와 홈 위에 뜨면 자물쇠가 펼쳐지고, 꽂히는 순간 여섯 발톱이 물어 비틀어 잠근다. old = 그 홈에 있던 구슬, back = 받침으로 돌아올 자리 */
  function fitted(r, n, type, from, { old = null, back = -1 } = {}) {
    if (!can() || !from) return;
    finish();
    const { hot } = ORB_ART[type], glow = glowOf(type), orb = painter(type);
    let step = 0;
    hold = { r, n, type: old === type ? orbIndex(type) : -1 };
    if (back >= 0) away.clear(), away.add(back);
    stage((at, t) => {
      const { g } = at, dt = t - at.last, to = where(r, n), R = to.r, squash = 0.87;
      x.row_seat(r, n, t, ...glow);
      const wait = ease(span(t, SEAT.open, SEAT.hover)) * (1 - span(t, SEAT.land, SEAT.land + 60)), hit = span(t, SEAT.land - 8, SEAT.land) * Math.exp(-Math.max(0, t - SEAT.land) / 105), click = span(t, SEAT.lock - 8, SEAT.lock) * Math.exp(-Math.max(0, t - SEAT.lock) / 120);
      (g.globalCompositeOperation = 'lighter'), halo(g, to.x, to.y, R * 1.35, glow, 0.5 * wait), (g.globalCompositeOperation = 'source-over');
      const fly = ease(span(t, 0, SEAT.hover)), fall = span(t, SEAT.drop, SEAT.land) ** 2, lift = fly * (1 - fall);
      if (old && back >= 0) { // 헌 구슬은 빠져서 받침으로 돌아간다
        const e = ease(span(t, 40, 460)), b = where(-1, back);
        if (e < 1) flatOrb(g, old, mix(to.x, b.x, e), mix(to.y, b.y, e) - Math.sin(e * Math.PI) * R * 1.4, mix(R, b.r, e)); else away.delete(back);
      }
      if (t < SEAT.land) {
        const arc = Math.sin(Math.PI * fly), side = from.x < to.x ? 1 : -1, px = mix(from.x, to.x, fly) + side * arc * R * 0.35, py = mix(from.y, to.y, fly) - arc * R * 0.9 - lift * R * 0.2 + Math.sin(t * 0.02) * R * 0.02 * lift, s = mix(from.r, R, fly) * (1 + 0.34 * lift);
        if (fly > 0.35) {
          const w = g.createRadialGradient(to.x, to.y, 0, to.x, to.y, R * (1.1 + 0.5 * lift)), a = span(fly, 0.35, 1);
          w.addColorStop(0, `rgba(4,1,12,${0.62 * a})`), w.addColorStop(0.7, `rgba(4,1,12,${0.4 * a})`), w.addColorStop(1, 'rgba(4,1,12,0)'), (g.fillStyle = w), g.fillRect(to.x - R * 1.7, to.y - R * 1.7, R * 3.4, R * 3.4);
        }
        (g.globalCompositeOperation = 'lighter'), halo(g, px, py, s * 1.9, glow, 0.42 + 0.3 * wait);
        if (fly > 0.05 && fly < 0.95) spray(at, 1, px, py, glow, 34, 0, s * 0.8);
        (g.globalCompositeOperation = 'source-over'), orb(g, px, py, s, t, (1 - fly) * -7.2 + fall * 0.5, 0.55 * arc + 0.16 * lift, 0.75 + 0.5 * wait);
      } else if (hold) (hold = null), x.row_orb(r, n, orbIndex(type), 0), (dirty = true);
      g.globalCompositeOperation = 'lighter';
      if (step === 0 && t >= SEAT.land) (step = 1), spray(at, 22, to.x, to.y, glow, 230, 0, R * 0.95), spray(at, 8, to.x, to.y, hot, 110, 0, R * 0.9);
      if (step === 1 && t >= SEAT.lock) { step = 2; for (let i = 0; i < 6; i++) spray(at, 3, to.x + Math.sin((i * Math.PI) / 3) * R * 0.95, to.y - Math.cos((i * Math.PI) / 3) * R * 0.95, WHITE, 140, 0, 0, (i * Math.PI) / 3 - Math.PI / 2, 1.5); }
      if (step === 2 && t >= SEAT.hub) (step = 3), flash(r);
      halo(g, to.x, to.y, R * 2.3, hot, 0.6 * hit), halo(g, to.x, to.y, R * 1.1, WHITE, 0.6 * hit * hit);
      const k1 = span(t, SEAT.land, SEAT.land + 360), k2 = span(t, SEAT.lock, SEAT.lock + 300), sh = span(t, SEAT.lock - 20, SEAT.lock + 260);
      if (k1 > 0 && k1 < 1) ring(g, to.x, to.y, R * (1 + 1.15 * out(k1)), 2.6 * (1 - k1) + 0.4, glow, 0.95 * (1 - k1), squash);
      if (k2 > 0 && k2 < 1) ring(g, to.x, to.y, R * (1.05 + 0.42 * out(k2)), 2 * (1 - k2) + 0.4, WHITE, 0.8 * (1 - k2), squash);
      halo(g, to.x, to.y, R * 1.9, GOLD, 0.45 * click);
      if (sh > 0 && sh < 1) { // 유리를 가로지르는 광택
        const c = mix(-1.7, 1.7, sh) * R, w = g.createLinearGradient(to.x + c - R * 0.5, to.y - R * 0.3, to.x + c + R * 0.5, to.y + R * 0.3);
        w.addColorStop(0, 'rgba(255,255,255,0)'), w.addColorStop(0.5, `rgba(255,250,236,${0.55 * Math.sin(Math.PI * sh)})`), w.addColorStop(1, 'rgba(255,255,255,0)');
        g.save(), g.beginPath(), g.arc(to.x, to.y, R * 0.96, 0, 7), g.clip(), (g.fillStyle = w), g.fillRect(to.x - R, to.y - R, R * 2, R * 2), g.restore();
      }
      bits(at, dt), (g.globalCompositeOperation = 'source-over');
    }, SEAT.end, () => (x.row_seat(r, n, -1, 0, 0, 0), (hold = null), away.delete(back)));
    return true;
  }
  /** 기운이 닿은 유닛의 얼굴이 한 번 빛난다 */
  function flash(r) { const n = q('#fit').children[r]; n.classList.remove('hit'), void n.offsetWidth, n.classList.add('hit'); }

  /** 합성: 받침의 두 구슬이 떠올라 하나로 부딪치고, 더 밝은 구슬이 i 번째 홈에 내려앉는다 */
  function fused(type, a, b, i) {
    if (!can() || !a || !b) return;
    finish();
    const { hot } = ORB_ART[type], glow = glowOf(type), orb = painter(type), meet = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - a.r * 2.4 }, HIT = 420, FALL = 620, END = 1000;
    let step = 0;
    away.clear(), away.add(i);
    stage((at, t) => {
      const { g } = at, k = ease(span(t, 0, HIT)) ** 1.4, to = where(-1, i);
      if (t < HIT) for (const [p, s] of [[a, 1], [b, -1]]) {
        const px = mix(p.x, meet.x, k), py = mix(p.y, meet.y, k) - Math.sin(k * Math.PI) * p.r * 0.8 * s;
        halo(g, px, py, p.r * 1.8, glow, 0.5), orb(g, px, py, p.r, t, s * t * 0.012, 0.3, 0.8 + k * 0.5);
      } else {
        const e = ease(span(t, FALL, FALL + 180)), px = mix(meet.x, to.x, e), py = mix(meet.y, to.y, e), r = to.r * (1 + 0.45 * (1 - e) * out(span(t, HIT, HIT + 120)));
        if (e < 1) halo(g, px, py, r * 2.2, glow, 0.7), orb(g, px, py, r, t, (t - HIT) * 0.01, 0.2, 1.3); else away.delete(i);
      }
      g.globalCompositeOperation = 'lighter';
      const h = span(t, HIT, HIT + 380);
      if (step === 0 && t >= HIT) (step = 1), spray(at, 34, meet.x, meet.y, glow, 220, 0, a.r * 0.8);
      if (h > 0 && h < 1) halo(g, meet.x, meet.y, a.r * 4, hot, 0.8 * (1 - h) ** 2), ring(g, meet.x, meet.y, a.r * (1 + 2.2 * out(h)), 3 * (1 - h) + 0.4, hot, 1 - h);
      bits(at, t - at.last), (g.globalCompositeOperation = 'source-over');
    }, END, () => away.delete(i));
    return true;
  }
  return { load, open, close, sync, hides: (i) => ok() && !!job && away.has(i), drawn, sold, loosed, fitted, fused, where: (r, n) => (ok() && P && raf ? where(r, n) : null), get on() { return ok(); }, get busy() { return !!job; }, bench(n = 60) { const px = new Uint8Array(4), end = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); x.frame(0, cv.width, cv.height), end(); const t = performance.now(); for (let i = 0; i < n; i++) x.frame(0.016, cv.width, cv.height); end(); return (performance.now() - t) / n; } };
})();
