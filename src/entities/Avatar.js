// ============================================================================
//  Avatar articulé : corps et visage humains (voir Human.js), habillés et coiffés.
//
//  Squelette : bassin → hanches → genoux → chevilles ; colonne → buste → cou/tête ;
//  épaules → coudes → mains → raquette. Les pièces d'un même os qui partagent
//  un matériau sont fusionnées (peu d'appels de dessin).
//
//  Animations : position d'attente fléchie, course avant / pas chassés latéraux,
//  flexion des genoux pour les balles basses, préparation, frappes (coup droit,
//  revers, lob, coupé, smash/bandeja avec saut), bras libre d'équilibre, tête
//  qui suit la balle.
//
//  Repère local : l'avatar regarde vers +Z ; sa main droite est en -X.
//  Épaule droite (Euler XYZ, Z appliqué en premier) :
//   ry : balayage horizontal (négatif = raquette en arrière)
//   rz : inclinaison (positif = raquette vers le bas, -π/2 = raquette en l'air)
//   rx : balayage vertical (coups au-dessus de la tête)
// ============================================================================
import * as THREE from 'three';
import { ZONES } from './Zones.js';
import { shapeOf, headFrame, rigOf, buildBody, skinMaterial, clothMaterial, eyeMaterial, L_UP, L_FORE } from './Human.js';
import { shirtTexture, shortsTexture, shoeParts, browGeometry } from './Kit.js';
import { walk, cadence } from './Gait.js';
import { poseRacketArm, poseFreeArm, armPose } from './ArmIK.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { racketTexture } from './Racket.js';
import { growHair } from './HairStyles.js';
import { strands, hairMaterial, FLOWS } from './HairCards.js';

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const THIGH = 0.44, SHIN = 0.43;
const POLE_R = new THREE.Vector3(-0.6, -1, -0.45), POLE_OVER = new THREE.Vector3(-1, -0.2, -0.4), POLE_L = new THREE.Vector3(0.6, -1, -0.35);
const POLE_PHONE = new THREE.Vector3(0.55, -0.75, 0.55);
export const SHOULDER_H = 1.46;   // hauteur d'épaule (taille 1.0)
export const ARM_REACH = 0.86;    // épaule -> centre du tamis

// ------------------------------------------------------------------ assemblage
class Parts {
  constructor() { this.map = new Map(); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); }
  add(bone, geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
    this._e.set(r[0], r[1], r[2]);
    this._q.setFromEuler(this._e);
    this._m.compose(new THREE.Vector3(...p), this._q, new THREE.Vector3(...s));
    geo.applyMatrix4(this._m);
    if (!this.map.has(bone)) this.map.set(bone, new Map());
    const byMat = this.map.get(bone);
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(geo.index ? geo : geo);
  }
  finalize() {
    for (const [bone, byMat] of this.map) {
      for (const [mat, geos] of byMat) {
        const mixed = geos.some((g) => g.index) && !geos.every((g) => g.index);
        const common = Object.keys(geos[0].attributes).filter((k) => geos.every((g) => g.attributes[k]));
        const list = geos.map((g) => { if (mixed && g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (!common.includes(k)) g.deleteAttribute(k); return g; });
        const merged = list.length === 1 ? list[0] : mergeGeometries(list);
        if (mat.userData.chunk && !merged.index) shuffleChunks(merged, mat.userData.chunk);
        const mesh = new THREE.Mesh(merged, mat);
        if (mat.userData.chunk) mesh.userData.thin = mat.userData.keep;
        mesh.castShadow = !mat.userData.noShadow;
        mesh.receiveShadow = true;
        bone.add(mesh);
      }
    }
  }
}

/** Mélange les mèches (blocs de n sommets) : de loin, on n'en dessine que le début, sans trou visible. */
function shuffleChunks(g, n) {
  const N = Math.floor(g.attributes.position.count / n); if (N < 8) return;
  let st = Math.floor(N * 0.618); const gcd = (x, y) => (y ? gcd(y, x % y) : x); while (gcd(st, N) !== 1) st++;
  for (const k of Object.keys(g.attributes)) {
    const at = g.attributes[k], w = n * at.itemSize, src = at.array, o = src.slice();
    for (let i = 0; i < N; i++) { const j = ((i * st) % N) * w; o.set(src.subarray(j, j + w), i * w); }
    g.setAttribute(k, new THREE.BufferAttribute(o, at.itemSize, at.normalized));
  }
}

const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new THREE.Bone();          // os du squelette (le corps est « skinné » dessus)
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const hexCss = (n) => `#${new THREE.Color(n).getHexString()}`;

/** Tatouages de l'avant-bras : encre sur fond blanc (multiplié par la peau). */
function tattooTexture() {
  return canvas(256, 256, (g, W, H) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(38,44,58,0.86)'; g.fillStyle = 'rgba(38,44,58,0.86)'; g.lineWidth = 6;
    g.save(); g.scale(1, 1);
    // rose, lettrage, vagues, étoiles : sur la face externe du bras
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * 1.05; g.arc(70 + Math.cos(a) * 10, 80 + Math.sin(a) * 10, 9, a, a + 2.6); } g.stroke();
    g.beginPath(); g.moveTo(70, 100); g.quadraticCurveTo(60, 140, 75, 170); g.stroke();
    g.font = 'italic 700 26px serif'; g.fillText('Familia', 120, 60);
    for (let x = 110; x < 230; x += 24) { g.beginPath(); g.arc(x, 130, 12, Math.PI, 0); g.stroke(); }
    for (const [x, y] of [[150, 190], [190, 210], [120, 220]]) { g.beginPath(); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 2.513; g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); } g.closePath(); g.fill(); }
    g.lineWidth = 10; g.beginPath(); g.moveTo(10, 240); g.lineTo(120, 240); g.stroke();
    g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(60, 0, 120, 60, 250, 20); g.stroke();
    g.font = 'italic 700 40px serif'; g.fillText('♥ 13', 20, 200);
    g.restore();
  });
}

/** Écusson de casquette (rouge et blanc, un « 7 »). */
function capPatchTexture() {
  return canvas(96, 64, (g, W, H) => {
    g.fillStyle = '#f2efe8'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#c62828'; g.fillRect(6, 6, W - 12, H - 12);
    g.fillStyle = '#ffffff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('7', W / 2, H / 2 + 2);
    g.fillStyle = '#2e7d32'; g.fillRect(6, H - 14, W - 12, 6);
  });
}

