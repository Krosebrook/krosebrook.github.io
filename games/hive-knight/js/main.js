// The game itself: the world, Bramble, rooms, puzzles, screens and the main loop.
import * as THREE from 'three';
import { TAU, clamp, lerp, damp, dist, angTo, angDiff, rand, pick, ease, outBack, store, input, audio } from './core.js';
import { HAMMER, WHIP, THEMES, FX, buildFloor, buildBridge, scatter, makeGate, makeBramble, makeBee, beeTints, props, piece, flash, glow, signs, time, deepTexture } from './look.js';
import { AREAS, BEES, layout } from './levels.js';
import { Foe } from './foes.js';
import { makeBoss } from './bosses.js';

const $ = id => document.getElementById(id), canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const coarse = matchMedia('(pointer:coarse)').matches; let ratio = Math.min(devicePixelRatio || 1, coarse ? 1.75 : 2);
renderer.setPixelRatio(ratio); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(); scene.fog = new THREE.Fog(0xffffff, 30, 80);
const cam = new THREE.PerspectiveCamera(34, 1, 1, 140), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(); scene.add(hemi, sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); sun.shadow.normalBias = 0.04; Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 5, far: 60 });
const deepMat = new THREE.MeshBasicMaterial({ map: deepTexture() }), deep = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), deepMat); deep.rotation.x = -Math.PI / 2; deep.position.y = -9; scene.add(deep);
const fx = new FX(scene);
const motes = (() => { const n = 90, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = rand(-18, 18); p[i * 3 + 1] = rand(0, 7); p[i * 3 + 2] = rand(-14, 14); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, transparent: true, opacity: 0.85, depthWrite: false })); m.frustumCulled = false; scene.add(m); return m; })();

/* ---------- shared game state ---------- */
const G = {
  world: null, fx, player: null, foes: [], targets: [], solids: [], shots: [], lobs: [], drops: [], bees: [], flying: [], rooms: [], links: [], hooks: [], tokens: 0, maxTokens: 2, foeSpeed: 1, mode: 'title', t: 0, slow: 1, slowT: 0, stopT: 0, shakeV: 0,
  save: null, area: 0, cur: 0, fight: false, boss: null,
  has(b) { return this.save.bees.includes(b); },
  sfx: (n, p) => audio.sfx(n, p),
  shake(v) { if (store.options.shake) this.shakeV = Math.max(this.shakeV, v); },
  stop(t) { this.stopT = Math.max(this.stopT, t); },
  clampTo(x, z, m, room, fall) { return nearest(room ? [room.main, ...room.islets] : this.walk, x, z, m); },
  pushOut(x, z, r, skip) { let hit = null; for (const s of this.solids) { if (s === skip || s.off) continue; const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), q = s.r + r; if (d < q) { const k = d || 0.01; x = s.x + dx / k * q; z = s.z + dz / k * q; hit = { x, z }; } } return hit; },
  shoot(x, z, a, v) { let s = this.shots.find(q => !q.on); if (!s) { s = { m: piece('shot', () => [[new THREE.ConeGeometry(0.14, 0.85, 7), 0xfff3d6, [0, 0, 0.1], [Math.PI / 2, 0, 0]], [new THREE.SphereGeometry(0.17, 8, 6), 0xff5a3d, [0, 0, -0.3]]], { w: 0.04 }) }; this.shots.push(s); } this.world.add(s.m); Object.assign(s, { on: true, x: x + Math.sin(a) * 0.8, z: z + Math.cos(a) * 0.8, a, v, t: 1.6, mine: false }); s.m.visible = true; this.sfx('shoot'); },
  lob(x, y, z, tx, tz, dur, r, color) { let s = this.lobs.find(q => !q.on); if (!s) { s = { m: new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), new THREE.MeshBasicMaterial()) }; this.lobs.push(s); } this.world.add(s.m); s.m.material.color.set(color); s.m.visible = true; Object.assign(s, { on: true, x, y, z, tx, tz, t: 0, dur, r, color }); },
  hurtPlayer(n, x, z) { return player.hurt(n, x, z); },
  throwShield(f) { this.flying.push({ m: f.m.shield.clone(), x: f.x, y: 1, z: f.z, vx: rand(-6, 6), vy: 9, vz: rand(-6, 6), t: 1.2 }); const q = this.flying.at(-1); q.m.visible = true; this.world.add(q.m); },
  foeDown(f, fell) { if (fell) this.fx.spark(f.x, 0, f.z, [0xffffff], 6); if (rand() < (this.has('dew') ? 0.34 : 0.17) + (player.hp <= 1 ? 0.2 : 0)) this.drop(fell ? player.x + 1 : f.x, fell ? player.z : f.z); },
  drop(x, z) { const p = props.drop(), gl = glow(0xffb11f, 1.6, 0.6); p.root.add(gl); this.world.add(p.root); const c = this.clampTo(x, z, 0.6, this.rooms[this.cur]) || { x, z }; this.drops.push({ m: p.root, x: c.x, z: c.z, t: 0 }); },
  summon(list, zone) { const r = this.rooms[this.cur], c = zone || r; for (const [k, x, z] of list) this.foes.push(new Foe(this, k, c.x + x, c.z + z, r, 0.2)); },
  openHooks(r) { this.hooks.forEach(h => { if (h.room === r) h.force = true; }); }, closeHooks(r) { this.hooks.forEach(h => { if (h.room === r) h.force = false; }); },
  say(s, t = 0) { say(s, t); }, bossHp(f) { $('bossfill').style.width = Math.max(0, f * 100) + '%'; },
  bossDown(b) { bossDown(b); },
};
function nearest(shapes, x, z, m) {
  let best = null, bd = 1e9;
  for (const s of shapes) { let px, pz; if (s[0] === 'c') { const dx = x - s[1], dz = z - s[2], d = Math.hypot(dx, dz), r = s[3] - m; if (d <= r) return null; px = s[1] + dx / d * r; pz = s[2] + dz / d * r; } else { px = clamp(x, s[1] - s[3] + m, s[1] + s[3] - m); pz = clamp(z, s[2] - s[4] + m, s[2] + s[4] - m); if (px === x && pz === z) return null; } const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = { x: px, z: pz }; } }
  return best;
}
const inside = (s, x, z, m = 0) => !nearest([s], x, z, m);

