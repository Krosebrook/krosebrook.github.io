// Ordinary foes. Each one asks for a form: armor wants the hammer, anything flying, shielded or capped wants the whip.
import { TAU, clamp, lerp, damp, dist, angTo, angDiff, rand, pick, outBack } from './core.js';
import { foeModels, flash, glow, piece } from './look.js';
import * as THREE from 'three';

const DEF = {
  aphid: { hp: 5, r: 0.55, speed: 3.6, light: true, col: [0xff7a63, 0xffa98c, 0xffd35c] },
  beetle: { hp: 6, armor: 3, r: 0.85, speed: 2.3, col: [0xc7762f, 0xf0b15a, 0x5a4a8f] },
  scout: { hp: 5, r: 0.6, speed: 4, fly: 2.3, light: true, col: [0xffc21f, 0x2b1a24, 0xffffff] },
  pillbug: { hp: 6, r: 0.75, speed: 2.4, col: [0x6787ad, 0x9dc0dd, 0xf0d9b8] },
  spitcap: { hp: 6, r: 0.75, speed: 0, col: [0x8a3fc2, 0xb666e0, 0xfff3e0] },
  shieldbug: { hp: 8, shield: true, r: 0.75, speed: 2.7, col: [0x17a398, 0x4fd3c0, 0xdfe7ee] },
  guard: { hp: 11, shield: true, r: 0.65, speed: 3.1, col: [0xc4203a, 0xffe9c2, 0xffb11f] },
  drone: { hp: 6, armor: 2, r: 0.65, speed: 3.4, fly: 2.4, light: true, col: [0xc77a2a, 0xf3b750, 0xf6e3a1] },
};
const goo = () => piece('goo', () => { const g = r => new THREE.SphereGeometry(r, 10, 8); return [[g(0.5), 0xffb11f, [0, 0.12, 0], [0, 0, 0], [1.5, 0.4, 1.5]], [g(0.2), 0xffc94a, [0.55, 0.25, 0.3]], [g(0.24), 0xffc94a, [-0.5, 0.25, -0.2]], [g(0.17), 0xffc94a, [0.05, 0.3, -0.6]]]; }, { w: 0.03, shadow: false });

export class Foe {
  constructor(G, type, x, z, room, delay = 0) {
    const d = DEF[type]; Object.assign(this, { G, type, x, z, room, y: d.fly || 0, hp: d.hp, max: d.hp, armor: d.armor || 0, shield: !!d.shield, capped: type === 'spitcap', r: d.r, speed: d.speed, fly: d.fly || 0, light: !!d.light, col: d.col, kx: 0, kz: 0, stuck: 0, stun: 0, t: rand(0.3, 1), st: 'idle', spawn: -delay, a: Math.PI * rand(), orbit: pick([-1, 1]), walk: rand(9), wing: rand(9), flashT: 0, squash: 0, isFoe: true });
    this.m = foeModels[type](); this.m.root.position.set(x, this.y, z); this.m.root.scale.setScalar(0.001); this.goo = goo(); this.goo.visible = false; this.m.root.add(this.goo); G.world.add(this.m.root);
  }
  get active() { return !this.dead && this.spawn > 0.35; }
  get airborne() { return this.y > 1.1; }
  get wants() { return this.airborne || this.shield || this.capped ? 'whip' : this.armor > 0 || this.rolling ? 'hammer' : null; }
  tell(kind, o, snd = 'tell') { this.tele = this.G.fx.tele(kind, o); this.G.sfx(snd); this.G.fx.sign('alert', this.x, this.y + this.m.mark + 0.35, this.z, Math.min(0.7, o.dur), 0.75); }
  cancel() { this.G.fx.kill(this.tele); this.tele = null; if (this.st !== 'idle') { this.st = 'idle'; this.t = rand(0.7, 1.3); } this.rolling = false; this.token(false); }
  token(on) { if (on && !this.tok) { if (this.G.tokens >= this.G.maxTokens) return false; this.G.tokens++; this.tok = true; } if (!on && this.tok) { this.G.tokens--; this.tok = false; } return true; }
  hint(form) { if (this.hintT > 0) return; this.hintT = 0.9; this.G.fx.sign(form, this.x, this.y + this.m.mark + 0.3, this.z, 1, 1.05); }

