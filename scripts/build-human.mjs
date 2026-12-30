// ============================================================================
//  Convertit la morphologie humaine de MakeHuman (données CC0) en un module
//  compact pour le jeu : src/assets/models/human.js
//
//    git clone --depth 1 https://github.com/makehumancommunity/makehuman
//    node scripts/build-human.mjs <chemin>/makehuman/makehuman/data
//
//  Contenu : sommets utiles (tête, cou, bras, mains, jambes, combinaison pour
//  les vêtements, jupe, cils, dents, langue), faces, poids ramenés aux os du
//  jeu, articulations, morphologies (sexe, muscle, poids, âge, origine, traits
//  du visage), expressions et poses de main. Tout est quantifié (int16 / int8).
//  Licence des données : CC0 1.0 (voir src/assets/CREDITS.md).
// ============================================================================
import { readFileSync, writeFileSync } from 'node:fs';

const D = process.argv[2].replace(/\/?$/, '/');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));

// ------------------------------------------------------------------ lecture
const V = [], UV = [], G = {};
{
  let g = null;
  for (const l of readFileSync(D + '3dobjs/base.obj', 'utf8').split('\n')) {
    const t = l.trim().split(/\s+/);
    if (t[0] === 'v') V.push(t.slice(1, 4).map(Number));
    else if (t[0] === 'vt') UV.push(t.slice(1, 3).map(Number));
    else if (t[0] === 'g') G[g = t[1]] ??= [];
    else if (t[0] === 'f') G[g].push(t.slice(1).map((p) => p.split('/').slice(0, 2).map((x) => x - 1)));
  }
}
const target = (p) => {
  const r = new Map();
  for (const l of readFileSync(`${D}targets/${p}.target`, 'utf8').split('\n')) {
    const t = l.trim().split(/\s+/);
    if (t.length < 4 || t[0][0] === '#') continue;
    r.set(+t[0], t.slice(1, 4).map(Number));
  }
  return r;
};
const acc = (list) => { const o = new Map(); for (const [p, k] of list) for (const [i, d] of target(p)) o.set(i, add(o.get(i) || [0, 0, 0], mul(d, k))); return o; };

// corps neutre du jeu : homme jeune, proportions athlétiques légères
const NEUTRAL = [['macrodetails/caucasian-male-young', 1], ['macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions', 0.45]];
const N0 = V.map((v) => v.slice());
for (const [i, d] of acc(NEUTRAL)) N0[i] = add(N0[i], d);

// ------------------------------------------------------------------ poids : 163 os -> os du jeu
const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'lUp', 'lFore', 'lTwist', 'lHand', 'rUp', 'rFore', 'rTwist', 'rHand', 'lHip', 'lKnee', 'lAnkle', 'rHip', 'rKnee', 'rAnkle'];
const mapBone = (b) => {
  const s = b.endsWith('.L') ? 'l' : b.endsWith('.R') ? 'r' : '', n = b.replace(/\.[LR]$/, '');
  if (n === 'root' || n === 'pelvis' || n === 'spine05') return [['pelvis', 1]];
  if (n === 'spine04') return [['pelvis', 0.35], ['spine', 0.65]];
  if (n === 'spine03') return [['spine', 0.75], ['chest', 0.25]];
  if (n === 'spine02' || n === 'spine01' || n === 'breast' || n === 'clavicle') return [['chest', 1]];
  if (n === 'neck01') return [['chest', 0.5], ['neck', 0.5]];
  if (n === 'neck02') return [['neck', 1]];
  if (n === 'neck03') return [['neck', 0.4], ['head', 0.6]];
  if (n === 'shoulder01') return [['chest', 0.55], [s + 'Up', 0.45]];
  if (n.startsWith('upperarm')) return [[s + 'Up', 1]];
  if (n === 'lowerarm01') return [[s + 'Fore', 1]];
  if (n === 'lowerarm02') return [[s + 'Fore', 0.35], [s + 'Twist', 0.65]];
  if (n === 'wrist' || n.startsWith('finger') || n.startsWith('metacarpal')) return [[s + 'Hand', 1]];
  if (n.startsWith('upperleg')) return [[s + 'Hip', 1]];
  if (n.startsWith('lowerleg')) return [[s + 'Knee', 1]];
  if (n === 'foot' || n.startsWith('toe')) return [[s + 'Ankle', 1]];
  return [['head', 1]];
};
const RAW = JSON.parse(readFileSync(D + 'rigs/default_weights.mhw', 'utf8')).weights;
const W = V.map(() => new Float64Array(BONES.length)), MHW = V.map(() => []);
for (const [b, list] of Object.entries(RAW)) for (const [i, w] of list) { MHW[i].push([b, w]); for (const [t, k] of mapBone(b)) W[i][BONES.indexOf(t)] += w * k; }
for (const w of W) { const s = w.reduce((a, b) => a + b, 0) || 1; for (let k = 0; k < w.length; k++) w[k] /= s; }
const wOf = (i, ...n) => n.reduce((s, b) => s + W[i][BONES.indexOf(b)], 0);

