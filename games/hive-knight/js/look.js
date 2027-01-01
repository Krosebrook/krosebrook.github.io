// How everything looks: storybook materials, baked models for every character, effects, floors and plants.
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, rng, ease, pick } from './core.js';

export const HAMMER = 0xffa51f, WHIP = 0x36dcc6, INK = 0x2b1a24;
const C = c => new THREE.Color(c);
export const time = { value: 0 };

/* ---------- materials ---------- */
const ramp = new THREE.DataTexture(new Uint8Array([118, 172, 222, 255]), 4, 1, THREE.RedFormat); ramp.needsUpdate = true;
export const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
export const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
export const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
export const ghost = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
const sway = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide });
sway.onBeforeCompile = s => {
  s.uniforms.uT = time;
  s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  float ph = instanceMatrix[3].x*.7 + instanceMatrix[3].z*.5; float sw = .035*max(position.y,0.); transformed.x += sin(uT*1.6+ph)*sw; transformed.z += cos(uT*1.3+ph)*sw*.6;
  #endif`);
};
const outlineMat = w => { const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); m.onBeforeCompile = s => { s.vertexShader = 'attribute vec3 smo;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + smo*${w.toFixed(4)};`); }; m.customProgramCacheKey = () => 'ink' + w; return m; };
const inks = {}; const ink = w => inks[w] ||= outlineMat(w);

/* ---------- baking primitives into one coloured mesh ---------- */
const g = {
  s: (r = 1, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b),
  half: (r = 1) => new THREE.SphereGeometry(r, 16, 8, 0, TAU, 0, Math.PI / 2),
  c: (r, l, n = 10) => new THREE.CapsuleGeometry(r, l, 4, n),
  y: (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n),
  k: (r, h, n = 12) => new THREE.ConeGeometry(r, h, n),
  t: (r, w, arc = TAU, n = 18) => new THREE.TorusGeometry(r, w, 7, n, arc),
  b: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  d: (r, n = 0) => new THREE.DodecahedronGeometry(r, n),
};
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
// part: [geometry, colour, [x,y,z], [rx,ry,rz], scale number or [x,y,z], optional second colour toward the top]
export function bake(parts) {
  const pos = [], nor = [], col = [], smo = [];
  for (const [geo, color, p = [0, 0, 0], r = [0, 0, 0], s = 1, top] of parts) {
    const q = geo.index ? geo.toNonIndexed() : geo.clone(); const sc = typeof s === 'number' ? [s, s, s] : s;
    const c = C(color), c2 = top === undefined ? null : C(top), k = C(0);
    q.computeBoundingBox(); const y0 = q.boundingBox.min.y, yh = q.boundingBox.max.y - y0 || 1, py = q.attributes.position;
    for (let i = 0; i < py.count; i++) { k.copy(c); if (c2) k.lerp(c2, (py.getY(i) - y0) / yh); col.push(k.r, k.g, k.b); }
    q.applyMatrix4(M4.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(...r)), new THREE.Vector3(...sc)));
    const pa = q.attributes.position, na = q.attributes.normal, sum = new Map(), key = i => `${Math.round(pa.getX(i) * 500)},${Math.round(pa.getY(i) * 500)},${Math.round(pa.getZ(i) * 500)}`; // shared normals, so ink outlines close at hard edges
    for (let i = 0; i < pa.count; i++) { const h = key(i), v = sum.get(h) || [0, 0, 0]; v[0] += na.getX(i); v[1] += na.getY(i); v[2] += na.getZ(i); sum.set(h, v); }
    for (let i = 0; i < pa.count; i++) { const v = sum.get(key(i)), l = Math.hypot(...v) || 1; smo.push(v[0] / l, v[1] / l, v[2] / l); }
    pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); q.dispose(); geo.dispose();
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); o.setAttribute('smo', new THREE.Float32BufferAttribute(smo, 3));
  return o;
}
const cache = {};
export const geoOf = (key, parts) => cache[key] ||= bake(parts());
export function piece(key, parts, { w = 0.035, mat = toon, shadow = true } = {}) {
  const m = new THREE.Mesh(geoOf(key, parts), mat); m.castShadow = shadow && mat === toon; m.userData.base = mat;
  if (w) { const o = new THREE.Mesh(m.geometry, ink(w)); o.userData.ink = true; m.add(o); }
  return m;
}
const grp = (...kids) => { const o = new THREE.Group(); kids.forEach(k => k && o.add(k)); return o; };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
export function flash(root, on) { root.traverse(m => { if (m.isMesh && m.userData.base && m.userData.base !== ghost) m.material = on ? white : m.userData.base; }); }
function eyes(key, sep, r, iris = 0x2b1a24, brow = 0) {
  const e = piece('eye' + key, () => { const a = []; for (const s of [-1, 1]) a.push([g.s(r), 0xffffff, [s * sep, 0, 0], [0, s * 0.25, 0], [0.85, 1.1, 0.45]], [g.s(r * 0.62), iris, [s * sep * 0.96, -r * 0.05, r * 0.3], [0, 0, 0], [0.85, 1.1, 0.4]], [g.s(r * 0.22, 8, 6), 0xffffff, [s * sep * 0.96 + r * 0.2, r * 0.35, r * 0.55]]); return a; }, { w: 0.022, mat: lit, shadow: false });
  if (!brow) return e;
  const b = piece('brow' + key, () => [-1, 1].map(s => [g.c(r * 0.2, r * 1.3, 6), INK, [s * sep, r * 1.15, r * 0.35], [0, 0, Math.PI / 2 + s * brow], 1]), { w: 0, shadow: false });
  return grp(e, b);
}
const wings = (key, len, wid, col = 0xf4fbff) => { const mk = s => { const m = piece('wing' + key + s, () => [[g.s(1, 12, 8), col, [s * len * 0.55, 0, -wid * 0.2], [0, s * 0.35, 0], [len * 0.55, 0.02, wid * 0.5]], [g.s(1, 10, 6), col, [s * len * 0.38, -0.02, -wid * 0.7], [0, s * 0.8, 0], [len * 0.38, 0.02, wid * 0.32]]], { w: 0, mat: ghost, shadow: false }); return m; }; return [mk(-1), mk(1)]; };

/* ---------- Bramble ---------- */
export function makeBramble() {
  const skin = 0xc98556, hair = 0x3d2119, straw = 0xffd35c, cloth = 0xfff0c9, berry = 0xd92b4b, steel = 0x9fb6cf, boot = 0x7a4326;
  const torso = piece('bt', () => [[g.y(0.2, 0.4, 0.55), cloth, [0, 0.27, 0]], [g.y(0.41, 0.43, 0.09), berry, [0, 0.03, 0]], [g.y(0.31, 0.34, 0.11), boot, [0, 0.2, 0]], [g.y(0.1, 0.1, 0.08, 6), 0xffb11f, [0, 0.2, 0.31], [Math.PI / 2, 0, 0]], [g.y(0.24, 0.27, 0.22), steel, [0, 0.46, 0]], [g.s(0.17), steel, [-0.29, 0.52, 0], [0, 0, 0.3], [1, 0.8, 1]], [g.s(0.17), steel, [0.29, 0.52, 0], [0, 0, -0.3], [1, 0.8, 1]], [g.t(0.2, 0.07), berry, [0, 0.6, 0], [Math.PI / 2, 0, 0]]]);
  const head = piece('bh', () => [[g.s(0.42, 18, 14), skin, [0, 0.36, 0], [0, 0, 0], [1, 0.95, 0.95]], [g.s(0.07), 0xe8785f, [-0.27, 0.24, 0.3], [0, 0, 0], [1, 0.7, 0.4]], [g.s(0.07), 0xe8785f, [0.27, 0.24, 0.3], [0, 0, 0], [1, 0.7, 0.4]], [g.s(0.05, 8, 6), 0xb87146, [0, 0.27, 0.41]],
    [g.s(0.2), hair, [-0.36, 0.28, -0.08]], [g.s(0.2), hair, [0.36, 0.28, -0.08]], [g.s(0.3), hair, [0, 0.3, -0.26]], [g.s(0.17), hair, [-0.26, 0.12, -0.24]], [g.s(0.17), hair, [0.26, 0.12, -0.24]], [g.s(0.14), hair, [-0.17, 0.62, 0.24]], [g.s(0.15), hair, [0.08, 0.65, 0.25]], [g.s(0.12), hair, [0.27, 0.57, 0.2]]]);
  const hat = piece('bhat', () => [[g.y(0.78, 0.82, 0.06, 26), straw, [0, 0, 0]], [g.t(0.78, 0.045, TAU, 26), 0xe9a92e, [0, 0, 0], [Math.PI / 2, 0, 0]], [g.half(0.42), straw, [0, 0.02, 0], [0, 0, 0], [1, 0.95, 1]], [g.y(0.43, 0.44, 0.1, 20), berry, [0, 0.09, 0]], [g.b(0.07, 0.34, 0.08), steel, [0, 0.3, 0.27], [-0.75, 0, 0]], [g.s(0.1), 0xffffff, [0.4, 0.34, -0.05], [0, 0, -0.5], [0.7, 2.6, 0.7], 0xffc23a]]);
  hat.position.set(0, 0.66, -0.12); hat.rotation.x = -0.42;
  const ey = eyes('b', 0.16, 0.12, 0x3a1d10); ey.position.set(0, 0.37, 0.36);
  const mouth = piece('bm', () => [[g.t(0.07, 0.018, Math.PI, 10), 0x5b2417, [0, 0, 0], [0, 0, Math.PI]]], { w: 0, shadow: false }); mouth.position.set(0, 0.22, 0.4);
  const H = grp(head, hat, ey, mouth); H.position.y = 0.62;
  const arm = () => { const a = piece('ba', () => [[g.c(0.09, 0.2), cloth, [0, -0.14, 0]], [g.s(0.14), boot, [0, -0.33, 0], [0, 0, 0], [1, 1, 1.05]], [g.y(0.15, 0.12, 0.1), boot, [0, -0.24, 0]]]); return a; };
  const armL = arm(), armR = arm(); armL.position.set(-0.34, 0.5, 0); armR.position.set(0.34, 0.5, 0);
  const leg = () => piece('bl', () => [[g.c(0.1, 0.1), 0x58657a, [0, -0.1, 0]], [g.s(0.15), boot, [0, -0.27, 0.05], [0, 0, 0], [0.9, 0.7, 1.25]]]);
  const legL = leg(), legR = leg(); legL.position.set(-0.16, 0.36, 0); legR.position.set(0.16, 0.36, 0);
  const cape = piece('bc', () => [[g.y(0.2, 0.5, 0.85, 12), berry, [0, -0.42, 0], [0, 0, 0], [1, 1, 0.22], 0xf4506a], [g.y(0.5, 0.52, 0.07, 12), 0xffd35c, [0, -0.82, 0], [0, 0, 0], [1, 1, 0.24]]]); cape.position.set(0, 0.58, -0.24);
  // the honey dipper, in both forms
  const stick = piece('bw', () => [[g.y(0.045, 0.055, 1.15, 8), 0x9a5a2c, [0, 0.3, 0]], [g.s(0.08, 8, 6), 0x7a4326, [0, -0.3, 0]]], { w: 0.025 });
  const hammer = piece('bwh', () => [[g.y(0.34, 0.34, 0.78, 6), 0xffa51f, [0, 0, 0], [Math.PI / 2, 0, 0], 1, 0xffc94a], [g.t(0.34, 0.05, TAU, 6), 0x9a5a2c, [0, 0, 0.27], [0, 0, 0]], [g.t(0.34, 0.05, TAU, 6), 0x9a5a2c, [0, 0, -0.27], [0, 0, 0]]], { mat: lit });
  const whip = piece('bww', () => [0, 1, 2, 3, 4].map(i => [g.y([0.15, 0.21, 0.23, 0.2, 0.13][i], [0.15, 0.21, 0.23, 0.2, 0.13][i], 0.065, 12), i % 2 ? 0xffc23a : 0xb06a33, [0, i * 0.095 - 0.15, 0]]).concat([[g.s(0.1), 0xffc23a, [0, 0.33, 0], [0, 0, 0], [1, 1.5, 1]]]), { mat: lit });
  hammer.position.y = whip.position.y = 0.9;
  const weapon = grp(stick, hammer, whip); weapon.position.y = -0.33; armR.add(weapon);
  const upper = grp(torso, H, armL, armR, cape); upper.position.y = 0.42;
  const body = grp(upper, legL, legR), root = grp(body);
  return { root, body, upper, head: H, hat, eyes: ey, mouth, armL, armR, legL, legR, cape, weapon, hammer, whip };
}

