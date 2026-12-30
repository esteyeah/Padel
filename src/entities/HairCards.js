// ============================================================================
//  Cheveux et barbes en « mèches » (hair cards), comme dans les jeux :
//  des centaines de petites bandes transparentes texturées de fines mèches,
//  plantées sur le crâne et orientées selon la coupe (raie, frange, gravité,
//  ondulations). Une coque sombre en dessous évite de voir le cuir chevelu.
// ============================================================================
import * as THREE from 'three';
import { CY } from './Human.js';

let _strand = null;

/** Texture de mèche : brins très fins, bouts effilés à des hauteurs différentes (4 mèches différentes côte à côte). */
export function strandTexture() {
  if (_strand) return _strand;
  const W = 256, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let col = 0; col < 4; col++) {
    g.save(); g.beginPath(); g.rect(col * 64, 0, 64, H); g.clip();
    for (let i = 0; i < 30; i++) {
      const u = (rnd() + rnd()) / 2, x0 = col * 64 + 5 + u * 54, len = H * (1 - Math.abs(u - 0.5) * 0.9) * (0.72 + rnd() * 0.3), dr = (0.5 - u) * 16 + (rnd() - 0.5) * 6, w0 = 1.5 + rnd() * 1.5;
      g.fillStyle = `rgba(255,255,255,${0.75 + rnd() * 0.25})`; const y0 = rnd() * 34; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 - w0 * 1.6 + dr * 0.3, len * 0.55, x0 + dr, len); g.quadraticCurveTo(x0 + w0 * 1.6 + dr * 0.3, len * 0.55, x0, y0); g.fill();
    }
    g.restore();
  }
  _strand = new THREE.CanvasTexture(c); _strand.anisotropy = 8; return _strand;
}

/**
 * Matériau de cheveux : reflet le long des brins (Kajiya-Kay, deux lobes : blanc et teinté),
 * racines sombres, nuance propre à chaque mèche. cards : bandes à alpha ; sinon coque sous les mèches.
 */