// ------------------------------------------------------------------ faces utiles
const tris = (faces) => faces.flatMap((f) => (f.length === 4 ? [f] : [[f[0], f[1], f[2], f[2]]]));
const every = (f, fn) => f.every(([i]) => fn(i)), some = (f, fn) => f.some(([i]) => fn(i));
const parts = {
  head: G.body.filter((f) => some(f, (i) => wOf(i, 'neck', 'head') > 0.02) || every(f, (i) => N0[i][1] > 5.6 && Math.abs(N0[i][0]) < 1.5)),
  arms: G.body.filter((f) => some(f, (i) => wOf(i, 'lUp', 'lFore', 'lTwist', 'lHand', 'rUp', 'rFore', 'rTwist', 'rHand') > 0.5)),
  legs: G.body.filter((f) => some(f, (i) => wOf(i, 'lHip', 'lKnee', 'rHip', 'rKnee') > 0.5) && every(f, (i) => N0[i][1] < 0.2 && wOf(i, 'lAnkle', 'rAnkle') < 0.75)),
  suit: G['helper-tights'],
  skirt: G['helper-skirt'],
  lashes: ['l', 'r'].flatMap((s) => [1, 2].flatMap((k) => G[`helper-${s}-eyelashes-${k}`])),
  teeth: [...G['helper-upper-teeth'], ...G['helper-lower-teeth']],
  tongue: G['helper-tongue'],
};
// la tête contient aussi l'intérieur des lèvres et des orbites : gardé (visible bouche ouverte)
const used = [...new Set(Object.values(parts).flat().flatMap((f) => f.map(([i]) => i)))].sort((a, b) => a - b);
// articulations et yeux : points calculés (moyenne de sommets), ajoutés à la fin de la liste
const JOINTS = { hipL: 'l-upper-leg', kneeL: 'l-knee', ankleL: 'l-ankle', shoulderL: 'l-shoulder', elbowL: 'l-elbow', wristL: 'l-hand', hipR: 'r-upper-leg', kneeR: 'r-knee', ankleR: 'r-ankle', shoulderR: 'r-shoulder', elbowR: 'r-elbow', wristR: 'r-hand', neck: 'neck', head: 'head', eyeL: 'l-eye', eyeR: 'r-eye',
  idxL: 'l-finger-2-1', midL: 'l-finger-3-1', pinL: 'l-finger-5-1', idxR: 'r-finger-2-1', midR: 'r-finger-3-1', pinR: 'r-finger-5-1' };