/* ---------- bees ---------- */
export function makeBee(tint = 0xffc62e) {
  const b = piece('bee' + tint, () => [[g.s(0.2), tint, [0, 0, 0], [0, 0, 0], [0.95, 0.9, 1.15]], [g.t(0.185, 0.035), INK, [0, 0, -0.03]], [g.t(0.14, 0.035), INK, [0, 0, -0.14]], [g.s(0.15), tint, [0, 0.03, 0.2]], [g.c(0.012, 0.12, 5), INK, [-0.06, 0.2, 0.25], [0.4, 0, 0.3]], [g.c(0.012, 0.12, 5), INK, [0.06, 0.2, 0.25], [0.4, 0, -0.3]]], { w: 0.025 });
  const e = eyes('bee', 0.075, 0.05); e.position.set(0, 0.05, 0.32);
  const [l, r] = wings('bee', 0.3, 0.26); l.position.y = r.position.y = 0.15;
  const root = grp(b, e, l, r); return { root, wl: l, wr: r, eyes: e };
}
export const beeTints = [0xffc62e, 0xffa14a, 0xffe06b, 0xffb1a0, 0xffd83a, 0xf7e9a0];

/* ---------- foes ---------- */
const stripes = (r, col, n, y = 0, len = 1) => { const a = [[g.s(r, 14, 10), col, [0, y, 0], [0, 0, 0], [0.9, 0.9, 1.3 * len]]]; for (let i = 0; i < n; i++) { const z = (i / (n - 1) - 0.5) * r * 1.5 * len, q = Math.sqrt(Math.max(0, 1 - (z / (r * 1.3 * len)) ** 2)); a.push([g.t(r * 0.88 * q, r * 0.13), INK, [0, y, z]]); } return a; };
export const foeModels = {
  aphid() {
    const b = piece('aph', () => [[g.s(0.45), 0xff7a63, [0, 0.45, -0.12], [0, 0, 0], [1, 0.9, 1.15], 0xffa98c], [g.s(0.32), 0xff7a63, [0, 0.52, 0.33], [0, 0, 0], 1, 0xffa98c], [g.s(0.1), 0xffd9a8, [-0.2, 0.75, -0.25]], [g.s(0.08), 0xffd9a8, [0.22, 0.72, -0.15]], [g.s(0.09), 0xffd9a8, [0.02, 0.84, -0.32]], [g.c(0.025, 0.3, 6), INK, [-0.14, 0.92, 0.4], [0.4, 0, 0.35]], [g.c(0.025, 0.3, 6), INK, [0.14, 0.92, 0.4], [0.4, 0, -0.35]], [g.s(0.06), 0xffd35c, [-0.21, 1.09, 0.47]], [g.s(0.06), 0xffd35c, [0.21, 1.09, 0.47]]]);
    const legs = piece('aphl', () => [-1, 0, 1].flatMap(i => [-1, 1].map(s => [g.c(0.045, 0.22, 6), 0x8f2f35, [s * 0.4, 0.17, i * 0.28 - 0.05], [0, 0, s * 0.6]])), { w: 0.02 });
    const e = eyes('aph', 0.14, 0.12, 0x2b1a24, 0.4); e.position.set(0, 0.58, 0.58); const body = grp(b, e); return { root: grp(body, legs), body, legs, eyes: e, mark: 1.5 };
  },
  beetle() {
    const b = piece('btl', () => [[g.s(0.62), 0x5a4a8f, [0, 0.55, -0.1], [0, 0, 0], [1, 0.8, 1.15]], [g.s(0.36), 0x3f3468, [0, 0.5, 0.62]], [g.k(0.13, 0.55, 8), 0xe8dcc0, [0, 0.78, 0.98], [1.1, 0, 0]]]);
    const armor = piece('btla', () => [[g.half(0.76), 0xc7762f, [0, 0.5, -0.12], [0, 0, 0], [1, 0.92, 1.12], 0xf0b15a], [g.t(0.74, 0.07, TAU, 20), 0x8b4a1d, [0, 0.52, -0.12], [Math.PI / 2, 0, 0], [1, 1.12, 1]], [g.b(0.07, 0.07, 1.5), 0x8b4a1d, [0, 1.17, -0.12]], ...[-1, 1].flatMap(s => [-1, 1].map(z => [g.s(0.09), 0xffe0a0, [s * 0.44, 0.98, z * 0.4 - 0.12]]))]);
    const legs = piece('btll', () => [-1, 0, 1].flatMap(i => [-1, 1].map(s => [g.c(0.07, 0.3, 6), 0x3f3468, [s * 0.62, 0.2, i * 0.4 - 0.1], [0, 0, s * 0.8]])), { w: 0.025 });
    const e = eyes('btl', 0.17, 0.12, 0x2b1a24, 0.45); e.position.set(0, 0.66, 0.9); const body = grp(b, armor, e); return { root: grp(body, legs), body, legs, armor, eyes: e, mark: 1.9 };
  },
  scout(c = 0xffc21f, key = 'sc') {
    const b = piece(key, () => [...stripes(0.36, c, 3, 0.35, 1.1).map(p => (p[2] = [p[2][0], p[2][1] - 0.05, p[2][2] - 0.35], p)), [g.k(0.1, 0.4, 8), 0xfff3d6, [0, 0.24, -1.02], [-Math.PI / 2 - 0.2, 0, 0]], [g.s(0.24), INK, [0, 0.42, 0.12]], [g.s(0.29), c, [0, 0.5, 0.45]], [g.c(0.025, 0.26, 6), INK, [-0.13, 0.82, 0.55], [0.5, 0, 0.3]], [g.c(0.025, 0.26, 6), INK, [0.13, 0.82, 0.55], [0.5, 0, -0.3]]]);
    const e = eyes('sc', 0.14, 0.12, 0xb3122f, 0.5); e.position.set(0, 0.55, 0.68); const [l, r] = wings('sc', 0.85, 0.6); l.position.set(0, 0.66, 0); r.position.set(0, 0.66, 0);
    const body = grp(b, e, l, r); return { root: grp(body), body, eyes: e, wl: l, wr: r, mark: 1.4 };
  },
  pillbug() {
    const seg = (n, k) => Array.from({ length: n }, (_, i) => { const a = (i / (n - 1) - 0.5) * k; return [g.t(0.5 * Math.cos(a * 0.75) + 0.08, 0.13, Math.PI, 14), i % 2 ? 0x8fb0cf : 0x6787ad, [0, 0.3, a * 0.75], [0, 0, 0], [1, 1.05, 1]]; });
    const b = piece('pb', () => [[g.s(0.55), 0xf0d9b8, [0, 0.4, 0], [0, 0, 0], [0.9, 0.65, 1.25]], [g.s(0.27), 0xf0d9b8, [0, 0.42, 0.78]], ...seg(6, 1.7)]);
    const ball = piece('pbb', () => [[g.s(0.66, 16, 12), 0x6787ad, [0, 0, 0]], ...[-0.4, 0, 0.4].map(x => [g.t(0.67 * Math.cos(x * 1.4), 0.07), 0x9dc0dd, [x, 0, 0], [0, Math.PI / 2, 0]]), [g.d(0.12), 0xffe0a0, [0, 0.66, 0]], [g.d(0.12), 0xffe0a0, [0, -0.66, 0]]]); ball.position.y = 0.66; ball.visible = false;
    const e = eyes('pb', 0.13, 0.11, 0x2b1a24, 0.4); e.position.set(0, 0.52, 0.98); const body = grp(b, e); return { root: grp(body, ball), body, ball, eyes: e, mark: 1.7 };
  },
  spitcap() {
    const b = piece('sp', () => [[g.y(0.36, 0.5, 0.7), 0xfff0d8, [0, 0.35, 0]], [g.t(0.42, 0.08), 0xe5cda8, [0, 0.14, 0], [Math.PI / 2, 0, 0]], [g.s(0.36), 0xffb8c9, [0, 0.72, 0], [0, 0, 0], [1, 0.7, 1]]]);
    const cap = piece('spc', () => [[g.half(0.86), 0x8a3fc2, [0, 0, 0], [0, 0, 0], [1, 0.85, 1], 0xb666e0], [g.y(0.86, 0.6, 0.12, 18), 0xe9c8f2, [0, -0.05, 0]], ...[[0.4, 0.55, 0.3], [-0.5, 0.45, 0.2], [0, 0.7, -0.2], [0.3, 0.52, -0.45], [-0.25, 0.6, 0.45], [-0.45, 0.42, -0.4]].map(p => [g.s(0.14), 0xfff3e0, p, [0, 0, 0], [1, 0.5, 1]])]); cap.position.y = 0.72;
    const e = eyes('sp', 0.16, 0.12, 0x4a1766, 0.4); e.position.set(0, 0.42, 0.46); const body = grp(b, e, cap); return { root: grp(body), body, cap, eyes: e, mark: 1.9 };
  },
  shieldbug() {
    const b = piece('lb', () => [[g.half(0.6), 0x17a398, [0, 0.35, -0.12], [0, 0, 0], [1, 1, 1.05], 0x4fd3c0], [g.y(0.6, 0.5, 0.2, 16), 0x24465c, [0, 0.28, -0.12]], [g.b(0.05, 0.04, 1.1), 0x24465c, [0, 0.93, -0.12]], ...[[0.32, 0.72, 0.1], [-0.32, 0.72, 0.1], [0.36, 0.66, -0.42], [-0.36, 0.66, -0.42]].map(p => [g.s(0.12), 0x24465c, p, [0, 0, 0], [1, 0.6, 1]]), [g.s(0.3), 0x24465c, [0, 0.48, 0.52]]]);
    const shield = piece('lbs', () => [[g.y(0.55, 0.6, 0.12, 20), 0xdfe7ee, [0, 0, 0], [Math.PI / 2, 0, 0]], [g.t(0.58, 0.07, TAU, 20), 0xaab8c6, [0, 0, -0.03]], [g.s(0.2), 0xe9402f, [0, 0, 0.06], [0, 0, 0], [1.6, 1.6, 0.4]]]); shield.position.set(0, 0.55, 0.98);
    const legs = piece('lbl', () => [-1, 0, 1].flatMap(i => [-1, 1].map(s => [g.c(0.06, 0.25, 6), 0x24465c, [s * 0.55, 0.17, i * 0.35 - 0.1], [0, 0, s * 0.8]])), { w: 0.02 });
    const e = eyes('lb', 0.14, 0.12, 0x2b1a24, 0.45); e.position.set(0, 0.62, 0.76); const body = grp(b, e, shield); return { root: grp(body, legs), body, legs, shield, eyes: e, mark: 1.7 };
  },
  guard() {
    const b = piece('gd', () => [[g.s(0.34), 0xc4203a, [0, 0.5, -0.25], [0.7, 0, 0], [0.9, 0.9, 1.5]], ...[-0.1, 0.12, 0.34].map(i => [g.t(0.3 - Math.abs(i - 0.1) * 0.2, 0.045), 0xffe9c2, [0, 0.42 + i * 0.5, -0.45 + i * 0.6], [0.7, 0, 0]]), [g.y(0.3, 0.24, 0.45), 0xffe9c2, [0, 0.95, 0.05], [0.1, 0, 0]], [g.s(0.16), 0xc9d4e2, [-0.33, 1.1, 0.05]], [g.s(0.16), 0xc9d4e2, [0.33, 1.1, 0.05]], [g.s(0.32), 0xc4203a, [0, 1.42, 0.16]], [g.half(0.34), 0xc9d4e2, [0, 1.48, 0.12]], [g.k(0.08, 0.4, 8), 0xffc21f, [0, 1.95, 0.08]], [g.c(0.08, 0.4), 0x5b1622, [-0.16, 0.28, 0]], [g.c(0.08, 0.4), 0x5b1622, [0.16, 0.28, 0]]]);
    const shield = piece('gds', () => [[g.y(0.48, 0.48, 0.12, 6), 0xffb11f, [0, 0, 0], [Math.PI / 2, 0, 0]], [g.y(0.3, 0.3, 0.16, 6), 0x9a3b12, [0, 0, 0], [Math.PI / 2, 0, 0]]]); shield.position.set(-0.34, 0.95, 0.55);
    const spear = piece('gdp', () => [[g.y(0.04, 0.04, 2.1, 8), 0x7a4326, [0, 0, 0.2], [Math.PI / 2, 0, 0]], [g.k(0.13, 0.5, 8), 0xfff3d6, [0, 0, 1.45], [Math.PI / 2, 0, 0]]], { w: 0.025 }); spear.position.set(0.42, 0.9, 0.1);
    const e = eyes('gd', 0.14, 0.11, 0x2b1a24, 0.5); e.position.set(0, 1.42, 0.43); const [l, r] = wings('sc', 0.8, 0.6); l.position.set(0, 1.1, -0.15); r.position.set(0, 1.1, -0.15);
    const body = grp(b, shield, spear, e, l, r); return { root: grp(body), body, shield, spear, eyes: e, wl: l, wr: r, mark: 2.4 };
  },
  drone() {
    const m = foeModels.scout(0xf6e3a1, 'dr'); const armor = piece('dra', () => [[g.half(0.5), 0xc77a2a, [0, 0.28, -0.4], [-0.1, 0, 0], [1, 0.95, 1.35], 0xf3b750], [g.half(0.35), 0xc77a2a, [0, 0.52, 0.42], [-0.2, 0, 0], [1, 1, 1], 0xf3b750]]); m.body.add(armor); m.armor = armor; return m;
  },
  vine() {
    const b = piece('vn', () => [...Array.from({ length: 9 }, (_, i) => [g.s(0.42 - i * 0.022, 10, 8), i % 2 ? 0x3f9a4c : 0x57b45c, [Math.sin(i * 0.9) * 0.12, 0.3, i * 0.78], [0, 0, 0], [1, 0.8, 1.2]]), ...Array.from({ length: 6 }, (_, i) => [g.k(0.1, 0.35, 7), 0xffe9c2, [(i % 2 ? 1 : -1) * 0.2, 0.62, i * 1.1 + 0.5], [0, 0, (i % 2 ? -1 : 1) * 0.5]])]);
    return { root: grp(b), body: b, mark: 1.5 };
  },
};

