// ============================================================================
//  Morphologie humaine (données MakeHuman, CC0) : chaque joueur est un vrai
//  corps, façonné par des morphologies (sexe, muscle, poids, âge, origine) et
//  des traits de visage tirés de façon stable de son nom.
//
//   shapeOf(a)        -> positions des sommets et articulations pour une apparence
//   sculptHead(...)   -> repère de tête : F.at / F.shell pour cheveux, barbes, casquettes
//   buildBody(av,...) -> peau, vêtements, chaussettes, yeux, dents : maillages « skinnés »
//
//  Espace « corps » : mètres, pieds à y = 0, regard vers +z, gauche du joueur en +x.
//  Les maillages restent en pose A : les matrices inverses des os font le passage
//  vers la pose de repos du squelette du jeu.
// ============================================================================
import * as THREE from 'three';
import DATA from '../assets/models/human.js';

export const L_UP = 0.268, L_FORE = 0.262;         // bras et avant-bras (épaule -> coude -> poignet)
const V3 = THREE.Vector3;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ décodage (une fois)
const bytes = (s) => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
let _d = null;
function data() {
  if (_d) return _d;
  const n = DATA.n, total = n + DATA.joints.length;
  const raw = new Int16Array(bytes(DATA.pos).buffer), pos = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) pos[i] = raw[i] * DATA.scale;
  const dec = (m) => ({ s: m.s, i: m.i ? new Uint16Array(bytes(m.i).buffer) : null, d: new Int8Array(bytes(m.d).buffer) });
  const all = (o) => Object.fromEntries(Object.entries(o).map(([k, m]) => [k, dec(m)]));
  _d = {
    n, total, pos, wi: bytes(DATA.wi), ww: bytes(DATA.ww), J: Object.fromEntries(DATA.joints.map((j, k) => [j, n + k])),
    B: Object.fromEntries(DATA.bones.map((b, k) => [b, k])), bones: DATA.bones, eyeR: DATA.eyeR,
    quads: Object.fromEntries(Object.entries(DATA.quads).map(([k, s]) => [k, new Uint16Array(bytes(s).buffer)])),
    morphs: all(DATA.morphs), expr: all(DATA.expr), hands: all(DATA.hands),
  };
  // masques de zone : amplitude d'une morphologie locale (lèvres, oreilles, paupières)
  const mask = (names) => { const o = new Float32Array(n); for (const nm of names) { const m = _d.morphs[nm] || _d.expr[nm]; const c = m.i ? m.i.length : total; for (let k = 0; k < c; k++) { const i = m.i ? m.i[k] : k; if (i < n) o[i] = Math.max(o[i], Math.hypot(m.d[k * 3], m.d[k * 3 + 1], m.d[k * 3 + 2]) / 127); } } return o; };
  _d.lipMask = mask(['lips+', 'lips-']); _d.earMask = mask(['earMove']); _d.lidMask = mask(['blink']);
  return _d;
}
const addMorph = (out, m, k, n3 = out.length) => {
  if (!m || !k) return;
  const f = m.s * k, d = m.d;
  if (m.i) for (let q = 0; q < m.i.length; q++) { const i = m.i[q] * 3; if (i >= n3) continue; out[i] += d[q * 3] * f; out[i + 1] += d[q * 3 + 1] * f; out[i + 2] += d[q * 3 + 2] * f; }
  else for (let i = 0; i < Math.min(n3, d.length); i++) out[i] += d[i] * f;
};

// ------------------------------------------------------------------ traits d'une personne
const rngOf = (str) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; };

/** Poids des morphologies pour une apparence : corps (carrure, ventre, muscle, sexe) et visage (tiré du nom). */
export function traits(a) {
  const R = rngOf(`${a.name || 'x'}|${a.skin || 0}|${a.hairStyle || ''}|${a.face ?? ''}`);
  for (let i = 0; i < 4; i++) R();
  const w = {}, sgn = (k, amp, bias = 0) => { const v = clamp((R() + R() - 1) * amp * 1.5 + bias, -1, 1); w[k + (v > 0 ? '+' : '-')] = Math.abs(v); };
  const fem = a.female ? 1 : 0, B = a.build ?? 1, BL = a.belly || 0, MU = a.muscle || 0;
  w.female = fem;
  w.muscle = clamp((fem ? 0.1 : 0.22) + MU * 0.55, 0, 1.05);
  w.fat = clamp(BL * 0.78 + Math.max(0, B - 1.1) * 0.8, 0, 1);
  w.thin = clamp((1.0 - B) * 3.2 * (1 - BL), 0, 0.5);
  // teint très foncé : morphologie plus souvent d'origine africaine ; quelques traits asiatiques pour la variété
  const c = new THREE.Color(a.skin ?? 0xeac09a), lum = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
  w.african = clamp((0.36 - lum) * 3.0, 0, 0.85);
  w.asian = R() < 0.16 ? 0.25 + R() * 0.45 : R() * 0.12;
  const grey = a.hair != null && (() => { const h = new THREE.Color(a.hair), hs = h.getHSL({}); return hs.s < 0.12 && hs.l > 0.3; })();
  const age = a.age ?? (grey ? 0.62 + R() * 0.25 : R() * R() * 0.42);
  w.old = age * 0.55 + (fem ? 0 : 0.06); w.headAge = clamp(age * 0.5 + (fem ? 0 : 0.16), 0, 0.7); w.laughLines = 0.25 + age * 0.75; w.eyeBag = (fem ? 0.1 : 0.25) + age * 0.5;
  // forme du visage : une dominante, dosée
  const forms = fem ? ['oval', 'round', 'triangle', 'diamond'] : ['square', 'rect', 'oval', 'invTri', 'diamond', 'round'];
  w[forms[Math.floor(R() * forms.length)]] = 0.3 + R() * 0.5;
  w.headFat = clamp(BL * 0.75 + R() * 0.15, 0, 0.9); w.neckDouble = BL * 0.6; w['neck+'] = clamp(MU * 0.3 + BL * 0.3, 0, 0.7);
  sgn('wide', 0.45); sgn('tall', 0.35);
  sgn('noseVol', 0.55); sgn('noseLen', 0.5); sgn('noseWide', 0.5); sgn('noseOut', 0.5, ((a.nose ?? 1) - 1) * 2.2); sgn('noseTip', 0.5);
  w.noseHump = R() < 0.4 ? R() * 0.7 : 0; w.noseConcave = fem ? R() * 0.4 : R() < 0.2 ? R() * 0.4 : 0; w.noseFlare = R() * 0.4; w.nosePointWide = R() * 0.5;
  sgn('jaw', 0.5, fem ? -0.25 : 0.25); sgn('chinW', 0.5, fem ? -0.2 : 0.15); sgn('chinH', 0.4); sgn('chinOut', 0.4, ((a.chin ?? 1) - 1) * 1.6 + (fem ? 0 : 0.15)); w.cleft = !fem && R() < 0.3 ? R() * 0.8 : 0;
  sgn('cheekBone', 0.5, 0.1); sgn('cheekVol', 0.45, BL * 0.4 - 0.08);
  sgn('mouthW', 0.45); sgn('lips', 0.5, fem ? 0.3 : -0.08); w[R() < 0.5 ? 'mouthUp' : 'mouthDown'] = R() * 0.3;
  sgn('eye', 0.35, fem ? 0.3 : 0.05); w[R() < 0.5 ? 'eyeIn' : 'eyeOut'] = R() * 0.35; sgn('eyeSlant', 0.45); w.foldDown = R() * 0.45; w['eyeH-'] = fem ? 0 : R() * 0.12;
  w['brow+'] = fem ? 0 : R() * 0.6; w.browLow = fem ? 0 : R() * 0.5; w.browAngle = R() * 0.4; sgn('forehead', 0.4); w.temple = R() * 0.4; w.foreheadOut = R() * 0.3;
  sgn('ear', 0.5); w.earWing = R() * 0.6;
  Object.assign(w, a.traits || {});
  return w;
}

/** Sommets (m, espace « corps ») et articulations pour une apparence. */
export function shapeOf(a) {
  const D = data(), P = new Float32Array(D.pos), w = traits(a);
  for (const [k, v] of Object.entries(w)) addMorph(P, D.morphs[k], v);
  addMorph(P, D.hands.relaxR, 1); addMorph(P, D.hands.relaxL, 1);
  const j = (n) => { const i = D.J[n] * 3; return new V3(P[i], P[i + 1], P[i + 2]); };
  const hipY = (j('hipL').y + j('hipR').y) / 2, sole = j('sole').y, s = 0.935 / (hipY - sole), zc = (j('hipL').z + j('hipR').z) / 2 + 0.05;
  for (let i = 0; i < P.length; i += 3) { P[i] *= s; P[i + 1] = (P[i + 1] - sole) * s; P[i + 2] = (P[i + 2] - zc) * s; }
  const J = Object.fromEntries(Object.keys(D.J).map((n) => [n, j(n)]));
  return { P, J, s, w, eyeR: D.eyeR * s };
}