export function hairMaterial(color, { cards = true } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.75, specularIntensity: 0.12, side: THREE.DoubleSide, vertexColors: cards, alphaMap: cards ? strandTexture() : null, alphaTest: cards ? 0.35 : 0, alphaToCoverage: false, envMapIntensity: 0.35 });
  m.onBeforeCompile = (sh) => {
    // de loin, les brins sont plus fins qu'un pixel : on garde la même densité apparente (sinon la chevelure se mouchette)
    if (cards) sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `{ vec2 hx = dFdx( vAlphaMapUv ) * 256.0, hy = dFdy( vAlphaMapUv ) * 256.0; float hl = 0.5 * log2( max( max( dot( hx, hx ), dot( hy, hy ) ), 1.0 ) ); diffuseColor.a *= 1.0 + hl * 0.55; }\n#include <alphatest_fragment>`);
    sh.vertexShader = `attribute vec3 aDir;\nvarying vec3 vDir; varying float vShade;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDir = normalize(normalMatrix * aDir); vShade = fract(sin(dot(floor(position * 120.0), vec3(12.98, 78.2, 37.7))) * 43758.5);');
    sh.fragmentShader = `varying vec3 vDir; varying float vShade;\n${sh.fragmentShader}`
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;\n vec3 hairT = normalize(vDir);')
      .replace('#include <lights_physical_pars_fragment>', `vec3 hairTg;\n${THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `
        float tl = dot( hairTg, directLight.direction ), tv = dot( hairTg, geometryViewDir ), sl = sqrt( max( 0.0, 1.0 - tl * tl ) ), sv = sqrt( max( 0.0, 1.0 - tv * tv ) );
        float kk = max( 0.0, sl * sv - tl * tv ), front = smoothstep( -0.25, 0.35, dot( geometryNormal, directLight.direction ) );
        reflectedLight.directSpecular += directLight.color * front * ( pow( kk, 90.0 ) * 0.04 + pow( max( 0.0, kk - 0.02 ), 14.0 ) * 0.22 * material.diffuseColor );
        reflectedLight.directDiffuse += max( 0.0, sl * front - dotNL ) * 0.35 * directLight.color * BRDF_Lambert( material.diffuseColor );
        vec3 irradiance = dotNL * directLight.color;`)}`)
      .replace('#include <lights_fragment_begin>', 'hairTg = normalize(hairT + normal * (vShade - 0.5) * 0.18);\n#include <lights_fragment_begin>');
  };
  m.customProgramCacheKey = () => `hair-${cards}`;
  return m;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Plante des mèches sur une zone du crâne.
 * @param F     repère de tête : F.at(x,y,z) donne la surface dans une direction canonique
 * @param zone  prédicat sur la direction unitaire d
 * @param o     { count, width, segs, len(d), flow(d), lift(d), out(d), gravity, wave, coil, free, back }
 *              flow absent : pousse droit (boucles) ; coil : rayon des frisures ; free : les pointes peuvent tomber sous le crâne
 */
export function hairCards(F, zone, o) {
  const N = o.count, segs = o.segs, pos = [], nor = [], uv = [], col = [], dirs = [];
  let seed = o.seed ?? 17; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const golden = Math.PI * (3 - Math.sqrt(5)), C = new THREE.Vector3(0, CY, 0), v3 = () => new THREE.Vector3();
  const d = v3(), side = v3(), p = v3(), q = v3(), rr = v3(), n = v3(), n2 = v3(), cd = v3();
  for (let i = 0; i < N; i++) {
    const y = 1 - (i + 0.5) * (2 / N), r = Math.sqrt(1 - y * y), th = i * golden;
    d.set(Math.cos(th) * r + (rnd() - 0.5) * 0.05, y + (rnd() - 0.5) * 0.05, Math.sin(th) * r + (rnd() - 0.5) * 0.05).normalize();
    // implantation irrégulière : la lisière varie d'une mèche à l'autre
    cd.copy(d); cd.y -= rnd() * 0.045; if (!zone(cd)) continue;
    const root = F.at(d.x, d.y, d.z); n.subVectors(root, C).normalize();
    const L = o.len(d) * (0.72 + rnd() * 0.5), out = o.out(d) * (0.55 + rnd() * 0.55), lift = o.lift(d) * (0.7 + rnd() * 0.6), jit = 0.32;
    const f = o.flow ? o.flow(d) : new THREE.Vector3(rnd() - 0.5, rnd() - 0.55, rnd() - 0.5); f.x += (rnd() - 0.5) * jit; f.y += (rnd() - 0.5) * jit; f.z += (rnd() - 0.5) * jit;
    f.addScaledVector(n, -f.dot(n)); if (f.lengthSq() < 1e-6) f.copy(UP).addScaledVector(n, -n.y); f.normalize();
    side.crossVectors(n, f).normalize(); const roll = (rnd() - 0.5) * 1.5, tw = rnd() * 6.283, w = o.width * (0.7 + rnd() * 0.55), u0 = Math.floor(rnd() * 4) / 4;
    side.applyAxisAngle(f, roll);
    const pts = [], ns = []; p.copy(root).addScaledVector(n, -0.0008);
    for (let k = 0; k <= segs; k++) {
      n2.subVectors(p, C); const len0 = n2.length(); n2.divideScalar(len0);
      const w2 = p.clone(); if (o.wave) w2.addScaledVector(side, Math.sin(k * 1.5 + tw * 0.35 + d.y * 5) * o.wave * (k / segs)); if (o.coil) { const an = tw + k * 1.75; w2.addScaledVector(side, Math.cos(an) * o.coil).addScaledVector(n2, Math.sin(an) * o.coil * 0.8); }
      pts.push(w2); ns.push(n2.clone());
      const t = k / segs; q.copy(f).addScaledVector(n2, lift * (1 - t) ** 1.3 - 0.25 * t).addScaledVector(UP, -(o.gravity || 0) * t).normalize(); p.addScaledVector(q, L / segs);
      // reste entre le crâne et l'épaisseur de la coupe
      rr.subVectors(p, C); const l = rr.length(); rr.divideScalar(l); const below = o.free && p.y < CY - 0.05;
      const surf = F.near(rr), lo = surf + 0.0015 + out * 0.55 * Math.min(1, (k + 1) / 2) * (0.5 + 0.5 * ((i * 7) % 5) / 4), hi = surf + out; if (!below) { if (l < lo) p.copy(C).addScaledVector(rr, lo); else if (l > hi && !o.free) p.copy(C).addScaledVector(rr, hi); else if (l > hi && p.y > CY - 0.02) p.copy(C).addScaledVector(rr, hi); }
      else { // cou et épaules : les longueurs glissent dessus
        const R0 = 0.066 + Math.max(0, -0.02 - p.y) * 0.75, h = Math.hypot(p.x, p.z + 0.02); if (h < R0) { p.x *= R0 / h; p.z = (p.z + 0.02) * R0 / h - 0.02; } if (o.back && p.z > -0.005) p.z += (-0.012 - p.z) * 0.35; }
    }
    const br = 0.72 + rnd() * 0.5, wr = 1 + (rnd() - 0.5) * 0.12;
    for (let k = 0; k < segs; k++) {
      const a = pts[k], b = pts[k + 1], wa = w * (1 - 0.3 * (k / segs)) / 2, wb = w * (1 - 0.3 * ((k + 1) / segs)) / 2, tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z, tl = Math.hypot(tx, ty, tz) || 1;
      for (const [P, W, N1, U, V] of [[a, -wa, ns[k], 0, k], [b, -wb, ns[k + 1], 0, k + 1], [b, wb, ns[k + 1], 1, k + 1], [a, -wa, ns[k], 0, k], [b, wb, ns[k + 1], 1, k + 1], [a, wa, ns[k], 1, k]]) {
        const e = (U - 0.5) * 0.7, v = V / segs, c = br * (0.5 + 0.6 * v);
        pos.push(P.x + side.x * W, P.y + side.y * W, P.z + side.z * W); nor.push(N1.x + side.x * e, N1.y + side.y * e, N1.z + side.z * e); uv.push(u0 + U * 0.25, 1 - v * 0.97); col.push(c * wr, c, c / wr); dirs.push(tx / tl, ty / tl, tz / tl);
      }
    }
  }
  const geo = new THREE.BufferGeometry(), z = new Array(9).fill(0);
  for (const [k, a, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['aDir', dirs, 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(a.length ? a : z.slice(0, 3 * m), m));
  return geo;
}

/**
 * Poils individuels (barbe, moustache, crâne ras) : fins triangles effilés et courbés, plantés dans la zone.
 *  o : { count, len:[min,max], width, flow(d), curve, seed, lift }
 */
export function strands(F, zone, o = {}) {
  const pos = [], nor = [], c = new THREE.Vector3(0, CY, 0), d = new THREE.Vector3(), n = new THREE.Vector3(), f = new THREE.Vector3(), s = new THREE.Vector3();
  let seed = o.seed ?? 5; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const [l0, l1] = o.len; let made = 0;
  for (let k = 0; made < o.count && k < o.count * 60; k++) {
    // tirage dans le demi-espace avant-bas (là où poussent les barbes)
    d.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); const l = d.length(); if (l > 1 || l < 0.1) continue; d.divideScalar(l); if (!zone(d)) continue;
    made++;
    const p = F.at(d.x, d.y, d.z); n.subVectors(p, c).normalize(); f.copy(o.flow(d)); f.x += (R() - 0.5) * 0.7; f.y += (R() - 0.5) * 0.3; f.addScaledVector(n, -f.dot(n)).normalize();
    s.crossVectors(n, f).multiplyScalar(o.width * (0.7 + R() * 0.6));
    const L = l0 + (l1 - l0) * R(), up = (o.lift ?? 0.35) * L, b = (R() - 0.5) * L * 0.5;
    const r = p.clone().addScaledVector(n, -0.0004), m = r.clone().addScaledVector(f, L * 0.5).addScaledVector(n, up).addScaledVector(s, b / o.width * 0.5), e = r.clone().addScaledVector(f, L).addScaledVector(n, up * 0.8);
    const q = [r.clone().add(s), r.clone().sub(s), m.clone().addScaledVector(s, 0.8), m.clone().addScaledVector(s, -0.8), e];
    for (const i of [0, 1, 2, 2, 1, 3, 2, 3, 4]) { pos.push(q[i].x, q[i].y, q[i].z); nor.push(n.x, n.y, n.z); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.length ? pos : [0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor.length ? nor : [0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return g;
}

// ------------------------------------------------------------------ sens de pousse des barbes
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const FLOWS = {
  beard: (d) => V(d.x * 0.2, -1, d.y < -0.6 ? 0.35 : 0),
  moustache: (d) => V(Math.sign(d.x || 1) * 0.6, -1, 0.2),
};
