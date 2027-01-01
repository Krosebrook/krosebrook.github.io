// Small helpers, player input, saving, and all sound (every note and effect is synthesised here).
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.random() * a.length | 0];
export const ease = t => t * t * (3 - 2 * t);
export const outBack = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- saving ---------- */
const KEY = 'hive-knight-save-1', OPT = 'hive-knight-options-1';
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export const store = {
  load() { const s = get(KEY); return s && Number.isInteger(s.area) && Array.isArray(s.bees) ? s : null; },
  save(s) { return put(KEY, s); },
  options: Object.assign({ music: 0.6, sound: 0.8, shake: true, gentle: false }, get(OPT) || {}),
  saveOptions() { put(OPT, this.options); },
};

/* ---------- input: keyboard, mouse, gamepad, touch ---------- */
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyJ: 'attack', KeyZ: 'attack', KeyK: 'swap', KeyX: 'swap', KeyE: 'swap', Space: 'dodge', KeyL: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge',
  Escape: 'pause', KeyP: 'pause',
};
export const input = {
  x: 0, z: 0, device: matchMedia('(pointer:coarse)').matches ? 'touch' : 'keys',
  held: {}, pressed: {}, stick: { x: 0, z: 0 }, pad: {}, onDevice: null, bot: null,
  press(a) { this.held[a] = true; this.pressed[a] = 0.2; },
  release(a) { this.held[a] = false; },
  take(a) { if (this.pressed[a] > 0) { this.pressed[a] = 0; return true; } return false; },
  clear() { this.held = {}; this.pressed = {}; this.stick.x = this.stick.z = 0; },
  use(d) { if (this.device !== d) { this.device = d; this.onDevice?.(d); } },
  poll(dt) {
    for (const k in this.pressed) this.pressed[k] -= dt;
    let x = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0), z = (this.held.down ? 1 : 0) - (this.held.up ? 1 : 0);
    if (this.stick.x || this.stick.z) { x = this.stick.x; z = this.stick.z; }
    let pad = null;
    try { pad = [...navigator.getGamepads()].find(p => p && p.connected); } catch { /* the frame may refuse gamepads */ }
    if (pad) {
      const ax = pad.axes[0] || 0, az = pad.axes[1] || 0, b = i => !!pad.buttons[i]?.pressed;
      if (Math.hypot(ax, az) > 0.22) { x = ax; z = az; this.use('pad'); }
      if (b(12)) z = -1; if (b(13)) z = 1; if (b(14)) x = -1; if (b(15)) x = 1;
      const now = { attack: b(2) || b(7), swap: b(3) || b(5) || b(4), dodge: b(0) || b(1), pause: b(9), ok: b(0) };
      for (const k in now) if (now[k] !== !!this.pad[k]) { if (now[k]) { this.press(k); this.use('pad'); } else this.release(k); }
      this.pad = now;
    }
    if (this.bot) { const m = this.bot; x = m.x; z = m.z; }
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    this.x = x; this.z = z;
  },
  label(a) {
    return ({ keys: { move: 'W A S D', attack: 'J', swap: 'K', dodge: 'Space' }, pad: { move: 'the left stick', attack: 'X', swap: 'Y', dodge: 'A' }, touch: { move: 'the left pad', attack: 'Strike', swap: 'Switch', dodge: 'Dodge' } })[this.device][a];
  },
  bind(canvas) {
    addEventListener('keydown', e => { const a = KEYS[e.code]; if (!a || e.ctrlKey || e.metaKey || e.altKey) return; if (e.target.matches?.('input,select')) return; if (!(e.code === 'Space' && e.target.matches?.('button'))) e.preventDefault(); this.use('keys'); if (!e.repeat) this.press(a); });
    addEventListener('keyup', e => { const a = KEYS[e.code]; if (a) this.release(a); });
    canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; this.use('keys'); this.press(e.button === 2 ? 'swap' : 'attack'); });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse') { this.release('attack'); this.release('swap'); } });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', () => this.clear());
  },
};