// ------------------------------------------------------------------ subdivision de Catmull-Clark (pochoirs linéaires)
/** Prépare une subdivision : { nv, quads, apply(tableau, composantes) } ; quads : indices par 4 (triangle = dernier répété). */
function catmull(q, nIn) {
  const nf = q.length / 4, E = new Map(), used = new Map(), old = [];
  const loc = (i) => { let k = used.get(i); if (k === undefined) { k = old.length; used.set(i, k); old.push(i); } return k; };
  const F = [];
  for (let f = 0; f < nf; f++) { const v = [q[f * 4], q[f * 4 + 1], q[f * 4 + 2], q[f * 4 + 3]].map(loc); if (v[2] === v[3]) v.pop(); F.push(v); }
  const n = old.length, vf = Array.from({ length: n }, () => []), ve = Array.from({ length: n }, () => []), edges = [];
  const eid = (a, b) => { const k = a < b ? a * n + b : b * n + a; let e = E.get(k); if (e === undefined) { e = edges.length; E.set(k, e); edges.push({ a: Math.min(a, b), b: Math.max(a, b), f: [] }); ve[a].push(e); ve[b].push(e); } return e; };
  const fe = F.map((v, f) => v.map((a, i) => { vf[a].push(f); const e = eid(a, v[(i + 1) % v.length]); edges[e].f.push(f); return e; }));
  const nv = n + edges.length + nf, out = [];
  F.forEach((v, f) => v.forEach((a, i) => { const m = v.length; out.push(a, n + fe[f][i], n + edges.length + f, n + fe[f][(i + m - 1) % m]); }));
  const apply = (src, c, linear = false) => {
    const o = new Float32Array(nv * c), fo = (n + edges.length) * c, eo = n * c;
    for (let f = 0; f < nf; f++) { const v = F[f], k = 1 / v.length; for (const a of v) { const i = old[a] * c; for (let x = 0; x < c; x++) o[fo + f * c + x] += src[i + x] * k; } }
    for (let e = 0; e < edges.length; e++) {
      const { a, b, f } = edges[e], ia = old[a] * c, ib = old[b] * c, w = !linear && f.length === 2;
      for (let x = 0; x < c; x++) { const m = src[ia + x] + src[ib + x]; o[eo + e * c + x] = w ? (m + o[fo + f[0] * c + x] + o[fo + f[1] * c + x]) / 4 : m / 2; }
    }
    for (let v = 0; v < n; v++) {
      const i = old[v] * c, es = ve[v], border = linear ? null : es.filter((e) => edges[e].f.length !== 2);
      if (linear || (border.length && border.length !== 2)) { for (let x = 0; x < c; x++) o[v * c + x] = src[i + x]; continue; }
      if (border.length) { for (let x = 0; x < c; x++) { let s = 0; for (const e of border) { const q2 = edges[e].a === v ? edges[e].b : edges[e].a; s += src[old[q2] * c + x]; } o[v * c + x] = src[i + x] * 0.75 + s * 0.125; } continue; }
      const m = es.length;
      for (let x = 0; x < c; x++) {
        let fs = 0, ms = 0; for (const f of vf[v]) fs += o[fo + f * c + x]; for (const e of es) { const q2 = edges[e].a === v ? edges[e].b : edges[e].a; ms += (src[old[q2] * c + x] + src[i + x]) / 2; }
        o[v * c + x] = (fs / vf[v].length + (2 * ms) / m + (m - 3) * src[i + x]) / m;
      }
    }
    return o;
  };
  return { nv, quads: out, apply, old };
}
/** Même interface sans subdivision (personnages lointains). */
function passthrough(q) {
  const used = new Map(), old = [], out = [];
  for (const i of q) { let k = used.get(i); if (k === undefined) { k = old.length; used.set(i, k); old.push(i); } out.push(k); }
  return { nv: old.length, quads: out, old, apply: (src, c) => { const o = new Float32Array(old.length * c); old.forEach((i, k) => { for (let x = 0; x < c; x++) o[k * c + x] = src[i * c + x]; }); return o; } };
}
const _topo = new Map();
const topo = (part, lod) => { const k = `${part}|${lod}`; if (!_topo.has(k)) { const q = data().quads[part]; _topo.set(k, lod ? catmull(q) : passthrough(q)); } return _topo.get(k); };
/**
 * Deux niveaux de détail dans le même maillage : une subdivision garde les sommets d'origine en tête,
 * il suffit donc d'un second jeu de triangles (la cage) pour dessiner le personnage de loin.
 */
function twoLevels(geo, near, far) { geo.setIndex([...near, ...far]); geo.userData.near = near.length; geo.userData.far = far.length; geo.setDrawRange(0, near.length); }
const triIndex = (q) => { const o = []; for (let i = 0; i < q.length; i += 4) { o.push(q[i], q[i + 1], q[i + 2]); if (q[i + 2] !== q[i + 3] && q[i] !== q[i + 3]) o.push(q[i], q[i + 2], q[i + 3]); } return o; };

/** Poids de peau denses (19 os) -> 4 influences. */
let _dense = null;
function denseWeights() {
  if (_dense) return _dense;
  const D = data(), nb = D.bones.length, o = new Float32Array(D.n * nb);
  for (let i = 0; i < D.n; i++) for (let k = 0; k < 4; k++) o[i * nb + D.wi[i * 4 + k]] += D.ww[i * 4 + k] / 255;
  return (_dense = { nb, w: o });
}
function packSkin(w, nb) {
  const n = w.length / nb, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    let tot = 0;
    for (let k = 0; k < 4; k++) { let b = 0, m = -1; for (let q = 0; q < nb; q++) if (w[i * nb + q] > m) { m = w[i * nb + q]; b = q; } si[i * 4 + k] = b; sw[i * 4 + k] = Math.max(0, m); tot += Math.max(0, m); w[i * nb + b] = -1; }
    for (let k = 0; k < 4; k++) sw[i * 4 + k] /= tot || 1;
  }
  return { si, sw };
}
const _wCache = new WeakMap();
const weightsOf = (T) => { let w = _wCache.get(T); if (!w) { const d = denseWeights(); w = T.apply(d.w, d.nb, true); _wCache.set(T, w); } return w; };
const _skinCache = new Map();
const skinOf = (part, lod) => { const k = `${part}|${lod}`; if (!_skinCache.has(k)) { const { nb, w } = denseWeights(); _skinCache.set(k, packSkin(topo(part, lod).apply(w, nb, true), nb)); } return _skinCache.get(k); };

function geometryOf(pos, index, skin) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skin.si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skin.sw, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** Deltas d'une expression ou d'une pose de main, subdivisés comme la pièce. */
const _morphs = new WeakMap();   // par pièce : les déformations ne dépendent que de la taille du personnage
function morphAttr(T, m, s) {
  let C = _morphs.get(T); if (!C) _morphs.set(T, (C = new Map()));
  let u = C.get(m);
  if (!u) { const D = data(), d = new Float32Array(D.total * 3); addMorph(d, m, 1); u = T.apply(d, 3); C.set(m, u); }
  const o = new Float32Array(u.length); for (let i = 0; i < o.length; i++) o[i] = u[i] * s;
  return new THREE.BufferAttribute(o, 3);
}

// ------------------------------------------------------------------ peau : texture de pores, matériau
let _pore = null;
/** Bruit de peau répétable : relief (r, g) et variations de teinte (b), poils / points (a). */
function poreTexture() {
  if (_pore) return _pore;
  const S = 256, h = new Float32Array(S * S), t = new Float32Array(S * S); let seed = 7;
  const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const blob = (f, x, y, r, k) => { const c = Math.ceil(r); for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) { const d = Math.hypot(i, j) / r; if (d < 1) f[(((y + j) % S + S) % S) * S + (((x + i) % S + S) % S)] += k * (1 - d * d) ** 2; } };
  for (let i = 0; i < 5200; i++) blob(h, R() * S | 0, R() * S | 0, 1.2 + R() * 1.6, -(0.3 + R() * 0.7));
  for (let i = 0; i < 260; i++) blob(h, R() * S | 0, R() * S | 0, 5 + R() * 9, (R() - 0.5) * 0.7);
  for (let i = 0; i < 420; i++) blob(t, R() * S | 0, R() * S | 0, 5 + R() * 22, (R() - 0.5) * 0.5);
  for (let i = 0; i < 500; i++) blob(t, R() * S | 0, R() * S | 0, 1 + R() * 1.6, -R() * 0.5);
  const o = new Uint8Array(S * S * 4), H = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; o[i] = clamp(128 + (H(x - 1, y) - H(x + 1, y)) * 70, 0, 255); o[i + 1] = clamp(128 + (H(x, y - 1) - H(x, y + 1)) * 70, 0, 255); o[i + 2] = clamp(128 + t[y * S + x] * 90, 0, 255); o[i + 3] = 0; }
  // points de barbe : poils ras, inégaux
  for (let k = 0; k < 3400; k++) { const x = R() * S | 0, y = R() * S | 0, v = 120 + R() * 135; for (let q = 0; q < 1 + R() * 2; q++) { const i = (((y + q) % S) * S + ((x + (R() < 0.3 ? q : 0)) % S)) * 4; o[i + 3] = Math.max(o[i + 3], v); } }
  _pore = new THREE.DataTexture(o, S, S, THREE.RGBAFormat); _pore.wrapS = _pore.wrapT = THREE.RepeatWrapping;
  _pore.magFilter = THREE.LinearFilter; _pore.minFilter = THREE.LinearMipmapLinearFilter; _pore.generateMipmaps = true; _pore.anisotropy = 4; _pore.needsUpdate = true;
  return _pore;
}

/**
 * Matériau de peau : pores (projection triplanaire, sans couture), diffusion de la lumière
 * sous la peau (le passage à l'ombre rougit), reflet gras du front et du nez, poils ras.
 */