/* ---------- bosses ---------- */
export const bossModels = {
  beetle() {
    const red = 0xb5283c, dk = 0x43203a, gold = 0xffc04a;
    const b = piece('B1', () => [[g.s(1.5, 20, 14), dk, [0, 1.35, -0.5], [0, 0, 0], [1, 0.72, 1.2]], [g.s(0.95, 16, 12), dk, [0, 1.3, 1.25], [0, 0, 0], [1.1, 0.85, 0.9]], [g.half(0.75), 0x8b4a1d, [0, 1.85, 1.1], [0.15, 0, 0], [1.1, 1, 1]], [g.y(0.95, 0.95, 0.1, 22), 0xd9a441, [0, 1.88, 1.1], [0.15, 0, 0]], [g.y(0.52, 0.6, 0.6, 18), 0xd9a441, [0, 2.2, 1.02], [0.15, 0, 0]], [g.y(0.62, 0.62, 0.15, 18), 0x3a6b46, [0, 2.0, 1.05], [0.15, 0, 0]], [g.s(0.22), 0xff7aa0, [0.45, 2.3, 1.45]], [g.s(0.1), 0xffe06b, [0.5, 2.36, 1.62]]], { w: 0.06 });
    const shell = [-1, 1].map(s => { const m = piece('B1s' + s, () => [[new THREE.SphereGeometry(1.72, 16, 10, s > 0 ? -Math.PI / 2 + 0.03 : Math.PI / 2 + 0.03, Math.PI - 0.06, 0, Math.PI / 2), red, [0, 0, 0], [0, Math.PI, 0], [1, 0.78, 1.2], 0xe5574f], [g.s(0.24), gold, [s * 0.75, 0.98, -0.5], [0, 0, 0], [1, 0.45, 1]], [g.s(0.3), gold, [s * 0.95, 0.9, 0.5], [0, 0, 0], [1, 0.45, 1]], [g.s(0.2), gold, [s * 0.5, 0.95, -1.25], [0, 0, 0], [1, 0.45, 1]]], { w: 0.06 }); m.position.set(0, 1.25, -0.5); return m; });
    const jaw = [-1, 1].map(s => { const m = piece('B1j' + s, () => [[g.t(0.8, 0.17, Math.PI * 0.75, 14), 0xc9d4e2, [s * 0.1, 0, 0.75], [Math.PI / 2, 0, s > 0 ? -Math.PI * 0.45 : Math.PI * 0.7]], [g.k(0.17, 0.5, 8), 0xeef4fa, [s * -0.02, 0, 1.6], [Math.PI / 2, 0, s * 0.6]], [g.s(0.26), 0x8b4a1d, [s * 0.1, 0, 0]]], { w: 0.05 }); m.position.set(s * 0.5, 1.1, 1.85); return m; });
    const legs = piece('B1l', () => [-1, 0, 1].flatMap(i => [-1, 1].flatMap(s => [[g.c(0.16, 0.8, 8), dk, [s * 1.6, 0.85, i * 0.95 - 0.3], [0, 0, s * 1.0]], [g.c(0.13, 0.7, 8), dk, [s * 2.05, 0.4, i * 1.05 - 0.3], [0, 0, s * -0.25]]])), { w: 0.05 });
    const e = eyes('B1', 0.42, 0.27, 0xb3122f, 0.4); e.position.set(0, 1.42, 2.02); const [l, r] = wings('B1', 3, 2); l.position.set(0, 2, -0.4); r.position.set(0, 2, -0.4);
    const body = grp(b, ...shell, ...jaw, e, l, r); return { root: grp(body, legs), body, shell, jaw, legs, eyes: e, wl: l, wr: r, mark: 3.8 };
  },
  flytrap() {
    const lf = 0x3f9a4c, lip = 0xff5f8a;
    const pot = piece('B2p', () => [[g.y(2.1, 1.5, 1.9, 22), 0xc4623a, [0, 0.95, 0], [0, 0, 0], 1, 0xe08a56], [g.t(2.1, 0.24, TAU, 26), 0xa84c2a, [0, 1.85, 0], [Math.PI / 2, 0, 0]], [g.y(1.95, 1.95, 0.1, 22), 0x4a2c26, [0, 1.86, 0]], ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => [g.d(0.24), 0xffd9a0, [Math.sin(i * 0.785) * 1.95, 1.0, Math.cos(i * 0.785) * 1.95]])], { w: 0.06 });
    const neck = Array.from({ length: 9 }, (_, i) => piece('B2n' + (i % 2), () => [[g.s(0.52, 12, 10), i % 2 ? lf : 0x57b45c, [0, 0, 0]], [g.k(0.12, 0.4, 7), 0xffe9c2, [0, 0.45, -0.25], [-0.5, 0, 0]]], { w: 0.05 }));
    const jawT = piece('B2t', () => [[new THREE.SphereGeometry(1.35, 20, 10, 0, TAU, 0, Math.PI / 2), 0x62bd5f, [0, 0, 0], [0, 0, 0], [1.05, 0.72, 1.2], 0x8fdc72], [g.y(1.3, 1.3, 0.08, 20), lip, [0, 0, 0], [0, 0, 0], [1.05, 1, 1.2]], ...Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - 0.5) * 3.3; return [g.k(0.12, 0.6, 7), 0xfff6df, [Math.sin(a) * 1.35, -0.2, Math.cos(a) * 1.52], [Math.PI, 0, 0]]; }), ...[-1, 0, 1].map(s => [g.s(0.5, 10, 8), 0xffb3cb, [s * 0.75, 0.85, -0.75], [0.5, 0, s * -0.7], [0.55, 1.25, 0.25]])], { w: 0.06 });
    const jawB = piece('B2b', () => [[new THREE.SphereGeometry(1.35, 20, 10, 0, TAU, Math.PI / 2, Math.PI / 2), 0x3f9a4c, [0, 0, 0], [0, 0, 0], [1.0, 0.55, 1.15]], [g.y(1.25, 1.25, 0.08, 20), 0xd93a6a, [0, 0.01, 0], [0, 0, 0], [1.0, 1, 1.15]], ...Array.from({ length: 10 }, (_, i) => { const a = (i / 9 - 0.5) * 3; return [g.k(0.11, 0.5, 7), 0xfff6df, [Math.sin(a) * 1.25, 0.2, Math.cos(a) * 1.42]]; })], { w: 0.06 });
    const heart = piece('B2h', () => [[g.s(0.55, 14, 12), 0xffc23a, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0xfff0a0]], { mat: lit, w: 0.05 }); heart.position.set(0, 0.35, 0.3);
    const e = eyes('B2', 0.42, 0.26, 0x7a1038, 0.4); e.position.set(0, 0.85, 1.0); e.rotation.x = -0.35;
    const T = grp(jawT, e), head = grp(T, jawB, heart); const root = grp(pot, ...neck, head); return { root, body: head, head, pot, neck, jawT: T, jawB, heart, eyes: e, mark: 3 };
  },
  queen() {
    const c = 0xffb71c, dk = 0x33122b, roy = 0x7d1f6b;
    const b = piece('B3', () => [...stripes(0.85, c, 4, 0, 1.25).map(p => { p[2] = [0, 0.75, p[2][2] - 1.25]; return p; }), [g.k(0.22, 1.1, 10), 0xfff3d6, [0, 0.62, -3.0], [-Math.PI / 2 - 0.1, 0, 0]], [g.y(0.42, 0.3, 0.9), dk, [0, 1.55, 0.05], [0.25, 0, 0]], [g.t(0.5, 0.2, TAU, 18), 0xfff0e0, [0, 1.98, 0.1], [Math.PI / 2 + 0.2, 0, 0]], [g.s(0.58, 18, 14), c, [0, 2.5, 0.25], [0, 0, 0], [1, 1.02, 0.95]], [g.s(0.09), 0xe8305a, [0, 2.2, 0.8], [0, 0, 0], [1.6, 0.8, 0.6]], [g.c(0.04, 0.6, 6), dk, [-0.28, 3.15, 0.5], [0.6, 0, 0.45]], [g.c(0.04, 0.6, 6), dk, [0.28, 3.15, 0.5], [0.6, 0, -0.45]], ...[-1, 1].flatMap(s => [[g.c(0.09, 0.75, 8), dk, [s * 0.62, 1.4, 0.35], [-0.5, 0, s * 0.7]], [g.c(0.07, 0.6, 8), dk, [s * 0.45, 0.65, 0.35], [-0.3, 0, s * 0.35]]])], { w: 0.05 });
    const crown = piece('B3c', () => [[g.y(0.44, 0.4, 0.28, 12), 0xffd84a, [0, 0, 0], [0, 0, 0], 1, 0xfff0a0], ...[0, 1, 2, 3, 4, 5].map(i => [g.k(0.12, 0.45, 6), 0xffd84a, [Math.sin(i * 1.047) * 0.38, 0.32, Math.cos(i * 1.047) * 0.38]]), ...[0, 2, 4].map(i => [g.d(0.1), 0xe8305a, [Math.sin(i * 1.047) * 0.42, 0.03, Math.cos(i * 1.047) * 0.42]])], { w: 0.04 }); crown.position.set(0, 3.02, 0.18); crown.rotation.x = -0.1;
    const cape = piece('B3k', () => [[g.y(0.35, 1.25, 1.9, 14), roy, [0, -0.9, 0], [0, 0, 0], [1, 1, 0.3], 0xb5419c], [g.y(1.25, 1.3, 0.14, 14), 0xfff0e0, [0, -1.8, 0], [0, 0, 0], [1, 1, 0.34]]], { w: 0.05 }); cape.position.set(0, 1.95, -0.35); cape.rotation.x = 0.85;
    const e = eyes('B3', 0.24, 0.19, 0xb3122f, 0.45); e.position.set(0, 2.55, 0.75); const [l, r] = wings('B3', 2.6, 1.8, 0xfff0d0); l.position.set(0, 1.9, -0.25); r.position.set(0, 1.9, -0.25);
    const body = grp(b, crown, cape, e, l, r); return { root: grp(body), body, crown, cape, eyes: e, wl: l, wr: r, mark: 4 };
  },
};

