// The three bosses. Each has a guarded state, clear tells, and an opening that needs both weapon forms.
import { TAU, clamp, damp, dist, angTo, angDiff, rand, pick, lerp } from './core.js';
import { bossModels, foeModels, flash, glow, WHIP } from './look.js';

class Boss {
  constructor(G, room, hp, model) {
    Object.assign(this, { G, room, hp, max: hp, m: model, y: 0, a: 0, st: 'enter', t: 1.6, phase: 1, time: 0, flashT: 0, squash: 0, wing: 0, isFoe: true, isBoss: true, stuck: 0, count: 0, kx: 0, kz: 0 });
    this.zone = { x: room.x, z: room.z, r: room.def.size[0] - 0.5 }; this.halo = glow(WHIP, 4, 0.8); this.halo.visible = false; G.world.add(model.root, this.halo); G.sfx('roar');
  }
  get active() { return !this.dead && this.st !== 'enter'; }
  get airborne() { return this.y > 1.3; }
  tell(kind, o, snd = 'bigtell') { this.G.sfx(snd); this.G.fx.sign('alert', this.x, this.y + this.m.mark, this.z, Math.min(0.8, o.dur), 1.3); return this.G.fx.tele(kind, o); }
  hintT = 0;
  hint(form) { if (this.hintT > 0) return; this.hintT = 1; this.G.fx.sign(form, this.x, this.y + this.m.mark, this.z, 1.1, 1.4); }
  damage(n, a, form) {
    const { G } = this; this.hp -= n; this.flashT = 0.08; this.squash = 0.2; G.sfx(n >= 3 ? 'smash' : 'hit'); G.fx.spark(this.x + Math.sin(a) * -1, this.y + 1.2, this.z + Math.cos(a) * -1, [0xffb11f, 0xffffff, ...this.col], 14, { v: 7, up: 6, s: 0.16 }); G.bossHp(this.hp / this.max);
    if (this.hp <= 0) { this.dead = true; this.G.fx.clear(); this.st = 'dead'; this.t = 0; this.halo.visible = false; G.bossDown(this); }
    return 'hit';
  }
  chip(n) { const { G } = this; this.hp = Math.max(1, this.hp - n); G.sfx('clank'); G.fx.spark(this.x, this.y + 1.4, this.z, [0xffffff, 0xffe0a0], 6); G.bossHp(this.hp / this.max); return 'block'; }
  nextPhase() { const f = this.hp / this.max, ph = f < 0.34 ? 3 : f < 0.67 ? 2 : 1; if (ph > this.phase) { this.phase = ph; return true; } return false; }
  clampZone(m = 0) { const z = this.zone, dx = this.x - z.x, dz = this.z - z.z, d = Math.hypot(dx, dz), r = z.r - m; if (d > r) { this.x = z.x + dx / d * r; this.z = z.z + dz / d * r; return true; } return false; }
  face(p, dt, k = 3) { this.a += clamp(angDiff(this.a, angTo(this, p)), -k * dt, k * dt); }
  go(a, v, dt) { this.x += Math.sin(a) * v * dt; this.z += Math.cos(a) * v * dt; }
  onLine(p, a, len, w) { const dx = p.x - this.x, dz = p.z - this.z, f = dx * Math.sin(a) + dz * Math.cos(a), s = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)); return f > -1 && f < len && s < w / 2 + 0.25; }
  base(dt) {
    this.time += dt; this.t -= dt; this.hintT -= dt; this.flashT -= dt; const f = this.flashT > 0; if (f !== this.fl) { this.fl = f; flash(this.m.root, f); }
    this.squash = damp(this.squash, 0, 9, dt); this.wing += dt * (this.fast ? 60 : 38);
    if (this.wave) { const w = this.wave, p = this.G.player; w.t += dt; const r = w.r * w.t / w.dur; if (!w.hit && Math.abs(dist(p, w) - r) < 0.45 && this.G.hurtPlayer(1, w.x, w.z)) w.hit = true; if (w.t > w.dur) this.wave = null; }
    const show = this.st === 'tired' || this.st === 'wilt'; this.halo.visible = show; if (show) { this.halo.position.set(this.x, this.y + 1.6, this.z + 0.5); this.halo.scale.setScalar(5 + Math.sin(this.time * 7)); if (this.hintT <= 0) this.hint('whip'); }
    const b = this.time % 3.7 < 0.12 ? 0.1 : 1; this.m.eyes.scale.y = this.dazed ? 0.3 : b;
  }
  sendWave(r = 11, dur = 1.25) { this.wave = { x: this.x, z: this.z, r, dur, t: 0 }; this.G.fx.tele('wave', { x: this.x, z: this.z, r, dur, c: 0xff7a2a }); }
  dazeStars(dt) { this.starT = (this.starT || 0) - dt; if (this.starT <= 0) { this.starT = 0.12; const a = this.time * 5; this.G.fx.spark(this.x + Math.sin(a) * 1.3, this.y + this.m.mark - 0.6, this.z + Math.cos(a) * 1.3, 0xffe06b, 1, { v: 0.3, up: 0.5, g: 0, s: 0.16, spread: 0 }); } }
}