export function skinMaterial({ hair = 0x2e1c10, head = false, map = null } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: head ? 0.5 : 0.56, specularIntensity: 0.55, sheen: 0.18, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xffc9b0), envMapIntensity: 0.85, map });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPore = { value: poreTexture() }; sh.uniforms.uHair = { value: new THREE.Color(hair) };
    sh.vertexShader = `attribute vec2 aSkin;\nvarying vec2 vSkin; varying vec3 vBind; varying vec3 vBn;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBind = position; vBn = normal; vSkin = aSkin;');
    sh.fragmentShader = `uniform sampler2D uPore; uniform vec3 uHair;\nvarying vec2 vSkin; varying vec3 vBind; varying vec3 vBn;\n${sh.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bw = pow(abs(normalize(vBn)), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
        vec3 bp = vBind * 13.0;
        vec4 pore = texture2D(uPore, bp.zy) * bw.x + texture2D(uPore, bp.xz) * bw.y + texture2D(uPore, bp.xy) * bw.z;
        vec4 fine = texture2D(uPore, bp.zy * 2.3 + 0.37) * bw.x + texture2D(uPore, bp.xz * 2.3 + 0.37) * bw.y + texture2D(uPore, bp.xy * 2.3 + 0.37) * bw.z;
        diffuseColor.rgb *= 1.0 + (pore.b - 0.5) * vec3(0.16, 0.24, 0.26);
        // peaux très claires : gardent leur couleur en plein soleil au lieu de blanchir
        { float lm = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.88, 0.76, 0.71), smoothstep(0.38, 0.72, lm)); }
        // poils ras (barbe de quelques jours, crâne rasé) : fond bleuté + points sombres
        float stub = vSkin.x;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, uHair, 0.55), stub * 0.62);
        diffuseColor.rgb = mix(diffuseColor.rgb, uHair * 0.6, smoothstep(0.68, 0.92, stub) * 0.88);
        diffuseColor.rgb = mix(diffuseColor.rgb, uHair * 0.9, clamp(fine.a * 1.5, 0.0, 1.0) * stub * 0.8);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor - vSkin.y * 0.16 + stub * 0.2 + (0.5 - pore.b) * 0.12, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 pn = (pore.rg - 0.5) * 0.55 + (fine.rg - 0.5) * 0.35; normal = normalize(normal + vec3(pn, 0.0) * ${head ? '0.55' : '0.42'}); }`)
      .replace('#include <lights_physical_pars_fragment>', `${THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'vec3 irradiance = dotNL * directLight.color;',
        `float rawNL = dot( geometryNormal, directLight.direction );
        vec3 irradiance = dotNL * directLight.color;
        // diffusion sous la peau : le rouge pénètre plus loin que le vert et le bleu
        vec3 wrapK = vec3( 0.34, 0.13, 0.07 );
        vec3 sss = max( ( vec3( rawNL ) + wrapK ) / ( 1.0 + wrapK ), 0.0 );
        reflectedLight.directDiffuse += max( sss - dotNL, 0.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor );`)}`);
  };
  m.customProgramCacheKey = () => `skin-${head}`;
  return m;
}

// ------------------------------------------------------------------ analyse de surface : creux et bosses
/** Concavité par sommet (positif = creux) à deux échelles, sur la pièce subdivisée. */
const _nbr = new WeakMap();
function cavity(pos, nrm, quads, n) {
  let nb = _nbr.get(quads);
  if (!nb) { nb = Array.from({ length: n }, () => []); for (let i = 0; i < quads.length; i += 4) for (let k = 0; k < 4; k++) { const a = quads[i + k], b = quads[i + ((k + 1) % 4)]; if (a !== b) { nb[a].push(b); nb[b].push(a); } } _nbr.set(quads, nb); }
  let cur = Float32Array.from(pos); const res = [];
  for (let it = 1; it <= 14; it++) {
    const o = new Float32Array(cur.length);
    for (let i = 0; i < n; i++) { const l = nb[i]; let x = 0, y = 0, z = 0; for (const j of l) { x += cur[j * 3]; y += cur[j * 3 + 1]; z += cur[j * 3 + 2]; } const k = l.length || 1; o[i * 3] = x / k; o[i * 3 + 1] = y / k; o[i * 3 + 2] = z / k; if (!l.length) { o[i * 3] = cur[i * 3]; o[i * 3 + 1] = cur[i * 3 + 1]; o[i * 3 + 2] = cur[i * 3 + 2]; } }
    cur = o;
    if (it === 3 || it === 14) { const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = (cur[i * 3] - pos[i * 3]) * nrm[i * 3] + (cur[i * 3 + 1] - pos[i * 3 + 1]) * nrm[i * 3 + 1] + (cur[i * 3 + 2] - pos[i * 3 + 2]) * nrm[i * 3 + 2]; res.push(c); }
  }
  return res;
}

// ------------------------------------------------------------------ repère de la tête (cheveux, barbe, casquettes)
export const CY = 0.112, HEAD_K = 1.07;
/**
 * F : { at(x,y,z), shell(pred, offset, opts), dir(p) } dans le repère local de l'os de la tête.
 * Les directions sont « canoniques » : yeux, bouche, menton et racine des cheveux tombent
 * toujours aux mêmes coordonnées, quelle que soit la morphologie. Ainsi toutes les coupes
 * et barbes du jeu s'adaptent à chaque visage.
 */
let _dirs = null;
const dirTable = (NU, NV) => {
  if (_dirs) return _dirs; _dirs = new Float64Array((NU + 1) * (NV + 1) * 3);
  for (let iv = 0, k = 0; iv <= NV; iv++) for (let iu = 0; iu <= NU; iu++) { const u = (iu / NU) * Math.PI * 2 - Math.PI, v = (iv / NV) * Math.PI; _dirs[k++] = Math.sin(u) * Math.sin(v); _dirs[k++] = Math.cos(v); _dirs[k++] = Math.cos(u) * Math.sin(v); }
  return _dirs;
};
export function headFrame(S) {
  const D = data(), { P, J } = S, eyeY = (J.eyeL.y + J.eyeR.y) / 2;
  const hq = D.quads.head, near = [];
  let zf = -1, zb = 9, top = 0, chinY = 9;
  const seen = new Uint8Array(D.n);
  for (const i of hq) if (!seen[i]) { seen[i] = 1; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y > eyeY + 0.03) { zf = Math.max(zf, z); zb = Math.min(zb, z); top = Math.max(top, y); } near.push(i); if (Math.abs(x) < 0.008 && z > J.eyeL.z - 0.02 && y > eyeY - 0.17) chinY = Math.min(chinY, y); }
  // bouche : centre des lèvres ; base du nez : point le plus avancé un peu plus haut
  let my = 0, mw = 0; for (const i of near) { const k = D.lipMask[i]; if (k > 0.35 && P[i * 3 + 2] > J.eyeL.z - 0.03) { my += P[i * 3 + 1] * k; mw += k; } } my /= mw || 1;
  const C = new V3(0, eyeY - 0.010, zf * 0.47 + zb * 0.53);
  const toLocal = (x, y, z) => new V3((x - C.x) / HEAD_K, (y - C.y) / HEAD_K + CY, (z - C.z) / HEAD_K);
  // correspondance verticale (sinus d'élévation réel -> canonique) relevée sur le visage
  const elev = (y, z) => { const dy = y - C.y, dz = z - C.z; return dy / Math.hypot(dy, dz); };
  const faceZ = J.eyeL.z + 0.012;
  const A = [[-1, -1], [elev(chinY + 0.004, faceZ + 0.005), -0.86], [elev(my, faceZ + 0.012), -0.437], [elev(eyeY - 0.045, faceZ + 0.02), -0.255], [elev(eyeY, faceZ), 0.11], [elev(eyeY + 0.022, faceZ + 0.008), 0.3], [elev(eyeY + (top - eyeY) * 0.62, zf - 0.012), 0.62], [1, 1]];
  for (let k = 1; k < A.length; k++) if (A[k][0] <= A[k - 1][0]) A[k][0] = A[k - 1][0] + 0.02;
  const map = (v, i, o) => { for (let k = 1; k < A.length; k++) if (v <= A[k][i] || k === A.length - 1) { const t = (v - A[k - 1][i]) / (A[k][i] - A[k - 1][i]); return A[k - 1][o] + (A[k][o] - A[k - 1][o]) * t; } return v; };
  const warp = (d, i, o) => { const w = smooth(-0.5, 0.35, d.z), y = clamp(d.y + (map(d.y, i, o) - d.y) * w, -1, 1), h = Math.hypot(d.x, d.z) || 1e-6, k = Math.sqrt(Math.max(0, 1 - y * y)) / h; return new V3(d.x * k, y, d.z * k); };
  const canon = (d) => warp(d, 0, 1), real = (d) => warp(d, 1, 0);

  // carte des rayons (sans les oreilles ni l'intérieur de la bouche) sur une grille de directions
  const NU = 128, NV = 96, rad = new Float32Array((NU + 1) * (NV + 1)), L = new Float32Array(D.n * 3);
  for (const i of near) { const p = toLocal(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); L[i * 3] = p.x; L[i * 3 + 1] = p.y - CY; L[i * 3 + 2] = p.z; }
  const a = new V3(), b = new V3(), c = new V3(), ab = new V3(), ac = new V3(), pv = new V3(), dir = new V3(), qv = new V3(), tv = new V3();
  const DT = dirTable(NU, NV), dirOf = (iu, iv, o) => { const k = (iv * (NU + 1) + iu) * 3; return o.set(DT[k], DT[k + 1], DT[k + 2]); };   // u = 0,5 : visage ; couture derrière
  const { nb, w: dw } = denseWeights(), headW = {}; for (const i of near) headW[i] = dw[i * nb + D.B.head];      // sans le cou ni les épaules
  const cast = (ia, ib, ic) => {
    a.fromArray(L, ia * 3); b.fromArray(L, ib * 3); c.fromArray(L, ic * 3);
    let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
    for (const p of [a, b, c]) { const r = p.length(), v = Math.acos(clamp(p.y / r, -1, 1)) / Math.PI, u = Math.atan2(p.x, p.z) / (Math.PI * 2) + 0.5; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const polar = v0 < 0.06, wrapU = u1 - u0 > 0.5;
    const cols = polar || wrapU ? [[0, NU]] : [[Math.floor(u0 * NU), Math.ceil(u1 * NU)]];
    ab.subVectors(b, a); ac.subVectors(c, a);
    for (const [c0, c1] of cols) for (let iv = Math.max(0, Math.floor(v0 * NV) - (polar ? 4 : 0)); iv <= Math.min(NV, Math.ceil(v1 * NV)); iv++) for (let iu = Math.max(0, c0); iu <= Math.min(NU, c1); iu++) {
      if (wrapU && !polar && iu > NU * 0.3 && iu < NU * 0.7) continue;
      dirOf(iu, iv, dir); pv.crossVectors(dir, ac); const det = ab.dot(pv); if (Math.abs(det) < 1e-12) continue;
      tv.copy(a).negate(); const uu = tv.dot(pv) / det; if (uu < -0.001 || uu > 1.001) continue;
      qv.crossVectors(tv, ab); const vv = dir.dot(qv) / det; if (vv < -0.001 || uu + vv > 1.002) continue;
      const t = ac.dot(qv) / det, k = iv * (NU + 1) + iu; if (t > rad[k] && t < 0.2) rad[k] = t;
    }
  };
  for (let i = 0; i < hq.length; i += 4) { const q = [hq[i], hq[i + 1], hq[i + 2], hq[i + 3]]; if (q.some((v) => D.earMask[v] > 0.55)) continue; if (q.some((v) => headW[v] < 0.55)) continue; cast(q[0], q[1], q[2]); if (q[2] !== q[3]) cast(q[0], q[2], q[3]); }
  // trous (oreilles, yeux, bas du cou) : comblés par diffusion
  { const W = NU + 1, hole = rad.map((r) => (r < 0.03 ? 1 : 0)); let mean = 0, m = 0; rad.forEach((r) => { if (r >= 0.03) { mean += r; m++; } }); mean /= m; for (let k = 0; k < rad.length; k++) if (hole[k]) rad[k] = mean;
    const hs = []; for (let k = 0; k < rad.length; k++) if (hole[k]) hs.push(k);
    for (let it = 0; it < 260; it++) for (const k of hs) { const v = (k / W) | 0, u2 = k - v * W, l = u2 ? k - 1 : k + NU - 1, r = u2 < NU ? k + 1 : k - NU + 1, up = v ? k - W : k, dn = v < NV ? k + W : k; rad[k] += ((rad[l] + rad[r] + rad[up] + rad[dn]) / 4 - rad[k]) * 1.7; } }
  const radius = (d) => { const u = clamp((Math.atan2(d.x, d.z) / (Math.PI * 2) + 0.5) * NU, 0, NU - 1e-4), v = clamp(Math.acos(clamp(d.y, -1, 1)) / Math.PI * NV, 0, NV - 1e-4), i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * (NU + 1) + i; return (rad[k] * (1 - fu) + rad[k + 1] * fu) * (1 - fv) + (rad[k + NU + 1] * (1 - fu) + rad[k + NU + 2] * fu) * fv; };
  const surf = (d) => { const r = real(d), q = radius(r); return new V3(r.x * q, r.y * q + CY, r.z * q); };

  // coques : sphère canonique plaquée sur la tête
  let base = null, bp = null; const dirs = [];
  const sphere = () => {
  base = new THREE.SphereGeometry(1, 128, 96); bp = base.attributes.position;
  for (let i = 0; i < bp.count; i++) { const d = new V3().fromBufferAttribute(bp, i).normalize(); dirs.push(d); const s = surf(d); bp.setXYZ(i, s.x, s.y, s.z); }
  base.computeVertexNormals();
  { // recolle les normales de la couture
    const nn = base.attributes.normal; for (let v = 0; v <= 96; v++) { const i = v * 129, j = i + 128, x = nn.getX(i) + nn.getX(j), y = nn.getY(i) + nn.getY(j), z = nn.getZ(i) + nn.getZ(j), l = Math.hypot(x, y, z) || 1; nn.setXYZ(i, x / l, y / l, z / l); nn.setXYZ(j, x / l, y / l, z / l); } }
  };
  const jit = [[0.07, 0, 0], [-0.07, 0, 0], [0, 0.07, 0], [0, -0.07, 0], [0, 0, 0.07], [0, 0, -0.07], [0.05, 0.05, 0], [-0.05, -0.05, 0]], qd = new V3();
  const frac = (pred, d, k = 1) => { let n = pred(d) ? 1 : 0; for (const [x, y, z] of jit) if (pred(qd.set(d.x + x * k, d.y + y * k, d.z + z * k).normalize())) n++; return n / (jit.length + 1); };
  const shell = (pred, offset, { lift = 0, topBoost = 0, soft = true, offFn = null } = {}) => {
    if (!base) sphere();
    const n = bp.count, p2 = new Float32Array(n * 3), nn = base.attributes.normal, idx = base.index.array, keep = [], inn = dirs.map((d) => pred(d));
    for (let i = 0; i < n; i++) {
      const d = dirs[i]; let off = offset + topBoost * Math.max(0, d.y) ** 2 + lift * Math.max(0, d.z) * Math.max(0, d.y);
      if (offFn) off += offFn(d); if (soft) { const f = frac(pred, d); off *= f * f; }
      p2[i * 3] = bp.getX(i) + nn.getX(i) * off; p2[i * 3 + 1] = bp.getY(i) + nn.getY(i) * off; p2[i * 3 + 2] = bp.getZ(i) + nn.getZ(i) * off;
    }
    for (let t = 0; t < idx.length; t += 3) if (inn[idx[t]] && inn[idx[t + 1]] && inn[idx[t + 2]]) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p2, 3)); g.setAttribute('uv', base.attributes.uv.clone()); g.setIndex(keep.length ? keep : [0, 0, 0]); g.computeVertexNormals();
    return g;
  };
  // rayon de la tête dans une direction réelle (pour garder les mèches hors du crâne)
  return { C, near: radius, at: (x, y, z) => surf(new V3(x, y, z).normalize()), shell, frac, dir: (x, y, z) => { const p = toLocal(x, y, z); p.y -= CY; return canon(p.normalize()); }, toLocal, eyeY, mouthY: my, chinY };
}

// ------------------------------------------------------------------ peinture de la peau
function paintHead(S, F, a, T, pos, nrm, ZONES) {
  const D = data(), n = T.nv, col = new Float32Array(n * 3), sk = new Float32Array(n * 2);
  const [c1, c2] = cavity(pos, nrm, T.quads, n), lip = T.apply(D.lipMask, 1), lid = T.apply(D.lidMask, 1), ear = T.apply(D.earMask, 1);
  const skin = new THREE.Color(a.skin), dark = 1 - clamp(0.3 * skin.r + 0.59 * skin.g + 0.11 * skin.b, 0, 1);
  const red = skin.clone().lerp(new THREE.Color(0xc4483a), 0.3), lipC = skin.clone().multiplyScalar(0.8).lerp(new THREE.Color(a.female ? 0xb23a4a : 0xa8483f), a.female ? 0.5 : 0.36), deep = skin.clone().multiply(new THREE.Color(0.5, 0.3, 0.25));
  const pale = skin.clone().lerp(new THREE.Color(0xfff0dc), 0.12), t = new THREE.Color(), eyes = [S.J.eyeL, S.J.eyeR], { eyeY, mouthY } = F, ez = S.J.eyeL.z;
  const bald = a.hairStyle === 'bald', shaved = a.hairStyle === 'shaved', bz = a.hairStyle === 'buzz';
  const beardK = !a.beard || a.beard === 'none' ? (a.female ? 0 : 0.2) : { stubble: 0.75, short: 0.8, beard: 0.7, full: 0.8 }[a.beard] ?? 0.42;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], face = smooth(ez - 0.075, ez - 0.02, z);
    const g = (cx, cy, r, k = 1) => Math.exp(-(((Math.abs(x) - cx) / r) ** 2 + ((y - cy) / (r * k)) ** 2)) * face;
    t.copy(skin);
    // carnation : front et tempes plus clairs, nez, joues et oreilles plus rouges, tour de bouche plus terne
    t.lerp(pale, 0.5 * smooth(eyeY + 0.03, eyeY + 0.07, y) * face);
    t.lerp(red, clamp(0.34 * g(0.036, eyeY - 0.034, 0.022) + 0.4 * g(0, eyeY - 0.042, 0.014) + 0.5 * smooth(0.7, 1, ear[i]) + 0.12 * g(0, F.chinY + 0.014, 0.018), 0, 0.6));
    // paupières et cernes
    t.lerp(deep, 0.16 * smooth(0.25, 0.8, lid[i]));
    for (const e of eyes) { const dx = (x - e.x) / 0.02, dy = (y - (e.y - 0.0165)) / 0.007; t.lerp(deep, (0.12 + (S.w.eyeBag || 0) * 0.14) * Math.exp(-dx * dx - dy * dy) * face); }
    // creux assombris (ailes du nez, sillons, oreilles, sous la lèvre), arêtes éclaircies
    const cav = clamp(c1[i] * 700, -0.35, 1) * 0.42 + clamp(c2[i] * 170, -0.4, 1) * 0.5;
    if (cav > 0) t.lerp(deep, clamp(cav, 0, 0.72)); else t.lerp(pale, clamp(-cav * 0.45, 0, 0.2));
    // lèvres
    const L = Math.max(smooth(0.3, 0.62, lip[i]) * smooth(0.026, 0.02, Math.abs(x)), smooth(0.0065, 0.004, Math.abs(y - mouthY)) * smooth(0.027, 0.022, Math.abs(x))) * smooth(ez - 0.03, ez - 0.012, z);
    t.lerp(lipC, L * 0.85); if (Math.abs(y - mouthY) < 0.0025) t.multiplyScalar(1 - 0.35 * L);
    // intérieur de la bouche et du nez
    if (z < ez - 0.02 && Math.abs(x) < 0.024 && y > mouthY - 0.016 && y < eyeY - 0.02) t.set(0x4a1512);
    col[i * 3] = t.r; col[i * 3 + 1] = t.g; col[i * 3 + 2] = t.b;
    // poils ras : barbe et cuir chevelu, bords fondus
    const d = F.dir(x, y, z); let st = 0;
    if (y > F.chinY - 0.05 && ear[i] < 0.7) {
      if (beardK && L < 0.4 && y < eyeY) { const zn = a.beard && ZONES[a.beard === 'vandyke' ? 'goatee' : a.beard] ; st = Math.max(st, F.frac(ZONES.beard, d, 1.1) * beardK * (1 - L)); if (zn && a.beard !== 'beard') st = Math.max(st, F.frac(zn, d) * 0.9); if (!a.female) st = Math.max(st, beardK * F.frac(ZONES.moustache, d)); }
      if (y > eyeY - 0.02 || z < ez - 0.08) { const s2 = F.frac(bald ? ZONES.scalp : ZONES.scalp, d, 1.2); st = Math.max(st, s2 * (bald ? 0.12 : shaved ? 0.55 : bz ? 0.95 : 0.9)); }
    }
    sk[i * 2] = st * (1 - L);
    // zone grasse : front, nez, pommettes, lèvres
    sk[i * 2 + 1] = clamp(0.8 * g(0, eyeY - 0.03, 0.016, 1.8) + 0.7 * g(0, eyeY + 0.05, 0.035, 0.8) + 0.4 * g(0.04, eyeY - 0.022, 0.016) + L * 1.1 - dark * 0.1, 0, 1);
  }
  return { col, sk };
}
function paintLimbs(a, pos, nrm, T) {
  const n = T.nv, col = new Float32Array(n * 3), sk = new Float32Array(n * 2), D = data(), { nb } = denseWeights();
  const skin = new THREE.Color(a.skin), red = skin.clone().lerp(new THREE.Color(0xc4483a), 0.24), deep = skin.clone().multiply(new THREE.Color(0.62, 0.42, 0.36)), t = new THREE.Color();
  const [c1, c2] = cavity(pos, nrm, T.quads, n), w = T.apply(denseWeights().w, nb, true), hL = D.B.lHand, hR = D.B.rHand;
  for (let i = 0; i < n; i++) {
    t.copy(skin); const hand = w[i * nb + hL] + w[i * nb + hR];
    t.lerp(red, hand * 0.35);
    const cav = clamp(c1[i] * 500, -0.3, 1) * 0.3 + clamp(c2[i] * 110, -0.4, 1) * 0.42; if (cav > 0) t.lerp(deep, Math.min(0.55, cav)); else t.multiplyScalar(1 - cav * 0.08);
    col[i * 3] = t.r; col[i * 3 + 1] = t.g; col[i * 3 + 2] = t.b;
  }
  return { col, sk };
}

// ------------------------------------------------------------------ yeux
const _eyes = new Map();
function eyeTexture(iris) {
  if (_eyes.has(iris)) return _eyes.get(iris);
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), M = S / 2; let seed = iris % 9973 + 3; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // projection : centre = pupille, bord = arrière du globe
  const gr = g.createRadialGradient(M, M, 10, M, M, M); gr.addColorStop(0, '#f1ebe4'); gr.addColorStop(0.5, '#ece2d9'); gr.addColorStop(0.75, '#dcb8a8'); gr.addColorStop(1, '#b06a5a'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 46; k++) { const an = R() * 6.283, r0 = M * (0.55 + R() * 0.1); let x = M + Math.cos(an) * M, y = M + Math.sin(an) * M; g.strokeStyle = `rgba(190,60,50,${0.12 + R() * 0.2})`; g.lineWidth = 0.5 + R() * 0.8; g.beginPath(); g.moveTo(x, y); for (let q = 1; q < 6; q++) { const r = M + (r0 - M) * (q / 5), b = an + (R() - 0.5) * 0.12; g.lineTo(M + Math.cos(b) * r, M + Math.sin(b) * r); } g.stroke(); }
  const ir = new THREE.Color(iris), Ri = M * 0.345, css = (k, l = 0) => { const q = ir.clone().multiplyScalar(k).lerp(new THREE.Color(0xffffff), l); return `#${q.getHexString()}`; };
  const ig = g.createRadialGradient(M, M, Ri * 0.3, M, M, Ri); ig.addColorStop(0, css(0.75)); ig.addColorStop(0.45, css(1.55, 0.08)); ig.addColorStop(0.82, css(1.0)); ig.addColorStop(1, css(0.28)); g.fillStyle = ig; g.beginPath(); g.arc(M, M, Ri, 0, 7); g.fill();
  for (let k = 0; k < 170; k++) { const an = R() * 6.283, r0 = Ri * (0.36 + R() * 0.15), r1 = Ri * (0.6 + R() * 0.36); g.strokeStyle = R() < 0.55 ? `rgba(255,235,200,${0.08 + R() * 0.2})` : `rgba(10,5,0,${0.1 + R() * 0.25})`; g.lineWidth = 0.6 + R(); g.beginPath(); g.moveTo(M + Math.cos(an) * r0, M + Math.sin(an) * r0); g.lineTo(M + Math.cos(an + 0.05) * r1, M + Math.sin(an + 0.05) * r1); g.stroke(); }
  g.strokeStyle = 'rgba(20,14,12,0.55)'; g.lineWidth = 3; g.beginPath(); g.arc(M, M, Ri, 0, 7); g.stroke();
  g.fillStyle = '#050404'; g.beginPath(); g.arc(M, M, Ri * 0.4, 0, 7); g.fill();
  // ombre portée de la paupière supérieure
  const sh = g.createLinearGradient(0, M - Ri * 1.5, 0, M + Ri * 0.2); sh.addColorStop(0, 'rgba(40,18,14,0.75)'); sh.addColorStop(1, 'rgba(40,18,14,0)'); g.fillStyle = sh; g.fillRect(0, 0, S, S);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; _eyes.set(iris, tx); return tx;
}
let _eyeGeo = null;
function eyeGeometry() {
  if (_eyeGeo) return _eyeGeo;
  const g = new THREE.SphereGeometry(1, 28, 20), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), an = Math.acos(clamp(z, -1, 1)) / Math.PI, r = Math.hypot(x, y) || 1; uv.setXY(i, 0.5 + (x / r) * an * 0.98, 0.5 + (y / r) * an * 0.98); const bulge = 1 + 0.07 * smooth(0.86, 0.97, z); p.setXYZ(i, x * bulge, y * bulge, z * bulge); }
  g.computeVertexNormals(); return (_eyeGeo = g);
}