/* ---------- Bramble ---------- */
const player = G.player = {
  x: 0, z: 0, y: 0, vx: 0, vz: 0, a: 0, hp: 4, form: 'hammer', st: 'free', t: 0, inv: 0, cool: 0, combo: 0, comboT: 0, run: 0, m: makeBramble(), pop: 0, blinkT: 0, kx: 0, kz: 0, happy: 0,
  get max() { return 4 + ['clover', 'bumble', 'royal'].filter(b => G.has(b)).length; },
  get whipR() { return G.has('taffy') ? 8.2 : 6.9; },
  hurt(n, x, z) {
    if (this.inv > 0 || this.dead || this.st === 'swing' || this.st === 'dodge' || G.mode !== 'play' || G.calm) return false;
    if (store.options.gentle && (this.soft = !this.soft)) { this.inv = 0.8; G.sfx('tink'); fx.spark(this.x, 1, this.z, 0xffffff, 8); return true; }
    if (G.has('shelly') && G.shell) { G.shell = false; this.inv = 0.9; G.sfx('crack'); fx.spark(this.x, 1, this.z, [0xffe27a, 0xffffff], 24, { v: 6 }); return true; }
    this.hp -= n; this.inv = 1.15; this.st = 'hurt'; this.t = 0.26; fx.ropeOff(); const a = Math.atan2(this.x - x, this.z - z); this.kx = Math.sin(a) * 9; this.kz = Math.cos(a) * 9; G.sfx('hurt'); G.shake(0.45); G.stop(0.07); flash(this.m.root, true); this.fl = 0.1; fx.spark(this.x, 1, this.z, [0xffb11f, 0xd92b4b, 0xffffff], 16, { v: 6 });
    $('hurt').animate([{ opacity: 0.9 }, { opacity: 0 }], 450); if (G.carry) { G.carry = null; G.sfx('poof'); say('The ember went out. Whip another one', 3); }
    if (this.hp <= 0) { if (G.has('sunny') && !G.caught) { G.caught = true; this.hp = 2; this.inv = 2.5; G.sfx('bee'); say('Sunny caught you', 2.5); } else this.die(); } hud(); return true;
  },
  die() { this.dead = true; this.st = 'dead'; this.t = 0; G.save.falls++; persist(); G.sfx('die'); G.slow = 0.35; G.slowT = 0.8; audio.heat = 0; setTimeout(() => fade(() => { loadArea(G.area, G.save.room); }, 'Bramble gets back up'), 1300); },
  swap() { this.form = this.form === 'hammer' ? 'whip' : 'hammer'; this.pop = 1; G.sfx('swap', this.form === 'whip' ? 1.2 : 0.85); fx.spark(this.x + Math.sin(this.a + 1) * 0.6, 1.2, this.z + Math.cos(this.a + 1) * 0.6, this.form === 'whip' ? [WHIP, 0xffffff] : [HAMMER, 0xffe27a], 9, { v: 3, s: 0.1 }); if (this.st === 'attack' && this.hitDone) { this.st = 'free'; fx.ropeOff(); } this.combo = 0; hud(); },
  aim(range) {
    const want = this.form, mv = Math.hypot(input.x, input.z) > 0.3, base = mv ? Math.atan2(input.x, input.z) : this.a; let best = null, bs = 1e9;
    const list = [...G.foes, ...G.targets, ...G.hooks];
    for (const o of list) { if (!o.active) continue; const d = dist(this, o) - (o.r || 0.5); if (d > range) continue; const da = Math.abs(angDiff(base, angTo(this, o))); if (da > (mv ? 1.15 : d < 1.5 ? 3.2 : 1.9)) continue; const w = o.wants; let s = d + da * (mv ? 4 : 2.2); if (w === want) s -= 2.2; else if (w) s += want === 'whip' ? 3 : 2; if (o.isFoe) s -= 1.5; if (o.minorTarget) s += 4; if (s < bs) { bs = s; best = o; } }
    return best;
  },
  attack() {
    const whip = this.form === 'whip'; this.target = this.aim(whip ? this.whipR : 3.1); if (this.target) this.a = angTo(this, this.target); else if (Math.hypot(input.x, input.z) > 0.3) this.a = Math.atan2(input.x, input.z);
    this.st = 'attack'; this.hitDone = false; this.at = 0; this.lunge = 0;
    if (whip) { this.kind = 'whip'; this.hitAt = 0.08; this.end = 0.3; G.sfx('whip'); }
    else { this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0; this.kind = ['l', 'r', 'slam'][this.combo]; this.hitAt = this.combo === 2 ? 0.2 : 0.1; this.end = this.combo === 2 ? 0.52 : 0.31; const d = this.target ? dist(this, this.target) - (this.target.r || 0.5) : 2; this.lunge = clamp(d - 0.8, 0, 2) * 5; G.sfx('swing', this.combo === 2 ? 0.75 : 1); if (this.combo < 2) fx.arc(this.x, 0.85, this.z, this.a, 2.7, 1.45, this.combo ? -1 : 1, HAMMER); }
  },
  strike() {
    this.hitDone = true;
    if (this.kind === 'whip') { const t = this.target; if (t?.active && dist(this, t) < this.whipR + 2) { this.rope = { t: 0.2, o: t }; const r = t.hit('whip', 1, angTo(this, t)); if (r === 'hit') G.stop(0.025); } else { this.rope = { t: 0.14, o: { x: this.x + Math.sin(this.a) * this.whipR * 0.8, z: this.z + Math.cos(this.a) * this.whipR * 0.8, y: 0 } }; } return; }
    const slam = this.kind === 'slam', R = slam ? 2.3 + (G.has('dozer') ? 0.8 : 0) : 2.45, cx = slam ? this.x + Math.sin(this.a) * 1.4 : this.x, cz = slam ? this.z + Math.cos(this.a) * 1.4 : this.z, dmg = slam ? 3 + (G.has('ember') ? 1 : 0) : 2; let n = 0;
    for (const o of [...G.foes, ...G.targets]) { if (!o.active) continue; const d = Math.hypot(o.x - cx, o.z - cz); if (d > R + (o.r || 0.5)) continue; if (!slam && d > 0.9 && Math.abs(angDiff(this.a, angTo(this, o))) > 1.35) continue; if (o.hit('hammer', dmg, dist(this, o) > 0.3 ? angTo(this, o) : this.a, slam ? 1.35 : 1)) n++; }
    for (const s of G.shots) if (s.on && !s.mine && dist(this, s) < 3) { s.mine = true; s.a += Math.PI; s.v = 18; s.t = 1; G.sfx('tink'); fx.spark(s.x, 1, s.z, 0xffffff, 6); n++; }
    if (slam) { G.sfx('slam'); G.shake(n ? 0.35 : 0.2); fx.tele('wave', { x: cx, z: cz, r: R + 0.4, dur: 0.22, c: HAMMER }); fx.spark(cx, 0.15, cz, [0xffb11f, 0xf0e0c0], 14, { v: 7, up: 4, s: 0.15 }); }
    if (n) { G.stop(slam ? 0.07 : 0.045); G.shake(0.15); }
  },
  swingTo(h) { const toB = Math.hypot(this.x - h.a[0], this.z - h.a[1]) < Math.hypot(this.x - h.b[0], this.z - h.b[1]), e = toB ? h.b : h.a; this.st = 'swing'; this.t = 0; this.from = { x: this.x, z: this.z }; this.to = { x: e[0], z: e[1] }; this.hook = h; this.rope = null; this.a = Math.atan2(e[0] - this.x, e[1] - this.z); G.sfx('swingrope'); },
  update(dt) {
    const m = this.m; this.inv -= dt; this.cool -= dt; this.comboT -= dt; this.pop = damp(this.pop, 0, 9, dt); this.t += this.st === 'dead' || this.st === 'swing' ? dt : -dt; this.happy -= dt;
    if (this.fl > 0) { this.fl -= dt; if (this.fl <= 0) flash(m.root, false); }
    const play = G.mode === 'play' && !this.dead && !G.freeze, ix = play ? input.x : 0, iz = play ? input.z : 0, mag = Math.hypot(ix, iz), top = G.has('blitz') ? 7.7 : 6.7; let sp = 0;
    if (play) {
      if (input.take('swap') && this.st !== 'swing') this.swap();
      if (input.pressed.dodge > 0 && this.cool <= 0 && (this.st === 'free' || this.st === 'attack')) { input.take('dodge'); this.st = 'dodge'; this.t = 0.27; this.da = mag > 0.2 ? Math.atan2(ix, iz) : this.a; this.a = this.da; this.cool = G.has('zip') ? 0.38 : 0.6; fx.ropeOff(); this.rope = null; G.sfx('dodge'); fx.spark(this.x, 0.2, this.z, 0xffffff, 8, { v: 3, up: 2, s: 0.16 }); }
      if (this.st === 'free' && (input.pressed.attack > 0 || input.held.attack)) { input.take('attack'); this.attack(); }
    }
    let tx = 0, tz = 0;
    if (this.st === 'free') { sp = top * mag; if (mag > 0.1) { this.a += clamp(angDiff(this.a, Math.atan2(ix, iz)), -16 * dt, 16 * dt); tx = ix * top; tz = iz * top; } }
    else if (this.st === 'attack') { this.at += dt; const k = this.kind === 'whip' ? 0.55 : 0.25; tx = ix * top * k; tz = iz * top * k; if (!this.hitDone) { tx += Math.sin(this.a) * this.lunge; tz += Math.cos(this.a) * this.lunge; if (this.at >= this.hitAt) this.strike(); } if (this.st === 'attack' && this.at >= this.end) { this.st = 'free'; this.comboT = 0.4; } }
    else if (this.st === 'dodge') { const v = 17 * clamp(this.t / 0.27 + 0.25, 0.3, 1); tx = Math.sin(this.da) * v; tz = Math.cos(this.da) * v; this.vx = tx; this.vz = tz; if (this.t <= 0) this.st = 'free'; }
    else if (this.st === 'hurt') { if (this.t <= 0) this.st = 'free'; }
    if (this.st === 'swing') {
      const q = clamp(this.t / 0.62, 0, 1), e = ease(q); this.x = lerp(this.from.x, this.to.x, e); this.z = lerp(this.from.z, this.to.z, e); this.y = Math.sin(q * Math.PI) * 2.1; this.vx = this.vz = 0; const h = this.hook; fx.rope2({ x: this.x, y: this.y + 1.5, z: this.z }, { x: h.x, y: 1.5, z: h.z }, 0.1, 0);
      if (q >= 1) { this.y = 0; this.st = 'free'; fx.ropeOff(); G.sfx('tock'); fx.spark(this.x, 0.1, this.z, [0xffffff, 0xf0e0c0], 10, { v: 4, up: 2 }); }
    } else {
      this.vx = damp(this.vx, tx, 18, dt); this.vz = damp(this.vz, tz, 18, dt); this.kx = damp(this.kx, 0, 8, dt); this.kz = damp(this.kz, 0, 8, dt); this.x += (this.vx + this.kx) * dt; this.z += (this.vz + this.kz) * dt;
      for (const f of G.foes) if (f.active && !f.isBoss && !f.airborne && this.st !== 'dodge') { const d = dist(this, f), q = f.r * 0.7 + 0.35; if (d < q && d > 0.01) { this.x += (this.x - f.x) / d * (q - d); this.z += (this.z - f.z) / d * (q - d); } }
      const e = G.pushOut(this.x, this.z, 0.38); if (e) { this.x = e.x; this.z = e.z; } const c = nearest(G.walk, this.x, this.z, 0.5); if (c) { this.x = c.x; this.z = c.z; }
      if (this.rope) { this.rope.t -= dt; const o = this.rope.o; fx.rope2({ x: this.x + Math.sin(this.a + 0.5) * 0.9, y: 1.25, z: this.z + Math.cos(this.a + 0.5) * 0.9 }, { x: o.x, y: (o.y || 0) + (o.ropeY || 0.7), z: o.z }, 0.35 * Math.max(0, this.rope.t) * 5, G.t * 20); if (this.rope.t <= 0) { this.rope = null; fx.ropeOff(); } }
    }
    this.pose(dt, sp);
  },
  pose(dt, sp) {
    const m = this.m, mv = Math.hypot(this.vx, this.vz), run = this.st === 'free' ? clamp(mv / 6, 0, 1.2) : 0; this.run += mv * dt * 1.9; const s = Math.sin(this.run), t = G.t, idle = Math.sin(t * 2.6) * 0.02;
    m.root.position.set(this.x, this.y, this.z); m.root.rotation.y = this.a; m.root.visible = !(this.inv > 0 && this.inv < 1.1 && !this.dead && this.st !== 'dodge' && Math.floor(this.inv * 16) % 2 === 0 && G.mode === 'play');
    let up = [run * 0.18, 0, s * run * 0.06], aR = [-0.25 - s * run * 0.5, 0, 0.35], aL = [s * run * 0.9, 0, -0.25], wp = [0.5, 0, -0.3], by = Math.abs(s) * run * 0.13, br = [0, 0, 0], k = 16;
    if (this.st === 'attack') { const q = this.at, h = this.hitAt; k = 45;
      if (this.kind === 'l' || this.kind === 'r') { const d = this.kind === 'l' ? 1 : -1, w = q < h * 0.7 ? -1.1 : 1.2; up = [0.15, w * d * 0.9, 0]; aR = [-1.5, w * d * 0.35, 0.1]; wp = [1.4, 0, 0]; aL = [-0.9, 0, -0.5]; }
      else if (this.kind === 'slam') { const w = q < h * 0.8; up = w ? [-0.35, 0, 0] : [0.55, 0, 0]; aR = w ? [-3.0, 0, 0] : [-1.0, 0, 0]; aL = w ? [-2.7, 0, 0.2] : [-0.9, 0, 0.3]; wp = [w ? 0.2 : 1.25, 0, 0]; by = w ? 0.35 : 0; }
      else { const w = q < h * 0.6; up = [w ? -0.1 : 0.2, w ? 0.5 : -0.35, 0]; aR = [w ? -2.4 : -1.45, 0, 0.1]; wp = [w ? 0.2 : 1.35, 0, 0]; } }
    if (this.st === 'dodge') { k = 60; br = [(1 - this.t / 0.27) * TAU, 0, 0]; by = 0.35; up = [0.5, 0, 0]; }
    if (this.st === 'swing') { aR = [-2.9, 0, 0]; wp = [0.2, 0, 0]; up = [0.25, 0, 0]; }
    if (this.st === 'hurt') { up = [-0.45, 0, 0.1]; aL = [-0.6, 0, -1.2]; aR = [-0.6, 0, 1.2]; }
    if (this.dead) { br = [-1.45, 0, 0]; by = 0.25; k = 7; }
    if (this.happy > 9) this.a = damp(this.a, 0, 6, dt); if (this.happy > 0) { by = Math.abs(Math.sin(t * 9)) * 0.45; aR = [-2.9, 0, 0.3]; aL = [-2.9, 0, -0.3]; wp = [0, 0, 0]; }
    const go = (o, r) => { o.rotation.x = damp(o.rotation.x, r[0], k, dt); o.rotation.y = damp(o.rotation.y, r[1], k, dt); o.rotation.z = damp(o.rotation.z, r[2], k, dt); };
    go(m.upper, up); go(m.armR, aR); go(m.armL, aL); go(m.weapon, wp); if (this.st === 'dodge') m.body.rotation.x = br[0]; else { if (m.body.rotation.x > 3) m.body.rotation.x -= TAU; go(m.body, br); }
    m.body.position.y = damp(m.body.position.y, by, 25, dt); m.legL.rotation.x = s * run * 1.0; m.legR.rotation.x = -s * run * 1.0; m.head.position.y = 0.62 + idle; m.head.rotation.x = damp(m.head.rotation.x, -up[0] * 0.6 - 0.1, 12, dt); m.cape.rotation.x = damp(m.cape.rotation.x, 0.12 + run * 0.75 + (this.st === 'dodge' ? 0.5 : 0) + Math.sin(t * 5) * 0.04, 9, dt);
    const h = this.form === 'hammer'; m.hammer.visible = h; m.whip.visible = !h; const ps = 1 + this.pop * 0.9; m.hammer.scale.setScalar(ps); m.whip.scale.setScalar(ps);
    const shut = this.dead || this.happy > 0 || this.st === 'hurt' ? 0.15 : t % 3.4 < 0.1 ? 0.1 : 1; m.eyes.scale.y = shut; m.mouth.scale.setScalar(this.happy > 0 ? 1.7 : 1);
  },
};
scene.add(player.m.root);

