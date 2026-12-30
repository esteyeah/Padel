// ============================================================================
//  Bras en cinématique inverse (IK à deux os) : on donne la position de la main
//  et l'orientation de la raquette (dans le repère de la poitrine), l'épaule et
//  le coude s'orientent naturellement (coude vers le bas / l'extérieur), sans
//  torsion du bras sur lui-même. Les gestes de frappe sont décrits comme des
//  trajectoires de main (préparation -> impact -> accompagnement).
//
//  Repère poitrine : x vers la gauche du joueur, y vers le haut, z vers l'avant.
//  Le bras droit (raquette) est du côté -x.
// ============================================================================
import * as THREE from 'three';
import { L_UP, L_FORE } from './Human.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const L1 = L_UP, L2 = L_FORE;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();

/**
 * Résout un bras. S : épaule (repère poitrine), H : main visée, pole : direction du coude.
 * right : bras droit (axe de repos -X, charnière Y) ou gauche (axe -Y, charnière X).
 * Applique les rotations aux os shoulder / elbow.
 */
export function solveArm(shoulder, elbow, S, H, pole, right) {
  const d = _a.subVectors(H, S);
  let dist = d.length();
  const dn = d.clone().normalize();
  dist = THREE.MathUtils.clamp(dist, 0.08, L1 + L2 - 0.004);
  const a = (L1 * L1 + dist * dist - L2 * L2) / (2 * dist);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const p = _b.copy(pole).addScaledVector(dn, -pole.dot(dn));
  if (p.lengthSq() < 1e-6) p.set(0, -1, 0).addScaledVector(dn, dn.y);
  p.normalize();
  const E = _c.copy(S).addScaledVector(dn, a).addScaledVector(p, h);
  const Hc = _d.copy(S).addScaledVector(dn, dist);
  const u = new THREE.Vector3().subVectors(E, S).normalize();
  const w = new THREE.Vector3().subVectors(Hc, E).normalize();
  let n = _e.crossVectors(u, w);
  if (n.lengthSq() < 1e-6) n.crossVectors(u, p);
  n.normalize();
  // repère de l'épaule : axe de repos -> u, charnière -> n
  let X, Y, Z;
  if (right) { X = u.clone().negate(); Y = n.clone(); Z = new THREE.Vector3().crossVectors(X, Y); }
  else { Y = u.clone().negate(); X = n.clone(); Z = new THREE.Vector3().crossVectors(X, Y); }
  _m.makeBasis(X, Y, Z);
  shoulder.quaternion.setFromRotationMatrix(_m);
  // coude : rotation pure autour de la charnière
  const wl = w.clone().applyQuaternion(_qi.copy(shoulder.quaternion).invert());
  elbow.quaternion.setFromUnitVectors(right ? V(-1, 0, 0) : V(0, -1, 0), wl);
  return E;
}

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _v = new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const _qr = Q(), _par = Q(), _rel = Q(), _rel2 = Q(), _tw = Q(), _sw = Q(), _inv = Q(), _qh = Q(), _id = Q();
const FLIP = new THREE.Quaternion(1, 0, 0, 0);          // demi-tour autour du manche : la raquette a deux faces identiques

/** Sépare une rotation en torsion autour de l'axe `ax` (0 = x, 1 = y) et balancement, et la borne à ce qu'un poignet permet. */
function limitWrist(rel, ax, maxSwing, maxTwist) {
  if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
  const c = ax === 0 ? rel.x : rel.y, l = Math.hypot(c, rel.w) || 1;
  let a = 2 * Math.atan2(c / l, rel.w / l); if (a > Math.PI) a -= Math.PI * 2;
  _tw.set(ax === 0 ? c / l : 0, ax === 1 ? c / l : 0, 0, rel.w / l);
  _sw.copy(rel).multiply(_inv.copy(_tw).invert());
  const sa = 2 * Math.acos(Math.min(1, Math.abs(_sw.w)));
  if (sa > maxSwing) { const k = maxSwing / sa; if (_sw.w < 0) _sw.set(-_sw.x, -_sw.y, -_sw.z, -_sw.w); _sw.slerp(_id.identity(), 1 - k); }
  a = Math.max(-maxTwist, Math.min(maxTwist, a));
  _tw.set(ax === 0 ? Math.sin(a / 2) : 0, ax === 1 ? Math.sin(a / 2) : 0, 0, Math.cos(a / 2));
  rel.copy(_sw).multiply(_tw);
  return a;
}

/**
 * Bras de frappe complet : la main serre le manche, la raquette est orientée exactement (tête vers D,
 * normale du tamis F), l'épaule, le coude, l'avant-bras (torsion) et le poignet s'y adaptent.
 */