// ------------------------------------------------------------------ vêtements coupés sur le corps
/** Coupe des triangles par un champ scalaire (on garde f < 0), bord net ; renvoie { idx, mix } (sommets créés). */
function clip(index, f, n) {
  const idx = [], mix = [], cutE = new Map(), rim = [];
  const cut = (a, b) => { const k = a < b ? `${a}_${b}` : `${b}_${a}`; let v = cutE.get(k); if (v === undefined) { v = n + mix.length; const t = f[a] / (f[a] - f[b]); mix.push([a, b, t]); cutE.set(k, v); } return v; };
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]], s = t.map((v) => f[v] < 0), c = s.filter(Boolean).length;
    if (c === 3) idx.push(...t);
    else if (c === 1) { const k = s.indexOf(true), a = t[k], p = cut(a, t[(k + 1) % 3]), q = cut(a, t[(k + 2) % 3]); idx.push(a, p, q); rim.push([p, q]); }
    else if (c === 2) { const k = s.indexOf(false), a = t[(k + 1) % 3], b = t[(k + 2) % 3], p = cut(t[k], a), q = cut(b, t[k]); idx.push(a, b, q, a, q, p); rim.push([q, p]); }
  }
  return { idx, mix, rim };
}
const extend = (arr, c, mix) => { const n = arr.length / c, o = new Float32Array(arr.length + mix.length * c); o.set(arr); mix.forEach(([a, b, t], k) => { for (let x = 0; x < c; x++) o[(n + k) * c + x] = arr[a * c + x] * (1 - t) + arr[b * c + x] * t; }); return o; };

