// ============================================================================
//  La vie de carrière, entre deux matchs :
//   - forme physique (se dépense en match, revient au repos) et complicité avec
//     le partenaire : toutes deux jouent un peu sur le terrain ;
//   - un duo rival attitré, qui progresse avec toi et s'inscrit souvent aux
//     mêmes tournois ; on tient le compte des confrontations ;
//   - trois objectifs par saison ; un contrat de sponsor avec sa clause ;
//   - des imprévus et des interviews à choix : les conséquences ne sont
//     annoncées qu'après coup.
//  Module pur (ni DOM ni 3D), testé dans Node.
// ============================================================================
import { makeNpc } from './data/roster.js';
import { ATTRIBUTES, MAX_VALUE } from './data/attributes.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = () => Math.random();
const one = (a) => a[Math.floor(R() * a.length)];
const fr = (n) => Math.round(n).toLocaleString('fr-FR');

export const FORM_LABELS = [[20, 'À plat'], [40, 'Fatigue'], [65, 'Correcte'], [85, 'Bonne'], [101, 'Au sommet']];
export const BOND_LABELS = [[20, 'Tendu'], [45, 'On se découvre'], [70, 'Bonne entente'], [90, 'Complices'], [101, 'Les yeux fermés']];
export const labelFor = (T, v) => T.find((x) => v < x[0])[1];

// ------------------------------------------------------------------ duo rival
const RIVALS = [
  [['Dorian Vasco', 'VASCO', 'smasher'], ['Milo Serrat', 'SERRAT', 'lobber']],
  [['Anton Keller', 'KELLER', 'allround'], ['Yanis Bricourt', 'BRICOURT', 'smasher']],
  [['Hugo Lestrade', 'LESTRADE', 'lobber'], ['Sandro Mabille', 'MABILLE', 'allround']],
];
export function rivalPlayers(c, range = null) {
  const v = c.s.life.rival, def = RIVALS[v.k % RIVALS.length], [lo, hi] = range || [26, c.tier.ovr[1]];
  const ovr = clamp(Math.round(c.pairOvr + v.edge), lo, hi);
  return def.map(([name, short, style], i) => ({ ...makeNpc(name, clamp(ovr + (i ? -1 : 1), 25, MAX_VALUE), style, { hand: 'R', short }), kind: 'rival', side: i ? 'R' : 'L' }));
}
export const rivalNames = (c) => RIVALS[c.s.life.rival.k % RIVALS.length].map((x) => x[0]);
export const isRival = (p) => p?.kind === 'rival';

// ------------------------------------------------------------------ objectifs de saison
const GOALS = [
  { id: 'wins', n: (t) => [8, 10, 12, 14][t], text: (n) => `Gagner ${n} matchs`, get: (k) => k.wins },
  { id: 'title', n: (t) => [2, 2, 1, 1][t], text: (n) => `Remporter ${n} tournoi${n > 1 ? 's' : ''}`, get: (k) => k.titles },
  { id: 'missions', n: () => 5, text: (n) => `Réussir ${n} missions de match`, get: (k) => k.missions },
  { id: 'rival', n: () => 1, text: (n, c) => `Battre ${rivalNames(c).map((x) => x.split(' ')[1]).join(' et ')}`, get: (k) => k.rival },
  { id: 'final', n: () => 3, text: (n) => `Atteindre ${n} finales`, get: (k) => k.finals },
  { id: 'gym', n: () => 4, text: (n) => `Faire ${n} bonnes séances (atelier ou musculation)`, get: (k) => k.gym },
  { id: 'photos', n: () => 4, text: (n) => `Accepter ${n} photos avec des fans au club-house`, get: (k) => k.photos },
  { id: 'streak', n: () => 5, text: (n) => `Enchaîner ${n} victoires de suite`, get: (k) => k.bestStreak },
];
const freshCount = () => ({ wins: 0, losses: 0, titles: 0, missions: 0, rival: 0, finals: 0, gym: 0, photos: 0, streak: 0, bestStreak: 0 });
const TI = { amateur: 0, regional: 1, national: 2, pro: 3 };
function newGoals(c) {
  const L = c.s.life, t = TI[c.tier.id] ?? 0, last = new Set((L.goals || []).map((g) => g.id));
  const pool = GOALS.filter((g) => !last.has(g.id)).sort(() => R() - 0.5), out = [GOALS[0], ...pool.filter((g) => g.id !== 'wins')].slice(0, 3);
  L.season = c.season; L.count = freshCount(); L.startRank = c.rank;
  L.goals = out.map((g) => ({ id: g.id, n: g.n(t), text: g.text(g.n(t), c), done: false }));
}

export function ensureLife(c) {
  const s = c.s;
  s.life ??= { form: 80, bond: 40, rival: { k: Math.abs(s.seed) % RIVALS.length, edge: 1.5, w: 0, l: 0 }, seen: [], log: [], event: null, sponsor: null };
  if (!s.life.goals) newGoals(c);
  return s.life;
}

/** Bonus/malus d'attributs du joueur selon sa forme (faible : ±4 points au plus). */
export function formStats(c, a) {
  const k = clamp((ensureLife(c).form - 60) / 40, -1, 1), d = Math.round(k * (k < 0 ? 4 : 3));
  for (const id of ['speed', 'stamina', 'drive']) a[id] = clamp(a[id] + d, 1, MAX_VALUE);
  return a;
}
/** Partenaire tel qu'il joue aujourd'hui : la complicité le rend plus ou moins à l'aise. */
export function bondPartner(c, p) {
  const d = Math.round((ensureLife(c).bond - 45) / 14);
  return { ...p, attrs: Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, clamp(v + d, 1, MAX_VALUE)])) };
}