  // Returns what happened so the player's swing can react: false (missed), 'block', 'armor', 'hit'
  hit(form, dmg, a, power = 1) {
    const { G } = this, sx = Math.sin(a), sz = Math.cos(a), fx = G.fx;
    if (form === 'hammer') {
      if (this.airborne) { this.hint('whip'); return false; }
      if (this.shield) { this.hint('whip'); this.kx += sx * 5; this.kz += sz * 5; G.sfx('clank'); fx.spark(this.x - sx * 0.7, 1, this.z - sz * 0.7, [0xffffff, 0xdfe7ee], 8); return 'block'; }
      if (this.capped) { this.hint('whip'); this.squash = 0.3; G.sfx('clank'); fx.spark(this.x, 1.2, this.z, [0xb666e0, 0xffffff], 8); return 'block'; }
      if (this.rolling) { this.cancel(); this.stun = 2.6; this.flip = true; this.kx = sx * 7; this.kz = sz * 7; G.sfx('crack'); fx.spark(this.x, 0.8, this.z, this.col, 14); }
      if (this.armor > 0) { this.armor -= power > 1 || G.has('chisel') ? 2 : 1; this.flashT = 0.09; this.squash = 0.3; this.kx += sx * 4; this.kz += sz * 4; if (this.armor <= 0) { this.cancel(); this.armor = 0; this.m.armor.visible = false; this.stun = 1.3; G.sfx('crack'); G.shake(0.25); fx.spark(this.x, 0.9, this.z, this.col.slice(0, 2), 22, { v: 7, up: 7, s: 0.17 }); return 'armor'; } G.sfx('clank'); fx.spark(this.x, 1, this.z, [0xffe0a0, 0xffffff], 10); return 'armor'; }
    } else {
      if (this.shield) { this.shield = false; this.m.shield.visible = false; this.cancel(); this.stun = 1.5; G.sfx('crack'); fx.spark(this.x + sx * -0.6, 1, this.z + sz * -0.6, [0xdfe7ee, 0xffb11f, 0xe9402f], 16, { v: 6, up: 6 }); G.sfx('stick'); G.throwShield(this); return 'hit'; }
      if (this.capped) { this.capped = false; this.cancel(); this.stun = 0; this.open = 4; G.sfx('stick'); fx.spark(this.x, 1.5, this.z, [0xb666e0, 0xfff3e0], 12); return 'hit'; }
      if (this.rolling) { this.hint('hammer'); G.sfx('tink'); return 'block'; }
      if (this.armor > 0 && !this.airborne) { this.hint('hammer'); G.sfx('tink'); fx.spark(this.x, 1, this.z, 0xffffff, 5); return 'block'; }
      const p = G.player, d = Math.min(dist(p, this), 1.75);
      if (this.speed) { this.cancel(); this.pull = { t: 0.2, x: p.x + sx * d, z: p.z + sz * d }; this.stuck = (this.fly ? 2.2 : 1.5) + (G.has('twang') ? 0.9 : 0); this.fallen = !!this.fly; }
      G.sfx('stick'); fx.spark(this.x, this.y + 0.5, this.z, [0xffb11f, 0xffd35c], 10, { v: 3 }); if (this.armor > 0) return 'hit';
    }
    const sticky = this.stuck > 0 && form === 'hammer'; if (sticky) dmg += G.has('fury') ? 2 : 1;
    this.hp -= dmg; this.flashT = 0.09; this.squash = 0.35;
    if (form === 'hammer') { if (this.st !== 'idle' && this.type !== 'guard') this.cancel(); else if (power > 1) this.cancel(); const k = this.speed ? (this.light ? 9 : 5) * power : 0; this.kx = sx * k; this.kz = sz * k; this.stun = Math.max(this.stun, 0.35); if (sticky || power > 1) this.stuck = Math.min(this.stuck, 0.3); G.sfx(sticky || power > 1 ? 'smash' : 'hit'); fx.spark(this.x, this.y + 0.6, this.z, sticky ? [0xffb11f, 0xffe27a, 0xffffff] : [...this.col, 0xffffff], sticky ? 20 : 11, { v: 6, up: 5 }); }
    if (this.hp <= 0) this.die(sx, sz);
    return 'hit';
  }
  die(sx = 0, sz = 0, quiet) {
    if (this.dead) return; this.dead = true; this.cancel(); const { G } = this; G.world.remove(this.m.root);
    if (!quiet) { G.sfx('poof'); G.fx.spark(this.x, this.y + 0.6, this.z, [...this.col, 0xffffff], 26, { v: 7, up: 7, s: 0.18, life: 0.7 }); G.foeDown(this); }
  }
  update(dt) {
    const { G, m } = this, p = G.player; this.spawn += dt;
    if (this.spawn < 0) return; if (!this.popped) { this.popped = true; G.sfx('poof'); G.fx.spark(this.x, this.y + 0.4, this.z, [0xffffff, this.col[0]], 14, { v: 4 }); }
    const sc = outBack(clamp(this.spawn / 0.4, 0.01, 1)); this.hintT = (this.hintT || 0) - dt;
    if (this.falling) { this.vy -= 30 * dt; this.y += this.vy * dt; this.x += this.kx * dt; this.z += this.kz * dt; m.root.position.set(this.x, this.y, this.z); m.root.rotation.x += dt * 9; if (this.y < -7) { this.die(0, 0, true); G.foeDown(this, true); } return; }
    // being pulled, knocked or stuck
    if (this.pull) { const q = this.pull; q.t -= dt; this.x = damp(this.x, q.x, 22, dt); this.z = damp(this.z, q.z, 22, dt); if (q.t <= 0) this.pull = null; }
    const kn = Math.hypot(this.kx, this.kz); this.x += this.kx * dt; this.z += this.kz * dt; this.kx = damp(this.kx, 0, 6, dt); this.kz = damp(this.kz, 0, 6, dt);
    const c = G.clampTo(this.x, this.z, 0.35, this.room); if (c) { if (kn > 6.5 && this.light && !this.airborne && Math.hypot(c.x - this.x, c.z - this.z) > 0.08) { this.falling = true; this.vy = 3; this.cancel(); G.sfx('dodge'); return; } this.bump = Math.atan2(c.x - this.x, c.z - this.z); this.x = c.x; this.z = c.z; }
    const e = G.pushOut(this.x, this.z, this.r * 0.8); if (e) { this.bump = Math.atan2(e.x - this.x, e.z - this.z); this.x = e.x; this.z = e.z; }
    const free = this.active && this.stuck <= 0 && this.stun <= 0 && !p.dead; this.stuck -= dt; this.stun -= dt; if (this.stun <= 0) this.flip = false; if (this.stuck <= 0) this.fallen = false;
    const ty = this.fly && !this.fallen && this.stun <= 0 ? this.fly + Math.sin(this.spawn * 3) * 0.15 + (this.dip || 0) : 0; this.y = damp(this.y, ty, this.fallen ? 16 : 5, dt);
    this.moving = 0; if (free) this.think(dt, p);
    // picture
    this.flashT -= dt; const fl = this.flashT > 0; if (fl !== this.fl) { this.fl = fl; flash(m.root, fl); }
    this.squash = damp(this.squash, 0, 10, dt); this.walk += this.moving * dt * 3.4; this.wing += dt * 55;
    const tell = this.st === 'tell' ? Math.sin(this.spawn * 60) * 0.03 : 0, q = this.squash + (this.crouch || 0);
    m.root.position.set(this.x + tell, this.y, this.z); m.root.rotation.set(0, this.a, 0); m.root.scale.set(sc * (1 + q * 0.5), sc * (1 - q * 0.6), sc * (1 + q * 0.5));
    m.body.position.y = Math.abs(Math.sin(this.walk)) * (this.moving ? 0.12 : 0); m.body.rotation.z = this.moving ? Math.sin(this.walk) * 0.09 : 0; if (m.legs) m.legs.rotation.y = this.moving ? Math.sin(this.walk * 2) * 0.12 : 0;
    m.body.rotation.x = damp(m.body.rotation.x, this.st === 'tell' ? -0.22 : this.st === 'go' ? 0.25 : 0, 14, dt); if (this.flip) { m.body.rotation.z = Math.PI; m.body.position.y = 0.95 + Math.sin(this.spawn * 14) * 0.04; }
    if (m.wl) { const w = this.fallen ? 0.7 : Math.sin(this.wing) * 0.6; m.wl.rotation.z = -w - 0.15; m.wr.rotation.z = w + 0.15; }
    const blink = this.spawn % 3.1 < 0.1 ? 0.1 : 1, big = this.st === 'tell' ? 1.35 : this.stuck > 0 || this.stun > 0 ? 0.65 : 1; m.eyes.scale.set(big, big * blink, 1);
    this.goo.visible = this.stuck > 0; this.goo.position.y = this.fly ? 0.05 : 0;
    if (m.ball) { m.ball.visible = !!this.rolling; m.body.visible = !this.rolling; m.ball.rotation.x += dt * 14; }
    if (m.cap) { m.cap.position.y = damp(m.cap.position.y, this.capped ? 0.72 : 1.35, 12, dt); m.cap.rotation.x = damp(m.cap.rotation.x, this.capped ? 0 : -0.9, 12, dt); }
    if (m.spear) m.spear.position.z = damp(m.spear.position.z, this.st === 'go' ? 1.0 : this.st === 'tell' ? -0.5 : 0.1, 22, dt);
  }
  face(p, dt, k = 7) { this.a += clamp(angDiff(this.a, angTo(this, p)), -k * dt, k * dt); }
  step(a, sp, dt) { sp *= this.G.foeSpeed; this.x += Math.sin(a) * sp * dt; this.z += Math.cos(a) * sp * dt; this.moving = sp; }
  touch(p, r, dmg = 1) { if (dist(this, p) < r + 0.35) return this.G.hurtPlayer(dmg, this.x, this.z); return false; }
  think(dt, p) { const d = dist(this, p); this.t -= dt; this[this.type](dt, p, d); }
  roam(dt, p, d, near) { this.face(p, dt); const a = angTo(this, p); if (d > near) this.step(a + Math.sin(this.spawn * 1.3 + this.walk * 0.02) * 0.35, this.speed, dt); else if (d < near - 0.9) this.step(a + Math.PI, this.speed * 0.6, dt); else this.step(a + this.orbit * Math.PI / 2, this.speed * 0.4, dt); }

