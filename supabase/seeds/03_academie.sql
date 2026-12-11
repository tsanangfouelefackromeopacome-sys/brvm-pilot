-- =============================================================================
-- SEED LOCAL — Académie BRVM PILOT (contenus pédagogiques originaux)
-- =============================================================================
-- Les contenus sont pédagogiques et généraux : ils ne constituent pas un conseil
-- en investissement personnalisé.

insert into public.courses (category, title, slug, summary, level, is_premium, is_published, position) values
('comprendre_brvm', 'Comprendre la BRVM', 'comprendre-la-brvm',
 'Ce qu''est la Bourse Régionale des Valeurs Mobilières, qui sont ses acteurs et comment elle fonctionne.', 'debutant', false, true, 1),
('debuter_bourse', 'Débuter en Bourse', 'debuter-en-bourse',
 'Les étapes concrètes pour passer de l''épargne à son premier investissement, en évitant les erreurs classiques.', 'debutant', false, true, 2),
('comprendre_actions', 'Comprendre les actions', 'comprendre-les-actions',
 'Ce que représente une action, comment son prix évolue et quels droits elle confère.', 'debutant', false, true, 3),
('comprendre_dividendes', 'Comprendre les dividendes', 'comprendre-les-dividendes',
 'Dates clés, rendement, fiscalité : tout pour bien lire une annonce de dividende.', 'debutant', false, true, 4),
('lire_etats_financiers', 'Lire les états financiers', 'lire-les-etats-financiers',
 'Bilan, compte de résultat, flux de trésorerie : les bases pour lire les comptes d''une société.', 'intermediaire', false, true, 5),
('analyser_entreprise', 'Analyser une entreprise', 'analyser-une-entreprise',
 'Une méthode simple pour étudier une société cotée avant d''investir.', 'intermediaire', true, true, 6),
('construire_portefeuille', 'Construire un portefeuille', 'construire-un-portefeuille',
 'Objectifs, horizon, diversification : bâtir un portefeuille cohérent.', 'intermediaire', false, true, 7),
('gerer_risques', 'Gérer les risques', 'gerer-les-risques',
 'Identifier les principaux risques et adopter les bons réflexes de protection.', 'intermediaire', false, true, 8),
('sgi_opcvm', 'Comprendre les SGI et les OPCVM', 'comprendre-sgi-et-opcvm',
 'Le rôle des intermédiaires et des placements collectifs dans l''UEMOA.', 'debutant', false, true, 9);

-- Modules
insert into public.course_modules (course_id, title, position)
select c.id, m.title, m.pos
from public.courses c
join (values
  ('comprendre-la-brvm', 'Les fondamentaux', 1),
  ('debuter-en-bourse', 'Se préparer', 1),
  ('comprendre-les-actions', 'L''essentiel', 1),
  ('comprendre-les-dividendes', 'L''essentiel', 1),
  ('lire-les-etats-financiers', 'Les trois documents clés', 1),
  ('analyser-une-entreprise', 'La méthode', 1),
  ('construire-un-portefeuille', 'Les principes', 1),
  ('gerer-les-risques', 'Les principes', 1),
  ('comprendre-sgi-et-opcvm', 'Les acteurs', 1)
) as m(slug, title, pos) on m.slug = c.slug;