// ------------------------------------------------------------------ effets
const FX = { form: ['Forme', 'form'], bond: ['Complicité', 'bond'], pop: ['Popularité'], money: ['€'], sp: ['point de compétence'], shop: ['points boutique'] };
export function applyFx(c, fx = {}) {
  const s = c.s, L = ensureLife(c), out = [];
  for (const [k, v] of Object.entries(fx)) {
    if (!v) continue;
    const sg = v > 0 ? '+' : '−', n = Math.abs(v);
    if (k === 'form' || k === 'bond') { L[k] = clamp(L[k] + v, 0, 100); out.push(`${FX[k][0]} ${sg}${n}`); }
    else if (k === 'pop') { s.popularity = clamp((s.popularity ?? 50) + v, 0, 100); out.push(`Popularité ${sg}${n}`); }
    else if (k === 'money') { const d = v < 0 ? -Math.min(s.money, n) : v; s.money += d; if (d) out.push(`${sg}${fr(Math.abs(d))} €`); }
    else if (k === 'sp') { s.sp = Math.max(0, s.sp + v); out.push(`${sg}${n} point${n > 1 ? 's' : ''} de compétence`); }
    else if (k === 'shop') { s.shopPts = Math.max(0, s.shopPts + v); out.push(`${sg}${n} points boutique`); }
    else if (s.attrs[k] != null) { s.attrs[k] = clamp(s.attrs[k] + v, 1, MAX_VALUE); out.push(`${ATTRIBUTES.find((a) => a.id === k).label} ${sg}${n}`); }
  }
  return out;
}

