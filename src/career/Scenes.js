// ============================================================================
//  Scènes d'avant-match et d'après-match de la carrière (deuxième banque) :
//  personnages de passage, et le duo rival dont le ton change avec le compte
//  des confrontations.
// ============================================================================
import { freshPick as pick } from '../core/Fresh.js';

const cap = (s) => s.charAt(0) + s.slice(1).toLowerCase();

export function MORE_SCENES({ off, me, pa, myName, opp, final, tournament, tier, venue, partner }) {
  const O = opp ? cap(opp.short) : 'l\'adversaire', big = tier === 'national' || tier === 'pro', pn = partner.name.split(' ')[0];
  const out = [
    [off('La dame de l\'accueil', pick(['Il me faut une pièce d\'identité, une signature, et un pronostic. Le pronostic, c\'est pour moi.', 'Vous êtes inscrits sous « équipe bleue ». L\'autre aussi. On va dire que vous êtes les bleu foncé.', 'Le court est prêt. Le ramasseur de feuilles est passé trois fois, il y a du mistral.'])), me(pick(['On gagne en deux sets. Notez-le.', 'Bleu foncé, parfait.', 'On jouera avec le mistral, alors.']))],
    [off('Un papy avec un transistor', pick(['Je suis deux matchs en même temps. Le vôtre et celui de l\'OM. Si je crie, ne vous retournez pas.', 'De mon temps, on jouait à la pelote contre l\'église. Le curé comptait les points.'])), me(pick(['Et si vous criez deux fois ?', 'Il trichait, le curé ?'])), off('Un papy avec un transistor', pick(['Alors là, vous pouvez vous retourner.', 'Toujours pour les siens.']))],
    [pa(pick([`J'ai étudié ${O}. Quarante minutes de vidéo. Conclusion : quand il touche sa casquette, il lobe.`, 'Si je crie « mienne », c\'est la mienne. Si je crie « tienne », c\'est aussi la mienne, mais je doute.', 'On fait le signe secret ? — Lequel ? — Justement, je ne sais plus.'])), me(pick(['Et s\'il a une crampe, il smashe ?', 'On aurait dû en parler avant.', 'Improvise, comme d\'habitude.'])), pa(pick(['Fais-moi confiance.', 'C\'est toute notre force : même nous, on ne sait pas.', 'Voilà. C\'est ça, le signe.']))],
    [off('Un arbitre stagiaire', pick(['C\'est mon premier match. J\'ai appris le règlement par cœur. Sauf la page douze, elle était collée.', 'Je suis très impressionné. Si je dis « jeu » au lieu de « point », personne ne le dit à mon chef.'])), me(pick(['Il y avait quoi, page douze ?', 'Ce sera notre secret.']))],
    [off('Le livreur de pizzas', pick(['Trois quatre fromages au nom de « court central ». C\'est vous ?', 'Je peux regarder cinq minutes ? Bon, dix. Elles seront tièdes, c\'est tout.'])), pa(pick(['Je n\'ai rien commandé. Enfin… pas trois.', 'Laisse-le, il nous portera chance.'])), me(pick(['Après le match, la pizza.', 'Installez-vous.']))],
    [off('Une ancienne pro', pick(['Vous voulez savoir ce qui m\'a fait gagner des titres ? La patience. Et une bonne crème pour les pieds.', `Je vous ai vus à l'échauffement. ${pn} monte trop vite. Vous, trop tard. À vous deux, ça fait la bonne moyenne.`])), me(pick(['Je prends note des deux.', 'Alors on ne change rien ?'])), off('Une ancienne pro', pick(['Surtout de la crème.', 'Vous changez tout. Mais demain.']))],
    [off('Le monsieur de la météo du club', pick(['Rafales à trente. Un lob côté mer, vous le récupérez à Cassis.', 'Il fera chaud. Très chaud. J\'ai posé mon thermomètre au soleil, il a demandé à rentrer.'])), me(pick(['Pas de lob côté mer, alors.', 'De l\'eau, beaucoup d\'eau.']))],
    [off('Un petit garçon très sérieux', pick(['Je note tous vos coups dans mon cahier. La dernière fois, vous avez raté onze volées.', 'Quand je serai grand, je serai vous. Mais avec un meilleur service.'])), me(pick(['Onze ? Je dirais neuf.', 'Tu veux être mon coach ?'])), off('Un petit garçon très sérieux', pick(['Onze.', 'Je vais y réfléchir.']))],
    [off('La traiteuse', pick(['J\'ai gardé deux parts de tarte aux abricots au nom des vainqueurs. Je ne les garderai pas longtemps.', 'Des panisses, chaudes. Une avant le match, ça donne des ailes. Deux, ça cloue au sol.'])), pa(pick(['On va gagner. Pour la tarte.', 'J\'en ai mangé quatre. C\'est grave ?'])), me(pick(['Voilà une vraie motivation.', 'Tu restes au filet, alors.']))],
    [off('Un électricien sur son échelle', pick(['Un des projecteurs clignote. Dites-vous que c\'est une ambiance.', 'Je termine et je descends. Si vous smashez avant, prévenez.'])), me(pick(['On fera comme au théâtre.', 'Prenez votre temps. Vraiment.']))],
    [pa(pick(['Tu as remarqué qu\'on gagne toujours quand tu lèves le menton ? Non ? Moi si.', 'Hier j\'ai regardé une finale de 2015. Les raquettes, les coupes de cheveux… mais ce jeu de jambes !', 'Si on gagne, je me teins les cheveux en blond. Je le dis maintenant pour ne pas pouvoir reculer.'])), me(pick(['Menton levé, compris.', 'On copie le jeu de jambes, pas la coupe.', 'Je te jure qu\'on va gagner.']))],
    [off('Un touriste perdu', pick(['Pardon, la plage ? — C\'est du tennis, ça ? Il y a des murs. Pourquoi il y a des murs ?', 'Excusez-moi, vous êtes connu ? Ma femme dit que oui. Moi je dis que non.'])), me(pick(['Pour que ça soit plus drôle.', 'Votre femme a presque raison.'])), off('Un touriste perdu', pick(['On va rester un peu, alors.', 'Elle a toujours presque raison.']))],
    [off(`Le frère de ${O}`, pick(['On est une famille de gagneurs. Au Monopoly, chez nous, on appelle un huissier.', 'Il est stressé, alors je suis stressé, alors ma mère est stressée. Faites vite, s\'il vous plaît.'])), me(pick(['Je n\'aimerais pas être le banquier.', 'On va faire au mieux.']))],
    [off('La vétérinaire du village', pick(['Mon chien adore vous regarder jouer. Il remue la queue uniquement sur vos revers.', 'Il y a un chat qui dort sur votre chaise. Je ne le bougerais pas, à votre place.'])), me(pick(['Il a bon goût.', 'Je resterai debout.']))],
    [off('Un professeur de maths', pick(['Statistiquement, celui qui gagne le premier jeu gagne le match une fois sur… attendez. Souvent.', 'La vitre rend l\'angle qu\'on lui donne. Tout le padel est là. Le reste, c\'est de la sueur.'])), me(pick(['Je vais gagner le premier, alors.', 'Et si on la fait tourner ?'])), off('Un professeur de maths', pick(['Voilà. C\'est de la science.', 'Alors là, c\'est un autre programme.']))],
    [off('Le chauffeur du car des supporters', pick(['Cinquante-deux personnes, trois tambours, une trompette. Je n\'ai plus d\'oreille droite.', 'Si vous perdez, le retour va être long. Pensez à moi.'])), me(pick(['On va leur donner une raison de jouer de la trompette.', 'On y pense à chaque point.']))],
    [off('La photographe du journal', pick(['Je voudrais la photo où la balle touche la raquette. Ça fait six ans que je la cherche.', 'Vous pouvez sauter un peu plus haut sur les smashs ? C\'est pour le cadrage.'])), me(pick(['Aujourd\'hui, c\'est le bon jour.', 'Pour le cadrage, d\'accord.']))],
    [off(`${O}, en passant`, pick(['Tu as changé de raquette ? Bien. Moi j\'ai changé de service.', 'On s\'est croisés au buffet hier soir. Tu avais pris le dernier éclair. Je n\'ai pas oublié.', 'Joli maillot. Il ira bien avec la médaille de finaliste.'])), me(pick(['J\'ai hâte de le voir.', 'Il était excellent.', 'On verra laquelle il porte ce soir.']))],
    [off('Le jardinier du club', pick(['J\'ai brossé le sable ce matin, dans le sens du court. Ne me le gâchez pas avec des glissades.', 'Vos marques de l\'an dernier sont encore là. Je les ai gardées, c\'est de l\'histoire.'])), me(pick(['Je glisserai proprement.', 'Il ne fallait pas. Merci.']))],
    [pa(pick(['Règle numéro un : on ne se dit jamais « désolé ». Règle numéro deux : désolé d\'avance.', 'Je propose un truc : à chaque point perdu, on sourit. Ça les rend fous.', 'Dis-moi quelque chose d\'inspirant. Vite.'])), me(pick(['Adopté.', 'Et à chaque point gagné ?', 'Euh… regarde la balle ?'])), pa(pick(['On est une grande équipe.', 'On sourit encore plus.', 'Je l\'ai déjà entendue, mais ça marche.']))],
  ];
  if (venue === 'beach') out.push([off('Un maître-nageur', pick(['La mer monte à dix-huit heures. Votre ligne de fond aussi, donc.', 'J\'ai déjà sorti trois balles et une raquette de l\'eau ce matin.'])), me(pick(['On fera court.', 'La raquette était à moi ?']))]);
  if (venue === 'laciotat') out.push([off('Un ancien des chantiers navals', pick(['On construisait des bateaux de trois cents mètres, là-bas. Vous, faites passer une balle au-dessus d\'un filet. Allez.', 'Le portique, là, je montais dessus sans harnais. Alors un petit match…'])), me(pick(['Vu comme ça…', 'Respect.']))]);
  if (venue === 'ceyreste') out.push([off('La boulangère de Ceyreste', pick(['J\'ai fait une fougasse en forme de raquette. Elle a un peu gonflé. On dirait une poêle.', 'Tout le village est là. Il ne reste que le chat à la boulangerie, et je m\'inquiète.'])), me(pick(['Je la veux quand même.', 'On se dépêche, promis.']))]);
  if (big) out.push(
    [off('La responsable télé', pick(['Vous êtes en direct dans quatre-vingts secondes. Ne regardez pas la caméra. Voilà, vous l\'avez regardée.', 'On vous a posé un micro. Tout ce que vous dites à votre partenaire, deux millions de gens l\'entendent.'])), pa(pick(['Bonjour maman !', 'J\'ai dit quoi, tout à l\'heure ?'])), me(pick(['On reste naturels.', 'Ne dis plus rien.']))],
    [off('Un ramasseur, très ému', pick(['J\'ai votre poster. Enfin, un morceau. Mon frère a l\'autre.', 'On a tiré au sort pour ramasser sur votre match. J\'ai gagné. J\'ai un peu triché.'])), me(pick(['Je vous en signerai un entier.', 'Je n\'ai rien entendu.']))]);
  if (final) out.push(
    [off('Le président du jury', pick([`La finale du ${tournament} ! L'an dernier, le trophée est tombé. On l'a recollé. Tenez-le par le bas.`, 'Le discours fait huit pages. Gagnez vite, ou perdez vite, mais laissez-moi le temps.'])), me(pick(['Par le bas. Compris.', 'Huit pages ?'])), pa(pick(['On va le porter à deux mains.', 'Je prendrai une chaise.']))]);
  return out;
}