/** Relief de plis (répétable) partagé par tous les tissus. */
let _folds = null;
function foldNormal() {
  if (_folds) return _folds;
  const S = 256, h = new Float32Array(S * S); let seed = 19; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // longues ondulations orientées, qui se croisent
  for (let k = 0; k < 90; k++) { const x0 = R() * S, y0 = R() * S, an = (R() - 0.5) * 1.5 + (R() < 0.3 ? 1.2 : 0), len = 30 + R() * 90, w = 5 + R() * 12, amp = (R() < 0.5 ? -1 : 1) * (0.4 + R()); const steps = Math.ceil(len / 2); let x = x0, y = y0, b = an; for (let s = 0; s < steps; s++) { b += (R() - 0.5) * 0.14; x += Math.cos(b) * 2; y += Math.sin(b) * 2; const e = Math.sin((s / steps) * Math.PI) * amp * 0.11, c = Math.ceil(w); for (let j = -c; j <= c; j += 1) for (let i = -c; i <= c; i += 1) { const d2 = (i * i + j * j) / (w * w); if (d2 < 1) h[(((y + j | 0) % S + S) % S) * S + (((x + i | 0) % S + S) % S)] += e * (1 - d2) ** 2; } } }
  const o = new Uint8Array(S * S * 4), H = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const nx = (H(x - 2, y) - H(x + 2, y)) * 0.55, ny = (H(x, y - 2) - H(x, y + 2)) * 0.55, l = Math.hypot(nx, ny, 1), i = (y * S + x) * 4; o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255; }
  _folds = new THREE.DataTexture(o, S, S); _folds.wrapS = _folds.wrapT = THREE.RepeatWrapping; _folds.magFilter = THREE.LinearFilter; _folds.minFilter = THREE.LinearMipmapLinearFilter; _folds.generateMipmaps = true; _folds.needsUpdate = true;
  return _folds;
}
let _weave = null;
function weaveNormal() {
  if (_weave) return _weave;
  const S = 64, o = new Uint8Array(S * S * 4), H = (x, y) => { const a = ((x % 8) + 8) % 8, b = ((y % 8) + 8) % 8, k = ((Math.floor(x / 8) + Math.floor(y / 8)) % 2 + 2) % 2; return k ? Math.sin((a / 8) * Math.PI) : Math.sin((b / 8) * Math.PI); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const nx = (H(x - 1, y) - H(x + 1, y)) * 0.6, ny = (H(x, y - 1) - H(x, y + 1)) * 0.6, l = Math.hypot(nx, ny, 1), i = (y * S + x) * 4; o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255; }
  _weave = new THREE.DataTexture(o, S, S); _weave.wrapS = _weave.wrapT = THREE.RepeatWrapping; _weave.magFilter = THREE.LinearFilter; _weave.minFilter = THREE.LinearMipmapLinearFilter; _weave.generateMipmaps = true; _weave.needsUpdate = true; return _weave;
}
/** Tissu : plis larges + maille fine, voile doux sur les bords ; wind : léger flottement. */
export function clothMaterial(color, { map = null, metal = false, folds = 1, rough = 0.86 } = {}) {
  const m = metal ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0.75, clearcoat: 0.3 }) : new THREE.MeshPhysicalMaterial({ color, map, roughness: rough, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5), envMapIntensity: 0.7 });
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFold = { value: foldNormal() }; sh.uniforms.uWeave = { value: weaveNormal() };
    sh.vertexShader = `varying vec3 vBind; varying vec3 vBn;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBind = position; vBn = normal;');
    sh.fragmentShader = `uniform sampler2D uFold; uniform sampler2D uWeave;\nvarying vec3 vBind; varying vec3 vBn;\n${sh.fragmentShader}`.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 bw = pow(abs(normalize(vBn)), vec3(3.0)); bw /= bw.x + bw.y + bw.z;
        vec2 fd = (texture2D(uFold, vBind.zy * vec2(2.1, 1.7)).rg * bw.x + texture2D(uFold, vBind.xz * 2.0).rg * bw.y + texture2D(uFold, vBind.xy * vec2(2.1, 1.7) + 0.31).rg * bw.z) - 0.5;
        vec2 wv = (texture2D(uWeave, vBind.zy * 62.0).rg * bw.x + texture2D(uWeave, vBind.xz * 62.0).rg * bw.y + texture2D(uWeave, vBind.xy * 62.0).rg * bw.z) - 0.5;
        normal = normalize(normal + vec3(fd * ${(1.5 * folds).toFixed(2)} + wv * 0.22, 0.0)); }`);
  };
  m.customProgramCacheKey = () => `cloth-${folds}`;
  return m;
}