// ------------------------------------------------------------------ imprévus de la semaine
//  { id, when?(c), title, who, text(c), choices: [[libellé, texte de la suite, effets | (c) => [texte, effets]]] }
const P = (c) => c.s.partner.name.split(' ')[0];
const pay = (c, k) => Math.round(k * [1, 3, 9, 25][TI[c.tier.id] ?? 0] / 10) * 10;
export const EVENTS = [
  { id: 'flat', title: 'Pneu crevé', who: 'Un dimanche matin', text: (c) => `${P(c)} t'appelle depuis le bord de la départementale, pneu à plat, une heure avant votre entraînement. « Je vais me débrouiller… enfin, je crois. »`, choices: [
    ['Prendre la voiture et y aller', (c) => [`Vous changez la roue ensemble sous le cagnard. ${P(c)} avoue ne jamais avoir ouvert le coffre de sa voiture. L'entraînement est fichu, mais vous avez bien ri.`, { bond: 9, form: -3 }]],
    ['Donner le numéro d\'un dépanneur', (c) => [`Le dépanneur met trois heures. Pendant ce temps tu travailles tes services, seul sur le court. ${P(c)} n'en reparle pas.`, { bond: -5, drive: 1 }]],
    ['Proposer de s\'entraîner là-bas, contre un mur', (c) => ['Un mur de coopérative, deux raquettes, une balle. Un viticulteur sort pour compter les points. La meilleure séance du mois.', { bond: 6, lob: 1 }]]] },
  { id: 'kids', title: 'Mercredi des enfants', who: 'L\'école de padel', text: () => 'L\'éducatrice du club est malade. Vingt-deux enfants attendent sur le court 3, avec beaucoup trop d\'énergie. On cherche quelqu\'un.', choices: [
    ['Y aller', () => ['Tu organises un tournoi de lobs. Un petit de sept ans te met trois points d\'affilée et le raconte à toute la ville.', { pop: 6, form: -5 }]],
    ['Envoyer son partenaire', (c) => [`${P(c)} revient trempé, un autocollant de licorne sur le front. « Tu me le paieras. »`, { bond: -4, pop: 3 }]],
    ['S\'excuser : repos prévu', () => ['Tu dors. Vraiment bien. Le secrétariat a annulé la séance ; quelques parents ont soupiré.', { form: 10, pop: -3 }]]] },
  { id: 'bet', title: 'Le pari de Dédé', who: 'Dédé, le barman', text: () => '« Vingt lobs d\'affilée dans la poubelle verte. Si tu y arrives, tu bois gratis jusqu\'à Noël. Si tu rates, tu fais la vaisselle ce soir. »', choices: [
    ['Relever le pari', () => (R() < 0.5 ? ['Dix-huit, dix-neuf… vingt ! Le bar explose. Dédé devient blanc, puis sort l\'ardoise.', { lob: 1, pop: 4 }] : ['Tu t\'arrêtes à dix-sept. La vaisselle dure deux heures. Tu connais maintenant tous les verres par leur prénom.', { form: -4, pop: 3 }])],
    ['Négocier : dix lobs, et un café', () => ['Dédé marmonne que les champions d\'avant avaient plus de panache. Mais le café est très bon.', { form: 2 }]],
    ['« Un autre jour, Dédé. »', () => ['Il range la poubelle verte avec un soupir de théâtre.', {}]]] },
  { id: 'sleep', title: 'La fête des voisins', who: 'Vendredi, 23 h', text: () => 'Sono, merguez, chenille : tes voisins fêtent quelque chose. Tu joues demain matin. Quelqu\'un frappe à ta porte avec une assiette.', choices: [
    ['Descendre une demi-heure', () => (R() < 0.55 ? ['La demi-heure a duré trois heures. Tout l\'immeuble connaît maintenant ton programme de la saison et viendra te voir.', { form: -9, pop: 6 }] : ['Une assiette, deux chansons, au lit. Tu as même battu le record de la chenille la plus courte.', { form: -1, pop: 3 }])],
    ['Bouchons d\'oreilles', () => ['Tu entends quand même les basses, mais tu dors.', { form: 5 }]],
    ['Demander gentiment de baisser', () => ['Ils baissent tout de suite. Le lendemain, un mot sur ta porte : « Bonne chance ! ». Avec une merguez.', { form: 7, pop: 1 }]]] },
  { id: 'video', title: 'Analyse vidéo', who: 'Ton coach', text: () => '« J\'ai filmé vos quatre derniers matchs. Deux heures d\'images. On regarde ce qui va, ou ce qui ne va pas ? »', choices: [
    ['Ce qui ne va pas', () => ['Deux heures difficiles. Tu découvres que tu recules d\'un pas à chaque lob, alors qu\'il faudrait tourner. Tu ne le feras plus.', { form: -2, smash: 1, drive: 1 }]],
    ['Ce qui va', (c) => [`Vos meilleurs points, au ralenti. ${P(c)} applaudit tout seul devant l'écran. Vous ressortez en marchant plus droit.`, { bond: 7, form: 3 }]],
    ['Regarder les adversaires', () => ['Tu notes tout : qui lobe quand il est fatigué, qui ne monte jamais. Ça servira.', { lob: 1 }]]] },
  { id: 'grip', title: 'Le grip porte-bonheur', who: 'Ton partenaire', text: (c) => `${P(c)} a perdu son grip porte-bonheur, celui des trois dernières victoires. Il retourne le vestiaire. « Sans lui, je ne sers pas. »`, choices: [
    ['Chercher avec lui', () => ['Vous le retrouvez dans le filtre de la machine à laver du club. Il est encore plus porte-bonheur qu\'avant, paraît-il.', { bond: 8 }]],
    ['Lui offrir le tien', (c) => [`${P(c)} te regarde comme si tu venais de lui donner un rein. Il le garde dans une boîte, il n'ose pas l'utiliser.`, { bond: 6, shop: -5 }]],
    ['Lui expliquer que ça n\'existe pas', (c) => [`Tu as raison, scientifiquement. ${P(c)} rate ses quatre premiers services.`, { bond: -7 }]]] },
  { id: 'radio', title: 'Radio locale', who: 'Radio Calanques', text: () => 'Dix minutes d\'antenne en direct, tout de suite, au téléphone. L\'animateur te demande : « Alors, c\'est quoi, le secret ? »', choices: [
    ['« Le travail. »', () => ['L\'animateur remercie, un peu déçu, et lance une chanson. Trois auditeurs ont trouvé ça très juste.', { pop: 2 }]],
    ['« Mon partenaire. »', (c) => [`${P(c)} écoutait. Il a réécouté l'extrait onze fois, et l'a envoyé à sa mère.`, { bond: 10, pop: 2 }]],
    ['« Les pâtes de ma grand-mère. »', () => ['Le standard explose. On te demande la recette pendant toute une semaine. Ta grand-mère passe à l\'antenne et vole la vedette.', { pop: 8 }]]] },
  { id: 'night', title: 'Le court à minuit', who: 'Le gardien du club', text: () => '« J\'ai laissé les projecteurs du court 1 allumés. Je dis ça, je dis rien. Je ferme dans une heure. »', choices: [
    ['Appeler son partenaire', (c) => [`${P(c)} arrive en pyjama et en chaussures de padel. Vous jouez jusqu'à une heure du matin, sans compter les points.`, { bond: 9, form: -6, drive: 1 }]],
    ['Y aller seul, avec un panier de balles', () => ['Deux cents smashs dans le silence. Un chat regarde, impassible.', { form: -6, smash: 1 }]],
    ['Rentrer dormir', () => ['Demain aussi, il y aura un court.', { form: 6 }]]] },
  { id: 'lost', title: 'Un portefeuille', who: 'Sur le parking', text: () => 'Un portefeuille, bien rempli, entre deux voitures. Une carte de membre dedans : c\'est celui du joueur qui t\'avait critiqué sur le forum du club.', choices: [
    ['Le rapporter en main propre', () => ['Il ne sait plus où se mettre. Le soir même, un message sur le forum : « Je me suis trompé sur quelqu\'un. »', { pop: 7 }]],
    ['Le déposer à l\'accueil', () => ['La secrétaire note ton nom. Tout se sait, dans un club.', { pop: 4 }]],
    ['Le rapporter… avec un petit mot', () => ['« Revers à travailler, qu\'il disait. » Il a ri. Vous avez joué ensemble le lendemain, il t\'a donné deux bons conseils.', { pop: 3, drive: 1 }]]] },
  { id: 'kine', title: 'Une raideur', who: 'Au réveil', text: () => 'L\'épaule tire un peu. Rien de grave, sans doute. Le kiné du club a un créneau dans une heure, mais c\'est l\'heure de ta séance.', choices: [
    ['Le kiné', (c) => [`Il trouve un nœud gros comme une olive et le fait disparaître. Tu lèves le bras comme à quinze ans.`, { form: 12, money: -pay(c, 30) }]],
    ['La séance, en douceur', () => (R() < 0.5 ? ['L\'épaule s\'échauffe et se tait. Bonne séance.', { form: -2, smash: 1 }] : ['Mauvaise idée. Tu passes la soirée avec une poche de petits pois surgelés.', { form: -12 }])],
    ['Repos complet', () => ['Canapé, série, tisane. L\'épaule va mieux, la série était nulle.', { form: 8 }]]] },
  { id: 'fanmail', title: 'Une lettre', who: 'Courrier du club', text: () => 'Une enveloppe couverte d\'autocollants. Inès, neuf ans, veut savoir comment tu fais pour ne pas avoir peur avant un match.', choices: [
    ['Lui répondre à la main', () => ['« J\'ai peur à chaque fois. C\'est comme ça que je sais que c\'est important. » Sa maman a encadré la lettre.', { pop: 6 }]],
    ['L\'inviter au prochain match', () => ['Elle arrive avec une pancarte plus grande qu\'elle. Elle n\'a pas eu peur du tout.', { pop: 8, form: -1 }]],
    ['La garder pour plus tard', () => ['Elle reste sur le meuble de l\'entrée. Tu la regardes en partant.', { pop: -2 }]]] },
  { id: 'dinner', title: 'Dimanche en famille', who: 'Ton partenaire', text: (c) => `La mère de ${P(c)} t'invite à déjeuner. Elle a fait des lasagnes. Pour douze. Vous serez quatre.`, choices: [
    ['Y aller et finir son assiette', (c) => [`Et la deuxième. Et la troisième. Tu fais maintenant partie de la famille de ${P(c)}, c'est officiel, il y a une photo.`, { bond: 11, form: -5 }]],
    ['Y aller, mais « juste une petite part »', () => ['Il n\'existe pas de petite part. Mais elle a apprécié la visite.', { bond: 7, form: -2 }]],
    ['Décliner poliment', () => ['Le lendemain, un plat de lasagnes t\'attend dans ton casier, avec un mot : « Au cas où. »', { bond: -3, form: 3 }]]] },
  { id: 'racket', title: 'Prototype', who: 'Un fabricant de raquettes', text: () => '« On cherche quelqu\'un pour essayer un prototype pendant une semaine. Il est un peu… vif. Dites-nous tout, même le pire. »', choices: [
    ['Tester et tout dire', (c) => ['Tu écris trois pages. Ils corrigent l\'équilibre et te remercient avec une enveloppe et un sac de grips.', { money: pay(c, 120), shop: 12 }]],
    ['Tester et rester aimable', (c) => ['« Très bien, bravo. » Ils la sortent telle quelle. Elle se casse beaucoup. On cite ton nom.', { money: pay(c, 150), pop: -5 }]],
    ['Garder sa raquette', () => ['Tu ne changes pas une main qui gagne.', { drive: 1 }]]] },
  { id: 'forum', title: 'Sur les réseaux', who: 'Ton téléphone vibre', text: () => 'Une vidéo de ton plus beau raté fait le tour du padel. La balle, ta tête, la bâche. Quarante mille vues.', choices: [
    ['La partager soi-même', () => ['« Tuto : comment rater un smash à bout portant. » Les gens t\'adorent.', { pop: 9 }]],
    ['Répondre à chacun', () => ['Tu passes la soirée à te justifier auprès d\'un certain « LobKing83 ». Tu perds aussi ce débat-là.', { pop: -4, form: -4 }]],
    ['Éteindre et aller smasher', () => ['Cent smashs faciles, cent réussis. Personne n\'a filmé.', { smash: 1, form: -3 }]]] },
  { id: 'rain', title: 'Pluie toute la semaine', who: 'Météo', text: () => 'Cinq jours de pluie. Les courts extérieurs sont des piscines, et l\'indoor est complet.', choices: [
    ['Course à pied sous la pluie', () => ['Trempé, transi, invincible. Un escargot t\'a doublé dans la montée, mais personne ne le saura.', { stamina: 1, form: -4 }]],
    ['Aider à racler les courts', () => ['Deux heures de raclette avec les bénévoles. À la première éclaircie, on te garde un court.', { pop: 6, strength: 1, form: -4 }]],
    ['Soirée jeux avec le partenaire', (c) => [`${P(c)} triche aux petits chevaux. Tu ne savais même pas que c'était possible.`, { bond: 8, form: 4 }]]] },
  { id: 'rivalbar', title: 'Au comptoir', who: 'Le duo rival', when: (c) => c.s.life.rival.w + c.s.life.rival.l > 0, text: (c) => `${rivalNames(c)[0]} s'assoit à côté de toi au bar, commande un café et dit sans te regarder : « Tu joues mieux que l'an dernier. Ne le répète pas. »`, choices: [
    ['« Toi aussi. »', () => ['Un silence. Puis vous parlez de grips pendant une heure. Ce n\'est pas une amitié, mais ce n\'est plus une guerre.', { pop: 3, form: 2 }]],
    ['« Je vais l\'imprimer sur un maillot. »', () => ['Son café manque de lui sortir par le nez. Il a promis de se venger sur le court.', { pop: 5 }], (c) => { c.s.life.rival.edge += 0.5; }],
    ['Proposer un set, tout de suite', () => ['Un set, sans public, sans arbitre. Vous ne direz à personne qui a gagné. Mais vous avez progressé tous les deux.', { drive: 1, form: -5 }], (c) => { c.s.life.rival.edge += 0.5; }]] },
  { id: 'charity', title: 'Tournoi caritatif', who: 'L\'hôpital de La Ciotat', text: () => 'Un tournoi déguisé pour les enfants de l\'hôpital, samedi. On te propose le costume de homard. C\'est le dernier.', choices: [
    ['Le homard, sans hésiter', () => ['Impossible de tenir une raquette avec des pinces. Tu perds 6-0. C\'est le plus beau 6-0 de ta vie.', { pop: 11, form: -4 }]],
    ['Faire un don', (c) => ['Discret. La directrice t\'a quand même reconnu sur le virement.', { money: -pay(c, 60), pop: 5 }]],
    ['Y aller sans déguisement', () => ['Les enfants t\'ont mis du maquillage. Tu es un tigre. On te préférait en homard.', { pop: 6, form: -3 }]]] },
  { id: 'cook', title: 'Régime de champion', who: 'La nutritionniste', text: () => '« Racontez-moi ce que vous avez mangé hier soir. Et ne mentez pas, je vois tout. »', choices: [
    ['Dire la vérité : un kebab', () => ['Elle ferme les yeux, inspire, et te fait un plan simple que tu arrives à suivre.', { form: 9 }]],
    ['« Du quinoa. »', () => ['Elle regarde la tache de sauce blanche sur ton t-shirt. Longtemps.', { form: 2 }]],
    ['Lui demander ce qu\'elle a mangé, elle', () => ['Un kebab aussi. Vous parlez de la meilleure adresse de la côte. Puis vous travaillez sérieusement.', { form: 7, pop: 1 }]]] },
  { id: 'split', title: 'Une remarque de trop', who: 'Après l\'entraînement', when: (c) => c.s.life.bond < 60, text: (c) => `${P(c)} range ses affaires sans un mot. Puis : « Tu m'as pris toutes les balles du milieu. Toutes. »`, choices: [
    ['« Tu as raison. »', (c) => [`${P(c)} s'attendait à une dispute. Vous fixez une règle simple : celui qui est en coup droit prend. Ça marche tout de suite.`, { bond: 12 }]],
    ['« Il fallait les appeler. »', (c) => [`Vrai aussi. ${P(c)} appelle désormais chaque balle. Très fort. Même celles qui sortent.`, { bond: -4, lob: 1 }]],
    ['En parler autour d\'une pizza', () => ['La serveuse a eu droit à un schéma tactique avec des olives. Tout est réglé avant le dessert.', { bond: 9, form: -2 }]]] },
  { id: 'old', title: 'Le vieux monsieur du banc', who: 'Au bord du court 2', text: () => 'Il regarde tous tes entraînements depuis des mois, assis sur le même banc. Aujourd\'hui, il se lève : « Votre pied gauche. Il dort. »', choices: [
    ['Lui demander de montrer', () => ['Il était champion de Méditerranée de pelote en 1967. En dix minutes, ton pied gauche se réveille.', { speed: 1, form: -1 }]],
    ['Sourire et continuer', () => ['Le soir, sur la vidéo, tu vois que ton pied gauche dort.', { form: -1 }]],
    ['S\'asseoir à côté de lui', () => ['Il te raconte la pelote, Marseille, sa femme. Tu ne t\'entraînes pas ce jour-là. Tu apprends quand même quelque chose.', { pop: 4, form: 5 }]]] },
  { id: 'mural', title: 'Une fresque', who: 'La mairie', when: (c) => (c.s.popularity ?? 50) >= 60, text: () => 'Un artiste veut peindre ton portrait sur le mur du gymnase. Six mètres de haut. Il demande quelle expression tu veux.', choices: [
    ['Concentration', () => ['Elle est superbe. Les enfants disent que tu as l\'air de chercher tes clés.', { pop: 6 }]],
    ['Un grand sourire', () => ['On te voit depuis l\'autoroute. Les gens klaxonnent.', { pop: 9 }]],
    ['Peindre plutôt le partenaire', (c) => [`${P(c)} passe devant tous les matins, même quand ce n'est pas sa route.`, { bond: 14 }]]] },
  { id: 'interview2', title: 'Portrait', who: 'La Gazette du Padel', text: () => 'La journaliste pose son carnet : « Entre nous. Vous pensez pouvoir être numéro un mondial ? »', choices: [
    ['« Oui. »', () => ['Un mot, en une, en lettres énormes. Certains rient. D\'autres achètent des billets.', { pop: 6, form: 2 }]],
    ['« Demandez-moi dans trois ans. »', () => ['Elle a noté la date dans son agenda. Elle reviendra.', { pop: 4 }]],
    ['« Mon chien y croit, lui. »', () => ['L\'article parle surtout du chien. Il a maintenant plus d\'abonnés que toi.', { pop: 7 }]]] },
  { id: 'travel', title: 'Train annulé', who: 'Gare Saint-Charles', text: () => 'Plus de train. Il reste le car de nuit, une place dans la camionnette du cordeur, ou une chambre d\'hôtel.', choices: [
    ['La camionnette du cordeur', () => ['Il parle de tension de cordage pendant quatre heures. Tu en sais désormais plus que nécessaire. Étrangement, ça t\'aide.', { form: -4, drive: 1 }]],
    ['Le car de nuit', () => ['Ton voisin ronfle en trois tons. Tu arrives cassé, mais à l\'heure.', { form: -9 }]],
    ['L\'hôtel', (c) => ['Un vrai lit. Le petit déjeuner vaut à lui seul le prix de la chambre.', { money: -pay(c, 80), form: 6 }]]] },
  { id: 'song', title: 'Ta chanson', who: 'Les supporters', when: (c) => c.s.stats.titles > 0, text: () => 'Le petit groupe du virage t\'a écrit une chanson. Ils demandent si tu veux l\'entendre avant de la chanter partout.', choices: [
    ['L\'écouter jusqu\'au bout', () => ['Sept couplets. Ils ont fait rimer « bandeja » avec « déjà ». C\'est affreux et magnifique.', { pop: 8 }]],
    ['Chanter avec eux', () => ['Tu chantes faux, ils chantent faux : c\'est parfaitement juste.', { pop: 9, form: 2 }]],
    ['« Faites-moi la surprise. »', () => ['La surprise a eu lieu à 40-40, pendant ton service.', { pop: 5 }]]] },
  { id: 'coachday', title: 'Une matinée libre', who: 'Ton agenda', text: () => 'Pour la première fois depuis un mois, rien n\'est prévu ce matin. Rien du tout.', choices: [
    ['Le marché, puis la mer', () => ['Des pêches, un livre, une sieste dans le sable. Tu avais oublié que tu avais une vie.', { form: 13 }]],
    ['Deux heures d\'escaliers', () => ['Les trois cent douze marches du sémaphore. Six fois. Personne ne t\'a obligé.', { stamina: 1, strength: 1, form: -9 }]],
    ['Regarder un match au club', () => ['Assis au bord du court, un café à la main. On voit tellement mieux, d\'ici, ce qu\'il faudrait faire.', { lob: 1, form: 5 }]]] },
];

