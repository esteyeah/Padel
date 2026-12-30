// ============================================================================
//  Environnement du club autour du court central :
//   - sol pavé + pelouse, haies ;
//   - deux courts voisins (géométrie simplifiée et fusionnée) ;
//   - tribune derrière le fond + gradins latéraux, public instancié et animé ;
//   - club-house éclairé, palmiers procéduraux, silhouette de ville au loin.
//  Tout est procédural ; la plupart des éléments sont fusionnés ou instanciés
//  pour garder un nombre d'appels de dessin raisonnable.
// ============================================================================
import { benchSeats } from './Furniture.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURT, netHeightAt } from '../config.js';
import * as TX from './Textures.js';
import { hedge } from './Foliage.js';

const HW = COURT.halfW, HL = COURT.halfL;

// ------------------------------------------------------------------ textures
export function canvasTex(w, h, draw, { srgb = true, repeat = true, renderer } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (renderer) t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

export const pavingTex = (r) => canvasTex(256, 256, (g, S) => {
  g.fillStyle = '#b9a58c'; g.fillRect(0, 0, S, S);
  const n = 4, s = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 175 + Math.random() * 30;
    g.fillStyle = `rgb(${v + 12},${v - 4},${v - 28})`;
    g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
  }
  for (let k = 0; k < 3000; k++) {
    g.fillStyle = `rgba(60,40,20,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * S, Math.random() * S, 2, 2);
  }
}, { renderer: r });

export const grassTex = (r) => canvasTex(256, 256, (g, S) => {
  g.fillStyle = '#3d6b2c'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 9000; k++) {
    const l = 22 + Math.random() * 22;
    g.fillStyle = `hsla(${95 + Math.random() * 25},45%,${l}%,0.5)`;
    g.fillRect(Math.random() * S, Math.random() * S, 1.5, 3);
  }
}, { renderer: r });

export const hedgeTex = () => canvasTex(128, 128, (g, S) => {
  g.fillStyle = '#1f4a1e'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 1400; k++) {
    g.fillStyle = `hsla(${100 + Math.random() * 30},50%,${16 + Math.random() * 22}%,0.9)`;
    g.beginPath(); g.ellipse(Math.random() * S, Math.random() * S, 3 + Math.random() * 3, 2, Math.random() * 3, 0, 7); g.fill();
  }
});

export const frondTex = () => canvasTex(64, 256, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#3b6a22'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 0); g.stroke();
  for (let y = 6; y < H; y += 5) {
    const len = (W / 2 - 2) * Math.sin((y / H) * Math.PI) ** 0.6;
    g.strokeStyle = `hsl(${95 + Math.random() * 20},${45 + Math.random() * 15}%,${22 + Math.random() * 14}%)`;
    g.lineWidth = 2.5;
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(W / 2, y); g.lineTo(W / 2 + sx * len, y + 9); g.stroke(); }
  }
}, { repeat: false });

export const trunkTex = () => canvasTex(64, 128, (g, W, H) => {
  g.fillStyle = '#6b543b'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 8) {
    g.fillStyle = 'rgba(40,28,16,0.6)'; g.fillRect(0, y, W, 2);
    g.fillStyle = 'rgba(150,120,85,0.25)'; g.fillRect(0, y + 3, W, 2);
  }
});

/** Façade : fenêtres (map) + fenêtres allumées (emissiveMap). */
export function facadeTextures() {
  const lit = [];
  const map = canvasTex(512, 256, (g, W, H) => {
    g.fillStyle = '#d9d4cb'; g.fillRect(0, 0, W, H);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        const x = 16 + col * 62, y = 30 + row * 110;
        g.fillStyle = '#28323d'; g.fillRect(x, y, 50, 80);
        g.fillStyle = '#4a5866'; g.fillRect(x + 4, y + 4, 42, 34);
        if (Math.random() < 0.7) lit.push([x, y]);
      }
    }
    g.fillStyle = '#a99f92'; g.fillRect(0, 120, W, 8);
  });
  const emissive = canvasTex(512, 256, (g, W, H) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    for (const [x, y] of lit) { g.fillStyle = `rgb(255,${200 + Math.random() * 40},${130 + Math.random() * 50})`; g.fillRect(x + 3, y + 3, 44, 74); }
  });
  return { map, emissive };
}

export const skylineTex = () => canvasTex(64, 128, (g, W, H) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  for (let y = 4; y < H; y += 8) for (let x = 3; x < W; x += 8) {
    if (Math.random() < 0.45) { g.fillStyle = `rgba(255,${190 + Math.random() * 50},120,${0.5 + Math.random() * 0.5})`; g.fillRect(x, y, 4, 4); }
  }
});

// ------------------------------------------------------------------ helpers
export const at = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
  geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz);
  return geo.translate(x, y, z);
};
export const mesh = (geos, mat, { shadow = false, receive = true } = {}) => {
  const any = geos.some((g) => g.index), all = geos.every((g) => g.index);
  if (any && !all) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  m.castShadow = shadow; m.receiveShadow = receive;
  return m;
};
export function scaleUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}

// ------------------------------------------------------------------ court voisin
export function neighborCourt(x0, mats) {
  const g = new THREE.Group();
  g.position.x = x0;
  const turf = new THREE.Mesh(at(new THREE.PlaneGeometry(2 * HW, 2 * HL), 0, 0.006, 0, -Math.PI / 2), mats.turf);
  turf.receiveShadow = true;
  g.add(turf);
  g.add(mesh([
    at(new THREE.PlaneGeometry(2 * HW, 0.05), 0, 0.01, COURT.serviceLine, -Math.PI / 2),
    at(new THREE.PlaneGeometry(2 * HW, 0.05), 0, 0.01, -COURT.serviceLine, -Math.PI / 2),
    at(new THREE.PlaneGeometry(0.05, 14.3), 0, 0.01, 0, -Math.PI / 2),
  ], mats.line));
  // filet
  const net = new THREE.PlaneGeometry(2 * HW, 0.86);
  scaleUV(net, 2 * HW / 0.045, 0.86 / 0.045);
  g.add(new THREE.Mesh(at(net, 0, 0.44, 0), mats.net));
  g.add(new THREE.Mesh(at(new THREE.BoxGeometry(2 * HW, 0.05, 0.01), 0, netHeightAt(0), 0), mats.line));
  // vitres
  const glass = [];
  for (const sz of [-1, 1]) {
    glass.push(at(new THREE.PlaneGeometry(2 * HW, 3), 0, 1.5, sz * HL));
    for (const sx of [-1, 1]) {
      glass.push(at(new THREE.PlaneGeometry(2, 3), sx * HW, 1.5, sz * 9, 0, Math.PI / 2));
      glass.push(at(new THREE.PlaneGeometry(2, 2), sx * HW, 1, sz * 7, 0, Math.PI / 2));
    }
  }
  g.add(mesh(glass, mats.glass));
  // grillage
  const wire = [];
  const wp = (w, h, x, y, z, ry) => wire.push(at(scaleUV(new THREE.PlaneGeometry(w, h), w / 0.05, h / 0.05), x, y, z, 0, ry));
  for (const sz of [-1, 1]) wp(2 * HW, 1, 0, 3.5, sz * HL, 0);
  for (const sx of [-1, 1]) {
    wp(12, 3, sx * HW, 1.5, 0, Math.PI / 2);
    for (const sz of [-1, 1]) { wp(2, 1, sx * HW, 3.5, sz * 9, Math.PI / 2); wp(2, 1, sx * HW, 2.5, sz * 7, Math.PI / 2); }
  }
  g.add(mesh(wire, mats.wire));
  // structure + projecteurs
  const frame = [], lens = [];
  for (const sx of [-1, 1]) {
    for (let z = -HL; z <= HL; z += 2) { const h = Math.abs(z) >= 8 ? 4 : 3; frame.push(at(new THREE.BoxGeometry(0.07, h, 0.07), sx * (HW + 0.05), h / 2, z)); }
    frame.push(at(new THREE.BoxGeometry(0.05, 0.05, 2 * HL), sx * (HW + 0.05), 3, 0));
    for (const sz of [-1, 1]) {
      frame.push(at(new THREE.CylinderGeometry(0.07, 0.09, 6.4, 8), sx * (HW + 0.6), 3.2, sz * 4.2));
      frame.push(at(new THREE.BoxGeometry(0.7, 0.12, 0.5), sx * (HW + 0.35), 6.25, sz * 4.2, 0, 0, sx * 0.35));
      lens.push(at(new THREE.PlaneGeometry(0.62, 0.42), sx * (HW + 0.33), 6.17, sz * 4.2, Math.PI / 2, 0, sx * 0.35));
    }
  }
  for (const sz of [-1, 1]) frame.push(at(new THREE.BoxGeometry(2 * HW, 0.05, 0.05), 0, 4, sz * (HL + 0.05)));
  g.add(mesh(frame, mats.frame, { shadow: true }));
  g.add(mesh(lens, mats.lamp, { receive: false }));
  return g;
}

// ------------------------------------------------------------------ palmier (gabarit fusionné)
export function palmTemplate() {
  const trunk = [];
  let x = 0, y = 0, lean = 0;
  const H = 6, N = 7;
  for (let i = 0; i < N; i++) {
    const h = H / N;
    const r0 = 0.2 - i * 0.012, r1 = 0.2 - (i + 1) * 0.012;
    const seg = new THREE.CylinderGeometry(r1, r0, h * 1.02, 9);
    seg.rotateZ(-lean);
    seg.translate(x + Math.sin(lean) * h / 2, y + Math.cos(lean) * h / 2, 0);
    scaleUV(seg, 1, 2);
    trunk.push(seg);
    x += Math.sin(lean) * h; y += Math.cos(lean) * h;
    lean += 0.035;
  }
  const crown = [];
  for (let k = 0; k < 9; k++) {
    const len = 2.4 + (k % 3) * 0.3;
    const f = new THREE.PlaneGeometry(0.62, len, 1, 8);
    const p = f.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = (p.getY(i) + len / 2) / len;              // 0 base -> 1 pointe
      p.setXYZ(i, p.getX(i), v * len, -(v * v) * 1.4 + v * 0.5);
    }
    f.rotateX(-Math.PI / 2 + 0.25 + (k % 2) * 0.25);
    f.rotateY((k / 9) * Math.PI * 2);
    f.translate(x, y, 0);
    f.computeVertexNormals();
    crown.push(f);
  }
  crown.push(new THREE.SphereGeometry(0.28, 8, 6).translate(x, y - 0.05, 0));
  return { trunk: mergeGeometries(trunk), crown: mergeGeometries(crown.map((g) => g.toNonIndexed())), top: new THREE.Vector3(x, y, 0) };
}

// ------------------------------------------------------------------ public
const SHIRTS = [0xe53935, 0x1e88e5, 0xfdd835, 0xffffff, 0x43a047, 0x212121, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xf06292, 0x1a237e, 0x795548, 0x9e9e9e, 0xf5f0e1, 0x00695c, 0xb71c1c];
const SKINS = [0xf8d9bd, 0xf6d3b3, 0xeac09a, 0xe0b088, 0xd9a47c, 0xc0875e, 0xa8714a, 0x9a6440, 0x7d5034, 0x6e4529, 0x5a3820];
const PANTS = [0x2f4a6d, 0x3b5a85, 0x1f2a3a, 0x222222, 0xc8b48c, 0x8a7a5c, 0x5d6b4e, 0x4a4a4a, 0xe9e4d8, 0x6d4c41];   // jeans, chinos, noir, kaki…
const SHOES = [0xf5f5f5, 0xffffff, 0x222222, 0x8d6e63, 0x1e88e5, 0xe53935, 0x9e9e9e];
const HAIRS = [0x17100b, 0x2e1c10, 0x4a2e19, 0x7a5232, 0xb08a4f, 0x8f8f8f, 0xc9a35a, 0x5a2a12, 0xd8d0c0, 0x3a2414];

/**
 * Planche de motifs de vêtements (4 × 4) : uni (teinté), chiné, marinière, rayures, carreaux,
 * fleurs hawaïennes, maillot à bande, polo, sweat à capuche, jean, bicolore, camouflage, tie-dye, numéro…
 */
let _atlas = null;
function clothAtlas() {
  if (_atlas) return _atlas;
  const T = 256, c = document.createElement('canvas'); c.width = c.height = T * 4;
  const g = c.getContext('2d');
  let seed = 5; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tile = (k, fn) => { const x = (k % 4) * T, y = Math.floor(k / 4) * T; g.save(); g.beginPath(); g.rect(x, y, T, T); g.clip(); g.translate(x, y); fn(); g.restore(); };
  const knit = (a = 0.06) => { for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${a * R()})`; g.fillRect(R() * T, R() * T, 2, 1); } };
  // lignes = haut du maillot vers le bas (v du tour vers le cou en haut de la tuile)
  tile(0, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T); knit(0.05); });                                       // uni (teinté)
  tile(1, () => { g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, T, T); for (let i = 0; i < 5000; i++) { const v = 170 + R() * 85 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(R() * T, R() * T, 2, 1); } });   // chiné (teinté)
  tile(2, () => { g.fillStyle = '#f7f7f2'; g.fillRect(0, 0, T, T); g.fillStyle = '#16306a'; for (let y = 8; y < T; y += 26) g.fillRect(0, y, T, 11); knit(); });        // marinière
  tile(3, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T); g.fillStyle = '#1a5fb4'; for (let x = 0; x < T; x += 32) g.fillRect(x, 0, 14, T); knit(); });         // rayures verticales
  tile(4, () => { g.fillStyle = '#b71c1c'; g.fillRect(0, 0, T, T); g.fillStyle = 'rgba(20,20,20,0.45)'; for (let x = 0; x < T; x += 40) g.fillRect(x, 0, 18, T); for (let y = 0; y < T; y += 40) g.fillRect(0, y, T, 18); g.fillStyle = 'rgba(255,255,255,0.15)'; for (let x = 9; x < T; x += 40) g.fillRect(x, 0, 2, T); });   // chemise à carreaux
  tile(5, () => { g.fillStyle = '#0d7f8c'; g.fillRect(0, 0, T, T); for (let i = 0; i < 26; i++) { const x = R() * T, y = R() * T, col = ['#ffb300', '#ff7043', '#ffffff', '#c6ff00'][i % 4]; g.fillStyle = col; for (let p = 0; p < 5; p++) { g.beginPath(); g.ellipse(x + Math.cos(p * 1.26) * 9, y + Math.sin(p * 1.26) * 9, 8, 4, p * 1.26, 0, 7); g.fill(); } g.fillStyle = '#5d4037'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } for (let i = 0; i < 12; i++) { g.fillStyle = '#1b5e20'; g.beginPath(); g.ellipse(R() * T, R() * T, 18, 6, R() * 3, 0, 7); g.fill(); } });  // hawaïenne
  tile(6, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T); g.fillStyle = '#29a8e0'; g.fillRect(0, 96, T, 40); g.fillStyle = '#0b2a5b'; g.fillRect(0, 0, T, 12); knit(); });   // maillot de foot à bande
  tile(7, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T); knit(0.04); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, T, 22); g.fillStyle = 'rgba(0,0,0,0.35)'; for (const x of [T * 0.25, T * 0.75]) { g.fillRect(x - 2, 22, 4, 40); g.beginPath(); g.arc(x, 34, 3, 0, 7); g.arc(x, 50, 3, 0, 7); g.fill(); } });   // polo (col + boutons, teinté)
  tile(8, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T); knit(0.04); g.fillStyle = 'rgba(0,0,0,0.18)'; for (const x of [T * 0.25, T * 0.75]) { g.fillRect(x - 40, 150, 80, 60); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x - 12, 0, 2, 70); g.fillRect(x + 10, 0, 2, 70); g.fillStyle = 'rgba(0,0,0,0.18)'; } g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, T - 18, T, 18); });   // sweat à capuche (poche, cordons, bord-côte, teinté)
  tile(9, () => { g.fillStyle = '#4a6d96'; g.fillRect(0, 0, T, T); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,40,80' : '200,215,235'},${0.25 * R()})`; g.fillRect(R() * T, R() * T, 3, 1); } g.strokeStyle = '#c59a3a'; g.setLineDash([4, 3]); g.lineWidth = 2; for (const x of [T * 0.25, T * 0.75]) { g.strokeRect(x - 34, 60, 30, 34); g.strokeRect(x + 4, 60, 30, 34); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, T); g.stroke(); } });   // chemise en jean
  tile(10, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T * 0.45); g.fillStyle = '#d32f2f'; g.fillRect(0, T * 0.45, T, T * 0.55); knit(); });   // bicolore
  tile(11, () => { g.fillStyle = '#6b7046'; g.fillRect(0, 0, T, T); for (let i = 0; i < 70; i++) { g.fillStyle = ['#3e4a2a', '#8f8a5c', '#2b2b1e', '#a3956a'][i % 4]; g.beginPath(); g.ellipse(R() * T, R() * T, 10 + R() * 22, 6 + R() * 12, R() * 3, 0, 7); g.fill(); } });   // camouflage
  tile(12, () => { for (let r = 180; r > 0; r -= 12) { g.fillStyle = `hsl(${(r * 2.3) % 360},80%,62%)`; g.beginPath(); g.arc(T / 2, T / 2, r, 0, 7); g.fill(); } knit(0.08); });   // tie-dye
  tile(13, () => { g.fillStyle = '#f9a825'; g.fillRect(0, 0, T, T); knit(); g.fillStyle = '#0b2a5b'; g.font = 'bold 70px sans-serif'; g.textAlign = 'center'; for (const x of [T * 0.25, T * 0.75]) g.fillText(String(7 + Math.floor(R() * 20)), x, 150); });   // maillot avec numéro
  tile(14, () => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, T, T); knit(0.04); g.fillStyle = '#123f86'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; for (const x of [T * 0.25, T * 0.75]) { g.fillText('PADEL', x, 110); g.fillText('ARENA', x, 145); } });   // tee-shirt du club
  tile(15, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T); g.fillStyle = '#e91e63'; for (let y = 0; y < T; y += 20) for (let x = (y / 20) % 2 ? 10 : 0; x < T; x += 20) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } });   // pois
  _atlas = new THREE.CanvasTexture(c); _atlas.colorSpace = THREE.SRGBColorSpace; _atlas.anisotropy = 8;
  return _atlas;
}
// motifs teintés par la couleur du spectateur (les autres ont leurs propres couleurs)
const TINTED = new Set([0, 1, 7, 8]);
const LONG_SLEEVES = new Set([4, 8, 9, 11]);