const trail = []; // where Bramble has just been, so the bees can follow in a line

/* ---------- building an area ---------- */
function loadArea(ai, ri) {
  if (G.world) { scene.remove(G.world); G.world.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) o.geometry.dispose(); }); }
  fx.clear(); const area = AREAS[ai], th = THEMES[area.key], L = layout(area); G.jars = []; G.world = new THREE.Group(); scene.add(G.world);
  Object.assign(G, { area: ai, foes: [], targets: [], solids: [], shots: [], lobs: [], drops: [], flying: [], hooks: [], rooms: L.rooms, links: L.links, tokens: 0, maxTokens: ai === 2 ? 3 : 2, fight: false, boss: null, cur: ri, carry: null, freeze: false, timer: null, calm: false, theme: th, stepSay: '', beam: null });
  scene.background.set(th.fog); scene.fog.color.set(th.fog); scene.fog.near = th.near; scene.fog.far = th.far; deepMat.color.set(th.deep); hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2]; sun.color.set(th.sun[0]); sun.intensity = th.sun[1]; motes.material.color.set(th.motes);
  const shapes = [], avoid = []; L.rooms.forEach(r => { shapes.push(r.main, ...r.islets); r.def.steps?.forEach(s => { (s.items || []).forEach(q => avoid.push([r.x + q[1], r.z + q[2], 1.4])); (s.plates || []).forEach(q => avoid.push([r.x + q[0], r.z + q[1], 1.4])); }); }); L.links.forEach(l => { if (l.shape) shapes.push(l.shape); avoid.push([...l.a, 2], [...l.b, 2]); });
  L.rooms.forEach((r, i) => {
    const a = L.links[i - 1], b = L.links[i], paths = []; if (a) paths.push([...a.b, r.x, r.z]); if (b) paths.push([r.x, r.z, ...b.a]); r.islets.forEach(s => paths.push([s[1], s[2], s[1] + 0.1, s[2]]));
    const f = buildFloor([r.main, ...r.islets], th, area.key, paths); f.children.forEach(m => { m.userData.own = true; m.updateMatrix(); m.matrixAutoUpdate = false; }); G.world.add(f); r.done = i < ri; r.step = -1; r.seen = false; const d = r.def, P = (k, x, z, t) => { const p = props[k](t); p.root.position.set(r.x + x, 0, r.z + z); G.world.add(p.root); return p; };
    (d.pillars || []).forEach(q => { P('pillar', q[0], q[1], area.key); G.solids.push({ x: r.x + q[0], z: r.z + q[1], r: 0.85 }); });
    (d.crocks || []).forEach(q => { const p = P('crock', ...q), s = { x: r.x + q[0], z: r.z + q[1], r: 0.42 }; G.solids.push(s); G.targets.push({ ...s, active: true, minorTarget: true, hit() { this.active = false; s.off = true; G.world.remove(p.root); G.sfx('crack', 0.8); fx.spark(s.x, 0.5, s.z, [0xd98a4b, 0xf0b57a, 0xfff0c9], 14, { v: 5 }); if (rand() < 0.45) G.drop(s.x, s.z); return 'hit'; } }); });
    (d.hooks || []).forEach(q => hook(r, [r.x + q[0], r.z + q[1]], [r.x + q[2], r.z + q[3]], [r.x + q[4], r.z + q[5]], i));
    if (d.jar && !G.save.jars.includes(ai + '-' + i)) { const p = P('jar', ...d.jar); p.root.add(glow(0xffc23a, 3, 0.7)); G.jars.push({ x: r.x + d.jar[0], z: r.z + d.jar[1], p, id: ai + '-' + i }); }
    if (d.bee) cage(r, P('cage', ...d.cage));
    if (d.shrine) { r.shrine = P('shrine', 0, 0); const g = glow(0xffb11f, 4, 0.7); g.position.y = 1.7; r.shrine.root.add(g); G.solids.push({ x: r.x, z: r.z, r: 1.35 }); }
    if (!r.done) d.steps?.forEach(s => { if (s.t !== 'fight' && s.t !== 'swing') s.kit = PUZZLES[s.t](r, s, P); });
  });
  L.links.forEach((l, i) => {
    if (l.kind === 'bridge') { const b = buildBridge(l.len + 0.9, l.w, th); b.userData.own = true; b.position.set(l.m[0], 0, l.m[1]); b.rotation.y = l.dir[0] ? Math.PI / 2 : 0; G.world.add(b); l.gates = [l.a, l.b].map((p, j) => { const g = makeGate(area.key, l.w); g.position.set(p[0] + l.dir[0] * (j ? -0.3 : 0.3), 0, p[1] + l.dir[1] * (j ? -0.3 : 0.3)); g.rotation.y = l.dir[0] ? Math.PI / 2 : 0; G.world.add(g); g.up = 1; return g; }); }
    else { const inn = 1.3; l.hook = hook(null, l.m, [l.a[0] - l.dir[0] * inn, l.a[1] - l.dir[1] * inn], [l.b[0] + l.dir[0] * inn, l.b[1] + l.dir[1] * inn], i, l); }
  });
  G.world.add(scatter(shapes, area.key, avoid, 11 + ai * 7));
  G.bees.forEach(b => scene.remove(b.m.root)); G.bees = []; G.save.bees.forEach(addBee);
  const e = ri ? L.links[ri - 1] : null, st = L.rooms[0].def.start, p = player; p.x = e ? e.b[0] + e.dir[0] * 1.4 : L.rooms[0].x + st[0]; p.z = e ? e.b[1] + e.dir[1] * 1.4 : L.rooms[0].z + st[1]; p.a = e ? Math.atan2(...e.dir) : Math.PI / 2; Object.assign(p, { y: 0, vx: 0, vz: 0, kx: 0, kz: 0, hp: p.max, dead: false, st: 'free', inv: 1, form: 'hammer', rope: null, combo: 0, comboT: 0, happy: 0 }); p.m.body.rotation.x = 0; p.m.root.visible = true; flash(p.m.root, false);
  trail.length = 0; for (let i = 0; i < 40; i++) trail.push({ x: p.x - Math.sin(p.a) * i * 0.35, z: p.z - Math.cos(p.a) * i * 0.35 }); G.bees.forEach(b => { b.x = p.x; b.z = p.z; b.y = 2; }); refreshWalk(); camSnap = true; $('boss').hidden = true; audio.play(area.tune); audio.heat = 0; hud(); say(''); fx.update(0.001);
}
function refreshWalk() {
  const w = [], r = G.rooms[G.cur];
  if (G.fight) { w.push(r.main, ...r.islets); }
  else G.rooms.forEach((q, i) => { if (i <= G.cur || (i === G.cur + 1 && r.done)) { w.push(q.main, ...q.islets); } });
  G.links.forEach((l, i) => { l.open = !G.fight && (i < G.cur || (i === G.cur && r.done)); if (l.open && l.shape) w.push(l.shape); }); G.walk = w;
}
function hook(room, pos, a, b, i, link) {
  const p = props.hook(), g = glow(WHIP, 2.6, 0.7); p.root.position.set(pos[0], 0, pos[1]); if (a[0] < pos[0] === b[0] > pos[0] && Math.abs(a[0] - b[0]) > 1) p.root.rotation.y = Math.PI / 2; p.root.children.forEach(c => c.position.x -= 0.5); p.bud.position.x = 0; g.position.y = 1.45; p.root.add(g); G.world.add(p.root);
  const h = { x: pos[0], z: pos[1], y: 0, ropeY: 1.5, r: 0.4, a, b, room, link, wants: 'whip', get active() { if (this.force) return true; if (G.fight || G.boss) return false; if (link) return G.links[i].open; return room.done || (room.step >= 0 && room.def.steps?.[room.step] && room.def.steps[room.step].t !== 'fight'); }, hit(f) { if (f !== 'whip') return false; player.swingTo(this); return 'hit'; }, update() { const on = this.active; g.visible = on; p.bud.scale.setScalar(damp(p.bud.scale.x, on ? 1 + Math.sin(G.t * 5) * 0.12 : 0.55, 8, 0.016)); } };
  G.hooks.push(h); return h;
}
function cage(r, p) {
  const id = r.def.bee, b = makeBee(beeTints[Object.keys(BEES).indexOf(id) % beeTints.length]); b.root.position.y = 0.8; p.root.add(b.root); const s = { x: p.root.position.x, z: p.root.position.z, r: 0.85 }; G.solids.push(s); const g = glow(0xffc23a, 3.4, 0); g.position.y = 0.9; p.root.add(g);
  const c = r.cage = { x: s.x, z: s.z, r: 0.85, y: 0, hp: 2, open: false, wants: 'hammer', active: true, hit(f, d, a) { if (!this.open) { G.sfx('tink'); fx.sign('alert', s.x, 2.3, s.z, 0.5, 0.6); return 'block'; } if (f === 'whip') { G.sfx('tink'); fx.sign('hammer', s.x, 2.4, s.z, 1, 1); return 'block'; } this.shakeT = 0.25; G.sfx('crack'); fx.spark(s.x, 0.9, s.z, [0xc58a4a, 0x8b4a1d, 0xffe0a0], 14, { v: 6, up: 6 }); if (--this.hp <= 0) free(r); return 'hit'; },
    unlock() { this.open = true; G.sfx('gate'); fx.spark(s.x, 0.8, s.z, [0x7b3f7d, 0xf3d6e8], 26, { v: 6, up: 6 }); p.thorns.visible = false; g.material.opacity = 0.75; },
    update(dt) { b.wl.rotation.z = -Math.sin(G.t * 50) * 0.6; b.wr.rotation.z = Math.sin(G.t * 50) * 0.6; b.root.position.set(Math.sin(G.t * 2.2) * 0.2, 0.8 + Math.sin(G.t * 3.1) * 0.15, 0); b.root.rotation.y = this.open ? angTo(this, player) : G.t; this.shakeT = Math.max(0, (this.shakeT || 0) - dt); p.root.rotation.z = Math.sin(G.t * 70) * this.shakeT * 0.4; if (this.open) g.scale.setScalar(3.4 + Math.sin(G.t * 5) * 0.5); } };
  c.gone = () => { c.active = false; s.off = true; G.world.remove(p.root); }; if (r.done) c.gone(); else G.targets.push(c);
}
function addBee(id) { const n = G.bees.length, b = { id, m: makeBee(beeTints[Object.keys(BEES).indexOf(id) % beeTints.length]), x: player.x, y: 2, z: player.z, n, sting: 2 + n }; b.m.root.scale.setScalar(0.72); scene.add(b.m.root); G.bees.push(b); return b; }
function free(r) {
  const id = r.def.bee, c = r.cage; c.gone(); r.done = true; G.save.bees.includes(id) || G.save.bees.push(id); const b = addBee(id); b.x = c.x; b.z = c.z; b.y = 1; b.joy = 1.6; G.save.room = r.i + 1; persist(); G.sfx('bee'); G.slow = 0.4; G.slowT = 0.45; G.shake(0.2); fx.spark(c.x, 1, c.z, [0xffb11f, 0xffe27a, 0xffffff, 0xff8fb0], 46, { v: 8, up: 9, s: 0.17, life: 0.9 }); player.happy = 0.9; if (['clover', 'bumble', 'royal'].includes(id)) player.hp = player.max; if (G.has('nell')) player.hp = Math.min(player.max, player.hp + 1);
  card(BEES[id][0] + ' joins you', BEES[id][1]); refreshWalk(); G.sfx('gate'); hud(); const l = G.links[r.i]; setTimeout(() => { if (G.mode === 'play' && r === G.rooms[G.cur]) say(r.i === 0 && G.area === 0 ? 'Swing back, then follow the open path' : l.kind === 'swing' ? 'Swing across to the next room' : 'The way on is open', 4); }, 2600);
}