  aphid(dt, p, d) {
    if (this.st === 'idle') { this.roam(dt, p, d, 2.7); if (this.t <= 0 && d < 3.6 && this.token(true)) { this.st = 'tell'; this.t = 0.5; this.la = angTo(this, p); this.a = this.la; this.crouch = 0.3; this.tell('line', { x: this.x, z: this.z, a: this.la, len: 3.6, w: 1.2, dur: 0.5 }); } }
    else if (this.st === 'tell') { if (this.t <= 0) { this.st = 'go'; this.t = 0.24; this.crouch = -0.15; this.G.sfx('swing', 1.4); } }
    else if (this.st === 'go') { this.step(this.la, 14 / this.G.foeSpeed, dt); this.touch(p, this.r); if (this.t <= 0) { this.st = 'rest'; this.t = 0.65; this.crouch = 0.12; } }
    else if (this.t <= 0) { this.crouch = 0; this.st = 'idle'; this.t = rand(1.1, 1.9); this.token(false); }
  }
  beetle(dt, p, d) {
    if (this.st === 'idle') { this.roam(dt, p, d, 4); if (this.t <= 0 && d < 7.5 && this.token(true)) { this.st = 'tell'; this.t = 0.75; this.la = angTo(this, p); this.a = this.la; this.tell('line', { x: this.x, z: this.z, a: this.la, len: 8, w: 1.7, dur: 0.75 }); } }
    else if (this.st === 'tell') { if (this.t <= 0) { this.st = 'go'; this.t = 0.55; this.bump = null; this.G.sfx('dodge', 0.7); } }
    else if (this.st === 'go') { this.step(this.la, 14 / this.G.foeSpeed, dt); this.G.fx.spark(this.x, 0.1, this.z, 0xf0e0c0, 1, { v: 2, up: 2, s: 0.16 }); this.touch(p, this.r); if (this.t <= 0 || this.bump != null) { this.st = 'rest'; this.t = 1; } }
    else if (this.t <= 0) { this.st = 'idle'; this.t = rand(1.2, 2.2); this.token(false); }
    this.bump = null;
  }
  flyRound(dt, p, d, want) { this.face(p, dt); const a = angTo(this, p); if (d > want + 1) this.step(a, this.speed, dt); else if (d < want - 1) this.step(a + Math.PI, this.speed, dt); else this.step(a + this.orbit * Math.PI / 2, this.speed * 0.6, dt); if (rand() < dt * 0.2) this.orbit *= -1; }
  scout(dt, p, d) {
    if (this.st === 'idle') { this.flyRound(dt, p, d, 4.6); if (this.t <= 0 && d < 8 && this.token(true)) { this.st = 'tell'; this.t = 0.65; this.la = angTo(this, p); this.a = this.la; this.tell('line', { x: this.x, z: this.z, a: this.la, len: 8.5, w: 0.6, dur: 0.65 }); } }
    else if (this.st === 'tell') { this.a = this.la; if (this.t <= 0) { this.G.shoot(this.x, this.z, this.la, 13); this.kx = -Math.sin(this.la) * 4; this.kz = -Math.cos(this.la) * 4; this.st = 'rest'; this.t = 0.5; this.token(false); } }
    else if (this.t <= 0) { this.st = 'idle'; this.t = rand(1.6, 2.8); }
  }
  drone(dt, p, d) {
    if (this.st === 'idle') { this.flyRound(dt, p, d, 4.2); if (this.t <= 0 && d < 8 && this.token(true)) { this.st = 'tell'; this.t = 0.9; const x = p.x + p.vx * 0.35, z = p.z + p.vz * 0.35; this.aim = { x, z }; this.tell('circle', { x, z, r: 1.7, dur: 0.9 }); this.G.lob(this.x, this.y + 0.3, this.z, x, z, 0.9, 1.7, 0xd06bff); } }
    else if (this.st === 'tell') { if (this.t <= 0) { this.st = 'rest'; this.t = 0.4; this.token(false); this.tele = null; } }
    else if (this.t <= 0) { this.st = 'idle'; this.t = rand(1.5, 2.6); }
  }
  pillbug(dt, p, d) {
    if (this.st === 'idle') { this.roam(dt, p, d, 4.5); if (this.t <= 0 && d < 9 && this.token(true)) { this.st = 'tell'; this.t = 0.65; this.la = angTo(this, p); this.a = this.la; this.crouch = 0.3; this.tell('line', { x: this.x, z: this.z, a: this.la, len: 7, w: 1.4, dur: 0.65 }); } }
    else if (this.st === 'tell') { if (this.t <= 0) { this.st = 'roll'; this.t = 2.8; this.crouch = 0; this.rolling = true; this.bump = null; } }
    else if (this.st === 'roll') { if (this.bump != null) { const nx = Math.sin(this.bump), nz = Math.cos(this.bump), dx = Math.sin(this.la), dz = Math.cos(this.la), dot = dx * nx + dz * nz; if (dot < 0) { this.la = Math.atan2(dx - 2 * dot * nx, dz - 2 * dot * nz); if (rand() < 0.6) this.la += clamp(angDiff(this.la, angTo(this, p)), -0.6, 0.6); this.G.sfx('tink', 0.6); this.G.fx.spark(this.x, 0.4, this.z, 0xf0e0c0, 6); } this.bump = null; } this.a = this.la; this.step(this.la, 8.6, dt); this.touch(p, this.r); if (this.t <= 0) { this.rolling = false; this.st = 'rest'; this.t = 0.9; this.token(false); } }
    else if (this.t <= 0) { this.st = 'idle'; this.t = rand(1, 2); }
    if (this.st !== 'roll') this.bump = null;
  }
  spitcap(dt, p, d) {
    this.face(p, dt, 5); if (!this.capped) { this.open -= dt; if (this.open <= 0) { this.capped = true; this.G.sfx('tock'); } return; }
    if (this.t <= 0 && d < 12) { this.t = rand(2.6, 3.4); this.squash = 0.4; this.G.sfx('shoot', 0.7); for (let i = 0; i < 3; i++) { const a = rand(TAU), o = i ? rand(1.2, 2.6) : 0, x = p.x + p.vx * 0.3 + Math.sin(a) * o, z = p.z + p.vz * 0.3 + Math.cos(a) * o; this.G.fx.tele('circle', { x, z, r: 1.35, dur: 1.05 + i * 0.12 }); this.G.lob(this.x, 1.6, this.z, x, z, 1.05 + i * 0.12, 1.35, 0xb666e0); } }
  }
  shieldbug(dt, p, d) {
    if (this.st === 'idle') { this.roam(dt, p, d, 2.3); if (this.t <= 0 && d < 3 && this.token(true)) { this.st = 'tell'; this.t = 0.6; this.la = angTo(this, p); this.a = this.la; this.tell('cone', { x: this.x, z: this.z, a: this.la, r: 3.1, h: 0.75, dur: 0.6 }); } }
    else if (this.st === 'tell') { this.a = this.la; if (this.t <= 0) { this.st = 'go'; this.t = 0.16; this.G.sfx('swing', 0.8); if (d < 3.4 && Math.abs(angDiff(this.la, angTo(this, p))) < 0.85) this.G.hurtPlayer(1, this.x, this.z); } }
    else if (this.st === 'go') { this.step(this.la, 9, dt); if (this.t <= 0) { this.st = 'rest'; this.t = 0.8; } }
    else if (this.t <= 0) { this.st = 'idle'; this.t = rand(1, 1.9); this.token(false); }
  }
  guard(dt, p, d) {
    if (this.st === 'idle') { this.roam(dt, p, d, 3.4); if (this.t <= 0 && d < 5 && this.token(true)) { this.combo = 2; this.wind(p, 0.6); } }
    else if (this.st === 'tell') { this.a = this.la; if (this.t <= 0) { this.st = 'go'; this.t = 0.2; this.G.sfx('swing', 1.2); } }
    else if (this.st === 'go') { this.step(this.la, 13 / this.G.foeSpeed, dt); const dx = p.x - this.x, dz = p.z - this.z, f = dx * Math.sin(this.la) + dz * Math.cos(this.la), s = Math.abs(dx * Math.cos(this.la) - dz * Math.sin(this.la)); if (f > -0.5 && f < 2.3 && s < 0.75) this.G.hurtPlayer(1, this.x, this.z); if (this.t <= 0) { if (--this.combo > 0) this.wind(p, 0.42); else { this.st = 'rest'; this.t = 1.1; } } }
    else if (this.t <= 0) { this.st = 'idle'; this.t = rand(1, 1.8); this.token(false); }
  }
  wind(p, dur) { this.st = 'tell'; this.t = dur; this.la = angTo(this, p); this.a = this.la; this.tell('line', { x: this.x, z: this.z, a: this.la, len: 4.6, w: 1.2, dur }); }
}