/**
 * Vêtement : pièce de la combinaison MakeHuman, gonflée, lissée, coupée net aux ourlets
 * (avec épaisseur), dépliée en cylindre pour y imprimer le maillot.
 *  keep(v) : champ < 0 = gardé ; off(v) : décollement (m) ; uv(v) : [u, v]
 */
function garment(S, part, lod, { keep, off, uv, split = null, smoothIt = 4, hem = 0.012 }) {
  const T = topo(part, lod), { nb } = denseWeights(), src = T.apply(S.P, 3), n = T.nv, W = weightsOf(T);
  let index = triIndex(T.quads);
  const info = (i) => ({ i, p: new V3(src[i * 3], src[i * 3 + 1], src[i * 3 + 2]), w: (b) => W[i * nb + data().B[b]] });
  const f = new Float32Array(n), F2 = new Float32Array(n), pos = Float32Array.from(src);
  // lissage : le tissu ne suit pas chaque relief du corps
  const nbr = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < T.quads.length; i += 4) for (let k = 0; k < 4; k++) { const a = T.quads[i + k], b = T.quads[i + ((k + 1) % 4)]; if (a !== b) { nbr[a].add(b); nbr[b].add(a); } }
  const lap = (it, k0) => { for (let t = 0; t < it; t++) { const c = Float32Array.from(pos); for (let i = 0; i < n; i++) { const l = nbr[i]; if (l.size < 3) continue; let x = 0, y = 0, z = 0; for (const j of l) { x += c[j * 3]; y += c[j * 3 + 1]; z += c[j * 3 + 2]; } const m = l.size; pos[i * 3] += (x / m - c[i * 3]) * k0; pos[i * 3 + 1] += (y / m - c[i * 3 + 1]) * k0; pos[i * 3 + 2] += (z / m - c[i * 3 + 2]) * k0; } } };
  const tmp = new THREE.BufferGeometry(); tmp.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tmp.setIndex(index); tmp.computeVertexNormals();
  const nr = tmp.attributes.normal.array;
  for (let i = 0; i < n; i++) { const v = info(i); F2[i] = off(v); pos[i * 3] += nr[i * 3] * F2[i]; pos[i * 3 + 1] += nr[i * 3 + 1] * F2[i]; pos[i * 3 + 2] += nr[i * 3 + 2] * F2[i]; }
  lap(smoothIt, 0.5);
  // garantie : jamais sous la peau
  for (let i = 0; i < n; i++) { const dx = pos[i * 3] - src[i * 3], dy = pos[i * 3 + 1] - src[i * 3 + 1], dz = pos[i * 3 + 2] - src[i * 3 + 2], d = dx * nr[i * 3] + dy * nr[i * 3 + 1] + dz * nr[i * 3 + 2], m = Math.min(0.006, F2[i] * 0.7); if (d < m) for (let x = 0; x < 3; x++) pos[i * 3 + x] += nr[i * 3 + x] * (m - d); }
  // coupe sur la position finale du tissu : ourlets bien droits
  for (let i = 0; i < n; i++) { const v = info(i); v.p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); f[i] = keep(v); }
  const C = clip(index, f, n);
  let P = extend(pos, 3, C.mix), w2 = extend(W, nb, C.mix), S2 = extend(src, 3, C.mix);
  // bord lissé : pas de dents de scie le long des triangles
  { const nx = new Map(), ad = (a, b) => { if (!nx.has(a)) nx.set(a, []); nx.get(a).push(b); }; for (const [a, b] of C.rim) { ad(a, b); ad(b, a); }
    for (let t = 0; t < 6; t++) { const q = []; for (const [v, l] of nx) if (l.length === 2) q.push([v, ...[0, 1, 2].map((x) => P[v * 3 + x] * 0.4 + (P[l[0] * 3 + x] + P[l[1] * 3 + x]) * 0.3)]); for (const [v, x, y, z] of q) { P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; } } }
  const loops = [];
  { const nx = new Map(C.rim), seen2 = new Set(); for (const a0 of nx.keys()) { if (seen2.has(a0)) continue; const l = []; let v = a0; while (v !== undefined && !seen2.has(v)) { seen2.add(v); l.push(v); v = nx.get(v); } if (l.length > 8) loops.push(l.map((q) => ({ p: new V3(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]), w: w2.slice(q * nb, q * nb + nb) }))); } }
  // ourlet : le bord rentre vers l'intérieur (épaisseur du tissu)
  const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.BufferAttribute(P, 3)); g0.setIndex(C.idx); g0.computeVertexNormals();
  const N0 = g0.attributes.normal.array, inner = new Map(), extra = [], idx = C.idx.slice();
  const inn = (v) => { let k = inner.get(v); if (k === undefined) { k = P.length / 3 + extra.length; inner.set(v, k); extra.push(v); } return k; };
  for (const [a, b] of C.rim) { const c = inn(a), d = inn(b); idx.push(b, a, c, b, c, d); }
  const P3 = new Float32Array(P.length + extra.length * 3), W3 = new Float32Array(w2.length + extra.length * nb), S3 = new Float32Array(S2.length + extra.length * 3); P3.set(P); W3.set(w2); S3.set(S2);
  extra.forEach((v, k) => { const o = P.length / 3 + k; for (let x = 0; x < 3; x++) { P3[o * 3 + x] = P[v * 3 + x] - N0[v * 3 + x] * hem; S3[o * 3 + x] = S2[v * 3 + x]; } for (let x = 0; x < nb; x++) W3[o * nb + x] = w2[v * nb + x]; });
  // normales lisses calculées avant la séparation manche / torse (la couture reste invisible)
  const g1 = new THREE.BufferGeometry(); g1.setAttribute('position', new THREE.BufferAttribute(P3, 3)); g1.setIndex(idx); g1.computeVertexNormals();
  let PA = P3, WA = W3, SA = S3, NA = g1.attributes.normal.array, idA = idx, cut = idx.length;
  const at = (i, PP, SS, WW) => ({ i, p: new V3(SS[i * 3], SS[i * 3 + 1], SS[i * 3 + 2]), q: new V3(PP[i * 3], PP[i * 3 + 1], PP[i * 3 + 2]), w: (b) => WW[i * nb + data().B[b]] });
  if (split) {
    const m = P3.length / 3, sf = new Float32Array(m); for (let i = 0; i < m; i++) sf[i] = split(at(i, P3, S3, W3));
    const A = clip(idx, sf, m), B = clip(idx, sf.map((v) => -v), m + A.mix.length), mix = [...A.mix, ...B.mix];
    PA = extend(P3, 3, mix); WA = extend(W3, nb, mix); SA = extend(S3, 3, mix); NA = extend(NA, 3, mix); idA = [...A.idx, ...B.idx]; cut = A.idx.length;
  }
  const skin = packSkin(Float32Array.from(WA), nb), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(PA, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(NA, 3)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(skin.si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(skin.sw, 4)); geo.setIndex(idA);
  // dépliage : coordonnées par coin (couture dans le dos ou sur le flanc réparée triangle par triangle)
  const out = geo.toNonIndexed(), m = idA.length, UV = new Float32Array(m * 2);
  for (let t = 0; t < m; t += 3) {
    const vs = [idA[t], idA[t + 1], idA[t + 2]].map((i) => at(i, PA, SA, WA));
    const uvs = uv(vs, t < cut); const mx = Math.max(...uvs.map((q) => q[0])); uvs.forEach((q, k) => { UV[(t + k) * 2] = mx - q[0] > 0.5 ? q[0] + 1 : q[0]; UV[(t + k) * 2 + 1] = q[1]; });
  }
  out.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  out.userData.loops = loops;
  return out;
}

/** Bord-côte : bourrelet régulier cousu le long d'un ourlet (col, bas de manche). */
function rib(loop, r, flat = 1.5) {
  let pts = loop; const nb = loop[0].w.length, N = 72, len = [0]; for (let i = 0; i < pts.length; i++) len.push(len[i] + pts[i].p.distanceTo(pts[(i + 1) % pts.length].p));
  const T = len[pts.length], out = []; for (let k = 0, i = 0; k < N; k++) { const s = (k / N) * T; while (len[i + 1] < s) i++; const t = (s - len[i]) / (len[i + 1] - len[i] || 1), a = pts[i], b = pts[(i + 1) % pts.length]; out.push({ p: a.p.clone().lerp(b.p, t), w: a.w.map((v, q) => v * (1 - t) + b.w[q] * t) }); }
  for (let t = 0; t < 8; t++) { const c = out.map((q) => q.p.clone()); out.forEach((q, i) => q.p.multiplyScalar(0.4).addScaledVector(c[(i + 1) % N], 0.3).addScaledVector(c[(i + N - 1) % N], 0.3)); }
  const c = new V3(); out.forEach((q) => c.addScaledVector(q.p, 1 / N)); const M = 8, pos = new Float32Array(N * M * 3), W = new Float32Array(N * M * nb), idx = [], tg = new V3(), rd = new V3(), up = new V3();
  out.forEach((q, i) => { tg.subVectors(out[(i + 1) % N].p, out[(i + N - 1) % N].p).normalize(); rd.subVectors(q.p, c); rd.addScaledVector(tg, -rd.dot(tg)).normalize(); up.crossVectors(tg, rd); for (let k = 0; k < M; k++) { const an = (k / M) * 6.2832, o = i * M + k; for (let x = 0; x < 3; x++) pos[o * 3 + x] = q.p.getComponent(x) + rd.getComponent(x) * Math.cos(an) * r + up.getComponent(x) * Math.sin(an) * r * flat; W.set(q.w, o * nb); const n = ((i + 1) % N) * M, k1 = (k + 1) % M; idx.push(o, i * M + k1, n + k, i * M + k1, n + k1, n + k); } });
  const g = geometryOf(pos, idx, packSkin(W, nb)); return g;
}