const jv = Object.fromEntries(Object.entries(JOINTS).map(([k, j]) => [k, [...new Set(G['joint-' + j].flat().map(([i]) => i))]]));
for (const s of ['L', 'R']) jv['eye' + s] = [...new Set(G[`helper-${s.toLowerCase()}-eye`].flat().map(([i]) => i))];
const bodyIdx = [...new Set(G.body.flat().map(([i]) => i))];
const sole = bodyIdx.reduce((a, b) => (N0[b][1] < N0[a][1] ? b : a)); jv.sole = [sole];
const crown = bodyIdx.reduce((a, b) => (N0[b][1] > N0[a][1] ? b : a)); jv.crown = [crown];
const sample = (f, vs) => mul(vs.reduce((s, i) => add(s, f(i)), [0, 0, 0]), 1 / vs.length);
const jn = Object.keys(jv);
const remap = new Map(used.map((i, k) => [i, k]));
const n = used.length, total = n + jn.length;

// rayon de l'œil
const eyeR = Math.max(...jv.eyeL.map((i) => Math.hypot(...sub(N0[i], sample((q) => N0[q], jv.eyeL)))));

// ------------------------------------------------------------------ compression
const b64 = (ta) => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
const SC = 10.5 / 32767;
const packPos = (f) => { const o = new Int16Array(total * 3); for (let k = 0; k < total; k++) { const p = f(k); for (let c = 0; c < 3; c++) o[k * 3 + c] = Math.round(p[c] / SC); } return o; };
const basePos = (k) => (k < n ? N0[used[k]] : sample((i) => N0[i], jv[jn[k - n]]));
const packDelta = (m) => {
  const d = []; let mx = 0;
  for (let k = 0; k < total; k++) {
    const v = k < n ? m.get(used[k]) || [0, 0, 0] : sample((i) => m.get(i) || [0, 0, 0], jv[jn[k - n]]);
    d.push(v); for (const c of v) mx = Math.max(mx, Math.abs(c));
  }
  if (!mx) return null;
  const s = mx / 127, q = d.map((v) => v.map((c) => Math.round(c / s)));
  const nz = []; q.forEach((v, k) => { if (v[0] || v[1] || v[2]) nz.push(k); });
  const dense = nz.length > total * 0.6;
  const o = new Int8Array((dense ? total : nz.length) * 3);
  (dense ? q : nz.map((k) => q[k])).forEach((v, k) => o.set(v, k * 3));
  return dense ? { s: +s.toPrecision(5), d: b64(o) } : { s: +s.toPrecision(5), i: b64(Uint16Array.from(nz)), d: b64(o) };
};