/** Matériau à planche de motifs : chaque instance choisit sa tuile (attribut aTile). */
function atlasMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: clothAtlas(), roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aTile;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_MAP
        vMapUv = (vec2(fract(vMapUv.x), clamp(vMapUv.y, 0.0, 1.0)) * 0.98 + 0.01 + vec2(mod(aTile, 4.0), 3.0 - floor(aTile / 4.0))) / 4.0;
      #endif`);
  };
  m.customProgramCacheKey = () => 'crowd-atlas';
  return m;
}

/** Spectateur assis : torse (vêtement à motif), cuisses, tibias, chaussures (maillages séparés pour les couleurs). */
function seatedParts() {
  const torso = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.1), new THREE.Vector2(0.13, 0.11), new THREE.Vector2(0.16, 0.2), new THREE.Vector2(0.15, 0.34),
    new THREE.Vector2(0.17, 0.48), new THREE.Vector2(0.19, 0.6), new THREE.Vector2(0.16, 0.66), new THREE.Vector2(0.07, 0.7), new THREE.Vector2(0.05, 0.76), new THREE.Vector2(0.0, 0.77),
  ], 14).scale(1, 1, 0.68);
  // v : 0 en bas, 1 au cou ; la planche est dessinée le cou en haut
  const uv = torso.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const merge = (list) => { const m = mergeGeometries(list.map((g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; })); m.computeVertexNormals(); return m; };
  const thighs = [], shins = [], feet = [];
  for (const sx of [-1, 1]) {
    thighs.push(new THREE.CapsuleGeometry(0.075, 0.3, 1, 8).rotateX(Math.PI / 2).translate(sx * 0.085, 0.13, 0.2));
    shins.push(new THREE.CapsuleGeometry(0.058, 0.32, 1, 8).translate(sx * 0.09, -0.12, 0.38));
    feet.push(new THREE.SphereGeometry(0.06, 8, 5).scale(1, 0.6, 1.8).translate(sx * 0.09, -0.32, 0.43));
  }
  return { torso, thighs: merge(thighs), shins: merge(shins), feet: merge(feet) };
}