// ------------------------------------------------------------------ assemblage
/** Matrices inverses : espace « corps » (pose A) -> repère local de chaque os du jeu. */
function boneInverses(S, rig) {
  const { J } = S, M = {}, row = (x, y, z, sx, sy, sz, o, t = new V3()) => { const m = new THREE.Matrix4().set(x.x * sx, x.y * sx, x.z * sx, 0, y.x * sy, y.y * sy, y.z * sy, 0, z.x * sz, z.y * sz, z.z * sz, 0, 0, 0, 0, 1); return new THREE.Matrix4().makeTranslation(t.x, t.y, t.z).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z)); };
  const tr = (x, y, z) => new THREE.Matrix4().makeTranslation(-x, -y, -z);
  for (const b of ['pelvis', 'spine', 'chest', 'neck']) { const r = rig[b]; M[b] = tr(r.x, r.y, r.z); }
  M.head = new THREE.Matrix4().makeScale(1 / HEAD_K, 1 / HEAD_K, 1 / HEAD_K).multiply(tr(rig.head.x, rig.head.y, rig.head.z));
  for (const s of ['l', 'r']) {
    const K = s.toUpperCase(), A = J['shoulder' + K], E = J['elbow' + K], Q = J['wrist' + K], u = new V3().subVectors(E, A), w = new V3().subVectors(Q, E), lu = u.length(), lw = w.length(); u.normalize(); w.normalize();
    const n = new V3().crossVectors(u, w).normalize();
    const fr = (d, o, k) => { const nd = d.clone().negate(); if (s === 'r') { const X = nd, Y = n, Z = new V3().crossVectors(X, Y); return row(X, Y, Z, k, 1, 1, o); } const Y = nd, X = n, Z = new V3().crossVectors(X, Y); return row(X, Y, Z, 1, k, 1, o); };
    M[s + 'Up'] = fr(u, A, L_UP / lu); M[s + 'Fore'] = fr(w, E, L_FORE / lw); M[s + 'Twist'] = M[s + 'Fore']; M[s + 'Hand'] = fr(w, Q, 1);
    const hip = J['hip' + K], kn = J['knee' + K], an = J['ankle' + K];
    const leg = (a, b, len) => { const d = new V3().subVectors(b, a), l = d.length(); d.normalize(); const q = new THREE.Quaternion().setFromUnitVectors(d, new V3(0, -1, 0)), r = new THREE.Matrix4().makeRotationFromQuaternion(q); return new THREE.Matrix4().makeScale(1, len / l, 1).multiply(r).multiply(tr(a.x, a.y, a.z)); };
    M[s + 'Hip'] = leg(hip, kn, 0.44); M[s + 'Knee'] = leg(kn, an, 0.43); M[s + 'Ankle'] = tr(an.x, an.y, an.z);
  }
  return M;
}

/** Prise de raquette : repère de la main droite (paume, doigts) -> position et orientation du manche. */
function gripFrame(S, inv, K = 'R') {
  const { J } = S, IM = K === 'R' ? inv.rHand : inv.lHand, l = (p) => p.clone().applyMatrix4(IM), wr = l(J['wrist' + K]), idx = l(J['idx' + K]), mid = l(J['mid' + K]), pin = l(J['pin' + K]);
  const f = mid.clone().sub(wr).normalize(), across = idx.clone().sub(pin).normalize(); let palm = new V3().crossVectors(across, f).normalize();
  // sens de la paume : au repos, les doigts fléchissent vers elle (repère droit : pouce = across)
  const D = data(); { const m = D.hands['grip' + K]; let s = 0; const v = new V3(), r = new THREE.Matrix3().setFromMatrix4(IM); for (let k = 0; k < m.i.length; k += 7) { v.set(m.d[k * 3], m.d[k * 3 + 1], m.d[k * 3 + 2]).applyMatrix3(r); s += v.dot(palm); } if (s < 0) palm.negate(); }
  const pos = wr.clone().lerp(mid, 0.86).addScaledVector(palm, 0.0255);
  const h = across.clone().multiplyScalar(0.88).addScaledVector(f, 0.47).normalize();           // tête de raquette : côté pouce-index, un peu vers les doigts
  const nrm = palm.clone().addScaledVector(h, -palm.dot(h)).normalize().applyAxisAngle(h, 0.35);
  const X = h.clone().negate(), Z = nrm, Y = new V3().crossVectors(Z, X);
  return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)), palm, f };
}

/**
 * Construit le corps de l'avatar. av : Avatar (os créés, position des os prise dans S par rigOf).
 * mats : { shirt, shorts, sock, lash, eye... } ; Z : zones de cheveux / barbe.
 */
