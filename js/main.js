// 시작과 진행: 홈, 조작 받기, 대전 돌리기 (컴퓨터 / 방장 / 참가자)
'use strict';
const App = (() => {
  let match = null, last = 0, sceneReady = null, hold = null;
  const myName = () => Cloud.cleanName($('#myname').value) || '영혼';

  // ------------------------------------------------ 조작
  // 왼쪽 단추를 한 번 누를 때마다 마우스 쪽으로 한 발 쏜다. 적이 없어도 나간다. 오른쪽 단추를 누르는 동안 공격 범위가 보인다. 걷기와 스킬, 영혼 옮기기의 키는 keys.js 에 있다
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, r: false, rt: 0, pin: false, tap: false, world: true }, key = new Set();
  const opt = { smart: true, sens: 1, ...Store.get('opt', {}) }; // smart: 스킬 키를 떼면 바로 나간다. 아니면 왼쪽 클릭으로 쓴다. sens: 에임 감도
  const cam = { zoom: 1 }; // 화면은 영혼이 깃든 유닛을 따라간다
  let look = null, told = ''; // look = 누르고 있는 동안 들여다보는 아군 { i } 이나 지도의 한 곳 { x, z }. by = 무엇으로 누르고 있는지
  const gaze = (by, to, drag = false) => { if (playing() && (!drag || look?.by === by)) look = { by, ...to }; }, unlook = (by) => { if (look && (!by || look.by === by)) look = null; };
  const soul = (i) => playing() && push({ t: 'soul', i });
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
  const spell = (i) => playing() && unit()?.alive && (walk(true), push({ t: 'spell', i })); // 점멸은 걷는 쪽으로 가므로, 방금 누른 이동 키부터 알린다
  const NO_KEYS = ['Tab', 'Space', 'AltLeft']; // 게임이 쓰지 않아도 브라우저에 넘기지 않는 키
  addEventListener('keydown', (e) => {
    Sound.unlock();
    if (e.code === 'Escape') {
      if (Cards.shown && Modal.shown) return Cards.close();
      if (Modal.shown) return Modal.close();
      if (aim) return void (aim = null);
      if (HUD.shopping) return HUD.shop(false);
      if (match) return match.menu();
      if (hall.view !== 'main') return DO.back();
    }
    const id = Keys.act(e.code), way = Keys.dir(e.code), [, kind, no] = /^(soul|look)(\d)$/.exec(id) || [];
    if (Modal.shown && way?.[0]) $('#modal .guide')?.turn(way[0]);
    if (!match || Modal.shown || /INPUT/.test(e.target.tagName)) return;
    if (NO_KEYS.includes(e.code) || way || (id && !e.ctrlKey && !e.metaKey)) e.preventDefault();
    if (e.repeat) return;
    key.add(e.code);
    if (kind === 'soul' && match.v?.ph === 'prep') return Prep.pick(no - 1);
    if (id === 'skip' && match.v?.ph === 'count') return match.skip();
    if (!playing() || e.ctrlKey || e.altKey || e.metaKey) return;
    if (kind === 'soul') return HUD.shopping ? HUD.equip(no - 1) : soul(no - 1);
    if (kind === 'look') return gaze(e.code, { i: no - 1 });
    switch (id) {
      case 'q': case 'r': return cast(id, true);
      case 'heal': case 'flash': case 'rally': return spell(SPELL[id]);
      case 'recall': return push({ t: 'recall' });
      case 'shop': return HUD.shop();
      case 'map': return HUD.mapSize();
      case 'board': return HUD.board(true);
    }
  });
  addEventListener('keyup', (e) => {
    key.delete(e.code), unlook(e.code);
    const id = Keys.act(e.code);
    if (aim && aim === id && viaKey && playing()) fire(id);
    if (id === 'board') HUD.board(false);
  });
  addEventListener('blur', () => (key.clear(), unlook(), HUD.board(false), (mouse.r = false), viaKey && (aim = null)));
  // 에임 감도가 100% 면 윈도우 커서를 그대로 쓴다. 아니면 싸우는 동안 커서를 붙잡고, 움직인 만큼에 감도를 곱해 게임의 커서를 옮긴다.
  // 붙잡힌 동안의 클릭은 게임의 커서 아래에 있는 것에게 전해 준다. 창이 열리면 놓아준다
  const PANEL = '#console, #shop, #board, .mate, #mapbox, button', over = (t) => !t?.closest?.(PANEL);
  const Grip = {
    on: false, hot: null, press: null,
    want: () => opt.sens !== 1 && playing() && !match.over && !HUD.shopping && document.hasFocus(),
    ask() { if (!this.on && this.want()) Promise.resolve(document.body.requestPointerLock?.()).catch(() => {}); },
    drop() { if (this.on) (this.let = true), document.exitPointerLock(); },
    /** 게임의 커서 아래에 있는 것 */
    at: () => document.elementFromPoint(mouse.x, mouse.y),
    send(t, type, e, more = {}) { t?.dispatchEvent(new (type === 'click' ? MouseEvent : PointerEvent)(type, { bubbles: !/enter|leave/.test(type), cancelable: true, composed: true, clientX: mouse.x, clientY: mouse.y, button: e?.button ?? 0, buttons: e?.buttons ?? 0, pointerId: 1, ...more })); },
    move(e) {
      (mouse.x = clamp(mouse.x + e.movementX * opt.sens, 0, innerWidth - 1)), (mouse.y = clamp(mouse.y + e.movementY * opt.sens, 0, innerHeight - 1));
      this.draw();
      const t = this.at(), path = (n) => { const l = []; for (; n; n = n.parentElement) l.push(n); return l; };
      if (t !== this.hot) { const a = path(this.hot), b = path(t); for (const n of a) if (!b.includes(n)) this.send(n, 'pointerleave', e); for (const n of b) if (!a.includes(n)) this.send(n, 'pointerenter', e); this.hot = t; }
      mouse.world = over(t);
      if (!mouse.world || this.press) this.send(t, 'pointermove', e);
    },
    draw: () => ($('#cursor').style.transform = `translate(${mouse.x}px, ${mouse.y}px)`),
  };
  document.addEventListener('pointerlockchange', () => {
    const on = !!document.pointerLockElement, asked = Grip.let;
    (Grip.on = on), (Grip.let = false), document.body.classList.toggle('grip', on);
    if (on) return Grip.draw();
    if (Grip.hot) Grip.send(Grip.hot, 'pointerleave');
    (Grip.hot = Grip.press = null), (mouse.r = false);
    if (!asked && playing() && document.hasFocus()) match.menu(); // Esc 로 커서를 풀었다
  });
  for (const type of ['pointermove', 'pointerdown', 'pointerup', 'click', 'contextmenu']) addEventListener(type, (e) => { // 붙잡힌 커서의 일은 여기서 받아 제자리로 보낸다
    if (!Grip.on || !e.isTrusted) return;
    e.stopImmediatePropagation(), e.preventDefault();
    if (type === 'pointermove') return Grip.move(e);
    if (type === 'click' || type === 'contextmenu') return;
    const t = Grip.at();
    Grip.send(t, type, e);
    if (type === 'pointerdown') Grip.press = t;
    else { if (e.button === 0 && t && t === Grip.press) Grip.send(t, 'click', e); Grip.press = null; }
  }, true);
  addEventListener('pointermove', (e) => { if (e.isTrusted) (mouse.x = e.clientX), (mouse.y = e.clientY), (mouse.world = over(e.target)); });
  addEventListener('pointerdown', (e) => {
    Sound.unlock(), Grip.ask();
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
  addEventListener('beforeunload', (e) => { if (match && (['fight', 'count'].includes(match.v?.ph) || (match.mode === 'ranked' && !match.noted))) e.preventDefault(); }); // Ctrl+W 를 잘못 눌러도 한 번 묻는다
  addEventListener('pagehide', () => (match?.link || pair?.link)?.bye?.()); // 창을 닫으면 상대가 기다리지 않게 알린다
  /** 걷는 쪽이 바뀌면 알린다 */
  function walk(on) {
    let x = 0, z = 0;
    if (on) for (const k of key) { const w = Keys.dir(k); if (w) (x += w[0]), (z += w[1]); }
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
    if (Grip.on ? !Grip.want() : Grip.want() && !Grip.was) Grip.on ? Grip.drop() : Grip.ask();
    Grip.was = Grip.want();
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
    constructor(kind, { level, link, names, mode, foe }) {
      Object.assign(this, { kind, level, link, names, mode, foe, p: kind === 'guest' ? 1 : 0, v: null, snaps: [], again: [false, false], sendT: 0, botT: 0, paused: false, over: false, ready: false, told: new Set() });
      steps = [{ at: 0, x: 0, z: 0 }], (firing = 0);
      this.newSim();
      mouse.pin = false;
      HUD.start(this.p, names, (a) => playing() && push(a));
    }
    /** 새 판. 참가자의 것은 규칙을 돌리지 않고, 내 유닛의 움직임을 앞질러 셈하는 데만 쓴다 */
    newSim() {
      View.reset(this.p, true);
      this.sim = new Sim({ names: this.names });
      (this.over = this.ready = this.noted = this.alone = false), (this.snaps = []);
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
      if (list.length) this.link?.send({ k: 'a', a: list });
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
        const G = this.sim, now = performance.now(), from = Math.max(now - 260, last.at - Math.min(160, this.link?.rtt() || 40)), sp = q.dash || q.rec ? 0 : last.v.me.v;
        G.solid = [...OBSTACLES, ...TOWERS.filter((_, j) => last.v.b[j][0] > 0)];
        const me = { x: q.x, z: q.z, sil: q.sil || 0, o: q.o.map(([t, l]) => ({ t, l })) }, H = 12;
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
      if (m.k === 'again' && this.mode !== 'ranked') (this.again[1 - this.p] = true), this.rematch();
    }

    // -- 소식 --
    hear(list) {
      for (const e of list) {
        View.hear(e), HUD.hear(e);
        if (e.k === 'count') Prep.close();
        if (e.k === 'fight') this.hints();
        const mine = this.v && this.p * RULE.TEAM + this.v.me.sel;
        if (e.k === 'soul') (aim = null), (firing = 0), unlook();
        if (e.k === 'take' && e.p === this.p) this.once('post', `집에 있는 포탈 안에 잠깐 서 있으면 ${LANE_NAMES[e.i]} 거점으로 순간이동합니다. 거점 둘레는 늘 보입니다`, 7);
        if (e.k === 'spin') this.once('fate', '가운데 제단의 원판이 돕니다. 멈춘 칸의 일이 두 편 모두에게 닥칩니다', 6);
        if (e.k === 'level' && e.id === mine && e.l >= ULT_AT[0]) this.once('ult', '궁극기가 열렸습니다. R을 눌러 겨누고, 떼면 나갑니다', 6);
        if (e.k === 'aim' && e.to === mine) this.once('tower', '타워가 당신을 노립니다. 붉은 사거리 밖으로 나가면 멈춥니다', 6);
        if (e.k === 'gold' && this.v.me.gold >= this.v.me.cost * 1.4) this.once('draw', `금화가 모였습니다. ${Keys.name('recall')} 키를 눌러 집으로 돌아가고, ${Keys.name('shop')} 키로 상점을 열어 구슬을 뽑으세요`, 7);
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
      (this.stat = e.stat), this.write(win);
      this.words = [win ? '승리' : '패배', late ? (win ? '달이 질 때까지 타워를 더 온전히 지켰습니다' : '달이 질 때까지 상대가 타워를 더 온전히 지켰습니다') : win ? '상대의 본진 타워가 무너졌습니다' : '우리의 본진 타워가 무너졌습니다'];
      HUD.curtain(win);
    }
    /** 마지막 장면의 박자 (View 가 부른다): veil 화면이 덮이고, pose 유닛들이 모인다 */
    scene(name) {
      if (this.v?.ph !== 'over' && this.v?.ph !== 'end') return;
      if (name === 'veil') HUD.veil();
      else if (!this.over) HUD.banner(...this.words, { lose: !this.won, big: true });
    }
    /** 이 판을 전적에 한 번만 적는다. left = 도중에 끝난 판 */
    write(win, left = false) {
      if (this.noted) return;
      (this.noted = true), (this.won = win);
      this.change = settle(this.mode, this.foe || { name: this.names[1 - this.p] }, win, left);
    }
    onEnd(e) {
      (this.over = true), this.write(e.win === this.p), this.finale();
    }
    /** 마지막 결과. 경쟁전은 진행도가 움직이는 것을 보여 주고, 같은 사람과 이어서 하지 않는다 */
    finale() {
      const ranked = this.mode === 'ranked', rec = Store.get('record', { w: 0, l: 0 });
      HUD.banner(this.won ? '승리' : '패배', ranked ? '' : `지금까지 ${rec.w}승 ${rec.l}패`, {
        lose: !this.won, stat: this.stat, names: this.names, extra: ranked ? Ranked.result(this.change) : null,
        acts: [ranked ? ['새 상대 찾기', () => (home(), find('ranked')), 'gold'] : this.alone ? null : ['다시 겨루기', () => this.askAgain(), 'gold'], ['홈으로', () => home()]].filter(Boolean),
      });
    }
    /** 상대와 연결이 끝났다. 승패가 난 뒤면 결과는 그대로 두고, 경쟁전 도중이면 나간 쪽이 패배다 */
    async left(why) {
      if (this.noted) {
        (this.alone = true), (this.link = null), HUD.toast('상대가 나갔습니다');
        if (this.over) return void (this.mode === 'ranked' || this.finale());
        return void setTimeout(() => match === this && !this.over && this.onEnd({ win: this.won ? this.p : 1 - this.p }), 3000);
      }
      if (this.mode !== 'ranked') return home(), note(why === 'left' ? '상대가 나갔습니다' : '연결이 끊겼습니다', '대전을 마치지 못했습니다.');
      this.paused = true;
      const win = why === 'left' || (await online()); // 끝내 다시 잇지 못했으면 인터넷이 끊긴 쪽이 패배
      if (match !== this || this.noted) return;
      this.write(win, true);
      const { change } = this;
      home(), forfeit(win, change);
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
      say(0.3, `${Keys.name('shop')} 키를 눌러 상점을 열고 첫 구슬을 뽑아 다른 유닛에게 끌어다 놓으세요`);
      say(8, `${Keys.span('move')} 키로 움직이고, 왼쪽 단추를 누를 때마다 마우스 쪽으로 한 발씩 공격합니다. 움직이면서도 쏠 수 있습니다`);
      say(16, '금화는 우리 편 다섯이 함께 씁니다. 미니언의 막타를 치면 금화가 들어오고 레벨도 빨리 오릅니다');
      say(50, `큰 싸움에서는 ${Keys.name('rally')} 키를 눌러 집합하세요. 아군 넷이 모두 달려옵니다. 다시 쓰려면 6분이 걸립니다`);
      say(27, `${Keys.span('soul')} 키를 누르면 영혼이 그 유닛으로 옮겨 갑니다. 한 번 옮기면 2분을 기다려야 합니다`);
      say(38, `${Keys.name('board')} 키를 누르고 있으면 양 팀의 정보가 보입니다. ${Keys.span('look')} 키를 누르고 있으면 그 아군의 시점으로 봅니다`);
    }
    once(key, text, s) {
      if (!this.teach || this.told.has(key)) return;
      this.told.add(key), HUD.hint(text, s);
    }
    menu() {
      if (match !== this) return;
      const b = el('div'), row = el('div', 'row');
      const back = Object.assign(el('button', 'btn gold', '계속하기'), { onclick: () => Modal.close() });
      const how = Object.assign(el('button', 'btn stone', '게임 방법'), { onclick: () => (showHow(0, () => this.menu()), (this.paused = this.stops)) });
      const quit = Object.assign(el('button', 'btn red', '그만두기'), { onclick: () => (this.mode === 'ranked' && !this.noted ? this.leave() : (Modal.close(), home())) });
      row.append(back, how, quit), b.append(options(), row);
      this.paused = this.stops;
      Modal.open(this.stops ? '잠시 멈춤' : '메뉴', b, { mid: true, onClose: () => (this.paused = false) });
    }
    /** 멈출 수 있는 판인지. AI 와 겨루는 경쟁전은 사람과 할 때처럼 멈추지 않는다 */
    get stops() { return this.kind === 'solo' && this.mode !== 'ranked'; }
    leave() {
      const b = el('div', '', '<p>경쟁전 도중에 나가면 패배로 기록되고 진행도가 내려갑니다.</p>'), row = el('div', 'row');
      row.append(Object.assign(el('button', 'btn gold', '계속하기'), { onclick: () => Modal.close() }), Object.assign(el('button', 'btn red', '나가기'), { onclick: () => (Modal.close(), home()) }));
      b.append(row), Modal.open('경쟁전을 그만둘까요?', b, { slim: true });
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
      View.frame(v, this.paused || v.ho ? 0 : Math.min(dt, this.stat ? 0.25 : 0.05), { aim, zoom: cam.zoom, fire: firing, look, range: mouse.r || mouse.pin, way: mouse.r || mouse.pin ? View.way(mouse.x, mouse.y) : 0 });
      if ((this.inkT = (this.inkT ?? 1) + dt) > 0.03 || this.inkPh !== v.ph) HUD.draw(v, Math.min(this.inkT, 0.1), aim?.k), (this.inkT = 0), (this.inkPh = v.ph); // 판의 글자와 막대는 1초에 서른 번이면 충분하다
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
    shut(), withdraw(), opt.pair || Sound.meet();
    try {
      await sceneReady;
      document.body.classList.add('dive'), (hall.dive = 0.001); // 유닛들이 흩어지고, 화면은 원판을 비춘 채 그대로 이어진다
      await wait(980);
      if (opt.pair && pair !== opt.pair) return void ((going = ''), home()); // 시작하는 사이에 상대가 나갔다
      (pair = null), Ranked.meet();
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
  /** 홈으로. stay = 연습하던 중에 상대를 만나 자리만 비우는 것 */
  function home(stay = false) {
    if (match?.mode === 'ranked' && !match.noted) match.write(false, true); // 경쟁전 도중에 나가면 패배
    if (!stay && pair) { const { link } = pair; (pair = null), Ranked.meet(), link?.close(); }
    if (match) veil();
    const m = match;
    (match = null), m?.close();
    acts.splice(0), HUD.hide(), shut();
    document.body.dataset.screen = 'home', view('main');
    document.body.classList.remove('dive', 'rite'), (document.body.dataset.cur = '');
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

  /** 고르는 단추 한 줄 */
  const picks = (list, now, on, cls = '') => { const b = el('div', `picks ${cls}`); list.forEach(([v, name]) => { const x = Object.assign(el('button', '', name), { onclick: () => (Sound.click(), b.childNodes.forEach((n) => n.setAttribute('aria-checked', n === x)), on(v)) }); x.setAttribute('role', 'radio'), x.setAttribute('aria-checked', v === now), b.append(x); }); return b; };
  /** 켜고 끄는 단추 */
  const flip = (name, now, on) => { const x = Object.assign(el('button', 'sw', '<i></i>'), { onclick: () => { const v = x.getAttribute('aria-checked') !== 'true'; Sound.click(), x.setAttribute('aria-checked', v), on(v); } }); x.setAttribute('role', 'switch'), x.setAttribute('aria-label', name), x.setAttribute('aria-checked', !!now); return x; };
  const line = (name, ...n) => { const r = el('div', 'row', `<label>${name}</label>`); r.append(...n); return r; };
  /** 막대 하나. text = 오른쪽에 적는 값 */
  function bar(name, min, max, step, now, text, on) {
    const i = Object.assign(el('input'), { type: 'range', min, max, step, value: now }), t = el('output', '', text(now));
    i.setAttribute('aria-label', name), (i.oninput = () => ((t.textContent = text(+i.value)), on(+i.value)));
    return line(name, i, t);
  }

  // 그래픽 설정. 처음에는 '자동': 모습은 '높음'과 같고, 느려질 때만 해상도를 스스로 낮춘다
  const GFX = {
    auto: { auto: true, res: 1, shadow: 2048, refl: true, bloom: true, aa: 4 },
    high: { auto: false, res: 1, shadow: 2048, refl: true, bloom: true, aa: 4 },
    mid: { auto: false, res: 0.85, shadow: 1024, refl: true, bloom: true, aa: 2 },
    low: { auto: false, res: 0.65, shadow: 1024, refl: false, bloom: true, aa: 0 },
  };
  const gfx = { ...GFX.auto, cap: -1, fps: false, ...Store.get('gfx', {}) }; // cap: 프레임 제한. -1 자동, 0 없음
  if (gfx.v !== 2) (gfx.v = 2), gfx.cap || (gfx.cap = -1); // '자동'이 생기기 전에 저장된 '없음'은 자동으로 옮긴다
  const setGfx = (q) => { Object.assign(gfx, q), Store.set('gfx', gfx), R.quality({ auto: gfx.auto, res: gfx.res, shadow: gfx.shadow, refl: gfx.refl, bloom: gfx.bloom, aa: gfx.aa }), ($('#fps').hidden = !gfx.fps); };

  let page = 'base'; // 보고 있던 설정 쪽
  const TAB_ICON = { base: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7h8.500M16 7h4.500M3.500 12h2.500M10 12h10.500M3.500 17h10M17.500 17h3M12 5v4M16 5v4M12 5h4v4h-4M6 10v4M10 10v4M6 10h4v4h-4M13.500 15v4M17.500 15v4M13.500 15h4v4h-4"/></svg>', gfx: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.500 5h15a1 1 0 0 1 1 1v9.500a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.500 20h7M12 16.500V20M7 13l3-3.500 2.500 2.500 2-2 2.500 3"/></svg>', keys: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.500 6.500h15A1.500 1.500 0 0 1 21 8v8a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 16V8a1.500 1.500 0 0 1 1.500-1.500zM6.500 10.300h.01M10.200 10.300h.01M13.800 10.300h.01M17.500 10.300h.01M8 14h8"/></svg>' };
  const PAGES = {
    base() {
      const loud = (k, name) => bar(name, 0, 1, 0.05, Sound.vol[k], (v) => `${Math.round(v * 100)}%`, (v) => (Store.set('vol', { ...Sound.vol, [k]: v }), quiet(false)));
      return [loud('sfx', '효과음'), loud('bgm', '배경 음악'), bar('에임 감도', 0.3, 3, 0.05, opt.sens, (v) => `${Math.round(v * 100)}%`, (v) => setOpt('sens', +v.toFixed(2))), line('스킬 쓰기', picks([[true, '키를 떼면 바로'], [false, '키를 누르고 클릭']], opt.smart, (v) => setOpt('smart', v))), line('크기', picks([[false, '창'], [true, '전체 화면']], !!document.fullscreenElement, full))];
    },
    gfx(redo) {
      const level = gfx.auto ? 'auto' : Object.keys(GFX).find((k) => Object.entries(GFX[k]).every(([n, v]) => gfx[n] === v)) || '';
      return [
        line(gfx.auto ? '품질<small>느려질 때만 해상도를 잠시 낮춥니다</small>' : '품질', picks([['auto', '자동'], ['high', '높음'], ['mid', '보통'], ['low', '낮음']], level, (k) => (setGfx(GFX[k]), redo()))),
        bar('해상도', 0.5, 1, 0.05, gfx.res, (v) => `${Math.round(v * 100)}%`, (v) => { clearTimeout(bar.t), (bar.t = setTimeout(() => (setGfx({ res: v }), redo()), 180)); }),
        line('그림자', picks([[2048, '높음'], [1024, '보통'], [0, '끄기']], gfx.shadow, (v) => (setGfx({ shadow: v }), redo()))),
        line('바닥에 비친 모습', flip('바닥에 비친 모습', gfx.refl, (v) => (setGfx({ refl: v }), redo()))),
        line('빛 번짐', flip('빛 번짐', gfx.bloom, (v) => (setGfx({ bloom: v }), redo()))),
        line('프레임 제한', picks([[-1, '자동'], [144, '144'], [60, '60'], [0, '없음']], gfx.cap, (v) => setGfx({ cap: v }))),
        line('프레임 보기', flip('프레임 보기', gfx.fps, (v) => setGfx({ fps: v }))),
      ];
    },
    /** 키: 단추를 누른 뒤 새 키를 누른다. 이미 쓰는 키면 두 동작의 키를 맞바꾼다 */
    keys(redo) {
      const grid = el('div', 'keyset'), HOW = '바꿀 키를 누른 다음 새 키를 누르세요. Esc는 취소입니다.', say = el('p', 'dim', HOW), reset = Object.assign(el('button', 'btn stone small', '처음 키로'), { disabled: !Keys.changed, onclick: () => (Sound.click(), Keys.reset(), redo()) });
      const cap = (id) => Object.assign(el('button', 'cap', esc(Keys.name(id))), { onclick: (e) => (Sound.click(), listen(e.currentTarget, id)) }), group = (name, ...rows) => { const g = el('section', '', `<h4>${name}</h4>`); g.append(...rows); return g; };
      const row = (name, ...ids) => { const r = el('div', 'ks', `<span>${name}</span>`); r.append(...ids.map((id) => { const c = cap(id); c.setAttribute('aria-label', Keys.title(id)); return c; })); return r; };
      const G = Object.fromEntries(Keys.GROUPS.map(([n, list]) => [n, list.map(([id, t]) => row(t, id))]));
      const souls = Keys.GROUPS.find(([n]) => n === '영혼 옮기기')[1].map(([id, t]) => row(t, id, id.replace('soul', 'look')));
      const unit = group('유닛', ...souls);
      unit.firstChild.insertAdjacentHTML('beforeend', '<em>영혼 옮기기</em><em>시점 보기</em>'), unit.classList.add('two');
      grid.append(group('움직이기', ...G['움직이기']), group('싸움', ...G['싸움']), group('화면', ...G['화면']), unit);
      let stop = null;
      function listen(b, id) {
        stop?.(), b.classList.add('on'), (b.textContent = '새 키');
        const end = () => (removeEventListener('keydown', got, true), removeEventListener('pointerdown', off, true), (stop = null), b.classList.remove('on'), (b.textContent = Keys.name(id)), (say.textContent = HOW));
        const off = (e) => e.target !== b && end(), got = (e) => {
          e.preventDefault(), e.stopImmediatePropagation();
          if (e.repeat) return;
          if (e.code === 'Escape' || !b.isConnected) return end();
          const other = Keys.set(id, e.code);
          if (other === null) return Sound.no(), void (say.textContent = '이 키는 쓸 수 없습니다. 다른 키를 누르세요.');
          end(), Sound.select(), redo(other ? `${Keys.title(other)} 키가 ${Keys.name(other)}(으)로 바뀌었습니다.` : '');
        };
        (stop = end), addEventListener('keydown', got, true), addEventListener('pointerdown', off, true);
      }
      const foot = el('div', 'row ks-foot');
      foot.append(say, reset);
      return [grid, foot];
    },
  };
  /** 설정: 기본, 그래픽, 키 */
  function options(more = null) {
    const d = el('div', 'set'), body = el('div', 'set-page'), draw = (told) => { body.replaceChildren(...PAGES[page](draw)); if (page === 'base' && more) body.append(more); if (told) $('.ks-foot p', body).textContent = told; };
    d.append(picks([['base', TAB_ICON.base + '기본'], ['gfx', TAB_ICON.gfx + '그래픽'], ['keys', TAB_ICON.keys + '키']], page, (v) => ((page = v), draw()), 'set-tabs'), body), draw();
    return d;
  }
  /** 전체 화면에서는 Ctrl+W 와 Esc 도 게임이 받는다 */
  async function full(on) {
    try { if (!on) return void (document.fullscreenElement && (await document.exitFullscreen())); await document.documentElement.requestFullscreen(), await navigator.keyboard?.lock?.([...Keys.codes(), 'Escape']); } catch { /* 막힌 창 */ }
  }

  // ------------------------------------------------ 온라인
  // 이어지면 서로 소개를 주고받고(hi), 방장은 두 사람이 소개를 볼 시간을 준 뒤 시작을 알린다(go). 경쟁전은 그사이에 서버에 경기를 연다(match, agree)
  const VS_MS = 2600, BOT_WAIT_MS = 60000;
  let seek = null; // 상대를 찾는 중이거나 찾지 못한 것 { mode, since, q, bad, text }
  let pair = null; // 상대와 이어져 시작을 준비하는 중인 연결
  /** 상대와 이어질 연결 하나. mode = 'match'(빠른 대전) | 'ranked'(경쟁전) | 'online'(친구). 대전이 시작되기 전에 온 대전의 말은 모아 둔다 */
  function wires(mode) {
    const P = { mode, role: '', link: null, hi: null, foe: null, sure: null, agreed: undefined, inbox: [], met: false, gone: false }, tell = (t) => (match ? HUD.toast(t) : say(t));
    const check = () => P.hi && P.link && !P.met && ((P.met = true), introduce(P));
    P.on = {
      onData(m) {
        if (!m) return;
        if (m.k === 'hi') return (P.hi ||= m), check();
        if (m.k === 'match') return void join(P, String(m.id));
        if (m.k === 'agree') return void (P.agreed ??= m.ok === true);
        if (m.k === 'go') return void (P.role === 'guest' && pair === P && start(P));
        P.inbox.to ? P.inbox.to(m) : P.inbox.push(m);
      },
      onLost: () => tell('연결이 끊겨 다시 잇는 중입니다'),
      onBack: () => tell('다시 이어졌습니다'),
      onClose(why) {
        P.gone = true;
        if (match && P.link && match.link === P.link) return void match.left(why);
        if (pair === P) lost(P, why);
      },
      graceMs: () => 12000,
    };
    P.use = (role, link) => {
      Object.assign(P, { role, link });
      link.send({ k: 'hi', name: myName(), u: hall.sel, ...Rank.card(), uid: mode === 'ranked' && Ladder.on() ? Ladder.uid() : null });
      setTimeout(() => P.met || (link.close(), P.none?.()), 12000);
      check();
    };
    return P;
  }
  /** 상대를 만났다: 두 사람을 나란히 보여 준 뒤 시작한다 */
  async function introduce(P) {
    while (going) await wait(100); // 마침 연습을 시작하던 참이었다
    if (P.gone) return P.none?.();
    if (pair || (P.seek && seek !== P.seek)) return P.link?.close();
    (pair = P), (hold = null), unseek(), withdraw();
    for (const uid of [...calls.keys()]) calls.delete(uid), Social.uninvited(uid); // 다른 친구의 신청은 답하지 못한 것으로 둔다
    P.foe ||= { ...Rank.readCard(P.hi), ...P.sure };
    if (match) home(true); else shut();
    Ranked.meet(MODE[P.mode], { name: myName(), k: hall.sel, ...Rank.card() }, P.foe), Sound.meet();
    if (P.role === 'guest') return;
    const [, ok] = await Promise.all([wait(VS_MS), P.mode !== 'ranked' || !Ladder.on() || (P.foe.bot ? agreeBot(P) : agree(P))]);
    if (pair === P && ok) P.link?.send({ k: 'go' }), start(P);
  }
  function start(P) {
    const { role, link, inbox, mode, foe } = P;
    if (mode === 'ranked' && !Ladder.on()) Rank.open(foe);
    begin(foe.bot ? 'solo' : role, { level: '보통', link, inbox, names: role === 'guest' ? [foe.name, myName()] : [myName(), foe.name], mode, foe, pair: P });
  }
  /** 시작하기 전에 연결이 끝났다. 서버에 이미 연 경쟁전이면 나간 쪽이 패배다 */
  async function lost(P, why) {
    (pair = null), Ranked.meet();
    let show = () => say(why === 'left' ? '상대가 나갔습니다' : '상대와 연결이 끊어졌습니다', 'warn');
    if (P.mode === 'ranked' && P.agreed) {
      const win = why === 'left' || (await online()), change = settle(P.mode, P.foe, win, true);
      show = () => forfeit(win, change);
    }
    while (going) await wait(100);
    show();
  }
  /** 내 인터넷이 살아 있는지: 게임이 올라와 있는 곳에 닿는지 본다 */
  async function online() {
    if (navigator.onLine === false) return false;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 5000);
    try { return (await fetch('index.html', { method: 'HEAD', cache: 'no-store', signal: stop.signal })).ok; } catch { return false; } finally { clearTimeout(timer); }
  }

  // -- 경쟁전: 서버에 경기를 열고 닫는다 --
  /** 방장: 서버에 경기를 열고 상대가 들어올 때까지 기다린다. 안 되면 없던 일로 하고 false */
  async function agree(P) {
    try {
      if (!P.foe.uid) return void unrecorded(P);
      const { id, foe } = await Ladder.open(P.foe.uid);
      if (pair !== P) return void (await Ladder.drop());
      Object.assign(P.foe, foe), P.link.send({ k: 'match', id });
      for (let i = 0; i < 150 && pair === P && P.agreed === undefined; i++) await wait(100);
      if (pair !== P) return false; // 연결이 끊겼다: 상대가 이미 들어왔으면 lost 가, 아니면 다음 준비 때 정리한다
      if (P.agreed) return true;
      try { await Ladder.drop(); } catch (e) {
        if (e.type !== 'denied') throw e;
        return (P.agreed = true); // 답은 못 받았지만 서버에는 들어와 있다: 그대로 시작한다
      }
      unrecorded(P);
    } catch (e) { unrecorded(P, e); }
    return false;
  }
  /** AI 와 겨루는 경쟁전을 서버에 연다 */
  async function agreeBot(P) {
    try { return await Ladder.openBot(), (P.agreed = true); } catch (e) { return unrecorded(P, e), false; }
  }
  /** 참가자: 방장이 연 경기에 들어간다 */
  async function join(P, id) {
    if (P.mode !== 'ranked' || !Ladder.on() || P.agreed !== undefined) return;
    try {
      P.sure = await Ladder.confirm(id, Rank.readCard(P.hi).uid);
      if (P.foe) Object.assign(P.foe, P.sure);
      (P.agreed = true), P.link.send({ k: 'agree', ok: true });
    } catch (e) { P.link.send({ k: 'agree', ok: false }), unrecorded(P, e); }
  }
  /** 서버에 적을 수 없는 경쟁전은 시작하지 않는다 */
  function unrecorded(P, e) {
    if (pair !== P) return;
    (pair = null), Ranked.meet();
    setTimeout(() => P.link?.close(), 500); // 보낸 말이 상대에게 닿을 시간
    fail((seek = { mode: 'ranked', since: Date.now(), q: null }), e ? Ladder.errorText(e) : '상대가 기록 서버에 연결하지 못했습니다. 다시 찾아 주세요.');
  }
  /** 끝난 한 판을 전적에 적는다. 경쟁전이면 점수도 옮기고 바뀐 내용을 돌려준다. 화면은 서버를 기다리지 않는다 */
  function settle(mode, foe, win, left = false) {
    const change = mode === 'ranked' ? Rank.record({ win, foe, left }) : null, rec = Store.get('record', { w: 0, l: 0 });
    win ? rec.w++ : rec.l++;
    Store.set('record', rec), row(mode, foe, win, change), report(mode === 'ranked', win, left), record();
    return change;
  }
  const row = (mode, foe, win, change) => Store.set('log', [{ w: +win, f: foe.name, m: mode, at: Date.now(), ...(change && !change.placing ? { d: change.delta } : {}) }, ...Store.get('log', [])].slice(0, 20));
  /** 무효가 된 경쟁전은 전적에서도 뺀다 */
  function unrow(win) {
    const log = Store.get('log', []), i = log.findIndex((g) => g.m === 'ranked'), rec = Store.get('record', { w: 0, l: 0 });
    if (i < 0) return;
    log.splice(i, 1), Store.set('log', log), win ? rec.w-- : rec.l--, Store.set('record', rec);
  }
  async function report(ranked, win, left) {
    if (ranked && Ladder.on()) {
      try { if ((await Ladder.finish(win, left)) === 'void') unrow(win), say('두 사람의 결과가 서로 달라 이번 경쟁전은 무효로 했습니다', 'warn'); } catch (e) { say(`경쟁전 결과를 아직 서버에 적지 못했습니다. ${Ladder.errorText(e)}`, 'warn'); }
      record();
    }
    Ladder.saveLog().catch(() => {}); // 못 올렸으면 다음 판이 끝날 때 함께 올린다
  }
  /** 상대나 내가 도중에 나간 경쟁전. old = 지난번에 창을 닫고 나간 판 */
  function forfeit(win, change, old = false) {
    const b = el('div', `forfeit${win ? '' : ' lose'}`, `<h1>${win ? '승리' : '패배'}</h1>`), row = el('div', 'row'), btn = (name, cls, f) => Object.assign(el('button', `btn ${cls}`, name), { onclick: () => (Modal.close(), f?.()) });
    row.append(...(old ? [btn('확인', 'gold')] : [btn('새 상대 찾기', 'gold', () => find('ranked')), btn('홈으로', 'stone')]));
    b.append(Ranked.result(change), el('p', '', old ? '지난 경쟁전을 끝내지 않고 나가 패배로 기록했습니다.' : win ? '상대가 경쟁전에서 나갔습니다.' : '인터넷 연결이 끊겨 패배로 기록했습니다.'), row);
    Modal.open('경쟁전', b, { slim: true }), Sound.over(win);
  }
  /** 게임을 켰을 때: 서버의 티어를 가져오고, 지난번에 끝내지 않은 경쟁전이 있으면 알린다 */
  async function climb() {
    let x = null;
    if (Ladder.on()) x = await Ladder.start().catch(() => null);
    else if ((x = Rank.settleAbandoned())) row('ranked', x.foe, false, x.change);
    record();
    if (x) match || going || pair ? say('지난 경쟁전을 끝내지 않고 나가 패배로 기록했습니다', 'warn') : forfeit(false, x.change, true);
    Ladder.saveLog().catch(() => {});
  }

  // -- 상대 찾기: 찾는 동안은 위쪽에 작은 표시만 띄워 다른 화면을 보거나 연습할 수 있다 --
  function pill(text = seek?.text) {
    const n = $('#pill');
    n.hidden = !seek;
    if (!seek) return;
    (seek.text = text), n.classList.toggle('bad', !!seek.bad);
    setText($('b', n), MODE[seek.mode]), setText($('span', n), seek.bad ? '매칭 실패' : text), ($('[data-seek=again]', n).hidden = !seek.bad), setText($('[data-seek=stop]', n), seek.bad ? '닫기' : '취소'), tock();
  }
  function tock() { if (!seek || seek.bad) return; const s = Math.floor((Date.now() - seek.since) / 1000); setText($('#pill time'), `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }
  function unseek() { const x = seek; (seek = null), x?.q?.cancel(), pill(); }
  function fail(x, text) { if (seek !== x) return; (x.bad = true), x.q?.cancel(), (x.q = null), pill(), say(text, 'warn'); }
  function find(mode) {
    if (busy()) return;
    if (seek?.mode === mode && !seek.bad) return say(`이미 ${MODE[mode]} 상대를 찾고 있습니다`);
    unseek(), withdraw();
    (seek = { mode, since: Date.now(), q: null, bad: false }), pill('매칭중');
    search(seek);
  }
  async function search(x) {
    const server = x.mode === 'ranked' && Ladder.on();
    if (server) { // 경쟁전은 서버에 적는다: 먼저 내 기록을 맞추고, 안 되면 시작하지 않는다
      pill(Ladder.settling() ? '지난 경기 결과를 확인하는 중' : '기록 서버에 연결하는 중');
      try { await Ladder.prepare(); } catch (e) { return fail(x, Ladder.errorText(e)); }
      if (seek !== x) return;
      record(), pill('매칭중');
    }
    const P = Object.assign(wires(x.mode), { seek: x, none: () => fail(x, '상대와 연결이 끊어졌습니다. 다시 찾아 주세요.') });
    x.q = Net.quickMatch({ queue: server ? 'ranked-s1' : x.mode === 'ranked' ? 'ranked' : 'quickmatch', onStatus: (t) => seek === x && pill(t), ...P.on });
    if (x.mode === 'ranked' && Rank.botPlays()) callBot(x);
    let r;
    try { r = await x.q.promise; } catch (e) { return void (e.type === 'cancelled' || fail(x, Net.netErrorText(e))); }
    if (seek !== x) return r.link.close();
    (x.q = null), P.use(r.role, r.link);
  }
  /** 1분 동안 사람을 못 만나면 AI 와 시작한다. 마침 누군가와 이어지는 중이면 조금 더 기다린다 */
  async function callBot(x) {
    for (;;) {
      await wait(500);
      if (seek !== x || !x.q) return;
      const over = Date.now() - x.since - BOT_WAIT_MS;
      if (over >= 0 && (!x.q.busy() || over > 12000)) break;
    }
    x.q.cancel(), (x.q = null);
    introduce(Object.assign(wires('ranked'), { role: 'host', seek: x, foe: Rank.botCard() }));
  }
  function friend() {
    const b = el('div'), make = Object.assign(el('button', 'btn gold', '방 만들기')), code = el('div'), join = el('div', 'row', '<input class="field" maxlength="5" placeholder="받은 코드 다섯 자리" aria-label="코드" autocomplete="off">'), go = el('button', 'btn violet', '들어가기'), msg = el('p');
    join.append(go);
    b.append(el('p', '', '방을 만들어 코드를 친구에게 보내거나, 받은 코드로 들어가세요. 두 사람의 브라우저가 직접 이어집니다.'), make, code, el('br'), join, msg);
    make.onclick = async () => {
      make.disabled = go.disabled = true;
      msg.textContent = '방을 여는 중입니다';
      const w = wires('online');
      try {
        const room = await Net.hostRoom({ onJoin: () => w.use('host', room), ...w.on });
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
      const w = wires('online');
      try { w.use('guest', await Net.joinRoom(c, w.on)); } catch (e) { (msg.textContent = Net.netErrorText(e)), (make.disabled = go.disabled = false); }
    };
    Modal.open('친구와 대전', b, { slim: true, onClose: () => hold && (hold(), (hold = null)) });
  }

  // ------------------------------------------------ 친구에게 대전 신청
  // 신청한 쪽이 방을 열고 코드를 친구에게 보낸다. 친구가 수락하면 그 방으로 들어온다
  const INVITE_MS = 30000, calls = new Map(); // calls = 내가 받은 신청: 친구 -> 방 코드
  let sentTo = null; // 내가 보낸 신청 { uid, link, timer }
  const busy = () => !!pair || (!!match && !match.over && (!!match.link || match.mode === 'ranked')) || (!!going && going !== 'solo');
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
    unseek(), withdraw(), shut();
    const mine = (sentTo = { uid, link: null, timer: 0 }), b = el('div', 'fs-wait', `<p><b>${esc(f.name)}</b> 님의 답을 기다리는 중입니다</p><span class="sm-bar"><i style="animation-duration:${INVITE_MS}ms"></i></span>`);
    b.append(Object.assign(el('button', 'btn stone', '신청 거두기'), { onclick: () => Modal.close() }));
    Modal.open('대전 신청', b, { slim: true, onClose: () => (sentTo === mine ? withdraw() : pair?.link === mine.link || mine.link?.close()) });
    const w = wires('online');
    try {
      mine.link = await Net.hostRoom({ onJoin() { if (sentTo !== mine) return mine.link.close(); (sentTo = null), clearTimeout(mine.timer), w.use('host', mine.link); }, ...w.on });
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
    unseek(), withdraw(), shut(); // 상대를 찾던 중이었으면 그만둔다
    Friends.say(uid, { t: 'answer', why: 'yes' });
    say('친구의 방으로 들어가는 중입니다');
    const w = wires('online');
    try {
      const link = await Net.joinRoom(code, w.on);
      busy() ? link.close() : w.use('guest', link);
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
    ($('#myname').value = name), Store.set('name', name), Social.render(); // 경쟁전 문서의 이름은 다음에 상대를 찾을 때 맞춘다
    Cloud.rename(name).catch(() => {}); // 못 올렸으면 다음에 켤 때 다시 올린다
  }
  function friendly() {
    Social.init({ name: myName, toast: say, invite, answer });
    Ladder.init({ name: myName, gone: (x) => row('ranked', x.foe, false, x.change) });
    if (!Cloud.on()) return void setText($('.lb-friend .ft'), '친구와 대전'); // 파일로 연 게임에서는 방 번호로만 만난다
    Cloud.init({ name: myName, adopt: (name) => (($('#myname').value = name), Store.set('name', name)) });
    Friends.init({
      name: myName, unit: () => hall.sel, points: () => Rank.profile().points, state: () => (busy() ? 'match' : seek && !seek.bad ? 'queue' : match && !match.over ? 'practice' : 'home'),
      onAsk: Social.asked, onAccepted: Social.accepted, onMessage: fromFriend,
      onChange() {
        Social.render();
        if (sentTo?.link && !Friends.get(sentTo.uid)?.state) withdraw('친구가 접속을 끊었습니다');
        for (const uid of [...calls.keys()]) if (!Friends.get(uid)?.state) calls.delete(uid), Social.uninvited(uid);
      },
    });
  }

  // ------------------------------------------------ 홈
  /** 홈 화면의 상태: 고른 그림자, 난이도, 가운데에 보이는 화면(main = 전장, play = 모드 선택, level = 난이도 선택, rank = 경쟁전), 대전으로 빨려 드는 정도 */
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
  /** 오른쪽 기둥의 티어와 최근 열두 판 */
  const MODE = { ai: '컴퓨터', match: '빠른 대전', ranked: '경쟁전', online: '친구 대전' };
  function record() {
    const log = Store.get('log', []).map((g) => ({ ...g, m: g.m || (String(g.f).startsWith('떠도는 영혼') ? 'ai' : 'match') })).slice(0, 12);
    Ranked.render();
    $('#log').innerHTML = log.length
      ? log.map((g) => `<li class="${g.w ? 'won' : 'lost'}">${Social.ICON[g.m]}<span><b>${g.w ? '승리' : '패배'}</b><small>${MODE[g.m]} / ${esc(g.m === 'ai' ? /\((.+)\)/.exec(g.f)?.[1] || '보통' : String(g.f))}</small></span>${Number.isFinite(g.d) ? `<em>${Ranked.pct(g.d)}</em>` : ''}<time>${ago(g.at)}</time></li>`).join('')
      : '<li class="none">아직 전적이 없습니다.<br>첫 게임을 시작해 보세요.</li>';
  }
  /** 홈의 가운데를 바꾼다 */
  function view(v) {
    if (hall.view === v) return;
    ($('#home').dataset.view = hall.view = v);
    document.querySelectorAll('.lb-view').forEach((n) => n.classList.toggle('hidden', n.dataset.view !== v));
    setText($('.section-title'), { play: '모드 선택', level: '난이도 선택', rank: '경쟁전' }[v] || '');
    if (v === 'rank') Ranked.render();
  }
  /** 모드와 난이도를 고르는 큰 카드. art = 카드 그림의 이름 (assets/card-*.webp) */
  function cards() {
    const card = (art, name, text, on, tag = '', kind = '') => {
      const b = el('button', 'mode-card fp', `<span class="mc-art"><i style="background:url(assets/card-${art}.webp) 50% 20% / cover no-repeat"></i></span>${tag ? `<span class="mode-tag ${kind}">${tag}</span>` : ''}<b class="ft">${name}</b><small class="ft">${text}</small>`);
      b.onclick = () => (Sound.unlock(), Sound.click(), on());
      return b;
    };
    const ranked = card('ranked', '경쟁전', '이기면 진행도가 오르고, 티어가 올라갑니다.', () => view('rank'), '티어', 'tier');
    $('.mc-art', ranked).append(Object.assign(el('span', 'mc-rank'), { innerHTML: '' })), ($('.mc-rank', ranked).dataset.emblem = '');
    $('#modes').append(
      ranked,
      card('quick', '빠른 대전', '지금 접속한 사람과 바로 겨룹니다.', () => find('match'), '실시간', 'live'),
      card('bot', '컴퓨터와 대전', '난이도를 골라 연습합니다.', () => view('level'), '연습', 'red'),
      card('friend', '친구와 대전', '방 코드를 보내 초대합니다.', friend, '친구', 'blue'));
    $('#levels').append(...Object.entries(LEVEL).map(([level, [art, text]]) => card(art, level, text, () => (Store.set('level', (hall.level = level)), begin('solo', { level, mode: 'ai', names: [myName(), `떠도는 영혼 (${level})`] })))));
  }
  function choose(i) {
    if (i === hall.sel || hall.dive) return;
    Sound.unlock();
    Sound.select(), View.moveTo(hall.sel, i);
    Store.set('unit', (hall.sel = i));
    $('#myface').style.setProperty('--k', i);
  }
  const LEVEL = { 쉬움: ['easy', '손이 느리고 피해가 15% 낮습니다.'], 보통: ['normal', '제때 물러나고 구슬을 골라 씁니다.'], 어려움: ['hard', '스킬을 잘 피하고 피해가 12% 높습니다.'] };
  /** 설정의 복구 코드: 다른 컴퓨터에서 같은 이름, 티어, 전적, 친구로 이어 한다 */
  function keycode() {
    const b = el('section', 'keycode', `<b>복구 코드</b><p>다른 컴퓨터에서 이 코드를 넣으면 이름, 티어, 전적, 친구가 이어집니다. 남에게 보여 주지 마세요. (친구에게 알려 주는 #숫자 코드와 다릅니다)</p>
      <div><output></output><button class="btn stone small">코드 보기</button></div><div><input maxlength="24" autocomplete="off" spellcheck="false" placeholder="다른 컴퓨터의 코드 입력" aria-label="다른 컴퓨터의 복구 코드"><button class="btn stone small">불러오기</button></div><p class="msg" role="status"></p>`);
    const [show, load] = b.querySelectorAll('.btn'), out = $('output', b), input = $('input', b), msg = (t = '') => ($('.msg', b).textContent = t);
    show.onclick = async () => {
      if (out.textContent) return void (navigator.clipboard?.writeText(out.textContent) || Promise.reject()).then(() => say('복구 코드를 복사했습니다', 'good'), () => msg('복사하지 못했습니다. 코드를 직접 적어 두세요.'));
      show.disabled = true;
      try { await Cloud.ready(), (out.textContent = Cloud.showCode()), (show.textContent = '복사'), msg(); } catch (e) { msg(Cloud.errorText(e)); }
      show.disabled = false;
    };
    load.onclick = () => {
      const code = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 16) return msg('코드 16자리를 모두 입력하세요.');
      if (code === Cloud.account()?.code) return msg('이미 이 코드의 기록을 쓰고 있습니다.');
      if (Ladder.settling() || seek) return msg('상대를 찾거나 결과를 적는 중에는 불러올 수 없습니다.');
      const old = Cloud.showCode(), ask = el('div', '', `<p>지금의 이름, 티어, 전적, 친구가 불러온 기록으로 바뀝니다.</p>${old ? `<p>지금 기록으로 돌아오려면 이 코드가 필요합니다: <b style="user-select:all">${old}</b></p>` : ''}`), r = el('div', 'row');
      const go = Object.assign(el('button', 'btn gold', '불러오기'), { onclick: async () => {
        go.disabled = true;
        try { await Cloud.restore(code), Store.set('log', []), location.reload(); } catch (e) { Modal.close(), say(Cloud.errorText(e), 'warn'); }
      } });
      r.append(go, Object.assign(el('button', 'btn stone', '취소'), { onclick: () => Modal.close() })), ask.append(r), Modal.open('이 코드의 기록을 불러올까요?', ask, { slim: true });
    };
    return b;
  }
  const DO = {
    play: () => view('play'),
    rank: () => view('rank'),
    pal: () => (Cloud.on() ? Social.open() : friend()),
    orbs: () => Cards.codex(),
    how: showHow,
    settings: () => Modal.open('설정', options(Cloud.on() ? keycode() : null), { mid: true }),
    back: () => view(hall.view === 'level' ? 'play' : 'main'), // 한 화면 앞으로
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
    $('#pill').onclick = (e) => { const { seek: how } = e.target.dataset, { mode } = seek || {}; if (how) Sound.click(), unseek(), how === 'again' && find(mode); };
    setInterval(tock, 500);
    $('.lb-ranked').addEventListener('click', (e) => e.target.closest('[data-ranked]') && (Sound.unlock(), Sound.click(), find('ranked')));
    $('#modal').addEventListener('pointerdown', (e) => e.target.id === 'modal' && Modal.close());
    HUD.build(), Keys.paint(), setGfx({});
    View.init($('#over'), (name) => match?.scene(name));
    $('#myface').style.setProperty('--k', hall.sel), cards(), friendly(), View.reset(0);
    $('#home').addEventListener('pointerdown', (e) => { const i = hall.view === 'main' && !e.target.closest('.lb-side, button') ? View.pickAt(e.clientX, e.clientY) : -1; if (i >= 0) choose(i); });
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
    document.hidden || await findBeat();
    requestAnimationFrame(loop);
    await Promise.race([enterHall(), wait(1500)]);
    await wait(80);
    $('#load').classList.add('gone');
    setTimeout(() => (Desk.load($('#shop')), Friends.start(), climb()), 600); // 상점의 3D 는 홈이 뜬 다음에 미리 준비해 둔다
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
  /** 프레임 제한 '자동': 모니터 신호 n 번에 한 장을 그린다(n = 4/3 이면 네 번에 세 장). 그래픽 장치를 꽉 채워 돌리면 조금만 무거워져도 끊기므로, 대전은 1초에 165장, 홈은 125장까지만 그린다.
      그래도 밀리면 한 단계 늦추고, 한동안 밀리지 않으면 다시 당겨 본다. 당겼다가 곧 밀리면 다음에는 두 배 오래 기다린다 */
  const beat = { at: null, n: 1, tick: 17, gaps: [], was: 0, drawn: 0, phase: 0, sum: 0, count: 0, late: 0, bad: 0, calm: 0, hold: 12000, tried: 0 };
  /** 고를 수 있는 단계: 빠른 것부터 */
  const paces = () => { const s = [1, 4 / 3, 1.5, 2, 2.5, 3, 4, 5, 6].filter((n) => n * beat.tick >= (match ? 6 : 8) - 0.3 && n * beat.tick < 17.5); return s.length ? s : [1]; };
  /** 아무것도 그리지 않는 동안 모니터의 주기를 잰다 */
  async function findBeat() {
    const g = [];
    for (let i = 0, was = 0; i < 12; i++) { const t = await new Promise((r) => requestAnimationFrame(r)); if (was) g.push(t - was); was = t; }
    beat.tick = clamp(g.sort((a, b) => a - b)[5], 2, 17);
  }
  function onBeat(t) {
    const gap = t - beat.was, list = paces();
    if (beat.at !== match) Object.assign(beat, { at: match, n: list[0], sum: 0, count: 0, late: 0, bad: 0, calm: 0, hold: 12000, tried: 0 }); // 홈과 대전은 무게가 다르므로 새로 고른다
    beat.was = t;
    if (gap > 1 && gap < 60 && beat.gaps.push(gap) >= 90) { // 매번 그리면서 밀리는 동안에는 주기가 실제보다 길게 재어지므로, 짧아졌을 때만 믿는다
      const g = beat.gaps.sort((a, b) => a - b)[18];
      if (g < beat.tick || beat.n > 1) beat.tick = g;
      beat.gaps = [];
    }
    const { tick } = beat, ms = t - beat.drawn;
    if (!list.includes(beat.n)) beat.n = list.find((n) => n > beat.n) || list.at(-1); // 주기를 새로 재어 단계가 달라졌을 때
    beat.phase += Math.max(1, Math.round(gap / tick));
    if (beat.phase < beat.n - 0.01) return false;
    beat.phase = Math.min(beat.phase - beat.n, 1), (beat.drawn = t);
    if (ms > 90) return true; // 화면을 옮기거나 창이 가려졌던 것
    const cost = Math.min(ms, 3 * beat.n * tick); // 한 번 길게 멈춘 것은 장면 수를 낮춘다고 나아지지 않으므로 조금만 친다
    beat.sum += cost, beat.count++, (beat.late += ms > Math.ceil(beat.n - 0.01) * tick + Math.max(4, tick * 0.6) ? cost : 0);
    if (beat.sum < 1000) return true;
    const bad = Math.max(beat.late / beat.sum, 0.9 - (beat.count * beat.n * tick) / beat.sum), i = list.indexOf(beat.n); // 늦은 장면이 차지한 몫과, 그리지 못한 장면의 몫(주기를 잰 값이 조금 틀릴 수 있어 1할은 봐준다) 가운데 큰 것
    beat.bad = bad > 0.12 ? beat.bad + 1 : 0; // 한 번 버벅인 것은 넘기고, 이어서 밀릴 때만 늦춘다
    beat.calm = bad < 0.05 ? beat.calm + beat.sum : 0, (beat.tried -= beat.sum), (beat.sum = beat.late = beat.count = 0);
    if (beat.bad > 1 && i < list.length - 1) (beat.n = list[i + 1]), (beat.bad = beat.calm = 0), (beat.hold = beat.tried > 0 ? Math.min(beat.hold * 2, 600000) : 12000);
    else if (beat.calm > beat.hold && i > 0) (beat.n = list[i - 1]), (beat.calm = 0), (beat.tried = 6000);
    return true;
  }
  const wish = () => Math.max(gfx.cap > 0 ? 1000 / gfx.cap : gfx.cap ? beat.n * beat.tick : 0, 16); // 이 간격보다 자주 밀리면 해상도를 낮춘다
  let due = 0, seen = 0, seenAt = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    if (gfx.cap < 0) { if (!onBeat(t)) return; }
    else if (gfx.cap) { if (t < due - 1) return; due = Math.max(due + 1000 / gfx.cap, t); }
    const ms = last ? t - last : 16;
    last = t;
    if (gfx.fps && (seen++, t - seenAt > 500)) setText($('#fps'), `${Math.round((seen * 1000) / (t - seenAt))} FPS`), (seen = 0), (seenAt = t);
    if (!match) {
      if (document.body.dataset.screen !== 'home') return;
      R.pace(ms, wish());
      try { hallTick(Math.min(ms / 1000, 0.05)); } catch (e) { if (!loop.said) console.error((loop.said = e)); }
      return;
    }
    if (!match.v?.ho) R.pace(ms, wish());
    try { match.tick(Math.min(ms / 1000, 0.25)); } catch (e) { if (!loop.said) console.error((loop.said = e)); }
  }
  function hallTick(dt) {
    if (hall.dive) hall.dive = Math.min(1, hall.dive + dt / 0.95);
    const k = 1 - Math.exp(-dt * 3);
    (hall.mx = mix(hall.mx || 0, (mouse.x / innerWidth) * 2 - 1, k)), (hall.my = mix(hall.my || 0, (mouse.y / innerHeight) * 2 - 1, k));
    const s = $('.lb-side').getBoundingClientRect(), left = s.width * 1.41, right = innerWidth - s.left; // 왼쪽 단추들과 오른쪽 명패가 차지하는 너비
    (hall.side = right - left), (hall.edge = right + left);
    View.home(dt, hall);
  }
  return { boot, begin, home, mouse, key, push, cast, spell, soul, gaze, get look() { return look; }, cam, opt, hall, hallTick, find, view, beat, get seek() { return seek; }, get pair() { return pair; }, get match() { return match; } };
})();
App.boot();
