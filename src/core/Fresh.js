// ============================================================================
//  Mémoire des répliques : le jeu retient tout ce qui a déjà été dit et choisit
//  en priorité ce qu'on n'a jamais entendu, puis ce qu'on a entendu il y a le
//  plus longtemps. Utilisée par la carrière, le club-house et l'aventure.
// ============================================================================
const KEY = 'padel-arena.said', MAX = 4000;
let map = null, clock = 0, timer = null;

const hash = (t) => { let h = 5381; const s = String(t); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
function load() {
  if (map) return map;
  map = new Map();
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in o) { map.set(k, o[k]); if (o[k] > clock) clock = o[k]; } } catch { /* ignoré */ }
  return map;
}
function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    if (map.size > MAX) for (const [k] of [...map].sort((a, b) => a[1] - b[1]).slice(0, map.size - MAX)) map.delete(k);
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(map))); } catch { /* ignoré */ }
  }, 400);
  timer.unref?.();
}
/** Note qu'un texte vient d'être affiché. */
export function markSaid(text) { if (!text) return; load().set(hash(text), ++clock); save(); }
export const wasSaid = (text) => load().has(hash(text));

/** Première phrase d'une entrée : chaîne, réplique { text } ou conversation [répliques]. */
const textOf = (x) => { if (x == null) return ''; if (typeof x === 'string') return x; if (Array.isArray(x)) return typeof x[0] === 'string' && x.length > 1 ? x[1] : textOf(x[0]); return x.id || x.text || ''; };

/** Choisit l'entrée la moins entendue. key : trace explicite (conversations dont le texte varie). */
export function freshPick(arr, mark = false) {
  if (!arr?.length) return undefined;
  const m = load(), L = arr.map((x) => [m.get(hash(textOf(x))) || 0, x]);
  let P = L.filter((q) => !q[0]);
  if (!P.length) P = L.sort((a, b) => a[0] - b[0]).slice(0, Math.max(1, Math.ceil(L.length / 3)));
  const out = P[Math.floor(Math.random() * P.length)][1];
  if (mark) markSaid(textOf(out));
  return out;
}
