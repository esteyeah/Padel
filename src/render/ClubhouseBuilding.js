// ============================================================================
//  Club-house du club du joueur (carrière) : un vrai bâtiment avec un intérieur.
//
//      x : -12 ......... -4 | -4 ......... 4 | 4 ......... 12
//   z 16 +-----------------+----------------+----------------+
//        | SALLE DES       |    BUREAU      |  MUSCULATION   |
//        | TROPHÉES        |                |                |
//    9   +--porte (-8.3)---+--porte (3)-----+--porte (8.3)---+
//        | BOUTIQUE        |  HALL-BUVETTE  |  VESTIAIRES    |
//        |      porte(z3.5)|(z3.5) porte    |                |
//    0   +--VITRINE--------+-[]- PORTE -[]--+---(mur plein)--+
//
//  Repère local : façade en z = 0, on entre vers +z. Exporte buildClubhouse(o) -> { group, rooms }.
// ============================================================================
import { seat, sofa, armchair, bistro, benchSeats, bake } from './Furniture.js';
import * as THREE from 'three';
import { makeTrophy } from '../entities/Trophy.js';
import { makeRacketMesh, RACKET_DESIGNS } from '../entities/Racket.js';
import { RACKETS } from '../entities/Appearance.js';
import * as TX from './Textures.js';

const H = 3.2, T = 0.2;
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });

// ------------------------------------------------------------------ petites textures maison
function canvasTex(w, h, draw, rx = 1, ry = 1, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  return t;
}
const tiles = (rx, ry, col = '#7fa6b8', joint = '#dfe7ea', n = 8) => canvasTex(256, 256, (g, w) => {
  g.fillStyle = joint; g.fillRect(0, 0, w, w);
  const s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = (Math.random() - 0.5) * 14; g.fillStyle = col; g.globalAlpha = 1; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 100})`; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); }
}, rx, ry);
const carpet = (rx, ry) => canvasTex(256, 256, (g, w) => { g.fillStyle = '#4a5560'; g.fillRect(0, 0, w, w); for (let i = 0; i < 9000; i++) { const v = 60 + Math.random() * 50 | 0; g.fillStyle = `rgb(${v},${v + 8},${v + 16})`; g.fillRect(Math.random() * w, Math.random() * w, 1, 1); } }, rx, ry);
const rubber = (rx, ry) => canvasTex(256, 256, (g, w) => { g.fillStyle = '#1f2125'; g.fillRect(0, 0, w, w); for (let i = 0; i < 2500; i++) { g.fillStyle = ['#3a3d44', '#2b6cb0', '#8a8f98'][i % 3]; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); } g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(0, 0, w, w); }, rx, ry);
const ceilingTiles = (rx, ry) => canvasTex(256, 256, (g, w) => { g.fillStyle = '#f2f1ec'; g.fillRect(0, 0, w, w); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); } g.fillStyle = '#c9c7c0'; g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 4, w); }, rx, ry);
const pegboard = () => canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#e9e4da'; g.fillRect(0, 0, w, h); g.fillStyle = '#9b958a'; for (let x = 8; x < w; x += 16) for (let y = 8; y < h; y += 16) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); } }, 1, 1);
const woodPanel = (rx, ry, base = '#7a4b2a') => canvasTex(256, 256, (g, w) => { g.fillStyle = base; g.fillRect(0, 0, w, w); for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.12})`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const y = Math.random() * w; g.moveTo(0, y); g.bezierCurveTo(w / 3, y + (Math.random() - 0.5) * 10, w * 2 / 3, y + (Math.random() - 0.5) * 10, w, y); g.stroke(); } for (let x = 0; x < w; x += 64) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 2, w); } }, rx, ry);

function photo(name, rx, ry, tint = 0xffffff, rough = 0.85) {
  const m = TX.photoTex(name, rx, ry);
  return new THREE.MeshStandardMaterial({ map: m, normalMap: m.userData.normal, color: tint, roughness: rough });
}

/** Panneau texte (canvas) à plat. */
function panel(g, lines, { w = 2, h = 1, bg = '#123f86', fg = '#ffffff', size = 60, x = 0, y = 2, z = 0, ry = 0, glow = 0.25, frame = null } = {}) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((t, i) => { const s = typeof t === 'object' ? t.size : size; ctx.font = `bold ${s}px sans-serif`; ctx.fillText(typeof t === 'object' ? t.text : t, c.width / 2, (c.height * (i + 1)) / (L.length + 1)); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow }));
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry; grp.add(m);
  if (frame) { const f = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.03), M(frame, { roughness: 0.4 })); f.position.z = -0.02; grp.add(f); }
  g.add(grp); return grp;
}

/**
 * @param o { name, trophies:[{name,kind,metal,size,season}], player:{name,number}, next:{opp,round,tournament}, rank, money }
 */
