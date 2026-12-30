// ============================================================================
//  Coiffures : chaque coupe est décrite comme chez le coiffeur (longueur, sens
//  de pousse et volume selon l'endroit du crâne), puis plantée mèche par mèche
//  sur le cuir chevelu réel du joueur. Aucune coque : le crâne peint dessous
//  suffit à combler les vides.
// ============================================================================
import * as THREE from 'three';
import { hairCards } from './HairCards.js';
import { ZONES } from './Zones.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const top = (d) => S(0.38, 0.72, d.y + 0.12 * Math.max(0, -d.z));       // 0 : côtés et nuque, 1 : dessus
const front = (d) => S(0.3, 0.72, d.z);
const fz = (d) => S(0.05, 0.65, d.z);                                  // passage continu arrière -> avant
const TIE = new THREE.Vector3(0, 0.45, -0.9).normalize();
const side = (d) => Math.sign(d.x || 1);

/** Champ d'une coupe : len(d), flow(d), lift(d), out(d) ; longueurs en mètres. */
const CUTS = {
  // classique : dessus de quelques centimètres balayé sur le côté, tour d'oreilles court
  short: { n: 5200, w: 0.013, zone: ZONES.scalp, len: (d) => mix(0.016, 0.046, top(d)), out: (d) => mix(0.007, 0.024, top(d)), lift: (d) => mix(0.16, 0.5, top(d)),
    flow: (d) => { const t = top(d), f = fz(d); return V(mix(0, 0.75, t * f) + d.x * 0.3 * t, mix(-1, -0.1, t), mix(-0.55, mix(-0.8, 0.55, fz(d)), t)); } },
  // dégradé : côtés ras, dessus texturé
  fade: { n: 4600, w: 0.012, zone: (d) => ZONES.scalp(d) && d.y > 0.24, len: (d) => mix(0.006, 0.038, S(0.3, 0.68, d.y)), out: (d) => mix(0.003, 0.026, S(0.3, 0.68, d.y)), lift: (d) => mix(0.1, 0.75, top(d)),
    flow: (d) => V(0.35 * top(d) + d.x * 0.25, mix(-1, 0.1, top(d)), mix(-0.4, mix(-0.7, 0.35, fz(d)), top(d))) },
  // dégarni : couronne courte
  receding: { n: 4200, w: 0.011, zone: (d) => ZONES.scalp(d) && d.y < 0.62 - 0.2 * front(d) + 0.12 * Math.max(0, -d.z), len: () => 0.017, out: () => 0.007, lift: () => 0.15, flow: (d) => V(0, -1, -0.5) },
  // banane : l'avant monte puis part en arrière
  quiff: { n: 5400, w: 0.013, zone: ZONES.scalp, len: (d) => mix(0.013, mix(0.045, 0.072, front(d)), top(d)), out: (d) => mix(0.006, mix(0.026, 0.048, front(d)), top(d)), lift: (d) => mix(0.14, mix(0.4, 1.15, front(d)), top(d)),
    flow: (d) => V(d.x * 0.2, mix(-1, front(d) * 0.9, top(d)), mix(-0.6, -0.55, top(d))) },
  // deux mèches : raie au milieu, retombe de chaque côté du front
  curtain: { n: 5400, w: 0.015, zone: ZONES.scalp, len: (d) => mix(0.028, mix(0.075, 0.098, front(d)), top(d)), out: (d) => mix(0.012, 0.024, top(d)), lift: (d) => mix(0.18, 0.42, top(d)), gravity: 0.75, free: true,
    flow: (d) => V(side(d) * mix(0.1, 1, top(d)), mix(-1, -0.25, top(d)), mix(-0.4, mix(-0.45, 0.35, fz(d)), top(d))) },
  // surfeur : mi-long ondulé décoiffé, couvre le haut des oreilles
  surfer: { n: 5600, w: 0.015, zone: ZONES.scalp, len: (d) => mix(0.085, 0.13, top(d)), out: (d) => mix(0.02, 0.03, top(d)), lift: (d) => mix(0.25, 0.45, top(d)), gravity: 0.8, wave: 0.006, segs: 6, free: true,
    flow: (d) => V(side(d) * 0.9 * top(d) + d.x * 0.4, mix(-1, -0.2, top(d)), mix(-0.5, -0.15, fz(d))) },
  long: { n: 6400, w: 0.016, zone: ZONES.scalp, len: (d) => mix(0.2, 0.31, top(d)), out: () => 0.02, lift: (d) => 0.22 + 0.12 * top(d), gravity: 1.5, wave: 0.004, segs: 9, free: true, back: true,
    flow: (d) => V(side(d) * mix(0.35, 1, top(d)), mix(-1, -0.15, top(d)), mix(-0.45, -0.75, fz(d))) },
  longcurly: { n: 5600, w: 0.009, zone: ZONES.scalp, len: (d) => mix(0.13, 0.19, top(d)), out: () => 0.04, lift: () => 0.7, gravity: 0.9, coil: 0.0075, segs: 12, free: true, back: true, flow: (d) => V(side(d) * 0.9, -0.5, -0.45), inner: 0.014 },
  // tirés en arrière (queue de cheval, chignon)
  tied: { n: 5200, w: 0.013, zone: ZONES.scalp, len: () => 0.075, out: () => 0.007, lift: () => 0.06, segs: 5, flow: (d) => TIE.clone().addScaledVector(d, -TIE.dot(d)).normalize() },
  curly: { n: 6000, w: 0.007, zone: ZONES.scalp, len: (d) => mix(0.028, 0.06, top(d)), out: (d) => mix(0.013, 0.036, top(d)), lift: () => 0.9, coil: 0.0058, segs: 8, flow: null, inner: 0.006 },
  afro: { n: 7600, w: 0.007, zone: ZONES.scalp, len: () => 0.075, out: (d) => mix(0.045, 0.068, top(d)), lift: () => 3, coil: 0.005, segs: 8, flow: null, inner: 0.036 },
  mohawk: { n: 3600, w: 0.013, zone: (d) => ZONES.scalp(d) && Math.abs(d.x) < 0.24 && d.y > -0.1, len: (d) => 0.06, out: () => 0.055, lift: () => 1.7, flow: (d) => V(-d.x * 1.5, 0.6, -0.5) },
  buzz: { n: 5200, w: 0.008, zone: ZONES.scalp, len: () => 0.0055, out: () => 0.0035, lift: () => 0.5, segs: 1, flow: (d) => V(0, -0.8, d.y > 0.6 ? 0.8 : -0.3) },
};
CUTS.ponytail = CUTS.bun = CUTS.tied;