export function buildBody(av, S, F, a, mats, Z) {
  const D = data(), lod = a.lod === 'low' ? 0 : 1, B = D.bones;
  const map = { pelvis: av.pelvis, spine: av.spine, chest: av.chest, neck: av.neck, head: av.head, lUp: av.lShoulder, lFore: av.lElbow, lTwist: av.lTwist, lHand: av.lHand, rUp: av.rShoulder, rFore: av.rElbow, rTwist: av.rTwist, rHand: av.rHand };
  for (const L of av.legs) { const s = L.sx > 0 ? 'l' : 'r'; map[s + 'Hip'] = L.hip; map[s + 'Knee'] = L.knee; map[s + 'Ankle'] = L.ankle; }
  const inv = boneInverses(S, av.rig), skeleton = new THREE.Skeleton(B.map((b) => map[b]), B.map((b) => inv[b])), meshes = {};
  const addMesh = (name, geo, mat, shadow = true) => { const m = new THREE.SkinnedMesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; av.body.add(m); m.bind(skeleton, new THREE.Matrix4()); meshes[name] = m; return m; };

  // ---- tête : peau peinte, expressions
  {
    const T = topo('head', lod), pos = T.apply(S.P, 3), geo = geometryOf(pos, triIndex(T.quads), skinOf('head', lod));
    if (lod) twoLevels(geo, triIndex(T.quads), triIndex(topo('head', 0).quads));
    const { col, sk } = paintHead(S, F, a, T, pos, geo.attributes.normal.array, Z);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aSkin', new THREE.BufferAttribute(sk, 2));
    const names = lod ? ['blink', 'squint', 'open', 'smile', 'frown', 'teeth', 'oo', 'browUp', 'browDown', 'browIn'] : ['blink', 'open', 'smile'];
    geo.morphAttributes.position = names.map((k) => { const at = morphAttr(T, D.expr[k], S.s); at.name = k; return at; }); geo.morphTargetsRelative = true;
    const m = addMesh('head', geo, mats.head); av.face = { mesh: m, i: m.morphTargetDictionary, w: m.morphTargetInfluences };
    // bouche : dents et langue, suivent la mâchoire
    if (lod) for (const [part, mat] of [['teeth', mats.teeth], ['tongue', mats.tongue]]) { const Tm = topo(part, 0), g = geometryOf(Tm.apply(S.P, 3), triIndex(Tm.quads), skinOf(part, 0)); g.morphAttributes.position = names.map((k) => { const at = morphAttr(Tm, D.expr[k], S.s); at.name = k; return at; }); g.morphTargetsRelative = true; addMesh(part, g, mat, false).morphTargetInfluences = m.morphTargetInfluences; }
  }
  // ---- bras et mains, jambes (la partie cachée par les vêtements n'est pas construite)
  {
    const limb = (part, name, cull, morphs = null) => {
      const T = topo(part, lod), pos = T.apply(S.P, 3), W = weightsOf(T);
      const visible = (Q) => { const q = []; for (let i = 0; i < Q.length; i += 4) { const f = [Q[i], Q[i + 1], Q[i + 2], Q[i + 3]]; if (!f.every((v) => cull(new V3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]), (b) => W[v * B.length + D.B[b]]))) q.push(...f); } return triIndex(q); };
      const geo = geometryOf(pos, triIndex(T.quads), skinOf(part, lod)), { col, sk } = paintLimbs(a, pos, geo.attributes.normal.array, T);
      if (lod) twoLevels(geo, visible(T.quads), visible(topo(part, 0).quads)); else geo.setIndex(visible(T.quads)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aSkin', new THREE.BufferAttribute(sk, 2));
      if (mats.limb.map) { const uv = new Float32Array(T.nv * 2); for (let i = 0; i < T.nv; i++) { const p = new V3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), K = p.x > 0 ? 'l' : 'r', l = p.clone().applyMatrix4(inv[K + 'Fore']); uv[i * 2] = Math.atan2(l.z, K === 'l' ? l.x : l.y) / 6.2832 + 0.5; uv[i * 2 + 1] = 0.5 - (K === 'l' ? -l.y : -l.x) * 1.6; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
      if (morphs) { geo.morphAttributes.position = Object.entries(morphs).map(([k, [m, rest]]) => { const at = morphAttr(T, m, S.s), r = morphAttr(T, rest, S.s); for (let i = 0; i < at.array.length; i++) at.array[i] -= r.array[i]; at.name = k; return at; }); geo.morphTargetsRelative = true; }
      return addMesh(name, geo, mats.limb);
    };
    const upT = (p, K) => { const A = S.J['shoulder' + K], E = S.J['elbow' + K], d = new V3().subVectors(E, A); return new V3().subVectors(p, A).dot(d) / d.lengthSq(); };
    const H = limb('arms', 'arms', (p) => upT(p, p.x > 0 ? 'L' : 'R') < 0.36, { gripR: [D.hands.gripR, D.hands.relaxR], fistR: [D.hands.fistR, D.hands.relaxR], gripL: [D.hands.gripL, D.hands.relaxL], fistL: [D.hands.fistL, D.hands.relaxL] });
    av.hands = { i: H.morphTargetDictionary, w: H.morphTargetInfluences };
    limb('legs', 'legs', (p, w) => p.y > (a.skirt ? 0.8 : 0.74) || (p.y < 0.17 && w('lKnee') + w('rKnee') > 0));
  }
  // ---- vêtements
  const arm = (v) => v.w('lUp') + v.w('rUp') + v.w('lFore') + v.w('rFore') + v.w('lTwist') + v.w('rTwist') + v.w('lHand') + v.w('rHand');
  const along = (p) => { const K = p.x > 0 ? 'L' : 'R', A = S.J['shoulder' + K], E = S.J['elbow' + K], d = new V3().subVectors(E, A); return new V3().subVectors(p, A).dot(d) / d.lengthSq(); };
  const around = (p) => { const K = p.x > 0 ? 'l' : 'r', l = p.clone().applyMatrix4(inv[K + 'Up']); return Math.atan2(l.z, K === 'l' ? l.x : l.y) / 6.2832 + 0.5; };
  const neckY = S.J.neck.y, hemY = a.skirt ? 0.985 : 0.905, fem = !!a.female, BL = a.belly || 0;
  const cz = S.J.neck.z * 0.4;
  const torsoU = (p) => { const u = -Math.atan2(p.z - cz, p.x) / 6.2832; return u < 0 ? u + 1 : u; };
  // encolure : découpe ronde autour du cou, plus basse devant, bordée d'un bord-côte
  const nz = S.J.neck.z, collar = (p) => p.y - (neckY + 0.014 - (fem ? 0.085 : 0.066) * smooth(-0.045, 0.09, p.z - nz) + Math.max(0, Math.abs(p.x) - 0.062) * 1.7);
  addMesh('shirt', garment(S, 'suit', lod, {
    // encolure ronde, manches aux deux tiers du bras, ourlet à la hanche
    keep: (v) => { const t = along(v.p), ar = arm(v), sleeve = ar > 0.35 ? (t - (fem ? 0.52 : 0.66)) * 0.26 : -1; return Math.max(sleeve, collar(v.p), hemY - v.p.y, v.w('lHip') + v.w('rHip') > 0.9 && v.p.y < hemY ? 1 : -1); },
    off: (v) => { const t = along(v.p), ar = arm(v); if (ar > 0.5) return 0.009 + 0.012 * smooth(0.15, 0.66, t); const y = v.p.y, w = smooth(neckY - 0.05, neckY - 0.34, y); return (fem ? 0.007 : 0.008) + w * (fem ? 0.011 : 0.018 - BL * 0.008) + (a.skirt ? 0 : 0.009 * smooth(1.05, 0.91, y)); },
    split: (v) => 0.5 - arm(v),
    uv: (vs, sl) => { return vs.map((v) => (sl ? [around(v.p), 0.2 * (1 - clamp(along(v.p) / 0.68, 0, 1))] : [torsoU(v.p), 0.22 + 0.78 * clamp((v.p.y - hemY) / (neckY + 0.02 - hemY), 0, 1)])); },
    smoothIt: fem ? 3 : 5,
  }), mats.shirt);
  { // col en bord-côte sur l'ourlet le plus haut
    const my = (l) => l.reduce((t, q) => t + q.p.y, 0) / l.length, ls = meshes.shirt.geometry.userData.loops.filter((l) => l.every((q) => Math.abs(q.p.x) < 0.2)).sort((x, y) => my(y) - my(x)); if (ls.length) addMesh('collar', rib(ls[0], 0.0042, 1.9), mats.collar);
  }
  if (a.skirt) {
    addMesh('skirt', garment(S, 'skirt', lod, { keep: (v) => Math.max(0.66 - v.p.y, v.p.y - 1.03), off: (v) => 0.006 + 0.03 * smooth(0.95, 0.66, v.p.y), uv: (vs) => vs.map((v) => [torsoU(v.p), clamp((v.p.y - 0.66) / 0.37, 0, 1)]), smoothIt: 2 }), mats.shorts);
    addMesh('under', garment(S, 'suit', 0, { keep: (v) => Math.max(0.74 - v.p.y, v.p.y - 0.98), off: () => 0.004, uv: (vs) => vs.map((v) => [0, 0]), smoothIt: 1, hem: 0.002 }), mats.shorts);
  } else {
    const hemS = fem ? 0.70 : 0.605;
    addMesh('shorts', garment(S, 'suit', lod, {
      keep: (v) => Math.max(hemS - v.p.y, v.p.y - 1.03, arm(v) > 0.2 ? 1 : -1),
      off: (v) => { const y = v.p.y, d = smooth(0.92, hemS, y); return 0.006 + (fem ? 0.012 : 0.026) * d + 0.006 * smooth(1.03, 0.95, y) - 0.008 * smooth(0.97, 1.03, y); },
      uv: (vs) => vs.map((v) => { const K = v.p.x > 0 ? 'l' : 'r', h = S.J['hip' + K.toUpperCase()]; const an = Math.atan2(v.p.z - h.z, (v.p.x - h.x) * (K === 'l' ? 1 : -1)) / 6.2832; return [an < 0 ? an + 1 : an, clamp((v.p.y - hemS) / (1.03 - hemS), 0, 1)]; }),
      smoothIt: 5,
    }), mats.shorts);
  }
  // chaussettes : jambe légèrement épaissie jusqu'à mi-mollet
  const sockY = a.sockHigh ? 0.36 : 0.205;
  addMesh('socks', garment(S, 'suit', lod, { keep: (v) => Math.max(v.p.y - sockY, 0.088 - v.p.y, v.w('lHip') + v.w('rHip') + arm(v) > 0.1 ? 1 : -1), off: () => -0.0018, uv: (vs) => vs.map((v) => [torsoU(v.p), v.p.y * 6]), smoothIt: 0, hem: 0.004 }), mats.sock);

  // ---- yeux : globes orientables (regard), cils
  av.eyes = [];
  for (const K of ['L', 'R']) { const e = new THREE.Mesh(eyeGeometry(), mats.eye), p = F.toLocal(S.J['eye' + K].x, S.J['eye' + K].y, S.J['eye' + K].z); e.position.copy(p); e.scale.setScalar(S.eyeR / HEAD_K); e.receiveShadow = true; av.head.add(e); av.eyes.push(e); }
  if (lod) {
    // cils : poils effilés plantés le long des bandes de MakeHuman (bord intérieur -> pointe)
    const Tl = topo('lashes', 0), src = Tl.apply(S.P, 3), W = Tl.apply(denseWeights().w, B.length, true), nq = Tl.quads.length / 4, per = a.female ? 4 : 3, keepLen = a.female ? 0.9 : 0.55;
    const stencil = []; let sd = 9; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const eyeC = [S.J.eyeL, S.J.eyeR], dist = (i) => { const p = new V3(src[i * 3], src[i * 3 + 1], src[i * 3 + 2]); return p.distanceTo(p.x > 0 ? eyeC[0] : eyeC[1]); };
    const ek = (x, y) => (x < y ? x * 65536 + y : y * 65536 + x), E = new Map(); for (let f = 0; f < nq; f++) for (let k = 0; k < 4; k++) { const e = ek(Tl.quads[f * 4 + k], Tl.quads[f * 4 + (k + 1) % 4]); if (!E.has(e)) E.set(e, []); E.get(e).push([f, k]); }
    for (const l of E.values()) {
      if (l.length !== 1) continue;
      // traverse la bande depuis ce bord : colonne courte = racine -> pointe
      let [f, k] = l[0], a0 = Tl.quads[f * 4 + k], a1 = Tl.quads[f * 4 + (k + 1) % 4]; const path = [[a0, a1]];
      for (let g = 0; g < 9; g++) { a0 = Tl.quads[f * 4 + (k + 3) % 4]; a1 = Tl.quads[f * 4 + (k + 2) % 4]; path.push([a0, a1]); const nx = (E.get(ek(a0, a1)) || []).find((q) => q[0] !== f); if (!nx) break; [f, k] = nx; }
      const end = path[path.length - 1], m = path.length - 1; if (m > 7 || dist(path[0][0]) + dist(path[0][1]) >= dist(end[0]) + dist(end[1])) continue;
      const up = src[path[0][0] * 3 + 1] > eyeC[0].y;
      for (let h = 0; h < per; h++) {
        const u = (h + R()) / per, w = 0.07, L = keepLen * (up ? 1 : 0.55) * (0.7 + R() * 0.3), lean = (R() - 0.5) * 0.3, st = (v, du) => { const x = Math.min(m - 1e-4, v * m), q = x | 0, uu = clamp(u + lean * v + du, 0, 1); return [path[q][0], path[q][1], path[q + 1][0], path[q + 1][1], uu, x - q]; };
        for (let q = 0; q < 2; q++) { const v0 = L * q / 2, v1 = L * (q + 1) / 2, w0 = w * (1 - q * 0.45), w1 = w * (0.55 - q * 0.55); stencil.push(st(v0, -w0), st(v0, w0), st(v1, -w1), st(v0, w0), st(v1, w1), st(v1, -w1)); }
      }
    }
    const ap = (arr, c) => { const out = new Float32Array(stencil.length * c); stencil.forEach(([a0, a1, b0, b1, u, v], k) => { for (let x = 0; x < c; x++) out[k * c + x] = (arr[a0 * c + x] * (1 - u) + arr[a1 * c + x] * u) * (1 - v) + (arr[b0 * c + x] * (1 - u) + arr[b1 * c + x] * u) * v; }); return out; };
    const g = geometryOf(ap(src, 3), [...stencil.keys()], packSkin(ap(W, B.length), B.length));
    g.morphAttributes.position = Object.keys(av.face.i).map((k) => { const at = new THREE.BufferAttribute(ap(morphAttr(Tl, D.expr[k], S.s).array, 3), 3); at.name = k; return at; }); g.morphTargetsRelative = true;
    addMesh('lashes', g, mats.lash, false).morphTargetInfluences = av.face.w;
  }
  av.grip = gripFrame(S, inv); av.gripL = gripFrame(S, inv, 'L');
  return meshes;
}

/** Position des os du jeu pour cette morphologie (espace « corps »). */
export function rigOf(S, F) {
  return {
    pelvis: new V3(0, 0.955, 0), spine: new V3(0, 1.035, 0), chest: new V3(0, 1.235, 0), neck: new V3(0, S.J.neck.y - 0.005, S.J.neck.z * 0.6),
    head: new V3(0, F.C.y - CY * HEAD_K, F.C.z), lUp: S.J.shoulderL, rUp: S.J.shoulderR, lHip: S.J.hipL, rHip: S.J.hipR,
  };
}
export const eyeMaterial = (iris) => new THREE.MeshPhysicalMaterial({ map: eyeTexture(iris), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 });