export function buildClubhouse(o = {}) {
  const g = new THREE.Group();
  const add = (mesh, x, y, z, ry = 0) => { mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.receiveShadow = true; g.add(mesh); return mesh; };
  const box = (w, h, d, mat, x, y, z, ry = 0) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, ry);
  const cyl = (r1, r2, h, mat, x, y, z, seg = 16) => add(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat), x, y, z);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdff2fa, transparent: true, opacity: 0.18, roughness: 0.03, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });   // double face : on ne traverse pas les vitres
  const chrome = M(0xc9d0d6, { metalness: 0.95, roughness: 0.18 }), black = M(0x1b1c20, { roughness: 0.45 }), steel = M(0x8a929b, { metalness: 0.8, roughness: 0.35 });

  // ======================= SOLS
  const floor = (w, d, x, z, mat, y = 0.012) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); f.rotation.x = -Math.PI / 2; f.position.set(x, y, z); f.receiveShadow = true; g.add(f); };
  floor(8, 9, 0, 4.5, photo('brown_planks_05', 3, 3.4, 0xffffff, 0.55));               // hall : parquet
  floor(8, 9, -8, 4.5, photo('concrete_floor_02', 2, 2.2, 0xf0ede6, 0.35));            // boutique : béton ciré
  floor(8, 9, 8, 4.5, new THREE.MeshStandardMaterial({ map: tiles(4, 4.5, '#9ab8c6', '#e8eef0'), roughness: 0.3 }));   // vestiaires : carrelage
  floor(8, 7, -8, 12.5, photo('brown_planks_05', 3, 2.6, 0x6a4a36, 0.45));             // trophées : parquet sombre
  floor(8, 7, 0, 12.5, new THREE.MeshStandardMaterial({ map: carpet(4, 3.5), roughness: 0.95 }));   // bureau : moquette
  floor(8, 7, 8, 12.5, new THREE.MeshStandardMaterial({ map: rubber(4, 3.5), roughness: 0.95 }));   // muscu : caoutchouc
  // ======================= FAUX PLAFOND (dalles) + luminaires encastrés
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), new THREE.MeshStandardMaterial({ map: ceilingTiles(40, 26.7), roughness: 0.95 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, 8); g.add(ceil);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 1.0 });
  for (const [x, z] of [[-2, 3], [2, 3], [-2, 7], [2, 7], [-8, 2.5], [-8, 6.5], [8, 2.5], [8, 6.5], [-8, 12.5], [0, 12.5], [8, 12.5]]) {
    box(0.6, 0.02, 0.6, lampMat, x, H - 0.012, z);
  }
  for (const [x, z, i] of [[0, 4.5, 9], [-8, 4.5, 8], [8, 4.5, 8], [-8, 12.5, 6], [0, 12.5, 6], [8, 12.5, 7]]) { const l = new THREE.PointLight(0xffe9c8, i, 12, 1.4); l.position.set(x, H - 0.4, z); g.add(l); }
  // ======================= MURS (plâtre intérieur, crépi extérieur), plinthes, encadrements
  // plâtre peint (léger grain, petites irrégularités) ; crépi extérieur plus marqué
  const plasterTex = (base, grain) => canvasTex(256, 256, (c2, w) => { c2.fillStyle = base; c2.fillRect(0, 0, w, w); for (let i = 0; i < 7000 * grain; i++) { const a = Math.random() * 0.07 * grain; c2.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; c2.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 2, 1 + Math.random() * 2); } }, 3, 1.5);
  const plaster = (base, grain = 1) => new THREE.MeshStandardMaterial({ map: plasterTex(base, grain), roughness: 0.92 });
  const wallIn = plaster('#f3eee4'), wallOut = plaster('#e6d2a8', 2.5);
  const plinth = M(0x5b4636, { roughness: 0.6 }), casing = M(0xf7f5f0, { roughness: 0.5 });
  const wall = (x0, z0, x1, z1, gaps = [], mat = wallIn, outside = false) => {
    const alongX = z0 === z1, L = alongX ? x1 - x0 : z1 - z0;
    const piece = (a, b, y0, y1) => {
      if (b - a < 0.02 || y1 - y0 < 0.02) return;
      const c = (a + b) / 2, h = y1 - y0;
      if (alongX) box(b - a, h, T, mat, x0 + c, y0 + h / 2, z0); else box(T, h, b - a, mat, x0, y0 + h / 2, z0 + c);
    };
    const cuts = [...gaps].sort((a, b) => a[0] - b[0]);
    let s = 0;
    for (const [c, w, sill = 0, top = 2.15] of cuts) {
      piece(s, c - w / 2, 0, H); piece(c - w / 2, c + w / 2, top, H); if (sill > 0) piece(c - w / 2, c + w / 2, 0, sill);
      // encadrement (chambranle) autour de l'ouverture, des deux côtés
      for (const side of [-1, 1]) {
        const off = side * (T / 2 + 0.012);
        if (alongX) { box(0.07, top - sill, 0.025, casing, x0 + c - w / 2 - 0.035, sill + (top - sill) / 2, z0 + off); box(0.07, top - sill, 0.025, casing, x0 + c + w / 2 + 0.035, sill + (top - sill) / 2, z0 + off); box(w + 0.14, 0.07, 0.025, casing, x0 + c, top + 0.035, z0 + off); }
        else { box(0.025, top - sill, 0.07, casing, x0 + off, sill + (top - sill) / 2, z0 + c - w / 2 - 0.035); box(0.025, top - sill, 0.07, casing, x0 + off, sill + (top - sill) / 2, z0 + c + w / 2 + 0.035); box(0.025, 0.07, w + 0.14, casing, x0 + off, top + 0.035, z0 + c); }
      }
      s = c + w / 2;
    }
    piece(s, L, 0, H);
    // plinthes (côté intérieur, et des deux côtés pour les cloisons)
    const runs = []; let a = 0;
    for (const [c, w, sill = 0] of cuts) { if (sill === 0) { runs.push([a, c - w / 2]); a = c + w / 2; } }
    runs.push([a, L]);
    for (const [ra, rb] of runs) for (const side of outside ? [1] : [-1, 1]) {
      if (rb - ra < 0.05) continue;
      const c = (ra + rb) / 2, off = side * (T / 2 + 0.01);
      if (alongX) box(rb - ra, 0.1, 0.02, plinth, x0 + c, 0.05, z0 + off); else box(0.02, 0.1, rb - ra, plinth, x0 + off, 0.05, z0 + c);
    }
  };
  // extérieurs : façade (porte d'entrée, deux baies du hall, vitrine de la boutique), murs pleins ailleurs
  wall(-12, 0, 12, 0, [[12, 2.0], [9.4, 1.7, 0.9, 2.3], [14.6, 1.7, 0.9, 2.3], [4, 4.2, 0.55, 2.4]], wallOut, true);
  wall(-12, 16, 12, 16, [], wallOut, true);
  wall(-12, 0, -12, 16, [], wallOut, true);
  wall(12, 0, 12, 16, [], wallOut, true);
  // doublage intérieur des murs extérieurs (plâtre clair côté pièces)
  for (const [x0, z0, x1, z1] of [[-11.88, 0.12, -11.88, 15.88], [11.88, 0.12, 11.88, 15.88]]) box(0.02, H, z1 - z0, wallIn, x0, H / 2, (z0 + z1) / 2);
  box(23.76, H, 0.02, wallIn, 0, H / 2, 15.88);
  // cloisons
  wall(-4, 0, -4, 9, [[3.5, 1.6]]); wall(4, 0, 4, 9, [[3.5, 1.6]]);
  wall(-12, 9, -4, 9, [[3.7, 1.5]]); wall(4, 9, 12, 9, [[2, 1.5]]); wall(-4, 9, 4, 9, [[7, 1.4]]);
  wall(-4, 9, -4, 16, []); wall(4, 9, 4, 16, []);
  // vitrages des baies (avec menuiserie)
  for (const [x, w, y0, y1] of [[-2.6, 1.7, 0.9, 2.3], [2.6, 1.7, 0.9, 2.3], [-8, 4.2, 0.55, 2.4]]) {
    const v = new THREE.Mesh(new THREE.PlaneGeometry(w, y1 - y0), glassMat); v.position.set(x, (y0 + y1) / 2, 0); g.add(v);
    box(w, 0.06, 0.12, black, x, y0, 0); box(w, 0.06, 0.12, black, x, y1, 0); box(0.05, y1 - y0, 0.1, black, x, (y0 + y1) / 2, 0);
  }
  // porte d'entrée vitrée (ouverte vers l'intérieur) et auvent
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.1), glassMat); door.position.set(-0.98, 1.05, 0.5); door.rotation.y = -Math.PI / 2.4; g.add(door);
  box(3.2, 0.12, 1.4, black, 0, H - 0.4, -0.7);
  // ======================= TOIT (tuiles en pente douce) et enseigne
  const roofMat = photo('clay_roof_tiles_02', 8, 4, 0xffffff, 0.8);
  const ra = Math.atan(2.1 / 8.3), rl = Math.hypot(8.3, 2.1);
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.PlaneGeometry(25, rl), roofMat); r.position.set(0, H + 1.05, 8 + s * 4.15); r.rotation.x = -Math.PI / 2 + s * ra; g.add(r); }
  for (const s of [-1, 1]) { const tri = new THREE.Shape(); tri.moveTo(-8.3, 0); tri.lineTo(8.3, 0); tri.lineTo(0, 2.1); tri.closePath(); const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), wallOut); m.position.set(s * 12, H, 8); m.rotation.y = s * Math.PI / 2; g.add(m); }
  panel(g, [(o.name || 'MON CLUB').toUpperCase()], { w: 6.2, h: 0.8, bg: '#0b2a5b', fg: '#ffd400', size: 92, x: 0, y: H - 0.05, z: -0.13, ry: Math.PI, glow: 0.4 });
  for (const x of [-1.9, 1.9]) { const p = cyl(0.25, 0.2, 0.5, M(0x8d6e63), x, 0.25, -0.7); cyl(0.35, 0.05, 0.9, M(0x4c7a34, { roughness: 0.9 }), x, 0.95, -0.7, 8); }   // bacs à plantes
  const rooms = {};

  // ======================= HALL - BUVETTE
  rooms.hall = { x: 0, z: 4.5 };
  const front = new THREE.MeshStandardMaterial({ map: woodPanel(3, 1), roughness: 0.55 });
  box(4.6, 1.05, 0.6, front, -0.7, 0.53, 6.9);                                    // comptoir
  box(4.8, 0.06, 0.75, M(0x2b2b2e, { roughness: 0.2, metalness: 0.1 }), -0.7, 1.08, 6.85);
  const rail = cyl(0.025, 0.025, 4.6, chrome, -0.7, 0.2, 6.5); rail.rotation.z = Math.PI / 2;
  // derrière le bar : étagères éclairées, bouteilles, tireuses, machine à café, frigo vitré
  box(5.2, 0.04, 0.3, M(0x3a2a20), -0.4, 1.5, 8.75); box(5.2, 0.04, 0.3, M(0x3a2a20), -0.4, 2.0, 8.75);
  const led = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffb74d, emissiveIntensity: 1.4 });
  box(5.2, 0.015, 0.02, led, -0.4, 1.49, 8.62); box(5.2, 0.015, 0.02, led, -0.4, 1.99, 8.62);
  const bottleCols = [0x2e7d32, 0x6d4c41, 0xb71c1c, 0xe0c36a, 0x1565c0, 0xf5f5f5];
  for (let i = 0; i < 22; i++) {
    const x = -2.8 + (i % 11) * 0.48, y = i < 11 ? 1.52 : 2.02;
    const bm = new THREE.MeshPhysicalMaterial({ color: bottleCols[i % 6], roughness: 0.08, transmission: 0.3, transparent: true, opacity: 0.88 });
    cyl(0.04, 0.045, 0.24, bm, x, y + 0.12, 8.75, 12); cyl(0.014, 0.03, 0.08, bm, x, y + 0.28, 8.75, 8);
  }
  for (let i = 0; i < 3; i++) { cyl(0.03, 0.03, 0.32, chrome, -2.2 + i * 0.35, 1.27, 6.75); box(0.05, 0.14, 0.05, M([0xffd400, 0x1e88e5, 0xe53935][i]), -2.2 + i * 0.35, 1.5, 6.75); }
  box(0.45, 0.45, 0.4, black, 0.9, 1.33, 6.85); box(0.3, 0.06, 0.02, M(0x00e5ff, { emissive: 0x00e5ff, emissiveIntensity: 0.6 }), 0.9, 1.45, 6.64);   // machine à café
  box(0.8, 1.9, 0.6, steel, 2.6, 0.95, 8.55); const fd = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.6), new THREE.MeshStandardMaterial({ color: 0xbfe4ff, emissive: 0x9fd6ff, emissiveIntensity: 0.35, transparent: true, opacity: 0.7 })); fd.position.set(2.6, 1.0, 8.24); fd.rotation.y = Math.PI; g.add(fd);
  for (let i = 0; i < 5; i++) {                                                     // tabourets de bar
    const x = -2.6 + i * 0.95;
    cyl(0.19, 0.19, 0.06, M(0x7b1f1f, { roughness: 0.5 }), x, 0.78, 6.15); cyl(0.025, 0.025, 0.75, chrome, x, 0.4, 6.15, 8); cyl(0.2, 0.22, 0.03, chrome, x, 0.015, 6.15);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 18), chrome); ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.3, 6.15); g.add(ring); seat(g, x, 0, 6.15, 0, 0.81, { rest: 0.31, kind: 'tabouret' });
  }
  for (const [x, z] of [[-2.4, 2.0], [2.4, 2.0]]) {                                 // tables hautes près des baies
    cyl(0.4, 0.4, 0.04, M(0xece4d4, { roughness: 0.4 }), x, 1.06, z); cyl(0.035, 0.035, 1.04, black, x, 0.52, z, 8); cyl(0.25, 0.25, 0.03, black, x, 0.015, z);
    for (const dx of [-0.12, 0.14]) cyl(0.035, 0.03, 0.15, new THREE.MeshPhysicalMaterial({ color: 0xd99a1c, roughness: 0.1, transparent: true, opacity: 0.8 }), x + dx, 1.155, z);
  }
  // coin salon : canapé, table basse, plante
  const lounge = new THREE.Group(); g.add(lounge);
  sofa(lounge, 3.35, 4.7, -Math.PI / 2, { n: 2, color: 0x37474f }); armchair(lounge, 1.95, 3.4, 0.25, { color: 0x8a4b32 });
  bistro(lounge, -2.5, 4.35, { n: 3, ry: 0.4, color: 0x2f5f8a });
  bake(lounge);
  box(0.9, 0.04, 0.6, M(0x6d4c41, { roughness: 0.4 }), 1.9, 0.42, 4.7); for (const [dx, dz] of [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]]) cyl(0.02, 0.02, 0.4, black, 1.9 + dx, 0.2, 4.7 + dz, 6);
  cyl(0.2, 0.16, 0.4, M(0xd7ccc8), -3.5, 0.2, 0.6); cyl(0.45, 0.1, 1.2, M(0x3f6b2a, { roughness: 0.9 }), -3.5, 1.0, 0.6, 9);
  // télé et ardoise
  box(1.9, 1.1, 0.06, black, -3.86, 2.0, 6.3, Math.PI / 2);
  panel(g, ['PADEL TV', { text: 'Finale · Tapia / Coello', size: 56 }], { w: 1.75, h: 0.95, bg: '#0c3b74', size: 104, x: -3.82, y: 2.0, z: 6.3, ry: Math.PI / 2, glow: 0.7 });
  panel(g, ['LE BAR DE DÉDÉ', { text: 'Sirop menthe ........ 2 €', size: 46 }, { text: 'Café ........ 1,50 €', size: 46 }, { text: 'Bière (après le match) .. 4 €', size: 46 }, { text: 'Crêpe ........ 3 €', size: 46 }], { w: 1.3, h: 1.3, bg: '#1d1d1d', fg: '#f5f5f5', size: 64, x: 3.88, y: 1.85, z: 7.6, ry: -Math.PI / 2, glow: 0.15, frame: 0x6d4c41 });
  panel(g, ['BIENVENUE', { text: (o.name || 'au club').toUpperCase(), size: 60 }], { w: 2.4, h: 0.7, bg: '#0b2a5b', fg: '#ffd400', size: 90, x: 0, y: 2.6, z: 0.13, ry: 0, glow: 0.3 });

  // ======================= BOUTIQUE
  rooms.shop = { x: -8, z: 4.5 };
  // mur de raquettes : panneau perforé + vraies raquettes du jeu
  const peg = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.9), new THREE.MeshStandardMaterial({ map: pegboard(), roughness: 0.8 }));
  peg.position.set(-11.86, 1.45, 4.6); peg.rotation.y = Math.PI / 2; g.add(peg);
  const models = [...RACKETS, ...RACKETS];
  let k = 0;
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) {
    const rk = makeRacketMesh(models[k % models.length], RACKET_DESIGNS[(k * 3) % RACKET_DESIGNS.length]); k++;
    rk.scale.setScalar(1.0);
    rk.position.set(-11.8, 1.0 + r * 0.82, 1.7 + i * 0.82);
    rk.rotation.set(0, Math.PI / 2, Math.PI / 2);
    g.add(rk);
  }
  // étagère à chaussures (mur du fond)
  for (let r = 0; r < 4; r++) box(2.4, 0.03, 0.4, M(0xf5f5f5), -6.0, 0.35 + r * 0.42, 8.7);
  const shoe = new THREE.CapsuleGeometry(0.055, 0.17, 3, 8); shoe.rotateX(Math.PI / 2); shoe.scale(1, 0.75, 1);
  const shoeCols = [0xffffff, 0x1e88e5, 0xe53935, 0x111111, 0xffd400, 0x43a047];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(shoe, M(shoeCols[(r + i) % 6], { roughness: 0.6 })); m.position.set(-6.9 + i * 0.6, 0.4 + r * 0.42, 8.68); m.rotation.y = 0.3; g.add(m); const s2 = m.clone(); s2.position.x += 0.17; g.add(s2); }
  // portants de maillots (vrais tee-shirts sur cintres)
  const tee = new THREE.Shape(); tee.moveTo(-0.22, 0); tee.lineTo(0.22, 0); tee.lineTo(0.22, 0.42); tee.lineTo(0.34, 0.34); tee.lineTo(0.4, 0.46); tee.lineTo(0.2, 0.6); tee.lineTo(0.08, 0.6); tee.quadraticCurveTo(0, 0.55, -0.08, 0.6); tee.lineTo(-0.2, 0.6); tee.lineTo(-0.4, 0.46); tee.lineTo(-0.34, 0.34); tee.lineTo(-0.22, 0.42); tee.closePath();
  const teeGeo = new THREE.ExtrudeGeometry(tee, { depth: 0.02, bevelEnabled: false });
  const teeCols = [0x0b2a5b, 0xffffff, 0xe53935, 0xffd400, 0x43a047, 0x8e24aa, 0x111111, 0x29b6f6];
  for (const z of [3.0, 5.6]) {
    for (const dz of [-0.9, 0.9]) { cyl(0.02, 0.02, 1.6, chrome, -7.6, 0.8, z + dz, 8); cyl(0.18, 0.18, 0.02, chrome, -7.6, 0.01, z + dz); }
    const bar = cyl(0.015, 0.015, 1.9, chrome, -7.6, 1.6, z, 8); bar.rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      // tee-shirt sur cintre, perpendiculaire à la tringle (comme en magasin)
      const zz = z - 0.6 + i * 0.13;
      const m = new THREE.Mesh(teeGeo, M(teeCols[(i + (z > 4 ? 3 : 0)) % 8], { roughness: 0.9 })); m.position.set(-7.6, 0.96, zz - 0.01); g.add(m);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 5, 10, Math.PI * 1.4), chrome); hook.position.set(-7.6, 1.6, zz); hook.rotation.y = Math.PI / 2; g.add(hook);
      box(0.4, 0.015, 0.012, M(0x5d4037), -7.6, 1.55, zz);
    }
  }
  // présentoir de tubes de balles
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) { cyl(0.04, 0.04, 0.24, M(0xc6ff00, { roughness: 0.4 }), -9.6 + i * 0.1 + r * 0.05, 0.72 + r * 0.25, 7.4); }
  box(0.8, 0.6, 0.6, M(0xf5f5f5), -9.5, 0.3, 7.4);
  // caisse
  box(1.6, 1.0, 0.55, front, -5.4, 0.5, 6.6); box(1.7, 0.05, 0.65, M(0x2b2b2e, { roughness: 0.25 }), -5.4, 1.02, 6.6);
  box(0.35, 0.25, 0.04, black, -5.8, 1.22, 6.55); box(0.33, 0.2, 0.01, M(0x00e5ff, { emissive: 0x00a3c4, emissiveIntensity: 0.6 }), -5.8, 1.22, 6.52);
  panel(g, ['BOUTIQUE', { text: 'Raquettes · chaussures · tenues', size: 44 }], { w: 2.4, h: 0.7, bg: '#c62828', size: 96, x: -8, y: 2.65, z: 8.88, ry: Math.PI, glow: 0.35 });
  // vitrine : deux présentoirs visibles depuis la rue
  for (const x of [-9.4, -6.6]) {
    box(0.6, 0.5, 0.6, M(0xffffff), x, 0.25, 0.7);
    // raquette debout sur son socle, posée pile dessus (calée sur sa boîte englobante)
    const rk = makeRacketMesh(RACKETS[x < -8 ? 2 : 1]); rk.rotation.set(0, 0, Math.PI / 2); rk.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(rk);
    rk.position.set(x - (bb.min.x + bb.max.x) / 2, 0.505 - bb.min.y, 0.7 - (bb.min.z + bb.max.z) / 2);
    g.add(rk);
  }

  // ======================= VESTIAIRES
  rooms.locker = { x: 8, z: 4.5 };
  const lockerMat = M(0x546e7a, { metalness: 0.5, roughness: 0.35 }), mineMat = M(0x1565c0, { metalness: 0.5, roughness: 0.35 });
  for (let i = 0; i < 9; i++) {                                                    // casiers le long du mur est
    const z = 0.8 + i * 0.62, mine = i === 4;
    box(0.5, 1.95, 0.58, mine ? mineMat : lockerMat, 11.62, 0.98, z);
    for (let v = 0; v < 4; v++) box(0.01, 0.015, 0.36, black, 11.36, 1.55 + v * 0.05, z);          // aérations
    box(0.02, 0.12, 0.03, chrome, 11.36, 1.05, z + 0.2);                                          // poignée
    panel(g, [String(i + 1)], { w: 0.12, h: 0.08, bg: '#eeeeee', fg: '#222', size: 600, x: 11.355, y: 1.8, z, ry: -Math.PI / 2, glow: 0 });
    if (mine) panel(g, [`${(o.player?.name || 'MOI').toUpperCase()}`, `${o.player?.number ?? 10}`], { w: 0.4, h: 0.3, bg: '#ffd400', fg: '#0b2a5b', size: 160, x: 11.355, y: 1.3, z, ry: -Math.PI / 2, glow: 0.1 });
  }
  for (const z of [2.6, 5.4]) {                                                    // bancs à lattes
    for (let l = 0; l < 3; l++) box(3.2, 0.03, 0.1, M(0xb08a5a, { roughness: 0.6 }), 8.4, 0.45, z - 0.12 + l * 0.12);
    for (const dx of [-1.4, 1.4]) box(0.05, 0.44, 0.34, chrome, 8.4 + dx, 0.22, z);
    benchSeats(g, 8.3, z, z < 4 ? 0 : Math.PI, 1.95, 0.465);
  }
  for (const [x, z, c] of [[7.3, 2.6, 0xffffff], [9.1, 5.4, 0x1e88e5]]) { const t = box(0.6, 0.04, 0.32, M(c, { roughness: 1 }), x, 0.48, z); t.rotation.z = 0.06; }
  box(0.55, 0.3, 0.25, M(0x263238, { roughness: 0.6 }), 9.6, 0.62, 2.6);                         // sac de sport
  // lavabos et miroir (mur de façade, intérieur)
  box(3.4, 0.12, 0.5, M(0xf5f5f5, { roughness: 0.2 }), 7.6, 0.85, 0.36);
  for (let i = 0; i < 3; i++) { const s = cyl(0.17, 0.12, 0.08, M(0xffffff, { roughness: 0.1 }), 6.6 + i * 1.0, 0.9, 0.38, 20); s.scale.z = 0.8; cyl(0.015, 0.015, 0.2, chrome, 6.6 + i * 1.0, 1.0, 0.18, 8); }
  box(3.2, 1.0, 0.02, M(0xb9c4ca, { metalness: 0.85, roughness: 0.12, envMapIntensity: 0.35 }), 7.6, 1.65, 0.12);
  // ---- salle de douches séparée (x 8..12, z 6.2..9), porte depuis les vestiaires
  wall(8, 6.2, 12, 6.2, [[1.2, 1.1]]); wall(8, 6.2, 8, 9, []);
  const tileWall = new THREE.MeshStandardMaterial({ map: tiles(3, 2, '#d6e8ee', '#ffffff', 10), roughness: 0.25 });
  floor(4, 2.8, 10, 7.6, new THREE.MeshStandardMaterial({ map: tiles(3, 2, '#7a98a6', '#c9d6db', 12), roughness: 0.4 }), 0.018);
  box(3.76, 2.4, 0.02, tileWall, 10, 1.2, 8.88); box(0.02, 2.4, 2.6, tileWall, 11.87, 1.2, 7.6); box(0.02, 2.4, 2.6, tileWall, 8.12, 1.2, 7.6);
  for (let i = 0; i < 3; i++) {
    const x = 8.85 + i * 1.15;
    cyl(0.012, 0.012, 0.35, chrome, x, 2.25, 8.72, 6); cyl(0.09, 0.06, 0.03, chrome, x, 2.05, 8.62, 14);   // pommeau
    cyl(0.04, 0.04, 0.04, chrome, x, 1.15, 8.84, 12); box(0.12, 0.02, 0.02, chrome, x, 1.15, 8.8);         // mitigeur
    cyl(0.07, 0.07, 0.005, M(0x9aa3a8, { metalness: 0.8, roughness: 0.3 }), x, 0.015, 8.3, 16);           // bonde
    if (i < 2) { const sep = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0), glassMat); sep.position.set(x + 0.575, 1.05, 8.4); sep.rotation.y = Math.PI / 2; g.add(sep); box(0.03, 2.0, 0.03, chrome, x + 0.575, 1.0, 7.9); }
  }
  for (let i = 0; i < 4; i++) { cyl(0.012, 0.012, 0.08, chrome, 8.3, 1.6, 6.6 + i * 0.4, 6); }                   // patères
  for (const [z, c] of [[6.6, 0xffffff], [7.4, 0x1e88e5]]) box(0.04, 0.7, 0.35, M(c, { roughness: 1 }), 8.27, 1.25, z);   // serviettes suspendues
  box(0.4, 0.42, 1.2, M(0xb08a5a, { roughness: 0.6 }), 11.6, 0.21, 6.9); benchSeats(g, 11.6, 6.9, -Math.PI / 2, 1.2, 0.42);                                         // banc
  panel(g, ['DOUCHES'], { w: 0.8, h: 0.25, bg: '#0b2a5b', fg: '#ffffff', size: 150, x: 9.2, y: 2.35, z: 6.08, ry: Math.PI, glow: 0.3 });
  panel(g, o.next ? ['PROCHAIN MATCH', { text: o.next.round || '', size: 56 }, { text: `contre ${o.next.opp}`, size: 60 }, { text: o.next.tournament || '', size: 46 }] : ['TABLEAU', { text: 'Pas de match prévu', size: 60 }, { text: 'Inscris-toi à un tournoi', size: 50 }], { w: 1.6, h: 1.1, bg: '#fbfbfb', fg: '#1a1a1a', size: 74, x: 4.13, y: 1.6, z: 6.6, ry: Math.PI / 2, glow: 0.05, frame: 0xb0bec5 });

  // ======================= SALLE DES TROPHÉES
  rooms.trophy = { x: -8, z: 12.5 };
  const tro = o.trophies || [];
  const cabWood = M(0x2a1a12, { roughness: 0.4 });
  for (let c = 0; c < 3; c++) {                                                    // vitrines contre le mur ouest
    const z = 10.3 + c * 2.0;
    // meuble ouvert : fond, côtés, socle et chapeau ; vitre devant
    box(0.04, 2.2, 1.7, M(0x1a1310), -11.86, 1.1, z);
    for (const dz of [-0.83, 0.83]) box(0.5, 2.2, 0.04, cabWood, -11.63, 1.1, z + dz);
    box(0.5, 0.3, 1.7, cabWood, -11.63, 0.15, z); box(0.5, 0.12, 1.7, cabWood, -11.63, 2.26, z);
    for (let r = 0; r < 3; r++) box(0.44, 0.02, 1.6, M(0xffffff, { roughness: 0.1, transparent: true, opacity: 0.35 }), -11.63, 0.6 + r * 0.6, z);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.85), glassMat); gl.position.set(-11.38, 1.2, z); gl.rotation.y = Math.PI / 2; g.add(gl);
    box(0.02, 0.02, 1.5, led, -11.4, 2.08, z);
    const sp = new THREE.PointLight(0xfff3d6, 1.6, 2.5, 2); sp.position.set(-11.2, 2.0, z); g.add(sp);
  }
  tro.slice(-27).forEach((t, i) => {
    const c = Math.floor(i / 9), r = Math.floor((i % 9) / 3), kk = i % 3;
    const m = makeTrophy({ kind: t.kind || 'cup', metal: t.metal || 'silver', size: Math.min(1.0, (t.size || 0.5)) * 0.7 });
    m.position.set(-11.55, 0.62 + r * 0.6, 10.3 + c * 2.0 - 0.5 + kk * 0.5); m.rotation.y = Math.PI / 2; g.add(m);
  });
  if (!tro.length) panel(g, ['Ici, tes futurs titres'], { w: 1.4, h: 0.3, bg: '#1a1310', fg: '#d7b36a', size: 90, x: -11.37, y: 1.2, z: 12.3, ry: Math.PI / 2, glow: 0.3 });
  // socle central et tapis rouge
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 6), M(0x8e1b1b, { roughness: 1 })); runner.rotation.x = -Math.PI / 2; runner.position.set(-8, 0.016, 12.5); g.add(runner);
  cyl(0.35, 0.4, 1.0, M(0x111111, { roughness: 0.3 }), -8, 0.5, 14.6, 24);
  if (tro.length) { const best = tro.reduce((a, b) => ((b.size || 0) > (a.size || 0) ? b : a)); const m = makeTrophy({ kind: best.kind || 'cup', metal: best.metal || 'gold', size: Math.min(1.2, best.size || 0.8) }); m.position.set(-8, 1.0, 14.6); g.add(m); }
  panel(g, ['SALLE DES TROPHÉES', { text: tro.length ? `${tro.length} titre${tro.length > 1 ? 's' : ''} remporté${tro.length > 1 ? 's' : ''}` : 'Les vitrines attendent ton premier titre', size: 46 }], { w: 3.0, h: 0.8, bg: '#3e2723', fg: '#ffd54f', size: 76, x: -8, y: 2.6, z: 15.86, ry: Math.PI, glow: 0.3 });
  tro.slice(-4).forEach((t, i) => panel(g, [t.name, { text: `Saison ${t.season ?? ''}`, size: 48 }], { w: 1.1, h: 0.75, bg: '#f4ead2', fg: '#3e2723', size: 60, x: -4.13, y: 1.7, z: 10.2 + i * 1.5, ry: -Math.PI / 2, glow: 0.05, frame: 0xc9a227 }));

  // ======================= BUREAU
  rooms.office = { x: 0, z: 12.5 };
  box(2.0, 0.05, 0.9, M(0x5d4037, { roughness: 0.4 }), 0, 0.76, 13.6); for (const [dx, dz] of [[-0.9, -0.38], [0.9, -0.38], [-0.9, 0.38], [0.9, 0.38]]) box(0.05, 0.74, 0.05, black, dx, 0.37, 13.6 + dz);
  box(0.55, 0.34, 0.03, black, 0, 1.0, 13.85); box(0.5, 0.28, 0.01, M(0x2b6cb0, { emissive: 0x1e4f8a, emissiveIntensity: 0.6 }), 0, 1.0, 13.83);
  cyl(0.25, 0.25, 0.08, black, 0, 0.48, 14.5); box(0.45, 0.6, 0.06, black, 0, 0.82, 14.75); cyl(0.03, 0.03, 0.42, chrome, 0, 0.22, 14.5, 8);   // fauteuil
  for (const dx of [-0.6, 0.6]) { cyl(0.22, 0.22, 0.06, M(0x455a64), dx, 0.46, 12.6); box(0.42, 0.45, 0.05, M(0x455a64), dx, 0.72, 12.4); cyl(0.02, 0.02, 0.44, chrome, dx, 0.22, 12.6, 8); cyl(0.19, 0.21, 0.02, chrome, dx, 0.012, 12.6); seat(g, dx, 0, 12.6, 0, 0.49, { kind: 'chaise' }); }
  seat(g, 0, 0, 14.48, Math.PI, 0.52, { kind: 'fauteuil', table: true });   // chaises visiteurs
  box(1.4, 2.0, 0.38, M(0x6d4c41, { roughness: 0.5 }), -3.0, 1.0, 15.6);       // bibliothèque à classeurs
  for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) box(0.1, 0.32, 0.26, M([0xc62828, 0x1565c0, 0xf9a825, 0x2e7d32][(r + i) % 4], { roughness: 0.8 }), -3.55 + i * 0.15, 0.3 + r * 0.48, 15.5);
  cyl(0.2, 0.16, 0.4, M(0xd7ccc8), 3.3, 0.2, 15.4); cyl(0.4, 0.1, 1.2, M(0x3f6b2a, { roughness: 0.9 }), 3.3, 1.0, 15.4, 9);
  panel(g, ['CLASSEMENT MONDIAL', { text: o.rank ? `Ton rang : n° ${o.rank}` : '', size: 64 }, { text: o.money != null ? `Budget : ${Math.round(o.money).toLocaleString('fr-FR')} €` : '', size: 52 }], { w: 2.4, h: 1.3, bg: '#0d47a1', size: 70, x: 0, y: 2.0, z: 15.86, ry: Math.PI, glow: 0.5, frame: 0x111111 });

  // ======================= MUSCULATION
  rooms.gym = { x: 8, z: 12.5 };
  // tapis de course
  box(0.8, 0.18, 1.9, black, 5.4, 0.09, 13.6); box(0.66, 0.02, 1.6, M(0x333333, { roughness: 0.95 }), 5.4, 0.19, 13.6);
  for (const dx of [-0.35, 0.35]) box(0.05, 1.2, 0.05, steel, 5.4 + dx, 0.75, 12.75);
  box(0.8, 0.3, 0.15, black, 5.4, 1.35, 12.75); box(0.5, 0.2, 0.01, M(0x00e676, { emissive: 0x00c853, emissiveIntensity: 0.6 }), 5.4, 1.38, 12.84);
  // banc de développé avec rack
  box(1.2, 0.08, 0.3, M(0x111111), 8, 0.45, 12.2); for (const dx of [-0.45, 0.45]) box(0.05, 0.42, 0.05, steel, 8 + dx, 0.21, 12.2);
  for (const dz of [-0.6, 0.6]) box(0.06, 1.3, 0.06, steel, 8.65, 0.65, 12.2 + dz);
  const bar = cyl(0.015, 0.015, 1.8, chrome, 8.6, 1.15, 12.2, 8); bar.rotation.x = Math.PI / 2;
  for (const dz of [-0.75, 0.75]) { const p = cyl(0.23, 0.23, 0.06, black, 8.6, 1.15, 12.2 + dz); p.rotation.x = Math.PI / 2; }
  // râtelier d'haltères
  box(2.2, 0.05, 0.45, steel, 10.6, 0.55, 15.5); box(2.2, 0.05, 0.45, steel, 10.6, 0.25, 15.5);
  for (const dx of [-1, 1]) box(0.05, 0.6, 0.45, steel, 10.6 + dx * 1.08, 0.3, 15.5);
  for (let i = 0; i < 6; i++) for (const y of [0.33, 0.63]) { const h = cyl(0.05 + i * 0.006, 0.05 + i * 0.006, 0.24, black, 9.75 + i * 0.34, y, 15.5, 12); h.rotation.z = Math.PI / 2; }
  for (let i = 0; i < 4; i++) { cyl(0.11, 0.13, 0.18, M([0xe53935, 0x1e88e5, 0xffd400, 0x43a047][i], { roughness: 0.5 }), 5.4 + i * 0.4, 0.09, 15.6); }   // kettlebells
  for (const z of [10.2, 11.2]) { const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.7), M(0x1565c0, { roughness: 1 })); mat.rotation.x = -Math.PI / 2; mat.position.set(10.6, 0.02, z); g.add(mat); }
  box(0.08, 2.4, 1.0, M(0xb08a5a, { roughness: 0.6 }), 11.84, 1.2, 12.6);      // espalier
  for (let r = 0; r < 10; r++) { const b = cyl(0.018, 0.018, 0.9, M(0xc8a27a), 11.8, 0.25 + r * 0.22, 12.6, 6); b.rotation.x = Math.PI / 2; }
  box(3.6, 2.0, 0.02, M(0xb9c4ca, { metalness: 0.85, roughness: 0.12, envMapIntensity: 0.35 }), 8, 1.3, 15.86);   // mur miroir
  return { group: g, rooms };
}
