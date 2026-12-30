// ============================================================================
//  Tenues : impression du maillot (motif, écusson, sponsor, nom et numéro dans
//  le tissu), short, chaussures modelées, sourcils poil par poil.
// ============================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const css = (c, k = 1) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
const lumOf = (c) => { const q = new THREE.Color(c); return 0.3 * q.r + 0.59 * q.g + 0.11 * q.b; };
const CRESTS = { fcb: ['#a50044', '#f2c94c', 'FCB'], fra: ['#1d2f6f', '#ffffff', 'FFF'], psg: ['#0b1f4d', '#d7262e', 'PSG'], ol: ['#1d3f8f', '#e53935', 'OL'], ars: ['#db0007', '#f2c94c', 'AFC'], asse: ['#0a7a3e', '#ffffff', 'ASSE'], nufc: ['#111111', '#ffffff', 'NUFC'] };
const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

function crest(g, kind, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 64, s / 64); g.translate(-32, -38);
  g.beginPath(); g.moveTo(4, 4); g.lineTo(60, 4); g.lineTo(60, 42); g.quadraticCurveTo(56, 64, 32, 74); g.quadraticCurveTo(8, 64, 4, 42); g.closePath();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  if (kind === 'bastia') { g.fillStyle = '#1b2f8f'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.font = 'bold 10px sans-serif'; g.fillText('SC BASTIA', 32, 17); g.fillStyle = '#111'; g.beginPath(); g.arc(32, 40, 10, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(22, 34, 20, 3); }
  else if (CRESTS[kind]) { const [bg, fg, t] = CRESTS[kind]; g.fillStyle = bg; g.fill(); g.lineWidth = 3; g.strokeStyle = fg; g.stroke(); g.fillStyle = fg; g.font = `bold ${t.length > 3 ? 14 : 19}px sans-serif`; g.fillText(t, 32, 42); }
  else if (kind === 'om') { g.fillStyle = '#1f9ed8'; g.font = 'bold 40px serif'; g.fillText('M', 36, 52); g.font = 'bold 30px serif'; g.fillText('O', 22, 46); }
  g.restore();
}

const _kits = new Map();
/**
 * Maillot déplié. u : dos en 0,25, face en 0,75 ; v : ourlet 0,22 -> col 1 ; manches sous 0,2.
 */
