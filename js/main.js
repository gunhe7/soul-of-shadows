// 시작과 진행: 홈, 조작 받기, 대전 돌리기 (컴퓨터 / 방장 / 참가자)
'use strict';
const App = (() => {
  let match = null, last = 0, sceneReady = null, hold = null;
  const myName = () => Cloud.cleanName($('#myname').value) || '영혼';

  // ------------------------------------------------ 조작
  // WASD 로 걷고, 왼쪽 단추를 한 번 누를 때마다 마우스 쪽으로 한 발 쏜다. 적이 없어도 나간다. Q 스킬, R 궁극기, G 집합, B 귀환, 1~5 영혼 옮기기, F1~F5 아군 시점. 오른쪽 단추를 누르는 동안 공격 범위가 보인다
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, r: false, rt: 0, pin: false, tap: false, world: true }, key = new Set();
  const opt = { smart: true, ...Store.get('opt', {}) }; // smart: 스킬 키를 떼면 바로 나간다. 아니면 왼쪽 클릭으로 쓴다
  const cam = { zoom: 1 }; // 화면은 영혼이 깃든 유닛을 따라간다
  let look = null, told = ''; // look = 누르고 있는 동안 들여다보는 아군 { i } 이나 지도의 한 곳 { x, z }. by = 무엇으로 누르고 있는지
  const gaze = (by, to, drag = false) => { if (playing() && (!drag || look?.by === by)) look = { by, ...to }; }, unlook = (by) => { if (look && (!by || look.by === by)) look = null; };
  const soul = (i) => playing() && push({ t: 'soul', i });
  const WAYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
  let aim = null, viaKey = false, firing = 0, steps = [{ at: 0, x: 0, z: 0 }];
  const acts = [];
  const push = (a) => match && acts.length < 12 && acts.push(a);
  const ground = () => { const g = R.ground(mouse.x, mouse.y); return { x: +g.x.toFixed(2), z: +g.z.toFixed(2) }; };
  const playing = () => match && match.v && match.v.ph === 'fight' && !match.v.ho && !Modal.shown;
  const unit = () => match?.v && match.v.u[match.p * RULE.TEAM + match.v.me.sel];
  const setOpt = (k, v) => ((opt[k] = v), Store.set('opt', opt));

  /** 스킬을 겨누거나, 겨눌 것이 없으면 바로 쓴다 */
  function cast(k, byKey = false) {
    const q = unit();
    if (!playing() || !q || !q.alive) return;
    const i = SKILL_KEYS.indexOf(k), Q = SKILLS[KINDS[q.slot].id][k];
    if (!q.sk[i] || q.cd[i] > 0.35 || Q.type === 'self') return fire(k);
    (aim = k), (viaKey = byKey && opt.smart);
  }
  function fire(k) {
    (aim = null), push({ t: 'cast', k, ...ground() });
  }
  const spell = (i) => playing() && unit()?.alive && push({ t: 'spell', i, ...ground() });
  const NO_KEYS = ['Tab', 'Space', 'AltLeft', 'F1', 'F2', 'F3', 'F4', 'F5', ...Object.keys(WAYS)];
  addEventListener('keydown', (e) => {
    Sound.unlock();
    if (e.code === 'Escape') {
      if (Cards.shown && Modal.shown) return Cards.close();
      if (Modal.shown) return Modal.close();
      if (aim) return void (aim = null);
      if (HUD.shopping) return HUD.shop(false);
      if (match) return match.menu();
      if (hall.view !== 'main') return view(hall.view === 'level' ? 'play' : 'main');
    }
    if (Modal.shown && WAYS[e.code]?.[0]) $('#modal .guide')?.turn(WAYS[e.code][0]);
    if (!match || Modal.shown || /INPUT/.test(e.target.tagName)) return;
    const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
    if (NO_KEYS.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    key.add(e.code);
    if (n && match.v?.ph === 'prep') return Prep.pick(+n[1] - 1);
    if (e.code === 'Space') return match.skip();
    if (!playing() || e.ctrlKey || e.altKey || e.metaKey) return;
    if (n) return HUD.shopping ? HUD.equip(+n[1] - 1) : soul(+n[1] - 1);
    if (/^F[1-5]$/.test(e.code)) return gaze(e.code, { i: e.code[1] - 1 });
    switch (e.code) {
      case 'KeyQ': return cast('q', true);
      case 'KeyR': return cast('r', true);
      case 'KeyG': return spell(0);
      case 'KeyB': return push({ t: 'recall' });
      case 'KeyP': return HUD.shop();
      case 'KeyM': return HUD.mapSize();
      case 'Tab': return HUD.board(true);
    }
  });
  addEventListener('keyup', (e) => {
    key.delete(e.code), unlook(e.code);
    const k = { KeyQ: 'q', KeyR: 'r' }[e.code];
    if (k && aim === k && viaKey && playing()) fire(k);
    if (e.code === 'Tab') HUD.board(false);
  });
  addEventListener('blur', () => (key.clear(), unlook(), HUD.board(false), (mouse.r = false), viaKey && (aim = null)));
  addEventListener('pointermove', (e) => ((mouse.x = e.clientX), (mouse.y = e.clientY), (mouse.world = !e.target.closest?.('#console, #shop, #board, .mate, #mapbox, button'))));
  addEventListener('pointerdown', (e) => {
    Sound.unlock();
    if (!playing() || e.target.closest('button, input, #modal, #console, #shop, #board, #mapbox')) return;
    (mouse.x = e.clientX), (mouse.y = e.clientY);
    if (e.button === 2) { // 누르는 동안 공격 범위를 본다. 잇달아 두 번 누르면 계속 보이고, 다시 두 번 누르면 꺼진다
      const twice = e.timeStamp - mouse.rt < 350;
      (aim = null), (mouse.r = true), (mouse.rt = twice ? 0 : e.timeStamp);
      if (twice) (mouse.pin = !mouse.pin), Sound.click(), HUD.toast(mouse.pin ? '공격 범위를 계속 보여 줍니다' : '공격 범위 고정을 풀었습니다', '#bfe0ff');
    }
    if (e.button === 0) { if (aim) fire(aim); else mouse.tap = true; }
  });
  addEventListener('pointerup', (e) => { if (e.button === 2) mouse.r = false; if (e.button === 0) unlook('mouse'); });
  addEventListener('contextmenu', (e) => match && e.preventDefault());
  addEventListener('wheel', (e) => { if (playing() && mouse.world) cam.zoom = clamp(cam.zoom * (e.deltaY > 0 ? 1.07 : 0.935), 0.7, 1); }, { passive: true });
  addEventListener('beforeunload', (e) => { if (match && ['fight', 'count'].includes(match.v?.ph)) e.preventDefault(); }); // Ctrl+W 를 잘못 눌러도 한 번 묻는다
  /** 걷는 쪽이 바뀌면 알린다 */
  function walk(on) {
    let x = 0, z = 0;
    if (on) for (const k in WAYS) if (key.has(k)) (x += WAYS[k][0]), (z += WAYS[k][1]);
    (x = Math.sign(x)), (z = Math.sign(z));
    if (x && z) (x *= 0.7071), (z *= 0.7071);
    const was = steps.at(-1);
    if (was.x === x && was.z === z) return;
    const at = performance.now();
    steps.push({ at, x, z }), push({ t: 'dir', mx: x, mz: z });
    while (steps.length > 2 && steps[1].at < at - 800) steps.shift();
  }
  /** 한 장면의 조작 */
  function handle(dt) {
    const on = playing(), q = unit();
    walk(on);
    if (!on) (aim = null), (mouse.r = mouse.tap = false), unlook();
    const eye = look ? { t: 'look', ...(look.i >= 0 ? { i: look.i } : { x: look.x, z: look.z }) } : { t: 'look' }, tag = JSON.stringify(eye);
    if (tag !== told && acts.length < 12) (told = tag), push(eye);
    if (aim && !q.alive) aim = null;
    // 클릭 한 번에 탄 하나를 마우스 쪽으로 쏜다. 누르고 있어도 더 나가지 않고, 적에게 저절로 맞춰지지도 않는다
    firing = Math.max(0, firing - dt); // 탄이 없을 때 빈 탄창을 붉게 보여 주는 시간
    if (on && q.alive && mouse.tap) (firing = 0.3), push({ t: 'aim', a: +View.way(mouse.x, mouse.y).toFixed(3) });
    mouse.tap = false;
    const c = aim ? 'aim' : on && mouse.world ? 'hit' : '';
    if (document.body.dataset.cur !== c) document.body.dataset.cur = c;
    return aim && on ? { k: aim, ...ground() } : null;
  }

  // ------------------------------------------------ 대전
  /** kind: 'solo' 컴퓨터, 'host' 방장, 'guest' 참가자 */
  class Match {
    constructor(kind, { level, link, names, mode }) {
      Object.assign(this, { kind, level, link, names, mode, p: kind === 'guest' ? 1 : 0, v: null, snaps: [], again: [false, false], sendT: 0, botT: 0, paused: false, over: false, ready: false, told: new Set() });
      steps = [{ at: 0, x: 0, z: 0 }], (firing = 0);
      this.newSim();
      mouse.pin = false;
      HUD.start(this.p, names, (a) => playing() && push(a));
    }
    /** 새 판. 참가자의 것은 규칙을 돌리지 않고, 내 유닛의 움직임을 앞질러 셈하는 데만 쓴다 */
    newSim() {
      View.reset(this.p, true);
      this.sim = new Sim({ names: this.names });
      (this.over = this.ready = false), (this.snaps = []), (this.br = '');
      if (this.kind === 'guest') return void (this.v = null);
      if (this.kind === 'solo') (this.bot = new Bot(1, this.level)), this.bot.join(this.sim);
      this.v = this.sim.view(0);
    }
    arrange(m) { this.kind === 'guest' ? this.link.send({ k: 'arr', m }) : this.sim.arrange(0, m); }

    // -- 계산하는 쪽 --
    run(dt, list) {
      const { sim } = this;
      sim.control(0, null, list);
      if (this.bot && (this.botT -= dt) <= 0) {
        this.botT = 0.1;
        const r = this.bot.think(sim.view(1), 0.1);
        if (r.arrange) sim.arrange(1, r.arrange);
        sim.control(1, null, r.acts);
      }
      const n = Math.max(1, Math.ceil(dt / 0.02));
      for (let i = 0; i < n; i++) sim.step(dt / n);
      const [mine, theirs] = sim.drain();
      if (this.link) {
        if (theirs.length) this.link.send({ k: 'e', e: theirs });
        if ((this.sendT -= dt) <= 0) (this.sendT = 0.033), this.link.fast({ k: 'v', v: sim.view(1) });
      }
      this.v = sim.view(0);
      this.hear(mine);
    }
    // -- 받아 보는 쪽 --
    follow(dt, list) {
      if (list.length) this.link.send({ k: 'a', a: list });
      const S = this.snaps, at = performance.now() - 80;
      while (S.length > 2 && S[1].at <= at) S.shift();
      if (!S.length) return;
      const [a, b] = [S[0], S[1] || S[0]], t = b === a ? 0 : clamp((at - a.at) / (b.at - a.at || 1), 0, 1.5);
      const olds = new Map(a.v.m.map((m) => [m[0], m])), oldShots = new Map(a.v.s.map((q) => [q[0], q])), oldWild = new Map(a.v.w.map((q) => [q[0], q])), glide = (o, m, i) => (!o || Math.hypot(m[i] - o[i], m[i + 1] - o[i + 1]) > 3 ? m : m.map((x, j) => (j === i || j === i + 1 ? mix(o[j], x, t) : x)));
      const v = { ...b.v, m: b.v.m.map((m) => glide(olds.get(m[0]), m, 3)), s: b.v.s.map((q) => glide(oldShots.get(q[0]), q, 3)), w: b.v.w.map((q) => glide(oldWild.get(q[0]), q, 2)), u: b.v.u.map((q, i) => {
        const o = a.v.u[i];
        return q.x === undefined || o.x === undefined || Math.hypot(q.x - o.x, q.z - o.z) > 3 ? q : { ...q, x: mix(o.x, q.x, t), z: mix(o.z, q.z, t), yaw: o.yaw + angDiff(o.yaw, q.yaw) * t };
      }) };
      // 조종하는 유닛은 지난 모습을 기다리지 않는다. 마지막으로 들은 자리에, 방장이 아직 모르는 내 걸음을 이어 붙인다
      const last = S.at(-1), i = RULE.TEAM + last.v.me.sel, q = last.v.u[i];
      if (last.v.ph === 'fight' && !last.v.ho && last.v.me.fly <= 0 && q.alive && q.hop === undefined) {
        const G = this.sim, now = performance.now(), from = Math.max(now - 260, last.at - Math.min(160, this.link.rtt() || 40)), sp = q.dash || q.rec ? 0 : last.v.me.v;
        if (this.br !== last.v.br) (this.br = last.v.br), G.g.set([...last.v.br].map((c) => +(c === '1' || c === '2')));
        G.solid = [...OBSTACLES, ...TOWERS.filter((_, j) => last.v.b[j][0] > 0)];
        const me = { x: q.x, z: q.z, air: 0, sil: q.sil || 0, o: q.o.map(([t, l]) => ({ t, l })) }, H = 12;
        for (let t = from; t < now; t += H) {
          const w = steps.findLast((s) => s.at <= t) || steps[0], d = Math.min(H, now - t) / 1000;
          if (sp) (me.x += w.x * sp * d), (me.z += w.z * sp * d); else if (t >= last.at) (me.x += q.mx * d), (me.z += q.mz * d);
          G.collide(me);
        }
        v.u[i] = { ...q, x: me.x, z: me.z };
      }
      this.v = v;
    }
    got(m) {
      if (!m) return;
      if (this.kind === 'host') {
        if (m.k === 'a' && Array.isArray(m.a)) this.sim.control(1, null, m.a.slice(0, 12));
        else if (m.k === 'arr' && m.m) this.sim.arrange(1, m.m);
      } else {
        if (m.k === 'v' && (this.v || !['over', 'end'].includes(m.v.ph))) { // 다시 겨룰 때, 늦게 온 지난 판의 모습은 버린다
          this.snaps.push({ at: performance.now(), v: m.v });
          if (!this.v) this.v = m.v;
        } else if (m.k === 'e') {
          if (this.v) this.hear(m.e); else (this.early = this.early || []).push(...m.e);
        }
      }
      if (m.k === 'again') (this.again[1 - this.p] = true), this.rematch();
    }

    // -- 소식 --
    hear(list) {
      for (const e of list) {
        View.hear(e), HUD.hear(e);
        if (e.k === 'count') Prep.close();
        if (e.k === 'fight') this.hints();
        const mine = this.v && this.p * RULE.TEAM + this.v.me.sel;
        if (e.k === 'soul') (aim = null), (firing = 0), unlook();
        if (e.k === 'tremble') this.once('bridge', '붉은 금이 간 땅은 곧 갈라지고, 푸르게 비치는 틈은 곧 메워집니다. 광장으로 피하세요', 6);
        if (e.k === 'spin') this.once('fate', '가운데 제단의 원판이 돕니다. 멈춘 칸의 일이 두 편 모두에게 닥칩니다', 6);
        if (e.k === 'level' && e.id === mine && e.l >= ULT_AT[0]) this.once('ult', '궁극기가 열렸습니다. R을 눌러 겨누고, 떼면 나갑니다', 6);
        if (e.k === 'aim' && e.to === mine) this.once('tower', '타워가 당신을 노립니다. 붉은 사거리 밖으로 나가면 멈춥니다', 6);
        if (e.k === 'gold' && this.v.me.gold >= this.v.me.cost * 1.4) this.once('draw', '금화가 모였습니다. B를 눌러 집으로 돌아가고, P로 상점을 열어 구슬을 뽑으세요', 7);
        if (e.k === 'draw') this.once('equip', '구슬을 끌어다 조종하지 않는 유닛에게 놓으면 장착됩니다. 뽑을수록 값이 오릅니다', 7);
        if (e.k === 'over') this.onOver(e);
        if (e.k === 'end') this.onEnd(e);
      }
    }
    onPrep() {
      this.ready = true;
      HUD.fresh(), HUD.hideBanner(), acts.splice(0), (aim = look = null), (told = ''), (cam.zoom = 1);
      Prep.open(this.v, (m) => this.arrange(m), hall.sel);
      Sound.music('fight');
    }
    onOver(e) {
      const win = e.win === this.p, late = e.why === 'time';
      Prep.close();
      this.stat = e.stat;
      setTimeout(() => match === this && !this.over && this.v?.ph === 'over' && HUD.banner(win ? '승리' : '패배', late ? (win ? '달이 질 때까지 타워를 더 온전히 지켰습니다' : '달이 질 때까지 상대가 타워를 더 온전히 지켰습니다') : win ? '상대의 본진 타워가 무너졌습니다' : '우리의 본진 타워가 무너졌습니다', { lose: !win }), late ? 700 : 1900);
    }
    onEnd(e) {
      this.over = true;
      const win = e.win === this.p, rec = Store.get('record', { w: 0, l: 0 });
      win ? rec.w++ : rec.l++;
      Store.set('record', rec);
      Store.set('log', [{ w: +win, f: this.names[1 - this.p], m: this.mode, at: Date.now() }, ...Store.get('log', [])].slice(0, 12));
      HUD.banner(win ? '영혼이 승리했습니다' : '영혼이 흩어졌습니다', `지금까지 ${rec.w}승 ${rec.l}패`, {
        lose: !win, stat: this.stat, acts: [['다시 겨루기', () => this.askAgain(), 'gold'], ['홈으로', () => home(), 'stone']],
      });
    }
    askAgain() {
      this.again[this.p] = true;
      if (this.kind !== 'solo') this.link.send({ k: 'again' }), HUD.toast('상대의 대답을 기다립니다');
      this.rematch();
    }
    rematch() {
      if (this.kind !== 'solo' && !(this.again[0] && this.again[1])) return void (this.again[1 - this.p] && HUD.toast('상대가 다시 겨루자고 합니다'));
      this.again = [false, false];
      veil(), this.newSim();
    }
    /** 처음 몇 판 동안의 도움말 */
    hints() {
      const seen = Store.get('hints', 0);
      this.teach = seen < 3;
      if (!this.teach) return;
      Store.set('hints', seen + 1);
      const say = (s, t) => setTimeout(() => match === this && this.v?.ph === 'fight' && HUD.hint(t, 6.5), s * 1000);
      say(0.3, 'P를 눌러 상점을 열고 첫 구슬을 뽑아 다른 유닛에게 끌어다 놓으세요');
      say(8, 'WASD로 움직이고, 왼쪽 단추를 누를 때마다 마우스 쪽으로 한 발씩 공격합니다. 움직이면서도 쏠 수 있습니다');
      say(16, '금화는 우리 편 다섯이 함께 씁니다. 미니언의 막타를 치면 금화가 들어오고 레벨도 빨리 오릅니다');
      say(50, '큰 싸움에서는 G를 눌러 집합하세요. 아군 넷이 모두 달려옵니다. 다시 쓰려면 6분이 걸립니다');
      say(27, '숫자 1~5를 누르면 영혼이 그 유닛으로 옮겨 갑니다. 한 번 옮기면 2분을 기다려야 합니다');
      say(38, 'F1~F5나 왼쪽 목록을 누르고 있으면 그 아군의 시점으로 봅니다. 작은 지도를 눌러도 그곳을 볼 수 있습니다');
    }
    once(key, text, s) {
      if (!this.teach || this.told.has(key)) return;
      this.told.add(key), HUD.hint(text, s);
    }
    menu() {
      if (match !== this) return;
      const b = el('div'), row = el('div', 'row');
      const back = Object.assign(el('button', 'btn gold', '계속하기'), { onclick: () => Modal.close() });
      const how = Object.assign(el('button', 'btn stone', '게임 방법'), { onclick: () => (showHow(0, () => this.menu()), (this.paused = this.kind === 'solo')) });
      const quit = Object.assign(el('button', 'btn red', '그만두기'), { onclick: () => (Modal.close(), home()) });
      row.append(back, how, quit), b.append(options(), row);
      this.paused = this.kind === 'solo';
      Modal.open(this.kind === 'solo' ? '잠시 멈춤' : '메뉴', b, { onClose: () => (this.paused = false) });
    }
    /** 시작 의식을 건너뛴다 (컴퓨터와 겨룰 때만) */
    skip() { if (this.kind === 'solo' && this.sim.phase === 'count') this.sim.clock = Math.min(this.sim.clock, 2.2); }
    close() { this.link?.close(); }
    /** 창이 가려져 있어도 방장은 계속 계산한다 */
    behind() { if (this.kind === 'host') this.run(0.05, []); }

    tick(dt) {
      const aim = this.v ? handle(dt) : null, list = this.paused ? [] : acts.splice(0);
      if (this.early && this.v) { const e = this.early; (this.early = null), this.hear(e); }
      // 화면이 느린 컴퓨터에서도 대전의 시간은 제 속도로 흐른다: 지나간 시간을 잘게 나누어 모두 계산한다
      if (this.kind === 'guest') this.follow(dt, list);
      else if (!this.paused) for (let left = dt; left > 1e-4; left -= 0.05) this.run(Math.min(left, 0.05), list.splice(0));
      const v = this.v;
      if (!v) return;
      if (!this.ready && v.ph === 'prep') this.onPrep();
      this.held = v.ho ? (this.held || 0) + 1 : 0;
      if (this.held % 3 !== 2 && this.held > 1) return; // 발동 카드가 떠 있는 동안 전장은 멈춰 있다. 세 장면에 한 번만 다시 그려 카드가 매끄럽게 움직이게 한다
      View.frame(v, this.paused || v.ho ? 0 : Math.min(dt, 0.05), { aim, zoom: cam.zoom, fire: firing, look, range: mouse.r || mouse.pin, way: mouse.r || mouse.pin ? View.way(mouse.x, mouse.y) : 0 });
      HUD.draw(v, dt, aim?.k);
      if (v.ph === 'prep') Prep.update(v);
      const c = $('#count');
      c.hidden = v.ph !== 'count' || v.c > 3;
      document.body.classList.toggle('rite', v.ph === 'count' && v.c > 0.9), document.body.classList.toggle('solo', this.kind === 'solo');
      if (v.ph === 'count') setText(c, String(Math.max(1, Math.ceil(v.c))));
    }
  }

  // ------------------------------------------------ 화면 옮기기
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let going = ''; // 시작하는 중인 대전의 종류
  async function begin(kind, opt) {
    if (going) return;
    going = kind;
    shut(), withdraw(), Sound.meet();
    try {
      await sceneReady;
      document.body.classList.add('dive'), (hall.dive = 0.001); // 유닛들이 흩어지고, 화면은 원판을 비춘 채 그대로 이어진다
      await wait(980);
      document.body.dataset.screen = 'match';
      document.body.classList.remove('dive');
      R.resize(), Forge.api?.homeEnd();
      match = new Match(kind, opt);
      if (opt.link) (opt.inbox.to = (m) => match?.got(m)), opt.inbox.splice(0).forEach((m) => match.got(m));
    } catch (e) {
      home();
      note('대전을 시작하지 못했습니다', e.message || String(e));
    }
    going = '';
  }
  /** 멀리 떨어진 자리로 화면이 옮겨 갈 때: 어둠에서 서서히 밝아진다 */
  function veil() {
    const f = $('#fade');
    (f.style.transition = 'none'), (f.style.opacity = 1), void f.offsetWidth, (f.style.transition = ''), (f.style.opacity = 0);
  }
  function home() {
    if (match) veil();
    const m = match;
    (match = null), m?.close();
    acts.splice(0), HUD.hide(), shut();
    document.body.dataset.screen = 'home', view('main');
    document.body.classList.remove('p2', 'dive', 'rite'), (document.body.dataset.cur = '');
    enterHall();
    Sound.music('home');
  }
  const note = (title, text) => Modal.open(title, el('p', '', esc(text)), { slim: true });
  /** 닫으면 앞의 창으로 돌아가는 창까지 모두 닫는다 */
  const shut = () => { for (let i = 0; i < 4 && Modal.shown; i++) Modal.close(); };
  /** 게임 방법. 구슬 도감에 갔다가 닫으면 보던 쪽으로, 대전의 메뉴에서 열었으면 닫을 때 메뉴로 돌아온다 */
  function showHow(page = 0, back = null) {
    const g = Guide.make((p) => {
      (Modal.onClose = null), Cards.codex();
      const was = Modal.onClose;
      Modal.onClose = () => (was?.(), showHow(p, back));
    });
    g.turn(page), Modal.open('게임 방법', g, { wide: true, onClose: back });
  }
  function sliders() {
    const d = el('div');
    for (const [k, name] of [['sfx', '효과음'], ['bgm', '배경 음악']]) {
      const r = el('div', 'row', `<label>${name}</label><input type="range" min="0" max="1" step="0.05" value="${Sound.vol[k]}" aria-label="${name}">`);
      $('input', r).oninput = (e) => (Store.set('vol', { ...Sound.vol, [k]: +e.target.value }), quiet(false));
      d.append(r);
    }
    return d;
  }

  /** 조작 설정까지 함께 */
  function options() {
    const d = sliders(), row = (name, f) => { const r = el('div', 'row', `<label>${name}</label>`), b = el('div', 'picks'); f(b), r.append(b), d.append(r); };
    const pick = (b, list, now, on) => list.forEach(([v, name]) => { const x = Object.assign(el('button', '', name), { onclick: () => (Sound.click(), on(v), b.childNodes.forEach((n) => n.setAttribute('aria-checked', n === x))) }); x.setAttribute('role', 'radio'), x.setAttribute('aria-checked', v === now), b.append(x); });
    row('스킬 쓰기', (b) => pick(b, [[true, '키를 떼면 바로'], [false, '키를 누르고 클릭']], opt.smart, (v) => setOpt('smart', v)));
    row('크기', (b) => pick(b, [[false, '창'], [true, '전체 화면']], !!document.fullscreenElement, full));
    return d;
  }
  /** 전체 화면에서는 Ctrl+W 와 Esc 도 게임이 받는다 */
  async function full(on) {
    try { if (!on) return void (document.fullscreenElement && (await document.exitFullscreen())); await document.documentElement.requestFullscreen(), await navigator.keyboard?.lock?.(['KeyW', 'Escape']); } catch { /* 막힌 창 */ }
  }

  // ------------------------------------------------ 온라인
  /** 연결이 알리는 것들. 대전이 시작되기 전에 온 말은 모아 둔다 */
  function wires(ready) {
    const inbox = [];
    let hi = null, link = null;
    const on = {
      onData(m) {
        if (m && m.k === 'hi') return (hi = m), check();
        inbox.to ? inbox.to(m) : inbox.push(m);
      },
      onLost: () => HUD.toast('연결이 끊겨 다시 잇는 중입니다'),
      onBack: () => HUD.toast('다시 이어졌습니다'),
      onClose(why) {
        if (!match || !match.link) return;
        const done = match.over;
        home();
        note(why === 'left' ? '상대가 나갔습니다' : '연결이 끊겼습니다', done ? '대전이 끝났습니다.' : '대전을 마치지 못했습니다.');
      },
      graceMs: () => 12000,
    };
    const check = () => hi && link && ready(hi, link, inbox);
    return { on, inbox, use(l) { (link = l), l.send({ k: 'hi', name: myName() }), check(); } };
  }
  /** mode = 'match'(빠른 대전) | 'online'(친구) */
  function startOnline(role, hi, link, inbox, mode) {
    hold = null;
    if (match) home(); // 연습하던 중에 친구의 신청을 받았다
    const foe = Cloud.cleanName(hi.name) || '상대', names = role === 'host' ? [myName(), foe] : [foe, myName()];
    begin(role, { link, inbox, names, mode });
  }
  function friend() {
    const b = el('div'), make = Object.assign(el('button', 'btn gold', '방 만들기')), code = el('div'), join = el('div', 'row', '<input class="field" maxlength="5" placeholder="받은 코드 다섯 자리" aria-label="코드" autocomplete="off">'), go = el('button', 'btn violet', '들어가기'), msg = el('p');
    join.append(go);
    b.append(el('p', '', '방을 만들어 코드를 친구에게 보내거나, 받은 코드로 들어가세요. 두 사람의 브라우저가 직접 이어집니다.'), make, code, el('br'), join, msg);
    make.onclick = async () => {
      make.disabled = go.disabled = true;
      msg.textContent = '방을 여는 중입니다';
      const w = wires((hi, link, inbox) => startOnline('host', hi, link, inbox, 'online'));
      try {
        const room = await Net.hostRoom({ onJoin: () => w.use(room), ...w.on });
        if (!Modal.shown) return room.close();
        hold = () => room.close();
        code.innerHTML = `<p>이 코드를 친구에게 보내세요</p><div class="code">${room.code}</div>`;
        msg.textContent = '친구를 기다리는 중입니다. 이 창을 닫으면 방도 닫힙니다';
      } catch (e) { (msg.textContent = Net.netErrorText(e)), (make.disabled = go.disabled = false); }
    };
    go.onclick = async () => {
      const c = Net.cleanCode($('input', join).value);
      if (c.length < 5) return void (msg.textContent = '코드는 다섯 자리입니다');
      make.disabled = go.disabled = true;
      msg.textContent = '들어가는 중입니다';
      const w = wires((hi, link, inbox) => startOnline('guest', hi, link, inbox, 'online'));
      try { w.use(await Net.joinRoom(c, w.on)); } catch (e) { (msg.textContent = Net.netErrorText(e)), (make.disabled = go.disabled = false); }
    };
    Modal.open('친구와 대전', b, { slim: true, onClose: () => hold && (hold(), (hold = null)) });
  }
  function quick() {
    const msg = el('p', '', '상대를 찾는 중입니다'), b = el('div'), stop = Object.assign(el('button', 'btn stone', '그만 찾기'), { onclick: () => Modal.close() });
    b.append(msg, el('p', '', '지금 이 단추를 누른 다른 사람과 이어집니다.'), stop);
    let role = 'host';
    const w = wires((hi, link, inbox) => startOnline(role, hi, link, inbox, 'match'));
    const q = Net.quickMatch({ onStatus: (t) => (msg.textContent = t === '매칭중' ? '상대를 기다리는 중입니다' : t), ...w.on });
    hold = Object.assign(() => q.cancel(), { queue: true });
    Modal.open('빠른 대전', b, { slim: true, onClose: () => hold && (hold(), (hold = null)) });
    q.promise.then((r) => ((role = r.role), (hold = null), w.use(r.link)), (e) => e.type !== 'cancelled' && (msg.textContent = Net.netErrorText(e)));
  }

  // ------------------------------------------------ 친구에게 대전 신청
  // 신청한 쪽이 방을 열고 코드를 친구에게 보낸다. 친구가 수락하면 그 방으로 들어온다
  const INVITE_MS = 30000, calls = new Map(); // calls = 내가 받은 신청: 친구 -> 방 코드
  let sentTo = null; // 내가 보낸 신청 { uid, link, timer }
  const busy = () => (!!match?.link && !match.over) || (!!going && going !== 'solo');
  /** 신청을 거둔다. why = 화면에 알릴 까닭 */
  function withdraw(why = '') {
    const x = sentTo;
    if (!x) return;
    (sentTo = null), clearTimeout(x.timer), x.link?.close();
    Friends.say(x.uid, { t: 'uninvite' });
    Modal.close();
    if (why) say(why, 'warn');
  }
  async function invite(uid) {
    const f = Friends.get(uid);
    if (!f?.ok || busy() || going) return;
    if (calls.has(uid)) return Social.uninvited(uid), answer(uid, true); // 그 친구도 나에게 신청해 두었다
    if (!f.state) return say(`${f.name} 님이 접속해 있지 않습니다`, 'warn');
    if (f.state === 'match') return say(`${f.name} 님은 지금 대전 중입니다`, 'warn');
    withdraw(), shut();
    const mine = (sentTo = { uid, link: null, timer: 0 }), b = el('div', 'fs-wait', `<p><b>${esc(f.name)}</b> 님의 답을 기다리는 중입니다</p><span class="sm-bar"><i style="animation-duration:${INVITE_MS}ms"></i></span>`);
    b.append(Object.assign(el('button', 'btn stone', '신청 거두기'), { onclick: () => Modal.close() }));
    Modal.open('대전 신청', b, { slim: true, onClose: () => (sentTo === mine ? withdraw() : going || mine.link?.close()) });
    const w = wires((hi, link, inbox) => startOnline('host', hi, link, inbox, 'online'));
    try {
      mine.link = await Net.hostRoom({ onJoin() { if (sentTo !== mine) return mine.link.close(); (sentTo = null), clearTimeout(mine.timer), w.use(mine.link); }, ...w.on });
    } catch (e) { return void (sentTo === mine && withdraw(Net.netErrorText(e))); }
    if (sentTo !== mine) return mine.link.close();
    if (!Friends.say(uid, { t: 'invite', code: mine.link.code })) return withdraw(`${f.name} 님과 연결이 끊어졌습니다`);
    mine.timer = setTimeout(() => sentTo === mine && withdraw(`${f.name} 님이 답하지 않았습니다`), INVITE_MS);
  }
  async function answer(uid, ok) {
    const code = calls.get(uid);
    calls.delete(uid);
    if (!code) return void (ok && say('상대가 신청을 거두었습니다', 'warn'));
    if (!ok || busy() || going) return void Friends.say(uid, { t: 'answer', why: ok ? 'busy' : 'no' });
    withdraw(), shut(); // 상대를 찾던 중이었으면 그만둔다
    Friends.say(uid, { t: 'answer', why: 'yes' });
    say('친구의 방으로 들어가는 중입니다');
    const w = wires((hi, link, inbox) => startOnline('guest', hi, link, inbox, 'online'));
    try {
      const link = await Net.joinRoom(code, w.on);
      busy() ? link.close() : w.use(link);
    } catch (e) { say(e?.type === 'peer-unavailable' ? '상대가 신청을 거두었습니다' : Net.netErrorText(e), 'warn'); }
  }
  /** 친구가 보낸 말 */
  function fromFriend(uid, m) {
    if (m.t === 'invite') {
      const code = Net.cleanCode(m.code);
      if (code.length !== 5) return;
      if (busy()) return void Friends.say(uid, { t: 'answer', why: 'busy' });
      return calls.set(uid, code), Social.invited(Friends.get(uid));
    }
    if (m.t === 'uninvite') return calls.delete(uid), Social.uninvited(uid);
    if (m.t !== 'answer' || sentTo?.uid !== uid) return;
    const { name } = Friends.get(uid);
    if (m.why === 'yes') return clearTimeout(sentTo.timer), void (sentTo.timer = setTimeout(() => withdraw('친구와 연결하지 못했습니다. 다시 신청해 주세요'), 20000)); // 곧 들어온다
    withdraw(m.why === 'busy' ? `${name} 님은 지금 대전 중입니다` : `${name} 님이 신청을 거절했습니다`);
  }
  /** 어느 화면에서든 위쪽에 잠깐 뜨는 알림 */
  function say(text, kind = '') {
    const n = $('#say');
    (n.textContent = text), (n.className = `on ${kind}`);
    clearTimeout(say.t), (say.t = setTimeout(() => n.classList.remove('on'), 3600));
  }
  /** 이름을 바꾸면 서버와 친구에게도 알린다 */
  function rename() {
    const name = myName();
    ($('#myname').value = name), Store.set('name', name), Social.render();
    Cloud.rename(name).catch(() => {}); // 못 올렸으면 다음에 켤 때 다시 올린다
  }
  function friendly() {
    Social.init({ name: myName, toast: say, invite, answer });
    if (!Cloud.on()) return void setText($('.lb-friend .ft'), '친구와 대전'); // 파일로 연 게임에서는 방 번호로만 만난다
    Cloud.init({ name: myName, adopt: (name) => (($('#myname').value = name), Store.set('name', name)) });
    Friends.init({
      name: myName, unit: () => hall.sel, state: () => (busy() ? 'match' : hold?.queue ? 'queue' : match && !match.over ? 'practice' : 'home'),
      onAsk: Social.asked, onAccepted: Social.accepted, onMessage: fromFriend,
      onChange() {
        Social.render();
        if (sentTo?.link && !Friends.get(sentTo.uid)?.state) withdraw('친구가 접속을 끊었습니다');
        for (const uid of [...calls.keys()]) if (!Friends.get(uid)?.state) calls.delete(uid), Social.uninvited(uid);
      },
    });
  }

  // ------------------------------------------------ 홈
  /** 홈 화면의 상태: 고른 그림자, 난이도, 가운데에 보이는 화면(main = 전장, play = 모드 선택, level = 난이도 선택), 대전으로 빨려 드는 정도 */
  const hall = { sel: clamp(Store.get('unit', 1) | 0, 0, 4), view: 'main', level: ['쉬움', '보통', '어려움'].find((l) => l === Store.get('level', '')) || '보통', dive: 0, orbs: [['will'], ['shade'], ['vortex'], ['hush'], ['clone']].map((l) => l.map((t) => [t, 1])) };
  function enterHall() {
    hall.dive = 0;
    View.reset(0), record();
    return Forge.load().then((f) => f && !match && f.home($('#home'))); // 띠와 단추, 글씨를 금속으로 그린다
  }
  const ICON = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  /** 소리를 끄거나 켠다. 음량은 기억해 둔다 */
  function quiet(on) {
    const v = Store.get('vol', { sfx: 0.8, bgm: 0.5 });
    Store.set('mute', (hall.mute = on)), on ? Sound.volumes(0, 0) : Sound.volumes(v.sfx, v.bgm);
    $('#mute').innerHTML = ICON('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>' + (on ? '<path d="M16 9.5l5 5M21 9.500l-5 5"/>' : '<path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>'));
  }
  const ago = (at) => { const m = Math.floor((Date.now() - at) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`; };
  /** 지금까지의 전적: 이긴 수와 진 수, 최근 다섯 판, 최근 열두 판 */
  const MODE = { ai: '컴퓨터', match: '빠른 대전', online: '친구 대전' };
  function record() {
    const r = Store.get('record', { w: 0, l: 0 }), all = r.w + r.l, log = Store.get('log', []).map((g) => ({ ...g, m: g.m || (String(g.f).startsWith('떠도는 영혼') ? 'ai' : 'match') })), five = log.slice(0, 5).reverse();
    $('#myrec').innerHTML = `<i class="rk"></i><b>${all ? `${r.w}승 ${r.l}패` : '전적'}</b><small>${all ? `승률 ${Math.round((r.w / all) * 100)}%` : '기록 없음'}</small><span class="rk-slots">${Array.from({ length: 5 }, (_, i) => (five[i] ? `<i class="${five[i].w ? 'w' : 'l'}">${five[i].w ? '승' : '패'}</i>` : '<i></i>')).join('')}</span>`;
    $('#log').innerHTML = log.length
      ? log.map((g) => `<li class="${g.w ? 'won' : 'lost'}">${Social.ICON[g.m]}<span><b>${g.w ? '승리' : '패배'}</b><small>${MODE[g.m]} / ${esc(g.m === 'ai' ? /\((.+)\)/.exec(g.f)?.[1] || '보통' : String(g.f))}</small></span><time>${ago(g.at)}</time></li>`).join('')
      : '<li class="none">아직 전적이 없습니다.<br>첫 게임을 시작해 보세요.</li>';
  }
  /** 홈의 가운데를 바꾼다 */
  function view(v) {
    if (hall.view === v) return;
    ($('#home').dataset.view = hall.view = v);
    document.querySelectorAll('.lb-view').forEach((n) => n.classList.toggle('hidden', n.dataset.view !== v));
    $('.lb-tab').classList.toggle('on', v === 'main');
  }
  /** 모드와 난이도를 고르는 큰 카드. k, row = 유닛 카드 그림의 자리 */
  function cards() {
    const card = (k, row, name, text, on, tag = '', kind = '') => {
      const b = el('button', 'mode-card fp', `<span class="mc-art"><i style="--k:${k};--row:${row}"></i></span>${tag ? `<span class="mode-tag ${kind}">${tag}</span>` : ''}<b class="ft">${name}</b><small class="ft">${text}</small>`);
      b.onclick = () => (Sound.unlock(), Sound.click(), on());
      return b;
    };
    $('#modes').append(
      card(2, 0, '빠른 대전', '지금 접속한 사람과 바로 겨룹니다.', quick, '실시간', 'live'),
      card(4, 1, '컴퓨터와 대전', '난이도를 골라 연습합니다.', () => view('level'), '연습', 'red'),
      card(1, 0, '친구와 대전', '방 코드를 보내 초대합니다.', friend, '친구', 'blue'));
    $('#levels').append(...Object.entries(LEVEL).map(([level, [k, text]]) => card(k, 1, level, text, () => (Store.set('level', (hall.level = level)), begin('solo', { level, mode: 'ai', names: [myName(), `떠도는 영혼 (${level})`] })))));
  }
  function choose(i) {
    if (i === hall.sel || hall.dive) return;
    Sound.unlock();
    Sound.select(), View.moveTo(hall.sel, i);
    Store.set('unit', (hall.sel = i));
    $('#myface').style.setProperty('--k', i);
  }
  const LEVEL = { 쉬움: [0, '손이 느리고 피해가 15% 낮습니다.'], 보통: [1, '제때 물러나고 구슬을 골라 씁니다.'], 어려움: [2, '스킬을 잘 피하고 피해가 12% 높습니다.'] };
  const DO = {
    play: () => view('play'),
    pal: () => (Cloud.on() ? Social.open() : friend()),
    orbs: () => Cards.codex(),
    how: showHow,
    settings: () => Modal.open('설정', options(), { slim: true }),
    hall: () => (Modal.close(), view('main')),
    install: () => Install.open(),
    mute: () => quiet(!hall.mute),
    rename: () => $('#myname').select(),
  };
  /** 준비 화면과 전투 화면을 불러오는 막 뒤에서 한 번 그려 둔다. 처음 나타나는 순간에 멈칫하지 않는다 */
  async function warm() {
    const load = $('#load');
    try {
      const s = new Sim({ names: ['영혼', '영혼'] }), v = s.view(0);
      (load.style.opacity = 0.99), hallTick(0.016), Prep.open(v, () => {}, 0), ($('#count').hidden = false), setText($('#count'), '3');
      await wait(120);
      Object.assign(v, { ph: 'fight', c: 1 }), HUD.start(0, ['영혼', '영혼'], () => {}), HUD.draw(v, 0.02);
      await wait(260);
    } catch (e) { console.error(e); }
    HUD.hide(), HUD.fresh(), (load.style.opacity = '');
  }
  async function boot() {
    quiet(!!Store.get('mute', false));
    if (!Store.get('name', '')) Store.set('name', `영혼${1000 + Math.floor(Math.random() * 9000)}`); // 친구 목록에서 서로 알아볼 수 있게
    $('#myname').value = Store.get('name', '영혼');
    $('#myname').onchange = rename;
    $('#myname').onkeydown = (e) => e.key === 'Enter' && e.target.blur();
    document.querySelectorAll('[data-do]').forEach((b) => (b.onclick = () => (Sound.unlock(), Sound.click(), DO[b.dataset.do]())));
    $('#modal .x').onclick = () => Modal.close();
    $('#modal').addEventListener('pointerdown', (e) => e.target.id === 'modal' && Modal.close());
    HUD.build();
    View.init($('#over'));
    $('#myface').style.setProperty('--k', hall.sel), cards(), friendly(), View.reset(0);
    $('#home').addEventListener('pointerdown', (e) => { const i = hall.view === 'main' && !e.target.closest('.lb-top, .lb-side') ? View.pickAt(e.clientX, e.clientY) : -1; if (i >= 0) choose(i); });
    sceneReady = R.init($('#scene'));
    const forge = Forge.load();
    sceneReady.catch((e) => {
      console.error(e);
      note('화면을 준비하지 못했습니다', '이 브라우저나 그래픽 장치에서는 3D 장면을 그릴 수 없습니다. ' + e.message);
    });
    await Promise.allSettled([sceneReady, Promise.race([document.fonts.ready, wait(5000)])]); // 느린 컴퓨터에서도 3D 장면이 다 준비된 다음에 시작한다
    await warm();
    addEventListener('resize', () => R.resize());
    await intro(await forge);
    // 어둠 뒤에서 홈을 다 그린 다음 어둠을 걷는다
    Sound.music('home');
    requestAnimationFrame(loop);
    await Promise.race([enterHall(), wait(1500)]);
    await wait(80);
    $('#load').classList.add('gone');
    setTimeout(() => (Desk.load($('#shop')), Install.keep(), Friends.start()), 600); // 상점의 3D 는 홈이 뜬 다음에 미리 준비해 둔다
    // 가려진 창에서도 방장의 계산을 잇는다. 타이머는 일꾼(Worker)에서 돌려야 느려지지 않는다
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' })));
      w.onmessage = () => document.hidden && match && match.behind();
    } catch { /* 일꾼을 만들 수 없는 창 */ }
  }
  // 시작 로고: 어둠 속에서 금빛 로고가 드러난 뒤 홈으로 넘어간다. 시각(초)은 음악(assets/intro.m4a)의 흐름에 맞췄다: 터지는 순간, 다시 차오르는 순간, 어두워지기 시작
  const INTRO = { hit: 1.67, swell: 4.2, end: 5 };
  async function intro(f) {
    const box = $('#load'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, song = Sound.intro();
    let skip;
    const skipped = new Promise((r) => (skip = r)), key = (e) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^F\d|Shift|Control|Alt|Meta/.test(e.key)) return;
      e.preventDefault(), e.stopPropagation(), Sound.unlock(), skip();
    };
    addEventListener('keydown', key, true), box.addEventListener('pointerdown', skip), skipped.then(song.hush);
    await Promise.race([song.ready, wait(1500), skipped]); // 음악이 먼저 와 있어야 터지는 순간이 맞는다
    try {
      if (f) await f.intro(box, { ...INTRO, end: still ? 2.4 : INTRO.end, still, skip: skipped, onStart: song.play });
      else {
        box.classList.add('play'), box.append(Object.assign(new Image(), { src: 'assets/logo-soul.webp', alt: 'Soul of Shadows' }));
        await Promise.race([wait(2400), skipped]);
        box.replaceChildren();
      }
    } catch (e) { console.warn('intro', e); }
    removeEventListener('keydown', key, true);
  }
  function loop(t) {
    requestAnimationFrame(loop);
    const ms = last ? t - last : 16;
    last = t;
    if (!match) {
      if (document.body.dataset.screen !== 'home') return;
      R.pace(ms);
      try { hallTick(Math.min(ms / 1000, 0.05)); } catch (e) { if (!loop.said) console.error((loop.said = e)); }
      return;
    }
    if (!match.v?.ho) R.pace(ms);
    try { match.tick(Math.min(ms / 1000, 0.25)); } catch (e) { if (!loop.said) console.error((loop.said = e)); }
  }
  function hallTick(dt) {
    if (hall.dive) hall.dive = Math.min(1, hall.dive + dt / 0.95);
    const k = 1 - Math.exp(-dt * 3);
    (hall.mx = mix(hall.mx || 0, (mouse.x / innerWidth) * 2 - 1, k)), (hall.my = mix(hall.my || 0, (mouse.y / innerHeight) * 2 - 1, k));
    hall.side = $('.lb-side').offsetWidth;
    View.home(dt, hall);
  }
  return { boot, begin, home, mouse, key, push, cast, spell, soul, gaze, get look() { return look; }, cam, opt, hall, hallTick, get match() { return match; } };
})();
App.boot();