/* ---------- puzzles: each returns {begin, update, done} ---------- */
const mark = (o, tex, y = 2) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: signs[tex], transparent: true, depthTest: false })); s.scale.setScalar(0.85); s.position.y = y; s.renderOrder = 8; s.visible = false; o.add(s); return s; };
const PUZZLES = {
  switches(r, s, P) {
    const on = () => r.def.steps[r.step] === s; let next = 1;
    const items = s.items.map(([k, x, z], i) => { const p = P(k, x, z), n = s.show?.[i], g = glow(k === 'stake' ? HAMMER : WHIP, 2.4, 0.6); g.position.y = k === 'stake' ? 1 : 1.4; p.root.add(g); const lab = mark(p.root, s.order ? n : k === 'stake' ? 'hammer' : 'whip', k === 'stake' ? 2.1 : 2.6);
      const o = { x: r.x + x, z: r.z + z, y: 0, ropeY: 1.4, r: 0.5, kind: k, wants: k === 'stake' ? 'hammer' : 'whip', hitA: 0, down: false, get active() { return on() && !this.down; },
        hit(f) { if (f !== this.wants) { G.sfx('tink'); fx.sign(this.wants, this.x, 2.4, this.z, 0.9, 1.1); return 'block'; } if (s.order && n !== next) { next = 1; items.forEach(q => q.down = false); G.sfx('wrong'); fx.sign('alert', this.x, 2.6, this.z, 0.7, 0.9); say('Out of order. Start again from 1', 2.5); return 'block'; } this.down = true; next++; this.hitA = 1; G.sfx('switch', 1 + next * 0.08); fx.spark(this.x, 1.1, this.z, [k === 'stake' ? HAMMER : WHIP, 0xffffff], 16); if (s.time && !G.timer) G.timer = { t: s.time, max: s.time }; return 'hit'; },
        update(dt) { const a = on(); g.visible = lab.visible = a && !this.down; lab.position.y = (k === 'stake' ? 2.1 : 2.6) + Math.sin(G.t * 3 + i) * 0.1; this.hitA = damp(this.hitA, 0, 4, dt); if (p.peg) p.peg.position.y = damp(p.peg.position.y, this.down || !a && !r.done && r.step < 0 ? (this.down ? -0.85 : 0) : 0, 18, dt); if (p.bell) { p.bell.rotation.z = Math.sin(G.t * 16) * this.hitA * 0.8; p.bell.scale.setScalar(this.down ? 0.7 : 1); } } };
      if (k === 'stake') G.solids.push({ x: o.x, z: o.z, r: 0.45, get off() { return o.down; } }); G.targets.push(o); return o; });
    return { done: () => items.every(i => i.down), update(dt) { if (G.timer) { G.timer.t -= dt; const sec = Math.ceil(G.timer.t * 2); if (sec !== G.timer.s) { G.timer.s = sec; G.sfx('tock', G.timer.t < 3 ? 1.3 : 1); } if (G.timer.t <= 0) { G.timer = null; next = 1; items.forEach(q => q.down = false); G.sfx('wrong'); } } } };
  },
  pots(r, s, P) {
    const plates = s.plates.map(([x, z]) => ({ x: r.x + x, z: r.z + z, p: P('plate', x, z) })), on = () => r.def.steps[r.step] === s;
    const pots = s.pots.map(([x, z]) => { const p = P('pot', x, z), so = { x: r.x + x, z: r.z + z, r: 0.62 }; G.solids.push(so);
      const o = { x: so.x, z: so.z, y: 0, r: 0.65, vx: 0, vz: 0, set: null, wants: null, get active() { return !G.fight && on() && !this.set; }, hit(f, d, a) { const k = f === 'whip' ? -10.5 : 10.5; this.vx = Math.sin(a) * k; this.vz = Math.cos(a) * k; G.sfx(f === 'whip' ? 'stick' : 'clank', 0.7); fx.spark(this.x, 0.5, this.z, [0x8cc7e6, 0xffffff], 8); return 'hit'; },
        update(dt) { if (!this.set) { this.x += this.vx * dt; this.z += this.vz * dt; this.vx = damp(this.vx, 0, 3.2, dt); this.vz = damp(this.vz, 0, 3.2, dt); const e = G.pushOut(this.x, this.z, 0.6, so); if (e) { this.x = e.x; this.z = e.z; } const pd = dist(this, player); if (pd < 1.05) { const q = angTo(player, this); this.x = player.x + Math.sin(q) * 1.05; this.z = player.z + Math.cos(q) * 1.05; if (Math.hypot(this.vx, this.vz) > 2) this.vx = this.vz = 0; } const c = nearest([r.main], this.x, this.z, 0.95); if (c) { this.x = c.x; this.z = c.z; } if (on()) for (const pl of plates) if (!pl.full && dist(pl, this) < 0.95 && Math.hypot(this.vx, this.vz) < 7) { pl.full = true; this.set = pl; G.sfx('switch'); G.shake(0.15); fx.spark(pl.x, 0.4, pl.z, [0xffd35c, 0xffffff], 22); } } else { this.x = damp(this.x, this.set.x, 14, dt); this.z = damp(this.z, this.set.z, 14, dt); } so.x = this.x; so.z = this.z; p.root.position.set(this.x, this.set ? 0.1 : 0, this.z); } };
      G.targets.push(o); return o; });
    plates.forEach(pl => { const g = glow(0xffd35c, 3, 0.5); g.position.y = 0.3; pl.p.root.add(g); G.targets.push({ active: false, x: pl.x, z: pl.z, update() { g.visible = on() && !pl.full; g.scale.setScalar(3 + Math.sin(G.t * 4) * 0.5); pl.p.p.position.y = pl.full ? -0.07 : 0; } }); });
    return { done: () => pots.every(p => p.set), update() {} };
  },
  mirror(r, s, P) {
    const on = () => r.def.steps[r.step] === s, lamp = P('lamp', s.lamp[0], s.lamp[1]), bud = P('bud', ...s.bud), lg = glow(0xfff1a6, 3, 0.8), bg = glow(0xffd35c, 4, 0); lg.position.y = 0.95; bg.position.y = 1.1; lamp.root.add(lg); bud.root.add(bg); G.solids.push({ x: r.x + s.lamp[0], z: r.z + s.lamp[1], r: 0.65 }, { x: r.x + s.bud[0], z: r.z + s.bud[1], r: 0.6 }); let hitBud = false, hold = 0;
    const beams = Array.from({ length: 6 }, () => { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xfff1a6, transparent: true, opacity: 0.8, depthWrite: false })); b.visible = false; G.world.add(b); return b; });
    const ms = s.mirrors.map(([x, z, k]) => { const p = P('mirror', x, z), lab = mark(p.root, 'hammer', 2.4); G.solids.push({ x: r.x + x, z: r.z + z, r: 0.75 }); const o = { x: r.x + x, z: r.z + z, y: 0, ropeY: 1.2, r: 0.7, k, rot: k * Math.PI / 4, wants: null, get active() { return on() && !hold; }, hit(f) { this.k += f === 'whip' ? -1 : 1; G.sfx('tock', 0.7); G.sfx(f === 'whip' ? 'stick' : 'clank', 0.9); fx.spark(this.x, 1.1, this.z, [0xffffff, 0xd9f7ff], 9); trace(); return 'hit'; }, update(dt) { this.rot = damp(this.rot, this.k * Math.PI / 4, 16, dt); p.pane.rotation.y = this.rot; lab.visible = on() && !hold; lab.material.map = signs[Math.floor(G.t) % 2 ? 'hammer' : 'whip']; } }; G.targets.push(o); return o; });
    const trace = () => { let x = r.x + s.lamp[0], z = r.z + s.lamp[1], dx = s.lamp[2], dz = s.lamp[3], last = null; hitBud = false; beams.forEach(b => b.visible = false);
      for (let i = 0; i < 6; i++) { let best = 26, h = null; for (const o of [...ms, { x: r.x + s.bud[0], z: r.z + s.bud[1], bud: true }]) { if (o === last) continue; const f = (o.x - x) * dx + (o.z - z) * dz, side = Math.abs((o.x - x) * dz - (o.z - z) * dx); if (f > 0.1 && side < 0.6 && f < best) { best = f; h = o; } } if (!h) { best = 1; while (best < 24 && inside(r.main, x + dx * best, z + dz * best, 0)) best += 0.5; } const b = beams[i]; b.visible = true; b.position.set(x + dx * best / 2, 1.05, z + dz * best / 2); b.rotation.y = Math.atan2(dx, dz); b.scale.set(0.16, 0.16, best); if (!h) return; if (h.bud) { hitBud = true; return; } x = h.x; z = h.z; last = h; const a = h.k * Math.PI / 4, nx = Math.sin(a), nz = Math.cos(a), dot = dx * nx + dz * nz; if (Math.abs(dot) < 0.05) continue; dx -= 2 * dot * nx; dz -= 2 * dot * nz; } };
    return { begin: trace, done: () => hold > 0.7, update(dt) { if (hitBud) { if (!hold) G.sfx('switch'); hold += dt; bud.f.scale.setScalar(1 + ease(clamp(hold * 2, 0, 1)) * 0.6); bg.material.opacity = 0.9; fx.spark(r.x + s.bud[0], 1.2, r.z + s.bud[1], [0xffd35c, 0xff8fb0], 1, { v: 2, up: 3 }); } } };
  },
  ember(r, s, P) {
    const on = () => r.def.steps[r.step] === s; s.embers.forEach(([x, z]) => { const p = P('ember', x, z), g = glow(0xff7a2a, 3.4, 0.8), lab = mark(p.root, 'whip', 2.3); g.position.y = 0.8; p.root.add(g); G.solids.push({ x: r.x + x, z: r.z + z, r: 0.6 }); G.targets.push({ x: r.x + x, z: r.z + z, y: 0, ropeY: 0.8, r: 0.6, wants: 'whip', get active() { return on() && !G.carry; }, hit(f) { if (f !== 'whip') { G.sfx('tink'); fx.sign('whip', this.x, 2.3, this.z, 0.9, 1); return 'block'; } G.carry = { t: 10 }; G.sfx('stick'); say('Carry the ember to the wax before it goes out', 4); return 'hit'; }, update() { p.f.visible = g.visible = !G.carry; p.f.rotation.y = G.t * 2; p.f.scale.setScalar(1 + Math.sin(G.t * 9) * 0.08); lab.visible = on() && !G.carry; } }); });
    const lumps = s.wax.map(([x, z]) => { const p = P('wax', x, z), so = { x: r.x + x, z: r.z + z, r: 1.05 }, g = glow(0xffa51f, 4, 0.7), lab = mark(p.root, 'hammer', 2.6); g.position.y = 0.9; g.visible = false; p.root.add(g); G.solids.push(so); const o = { x: so.x, z: so.z, y: 0, r: 1, soft: false, gone: false, get wants() { return this.soft ? 'hammer' : 'none'; }, get active() { return on() && !this.gone; }, hit(f) { if (!this.soft) { G.sfx('tink'); fx.sign('alert', this.x, 2.4, this.z, 0.5, 0.6); say('Too hard. It needs an ember first', 2.5); return 'block'; } if (f === 'whip') { G.sfx('tink'); fx.sign('hammer', this.x, 2.6, this.z, 0.9, 1); return 'block'; } this.gone = true; so.off = true; G.world.remove(p.root); G.sfx('smash'); G.shake(0.3); fx.spark(this.x, 0.8, this.z, [0xffb11f, 0xffd35c, 0xffffff], 34, { v: 8, up: 7, s: 0.2 }); return 'hit'; }, update() { if (on() && G.carry && !this.soft && dist(this, player) < 2.5) { this.soft = true; G.carry = null; p.hard.visible = false; p.soft.visible = g.visible = true; G.sfx('stick'); G.sfx('honey'); fx.spark(this.x, 1, this.z, [0xff7a2a, 0xffd35c], 24); } lab.visible = this.soft && !this.gone; if (this.soft) p.soft.scale.y = 1 + Math.sin(G.t * 5) * 0.05; } }; G.targets.push(o); return o; });
    return { done: () => lumps.every(l => l.gone), update() {} };
  },
};
const ember = glow(0xff7a2a, 2.4, 1); ember.visible = false; const emberCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), new THREE.MeshBasicMaterial({ color: 0xffb03a })); emberCore.visible = false; scene.add(ember, emberCore);