export class Crowd {
  constructor(root, seats) {
    const n = seats.length, P = seatedParts();
    const mat = (r = 0.8) => new THREE.MeshStandardMaterial({ roughness: r });
    this.bodies = new THREE.InstancedMesh(P.torso, atlasMaterial(), n);
    this.thighs = new THREE.InstancedMesh(P.thighs, mat(0.95), n);
    this.shins = new THREE.InstancedMesh(P.shins, mat(0.9), n);
    this.feet = new THREE.InstancedMesh(P.feet, mat(0.6), n);
    this.heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 12, 10).scale(0.88, 1.08, 0.95), new THREE.MeshStandardMaterial({ roughness: 0.6 }), n);
    this.hair = new THREE.InstancedMesh(new THREE.SphereGeometry(0.104, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.9, 1.1, 0.98).rotateX(-0.25), new THREE.MeshStandardMaterial({ roughness: 0.7 }), n);
    // cheveux longs / queue de cheval, casquette (visière), bob / chapeau de paille, lunettes de soleil
    this.longHair = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.085, 0.16, 2, 8).scale(1.1, 1, 0.6).translate(0, -0.08, -0.06), new THREE.MeshStandardMaterial({ roughness: 0.75 }), n);
    const capGeo = mergeGeometries([new THREE.SphereGeometry(0.108, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.92, 0.85, 1.0).translate(0, 0.02, 0), new THREE.CylinderGeometry(0.08, 0.08, 0.012, 14, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.25).translate(0, 0.03, 0.09)].map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
    this.caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    const hatGeo = mergeGeometries([new THREE.CylinderGeometry(0.085, 0.1, 0.09, 14).translate(0, 0.08, 0), new THREE.CylinderGeometry(0.19, 0.19, 0.012, 18).translate(0, 0.035, 0)].map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
    this.hats = new THREE.InstancedMesh(hatGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
    this.glasses = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.035, 0.03).translate(0, 0.015, 0.085), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.15, metalness: 0.4 }), n);
    this.arms = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.042, 0.36, 1, 6).translate(0, 0.2, 0), new THREE.MeshStandardMaterial({ roughness: 0.75 }), n * 2);
    const tiles = new Float32Array(n);
    const c = new THREE.Color(), R = Math.random, pick = (a) => a[(R() * a.length) | 0];
    this.seats = seats.map((s, i) => {
      // tenue : motif (ou uni teinté), manches, bas, chaussures, couvre-chef, lunettes
      const tile = R() < 0.42 ? (R() < 0.6 ? 0 : pick([1, 7, 8])) : pick([2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15]);
      tiles[i] = tile;
      const shirt = TINTED.has(tile) ? pick(SHIRTS) : 0xffffff;
      this.bodies.setColorAt(i, c.setHex(shirt));
      const skin = pick(SKINS);
      const female = R() < 0.45;
      const lower = female && R() < 0.25 ? 'skirt' : R() < 0.35 ? 'shorts' : 'long';
      const pants = lower === 'skirt' ? pick([0x212121, 0x1a237e, 0xb71c1c, 0xf5f0e1, 0x4a6d96]) : pick(PANTS);
      this.thighs.setColorAt(i, c.setHex(pants));
      this.shins.setColorAt(i, c.setHex(lower === 'long' ? pants : skin));
      this.feet.setColorAt(i, c.setHex(lower === 'skirt' && R() < 0.5 ? pick([0x6d4c41, 0x212121, 0xd7b899]) : pick(SHOES)));
      this.heads.setColorAt(i, c.setHex(skin));
      const hair = pick(HAIRS);
      this.hair.setColorAt(i, c.setHex(hair));
      this.longHair.setColorAt(i, c.setHex(hair));
      const sleeve = LONG_SLEEVES.has(tile) || R() < 0.08;
      const armCol = sleeve ? (TINTED.has(tile) ? shirt : { 4: 0x8f1616, 8: shirt, 9: 0x4a6d96, 11: 0x5a6040 }[tile] ?? 0x888888) : skin;
      this.arms.setColorAt(i * 2, c.setHex(armCol));
      this.arms.setColorAt(i * 2 + 1, c.setHex(armCol));
      const head = R();
      const wear = head < 0.2 ? 'cap' : head < 0.27 ? 'capback' : head < 0.36 ? 'hat' : 'none';
      this.caps.setColorAt(i, c.setHex(pick([0x0b2a5b, 0xffffff, 0x212121, 0xe53935, 0x29a8e0, 0xf9a825, 0x2e7d32])));
      this.hats.setColorAt(i, c.setHex(R() < 0.6 ? 0xe8d39a : pick([0xf5f0e1, 0x9e9e9e, 0x1a237e])));
      return { ...s, scale: (female ? 0.86 : 0.92) + R() * 0.18, phase: R() * 10, fan: R(), bald: !female && R() < 0.14, long: female && R() < 0.75, wear, shades: R() < 0.22 };
    });
    this.bodies.geometry.setAttribute('aTile', new THREE.InstancedBufferAttribute(tiles, 1));
    this.parts = [this.bodies, this.thighs, this.shins, this.feet, this.heads, this.hair, this.longHair, this.caps, this.hats, this.glasses, this.arms];
    for (const m of this.parts) { m.castShadow = false; m.receiveShadow = true; root.add(m); }
    this.excite = 0;
    this.time = 0;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3();
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.update(0, true);
  }

  cheer(k) { this.excite = Math.max(this.excite, k); }

  update(dt, force = false) {
    this.time += dt;
    this.excite = Math.max(0, this.excite - dt * 0.35);
    if (!force && this.excite <= 0 && Math.floor(this.time * 10) === Math.floor((this.time - dt) * 10)) return; // ralenti au repos
    const { m, q, e, v, sc } = this;
    this.seats.forEach((s, i) => {
      const ex = this.excite * (0.4 + s.fan * 0.6);
      const stand = ex > 0.35 ? 1 : 0;
      const bounce = Math.max(0, Math.sin(this.time * 9 + s.phase)) * 0.12 * ex;
      const sway = Math.sin(this.time * 0.8 + s.phase) * 0.04;
      // au repos, chacun bouge un peu à sa façon : on se penche, on tourne la tête
      const lean = Math.sin(this.time * 0.35 + s.phase * 1.7) * 0.06;
      const look = Math.sin(this.time * 0.5 + s.phase) * 0.35 * (1 - ex);
      const y = s.y + stand * 0.28 + bounce;
      e.set(lean, s.ry, sway);
      q.setFromEuler(e);
      m.compose(v.set(s.x, y, s.z), q, sc.setScalar(s.scale));
      this.bodies.setMatrixAt(i, m); this.thighs.setMatrixAt(i, m); this.shins.setMatrixAt(i, m); this.feet.setMatrixAt(i, m);
      e.set(lean, s.ry + look, sway);
      q.setFromEuler(e);
      m.compose(v.set(s.x, y + 0.86 * s.scale, s.z), q, sc.setScalar(s.scale));
      this.heads.setMatrixAt(i, m);
      this.glasses.setMatrixAt(i, s.shades ? m : this.zero);
      this.longHair.setMatrixAt(i, s.long && s.wear !== 'hat' ? m : this.zero);
      this.hair.setMatrixAt(i, s.bald || s.wear === 'cap' || s.wear === 'capback' ? this.zero : m);
      this.hats.setMatrixAt(i, s.wear === 'hat' ? m : this.zero);
      if (s.wear === 'cap' || s.wear === 'capback') {
        if (s.wear === 'capback') { e.set(lean, s.ry + look + Math.PI, sway); q.setFromEuler(e); m.compose(v.set(s.x, y + 0.86 * s.scale, s.z), q, sc.setScalar(s.scale)); }
        this.caps.setMatrixAt(i, m);
      } else this.caps.setMatrixAt(i, this.zero);
      // bras : baissés au repos, levés quand le public s'enflamme
      for (const side of [-1, 1]) {
        const up = ex > 0.2 ? Math.PI - 0.4 + Math.sin(this.time * 12 + s.phase + side) * 0.3 : 0.15;
        e.set(0, s.ry, side * up);
        q.setFromEuler(e);
        const ox = Math.cos(s.ry) * side * 0.2, oz = -Math.sin(s.ry) * side * 0.2;
        m.compose(v.set(s.x + ox * s.scale, y + (up > 1 ? 0.62 : 0.24) * s.scale, s.z + oz * s.scale), q, sc.setScalar(s.scale));
        this.arms.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m);
      }
    });
    for (const p of this.parts) p.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ construction