export class Beetle extends Boss {
  constructor(G, room) { super(G, room, 72, bossModels.beetle()); this.r = 2; this.x = room.x; this.z = room.z - 6; this.col = [0xb5283c, 0xe5574f]; }
  get dazed() { return this.st === 'stun'; }
  get wants() { return this.st === 'tired' ? 'whip' : this.airborne ? null : 'hammer'; }
  hit(form, dmg, a, power) {
    if (this.st === 'tired' && form === 'whip') { this.st = 'fall'; this.t = 0.25; this.G.sfx('stick'); return 'hit'; }
    if (this.airborne) { if (this.st === 'tired') this.hint('whip'); return false; }
    if (this.dazed) return this.damage(form === 'whip' ? 1 : dmg + (power > 1 ? 1 : 0), a, form);
    if (form === 'whip') { this.hint('hammer'); this.G.sfx('tink'); return 'block'; }
    return this.chip(1);
  }
  stun(t) { this.st = 'stun'; this.t = t; this.G.sfx('crack'); this.G.shake(0.6); this.G.stop(0.08); }
  update(dt) {
    const { G, m } = this, p = G.player; this.base(dt); const d = dist(this, p), hard = this.phase; let walk = 0, open = 0, jaw = 0.12 * Math.sin(this.time * 3), ty = 0, tilt = 0;
    if (!this.dead && this.st !== 'enter') switch (this.st) {
      case 'idle': this.face(p, dt, 2.6); if (d > 5) { this.go(this.a, 2.6, dt); walk = 1; }
        if (this.t <= 0) { if (this.nextPhase()) { G.sfx('roar'); G.shake(0.4); G.summon(hard === 1 ? [['aphid', -5, 0], ['aphid', 5, 0]] : [['scout', -5, 0], ['scout', 5, 0]]); this.next = 'fly'; }
          const c = this.next || (d < 5.5 ? pick(['snip', 'stomp', 'snip']) : pick(['charge', 'charge', hard > 1 ? 'fly' : 'charge'])); this.next = null; this.since = (this.since || 0) + 1; this.begin(this.since > 2 && c !== 'fly' ? (this.since = 0, 'charge') : c, p); } break;
      case 'chargeTell': this.a = this.la; jaw = 0.5; tilt = -0.15; this.go(this.la, -1.2, dt); if (this.t <= 0) { this.st = 'charge'; this.t = 1.6; G.sfx('dodge', 0.5); } break;
      case 'charge': this.go(this.la, 21, dt); walk = 3; tilt = 0.12; G.fx.spark(this.x, 0.2, this.z, 0xf0e0c0, 2, { v: 3, up: 3, s: 0.25 }); if (dist(this, p) < 2.5) G.hurtPlayer(1, this.x, this.z);
        if (this.clampZone(1.2) || this.t <= 0) { this.stun(hard === 3 ? 2.9 : 3.5); G.fx.spark(this.x + Math.sin(this.la) * 2, 1.2, this.z + Math.cos(this.la) * 2, [0xffffff, 0xffe0a0, 0x9a6238], 30, { v: 8, up: 8, s: 0.2 }); } break;
      case 'stun': jaw = 0.6; open = 0.5; this.dazeStars(dt); if (this.t <= 0) { this.st = 'idle'; this.t = 0.5; } break;
      case 'snipTell': this.a = this.la; jaw = 0.9; tilt = -0.1; if (this.t <= 0) { this.st = 'rest'; this.t = 0.75; this.snap = 0.3; G.sfx('crack'); G.sfx('swing'); if (d < 6 && Math.abs(angDiff(this.la, angTo(this, p))) < 0.95) G.hurtPlayer(1, this.x, this.z); this.x += Math.sin(this.la) * 0.8; this.z += Math.cos(this.la) * 0.8; if (hard > 1 && !this.twice) { this.twice = true; this.begin('snip', p, 0.6); } else this.twice = false; } break;
      case 'stompTell': tilt = -0.35; ty = 0.5; if (this.t <= 0) { this.st = 'rest'; this.t = 0.9; G.sfx('slam'); G.shake(0.5); if (d < 4.4) G.hurtPlayer(1, this.x, this.z); this.sendWave(); } break;
      case 'rest': jaw = -0.25; if (this.t <= 0) { this.st = 'idle'; this.t = lerp(1.0, 0.45, (hard - 1) / 2); } break;
      case 'up': ty = 6; open = 1.1; this.go(angTo(this, p), Math.min(d * 2, 9), dt); if (this.t <= 0) { if (this.slams-- > 0) { this.st = 'dropTell'; this.t = 0.95; this.tx = p.x + p.vx * 0.25; this.tz = p.z + p.vz * 0.25; this.tell('circle', { x: this.tx, z: this.tz, r: 3, dur: 0.95 }); } else { this.st = 'tired'; this.t = 5; } } break;
      case 'dropTell': ty = this.t < 0.18 ? 0 : 6; open = 1.1; this.x = damp(this.x, this.tx, 7, dt); this.z = damp(this.z, this.tz, 7, dt); if (this.t < 0.18) this.y = damp(this.y, 0, 25, dt); if (this.t <= 0) { this.y = 0; G.sfx('slam'); G.shake(0.6); if (Math.hypot(p.x - this.tx, p.z - this.tz) < 3.1) G.hurtPlayer(1, this.x, this.z); if (hard === 3) this.sendWave(7, 0.9); G.fx.spark(this.x, 0.3, this.z, [0xf0e0c0, 0xffffff], 24, { v: 9, up: 5, s: 0.22 }); this.st = 'up'; this.t = 0.75; } break;
      case 'tired': ty = 2.4; open = 0.8; this.face(p, dt); this.go(angTo(this, p), d > 5 ? 2 : -0.5, dt); if (this.t <= 0) { this.st = 'idle'; this.t = 0.5; } break;
      case 'fall': this.y = damp(this.y, 0, 20, dt); if (this.t <= 0) { this.y = 0; this.stun(4.4); G.sfx('slam'); G.fx.spark(this.x, 0.3, this.z, [0xffb11f, 0xffe27a], 30, { v: 8, up: 7, s: 0.2 }); } break;
    } else if (this.st === 'enter' && this.t <= 0) { this.st = 'idle'; this.t = 0.8; }
    if (this.st !== 'charge') this.clampZone(1.2); if (this.st !== 'fall') this.y = damp(this.y, ty, 7, dt);
    const nose = !this.airborne && d < 1.9 && !p.dead; if (nose) { const a = angTo(this, p); p.x = this.x + Math.sin(a) * 1.9; p.z = this.z + Math.cos(a) * 1.9; }
    this.snap = Math.max(0, (this.snap || 0) - dt); this.step = (this.step || 0) + walk * dt * 9; const q = this.squash;
    if (this.dead) { m.body.rotation.z = damp(m.body.rotation.z, Math.PI, 5, dt); m.body.position.y = damp(m.body.position.y, 2.6, 5, dt); m.root.scale.setScalar(1); m.root.position.set(this.x, 0, this.z); return; }
    m.root.position.set(this.x, this.y + (this.st === 'enter' ? Math.max(0, this.t) * 9 : 0), this.z); m.root.rotation.y = this.a; m.root.scale.set(1 + q * 0.4, 1 - q * 0.5, 1 + q * 0.4);
    m.body.rotation.x = damp(m.body.rotation.x, tilt, 10, dt); m.body.position.y = Math.abs(Math.sin(this.step)) * 0.15; m.body.rotation.z = Math.sin(this.step) * 0.04 + (this.dazed ? Math.sin(this.time * 6) * 0.06 : 0); m.legs.rotation.y = Math.sin(this.step * 2) * 0.08 * walk;
    this.open = damp(this.open || 0, open, 9, dt); m.shell[0].rotation.z = -this.open; m.shell[1].rotation.z = this.open; const wv = this.airborne || this.st === 'up'; m.wl.visible = m.wr.visible = this.open > 0.2; const w = wv ? Math.sin(this.wing) * 0.5 : 0.1; m.wl.rotation.z = -w - 0.2; m.wr.rotation.z = w + 0.2;
    this.jw = damp(this.jw || 0, this.snap > 0 ? -0.35 : jaw, 18, dt); m.jaw[0].rotation.y = -this.jw; m.jaw[1].rotation.y = this.jw;
  }
  begin(kind, p, t) {
    this.la = angTo(this, p); const { x, z } = this;
    if (kind === 'charge') { this.st = 'chargeTell'; this.t = this.phase === 3 ? 0.8 : 1; this.tell('line', { x, z, a: this.la, len: 22, w: 4, dur: this.t }); }
    if (kind === 'snip') { this.st = 'snipTell'; this.t = t || 0.8; this.tell('cone', { x, z, a: this.la, r: 5.8, h: 0.9, dur: this.t }); }
    if (kind === 'stomp') { this.st = 'stompTell'; this.t = 0.85; this.tell('circle', { x, z, r: 4.2, dur: 0.85 }); }
    if (kind === 'fly') { this.st = 'up'; this.t = 0.9; this.slams = this.phase + 1; this.G.sfx('roar'); }
  }
}