// ------------------------------------------------------------------ duo rival
export function rivalCutscene(c, opps, myName) {
  const [a, b] = opps, r = c.s.life.rival, n = r.w + r.l, L = (o, text) => ({ name: o.short, label: o.name, text }), me = (text) => ({ side: 1, label: myName, text });
  if (!n) return [
    L(a, 'Alors c\'est vous, la paire dont tout le club parle. Je vous imaginais plus grands.'),
    L(b, `Ne fais pas attention, ${a.name.split(' ')[0]} dit ça à tout le monde. Moi c'est ${b.name.split(' ')[0]}. On va se recroiser souvent, je crois.`),
    me(pick(['On verra ça sur le court.', 'Souvent, oui. Habituez-vous.'])),
  ];
  const lead = r.w - r.l;
  const talk = lead >= 2 ? [
    [L(a, 'J\'ai revu notre dernier match. Six fois. J\'ai compris ce que vous faites.'), me('Et alors ?'), L(a, 'Je ne sais toujours pas comment l\'arrêter. Mais j\'ai une idée.')],
    [L(b, `${a.name.split(' ')[0]} n'a pas dormi. Il a dessiné des schémas sur la nappe de l'hôtel.`), L(a, 'De très bons schémas.'), me('J\'ai hâte de les voir.')],
    [L(a, 'Vous menez. Profitez-en, c\'est la dernière page de ce chapitre.'), me('Tu as déjà dit ça.'), L(a, 'J\'avais mal compté les pages.')],
  ] : lead <= -2 ? [
    [L(a, `${r.l} à ${r.w}. Je ne dis pas ça pour vous blesser. Enfin, un peu.`), me('Le compte n\'est pas fini.'), L(b, 'C\'est ce qu\'on aime chez vous.')],
    [L(b, 'On a parié un restaurant sur le nombre de jeux. Je ne vous dis pas combien.'), me('Tu vas payer l\'addition.'), L(b, 'J\'espère presque.')],
    [L(a, 'Vous revenez toujours. C\'est agaçant. C\'est beau, aussi. Mais surtout agaçant.'), me(pick(['On reviendra jusqu\'à ce que ça passe.', 'Merci. Je crois.']))],
  ] : [
    [L(a, `${r.w} partout, ou presque. Le public a choisi ses camps, tu as vu les écharpes ?`), me('J\'ai vu. Les nôtres sont plus belles.'), L(a, 'Celle-là, je la garde pour l\'après-match.')],
    [L(b, 'Mon petit cousin ne parle que de vous. Il a votre maillot. Il dort dedans.'), L(a, 'On ne l\'invite plus à Noël.'), me('Dis-lui que je lui en signerai un.')],
    [L(a, 'Même hôtel, même ascenseur, même étage. Tu m\'as tenu la porte ce matin.'), me('Ça ne compte pas comme un cadeau.'), L(a, 'Je ne t\'en ferai pas non plus.')],
    [L(b, 'On se connaît par cœur. On pourrait presque jouer sans balle.'), me('Tu contesterais encore les lignes.'), L(b, 'Il y a des principes.')],
  ];
  return pick(talk);
}
export function rivalEnd(c, opps, myName) {
  const [a, b] = opps, L = (o, text) => ({ name: o.short, label: o.name, text }), me = (text) => ({ side: 1, label: myName, text });
  return (won) => (won ? pick([
    [L(a, 'Bien joué. Vraiment. Et maintenant laisse-moi être de mauvaise humeur jusqu\'à demain.'), me('Prends ton temps.')],
    [L(b, 'À 30-30, le lob… qui tente un lob à 30-30 ?'), me('Quelqu\'un qui te connaît.'), L(b, 'Je note.')],
    [L(a, 'J\'avais préparé une phrase pour la victoire. Je te la dirai une autre fois.'), me('Je la garde au frais.')],
    [L(a, 'Le pire, c\'est que j\'ai bien joué.'), L(b, 'Moi aussi.'), me('Moi aussi. C\'était un beau match.')],
  ]) : pick([
    [L(a, 'Ça, c\'était pour la dernière fois.'), me('Et la prochaine, ce sera pour celle-ci.')],
    [L(b, 'Vous nous avez fait courir. Je sens des muscles que je ne connaissais pas.'), me('Va te reposer. Tu en auras besoin.')],
    [L(a, 'Tu veux savoir où ça s\'est joué ?'), me('Non.'), L(a, 'Le troisième jeu.'), me('J\'ai dit non.')],
    [L(b, 'Un café ? C\'est le vainqueur qui paie.'), me('Alors un grand.')],
  ]));
}