export function poseRacketArm(av, H, D, F, pole, k) {
  const { rShoulder: sh, rElbow: el, rTwist: tw, rHand: hd, racket, grip } = av, S = sh.position;
  if (!racket.visible) { poseFreeArm(sh, el, tw, hd, S, H, pole, true); av._gripFlip = 0; return; }
  _x.copy(D).normalize().negate(); _z.copy(F).addScaledVector(_x, -F.dot(_x)); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(_x, -_x.z); _z.normalize(); _y.crossVectors(_z, _x);
  _qr.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  const gi = _inv.copy(grip.quat).invert().clone();
  const wrist = (qh) => _v.copy(grip.pos).applyQuaternion(qh).negate().add(H);
  const tryFlip = (f, out) => { _qh.copy(_qr); if (f) _qh.multiply(FLIP); _qh.multiply(gi); solveArm(sh, el, S, wrist(_qh).clone(), pole, true); _par.copy(sh.quaternion).multiply(el.quaternion); out.copy(_par.invert()).multiply(_qh); return 2 * Math.acos(Math.min(1, Math.abs(out.w))); };
  const cur = av._gripFlip || 0, a0 = tryFlip(cur, _rel), a1 = tryFlip(1 - cur, _rel2);
  if (a1 < a0 - 0.35) { av._gripFlip = 1 - cur; _rel.copy(_rel2); }
  limitWrist(_rel, 0, 0.95, 1.75);
  const cs = av._wristQ || (av._wristQ = _rel.clone()); if (cs.dot(_rel) < 0) _rel.set(-_rel.x, -_rel.y, -_rel.z, -_rel.w); cs.slerp(_rel, k);
  // deuxième passe : la prise (pas le poignet) doit tomber sur H
  for (let i = 0; i < 2; i++) { _par.copy(sh.quaternion).multiply(el.quaternion); _qh.copy(_par).multiply(cs); solveArm(sh, el, S, wrist(_qh).clone(), pole, true); }
  _rel.copy(cs); const t = limitWrist(_rel, 0, 0.95, 1.75);
  hd.quaternion.copy(cs); tw.quaternion.set(Math.sin(t / 4), 0, 0, Math.cos(t / 4));
  _par.copy(sh.quaternion).multiply(el.quaternion).multiply(cs);
  racket.quaternion.copy(_par.invert()).multiply(_qr);
}

/** Bras libre : la main (et non le poignet) va vers H, poignet souple. */
export function poseFreeArm(sh, el, tw, hd, S, H, pole, right, bend = 0, roll = 0) {
  _v.subVectors(H, S); const l = _v.length(); _v.multiplyScalar(Math.max(0.1, l - 0.075) / (l || 1)).add(S);
  solveArm(sh, el, S, _v.clone(), pole, right);
  if (right) { hd.quaternion.set(Math.sin(roll / 2), Math.sin(bend / 2), 0, 1).normalize(); tw.quaternion.set(Math.sin(roll / 4), 0, 0, Math.cos(roll / 4)); }
  else { hd.quaternion.set(Math.sin(bend / 2), Math.sin(roll / 2), 0, 1).normalize(); tw.quaternion.set(0, Math.sin(roll / 4), 0, Math.cos(roll / 4)); }
}

// ------------------------------------------------------------------ gestes
const bez = (a, b, c, t) => {
  const u = 1 - t;
  return new THREE.Vector3().addScaledVector(a, u * u).addScaledVector(b, 2 * u * t).addScaledVector(c, t * t);
};
const mix = (a, b, t) => a.clone().lerp(b, t);
const ease = (t) => t * t * (3 - 2 * t);

/**
 * Pose du bras de frappe et de la main libre.
 * state : { mode: 'idle'|'run'|'armed'|'swing', kind: 'fore'|'back'|'over', charge, t, dur, style, hc (hauteur d'impact / poitrine), run, ph }
 * Renvoie { H, D, F, LH (main gauche), twist, hips, lean }
 */