// ------------------------------------------------------------------ interviews d'après-match
const INTERVIEWS = [
  { id: 'iw-title', on: 'title', title: 'Micro tendu', who: 'Bord du court', text: (c, s) => `« Vous venez de gagner ${s.tournament} ! Un mot, là, tout de suite ? »`, choices: [
    ['« C\'est pour ceux qui étaient là au début. »', () => ['Au club, la phrase est déjà écrite à la craie derrière le bar.', { pop: 7 }]],
    ['Passer le micro à son partenaire', (c) => [`${P(c)} parle quatre minutes sans respirer. C'était son rêve.`, { bond: 9, pop: 2 }]],
    ['« On remet ça la semaine prochaine. »', () => ['Les autres paires ont apprécié moyennement. Le public, énormément.', { pop: 6 }]]] },
  { id: 'iw-loss', on: 'loss', title: 'Zone mixte', who: 'Après la défaite', text: () => '« Qu\'est-ce qui n\'a pas marché aujourd\'hui ? »', choices: [
    ['« Moi. »', (c) => [`${P(c)} te met une tape dans le dos en passant. Il n'oubliera pas.`, { bond: 9, pop: 3 }]],
    ['« Ils ont mieux joué, c\'est tout. »', () => ['Simple, propre. L\'adversaire te serre la main une deuxième fois.', { pop: 4 }]],
    ['« On en reparle à l\'entraînement. »', () => ['Et vous en reparlez. Longtemps. Mais c\'est utile.', { drive: 1, bond: -3 }]]] },
  { id: 'iw-rivalw', on: 'rivalWin', title: 'Le duel', who: 'La Gazette du Padel', text: (c) => `« Encore vous, encore ${rivalNames(c)[0].split(' ')[1]} et ${rivalNames(c)[1].split(' ')[1]}. Cette fois, c'est vous. Un message pour eux ? »`, choices: [
    ['« Merci. Sans eux, je dormirais trop. »', () => ['Ils ont répondu par un seul mot : « Pareil. »', { pop: 7 }]],
    ['« Qu\'ils révisent leurs lobs. »', () => ['Ils ont affiché l\'article dans leur vestiaire. Ils révisent leurs lobs.', { pop: 5 }], (c) => { c.s.life.rival.edge += 1; }],
    ['Sourire et partir', () => ['La photo de ce sourire a fait la une. Tout le monde y lit ce qu\'il veut.', { pop: 4 }]]] },
  { id: 'iw-rivall', on: 'rivalLoss', title: 'Le duel', who: 'La Gazette du Padel', text: (c) => `« ${rivalNames(c)[0].split(' ')[1]} dit que vous avez “joué petit bras”. Vous répondez quoi ? »`, choices: [
    ['« Il a raison. »', () => ['Personne ne s\'y attendait. Lui non plus.', { pop: 5, form: 3 }]],
    ['« On verra au prochain. »', () => ['La phrase est reprise partout. Il va y avoir du monde au prochain.', { pop: 6 }]],
    ['Ne rien répondre, et réserver un court', () => ['Le soir même, deux heures, projecteurs allumés.', { form: -5, smash: 1 }]]] },
  { id: 'iw-final', on: 'final', title: 'Finale perdue', who: 'Sur le banc, serviette sur la tête', text: (c) => `Le public s'en va. ${P(c)} n'a pas encore bougé. Vous étiez à deux doigts.`, choices: [
    ['S\'asseoir à côté, sans parler', () => ['Dix minutes de silence. Ce sont parfois les meilleures conversations.', { bond: 12 }]],
    ['« On y était. On y retournera. »', () => ['Il hoche la tête. Vous repartez les premiers à l\'entraînement le lundi.', { bond: 6, form: 3 }]],
    ['Aller féliciter les vainqueurs', () => ['Le speaker l\'a remarqué, le public aussi. Une ovation, debout, pour les perdants.', { pop: 9 }]]] },
];