/* ---------- room objects ---------- */
export const props = {
  cage() {
    const bars = piece('cg', () => [[g.y(0.8, 0.85, 0.18, 16), 0x7a4326, [0, 0.09, 0]], ...Array.from({ length: 10 }, (_, i) => [g.c(0.045, 1.15, 6), 0xc58a4a, [Math.sin(i * 0.628) * 0.68, 0.75, Math.cos(i * 0.628) * 0.68]]), [g.t(0.68, 0.06), 0x8b4a1d, [0, 0.75, 0], [Math.PI / 2, 0, 0]], [g.half(0.76), 0xc58a4a, [0, 1.35, 0], [0, 0, 0], [1, 0.55, 1]], [g.t(0.16, 0.05), 0x8b4a1d, [0, 1.9, 0]]]);
    const thorns = piece('cgt', () => Array.from({ length: 9 }, (_, i) => { const a = i * 0.698; return [g.t(0.62, 0.1, Math.PI * 1.2, 12), i % 2 ? 0x5b2f63 : 0x7b3f7d, [Math.sin(a) * 0.55, 0.65, Math.cos(a) * 0.55], [i, a, 0.4]]; }).concat(Array.from({ length: 14 }, (_, i) => [g.k(0.07, 0.3, 6), 0xf3d6e8, [Math.sin(i * 0.9) * 1.1, 0.3 + (i % 5) * 0.28, Math.cos(i * 0.9) * 1.1], [Math.cos(i * 0.9) * 1.4, 0, -Math.sin(i * 0.9) * 1.4]])));
    return { root: grp(bars, thorns), bars, thorns };
  },
  stake() { const peg = piece('stk', () => [[g.y(0.34, 0.34, 0.95, 12), 0xc98a4b, [0, 0.45, 0], [0, 0, 0], 1, 0xe8b36e], [g.y(0.46, 0.42, 0.24, 12), HAMMER, [0, 1.0, 0]], [g.t(0.35, 0.05), 0x7a4326, [0, 0.35, 0], [Math.PI / 2, 0, 0]]]); const base = piece('stkb', () => [[g.t(0.55, 0.14), 0x9aa3a8, [0, 0.05, 0], [Math.PI / 2, 0, 0]]]); return { root: grp(peg, base), peg }; },
  bulb() { const stem = piece('blb', () => [[g.c(0.09, 1.6, 8), 0x3f9a4c, [0, 0.4, 0], [0.12, 0, 0]], [g.c(0.08, 6, 8), 0x2f7f45, [0, -3.4, -0.12]], [g.s(0.4), 0x57b45c, [0.35, 0.2, 0], [0, 0, 0.4], [1, 0.12, 0.45]], [g.s(0.4), 0x57b45c, [-0.35, 0.5, 0], [0, 0, -0.4], [1, 0.12, 0.45]]]); const bell = piece('blbh', () => [[g.half(0.42), WHIP, [0, 0, 0], [0, 0, 0], [1, 1.3, 1], 0xb8fff2], [g.y(0.44, 0.56, 0.12, 14), 0xe9fffb, [0, 0, 0]], [g.s(0.14), 0xffd35c, [0, -0.12, 0]]], { mat: lit }); bell.position.set(0, 1.35, 0.2); return { root: grp(stem, bell), bell }; },
  hook() { const post = piece('hk', () => [[g.c(0.16, 7.2, 8), 0x7a5a3a, [0, -2.2, 0]], [g.t(0.55, 0.12, Math.PI * 1.3, 14), 0x7a5a3a, [0.5, 1.6, 0], [0, 0, 0.3]], [g.s(0.4), 0x57b45c, [-0.4, 0.4, 0], [0, 0, -0.5], [1, 0.12, 0.45]]]); const bud = piece('hkb', () => [[g.s(0.34), WHIP, [0, 0, 0], [0, 0, 0], 1, 0xd8fff8], ...[0, 1, 2, 3, 4].map(i => [g.s(0.24), 0x9ff5e6, [Math.sin(i * 1.257) * 0.34, -0.12, Math.cos(i * 1.257) * 0.34], [0, 0, 0], [1, 0.45, 1]])], { mat: lit }); bud.position.set(0.5, 1.45, 0); return { root: grp(post, bud), bud }; },
  pot() { return { root: grp(piece('pt', () => [[g.y(0.62, 0.45, 0.85, 18), 0x4e8fc0, [0, 0.45, 0], [0, 0, 0], 1, 0x8cc7e6], [g.t(0.62, 0.1, TAU, 18), 0xe9f4fa, [0, 0.88, 0], [Math.PI / 2, 0, 0]], [g.y(0.56, 0.56, 0.06, 16), 0x4a2c26, [0, 0.86, 0]], [g.t(0.42, 0.07, Math.PI, 10), 0xffd35c, [0, 0.9, 0]], [g.t(0.535, 0.05, TAU, 18), 0xffd35c, [0, 0.42, 0], [Math.PI / 2, 0, 0]]])) }; },
  plate() { const p = piece('pl', () => [[g.y(0.95, 1.02, 0.12, 6), 0xffd35c, [0, 0.06, 0]], [g.y(0.7, 0.7, 0.05, 6), 0x4e8fc0, [0, 0.13, 0]]], { w: 0.03 }); return { root: grp(p), p }; },
  mirror() { const base = piece('mr', () => [[g.y(0.45, 0.6, 0.35, 12), 0x8b6a4a, [0, 0.17, 0]], [g.y(0.08, 0.08, 0.6), 0xc9d4e2, [0, 0.6, 0]]]); const pane = piece('mrp', () => [[g.b(1.7, 1.05, 0.1), 0xd9f7ff, [0, 0, 0]], [g.b(1.86, 0.14, 0.16), 0xffb11f, [0, 0.55, 0]], [g.b(1.86, 0.14, 0.16), 0xffb11f, [0, -0.55, 0]], [g.b(0.14, 1.2, 0.16), 0xffb11f, [0.9, 0, 0]], [g.b(0.14, 1.2, 0.16), 0xffb11f, [-0.9, 0, 0]]]); pane.position.y = 1.05; return { root: grp(base, pane), pane }; },
  lamp() { return { root: grp(piece('lm', () => [[g.y(0.5, 0.65, 0.4, 12), 0x6c4a35, [0, 0.2, 0]], [g.s(0.42), 0xfff1a6, [0, 0.95, 0]], [g.t(0.5, 0.08), 0xffb11f, [0, 0.95, 0]], [g.k(0.4, 0.3, 12), 0xffb11f, [0, 1.5, 0]]])) }; },
  bud() { const stem = piece('bd', () => [[g.y(0.5, 0.6, 0.35, 12), 0x8b6a4a, [0, 0.17, 0]], [g.c(0.08, 0.6, 8), 0x3f9a4c, [0, 0.6, 0]]]); const f = piece('bdf', () => [[g.s(0.3), 0xffd35c, [0, 0, 0]], ...Array.from({ length: 8 }, (_, i) => [g.s(0.3), 0xff8fb0, [Math.sin(i * 0.785) * 0.42, 0, Math.cos(i * 0.785) * 0.42], [0, i * 0.785, 0], [0.55, 0.3, 1]])]); f.position.y = 1.1; f.rotation.x = 0.4; return { root: grp(stem, f), f }; },
  ember() { const b = piece('em', () => [[g.y(0.6, 0.4, 0.5, 8), 0x4a2a3a, [0, 0.25, 0]], [g.t(0.58, 0.09, TAU, 8), 0x8a4a3a, [0, 0.5, 0], [Math.PI / 2, 0, 0]]]); const f = piece('emf', () => [[g.d(0.38), 0xff7a2a, [0, 0, 0], [0, 0, 0], 1, 0xffe06b], [g.k(0.22, 0.6, 7), 0xffc23a, [0, 0.4, 0]]], { mat: lit }); f.position.y = 0.72; return { root: grp(b, f), f }; },
  wax() { const hard = piece('wx', () => [[g.d(0.95, 1), 0xb9a184, [0, 0.8, 0], [0, 0, 0], [1.05, 1.1, 0.95]], [g.d(0.6, 1), 0xa38a6d, [0.7, 0.45, 0.3]], [g.d(0.6, 1), 0xa38a6d, [-0.65, 0.4, 0.35]]]); const soft = piece('wxs', () => [[g.s(0.95), 0xffa51f, [0, 0.7, 0], [0, 0, 0], [1.1, 0.95, 1], 0xffd35c], [g.s(0.6), 0xffa51f, [0.7, 0.3, 0.3], [0, 0, 0], [1, 0.7, 1]], [g.s(0.6), 0xffa51f, [-0.65, 0.3, 0.35], [0, 0, 0], [1, 0.7, 1]]], { mat: lit }); soft.visible = false; return { root: grp(hard, soft), hard, soft }; },
  crock() { return { root: grp(piece('ck', () => [[g.s(0.42), 0xd98a4b, [0, 0.4, 0], [0, 0, 0], [1, 0.95, 1], 0xf0b57a], [g.y(0.26, 0.3, 0.16), 0xa85f2c, [0, 0.8, 0]], [g.t(0.4, 0.05), 0xfff0c9, [0, 0.42, 0], [Math.PI / 2, 0, 0]]])) }; },
  jar() { const j = piece('jr', () => [[g.y(0.36, 0.36, 0.55, 6), 0xffb11f, [0, 0.35, 0], [0, 0, 0], 1, 0xffe27a], [g.y(0.3, 0.3, 0.14, 12), 0xfff0c9, [0, 0.7, 0]], [g.y(0.35, 0.38, 0.06, 12), 0xd92b4b, [0, 0.79, 0]]], { mat: lit }); return { root: grp(j), j }; },
  drop() { return { root: grp(piece('dp', () => [[g.s(0.2), 0xffb11f, [0, 0, 0]], [g.k(0.175, 0.32, 10), 0xffb11f, [0, 0.2, 0]], [g.s(0.05), 0xffffff, [-0.07, 0.05, 0.16]]], { mat: lit, w: 0.03 })) }; },
  shrine() { const b = piece('sh', () => [[g.y(1.3, 1.5, 0.35, 6), 0xe9dcc0, [0, 0.17, 0]], [g.y(0.3, 0.45, 0.9, 8), 0xe9dcc0, [0, 0.75, 0]], [g.y(0.95, 0.5, 0.35, 6), 0xfff0d8, [0, 1.25, 0]], ...[0, 1, 2, 3, 4, 5].map(i => [g.s(0.3), 0xff8fb0, [Math.sin(i * 1.047) * 1.35, 0.42, Math.cos(i * 1.047) * 1.35], [0, i * 1.047, 0], [0.7, 0.35, 1]])]); const h = piece('shh', () => [[g.y(0.82, 0.82, 0.1, 6), 0xffb11f, [0, 1.42, 0]], [g.s(0.3), 0xffc94a, [0, 1.6, 0], [0, 0, 0], [1, 1.3, 1]]], { mat: lit, w: 0 }); return { root: grp(b, h), h }; },
  pillar(theme) { const c = theme === 'nest' ? [0xb0713a, 0xd99a55] : theme === 'glass' ? [0xb5573a, 0xd98a5c] : [0x8f9a96, 0xb9c4bc]; return { root: grp(piece('pi' + theme, () => theme === 'nest' ? [0, 1, 2, 3].map(i => [g.y(0.75 - i * 0.1, 0.85 - i * 0.1, 0.5, 6), c[i % 2], [0, 0.25 + i * 0.48, 0], [0, i * 0.3, 0]]) : theme === 'glass' ? [[g.y(0.85, 0.62, 1.1, 16), c[0], [0, 0.55, 0], [0, 0, 0], 1, c[1]], [g.t(0.85, 0.12, TAU, 16), c[0], [0, 1.1, 0], [Math.PI / 2, 0, 0]], [g.s(0.75), 0x57b45c, [0, 1.35, 0], [0, 0, 0], [1, 0.7, 1]], [g.s(0.3), 0xffd35c, [0.3, 1.75, 0.2]], [g.s(0.26), 0xff8fb0, [-0.35, 1.7, 0.1]]] : [[g.d(0.9, 1), c[0], [0, 0.5, 0], [0, 0, 0], [1, 0.8, 1], c[1]], [g.d(0.6, 1), c[1], [0.1, 1.15, 0], [0, 1, 0], [1, 0.7, 1]], [g.s(0.35), 0x6fbf5a, [-0.2, 1.5, 0], [0, 0, 0], [1.3, 0.3, 1]]])) }; },
};
export function makeGate(theme, w) {
  const n = Math.ceil(w / 0.55), c = theme === 'nest' ? [0xb0713a, 0xffe9c2] : theme === 'glass' ? [0x4a6a5a, 0xcfe8d8] : [0x6b3a70, 0xf3d6e8];
  return piece('gate' + theme + n, () => Array.from({ length: n }, (_, i) => { const x = (i - (n - 1) / 2) * 0.55; return [[g.c(0.14, 1.5 + (i % 2) * 0.35, 7), c[0], [x, 0.7, 0], [Math.sin(i * 3) * 0.15, 0, Math.cos(i * 5) * 0.22]], [g.k(0.12, 0.4, 7), c[1], [x + 0.1, 1.75 + (i % 2) * 0.2, 0]], [g.k(0.08, 0.3, 6), c[1], [x + 0.16, 0.8, 0.16], [1.2, 0, 0]]]; }).flat().concat([[g.c(0.09, w * 0.92, 7), c[0], [0, 0.8, 0], [0, 0, Math.PI / 2]]]));
}