/** Mèches enroulées autour d'une courbe guide (queue de cheval, dreadlocks, chignon). */
function guideCards(curve, radius, count, width, len, seed) {
  let sd = seed; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const pos = [], nor = [], uv = [], col = [], dir = [], N = 6, fr = curve.computeFrenetFrames(40, false), at = (t, an, r) => { const k = Math.min(40, Math.round(t * 40)), p = curve.getPoint(Math.min(1, t)), n = fr.normals[k].clone().multiplyScalar(Math.cos(an)).addScaledVector(fr.binormals[k], Math.sin(an)); return { p: p.addScaledVector(n, r), n, s: new THREE.Vector3().crossVectors(fr.tangents[k], n), t: fr.tangents[k] }; };
  for (let i = 0; i < count; i++) {
    const t0 = R() * (1 - len * 0.75), an = R() * 6.283, tw = (R() - 0.5) * 0.8, u0 = Math.floor(R() * 4) / 4, rr = 0.55 + R() * 0.45, b = 0.75 + R() * 0.5, L = [];
    for (let k = 0; k <= N; k++) { const t = Math.min(1, t0 + len * k / N); L.push(at(t, an + tw * k / N, radius(t) * rr)); }
    for (let k = 0; k < N; k++) for (const [q, U, vv] of [[L[k], 0, k], [L[k + 1], 0, k + 1], [L[k + 1], 1, k + 1], [L[k], 0, k], [L[k + 1], 1, k + 1], [L[k], 1, k]]) { const P = q.p.clone().addScaledVector(q.s, (U - 0.5) * width); pos.push(P.x, P.y, P.z); nor.push(q.n.x, q.n.y, q.n.z); uv.push(u0 + U * 0.25, 1 - vv / N); const c = b * (0.75 + 0.3 * vv / N); col.push(c, c, c); dir.push(q.t.x, q.t.y, q.t.z); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['aDir', dir, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  return g;
}

/** Fait pousser les cheveux de l'avatar : appelle card(geo) (mèches) et solid(geo) (fond sombre, élastiques). */
export function growHair(F, a, covered, { card, solid, tie }) {
  const st = a.hairStyle || 'short'; if (st === 'bald' || st === 'shaved') return;
  const c = CUTS[st] || (st === 'dreads' ? CUTS.buzz : CUTS.short), low = a.lod === 'low', k = low ? 0.42 : 1, seed = 7 + (a.hair % 97);
  // ligne d'implantation irrégulière ; rien ne pousse sous une casquette, et le bord est aplati
  const zone = covered ? (d) => c.zone(d) && !covered(d) : c.zone;
  const press = covered ? (d) => { const e = Math.max(...[0.1, 0.22].map((h) => (covered({ x: d.x, y: d.y + h, z: d.z }) ? 1 - h * 3 : 0))); return 1 - 0.75 * Math.max(0, e); } : () => 1;
  card(hairCards(F, zone, { count: Math.round(c.n * 1.9 * k), width: c.w * (low ? 1.5 : 1), seed, len: (d) => c.len(d) * (covered ? 0.55 + 0.45 * press(d) : 1), out: (d) => c.out(d) * press(d), lift: (d) => c.lift(d) * press(d), flow: c.flow, gravity: c.gravity, segs: low ? Math.min(4, c.segs || 3) : c.segs || 4, wave: c.wave, coil: c.coil, free: c.free, back: c.back }));
  if (c.inner) solid(F.shell((d) => zone(d), c.inner));
  const h = F.at(0, 0.45, -0.9);
  if (st === 'ponytail') {
    const p0 = V(0, h.y, h.z + 0.004), cv = new THREE.CatmullRomCurve3([p0, V(0, h.y + 0.006, h.z - 0.03), V(0.004, h.y - 0.05, h.z - 0.052), V(0.008, h.y - 0.13, h.z - 0.044), V(0.004, h.y - 0.2, h.z - 0.03)]);
    card(guideCards(cv, (t) => 0.009 + 0.017 * Math.sin(Math.min(1, t * 1.25 + 0.08) * 2.6), 190 * k, 0.013, 0.45, seed));
    const e = new THREE.TorusGeometry(0.0115, 0.0042, 8, 18); e.rotateX(0.25); e.translate(0, h.y + 0.001, h.z - 0.01); tie(e);
  }
  if (st === 'bun') {
    const capped = !!covered, q = capped ? F.at(0, 0.02, -1) : F.at(0, 0.62, -0.75), n = q.clone().sub(V(0, 0.112, 0)).normalize(), o = q.clone().addScaledVector(n, 0.014), r = capped ? 0.016 : 0.021;
    const s = new THREE.SphereGeometry(r * 1.05, 14, 10); s.translate(o.x, o.y, o.z); solid(s);
    for (let i = 0; i < 4; i++) { const ax = n.clone().applyAxisAngle(V(1, 0, 0), i * 0.5 - 0.7).applyAxisAngle(V(0, 1, 0), i * 0.9 - 1.3).normalize(), u = V(0.3, 1, 0.2).cross(ax).normalize(), w = ax.clone().cross(u), pts = []; for (let t = 0; t <= 12; t++) { const an = (t / 12) * 5.6; pts.push(o.clone().addScaledVector(u, Math.cos(an) * r).addScaledVector(w, Math.sin(an) * r)); } card(guideCards(new THREE.CatmullRomCurve3(pts), () => 0.0085, 46 * k, 0.011, 0.5, seed + i)); }
  }
  if (st === 'dreads') {
    const N = low ? 46 : 84, gold = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N * 2; i++) {
      const y = 1 - (i + 0.5) / N, r = Math.sqrt(1 - y * y), d = V(Math.cos(i * gold) * r, y, Math.sin(i * gold) * r); if (!zone(d) || d.y > 0.97) continue;
      const q = F.at(d.x, d.y, d.z), n = q.clone().sub(V(0, 0.112, 0)).normalize(), L = 0.1 + ((i * 37) % 11) * 0.005, sx = side(d), fr = d.z > 0.35 ? 1 : 0, pts = [q.clone(), q.clone().addScaledVector(n, 0.013).add(V(sx * 0.006, 0, -0.006 * fr))];
      for (let t = 1; t <= 4; t++) { const p = pts[pts.length - 1].clone().add(V(sx * 0.013 * Math.max(0.1, 1 - t * 0.3) * (0.3 + top(d)), -L / 4 * (0.35 + t * 0.22), -0.016 * fr * Math.max(0, 1.5 - t * 0.4))); const u = p.clone().sub(V(0, 0.112, 0)), m = F.at(u.x, u.y, u.z).sub(V(0, 0.112, 0)).length() + 0.009; if (p.y > 0.01 && u.length() < m) p.copy(u.setLength(m)).add(V(0, 0.112, 0)); pts.push(p); }
      solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low ? 5 : 9, 0.0052, 5));
    }
  }
}