/* ---------- sound ---------- */
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const freq = n => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return 440 * 2 ** ((NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (m[3] - 4) * 12 - 9) / 12); };
// A tune is "note:beats" tokens. "-" rests. Written for this game.
const line = s => s.trim().split(/\s+/).map(t => { const [n, b] = t.split(':'); return { f: n === '-' ? 0 : freq(n), b: +b || 1 }; });
const TUNES = {
  beds: { bpm: 126, meter: 3,
    lead: line('D5:2 F#5:1 A5:2 F#5:1 G5:1 F#5:1 E5:1 D5:3 E5:2 G5:1 B5:2 A5:1 F#5:1 G5:1 E5:1 A4:3 D5:2 F#5:1 A5:2 B5:1 A5:1 G5:1 F#5:1 B4:3 G4:1 B4:1 D5:1 E5:1 F#5:1 G5:1 F#5:2 E5:1 D5:3 -:3 A5:1 G5:1 F#5:1 E5:3 -:3 G5:1 F#5:1 E5:1 D5:3 -:3 B5:1 A5:1 G5:1 F#5:2 D5:1 E5:3 A4:3'),
    bass: line('D3:3 D3:3 G2:3 D3:3 E3:3 G2:3 A2:3 A2:3 D3:3 F#2:3 G2:3 B2:3 G2:3 E3:3 A2:3 D3:3 D3:3 F#2:3 G2:3 A2:3 E3:3 A2:3 B2:3 G2:3 G2:3 D3:3 E3:3 A2:3'),
    pad: ['D4 F#4 A4', 'D4 G4 B4', 'C#4 E4 A4', 'D4 F#4 B4'] },
  glass: { bpm: 100, meter: 4,
    lead: line('E5:1.5 G5:.5 B5:2 A5:1 F#5:1 D5:2 E5:1.5 F#5:.5 G5:1 E5:1 C#5:4 B4:1 E5:1 G5:2 F#5:1.5 E5:.5 D5:2 G5:1 F#5:1 E5:1 B4:1 E5:4 -:2 B5:1 C#6:1 D6:2 B5:2 A5:1 G5:1 F#5:2 -:2 G5:1 F#5:1 E5:2 C#5:2 B4:4'),
    bass: line('E2:2 B2:2 D3:2 A2:2 C3:2 G2:2 A2:4 E2:2 B2:2 D3:2 A2:2 C3:2 B2:2 E2:4 G2:4 G2:2 B2:2 D3:4 D3:2 A2:2 A2:4 E2:4'),
    pad: ['E4 G4 B4', 'D4 F#4 A4', 'C#4 E4 A4', 'E4 G4 B4'] },
  nest: { bpm: 116, meter: 4,
    lead: line('C#5:1 -:.5 C#5:.5 D5:1 C#5:1 B4:1 G#4:1 A4:2 C#5:1 -:.5 C#5:.5 E5:1 D5:1 C#5:2 -:2 F#5:1.5 E5:.5 D5:1 C#5:1 D5:1 B4:1 G#4:2 A4:1 B4:1 C#5:1 F5:1 F#5:4 -:4 A5:1.5 G#5:.5 F#5:2 E5:1 D5:1 C#5:2 D5:1 C#5:1 B4:1 G#4:1 F#4:4'),
    bass: line('F#2:1 F#2:1 C#3:1 F#2:1 D2:1 D2:1 A2:1 D2:1 F#2:1 F#2:1 C#3:1 F#2:1 C#3:1 C#3:1 G#2:1 C#3:1 D2:1 D2:1 A2:1 D2:1 B2:1 B2:1 F#2:1 B2:1 C#3:1 C#3:1 G#2:1 C#3:1 F#2:4'),
    pad: ['F#4 A4 C#5', 'D4 F#4 A4', 'C#4 F4 G#4', 'B3 D4 F#4'] },
  boss: { bpm: 152, meter: 4,
    lead: line('D5:1 D5:.5 F5:.5 E5:1 C#5:1 D5:1 A4:1 Bb4:2 G5:1 G5:.5 Bb5:.5 A5:1 F5:1 E5:2 C#5:2 D5:.5 E5:.5 F5:1 A5:1 G5:1 F5:1 E5:1 D5:1 C#5:1 Bb5:1.5 A5:.5 G5:1 E5:1 F5:1 C#5:1 D5:2'),
    bass: line('D2:.5 D2:.5 D3:.5 D2:.5 D2:.5 D2:.5 C#3:.5 D2:.5 Bb2:.5 Bb2:.5 Bb2:.5 A2:.5 Bb2:.5 Bb2:.5 D3:.5 Bb2:.5 G2:.5 G2:.5 G3:.5 G2:.5 G2:.5 G2:.5 F3:.5 G2:.5 A2:.5 A2:.5 A3:.5 A2:.5 A2:.5 A2:.5 G3:.5 A2:.5'),
    pad: ['D4 F4 A4', 'D4 F4 Bb4', 'D4 G4 Bb4', 'C#4 E4 A4'] },
  end: { bpm: 92, meter: 3,
    lead: line('D5:1 F#5:1 A5:1 D6:3 C#6:1 B5:1 A5:1 F#5:3 G5:1 A5:1 B5:1 A5:2 F#5:1 E5:3 -:3 D5:1 F#5:1 A5:1 D6:2 E6:1 F#6:2 E6:1 D6:3 B5:1 A5:1 G5:1 F#5:2 E5:1 D5:3 -:3'),
    bass: line('D3:3 G2:3 E3:3 D3:3 G2:3 D3:3 A2:3 A2:3 D3:3 B2:3 A2:3 G2:3 E3:3 A2:3 D3:3 D3:3'), pad: ['D4 F#4 A4', 'D4 G4 B4', 'C#4 E4 A4'] },
};
export const audio = {
  ctx: null, tune: null, heat: 0, last: {},
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { this.ctx = new C(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); comp.connect(c.destination);
    this.mus = c.createGain(); this.sfxG = c.createGain(); this.mus.connect(comp); this.sfxG.connect(comp);
    const d = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); d.delayTime.value = 0.27; fb.gain.value = 0.3; wet.gain.value = 0.22;
    this.echo = d; d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(this.mus);
    const n = c.createBuffer(1, c.sampleRate, c.sampleRate), a = n.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; this.noise = n;
    this.levels(); setInterval(() => this.tick(), 60);
  },
  levels() { if (!this.ctx) return; this.mus.gain.value = store.options.music * 0.5; this.sfxG.gain.value = store.options.sound * 0.8; },
  mute(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); },
  play(name) { if (this.tune === name) return; this.tune = name; this.seq = null; },
  tick() {
    const c = this.ctx; if (!c || !this.tune || c.state !== 'running') return;
    const T = TUNES[this.tune], q = 60 / T.bpm;
    if (!this.seq) this.seq = { l: 0, lt: c.currentTime + 0.1, b: 0, bt: c.currentTime + 0.1, beat: 0, dt: c.currentTime + 0.1 };
    const s = this.seq, end = c.currentTime + 0.25;
    if (s.dt < c.currentTime - 1) { this.seq = null; return; }
    while (s.lt < end) { const n = T.lead[s.l++ % T.lead.length]; if (n.f) this.pluck(n.f, s.lt, n.b * q, 0.2); s.lt += n.b * q; }
    while (s.bt < end) { const n = T.bass[s.b++ % T.bass.length]; if (n.f) this.tone(this.mus, 'triangle', n.f, s.bt, Math.min(n.b * q, 0.7), 0.3); s.bt += n.b * q; }
    while (s.dt < end) {
      const b = s.beat++, bar = Math.floor(b / T.meter), on = b % T.meter;
      if (on === 0 && bar % 2 === 0) for (const p of T.pad[(bar >> 1) % T.pad.length].split(' ')) this.soft(freq(p), s.dt, q * T.meter * 2);
      if (on !== 0) this.hiss(this.mus, s.dt, 0.03, 6000, 0.05);
      if (this.heat || this.tune === 'boss') { if (on === 0 || (T.meter === 4 && on === 2)) this.drum(s.dt, 0.5); else this.hiss(this.mus, s.dt, 0.09, 1800, 0.16); this.hiss(this.mus, s.dt + q / 2, 0.03, 7000, 0.07); }
      s.dt += q;
    }
  },
  env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  tone(out, type, f, t, d, v, f2) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); this.env(g, t, 0.006, d, v); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05); return g; },
  pluck(f, t, d, v) { const g = this.tone(this.mus, 'sine', f, t, Math.min(d + 0.35, 1.4), v); g.connect(this.echo); this.tone(this.mus, 'sine', f * 3, t, 0.12, v * 0.3); this.tone(this.mus, 'triangle', f, t, 0.3, v * 0.4); },
  soft(f, t, d) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + d * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + d); },
  hiss(out, t, d, f, v, q = 1) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; this.env(g, t, 0.003, d, v); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05); },
  drum(t, v) { this.tone(this.mus, 'sine', 130, t, 0.18, v, 45); },
  sfx(name, p = 1) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime; if (t - (this.last[name] || 0) < 0.035) return; this.last[name] = t;
    const o = this.sfxG, k = rand(0.94, 1.06) * p, T = (ty, f, d, v, f2, w = 0) => this.tone(o, ty, f * k, t + w, d, v, f2 && f2 * k), N = (d, f, v, w = 0, q) => this.hiss(o, t + w, d, f * k, v, q);
    switch (name) {
      case 'swing': N(0.12, 700, 0.5); break;
      case 'slam': T('sine', 150, 0.3, 0.8, 38); N(0.18, 350, 0.9); break;
      case 'hit': T('square', 190, 0.08, 0.22, 90); N(0.07, 1300, 0.6); break;
      case 'smash': T('sine', 200, 0.22, 0.7, 50); N(0.14, 900, 0.9); T('triangle', 520, 0.1, 0.25, 180); break;
      case 'clank': T('square', 920, 0.09, 0.12); T('triangle', 1380, 0.16, 0.25); N(0.05, 4000, 0.4); break;
      case 'tink': T('triangle', 2100, 0.12, 0.25); T('sine', 3100, 0.08, 0.15); break;
      case 'crack': N(0.2, 2400, 0.9); T('square', 420, 0.12, 0.2, 120); T('triangle', 1500, 0.2, 0.2, 700); break;
      case 'whip': N(0.09, 2600, 0.45, 0, 2); T('sine', 420, 0.12, 0.25, 900); break;
      case 'stick': T('sine', 260, 0.14, 0.5, 520); N(0.08, 500, 0.4); break;
      case 'swap': T('triangle', 660, 0.07, 0.28); T('triangle', 990, 0.1, 0.25, 0, 0.05); break;
      case 'dodge': N(0.18, 1100, 0.45, 0, 0.7); break;
      case 'swingrope': T('sine', 300, 0.55, 0.3, 700); N(0.5, 900, 0.25); break;
      case 'hurt': T('sawtooth', 330, 0.22, 0.25, 110); T('sine', 160, 0.2, 0.5, 60); break;
      case 'tell': T('triangle', 1180, 0.09, 0.22); T('triangle', 1180, 0.1, 0.22, 0, 0.1); break;
      case 'bigtell': T('sawtooth', 110, 0.45, 0.22, 200); T('triangle', 880, 0.12, 0.25); break;
      case 'poof': N(0.2, 600, 0.5); T('sine', 420, 0.16, 0.3, 120); break;
      case 'honey': T('sine', 880, 0.1, 0.28); T('sine', 1320, 0.16, 0.25, 0, 0.07); break;
      case 'switch': T('triangle', 523, 0.12, 0.3); T('triangle', 784, 0.2, 0.3, 0, 0.09); break;
      case 'wrong': T('triangle', 300, 0.14, 0.3); T('triangle', 220, 0.22, 0.3, 0, 0.12); break;
      case 'tock': T('square', 1300, 0.03, 0.08); break;
      case 'gate': N(0.45, 300, 0.7); T('sine', 90, 0.4, 0.4, 180); break;
      case 'bee': [659, 784, 988, 1319].forEach((f, i) => T('triangle', f, 0.3, 0.26, 0, i * 0.08)); break;
      case 'jar': [784, 988, 1175, 1568].forEach((f, i) => T('sine', f, 0.35, 0.24, 0, i * 0.07)); break;
      case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => T('triangle', f, 0.45, 0.3, 0, i * 0.13)); break;
      case 'roar': T('sawtooth', 95, 0.8, 0.4, 55); T('sawtooth', 142, 0.7, 0.25, 70); N(0.7, 420, 0.6); break;
      case 'shoot': T('triangle', 900, 0.12, 0.25, 380); break;
      case 'die': [440, 349, 294, 220].forEach((f, i) => T('triangle', f, 0.4, 0.3, 0, i * 0.17)); break;
      case 'ui': T('triangle', 700, 0.06, 0.2); break;
    }
  },
};