/* ---------- themes, floors, plants ---------- */
export const THEMES = {
  beds: { fog: 0xbfe6d2, deep: 0x4f9f86, near: 34, far: 78, hemi: [0xfff6df, 0x86b98c, 1.55], sun: [0xfff0cf, 2.1], floor: [0x8fcf5b, 0x74bb4f, 0xf0d58e], rim: 0xb5e66c, soil: [0x9a6238, 0x5a3a34], plank: 0xd9a05c, motes: 0xfff3a8 },
  glass: { fog: 0xcfeee6, deep: 0x4d8f8f, near: 34, far: 76, hemi: [0xf2fff8, 0x9ab8a0, 1.6], sun: [0xfff7dd, 2.0], floor: [0xe3a173, 0xd48a60, 0xf4d3a8], rim: 0xf7e2bf, soil: [0x7f8f8a, 0x40585a], plank: 0x9fb8ae, motes: 0xffffff },
  nest: { fog: 0x6d2f4c, deep: 0x3a1535, near: 30, far: 74, hemi: [0xffd9a0, 0x7a3a5a, 1.6], sun: [0xffcf8a, 1.9], floor: [0xa87896, 0x8f6385, 0xd9a27c], rim: 0xf3b867, soil: [0x8f4a35, 0x46203a], plank: 0xc98a4b, motes: 0xffb54a },
};
function floorTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = rng(7); x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512);
  if (kind === 'beds') for (let i = 0; i < 900; i++) { const a = r() * 512, b = r() * 512, l = 6 + r() * 12; x.strokeStyle = r() < 0.5 ? 'rgba(40,90,40,.13)' : 'rgba(255,255,190,.5)'; x.lineWidth = 2 + r() * 2; x.lineCap = 'round'; for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { if (a + ox < -20 || a + ox > 532 || b + oy < -20 || b + oy > 532) continue; x.beginPath(); x.moveTo(a + ox, b + oy); x.quadraticCurveTo(a + ox + 2, b + oy - l * 0.6, a + ox + (r() - 0.5) * 3, b + oy - l); x.stroke(); } }
  if (kind === 'glass') for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 232 + r() * 23 | 0; x.fillStyle = `rgb(${v},${v - 4},${v - 8})`; x.beginPath(); x.roundRect(i * 128 + 5, j * 128 + 5, 118, 118, 14); x.fill(); x.strokeStyle = 'rgba(90,50,40,.4)'; x.lineWidth = 6; x.stroke(); for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(120,60,40,.1)'; x.beginPath(); x.arc(i * 128 + 20 + r() * 88, j * 128 + 20 + r() * 88, 2 + r() * 6, 0, 7); x.fill(); } }
  if (kind === 'nest') { const R = 512 / 6, h = 512 / 6; for (let j = -1; j < 8; j++) for (let i = -1; i < 7; i++) { const cx = (i + (j & 1 ? 0.5 : 0)) * R + R / 2, cy = j * h + h / 2; const v = 225 + r() * 0 | 0; x.fillStyle = `rgb(${v + 20},${v + 12},${v})`; x.strokeStyle = 'rgba(110,45,30,.45)'; x.lineWidth = 6; x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; x.lineTo(cx + Math.cos(a) * R * 0.56, cy + Math.sin(a) * h * 0.64); } x.closePath(); x.fill(); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function deepTexture() { // blurry leaves far below
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = rng(3); x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) { const a = r() * 512, b = r() * 512, l = 50 + r() * 70, t = r() * 6.3, v = 185 + r() * 70 | 0; for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { x.save(); x.translate(a + ox, b + oy); x.rotate(t); x.fillStyle = `rgba(${v},${v},${v},.55)`; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -l * 0.55, l, 0); x.quadraticCurveTo(0, l * 0.55, -l, 0); x.fill(); x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 3; x.beginPath(); x.moveTo(-l * 0.8, 0); x.lineTo(l * 0.9, 0); x.stroke(); x.restore(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(16, 16); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const texs = {}; const floorMats = {};
const floorMat = k => floorMats[k] ||= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, map: texs[k] ||= floorTexture(k) });
const soilMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide });
export const sdf = (s, x, z) => { if (s[0] === 'c') return Math.hypot(x - s[1], z - s[2]) - s[3]; const r = Math.min(1.8, s[3], s[4]), qx = Math.abs(x - s[1]) - s[3] + r, qz = Math.abs(z - s[2]) - s[4] + r; return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - r; };
const noise = (x, z) => Math.sin(x * 1.1 + z * 0.4) * 0.5 + Math.sin(z * 1.3 - x * 0.6 + 2) * 0.3 + Math.sin(x * 2.3 + z * 2.1) * 0.2;

