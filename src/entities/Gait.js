// ============================================================================
//  Jambes : le pied est posé au sol et y reste (il recule exactement à la vitesse
//  du corps), puis passe devant en déroulant talon -> pointe. La hanche et le
//  genou s'en déduisent (cinématique inverse), y compris assis, accroupi, en
//  fente, en glissade ou en l'air.
// ============================================================================
import * as THREE from 'three';

const T = 0.44, S = 0.43, SOLE = 0.085, TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const p = V(), hv = V(), F = V(), X = V(), Y = V(), Z = V(), m = new THREE.Matrix4(), qp = Q(), qi = Q(), qf = Q(), qk = Q(), e = new THREE.Euler();

/** Cadence (rad/s) : promenade naturelle ou petits pas de terrain. */
export const cadence = (v, casual, tempo = 1) => (casual ? (v > 0.1 ? 2.2 + 2.6 * Math.min(v, 2) + Math.max(0, v - 2) * 1.35 : 0) : (6 + v * 2.05) * tempo);

/** Résout une jambe : cheville en (p) dans le repère du corps, pied incliné de `pitch`, ouvert de `toe`. */
function solveLeg(L, pelvis, toe, pitch) {
  qi.copy(pelvis.quaternion).invert();
  hv.copy(p).sub(pelvis.position).applyQuaternion(qi).sub(L.hip.position);
  let l = hv.length(); const max = T + S - 0.004; if (l > max) { hv.multiplyScalar(max / l); l = max; } if (l < 0.2) { hv.set(0, -0.2, 0); l = 0.2; }
  F.set(Math.sin(toe * 0.8), 0, Math.cos(toe * 0.8)).applyQuaternion(qi);
  Y.copy(hv).divideScalar(-l); X.crossVectors(Y, F); if (X.lengthSq() < 1e-5) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y);
  const a = Math.acos(clamp((T * T + l * l - S * S) / (2 * T * l), -1, 1)), k = Math.PI - Math.acos(clamp((T * T + S * S - l * l) / (2 * T * S), -1, 1));
  L.hip.quaternion.setFromRotationMatrix(m.makeBasis(X, Y, Z)).multiply(qk.setFromAxisAngle(X.set(1, 0, 0), -a));
  L.knee.quaternion.setFromAxisAngle(X, k);
  qf.setFromEuler(e.set(pitch, toe, 0, 'YXZ'));
  L.ankle.quaternion.copy(qp.copy(pelvis.quaternion).multiply(L.hip.quaternion).multiply(L.knee.quaternion).invert()).multiply(qf);
}

/**
 * av : avatar ; o : { ph, speed, fwd, side (direction unitaire), run, crouch, casual, ready, stag (pied avant), slide, tuck, jump, squat, seat, rest, lunge:{x,z}, turn, dt }
 * Pose le bassin puis les deux jambes ; renvoie l'intensité de marche.
 */