// ------------------------------------------------------------------ sponsors
const BRANDS = [['Cigale Sport', 'chaussettes et grips'], ['Mistral Raquettes', 'raquettes'], ['Eau de la Sainte-Baume', 'eau minérale'], ['Boulangerie Fournil & Fils', 'fougasses'], ['Calanque Assurances', 'assurances'], ['Garage du Port', 'mécanique'], ['Olive & Co', 'huile d\'olive'], ['Vague Verte', 'crèmes solaires']];
function sponsorEvent(c) {
  const [a, b] = [...BRANDS].filter((x) => x[0] !== c.s.life.lastBrand).sort(() => R() - 0.5), w = pay(c, 25);
  return { id: 'sponsor', title: 'Deux propositions', who: 'Contrats', dyn: { a, b, w },
    text: `Deux marques veulent leur nom sur ton maillot pour huit semaines. ${a[0]} (${a[1]}) paie peu, mais offre une belle prime si tu gagnes 6 matchs. ${b[0]} (${b[1]}) paie bien chaque semaine, sans rien demander.`,
    labels: [`Signer avec ${a[0]}`, `Signer avec ${b[0]}`, 'Rester libre'] };
}
function signSponsor(c, ev, k) {
  const L = c.s.life, { a, b, w } = ev.dyn;
  if (k === 2) return ['Ton maillot reste vierge. Un supporter te propose d\'y mettre le nom de sa sœur.', { pop: 2 }];
  L.sponsor = k === 0 ? { name: a[0], weekly: w, left: 8, wins: 0, target: 6, prime: w * 18 } : { name: b[0], weekly: Math.round(w * 2.2), left: 8, wins: 0, target: 0, prime: 0 };
  L.lastBrand = L.sponsor.name;
  return [k === 0 ? 'Poignée de main, photo, trois exemplaires à signer. À toi de gagner tes six matchs.' : 'Signature rapide. Le premier virement est déjà parti, avec un carton d\'échantillons.', {}];
}