// Turn a room's shapes into one soft-edged island with a painted top and an earthy side.
export function buildFloor(shapes, theme, kind, paths) {
  const S = 0.5, f = (x, z) => { let d = 99; for (const s of shapes) d = Math.min(d, sdf(s, x, z)); return d - 0.28 + noise(x, z) * (kind === 'beds' ? 0.22 : 0.06); };
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of shapes) { const hx = s[3], hz = s[0] === 'c' ? s[3] : s[4]; x0 = Math.min(x0, s[1] - hx); x1 = Math.max(x1, s[1] + hx); z0 = Math.min(z0, s[2] - hz); z1 = Math.max(z1, s[2] + hz); }
  x0 = Math.floor(x0 - 1.5); z0 = Math.floor(z0 - 1.5); const nx = Math.ceil((x1 + 1.5 - x0) / S), nz = Math.ceil((z1 + 1.5 - z0) / S);
  const F = new Float32Array((nx + 1) * (nz + 1)); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) F[j * (nx + 1) + i] = f(x0 + i * S, z0 + j * S);
  const P = [], N = [], K = [], U = [], sp = [], sk = [], c = C(0), A = C(theme.floor[0]), B = C(theme.floor[1]), W = C(theme.floor[2]), R = C(theme.rim), s1 = C(theme.soil[0]), s2 = C(theme.soil[1]);
  const pathD = (x, z) => { let d = 9; for (const [ax, az, bx, bz] of paths) { const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1), 0, 1); d = Math.min(d, Math.hypot(x - lerp(ax, bx, t), z - lerp(az, bz, t))); } return d; };
  const put = (p) => { const [x, z, d] = p; P.push(x, 0, z); N.push(0, 1, 0); U.push(x / 5, -z / 5); const n = noise(x * 0.45, z * 0.45); c.copy(A).lerp(B, clamp(n + 0.5, 0, 1)); const pd = pathD(x, z) + noise(x * 1.7, z * 1.7) * 0.35; if (pd < 1.35) c.lerp(W, clamp((1.35 - pd) * 1.8, 0, 0.85)); if (d > -0.5) c.lerp(R, 0.75); K.push(c.r, c.g, c.b); };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => [x0 + a * S, z0 + b * S, F[b * (nx + 1) + a]]), poly = [], cut = [];
    for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4]; if (a[2] < 0) poly.push(a); if ((a[2] < 0) !== (b[2] < 0)) { const t = a[2] / (a[2] - b[2]), m = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0]; poly.push(m); cut.push([m, a[2] < 0]); } }
    for (let k = 1; k + 1 < poly.length; k++) { put(poly[0]); put(poly[k]); put(poly[k + 1]); }
    for (let k = 0; k + 1 < cut.length; k += 2) {
      let [a, inA] = cut[k], [b] = cut[k + 1]; if (inA) [a, b] = [b, a];
      const ex = b[1] - a[1], ez = -(b[0] - a[0]), l = Math.hypot(ex, ez) || 1, ox = ex / l, oz = ez / l, sg = f(a[0] + ox * 0.2, a[1] + oz * 0.2) > f(a[0] - ox * 0.2, a[1] - oz * 0.2) ? 1 : -1;
      const ring = [[0, 0, R], [-0.28, 0.12, R], [-0.3, 0.02, s1], [-1.5, -0.25, s1], [-4.5, -1.3, s2], [-9, -2.2, C(theme.deep)]];
      for (let r = 0; r + 1 < ring.length; r++) { const [y1, o1, c1] = ring[r], [y2, o2, c2] = ring[r + 1], v = (p, y, o) => [p[0] + ox * sg * o, y, p[1] + oz * sg * o]; for (const [p, y, o, cc] of [[a, y1, o1, c1], [a, y2, o2, c2], [b, y2, o2, c2], [a, y1, o1, c1], [b, y2, o2, c2], [b, y1, o1, c1]]) { sp.push(...v(p, y, o)); sk.push(cc.r, cc.g, cc.b); } }
    }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const top = new THREE.Mesh(G, floorMat(kind)); top.receiveShadow = true;
  const H = new THREE.BufferGeometry(); H.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); H.setAttribute('color', new THREE.Float32BufferAttribute(sk, 3)); H.computeVertexNormals();
  return grp(top, new THREE.Mesh(H, soilMat));
}
export function buildBridge(len, w, theme) {
  const n = Math.round(len / 0.62), parts = [];
  for (let i = 0; i < n; i++) { const z = (i + 0.5) * len / n - len / 2; parts.push([g.b(w + ((i * 37) % 5) * 0.06, 0.16, len / n * 0.86), i % 2 ? theme.plank : C(theme.plank).multiplyScalar(0.9).getHex(), [((i * 13) % 5 - 2) * 0.03, -0.09 - Math.sin((i + 0.5) / n * Math.PI) * 0.02, z], [0, ((i * 7) % 5 - 2) * 0.012, 0]]); }
  for (const s of [-1, 1]) parts.push([g.c(0.09, len, 6), 0x7a4326, [s * w * 0.42, -0.24, 0], [Math.PI / 2, 0, 0]]);
  const m = new THREE.Mesh(bake(parts), toon); m.receiveShadow = true; const o = new THREE.Mesh(m.geometry, ink(0.03)); m.add(o); return m;
}
const petalFlower = (h, stem, petal, mid, n = 9, R = 0.75) => [[g.y(0.08, 0.13, h, 6), stem, [0, h / 2, 0]], [g.s(1, 8, 5), stem, [0.55, h * 0.45, 0], [0, 0, 0.5], [0.7, 0.05, 0.28]], [g.s(1, 8, 5), stem, [-0.5, h * 0.62, 0.1], [0, 0.4, -0.5], [0.6, 0.05, 0.25]], [g.s(R * 0.42, 10, 6), mid, [0, h + 0.05, 0.08], [0.35, 0, 0], [1, 0.6, 1]], ...Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [g.s(1, 7, 5), petal, [Math.sin(a) * R * 0.85, h - Math.cos(a) * 0.3 * R, Math.cos(a) * R * 0.85], [0.35, a, 0], [R * 0.27, 0.05, R * 0.55]]; })];
const blades = (h, a, b, n = 6) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU; return [g.k(0.09, h * (0.7 + (i % 3) * 0.2), 4), a, [Math.sin(t) * 0.18, h * 0.4, Math.cos(t) * 0.18], [Math.cos(t) * 0.3, 0, -Math.sin(t) * 0.3], [1, 1, 0.5], b]; });
const PLANTS = {
  tuft: () => blades(0.55, 0x4f9f45, 0xc2ec72), tuftTall: () => blades(1.5, 0x3f8f4a, 0xa9dc66, 7),
  tiny: () => [[g.y(0.025, 0.03, 0.4, 5), 0x4f9f45, [0, 0.2, 0]], [g.s(0.09, 7, 5), 0xffd35c, [0, 0.42, 0]], ...[0, 1, 2, 3, 4].map(i => [g.s(0.1, 7, 5), 0xffffff, [Math.sin(i * 1.257) * 0.14, 0.4, Math.cos(i * 1.257) * 0.14], [0, 0, 0], [1, 0.4, 1]])],
  tinyPink: () => [[g.y(0.025, 0.03, 0.45, 5), 0x4f9f45, [0, 0.2, 0]], ...[0, 1, 2, 3].map(i => [g.s(0.11, 7, 5), 0xff7fa6, [Math.sin(i * 1.57) * 0.09, 0.48, Math.cos(i * 1.57) * 0.09], [0, 0, 0], [1, 1.1, 1]])],
  pebble: () => [[g.d(0.22, 1), 0xb9c4bc, [0, 0.08, 0], [0, 0, 0], [1.2, 0.6, 1]], [g.d(0.13, 1), 0x9aa8a0, [0.27, 0.05, 0.1], [0, 0, 0], [1, 0.6, 1]]],
  daisy: () => petalFlower(9, 0x4f9f45, 0xffffff, 0xffc23a, 11, 1.5), poppy: () => petalFlower(8, 0x3f8f4a, 0xff5a4d, 0x43203a, 6, 1.5), corn: () => petalFlower(8.5, 0x4f9f45, 0x7f8dff, 0xffe06b, 9, 1.2),
  tulip: () => [[g.y(0.1, 0.15, 8, 6), 0x4f9f45, [0, 4, 0]], ...[0, 1, 2, 3, 4].map(i => [g.s(0.62, 8, 7), 0xff9a3d, [Math.sin(i * 1.257) * 0.3, 8.4, Math.cos(i * 1.257) * 0.3], [0, 0, 0], [0.75, 1.5, 0.75], 0xffd35c]), [g.s(1, 8, 5), 0x4f9f45, [0.8, 4.5, 0], [0, 0, 1], [1.6, 0.06, 0.4]]],
  leaf: () => [[g.y(0.09, 0.14, 7, 6), 0x3f8f4a, [0, 3.5, 0]], [g.s(1, 12, 8), 0x5fb457, [0, 7.1, 0.4], [0.35, 0, 0.1], [1.5, 0.08, 2.1], 0x9bd86a]],
  fern: () => Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return [g.s(1, 8, 5), 0x3f8f5a, [Math.sin(a) * 0.8, 0.55, Math.cos(a) * 0.8], [0.5, a, 0], [0.22, 0.05, 1.0], 0x8fdc8a]; }),
  tallFern: () => [[g.y(0.12, 0.18, 7, 6), 0x3f7f5a, [0, 3.5, 0]], ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU; return [g.s(1, 8, 5), 0x4fa86a, [Math.sin(a) * 1.3, 7, Math.cos(a) * 1.3], [0.35, a, 0], [0.32, 0.05, 1.6], 0xa5e59a]; })],
  frame: () => [[g.b(0.22, 12, 0.22), 0xe9f4ee, [-1.6, 5, 0]], [g.b(0.22, 12, 0.22), 0xe9f4ee, [1.6, 5, 0]], [g.b(3.4, 0.2, 0.2), 0xe9f4ee, [0, 4, 0]], [g.b(3.4, 0.2, 0.2), 0xe9f4ee, [0, 7.6, 0]], [g.b(3.4, 0.2, 0.2), 0xe9f4ee, [0, 10.8, 0]], [g.b(3, 3.3, 0.05), 0xbfe9e6, [0, 5.8, 0]], [g.b(3, 2.9, 0.05), 0xd2f3ec, [0, 9.2, 0]]],
  potBig: () => [[g.y(1.2, 0.8, 2.2, 14), 0xc4623a, [0, 5.5, 0], [0, 0, 0], 1, 0xe08a56], [g.t(1.2, 0.18, TAU, 14), 0xa84c2a, [0, 6.6, 0], [Math.PI / 2, 0, 0]], [g.y(0.7, 0.9, 4.6, 8), 0x7f8f8a, [0, 2.2, 0]], [g.s(1.1, 10, 8), 0x57b45c, [0, 7.1, 0], [0, 0, 0], [1, 0.75, 1]], [g.s(0.34, 8, 6), 0xff8fb0, [0.5, 7.8, 0.5]], [g.s(0.34, 8, 6), 0xffffff, [-0.5, 7.7, 0.4]]],
  sprout: () => [[g.y(0.04, 0.05, 0.4, 5), 0x6fbf5a, [0, 0.2, 0]], [g.s(1, 7, 5), 0x8fdc72, [0.16, 0.42, 0], [0, 0, 0.4], [0.2, 0.04, 0.12]], [g.s(1, 7, 5), 0x8fdc72, [-0.16, 0.42, 0], [0, 0, -0.4], [0.2, 0.04, 0.12]]],
  shard: () => [[g.d(0.2), 0xffb11f, [0, 0.15, 0], [0, 0, 0.3], [0.7, 1.6, 0.7], 0xffe27a], [g.d(0.13), 0xffb11f, [0.2, 0.08, 0.1], [0, 0, -0.4], [0.7, 1.4, 0.7], 0xffe27a]],
  paper: () => [0, 1, 2, 3, 4, 5].map(i => [g.y(1.1 - i * 0.16, 1.35 - i * 0.16, 1.7, 7), i % 2 ? 0xb0713a : 0x8f5235, [Math.sin(i * 2) * 0.12, 0.8 + i * 1.6, 0], [0, i * 0.5, 0]]),
  combWall: () => [-1, 0, 1].flatMap(i => [0, 1, 2, 3, 4].map(j => [g.y(0.78, 0.78, 0.7, 6), (i + j) % 3 ? 0xc27c3c : 0xffb53a, [i * 1.4 + (j % 2 ? 0.7 : 0), 3 + j * 1.2, 0], [Math.PI / 2, 0, 0]])),
  egg: () => [[g.s(0.3, 9, 7), 0xffe9c2, [0, 0.3, 0], [0, 0, 0], [1, 1.3, 1]], [g.s(0.2, 8, 6), 0xffd9a0, [0.36, 0.2, 0.1], [0, 0, 0], [1, 1.2, 1]]],
  drip: () => [[g.c(0.2, 5, 8), 0xffa51f, [0, 4.5, 0], [0, 0, 0], 1, 0xffd35c], [g.s(0.55, 10, 8), 0xffb53a, [0, 7.6, 0], [0, 0, 0], [1, 1.2, 1]], [g.s(0.36, 8, 6), 0xffa51f, [0.4, 6.4, 0.1]]],
};
const PLANT_SETS = {
  beds: { small: ['tuft', 'tuft', 'tuft', 'tiny', 'tinyPink', 'pebble'], tall: ['daisy', 'poppy', 'corn', 'tulip', 'leaf', 'leaf', 'tuftTall'] },
  glass: { small: ['fern', 'sprout', 'sprout', 'pebble', 'tiny'], tall: ['tallFern', 'potBig', 'frame', 'leaf', 'daisy'] },
  nest: { small: ['shard', 'egg', 'shard', 'pebble'], tall: ['paper', 'combWall', 'drip', 'paper'] },
};
// Scatter plants: low ones on the rims, tall ones rising from the garden floor far below, never between the camera and a path.
export function scatter(shapes, kind, avoid, seed) {
  const r = rng(seed), set = PLANT_SETS[kind], bag = {}, ins = (x, z) => { let d = 99; for (const s of shapes) d = Math.min(d, sdf(s, x, z)); return d; }, add = (k, x, y, z, s) => (bag[k] ||= []).push([x, y, z, s, r() * TAU]);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of shapes) { x0 = Math.min(x0, s[1] - 12); x1 = Math.max(x1, s[1] + 12); z0 = Math.min(z0, s[2] - 14); z1 = Math.max(z1, s[2] + 12); }
  const area = (x1 - x0) * (z1 - z0), tallAt = [];
  for (let i = 0; i < area * 1.3; i++) {
    const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()), d = ins(x, z);
    if (d < -0.05 && d > -1.1 && r() < 0.75 && !avoid.some(a => Math.hypot(a[0] - x, a[1] - z) < a[2])) add(set.small[r() * set.small.length | 0], x, 0, z, 0.75 + r() * 0.5);
    else if (d > 1.7 && d < 11 && r() < 0.16 && !tallAt.some(t => Math.hypot(t[0] - x, t[1] - z) < 2.6)) {
      let top = 3.5; for (let k = 0.5; k < 5; k += 0.5) if (ins(x, z - k) < 0.6 || ins(x - 1, z - k) < 0.4 || ins(x + 1, z - k) < 0.4) { top = Math.min(top, k * 0.9 - 2.2); break; }
      if (top < -4) continue; const k = set.tall[r() * set.tall.length | 0], s = 0.8 + r() * 0.45; add(k, x, top - 8 * s - r() * 1.2, z, s); tallAt.push([x, z]);
    }
  }
  const out = new THREE.Group(), o = new THREE.Object3D();
  for (const k in bag) { const m = new THREE.InstancedMesh(geoOf('plant-' + k, PLANTS[k]), sway, bag[k].length); bag[k].forEach(([x, y, z, s, a], i) => { o.position.set(x, y, z); o.rotation.y = k === 'frame' || k === 'combWall' ? 0 : a; o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.receiveShadow = false; out.add(m); }
  return out;
}

/* ---------- effects ---------- */
const teleGeo = new THREE.PlaneGeometry(2, 2); teleGeo.rotateX(-Math.PI / 2);
const teleMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { p: { value: 0 }, k: { value: 0 }, a: { value: 1 }, h: { value: 0.8 }, asp: { value: new THREE.Vector2(1, 1) }, c: { value: C(0xff2f3d) } },
  vertexShader: 'varying vec2 v; void main(){ v=vec2(position.x,position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 v; uniform float p,k,a,h; uniform vec2 asp; uniform vec3 c;
  void main(){ float e,f; 
    if(k<.5||k>2.5){ float r=length(v); if(r>1.) discard; e=smoothstep(1.-.12/asp.x,1.-.04/asp.x,r); f=step(r,p); }
    else if(k<1.5){ float r=length(v), t=abs(atan(v.x,v.y)); if(r>1.||t>h) discard; e=max(smoothstep(1.-.12/asp.x,1.-.04/asp.x,r), step((h-t)*r*asp.x,.1)); f=step(r,p); }
    else { vec2 d=(1.-abs(v))*asp; e=step(min(d.x,d.y),.1); f=step((v.y+1.)*.5,p); }
    vec3 q=mix(c,vec3(1.,.95,.85),e*.9); float o=mix(.2+.34*f,.95,e);
    if(k>2.5){ float r=length(v); if(r<h) discard; o=.75*(1.-smoothstep(h,1.,r))+.6*e; q=mix(c,vec3(1.),e); }
    gl_FragColor=vec4(pow(q,vec3(1.)),o*a); 
    #include <colorspace_fragment>
  }` });
const arcGeo = teleGeo.clone();
const arcMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { p: { value: 0 }, w: { value: 1.4 }, dir: { value: 1 }, c: { value: C(HAMMER) } }, vertexShader: 'varying vec2 v; void main(){ v=vec2(position.x,position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 v; uniform float p,w,dir; uniform vec3 c; void main(){ float r=length(v), t=atan(v.x,v.y)*dir; float head=mix(-w,w,min(1.,p*1.6)); float b=head-t; if(r>1.||r<.42||b<0.||t<-w) discard; float o=(1.-b/(2.*w))*(1.-p)*smoothstep(.42,.75,r)*(1.-smoothstep(.93,1.,r)); gl_FragColor=vec4(mix(c,vec3(1.,1.,.9),smoothstep(.7,.95,r)),o*1.3); 
  #include <colorspace_fragment>
  }` });