// ------------------------------------------------------------------ morphologies
const minus = (a, b) => { const o = new Map(a); for (const [i, d] of b) o.set(i, sub(o.get(i) || [0, 0, 0], d)); return o; };
const LR = (p, k = 1) => [[p.replace('*', 'l'), k], [p.replace('*', 'r'), k]];
const u = 'macrodetails/universal-', prop = 'macrodetails/proportions/';
const MORPHS = {
  female: minus(acc([['macrodetails/caucasian-female-young', 1], [u + 'female-young-averagemuscle-averageweight', 1], [prop + 'female-young-averagemuscle-averageweight-idealproportions', 0.45]]), acc(NEUTRAL)),
  muscle: acc([[u + 'male-young-maxmuscle-averageweight', 1]]), thin: acc([[u + 'male-young-averagemuscle-minweight', 1]]), fat: acc([[u + 'male-young-averagemuscle-maxweight', 1]]),
  old: minus(acc([['macrodetails/caucasian-male-old', 1], [u + 'male-old-averagemuscle-averageweight', 1]]), acc([['macrodetails/caucasian-male-young', 1]])),
  african: minus(acc([['macrodetails/african-male-young', 1]]), acc([['macrodetails/caucasian-male-young', 1]])),
  asian: minus(acc([['macrodetails/asian-male-young', 1]]), acc([['macrodetails/caucasian-male-young', 1]])),
};
const FACE = {
  headFat: [['head/head-fat-incr', 1]], headAge: [['head/head-age-incr', 1]], square: [['head/head-square', 1]], round: [['head/head-round', 1]], oval: [['head/head-oval', 1]], rect: [['head/head-rectangular', 1]], triangle: [['head/head-triangular', 1]], diamond: [['head/head-diamond', 1]], invTri: [['head/head-invertedtriangular', 1]],
  'wide+': [['head/head-scale-horiz-incr', 1]], 'wide-': [['head/head-scale-horiz-decr', 1]], 'tall+': [['head/head-scale-vert-incr', 1]], 'tall-': [['head/head-scale-vert-decr', 1]],
  'noseVol+': [['nose/nose-volume-incr', 1]], 'noseVol-': [['nose/nose-volume-decr', 1]], 'noseLen+': [['nose/nose-scale-vert-incr', 1]], 'noseLen-': [['nose/nose-scale-vert-decr', 1]], 'noseOut+': [['nose/nose-scale-depth-incr', 1]], 'noseOut-': [['nose/nose-scale-depth-decr', 1]], 'noseWide+': [['nose/nose-scale-horiz-incr', 1]], 'noseWide-': [['nose/nose-scale-horiz-decr', 1]],
  noseHump: [['nose/nose-hump-incr', 1]], 'noseTip+': [['nose/nose-point-up', 1]], 'noseTip-': [['nose/nose-point-down', 1]], noseConcave: [['nose/nose-curve-concave', 1]], noseFlare: [['nose/nose-flaring-incr', 1]], nosePointWide: [['nose/nose-point-width-incr', 1]],
  'jaw+': [['chin/chin-bones-incr', 1]], 'jaw-': [['chin/chin-bones-decr', 1]], 'chinW+': [['chin/chin-width-incr', 1]], 'chinW-': [['chin/chin-width-decr', 1]], 'chinH+': [['chin/chin-height-incr', 1]], 'chinH-': [['chin/chin-height-decr', 1]], 'chinOut+': [['chin/chin-prominent-incr', 1]], 'chinOut-': [['chin/chin-prominent-decr', 1]], cleft: [['chin/chin-cleft-incr', 1]],
  'cheekBone+': LR('cheek/*-cheek-bones-incr'), 'cheekBone-': LR('cheek/*-cheek-bones-decr'), 'cheekVol+': LR('cheek/*-cheek-volume-incr'), 'cheekVol-': LR('cheek/*-cheek-volume-decr'),
  'mouthW+': [['mouth/mouth-scale-horiz-incr', 1]], 'mouthW-': [['mouth/mouth-scale-horiz-decr', 1]], 'lips+': [['mouth/mouth-upperlip-volume-incr', 1], ['mouth/mouth-lowerlip-volume-incr', 1], ['mouth/mouth-lowerlip-height-incr', 0.6], ['mouth/mouth-upperlip-height-incr', 0.6]], 'lips-': [['mouth/mouth-upperlip-volume-decr', 1], ['mouth/mouth-lowerlip-volume-decr', 1], ['mouth/mouth-upperlip-height-decr', 0.6]],
  laughLines: [['mouth/mouth-laugh-lines-in', 1]], mouthDown: [['mouth/mouth-angles-down', 1]], mouthUp: [['mouth/mouth-angles-up', 1]],
  'eye+': LR('eyes/*-eye-scale-incr'), 'eye-': LR('eyes/*-eye-scale-decr'), eyeBag: LR('eyes/*-eye-bag-incr'), 'eyeIn': LR('eyes/*-eye-trans-in'), 'eyeOut': LR('eyes/*-eye-trans-out'), 'eyeSlant+': LR('eyes/*-eye-corner2-up'), 'eyeSlant-': LR('eyes/*-eye-corner2-down'), foldDown: LR('eyes/*-eye-eyefold-down'), 'eyeH-': LR('eyes/*-eye-height2-decr'),
  'brow+': [['eyebrows/eyebrows-trans-forward', 1]], 'browLow': [['eyebrows/eyebrows-trans-down', 1]], browAngle: [['eyebrows/eyebrows-angle-down', 1]],
  'forehead+': [['forehead/forehead-scale-vert-incr', 1]], 'forehead-': [['forehead/forehead-scale-vert-decr', 1]], foreheadOut: [['forehead/forehead-trans-forward', 1]], temple: [['forehead/forehead-temple-decr', 1]],
  'ear+': LR('ears/*-ear-scale-incr'), 'ear-': LR('ears/*-ear-scale-decr'), earWing: LR('ears/*-ear-wing-incr'), earMove: LR('ears/*-ear-trans-backward'), 'neck+': [['neck/neck-scale-horiz-incr', 1], ['neck/neck-scale-depth-incr', 1]], neckDouble: [['neck/neck-double-incr', 1]],
};
for (const [k, l] of Object.entries(FACE)) MORPHS[k] = acc(l);
const ex = 'expression/units/caucasian/';
const EXPR = {
  blink: acc([[ex + 'eye-left-closure', 1], [ex + 'eye-right-closure', 1]]), squint: acc([[ex + 'eye-left-slit', 1], [ex + 'eye-right-slit', 1]]), wideEyes: acc([[ex + 'eye-left-opened-up', 1], [ex + 'eye-right-opened-up', 1]]),
  open: acc([[ex + 'mouth-open', 1]]), smile: acc([[ex + 'mouth-corner-puller', 1]]), frown: acc([[ex + 'mouth-depression', 1]]), teeth: acc([[ex + 'mouth-retraction', 0.6], [ex + 'mouth-elevation', 0.6]]), oo: acc([[ex + 'mouth-pursing', 1]]),
  browUp: acc([[ex + 'eyebrows-left-up', 1], [ex + 'eyebrows-right-up', 1]]), browDown: acc([[ex + 'eyebrows-left-down', 1], [ex + 'eyebrows-right-down', 1], [ex + 'nose-compression', 0.5]]), browIn: acc([[ex + 'eyebrows-left-inner-up', 1], [ex + 'eyebrows-right-inner-up', 1]]),
};

