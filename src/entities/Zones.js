// ============================================================================
//  Zones de la tête (cuir chevelu, barbes, casquettes) en directions canoniques :
//  yeux à y = 0,11, bouche à y = -0,437, menton vers -0,86, racine des cheveux 0,62.
//  Human.js ramène chaque visage à ces repères.
// ============================================================================
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ligne d'implantation : hauteur selon l'angle autour de la tête (0 = visage, π = nuque)
const LINE = [[0, 0.6], [0.35, 0.625], [0.6, 0.6], [0.85, 0.44], [1.1, 0.3], [1.2, 0.03], [1.42, 0.0], [1.52, 0.27], [1.95, 0.27], [2.12, -0.05], [2.35, -0.36], [2.7, -0.47], [3.15, -0.45]];
export function hairline(d) {
  const t = Math.atan2(Math.abs(d.x), d.z);
  for (let i = 1; i < LINE.length; i++) if (t <= LINE[i][0]) { const [a, y0] = LINE[i - 1], [b, y1] = LINE[i]; return y0 + (y1 - y0) * (t - a) / (b - a); }
  return -0.45;
}

/** Zones (à partir de la direction d'origine) utilisées pour peindre et tailler les coques. */
export const ZONES = {
  // cuir chevelu : front, golfes, pattes, tour d'oreille, nuque
  scalp: (d) => d.y > hairline(d),
  // ligne de joue : de la patte à la commissure des lèvres ; s'arrête sous la mâchoire
  beard: (d) => { const x = Math.abs(d.x), line = -0.40 + 0.36 * smooth(0.42, 0.92, x) + 0.22 * smooth(0.45, 0.05, d.z) * smooth(0.6, 0.95, x); return d.y < line && d.z > -0.12 && !(d.y > -0.53 && d.y < -0.33 && x < 0.23 && d.z > 0.75) && d.y > -0.95 + 0.3 * smooth(0.3, -0.1, d.z); },
  goatee: (d) => d.z > 0.55 && Math.abs(d.x) < 0.3 && d.y < -0.52 && d.y > -0.95,
  moustache: (d) => d.z > 0.78 && Math.abs(d.x) < 0.27 - (d.y + 0.3) * 0.5 && d.y < -0.275 - 0.02 * Math.cos(d.x * 9) && d.y > -0.385 - 0.35 * Math.max(0, Math.abs(d.x) - 0.16),
  chinstrap: (d) => ZONES.beard(d) && (d.y < -0.62 || Math.abs(d.x) > 0.58) && !(d.z > 0.5 && d.y > -0.62 && Math.abs(d.x) < 0.58),
  mutton: (d) => d.y < 0.12 && d.y > -0.62 && Math.abs(d.x) > 0.6 && d.z > -0.22 && d.z < 0.62,
  horseshoe: (d) => d.z > 0.62 && ((d.y < -0.25 && d.y > -0.4 && Math.abs(d.x) < 0.3 - (d.y + 0.3) * 0.6) || (Math.abs(d.x) > 0.2 && Math.abs(d.x) < 0.32 && d.y < -0.3 && d.y > -0.78)),
  pencil: (d) => d.z > 0.8 && Math.abs(d.x) < 0.24 && d.y < -0.27 && d.y > -0.36,
  cap: (d) => d.y > 0.24 + 0.28 * smooth(0.3, 0.9, d.z) - 0.25 * smooth(-0.2, -0.8, d.z),
  // casquette à l'envers : dégage le front, la visière descend sur la nuque
  capback: (d) => d.y > 0.3 + 0.24 * smooth(0.3, 0.9, d.z) - 0.02 * smooth(-0.2, -0.8, d.z),
  band: (d) => d.y > 0.42 + 0.1 * d.z && d.y < 0.58 + 0.1 * d.z,
};