-- Leçons
with l (course_slug, title, slug, position, minutes, content) as (values
('comprendre-la-brvm', 'Qu''est-ce que la BRVM ?', 'quest-ce-que-la-brvm', 1, 6,
$md$La **Bourse Régionale des Valeurs Mobilières (BRVM)** est la bourse commune aux huit pays de l'Union Économique et Monétaire Ouest-Africaine (UEMOA) : Bénin, Burkina Faso, Côte d'Ivoire, Guinée-Bissau, Mali, Niger, Sénégal et Togo. Son siège est à Abidjan.

## À quoi sert une bourse ?

- Permettre aux entreprises et aux États de **lever des capitaux** pour financer leurs projets.
- Permettre aux épargnants d'**investir** dans ces entreprises et de **revendre** leurs titres.
- Rendre les prix **transparents**, grâce à la confrontation de l'offre et de la demande.

## Ce qu'on y échange

On y trouve principalement des **actions** (parts du capital de sociétés) et des **obligations** (titres de dette). Les prix sont exprimés en francs CFA (XOF).

## À retenir

La BRVM est un marché réglementé : les sociétés cotées ont des obligations de publication d'informations, ce qui permet aux investisseurs de prendre des décisions éclairées.$md$),
('comprendre-la-brvm', 'Les acteurs du marché', 'les-acteurs-du-marche', 2, 7,
$md$Plusieurs institutions travaillent ensemble pour que le marché fonctionne.

## Le régulateur : l'AMF-UMOA

L'**Autorité des Marchés Financiers de l'UMOA** (anciennement CREPMF) agrée les intervenants, vise les opérations financières et veille à la protection des épargnants.

## La bourse : la BRVM

Elle organise les séances de cotation, publie les cours et les indices, et veille au respect des règles de marché.

## Le dépositaire central : le DC/BR

Le **Dépositaire Central / Banque de Règlement** conserve les titres et assure le règlement des transactions entre intermédiaires.

## Les intermédiaires : les SGI

Les **Sociétés de Gestion et d'Intermédiation** sont la porte d'entrée de l'investisseur : elles ouvrent les comptes-titres et transmettent les ordres.

## Et BRVM PILOT ?

BRVM PILOT est une plateforme **éducative**. Elle n'est ni une SGI, ni une bourse, ni un conseiller financier agréé : elle vous aide à comprendre et à suivre vos investissements.$md$),
('comprendre-la-brvm', 'Lire une cote et un indice', 'lire-une-cote-et-un-indice', 3, 6,
$md$Chaque jour de séance, la BRVM publie les cours des titres et la valeur de ses indices.

## Les informations d'une cote

- **Le cours de clôture** : le dernier prix retenu pour la séance.
- **La variation** : l'évolution en pourcentage par rapport à la séance précédente.
- **Le volume** : le nombre de titres échangés.
- **La valeur échangée** : le montant total des transactions.

## Les indices

Un indice résume l'évolution d'un panier de titres. La BRVM publie notamment le **BRVM Composite**, le **BRVM 30** et le **BRVM Prestige**.

## Attention aux données

Dans BRVM PILOT, tant qu'aucune source officielle n'est connectée, les cours affichés sont des **données de démonstration fictives**. Pour toute décision, consultez les publications officielles de la BRVM ou votre SGI.$md$),
('debuter-en-bourse', 'Avant d''investir : les préalables', 'avant-dinvestir', 1, 7,
$md$Investir en bourse n'est pas la première étape : c'est la suite logique d'une bonne organisation financière.

## 1. Constituer une épargne de précaution

Gardez de côté plusieurs mois de dépenses courantes sur un support disponible. Ainsi, un imprévu ne vous obligera pas à vendre vos actions au mauvais moment.

## 2. Définir un objectif et un horizon

Pourquoi investissez-vous ? Pour combien de temps ? Plus l'horizon est long, plus vous pouvez supporter les fluctuations.

## 3. Se former

Comprendre ce que l'on achète est la meilleure protection. Prenez le temps de suivre les modules de l'Académie.

## 4. Accepter le risque

Le cours d'une action peut baisser. N'investissez que des sommes dont vous n'avez pas besoin à court terme.$md$),
('debuter-en-bourse', 'Ouvrir un compte-titres', 'ouvrir-un-compte-titres', 2, 6,
$md$Pour acheter des actions à la BRVM, il faut ouvrir un **compte-titres** auprès d'une **SGI agréée**.

## Les étapes habituelles

- Choisir une SGI et vérifier son agrément auprès de l'AMF-UMOA.
- Fournir les pièces demandées (identité, justificatif de domicile, etc.).
- Signer la convention de compte et prendre connaissance de la grille tarifaire.
- Alimenter le compte espèces associé.

## Questions à poser à la SGI

- Quels sont les frais de courtage, de tenue de compte et de garde ?
- Comment transmettre un ordre (agence, téléphone, application) ?
- Comment sont versés les dividendes ?

Les conditions varient d'une SGI à l'autre et selon votre pays de résidence : renseignez-vous directement auprès d'elles.$md$),
('debuter-en-bourse', 'Passer son premier ordre', 'passer-son-premier-ordre', 3, 6,
$md$Un ordre de bourse est une instruction donnée à votre SGI pour acheter ou vendre des titres.

## Les informations d'un ordre

- Le **sens** : achat ou vente.
- Le **titre** concerné (son symbole).
- La **quantité**.
- Le **prix** : un ordre à cours limité fixe un prix maximum à l'achat (ou minimum à la vente).
- La **durée de validité** de l'ordre.

## Bon réflexe

L'ordre à cours limité permet de garder le contrôle du prix payé, surtout sur les titres peu liquides.

## Après l'exécution

Notez la transaction dans votre portefeuille BRVM PILOT (date, quantité, prix, frais) : l'application calcule votre prix moyen et vos plus-values.$md$),
('comprendre-les-actions', 'Ce que représente une action', 'ce-que-represente-une-action', 1, 5,
$md$Une **action** est une part du capital d'une entreprise. L'actionnaire est copropriétaire de la société, à hauteur du nombre d'actions détenues.

## Les droits de l'actionnaire

- Le droit de **vote** aux assemblées générales.
- Le droit à l'**information** (rapports annuels, résultats).
- Le droit de percevoir des **dividendes** lorsque la société en distribue.

## Les deux sources de gain possibles

- La **plus-value**, si vous revendez plus cher que votre prix de revient.
- Le **dividende**, si la société en verse.

Aucune de ces deux sources n'est garantie.$md$),
('comprendre-les-actions', 'Pourquoi le cours varie', 'pourquoi-le-cours-varie', 2, 6,
$md$Le cours d'une action résulte de la rencontre entre acheteurs et vendeurs.

## Les facteurs qui influencent le prix

- Les **résultats** de l'entreprise et ses perspectives.
- Les **dividendes** annoncés.
- Le **contexte économique** (croissance, taux d'intérêt, inflation).
- La **liquidité** du titre.
- Les **événements** propres au secteur ou au pays.

## Court terme et long terme

À court terme, les variations peuvent être importantes et difficiles à prévoir. À long terme, la valeur d'une action tend à refléter la capacité de l'entreprise à générer des bénéfices — sans aucune garantie.$md$),
('comprendre-les-dividendes', 'Les dates clés d''un dividende', 'les-dates-cles-dun-dividende', 1, 6,
$md$Une annonce de dividende comporte plusieurs dates importantes.

## La date de détachement (ex-date)

À partir de cette date, l'action s'échange **sans** le droit au dividende. Pour le percevoir, il faut détenir l'action **avant** cette date.

## La date de paiement

C'est la date à laquelle le dividende est versé sur le compte des actionnaires.

## Le DPA

Le **dividende par action (DPA)** est le montant brut versé pour chaque action. Le montant net perçu est généralement réduit par une retenue fiscale à la source.

## Exemple

Vous détenez 300 actions avant la date de détachement, avec un DPA brut de 200 FCFA : 300 × 200 = 60 000 FCFA bruts, avant impôt.$md$),
('comprendre-les-dividendes', 'Calculer un rendement', 'calculer-un-rendement', 2, 6,
$md$Le **rendement du dividende** se calcule ainsi :

**Rendement = dividende annuel ÷ prix de référence × 100**

## Trois rendements à ne pas confondre

- **Rendement historique** : dividende déjà versé ÷ cours actuel.
- **Rendement estimé** : dividende hypothétique ÷ cours actuel. C'est une projection, pas une promesse.
- **Rendement perçu** : dividende réellement encaissé ÷ votre prix de revient.

## Exemple

Une action achetée 8 000 FCFA, cotée aujourd'hui 10 000 FCFA, a versé 500 FCFA :

- rendement historique : 500 ÷ 10 000 × 100 = **5 %** ;
- rendement sur prix de revient : 500 ÷ 8 000 × 100 = **6,25 %**.

Un rendement élevé peut aussi signaler un cours en forte baisse : analysez toujours le contexte.$md$),
('lire-les-etats-financiers', 'Le compte de résultat', 'le-compte-de-resultat', 1, 7,
$md$Le **compte de résultat** décrit l'activité de l'entreprise sur une année.

## Les lignes essentielles

- **Le chiffre d'affaires** : les ventes réalisées.
- **Le résultat d'exploitation** : ce que rapporte l'activité principale.
- **Le résultat net** : le bénéfice (ou la perte) après toutes les charges et impôts.

## Questions à se poser

- Le chiffre d'affaires progresse-t-il d'une année sur l'autre ?
- La marge nette (résultat net ÷ chiffre d'affaires) est-elle stable ?
- Le résultat dépend-il d'éléments exceptionnels ?

Les états financiers officiels sont publiés par les sociétés cotées et disponibles auprès de la BRVM.$md$),
('lire-les-etats-financiers', 'Le bilan', 'le-bilan', 2, 7,
$md$Le **bilan** est une photographie du patrimoine de l'entreprise à une date donnée.

## Les deux côtés du bilan

- L'**actif** : ce que l'entreprise possède (bâtiments, équipements, stocks, créances, trésorerie).
- Le **passif** : comment elle est financée (capitaux propres, dettes).

## Indicateurs simples

- **Capitaux propres** : la richesse appartenant aux actionnaires.
- **Endettement** : dettes financières ÷ capitaux propres. Un niveau élevé augmente le risque.

Comparez toujours plusieurs années et des sociétés d'un même secteur.$md$),
('analyser-une-entreprise', 'Comprendre le modèle économique', 'comprendre-le-modele-economique', 1, 7,
$md$Avant toute analyse chiffrée, posez-vous une question simple : **comment cette entreprise gagne-t-elle de l'argent ?**

## Grille de lecture

- Quels produits ou services vend-elle, et à qui ?
- Quels sont ses concurrents ?
- Quels sont ses avantages durables (marque, réseau, savoir-faire) ?
- De quoi dépend-elle (matières premières, réglementation, un client majeur) ?

Si vous ne pouvez pas expliquer l'activité en quelques phrases, prenez le temps d'approfondir avant d'investir.$md$),
('analyser-une-entreprise', 'Les ratios essentiels', 'les-ratios-essentiels', 2, 8,
$md$Quelques ratios permettent de comparer les sociétés entre elles.

- **PER** = cours ÷ bénéfice par action.
- **Rendement du dividende** = dividende ÷ cours × 100.
- **Marge nette** = résultat net ÷ chiffre d'affaires × 100.
- **Rentabilité des capitaux propres** = résultat net ÷ capitaux propres × 100.

## Les limites

Un ratio seul ne suffit jamais. Il se lit dans le temps (évolution sur plusieurs années) et dans l'espace (comparaison avec le secteur). Les données utilisées doivent provenir des publications officielles.$md$),
('construire-un-portefeuille', 'Objectifs et horizon', 'objectifs-et-horizon', 1, 6,
$md$Un portefeuille se construit à partir de **vos** objectifs, pas de ceux de votre voisin.

## Trois questions de départ

- **Quel objectif ?** Revenus réguliers, valorisation du capital, projet précis.
- **Quel horizon ?** Court, moyen ou long terme.
- **Quelle tolérance au risque ?** Comment réagiriez-vous à une baisse de 20 % ?

Notez vos réponses : elles serviront de boussole lors des périodes agitées.$md$),
('construire-un-portefeuille', 'Diversifier intelligemment', 'diversifier-intelligemment', 2, 6,
$md$La **diversification** consiste à répartir son capital pour éviter qu'un seul événement ne pèse trop lourd.

## Les axes de diversification

- Plusieurs **sociétés**.
- Plusieurs **secteurs** (télécommunications, services financiers, distribution, industrie…).
- Plusieurs **pays** de l'UEMOA.
- Plusieurs **types d'actifs** (actions, obligations, OPCVM).

## Suivre sa répartition

La page Portefeuille de BRVM PILOT affiche votre répartition par société et par secteur pour repérer une concentration excessive.$md$),
('gerer-les-risques', 'Les principaux risques', 'les-principaux-risques', 1, 7,
$md$Tout investissement comporte des risques. Les connaître permet de mieux les gérer.

- **Risque de marché** : le cours peut baisser.
- **Risque spécifique** : une difficulté propre à une entreprise.
- **Risque de liquidité** : difficulté à vendre rapidement au prix souhaité.
- **Risque de change** : pour un investisseur hors zone franc CFA.
- **Risque d'inflation** : perte de pouvoir d'achat.

## Les bons réflexes

- Diversifier.
- Investir sur un horizon adapté.
- Ne jamais investir l'argent nécessaire à court terme.
- Se méfier des promesses de gains garantis : en bourse, **aucun rendement n'est garanti**.$md$),
('gerer-les-risques', 'Se protéger des arnaques', 'se-proteger-des-arnaques', 2, 6,
$md$Les promesses de gains rapides et garantis sont le premier signal d'alerte.

## Signaux d'alerte

- Rendement « garanti » ou anormalement élevé.
- Pression pour décider vite.
- Intermédiaire non agréé ou impossible à vérifier.
- Paiement demandé sur un compte personnel.

## Les bons réflexes

- Vérifiez l'agrément de tout intermédiaire auprès de l'AMF-UMOA.
- Ne communiquez jamais vos codes ou mots de passe.
- En cas de doute, ne faites rien et demandez conseil.$md$),
('comprendre-sgi-et-opcvm', 'Le rôle de la SGI', 'le-role-de-la-sgi', 1, 6,
$md$La **SGI** est votre intermédiaire obligatoire pour intervenir à la BRVM.

## Ses missions

- Ouvrir et tenir votre compte-titres.
- Transmettre et exécuter vos ordres de bourse.
- Conserver vos titres et encaisser vos dividendes.
- Vous informer sur vos opérations.

## Les frais

Courtage, droits de garde, frais de tenue de compte : demandez la grille complète et intégrez ces frais dans vos calculs. BRVM PILOT vous permet de saisir les frais de chaque transaction.$md$),
('comprendre-sgi-et-opcvm', 'Les OPCVM : SICAV et FCP', 'les-opcvm-sicav-et-fcp', 2, 6,
$md$Les **OPCVM** permettent d'investir collectivement dans un portefeuille géré par des professionnels.

## Deux formes

- **SICAV** : vous devenez actionnaire d'une société d'investissement.
- **FCP** : vous détenez des parts d'un fonds en copropriété.

## Avantages et limites

- Diversification immédiate, même avec un petit montant.
- Gestion déléguée à des professionnels.
- Frais de gestion à prendre en compte.
- Valeur non garantie : elle suit les actifs détenus.

Lisez toujours le document d'information du fonds avant de souscrire.$md$)
)
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, l.title, l.slug, l.content, l.minutes, l.position, true
from l
join public.courses c on c.slug = l.course_slug
left join public.course_modules m on m.course_id = c.id;

-- Quiz
insert into public.quizzes (course_id, title, description, pass_score)
select id, 'Quiz — Comprendre la BRVM', 'Vérifiez vos connaissances sur le fonctionnement de la BRVM.', 70
from public.courses where slug = 'comprendre-la-brvm';
insert into public.quizzes (course_id, title, description, pass_score)
select id, 'Quiz — Les dividendes', 'Dates clés, DPA et rendement : testez-vous.', 70
from public.courses where slug = 'comprendre-les-dividendes';
insert into public.quizzes (course_id, title, description, pass_score)
select id, 'Quiz — Gérer les risques', 'Repérez les bons réflexes de l''investisseur prudent.', 70
from public.courses where slug = 'gerer-les-risques';

with q (quiz_title, position, question, options, correct, explanation) as (values
('Quiz — Comprendre la BRVM', 1, 'Combien de pays membres de l''UEMOA partagent la BRVM ?',
  array['5', '8', '14', '6'], 1, 'La BRVM est commune aux huit pays de l''UEMOA.'),
('Quiz — Comprendre la BRVM', 2, 'Où se trouve le siège de la BRVM ?',
  array['Dakar', 'Lomé', 'Abidjan', 'Douala'], 2, 'Le siège de la BRVM est à Abidjan, en Côte d''Ivoire.'),
('Quiz — Comprendre la BRVM', 3, 'Par quel intermédiaire un particulier passe-t-il ses ordres à la BRVM ?',
  array['Une banque centrale', 'Une SGI agréée', 'Directement auprès de la BRVM', 'Une application de paiement'], 1,
  'Les ordres sont transmis par une Société de Gestion et d''Intermédiation (SGI) agréée.'),
('Quiz — Comprendre la BRVM', 4, 'Quelle institution régule le marché financier régional de l''UMOA ?',
  array['L''AMF-UMOA', 'La BVMAC', 'Le FMI', 'La BRVM elle-même'], 0,
  'L''Autorité des Marchés Financiers de l''UMOA (anciennement CREPMF) est le régulateur régional.'),
('Quiz — Les dividendes', 1, 'Pour percevoir un dividende, il faut détenir l''action…',
  array['après la date de paiement', 'avant la date de détachement', 'le jour de l''assemblée générale uniquement', 'pendant au moins 5 ans'], 1,
  'Il faut détenir l''action avant la date de détachement (ex-date).'),
('Quiz — Les dividendes', 2, 'Une action cotée 10 000 FCFA verse un dividende annuel de 500 FCFA. Quel est le rendement ?',
  array['2 %', '5 %', '10 %', '50 %'], 1, '500 ÷ 10 000 × 100 = 5 %.'),
('Quiz — Les dividendes', 3, 'Un dividende est-il garanti ?',
  array['Oui, toujours', 'Oui, pour les grandes sociétés', 'Non, il dépend des résultats et du vote de l''assemblée', 'Oui, s''il a été versé l''année précédente'], 2,
  'Le dividende n''est jamais garanti : il dépend des résultats et de la décision de l''assemblée générale.'),
('Quiz — Les dividendes', 4, 'Que signifie DPA ?',
  array['Dividende par action', 'Dépôt de placement automatique', 'Droit préférentiel d''achat', 'Date de paiement annuelle'], 0,
  'Le DPA est le dividende par action.'),
('Quiz — Gérer les risques', 1, 'Quel est le premier signal d''alerte d''une arnaque financière ?',
  array['Un rendement garanti et très élevé', 'Une grille tarifaire détaillée', 'Un agrément vérifiable', 'Un document d''information visé'], 0,
  'Aucun investissement en bourse ne peut garantir un rendement élevé.'),
('Quiz — Gérer les risques', 2, 'La diversification permet…',
  array['de supprimer tout risque', 'de limiter l''impact d''un événement isolé', 'de garantir un gain', 'd''éviter de payer des frais'], 1,
  'La diversification réduit l''impact d''un événement isolé, sans supprimer le risque.'),
('Quiz — Gérer les risques', 3, 'Le risque de liquidité, c''est…',
  array['la baisse générale du marché', 'la difficulté à vendre rapidement au prix souhaité', 'la hausse des prix', 'le risque de change'], 1,
  'Un titre peu échangé peut être difficile à vendre rapidement sans faire baisser son prix.')
)
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select z.id, q.question, q.options, q.correct, q.explanation, q.position
from q join public.quizzes z on z.title = q.quiz_title;