export function armPose(st) {
  const hc = THREE.MathUtils.clamp(st.hc ?? 0, -0.75, 0.45);
  if (st.mode === 'armed') {
    const k = st.charge;
    if (st.kind === 'over') {
      return { H: V(-0.3, 0.38 + 0.05 * k, -0.14), D: V(0.1, -0.85, -0.5), F: V(-1, 0, 0.2), LH: V(0.12, 0.62, 0.38), twist: -0.55 - 0.25 * k, hips: -0.3, lean: -0.12 };
    }
    if (st.kind === 'back') {
      return { H: V(0.24, -0.02 + hc * 0.3, -0.18 - 0.14 * k), D: V(0.45, 0.55 - 0.2 * k, -0.7), F: V(0.4, 0, 0.9), LH: V(0.2, -0.04, -0.06), twist: 0.6 + 0.4 * k, hips: 0.35, lean: 0.16 };
    }
    return { H: V(-0.44, -0.04 + hc * 0.3, -0.18 - 0.16 * k), D: V(-0.35, 0.5 - 0.15 * k, -0.78), F: V(-0.3, 0, 1), LH: V(0.16, 0.06, 0.42), twist: -0.55 - 0.35 * k, hips: -0.3, lean: 0.16 };
  }
  if (st.mode === 'swing') {
    const c = 0.1;                                   // part du geste avant l'impact (l'impact a lieu au début)
    const t = Math.min(1, st.t / st.dur);
    const pre = Math.pow(Math.min(1, t / c), 1.6), post = t <= c ? 0 : 1 - Math.pow(1 - (t - c) / (1 - c), 2.2);
    if (st.kind === 'over') {
      const P0 = V(-0.3, 0.42, -0.16), P1 = V(-0.16, 0.6 + Math.max(0, hc) * 0.2, 0.22), P2 = V(0.22, -0.18, 0.32);
      const H = t <= c ? bez(P0, V(-0.36, 0.7, -0.05), P1, pre) : bez(P1, V(0.05, 0.35, 0.45), P2, post);
      const D = t <= c ? mix(V(0.1, -0.85, -0.5), V(-0.05, 0.85, 0.55), pre) : mix(V(-0.05, 0.85, 0.55), V(0.55, -0.55, 0.5), post);
      const F = t <= c ? mix(V(-1, 0, 0.2), V(0, 0.35, 1), pre) : mix(V(0, 0.35, 1), V(0.3, -0.2, 1), post);
      return { H, D, F, LH: mix(V(0.12, 0.6, 0.38), V(0.1, -0.15, 0.2), post), twist: t <= c ? -0.7 + pre * 0.9 : 0.2 + post * 0.4, hips: t <= c ? -0.3 + pre * 0.4 : 0.1 + post * 0.25, lean: -0.12 + post * 0.32 };
    }
    const yc = hc - 0.04;
    let lift = 0, finishY = 0.28;
    if (st.style === 'lob') { lift = -0.12; finishY = 0.45; }
    if (st.style === 'slice') { lift = 0.2; finishY = -0.05; }
    if (st.kind === 'back') {
      const P0 = V(0.26, yc * 0.4 + lift, -0.3), P1 = V(0.32, yc, 0.38), P2 = V(-0.32, finishY + 0.05, 0.18);
      const H = t <= c ? bez(P0, V(0.42, yc + lift * 0.5, 0.0), P1, pre) : bez(P1, V(0.1, yc * 0.5 + 0.1, 0.6), P2, post);
      const D = t <= c ? mix(V(0.45, 0.5, -0.75), V(0.9, 0.12, 0.42), pre) : mix(V(0.9, 0.12, 0.42), V(-0.45, 0.8, 0.2), post);
      const F = t <= c ? mix(V(0.5, 0, 0.85), V(0, -lift * 0.6, 1), pre) : mix(V(0, -lift * 0.6, 1), V(-0.6, 0.2, 0.7), post);
      return { H, D, F, LH: mix(V(0.2, -0.04, -0.08), V(0.32, 0.0, -0.2), pre), twist: t <= c ? 0.95 - pre * 0.95 : -post * 0.5, hips: t <= c ? 0.35 - pre * 0.35 : -post * 0.25, lean: 0.18 };
    }
    // coup droit
    const P0 = V(-0.46, yc * 0.4 + lift, -0.32), P1 = V(-0.36, yc, 0.4), P2 = V(0.28, finishY, 0.22);
    const H = t <= c ? bez(P0, V(-0.55, yc + lift * 0.5, 0.0), P1, pre) : bez(P1, V(-0.05, yc * 0.5 + 0.12, 0.62), P2, post);
    const D = t <= c ? mix(V(-0.35, 0.45, -0.8), V(-0.9, 0.12, 0.42), pre) : mix(V(-0.9, 0.12, 0.42), V(0.35, 0.85, -0.25), post);
    const F = t <= c ? mix(V(-0.3, 0, 1), V(0, -lift * 0.6, 1), pre) : mix(V(0, -lift * 0.6, 1), V(0.7, 0.2, 0.6), post);
    return { H, D, F, LH: mix(V(0.18, 0.06, 0.42), V(0.3, 0.12, 0.05), post), twist: t <= c ? -0.9 + pre * 0.9 : post * 0.75, hips: t <= c ? -0.35 + pre * 0.35 : post * 0.35, lean: 0.2 };
  }
  if (st.mode === 'run') {
    const s = Math.sin(st.ph) * st.run;
    return { H: V(-0.3, -0.18, 0.12 + s * 0.12), D: V(-0.15, 0.35, 0.9), F: V(1, 0, 0), LH: V(0.26, -0.22 - Math.abs(s) * 0.04, -0.06 - s * 0.22), twist: s * 0.08, hips: -s * 0.06, lean: 0.12 };
  }
  // attente : raquette devant, main gauche au cœur de la raquette
  return { H: V(-0.17, -0.1, 0.34), D: V(0.12, 0.62, 0.78), F: V(1, 0, -0.15), LH: V(-0.02, -0.04, 0.4), twist: 0, hips: 0, lean: 0.12 };
}