// ---------------------------------------------------------------- micro-détails (partagés)
let _hairNrm = null;
function noiseNormal(w, h, draw, strength) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const src = g.getImageData(0, 0, w, h).data, out = g.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y - 1) - H(x, y + 1)) * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz), i = (y * w + x) * 4;
    out.data[i] = (nx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; out.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function hairNormal() {
  if (_hairNrm) return _hairNrm;
  _hairNrm = noiseNormal(128, 256, (g, W, H) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 700; k++) { const x = Math.random() * W, v = Math.random() * 255; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1 + Math.random(); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (Math.random() - 0.5) * 8, H); g.stroke(); }
  }, 3);
  _hairNrm.repeat.set(6, 2);
  return _hairNrm;
}
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Avatar {
  /**
   * @param {object} app  apparence résolue (voir resolveLook dans Appearance.js) :
   *   shirt, accent, shorts, shoes, shoeAccent, racket, racketFace, racketPattern, skin, hair,
   *   hairStyle, beard, headwear, build, belly, height, female, skirt, name, number, hand,
   *   metal: { shirt, accent, shorts } (couleurs métallisées : or, argent)
   */
  constructor(app) {
    const a = this.app = { height: 1, build: 1, belly: 0, ...app };
    const M = (c, r = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
    const mt = a.metal || {};
    const skinHead = skinMaterial({ hair: a.hair, head: true }), skinLimb = skinMaterial({ map: a.tattoo ? tattooTexture() : null });
    const mat = {
      shirt: mt.shirt ? clothMaterial(a.shirt, { metal: true }) : clothMaterial(0xffffff, { map: shirtTexture(a) }),
      accent: clothMaterial(a.accent, { metal: !!mt.accent, folds: 0.3 }),
      shorts: mt.shorts ? clothMaterial(a.shorts, { metal: true }) : clothMaterial(0xffffff, { map: shortsTexture(a), folds: 0.9, rough: 0.8 }),
      collar: clothMaterial(new THREE.Color(a.shirt).lerp(new THREE.Color(a.accent), 0.0).multiplyScalar(0.82), { folds: 0.2, rough: 0.95 }),
      sock: clothMaterial(a.sock ?? 0xf2f2f2, { folds: 0.35, rough: 0.95 }),
      skin: skinLimb, faceSkin: skinHead,
hairCard: Object.assign(hairMaterial(new THREE.Color(a.hair).multiplyScalar(1.1)), { userData: { chunk: 6, keep: 0.45 } }),
      hair: new THREE.MeshStandardMaterial({ color: new THREE.Color(a.hair).multiplyScalar(0.62), normalMap: hairNormal(), normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.8, envMapIntensity: 0.3 }),
      white: M(0xd9d0c6, 0.3),
      fade: new THREE.MeshStandardMaterial({ color: new THREE.Color(a.hair).lerp(new THREE.Color(a.skin), a.hairStyle === 'shaved' ? 0.72 : 0.45), roughness: 0.9 }),
      capMat: new THREE.MeshPhysicalMaterial({ color: a.capColor ?? a.shirt, roughness: 0.85, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) }),
      dark: M(0x0d0d0f, 0.4),
      sole: M(0x8d8f92, 0.85), midsole: M(0xf4f4f1, 0.6),
      shoe: new THREE.MeshPhysicalMaterial({ color: a.shoes, roughness: 0.62, sheen: 0.3, sheenColor: new THREE.Color(0xffffff) }),
      shoeAccent: M(a.shoeAccent, 0.45), lace: M(0xf6f6f6, 0.9),
      eye: eyeMaterial(a.eye ?? [0x4a3020, 0x3a2416, 0x5b3d22, 0x4d6a78, 0x5f7350, 0x3f2a1a][String(a.name || '').length % 6]),
      teeth: new THREE.MeshPhysicalMaterial({ color: 0xe9e2d4, roughness: 0.22, clearcoat: 0.6 }), tongue: M(0x9c4a44, 0.4),
      lash: new THREE.MeshBasicMaterial({ color: 0x0d0807, side: THREE.DoubleSide }),
      grip: M(0xf0f0f0, 0.9),
      frame: new THREE.MeshPhysicalMaterial({ color: a.racket, roughness: 0.32, metalness: a.racketMetal ? 0.8 : 0.15, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      face: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25, map: racketTexture(a.racket, a.racketPattern, a.racketFace ?? a.racket, a.racketBase ?? null, a.racketAccent ?? null, a.racketLabel || '') }),
    };
    this.mat = mat;
    const P = new Parts();
    const B = a.build;
    const BL = a.belly;            // 0 = mince, 1 = surpoids
    const LB = 1 + BL * 0.16;      // membres plus épais

    // morphologie propre à ce joueur, repère de sa tête, position de ses os
    const S = this.shape = shapeOf(a), F = this.headFrame = headFrame(S), rig = this.rig = rigOf(S, F);
    this.root = new THREE.Group();
    this.root.scale.setScalar(a.height);
    this.body = group(this.root);
    if (a.hand < 0) this.body.scale.x = -1;   // gaucher : raquette dans la main gauche
    const rel = (p, q) => [p.x - q.x, p.y - q.y, p.z - q.z];
    this.pelvis = group(this.body, 0, THIGH + SHIN + 0.085, 0);

    // ---------------- jambes et chaussures
    this.legs = [];
    const shoe = shoeParts();
    for (const sx of [1, -1]) {
      const hip = group(this.pelvis, ...rel(sx > 0 ? rig.lHip : rig.rHip, rig.pelvis));
      const knee = group(hip, 0, -THIGH, 0);
      const ankle = group(knee, 0, -SHIN, 0);
      this.legs.push({ hip, knee, ankle, sx });
      for (const [k, m] of [['sole', mat.sole], ['mid', mat.midsole], ['upper', mat.shoe], ['accent', mat.shoeAccent], ['lace', mat.lace]]) { const g = shoe[k].clone(); if (sx > 0) { const p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); q.setX(i, -q.getX(i)); } for (let i = 0; i < p.count; i += 3) for (const at of [p, q]) for (let c = 0; c < 3; c++) { const t = at.getComponent(i + 1, c); at.setComponent(i + 1, c, at.getComponent(i + 2, c)); at.setComponent(i + 2, c, t); } } P.add(ankle, g, m, [0, 0, 0], [0, sx * 0.09, 0]); }
    }

    // ---------------- buste
    this.spine = group(this.pelvis, 0, 0.08, 0);
    this.chest = group(this.spine, 0, 0.2, 0);
    const chestFront = 0.13 + BL * 0.05 + (a.female ? 0.03 : 0);
    if (a.sash) {
      // écharpe tricolore de maire : de l'épaule droite à la hanche gauche, tout autour du buste
      const tex = canvas(8, 96, (g, W, H) => { ['#0a3d91', '#ffffff', '#d81e2c'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, (i * H) / 3, W, H / 3); }); });
      const sashMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, side: THREE.DoubleSide });
      const R0 = 0.168 * B * (1 + BL * 0.16);
      const sash = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, 0.075, 40, 1, true), sashMat);
      sash.scale.set(1.0, 1, 0.76 + BL * 0.14);
      sash.position.set(0, -0.04, 0.012);
      sash.rotation.z = -0.68;
      sash.castShadow = true;
      this.chest.add(sash);
      // nœud et franges dorées sur la hanche
      P.add(this.spine, new THREE.SphereGeometry(0.03, 12, 10), sashMat, [-0.14 * B, -0.02, 0.1 + BL * 0.04]);
      for (let k = -1; k <= 1; k++) P.add(this.spine, new THREE.CylinderGeometry(0.006, 0.01, 0.09, 6), M(0xd4a72c, 0.4, { metalness: 0.6 }), [-0.14 * B + k * 0.012, -0.08, 0.1 + BL * 0.04]);
    }
    if (a.medals) {
      const cols = [0xffc928, 0x1e5fd0, 0xd8263a, 0x2e9e4c, 0x7b3fb5];
      cols.forEach((c, i) => {
        const m = M(c, 0.6), off = (i - 2) * 0.012;
        for (const sx of [1, -1]) P.add(this.chest, new THREE.BoxGeometry(0.012, 0.17, 0.003), m, [sx * (0.05 + off * 0.5), 0.17, chestFront - 0.004 + i * 0.0015], [0.12, sx * 0.12, sx * -0.42]);
        P.add(this.chest, new THREE.CylinderGeometry(0.02, 0.02, 0.005, 14), M(i % 2 ? 0xc0c4c8 : 0xd4a72c, 0.3, { metalness: 0.8 }), [off * 1.5, 0.075 - i * 0.008, chestFront + 0.006 + i * 0.002], [Math.PI / 2, 0, 0]);
      });
    }
    // cou + tête
    this.neck = group(this.chest, ...rel(rig.neck, rig.chest));
    this.head = group(this.chest, ...rel(rig.head, rig.chest));
    this.head.scale.setScalar(1.07);
    this.buildHead(P, mat, a, F);

    // ---------------- bras gauche (bras libre)
    this.lShoulder = group(this.chest, ...rel(rig.lUp, rig.chest));
    this.lElbow = group(this.lShoulder, 0, -L_UP, 0);
    this.lTwist = group(this.lElbow, 0, 0, 0);
    this.lHand = group(this.lElbow, 0, -L_FORE, 0);
    if (a.watch) {
      P.add(this.lTwist, new THREE.CylinderGeometry(0.03, 0.03, 0.022, 20), mat.dark, [0, -0.236, 0], [0, 0, 0], [1, 1, 0.8]);
      P.add(this.lTwist, new THREE.CylinderGeometry(0.019, 0.019, 0.01, 20), mat.dark, [0, -0.236, 0.026], [Math.PI / 2, 0, 0]);
    }

    // ---------------- bras droit + raquette (le long de -X)
    this.rShoulder = group(this.chest, ...rel(rig.rUp, rig.chest));
    this.rElbow = group(this.rShoulder, -L_UP, 0, 0);
    this.rTwist = group(this.rElbow, 0, 0, 0);
    this.rHand = group(this.rElbow, -L_FORE, 0, 0);
    if (a.headwear === 'band' || a.wristband) P.add(this.rTwist, new THREE.CylinderGeometry(0.034, 0.033, 0.058, 20), mat.accent, [-0.222, 0, 0], [0, 0, Math.PI / 2], [1, 1, 0.86]);   // poignet éponge
    this.racket = group(this.rHand, 0, 0, 0);
    // raquette de padel : tamis en goutte d'eau, cadre biseauté, cœur ouvert, grip enroulé, dragonne
    const outline = (k) => {
      const sh = new THREE.Shape(), cx = -0.33, W = 0.132 * k, Ltop = 0.165 * k, Lbot = 0.13 * k;
      sh.moveTo(cx - Ltop, 0);
      sh.bezierCurveTo(cx - Ltop, W * 1.05, cx + Lbot * 0.2, W * 1.02, cx + Lbot, W * 0.42);
      sh.quadraticCurveTo(cx + Lbot * 1.08, 0, cx + Lbot, -W * 0.42);
      sh.bezierCurveTo(cx + Lbot * 0.2, -W * 1.02, cx - Ltop, -W * 1.05, cx - Ltop, 0);
      return sh;
    };
    const faceGeo = new THREE.ExtrudeGeometry(outline(0.93), { depth: 0.03, bevelEnabled: false, curveSegments: 28 }).translate(0, 0, -0.015);
    { const uv = faceGeo.attributes.uv, pp = faceGeo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pp.getX(i) + 0.48) / 0.3, (pp.getY(i) + 0.14) / 0.28); }
    P.add(this.racket, faceGeo, mat.face);
    const ring = outline(1.0); ring.holes.push(outline(0.93));
    P.add(this.racket, new THREE.ExtrudeGeometry(ring, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, curveSegments: 28 }).translate(0, 0, -0.016), mat.frame);
    // gorge : deux bras et un pont, cœur ouvert
    for (const sy of [1, -1]) P.add(this.racket, new THREE.CapsuleGeometry(0.012, 0.085, 4, 8), mat.frame, [-0.155, sy * 0.032, 0], [0, 0, Math.PI / 2 - sy * 0.45], [1, 1, 1.35]);
    P.add(this.racket, new THREE.CapsuleGeometry(0.009, 0.05, 4, 8), mat.frame, [-0.205, 0, 0], [0, 0, 0], [1, 1, 1.3]);
    // manche : grip enroulé (bourrelets), capuchon, dragonne
    for (let k = 0; k < 7; k++) P.add(this.racket, new THREE.TorusGeometry(0.0175, 0.0028, 6, 16), mat.grip, [-0.005 - k * 0.019, 0, 0], [0, Math.PI / 2, 0.25]);
    P.add(this.racket, new THREE.CylinderGeometry(0.017, 0.016, 0.135, 12), mat.grip, [-0.06, 0, 0], [0, 0, Math.PI / 2]);
    P.add(this.racket, new THREE.CylinderGeometry(0.021, 0.019, 0.016, 14), mat.dark, [0.012, 0, 0], [0, 0, Math.PI / 2]);
    P.add(this.racket, new THREE.TorusGeometry(0.03, 0.004, 6, 18, Math.PI * 1.4), mat.dark, [0.04, 0, 0], [0, 0, Math.PI * 0.3]);

    P.finalize();
    this.skinned = buildBody(this, S, F, a, { head: mat.faceSkin, limb: mat.skin, shirt: mat.shirt, shorts: mat.shorts, sock: mat.sock, eye: mat.eye, teeth: mat.teeth, tongue: mat.tongue, lash: mat.lash, collar: mat.collar }, ZONES);
    this.setupDetail();
    // manche de raquette dans la paume ; objets tenus de la main gauche (verre, téléphone…)
    this.racket.position.copy(this.grip.pos); this.racket.quaternion.copy(this.grip.quat);
    const up = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);     // +Y de l'objet : côté pouce
    this.lHold = new THREE.Group(); this.lHold.position.copy(this.gripL.pos); this.lHold.quaternion.copy(this.gripL.quat).multiply(up); this.lHand.add(this.lHold);
    this.rHold = new THREE.Group(); this.rHold.position.copy(this.grip.pos); this.rHold.quaternion.copy(this.grip.quat).multiply(up); this.rHand.add(this.rHold);

    // style personnel (stable pour un même joueur) : posture, démarche, gestes
    {
      let h = 2166136261; for (const ch of String(a.name || '') + (a.skin || 0)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
      const R = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h >>> 0) % 10000) / 10000; };
      this.sty = {
        crouch: 0.75 + R() * 0.55,      // attente plus ou moins fléchie
        lean: -0.04 + R() * 0.14,       // buste penché en avant ou droit
        stride: 0.8 + R() * 0.45,       // amplitude de la foulée
        bounce: 0.5 + R() * 1.0,        // rebond sur les appuis
        wide: R() * 0.06,               // appuis écartés
        racketH: -0.08 + R() * 0.2,     // hauteur de la raquette en attente
        racketOut: -0.06 + R() * 0.14,  // raquette plus ou moins devant
        back: 0.75 + R() * 0.6,         // amplitude de la préparation
        finish: 0.7 + R() * 0.6,        // hauteur / longueur de l'accompagnement
        twist: 0.75 + R() * 0.5,        // rotation des épaules
        tempo: 0.85 + R() * 0.3,        // rythme de la démarche
        sway: R() * 0.06,               // balancement latéral
      };
      Object.assign(this.sty, a.stance || {});
    }
    this.phase = 0;
    this.yaw = 0;
    this.arm = { rx: 0, ry: 1.0, rz: 0.75, elbow: 0.9 };
    this.crouch = 1;
    this.lookYaw = 0;
  }

  buildHead(P, mat, a, F) {
    const h = this.head;
    const Z = ZONES;
    // sourcils poil par poil, mobiles (surprise, colère, effort)
    const browM = new THREE.MeshStandardMaterial({ color: new THREE.Color(a.hair).lerp(new THREE.Color(0x1a100a), 0.45), roughness: 0.8, side: THREE.DoubleSide });
    this.brows = [1, -1].map((sx) => { const m = new THREE.Mesh(browGeometry(F, a, sx), browM); h.add(m); return m; });
    // cheveux : plantés mèche par mèche (HairStyles.js), rien sous la casquette
    const hw0 = a.headwear;
    const covered = hw0 === 'cap' ? Z.cap : hw0 === 'capback' ? Z.capback : hw0 === 'bandana' ? (d) => d.y > 0.33 + 0.12 * d.z && d.y < 0.65 + 0.12 * d.z : hw0 === 'band' || hw0 === 'visor' ? Z.band : null;
    growHair(F, a, covered, { card: (g) => P.add(h, g, mat.hairCard), solid: (g) => P.add(h, g, mat.hair), tie: (g) => P.add(h, g, mat.dark) });
    // barbe : ombre peinte dans la peau (Human.js) + poils individuels
    {
      const B = a.beard, lod = a.lod === 'low' ? 0.3 : 1, bm = new THREE.MeshStandardMaterial({ color: new THREE.Color(a.hair).multiplyScalar(0.8), roughness: 0.75, side: THREE.DoubleSide }); bm.userData = { chunk: 9, keep: 0.4, noShadow: true };
      const hair = (zone, count, len, o = {}) => P.add(h, strands(F, zone, { count: Math.round(count * lod * 1.8), len, width: a.lod === 'low' ? 0.0007 : 0.00032, flow: FLOWS.beard, seed: 31 + (count % 97), ...o }), bm);
      if (B === 'short') hair(Z.beard, 3800, [0.004, 0.007], { lift: 0.45 });
      if (B === 'beard') hair(Z.beard, 5200, [0.007, 0.013], { lift: 0.4 });
      if (B === 'full') hair(Z.beard, 7000, [0.012, 0.024], { lift: 0.38 });
      if (B === 'goatee' || B === 'vandyke') hair(Z.goatee, 1500, [0.006, 0.014], { lift: 0.4 });
      if (B === 'chinstrap') hair(Z.chinstrap, 2600, [0.004, 0.008]);
      if (B === 'mutton') hair(Z.mutton, 2400, [0.006, 0.012]);
      if (B === 'horseshoe') hair(Z.horseshoe, 1700, [0.006, 0.012]);
      if (['moustache', 'goatee', 'full', 'beard', 'vandyke', 'horseshoe', 'short'].includes(B)) hair(Z.moustache, B === 'short' ? 600 : 1100, B === 'short' ? [0.003, 0.005] : [0.006, 0.011], { flow: FLOWS.moustache, lift: 0.3 });
      if (B === 'pencil') hair(Z.pencil, 500, [0.003, 0.005], { flow: FLOWS.moustache });
    }
    // accessoires : coques ajustées au crâne (au-dessus des cheveux), visière et écusson
    const hw = a.headwear;
    const capM = mat.capMat;   // jamais le tissu imprimé du maillot (numéro, nom)
    const front = (y, z, out) => { const q = F.at(0, y, z); return q.multiplyScalar(1).add(new THREE.Vector3(0, -0.112, 0).multiplyScalar(0)).addScaledVector(new THREE.Vector3(0, q.y - 0.112, q.z).normalize(), out); };
    if (hw === 'band' || hw === 'visor') P.add(h, F.shell(Z.band, 0.012, { soft: false, topBoost: 0.004 }), mat.accent);
    if (hw === 'bandana') {
      // bandeau large noué derrière (style Nadal), par-dessus les cheveux
      P.add(h, F.shell((d) => d.y > 0.36 + 0.12 * d.z && d.y < 0.62 + 0.12 * d.z, 0.024, { soft: false, topBoost: 0.016 }), mat.accent);
      for (const sx of [1, -1]) P.add(h, new THREE.ConeGeometry(0.02, 0.09, 8), mat.accent, [sx * 0.02, 0.1, -0.11], [-2.6, 0, sx * 0.3]);
    }
    if (hw === 'cap' || hw === 'capback') {
      const back = hw === 'capback';
      const zone = back ? Z.capback : Z.cap;
      P.add(h, F.shell(zone, 0.02, { soft: false, topBoost: 0.014 }), capM);
      // bouton au sommet
      P.add(h, new THREE.SphereGeometry(0.008, 8, 6), capM, [0, F.at(0, 1, 0).y + 0.034, 0]);
      // visière arrondie, légèrement incurvée
      const vz = back ? -1 : 1;
      const base = front(back ? 0.34 : 0.52, (back ? 0.94 : 0.85) * vz, 0.02);
      const brim = new THREE.CylinderGeometry(0.082, 0.082, 0.008, 24, 1, false, -Math.PI / 2, Math.PI);
      const bp = brim.attributes.position;
      for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); bp.setY(i, bp.getY(i) - x * x * 1.2); }
      brim.computeVertexNormals();
      if (back) brim.rotateY(Math.PI);
      P.add(h, brim, a.capColor != null ? mat.capMat : mat.accent, [base.x, base.y - 0.006, base.z + vz * 0.006], [vz * 0.22, 0, 0], [1, 1, 1.05]);   // collée à la calotte (pas de jour entre les deux)
      if (a.capPatch && !back) {
        const pp = front(0.64, 0.76, 0.024);
        const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.034), new THREE.MeshStandardMaterial({ map: capPatchTexture(), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4 }));
        patch.position.copy(pp); patch.rotation.x = -0.55;
        h.add(patch);
      }
    }
    if (hw === 'visor') {
      const base = front(0.47, 0.87, 0.016);
      P.add(h, new THREE.CylinderGeometry(0.08, 0.08, 0.008, 24, 1, false, -Math.PI / 2, Math.PI), mat.accent, [base.x, base.y, base.z + 0.04], [0.22, 0, 0], [1, 1, 1.05]);
    }
  }

  /** Sac de padel (thermobag) posé au bord du court ou à côté du joueur dans l'éditeur. */
  static makeBag({ main = 0x1565c0, accent = 0xffd400, metal = false } = {}) {
    const g = new THREE.Group();
    const body = new THREE.MeshPhysicalMaterial({ color: main, roughness: metal ? 0.3 : 0.6, metalness: metal ? 0.7 : 0.05, clearcoat: 0.5 });
    const trim = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5 });
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.62, 6, 16), body);
    b.rotation.z = Math.PI / 2; b.scale.set(1, 1, 0.75); b.position.y = 0.17;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.018, 8, 24), trim);
    band.rotation.y = Math.PI / 2; band.scale.set(1, 1, 0.75); band.position.y = 0.17;
    const band2 = band.clone(); band.position.x = 0.22; band2.position.x = -0.22;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 6, 16, Math.PI), trim);
    handle.position.y = 0.33;
    g.add(b, band, band2, handle);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  /** Pose de l'épaule et du coude droits pendant une frappe. */
  static swingPose(sw) {
    const T = sw.dur, t = Math.min(sw.t, T);
    const c = 0.06; // instant de l'impact dans l'animation
    const pre = Math.min(1, t / c), post = t <= c ? 0 : ease((t - c) / (T - c));
    const cz = sw.contactRz;
    const elbow = t <= c ? lerp(0.7, 0.08, pre) : lerp(0.08, 1.0, post);
    if (sw.kind === 'over') {
      return { rx: t <= c ? lerp(-1.1, 0.3, pre) : lerp(0.3, 2.0, post), ry: 0, rz: -1.75, elbow: t <= c ? lerp(1.4, 0.05, pre) : lerp(0.05, 0.6, post) };
    }
    let zStart = cz, zEnd = -0.6;
    if (sw.style === 'lob') { zStart = Math.min(1.3, cz + 0.6); zEnd = -1.3; }
    if (sw.style === 'slice') { zStart = cz - 0.6; zEnd = cz + 0.5; }
    const ry = sw.kind === 'fore'
      ? (t <= c ? lerp(-1.5, 0, pre) : lerp(0, 1.9, post))
      : (t <= c ? lerp(-2.3, -Math.PI, pre) : lerp(-Math.PI, -4.4, post));
    const rz = t <= c ? lerp(zStart, cz, pre) : lerp(cz, zEnd, post);
    return { rx: 0, ry, rz, elbow: sw.kind === 'back' ? elbow * 0.6 : elbow };
  }

  /**
   * @param {object} s  { speed, fwd, side, yaw, look, armed:{kind,charge}|null, swing|null, ready }
   *   fwd/side : composantes de la vitesse dans le repère du joueur (m/s)
   *   look : angle (rad) de la balle par rapport au regard, pour la tête
   */
  /** Met un objet dans la main (gauche par défaut) : son axe Y suit le creux de la main. */
  hold(obj, right = false) { (right ? this.rHold : this.lHold).add(obj); return obj; }

  /** Pas d'allègement : petit saut d'équilibre quand l'adversaire frappe. */
  splitStep() { this.split = 0.32; }

  /** Sueur : la peau brille davantage quand le joueur se fatigue (0 à 1). */
  setSweat(k) {
    k = Math.max(0, Math.min(1, k));
    if (Math.abs(k - (this._sweat ?? -1)) < 0.02) return;
    this._sweat = k;
    for (const m of [this.mat.skin, this.mat.faceSkin]) {
      if (!m) continue;
      m.userData.r0 ??= m.roughness;
      m.roughness = m.userData.r0 - 0.22 * k;
      m.clearcoat = 0.35 * k; m.clearcoatRoughness = 0.35;
    }
  }

  /** Réaction après un point : 'joy' (poing levé), 'sad' (mains sur les hanches, tête basse). */
  setMood(kind, dur = 2.2, variant = null) {
    this.mood = kind; this.moodT = dur; this.moodDur = dur;
    // chacun réagit à sa façon, et pas deux fois pareil de suite
    const V = kind === 'joy' ? ['fist', 'racket', 'clap', 'point', 'vamos', 'five'] : ['hips', 'head', 'tap', 'sky', 'knees'];
    let v = variant || V[Math.floor(Math.random() * V.length)];
    if (!variant && v === this.moodVar) v = V[(V.indexOf(v) + 1) % V.length];
    this.moodVar = v;
  }

  /** Visage vivant : clignements, regard, parole, sourire, effort, colère, déception. */
  animFace(dt, s) {
    const t = this._ft = (this._ft ?? Math.random() * 50) + dt, w = this.face.w, I = this.face.i;
    this._blinkIn = (this._blinkIn ?? 1 + Math.random() * 3) - dt;
    if (this._blinkIn <= 0) { this._blink = 0.17; this._blinkIn = Math.random() < 0.15 ? 0.3 : 1.8 + Math.random() * 3.8; }
    let close = 0;
    if (this._blink > 0) { this._blink -= dt; const u = 1 - Math.max(0, this._blink) / 0.17; close = u < 0.35 ? u / 0.35 : Math.max(0, 1 - (u - 0.35) / 0.65); }
    const effort = s.swing && s.swing.t < s.swing.dur * 0.55 ? 1 : s.armed && s.armed.charge > 0.5 ? 0.45 : 0, tired = this._sweat || 0;
    const mood = this.moodT > 0 ? this.mood : s.face || null, joy = mood === 'joy' ? 1 : 0, sad = mood === 'sad' ? 1 : 0, angry = mood === 'angry' || this._flushT > 0 ? 1 : 0;
    // parole : syllabes irrégulières, bouche ouverte / arrondie / étirée
    const T = this.talking ? Math.max(0, Math.sin(t * 2.1) * 0.35 + 0.75) : 0, syl = Math.abs(Math.sin(t * 11.3) * Math.sin(t * 6.1 + 1.3)), rd = Math.max(0, Math.sin(t * 4.7 + 0.6));
    const base = this._smileK ??= 0.05 + ((String(this.app.name || '').length * 7) % 5) * 0.045;
    const G = {
      blink: Math.max(close, tired * 0.12), squint: Math.max(joy * 0.45, effort * 0.6, angry * 0.45),
      open: Math.max(T * syl * 0.5, joy * (0.32 + 0.12 * Math.sin(t * 9)), effort * 0.22, tired > 0.35 ? (0.1 + 0.08 * Math.sin(t * 3.6)) * tired : 0),
      oo: T * rd * (1 - syl) * 0.5, smile: Math.max(joy * 0.95, base * (1 - sad) * (1 - angry), T * 0.15), frown: Math.max(sad * 0.8, angry * 0.5), teeth: Math.max(effort * 0.7, angry * 0.3),
      browUp: Math.max(joy * 0.35, T * 0.5 * Math.max(0, Math.sin(t * 1.7))), browDown: Math.max(effort * 0.9, angry, s.ready ? 0.25 : 0), browIn: sad * 0.9,
    };
    const k = 1 - Math.exp(-dt * 16);
    for (const n in I) { const g = G[n] ?? 0, i = I[n]; w[i] += (g - w[i]) * (n === 'blink' ? 1 - Math.exp(-dt * 45) : k); }
    const up = w[I.browUp] || 0, dn = w[I.browDown] || 0, bi = w[I.browIn] || 0;
    this.brows.forEach((b, i) => { b.position.set(0, up * 0.0055 - dn * 0.004 + bi * 0.002, dn * 0.001); b.rotation.z = (i ? 1 : -1) * (bi * 0.035 - dn * 0.03); });
    // regard : petites saccades, suit la balle ou l'interlocuteur avant la tête
    this._sacIn = (this._sacIn ?? 0) - dt;
    if (this._sacIn <= 0) { this._sacIn = 0.35 + Math.random() * 1.5; this._sac = [(Math.random() - 0.5) * 0.16, (Math.random() - 0.5) * 0.08]; }
    this._sac ??= [0, 0];
    const ey = clamp((s.look || 0) - this.chest.rotation.y - this.lookYaw, -0.45, 0.45) + this._sac[0], ex = clamp(-(this._hd || 0) * 0.3 + this._sac[1], -0.25, 0.25), q = 1 - Math.exp(-dt * 30);
    this._ey = (this._ey || 0) + (ey - (this._ey || 0)) * q; this._ex = (this._ex || 0) + (ex - (this._ex || 0)) * q;
    for (const e of this.eyes) e.rotation.set(this._ex, this._ey, 0);
  }

  /** Le visage rougit (colère) pendant `dur` secondes. */
  flush(dur = 2.5) { this._flushT = dur; this._flushDur = dur; }

  /** Libère la mémoire graphique du personnage (maillages et squelette ; matériaux et textures sont partagés ou légers). */
  dispose() {
    this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.skeleton) o.skeleton.dispose(); } });
  }

  /**
   * Niveau de détail automatique, selon la taille à l'écran : au-delà d'une dizaine de mètres, silhouette
   * allégée, moins de mèches, ni cils ni dents. Aucun maillage n'est reconstruit.
   */
  setupDetail() {
    const M = this.skinned, thin = [], small = [M.lashes, M.teeth, M.tongue].filter(Boolean), two = [M.head, M.arms, M.legs].filter((m) => m?.geometry.userData.near);
    this.head.traverse((o) => { if (o.userData.thin) thin.push(o); });
    if (!two.length && !thin.length) return;
    const p = new THREE.Vector3(); let far = false;
    M.head.onBeforeRender = (r, sc, cam) => {
      if (!cam.isPerspectiveCamera) return;
      const e = cam.matrixWorld.elements, d = p.setFromMatrixPosition(this.head.matrixWorld).distanceTo({ x: e[12], y: e[13], z: e[14] }) * 1.5 / cam.projectionMatrix.elements[5];
      const f = far ? d > 8 : d > 9.5; if (f === far) return; far = f;
      for (const m of two) { const u = m.geometry.userData; m.geometry.setDrawRange(f ? u.near : 0, f ? u.far : u.near); }
      for (const m of thin) m.geometry.setDrawRange(0, f ? Math.floor(m.geometry.attributes.position.count * m.userData.thin / 18) * 18 : Infinity);
      for (const m of small) m.visible = !f;
    };
  }
  animate(dt, s) {
    // visage rouge de colère, qui revient progressivement
    if (this._flushT > 0 || this._flushOn) {
      this._flushT = Math.max(0, (this._flushT || 0) - dt);
      const k = this._flushT > 0 ? Math.min(1, this._flushT / Math.min(0.8, this._flushDur)) : 0;
      for (const m of [this.mat.faceSkin, this.mat.skin]) {
        if (!m) continue;
        m.userData.base ??= m.color.clone();
        m.color.copy(m.userData.base).lerp(new THREE.Color(0xff3a2a), 0.55 * k);
      }
      this._flushOn = k > 0;
    }
    const run = Math.min(1, s.speed / 4.5);
    // démarche décontractée (promenade) : cadence naturelle, environ 2 pas par seconde en marchant
    this.phase += dt * Math.max(cadence(s.speed, s.casual, this.sty.tempo), s.speed < 0.3 ? Math.min(8, Math.abs(this._yv || 0) * 3.2) : 0);
    const ph = this.phase;
    const fwdK = s.speed > 0.1 ? s.fwd / s.speed : 0;
    const sideK = s.speed > 0.1 ? s.side / s.speed : 0;

    // orientation (lissée)
    let dy = s.yaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    // rotation amortie (vitesse angulaire lissée) : pas de pivot sec
    this._yv = (this._yv || 0) + (dy * 90 - (this._yv || 0) * 17) * dt;
    this.yaw += this._yv * dt;
    this.root.rotation.set(0, this.yaw, 0);

    // ---------------- bras (cinématique inverse) + flexion
    let snap = false, jump = 0;
    let crouchT = s.ready ? 1 : 0.4;
    const pelvisY = this.pelvis.position.y;
    const toChest = (h) => h / (this.root.scale.y || 1) - (pelvisY + 0.28);
    let st;
    let lunge = null;
    if (s.swing?.contactPos) {
      // position de l'impact dans le repère du joueur (calculée au début du geste)
      if (!s.swing._loc) {
        this.root.updateMatrixWorld(true);
        const loc = this.body.worldToLocal(s.swing.contactPos.clone());
        s.swing._loc = loc;
        if (s.swing.kind !== 'over') s.swing.kind = loc.x > 0.12 ? 'back' : 'fore';
      }
      // fente : le corps va vers la balle quand elle est loin du bras
      // distance horizontale épaule -> balle ; au-delà de ~0,8 m, le corps s'allonge vers elle
      const loc = s.swing._loc, sx = loc.x + 0.2, d = Math.hypot(sx, loc.z);
      const need = Math.min(0.75, Math.max(0, d - 0.72));
      if (need > 0) lunge = { x: (sx / d) * need, z: (loc.z / d) * need };
    }
    if (s.swing) {
      st = { mode: 'swing', kind: s.swing.kind === 'over' ? 'over' : s.swing.kind === 'back' ? 'back' : 'fore', t: s.swing.t, dur: s.swing.dur, style: s.swing.style, hc: toChest(s.swing.contactH ?? 1) };
      snap = true;
      const k = Math.sin(Math.PI * Math.min(1, s.swing.t / s.swing.dur));
      if (s.swing.jump) jump = k * s.swing.jump;
      if (s.swing.contactH < 0.8) crouchT = 1 + (0.8 - s.swing.contactH) * 4;
      else crouchT = 1.15;
    } else if (s.armed) {
      st = { mode: 'armed', kind: s.armed.kind === 'over' ? 'over' : s.armed.kind === 'back' ? 'back' : 'fore', charge: Math.min(1, s.armed.charge * 1.4 + 0.2), hc: 0 };
      crouchT = s.armed.kind === 'over' ? 1.0 : 1.35;
    } else if (s.speed > 0.35) st = { mode: 'run', run: Math.max(run, clamp((s.speed - 0.15) / 1.3, 0, 1) * 0.55), ph };
    else st = { mode: 'idle' };
    // fente vers la balle pendant la frappe, puis retour
    const lw = s.swing ? 1 - smoothstep(0.35, 1, s.swing.t / s.swing.dur) : 0;
    const tx = lunge ? lunge.x * lw : 0, tz = lunge ? lunge.z * lw : 0;
    const lk = lunge ? 1 : 1 - Math.exp(-dt * 8);
    this.body.position.x += (tx - this.body.position.x) * lk;
    this.body.position.z += (tz - this.body.position.z) * lk;
    const P = armPose(st);
    if (s.casual && (st.mode === 'idle' || st.mode === 'run')) {
      // bras le long du corps qui se balancent à l'opposé des jambes ; pliés en courant
      const runK = clamp((s.speed - 2.2) / 1.6, 0, 1), walkK = clamp(s.speed / 1.4, 0, 1);
      const sw = Math.sin(this.phase - 0.25) * (0.19 * walkK + 0.13 * runK);
      // coudes légèrement fléchis, la main avance un peu vers l'intérieur
      P.H.set(-0.22 - 0.02 * runK + Math.max(0, -sw) * 0.06, -0.46 + 0.2 * runK + Math.abs(sw) * 0.16, 0.06 - sw + 0.08 * runK);
      P.LH.set(0.22 + 0.02 * runK - Math.max(0, sw) * 0.06, -0.46 + 0.2 * runK + Math.abs(sw) * 0.16, 0.06 + sw + 0.08 * runK);
      P.D.set(-0.05, -1, 0.25); P.F.set(1, 0, 0);
      P.twist = sw * 0.35; P.hips = -sw * 0.25; P.lean = 0.03 + 0.12 * runK;
      // petites occupations quand on est à l'arrêt
      if (s.seat != null) { // mains posées sur les cuisses, dos calé ou penché
        const t = this._sitT = (this._sitT || 0) + dt, sv = this._sitV ?? 0;
        P.H.set(-0.13, -0.2, 0.27); P.LH.set(0.13, -0.2, 0.27); P.D.set(0, -0.3, 1); P.lean = sv === 2 ? 0.02 : 0.1; P.twist = 0.06 * Math.sin(t * 0.31);
        if (s.pose === 'elbows') { P.lean = 0.62; P.H.set(-0.05, -0.24, 0.34); P.LH.set(0.05, -0.23, 0.36); }
        if (s.pose === 'table') { P.lean = 0.2; P.H.set(-0.15, -0.1, 0.36); P.LH.set(0.15, -0.1, 0.36); }
      }
      if (s.speed < 0.3 && s.pose) {
        const t = this.phase2 = (this.phase2 || 0) + dt;
        if (s.pose === 'hips') { P.LH.set(0.2, -0.2, -0.04); P.H.set(-0.21, -0.22, -0.02); }
        else if (s.pose === 'phone') { if (Math.sin(t * 0.13 + (this.sty?.finish || 0) * 40) > 0.1) { P.LH.set(0.115, 0.3, 0.13); P.pole = POLE_PHONE; P.roll = -0.5; } else { P.LH.set(0.05, -0.02, 0.27); P.H.set(-0.05, -0.1, 0.24); P.nod = 0.42; } }   // au téléphone, ou en train d'écrire un message
        else if (s.pose === 'drink') { const sip = Math.max(0, Math.sin(t * 0.9)) ** 6; P.LH.set(0.12 - 0.06 * sip, -0.12 + 0.385 * sip, 0.2 + 0.03 * sip); }
        else if (s.pose === 'chat') { P.H.set(-0.22, -0.2 + 0.12 * Math.max(0, Math.sin(t * 2.3)), 0.18); P.LH.set(0.22, -0.25 + 0.1 * Math.max(0, Math.sin(t * 1.7 + 1)), 0.16); }
        else if (s.pose === 'arms') { P.LH.set(0.04, -0.08, 0.16); P.H.set(-0.04, -0.06, 0.17); }
        else if (s.pose === 'photoL' || s.pose === 'photoR') {
          // photo : un bras autour de l'épaule de l'autre, l'autre main fait un pouce levé
          const L = s.pose === 'photoL';
          if (L) { P.LH.set(0.42, 0.22, -0.02); P.H.set(-0.2, 0.05, 0.25); } else { P.H.set(-0.42, 0.22, -0.02); P.LH.set(0.2, 0.05, 0.25); }
          P.D.set(0, -1, 0.2); P.lean = 0.02;
        }
        else if (s.pose === 'press') { const k = Math.max(-0.2, s.bouleK || 0); P.H.set(-0.26, 0.24 + 0.46 * k, 0.04); P.LH.set(0.26, 0.24 + 0.46 * k, 0.04); P.D.set(0, 1, 0); P.lean = 0.0; }
        else if (s.pose === 'rope') { const c = Math.cos(t * 9), sn = Math.sin(t * 9); P.H.set(-0.3 + 0.03 * c, -0.32 + 0.03 * sn, 0.12); P.LH.set(0.3 - 0.03 * c, -0.32 + 0.03 * sn, 0.12); P.lean = 0.05; }
        else if (s.pose === 'boule') {
          // lancer de pétanque par en dessous : bras tendu qui recule puis part vers l'avant
          const k = s.bouleK || 0;
          P.H.set(-0.2, -0.48 + 0.3 * Math.max(0, k), 0.08 + 0.42 * k);
          P.D.set(0, -1, 0.2); P.LH.set(0.24, -0.3, 0.12);
          P.lean = 0.2 + 0.35 * (s.squat || 0); P.twist = -0.15 * k;
          if (s.handKnee) { P.LH.set(0.12, -0.62, 0.26); P.lean = 0.45; }   // debout, la main posée sur le genou (Timéo)
        }
      }
    }
    // personnalisation du geste
    const Y = this.sty;
    if (st.mode === 'idle' && !s.casual) { P.H.y += Y.racketH; P.H.z += Y.racketOut; P.LH.y += Y.racketH * 0.8; P.LH.z += Y.racketOut; }
    // raquette tenue d'une seule main, bras libre relâché le long du corps (style décontracté)
    if (Y.oneHand && !s.casual && (st.mode === 'idle' || st.mode === 'run')) {
      P.LH.set(0.24, -0.5, 0.02);
      if (st.mode === 'idle') { P.H.set(-0.26, -0.42, 0.14); P.D.set(-0.15, -0.35, 0.92); P.F.set(1, 0, 0.1); }
    }
    // réactions après un point
    if (this.moodT > 0) this.moodT -= dt;
    const mood = this.moodT > 0 && (st.mode === 'idle' || st.mode === 'run') ? this.mood : null;
    const mv = this.moodVar;
    this._mt = (this._mt || 0) + dt;
    if (mood === 'joy') {
      const u = 1 - this.moodT / this.moodDur, pump = Math.max(0, Math.sin(u * Math.PI * 5)), t = this._mt;
      if (mv === 'racket') { P.H.set(-0.3, 0.62 + 0.05 * pump, 0.05); P.D.set(0, 1, 0.1); P.F.set(0, 0, 1); P.LH.set(0.3, 0.6 + 0.05 * pump, 0.05); P.lean -= 0.1; }
      else if (mv === 'clap') { const k = Math.abs(Math.sin(t * 11)); P.LH.set(0.05 + 0.13 * k, 0.05, 0.32); P.H.set(-0.05 - 0.13 * k, 0.05, 0.32); P.D.set(-0.35, -0.75, 0.55); P.F.set(1, 0, 0); }
      else if (mv === 'point') { P.LH.set(0.14, 0.72, 0.12); P.H.set(-0.26, -0.4, 0.1); P.D.set(-0.1, -1, 0.3); P.F.set(1, 0, 0); P.lean -= 0.08; }
      else if (mv === 'vamos') { P.LH.set(0.22, -0.08 + 0.06 * pump, 0.26); P.H.set(-0.22, -0.08 + 0.06 * pump, 0.26); P.D.set(-0.2, -0.6, 0.8); P.F.set(1, 0, 0); P.lean += 0.25; }
      else if (mv === 'five') { P.LH.set(0.46, 0.28, 0.22); P.H.set(-0.26, -0.35, 0.12); P.D.set(-0.1, -1, 0.3); P.F.set(1, 0, 0); }
      else { P.LH.set(0.27, 0.12 + 0.26 * pump, 0.2); P.H.set(-0.42, 0.42 + 0.08 * pump, 0.02); P.D.set(-0.45, 1, -0.05); P.F.set(0, 0, 1); P.lean -= 0.06; }   // poing serré, raquette levée
    } else if (mood === 'sad') {
      const t = this._mt;
      if (mv === 'head') { P.LH.set(0.1, 0.6, 0.03); P.H.set(-0.12, 0.58, 0.03); P.D.set(0.1, 1, -0.4); P.F.set(1, 0, 0); }
      else if (mv === 'tap') { P.H.set(-0.24, -0.45, 0.16); P.D.set(0.2, -1, 0.35 + 0.18 * Math.sin(t * 8)); P.F.set(1, 0, 0); P.LH.set(0.22, -0.4, 0.05); P.lean += 0.2; }
      else if (mv === 'sky') { P.LH.set(0.44, -0.05, 0.22); P.H.set(-0.44, -0.05, 0.22); P.D.set(-0.5, -0.4, 0.6); P.F.set(1, 0, 0); P.lean -= 0.05; }
      else if (mv === 'knees') { P.LH.set(0.14, -0.55, 0.34); P.H.set(-0.14, -0.55, 0.34); P.D.set(0, -0.6, 0.8); P.F.set(1, 0, 0); P.lean += 0.5; }
      else { P.LH.set(0.2, -0.2, -0.04); P.H.set(-0.21, -0.22, -0.02); P.D.set(-0.2, -1, 0.15); P.F.set(1, 0, 0); P.lean += 0.12; }   // mains sur les hanches
    } else if (st.mode === 'idle' && !s.ready && !s.casual && s.speed < 0.25) {
      // petits gestes entre les points : vérifier son tamis, s'essuyer le front, faire tourner la raquette
      this._fidT = (this._fidT ?? 3 + Math.random() * 5) - dt;
      if (this._fidT <= 0 && !this._fid) { this._fid = ['strings', 'wipe', 'spin', 'strings'][Math.floor(Math.random() * 4)]; this._fidD = 2.2; }
      if (this._fid) {
        this._fidD -= dt;
        const t = this._mt;
        if (this._fid === 'strings') { P.H.set(-0.1, 0.12, 0.36); P.D.set(0.25, 0.95, 0.15); P.F.set(0, 0, 1); P.LH.set(0.04, 0.2, 0.4); }
        else if (this._fid === 'wipe') { const k = Math.max(0, Math.sin(Math.min(1, (2.2 - this._fidD) / 1.4) * Math.PI)); P.LH.set(0.12 - 0.1 * k, 0.1 + 0.48 * k, 0.15); }
        else if (this._fid === 'spin') { P.H.set(-0.22, -0.15, 0.3); P.D.set(0, 0.5, 0.86); P.F.set(Math.cos(t * 11), 0, Math.sin(t * 11)); }
        if (this._fidD <= 0) { this._fid = null; this._fidT = 5 + Math.random() * 6; }
      }
    }
    if (!(st.mode === 'idle' && !s.ready) && this._fid) this._fid = null;
    // glissade : gros coup de frein après un sprint, on se laisse glisser jambes écartées
    const prevS = this._prevSpeed ?? s.speed;
    if (!s.casual && prevS > 3.4 && dt > 0 && (prevS - s.speed) / dt > 9 && !this.slideT) this.slideT = 0.42;
    this._prevSpeed = s.speed;
    if (this.slideT > 0) { this.slideT = Math.max(0, this.slideT - dt); P.lean -= 0.12 * Math.sin((this.slideT / 0.42) * Math.PI); if (this.slideT === 0) this.slideT = null; }
    if (st.mode === 'armed' || (st.mode === 'swing' && st.t / st.dur < 0.1)) {
      P.H.z = P.H.z * Y.back; P.H.x *= 0.9 + 0.1 * Y.back; P.twist *= Y.twist;
    } else if (st.mode === 'swing') {
      P.H.y += (P.H.y - 0.0) * (Y.finish - 1) * 0.6; P.H.x *= 0.85 + 0.15 * Y.finish; P.twist *= Y.twist;
    }
    P.lean += Y.lean;
    // frappe réelle : à l'impact, le centre du tamis est placé sur la balle
    if (s.swing?.contactPos && this.chest.parent) {
      const u = s.swing.t / s.swing.dur;
      const w = 1 - smoothstep(0.1, 0.32, u);
      if (w > 0) {
        this.root.updateMatrixWorld(true);
        const cl = this.chest.worldToLocal(s.swing.contactPos.clone());
        // la raquette prolonge la ligne épaule -> balle (un peu relevée), la main juste avant
        const D = cl.clone().sub(this.rShoulder.position).normalize();
        D.y += 0.25; D.normalize();
        P.D.lerp(D, w);
        const Hc = cl.clone().addScaledVector(D, -0.33);
        // portée du bras : on garde la main atteignable depuis l'épaule
        const sh = this.rShoulder.position, v = Hc.clone().sub(sh), L = v.length();
        if (L > 0.6) Hc.copy(sh).addScaledVector(v, 0.6 / L);
        P.H.lerp(Hc, w);
      }
    }
    const ik = this.ik || (this.ik = { H: P.H.clone(), D: P.D.clone(), F: P.F.clone(), LH: P.LH.clone(), twist: 0, hips: 0, lean: 0.1 });
    // lissage : rapide mais jamais instantané (sauf l'impact, la raquette doit être sur la balle)
    const kk = snap ? (s.swing.t < s.swing.dur * 0.12 ? 1 - Math.exp(-dt * 60) : 1 - Math.exp(-dt * 16)) : 1 - Math.exp(-dt * (s.armed ? 9 : 5.5));
    ik.H.lerp(P.H, kk); ik.D.lerp(P.D, kk); ik.F.lerp(P.F, kk); ik.LH.lerp(P.LH, 1 - Math.exp(-dt * 10));
    ik.twist += (P.twist - ik.twist) * kk * 0.8; ik.hips += (P.hips - ik.hips) * kk * 0.7; ik.lean += (P.lean - ik.lean) * (1 - Math.exp(-dt * 10));
    const over = st.kind === 'over' && st.mode !== 'idle';
    poseRacketArm(this, ik.H, ik.D, ik.F, over ? POLE_OVER : POLE_R, snap ? 1 - Math.exp(-dt * 40) : 1 - Math.exp(-dt * 14));
    poseFreeArm(this.lShoulder, this.lElbow, this.lTwist, this.lHand, this.lShoulder.position, ik.LH, P.pole || POLE_L, false, s.wristL || 0, s.rollL ?? P.roll ?? 0);
    // doigts : refermés sur le manche ou sur un objet, poing serré, ou détendus
    { const h = this.hands, set = (n, v) => { h.w[h.i[n]] += (v - h.w[h.i[n]]) * (1 - Math.exp(-dt * 12)); };
      const fist = mood === 'joy' && (mv === 'fist' || mv === 'vamos') ? 1 : 0, press = s.pose === 'press' || s.pose === 'rope';
      set('gripR', this.racket.visible || this.rHold.children.length || press ? 1 : 0); set('fistR', this.racket.visible ? 0 : fist);
      set('gripL', this.lHold.children.length || press ? 1 : 0); set('fistL', this.lHold.children.length ? 0 : fist); }
    const twist = ik.twist, lean = ik.lean;
    this.pelvis.rotation.y = THREE.MathUtils.clamp(ik.hips, -0.3, 0.3);

    // ---------------- pas d'allègement : envol bref puis réception jambes fléchies
    if (this.split > 0 && !s.swing && !s.armed) {
      this.split -= dt;
      const u = 1 - this.split / 0.32, air = Math.max(0, Math.sin(Math.min(1, u / 0.5) * Math.PI));
      jump += air * 0.09; this._tuck = air;
      if (u > 0.5) this.crouch = Math.max(this.crouch, 1.5); else if (u < 0.12) this.crouch = Math.max(this.crouch, 1.25);
    } else { this.split = 0; this._tuck = 0; }

    // ---------------- jambes (appuis réels, Gait.js)
    const moving = !s.swing && !s.armed;
    if (moving) crouchT = s.ready ? 1.15 * this.sty.crouch - 0.35 * run : 0.3;
    if (this.slideT > 0) crouchT = Math.max(crouchT, 1.6);
    this.crouch += (crouchT - this.crouch) * (1 - Math.exp(-dt * 7));
    // appuis décalés : pied gauche devant en coup droit et en smash, pied droit devant en revers
    const stag = s.casual ? 0.02 : st.mode === 'armed' || st.mode === 'swing' ? (st.kind === 'back' ? -0.15 : 0.15) : 0;
    const bp = this.body.position, lun = Math.hypot(bp.x, bp.z) > 0.03 ? { x: bp.x, z: bp.z } : null;
    const g = walk(this, { dt, ph, speed: s.seat != null ? 0 : s.speed, fwd: fwdK, side: sideK, run: s.casual ? smoothstep(2, 3.8, s.speed) : run, crouch: this.crouch, casual: !!s.casual, ready: !!s.ready || !moving, stag, slide: this.slideT > 0, tuck: this._tuck, jump: s.swing?.jump ? jump : 0, squat: s.squat || 0, seat: s.seat ?? null, rest: s.rest || 0, lunge: lun, turn: this._yv || 0 });
    const fwdA = Math.abs(fwdK), sitting = this._gait.sit;
    if (moving) this.pelvis.rotation.y += Math.sin(ph) * 0.1 * g * fwdA;
    this.body.position.y = jump;

    // buste, rotation des épaules, tête vers la balle
    // inertie : le buste part en avant quand on accélère, en arrière quand on freine
    const sp0 = this._accS ?? s.speed; const acc = dt > 0 ? (s.speed - sp0) / dt : 0; this._accS = s.speed;
    this._accL = (this._accL || 0) + (Math.max(-0.18, Math.min(0.18, acc * 0.02)) - (this._accL || 0)) * (1 - Math.exp(-dt * 6));
    // respiration, un peu plus ample après l'effort
    const br = Math.sin((this._br = (this._br || Math.random() * 9) + dt * (1.5 + 2.6 * (this._sweat || 0)))) * (0.008 + 0.016 * (this._sweat || 0));
    this.chest.rotation.x = br - 0.02;
    this.spine.rotation.x += ((lean + run * 0.12 * Math.max(0, fwdK) + this._accL) - this.spine.rotation.x) * (1 - Math.exp(-dt * 7));
    this.chest.rotation.y = twist - this.pelvis.rotation.y - (moving ? Math.sin(ph) * 0.16 * g * fwdA : 0);
    this.chest.rotation.z = sideK * run * 0.06 - this.pelvis.rotation.z * 0.85;
    const look = clamp((s.look || 0) - this.chest.rotation.y, -1.0, 1.0);
    this.lookYaw += (look - this.lookYaw) * (1 - Math.exp(-dt * 8));
    this.head.rotation.y = this.lookYaw;
    this.head.rotation.x = -this.spine.rotation.x * 0.6;
    // tête basse après un point perdu, relevée après un point gagné
    const HD = { sky: -0.35, point: -0.38, knees: 0.15, head: 0.2, tap: 0.45, vamos: 0.1, clap: -0.05 };
    const hdT = this.moodT > 0 ? (HD[this.moodVar] ?? (this.mood === 'sad' ? 0.38 : -0.15)) : this._fid === 'strings' ? 0.3 : 0;
    this._hd = (this._hd || 0) + (hdT + (P.nod || 0) - (this._hd || 0)) * (1 - Math.exp(-dt * 5));
    this.head.rotation.x += this._hd;
    this.neck.quaternion.identity().slerp(this.head.quaternion, 0.5);
    this.animFace(dt, s);
  }
}