/* ---------- room flow ---------- */
function enterRoom(r) {
  G.cur = r.i; r.seen = true; G.shell = true; G.caught = false; hud();
  if (r.def.shrine) { r.done = true; G.save.room = r.i; persist(); player.hp = player.max; hud(); refreshWalk(); G.sfx('jar'); G.sfx('gate'); fx.spark(r.x, 1.6, r.z, [0xffb11f, 0xffe27a, 0xffffff], 40, { v: 5, up: 9, life: 1 }); card('Checkpoint', 'Hearts full, progress saved. ' + AREAS[G.area].bossName + ' is ahead.'); return; }
  if (r.def.boss) { G.fight = true; refreshWalk(); G.sfx('gate'); G.boss = makeBoss(G, r, AREAS[G.area].boss); G.foes.push(G.boss); $('bossname').textContent = AREAS[G.area].bossName; $('boss').hidden = false; G.bossHp(1); audio.play('boss'); say(['Hammer him when he crashes. Whip him down when he flies', 'Hammer the vines to tire her out, then whip her mouth open', 'Whip her down when she hovers low, then hammer'][G.area], 7); return; }
  nextStep(r);
}
function nextStep(r) {
  r.step++; const s = r.def.steps[r.step]; G.timer = null; G.carry = null;
  if (!s) { G.fight = false; refreshWalk(); r.cage.unlock(); r.step = 99; audio.heat = 0; stepSay('Smash the cage with the hammer'); return; }
  if (s.t === 'fight') { r.wave = -1; G.fight = true; audio.heat = 1; refreshWalk(); if (r.i) G.sfx('gate'); nextWave(r, s); }
  else { G.fight = false; audio.heat = 0; refreshWalk(); if (r.i || G.area) G.sfx('switch', 0.8); s.kit?.begin?.(); if (s.say) stepSay(s.t === 'swing' ? input.device === 'touch' ? 'Tap To whip, then strike the glowing bud' : `Switch to the whip with ${input.label('swap')}, then strike the glowing bud` : s.say); }
}
function nextWave(r, s) { r.wave++; const w = s.waves[r.wave]; if (!w) return false; w.forEach(([k, x, z], i) => { const c = nearest([r.main], r.x + x, r.z + z, 0.9), px = c ? c.x : r.x + x, pz = c ? c.z : r.z + z; G.foes.push(new Foe(G, k, px, pz, r, r.i || G.area ? 0.25 + i * 0.18 : 0)); }); return true; }
function roomLogic(dt) {
  const r = G.rooms[G.cur], p = player;
  if (p.st !== 'swing') { for (const i of [G.cur + 1, 0]) { const q = G.rooms[i]; if (q && !q.seen && (i === G.cur + 1 ? r.done : G.cur === 0) && inside(q.main, p.x, p.z, 1.3)) { enterRoom(q); return; } } if (!r.seen && inside(r.main, p.x, p.z, 0.9)) { enterRoom(r); return; } }
  const s = r.def.steps?.[r.step]; if (!s || r.done) return;
  if (s.t === 'fight') { if (!G.foes.length && !nextWave(r, s)) nextStep(r); }
  else if (s.t === 'swing') { if (p.st !== 'swing' && inside(r.islets[0], p.x, p.z, 0.3)) nextStep(r); }
  else { s.kit.update(dt); if (s.kit.done()) { G.sfx('win', 1.3); nextStep(r); } }
}
function bossDown(b) {
  G.fight = false; G.calm = true; G.foes.forEach(f => { if (!f.isBoss) f.die(); }); G.targets.forEach(t => { if (t.minor) t.gone(); }); G.shots.forEach(s => { s.on = false; s.m.visible = false; }); G.lobs.forEach(s => { s.on = false; s.m.visible = false; }); G.slow = 0.25; G.slowT = 1.1; G.shake(0.9); G.sfx('roar', 1.3); G.sfx('smash'); audio.play(null); for (let i = 0; i < 5; i++) setTimeout(() => { fx.spark(b.x + rand(-1.5, 1.5), 1.5 + rand(), b.z + rand(-1.5, 1.5), [0xffb11f, 0xffe27a, 0xffffff, 0xff8fb0], 40, { v: 10, up: 11, s: 0.22, life: 1.1 }); G.sfx('poof'); }, 250 * i);
  $('boss').hidden = true; const last = G.area === 2; G.save.best = Math.max(G.save.best || 0, G.area + 1); if (!last) { G.save.area = G.area + 1; G.save.room = 0; } else G.save.done = true; persist();
  setTimeout(() => { if (G.mode !== 'play') return; player.happy = 99; audio.play('end'); G.sfx('win'); }, 1700); setTimeout(() => { if (G.mode === 'play') areaEnd(last); }, 3600);
}

