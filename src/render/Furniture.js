// ============================================================================
//  Mobilier où l'on peut vraiment s'asseoir : chaque meuble pose des repères
//  d'assise (seat) lus par la promenade (Game.updateRoam), pour le joueur
//  comme pour les personnages.
// ============================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

/** Repère d'assise : regard vers +z local ; h : hauteur de l'assise ; rest : repose-pied ; table : plateau devant soi. */
export function seat(parent, x, y, z, ry = 0, h = 0.45, { rest = 0, table = false, kind = 'banc' } = {}) {
  const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.y = ry; o.userData.seat = { h, rest, table, kind }; parent.add(o); return o;
}
const put = (g, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };

/** Canapé rembourré : coussins, accoudoirs, pieds bois. n places. */
export function sofa(parent, x, z, ry, { n = 2, color = 0x3f4c55, y = 0 } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const cloth = M(color, { roughness: 0.95 }), cu = M(new THREE.Color(color).multiplyScalar(1.22), { roughness: 0.95 }), leg = M(0x5a3d28, { roughness: 0.5 }), W = n * 0.68;
  put(g, new RoundedBoxGeometry(W + 0.36, 0.2, 0.86, 3, 0.05), cloth, 0, 0.21, 0);
  put(g, new RoundedBoxGeometry(W + 0.36, 0.62, 0.2, 4, 0.08), cloth, 0, 0.55, -0.36, -0.1);
  for (const sx of [-1, 1]) { put(g, new RoundedBoxGeometry(0.18, 0.44, 0.84, 4, 0.07), cloth, sx * (W / 2 + 0.09), 0.42, 0); for (const sz of [-0.34, 0.34]) put(g, new THREE.CylinderGeometry(0.022, 0.015, 0.12, 8), leg, sx * (W / 2 + 0.08), 0.06, sz); }
  for (let i = 0; i < n; i++) {
    const cx = (i - (n - 1) / 2) * 0.68;
    put(g, new RoundedBoxGeometry(0.66, 0.17, 0.62, 4, 0.06), cu, cx, 0.38, 0.09);
    put(g, new RoundedBoxGeometry(0.62, 0.4, 0.16, 4, 0.07), cu, cx, 0.66, -0.22, -0.2);
    seat(g, cx, 0, 0.12, 0, 0.44, { kind: 'canapé' });
  }
  return g;
}
export const armchair = (p, x, z, ry, o = {}) => sofa(p, x, z, ry, { n: 1, ...o });

/** Chaise de bistrot (métal et lattes). */
export function chair(parent, x, z, ry, { color = 0x2f6d5a, y = 0, table = false } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const metal = M(0x23272b, { metalness: 0.6, roughness: 0.4 }), slat = M(color, { roughness: 0.55 });
  for (let i = 0; i < 5; i++) put(g, new RoundedBoxGeometry(0.4, 0.018, 0.068, 2, 0.008), slat, 0, 0.455, -0.16 + i * 0.08);
  for (let i = 0; i < 3; i++) put(g, new RoundedBoxGeometry(0.4, 0.06, 0.016, 2, 0.007), slat, 0, 0.64 + i * 0.09, -0.235 - i * 0.014, -0.15);
  for (const sx of [-0.18, 0.18]) { put(g, new THREE.CylinderGeometry(0.01, 0.01, 0.9, 6), metal, sx, 0.45, -0.225, -0.06); put(g, new THREE.CylinderGeometry(0.01, 0.01, 0.46, 6), metal, sx, 0.225, 0.17, 0.08); put(g, new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6), metal, sx, 0.44, -0.02, Math.PI / 2); }
  seat(g, 0, 0, 0.0, 0, 0.462, { table, kind: 'chaise' });
  return g;
}
/** Table de bistrot ronde, avec chaises, verres, et parasol en option. */
export function bistro(parent, x, z, { n = 2, ry = 0, y = 0, color = 0x2f6d5a, parasol = null, drinks = true } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const metal = M(0x23272b, { metalness: 0.6, roughness: 0.4 });
  put(g, new THREE.CylinderGeometry(0.34, 0.34, 0.025, 28), M(0xe9e4da, { roughness: 0.25 }), 0, 0.735, 0); put(g, new THREE.TorusGeometry(0.34, 0.012, 6, 32), metal, 0, 0.735, 0, Math.PI / 2);
  put(g, new THREE.CylinderGeometry(0.022, 0.022, 0.7, 10), metal, 0, 0.37, 0); put(g, new THREE.CylinderGeometry(0.2, 0.23, 0.02, 20), metal, 0, 0.012, 0);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; chair(g, Math.sin(a) * 0.66, Math.cos(a) * 0.66, a + Math.PI, { color, table: true }); }
  if (drinks) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.5; put(g, new THREE.CylinderGeometry(0.03, 0.024, 0.12, 14), new THREE.MeshPhysicalMaterial({ color: [0xd99a1c, 0x4caf6a, 0xc23b3b][i % 3], roughness: 0.08, transparent: true, opacity: 0.78 }), Math.sin(a) * 0.2, 0.81, Math.cos(a) * 0.2); }
  if (parasol != null) { put(g, new THREE.CylinderGeometry(0.02, 0.02, 1.75, 8), M(0xdadada, { metalness: 0.5 }), 0, 1.6, 0); const p = put(g, new THREE.ConeGeometry(1.35, 0.42, 10, 1, true), M(parasol, { roughness: 0.9, side: THREE.DoubleSide }), 0, 2.45, 0); p.userData.noWalk = true; }
  return g;
}
/** Places d'un banc de longueur L (assis perpendiculairement). */
export function benchSeats(parent, x, z, ry, L, h, o = {}) { const n = Math.max(1, Math.floor(L / 0.62)), c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * (L / n); seat(parent, x + c * k, o.y || 0, z - s * k, ry, h, o); } }
/** Fusionne tout le mobilier d'un groupe par matière (peu d'appels de dessin) ; les repères d'assise restent. */
export function bake(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), by = new Map(), old = [];
  root.traverse((o) => { if (!o.isMesh || o.userData.keep) return; old.push(o); const m = o.material, k = `${m.type}|${m.color.getHex()}|${m.roughness}|${m.metalness}|${m.opacity}|${m.side}|${!!o.userData.noWalk}`; const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); if (!by.has(k)) by.set(k, { m, l: [], w: o.userData.noWalk }); by.get(k).l.push(g); });
  for (const o of old) o.removeFromParent();
  for (const { m, l, w } of by.values()) { const x = new THREE.Mesh(mergeGeometries(l), m); x.castShadow = x.receiveShadow = true; if (w) m.name = 'foliage'; root.add(x); }
  return root;
}