class Vine { // lies on the ground after a slam; hammer it apart
  constructor(boss, a, len) { Object.assign(this, { G: boss.G, boss, a, len, hp: 4, r: 0.9, y: 0, t: 0, isFoe: true, active: true, minor: true }); this.m = foeModels.vine(); this.G.world.add(this.m.root); this.sx = boss.px; this.sz = boss.pz; this.place(); }
  get wants() { return 'hammer'; }
  place() { const p = this.G.player, dx = p.x - this.sx, dz = p.z - this.sz, f = clamp(dx * Math.sin(this.a) + dz * Math.cos(this.a), 3, this.len - 0.5); this.x = this.sx + Math.sin(this.a) * f; this.z = this.sz + Math.cos(this.a) * f; }
  hit(form, dmg, a) { if (form === 'whip') { this.hint(); return 'block'; } this.hp -= dmg; this.fl = 0.08; flash(this.m.root, true); this.G.sfx('hit'); this.G.fx.spark(this.x, 0.6, this.z, [0x57b45c, 0xffe9c2, 0x8fdc72], 14); if (this.hp <= 0) { this.G.sfx('smash'); for (let i = 2; i < this.len; i += 1.2) this.G.fx.spark(this.sx + Math.sin(this.a) * i, 0.5, this.sz + Math.cos(this.a) * i, [0x57b45c, 0x3f9a4c], 6, { v: 4, s: 0.2 }); this.gone(); this.boss.vineCut(); } return 'hit'; }
  hint() { this.G.sfx('tink'); this.G.fx.sign('hammer', this.x, 1.8, this.z, 0.9, 1); }
  gone() { this.dead = true; this.active = false; this.G.world.remove(this.m.root); }
  update(dt) { this.t += dt; this.place(); if (this.fl > 0) { this.fl -= dt; if (this.fl <= 0) flash(this.m.root, false); } const s = Math.min(1, this.t * 9) * (this.t > 2.9 ? Math.max(0.01, 1 - (this.t - 2.9) * 3) : 1), r = this.m.root; r.position.set(this.sx, 0, this.sz); r.rotation.y = this.a; r.scale.set(1.25, 1.25, this.len / 6.6 * s); if (this.t > 3.2) this.gone(); }
}
export class Flytrap extends Boss {
  constructor(G, room) { super(G, room, 66, bossModels.flytrap()); this.px = this.x = room.x; this.pz = this.z = room.z - 6.5; this.r = 1.7; this.col = [0x57b45c, 0xff5f8a]; this.hx = this.px; this.hz = this.pz + 1; this.hy = 4.6; this.cut = 0; this.solid = { x: this.px, z: this.pz, r: 2.5 }; G.solids.push(this.solid); this.gape = 0; }
  get active() { return !this.dead && ['wilt', 'open', 'bitten'].includes(this.st); }
  get airborne() { return false; }
  get dazed() { return this.st === 'open'; }
  get wants() { return this.st === 'wilt' ? 'whip' : 'hammer'; }
  hit(form, dmg, a, power) {
    if (this.st === 'wilt') { if (form === 'whip') { this.st = 'open'; this.t = 5; this.G.sfx('stick'); this.G.sfx('crack'); this.G.shake(0.3); this.G.fx.spark(this.hx, 1.6, this.hz + 0.6, [0xffb11f, 0xff5f8a], 24, { v: 6, up: 6 }); return 'hit'; } this.hint('whip'); return this.chip(1); }
    if (this.st === 'open') return this.damage(form === 'whip' ? 1 : dmg + 1, a, form);
    if (form === 'whip') { this.hint('hammer'); this.G.sfx('tink'); return 'block'; } return this.damage(1, a, form);
  }
  vineCut() { if (this.dead) return; this.cut++; this.hp = Math.max(1, this.hp - 1); this.G.bossHp(this.hp / this.max); if (this.cut >= (this.phase === 1 ? 2 : 3)) { this.cut = 0; this.next = 'wilt'; } }
  update(dt) {
    const { G, m } = this, p = G.player; this.base(dt); const hard = this.phase; let tx = this.px + Math.sin(this.time * 1.3) * 0.9, ty = 4.4 + Math.sin(this.time * 2) * 0.25, tz = this.pz + 1.4, k = 5, gape = 0.25 + Math.sin(this.time * 2.4) * 0.1;
    if (this.dead) { ty = 0.9; tz = this.pz + 3.2; gape = 0; k = 3; }
    else switch (this.st) {
      case 'enter': ty = 5.4; gape = 0.9; if (this.t <= 0) { this.st = 'idle'; this.t = 0.5; } break;
      case 'idle': if (this.t <= 0) { if (this.next === 'wilt') { this.next = null; this.st = 'wilt'; this.t = 7; G.sfx('poof'); break; }
        if (this.nextPhase()) { G.sfx('roar'); G.shake(0.4); G.summon(hard === 1 ? [['aphid', -5, 2], ['aphid', 5, 2]] : [['spitcap', -6, 0], ['aphid', 5, 2], ['aphid', 0, 5]]); }
        this.n = (this.n || 0) + 1; this.begin(this.n % 2 ? 'vines' : pick(hard > 1 ? ['spit', 'bite', 'sweep'] : ['spit', 'bite']), p); } break;
      case 'vineTell': gape = 0.8; ty = 5.4; if (this.t <= 0) { this.st = 'rest'; this.t = 2.6; G.sfx('slam'); G.shake(0.5); for (const a of this.as) { this.x = this.px; this.z = this.pz; if (this.onLine(p, a, 17, 1.6)) G.hurtPlayer(1, this.px, this.pz); G.targets.push(new Vine(this, a, 16)); } } break;
      case 'spit': gape = 1; if (this.t <= 0) { this.t = 0.24; if (this.shots-- > 0) { const o = this.shots % 3 === 0 ? 0 : rand(1, 4), a = rand(TAU), x = p.x + Math.sin(a) * o + p.vx * 0.3, z = p.z + Math.cos(a) * o + p.vz * 0.3; G.fx.tele('circle', { x, z, r: 1.6, dur: 1 }); G.lob(this.hx, this.hy, this.hz + 1, x, z, 1, 1.6, 0xb8e04a); G.sfx('shoot', 0.7); } else { this.st = 'rest'; this.t = 1.1; } } break;
      case 'biteTell': gape = 1.1; ty = 5.6; tz = this.pz + 0.4; if (this.t <= 0) { this.st = 'bitten'; this.t = 1.5; G.sfx('crack'); G.shake(0.4); if (Math.hypot(p.x - this.bx, p.z - this.bz) < 2.6) G.hurtPlayer(1, this.bx, this.bz); this.hx = this.bx; this.hz = this.bz; this.hy = 0.9; G.fx.spark(this.bx, 0.3, this.bz, [0xffffff, 0xe3a173], 20, { v: 7, up: 5, s: 0.2 }); } break;
      case 'bitten': tx = this.bx; tz = this.bz; ty = 0.9; k = 20; gape = 0.1 + Math.abs(Math.sin(this.time * 14)) * 0.15; if (this.t <= 0) { if (hard === 3 && !this.again) { this.again = true; this.begin('bite', p); } else { this.again = false; this.st = 'rest'; this.t = 0.7; } } break;
      case 'sweepTell': gape = 0.6; if (this.t <= 0) { this.st = 'sweep'; this.t = 2.6; this.sv = foeModels.vine(); G.world.add(this.sv.root); G.sfx('slam'); } break;
      case 'sweep': { this.sa += this.sd * dt * 1.15; const r = this.sv.root; r.position.set(this.px, 0, this.pz); r.rotation.y = this.sa; r.scale.set(1.3, 1.3, 18 / 6.6); const d = Math.hypot(p.x - this.px, p.z - this.pz); if (d < 18 && Math.abs(angDiff(this.sa, Math.atan2(p.x - this.px, p.z - this.pz))) * d < 0.75) G.hurtPlayer(1, this.px, this.pz); if (this.t <= 0) { G.world.remove(r); this.sv = null; this.st = 'rest'; this.t = 0.8; } break; }
      case 'wilt': ty = 1.1; tz = this.pz + 3.9; tx = this.px; gape = 0; if (this.t <= 0) { this.st = 'idle'; this.t = 0.4; } break;
      case 'open': ty = 0.8; tz = this.pz + 3.9; tx = this.px; gape = 1.35; this.dazeStars(dt); if (this.t <= 0) { this.st = 'rest'; this.t = 0.6; G.sfx('crack'); } break;
      case 'rest': if (this.t <= 0) { this.st = 'idle'; this.t = lerp(0.7, 0.25, (hard - 1) / 2); } break;
    }
    if (this.dead && this.sv) { G.world.remove(this.sv.root); this.sv = null; }
    this.hx = damp(this.hx, tx, k, dt); this.hy = damp(this.hy, ty, k, dt); this.hz = damp(this.hz, tz, k, dt); this.x = this.hx; this.z = this.hz; this.y = this.active ? 0 : this.hy - 1;
    const q = this.squash, look = this.st === 'wilt' || this.st === 'open' || this.dead ? 0 : clamp(Math.atan2(p.x - this.hx, p.z - this.hz), -1, 1); this.a += clamp(angDiff(this.a, look), -4 * dt, 4 * dt);
    m.pot.position.set(this.px, 0, this.pz); m.head.position.set(this.hx, this.hy, this.hz); m.head.rotation.set(this.st === 'biteTell' ? -0.4 : this.st === 'bitten' ? 0.35 : 0.15, this.a, this.dazed ? Math.sin(this.time * 6) * 0.08 : 0); m.head.scale.set(1 + q * 0.4, 1 - q * 0.4, 1 + q * 0.4); m.pot.scale.set(1 + q * 0.1, 1, 1 + q * 0.1);
    this.gape = damp(this.gape, gape, 14, dt); m.jawT.rotation.x = -this.gape * 0.75; m.jawB.rotation.x = this.gape * 0.35; m.heart.visible = this.gape > 0.5;
    m.neck.forEach((n, i) => { const t = i / 9, u = 1 - t, cx = this.px + (this.px - this.hx) * 0.15, cz = this.pz - 0.8, cy = Math.max(4.6, this.hy + 0.4); n.position.set(u * u * this.px + 2 * u * t * cx + t * t * this.hx, u * u * 1.9 + 2 * u * t * cy + t * t * this.hy, u * u * this.pz + 2 * u * t * cz + t * t * (this.hz - 0.9)); n.scale.setScalar(1.05 - t * 0.35); n.rotation.y = this.a * t; });
  }
  begin(kind, p) {
    const { px: x, pz: z } = this, a = Math.atan2(p.x - x, p.z - z), hard = this.phase;
    if (kind === 'vines') { this.st = 'vineTell'; this.t = 0.95; this.as = hard === 1 ? [a - 0.22, a + 0.22] : [a - 0.5, a, a + 0.5]; this.as.forEach(q => this.tell('line', { x, z, a: q, len: 17, w: 1.6, dur: 0.95 })); }
    if (kind === 'spit') { this.st = 'spit'; this.t = 0.3; this.shots = 4 + hard * 2; }
    if (kind === 'bite') { this.st = 'biteTell'; this.t = 0.9; this.bx = p.x + p.vx * 0.2; this.bz = p.z + p.vz * 0.2; const c = Math.hypot(this.bx - this.zone.x, this.bz - this.zone.z); if (c > 10) { this.bx = this.zone.x + (this.bx - this.zone.x) / c * 10; this.bz = this.zone.z + (this.bz - this.zone.z) / c * 10; } this.tell('circle', { x: this.bx, z: this.bz, r: 2.6, dur: 0.9 }); }
    if (kind === 'sweep') { this.st = 'sweepTell'; this.t = 1.1; this.sd = a > 0 ? -1 : 1; this.sa = -1.5 * this.sd; this.tell('line', { x, z, a: this.sa, len: 18, w: 1.6, dur: 1.1 }); this.G.fx.sign('alert', p.x, 2.6, p.z, 0.8, 0.8); }
  }
}

