// 소리. 싸움의 소리는 tools/sfx 에서 만든 효과음(js/sfx.js)을 틀고, 화면과 상점의 소리는 원본의 합성 악기(synth.js)로 만든다.
// 효과음이 아직 풀리지 않았으면 같은 자리의 합성 소리가 대신한다. 배경 음악 두 곡은 원본의 것이다.
'use strict';
const Sound = (() => {
  const { tone, noise, brass, breath, choir, dust, clink, knock, iron, boom, riser, zap, jaws, N, SFX } = Synth;
  const vol = { sfx: 0.8, bgm: 0.5 };
  let on = false, home = null, fight = null, now = null;
  const last = {};
  /** f(c): 소리 하나. 같은 소리가 gap 초 안에 겹치지 않게 한다 */
  function play(f, key, gap = 0.03) {
    if (!on || !vol.sfx) return;
    const t = performance.now();
    if (key && t - (last[key] || -1e9) < gap * 1000) return;
    if (key) last[key] = t;
    const c = Synth.ac();
    if (c) f(c);
  }
  /** 자리가 있는 소리. 멀어서 들리지 않을 만큼 작으면 만들지도 않는다 */
  const at = (v, f, key, gap) => v > 0.06 && play(f, key, gap);
  // ---- 효과음 묶음: 한 덩어리로 이어 붙인 소리에서 자리와 길이를 찾아 튼다
  let bank = null, opening = false, voices = 0;
  const turn = {};
  function open() {
    if (opening || typeof SFX_BANK === 'undefined') return;
    opening = true;
    const s = atob(SFX_BANK.data), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    Synth.ac().decodeAudioData(b.buffer).then((buf) => {
      // 압축을 풀 때 앞에 붙는 빈 자리는 브라우저마다 다르다. 맨 앞에 넣어 둔 짧은 표시를 찾아 맞춘다
      const d = buf.getChannelData(0), end = Math.min(d.length, buf.sampleRate * 0.25);
      let i = 0; while (i < end && Math.abs(d[i]) < 0.2) i++;
      bank = { buf, lag: (i < end ? i / buf.sampleRate : SFX_BANK.mark) - SFX_BANK.mark };
    }).catch(() => {}); // 못 풀면 합성 소리로 계속한다
  }
  /** 효과음 하나. 같은 이름의 여러 소리를 돌려 가며 쓰고 높낮이를 조금씩 흔들어 똑같이 들리지 않게 한다. 묶음이 아직 없으면 false */
  function samp(c, name, { vol = 1, pan = 0, rate = 1, at = 0, rev = 0.14, wide = 0.05 } = {}) {
    if (!bank) return open(), false;
    const set = SFX_BANK.map[name], k = set.length, i = (turn[name] = ((turn[name] ?? -1) + 1 + (k > 2 ? Math.floor(Math.random() * (k - 1)) : 0)) % k), [from, len, gain] = set[i];
    if (voices > (c.state === 'running' ? 40 : 3)) return true; // 소리가 막힌 동안 쌓였다가 한꺼번에 터지지 않게 한다
    const src = c.createBufferSource(), g = c.createGain();
    (src.buffer = bank.buf), (src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * wide)), (g.gain.value = gain * vol);
    let node = src;
    if (vol < 0.5) { const f = c.createBiquadFilter(); (f.type = 'lowpass'), (f.frequency.value = 2200 + vol * 22000), (node = src.connect(f)); } // 멀거나 작은 소리는 무디게
    voices++, (src.onended = () => voices--);
    Synth.route(c, node.connect(g), { pan, rev }), src.start(c.currentTime + at, bank.lag + from, len);
    return true;
  }
  const kit = (name) => play((c) => SFX[name] && SFX[name](c), name, 0.05);

  function music(which) {
    now = which;
    if (!on) return;
    if (!home) {
      const make = (src) => Object.assign(new Audio(src), { loop: true, volume: 0, preload: 'auto' });
      (home = make('assets/bgm-home.m4a')), (fight = make('assets/bgm.m4a'));
      setInterval(() => {
        for (const [a, k] of [[home, 'home'], [fight, 'fight']]) {
          const want = now === k && !document.hidden ? vol.bgm * 0.55 : 0, v = a.volume + clamp(want - a.volume, -0.04, 0.025);
          a.volume = clamp(v);
          if (want > 0 && a.paused) a.play().catch(() => {});
          if (want === 0 && v <= 0.001 && !a.paused) a.pause();
        }
      }, 60);
    }
  }
  /** 첫 누름에서 소리를 연다 (브라우저 규칙) */
  function unlock() {
    if (on) return;
    on = true;
    Synth.volume(vol.sfx);
    Synth.ac();
    open();
    music(now);
  }

  /** 구슬마다 힘을 낼 때의 소리 */
  const orb = {
    chain: (c, v, pan) => { for (let i = 0; i < 4; i++) zap(c, i * 0.05, (0.2 - i * 0.03) * v, clamp(pan + (i % 2) * 0.4 - 0.2, -1, 1)); },
    bounce: (c, v, pan) => (clink(c, { base: 3000, vol: 0.12 * v, dur: 0.4 }), noise(c, { dur: 0.1, vol: 0.12 * v, freq: 3400, to: 6200, pan })),
    heat: (c, v, pan) => (boom(c, { vol: 0.7 * v, dur: 0.5, rev: 0.25 }), noise(c, { dur: 0.45, vol: 0.32 * v, type: 'lowpass', freq: 3200, to: 260, attack: 0.004, pan, rev: 0.3 })),
    shade: (c, v, pan) => (breath(c, 220, { to: 660, dur: 0.35, vol: 0.12 * v, pan }), noise(c, { dur: 0.3, vol: 0.24 * v, freq: 500, to: 5200, q: 1.5, pan: -pan, panTo: pan })),
    rush: (c, v, pan) => (riser(c, { dur: 0.3, vol: 0.12 * v, from: 260, to: 2400 }), tone(c, { freq: 330, to: 660, dur: 0.25, type: 'triangle', vol: 0.1 * v, pan })),
    leap: (c, v, pan) => (noise(c, { dur: 0.4, vol: 0.26 * v, freq: 380, to: 2600, q: 1.1, pan }), breath(c, 294, { to: 587, dur: 0.4, vol: 0.08 * v, pan })),
    ward: (c, v) => (tone(c, { freq: 294, to: 587, dur: 0.4, vol: 0.14 * v, rev: 0.6 }), breath(c, 590, { dur: 0.6, vol: 0.05 * v })),
    will: (c, v) => (choir(c, [N.D4, N.A4, N.D5], { dur: 1.1, vol: 0.13 * v, vowel: 'ah', attack: 0.04 }), boom(c, { vol: 0.5 * v, dur: 0.5 })),
    frost: (c, v, pan) => { for (let i = 0; i < 4; i++) knock(c, 'glass', { at: i * 0.045, vol: 0.32 * v, rate: 1.1 + i * 0.22, pan }); },
    vortex: (c, v, pan) => (noise(c, { dur: 0.7, vol: 0.3 * v, type: 'lowpass', freq: 260, to: 1500, attack: 0.3, pan, rev: 0.4 }), tone(c, { freq: 110, to: 52, dur: 0.7, type: 'sawtooth', vol: 0.09 * v, pan }), boom(c, { at: 0.2, vol: 0.4 * v })),
    push: (c, v, pan) => (boom(c, { vol: 0.8 * v, low: 36, dur: 0.6, rev: 0.35 }), noise(c, { dur: 0.35, vol: 0.28 * v, freq: 300, to: 1800, q: 0.9, pan })),
    hush: (c, v, pan) => (breath(c, 440, { to: 147, dur: 0.6, vol: 0.12 * v, pan }), iron(c, { size: 0.8, vol: 0.2 * v, pan })),
    clone: (c, v, pan) => (choir(c, [N.F4, N.C5], { dur: 0.7, vol: 0.09 * v, vowel: 'ah', attack: 0.06 }), noise(c, { dur: 0.45, vol: 0.14 * v, freq: 2600, to: 700, pan })),
  };
  /** 공용 원판이 멈춘 뒤, 칸마다의 소리 */
  const fate = {
    eclipse: (c) => (SFX.darkness ? SFX.darkness(c) : breath(c, 330, { to: 110, dur: 2, vol: 0.16 })),
    over: (c) => { for (let i = 0; i < 6; i++) zap(c, 0.1 + i * 0.09, 0.24 - i * 0.02, (i % 2) * 0.8 - 0.4); riser(c, { dur: 0.7, vol: 0.2, from: 200, to: 5000 }); },
    rich: (c) => { for (let i = 0; i < 7; i++) clink(c, { base: 2300 + i * 210, vol: 0.12, at: 0.1 + i * 0.06, dur: 0.7 }); brass(c, [N.D4, N.Fs4, N.A4], { dur: 0.7, vol: 0.1 }); },
    force: (c) => (SFX.swap(c), boom(c, { vol: 0.6, at: 0.1 })),
    scramble: (c) => { for (let i = 0; i < 9; i++) tone(c, { freq: 420 * [1, 1.5, 1.25, 1.9, 1.12, 1.68, 1.33, 2.25, 2][i], to: 420 * [1.5, 1, 1.9, 1.25, 1.68, 1.12, 2.25, 1.33, 2.5][i], dur: 0.2, vol: 0.09, at: 0.12 + i * 0.075, pan: i & 1 ? 0.6 : -0.6, rev: 0.6 }); riser(c, { dur: 0.6, vol: 0.12, from: 300, to: 3000 }); },
    ward: (c) => (choir(c, [N.D4, N.A4, N.D5], { dur: 1.8, vol: 0.13, attack: 0.1 }), tone(c, { freq: 220, to: 440, dur: 0.8, vol: 0.16, rev: 0.8 })),
    titan: (c) => (brass(c, [N.D3, N.A3, N.D4], { dur: 1.1, vol: 0.15 }), boom(c, { vol: 1, low: 30, dur: 1, rev: 0.5 }), boom(c, { vol: 0.7, low: 34, dur: 0.8, at: 0.3 })),
  };

  /** 스킬마다 터지는 순간의 소리: 유닛 + 자리 */
  const air = (c, v, pan, f, to, dur, q = 1.2) => noise(c, { dur, vol: 0.3 * v, freq: f, to, q, attack: 0.02, pan: clamp(pan - 0.25, -1, 1), panTo: clamp(pan + 0.25, -1, 1), rev: 0.2 });
  const skill = {
    guardq: (c, v, pan) => (air(c, v, pan, 300, 2000, 0.4, 0.9), boom(c, { vol: 0.4 * v, dur: 0.4 }), iron(c, { size: 0.8, vol: 0.18 * v, pan, at: 0.22 })),
    guardr: (c, v, pan) => (boom(c, { vol: 1.1 * v, low: 28, dur: 1.3, rev: 0.6 }), dust(c, { dur: 1.4, vol: 0.35 * v, pan }), [0, 1, 2, 3].forEach((i) => knock(c, 'stone', { at: i * 0.06, vol: 0.7 * v, rate: 0.6 + i * 0.12, pan })), brass(c, [N.D3, N.A3, N.D4], { dur: 0.8, vol: 0.1 * v })),
    bladeq: (c, v, pan) => (air(c, v * 1.2, pan, 900, 6400, 0.24, 1.6), knock(c, 'blade', { vol: 0.24 * v, rate: 1.2, dur: 0.6, pan }), knock(c, 'blade', { vol: 0.16 * v, rate: 1.6, dur: 0.4, pan, at: 0.07 })),
    blader: (c, v, pan) => (riser(c, { dur: 0.2, vol: 0.12 * v, from: 500, to: 4200 }), choir(c, [N.D4, N.F4, N.A4], { dur: 0.9, vol: 0.12 * v, vowel: 'ah', attack: 0.03 }), knock(c, 'blade', { vol: 0.3 * v, rate: 0.75, dur: 0.9, pan })),
    mageq: (c, v, pan) => { for (let i = 0; i < 4; i++) tone(c, { freq: 330 * [1, 1.25, 1.5, 2][i], dur: 0.3, type: 'triangle', vol: 0.08 * v, at: i * 0.07, pan, rev: 0.8 }); },
    mageburst: (c, v, pan) => (boom(c, { vol: 0.6 * v, dur: 0.6, rev: 0.4 }), [0, 1, 2].forEach((i) => knock(c, 'glass', { at: i * 0.04, vol: 0.34 * v, rate: 0.7 + i * 0.22, pan })), air(c, v, pan, 260, 2600, 0.4)),
    mager: (c, v, pan) => (boom(c, { vol: 1.1 * v, low: 32, dur: 1.4, rev: 0.7 }), tone(c, { freq: 1320, to: 88, dur: 0.9, type: 'sawtooth', vol: 0.12 * v, pan, rev: 0.6 }), noise(c, { dur: 0.9, vol: 0.4 * v, type: 'lowpass', freq: 6000, to: 300, attack: 0.004, pan, rev: 0.5 }), choir(c, [N.D4, N.A4, N.D5], { dur: 1.3, vol: 0.14 * v, attack: 0.03 }), zap(c, 0.05, 0.25 * v, pan)),
    starq: (c, v, pan) => (air(c, v * 1.2, pan, 1800, 6800, 0.34, 2.4), knock(c, 'blade', { vol: 0.16 * v, rate: 1.4, dur: 0.6, pan }), clink(c, { base: 2700, vol: 0.06 * v, dur: 0.5 })),
    starr: (c, v, pan) => (boom(c, { vol: 0.7 * v, dur: 0.8, rev: 0.5 }), air(c, v * 1.5, pan, 700, 7200, 0.8, 1.4), brass(c, [N.D4, N.A4], { dur: 0.7, vol: 0.09 * v })),
    starburst: (c, v, pan) => (boom(c, { vol: 1 * v, low: 32, dur: 1, rev: 0.5 }), noise(c, { dur: 0.6, vol: 0.4 * v, type: 'lowpass', freq: 5200, to: 260, attack: 0.003, pan, rev: 0.4 }), clink(c, { base: 1900, vol: 0.14 * v, dur: 0.9 })),
    rogueq: (c, v, pan) => (breath(c, 440, { to: 165, dur: 0.6, vol: 0.12 * v, pan }), noise(c, { dur: 0.6, vol: 0.18 * v, freq: 3000, to: 300, q: 0.8, pan, rev: 0.5 })),
    roguer: (c, v, pan) => (knock(c, 'blade', { vol: 0.36 * v, rate: 0.7, dur: 1, pan }), choir(c, [N.D4, N.F4], { dur: 0.9, vol: 0.12 * v, vowel: 'ah', attack: 0.02 }), boom(c, { vol: 0.6 * v, dur: 0.6 })),
  };

  return {
    vol, unlock, music, kit,
    /** 시작 로고의 음악. 섀도우즈와 똑같이 미리 풀어 두었다가 그림이 시작되는 순간에 틀고, 늦으면 그만큼 건너뛰어 그림과 늘 맞는다.
     *  브라우저가 첫 누름 전의 소리를 막으면 조용히 지나간다. ready 소리가 준비됨, play() 틀기, hush() 빨리 줄이기 */
    intro() {
      const c = vol.sfx ? Synth.ac() : null, race = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
      if (!c) return { ready: Promise.resolve(), play() {}, hush() {} };
      let off = false, stop = null, tag = null;
      const data = (location.protocol === 'file:' ? Promise.reject() : fetch('assets/intro.m4a')).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => c.decodeAudioData(b)).catch(() => { // 파일로 연 창에서는 받아 풀 수 없다. 틀개로 튼다
        tag = Object.assign(new Audio('assets/intro.m4a'), { preload: 'auto', volume: 0.85 * vol.sfx });
        return new Promise((r) => (tag.oncanplaythrough = tag.onerror = () => r(null)));
      });
      const heard = async () => { if (c.state !== 'running') await race(c.resume(), 250); return c.state === 'running'; };
      return {
        ready: data,
        async play() {
          const began = performance.now(), late = () => (performance.now() - began) / 1000;
          try {
            const ok = await heard(), buf = await data;
            if (off || !ok) return;
            if (tag) { await tag.play(); if (late() > 0.08) tag.currentTime = late(); stop = () => { const id = setInterval(() => { tag.volume = Math.max(0, tag.volume - 0.09); if (!tag.volume) tag.pause(), clearInterval(id); }, 35); }; if (off) stop(); return; }
            const src = c.createBufferSource(), g = c.createGain(), at = late() + (c.outputLatency || c.baseLatency || 0);
            if (!buf || at >= buf.duration) return;
            (src.buffer = buf), (g.gain.value = 0.85 * vol.sfx), src.connect(g).connect(c.destination), src.start(0, at);
            stop = () => (g.gain.setValueAtTime(g.gain.value, c.currentTime), g.gain.linearRampToValueAtTime(0, c.currentTime + 0.35), src.stop(c.currentTime + 0.4));
          } catch { /* 소리가 없어도 로고는 나온다 */ }
        },
        hush() { (off = true), stop?.(); },
      };
    },
    skill: (id, s, pan, v) => at(v, (c) => samp(c, id + s, { vol: v, pan, rev: 0.2, wide: 0.03 }) || skill[id + s]?.(c, v, pan), 'skill-' + id + s, 0.05),
    charge: (t, pan, v) => at(v, (c) => (riser(c, { dur: t, vol: 0.16 * v, from: 180, to: 3200 }), breath(c, 147, { to: 440, dur: t, vol: 0.08 * v, pan })), 'charge', 0.05),
    daze: (pan, v) => at(v, (c) => samp(c, 'daze', { vol: v, pan }) || (knock(c, 'bolt', { vol: 0.3 * v, rate: 1.2, dur: 0.4, pan }), clink(c, { base: 1500, vol: 0.09 * v, dur: 0.5 }), clink(c, { base: 1900, vol: 0.06 * v, dur: 0.5, at: 0.09 })), 'daze', 0.08),
    level: () => play((c) => samp(c, 'level', { rev: 0.35, wide: 0 }) || (choir(c, [N.D4, N.A4, N.D5], { dur: 1.1, vol: 0.13, attack: 0.04 }), [0, 1, 2, 3].forEach((i) => tone(c, { freq: 587 * [1, 1.25, 1.5, 2][i], dur: 0.35, type: 'triangle', vol: 0.09, at: i * 0.07, rev: 0.8 }))), 'level', 0.3),
    flash: (pan, v) => at(v, (c) => samp(c, 'flash', { vol: v, pan, rev: 0.2 }) || (breath(c, 392, { to: 1175, dur: 0.22, vol: 0.2 * v, pan }), riser(c, { dur: 0.16, vol: 0.12 * v, from: 700, to: 6200 }), boom(c, { vol: 0.32 * v, dur: 0.35, at: 0.12, low: 60 }), dust(c, { dur: 0.4, vol: 0.12 * v, at: 0.13 })), 'flash', 0.08),
    heal: (pan, v) => at(v, (c) => samp(c, 'heal', { vol: v, pan, rev: 0.35 }) ? choir(c, [N.D4, N.Fs4, N.A4], { dur: 1.3, vol: 0.06 * v, attack: 0.12, vowel: 'ah' }) : (breath(c, 294, { to: 440, dur: 1, vol: 0.12 * v, pan }), choir(c, [N.D4, N.Fs4, N.A4], { dur: 1.3, vol: 0.13 * v, attack: 0.08, vowel: 'ah' }), dust(c, { dur: 0.7, vol: 0.06 * v })), 'heal', 0.2),
    rally: () => play((c) => samp(c, 'rally', { rev: 0.45, wide: 0 }) || (boom(c, { vol: 0.5, dur: 0.9, rev: 0.6 }), [0, 0.24].forEach((t, i) => tone(c, { freq: [220, 330][i], to: [224, 336][i], dur: 0.9 - i * 0.1, vol: 0.2, type: 'sawtooth', cut: 1500, attack: 0.05, at: t })), choir(c, [N.D4, N.A4, N.D5], { dur: 1.5, vol: 0.14, attack: 0.08 }))),
    learn: () => play((c) => (knock(c, 'bolt', { vol: 0.3, dur: 0.4 }), tone(c, { freq: 587, to: 880, dur: 0.25, type: 'triangle', vol: 0.12, at: 0.04, rev: 0.6 })), 'learn', 0.05),
    recall: (pan, v) => at(v, (c) => samp(c, 'recall', { vol: v, pan, rev: 0.3 }) || (breath(c, 147, { to: 294, dur: 2.2, vol: 0.09 * v, pan }), choir(c, [N.D3, N.A3, N.D4], { dur: 2.4, vol: 0.06 * v, attack: 0.5 })), 'recall', 0.4),
    open: () => play((c) => (knock(c, 'bolt', { vol: 0.3, rate: 0.8, dur: 0.5 }), dust(c, { dur: 0.4, vol: 0.12 })), 'open', 0.08),
    volumes(s, b) { (vol.sfx = s), (vol.bgm = b), Synth.volume(s); },
    /** kind: 세라포트, 블레이드러너, 아카르칸, 스타스톰, 섀도우스트라이커 */
    slash: (kind, k, pan, v, mine) => at(v, (c) => {
      if (samp(c, 'slash' + kind, { vol: v * (k === 2 ? 1.2 : 1), pan, rate: 1.03 - k * 0.05, rev: 0.08 })) return;
      if (kind === 2) return tone(c, { freq: 520, to: 210, dur: 0.24, type: 'triangle', vol: 0.12 * v, pan, rev: 0.4 }), noise(c, { dur: 0.26, vol: 0.2 * v, freq: 900, to: 3000, q: 0.8, attack: 0.05, pan, rev: 0.3 });
      if (kind === 3) return noise(c, { dur: 0.16, vol: 0.26 * v, freq: 2600, to: 6800, q: 2.2, attack: 0.012, pan, panTo: pan * 0.5, rev: 0.1 }), knock(c, 'blade', { vol: 0.05 * v, rate: 1.7, dur: 0.2, pan });
      const deep = kind === 0 ? 0.72 : kind === 4 ? 1.35 : 1;
      noise(c, { dur: (k === 2 ? 0.26 : 0.17) / deep ** 0.6, vol: 0.34 * v, freq: (k === 2 ? 700 : 1100) * deep, to: (k === 2 ? 5200 : 4400) * deep, q: 1.4, attack: 0.03, pan: clamp(pan - 0.2, -1, 1), panTo: clamp(pan + 0.2, -1, 1), rev: 0.12 });
      knock(c, 'blade', { vol: 0.05 * v, rate: (1.1 - k * 0.12) * deep, dur: 0.35, pan });
    }, mine ? 'slash1' : 'slash0', mine ? 0.05 : 0.09),
    hit: (big, pan, v, mine) => at(v, (c) => samp(c, big ? 'hit1' : 'hit0', { vol: v, pan, rev: 0.1 }) || (knock(c, 'blade', { vol: (big ? 0.3 : 0.18) * v, rate: big ? 0.8 : 1, dur: 0.5, pan }), noise(c, { dur: 0.09, vol: 0.4 * v, type: 'lowpass', freq: 1900, to: 300, attack: 0.002, pan, rev: 0.1 }), big && mine && boom(c, { vol: 0.45 * v, dur: 0.32, rev: 0.15 })), mine ? 'hit1' : 'hit0', mine ? 0.045 : 0.1),
    block: (pan) => play((c) => samp(c, 'block', { pan }) || (iron(c, { size: 0.7, vol: 0.2, pan }), clink(c, { base: 3300, vol: 0.09 })), 'block', 0.08),
    dash: (pan, v) => at(v, (c) => noise(c, { dur: 0.24, vol: 0.3 * v, freq: 420, to: 2400, q: 1.2, pan: clamp(pan - 0.3, -1, 1), panTo: clamp(pan + 0.3, -1, 1), rev: 0.15 }), 'dash', 0.05),
    pop: (pan, v, big) => at(v, (c) => samp(c, big ? 'pop1' : 'pop0', { vol: v, pan, wide: 0.1 }) || (noise(c, { dur: 0.18, vol: 0.3 * v, type: 'lowpass', freq: 1400, to: 200, pan, rev: 0.2 }), breath(c, big ? 220 : 392, { to: big ? 98 : 180, dur: 0.35, vol: 0.09 * v, pan }), big && boom(c, { vol: 0.4 * v, dur: 0.4 })), 'pop', 0.07),
    die: (pan, v) => at(v, (c) => samp(c, 'die', { vol: v, pan, rev: 0.35 }) ? choir(c, [N.D4, N.F4], { dur: 1.2, vol: 0.05 * v, vowel: 'ah', attack: 0.1 }) : (dust(c, { dur: 1.3, vol: 0.3 * v, pan }), choir(c, [N.D4, N.F4], { dur: 1.2, vol: 0.08 * v, vowel: 'ah', attack: 0.1 }), boom(c, { vol: 0.55 * v, dur: 0.6 })), 'die', 0.1),
    rise: (pan, v) => at(v, (c) => samp(c, 'rise', { vol: v, pan, rev: 0.35 }) || breath(c, 262, { to: 523, dur: 0.8, vol: 0.07 * v, pan }), 'rise', 0.3),
    thud: (pan, v) => at(v, (c) => samp(c, 'thud', { vol: v, pan, wide: 0.08 }) || (knock(c, 'stone', { vol: 0.6 * v, pan }), boom(c, { vol: 0.35 * v, dur: 0.3 })), 'thud', 0.06),
    puff: (pan, v) => at(v, (c) => samp(c, 'puff', { vol: v, pan, wide: 0.08 }) || (noise(c, { dur: 0.22, vol: 0.24 * v, type: 'lowpass', freq: 2200, to: 300, attack: 0.003, pan, rev: 0.25 }), tone(c, { freq: 300, to: 120, dur: 0.18, vol: 0.12 * v, pan })), 'puff', 0.07),
    crack: (pan, v) => at(v, (c) => { if (samp(c, 'crack', { vol: v, pan })) return; for (let i = 0; i < 4; i++) knock(c, 'glass', { at: i * 0.035, vol: 0.3 * v, rate: 0.8 + i * 0.2, pan }); }, 'crack', 0.1),
    orb: (t, pan, v) => at(v, (c) => orb[t] && (samp(c, t, { vol: v, pan, rev: 0.2 }) || orb[t](c, v, pan)), 'orb-' + t, 0.09),
    // -- 타워 --
    tower: (pan, v) => at(v, (c) => samp(c, 'tower', { vol: v, pan, rev: 0.2 }) || (tone(c, { freq: 660, to: 130, dur: 0.3, type: 'sawtooth', vol: 0.07 * v, pan, rev: 0.3 }), noise(c, { dur: 0.22, vol: 0.2 * v, freq: 2600, to: 500, pan, rev: 0.2 })), 'tower', 0.08),
    aimed: () => play((c) => samp(c, 'aimed', { wide: 0 }) || (tone(c, { freq: 880, dur: 0.09, type: 'square', vol: 0.07 }), tone(c, { freq: 880, dur: 0.09, type: 'square', vol: 0.07, at: 0.14 })), 'aimed', 0.6),
    /** 본대 타워에 금이 간다: 깊은 울림, 갈라지는 돌, 차오르는 바람 */
    coreCrack: () => play((c) => { if (samp(c, 'corecrack', { rev: 0.4, wide: 0 })) return choir(c, [N.D3, N.A3, N.D4], { dur: 2.7, vol: 0.09, vowel: 'oo', attack: 1.6 }); boom(c, { vol: 0.9, low: 26, dur: 1.4, rev: 0.7 }), riser(c, { dur: 2.7, vol: 0.3, from: 70, to: 5200 }), noise(c, { dur: 2.7, vol: 0.26, type: 'lowpass', freq: 90, to: 420, attack: 1.4, rev: 0.5 }), choir(c, [N.D3, N.A3, N.D4], { dur: 2.7, vol: 0.13, vowel: 'oo', attack: 1.6 }); for (let i = 0; i < 9; i++) knock(c, i % 3 ? 'stone' : 'glass', { at: 0.05 + 2.55 * (1 - (1 - i / 9) ** 1.6), vol: 0.3 + i * 0.05, rate: 0.5 + (i % 4) * 0.1, pan: (i % 2) - 0.5 }); }),
    /** 하늘에서 터지는 불꽃 */
    burst: (pan, v) => at(v, (c) => samp(c, 'burst', { vol: v, pan, rev: 0.4, wide: 0.12 }) || (boom(c, { vol: 0.42 * v, low: 60, dur: 0.5, rev: 0.7 }), noise(c, { dur: 0.7, vol: 0.13 * v, freq: 3600, to: 900, attack: 0.01, pan, rev: 0.7 })), 'burst', 0.12),
    towerFall: (pan, v, core, own) => play((c) => samp(c, core ? 'corefall' : 'towerfall', { vol: v, pan: core ? 0 : pan, rev: 0.35, wide: 0 }) ? brass(c, own ? [N.D3, N.F3, N.Bb3] : [N.D3, N.A3, N.D4, N.Fs4], { dur: core ? 1.6 : 1, vol: 0.08, at: 0.15 }) : (boom(c, { vol: v, low: 28, dur: 1.6, rev: 0.7 }), dust(c, { dur: 2.4, vol: 0.45 * v, pan }), [0, 1, 2, 3, 4].forEach((i) => knock(c, 'stone', { at: 0.08 + i * 0.13, vol: 0.7 * v, rate: 0.6 + i * 0.08, pan })), brass(c, own ? [N.D3, N.F3, N.Bb3] : [N.D3, N.A3, N.D4, N.Fs4], { dur: core ? 1.6 : 1, vol: 0.13, at: 0.15 }))),
    // -- 영혼과 다리와 공용 원판 --
    /** 뽑혀 나오는 숨, 날아가는 바람, 깃드는 순간의 울림 */
    soul: (why) => play((c) => samp(c, 'soulout', { rev: 0.35, wide: 0 }) ? (samp(c, 'soulin', { at: RULE.FLY - 0.03, rev: 0.4, wide: 0 }), choir(c, why === 'down' ? [N.D4, N.F4, N.A4] : [N.D4, N.A4, N.D5], { dur: 1.3, vol: 0.08, at: RULE.FLY - 0.04, vowel: 'ah', attack: 0.04 })) : (SFX.swap(c), breath(c, 262, { to: 784, dur: RULE.FLY, vol: 0.13 }), riser(c, { dur: RULE.FLY, vol: 0.13, from: 320, to: 4600 }), boom(c, { vol: 0.5, at: RULE.FLY, dur: 0.8, low: 42, rev: 0.5 }), dust(c, { dur: 0.7, vol: 0.12, at: RULE.FLY }), choir(c, why === 'down' ? [N.D4, N.F4, N.A4] : [N.D4, N.A4, N.D5], { dur: 1.3, vol: 0.12, at: RULE.FLY - 0.04, vowel: 'ah', attack: 0.04 })), 'soul', 0.3),
    warn: () => play((c) => (riser(c, { dur: 0.5, vol: 0.1, from: 400, to: 1800 }), knock(c, 'clack', { vol: 0.3, at: 0.05 })), 'warn', 0.5),
    shift: () => play((c) => samp(c, 'shift', { rev: 0.35, wide: 0 }) || (boom(c, { vol: 0.8, low: 30, dur: 1.3, rev: 0.6 }), dust(c, { dur: 1.8, vol: 0.32 }), [0, 1, 2, 3, 4, 5].forEach((i) => knock(c, i % 2 ? 'stone' : 'bolt', { at: 0.05 + i * 0.12, vol: 0.45, rate: 0.7 + i * 0.09, pan: (i % 2) * 0.8 - 0.4 }))), 'shift', 0.5),
    spin: (v) => play((c) => samp(c, 'spin', { vol: v, rev: 0.35, wide: 0 }) || (riser(c, { dur: 1.1, vol: 0.2 * v, from: 120, to: 1600 }), knock(c, 'bolt', { vol: 0.7 * v, rate: 0.6, rev: 0.6 }), brass(c, [N.D3, N.Eb4], { dur: 0.9, vol: 0.06 * v })), 'spin', 1),
    notch: (v, sp) => at(v, (c) => samp(c, 'notch', { vol: v, rate: 0.94 + Math.min(0.3, sp * 0.025), wide: 0.03 }) || knock(c, 'clack', { vol: 0.34 * v, rate: 0.9 + Math.min(0.6, sp * 0.05), dur: 0.12 }), 'notch', 0.045),
    fate: (id) => play((c) => {
      const own = { eclipse: 'eclipse', over: 'storm', rich: 'rich', force: 'soulin', scramble: 'scramble', ward: 'ward', titan: 'titan' }[id];
      if (samp(c, 'fate', { rev: 0.4, wide: 0 })) return samp(c, own, { at: 0.16, rev: 0.4, wide: 0 }), id === 'ward' && choir(c, [N.D4, N.A4, N.D5], { dur: 1.8, vol: 0.09, attack: 0.1 });
      boom(c, { vol: 0.8, low: 34, dur: 1, rev: 0.7 }), fate[id]?.(c);
    }, 'fate', 0.5),
    // -- 시작 의식 --
    /** 구슬이 하나씩 박힌다. 갈수록 높고 무거워진다 */
    seat: (i) => play((c) => {
      const f = [N.D3, N.F3, N.A3, N.Bb3, N.D4, N.F4, N.A4][i], v = 0.75 + i * 0.05;
      samp(c, 'seat', { vol: v, rate: 0.92 + i * 0.03, rev: 0.35, wide: 0 }) || (boom(c, { vol: 1 * v, low: 34 - i, dur: 0.9, rev: 0.6 }), knock(c, 'bolt', { vol: 0.8 * v, rate: 0.62 + i * 0.05, rev: 0.6 }), knock(c, 'stone', { at: 0.05, vol: 0.6 * v, rate: 0.7, rev: 0.5 }), knock(c, 'clack', { at: 0.17, vol: 0.5 * v, rate: 0.8 }));
      brass(c, [f / 2, f], { dur: 0.55, vol: 0.08 + i * 0.008, rev: 0.6 }), choir(c, [f, f * 1.5], { dur: 0.8, vol: 0.05 + i * 0.012, attack: 0.03, vowel: 'ah' });
    }, 'seat' + i, 0.1),
    rite: (k) => play((c) => {
      if (samp(c, 'rite' + k, { rev: 0.4, wide: 0 })) {
        if (k === 'rise') choir(c, [N.D3, N.A3], { dur: 2.2, vol: 0.08, vowel: 'oo', attack: 0.7 });
        if (k === 'glass') brass(c, [N.D3, N.A3, N.D4, N.Fs4], { dur: 1.8, vol: 0.1, rev: 0.7 }), choir(c, [N.D4, N.Fs4, N.A4, N.D5], { dur: 2.4, vol: 0.12, vowel: 'ah', attack: 0.04 });
        return;
      }
      if (k === 'open') return breath(c, 73, { to: 147, dur: 1.6, vol: 0.12 }), [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => knock(c, 'clack', { at: 0.03 + i * 0.045, vol: 0.3, rate: 0.75 + i * 0.05, rev: 0.5 }));
      if (k === 'rise') return boom(c, { vol: 0.9, low: 26, dur: 1.7, rev: 0.7 }), dust(c, { dur: 1.3, vol: 0.4 }), riser(c, { dur: 1.2, vol: 0.14, from: 90, to: 1400 }), choir(c, [N.D3, N.A3], { dur: 2.2, vol: 0.1, vowel: 'oo', attack: 0.7 });
      if (k === 'glass') return boom(c, { vol: 1.3, low: 24, dur: 2, rev: 0.9 }), knock(c, 'glass', { vol: 0.6, rate: 0.5, rev: 0.8 }), knock(c, 'bolt', { vol: 0.9, rate: 0.5, rev: 0.7 }), brass(c, [N.D3, N.A3, N.D4, N.Fs4], { dur: 1.8, vol: 0.15, rev: 0.7 }), choir(c, [N.D4, N.Fs4, N.A4, N.D5], { dur: 2.4, vol: 0.17, vowel: 'ah', attack: 0.04 });
      if (k === 'sink') return boom(c, { vol: 0.8, low: 24, dur: 1.6, rev: 0.7 }), dust(c, { dur: 1.2, vol: 0.45 }), noise(c, { dur: 1.1, vol: 0.24, type: 'lowpass', freq: 900, to: 120, attack: 0.1, rev: 0.5 });
      boom(c, { vol: 1, low: 30, dur: 1, rev: 0.6 }), knock(c, 'glass', { vol: 0.5, rate: 0.7, rev: 0.7 }), [0, 1, 2, 3].forEach((i) => knock(c, 'clack', { at: i * 0.03, vol: 0.4, rate: 0.7 + i * 0.08 }));
    }, 'rite' + k, 0.3),
    // -- 균열 --
    omen: () => play((c) => samp(c, 'omen', { rev: 0.4, wide: 0 }) || (breath(c, 98, { to: 147, dur: 2.4, vol: 0.13 }), choir(c, [N.D3, N.F3, N.A3], { dur: 2.2, vol: 0.09, vowel: 'oo', attack: 0.4 }), [0, 1, 2].forEach((i) => tone(c, { freq: 294 * [1, 1.19, 1.5][i], dur: 0.6, type: 'triangle', vol: 0.07, at: 0.3 + i * 0.22, rev: 1 }))), 'omen', 1),
    breach: (v) => play((c) => samp(c, 'breach', { vol: v, rev: 0.4, wide: 0 }) || (boom(c, { vol: 1.1 * v, low: 26, dur: 1.8, rev: 0.8 }), noise(c, { dur: 1.4, vol: 0.34 * v, type: 'lowpass', freq: 4200, to: 180, attack: 0.02, rev: 0.6 }), [0, 1, 2, 3].forEach((i) => knock(c, i % 2 ? 'glass' : 'stone', { at: i * 0.08, vol: 0.5 * v, rate: 0.55 + i * 0.1 })), choir(c, [N.D3, N.F3, N.Bb3], { dur: 1.8, vol: 0.11 * v, vowel: 'ah', attack: 0.05 })), 'breach', 1),
    /** 몬스터의 몸짓. kind 0 골렘, 1 와이번, 2 주술사, 3 사냥개 */
    beast: (a, kind, pan, v) => at(v, (c) => {
      const own = { roar: 'roar' + kind, die: 'bdie' + kind, slam: 'slam', swipe: 'swipe', breath: 'breath', gust: 'gust', bolt: 'curse', call: 'call' }[a] || 'snap';
      if (samp(c, own, { vol: v, pan, rev: a === 'roar' || a === 'die' ? 0.4 : 0.2 })) return;
      const low = [62, 104, 147, 92][kind];
      if (a === 'roar' || a === 'die') return tone(c, { freq: low * (a === 'die' ? 1.6 : 1.3), to: low * (a === 'die' ? 0.5 : 0.9), dur: 1.1, type: 'sawtooth', cut: 900, vol: 0.2 * v, attack: 0.05, pan, rev: 0.6 }), noise(c, { dur: 1, vol: 0.24 * v, freq: low * 7, to: low * 3, q: 1.4, attack: 0.05, pan, rev: 0.5 }), a === 'die' && (boom(c, { vol: 0.8 * v, low: 30, dur: 1.2, rev: 0.6 }), dust(c, { dur: 1.6, vol: 0.35 * v, pan }));
      if (a === 'slam') return boom(c, { vol: 1.1 * v, low: 28, dur: 1.1, rev: 0.5 }), dust(c, { dur: 1.1, vol: 0.35 * v, pan }), [0, 1, 2].forEach((i) => knock(c, 'stone', { at: i * 0.05, vol: 0.7 * v, rate: 0.55 + i * 0.12, pan }));
      if (a === 'swipe') return noise(c, { dur: 0.34, vol: 0.4 * v, freq: 260, to: 1500, q: 1, attack: 0.05, pan }), knock(c, 'stone', { at: 0.08, vol: 0.4 * v, rate: 0.7, pan });
      if (a === 'breath') return noise(c, { dur: 1.1, vol: 0.42 * v, type: 'lowpass', freq: 700, to: 2600, attack: 0.08, pan, rev: 0.4 }), tone(c, { freq: 130, to: 74, dur: 1.1, type: 'sawtooth', cut: 700, vol: 0.14 * v, pan });
      if (a === 'gust') return noise(c, { dur: 0.6, vol: 0.42 * v, freq: 240, to: 1700, q: 0.8, attack: 0.04, pan, rev: 0.3 }), boom(c, { vol: 0.5 * v, dur: 0.5 });
      if (a === 'bolt') return tone(c, { freq: 660, to: 196, dur: 0.35, type: 'sawtooth', cut: 1800, vol: 0.12 * v, pan, rev: 0.6 }), noise(c, { dur: 0.3, vol: 0.2 * v, freq: 1800, to: 500, pan, rev: 0.4 });
      if (a === 'call') return choir(c, [N.D4, N.F4, N.A4], { dur: 1.1, vol: 0.12 * v, vowel: 'oo', attack: 0.08 }), knock(c, 'stone', { at: 0.1, vol: 0.5 * v, rate: 0.7, pan });
      noise(c, { dur: 0.16, vol: 0.3 * v, freq: 700, to: 2400, q: 1.6, attack: 0.02, pan }), tone(c, { freq: 190, to: 110, dur: 0.14, type: 'sawtooth', cut: 1100, vol: 0.12 * v, pan });
    }, 'beast-' + a + kind, 0.1),
    boon: (own) => play((c) => (own ? (brass(c, [N.D4, N.Fs4, N.A4], { dur: 1, vol: 0.13 }), choir(c, [N.D4, N.A4, N.D5], { dur: 1.6, vol: 0.14, attack: 0.05 }), [0, 1, 2, 3].forEach((i) => tone(c, { freq: 440 * [1, 1.25, 1.5, 2][i], dur: 0.4, type: 'triangle', vol: 0.09, at: 0.05 + i * 0.08, rev: 0.8 }))) : (brass(c, [N.D3, N.F3, N.Bb3], { dur: 0.9, vol: 0.1 }), boom(c, { vol: 0.5, dur: 0.7 }))), 'boon', 1),
    // -- 거점 --
    /** 점령: 돌이 솟는 울림에 합창. 빼앗기면 낮고 어둡다 */
    take: (own) => play((c) => {
      samp(c, 'riterise', { vol: own ? 0.75 : 0.6, rate: own ? 1.15 : 0.85, rev: 0.4, wide: 0 }) || boom(c, { vol: 0.7, low: 30, dur: 1.2, rev: 0.6 });
      own ? (brass(c, [N.D3, N.A3, N.D4], { dur: 1, vol: 0.09, at: 0.15 }), choir(c, [N.D4, N.A4, N.D5], { dur: 1.7, vol: 0.12, at: 0.15, attack: 0.1 })) : choir(c, [N.D3, N.F3, N.Bb3], { dur: 1.6, vol: 0.1, vowel: 'oo', at: 0.1, attack: 0.15 });
    }, 'take', 0.4),
    warp: (pan, v) => at(v, (c) => { samp(c, 'flash', { vol: 0.8 * v, pan, rate: 0.82, rev: 0.3 }), samp(c, 'rise', { vol: 0.7 * v, pan, at: 0.12, rev: 0.4 }) || breath(c, 262, { to: 523, dur: 0.8, vol: 0.09 * v, pan }); }, 'warp', 0.2),
    // -- 금화와 구슬 --
    gold: (big) => play((c) => samp(c, big ? 'gold1' : 'gold0', { rev: 0.08, wide: 0.08 }) || (clink(c, { base: 2500, vol: big ? 0.16 : 0.08, dur: 0.5 }), big && clink(c, { base: 3300, vol: 0.13, at: 0.07, dur: 0.6 })), big ? 'gold1' : 'gold0', 0.07),
    draw: (tier) => play((c) => {
      knock(c, 'bolt', { vol: 0.35, dur: 0.5 });
      riser(c, { dur: 0.25, vol: 0.12, from: 500, to: 3600 });
      if (tier) choir(c, tier > 1 ? [N.D4, N.A4, N.D5] : [N.D4, N.A4], { dur: tier > 1 ? 1.5 : 0.8, vol: tier > 1 ? 0.15 : 0.09, at: 0.2, attack: 0.04 });
      if (tier > 1) brass(c, [N.D4, N.Fs4, N.A4], { dur: 0.9, vol: 0.12, at: 0.2 });
    }, 'draw', 0.05),
    equip: (up) => play((c) => samp(c, 'equip', { rev: 0.12 }) ? up && choir(c, [N.D4, N.A4, N.D5], { dur: 0.9, vol: 0.08, at: 0.12, attack: 0.04 }) : (knock(c, 'bolt', { vol: 0.4, dur: 0.6 }), noise(c, { dur: 0.3, vol: 0.12, freq: 500, to: 3000, panTo: 0 }), tone(c, { freq: 440, to: up ? 880 : 660, dur: 0.35, vol: 0.13, at: 0.08, rev: 0.6 }), up && choir(c, [N.D4, N.A4, N.D5], { dur: 0.9, vol: 0.1, at: 0.15, attack: 0.04 })), 'equip', 0.05),
    merge: (l) => play((c) => samp(c, 'merge', { rev: 0.25, wide: 0 }) ? choir(c, [N.D4, N.A4, N.D5], { dur: 0.8 + l * 0.2, vol: 0.05 + l * 0.02, at: 0.28, attack: 0.03 }) : (riser(c, { dur: 0.35, vol: 0.18, from: 300, to: 5200 }), choir(c, [N.D4, N.A4, N.D5], { dur: 0.8 + l * 0.2, vol: 0.08 + l * 0.025, at: 0.28, attack: 0.03 }), boom(c, { vol: 0.4, at: 0.28, dur: 0.5 })), 'merge', 0.1),
    wave: (big, rich) => play((c) => samp(c, 'wave', { vol: big ? 1 : 0.55, rev: 0.4, wide: 0 }) ? rich && samp(c, 'gold1', { at: 0.4 }) : (brass(c, big ? [N.D3, N.A3, N.D4] : [N.D3, N.A3], { dur: big ? 0.8 : 0.5, vol: big ? 0.08 : 0.045 }), rich && clink(c, { base: 2600, vol: 0.12, at: 0.2, dur: 0.8 })), 'wave', 1),
    count: () => play((c) => { for (let i = 0; i < 3; i++) samp(c, 'count', { at: i, rev: 0.35, wide: 0 }) || (knock(c, 'stone', { at: i, vol: 0.6, rate: 1.1 }), tone(c, { freq: 220, dur: 0.2, vol: 0.14, at: i })); }),
    fight: () => play((c) => samp(c, 'fight', { rev: 0.4, wide: 0 }) || (boom(c, { vol: 0.8, dur: 0.8, rev: 0.5 }), brass(c, [N.D3, N.A3, N.D4, N.A4], { dur: 0.9, vol: 0.13 }))),
    over: (win) => play((c) => (win ? SFX.win : SFX.lose)(c)),
    no: () => kit('error'),
    select: () => kit('select'),
    tick: () => kit('tick'),
    click: () => kit('click'),
    /** 상점의 장면과 박자가 같은 원본의 소리: 주머니에서 뽑기, 되돌려 넣기, 발톱 물림 */
    scoop: (tier) => play((c) => {
      SFX.draw(c);
      if (tier) choir(c, tier > 1 ? [N.D4, N.A4, N.D5] : [N.D4, N.A4], { dur: tier > 1 ? 1.5 : 0.9, vol: tier > 1 ? 0.14 : 0.08, at: 1.02, attack: 0.05 });
      if (tier > 1) brass(c, [N.D4, N.Fs4, N.A4], { dur: 0.9, vol: 0.1, at: 1.04 });
    }, 'scoop', 0.05),
    pouch: () => kit('pouch'),
    lock: (old, up) => play((c) => (SFX[old ? 'replace' : 'place'](c), up && choir(c, [N.D4, N.A4, N.D5], { dur: 1, vol: 0.1, at: 0.7, attack: 0.05 })), 'lock', 0.05),
    cutin: () => kit('cutin'),
    card: () => kit('draw'),
    place: () => kit('replace'),
    meet: () => kit('meet'),
    summon: () => kit('summon'),
    ask: () => kit('ask'),
  };
})();