export function shirtTexture(a) {
  const key = [a.shirt, a.accent, a.kitStyle, a.jersey, a.name, a.number, a.hand < 0, a.female].join('|');
  if (_kits.has(key)) return _kits.get(key);
  const W = 1024, H = 640, HT = H * 0.78, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const base = css(a.shirt), acc = css(a.accent), light = lumOf(a.shirt) > 0.45, style = a.jersey === 'tee' ? 'plain' : a.kitStyle || 'tech', F = W * 0.75, B = W * 0.25;
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  g.fillStyle = acc;
  if (style === 'stripes') for (let x = 0; x < W; x += 102.4) g.fillRect(x + 28, 0, 48, HT);
  else if (style === 'hoops') for (let y = 40; y < HT; y += 116) g.fillRect(0, y, W, 56);
  else if (style === 'half') g.fillRect(F, 0, W * 0.25, HT), g.fillRect(0, 0, B, HT);
  else if (style === 'chevron') for (const m of [F, B]) { g.beginPath(); g.moveTo(m - 256, 90); g.lineTo(m, 230); g.lineTo(m + 256, 90); g.lineTo(m + 256, 170); g.lineTo(m, 310); g.lineTo(m - 256, 170); g.fill(); }
  else if (style === 'fade') { const q = g.createLinearGradient(0, HT * 0.25, 0, HT); q.addColorStop(0, `${acc}00`); q.addColorStop(1, acc); g.fillStyle = q; g.fillRect(0, 0, W, HT); }
  else if (style === 'pixel') { for (let y = 200; y < HT; y += 26) for (let x = 0; x < W; x += 25.6) if (((x * 7 + y * 13) | 0) % 29 < (y - 170) / 16) g.fillRect(x, y, 26, 26); }
  else if (style === 'diagonal') for (const m of [F, B]) { g.save(); g.beginPath(); g.rect(m - 256, 0, 512, HT); g.clip(); g.translate(m, HT / 2); g.rotate(-0.75); g.fillRect(-500, -45, 1000, 90); g.restore(); }
  else if (style === 'shoulders') { g.fillRect(0, 0, W, 92); }
  else if (style === 'retro') { for (const m of [F, B]) for (const x of [-190, 170]) { g.fillRect(m + x, 0, 14, HT); g.fillRect(m + x + 22, 0, 6, HT); } }
  // panneaux de flanc, coutures, ombres de coupe
  if (style === 'tech' || style === 'plain') { if (style === 'tech') for (const m of [0, W / 2, W]) { g.fillStyle = acc; g.beginPath(); g.moveTo(m - 20, HT * 0.24); g.quadraticCurveTo(m - 74, HT * 0.62, m - 46, HT); g.lineTo(m + 46, HT); g.quadraticCurveTo(m + 74, HT * 0.62, m + 20, HT * 0.24); g.fill(); } }
  const seam = (fn) => { g.save(); g.strokeStyle = light ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.18)'; g.lineWidth = 1.5; g.setLineDash([5, 3]); g.beginPath(); fn(); g.stroke(); g.restore(); };
  seam(() => { g.moveTo(0, HT - 16); g.lineTo(W, HT - 16); g.moveTo(0, HT - 22); g.lineTo(W, HT - 22); });
  // manches : bord contrasté
  g.fillStyle = acc; g.fillRect(0, H - 26, W, 26); if (style === 'shoulders') g.fillRect(0, HT, W, H * 0.09); seam(() => { g.moveTo(0, H - 32); g.lineTo(W, H - 32); });
  // microtrame et transpiration très légères
  let sd = 5; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.035})`; const r = 6 + R() * 40; g.beginPath(); g.arc(R() * W, R() * H, r, 0, 7); g.fill(); }
  // marquages
  const inkFor = (col, bg) => (Math.abs(lumOf(col) - lumOf(bg)) > 0.16 ? css(col) : lumOf(bg) > 0.4 ? '#14181f' : '#ffffff');
  const mirror = a.hand < 0, text = (m, fn) => { g.save(); g.translate(m, 0); if (mirror) g.scale(-1, 1); g.textAlign = 'center'; fn(); g.restore(); };
  const ink = inkFor(a.accent, a.shirt), out = lumOf(a.shirt) > 0.4 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.4)', busy = ['stripes', 'hoops', 'half', 'pixel', 'chevron', 'diagonal'].includes(style);
  if (a.jersey !== 'tee' || a.number != null) text(B, () => {
    g.fillStyle = busy ? (lumOf(a.shirt) > 0.4 ? '#14181f' : '#fff') : ink; g.lineJoin = 'round';
    const wr = (t, x, y, max) => { if (busy) { g.lineWidth = 9; g.strokeStyle = out; g.strokeText(t, x, y, max); } g.fillText(t, x, y, max); };
    g.font = `bold 54px ${FONT}`; wr(String(a.name || '').toUpperCase(), 0, 118, 300);
    g.font = `bold 210px ${FONT}`; wr(String(a.number ?? 7), 0, 296, 320);
  });
  text(F, () => {
    if (a.jersey && a.jersey !== 'tee') { crest(g, a.jersey, 74, 128, 52); if (a.jersey === 'om') { g.fillStyle = '#1f6fbf'; g.font = `bold 46px ${FONT}`; g.fillText('CMA', 0, 226); } }
    else if (a.jersey !== 'tee') { g.fillStyle = busy ? (light ? '#14181f' : '#fff') : ink; g.globalAlpha = 0.92; g.font = `bold 26px ${FONT}`; g.fillText('PADEL ARENA', 0, 196); g.beginPath(); g.arc(76, 124, 13, 0, 7); g.fill(); g.fillStyle = base; g.font = `bold 19px ${FONT}`; g.fillText('P', 76, 131); g.globalAlpha = 1; }
  });
  if (a.jersey === 'bastia') { g.fillStyle = '#fff'; for (const m of [0, W / 2]) for (let k = -1; k <= 1; k++) g.fillRect(m + k * 16 - 4, 0, 8, 90); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  _kits.set(key, t); if (_kits.size > 60) { const k = _kits.keys().next().value; _kits.get(k).dispose(); _kits.delete(k); }
  return t;
}
const _shorts = new Map();
export function shortsTexture(a) {
  const key = `${a.shorts}|${a.accent}`; if (_shorts.has(key)) return _shorts.get(key);
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = css(a.shorts); g.fillRect(0, 0, 256, 256);
  g.fillStyle = css(a.accent); for (const m of [0, 256]) { g.beginPath(); g.moveTo(m - 5, 26); g.lineTo(m + 5, 26); g.lineTo(m + 15, 256); g.lineTo(m - 15, 256); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 24, 256, 2); g.fillStyle = lumOf(a.shorts) > 0.4 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.16)'; for (let x = 0; x < 256; x += 7) g.fillRect(x, 246, 4, 1.5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; _shorts.set(key, t); return t;
}

// ------------------------------------------------------------------ chaussure
let _shoe = null;
/** Chaussure de padel modelée par sections (repère de la cheville, sol à y = -0,085). Renvoie les pièces par matériau. */
export function shoeParts() {
  if (_shoe) return _shoe;
  const G = -0.085, NZ = 26, NA = 18, z0 = -0.078, z1 = 0.196, curve = (pts, t) => { for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const k = (t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]), s = k * k * (3 - 2 * k); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * s; } return pts[pts.length - 1][1]; };
  const W = [[0, 0.012], [0.07, 0.03], [0.2, 0.0365], [0.42, 0.036], [0.7, 0.05], [0.84, 0.047], [0.95, 0.031], [1, 0.01]], HT = [[0, 0.068], [0.12, 0.098], [0.3, 0.1], [0.44, 0.088], [0.62, 0.064], [0.8, 0.05], [0.93, 0.042], [1, 0.026]], off = (t) => 0.006 * Math.sin(t * 3.1) * (t - 0.3);
  const loft = (wK, yb, yt, flat, pow = 2.4) => {
    const pos = [], idx = [];
    for (let i = 0; i <= NZ; i++) { const t = i / NZ, z = z0 + (z1 - z0) * t, w = curve(W, t) * wK(t), b = yb(t), h = yt(t); for (let j = 0; j <= NA; j++) { const an = Math.PI * (j / NA), c = Math.cos(an), s = Math.sin(an); const x = Math.sign(c) * Math.abs(c) ** (2 / pow) * w, y = Math.abs(s) ** (flat ? 0.35 : 2 / pow * 0.95) * h; pos.push(x * (1 - (flat ? 0 : 0.2 * s ** 3)) + off(t), b + y, z); } }
    for (let i = 0; i < NZ; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    for (const [i, f] of [[0, 1], [NZ, -1]]) { const o = i * (NA + 1), c = pos.length / 3; let cx = 0, cy = 0; for (let j = 0; j <= NA; j++) { cx += pos[(o + j) * 3] / (NA + 1); cy += pos[(o + j) * 3 + 1] / (NA + 1); } pos.push(cx, cy, pos[o * 3 + 2] - f * 0.004); for (let j = 0; j < NA; j++) f > 0 ? idx.push(c, o + j + 1, o + j) : idx.push(c, o + j, o + j + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const rock = (t) => 0.012 * Math.max(0, (t - 0.8) / 0.2) ** 2 + 0.005 * Math.max(0, (0.1 - t) / 0.1) ** 2;
  const plain = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; };
  const outsole = loft(() => 1.1, (t) => G + rock(t), () => 0.009, true), midsole = loft((t) => 1.13 - 0.04 * t, (t) => G + 0.008 + rock(t), (t) => 0.023 - 0.007 * t, true);
  const upper = loft(() => 1.02, (t) => G + 0.026 + rock(t) * 0.8 - 0.004 * t, (t) => curve(HT, t) - 0.022, false);
  const side = [-1, 1].map((sx) => { const s = new THREE.Shape(); s.moveTo(-0.045, 0); s.quadraticCurveTo(0.0, 0.006, 0.05, 0.034); s.lineTo(0.058, 0.03); s.quadraticCurveTo(0.01, -0.01, -0.045, -0.008); const q = new THREE.ShapeGeometry(s, 10), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getX(i) + 0.03, t = (z - z0) / (z1 - z0), y = p.getY(i) + G + 0.052; const hh = curve(HT, t) - 0.022, k = Math.min(0.999, Math.max(0, (y - G - 0.026) / hh)), sn = k ** (1 / (2 / 2.4 * 0.95)), c = Math.sqrt(Math.max(0, 1 - sn * sn)); p.setXYZ(i, sx * ((c ** (2 / 2.4)) * curve(W, t) * 1.02 * (1 - 0.2 * sn ** 3) + 0.0035) + off(t), y, z); } if (sx < 0) q.index.array.reverse(); q.computeVertexNormals(); return q; });
  const laces = []; for (let k = 0; k < 6; k++) { const t = 0.42 + k * 0.052, z = z0 + (z1 - z0) * t, y = G + 0.026 + curve(HT, t) - 0.022; const l = new THREE.TorusGeometry(0.019, 0.0024, 5, 12, Math.PI * 0.86); l.rotateZ(Math.PI * 0.07); l.scale(1, 0.34, 1.4); l.rotateX(-0.62); l.translate(off(t), y - 0.0045, z); laces.push(l); }
  const collar = new THREE.TorusGeometry(0.0375, 0.0085, 8, 26); collar.rotateX(Math.PI / 2 - 0.2); collar.scale(0.88, 1, 1.14); collar.translate(0, 0.0, -0.012);
  const tongue = new THREE.SphereGeometry(1, 12, 8); tongue.scale(0.02, 0.03, 0.006); tongue.rotateX(-0.5); tongue.translate(0, 0.012, 0.032);
  _shoe = { sole: plain(outsole), mid: plain(midsole), upper: plain(upper), accent: mergeGeometries([...side, collar].map(plain)), lace: mergeGeometries([...laces, tongue].map(plain)) };
  return _shoe;
}

// ------------------------------------------------------------------ sourcils (poils fins plantés sur l'arcade)
export function browGeometry(F, a, side) {
  const pos = [], nor = []; let h = 7; for (const ch of String(a.name || '')) h = (h * 31 + ch.charCodeAt(0)) % 2147483647; const R = () => { h = (h * 16807) % 2147483647; return h / 2147483647; };
  const thick = a.female ? 0.026 : 0.038 + (h % 7) * 0.002, N = a.female ? 420 : 620, arch = 0.05 + (h % 5) * 0.008, n = new THREE.Vector3(), c = new THREE.Vector3(0, 0.112, 0), dir = new THREE.Vector3(), sd = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const s = R() ** 0.9, x = 0.13 + s * 0.42, y0 = 0.262 + arch * (a.female ? 1 : 0.7) * Math.sin(Math.min(1, s * 1.25) * 2.3) - 0.075 * Math.max(0, s - 0.6), th = thick * (1 - 0.72 * s) * (0.55 + 0.45 * Math.min(1, s * 7));
    const y = y0 + (R() - 0.5) * 2 * th, z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y)), p = F.at(side * x, y, z);
    n.subVectors(p, c).normalize(); const an = (1 - s) * 1.15 - 0.12 + (R() - 0.5) * 0.35 + (y < y0 ? 0.15 : -0.25);
    dir.set(side * Math.cos(an), Math.sin(an), 0); dir.addScaledVector(n, -dir.dot(n)).normalize(); sd.crossVectors(n, dir).multiplyScalar(0.00016 + R() * 0.00013);
    const L = 0.0055 + R() * 0.0035, r = p.clone().addScaledVector(n, 0.0002), m = r.clone().addScaledVector(dir, L * 0.55).addScaledVector(n, 0.0009), e = r.clone().addScaledVector(dir, L).addScaledVector(n, 0.0004);
    const q = [r.clone().add(sd), r.clone().sub(sd), m.clone().add(sd), m.clone().sub(sd), e];
    for (const k of [0, 1, 2, 2, 1, 3, 2, 3, 4]) { pos.push(q[k].x, q[k].y, q[k].z); nor.push(n.x, n.y, n.z); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