/* ---------- screens and HUD ---------- */
const persist = () => { G.save.at = 0; store.save(G.save) || (G.noSave = true); };
const heart = f => `<svg viewBox="0 0 32 36" class="${f ? 'full' : ''}"><path d="M16 2 29 9.5v17L16 34 3 26.5v-17z"/><path class="g" d="M10 12.5v7"/></svg>`;
let hudKey = '';
function hud() { const p = player, k = [p.hp, p.max, p.form, G.save.bees.length, G.save.jars.length, G.area, input.device].join(); if (k === hudKey) return; hudKey = k; $('hearts').innerHTML = Array.from({ length: p.max }, (_, i) => heart(i < p.hp)).join(''); $('hearts').setAttribute('aria-label', `${Math.max(0, p.hp)} of ${p.max} hearts`); $('hearts').classList.toggle('low', p.hp <= 1); $('form').dataset.form = p.form; $('formname').textContent = p.form === 'hammer' ? 'Hammer' : 'Whip'; $('formkey').textContent = input.device === 'touch' ? 'Switch' : input.label('swap'); $('beecount').textContent = G.save.bees.length; $('jarcount').textContent = G.save.jars.length; $('swapbtn').dataset.form = p.form; $('swapbtn').textContent = p.form === 'hammer' ? 'To whip' : 'To hammer'; }
let sayT = 0, held = ''; function say(s, t = 0) { const e = $('say'); if (s) { e.textContent = s; e.classList.add('on'); } else e.classList.remove('on'); sayT = t; if (!t) held = s; }
function stepSay(s) { held = s; say(s); }
let cardT; function card(a, b) { $('cardtitle').textContent = a; $('cardtext').textContent = b; $('card').classList.add('on'); clearTimeout(cardT); cardT = setTimeout(() => $('card').classList.remove('on'), 3400); }
function fade(fn, text = '') { $('fadetext').textContent = text; $('fade').classList.add('on'); G.fading = true; setTimeout(() => { fn(); setTimeout(() => { $('fade').classList.remove('on'); G.fading = false; }, 260); }, 420); }
const panels = ['title', 'pause', 'end']; function panel(id) { panels.forEach(p => $(p).hidden = p !== id); $('hud').hidden = id === 'title' || id === 'end'; $('touch').hidden = !(id === null && input.device === 'touch'); if (id) { const b = $(id).querySelector('button.main:not([hidden])'); b?.focus({ preventScroll: true }); } else document.activeElement?.blur?.(); }
const fresh = () => ({ area: 0, room: 0, bees: [], jars: [], time: 0, falls: 0, best: 0, done: false });
function showTitle() { G.mode = 'title'; const s = store.load(); G.save = s || fresh(); G.jars = []; loadArea(G.save.area, G.save.room); G.world.visible = true; const old = s && (s.room || s.area || s.bees.length); $('go').textContent = old ? (s.done ? 'Play the last chapter' : 'Continue') : 'Play'; $('fresh').hidden = !old; $('where').textContent = old ? `${AREAS[s.area].name}, ${s.bees.length} of 18 bees home` : ''; panel('title'); }
function begin() { audio.start(); G.mode = 'play'; panel(null); input.clear(); const r = G.save.room; if (!r) { card(AREAS[G.area].name, AREAS[G.area].intro); } if (!G.area && !r) stepSay(`Move with ${input.label('move')}`); G.zoom = 0; }
function startNew(area = 0) { G.save = fresh(); if (area) { G.save.area = area; AREAS.slice(0, area).forEach(a => a.rooms.forEach(r => r.bee && G.save.bees.push(r.bee))); } persist(); G.jars = []; loadArea(area, 0); begin(); }
function pause(on) { if (on && G.mode === 'play' && !G.fading && !player.dead) { G.mode = 'pause'; $('beelist').innerHTML = Object.entries(BEES).map(([k, [n, d]]) => G.has(k) ? `<li><b>${n}</b> ${d}</li>` : '').join('') || '<li>No bees freed yet.</li>'; panel('pause'); audio.mute(true); } else if (!on && G.mode === 'pause') { audio.mute(false); G.mode = 'play'; input.clear(); panel(null); } }
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function areaEnd(last) { G.mode = 'end'; const A = AREAS[G.area]; $('endtitle').textContent = last ? 'The hive is home' : A.name + (G.area ? ' is safe' : ' are safe'); $('endtext').textContent = last ? 'Queen Vespera is gone, the honey is back on its shelves, and eighteen very loud bees will not stop telling the story. Bramble puts the kettle on.' : A.outro; $('endstats').innerHTML = [['Bees home', `${G.save.bees.length} of 18`], ['Honey jars', `${G.save.jars.length} of 9`], ['Time', clock(G.save.time)], ['Tumbles', G.save.falls]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); $('next').textContent = last ? 'Back to the title' : `On to ${AREAS[G.area + 1].name}`; panel('end'); }
$('go').onclick = () => { audio.start(); begin(); }; $('fresh').onclick = () => startNew(0); document.querySelectorAll('[data-chapter]').forEach(b => b.onclick = () => startNew(+b.dataset.chapter));
$('next').onclick = () => { G.sfx('ui'); if (G.area === 2) { player.happy = 0; fade(showTitle); } else { player.happy = 0; panel(null); fade(() => { G.jars = []; loadArea(G.save.area, 0); begin(); }); } };
$('resume').onclick = () => pause(false); $('retry').onclick = () => { pause(false); fade(() => { G.jars = []; loadArea(G.area, G.save.room); }); }; $('quit').onclick = () => { audio.mute(false); fade(showTitle); }; $('pausebtn').onclick = () => pause(true);
for (const k of ['music', 'sound']) { const e = $('o' + k); e.value = store.options[k] * 100; e.oninput = () => { store.options[k] = e.value / 100; audio.levels(); store.saveOptions(); }; }
for (const k of ['shake', 'gentle']) { const e = $('o' + k); e.checked = store.options[k]; e.onchange = () => { store.options[k] = e.checked; store.saveOptions(); }; }
input.onDevice = d => { document.body.dataset.device = d; if (G.save) hud(); $('touch').hidden = !(G.mode === 'play' && d === 'touch'); $('keys').innerHTML = [['Move', 'move'], ['Strike', 'attack'], ['Switch weapon', 'swap'], ['Dodge', 'dodge']].map(([a, b]) => `<div><dt>${a}</dt><dd>${input.label(b).replace(/^the /, '').replace(/^./, c => c.toUpperCase())}</dd></div>`).join(''); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.mode === 'play') pause(true); else audio.mute(true); } else if (G.mode !== 'pause') audio.mute(false); });