// ------------------------------------------------------------------ poses de main (flexion des doigts, calculée une fois)
const rotAx = (p, o, ax, a) => { const v = sub(p, o), c = Math.cos(a), s = Math.sin(a), k = dot(ax, v) * (1 - c), x = cross(ax, v); return add(o, [v[0] * c + x[0] * s + ax[0] * k, v[1] * c + x[1] * s + ax[1] * k, v[2] * c + x[2] * s + ax[2] * k]); };
const jpos = (name) => sample((i) => N0[i], [...new Set(G['joint-' + name].flat().map(([i]) => i))]);
/** curl : { 1..5 : [angles par phalange] } en degrés ; spread : écartement ; renvoie des deltas. */
const handPose = (side, curl) => {
  const s = side.toLowerCase(), S = side, wr = jpos(`${s}-hand`), mid = jpos(`${s}-finger-3-1`), idx = jpos(`${s}-finger-2-1`), pin = jpos(`${s}-finger-5-1`);
  const f = norm(sub(mid, wr)), across = norm(sub(idx, pin));
  let palm = norm(cross(f, across)); if (S === 'R') palm = mul(palm, -1);      // sort de la paume
  // vérification du sens : les doigts au repos fléchissent légèrement vers la paume
  const tip = jpos(`${s}-finger-3-4`); if (dot(sub(tip, mid), palm) < 0) palm = mul(palm, -1);
  const out = new Map();
  for (let i = 0; i < V.length; i++) {
    const wi = MHW[i].filter(([b]) => b.startsWith('finger') && b.endsWith('.' + S));
    if (!wi.length) continue;
    let d = [0, 0, 0];
    for (const [b, w] of wi) {
      const [, fi, ph] = b.match(/finger(\d)-(\d)/).map(Number);
      const an = curl[fi]; if (!an) continue;
      let p = N0[i];
      // chaîne : on applique les rotations de la dernière phalange concernée vers la première
      for (let k = ph; k >= 1; k--) {
        const o = jpos(`${s}-finger-${fi}-${k}`), nx = jpos(`${s}-finger-${fi}-${k + 1}`);
        const dir = norm(sub(nx, o));
        let ax;
        if (fi === 1) ax = norm(add(mul(norm(cross(dir, palm)), 0.75), mul(norm(cross(dir, mul(across, -1))), 0.65)));
        else ax = norm(cross(dir, palm));
        p = rotAx(p, o, ax, (an[k - 1] || 0) * Math.PI / 180);
      }
      d = add(d, mul(sub(p, N0[i]), w));
    }
    out.set(i, d);
  }
  return out;
};
const GRIP = { 2: [52, 70, 40], 3: [62, 74, 42], 4: [66, 76, 44], 5: [66, 74, 44], 1: [12, 28, 38] };
const RELAX = { 2: [14, 20, 12], 3: [20, 26, 14], 4: [24, 28, 16], 5: [26, 30, 16], 1: [4, 8, 10] };
const FIST = { 2: [78, 95, 55], 3: [82, 95, 55], 4: [84, 95, 55], 5: [84, 92, 55], 1: [22, 40, 45] };
const HANDS = { gripR: handPose('R', GRIP), gripL: handPose('L', GRIP), relaxR: handPose('R', RELAX), relaxL: handPose('L', RELAX), fistL: handPose('L', FIST), fistR: handPose('R', FIST) };