// ------------------------------------------------------------------ rythme
const queue = (c, ev) => { c.s.life.event = ev; };
/** Chaque semaine : repos, sponsor, nouvelle saison, imprévu. */
export function weekly(c) {
  const L = ensureLife(c), s = c.s;
  L.form = clamp(L.form + (c.hasStaff?.('physio') ? 20 : 15), 0, 100);
  L.bond = clamp(L.bond + (L.bond < 45 ? 1 : 0), 0, 100);
  if (L.sponsor) {
    s.money += L.sponsor.weekly; L.sponsor.left--;
    if (L.sponsor.left <= 0) { note(c, `Fin du contrat avec ${L.sponsor.name}.${L.sponsor.target ? ' La prime n\'a pas été atteinte.' : ''}`); L.sponsor = null; }
  }
  if (L.season !== c.season) { review(c); newGoals(c); }
  if (!L.event) {
    if (!L.sponsor && c.season * 26 + c.weekInSeason > (L.nextSponsor || 0) && s.stats.won >= 3 && R() < 0.3) { L.nextSponsor = c.season * 26 + c.weekInSeason + 10; queue(c, sponsorEvent(c)); return; }
    if (R() < 0.62) {
      const pool = EVENTS.filter((e) => !e.when || e.when(c)), fresh = pool.filter((e) => !L.seen.includes(e.id)), ev = one(fresh.length ? fresh : pool.filter((e) => !L.seen.slice(-10).includes(e.id)));
      if (ev) { L.seen = [...L.seen.filter((x) => x !== ev.id), ev.id]; queue(c, { id: ev.id }); }
    }
  }
}
const note = (c, t) => { c.s.lastNotice = c.s.lastNotice ? `${c.s.lastNotice} ${t}` : t; };