// touch: a floating stick on the left half, three buttons on the right
{ const pad = $('stick'), nub = $('nub'); let id = null, ox = 0, oy = 0;
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { input.use('touch'); } }, true);
  pad.addEventListener('pointerdown', e => { id = e.pointerId; try { pad.setPointerCapture(id); } catch {} const b = pad.getBoundingClientRect(); ox = clamp(e.clientX, b.left + 60, b.right - 60); oy = clamp(e.clientY, b.top + 60, b.bottom - 60); nub.parentElement.style.cssText = `left:${ox - b.left}px;top:${oy - b.top}px`; nub.parentElement.classList.add('on'); mv(e); });
  const mv = e => { if (e.pointerId !== id) return; let x = (e.clientX - ox) / 48, y = (e.clientY - oy) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } input.stick.x = l < 0.15 ? 0 : x; input.stick.z = l < 0.15 ? 0 : y; nub.style.transform = `translate(${x * 40}px,${y * 40}px)`; }, up = e => { if (e.pointerId !== id) return; id = null; input.stick.x = input.stick.z = 0; nub.style.transform = ''; nub.parentElement.classList.remove('on'); };
  pad.addEventListener('pointermove', mv); pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  for (const [i, a] of [['hitbtn', 'attack'], ['swapbtn', 'swap'], ['dodgebtn', 'dodge']]) { const b = $(i); b.addEventListener('pointerdown', e => { e.preventDefault(); input.press(a); b.classList.add('on'); }); for (const u of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(u, () => { input.release(a); b.classList.remove('on'); }); } }

/* ---------- things that move on their own ---------- */
function updateThings(dt) {
  const p = player;
  for (const f of G.foes) f.update(dt); G.foes = G.foes.filter(f => !f.dead || f.isBoss);
  for (let i = 0; i < G.foes.length; i++) for (let j = i + 1; j < G.foes.length; j++) { const a = G.foes[i], b = G.foes[j]; if (a.isBoss || b.isBoss || a.airborne !== b.airborne) continue; const d = dist(a, b), q = a.r + b.r; if (d < q && d > 0.01) { const k = (q - d) / d / 2, dx = (b.x - a.x) * k, dz = (b.z - a.z) * k; if (a.speed) { a.x -= dx; a.z -= dz; } if (b.speed) { b.x += dx; b.z += dz; } } }
  for (const t of G.targets) t.update?.(dt); for (const h of G.hooks) h.update(dt);
  for (const s of G.shots) if (s.on) { s.x += Math.sin(s.a) * s.v * dt; s.z += Math.cos(s.a) * s.v * dt; s.t -= dt; s.m.position.set(s.x, 0.9, s.z); s.m.rotation.y = s.a; if (s.mine) { const f = G.foes.find(f => f.active && dist(f, s) < f.r + 0.6 && !f.isBoss); if (f) { f.hp -= 2; f.flashT = 0.09; f.squash = 0.3; G.sfx('hit'); fx.spark(s.x, 1, s.z, 0xffffff, 10); if (f.hp <= 0) f.die(); s.t = 0; } } else if (dist(s, p) < 0.62) { if (p.hurt(1, s.x - Math.sin(s.a), s.z - Math.cos(s.a))) s.t = 0; } if (s.t <= 0) { s.on = false; s.m.visible = false; } }
  for (const s of G.lobs) if (s.on) { s.t += dt; const q = s.t / s.dur; s.m.position.set(lerp(s.x, s.tx, q), lerp(s.y, 0.2, q) + Math.sin(q * Math.PI) * 4, lerp(s.z, s.tz, q)); s.m.rotation.x += dt * 6; if (q >= 1) { s.on = false; s.m.visible = false; G.sfx('poof', 0.8); fx.spark(s.tx, 0.2, s.tz, [s.color, 0xffffff], 14, { v: 6, up: 5, s: 0.16 }); if (Math.hypot(p.x - s.tx, p.z - s.tz) < s.r + 0.15) p.hurt(1, s.tx, s.tz); } }
  for (const d of G.drops) { d.t += dt; const q = dist(d, p); if (p.hp < p.max && (G.has('magnet') ? q < 9 : q < 1.6) && d.t > 0.4) { d.x = damp(d.x, p.x, 8, dt); d.z = damp(d.z, p.z, 8, dt); } d.m.position.set(d.x, 0.45 + Math.abs(Math.sin(d.t * 3)) * 0.2, d.z); d.m.rotation.y = d.t * 2; if (q < 0.8 && p.hp < p.max && !p.dead) { p.hp++; d.gone = true; G.world.remove(d.m); G.sfx('honey'); fx.spark(d.x, 0.8, d.z, [0xffb11f, 0xffe27a], 12); hud(); } } G.drops = G.drops.filter(d => !d.gone);
  for (const j of G.jars) { j.p.j.rotation.y = G.t * 1.5; j.p.j.position.y = Math.sin(G.t * 2.5) * 0.1 + 0.1; if (!j.got && p.st !== 'swing' && dist(j, p) < 1.15) { j.got = true; G.world.remove(j.p.root); G.save.jars.push(j.id); p.hp = p.max; persist(); G.sfx('jar'); fx.spark(j.x, 0.8, j.z, [0xffb11f, 0xffe27a, 0xffffff], 34, { v: 6, up: 8 }); card('A hidden honey jar', `Hearts full. ${G.save.jars.length} of 9 found.`); hud(); } } G.jars = G.jars.filter(j => !j.got);
  for (const q of G.flying) { q.t -= dt; q.vy -= 22 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.m.position.set(q.x, q.y, q.z); q.m.rotation.x += dt * 12; q.m.rotation.y += dt * 7; if (q.t <= 0) G.world.remove(q.m); } G.flying = G.flying.filter(q => q.t > 0);
  if (G.carry) { G.carry.t -= dt; const x = p.x + Math.sin(G.t * 3) * 0.3, y = 2.5 + Math.sin(G.t * 5) * 0.1; emberCore.position.set(x, y, p.z); ember.position.copy(emberCore.position); ember.scale.setScalar((1.2 + G.carry.t * 0.18) * (G.carry.t < 3 && Math.floor(G.t * 8) % 2 ? 0.6 : 1)); if (rand() < 0.4) fx.spark(x, y, p.z, [0xff7a2a, 0xffd35c], 1, { v: 1, up: 1, s: 0.08 }); if (G.carry.t <= 0) { G.carry = null; G.sfx('poof'); say('The ember went out. Whip another one', 3); } } ember.visible = emberCore.visible = !!G.carry;
  G.links.forEach(l => l.gates?.forEach((g, j) => { const i = G.links.indexOf(l), shut = !l.open && !(j === 1 && i === G.cur) ; g.up = damp(g.up, shut ? 1 : 0, 9, dt); g.visible = g.up > 0.02; g.scale.y = Math.max(0.02, g.up); g.position.y = (g.up - 1) * 0.6; }));
  // the bees that follow Bramble
  if (!trail.length || dist(trail[0], p) > 0.35) { trail.unshift({ x: p.x, z: p.z }); trail.length = Math.min(trail.length, 60); }
  G.bees.forEach((b, i) => { const q = trail[Math.min(trail.length - 1, 4 + i * 2)] || p, crowd = dist(q, p) < 1.6, a = i * 2.4 + G.t * 0.5; let tx = q.x + Math.sin(G.t * 2 + i * 2) * 0.35 + (crowd ? Math.sin(a) * (1.7 + (i % 4) * 0.35) : 0), tz = q.z + Math.cos(G.t * 1.7 + i * 1.3) * 0.35 + (crowd ? Math.cos(a) * (1.7 + (i % 4) * 0.35) : 0), ty = 1.5 + Math.sin(G.t * 3 + i * 1.7) * 0.2 + (i % 3) * 0.2 + p.y, k = 4.5; if (b.joy > 0) { b.joy -= dt; const q = b.joy * 7; tx = p.x + Math.sin(q) * 1.4; tz = p.z + Math.cos(q) * 1.4; ty = 2.6; k = 7; }
    if ((b.id === 'pip' || b.id === 'scout') && !p.dead) { b.sting -= dt; if (b.sting <= 0 && !b.prey) { b.prey = G.foes.filter(f => f.active && dist(f, p) < 8 && !f.isBoss && !f.armor && !f.shield && !f.capped)[0]; if (!b.prey) b.sting = 0.5; } if (b.prey) { const f = b.prey; if (f.dead) { b.prey = null; b.sting = 2; } else { tx = f.x; tz = f.z; ty = f.y + 0.9; k = 9; if (Math.hypot(b.x - f.x, b.z - f.z) < 0.6) { f.hp--; f.flashT = 0.09; f.squash = 0.2; G.sfx('hit', 1.5); fx.spark(b.x, b.y, b.z, [0xffe27a, 0xffffff], 8); if (f.hp <= 0) f.die(); b.prey = null; b.sting = 4; } } } }
    const ox = b.x, oz = b.z; b.x = damp(b.x, tx, k, dt); b.z = damp(b.z, tz, k, dt); b.y = damp(b.y, ty, 5, dt); const v = Math.hypot(b.x - ox, b.z - oz) / Math.max(dt, 1e-4); if (v > 0.6) b.a = (b.a || 0) + clamp(angDiff(b.a || 0, Math.atan2(b.x - ox, b.z - oz)), -9 * dt, 9 * dt); const m = b.m; m.root.position.set(b.x, b.y, b.z); m.root.rotation.y = b.a || 0; const w = Math.sin(G.t * 55 + i) * 0.6; m.wl.rotation.z = -w - 0.2; m.wr.rotation.z = w + 0.2; });
}