export class Queen extends Boss {
  constructor(G, room) { super(G, room, 90, bossModels.queen()); this.r = 1.2; this.x = room.x; this.z = room.z - 6; this.y = 3; this.fast = true; this.col = [0xffb71c, 0xffd84a, 0x7d1f6b]; this.acts = 0; const s = room.islets[0]; this.zone2 = { x: s[1], z: s[2], r: s[3] - 0.5 }; }
  get active() { return !this.dead && !['enter', 'flee', 'wait'].includes(this.st); }
  get dazed() { return this.st === 'stun' || this.st === 'planted'; }
  get wants() { return this.st === 'tired' ? 'whip' : this.airborne ? null : 'hammer'; }
  hit(form, dmg, a, power) {
    if (this.st === 'tired' && form === 'whip') { this.st = 'fall'; this.t = 0.22; this.G.sfx('stick'); return 'hit'; }
    if (this.airborne) { if (this.st === 'tired') this.hint('whip'); return false; }
    if (this.st === 'planted') return form === 'whip' ? (this.hint('hammer'), this.G.sfx('tink'), 'block') : this.damage(dmg, a, form);
    if (this.st === 'stun') return this.damage(form === 'whip' ? 1 : dmg + (power > 1 ? 1 : 0), a, form); return this.chip(1);
  }
  update(dt) {
    const { G, m } = this, p = G.player; this.base(dt); const d = dist(this, p), hard = this.phase; let ty = 3, tilt = 0.1;
    if (this.dead) { this.y = damp(this.y, 0, 5, dt); m.body.rotation.x = damp(m.body.rotation.x, 0.9, 4, dt); m.crown.position.y = Math.max(0.6, m.crown.position.y - dt * 2.5); m.crown.position.z += dt * 0.5; m.root.position.set(this.x, this.y, this.z); return; }
    switch (this.st) {
      case 'enter': ty = 3.4; if (this.t <= 0) { this.st = 'idle'; this.t = 0.8; } break;
      case 'idle': this.face(p, dt, 5); { const a = angTo(this, p), s = d > 6.5 ? 4 : d < 4.5 ? -4 : 0; this.go(a, s, dt); this.go(a + Math.PI / 2, 2.2 * Math.sin(this.time * 0.7), dt); }
        if (this.t <= 0) { if (this.nextPhase()) { if (hard === 1) { this.st = 'flee'; this.t = 1.4; G.sfx('roar'); G.openHooks(this.room); G.say('She fled across the gap. Whip the glowing bud and follow her', 6); break; } G.sfx('roar'); G.shake(0.5); G.summon([['guard', -5, 0], ['drone', 5, 0]], this.zone); }
          if (this.acts >= 3) { this.acts = 0; this.st = 'tired'; this.t = 5; break; } this.acts++; let c; do c = pick(hard === 1 ? ['volley', 'dive', 'swoop'] : ['volley', 'dive', 'swoop', 'rain', 'dive']); while (c === this.lastAct); this.lastAct = c; this.begin(c, p); } break;
      case 'volleyTell': this.a = this.la; tilt = -0.3; if (this.t <= 0) { const n = hard === 3 ? 7 : 5; for (let i = 0; i < n; i++) G.shoot(this.x, this.z, this.la + (i - (n - 1) / 2) * 0.26, 12); G.sfx('shoot', 0.8); if (this.reps-- > 0) { this.begin('volley', p, this.reps, 0.55); } else { this.st = 'rest'; this.t = 0.8; } } break;
      case 'diveTell': ty = this.t < 0.16 ? 0 : 5; tilt = 0.5; this.x = damp(this.x, this.tx, 8, dt); this.z = damp(this.z, this.tz, 8, dt); if (this.t < 0.16) this.y = damp(this.y, 0, 28, dt); if (this.t <= 0) { this.y = 0; G.sfx('slam'); G.shake(0.5); G.fx.spark(this.x, 0.3, this.z, [0xffb11f, 0xffffff], 22, { v: 8, up: 5, s: 0.2 }); if (Math.hypot(p.x - this.tx, p.z - this.tz) < 2.5) G.hurtPlayer(1, this.x, this.z); if (hard === 3) this.sendWave(7, 0.95); if (this.reps-- > 0) this.begin('dive', p, this.reps, 0.8); else { this.st = 'planted'; this.t = 2.1; G.sfx('crack'); } } break;
      case 'planted': ty = 0; tilt = 0.75; this.dazeStars(dt); if (this.t <= 0) { this.st = 'rest'; this.t = 0.5; } break;
      case 'swoopTell': ty = 1; this.a = this.la; tilt = -0.35; this.go(this.la, -1.5, dt); if (this.t <= 0) { this.st = 'swoop'; this.t = 0.75; G.sfx('dodge', 0.6); } break;
      case 'swoop': ty = 0.6; tilt = 0.8; this.go(this.la, 25, dt); if (dist(this, p) < 1.9) G.hurtPlayer(1, this.x, this.z); G.fx.spark(this.x, 0.8, this.z, [0xffd35c, 0xffffff], 2, { v: 2, up: 1, g: 2 }); if (this.t <= 0 || this.clampZone(1)) { if (this.reps-- > 0) this.begin('swoop', p, this.reps, 0.6); else { this.st = 'rest'; this.t = 0.9; } } break;
      case 'rain': ty = 4.5; if (this.t <= 0) { this.t = 0.16; if (this.reps-- > 0) { const near = this.reps % 3 === 0, a = rand(TAU), q = Math.sqrt(rand()) * (this.zone.r - 1), x = near ? p.x + p.vx * 0.3 : this.zone.x + Math.sin(a) * q, z = near ? p.z + p.vz * 0.3 : this.zone.z + Math.cos(a) * q; G.fx.tele('circle', { x, z, r: 1.7, dur: 1.05 }); G.lob(this.x, this.y + 2, this.z, x, z, 1.05, 1.7, 0xd06bff); } else { this.st = 'rest'; this.t = 1.2; } } break;
      case 'tired': ty = 1.7; tilt = 0.35; this.face(p, dt); if (d > 6) this.go(angTo(this, p), 3, dt); if (this.t <= 0) { this.st = 'idle'; this.t = 0.4; } break;
      case 'fall': this.y = damp(this.y, 0, 22, dt); if (this.t <= 0) { this.y = 0; this.st = 'stun'; this.t = 4.6; G.sfx('slam'); G.sfx('crack'); G.shake(0.5); G.stop(0.08); G.fx.spark(this.x, 0.4, this.z, [0xffb11f, 0xffe27a], 30, { v: 8, up: 7, s: 0.2 }); } break;
      case 'stun': ty = 0; tilt = 0.5; this.dazeStars(dt); if (this.t <= 0 || this.hp / this.max < 0.67 && this.phase === 1) { this.st = 'rest'; this.t = 0.4; } break;
      case 'rest': if (this.t <= 0) { this.st = 'idle'; this.t = lerp(0.9, 0.35, (hard - 1) / 2); } break;
      case 'flee': ty = 5; this.x = damp(this.x, this.zone2.x, 2.5, dt); this.z = damp(this.z, this.zone2.z - 3, 2.5, dt); if (this.t <= 0) { this.st = 'wait'; this.zone = this.zone2; } break;
      case 'wait': ty = 3; this.face(p, dt); if (Math.hypot(p.x - this.zone.x, p.z - this.zone.z) < this.zone.r + 0.6 && p.st !== 'swing') { G.closeHooks(this.room); G.summon([['guard', 0, 2]], this.zone); this.st = 'idle'; this.t = 1; } break;
    }
    if (!['flee', 'swoop', 'wait'].includes(this.st)) this.clampZone(1); if (this.st !== 'fall') this.y = damp(this.y, ty, 6, dt);
    const q = this.squash, w = Math.sin(this.wing) * (this.y > 0.4 || !this.dazed ? 0.45 : 0.1); m.root.position.set(this.x, this.y + (this.st === 'enter' ? Math.max(0, this.t) * 5 : 0) + (ty ? Math.sin(this.time * 2.5) * 0.15 : 0), this.z); m.root.rotation.y = this.a; m.root.scale.set(1 + q * 0.4, 1 - q * 0.4, 1 + q * 0.4);
    m.body.rotation.x = damp(m.body.rotation.x, tilt, 9, dt); m.body.rotation.z = this.st === 'stun' ? Math.sin(this.time * 6) * 0.08 : 0; m.wl.rotation.z = -w - 0.25; m.wr.rotation.z = w + 0.25; m.cape.rotation.x = 0.85 + Math.sin(this.time * 3) * 0.08;
  }
  begin(kind, p, reps, t) {
    const { x, z } = this, hard = this.phase; this.la = angTo(this, p); this.reps = reps ?? hard - (kind === 'dive' ? 0 : 1);
    if (kind === 'volley') { this.st = 'volleyTell'; this.t = t || 0.8; const n = hard === 3 ? 7 : 5; for (let i = 0; i < n; i++) this.G.fx.tele('line', { x, z, a: this.la + (i - (n - 1) / 2) * 0.26, len: 12, w: 0.55, dur: this.t }); this.G.sfx('bigtell'); this.G.fx.sign('alert', x, this.y + 4, z, 0.7, 1.3); }
    if (kind === 'dive') { this.st = 'diveTell'; this.t = t || 0.95; this.tx = p.x + p.vx * 0.25; this.tz = p.z + p.vz * 0.25; const c = Math.hypot(this.tx - this.zone.x, this.tz - this.zone.z), r = this.zone.r - 1; if (c > r) { this.tx = this.zone.x + (this.tx - this.zone.x) / c * r; this.tz = this.zone.z + (this.tz - this.zone.z) / c * r; } this.tell('circle', { x: this.tx, z: this.tz, r: 2.4, dur: this.t }); }
    if (kind === 'swoop') { this.st = 'swoopTell'; this.t = t || 0.85; this.tell('line', { x, z, a: this.la, len: 19, w: 2.8, dur: this.t }); }
    if (kind === 'rain') { this.st = 'rain'; this.t = 0.4; this.reps = 6 + hard * 3; this.G.sfx('bigtell'); }
  }
}
export const makeBoss = (G, room, kind) => new ({ beetle: Beetle, flytrap: Flytrap, queen: Queen })[kind](G, room);