export function buildSurroundings(root, renderer, { lampMat, wireMap, turfMap, skipApron = false, skipCourts = false, focus = [0, 0] }) {
  const out = { emissive: [], windows: [] };

  // ---- sols
  const grass = TX.photoTex('sparse_grass', 90, 90);
  const ground = new THREE.Mesh(at(new THREE.PlaneGeometry(280, 280), 0, 0, 0, -Math.PI / 2), new THREE.MeshStandardMaterial({ map: grass, normalMap: grass.userData.normal, color: new THREE.Color(0x8fcc52).multiplyScalar(1.2), roughness: 1 }));
  ground.receiveShadow = true;
  root.add(ground);
  const pave = TX.groundTex(renderer, 'paving', 15, 13);
  const plaza = new THREE.Mesh(at(new THREE.PlaneGeometry(60, 52), 0, 0.002, -2, -Math.PI / 2), new THREE.MeshStandardMaterial({ map: pave, normalMap: pave.userData.normal, roughness: 0.9 }));
  plaza.receiveShadow = true;
  root.add(plaza);
  const apron = new THREE.Mesh(at(new THREE.PlaneGeometry(2 * HW + 2.4, 2 * HL + 2.4), 0, 0.004, 0, -Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1d3b6b, roughness: 1 }));
  apron.receiveShadow = true;
  if (!skipApron) root.add(apron);

  // ---- courts voisins
  const nMats = {
    turf: new THREE.MeshStandardMaterial({ map: turfMap, roughness: 0.95 }),
    line: new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.8 }),
    net: new THREE.MeshStandardMaterial({ map: TX.makeNetTexture(renderer), transparent: true, side: THREE.DoubleSide, color: 0x666666, depthWrite: false }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfe8ee, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }),
    wire: new THREE.MeshStandardMaterial({ map: wireMap, color: 0x9aa0a8, transparent: true, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5, depthWrite: false }),
    frame: new THREE.MeshStandardMaterial({ color: 0x1b1e23, metalness: 0.6, roughness: 0.45 }),
    lamp: lampMat,
  };
  for (const x of skipCourts ? [] : [-15.5, 17.5]) {
    const c = neighborCourt(x, nMats);
    root.add(c);
    const ap = new THREE.Mesh(at(new THREE.PlaneGeometry(2 * HW + 2, 2 * HL + 2), x, 0.003, 0, -Math.PI / 2), apron.material);
    ap.receiveShadow = true;
    root.add(ap);
  }

  // ---- tribune derrière le fond (z < 0) et gradins latéraux (x > 0)
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8d9097, roughness: 0.9 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.6 });
  const steps = [], seatsGeo = [], seats = [];
  const ROWS = 6, ROW_D = 0.85, ROW_H = 0.42, Z0 = -(HL + 2.6), W = 15;
  for (let r = 0; r < ROWS; r++) {
    const z = Z0 - r * ROW_D, top = (r + 1) * ROW_H;
    steps.push(at(new THREE.BoxGeometry(W, top, ROW_D), 0, top / 2, z - ROW_D / 2));
    for (let i = 0; i < 19; i++) {
      const x = -W / 2 + 0.5 + i * ((W - 1) / 18);
      seatsGeo.push(at(new RoundedBoxGeometry(0.46, 0.08, 0.4, 1, 0.025), x, top + 0.04, z - 0.35));
      seatsGeo.push(at(new RoundedBoxGeometry(0.46, 0.4, 0.06, 1, 0.025), x, top + 0.22, z - 0.58));
      if (Math.random() < 0.72) seats.push({ x: x + (Math.random() - 0.5) * 0.06, y: top + 0.02, z: z - 0.36, ry: 0 });
    }
  }
  // rampes et escaliers d'accès
  for (const sx of [-1, 1]) steps.push(at(new THREE.BoxGeometry(0.3, ROWS * ROW_H + 1, ROWS * ROW_D), sx * (W / 2 + 0.15), (ROWS * ROW_H + 1) / 2, Z0 - (ROWS * ROW_D) / 2));
  steps.push(at(new THREE.BoxGeometry(W + 0.6, 1.1, 0.25), 0, ROWS * ROW_H + 0.55, Z0 - ROWS * ROW_D - 0.1));
  // gradins latéraux (côté droit)
  const SX0 = HW + 2.3;
  for (let r = 0; r < 3; r++) {
    const x = SX0 + r * ROW_D, top = (r + 1) * ROW_H;
    steps.push(at(new THREE.BoxGeometry(ROW_D, top, 12), x + ROW_D / 2, top / 2, 0));
    for (let i = 0; i < 14; i++) {
      const z = -6 + 0.45 + i * (11.1 / 13);
      seatsGeo.push(at(new RoundedBoxGeometry(0.4, 0.08, 0.46, 1, 0.025), x + 0.35, top + 0.04, z));
      seatsGeo.push(at(new RoundedBoxGeometry(0.06, 0.4, 0.46, 1, 0.025), x + 0.58, top + 0.22, z));
      if (Math.random() < 0.6) seats.push({ x: x + 0.36, y: top + 0.02, z, ry: -Math.PI / 2 });
    }
  }
  root.add(mesh(steps, concrete, { shadow: true }));
  root.add(mesh(seatsGeo, seatMat));
  out.crowd = new Crowd(root, seats);

  // ---- bancs des joueurs (côté gauche) + glacière
  const benchWood = new THREE.MeshStandardMaterial({ color: 0x8a6542, roughness: 0.8 });
  const benchMetal = new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.4 });
  const wood = [], metal = [];
  for (const z of [-1.6, 1.6]) {
    wood.push(at(new THREE.BoxGeometry(0.45, 0.06, 1.8), -(HW + 1.2), 0.46, z));
    wood.push(at(new THREE.BoxGeometry(0.06, 0.4, 1.8), -(HW + 1.42), 0.7, z));
    for (const dz of [-0.8, 0.8]) metal.push(at(new THREE.BoxGeometry(0.4, 0.44, 0.05), -(HW + 1.2), 0.22, z + dz));
  }
  metal.push(at(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 12), -(HW + 1.25), 0.25, 0));
  root.add(mesh(wood, benchWood, { shadow: true }), mesh(metal, benchMetal, { shadow: true }));
  for (const z of [-1.6, 1.6]) benchSeats(root, -(HW + 1.18), z, Math.PI / 2, 1.8, 0.49);

  // ---- haies
  for (const z of [HL + 6, -(HL + 10.6)]) root.add(hedge(46, 1.3, 1.1, 0, 0.65, z));
  for (const x of [-24, 25]) root.add(hedge(1.1, 1.3, 36, x, 0.65, -2));

  // ---- club-house
  const fac = facadeTextures();
  const facadeMat = new THREE.MeshStandardMaterial({ map: fac.map, emissiveMap: fac.emissive, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.7 });
  out.windows.push(facadeMat);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd9d4cb, roughness: 0.85 });
  const club = new THREE.Mesh(new RoundedBoxGeometry(30, 7, 8, 2, 0.1), [wallMat, wallMat, wallMat, wallMat, facadeMat, wallMat]);
  club.position.set(0, 3.5, -(HL + 18));
  club.castShadow = true; club.receiveShadow = true;
  root.add(club);
  // toit débordant à arêtes arrondies, avec bandeau métallique
  const roof = new THREE.Mesh(new RoundedBoxGeometry(32, 0.4, 10, 2, 0.12), new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.6 }));
  roof.position.set(0, 7.2, -(HL + 17.6));
  roof.castShadow = true;
  root.add(roof);
  const zc = -(HL + 13.95);
  const det = [];
  // auvent vitré au-dessus de l'entrée, poteaux, soubassement, pilastres entre les baies
  det.push(at(new THREE.BoxGeometry(31, 0.12, 0.25), 0, 7.0, zc + 0.9));
  for (let x = -14; x <= 14; x += 4) det.push(at(new RoundedBoxGeometry(0.35, 7, 0.3, 2, 0.06), x, 3.5, zc + 0.12));
  det.push(at(new RoundedBoxGeometry(30.4, 0.5, 0.4, 2, 0.06), 0, 0.25, zc + 0.15));
  det.push(at(new RoundedBoxGeometry(30.4, 0.25, 0.35, 2, 0.05), 0, 3.6, zc + 0.15));   // dalle du 1er étage
  root.add(mesh(det, new THREE.MeshStandardMaterial({ color: 0xe9e5dc, roughness: 0.75 }), { shadow: true }));
  const canopy = [at(new THREE.BoxGeometry(8, 0.08, 2.4), 0, 3.4, zc + 1.3)];
  root.add(mesh(canopy, new THREE.MeshStandardMaterial({ color: 0xcfe8ee, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.45 })));
  const steel = [];
  for (const x of [-3.8, 3.8]) steel.push(at(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 10), x, 1.7, zc + 2.4));
  steel.push(at(new THREE.BoxGeometry(8.1, 0.1, 0.1), 0, 3.42, zc + 2.45));
  // jardinières et plantes au pied de la façade
  root.add(mesh(steel, new THREE.MeshStandardMaterial({ color: 0x3a3f47, metalness: 0.7, roughness: 0.35 }), { shadow: true }));
  const pots = [];
  for (const x of [-12, -8, 8, 12]) pots.push(at(new RoundedBoxGeometry(1.6, 0.6, 0.7, 2, 0.08), x, 0.3, zc + 0.9));
  root.add(mesh(pots, new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.8 }), { shadow: true }));
  for (const x of [-12, -8, 8, 12]) root.add(hedge(1.3, 0.55, 0.5, x, 0.85, zc + 0.9, 0x4a7a32));
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 1.25),
    new THREE.MeshStandardMaterial({ map: TX.makeAdTexture(renderer, 'PADEL ARENA CLUB', ['#0b2a5b', '#123f86'], '#ffffff', '#ffd400'), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.5 }),
  );
  sign.material.emissiveMap = sign.material.map;
  sign.position.set(0, 7.95, -(HL + 13.9));
  root.add(sign);
  out.emissive.push(sign.material);
  // parasols de la terrasse
  const paraTop = [], paraPole = [], tables = [];
  for (let i = 0; i < 5; i++) {
    const x = -10 + i * 5;
    paraTop.push(at(new THREE.ConeGeometry(1.4, 0.5, 10), x, 2.5, -(HL + 13)));
    paraPole.push(at(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), x, 1.2, -(HL + 13)));
    tables.push(at(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 14), x, 0.74, -(HL + 13)));
  }
  root.add(mesh(paraTop, new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.8 }), { shadow: true }));
  root.add(mesh([...paraPole, ...tables], benchMetal));

  // ---- palmiers
  const tpl = palmTemplate();
  const spots = [
    [-8.5, -15], [8.5, -15], [-21, -14], [22, -14], [-21, 8], [22, 6], [-9, 14], [9, 14],
    [-28, -24], [28, -24], [-14, 17], [15, 17], [-30, 4], [31, -6],
  ].filter(([x, z]) => !(Math.abs(x - focus[0]) < 9 && Math.abs(z - focus[1]) > 10 && Math.abs(z - focus[1]) < 24))
    // jamais sur un court (central ou voisins) ni juste contre ses vitres
    .filter(([x, z]) => ![[0, 0], [-15.5, 0], [17.5, 0]].some(([cx, cz]) => Math.abs(x - cx) < HW + 1.5 && Math.abs(z - cz) < HL + 1.5));
  const trunks = new THREE.InstancedMesh(tpl.trunk, new THREE.MeshStandardMaterial({ map: trunkTex(), roughness: 0.95 }), spots.length);
  const crowns = new THREE.InstancedMesh(tpl.crown, new THREE.MeshStandardMaterial({ name: 'foliage', map: frondTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), spots.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  spots.forEach(([x, z], i) => {
    q.setFromEuler(new THREE.Euler(0, Math.random() * Math.PI * 2, 0));
    const s = 0.85 + Math.random() * 0.4;
    M.compose(v.set(x, 0, z), q, sc.set(s, s * (0.9 + Math.random() * 0.3), s));
    trunks.setMatrixAt(i, M);
    crowns.setMatrixAt(i, M);
  });
  trunks.castShadow = crowns.castShadow = true;
  root.add(trunks, crowns);

  // ---- silhouette de ville au loin
  const sk = skylineTex();
  const skyMat = new THREE.MeshStandardMaterial({ color: 0x2a3140, emissiveMap: sk, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 1 });
  out.windows.push(skyMat);
  const N = 40;
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), skyMat, N);
  for (let i = 0; i < N; i++) {
    const a = Math.PI * (0.62 + (i / N) * 1.76);
    const r = 170 + Math.random() * 50;
    q.setFromEuler(new THREE.Euler(0, -a, 0));
    M.compose(v.set(Math.cos(a) * r, 0, Math.sin(a) * r), q, sc.set(10 + Math.random() * 14, 10 + Math.random() * 26, 8 + Math.random() * 10));
    city.setMatrixAt(i, M);
  }
  root.add(city);
  return out;
}