// ------------------------------------------------------------------ poids quantifiés (4 os)
const wi = new Uint8Array(n * 4), ww = new Uint8Array(n * 4);
used.forEach((i, k) => {
  const l = [...W[i]].map((w, b) => [b, w]).filter((x) => x[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const s = l.reduce((q, x) => q + x[1], 0); let left = 255;
  l.forEach(([b, w], j) => { const q = j === l.length - 1 ? left : Math.min(left, Math.round((w / s) * 255)); wi[k * 4 + j] = b; ww[k * 4 + j] = q; left -= q; });
});
const uvIdx = (f) => f.map(([, t]) => t);
const quads = Object.fromEntries(Object.entries(parts).map(([k, f]) => [k, b64(Uint16Array.from(tris(f).flatMap((q) => q.map(([i]) => remap.get(i)))))]));
// UV du corps : seulement pour les cils (texture) et la tête (détails de peau)
const uvOut = (f) => { const o = []; for (const q of tris(f)) for (const [, t] of q) o.push(Math.round(UV[t][0] * 65535), Math.round(UV[t][1] * 65535)); return b64(Uint16Array.from(o)); };

const pack = (o) => Object.fromEntries(Object.entries(o).map(([k, m]) => [k, packDelta(m)]).filter(([, v]) => v));
const out = {
  n, joints: jn, bones: BONES, scale: SC, eyeR: +eyeR.toFixed(4),
  pos: b64(packPos(basePos)), wi: b64(wi), ww: b64(ww), quads, 
  morphs: pack(MORPHS), expr: pack(EXPR), hands: pack(HANDS),
};
const js = `// Morphologie humaine dérivée de MakeHuman (CC0 1.0) — généré par scripts/build-human.mjs, ne pas modifier.\nexport default ${JSON.stringify(out)};\n`;
writeFileSync(new URL('../src/assets/models/human.js', import.meta.url), js);
console.log('sommets', n, 'faces', Object.fromEntries(Object.entries(parts).map(([k, f]) => [k, f.length])), 'taille', (js.length / 1024) | 0, 'Ko');
for (const g of ['morphs', 'expr', 'hands']) console.log(g, Object.entries(out[g]).map(([k, v]) => `${k}:${((v.d.length + (v.i?.length || 0)) / 1024).toFixed(1)}`).join(' '));