/* ---------- camera and loop ---------- */
let camSnap = true; const cp = { x: 0, z: 0, d: 20 }; G.zoom = 1;
function camera(dt) {
  const p = player, r = G.rooms[G.cur], w = innerWidth, h = innerHeight, asp = w / h, title = G.mode === 'title'; let tx = p.x + p.vx * 0.12, tz = p.z + p.vz * 0.08, d = 21.5;
  if (G.boss && !G.boss.dead) { const z = G.boss.zone; tx = lerp(p.x, z.x, 0.5); tz = lerp(p.z, z.z, 0.55) - (G.area === 1 ? 1.7 : 0.4); d = 31; if (!inside(['c', z.x, z.z, z.r + 0.5], p.x, p.z)) { tx = lerp(p.x, z.x, 0.3); tz = lerp(p.z, z.z, 0.3); d = 29; } } else if (G.fight) { tx = lerp(p.x, r.x, 0.2); tz = lerp(p.z, r.z, 0.2); d = 22.5; }
  if (G.slowT > 0 && !G.fight) d *= 0.82; if (G.mode === 'end' || player.happy > 9) { d = 13; tx = p.x; tz = p.z + (G.mode === 'end' ? 2.4 : 0); }
  if (asp < 1.25) d *= Math.min(1.45, 1.25 / asp * 0.92);
  let el = player.happy > 9 ? 0.55 : 0.93; if (title) { d = asp < 1 ? 11 : 9.5; el = 0.42; const o = asp < 1 ? 0 : -2.6; tx = p.x + o; tz = p.z; }
  const k = camSnap ? 1e4 : title ? 3 : 5.5; cp.x = damp(cp.x, tx, k, dt); cp.z = damp(cp.z, tz, k, dt); cp.d = damp(cp.d, d, camSnap ? 1e4 : 2.6, dt); cp.el = damp(cp.el ?? el, el, camSnap ? 1e4 : 3.2, dt); camSnap = false;
  const s = G.shakeV * G.shakeV * 0.9, sx = Math.sin(G.t * 71) * s, sy = Math.cos(G.t * 83) * s; G.shakeV = Math.max(0, G.shakeV - dt * 2.2); const ly = title ? (asp < 1 ? 1.7 : 1.15) : 0.6;
  cam.aspect = asp; cam.position.set(cp.x + sx, ly + Math.sin(cp.el) * cp.d + sy, cp.z + Math.cos(cp.el) * cp.d); cam.lookAt(cp.x + sx, ly, cp.z); cam.updateProjectionMatrix();
  sun.target.position.set(Math.round(cp.x * 4) / 4, 0, Math.round(cp.z * 4) / 4); sun.position.copy(sun.target.position).add(new THREE.Vector3(-9, 26, 11)); deep.position.x = Math.round(cp.x / 25) * 25; deep.position.z = Math.round(cp.z / 25) * 25; motes.position.set(cp.x, Math.sin(G.t * 0.4) * 0.4, cp.z); motes.rotation.y = Math.sin(G.t * 0.06) * 0.5;
}
function step(dt) {
  G.t += dt; time.value = G.t; if (sayT > 0) { sayT -= dt; if (sayT <= 0) say(held); }
  if (G.mode === 'title') { player.a = damp(player.a, 0.35, 5, dt); player.pose(dt, 0); updateThings(dt); fx.update(dt); return; }
  if (G.mode === 'play' && !player.dead) { G.save.time += dt; roomLogic(dt); teach(); }
  player.update(dt); updateThings(dt); fx.update(dt);
  const T = G.timer; $('timer').hidden = !T; if (T) $('timer').style.setProperty('--p', T.t / T.max);
}
let taught = 0; function teach() { if (G.area || G.cur || G.save.bees.length) return; const r = G.rooms[0], p = player; if (taught === 0 && Math.hypot(p.vx, p.vz) > 2) { taught = 1; } if (taught === 1 && r.step === 0) { taught = 2; stepSay(input.device === 'touch' ? 'Tap Strike to attack. Tap Dodge to roll clear of the red shapes' : `Strike with ${input.label('attack')}. Dodge the red shapes with ${input.label('dodge')}`); } if (r.step === 99) stepSay2(p.form === 'hammer' ? 'Now smash the cage' : input.device === 'touch' ? 'Tap To hammer and smash the cage' : `Switch back with ${input.label('swap')} and smash the cage`); }
function stepSay2(s) { if (held !== s) stepSay(s); }
let last = 0, slowFrames = 0, padWas = {};
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; input.poll(dt);
  if (input.take('pause')) { if (G.mode === 'play') pause(true); else if (G.mode === 'pause') pause(false); }
  if (input.pad.ok && !padWas.ok && G.mode !== 'play') { const id = panels.find(p => !$(p).hidden), el = document.activeElement; (id && $(id).contains(el) ? el : id && $(id).querySelector('button.main:not([hidden])'))?.click(); input.clear(); } padWas = { ...input.pad };
  if (G.mode !== 'pause') {
    if (G.stopT > 0) { G.stopT -= dt; dt *= 0.05; } if (G.slowT > 0) { G.slowT -= dt; dt *= G.slow; }
    if (!G.manual) { const n = Math.max(1, Math.ceil(dt / 0.0171)); for (let i = 0; i < n; i++) step(dt / n); }
    camera(dt || 0.001);
  }
  // on a slow device, draw fewer pixels. This clears the canvas, so it has to come before the draw
  if (now > 4000 && dt > 0.026 && ratio > 0.8) { if (++slowFrames > 50) { slowFrames = 0; ratio = Math.max(0.75, ratio * 0.8); renderer.setPixelRatio(ratio); size(); } } else slowFrames = Math.max(0, slowFrames - 0.5);
  if (!G.noRender) renderer.render(scene, cam);
}
function size() { renderer.setSize(innerWidth, innerHeight, false); } addEventListener('resize', () => { size(); if (!G.noRender) renderer.render(scene, cam); }); size();
input.bind(canvas); input.onDevice(input.device); showTitle();
window.hiveKnight = { G, player, input, step, camera, loadArea, startNew, begin, AREAS, renderer, scene, cam, fx, store, frame }; // used by the test script
$('loading').remove(); renderer.setAnimationLoop(frame);