const defOf = (ev) => EVENTS.find((e) => e.id === ev.id) || INTERVIEWS.find((e) => e.id === ev.id);
/** Évènement en attente, prêt à afficher : { title, who, text, choices:[libellés] }. */
export function currentEvent(c) {
  const ev = ensureLife(c).event; if (!ev) return null;
  if (ev.id === 'sponsor') return { title: ev.title, who: ev.who, text: ev.text, choices: ev.labels };
  const d = defOf(ev); if (!d) { c.s.life.event = null; return null; }
  return { title: d.title, who: d.who, text: d.text(c, ev.sum || {}), choices: d.choices.map((x) => x[0]) };
}
/** Répond à l'évènement : renvoie { text, effects }. */
export function answerEvent(c, k) {
  const L = ensureLife(c), ev = L.event; if (!ev) return null;
  let text, fx;
  if (ev.id === 'sponsor') [text, fx] = signSponsor(c, ev, k);
  else { const ch = defOf(ev).choices[k]; [text, fx] = ch[1](c); ch[2]?.(c); }
  L.event = null;
  const effects = applyFx(c, fx);
  c.save();
  return { text, effects };
}

/** Après un match : forme, complicité, rivalité, objectifs, interview. Renvoie les lignes à afficher au bilan. */
export function afterMatch(c, sum, result = {}) {
  const L = ensureLife(c), k = L.count, out = [], riv = sum.opponents?.players?.some(isRival), final = sum.round === 'Finale';
  L.form = clamp(L.form - (result.simulated ? 4 : result.forfeit ? 0 : 7), 0, 100);
  if (result.forfeit) L.bond = clamp(L.bond - 6, 0, 100);
  else L.bond = clamp(L.bond + (sum.won ? (sum.title ? 7 : 3) : -1), 0, 100);
  if (sum.won) { k.wins++; k.streak++; k.bestStreak = Math.max(k.bestStreak, k.streak); } else { k.losses++; k.streak = 0; }
  if (final && !result.forfeit) k.finals++;
  if (sum.title) k.titles++;
  if (sum.mission?.done) k.missions++;
  if (riv && !result.forfeit) {
    if (sum.won) { L.rival.w++; k.rival++; L.rival.edge = clamp(L.rival.edge + 0.8, -2, 6); } else { L.rival.l++; L.rival.edge = clamp(L.rival.edge - 1, -2, 6); }
    out.push(`Face à ${rivalNames(c).join(' et ')} : ${L.rival.w} victoire${L.rival.w > 1 ? 's' : ''}, ${L.rival.l} défaite${L.rival.l > 1 ? 's' : ''}`);
  }
  if (L.sponsor && sum.won && L.sponsor.target) {
    L.sponsor.wins++;
    if (L.sponsor.wins >= L.sponsor.target) { c.s.money += L.sponsor.prime; out.push(`${L.sponsor.name} verse ta prime : +${fr(L.sponsor.prime)} €`); L.sponsor.target = 0; }
  }
  out.push(...checkGoals(c));
  if (!result.simulated && !result.forfeit && !L.event) {
    const on = sum.title ? 'title' : riv ? (sum.won ? 'rivalWin' : 'rivalLoss') : final && !sum.won ? 'final' : !sum.won ? 'loss' : null;
    const iv = on && INTERVIEWS.find((x) => x.on === on), odds = { title: 0.7, rivalWin: 0.8, rivalLoss: 0.8, final: 0.9, loss: 0.3 }[on];
    if (iv && R() < odds) queue(c, { id: iv.id, sum: { tournament: sum.tournament } });
  }
  return out;
}

