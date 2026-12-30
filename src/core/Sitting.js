// ============================================================================
//  S'asseoir pendant la promenade : on marche jusqu'au siège, on se tourne, on
//  s'assoit (les pieds restent posés), la caméra tourne librement autour de soi.
//  Assis, on peut discuter avec ses voisins, souffler, regarder un match…
// ============================================================================
import * as THREE from 'three';

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

/** Tous les sièges du décor, en coordonnées du monde. */
export function collectSeats(scene) {
  const out = [], q = new THREE.Quaternion(), f = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { const s = o.userData.seat; if (!s) return; let v = o; while (v) { if (!v.visible) return; v = v.parent; } const p = o.getWorldPosition(new THREE.Vector3()); f.set(0, 0, 1).applyQuaternion(o.getWorldQuaternion(q)); out.push({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(f.x, f.z), ...s, by: s.taken ? 'crowd' : null }); });
  return out;
}

/** Siège libre le plus proche. */
export function nearestSeat(R, p, max = 0.95) {
  let best = null, bd = max;
  for (const s of R.seats) { if (s.by || Math.abs(s.y - (R.y || 0)) > 0.7) continue; const d = Math.hypot(p.x - s.x - Math.sin(s.yaw) * 0.3, p.z - s.z - Math.cos(s.yaw) * 0.3); if (d < bd) { bd = d; best = s; } }
  return best;
}

export function sitDown(R, s) { s.by = 'me'; R.sit = { s, st: 'go', t: 0, camYaw: null }; }

/** Déroule l'assise du joueur ; renvoie true tant qu'il est assis (la marche est suspendue). */
export function updateSit(g, dt, frozen = false) {
  const R = g.roam, S = R.sit, s = S.s, me = g.players[0], p = me.pos, inp = g.input, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
  S.t += dt;
  const front = { x: s.x + fx * 0.46, z: s.z + fz * 0.46 };
  let speed = 0, yaw = s.yaw, seat = null;
  if (S.st === 'go') {
    const dx = front.x - p.x, dz = front.z - p.z, d = Math.hypot(dx, dz);
    if (d > 0.05 && S.t < 3) { speed = Math.min(1.1, 0.35 + d * 2); const k = Math.min(1, speed * dt / d); p.x += dx * k; p.z += dz * k; yaw = d > 0.3 ? Math.atan2(dx, dz) : s.yaw; }
    else if (Math.abs(wrap(me.avatar.yaw - s.yaw)) < 0.25 || S.t > 4) { S.st = 'sit'; S.t = 0; }
    if (S.st === 'go' && S.t > 0.1) R.y += (s.y - R.y) * (1 - Math.exp(-dt * 8));
  }
  if (S.st === 'sit') {
    seat = s.h; const k = 1 - Math.exp(-dt * 4.4); p.x += (s.x - p.x) * k; p.z += (s.z - p.z) * k; R.y += (s.y - R.y) * k;
    if (!frozen && S.t > 0.9 && (Math.hypot(inp.move.x, inp.move.y) > 0.4 || inp.pressed.B || inp.menu.back)) { S.st = 'up'; S.t = 0; }
  }
  if (S.st === 'up') {
    const k = 1 - Math.exp(-dt * 4.4); p.x += (front.x - p.x) * k; p.z += (front.z - p.z) * k;
    if (S.t > 0.75) { s.by = null; R.sit = null; R.face = s.yaw; R.v = { x: 0, z: 0 }; }
  }
  // regard : vers le voisin le plus proche, sinon vers l'horizon
  let look = 0; const nb = (g.actors || []).filter((a) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 2.4).sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - Math.hypot(b.pos.x - p.x, b.pos.z - p.z))[0];
  if (nb) look = Math.max(-1, Math.min(1, wrap(Math.atan2(nb.pos.x - p.x, nb.pos.z - p.z) - s.yaw)));
  me.avatar.root.position.set(p.x, R.y, p.z);
  me.avatar.animate(dt, { speed, fwd: speed, side: 0, yaw, look, ready: false, armed: null, swing: null, casual: true, seat, rest: s.rest, pose: seat != null ? (S.drink ? 'drink' : g.cutscene ? 'chat' : s.table ? 'table' : S.elbows ? 'elbows' : null) : null });
  return nb;
}

/** Caméra assise : orbite libre, elle commence de trois quarts face. */
export function sitCamera(g, dt) {
  const R = g.roam, S = R.sit; if (!S) return;
  const p = g.players[0].pos, cam = g.cameraRig.camera, inp = g.input;
  S.camYaw ??= S.s.yaw + 0.75; S.camYaw -= (inp.aim.x || 0) * dt * 2.2; S.camH = Math.max(0.7, Math.min(2.6, (S.camH ?? 1.35) - (inp.aim.y || 0) * dt * 1.2));
  const head = new THREE.Vector3(p.x, R.y + S.s.h + 0.62, p.z), want = new THREE.Vector3(p.x + Math.sin(S.camYaw) * 2.3, R.y + S.camH, p.z + Math.cos(S.camYaw) * 2.3), dir = want.clone().sub(head), len = dir.length();
  R.rc.set(head, dir.normalize()); R.rc.far = len + 0.2; const hit = R.rc.intersectObjects(R.col, false)[0]; if (hit && hit.distance > 0.35) want.copy(head).addScaledVector(dir, Math.max(0.6, hit.distance - 0.2));
  R.cam = R.cam || want.clone(); R.cam.lerp(want, 1 - Math.exp(-dt * 4)); cam.position.copy(R.cam); cam.lookAt(head.x, head.y - 0.12, head.z);
  R.yaw = S.camYaw;
}

/** Installe un groupe autour de la table la plus proche du point donné (scènes à la buvette). Renvoie le centre de la table. */
export function seatAround(scene, people, cx, cz, max = 9) {
  const seats = collectSeats(scene).filter((s) => s.table && !s.by && Math.hypot(s.x - cx, s.z - cz) < max), tables = [];
  for (const s of seats) { const x = s.x + Math.sin(s.yaw) * 0.66, z = s.z + Math.cos(s.yaw) * 0.66; let t = tables.find((q) => Math.hypot(q.x - x, q.z - z) < 0.35 && Math.abs(q.y - s.y) < 0.3); if (!t) tables.push(t = { x, z, y: s.y, l: [] }); t.l.push(s); }
  const t = tables.filter((q) => q.l.length >= Math.min(3, people.length)).sort((a, b) => Math.min(b.l.length, people.length) - Math.min(a.l.length, people.length) || Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0];
  if (!t) return null;
  // en face l'un de l'autre d'abord
  const order = t.l.length === 4 ? [0, 2, 1, 3] : [...t.l.keys()];
  people.forEach((q, i) => {
    if (i < t.l.length) { const s = t.l[order[i]]; q.seat = s; q.pos.set(s.x, 0, s.z); q.avatar.root.position.set(s.x, s.y, s.z); q.avatar.racket.visible = false; if (q.avatar._gait) q.avatar._gait.sit = 1; else q.avatar._gait = null; }
    else { const a = (i - t.l.length) * 0.9 + 0.6; q.pos.set(t.x + Math.sin(a) * 1.45, 0, t.z + Math.cos(a) * 1.45); q.avatar.root.position.y = t.y; }
  });
  return t;
}