export function walk(av, o) {
  const { dt, casual } = o, st = av._gait || (av._gait = { v: 0, sit: o.seat != null ? 1 : 0, stag: 0, t: Math.random() * 20, turn: 0 }), mir = av.app.hand < 0 ? -1 : 1;
  st.v += (o.speed - st.v) * (1 - Math.exp(-dt * 14)); st.t += dt; st.turn += (clamp(Math.abs(o.turn) / 2.5, 0, 1) - st.turn) * (1 - Math.exp(-dt * 8));
  st.sit += ((o.seat != null ? 1 : 0) - st.sit) * (1 - Math.exp(-dt * 4.2)); if (o.seat != null) st.seat = o.seat; if (st.sit < 0.004) st.sit = 0;
  st.stag += (o.stag - st.stag) * (1 - Math.exp(-dt * 9));
  const sit = ss(0, 1, st.sit), v = st.v, g = clamp((v - 0.05) / 1.1, 0, 1), run = o.run, still = 1 - g;
  const w = Math.max(0.5, cadence(Math.max(v, 0.12), casual, av.sty.tempo)), swF = casual ? 0.4 + 0.25 * ss(2, 3.6, v) : 0.44 + 0.2 * run, stF = 1 - swF;
  const step = Math.min(0.95, v * (TAU / w) * stF), dx = o.side * mir, dz = o.fwd, turn = st.turn * still;
  // bassin : descend avec la flexion, monte et descend deux fois par foulée, passe au-dessus du pied d'appui
  const cr = Math.max(0, o.crouch) * (casual ? 0.02 : 0.062) + 0.012, c2 = Math.cos(o.ph), bob = casual ? 0.017 * g + 0.03 * run : (0.012 * g + 0.026 * run) * av.sty.bounce;
  const stand = T + S + SOLE - cr - o.squat * 0.42 - (o.slide ? 0.07 : 0) + bob * (c2 * c2 * (run > 0.6 ? 1.4 : 1) - 0.8) - 0.1 * Math.abs(st.stag) - (o.lunge ? Math.hypot(o.lunge.x, o.lunge.z) * 0.13 : 0);
  const seatY = (st.seat ?? 0.45) / av.root.scale.y + 0.088;
  const P = av.pelvis; P.position.y = stand + (seatY - stand) * sit;
  const sway = still * (1 - sit) * (casual ? 0.02 : 0.008) * Math.sin(st.t * 0.55 + av.sty.crouch * 9);
  P.position.x = sway - Math.sin(o.ph + Math.PI / 2) * 0.0 + (casual ? -1 : -0.6) * 0.016 * g * Math.cos(o.ph); P.position.z = -0.3 * o.squat * 0.42 - (o.seat != null || sit > 0 ? 0.12 * Math.sin(Math.PI * Math.min(1, sit)) : 0);
  P.rotation.z = Math.cos(o.ph) * -(casual ? 0.045 : 0.03 + av.sty.sway) * g - sway * 1.2; P.rotation.x = -0.1 * sit + 0.12 * o.squat;
  const wide = 0.088 + av.sty.wide * 0.6 + (casual ? 0 : 0.03 + 0.075 * (o.ready ? 1 : 0.4) * (1 - 0.5 * run)) + (o.slide ? 0.17 : 0), lift0 = casual ? 0.045 * g + 0.13 * ss(2, 3.8, v) : 0.05 * g + 0.13 * run;
  for (const L of av.legs) {
    const u = (((o.ph + (L.sx > 0 ? 0 : Math.PI)) / TAU + 0.25) % 1 + 1) % 1, fw = Math.max(0, dz), narrow = 1 - 0.55 * g * Math.abs(dz);
    let x = L.sx * wide * narrow, z = L.sx * st.stag * (1 - g), y = 0, pitch = 0, along, toe = L.sx * (0.17 + (o.ready ? 0.12 : 0) * (1 - g)) * (1 - 0.5 * g);
    const strike = 0.32 * g * fw * (1 - 0.6 * run), off = (0.5 * g + 0.35 * run) * (fw + 0.25 * Math.abs(dx) + 0.3 * Math.max(0, -dz));
    if (u < swF) {
      const q = u / swF, en = q * q * (3 - 2 * q); along = -0.5 + en;
      y = Math.sin(Math.PI * Math.pow(q, 0.8)) * lift0 + Math.sin(Math.PI * q) * 0.035 * turn;
      // le talon remonte derrière en courant
      const kick = run * fw * Math.sin(Math.PI * Math.pow(q, 0.62)); y += kick * 0.16; pitch = off * (1 - ss(0.25, 0.75, q)) - strike * ss(0.6, 1, q) + kick * 0.55;
    } else { const q = (u - swF) / stF; along = 0.5 - q; pitch = -strike * (1 - ss(0, 0.16, q)) + off * ss(0.58, 1, q); }
    x += dx * step * along; z += dz * step * along + (casual ? -0.02 : 0.02) * g * run;
    if (o.lunge) { // le pied opposé à la balle reste en arrière : vraie fente
      const lead = L.sx * o.lunge.x > 0 || (Math.abs(o.lunge.x) < 0.1 && L.sx > 0); if (!lead) { x -= o.lunge.x * 0.75; z -= o.lunge.z * 0.75; pitch += 0.45 * Math.min(1, Math.hypot(o.lunge.x, o.lunge.z) * 2); } else { x += o.lunge.x * 0.25; z += o.lunge.z * 0.25; } }
    if (o.tuck > 0) { y += o.tuck * 0.05; pitch += o.tuck * 0.35; x += L.sx * o.tuck * 0.04; }
    if (o.jump > 0.02) { const k = Math.min(1, o.jump * 3); y += (L.sx > 0 ? 0.05 : 0.2) * k; z += (L.sx > 0 ? 0.05 : -0.2) * k; pitch += (L.sx > 0 ? 0.35 : 0.8) * k; }
    if (o.squat) { x += L.sx * 0.05 * o.squat; pitch += 0.35 * Math.max(0, o.squat - 0.6); }
    if (sit > 0) {
      // assis : pieds à plat devant le siège (ou sur le repose-pied d'un tabouret), chacun à sa façon
      const sv = av._sitV ??= Math.floor(av.sty.finish * 100) % 3, hi = (o.rest || 0) / av.root.scale.y, zz = clamp(0.46 - Math.max(0, seatY - 0.55) * 0.5, 0.24, 0.46);
      const tx = sv === 1 ? L.sx * 0.03 * -1 : L.sx * (av.app.female ? 0.09 : 0.14 + sv * 0.02), tz = zz + (sv === 1 ? L.sx * 0.05 + 0.08 : sv === 2 ? L.sx * 0.07 : 0) + Math.sin(st.t * 0.4 + L.sx) * 0.004;
      x += (tx - x) * sit; z += (tz - z) * sit; y += (hi - y) * sit; pitch += ((hi ? 0.12 : 0) - pitch) * sit; toe += (L.sx * 0.2 - toe) * sit; if (sv === 1 && !hi) y += (L.sx > 0 ? 0.045 : 0) * sit;
    }
    // déroulé du pied : pivote sur la pointe ou sur le talon
    const a = Math.abs(pitch), pv = pitch > 0 ? 0.11 : -0.05, cs = Math.cos(pitch), sn = Math.sin(pitch);
    const ay = SOLE * cs + (pitch > 0 ? 0.11 : 0.05) * Math.sin(a), az = pv - pv * cs + SOLE * sn;
    p.set(x + Math.sin(toe) * az, y + ay, z + Math.cos(toe) * az);
    solveLeg(L, P, toe, pitch);
  }
  return g;
}