/** Compte une action hors match (séance, photo…). */
export function countLife(c, what, n = 1) { const L = ensureLife(c); L.count[what] = (L.count[what] || 0) + n; const out = checkGoals(c); for (const t of out) note(c, t); return out; }

export function goalProgress(c) {
  const L = ensureLife(c);
  return L.goals.map((g) => ({ ...g, have: Math.min(g.n, GOALS.find((x) => x.id === g.id)?.get(L.count) || 0) }));
}
function checkGoals(c) {
  const L = c.s.life, out = [];
  for (const g of L.goals) {
    if (g.done || (GOALS.find((x) => x.id === g.id)?.get(L.count) || 0) < g.n) continue;
    g.done = true; const t = TI[c.tier.id] ?? 0, sp = 3 + t, shop = 25 + 25 * t;
    c.s.sp += sp; c.s.shopPts += shop;
    out.push(`Objectif de saison rempli : ${g.text} (+${sp} points de compétence, +${shop} points boutique)`);
  }
  return out;
}

/** Bilan de fin de saison : article dans la messagerie. */
function review(c) {
  const L = c.s.life, k = L.count, n = k.wins + k.losses, done = L.goals.filter((g) => g.done).length;
  const pct = n ? Math.round((k.wins / n) * 100) : 0, st = (c.s.story ??= { seen: [], inbox: [] });
  const tone = !n ? 'Une saison blanche. Le court attend.' : pct >= 75 ? 'Une saison de patron.' : pct >= 55 ? 'Une saison solide, avec de vrais sommets.' : pct >= 40 ? 'Une saison en dents de scie, mais rien n\'est perdu.' : 'Une saison difficile. Ce sont souvent celles dont on parle le plus, après.';
  const prize = done * 40 * (1 + (TI[c.tier.id] ?? 0));
  c.s.shopPts += prize;
  st.inbox.push({ id: `bilan-${L.season}`, from: { name: 'La Gazette du Padel', role: 'Bilan de saison' }, title: `Saison ${L.season} : le bilan`, week: c.s.week, read: false,
    text: `${k.wins} victoire${k.wins > 1 ? 's' : ''} et ${k.losses} défaite${k.losses > 1 ? 's' : ''} (${pct} %), ${k.titles} titre${k.titles > 1 ? 's' : ''}, ${k.finals} finale${k.finals > 1 ? 's' : ''}, une série de ${k.bestStreak} succès. ${tone} Objectifs remplis : ${done} sur ${L.goals.length}${prize ? `, soit ${prize} points boutique de prime` : ''}. Face à ${rivalNames(c).join(' et ')}, le compte est de ${L.rival.w} à ${L.rival.l}.` });
}