export const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
export function glow(color, size, opacity = 0.6) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); return s; }
function signTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.lineJoin = x.lineCap = 'round'; draw(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const badge = (x, c) => { x.fillStyle = '#2b1a24'; x.beginPath(); x.arc(48, 48, 44, 0, 7); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(48, 48, 37, 0, 7); x.fill(); };
export const signs = {
  hammer: signTex(x => { badge(x, '#ffa51f'); x.strokeStyle = '#2b1a24'; x.lineWidth = 9; x.beginPath(); x.moveTo(30, 70); x.lineTo(56, 40); x.stroke(); x.fillStyle = '#2b1a24'; x.translate(58, 37); x.rotate(0.72); x.fillRect(-22, -12, 44, 24); }),
  whip: signTex(x => { badge(x, '#36dcc6'); x.strokeStyle = '#2b1a24'; x.lineWidth = 9; x.beginPath(); x.moveTo(26, 70); x.bezierCurveTo(34, 20, 60, 76, 52, 46); x.bezierCurveTo(46, 22, 74, 20, 70, 38); x.stroke(); }),
  alert: signTex(x => { x.fillStyle = '#2b1a24'; x.beginPath(); x.moveTo(48, 2); x.lineTo(94, 86); x.lineTo(2, 86); x.closePath(); x.lineWidth = 8; x.strokeStyle = '#2b1a24'; x.fill(); x.stroke(); x.fillStyle = '#ff3b45'; x.beginPath(); x.moveTo(48, 14); x.lineTo(82, 78); x.lineTo(14, 78); x.closePath(); x.fill(); x.fillStyle = '#fff'; x.fillRect(43, 34, 10, 24); x.fillRect(43, 64, 10, 9); }),
};
for (const n of [1, 2, 3, 4]) signs[n] = signTex(x => { badge(x, '#fff0c9'); x.fillStyle = '#2b1a24'; x.font = '700 56px Caprasimo, Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 48, 51); });

export class FX {
  constructor(scene) {
    this.scene = scene; this.n = 420; this.i = 0; this.ps = Array.from({ length: this.n }, () => ({ t: 0 }));
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), this.n); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.o = new THREE.Object3D(); this.o.scale.setScalar(0); this.o.updateMatrix(); this.c = C(0); for (let i = 0; i < this.n; i++) { this.mesh.setMatrixAt(i, this.o.matrix); this.mesh.setColorAt(i, this.c); } scene.add(this.mesh);
    this.tel = []; this.arcs = []; this.signs = [];
    this.rope = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb11f }), 26); this.ropeInk = new THREE.InstancedMesh(this.rope.geometry, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), 26); for (const m of [this.rope, this.ropeInk]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }
  spark(x, y, z, colors, n, { v = 5, up = 4, s = 0.12, life = 0.5, g = 14, spread = 0.2 } = {}) {
    for (let k = 0; k < n; k++) { const p = this.ps[this.i = (this.i + 1) % this.n], a = rand(TAU), q = rand(0.3, 1) * v; p.x = x + rand(-spread, spread); p.y = y + rand(-spread, spread); p.z = z + rand(-spread, spread); p.vx = Math.sin(a) * q; p.vz = Math.cos(a) * q; p.vy = rand(0.3, 1) * up; p.s = s * rand(0.6, 1.4); p.t = p.l = life * rand(0.7, 1.3); p.g = g; this.mesh.setColorAt(this.i, this.c.set(Array.isArray(colors) ? pick(colors) : colors)); }
    this.mesh.instanceColor.needsUpdate = true;
  }
  tele(kind, o) { // circle {x,z,r}, cone {x,z,r,a,h}, line {x,z,a,len,w}, wave {x,z,r}
    let t = this.tel.find(q => !q.on); if (!t) { t = { m: new THREE.Mesh(teleGeo, teleMat()) }; t.m.renderOrder = 2; this.scene.add(t.m); this.tel.push(t); }
    const u = t.m.material.uniforms; t.on = true; t.kind = kind; t.t = 0; t.dur = o.dur; t.fade = 0; t.o = o; u.k.value = { circle: 0, cone: 1, line: 2, wave: 3 }[kind]; u.a.value = 1; u.p.value = 0; u.h.value = kind === 'wave' ? 0.8 : o.h || 0.8; u.c.value.set(o.c || 0xff2f3d); t.m.visible = true; this.place(t); return t.h = { t };
  }
  place(t) { const o = t.o, m = t.m, u = m.material.uniforms; m.rotation.y = o.a || 0; if (t.kind === 'line') { m.scale.set(o.w / 2, 1, o.len / 2); m.position.set(o.x + Math.sin(o.a) * o.len / 2, 0.05, o.z + Math.cos(o.a) * o.len / 2); u.asp.value.set(o.w / 2, o.len / 2); } else { const r = t.kind === 'wave' ? Math.max(0.05, o.r * t.t / t.dur) : o.r; m.scale.set(r, 1, r); m.position.set(o.x, 0.05, o.z); u.asp.value.set(r, r); } }
  kill(h) { if (h && h.t.h === h) this.off(h.t); }
  off(t) { t.on = false; t.m.visible = false; t.h = null; }
  arc(x, y, z, a, r, w, dir, color) { let t = this.arcs.find(q => !q.on); if (!t) { t = { m: new THREE.Mesh(arcGeo, arcMat()) }; this.scene.add(t.m); this.arcs.push(t); } t.on = true; t.t = 0; t.m.visible = true; t.m.position.set(x, y, z); t.m.rotation.y = a; t.m.scale.set(r, 1, r); const u = t.m.material.uniforms; u.w.value = w; u.dir.value = dir; u.c.value.set(color); }
  sign(kind, x, y, z, life = 0.8, size = 0.9) { let t = this.signs.find(q => q.t <= 0); if (!t) { t = { m: new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })) }; t.m.renderOrder = 9; this.scene.add(t.m); this.signs.push(t); } t.m.material.map = signs[kind]; t.m.material.needsUpdate = true; t.t = t.l = life; t.y = y; t.s = size; t.m.position.set(x, y, z); t.m.visible = true; return t; }
  rope2(a, b, sag, wob, n = 26) { this.rope.visible = this.ropeInk.visible = true; const o = this.o; for (let i = 0; i < 26; i++) { const t = i / 25, s = i > n ? 0 : 0.09 + 0.05 * Math.sin(t * 9 - time.value * 20) * 0.5 + (i === 25 ? 0.1 : 0); o.position.set(lerp(a.x, b.x, t) + Math.sin(t * 7 + wob) * sag * 0.35 * Math.sin(t * Math.PI), lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * sag + 0, lerp(a.z, b.z, t) + Math.cos(t * 7 + wob) * sag * 0.35 * Math.sin(t * Math.PI)); o.rotation.set(0, 0, 0); o.scale.setScalar(s); o.updateMatrix(); this.rope.setMatrixAt(i, o.matrix); o.scale.setScalar(s ? s + 0.035 : 0); o.updateMatrix(); this.ropeInk.setMatrixAt(i, o.matrix); } this.rope.instanceMatrix.needsUpdate = this.ropeInk.instanceMatrix.needsUpdate = true; }
  ropeOff() { this.rope.visible = this.ropeInk.visible = false; }
  clear() { this.tel.forEach(t => this.off(t)); this.ropeOff(); this.signs.forEach(s => { s.t = 0; s.m.visible = false; }); }
  update(dt) {
    const o = this.o; o.rotation.set(0, 0, 0);
    for (let i = 0; i < this.n; i++) { const p = this.ps[i]; if (p.t <= 0) continue; p.t -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05 && p.vy < 0 && p.y > -0.4) { p.y = 0.05; p.vy *= -0.4; p.vx *= 0.6; p.vz *= 0.6; } o.position.set(p.x, p.y, p.z); o.scale.setScalar(p.t > 0 ? p.s * Math.min(1, p.t / p.l * 1.6) : 0); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const t of this.tel) if (t.on) { t.t += dt; const u = t.m.material.uniforms; if (t.t >= t.dur) { t.fade += dt; u.a.value = 1 - t.fade / 0.12; u.p.value = 1; if (t.fade > 0.12) this.off(t); } else u.p.value = t.t / t.dur; if (t.on) { if (t.kind === 'wave') u.a.value *= 1; this.place(t); } }
    for (const t of this.arcs) if (t.on) { t.t += dt; t.m.material.uniforms.p.value = t.t / 0.22; if (t.t > 0.22) { t.on = false; t.m.visible = false; } }
    for (const t of this.signs) if (t.t > 0) { t.t -= dt; const q = 1 - t.t / t.l; t.m.position.y = t.y + q * 0.4; t.m.scale.setScalar(t.s * Math.min(1, q * 8) * (1 + Math.max(0, 0.25 - q) * 1.2)); t.m.material.opacity = Math.min(1, t.t * 5); if (t.t <= 0) t.m.visible = false; }
  }
}
