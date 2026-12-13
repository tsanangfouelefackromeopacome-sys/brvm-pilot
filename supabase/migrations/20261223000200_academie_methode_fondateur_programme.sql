-- =============================================================================
-- Académie approfondie : programme généré depuis content/academie/*.md
-- (npx tsx scripts/academie-sql.mts supabase/migrations/20261223000200_academie_methode_fondateur_programme.sql). Ne pas modifier à la main.
-- Idempotent : met à jour les leçons existantes (progression conservée) et ajoute
-- les nouvelles. Les réglages Premium / publication de l'administrateur sont conservés.
-- =============================================================================

create or replace function pg_temp.academie_module(p_course uuid, p_position int, p_title text)
returns uuid language plpgsql as $f$
declare v_id uuid;
begin
  select id into v_id from public.course_modules where course_id = p_course and position = p_position order by id limit 1;
  if v_id is null then
    insert into public.course_modules (course_id, title, position) values (p_course, p_title, p_position) returning id into v_id;
  else
    update public.course_modules set title = p_title where id = v_id;
  end if;
  return v_id;
end $f$;

-- Comprendre la BRVM
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('comprendre_brvm', 'Comprendre la BRVM', 'comprendre-la-brvm', 'La bourse commune aux huit pays de l''UEMOA : sa mission, ses acteurs, la formation des cours, le règlement-livraison, les indices et l''information réglementée.', 'debutant', 1, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-la-brvm'), 1, 'Les fondamentaux');
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-la-brvm'), 2, 'Le fonctionnement du marché');
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-la-brvm'), 3, 'Les produits et l''information');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Qu''est-ce que la BRVM ?', 'quest-ce-que-la-brvm', $academie$La **Bourse Régionale des Valeurs Mobilières (BRVM)** est la bourse commune aux huit pays de l'Union Économique et Monétaire Ouest-Africaine (UEMOA) : **Bénin, Burkina Faso, Côte d'Ivoire, Guinée-Bissau, Mali, Niger, Sénégal et Togo**. Son siège est à Abidjan. Une société cotée au Sénégal et une société cotée en Côte d'Ivoire s'échangent donc sur le même marché, dans la même monnaie, le franc CFA (code XOF).

## Une bourse, pour quoi faire ?

Une bourse est un marché organisé où se rencontrent ceux qui ont besoin d'argent pour financer des projets et ceux qui ont de l'épargne à placer. Elle remplit trois fonctions :

1. **Financer l'économie.** Une entreprise peut lever des capitaux en vendant de nouvelles actions au public ; un État ou une entreprise peut emprunter en émettant des obligations.
2. **Donner de la liquidité à l'épargne.** Un investisseur qui a acheté des titres peut les revendre à un autre investisseur, sans attendre que l'entreprise le rembourse.
3. **Rendre les prix transparents.** Les cours résultent de la confrontation publique des offres et des demandes, et ils sont publiés chaque jour.

## Le marché primaire et le marché secondaire

On distingue deux moments dans la vie d'un titre :

- **Le marché primaire** : c'est la première vente d'un titre par son émetteur. Exemple : une société qui s'introduit en bourse et vend des actions au public, ou un État qui lance un emprunt obligataire. L'argent va à l'émetteur.
- **Le marché secondaire** : c'est la revente entre investisseurs, chaque jour de bourse. L'argent passe d'un investisseur à un autre ; l'entreprise ne touche rien, mais son cours reflète l'opinion du marché sur sa valeur.

Quand on parle de « la bourse » au quotidien, on parle presque toujours du marché secondaire.

> **À retenir**
> La BRVM est un **marché réglementé** : les sociétés cotées doivent publier régulièrement leurs comptes et leurs informations importantes, et les intermédiaires sont agréés et contrôlés. C'est ce cadre qui protège l'épargnant.

## Ce qu'on y échange

- Des **actions** : des parts du capital de sociétés (banques, télécommunications, distribution, agro-industrie, énergie…).
- Des **obligations** : des titres de créance émis par des États, des organismes publics ou des entreprises, qui versent des intérêts appelés coupons.
- D'autres titres, comme des **sukuk** (titres conformes à la finance islamique) ou des droits de souscription lors des augmentations de capital.

## Ce que la BRVM n'est pas

La BRVM n'achète pas et ne vend pas de titres pour vous. Elle ne conseille pas les investisseurs et ne garantit pas les cours. Un particulier n'y accède jamais directement : il passe obligatoirement par une **Société de Gestion et d'Intermédiation (SGI)** agréée, que nous étudierons en détail.

> **À retenir**
> Une bourse est d'abord un outil de financement de l'économie. Investir en bourse, c'est devenir copropriétaire (actions) ou prêteur (obligations) des acteurs économiques de la région.$academie$, 4, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-la-brvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Une bourse commune à huit pays : histoire et mission', 'histoire-et-mission', $academie$La BRVM est née d'un choix politique fort : plutôt que de créer huit petites bourses nationales, les États de l'UEMOA ont décidé de **mutualiser** leur marché financier. Le traité de l'UMOA et les décisions de ses instances ont conduit à la création de la BRVM en 1996, et l'activité de cotation a démarré en **septembre 1998**, en reprenant notamment les sociétés qui étaient cotées à l'ancienne Bourse des Valeurs d'Abidjan.

## Pourquoi une bourse régionale ?

- **La taille.** Un marché régional regroupe davantage d'entreprises et d'investisseurs qu'un marché national. Plus il y a d'acteurs, plus les échanges sont faciles.
- **La monnaie commune.** Les huit pays partagent le franc CFA émis par la BCEAO. Il n'y a donc pas de risque de change entre un titre ivoirien et un titre sénégalais pour un investisseur de la zone.
- **Les règles communes.** Un seul régulateur, un seul règlement général, un seul dépositaire central : les mêmes règles s'appliquent partout.

## Une organisation en réseau

La BRVM fonctionne avec un système électronique de cotation : les SGI de tous les pays transmettent leurs ordres au même système central. Dans chaque pays membre, une **Antenne Nationale de Bourse (ANB)** assure la présence de la BRVM, l'information du public et le lien avec les acteurs locaux.

## Les missions de la BRVM

1. Organiser le marché : inscrire les titres à la cote, organiser les séances de bourse, publier les cours.
2. Diffuser l'information : cours, indices, Bulletin Officiel de la Cote, avis et communiqués.
3. Faire respecter les règles de marché par les membres, sous le contrôle du régulateur.
4. Promouvoir le marché : éducation financière, accompagnement des sociétés qui souhaitent se faire coter.

## Un marché qui grandit

Depuis sa création, la BRVM a accueilli de nouvelles sociétés de plusieurs pays, des emprunts obligataires d'États et d'entreprises, et a fait évoluer ses outils (cotation électronique, nouveaux indices, segmentation des sociétés selon leur taille et leurs engagements). Pour connaître la liste exacte des sociétés cotées aujourd'hui, la source de référence est le site officiel **brvm.org** — c'est aussi la source de la rubrique « Sociétés cotées » de BRVM PILOT.

> **Attention**
> Les chiffres d'un marché (nombre de sociétés, capitalisation, volumes) changent tout le temps. Méfiez-vous des chiffres recopiés de seconde main sur les réseaux sociaux : vérifiez toujours la date et la source.

> **À retenir**
> La BRVM est une institution **commune** : une seule bourse, une seule monnaie, un seul régulateur pour huit pays. C'est une force rare en Afrique.$academie$, 4, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-la-brvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les acteurs du marché', 'les-acteurs-du-marche', $academie$Pour investir en confiance, il faut savoir **qui fait quoi**. Le marché financier régional de l'UEMOA repose sur des acteurs aux rôles bien séparés.

| Acteur | Rôle principal |
|---|---|
| **AMF-UMOA** | Le régulateur : agrée, contrôle et sanctionne. |
| **BRVM** | La bourse : organise la cotation et publie les cours. |
| **DC/BR** | Le Dépositaire Central / Banque de Règlement : conserve les titres et règle les opérations. |
| **SGI** | L'intermédiaire : reçoit vos ordres et tient votre compte-titres. |
| **SGO** | La société de gestion d'OPCVM : gère les fonds collectifs. |
| **BCEAO** | La banque centrale : monnaie, politique monétaire, banques. |
| **Émetteurs** | Les sociétés et États dont les titres sont cotés. |

## Le régulateur : l'AMF-UMOA

L'**Autorité des Marchés Financiers de l'UMOA (AMF-UMOA)**, anciennement CREPMF, est le gendarme du marché. Elle :

- **agrée** les intermédiaires (SGI, sociétés de gestion, conseillers…) ;
- **vise** les documents d'information des opérations faites auprès du public (introductions en bourse, emprunts obligataires) ;
- **contrôle** le respect des règles et peut **sanctionner** ;
- protège l'épargne publique.

Son site officiel, amf-umoa.org, publie la liste des acteurs agréés. BRVM PILOT reprend cette liste dans la rubrique « Acteurs agréés ».

## Le Dépositaire Central / Banque de Règlement (DC/BR)

Quand vous achetez une action, elle n'est pas « imprimée » : elle existe sous forme d'**inscription en compte**. Le DC/BR tient la comptabilité centrale des titres et assure le **règlement-livraison** : il s'assure que l'acheteur reçoit ses titres et que le vendeur reçoit son argent. Il gère aussi le paiement des dividendes et des coupons aux intermédiaires.

## Les SGI

Les **Sociétés de Gestion et d'Intermédiation** sont les seules habilitées à transmettre des ordres à la BRVM. Elles ouvrent les comptes-titres, conservent les titres des clients, exécutent les ordres et peuvent proposer d'autres services (gestion sous mandat, conseil). Chaque SGI doit être agréée par l'AMF-UMOA.

## Les émetteurs

Ce sont les sociétés dont les actions sont cotées et les émetteurs d'obligations (États, institutions, entreprises). En contrepartie de l'accès à l'épargne du public, ils s'engagent à publier une information régulière et sincère.

> **À retenir**
> Avant de confier votre argent à un intermédiaire, vérifiez qu'il figure sur la liste officielle des acteurs agréés de l'AMF-UMOA. Un intermédiaire non agréé est un signal d'alerte majeur.$academie$, 4, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-la-brvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Comment se forme un cours : le carnet d''ordres', 'comment-se-forme-un-cours', $academie$Le cours d'une action n'est fixé par personne en particulier : il résulte de la **rencontre entre les ordres d'achat et les ordres de vente**. Comprendre ce mécanisme évite bien des erreurs.

## Le carnet d'ordres

Pour chaque titre, le système de cotation tient un **carnet d'ordres** : d'un côté les acheteurs avec le prix maximum qu'ils acceptent de payer, de l'autre les vendeurs avec le prix minimum qu'ils acceptent de recevoir.

> **Exemple fictif : carnet d'ordres de la société Alpha**
> Le tableau ci-dessous est inventé pour l'exercice. Il ne représente aucun titre réel.

| Achat : quantité | Achat : prix limite | Vente : prix limite | Vente : quantité |
|---|---|---|---|
| 150 | 9 950 | 10 050 | 80 |
| 300 | 9 900 | 10 100 | 200 |
| 500 | 9 800 | 10 200 | 400 |

Ici, le meilleur acheteur propose 9 950 FCFA et le meilleur vendeur demande 10 050 FCFA. Tant que personne ne cède, **aucun échange n'a lieu** : l'écart entre les deux s'appelle la **fourchette** (le « spread »).

## Quand une transaction se fait

Si un nouvel acheteur accepte de payer 10 050 FCFA pour 80 titres, son ordre rencontre le meilleur vendeur : 80 titres s'échangent à 10 050 FCFA, et ce prix devient le **dernier cours**. Si l'acheteur voulait 200 titres à 10 050 FCFA maximum, seuls 80 seraient exécutés ; les 120 restants attendraient dans le carnet.

## Le cours de référence et les limites de variation

Chaque séance part d'un **cours de référence** (en général le cours de clôture de la séance précédente). Pour éviter les mouvements brutaux, la BRVM encadre la variation journalière des cours des actions : en règle générale, un cours ne peut pas monter ou baisser de plus de **7,5 %** par rapport au cours de référence au cours d'une même séance. Des règles particulières peuvent s'appliquer lors de certains événements (détachement de dividende, opération sur titres, reprise de cotation). La BRVM publie ses règles et horaires à jour sur son site.

## Pourquoi un cours peut « ne pas bouger »

Sur certains titres, peu d'échanges ont lieu chaque jour. Le cours affiché peut alors dater de plusieurs séances, ou bouger fortement sur de petites quantités. C'est le **risque de liquidité**, très important sur les petits marchés : un cours n'a de sens que si des titres s'échangent réellement à ce prix.

> **Attention**
> Un ordre « au marché » sur un titre peu liquide peut être exécuté à un prix bien plus élevé (à l'achat) ou plus bas (à la vente) que le dernier cours affiché. Sur ces titres, privilégiez l'ordre à cours limité.

> **À retenir**
> - Le cours naît de la rencontre d'un acheteur et d'un vendeur.
> - La fourchette mesure l'écart entre la meilleure offre et la meilleure demande.
> - Le volume échangé est aussi important que le cours lui-même.$academie$, 4, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-la-brvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Du clic à la propriété : le règlement-livraison', 'reglement-livraison', $academie$Votre ordre a été exécuté : êtes-vous propriétaire tout de suite ? Pas tout à fait. Entre l'exécution et le transfert définitif, il existe une étape essentielle : le **règlement-livraison**.

## Les étapes d'un achat

1. **Vous passez l'ordre** auprès de votre SGI, qui vérifie que votre compte est suffisamment approvisionné.
2. **La SGI transmet l'ordre** au système de cotation de la BRVM.
3. **L'ordre est exécuté** pendant une séance, totalement ou partiellement.
4. **Le règlement-livraison a lieu** quelques jours ouvrés plus tard (à la BRVM, le cycle est de **deux jours ouvrés après la négociation**, noté J+2, depuis le 4 décembre 2025 ; il était auparavant de trois jours) : le DC/BR transfère les titres au compte de votre SGI et l'argent au compte de la SGI du vendeur.
5. **La SGI inscrit les titres** sur votre compte-titres et vous envoie un **avis d'opéré** qui détaille l'opération.

## L'avis d'opéré : votre preuve

L'avis d'opéré mentionne la date, le titre, la quantité, le prix d'exécution, les frais et le montant total. Conservez-le précieusement : c'est la base de votre suivi de portefeuille et, le cas échéant, de vos déclarations.

> **Exemple fictif**
> Vous achetez 20 actions Alpha à 5 000 FCFA. Montant brut : 20 × 5 000 = 100 000 FCFA. Si les frais totaux (commission de la SGI et frais de marché) représentent 1 500 FCFA dans cet exemple, votre coût total est de 101 500 FCFA, soit un prix de revient de 5 075 FCFA par action. C'est ce prix de revient qu'il faut retenir pour calculer votre gain ou votre perte.

## La conservation des titres

Vos titres sont inscrits **à votre nom** dans les livres de votre SGI, et la SGI est elle-même inscrite au DC/BR. Ce système de comptes séparés est un élément de protection : les titres des clients ne se confondent pas avec les biens propres de l'intermédiaire.

## Et pour un dividende ?

Le circuit fonctionne à l'envers : la société verse le dividende au DC/BR, qui le répartit entre les SGI selon les titres qu'elles conservent, puis chaque SGI crédite le compte de ses clients. C'est pourquoi il peut s'écouler quelques jours entre la date de paiement annoncée et l'arrivée de l'argent sur votre compte.

> **À retenir**
> Exécution ≠ règlement. Votre propriété devient définitive au règlement-livraison. Gardez tous vos avis d'opéré et calculez toujours votre prix de revient **frais compris**.$academie$, 4, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-la-brvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Lire une cote et un indice', 'lire-une-cote-et-un-indice', $academie$Chaque jour de bourse, la BRVM publie les cours de toutes les valeurs. Savoir lire ces informations est la base de tout suivi de marché.

## Les colonnes d'une cote

| Information | Ce qu'elle signifie |
|---|---|
| **Cours de clôture** | Le dernier cours retenu en fin de séance. |
| **Cours de référence / précédent** | Le cours qui sert de point de départ à la séance. |
| **Variation (%)** | L'évolution du cours par rapport au cours précédent. |
| **Volume** | Le nombre de titres échangés pendant la séance. |
| **Valeur échangée** | Le montant total des échanges, en FCFA. |
| **Plus haut / plus bas** | Les extrêmes atteints pendant la séance ou sur une période. |

Une hausse de 5 % sur 10 titres échangés n'a pas la même signification qu'une hausse de 5 % sur 10 000 titres : **regardez toujours le volume**.

## Calculer une variation

La variation se calcule ainsi : (nouveau cours − ancien cours) ÷ ancien cours × 100.

> **Exemple fictif**
> Une action passe de 8 000 à 8 400 FCFA : (8 400 − 8 000) ÷ 8 000 × 100 = **+5 %**. Si elle redescend ensuite de 8 400 à 8 000 FCFA, la baisse est de (8 000 − 8 400) ÷ 8 400 × 100 = **−4,76 %**. Une hausse de 5 % suivie d'une baisse de 4,76 % ramène au point de départ : les pourcentages ne s'additionnent pas simplement.

## Les indices

Un **indice** résume en un seul nombre l'évolution d'un ensemble de titres. Les principaux indices publiés par la BRVM sont :

- le **BRVM Composite**, qui couvre l'ensemble des actions cotées ;
- le **BRVM 30**, qui regroupe les trente valeurs les plus actives ;
- des **indices sectoriels**, qui suivent un secteur (services financiers, télécommunications, consommation, énergie, industrie…).

Les indices sont généralement pondérés par la capitalisation : les grandes sociétés pèsent davantage. Une forte variation d'une très grande capitalisation peut donc faire bouger tout l'indice, même si la majorité des titres n'a pas bougé.

## Ce qu'un indice ne dit pas

Un indice « de prix » ne tient pas compte des dividendes versés. Or, à la BRVM, les dividendes représentent souvent une part importante de la performance totale d'un investisseur. Pour juger un placement, il faut additionner l'évolution du cours **et** les dividendes perçus.

> **À retenir**
> - Cours, variation, volume : les trois informations à lire ensemble.
> - Un indice résume le marché mais ne remplace pas l'analyse de chaque société.
> - La performance réelle d'un actionnaire = évolution du cours + dividendes.$academie$, 4, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-la-brvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Actions, obligations, OPCVM : que peut-on acheter ?', 'actions-obligations-opcvm', $academie$Un investisseur de l'UEMOA dispose de trois grandes familles de placements cotés ou liés à la bourse. Chacune a un profil de risque et de rendement différent.

## Les actions : devenir copropriétaire

Une action est une part du capital d'une société. L'actionnaire profite de la croissance de l'entreprise (hausse du cours) et de ses bénéfices (dividendes), mais il supporte aussi ses difficultés : **ni le dividende ni le cours ne sont garantis**. Les actions conviennent à un horizon long, au moins cinq ans.

## Les obligations : devenir prêteur

Une obligation est un prêt fait à un État ou à une entreprise. L'émetteur s'engage à verser des **intérêts (coupons)** à dates fixes et à **rembourser** le capital selon un calendrier. Le revenu est plus prévisible qu'avec une action, mais il existe un risque : celui que l'emprunteur ne puisse pas payer (risque de crédit), ou que l'obligation soit difficile à revendre avant l'échéance.

## Les OPCVM : investir en groupe

Un **OPCVM** (Organisme de Placement Collectif en Valeurs Mobilières) rassemble l'argent de nombreux épargnants et l'investit dans un portefeuille diversifié géré par des professionnels. On y entre et on en sort à la **valeur liquidative**. C'est une solution pratique pour diversifier avec de petits montants.

## Comparaison simplifiée

| Critère | Actions | Obligations | OPCVM |
|---|---|---|---|
| Ce que vous êtes | Copropriétaire | Prêteur | Porteur de parts d'un fonds |
| Revenu | Dividende variable | Coupon prévu au contrat | Selon le fonds |
| Risque de perte en capital | Élevé | Plus faible, non nul | Variable selon le fonds |
| Horizon conseillé | Long (5 ans et plus) | Jusqu'à l'échéance | Selon le fonds |
| Gestion | Par vous-même | Par vous-même | Par un gérant |

> **Attention**
> « Plus faible risque » ne veut jamais dire « sans risque ». Aucun placement en valeurs mobilières n'est garanti, sauf mention expresse d'une garantie dans le document d'information.

> **À retenir**
> Il n'existe pas de « meilleur placement » dans l'absolu : il existe un placement adapté à **votre** objectif, **votre** horizon et **votre** tolérance au risque. Les cours suivants vous aident à faire ce choix.$academie$, 3, 7, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'comprendre-la-brvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'L''information réglementée : ce que les sociétés doivent publier', 'linformation-reglementee', $academie$En bourse, l'information est une protection. Les sociétés cotées ont des **obligations de publication** pour que tous les investisseurs, petits ou grands, disposent de la même information au même moment.

## Les publications périodiques

- **Les états financiers annuels**, certifiés par les commissaires aux comptes, accompagnés du rapport de gestion.
- **Les comptes semestriels** et, selon les règles en vigueur, des **indicateurs d'activité** en cours d'année.
- **La convocation de l'assemblée générale** et les **projets de résolution**, dont la proposition de dividende.

## Les publications occasionnelles

- Les **communiqués** sur tout événement susceptible d'influencer le cours : acquisition, contrat important, litige, changement de stratégie.
- Les **changements de dirigeants**.
- Les **franchissements de seuil** : quand un actionnaire franchit à la hausse ou à la baisse certains pourcentages du capital.
- Les **notations financières**, pour les émetteurs notés.

## Où les trouver ?

La BRVM publie ces documents sur son site, rubrique des émetteurs, ainsi que des **avis** sur la vie du marché. L'AMF-UMOA publie ses communiqués, décisions et instructions. BRVM PILOT collecte automatiquement ces publications officielles et les classe dans la rubrique **Actualités**, avec un lien vers le document original.

## La règle d'égalité

Une information importante doit être rendue publique pour tous. Utiliser une information privilégiée (non publique) pour acheter ou vendre est un **délit d'initié**, sanctionné par la réglementation. Méfiez-vous des « tuyaux » qui circulent avant une annonce : ils sont souvent faux, et lorsqu'ils sont vrais, les utiliser est illégal.

> **Exemple d'usage**
> Avant d'investir dans une société, ouvrez sa fiche, lisez ses trois derniers communiqués et le dernier rapport annuel. En vingt minutes, vous en saurez plus que la plupart des personnes qui en parlent sur les réseaux sociaux.

> **À retenir**
> Une décision d'investissement sérieuse s'appuie sur des **sources officielles et datées** : site de la BRVM, site de l'AMF-UMOA, documents publiés par la société elle-même.$academie$, 3, 8, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'comprendre-la-brvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Comprendre la BRVM', 'Dix questions pour valider l''ensemble du cours.', 70 from public.courses c
where c.slug = 'comprendre-la-brvm' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Comprendre la BRVM');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-la-brvm' and z.title = 'Évaluation finale — Comprendre la BRVM' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-la-brvm' and z.title = 'Évaluation finale — Comprendre la BRVM' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Quels pays partagent la BRVM ?', array['Les quinze pays de la CEDEAO', 'Les huit pays de l''UEMOA', 'Les six pays de la CEMAC', 'Uniquement la Côte d''Ivoire et le Sénégal']::text[], 1, 'La BRVM est commune aux huit pays de l''UEMOA : Bénin, Burkina Faso, Côte d''Ivoire, Guinée-Bissau, Mali, Niger, Sénégal et Togo.'),
  (2, 'Sur le marché secondaire, l''argent d''un achat d''actions va…', array['À l''entreprise émettrice', 'À la BRVM', 'Au vendeur des actions', 'À la BCEAO']::text[], 2, 'Sur le marché secondaire, les titres changent de mains entre investisseurs : l''entreprise ne reçoit rien.'),
  (3, 'Quel est le rôle de l''AMF-UMOA ?', array['Exécuter les ordres des particuliers', 'Fixer les cours des actions', 'Agréer, contrôler et sanctionner les acteurs du marché', 'Verser les dividendes']::text[], 2, 'L''AMF-UMOA est le régulateur du marché financier régional.'),
  (4, 'Qui conserve la comptabilité centrale des titres et assure le règlement-livraison ?', array['La SGI', 'Le DC/BR', 'L''Antenne Nationale de Bourse', 'Le commissaire aux comptes']::text[], 1, 'Le Dépositaire Central / Banque de Règlement tient les comptes centraux et règle les opérations.'),
  (5, 'Dans un carnet d''ordres, la fourchette est…', array['Le volume total échangé dans la journée', 'L''écart entre la meilleure offre d''achat et la meilleure offre de vente', 'La variation maximale autorisée', 'La commission de la SGI']::text[], 1, 'La fourchette (spread) mesure l''écart entre le meilleur acheteur et le meilleur vendeur.'),
  (6, 'Une action passe de 8 000 à 8 400 FCFA. Quelle est sa variation ?', array['+4 %', '+5 %', '+4,76 %', '+400 %']::text[], 1, '(8 400 − 8 000) ÷ 8 000 × 100 = +5 %.'),
  (7, 'Quel document vous confirme le détail d''une opération exécutée ?', array['Le prospectus', 'L''avis d''opéré', 'Le Bulletin Officiel de la Cote', 'Le rapport du commissaire aux comptes']::text[], 1, 'L''avis d''opéré, envoyé par la SGI, détaille la date, la quantité, le prix et les frais.'),
  (8, 'Le BRVM Composite est…', array['Un indice couvrant l''ensemble des actions cotées', 'Un fonds commun de placement', 'La plus grande société cotée', 'Un compartiment réservé aux banques']::text[], 0, 'Le BRVM Composite résume l''évolution de toutes les actions cotées.'),
  (9, 'Pourquoi le volume échangé est-il important ?', array['Il fixe le dividende', 'Une variation de cours n''a de sens que si des titres s''échangent réellement', 'Il détermine la fiscalité', 'Il n''a aucune importance']::text[], 1, 'Une forte variation sur quelques titres seulement est peu significative.'),
  (10, 'Utiliser une information importante non publique pour acheter des actions, c''est…', array['Une bonne stratégie', 'Une pratique autorisée pour les grands investisseurs', 'Un délit d''initié', 'Un conseil en investissement']::text[], 2, 'L''information privilégiée doit être publique pour tous ; l''utiliser avant sa publication est sanctionné.')
) as v(position, question, options, correct, explanation);

-- Débuter en Bourse
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('debuter_bourse', 'Débuter en Bourse', 'debuter-en-bourse', 'De l''épargne au premier investissement : préalables, profil d''investisseur, budget, choix de la SGI, ouverture du compte, premier ordre, suivi et erreurs à éviter.', 'debutant', 2, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'debuter-en-bourse'), 1, 'Se préparer');
select pg_temp.academie_module((select id from public.courses where slug = 'debuter-en-bourse'), 2, 'Passer à l''action');
select pg_temp.academie_module((select id from public.courses where slug = 'debuter-en-bourse'), 3, 'Après le premier achat');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Avant d''investir : les préalables', 'avant-dinvestir', $academie$Investir en bourse est une excellente façon de faire travailler son épargne sur le long terme. Mais la bourse n'est **pas** le premier étage de la maison. Avant d'acheter votre première action, vérifiez quatre préalables.

## 1. Des finances personnelles en ordre

Si vous avez des dettes coûteuses (crédit à la consommation, avances sur salaire, tontine à rembourser avec pénalités), commencez par les réduire. Rembourser une dette qui coûte 20 % par an est un « placement » sûr qui rapporte 20 % : aucune action ne vous garantit cela.

## 2. Une épargne de précaution

Gardez de côté, sur un support disponible et sans risque (compte d'épargne, par exemple), l'équivalent de **trois à six mois de dépenses courantes**. Cette réserve vous évitera de devoir vendre vos actions au mauvais moment pour faire face à une urgence : maladie, réparation, perte de revenu.

## 3. De l'argent dont vous n'aurez pas besoin avant longtemps

N'investissez en actions que l'argent dont vous n'aurez pas besoin avant **au moins cinq ans**. Les cours peuvent baisser pendant des mois, voire des années. Le temps est ce qui permet de traverser ces périodes.

## 4. Un minimum de connaissances

Vous êtes en train de le faire. Comprendre ce qu'on achète est la meilleure protection contre les erreurs et les arnaques.

> **Exemple fictif : Awa et Koffi**
> Awa gagne 400 000 FCFA par mois et dépense 300 000 FCFA. Elle a 1 200 000 FCFA d'épargne de précaution (4 mois de dépenses) et aucune dette : elle peut commencer à investir son épargne mensuelle de 100 000 FCFA.
> Koffi a la même situation mais doit 600 000 FCFA sur un crédit à 18 % par an. Pour lui, la priorité est de rembourser ce crédit avant d'investir en bourse.

## La règle des trois poches

- **Poche « sécurité »** : épargne de précaution, disponible immédiatement.
- **Poche « projets »** : argent prévu pour un projet dans les 1 à 3 ans (terrain, études, mariage). Il ne doit pas être exposé aux variations de la bourse.
- **Poche « long terme »** : argent qui peut rester investi 5, 10 ou 20 ans. C'est cette poche qui va en bourse.

> **À retenir**
> On n'investit en actions que de l'argent **disponible à long terme**, après avoir constitué une épargne de précaution et réglé les dettes coûteuses.$academie$, 4, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'debuter-en-bourse'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Définir son profil d''investisseur', 'definir-son-profil', $academie$Deux personnes avec le même revenu peuvent avoir des profils d'investisseur très différents. Votre profil dépend de trois éléments : votre **objectif**, votre **horizon** et votre **tolérance au risque**.

## L'objectif : pourquoi investir ?

- Constituer un **capital** pour la retraite ou pour ses enfants.
- Obtenir des **revenus réguliers** (dividendes, coupons).
- **Préserver** une épargne contre l'érosion de l'inflation.

L'objectif guide le choix des placements : un investisseur qui cherche des revenus s'intéressera aux sociétés distributrices et aux obligations ; un investisseur qui vise un capital lointain peut accepter davantage de variations.

## L'horizon : pour combien de temps ?

Plus l'horizon est long, plus on peut accepter de fluctuations, car on a le temps d'attendre une remontée. Un horizon court (moins de trois ans) est peu compatible avec les actions.

## La tolérance au risque : jusqu'où pouvez-vous supporter une baisse ?

Posez-vous une question simple : **si mon portefeuille de 1 000 000 FCFA tombait à 700 000 FCFA en quelques mois, que ferais-je ?**

| Réaction honnête | Profil probable |
|---|---|
| « Je vendrais tout, je ne dormirais plus » | Prudent |
| « Je serais inquiet mais je garderais » | Équilibré |
| « J'en profiterais pour acheter davantage » | Dynamique |

Soyez honnête : beaucoup de personnes se croient dynamiques quand les marchés montent et découvrent qu'elles sont prudentes lors de la première baisse.

## Les trois profils types

- **Prudent** : priorité à la stabilité. Une part importante d'obligations et de placements peu risqués, une petite part d'actions.
- **Équilibré** : recherche d'un compromis. Une répartition plus partagée entre actions et obligations.
- **Dynamique** : priorité à la croissance à long terme. Une majorité d'actions, en acceptant des baisses temporaires importantes.

> **Attention**
> Ces profils sont des repères pédagogiques, pas une recommandation personnalisée. Votre SGI ou un conseiller agréé doit évaluer votre situation avant de vous proposer un service de conseil ou de gestion.

> **Exercice**
> Écrivez sur une feuille : votre objectif principal, votre horizon en années, et votre réaction honnête à une baisse de 30 %. Gardez cette feuille : elle vous servira dans le cours « Construire un portefeuille ».

> **À retenir**
> Objectif, horizon, tolérance au risque : votre profil se définit avant de choisir vos placements, et il se révise lors des grands changements de vie.$academie$, 4, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'debuter-en-bourse'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Combien investir et à quel rythme ?', 'le-budget-de-linvestisseur', $academie$Il n'existe pas de montant minimum « magique » pour commencer. Ce qui compte, c'est la **régularité** et la **durée**.

## Investir ce qu'il reste ou se payer en premier ?

La plupart des gens épargnent ce qu'il reste à la fin du mois… c'est-à-dire souvent rien. La méthode la plus efficace consiste à **se payer en premier** : dès réception du revenu, un montant fixe part vers l'épargne et l'investissement, et l'on vit avec le reste.

## Fixer un pourcentage

Un repère courant consiste à viser 10 % à 20 % de ses revenus pour l'épargne de long terme, une fois l'épargne de précaution constituée. Commencez par un pourcentage atteignable, même 5 %, et augmentez-le à chaque hausse de revenu.

## La puissance de la régularité

> **Exemple fictif : 50 000 FCFA par mois**
> Le tableau suppose un rendement annuel moyen constant de 8 %, dividendes réinvestis. C'est une **hypothèse de calcul**, pas une promesse : en réalité, les rendements varient chaque année et peuvent être négatifs.

| Durée | Total versé | Valeur estimée à 8 % par an |
|---|---|---|
| 5 ans | 3 000 000 FCFA | environ 3 670 000 FCFA |
| 10 ans | 6 000 000 FCFA | environ 9 150 000 FCFA |
| 20 ans | 12 000 000 FCFA | environ 29 450 000 FCFA |

Sur vingt ans, dans cette hypothèse, les gains dépassent largement les versements : c'est l'effet des **intérêts composés**, les gains produisant eux-mêmes des gains.

## Tenir compte des frais

Chaque ordre coûte des frais. Avec de très petits montants, une commission minimale peut représenter un pourcentage élevé. Il est souvent plus efficace de regrouper ses achats (par exemple tous les deux ou trois mois) que d'acheter de toutes petites quantités chaque semaine. Demandez la grille tarifaire de votre SGI pour faire le calcul.

> **À retenir**
> - Se payer en premier, par virement automatique si possible.
> - Commencer petit mais commencer.
> - Regrouper les achats si les frais minimums sont élevés.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'debuter-en-bourse'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Choisir sa SGI : les bonnes questions', 'choisir-sa-sgi', $academie$La SGI sera votre partenaire pendant des années : elle conserve vos titres, exécute vos ordres et vous informe. Le choix mérite réflexion.

## Étape 1 : vérifier l'agrément

Seules les SGI agréées par l'AMF-UMOA peuvent exercer. Vérifiez le nom exact dans la liste officielle (rubrique « Acteurs agréés » de BRVM PILOT, qui reprend la liste publiée par l'AMF-UMOA, ou directement sur amf-umoa.org). Une société qui se présente comme intermédiaire sans figurer sur cette liste n'est pas autorisée.

## Étape 2 : comparer les frais

Demandez la grille tarifaire écrite et posez ces questions :

1. Quels sont les **frais d'ouverture** et de **tenue de compte** ?
2. Quelle est la **commission de courtage** sur un ordre, et existe-t-il un **minimum par ordre** ?
3. Y a-t-il des **droits de garde** sur les titres conservés ?
4. Quels frais s'appliquent aux **virements** entrants et sortants ?
5. Quels frais sont prélevés lors du **paiement des dividendes** ?

> **Exemple fictif : comparer deux grilles**
> SGI A : commission de 1 % avec un minimum de 2 000 FCFA. SGI B : commission de 1,2 % sans minimum. Pour un ordre de 100 000 FCFA, A coûte 2 000 FCFA (le minimum s'applique) et B coûte 1 200 FCFA. Pour un ordre de 500 000 FCFA, A coûte 5 000 FCFA et B 6 000 FCFA. Le « moins cher » dépend de la taille habituelle de vos ordres.

## Étape 3 : évaluer le service

- Pouvez-vous passer des ordres **en ligne**, par téléphone, en agence ?
- Recevez-vous rapidement vos **avis d'opéré** et un **relevé de portefeuille** régulier ?
- Le service client répond-il clairement à vos questions ?
- Pouvez-vous ouvrir et alimenter le compte depuis votre pays de résidence ?

## Étape 4 : vérifier la clarté

Une bonne SGI explique sans pression. Méfiez-vous de tout interlocuteur qui vous promet un rendement, vous presse de décider ou vous demande de verser de l'argent sur un compte personnel.

> **À retenir**
> Agrément vérifié, frais compris par écrit, service adapté à votre façon d'investir : ce sont les trois critères essentiels.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'debuter-en-bourse'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Ouvrir un compte-titres', 'ouvrir-un-compte-titres', $academie$Le **compte-titres** est le compte sur lequel sont inscrites vos actions et obligations. Il est associé à un **compte espèces** qui reçoit vos versements, le produit de vos ventes et vos dividendes.

## Les documents habituellement demandés

- Une **pièce d'identité** en cours de validité.
- Un **justificatif de domicile** récent.
- Des informations sur votre **situation professionnelle et financière** et sur l'origine des fonds : c'est une obligation de lutte contre le blanchiment, pas une curiosité.
- Parfois une photo d'identité et un relevé d'identité bancaire.

Chaque SGI peut avoir sa propre liste : renseignez-vous avant votre visite ou votre démarche en ligne.

## Le questionnaire de connaissance client

La SGI vous interroge sur votre expérience, vos objectifs et votre tolérance au risque. Répondez honnêtement : ces réponses servent à vous proposer des services adaptés et à vous protéger.

## La convention de compte

Vous signez une convention qui précise les droits et obligations de chacun, les tarifs, les modes de transmission des ordres et les modalités de clôture. **Lisez-la** et gardez-en une copie.

## Alimenter le compte

Une fois le compte ouvert, vous y versez de l'argent par virement, dépôt ou tout autre moyen accepté par la SGI. Utilisez toujours les **coordonnées officielles** de la SGI, jamais un compte au nom d'une personne.

> **Attention**
> Une SGI agréée ne vous demandera jamais de verser de l'argent sur un compte mobile ou bancaire personnel d'un employé. En cas de doute, appelez le standard officiel de la SGI.

## Les types de comptes

- **Compte individuel** : à votre seul nom.
- **Compte joint** : partagé entre deux personnes, chacune pouvant agir seule selon la convention.
- **Compte de mineur** : ouvert au nom d'un enfant et géré par son représentant légal, utile pour préparer son avenir.
- **Compte de personne morale** : pour une entreprise, une association ou un club d'investissement.

> **À retenir**
> Ouvrir un compte-titres est une démarche simple mais sérieuse. Gardez une copie de tous les documents signés et notez le nom de votre interlocuteur.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'debuter-en-bourse'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Passer son premier ordre', 'passer-son-premier-ordre', $academie$Le grand jour est arrivé. Un ordre de bourse bien rédigé contient toujours les mêmes éléments.

## Les mentions d'un ordre

1. **Le sens** : achat ou vente.
2. **Le titre** : nom de la société et code (par exemple le symbole affiché sur la cote).
3. **La quantité** : nombre de titres.
4. **Le type de prix** : au marché ou à cours limité.
5. **La durée de validité** : pour la journée, jusqu'à une date, ou jusqu'à annulation selon les possibilités offertes par votre SGI.

## Ordre au marché ou à cours limité ?

| Type d'ordre | Fonctionnement | Avantage | Risque |
|---|---|---|---|
| **Au marché** | Exécuté au prix disponible | Priorité d'exécution | Prix final inconnu à l'avance |
| **À cours limité** | Prix maximum à l'achat, minimum à la vente | Vous maîtrisez le prix | Peut ne pas être exécuté |

Pour un débutant, et surtout sur un titre peu échangé, **l'ordre à cours limité** est presque toujours préférable.

> **Exemple fictif**
> Le dernier cours d'Alpha est 5 000 FCFA. Vous passez un ordre d'achat de 20 titres limité à 5 050 FCFA, valable jusqu'à la fin du mois. Si des vendeurs acceptent 5 050 FCFA ou moins, vous êtes servi ; sinon l'ordre reste en attente. Vous ne paierez jamais plus de 5 050 FCFA par titre.

## L'exécution partielle

Si vous demandez 100 titres et que seuls 40 sont disponibles à votre prix, vous pouvez être servi en plusieurs fois. Chaque exécution peut entraîner des frais : renseignez-vous sur la façon dont votre SGI les calcule.

## Après l'ordre

- Vérifiez l'**avis d'opéré** : prix, quantité, frais.
- Notez l'opération dans votre **journal** (date, prix de revient, raison de l'achat).
- Ajoutez la valeur à votre portefeuille dans BRVM PILOT pour suivre son évolution et ses dividendes.

> **À retenir**
> Un ordre bien formulé = sens + titre + quantité + prix limite + validité. Commencez par de petits montants pour vous familiariser avec le processus.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'debuter-en-bourse'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Suivre son investissement sans s''épuiser', 'suivre-son-investissement', $academie$Regarder les cours toutes les heures n'améliore pas les résultats ; cela augmente surtout le stress et la tentation de faire des erreurs. Un bon suivi est **régulier, calme et utile**.

## Un rythme raisonnable

| Fréquence | Ce qu'il faut regarder |
|---|---|
| Chaque semaine (facultatif) | Les actualités officielles de vos sociétés |
| Chaque mois | La valeur du portefeuille et les versements prévus |
| Chaque trimestre ou semestre | Les résultats publiés par vos sociétés |
| Chaque année | La répartition globale, les dividendes perçus, la performance totale |

## Ce qui compte vraiment

- **Les résultats et la santé financière** de vos sociétés, pas les variations d'une séance.
- **Les dividendes** annoncés, détachés et payés.
- **La répartition** de votre portefeuille : une ligne a-t-elle pris trop de poids ?
- **Votre propre situation** : vos objectifs ou votre horizon ont-ils changé ?

## Les alertes utiles

Plutôt que de surveiller en permanence, laissez l'information venir à vous. Dans BRVM PILOT, activez les notifications d'actualités pour les sociétés que vous détenez ou suivez : vous serez prévenu lorsqu'un communiqué officiel est publié.

## Calculer sa vraie performance

Votre performance n'est pas seulement la variation du cours. Elle se calcule ainsi : (valeur actuelle + dividendes perçus − montant investi) ÷ montant investi.

> **Exemple fictif**
> Vous avez investi 500 000 FCFA. Le portefeuille vaut aujourd'hui 520 000 FCFA et vous avez perçu 35 000 FCFA de dividendes nets. Performance : (520 000 + 35 000 − 500 000) ÷ 500 000 = **11 %**, alors que la seule hausse des cours n'est que de 4 %.

> **À retenir**
> Suivre ne veut pas dire agir. La plupart du temps, la meilleure décision après une revue de portefeuille est… de ne rien changer.$academie$, 3, 7, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'debuter-en-bourse'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les dix erreurs du débutant', 'les-erreurs-du-debutant', $academie$Les erreurs coûtent cher en bourse, mais elles sont souvent les mêmes. Les connaître, c'est déjà les éviter.

1. **Investir l'argent dont on a besoin à court terme.** Une baisse obligerait à vendre à perte.
2. **Tout miser sur une seule société.** Une mauvaise nouvelle et c'est tout le capital qui souffre.
3. **Acheter sur une rumeur.** Les « tuyaux » des groupes de discussion sont rarement fiables.
4. **Acheter uniquement parce que le cours a beaucoup monté.** Ce qui a monté peut redescendre ; le prix payé compte.
5. **Vendre dans la panique.** Une baisse de marché est souvent temporaire ; une vente à perte, elle, est définitive.
6. **Ignorer les frais.** Des allers-retours fréquents peuvent manger une grande partie du rendement.
7. **Choisir une action uniquement pour son dividende élevé.** Un rendement trop élevé peut annoncer une baisse future du dividende.
8. **Ne pas lire les publications officielles.** Résultats, communiqués, convocations d'assemblée : tout est publié.
9. **Confier son argent à un intermédiaire non agréé.** C'est la porte ouverte aux arnaques.
10. **Abandonner trop tôt.** La bourse récompense la patience et la régularité, rarement l'impatience.

> **Exercice**
> Relisez cette liste et cochez les erreurs que vous avez déjà commises ou failli commettre. Écrivez à côté une règle personnelle pour l'éviter, par exemple : « Je ne mets jamais plus de 15 % de mon portefeuille sur une seule société. »

## Les bons réflexes

- Investir régulièrement un montant fixe.
- Diversifier entre plusieurs sociétés et secteurs.
- Lire avant d'acheter et noter pourquoi on achète.
- Revoir son portefeuille à date fixe, pas sous le coup de l'émotion.

> **À retenir**
> Le succès en bourse tient moins à l'intelligence qu'au **comportement** : patience, discipline et méfiance envers les promesses trop belles.$academie$, 3, 8, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'debuter-en-bourse'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Débuter en Bourse', 'Huit questions pour vérifier que vous êtes prêt à investir.', 70 from public.courses c
where c.slug = 'debuter-en-bourse' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Débuter en Bourse');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'debuter-en-bourse' and z.title = 'Évaluation finale — Débuter en Bourse' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'debuter-en-bourse' and z.title = 'Évaluation finale — Débuter en Bourse' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Quelle est la première chose à constituer avant d''investir en actions ?', array['Un portefeuille de dix sociétés', 'Une épargne de précaution de quelques mois de dépenses', 'Un crédit pour investir davantage', 'Un compte dans plusieurs SGI']::text[], 1, 'L''épargne de précaution évite de devoir vendre ses actions au mauvais moment.'),
  (2, 'Quel horizon minimal est généralement conseillé pour investir en actions ?', array['Trois mois', 'Un an', 'Au moins cinq ans', 'Il n''y a aucun horizon à respecter']::text[], 2, 'Les actions peuvent baisser longtemps ; un horizon long permet de traverser ces périodes.'),
  (3, 'Que signifie « se payer en premier » ?', array['Acheter des actions de sa propre entreprise', 'Mettre de côté un montant fixe dès la réception du revenu', 'Se verser un dividende', 'Payer ses dettes en dernier']::text[], 1, 'On épargne d''abord, puis on vit avec le reste.'),
  (4, 'Comment vérifier qu''une SGI est autorisée ?', array['Elle a une belle page sur les réseaux sociaux', 'Un ami l''a recommandée', 'Elle figure sur la liste officielle des acteurs agréés de l''AMF-UMOA', 'Elle promet un rendement garanti']::text[], 2, 'Seule la liste officielle de l''AMF-UMOA fait foi.'),
  (5, 'Quel type d''ordre permet de maîtriser le prix payé ?', array['L''ordre au marché', 'L''ordre à cours limité', 'L''ordre sans validité', 'Aucun ordre ne le permet']::text[], 1, 'Avec un cours limité, vous fixez le prix maximum (achat) ou minimum (vente).'),
  (6, 'Vous avez investi 500 000 FCFA, le portefeuille vaut 520 000 FCFA et vous avez perçu 35 000 FCFA de dividendes. Quelle est la performance ?', array['4 %', '7 %', '11 %', '15 %']::text[], 2, '(520 000 + 35 000 − 500 000) ÷ 500 000 = 11 %.'),
  (7, 'Un employé vous demande de verser l''argent sur son compte mobile personnel pour « aller plus vite ». Que faites-vous ?', array['Vous acceptez, c''est plus pratique', 'Vous refusez et contactez le standard officiel de la SGI', 'Vous versez la moitié', 'Vous attendez qu''il relance']::text[], 1, 'Une SGI agréée n''utilise jamais le compte personnel d''un employé.'),
  (8, 'Laquelle de ces attitudes est un bon réflexe ?', array['Vendre dès que le cours baisse de 5 %', 'Acheter tout ce dont on parle sur les réseaux sociaux', 'Revoir son portefeuille à date fixe et noter pourquoi on achète', 'Changer de société chaque semaine']::text[], 2, 'La discipline et la régularité protègent contre les décisions émotionnelles.')
) as v(position, question, options, correct, explanation);

-- Comprendre les actions
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('comprendre_actions', 'Comprendre les actions', 'comprendre-les-actions', 'Ce que représente une action, les droits de l''actionnaire, les causes des variations de cours, capitalisation et flottant, prix et valeur, opérations sur titres et introductions en bourse.', 'debutant', 3, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-les-actions'), 1, 'L''essentiel');
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-les-actions'), 2, 'Le cours et la valeur');
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-les-actions'), 3, 'La vie d''une action');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Ce que représente une action', 'ce-que-represente-une-action', $academie$Une **action** est une part du capital d'une société anonyme. Acheter une action, c'est devenir **copropriétaire** de l'entreprise, à hauteur du nombre d'actions détenues.

## Le capital divisé en parts

Lorsqu'une société est créée, ses fondateurs apportent de l'argent : c'est le **capital social**. Ce capital est divisé en actions. Si une société a un capital représenté par 10 000 000 d'actions et que vous en détenez 1 000, vous possédez 0,01 % de l'entreprise.

> **Exemple fictif**
> La société Beta Distribution compte 5 000 000 d'actions. Vous en achetez 2 500. Votre part du capital : 2 500 ÷ 5 000 000 = 0,05 %. Si Beta réalise un bénéfice de 4 milliards de FCFA, la part de ce bénéfice qui vous « revient » en théorie est de 2 000 000 FCFA, mais seule la partie distribuée en dividende arrivera sur votre compte.

## Valeur nominale et cours

- La **valeur nominale** est la valeur d'origine d'une action, inscrite dans les statuts. Elle n'a presque plus d'utilité pour l'investisseur.
- Le **cours** est le prix auquel l'action s'échange en bourse aujourd'hui. Il dépend de ce que les investisseurs sont prêts à payer.

## Ce que l'actionnaire espère

1. **Des dividendes** : une part des bénéfices distribuée chaque année si l'assemblée générale le décide.
2. **Une plus-value** : la hausse du cours si l'entreprise se développe et que le marché le reconnaît.

## Ce que l'actionnaire risque

- Une **baisse du cours**, temporaire ou durable.
- Une **baisse ou une suppression du dividende** si les résultats se dégradent.
- En cas de faillite, l'actionnaire est payé **en dernier**, après les salariés, l'État, les banques et les obligataires. Il peut perdre tout son investissement, mais jamais plus que ce qu'il a investi.

> **À retenir**
> Une action n'est pas un billet de loterie : c'est un morceau d'entreprise. Sa valeur à long terme dépend des bénéfices que l'entreprise saura produire.$academie$, 3, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-actions'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les droits de l''actionnaire', 'droits-de-lactionnaire', $academie$Être actionnaire donne des **droits**, protégés par la loi et les statuts de la société. Les connaître permet de les exercer.

## Le droit à l'information

La société doit mettre à votre disposition ses comptes annuels, le rapport de gestion, le rapport des commissaires aux comptes et les projets de résolution avant l'assemblée générale. Pour une société cotée, ces documents sont publiés et accessibles au public.

## Le droit de vote

Chaque action donne en principe une voix à l'**assemblée générale**. L'assemblée générale ordinaire, réunie au moins une fois par an, approuve les comptes, décide de l'affectation du résultat (dont le dividende) et nomme les administrateurs. L'assemblée générale extraordinaire décide des modifications des statuts, par exemple une augmentation de capital.

## Le droit aux dividendes

Lorsque l'assemblée générale décide de distribuer un dividende, chaque action y donne droit de manière égale. Le dividende n'est **pas un droit automatique** : il dépend du bénéfice et de la décision de l'assemblée.

## Le droit préférentiel de souscription

Lors d'une augmentation de capital en numéraire, les actionnaires existants peuvent en principe souscrire en priorité aux nouvelles actions, proportionnellement à ce qu'ils détiennent. Ce droit protège contre la **dilution** de leur part. Il peut parfois être négocié en bourse pendant la durée de l'opération.

## Le droit de participer au boni de liquidation

Si la société est dissoute et qu'il reste de l'argent après le paiement de toutes les dettes, ce reliquat est partagé entre les actionnaires.

> **Exemple d'usage**
> Quand une société cotée publie la convocation de son assemblée générale, la rubrique Actualités de BRVM PILOT la classe dans « Convocation d'AG ». Lisez les projets de résolution : vous y trouverez le dividende proposé, les nominations et les éventuelles opérations sur le capital.

> **À retenir**
> Information, vote, dividende, souscription prioritaire : un actionnaire, même petit, est un propriétaire avec des droits. Exercez-les.$academie$, 3, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-actions'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Pourquoi le cours varie', 'pourquoi-le-cours-varie', $academie$Le cours d'une action change parce que l'équilibre entre acheteurs et vendeurs change. Mais qu'est-ce qui pousse les investisseurs à acheter ou à vendre ?

## Les facteurs propres à l'entreprise

- **Les résultats** : une hausse ou une baisse des bénéfices, surtout si elle est inattendue.
- **Le dividende** : une augmentation ou une réduction annoncée.
- **Les événements** : grand contrat, acquisition, litige, changement de dirigeant, nouvelle réglementation sur son activité.
- **Les perspectives** : ce que l'entreprise annonce pour l'avenir.

## Les facteurs de marché et d'économie

- **Les taux d'intérêt** : quand les placements sans risque rapportent davantage, les actions deviennent relativement moins attractives.
- **La conjoncture** : croissance économique, inflation, prix des matières premières qui comptent pour la région (cacao, coton, pétrole, or…).
- **Le contexte politique et sécuritaire** dans les pays où l'entreprise est active.
- **L'humeur générale** des investisseurs : optimisme ou peur.

## Les facteurs techniques

- **Le détachement du dividende** : le jour où le dividende est détaché, le cours baisse mécaniquement d'un montant proche du dividende.
- **La liquidité** : sur un titre peu échangé, un seul gros ordre peut faire varier fortement le cours.
- **Les opérations sur titres** : un fractionnement modifie le cours sans changer la valeur de votre investissement.

> **Exemple fictif**
> La société Gamma annonce un bénéfice en hausse de 30 % alors que le marché attendait une hausse de 40 %. Le cours peut **baisser** malgré la hausse des bénéfices : ce qui compte pour le marché, c'est l'écart entre la réalité et ce qui était **attendu**.

## Court terme et long terme

À court terme, le cours peut s'éloigner beaucoup de la valeur réelle de l'entreprise, sous l'effet des émotions ou d'un manque d'échanges. À long terme, il tend à suivre l'évolution des bénéfices et des dividendes. C'est pourquoi l'investisseur de long terme s'intéresse d'abord à la **qualité de l'entreprise**.

> **À retenir**
> À court terme, le marché vote ; à long terme, il pèse. Ce sont les bénéfices durables qui font la valeur d'une action.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-actions'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Capitalisation boursière, flottant et liquidité', 'capitalisation-et-flottant', $academie$Trois notions permettent de mesurer la « taille » d'une société en bourse et la facilité à en acheter ou vendre les actions.

## La capitalisation boursière

La **capitalisation** est la valeur totale que le marché attribue à la société : **nombre d'actions × cours**.

> **Exemple fictif**
> Delta Énergie compte 20 000 000 d'actions cotées à 3 500 FCFA. Capitalisation : 20 000 000 × 3 500 = **70 milliards de FCFA**. Si le cours passe à 4 000 FCFA, la capitalisation devient 80 milliards.

La capitalisation permet de comparer les sociétés entre elles et explique le poids de chacune dans les indices.

## Le flottant

Le **flottant** est la part du capital réellement disponible à l'échange, c'est-à-dire qui n'est pas détenue durablement par des actionnaires stables (maison mère, État, fondateurs, partenaires stratégiques).

| Société fictive | Capital détenu par l'actionnaire principal | Flottant |
|---|---|---|
| Alpha | 80 % | 20 % |
| Beta | 51 % | 49 % |

Plus le flottant est faible, moins il y a de titres en circulation et plus les échanges peuvent être rares.

## La liquidité

La **liquidité** désigne la facilité avec laquelle on peut acheter ou vendre un titre sans faire bouger fortement son prix. On l'observe à travers :

- le **volume** moyen échangé chaque jour ;
- le **nombre de séances** où le titre a été échangé ;
- la **fourchette** entre meilleure offre et meilleure demande.

## Pourquoi c'est important pour vous

Sur un titre peu liquide, vous risquez de ne pas pouvoir vendre rapidement au prix souhaité, ou de devoir accepter un prix plus bas. Avant d'acheter, regardez le volume habituel et comparez-le à la quantité que vous voulez acheter. Si votre ordre représente plusieurs jours d'échanges, il faudra de la patience et des ordres à cours limité.

> **À retenir**
> - Capitalisation = nombre d'actions × cours.
> - Flottant = part du capital qui circule réellement.
> - Liquidité = facilité à échanger sans faire bouger le prix. Sur un petit marché, c'est un critère de choix à part entière.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-les-actions'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Le prix n''est pas la valeur', 'cours-et-valeur', $academie$Une action « à 1 000 FCFA » n'est pas forcément moins chère qu'une action « à 50 000 FCFA ». Le prix unitaire seul ne dit rien : ce qui compte, c'est ce que l'on obtient pour ce prix.

## Le piège du prix unitaire

> **Exemple fictif**
> - Société A : cours 1 000 FCFA, bénéfice par action 50 FCFA.
> - Société B : cours 50 000 FCFA, bénéfice par action 5 000 FCFA.
> Pour 1 FCFA de bénéfice, on paie 20 FCFA chez A (1 000 ÷ 50) et seulement 10 FCFA chez B (50 000 ÷ 5 000). Malgré son prix unitaire élevé, B est, sur ce critère, **deux fois moins chère** que A.

Ce rapport entre le cours et le bénéfice par action s'appelle le **PER** (Price Earning Ratio). Vous l'étudierez en détail dans le cours « Analyser une entreprise ».

## Prix, valeur et marge de sécurité

- Le **prix** est ce que vous payez aujourd'hui.
- La **valeur** est ce que vaut réellement l'entreprise, compte tenu de ses bénéfices futurs. Elle n'est jamais connue avec certitude ; on l'estime.
- La **marge de sécurité** est l'écart entre la valeur estimée et le prix payé. Acheter avec une marge de sécurité protège contre ses propres erreurs d'estimation.

## Une bonne entreprise n'est pas toujours un bon investissement

Une excellente entreprise achetée beaucoup trop cher peut donner un mauvais résultat pendant des années. À l'inverse, une entreprise moyenne achetée à un prix très bas peut donner un bon résultat. L'investisseur réfléchit toujours aux deux questions : **l'entreprise est-elle de qualité ?** et **le prix est-il raisonnable ?**

> **Attention**
> Un cours qui a beaucoup baissé n'est pas automatiquement « une affaire ». Il faut comprendre **pourquoi** il a baissé : la baisse peut refléter une vraie dégradation de l'entreprise.

> **À retenir**
> Le prix unitaire d'une action ne dit pas si elle est chère. Comparez toujours le prix à ce que l'entreprise produit : bénéfices, dividendes, fonds propres.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-les-actions'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les opérations sur titres', 'operations-sur-titres', $academie$Au cours de sa vie, une société cotée réalise des **opérations sur titres** (OST) qui modifient le nombre ou les caractéristiques de ses actions. Elles sont annoncées par des avis et communiqués officiels.

## Le fractionnement (split)

La société divise chaque action en plusieurs actions nouvelles. Le cours est divisé dans la même proportion.

> **Exemple fictif**
> Vous détenez 10 actions Alpha à 60 000 FCFA (valeur 600 000 FCFA). Alpha fractionne ses actions par 5. Vous détenez désormais 50 actions à 12 000 FCFA : la valeur reste **600 000 FCFA**. Le fractionnement ne crée pas de richesse, mais rend l'action plus accessible aux petits épargnants et peut améliorer sa liquidité.

## Le regroupement

C'est l'inverse : plusieurs actions anciennes sont échangées contre une nouvelle. Le cours est multiplié d'autant.

## L'attribution d'actions gratuites

La société incorpore une partie de ses réserves au capital et distribue des actions nouvelles aux actionnaires, sans contrepartie. Le cours s'ajuste en baisse : là encore, la valeur totale ne change pas au moment de l'opération.

## L'augmentation de capital en numéraire

La société émet de nouvelles actions contre de l'argent frais, pour financer un projet ou renforcer ses fonds propres. Les actionnaires existants disposent généralement d'un **droit préférentiel de souscription**. S'ils ne souscrivent pas, leur part du capital diminue : c'est la **dilution**.

> **Exemple fictif : la dilution**
> Vous détenez 1 % d'une société de 1 000 000 d'actions, soit 10 000 actions. La société émet 250 000 actions nouvelles. Si vous ne souscrivez pas, votre part tombe à 10 000 ÷ 1 250 000 = **0,8 %**.

## Les offres publiques

Un actionnaire peut proposer d'acheter les actions des autres à un prix déterminé (offre publique d'achat) ou de vendre une partie des siennes au public (offre publique de vente). Ces opérations sont encadrées par la réglementation et font l'objet d'une note d'information.

> **À retenir**
> Fractionnement, regroupement et actions gratuites ne changent pas la valeur de votre investissement le jour de l'opération. Une augmentation de capital peut diluer votre part si vous ne souscrivez pas. Lisez toujours l'avis officiel.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'comprendre-les-actions'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'L''introduction en bourse', 'introduction-en-bourse', $academie$L'**introduction en bourse** (IPO, pour Initial Public Offering) est le moment où une société met ses actions à la disposition du public pour la première fois. Pour l'épargnant, c'est une occasion d'entrer au capital dès le départ, mais aussi une opération qui demande de la lecture.

## Pourquoi une société s'introduit-elle en bourse ?

- **Lever des capitaux** pour financer sa croissance (augmentation de capital).
- Permettre à des actionnaires existants (fondateurs, État, investisseurs) de **céder une partie** de leurs titres (offre de cession).
- Gagner en **visibilité** et en crédibilité auprès des clients, partenaires et banques.

## Les étapes

1. La société prépare ses comptes et se fait accompagner par une SGI chef de file.
2. Un **document d'information** (note d'information) est soumis au visa de l'AMF-UMOA.
3. La BRVM examine la demande d'admission à la cote.
4. La **période de souscription** est ouverte au public pendant quelques semaines, à un prix annoncé.
5. En cas de forte demande, les souscriptions peuvent être **réduites** selon des règles annoncées à l'avance.
6. La **première cotation** a lieu à la BRVM.

## Comment lire la note d'information

- **Pourquoi** la société lève-t-elle de l'argent ? Pour investir, rembourser des dettes ou permettre à d'anciens actionnaires de sortir ?
- **Quels résultats** a-t-elle réalisés ces dernières années ? Sont-ils réguliers ?
- **Quelle politique de dividende** est annoncée ?
- **Quels risques** sont décrits ? Cette section est obligatoire : lisez-la entièrement.
- **Quel prix** est proposé et à quel multiple des bénéfices correspond-il ?

> **Attention**
> Une introduction en bourse très médiatisée n'est pas forcément une bonne affaire. L'enthousiasme du moment ne remplace pas la lecture du document d'information. Ne souscrivez jamais à crédit en espérant revendre vite.

> **À retenir**
> Une introduction en bourse se juge comme tout investissement : qualité de l'entreprise, raisons de l'opération, prix proposé. La note d'information visée par l'AMF-UMOA est le document de référence.$academie$, 3, 7, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'comprendre-les-actions'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Comprendre les actions', 'Huit questions sur les actions et leur vie en bourse.', 70 from public.courses c
where c.slug = 'comprendre-les-actions' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Comprendre les actions');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-les-actions' and z.title = 'Évaluation finale — Comprendre les actions' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-les-actions' and z.title = 'Évaluation finale — Comprendre les actions' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Détenir une action, c''est…', array['Prêter de l''argent à une entreprise', 'Détenir une part du capital d''une société', 'Avoir un compte épargne', 'Avoir un emploi dans l''entreprise']::text[], 1, 'L''actionnaire est copropriétaire de la société.'),
  (2, 'En cas de faillite, l''actionnaire…', array['Est remboursé en premier', 'Est remboursé par la BRVM', 'Est payé en dernier et peut perdre tout son investissement', 'Doit rembourser les dettes de la société']::text[], 2, 'L''actionnaire passe après tous les créanciers, mais ne perd jamais plus que sa mise.'),
  (3, 'Une société compte 20 000 000 d''actions cotées à 3 500 FCFA. Quelle est sa capitalisation ?', array['7 milliards de FCFA', '70 milliards de FCFA', '700 milliards de FCFA', '3,5 milliards de FCFA']::text[], 1, '20 000 000 × 3 500 = 70 000 000 000 FCFA.'),
  (4, 'Le flottant désigne…', array['Le bénéfice non distribué', 'La part du capital réellement disponible à l''échange', 'La variation maximale d''une séance', 'Le capital détenu par l''État']::text[], 1, 'Le flottant correspond aux titres qui circulent réellement sur le marché.'),
  (5, 'Société A : cours 1 000 FCFA, bénéfice par action 50 FCFA. Société B : cours 50 000 FCFA, bénéfice par action 5 000 FCFA. Laquelle est la moins chère au regard de ses bénéfices ?', array['A, car son cours est plus bas', 'B, car on paie 10 FCFA par FCFA de bénéfice contre 20 pour A', 'Elles sont équivalentes', 'On ne peut pas comparer']::text[], 1, 'Le PER de A est 20, celui de B est 10.'),
  (6, 'Après un fractionnement par 5, vos 10 actions à 60 000 FCFA deviennent…', array['10 actions à 12 000 FCFA', '50 actions à 12 000 FCFA', '50 actions à 60 000 FCFA', '2 actions à 300 000 FCFA']::text[], 1, 'Le nombre d''actions est multiplié par 5 et le cours divisé par 5 ; la valeur reste 600 000 FCFA.'),
  (7, 'À quoi sert le droit préférentiel de souscription ?', array['À recevoir un dividende plus élevé', 'À souscrire en priorité aux actions nouvelles pour éviter la dilution', 'À vendre avant les autres', 'À voter deux fois']::text[], 1, 'Il protège la part des actionnaires existants lors d''une augmentation de capital.'),
  (8, 'Quel document doit être lu avant de souscrire à une introduction en bourse ?', array['Un message sur les réseaux sociaux', 'La note d''information visée par l''AMF-UMOA', 'Le Bulletin Officiel de la Cote de la veille', 'Aucun document n''est nécessaire']::text[], 1, 'La note d''information décrit l''opération, l''entreprise et ses risques.')
) as v(position, question, options, correct, explanation);

-- Comprendre les dividendes
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('comprendre_dividendes', 'Comprendre les dividendes', 'comprendre-les-dividendes', 'D''où vient le dividende, les dates clés, rendement, taux de distribution, effet du détachement sur le cours, montant brut et net, réinvestissement et pièges du rendement élevé.', 'debutant', 4, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-les-dividendes'), 1, 'L''essentiel');
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-les-dividendes'), 2, 'Aller plus loin');
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-les-dividendes'), 3, 'Stratégie de revenu');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'D''où vient le dividende ?', 'dou-vient-le-dividende', $academie$Le **dividende** est la part du bénéfice qu'une société décide de distribuer à ses actionnaires. À la BRVM, de nombreuses sociétés versent un dividende chaque année, ce qui en fait une composante importante de la performance des investisseurs.

## Du bénéfice au dividende

1. **L'exercice se termine** (souvent le 31 décembre) : la société arrête ses comptes et calcule son **résultat net**.
2. **Le conseil d'administration propose** une affectation du résultat : une partie en dividende, une partie en réserves (pour financer l'avenir), éventuellement une partie pour reporter des pertes passées.
3. **L'assemblée générale ordinaire vote** cette proposition. Tant qu'elle n'a pas voté, le dividende n'est qu'une proposition.
4. **La société annonce** le montant par action et les dates de détachement et de paiement.
5. **Le dividende est payé** par l'intermédiaire du DC/BR et des SGI, qui créditent le compte des actionnaires.

## Pourquoi toutes les sociétés ne versent-elles pas de dividende ?

- Elles ont subi des **pertes** ou un bénéfice insuffisant.
- Elles préfèrent **réinvestir** tout leur bénéfice pour croître.
- Elles doivent **renforcer leurs fonds propres** (c'est fréquent pour les banques soumises à des exigences réglementaires).
- Elles ont des **dettes** à rembourser en priorité.

Une société qui ne distribue pas n'est pas forcément une mauvaise société, et une société qui distribue beaucoup n'est pas forcément une bonne société.

## Le vocabulaire

| Terme | Signification |
|---|---|
| **DPA** | Dividende par action |
| **BPA** | Bénéfice par action |
| **Dividende brut** | Montant voté, avant retenue fiscale |
| **Dividende net** | Montant reçu après retenue à la source |
| **Taux de distribution** | Part du bénéfice distribuée |
| **Rendement** | Dividende rapporté au cours |

> **À retenir**
> Le dividende n'est jamais garanti : il dépend du bénéfice de l'exercice et de la décision de l'assemblée générale. Les dividendes passés ne garantissent pas les dividendes futurs.$academie$, 3, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-dividendes'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les dates clés d''un dividende', 'les-dates-cles-dun-dividende', $academie$Pour percevoir un dividende, il ne suffit pas d'avoir des actions « au moment du paiement ». Ce qui compte, c'est de les détenir **avant la date de détachement**.

## Les quatre dates à connaître

1. **La date de l'assemblée générale** : le dividende est voté.
2. **La date de détachement (ex-dividende)** : à partir de cette date, l'action se négocie **sans** le droit au dividende. Celui qui achète ce jour-là ou après ne touchera pas ce dividende.
3. **La date d'enregistrement** : la date à laquelle on arrête la liste des actionnaires qui recevront le dividende. Elle tient compte du délai de règlement-livraison.
4. **La date de paiement** : le dividende est versé aux intermédiaires, puis crédité sur les comptes.

## La règle pratique

- Pour recevoir le dividende, vos actions doivent avoir été **achetées avant la date de détachement** (l'ordre doit être exécuté au plus tard la dernière séance précédant le détachement).
- Si vous **vendez avant** la date de détachement, vous ne recevez pas le dividende.
- Si vous **vendez le jour du détachement ou après**, vous recevez quand même le dividende.

> **Exemple fictif**
> La société Alpha annonce un dividende de 600 FCFA par action, avec un détachement le 15 juin et un paiement le 30 juin.
> - Aïcha achète 100 actions le 12 juin : elle recevra le dividende.
> - Moussa achète 100 actions le 16 juin : il ne le recevra pas.
> - Fatou vend ses actions le 15 juin : elle le recevra quand même.

## Où trouver ces dates ?

Les dates sont publiées par la société (communiqué, procès-verbal ou avis de paiement) et par la BRVM dans ses avis. Dans BRVM PILOT, la page **Dividendes** rassemble les dividendes annoncés pour les sociétés suivies. En cas de doute, confirmez auprès de votre SGI, qui connaît les règles exactes de l'opération.

> **Attention**
> Ne confondez pas date de détachement et date de paiement. Acheter juste avant le paiement, mais après le détachement, ne donne pas droit au dividende.

> **À retenir**
> Le dividende appartient à celui qui détient l'action **la veille du détachement**.$academie$, 3, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-dividendes'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Calculer un rendement', 'calculer-un-rendement', $academie$Le **rendement du dividende** permet de comparer ce qu'une action rapporte chaque année par rapport à son prix.

## La formule

Rendement = dividende par action ÷ cours de l'action × 100.

> **Exemple fictif**
> Une action cotée 10 000 FCFA verse un dividende brut de 500 FCFA. Rendement brut : 500 ÷ 10 000 × 100 = **5 %**.

## Rendement au cours actuel et rendement sur prix de revient

Deux calculs sont utiles et ne disent pas la même chose :

- **Le rendement au cours actuel** : il permet de comparer des actions entre elles aujourd'hui, pour un nouvel achat.
- **Le rendement sur votre prix de revient** : il mesure ce que votre investissement initial vous rapporte.

> **Exemple fictif**
> Vous avez acheté une action à 8 000 FCFA il y a quelques années. Elle cote aujourd'hui 12 000 FCFA et verse 720 FCFA.
> - Rendement au cours actuel : 720 ÷ 12 000 = **6 %**.
> - Rendement sur votre prix de revient : 720 ÷ 8 000 = **9 %**.
> Si le dividende a augmenté au fil des années, le rendement sur prix de revient augmente aussi : c'est la récompense de la patience.

## Brut ou net ?

Comparez toujours des chiffres comparables : rendement brut avec rendement brut, ou rendement net avec rendement net. Le rendement net tient compte de la retenue fiscale, qui peut varier selon le pays de la société.

## La performance totale

Le rendement du dividende n'est qu'une partie de la performance. La performance totale sur une année se calcule ainsi : (cours de fin − cours de début + dividendes reçus) ÷ cours de début.

> **Exemple fictif**
> Début d'année : 10 000 FCFA. Fin d'année : 10 400 FCFA. Dividende net reçu : 450 FCFA. Performance totale : (10 400 − 10 000 + 450) ÷ 10 000 = **8,5 %**.

> **À retenir**
> Rendement = dividende ÷ cours. Comparez à cours actuel pour choisir, et suivez votre rendement sur prix de revient pour mesurer l'effet du temps.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-dividendes'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Taux de distribution et durabilité du dividende', 'taux-de-distribution', $academie$Un dividende élevé aujourd'hui ne vaut que s'il peut être **maintenu demain**. Le taux de distribution est l'outil le plus simple pour en juger.

## La formule

Taux de distribution = dividende par action ÷ bénéfice par action × 100.

> **Exemple fictif**
> La société Beta réalise un bénéfice de 1 000 FCFA par action et verse 600 FCFA. Taux de distribution : 600 ÷ 1 000 = **60 %**. Elle conserve 40 % de son bénéfice pour investir et renforcer ses fonds propres.

## Comment l'interpréter

| Taux de distribution | Lecture possible |
|---|---|
| Moins de 40 % | La société garde beaucoup pour se développer ; marge pour augmenter le dividende |
| 40 % à 75 % | Équilibre fréquent chez les sociétés matures |
| 75 % à 100 % | Peu de marge : une baisse des bénéfices peut entraîner une baisse du dividende |
| Plus de 100 % | La société distribue plus qu'elle ne gagne : situation qui ne peut pas durer |

Ces repères sont indicatifs : un taux élevé peut être normal pour une société mature qui a peu besoin d'investir, et anormal pour une société en forte croissance.

## Les signes d'un dividende durable

- Des **bénéfices réguliers** sur plusieurs années.
- Une **trésorerie** suffisante : le dividende se paie en argent, pas en bénéfice comptable.
- Un **endettement maîtrisé**.
- Un **historique** de dividendes stables ou en progression, même pendant les années difficiles.

## Les signes d'alerte

- Bénéfice en baisse plusieurs années de suite, mais dividende maintenu.
- Taux de distribution supérieur à 100 %.
- Dette qui augmente pour financer le dividende.
- Communication floue sur la politique de distribution.

> **À retenir**
> Avant de vous réjouir d'un dividende élevé, vérifiez **combien il représente du bénéfice** et si l'entreprise génère assez de trésorerie pour le payer durablement.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-les-dividendes'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Pourquoi le cours baisse le jour du détachement', 'dividende-et-cours', $academie$Beaucoup de débutants sont surpris : le jour où le dividende est détaché, le cours de l'action baisse. Ce n'est ni une anomalie ni une perte.

## La logique

Juste avant le détachement, l'action contient « à l'intérieur » le droit au dividende. Le jour du détachement, ce droit en est retiré : l'action vaut donc logiquement moins, d'un montant proche du dividende. La valeur ne disparaît pas : elle passe de l'action à votre compte espèces.

> **Exemple fictif**
> La veille du détachement, l'action Alpha cote 10 000 FCFA. Le dividende brut est de 600 FCFA. Le jour du détachement, le cours de référence est ajusté autour de 9 400 FCFA. L'actionnaire détient une action à environ 9 400 FCFA **et** un dividende de 600 FCFA à recevoir : la richesse totale est inchangée, avant fiscalité.

## Acheter juste avant le détachement ?

Certains pensent qu'il suffit d'acheter la veille du détachement et de revendre le lendemain pour « gagner » le dividende. En réalité :

- le cours baisse d'environ le montant du dividende ;
- vous payez des frais à l'achat et à la vente ;
- le dividende reçu est diminué de la retenue fiscale.

Résultat : l'opération est en général **perdante**. Le dividende récompense la détention dans la durée, pas un passage éclair.

## Le rattrapage du cours

Après le détachement, le cours peut retrouver son niveau précédent en quelques jours, en quelques mois… ou pas du tout. Cela dépend des perspectives de la société, pas du dividende passé.

> **À retenir**
> Le jour du détachement, la valeur passe de l'action vers votre compte espèces. Ne jugez pas une baisse de cours ce jour-là comme une mauvaise nouvelle.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-les-dividendes'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Montant brut, montant net : la retenue à la source', 'fiscalite-du-dividende', $academie$Le dividende voté par l'assemblée générale est un montant **brut**. Le montant que vous recevez est **net**, après une **retenue à la source** prélevée pour l'impôt.

## Comment ça fonctionne

Dans les pays de l'UEMOA, les revenus des valeurs mobilières (dividendes, intérêts) sont soumis à un impôt, souvent appelé **IRVM** (Impôt sur le Revenu des Valeurs Mobilières). Il est prélevé directement à la source : vous n'avez en général rien à faire, vous recevez le montant net.

Le **taux dépend du pays de la société qui verse le dividende** et de la législation en vigueur, qui peut évoluer. Certains titres ou certaines situations peuvent bénéficier de régimes particuliers.

> **Exemple fictif**
> Dividende brut : 600 FCFA par action. Taux de retenue supposé pour l'exercice : 10 %. Dividende net : 600 − 60 = **540 FCFA** par action. Pour 200 actions, vous recevez 108 000 FCFA. Le taux de 10 % est une hypothèse de calcul : vérifiez le taux réellement appliqué dans l'avis de paiement.

## Les frais éventuels

Votre SGI peut prélever des frais lors de l'encaissement des dividendes. Ils figurent dans sa grille tarifaire. Le montant final crédité est donc : dividende brut − retenue fiscale − frais éventuels.

## Où trouver l'information fiable ?

- L'**avis de paiement** du dividende publié par la société ou par la BRVM indique souvent les montants brut et net.
- Votre **relevé de compte** détaille les montants reçus.
- Pour votre situation personnelle (résidence fiscale hors de l'UEMOA, déclarations), consultez un professionnel de la fiscalité.

> **Attention**
> Comparez toujours des rendements calculés de la même manière. Une société au rendement brut de 7 % soumise à une retenue plus forte peut rapporter moins, en net, qu'une société au rendement brut de 6,5 %.

> **À retenir**
> Brut − retenue à la source − frais = ce qui arrive sur votre compte. Faites vos calculs de rendement sur le **net** pour mesurer ce que vous gagnez vraiment.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-les-dividendes'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Réinvestir ses dividendes : l''effet boule de neige', 'reinvestir-les-dividendes', $academie$Que faire des dividendes reçus ? Les dépenser est un choix légitime, surtout si vous investissez pour obtenir un revenu. Mais si votre objectif est de constituer un capital, **les réinvestir** est l'un des leviers les plus puissants.

## Le mécanisme

Les dividendes réinvestis achètent de nouvelles actions, qui versent à leur tour des dividendes l'année suivante, qui achètent de nouvelles actions… C'est l'effet des **intérêts composés** appliqué aux dividendes.

> **Exemple fictif : 1 000 000 FCFA sur 15 ans**
> Hypothèses de calcul, volontairement simples : rendement net du dividende de 6 % par an, cours stable, aucun frais. Ce n'est **pas une prévision**.

| Année | Sans réinvestissement (capital + dividendes cumulés) | Avec réinvestissement |
|---|---|---|
| 5 | 1 300 000 FCFA | environ 1 338 000 FCFA |
| 10 | 1 600 000 FCFA | environ 1 791 000 FCFA |
| 15 | 1 900 000 FCFA | environ 2 397 000 FCFA |

Sans réinvestissement, le capital produit 60 000 FCFA par an, toujours. Avec réinvestissement, le revenu annuel au bout de 15 ans atteint environ 136 000 FCFA dans cette hypothèse : il a plus que doublé, sans aucun versement supplémentaire.

## En pratique

- Les dividendes arrivent sur votre **compte espèces** chez la SGI.
- Il n'y a généralement pas de réinvestissement automatique : c'est à vous de passer un ordre.
- Regroupez les dividendes de plusieurs sociétés pour faire un achat d'un montant suffisant et limiter l'effet des frais minimums.
- Vous n'êtes pas obligé de réinvestir dans la même société : c'est l'occasion de **rééquilibrer** votre portefeuille vers une ligne sous-représentée.

> **À retenir**
> Réinvestir ses dividendes transforme un revenu fixe en revenu croissant. Le temps est l'ingrédient principal : plus on commence tôt, plus l'effet est fort.$academie$, 3, 7, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'comprendre-les-dividendes'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les pièges du rendement élevé', 'pieges-du-rendement', $academie$Un rendement très élevé attire l'œil. Mais en bourse, ce qui paraît trop beau mérite toujours une vérification.

## Piège n° 1 : le rendement calculé sur un dividende exceptionnel

Une société peut verser une année un dividende exceptionnel, par exemple après la vente d'une filiale ou d'un immeuble. Le rendement calculé sur ce montant sera spectaculaire, mais il ne se répétera pas. Vérifiez si le dividende est **ordinaire** ou **exceptionnel** dans le communiqué ou les résolutions.

## Piège n° 2 : le cours qui s'effondre

Le rendement = dividende ÷ cours. Si le cours chute parce que la société va mal, le rendement calculé sur le dernier dividende devient mécaniquement très élevé… juste avant que le dividende soit réduit.

> **Exemple fictif**
> L'action Omega cotait 10 000 FCFA et versait 500 FCFA (5 %). Après de mauvais résultats, le cours tombe à 5 000 FCFA. Le « rendement » affiché sur le dernier dividende passe à 10 %. Mais l'année suivante, Omega ne verse que 150 FCFA : le rendement réel tombe à 3 %, et le cours a perdu la moitié de sa valeur.

## Piège n° 3 : le dividende financé par la dette

Une société peut s'endetter pour maintenir un dividende que ses bénéfices ne couvrent plus. Comparez dividendes, bénéfices et trésorerie sur plusieurs années.

## Piège n° 4 : oublier la croissance

Une société au rendement modeste mais dont le dividende augmente régulièrement peut, sur dix ans, rapporter davantage qu'une société au rendement élevé mais stagnant.

## La grille de vérification

1. Le dividende est-il **ordinaire** ou exceptionnel ?
2. Le **taux de distribution** est-il raisonnable ?
3. Les **bénéfices** sont-ils stables ou en hausse sur plusieurs années ?
4. La **trésorerie** couvre-t-elle le dividende ?
5. Pourquoi le **cours** a-t-il évolué récemment ?

> **À retenir**
> Le meilleur dividende n'est pas le plus élevé : c'est celui qui est **durable** et, si possible, **croissant**.$academie$, 3, 8, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'comprendre-les-dividendes'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Comprendre les dividendes', 'Dix questions sur les dividendes, du vote au réinvestissement.', 70 from public.courses c
where c.slug = 'comprendre-les-dividendes' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Comprendre les dividendes');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-les-dividendes' and z.title = 'Évaluation finale — Comprendre les dividendes' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-les-dividendes' and z.title = 'Évaluation finale — Comprendre les dividendes' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Qui décide de distribuer un dividende ?', array['La BRVM', 'La SGI', 'L''assemblée générale des actionnaires, sur proposition du conseil', 'L''AMF-UMOA']::text[], 2, 'Le conseil propose, l''assemblée générale vote.'),
  (2, 'Pour percevoir un dividende, il faut détenir l''action…', array['Le jour du paiement', 'Avant la date de détachement', 'Le jour de l''assemblée générale uniquement', 'Pendant au moins un an']::text[], 1, 'Celui qui achète le jour du détachement ou après ne reçoit pas ce dividende.'),
  (3, 'Fatou vend ses actions le jour du détachement. Reçoit-elle le dividende ?', array['Oui', 'Non', 'Seulement la moitié', 'Seulement si elle rachète ensuite']::text[], 0, 'Elle détenait les actions la veille du détachement : le dividende lui revient.'),
  (4, 'Une action cotée 10 000 FCFA verse 500 FCFA. Quel est le rendement ?', array['0,5 %', '5 %', '50 %', '20 %']::text[], 1, '500 ÷ 10 000 × 100 = 5 %.'),
  (5, 'Bénéfice par action 1 000 FCFA, dividende 600 FCFA. Quel est le taux de distribution ?', array['40 %', '60 %', '160 %', '6 %']::text[], 1, '600 ÷ 1 000 = 60 %.'),
  (6, 'Un taux de distribution supérieur à 100 % signifie que…', array['La société est très rentable', 'La société distribue plus qu''elle ne gagne, ce qui ne peut pas durer', 'Le dividende est garanti', 'La société n''a pas de dette']::text[], 1, 'Distribuer plus que son bénéfice puise dans les réserves ou la dette.'),
  (7, 'Le jour du détachement, le cours baisse d''environ le montant du dividende. Pourquoi ?', array['Parce que les investisseurs paniquent', 'Parce que la valeur du dividende sort de l''action pour aller vers le compte de l''actionnaire', 'Parce que la BRVM prélève une taxe', 'Ce n''est jamais le cas']::text[], 1, 'La richesse totale est inchangée : elle change simplement de forme.'),
  (8, 'Dividende brut 600 FCFA, retenue à la source de 10 %. Quel est le dividende net ?', array['600 FCFA', '540 FCFA', '660 FCFA', '60 FCFA']::text[], 1, '600 − 10 % × 600 = 540 FCFA.'),
  (9, 'Pourquoi un rendement très élevé peut-il être un signal d''alerte ?', array['Il est toujours garanti', 'Il peut résulter d''une chute du cours annonçant une baisse du dividende', 'Il signifie que la société est en forte croissance', 'Il n''est jamais un signal d''alerte']::text[], 1, 'Un cours qui s''effondre gonfle mécaniquement le rendement affiché.'),
  (10, 'Réinvestir ses dividendes permet surtout…', array['D''éviter l''impôt', 'De profiter de l''effet boule de neige des intérêts composés', 'De garantir le capital', 'D''obtenir un dividende plus élevé de la société']::text[], 1, 'Les dividendes réinvestis produisent à leur tour des dividendes.')
) as v(position, question, options, correct, explanation);

-- Lire les états financiers
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('lire_etats_financiers', 'Lire les états financiers', 'lire-les-etats-financiers', 'Le SYSCOHADA, le compte de résultat, le bilan, le tableau des flux de trésorerie, les annexes et l''audit, comptes sociaux et consolidés, les comptes d''une banque, et un exercice complet de lecture.', 'intermediaire', 5, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'lire-les-etats-financiers'), 1, 'Les bases');
select pg_temp.academie_module((select id from public.courses where slug = 'lire-les-etats-financiers'), 2, 'Approfondir');
select pg_temp.academie_module((select id from public.courses where slug = 'lire-les-etats-financiers'), 3, 'Cas pratiques');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les états financiers et le SYSCOHADA', 'les-etats-financiers-syscohada', $academie$Les **états financiers** sont la photographie chiffrée d'une entreprise. Pour une société cotée, ils sont publiés, audités et accessibles à tous. Savoir les lire est le meilleur moyen de ne pas dépendre de l'avis des autres.

## Le cadre : le SYSCOHADA

Dans l'espace OHADA, dont font partie les pays de l'UEMOA, les entreprises tiennent leur comptabilité selon le **SYSCOHADA** (Système Comptable OHADA), dans sa version révisée entrée en vigueur à partir de 2018. Les banques suivent un plan comptable propre au secteur bancaire de l'UMOA, et les compagnies d'assurance celui de leur secteur. Les grands groupes peuvent aussi publier des comptes selon les normes internationales IFRS.

Avantage pour l'investisseur : les sociétés d'un même secteur présentent leurs comptes selon une **structure commune**, ce qui facilite les comparaisons.

## Les documents à connaître

| Document | La question à laquelle il répond |
|---|---|
| **Compte de résultat** | L'entreprise a-t-elle gagné de l'argent sur l'année ? |
| **Bilan** | Que possède-t-elle et que doit-elle à une date donnée ? |
| **Tableau des flux de trésorerie** | D'où vient et où va l'argent réellement encaissé et décaissé ? |
| **Notes annexes** | Quels détails et quelles méthodes se cachent derrière les chiffres ? |
| **Rapport de gestion** | Comment la direction explique-t-elle l'année et voit-elle l'avenir ? |
| **Rapport des commissaires aux comptes** | Les comptes donnent-ils une image fidèle ? |

## L'exercice et les comparaisons

Les comptes portent sur un **exercice**, en général du 1er janvier au 31 décembre. Ils présentent toujours les chiffres de l'exercice précédent à côté : c'est la première comparaison à faire. Idéalement, observez **trois à cinq exercices** pour dégager des tendances.

## Les unités

Les montants sont souvent exprimés en **millions de FCFA** ou en milliers. Vérifiez l'unité en haut du tableau avant tout calcul : une erreur d'unité fausse toutes les conclusions.

> **Méthode de lecture en 15 minutes**
> 1. Chiffre d'affaires et résultat net : progression ou recul ?
> 2. Capitaux propres et dettes financières : la structure est-elle solide ?
> 3. Flux de trésorerie opérationnels : l'activité génère-t-elle de l'argent ?
> 4. Rapport des commissaires aux comptes : y a-t-il des réserves ?
> 5. Rapport de gestion : quelles explications et quelles perspectives ?

> **À retenir**
> Trois documents principaux (résultat, bilan, flux de trésorerie), toujours lus sur plusieurs années et toujours accompagnés du rapport des commissaires aux comptes.$academie$, 4, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'lire-les-etats-financiers'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Le compte de résultat', 'le-compte-de-resultat', $academie$Le **compte de résultat** retrace l'activité de l'entreprise sur l'exercice : ce qu'elle a vendu (produits) et ce que cela lui a coûté (charges). La différence est le **résultat**.

## La cascade des soldes

Le SYSCOHADA présente le compte de résultat sous forme de **soldes intermédiaires** successifs. Chacun raconte une partie de l'histoire :

1. **Chiffre d'affaires** : le total des ventes de biens et services.
2. **Marge commerciale** (pour les activités de négoce) : ventes de marchandises − achats de marchandises consommés.
3. **Valeur ajoutée** : la richesse créée par l'entreprise après déduction des consommations venant de l'extérieur.
4. **Excédent brut d'exploitation (EBE)** : valeur ajoutée − charges de personnel − impôts et taxes. C'est la rentabilité de l'activité avant amortissements et financement.
5. **Résultat d'exploitation** : EBE − dotations aux amortissements et provisions + reprises. Il mesure la performance du métier.
6. **Résultat financier** : produits financiers − charges financières (intérêts des dettes notamment).
7. **Résultat des activités ordinaires** : résultat d'exploitation + résultat financier.
8. **Résultat hors activités ordinaires (HAO)** : éléments exceptionnels, comme la vente d'un immeuble.
9. **Résultat net** : après impôt sur le résultat.

> **Exemple fictif : Beta Distribution (en millions de FCFA)**

| Poste | Année N−1 | Année N |
|---|---|---|
| Chiffre d'affaires | 40 000 | 44 000 |
| Excédent brut d'exploitation | 5 200 | 5 500 |
| Résultat d'exploitation | 3 600 | 3 800 |
| Résultat financier | −400 | −500 |
| Résultat HAO | 0 | 900 |
| Impôt sur le résultat | −900 | −1 050 |
| Résultat net | 2 300 | 3 150 |

## Lire entre les lignes

Le résultat net de Beta progresse de 37 %. Mais une partie vient d'un **élément hors activités ordinaires** de 900 millions (non récurrent). Sans lui, le résultat aurait progressé beaucoup plus modestement. Le chiffre d'affaires, lui, progresse de 10 % et l'EBE de 5,8 % : les marges se tassent légèrement.

## Les marges à calculer

- **Marge d'EBE** = EBE ÷ chiffre d'affaires (ici 5 500 ÷ 44 000 = 12,5 %).
- **Marge d'exploitation** = résultat d'exploitation ÷ chiffre d'affaires (8,6 %).
- **Marge nette** = résultat net ÷ chiffre d'affaires (7,2 %, gonflée par l'élément exceptionnel).

> **À retenir**
> Ne vous arrêtez jamais au résultat net. Remontez la cascade : d'où vient la progression ? Du métier ou d'un élément exceptionnel ?$academie$, 4, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'lire-les-etats-financiers'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Le bilan', 'le-bilan', $academie$Le **bilan** est une photographie, à la date de clôture, de ce que l'entreprise **possède** (l'actif) et de la façon dont c'est **financé** (le passif). Par construction, l'actif est toujours égal au passif.

## L'actif : ce que l'entreprise possède ou contrôle

- **Actif immobilisé** : terrains, bâtiments, machines, logiciels, participations dans d'autres sociétés. Il sert l'activité sur plusieurs années.
- **Actif circulant** : stocks, créances sur les clients, autres créances. Il tourne avec l'activité.
- **Trésorerie-actif** : l'argent disponible en banque et en caisse.

## Le passif : comment c'est financé

- **Capitaux propres** : l'argent apporté par les actionnaires (capital) et les bénéfices conservés (réserves, report à nouveau, résultat de l'exercice). C'est ce qui appartient aux actionnaires.
- **Dettes financières** : emprunts bancaires, emprunts obligataires, à plus d'un an pour l'essentiel.
- **Passif circulant** : dettes envers les fournisseurs, l'État, le personnel.
- **Trésorerie-passif** : découverts et crédits de trésorerie à court terme.

> **Exemple fictif : bilan simplifié de Beta Distribution (en millions de FCFA)**

| Actif | Montant | Passif | Montant |
|---|---|---|---|
| Actif immobilisé | 18 000 | Capitaux propres | 16 000 |
| Stocks | 6 000 | Dettes financières | 8 000 |
| Créances clients | 5 000 | Fournisseurs et autres dettes | 7 500 |
| Trésorerie-actif | 3 500 | Trésorerie-passif | 1 000 |
| **Total** | **32 500** | **Total** | **32 500** |

## Les trois questions à poser

1. **L'entreprise est-elle trop endettée ?** Comparez les dettes financières aux capitaux propres. Ici, 8 000 ÷ 16 000 = 0,5 : la dette représente la moitié des fonds propres, ce qui est raisonnable pour une société commerciale.
2. **Peut-elle payer ses dettes à court terme ?** Comparez l'actif circulant et la trésorerie aux dettes à court terme. Ici, (6 000 + 5 000 + 3 500) ÷ (7 500 + 1 000) = 1,7 : l'actif à court terme couvre largement les dettes à court terme.
3. **Les capitaux propres progressent-ils ?** S'ils augmentent d'année en année, l'entreprise s'enrichit et conserve une partie de ses bénéfices.

## Valeur comptable par action

Capitaux propres ÷ nombre d'actions = **valeur comptable par action** (ou actif net par action). Comparée au cours, elle donne une première idée du prix payé par rapport au patrimoine comptable.

> **À retenir**
> Le bilan répond à la question de la **solidité**. Une entreprise rentable mais trop endettée ou à court de trésorerie peut connaître de graves difficultés.$academie$, 4, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'lire-les-etats-financiers'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Le tableau des flux de trésorerie', 'le-tableau-des-flux-de-tresorerie', $academie$Un bénéfice n'est pas de l'argent en banque. Une entreprise peut afficher un bénéfice et manquer de trésorerie, par exemple si ses clients paient très tard. Le **tableau des flux de trésorerie** montre l'argent **réellement encaissé et décaissé**.

## Les familles de flux

1. **Flux des activités opérationnelles** : l'argent généré par le métier (encaissements des clients moins paiements des fournisseurs, salaires, impôts). C'est le cœur de la santé financière.
2. **Flux des activités d'investissement** : achats d'équipements, de bâtiments, de participations (sorties) et ventes d'actifs (entrées).
3. **Flux de financement** : apports des actionnaires et dividendes versés, nouveaux emprunts et remboursements. Le SYSCOHADA distingue le financement par les capitaux propres et le financement par les capitaux étrangers.

La somme de ces flux donne la **variation de la trésorerie** sur l'exercice.

## La capacité d'autofinancement

La **capacité d'autofinancement globale (CAFG)** mesure les ressources que l'entreprise dégage par elle-même : en simplifiant, résultat net + dotations aux amortissements et provisions (charges qui ne se décaissent pas) − reprises. Les flux opérationnels s'obtiennent ensuite en tenant compte de la variation du besoin en fonds de roulement.

## Le besoin en fonds de roulement (BFR)

Quand une entreprise grandit, ses stocks et ses créances clients augmentent : cela « immobilise » de l'argent. C'est le **BFR**. Une hausse rapide du BFR peut absorber toute la trésorerie, même avec un bon bénéfice.

> **Exemple fictif (en millions de FCFA)**

| Flux | Montant |
|---|---|
| Capacité d'autofinancement | 4 200 |
| Variation du BFR | −1 500 |
| Flux opérationnels | 2 700 |
| Investissements | −2 000 |
| **Flux disponible (opérationnels − investissements)** | **700** |
| Dividendes versés | −1 200 |
| Nouvel emprunt net | 600 |
| Variation de trésorerie | 100 |

Dans cet exemple, l'entreprise a versé 1 200 millions de dividendes alors que son flux disponible n'était que de 700 millions : elle a complété avec de la dette. Si cela se répète chaque année, la politique de dividende n'est pas soutenable.

> **À retenir**
> Le **flux disponible** (flux opérationnels − investissements) est ce qui reste pour rembourser les dettes et payer les dividendes. Un dividende durable doit être couvert par ce flux, pas par de nouvelles dettes.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'lire-les-etats-financiers'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Annexes, rapport de gestion et commissaires aux comptes', 'annexes-rapport-et-audit', $academie$Les tableaux chiffrés ne disent pas tout. Trois documents complémentaires permettent de comprendre ce qu'il y a derrière.

## Les notes annexes

Elles détaillent les méthodes comptables et les postes importants :

- la composition des **dettes** (montants, taux, échéances) ;
- les **engagements hors bilan** (garanties données, cautions) ;
- les **provisions** pour litiges ou risques ;
- les opérations avec les **parties liées** (maison mère, filiales, dirigeants) ;
- les **événements postérieurs** à la clôture.

Une provision importante ou un engagement hors bilan peuvent révéler un risque invisible dans le bilan.

## Le rapport de gestion

Rédigé par la direction et le conseil d'administration, il commente l'activité, les investissements, les perspectives et la proposition de dividende. Lisez-le avec un esprit critique : c'est la présentation que l'entreprise fait d'elle-même. Comparez ce qui était annoncé l'année précédente avec ce qui a été réalisé.

## Le rapport des commissaires aux comptes

Les commissaires aux comptes sont des professionnels indépendants qui **certifient** les comptes. Leur opinion peut être :

| Opinion | Signification |
|---|---|
| **Certification sans réserve** | Les comptes donnent une image fidèle. |
| **Certification avec réserve(s)** | Les comptes sont fidèles, sauf sur un ou plusieurs points précisés. |
| **Refus de certifier** | Désaccord important ou impossibilité de vérifier. |
| **Impossibilité de certifier** | Les auditeurs n'ont pas pu réunir assez d'éléments. |

Un paragraphe d'**observation** attire l'attention sur un point important sans remettre en cause la certification.

> **Attention**
> Une réserve ou un refus de certifier est un signal d'alerte majeur. Lisez précisément sur quoi porte la réserve et si elle se répète d'une année à l'autre.

> **À retenir**
> Les annexes révèlent les risques cachés, le rapport de gestion donne la version de la direction, et le rapport des commissaires aux comptes dit si l'on peut faire confiance aux chiffres.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'lire-les-etats-financiers'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Comptes sociaux et comptes consolidés', 'comptes-sociaux-et-consolides', $academie$De nombreuses sociétés cotées à la BRVM appartiennent à des groupes ou possèdent elles-mêmes des filiales. Il faut alors savoir **quels comptes** on lit.

## Les comptes sociaux (individuels)

Ils concernent la **société seule**, en tant qu'entité juridique. Les filiales y apparaissent sous forme de participations (à l'actif) et de dividendes reçus (dans les produits financiers). C'est sur la base des comptes sociaux que l'on calcule le bénéfice distribuable.

## Les comptes consolidés

Ils présentent le **groupe** comme une seule entreprise : la société mère et ses filiales sont additionnées, après élimination des opérations internes. Ils donnent une vision plus complète de l'activité économique réelle.

## La part du groupe et les intérêts minoritaires

Si la société mère détient 70 % d'une filiale, les comptes consolidés intègrent 100 % de l'activité de la filiale, mais une partie du résultat appartient aux autres actionnaires de cette filiale : ce sont les **intérêts minoritaires** (ou participations ne donnant pas le contrôle).

> **Exemple fictif**
> Le groupe Kappa affiche un résultat net consolidé de 10 milliards de FCFA, dont 2 milliards revenant aux minoritaires de ses filiales. Le **résultat net part du groupe** est de 8 milliards : c'est ce chiffre qui revient aux actionnaires de Kappa et qui sert à calculer le bénéfice par action consolidé.

## Lequel utiliser ?

- Pour comprendre l'**activité** et la **rentabilité** d'un groupe : les comptes consolidés, résultat **part du groupe**.
- Pour comprendre la **capacité à verser un dividende** de la société mère : les comptes sociaux.
- Pour **comparer** des sociétés : utilisez le même type de comptes pour toutes.

> **À retenir**
> Vérifiez toujours en haut du document s'il s'agit de comptes sociaux ou consolidés, et utilisez le résultat **part du groupe** pour les calculs par action.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'lire-les-etats-financiers'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Lire les comptes d''une banque', 'lire-les-comptes-dune-banque', $academie$Les banques occupent une place importante à la BRVM. Leurs comptes ne se lisent pas comme ceux d'une entreprise industrielle ou commerciale : leur « chiffre d'affaires » et leur « matière première », c'est l'argent.

## Le produit net bancaire (PNB)

Le **PNB** est l'équivalent du chiffre d'affaires d'une banque. Il comprend :

- la **marge d'intérêts** : intérêts reçus sur les crédits et placements − intérêts payés sur les dépôts et emprunts ;
- les **commissions** : frais de tenue de compte, transferts, opérations de change, services aux entreprises.

## Du PNB au résultat net

1. **PNB**
2. − **Frais généraux** et amortissements = **résultat brut d'exploitation**
3. − **Coût du risque** (pertes et provisions sur les crédits douteux) = **résultat d'exploitation**
4. ± éléments exceptionnels − impôt = **résultat net**

## Les indicateurs clés

| Indicateur | Calcul | Ce qu'il mesure |
|---|---|---|
| **Coefficient d'exploitation** | Frais généraux ÷ PNB | L'efficacité : plus il est bas, mieux c'est |
| **Coût du risque rapporté aux crédits** | Coût du risque ÷ encours de crédits | La qualité des prêts accordés |
| **Rentabilité des fonds propres (ROE)** | Résultat net ÷ capitaux propres | Ce que la banque rapporte à ses actionnaires |
| **Taux de créances en souffrance** | Créances douteuses ÷ total des crédits | Le risque du portefeuille de crédits |

> **Exemple fictif (en milliards de FCFA)**
> Banque Sigma : PNB 60, frais généraux 33, coût du risque 9, impôt 4. Résultat brut d'exploitation : 60 − 33 = 27. Résultat d'exploitation : 27 − 9 = 18. Résultat net : 18 − 4 = 14. Coefficient d'exploitation : 33 ÷ 60 = 55 %.

## Les fonds propres réglementaires

Les banques doivent respecter des **exigences de fonds propres** fixées par les autorités bancaires de l'UMOA. Une banque proche du minimum peut être contrainte de limiter ses dividendes ou d'augmenter son capital. Le rapport annuel indique en général le niveau de ses ratios de solvabilité.

> **À retenir**
> Pour une banque, regardez le PNB, le coefficient d'exploitation, le coût du risque et le ROE, sur plusieurs années. Une forte hausse du coût du risque est souvent le premier signe de difficultés.$academie$, 3, 7, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'lire-les-etats-financiers'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Exercice : lire les comptes d''une société fictive', 'exercice-pratique-lecture', $academie$Mettons tout en pratique. Voici les comptes simplifiés de **Zeta Agro**, une société **entièrement fictive** de transformation agricole. Lisez-les, puis répondez aux questions avant de lire la correction.

## Les données (en millions de FCFA)

| Poste | Année N−2 | Année N−1 | Année N |
|---|---|---|---|
| Chiffre d'affaires | 30 000 | 33 000 | 36 300 |
| Excédent brut d'exploitation | 4 500 | 4 620 | 4 360 |
| Résultat net | 2 100 | 2 150 | 1 800 |
| Capitaux propres | 15 000 | 16 000 | 16 600 |
| Dettes financières | 6 000 | 7 500 | 11 000 |
| Flux opérationnels | 3 800 | 3 100 | 2 200 |
| Investissements | −2 500 | −3 000 | −4 800 |
| Dividendes versés | −1 100 | −1 150 | −1 200 |

## Les questions

1. Comment évoluent le chiffre d'affaires et la marge d'EBE ?
2. Comment évolue l'endettement ?
3. Le dividende de l'année N est-il couvert par le flux disponible ?
4. Quelles questions poseriez-vous à la direction ?

## La correction

**1. Croissance sans rentabilité.** Le chiffre d'affaires progresse de 10 % par an. Mais la marge d'EBE recule : 15 % (4 500 ÷ 30 000), puis 14 % (4 620 ÷ 33 000), puis 12 % (4 360 ÷ 36 300). L'entreprise vend plus mais gagne moins sur chaque vente : hausse des coûts, pression sur les prix ?

**2. Endettement en forte hausse.** Dettes ÷ capitaux propres : 0,40, puis 0,47, puis **0,66**. La dette a presque doublé en deux ans.

**3. Dividende non couvert.** Flux disponible de l'année N : 2 200 − 4 800 = **−2 600**. L'entreprise a dépensé plus qu'elle n'a encaissé avant même de payer le dividende de 1 200. Le dividende a donc été financé par la dette.

**4. Questions à poser.** Quels investissements ont été réalisés et quand rapporteront-ils ? Pourquoi les marges baissent-elles ? Quelle est la politique de dividende si la trésorerie reste négative ? Quel niveau d'endettement la direction juge-t-elle acceptable ?

> **Conclusion de l'exercice**
> Le chiffre d'affaires en hausse et le dividende stable donnent une impression rassurante. La lecture complète révèle une rentabilité qui s'érode, une dette qui gonfle et un dividende financé à crédit. C'est exactement ce que la lecture des états financiers permet de détecter, avant que le marché ne le sanctionne.

> **À retenir**
> Lisez toujours **plusieurs années**, calculez **deux ou trois ratios**, et confrontez **résultat** et **trésorerie**. C'est ainsi qu'on repère les forces et les faiblesses d'une entreprise.$academie$, 4, 8, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'lire-les-etats-financiers'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Lire les états financiers', 'Dix questions pour valider votre lecture des comptes.', 70 from public.courses c
where c.slug = 'lire-les-etats-financiers' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Lire les états financiers');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'lire-les-etats-financiers' and z.title = 'Évaluation finale — Lire les états financiers' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'lire-les-etats-financiers' and z.title = 'Évaluation finale — Lire les états financiers' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Quel référentiel comptable suivent la plupart des entreprises de l''espace OHADA ?', array['Les normes américaines', 'Le SYSCOHADA', 'Le plan comptable bancaire uniquement', 'Aucun référentiel commun']::text[], 1, 'Le SYSCOHADA révisé s''applique aux entreprises de l''espace OHADA (hors régimes sectoriels comme les banques).'),
  (2, 'Quel document répond à la question « l''entreprise a-t-elle gagné de l''argent sur l''année ? »', array['Le bilan', 'Le compte de résultat', 'Le rapport des commissaires aux comptes', 'La note d''information']::text[], 1, 'Le compte de résultat retrace produits et charges de l''exercice.'),
  (3, 'L''excédent brut d''exploitation mesure…', array['Le bénéfice après impôt', 'La rentabilité de l''activité avant amortissements et financement', 'La trésorerie disponible', 'Le chiffre d''affaires export']::text[], 1, 'L''EBE = valeur ajoutée − charges de personnel − impôts et taxes.'),
  (4, 'Le résultat net progresse fortement grâce à la vente d''un immeuble. Comment l''interpréter ?', array['Le métier de l''entreprise s''améliore fortement', 'La hausse est en partie non récurrente et ne se répétera pas forcément', 'Le dividende doublera chaque année', 'Cela n''a aucune importance']::text[], 1, 'Un résultat hors activités ordinaires n''est pas représentatif de la rentabilité courante.'),
  (5, 'Dettes financières 8 000, capitaux propres 16 000. Quel est le ratio d''endettement ?', array['2', '0,5', '0,2', '8']::text[], 1, '8 000 ÷ 16 000 = 0,5.'),
  (6, 'Le flux disponible se calcule comme…', array['Résultat net + dividendes', 'Flux opérationnels − investissements', 'Chiffre d''affaires − impôts', 'Capitaux propres − dettes']::text[], 1, 'C''est ce qui reste pour rembourser la dette et payer les dividendes.'),
  (7, 'Un rapport des commissaires aux comptes « avec réserve » signifie…', array['Que l''entreprise a constitué des réserves', 'Que les comptes sont fidèles sauf sur un ou plusieurs points précisés', 'Que le dividende est garanti', 'Que les comptes n''ont pas été audités']::text[], 1, 'Une réserve signale un désaccord ou une limitation sur des points précis.'),
  (8, 'Pour calculer le bénéfice par action d''un groupe, on utilise…', array['Le résultat des minoritaires', 'Le résultat net part du groupe', 'Le chiffre d''affaires consolidé', 'Le résultat social de la plus petite filiale']::text[], 1, 'Le résultat part du groupe revient aux actionnaires de la société mère.'),
  (9, 'Pour une banque, le coefficient d''exploitation se calcule comme…', array['Résultat net ÷ capitaux propres', 'Frais généraux ÷ produit net bancaire', 'Crédits ÷ dépôts', 'Coût du risque ÷ résultat net']::text[], 1, 'Plus il est bas, plus la banque est efficace.'),
  (10, 'Dans l''exercice Zeta Agro, pourquoi le dividende de l''année N est-il préoccupant ?', array['Parce qu''il a baissé', 'Parce que le flux disponible était négatif et le dividende a été financé par la dette', 'Parce que le chiffre d''affaires a baissé', 'Il n''est pas préoccupant']::text[], 1, 'Flux disponible : 2 200 − 4 800 = −2 600 avant dividende.')
) as v(position, question, options, correct, explanation);

-- Analyser une entreprise
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('analyser_entreprise', 'Analyser une entreprise', 'analyser-une-entreprise', 'Une méthode complète pour étudier une société cotée : modèle économique, avantage concurrentiel, gouvernance, ratios de rentabilité et de solidité, PER et multiples, valorisation par les dividendes et fiche d''analyse.', 'intermediaire', 6, true, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'analyser-une-entreprise'), 1, 'Comprendre l''activité');
select pg_temp.academie_module((select id from public.courses where slug = 'analyser-une-entreprise'), 2, 'Les chiffres');
select pg_temp.academie_module((select id from public.courses where slug = 'analyser-une-entreprise'), 3, 'La valorisation');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Comprendre le modèle économique', 'comprendre-le-modele-economique', $academie$Avant de regarder un seul chiffre, posez-vous une question simple : **comment cette entreprise gagne-t-elle de l'argent ?** Si vous ne pouvez pas l'expliquer en deux phrases à un ami, vous ne la connaissez pas encore assez pour y investir.

## Les cinq questions du modèle économique

1. **Que vend-elle ?** Produits, services, abonnements, crédits, contrats publics…
2. **À qui ?** Particuliers, entreprises, États ; dans quels pays ?
3. **Comment est-elle payée ?** Au comptant, à crédit, par abonnement, par commission ?
4. **Quels sont ses principaux coûts ?** Matières premières, personnel, énergie, réseau, intérêts ?
5. **De quoi a-t-elle besoin pour grandir ?** D'investissements lourds (usines, réseaux) ou de peu de capital ?

## Quelques grands modèles présents sur le marché régional

| Type d'activité | Comment elle gagne de l'argent | Points d'attention |
|---|---|---|
| Banque | Marge d'intérêts et commissions | Qualité des crédits, fonds propres |
| Télécommunications | Abonnements, données, services financiers mobiles | Investissements réseau, régulation, concurrence |
| Distribution | Marge sur les produits revendus | Volumes, coûts, gestion des stocks |
| Agro-industrie | Transformation et vente de produits agricoles | Prix des matières premières, climat, cours mondiaux |
| Énergie et services publics | Vente d'électricité, d'eau, de carburant | Tarifs réglementés, investissements |
| Industrie | Fabrication et vente de biens | Coûts de production, concurrence importée |

## Les sources d'information

- Le **rapport annuel** et le **rapport de gestion**.
- Les **communiqués** de la société, notamment sur ses résultats et ses projets.
- La **note d'information** si la société a fait une opération récente auprès du public.
- Les informations sur son secteur (régulateurs, statistiques nationales, BCEAO).

> **Exercice**
> Choisissez une société cotée et écrivez, sans regarder vos notes : ce qu'elle vend, à qui, ses trois principaux coûts et ce qui pourrait faire baisser ses bénéfices. Puis vérifiez dans son rapport annuel.

> **À retenir**
> Un investisseur achète une activité, pas un symbole sur un écran. Comprendre le modèle économique, c'est savoir **ce qui fait monter ou baisser les bénéfices**.$academie$, 3, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'L''avantage concurrentiel', 'avantage-concurrentiel', $academie$Une entreprise très rentable attire des concurrents. Ce qui lui permet de rester rentable durablement, c'est un **avantage concurrentiel** difficile à copier. On parle parfois de « douves » protégeant un château.

## Les principales sources d'avantage

- **La taille et les coûts** : produire ou distribuer en grande quantité permet des coûts unitaires plus bas que les petits concurrents.
- **Le réseau** : un service devient plus utile quand il a plus d'utilisateurs (réseau de télécommunications, réseau d'agences, plateforme de paiement).
- **La marque et la confiance** : des clients prêts à payer un peu plus pour une marque connue.
- **Les autorisations et licences** : certaines activités nécessitent des licences limitées ou des concessions.
- **Le coût du changement** : un client qui hésite à changer de fournisseur parce que c'est compliqué ou coûteux.
- **L'implantation** : des actifs bien placés (terrains, entrepôts, infrastructures) difficiles à reproduire.

## Comment le reconnaître dans les chiffres ?

Un avantage concurrentiel réel se voit généralement dans :

- des **marges stables ou en hausse** sur plusieurs années, même quand la conjoncture est difficile ;
- une **rentabilité des capitaux propres élevée et régulière** ;
- une **part de marché** qui se maintient ou progresse.

## Les menaces à surveiller

- L'arrivée d'un **nouveau concurrent** puissant ou d'une nouvelle technologie.
- Un **changement de réglementation** (tarifs, taxes, ouverture à la concurrence).
- La **dépendance** à un seul client, un seul fournisseur ou une seule licence.

> **Exemple fictif**
> Deux sociétés de distribution, Alpha et Beta, ont la même marge en année 1. Pendant une année difficile, la marge d'Alpha passe de 8 % à 7,5 %, celle de Beta de 8 % à 3 %. Alpha dispose probablement d'un avantage (meilleurs achats, clientèle fidèle) que Beta n'a pas.

> **À retenir**
> La question n'est pas seulement « l'entreprise est-elle rentable ? » mais « **restera-t-elle rentable**, et pourquoi les concurrents ne pourront-ils pas lui prendre ses bénéfices ? ».$academie$, 3, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Dirigeants, actionnaires et gouvernance', 'qualite-du-management', $academie$Une bonne activité peut être mal gérée. Les investisseurs expérimentés accordent beaucoup d'importance à la **gouvernance** : la façon dont l'entreprise est dirigée et contrôlée.

## L'actionnariat

- **Qui contrôle la société ?** Un groupe international, l'État, une famille, des investisseurs institutionnels ?
- **Quels sont ses intérêts ?** Un actionnaire de contrôle peut privilégier ses propres objectifs (remontée de dividendes, contrats avec la maison mère) au détriment des actionnaires minoritaires.
- **Le flottant** est-il suffisant pour assurer la liquidité du titre ?

## La direction

- **Stabilité** : des changements fréquents de dirigeants peuvent révéler des tensions.
- **Cohérence** : ce qui était annoncé les années précédentes a-t-il été réalisé ?
- **Transparence** : la communication est-elle claire, régulière, y compris sur les difficultés ?

## Le conseil d'administration

Le conseil définit la stratégie et contrôle la direction. La présence d'**administrateurs indépendants** et de comités spécialisés (audit, rémunérations) est un signe de bonne gouvernance.

## Les signaux d'alerte

1. Retards répétés dans la publication des comptes.
2. Réserves des commissaires aux comptes.
3. Opérations importantes avec des sociétés liées aux dirigeants ou à l'actionnaire principal, sans explication claire.
4. Changements fréquents de méthodes comptables.
5. Communication très optimiste qui ne se traduit jamais dans les résultats.

> **Exemple d'usage**
> Dans la rubrique Actualités de BRVM PILOT, filtrez par société pour voir l'historique de ses communiqués, changements de dirigeants et franchissements de seuil. Une lecture chronologique révèle souvent la qualité de la communication.

> **À retenir**
> Vous serez actionnaire minoritaire : assurez-vous que l'entreprise est dirigée **avec transparence** et dans l'intérêt de **tous** les actionnaires.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les ratios essentiels', 'les-ratios-essentiels', $academie$Les ratios transforment des montants difficiles à comparer en indicateurs simples. Aucun ratio ne suffit seul, mais un petit tableau bien choisi éclaire beaucoup.

## Les familles de ratios

| Famille | Question | Exemples |
|---|---|---|
| **Croissance** | L'entreprise grandit-elle ? | Évolution du chiffre d'affaires, du résultat, du dividende |
| **Rentabilité** | Gagne-t-elle bien sa vie ? | Marges, ROE, ROA |
| **Solidité** | Peut-elle traverser une crise ? | Endettement, liquidité, couverture des intérêts |
| **Valorisation** | Le prix est-il raisonnable ? | PER, rendement, cours / valeur comptable |
| **Distribution** | Que reçoit l'actionnaire ? | Taux de distribution, rendement du dividende |

## Les calculs de base

- **Bénéfice par action (BPA)** = résultat net (part du groupe) ÷ nombre d'actions.
- **Dividende par action (DPA)** = montant total distribué ÷ nombre d'actions.
- **Valeur comptable par action** = capitaux propres ÷ nombre d'actions.
- **Taux de croissance** = (valeur de l'année − valeur de l'année précédente) ÷ valeur de l'année précédente.

> **Exemple fictif : Omicron Télécom**
> Résultat net : 50 milliards de FCFA. Nombre d'actions : 100 millions. Capitaux propres : 250 milliards. Dividende total : 35 milliards. Cours : 6 000 FCFA.
> - BPA = 50 000 000 000 ÷ 100 000 000 = **500 FCFA**.
> - DPA = 35 000 000 000 ÷ 100 000 000 = **350 FCFA**.
> - Valeur comptable par action = **2 500 FCFA**.
> - PER = 6 000 ÷ 500 = **12**.
> - Rendement = 350 ÷ 6 000 = **5,8 %**.
> - Taux de distribution = 350 ÷ 500 = **70 %**.

## Les règles d'or

1. **Comparez dans le temps** : un ratio s'interprète par rapport aux années précédentes.
2. **Comparez dans le secteur** : une banque ne se compare pas à une société industrielle.
3. **Cherchez la cohérence** : une forte croissance du résultat avec des flux de trésorerie en baisse mérite une explication.

> **À retenir**
> Croissance, rentabilité, solidité, valorisation, distribution : cinq familles, une dizaine de ratios, et toujours des comparaisons dans le temps et dans le secteur.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Rentabilité : marges, ROE et ROA', 'rentabilite-roe-et-marges', $academie$La rentabilité mesure la capacité de l'entreprise à transformer ses ventes et ses capitaux en bénéfices. C'est le moteur de la valeur à long terme.

## Les marges

- **Marge brute ou commerciale** : ce qui reste après le coût des produits vendus.
- **Marge d'EBE** : la rentabilité de l'activité avant amortissements.
- **Marge d'exploitation** : la rentabilité du métier après amortissements.
- **Marge nette** : ce qui reste pour les actionnaires sur 100 FCFA de ventes.

Les marges varient beaucoup selon les secteurs : une société de distribution peut avoir une marge nette de 2 à 5 %, une société de télécommunications ou une concession bien plus. Comparez donc à des sociétés similaires.

## Le ROE (rentabilité des capitaux propres)

**ROE = résultat net ÷ capitaux propres.** Il indique combien l'entreprise gagne pour 100 FCFA appartenant aux actionnaires.

> **Exemple fictif**
> Résultat net 50 milliards, capitaux propres 250 milliards : ROE = **20 %**. L'entreprise gagne 20 FCFA par an pour 100 FCFA de fonds propres.

## Le ROA (rentabilité des actifs)

**ROA = résultat net ÷ total de l'actif.** Il mesure la rentabilité de l'ensemble des moyens utilisés, quel que soit leur financement. Il est particulièrement utile pour les banques, dont le ROA est structurellement faible (souvent autour de 1 à 2 %) parce qu'elles travaillent avec beaucoup de dépôts.

## Attention au ROE gonflé par la dette

Une entreprise peut afficher un ROE élevé simplement parce qu'elle a très peu de fonds propres et beaucoup de dettes. C'est un **effet de levier** : il amplifie les gains dans les bonnes années et les pertes dans les mauvaises.

| Société fictive | Résultat net | Capitaux propres | Dettes | ROE |
|---|---|---|---|---|
| Lambda | 10 | 50 | 10 | 20 % |
| Mu | 10 | 25 | 60 | 40 % |

Mu affiche un ROE deux fois plus élevé, mais elle est bien plus fragile : une baisse de ses résultats et la charge de sa dette pourrait la mettre en difficulté.

> **À retenir**
> Une bonne entreprise combine des **marges stables**, un **ROE élevé et régulier**, et un **endettement raisonnable**. Le ROE seul ne suffit pas : regardez toujours comment il est obtenu.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'La solidité financière', 'solidite-financiere', $academie$Une entreprise rentable peut disparaître si elle ne peut pas payer ses dettes au mauvais moment. Les ratios de solidité mesurent sa **résistance**.

## L'endettement

- **Gearing** = dettes financières nettes ÷ capitaux propres. Les dettes nettes sont les dettes financières diminuées de la trésorerie disponible.
- **Dettes nettes ÷ EBE** : combien d'années d'EBE seraient nécessaires pour rembourser la dette. Au-delà de 3 à 4 ans pour une entreprise industrielle ou commerciale, la vigilance s'impose.

## La couverture des intérêts

**EBE ÷ charges d'intérêts** (ou résultat d'exploitation ÷ charges d'intérêts). Si l'entreprise gagne à peine de quoi payer ses intérêts, la moindre baisse d'activité devient dangereuse.

> **Exemple fictif**
> Société Nu : EBE 6 000, charges d'intérêts 600, dettes financières 15 000, trésorerie 3 000, capitaux propres 20 000 (en millions de FCFA).
> - Dettes nettes = 15 000 − 3 000 = 12 000.
> - Gearing = 12 000 ÷ 20 000 = **0,6**.
> - Dettes nettes ÷ EBE = 12 000 ÷ 6 000 = **2 ans**.
> - Couverture des intérêts = 6 000 ÷ 600 = **10 fois**.
> Nu paraît solide.

## La liquidité

- **Ratio de liquidité générale** = actif circulant ÷ dettes à court terme. Au-dessus de 1, l'actif à court terme couvre les dettes à court terme.
- **Trésorerie nette** = trésorerie-actif − trésorerie-passif. Une trésorerie nette durablement négative signale une dépendance aux banques.

## Les échéances

Les annexes indiquent quand les dettes doivent être remboursées. Une grosse échéance dans l'année, sans trésorerie suffisante, oblige l'entreprise à refinancer, parfois à des conditions difficiles.

## Le cas particulier des banques

Pour une banque, la dette (les dépôts) est la matière première : les ratios ci-dessus ne s'appliquent pas. On regarde plutôt les **ratios de solvabilité réglementaires**, la qualité des crédits et le coût du risque (voir le cours « Lire les états financiers »).

> **À retenir**
> Avant d'investir, vérifiez que l'entreprise peut **traverser une mauvaise année** : dette raisonnable, intérêts largement couverts, trésorerie suffisante, échéances maîtrisées.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'PER et autres multiples', 'per-et-multiples', $academie$Une entreprise de qualité ne fait un bon investissement que si on ne la paie pas trop cher. Les **multiples** comparent le prix aux résultats ou au patrimoine.

## Le PER

**PER = cours ÷ bénéfice par action** (ou capitalisation ÷ résultat net). Il indique combien d'années de bénéfices actuels on paie.

> **Exemple fictif**
> Cours 6 000 FCFA, BPA 500 FCFA : PER = **12**. On paie 12 fois le bénéfice annuel. Si le bénéfice restait stable, il faudrait 12 ans de bénéfices pour « rembourser » le prix.

## Comment interpréter un PER

- Un **PER bas** peut signaler une action bon marché… ou une entreprise dont le marché anticipe la baisse des bénéfices.
- Un **PER élevé** peut signaler une action chère… ou une entreprise dont le marché anticipe une forte croissance.
- Un PER calculé sur un bénéfice **exceptionnel** (trop haut ou trop bas) n'a pas de sens : utilisez un bénéfice normalisé ou une moyenne de plusieurs années.

## Le rendement bénéficiaire

C'est l'inverse du PER : **BPA ÷ cours**. Un PER de 12 correspond à un rendement bénéficiaire de 8,3 %. Ce chiffre peut être comparé au rendement d'une obligation pour juger de l'attrait relatif des actions.

## Le cours sur valeur comptable (P/B ou PBR)

**Cours ÷ valeur comptable par action.** Il compare le prix au patrimoine comptable. Il est très utilisé pour les **banques**. Un P/B inférieur à 1 signifie que l'on paie l'entreprise moins que ses fonds propres comptables : c'est parfois une opportunité, parfois le signe d'actifs surévalués ou d'une rentabilité faible.

## Relier les multiples à la rentabilité

Une entreprise avec un ROE de 25 % mérite généralement un P/B plus élevé qu'une entreprise avec un ROE de 8 %. Comparez toujours un multiple à la **qualité** de ce que vous achetez.

| Société fictive | ROE | P/B | PER | Lecture possible |
|---|---|---|---|---|
| Xi | 22 % | 2,4 | 11 | Rentable et pas excessivement chère |
| Pi | 7 % | 0,9 | 13 | Décote sur les fonds propres, mais faible rentabilité |

> **À retenir**
> Un multiple seul ne dit pas « acheter » ou « vendre ». Il se compare à l'historique de la société, à son secteur et à sa rentabilité.$academie$, 3, 7, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Valoriser par les dividendes', 'valoriser-par-les-dividendes', $academie$Pour beaucoup de sociétés matures de la BRVM, qui distribuent une grande partie de leurs bénéfices, une méthode simple consiste à valoriser l'action à partir de ses **dividendes futurs**.

## L'idée

La valeur d'une action, pour un investisseur de long terme, est la valeur aujourd'hui de tous les dividendes qu'elle versera. Si l'on suppose un dividende qui croît à un rythme constant, on obtient la formule dite de **Gordon-Shapiro** :

**Valeur = D1 ÷ (k − g)**

- **D1** : le dividende attendu l'année prochaine.
- **k** : le rendement que vous exigez pour accepter le risque de cette action (taux d'actualisation).
- **g** : le taux de croissance annuel du dividende supposé constant à long terme.

> **Exemple fictif**
> Dividende attendu D1 = 600 FCFA. Rendement exigé k = 12 %. Croissance supposée g = 4 %.
> Valeur = 600 ÷ (0,12 − 0,04) = 600 ÷ 0,08 = **7 500 FCFA**.
> Si l'action cote 6 000 FCFA, elle se paie en dessous de cette estimation ; si elle cote 9 000 FCFA, au-dessus.

## La grande sensibilité aux hypothèses

Le résultat dépend énormément de k et de g.

| k | g | Valeur (D1 = 600) |
|---|---|---|
| 12 % | 4 % | 7 500 FCFA |
| 12 % | 5 % | environ 8 571 FCFA |
| 13 % | 4 % | environ 6 667 FCFA |
| 11 % | 6 % | 12 000 FCFA |

Une petite variation des hypothèses change beaucoup la valeur. Ce modèle donne donc un **ordre de grandeur**, pas un prix exact.

## Choisir des hypothèses prudentes

- **k** doit être supérieur au rendement des placements moins risqués (obligations d'État de la région), avec une prime pour le risque de l'action.
- **g** doit rester modeste et cohérent avec la croissance durable de l'entreprise et de l'économie. Un g supérieur ou égal à k rend la formule inutilisable.

## Les limites

- Inadapté aux sociétés qui ne distribuent pas ou dont le dividende est irrégulier.
- Suppose une croissance constante, ce qui est rarement le cas.
- Ne tient pas compte d'éventuels actifs non utilisés ou d'une trésorerie excédentaire.

> **À retenir**
> Le modèle de Gordon-Shapiro est un outil de **réflexion** : il oblige à expliciter ce que l'on attend (dividende, croissance, rendement exigé). Testez toujours plusieurs hypothèses et gardez une marge de sécurité.$academie$, 4, 8, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Construire sa fiche d''analyse en 10 points', 'fiche-danalyse', $academie$Pour analyser une société de manière rigoureuse et comparable, utilisez toujours la même grille. Voici une fiche en dix points, à remplir pour chaque société étudiée.

## La fiche

1. **Activité** : que vend l'entreprise, à qui, dans quels pays ? (deux phrases)
2. **Avantage concurrentiel** : pourquoi les concurrents ne lui prendront-ils pas ses bénéfices ?
3. **Actionnariat et gouvernance** : qui contrôle, quelle transparence, quels signaux d'alerte ?
4. **Croissance** : évolution du chiffre d'affaires et du résultat sur 3 à 5 ans.
5. **Rentabilité** : marges et ROE sur 3 à 5 ans, comparés au secteur.
6. **Solidité** : endettement, couverture des intérêts, trésorerie.
7. **Trésorerie et dividende** : flux disponible, taux de distribution, historique du dividende.
8. **Valorisation** : PER, P/B, rendement, éventuellement valeur selon les dividendes, avec plusieurs hypothèses.
9. **Risques** : les trois principaux risques identifiés (secteur, pays, entreprise, liquidité du titre).
10. **Conclusion personnelle** : ce que je comprends, ce que je ne comprends pas, et les événements qui me feraient changer d'avis.

## Le tableau de synthèse

| Critère | Note de 1 à 5 | Commentaire |
|---|---|---|
| Compréhension de l'activité | | |
| Qualité et durabilité | | |
| Gouvernance | | |
| Solidité financière | | |
| Prix par rapport à la valeur estimée | | |

## Écrire, c'est penser

Écrivez votre fiche **avant** d'acheter. Six mois ou un an plus tard, relisez-la : vos hypothèses se sont-elles vérifiées ? Cette habitude transforme chaque investissement en leçon et vous protège des décisions impulsives.

> **Attention**
> Cette fiche est un outil d'analyse personnelle. Elle ne constitue pas une recommandation d'achat ou de vente, et BRVM PILOT ne fournit pas de conseil en investissement personnalisé. Pour un conseil adapté à votre situation, adressez-vous à un professionnel agréé.

> **À retenir**
> La rigueur bat l'intuition. Une même grille pour toutes les sociétés, remplie par écrit, relue régulièrement : c'est la marque d'un investisseur méthodique.$academie$, 3, 9, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'analyser-une-entreprise'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Analyser une entreprise', 'Dix questions pour valider votre méthode d''analyse.', 70 from public.courses c
where c.slug = 'analyser-une-entreprise' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Analyser une entreprise');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'analyser-une-entreprise' and z.title = 'Évaluation finale — Analyser une entreprise' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'analyser-une-entreprise' and z.title = 'Évaluation finale — Analyser une entreprise' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Quelle est la première question à se poser avant d''analyser les chiffres ?', array['Quel est le cours d''hier ?', 'Comment l''entreprise gagne-t-elle de l''argent ?', 'Combien d''amis possèdent l''action ?', 'Quel est le volume de la séance ?']::text[], 1, 'Comprendre le modèle économique vient avant tout calcul.'),
  (2, 'Des marges stables même pendant les années difficiles suggèrent…', array['Une comptabilité fausse', 'Un avantage concurrentiel', 'Une dette élevée', 'Une introduction en bourse récente']::text[], 1, 'Un avantage durable protège la rentabilité face à la concurrence et aux crises.'),
  (3, 'Résultat net 50 milliards, 100 millions d''actions. Quel est le BPA ?', array['50 FCFA', '500 FCFA', '5 000 FCFA', '2 000 FCFA']::text[], 1, '50 000 000 000 ÷ 100 000 000 = 500 FCFA.'),
  (4, 'Le ROE se calcule comme…', array['Résultat net ÷ capitaux propres', 'Chiffre d''affaires ÷ total de l''actif', 'Dividende ÷ cours', 'Dettes ÷ EBE']::text[], 0, 'Il mesure ce que gagne l''entreprise pour 100 FCFA de fonds propres.'),
  (5, 'Pourquoi un ROE très élevé peut-il être trompeur ?', array['Il est toujours faux', 'Il peut être gonflé par un fort endettement', 'Il ne concerne que les banques', 'Il ne tient pas compte du chiffre d''affaires']::text[], 1, 'L''effet de levier amplifie le ROE mais aussi le risque.'),
  (6, 'Dettes nettes 12 000, EBE 6 000. Combien d''années d''EBE faut-il pour rembourser la dette ?', array['2 ans', '0,5 an', '6 ans', '12 ans']::text[], 0, '12 000 ÷ 6 000 = 2.'),
  (7, 'Cours 6 000 FCFA, BPA 500 FCFA. Quel est le PER ?', array['5', '12', '30', '0,08']::text[], 1, '6 000 ÷ 500 = 12.'),
  (8, 'Un PER bas signifie toujours que l''action est une bonne affaire.', array['Vrai', 'Faux : le marché peut anticiper une baisse des bénéfices']::text[], 1, 'Un PER bas peut refléter des difficultés à venir.'),
  (9, 'Avec D1 = 600 FCFA, k = 12 % et g = 4 %, la valeur selon Gordon-Shapiro est…', array['5 000 FCFA', '7 500 FCFA', '15 000 FCFA', '4 800 FCFA']::text[], 1, '600 ÷ (0,12 − 0,04) = 7 500 FCFA.'),
  (10, 'Pourquoi écrire sa fiche d''analyse avant d''acheter ?', array['Pour la publier sur les réseaux sociaux', 'Pour pouvoir vérifier ses hypothèses plus tard et éviter les décisions impulsives', 'Parce que c''est obligatoire', 'Pour obtenir un meilleur prix']::text[], 1, 'La relecture de ses fiches est l''une des meilleures écoles de l''investisseur.')
) as v(position, question, options, correct, explanation);

-- Construire un portefeuille
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('construire_portefeuille', 'Construire un portefeuille', 'construire-un-portefeuille', 'Objectifs et horizon, allocation entre actions, obligations et liquidités, diversification adaptée à la BRVM, investissement programmé, taille des positions, rééquilibrage, mesure de performance et journal d''investisseur.', 'intermediaire', 7, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'construire-un-portefeuille'), 1, 'Les principes');
select pg_temp.academie_module((select id from public.courses where slug = 'construire-un-portefeuille'), 2, 'Mettre en œuvre');
select pg_temp.academie_module((select id from public.courses where slug = 'construire-un-portefeuille'), 3, 'Suivre et ajuster');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Objectifs et horizon', 'objectifs-et-horizon', $academie$Un portefeuille n'est pas une collection d'actions achetées au fil des humeurs. C'est un **ensemble cohérent** construit pour atteindre un objectif précis. Tout commence par deux questions : **pour quoi** et **pour quand** ?

## Des objectifs précis

Un objectif vague (« gagner de l'argent ») ne guide aucune décision. Un objectif précis, si :

- « Constituer 15 millions de FCFA dans 15 ans pour les études de mes enfants. »
- « Obtenir 100 000 FCFA de revenus de dividendes par mois dans 20 ans. »
- « Faire fructifier une prime de 3 millions sans y toucher pendant 10 ans. »

Un bon objectif comporte un **montant**, une **date** et une **raison**.

## L'horizon commande le risque

| Horizon | Capacité à supporter les baisses | Place possible des actions |
|---|---|---|
| Moins de 3 ans | Faible : l'argent sera bientôt nécessaire | Faible ou nulle |
| 3 à 7 ans | Moyenne | Partielle, avec des placements plus stables |
| Plus de 7 ans | Élevée : le temps permet d'attendre les remontées | Importante si le profil le permet |

## Un portefeuille par objectif

Si vous avez plusieurs objectifs avec des horizons différents, il peut être utile de les séparer, au moins dans vos calculs : l'argent du terrain à acheter dans deux ans ne doit pas subir les mêmes risques que l'épargne retraite.

## L'horizon se raccourcit avec le temps

Un objectif à 15 ans devient, dix ans plus tard, un objectif à 5 ans. Il est alors sage de **réduire progressivement** la part des placements les plus risqués pour sécuriser les gains à l'approche de l'échéance.

> **Exemple fictif**
> Mariam, 30 ans, veut préparer sa retraite (horizon 30 ans) et financer les études de son fils (horizon 12 ans). Elle sépare ses versements : 60 % pour la retraite, investis majoritairement en actions ; 40 % pour les études, avec davantage d'obligations et une part d'actions qui diminuera à partir de la huitième année.

> **À retenir**
> Montant + date + raison = un objectif. L'horizon de chaque objectif détermine la part de risque acceptable.$academie$, 3, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'construire-un-portefeuille'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'L''allocation d''actifs', 'allocation-dactifs', $academie$L'**allocation d'actifs** est la répartition de votre épargne entre grandes catégories de placements : actions, obligations, OPCVM, liquidités. Elle explique une grande partie des résultats et des variations d'un portefeuille, davantage que le choix de telle ou telle action.

## Les rôles de chaque catégorie

- **Actions** : moteur de croissance à long terme, avec des variations fortes.
- **Obligations** : revenus plus réguliers et amortisseur de volatilité, avec un risque de crédit à surveiller.
- **OPCVM** : diversification immédiate et gestion professionnelle, selon la politique du fonds.
- **Liquidités** : sécurité et disponibilité, mais rendement faible et érosion par l'inflation.

## Des repères selon le profil

> **Repères pédagogiques**
> Les répartitions ci-dessous illustrent la logique prudent / équilibré / dynamique. Elles ne constituent pas une recommandation personnalisée : votre situation, vos revenus et vos objectifs peuvent justifier une autre répartition.

| Profil | Actions | Obligations et fonds obligataires | Liquidités |
|---|---|---|---|
| Prudent | 20 à 35 % | 50 à 70 % | 10 à 15 % |
| Équilibré | 40 à 60 % | 30 à 50 % | 5 à 10 % |
| Dynamique | 65 à 85 % | 10 à 30 % | 0 à 5 % |

## Pourquoi mélanger ?

Les actions et les obligations ne réagissent pas toujours de la même façon. Quand les actions baissent fortement, une poche obligataire limite la baisse globale et peut même servir à acheter des actions à meilleur prix lors du rééquilibrage.

> **Exemple fictif**
> Portefeuille de 2 000 000 FCFA : 60 % actions (1 200 000), 40 % obligations (800 000). Les actions baissent de 25 %, les obligations restent stables. Les actions valent 900 000 FCFA, le portefeuille 1 700 000 FCFA : baisse globale de **15 %**, contre 25 % pour un portefeuille 100 % actions.

## L'allocation évolue avec la vie

Revenus, charges de famille, âge, objectifs : votre allocation doit être revue lors des grands changements de vie, pas à chaque mouvement du marché.

> **À retenir**
> Décidez d'abord **la répartition** entre grandes catégories, ensuite seulement le choix des titres. C'est la décision qui compte le plus.$academie$, 3, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'construire-un-portefeuille'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Diversifier intelligemment', 'diversifier-intelligemment', $academie$« Ne pas mettre tous ses œufs dans le même panier » : la diversification est le seul « repas gratuit » de l'investissement. Elle réduit le risque sans réduire forcément le rendement attendu.

## Les dimensions de la diversification

1. **Le nombre de sociétés** : avec une seule société, une mauvaise nouvelle peut faire perdre une grande partie du capital. Avec 10 à 15 sociétés, l'impact d'une seule est limité.
2. **Les secteurs** : banques, télécommunications, distribution, agro-industrie, énergie, industrie… Des secteurs différents réagissent différemment à la conjoncture.
3. **Les pays** : la BRVM permet d'investir dans plusieurs pays de l'UEMOA. Répartir entre pays réduit l'exposition à un événement national.
4. **Les catégories d'actifs** : actions, obligations, OPCVM.
5. **Le temps** : investir régulièrement plutôt qu'en une seule fois.

## La spécificité de la BRVM

Certains secteurs pèsent lourd dans la capitalisation du marché régional, notamment les services financiers et les télécommunications. Un portefeuille qui copierait simplement l'indice serait donc très concentré sur ces secteurs. Vérifiez la répartition sectorielle de votre portefeuille dans BRVM PILOT et demandez-vous si elle correspond à vos choix.

> **Exemple fictif : deux portefeuilles de 1 000 000 FCFA**
> - Portefeuille A : 5 banques du même pays. Une crise bancaire nationale touche toutes les lignes en même temps.
> - Portefeuille B : 2 banques de pays différents, 1 télécom, 1 distributeur, 1 agro-industriel, 1 société d'énergie et une poche obligataire. Une crise dans un secteur n'affecte qu'une partie du portefeuille.

## Diversifier, oui ; s'éparpiller, non

Au-delà d'un certain nombre de lignes, on ne peut plus suivre sérieusement chaque société, et les petits montants augmentent le poids des frais. Pour un particulier, **10 à 20 lignes** bien choisies ou l'utilisation d'OPCVM est souvent un bon compromis.

## La diversification ne protège pas de tout

Lors d'une baisse générale du marché, presque toutes les actions baissent en même temps. La diversification réduit le risque propre à chaque société, pas le risque du marché dans son ensemble. C'est pourquoi l'allocation entre actions, obligations et liquidités reste essentielle.

> **À retenir**
> Diversifiez par sociétés, secteurs, pays, catégories d'actifs et dans le temps, sans vous éparpiller au point de ne plus rien suivre.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'construire-un-portefeuille'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Investir régulièrement : le plan programmé', 'investissement-programme', $academie$Personne ne sait prévoir le meilleur moment pour acheter. Plutôt que d'essayer, de nombreux investisseurs choisissent d'**investir un montant fixe à intervalles réguliers**, quelle que soit la situation du marché.

## Le principe

Chaque mois ou chaque trimestre, vous investissez la même somme. Quand les cours sont élevés, cette somme achète moins de titres ; quand ils sont bas, elle en achète davantage. Votre prix de revient moyen se lisse dans le temps.

> **Exemple fictif : 120 000 FCFA par trimestre dans la société Alpha**

| Trimestre | Cours | Titres achetés |
|---|---|---|
| 1 | 6 000 FCFA | 20 |
| 2 | 4 800 FCFA | 25 |
| 3 | 4 000 FCFA | 30 |
| 4 | 6 000 FCFA | 20 |

> Total investi : 480 000 FCFA pour 95 titres. Prix de revient moyen : 480 000 ÷ 95 ≈ **5 053 FCFA**, alors que la moyenne des quatre cours est de 5 200 FCFA. Au trimestre 4, le cours est revenu à son point de départ, et le portefeuille vaut 95 × 6 000 = 570 000 FCFA, soit un gain de 90 000 FCFA.

## Les avantages

- **Discipline** : l'investissement devient une habitude, comme une facture.
- **Moins de stress** : plus besoin de deviner le « bon moment ».
- **Profiter des baisses** : les périodes de baisse deviennent des occasions d'acheter davantage de titres.

## Les limites

- Si le cours d'une société baisse durablement parce qu'elle va mal, le plan programmé ne la rend pas meilleure : il faut continuer à surveiller la qualité des sociétés.
- Les frais minimums peuvent peser sur les petits montants : adaptez la fréquence (mensuelle, trimestrielle).

## Mettre en place son plan

1. Fixez le **montant** et la **fréquence** compatibles avec votre budget.
2. Programmez un **virement automatique** vers votre compte chez la SGI.
3. Choisissez une **règle d'affectation** : par exemple, investir à chaque fois dans la catégorie ou la ligne la plus en retard par rapport à votre allocation cible.
4. Ne suspendez pas le plan lors des baisses : c'est précisément là qu'il est le plus utile.

> **À retenir**
> La régularité est plus puissante que le « bon moment ». Un plan programmé transforme la volatilité en alliée.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'construire-un-portefeuille'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Combien mettre sur chaque ligne ?', 'taille-des-positions', $academie$Bien choisir ses sociétés ne suffit pas : il faut aussi décider **combien** investir sur chacune. Une seule erreur sur une ligne trop grosse peut ruiner des années d'efforts.

## La règle du plafond

Fixez-vous un **poids maximum par ligne**, par exemple 10 % à 15 % du portefeuille actions, et un **poids maximum par secteur**, par exemple 30 % à 35 %. Ces plafonds sont des choix personnels de prudence, à décider à froid.

> **Exemple fictif**
> Portefeuille actions de 3 000 000 FCFA, plafond de 12 % par ligne : au maximum 360 000 FCFA par société au moment de l'achat.

## Pondérer selon la conviction et le risque

- Une société solide, que vous comprenez bien, avec un titre liquide, peut recevoir une part plus importante (dans la limite du plafond).
- Une société plus risquée ou un titre peu échangé reçoit une part plus faible.
- Une idée nouvelle peut commencer par une petite ligne, renforcée progressivement si l'analyse se confirme.

## Tenir compte de la liquidité

Sur un titre peu échangé, une grosse ligne peut être difficile à vendre sans faire baisser le prix. Regardez le volume quotidien moyen : une ligne qui représente de nombreux jours d'échanges sera longue à céder.

## Quand une ligne grossit toute seule

Si une action progresse fortement, son poids dans le portefeuille augmente. C'est une bonne nouvelle, mais le risque se concentre. Le rééquilibrage, étudié dans la leçon suivante, permet de garder le contrôle.

> **À retenir**
> Plafond par ligne, plafond par secteur, pondération selon la qualité et la liquidité : la taille des positions est votre **ceinture de sécurité**.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'construire-un-portefeuille'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Rééquilibrer son portefeuille', 'reequilibrer', $academie$Avec le temps, les mouvements de marché déforment votre allocation. Le **rééquilibrage** consiste à revenir périodiquement à la répartition cible que vous avez choisie.

## Pourquoi rééquilibrer ?

- Pour **garder le niveau de risque** que vous avez décidé.
- Pour appliquer mécaniquement une discipline saine : **alléger ce qui a beaucoup monté** et **renforcer ce qui a baissé**, à l'inverse de ce que dicteraient les émotions.

> **Exemple fictif**
> Cible : 60 % actions, 40 % obligations. Au départ, 1 200 000 FCFA d'actions et 800 000 FCFA d'obligations. Après une bonne année, les actions valent 1 650 000 FCFA et les obligations 850 000 FCFA. Total : 2 500 000 FCFA. Les actions représentent désormais 66 %.
> Pour revenir à 60 %, il faudrait 1 500 000 FCFA d'actions et 1 000 000 FCFA d'obligations : on peut alléger 150 000 FCFA d'actions, ou, plus simplement, orienter les prochains versements vers les obligations.

## Deux méthodes

1. **Par le calendrier** : une fois par an, à date fixe, on remet l'allocation à niveau.
2. **Par les seuils** : on rééquilibre dès qu'une catégorie s'écarte de plus de 5 points de sa cible.

## Rééquilibrer sans vendre

Vendre entraîne des frais. Il est souvent plus économique de rééquilibrer **avec les nouveaux versements et les dividendes** : on investit l'argent frais dans la catégorie ou la ligne en retard.

## Ce que le rééquilibrage n'est pas

Ce n'est pas de la spéculation ni une prévision. Vous ne vendez pas parce que vous « sentez » une baisse : vous appliquez une règle décidée à l'avance.

> **À retenir**
> Une fois par an ou lorsqu'un seuil est franchi, revenez à votre allocation cible, de préférence avec les versements nouveaux et les dividendes.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'construire-un-portefeuille'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Mesurer sa performance', 'mesurer-sa-performance', $academie$Pour savoir si votre stratégie fonctionne, encore faut-il mesurer correctement les résultats. Beaucoup d'investisseurs se trompent sur leur propre performance, dans un sens ou dans l'autre.

## La performance totale

Performance = (valeur finale + dividendes et coupons reçus − montants investis) ÷ montants investis.

N'oubliez ni les **dividendes**, ni les **frais**. Un portefeuille dont les cours ont stagné peut avoir rapporté 6 % par an grâce aux dividendes ; un portefeuille dont les cours ont monté peut avoir été plombé par des frais de courtage excessifs.

## Le problème des versements réguliers

Si vous investissez chaque mois, la formule simple ci-dessus devient imprécise, car chaque versement n'a pas été investi pendant la même durée. Pour un suivi personnel, une bonne approximation consiste à comparer la valeur actuelle au total des versements, et à calculer la performance de chaque année séparément.

## Annualiser

Une performance de 40 % sur 5 ans ne correspond pas à 8 % par an, mais à environ **7 % par an**, car les gains se composent : (1,40)^(1/5) − 1 ≈ 6,96 %.

| Performance cumulée | Durée | Performance annuelle moyenne |
|---|---|---|
| +21 % | 2 ans | 10 % |
| +40 % | 5 ans | environ 7 % |
| +100 % | 10 ans | environ 7,2 % |

## Se comparer à une référence

Comparez votre portefeuille actions à l'évolution du **BRVM Composite** sur la même période, en gardant à l'esprit que l'indice de prix ne comprend pas les dividendes. Si, sur plusieurs années, vous faites nettement moins bien qu'une solution simple et diversifiée, interrogez votre méthode.

## Ne pas juger trop vite

Une stratégie de long terme se juge sur plusieurs années. Une année décevante n'invalide pas une méthode solide ; une année brillante ne valide pas une méthode risquée.

> **À retenir**
> Mesurez la performance **totale** (cours + dividendes − frais), **annualisée**, **sur plusieurs années**, et comparez-la à une référence.$academie$, 3, 7, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'construire-un-portefeuille'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Tenir un journal d''investisseur', 'journal-dinvestisseur', $academie$Les meilleurs investisseurs ne sont pas ceux qui ne se trompent jamais, mais ceux qui **apprennent de leurs erreurs**. Le journal d'investisseur est l'outil le plus simple pour cela.

## Ce qu'on y note à chaque décision

- **La date** et l'opération (achat, vente, renforcement).
- **Le prix** et la quantité.
- **La raison** de la décision, en quelques lignes : « J'achète parce que… »
- **Ce qui me ferait changer d'avis** : « Je revendrai si… »
- **Mon état d'esprit** : calme, pressé, influencé par une information entendue ?

> **Exemple fictif d'entrée de journal**
> 12 mars. Achat de 30 actions Alpha à 5 200 FCFA. Raison : résultats en hausse depuis 4 ans, dette faible, dividende couvert par la trésorerie, PER de 10. Je réexamine si le résultat baisse deux années de suite ou si l'endettement dépasse la moitié des fonds propres. État d'esprit : calme, analyse faite la semaine dernière.

## La revue annuelle

Une fois par an, relisez vos entrées :

1. Les **raisons** de vos achats se sont-elles vérifiées ?
2. Vos **meilleures** et vos **pires** décisions avaient-elles des points communs ?
3. Avez-vous respecté vos **règles** (plafonds, plan programmé, rééquilibrage) ?
4. Quelle **règle nouvelle** ajoutez-vous pour l'année suivante ?

## Le journal dans BRVM PILOT

Votre portefeuille dans BRVM PILOT garde l'historique de vos transactions et de vos dividendes. Complétez-le avec vos raisons et vos conditions de révision, sur un carnet ou dans un document personnel.

> **À retenir**
> Écrire pourquoi l'on agit oblige à réfléchir avant d'agir, et permet d'apprendre après. C'est le meilleur investissement en temps que vous puissiez faire.$academie$, 3, 8, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'construire-un-portefeuille'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Construire un portefeuille', 'Dix questions pour valider la construction et le suivi d''un portefeuille.', 70 from public.courses c
where c.slug = 'construire-un-portefeuille' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Construire un portefeuille');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'construire-un-portefeuille' and z.title = 'Évaluation finale — Construire un portefeuille' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'construire-un-portefeuille' and z.title = 'Évaluation finale — Construire un portefeuille' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Qu''est-ce qu''un objectif d''investissement bien défini ?', array['« Gagner beaucoup d''argent »', 'Un montant, une date et une raison', 'Le nom d''une action', 'Un cours cible pour demain']::text[], 1, 'Un objectif précis guide toutes les décisions.'),
  (2, 'Plus l''horizon est long…', array['Moins on peut supporter de variations', 'Plus on peut accepter de variations, car on a le temps d''attendre les remontées', 'Plus il faut détenir de liquidités', 'Plus il faut changer souvent de sociétés']::text[], 1, 'Le temps permet de traverser les baisses.'),
  (3, 'Portefeuille 60 % actions / 40 % obligations ; les actions baissent de 25 %, les obligations sont stables. Quelle est la baisse globale ?', array['25 %', '15 %', '10 %', '40 %']::text[], 1, '60 % × 25 % = 15 %.'),
  (4, 'Quelle décision a généralement le plus d''impact sur le comportement d''un portefeuille ?', array['Le choix de l''heure de l''ordre', 'L''allocation entre grandes catégories d''actifs', 'Le nombre de transactions', 'La couleur du logo de la société']::text[], 1, 'L''allocation d''actifs détermine l''essentiel du risque.'),
  (5, 'Cinq banques du même pays forment-elles un portefeuille bien diversifié ?', array['Oui, cinq lignes suffisent', 'Non, elles sont exposées au même secteur et au même pays', 'Oui, si ce sont de grandes banques', 'Oui, si elles versent des dividendes']::text[], 1, 'La diversification porte aussi sur les secteurs et les pays.'),
  (6, '120 000 FCFA par trimestre à 6 000, 4 800, 4 000 puis 6 000 FCFA : combien de titres au total ?', array['80', '95', '100', '120']::text[], 1, '20 + 25 + 30 + 20 = 95 titres.'),
  (7, 'À quoi sert un plafond par ligne ?', array['À payer moins de frais', 'À éviter qu''une seule erreur n''affecte trop fortement le portefeuille', 'À garantir le dividende', 'À obtenir un meilleur cours']::text[], 1, 'C''est une ceinture de sécurité contre la concentration.'),
  (8, 'Quelle est la façon la plus économique de rééquilibrer ?', array['Tout vendre et tout racheter chaque mois', 'Orienter les nouveaux versements et les dividendes vers la catégorie en retard', 'Ne jamais rééquilibrer', 'Emprunter pour acheter']::text[], 1, 'Cela évite des frais de vente inutiles.'),
  (9, 'Une performance de 40 % sur 5 ans correspond à environ…', array['8 % par an', '7 % par an', '40 % par an', '5 % par an']::text[], 1, '(1,40)^(1/5) − 1 ≈ 6,96 %.'),
  (10, 'Que noter dans un journal d''investisseur ?', array['Uniquement les gains', 'La raison de la décision et ce qui ferait changer d''avis', 'Les rumeurs entendues', 'Rien, la mémoire suffit']::text[], 1, 'Ces notes permettent d''apprendre de ses décisions.')
) as v(position, question, options, correct, explanation);

-- Gérer les risques
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('gerer_risques', 'Gérer les risques', 'gerer-les-risques', 'Identifier les risques d''un investissement (marché, société, liquidité, pays, monnaie, inflation), se protéger des arnaques, appliquer des règles de protection et traverser une baisse de marché.', 'intermediaire', 8, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'gerer-les-risques'), 1, 'Identifier les risques');
select pg_temp.academie_module((select id from public.courses where slug = 'gerer-les-risques'), 2, 'Se protéger');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les principaux risques', 'les-principaux-risques', $academie$Tout placement comporte des risques. L'investisseur averti ne cherche pas à les éviter tous — c'est impossible — mais à les **connaître**, à les **mesurer** et à les **répartir**.

## La carte des risques

| Risque | En une phrase | Comment le limiter |
|---|---|---|
| **De marché** | Tout le marché baisse en même temps | Allocation d'actifs, horizon long |
| **Propre à la société** | Une entreprise rencontre des difficultés | Diversification, analyse |
| **De liquidité** | Impossible de vendre rapidement au juste prix | Choix de titres échangés, ordres à cours limité |
| **De crédit** | Un emprunteur ne rembourse pas | Analyse de l'émetteur, diversification des obligations |
| **De taux** | La hausse des taux fait baisser le prix des obligations existantes | Échelonnement des échéances |
| **Pays** | Un événement politique ou économique touche un pays | Diversification géographique |
| **D'inflation** | La hausse des prix réduit le pouvoir d'achat de l'épargne | Placements de long terme productifs |
| **Opérationnel et de fraude** | Erreur, arnaque, intermédiaire défaillant | Intermédiaires agréés, vigilance |
| **Comportemental** | Nos propres émotions nous font mal agir | Règles écrites, discipline |

## Risque et rendement vont ensemble

Un placement qui promet un rendement élevé comporte forcément un risque élevé. Quand quelqu'un vous propose un rendement élevé **sans risque**, c'est soit une erreur, soit une arnaque.

## Le risque se mesure aussi en « perte supportable »

Plutôt que de raisonner en pourcentages abstraits, demandez-vous : **quelle perte, en FCFA, pourrais-je supporter sans mettre en danger ma famille ni abandonner ma stratégie ?** Votre exposition aux actions ne devrait pas dépasser ce que cette perte supportable permet.

> **Exemple fictif**
> Ibrahim estime pouvoir supporter une baisse temporaire de 600 000 FCFA. S'il considère qu'une forte baisse des actions peut atteindre 40 %, son exposition aux actions ne devrait pas dépasser 600 000 ÷ 0,40 = **1 500 000 FCFA**.

> **À retenir**
> Connaître les risques, c'est pouvoir les répartir. Aucun rendement n'existe sans risque : c'est la première règle de protection.$academie$, 3, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'gerer-les-risques'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Le risque de liquidité, spécificité des petits marchés', 'risque-de-liquidite-brvm', $academie$Sur les grandes places financières, la plupart des actions s'échangent en permanence. Sur un marché plus étroit comme la BRVM, **de nombreux titres s'échangent peu**. C'est un risque à prendre très au sérieux.

## Comment se manifeste le risque de liquidité

- Des séances sans aucun échange sur certains titres.
- Une **fourchette** large entre le meilleur acheteur et le meilleur vendeur.
- Un cours qui bouge fortement sur de très petites quantités.
- Un ordre de vente qui met des jours, voire des semaines, à être exécuté.

## Comment le mesurer

1. Regardez le **volume moyen** échangé par séance sur plusieurs semaines.
2. Comptez le **nombre de séances** où le titre a réellement été échangé.
3. Comparez la quantité que vous voulez acheter ou vendre à ce volume moyen.

> **Exemple fictif**
> La société Rho échange en moyenne 300 titres par séance. Vous souhaitez en acheter 3 000 : votre ordre représente environ dix séances d'échanges. Pour ne pas faire monter le prix, vous fractionnez votre ordre et utilisez des ordres à cours limité étalés dans le temps.

## Les bonnes pratiques

- Privilégiez les **ordres à cours limité**, surtout sur les titres peu échangés.
- **Fractionnez** les ordres importants.
- Adaptez la **taille de vos lignes** à la liquidité du titre.
- Gardez une **épargne de précaution** hors de la bourse pour ne jamais être obligé de vendre un titre illiquide dans l'urgence.

## Le cours affiché n'est pas toujours un prix réalisable

La valeur de votre portefeuille calculée au dernier cours suppose que vous pourriez vendre à ce prix. Pour un titre peu liquide, c'est une hypothèse optimiste. Gardez-le en tête lorsque vous évaluez votre patrimoine.

> **À retenir**
> Sur la BRVM, la liquidité est un critère de choix à part entière. Vérifiez toujours le volume habituel avant d'acheter, et ne mettez jamais sur un titre peu liquide de l'argent dont vous pourriez avoir besoin rapidement.$academie$, 3, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'gerer-les-risques'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Risque pays, monnaie et inflation', 'risque-pays-et-monetaire', $academie$Les sociétés cotées à la BRVM exercent dans des économies qui ont leurs forces et leurs fragilités. L'investisseur doit intégrer ces risques « macroéconomiques » à sa réflexion.

## Le risque pays

Il regroupe les événements qui peuvent affecter toutes les entreprises d'un pays :

- instabilité politique ou institutionnelle ;
- insécurité ;
- sanctions, fermetures de frontières, perturbations des échanges ;
- changements brutaux de fiscalité ou de réglementation ;
- difficultés budgétaires de l'État (retards de paiement aux entreprises).

Une société très exposée à un seul pays y est plus sensible. Une société présente dans plusieurs pays répartit ce risque.

## Le franc CFA et le risque de change

Le franc CFA de l'UEMOA (XOF) est lié à l'euro par une **parité fixe** (1 euro = 655,957 FCFA). Pour un investisseur de la zone, il n'y a pas de risque de change entre les titres des huit pays. En revanche :

- une société qui importe beaucoup en **dollars** ou dont les ventes dépendent de **prix mondiaux** (cacao, coton, pétrole, or) est exposée aux variations de ces devises et de ces cours ;
- un investisseur résidant hors de la zone franc supporte un risque de change en convertissant ses gains dans sa propre monnaie.

## L'inflation

L'inflation réduit le pouvoir d'achat de l'argent. Une épargne qui rapporte moins que l'inflation **perd de la valeur réelle**, même si son montant nominal augmente.

> **Exemple fictif**
> Votre épargne rapporte 3 % par an et l'inflation est de 4 % : en pouvoir d'achat, vous perdez environ 1 % par an. Sur 10 ans, vos 1 000 000 FCFA ne permettront d'acheter que ce qu'environ 908 000 FCFA permettent aujourd'hui.

Les actions d'entreprises capables d'augmenter leurs prix et leurs bénéfices avec l'inflation constituent, sur le long terme, une protection partielle. Les placements à taux fixe y sont plus exposés.

## Suivre la conjoncture

Les publications de la **BCEAO** (politique monétaire, inflation, taux directeurs) et les rapports économiques des États et institutions régionales permettent de suivre l'environnement. Les décisions de taux de la banque centrale influencent les taux des crédits, la rentabilité des banques et l'attrait relatif des obligations.

> **À retenir**
> Diversifiez entre pays, attention aux sociétés très dépendantes des devises et des cours mondiaux, et visez un rendement supérieur à l'inflation sur le long terme.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'gerer-les-risques'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Se protéger des arnaques', 'se-proteger-des-arnaques', $academie$Les escroqueries financières se multiplient, notamment sur les réseaux sociaux et les messageries. Elles utilisent toujours les mêmes ressorts : **promesse de gain, urgence et confiance**.

## Les signaux d'alerte

1. **Un rendement garanti et élevé** : « 10 % par mois », « votre argent doublé en 3 mois ».
2. **L'urgence** : « offre limitée », « il ne reste que deux places ».
3. **Le secret** : « n'en parlez à personne », « c'est réservé à un petit groupe ».
4. **Le recrutement** : vous êtes payé pour faire entrer d'autres personnes (schéma pyramidal).
5. **Le paiement inhabituel** : versement sur un compte mobile personnel, en cryptomonnaie, en espèces à un « agent ».
6. **L'usurpation** : utilisation du nom ou du logo d'une institution connue, d'une SGI ou d'une personnalité, sans lien réel.
7. **L'absence d'agrément** : la société ne figure pas sur la liste de l'AMF-UMOA.

## Les arnaques fréquentes

- **Les « placements » à rendement fixe très élevé** : les premiers investisseurs sont payés avec l'argent des suivants, jusqu'à l'effondrement.
- **Les faux conseillers** sur les messageries, qui proposent de « gérer votre compte » contre une avance.
- **Les fausses introductions en bourse** ou fausses actions « avant cotation ».
- **Les faux sites** imitant une institution, pour obtenir vos identifiants ou un paiement.

## Les bons réflexes

- **Vérifiez l'agrément** sur la liste officielle de l'AMF-UMOA (rubrique « Acteurs agréés » de BRVM PILOT ou site amf-umoa.org).
- **Ne communiquez jamais** vos codes, mots de passe ou codes reçus par SMS.
- **Prenez le temps** : aucune vraie opportunité n'exige une décision dans l'heure.
- **Parlez-en** à un proche ou à votre SGI avant de verser de l'argent.
- **Signalez** les tentatives suspectes aux autorités compétentes.

> **Attention**
> BRVM PILOT ne vous demandera jamais votre mot de passe, ne gère pas votre argent et ne vous proposera jamais de placement. Tout message prétendant le contraire est une tentative de fraude.

> **À retenir**
> Rendement garanti + urgence + secret = arnaque. Dans le doute, abstenez-vous et vérifiez l'agrément.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'gerer-les-risques'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Vos règles de protection personnelles', 'regles-de-protection', $academie$Les risques se gèrent mieux avec des **règles écrites à l'avance**, à froid, qu'avec des décisions prises dans l'émotion. Voici un ensemble de règles que vous pouvez adapter à votre situation.

## Les règles de base

1. **Épargne de précaution** : trois à six mois de dépenses hors de la bourse.
2. **Horizon** : pas d'actions pour de l'argent nécessaire avant cinq ans.
3. **Plafond par ligne** : par exemple 10 à 15 % du portefeuille actions.
4. **Plafond par secteur** : par exemple 30 à 35 %.
5. **Pas d'investissement à crédit** : n'empruntez jamais pour acheter des actions.
6. **Intermédiaires agréés uniquement**.
7. **Lecture avant achat** : au moins le dernier rapport annuel et les derniers communiqués.

## Les règles de comportement

- **Délai de réflexion** : attendre 48 heures entre une idée d'investissement et sa réalisation, sauf plan programmé.
- **Pas de décision sur une rumeur** : seule l'information officielle et datée compte.
- **Revue à date fixe** : une revue complète par trimestre ou par semestre, pas tous les jours.

## Les règles de révision

Notez pour chaque ligne les **conditions** qui vous feraient revoir votre position : dégradation durable des résultats, endettement excessif, réserves des commissaires aux comptes, changement de stratégie que vous ne comprenez pas. Ce n'est pas la baisse du cours en elle-même qui doit déclencher la révision, mais la **dégradation de l'entreprise**.

> **Exercice**
> Écrivez vos dix règles personnelles sur une feuille, signez-la et datez-la. Relisez-la avant chaque décision importante, et en particulier lors des baisses de marché.

> **À retenir**
> Des règles écrites protègent votre argent contre le pire ennemi de l'investisseur : ses propres émotions au mauvais moment.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'gerer-les-risques'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Que faire quand le marché baisse ?', 'gerer-une-baisse', $academie$Les baisses de marché font partie de la vie de l'investisseur. Elles sont inévitables, souvent imprévisibles, et presque toujours inconfortables. Ce qui fait la différence, c'est la **façon d'y réagir**.

## Ce qu'il ne faut pas faire

- **Vendre dans la panique** : la perte devient définitive, et l'on rate souvent la remontée.
- **Regarder les cours toutes les heures** : cela amplifie l'angoisse sans rien changer.
- **Acheter à crédit** pour « se refaire ».
- **Suivre la foule** sur les réseaux sociaux.

## Les questions à se poser

1. **Ma situation personnelle a-t-elle changé ?** Si non, mon horizon reste le même.
2. **Les entreprises que je détiens se sont-elles dégradées**, ou seulement leur cours ? Consultez leurs publications officielles.
3. **Mon allocation s'est-elle déformée ?** Si la part des actions a beaucoup baissé, le rééquilibrage conduit à en racheter.
4. **Mon plan programmé continue-t-il ?** Les baisses sont le moment où il achète le plus de titres pour le même montant.

> **Exemple fictif**
> Le portefeuille de Salif baisse de 20 % en six mois. Il relit son journal : ses sociétés publient toujours des résultats solides et maintiennent leur dividende. Sa situation n'a pas changé. Il poursuit son plan programmé et oriente ses dividendes vers les lignes qui ont le plus baissé, conformément à ses règles. Il ne vend rien sous le coup de l'émotion.

## Quand une vente peut se justifier

- Votre **situation personnelle** a changé (besoin d'argent, horizon raccourci).
- L'**entreprise** s'est durablement dégradée et ne correspond plus à vos critères.
- Une ligne est devenue **trop lourde** par rapport à vos plafonds.

Dans ces cas, la vente est une décision raisonnée, pas une réaction de peur.

## Préparer la prochaine baisse dès maintenant

La meilleure façon de bien traverser une baisse, c'est de s'y être préparé : épargne de précaution, allocation adaptée à sa tolérance réelle, règles écrites, diversification. Celui qui a fait ce travail peut regarder une baisse avec calme.

> **À retenir**
> Face à une baisse, distinguez le **cours** de l'**entreprise**. Si votre situation et vos sociétés n'ont pas changé, votre stratégie ne doit pas changer non plus.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'gerer-les-risques'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Gérer les risques', 'Dix questions sur l''identification et la gestion des risques.', 70 from public.courses c
where c.slug = 'gerer-les-risques' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Gérer les risques');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'gerer-les-risques' and z.title = 'Évaluation finale — Gérer les risques' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'gerer-les-risques' and z.title = 'Évaluation finale — Gérer les risques' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Un placement promet un rendement élevé sans aucun risque. Que faut-il en penser ?', array['C''est une excellente affaire', 'C''est soit une erreur, soit une arnaque', 'C''est normal pour les placements récents', 'C''est garanti par la BRVM']::text[], 1, 'Rendement élevé et risque élevé vont toujours ensemble.'),
  (2, 'Ibrahim peut supporter une baisse de 600 000 FCFA et envisage une baisse possible de 40 % des actions. Quelle exposition maximale aux actions ?', array['600 000 FCFA', '240 000 FCFA', '1 500 000 FCFA', '2 400 000 FCFA']::text[], 2, '600 000 ÷ 0,40 = 1 500 000 FCFA.'),
  (3, 'Comment limiter le risque de liquidité ?', array['Passer des ordres au marché sur tous les titres', 'Vérifier les volumes, utiliser des ordres à cours limité et adapter la taille des lignes', 'Acheter uniquement des titres peu échangés', 'Vendre en urgence']::text[], 1, 'La liquidité est un critère de choix sur un marché étroit.'),
  (4, 'Quelle est la parité fixe entre l''euro et le franc CFA de l''UEMOA ?', array['1 euro = 500 FCFA', '1 euro = 655,957 FCFA', '1 euro = 1 000 FCFA', 'Il n''y a pas de parité fixe']::text[], 1, 'La parité fixe est de 655,957 FCFA pour 1 euro.'),
  (5, 'Votre épargne rapporte 3 % par an et l''inflation est de 4 %. Que se passe-t-il ?', array['Votre pouvoir d''achat augmente', 'Votre pouvoir d''achat diminue d''environ 1 % par an', 'Rien ne change', 'Votre épargne double']::text[], 1, 'Le rendement réel est négatif.'),
  (6, 'Lequel de ces éléments est un signal d''alerte d''arnaque ?', array['Une SGI agréée qui vous remet sa grille tarifaire', 'Une demande de versement urgent sur un compte mobile personnel', 'Un rapport annuel publié', 'Une note d''information visée']::text[], 1, 'Urgence et paiement inhabituel sont des signes classiques d''escroquerie.'),
  (7, 'Où vérifier qu''un intermédiaire est autorisé ?', array['Dans un groupe de discussion', 'Sur la liste officielle des acteurs agréés de l''AMF-UMOA', 'Sur la page de l''intermédiaire lui-même', 'Nulle part, ce n''est pas nécessaire']::text[], 1, 'La liste de l''AMF-UMOA fait foi.'),
  (8, 'Pourquoi écrire ses règles de protection à l''avance ?', array['Pour les montrer à sa SGI', 'Pour décider à froid plutôt que dans l''émotion', 'Parce que c''est obligatoire', 'Pour payer moins d''impôts']::text[], 1, 'Les règles écrites protègent contre les décisions impulsives.'),
  (9, 'Votre portefeuille baisse de 20 %, mais vos sociétés restent solides et votre situation n''a pas changé. Que faire ?', array['Tout vendre immédiatement', 'Emprunter pour acheter davantage', 'Poursuivre sa stratégie et son plan, sans décision dictée par la peur', 'Changer toutes ses lignes']::text[], 2, 'Il faut distinguer la baisse du cours de la dégradation de l''entreprise.'),
  (10, 'Quand une vente peut-elle être justifiée ?', array['Dès que le cours baisse de 5 %', 'Quand un ami vend', 'Quand l''entreprise s''est durablement dégradée ou que votre situation personnelle a changé', 'Jamais']::text[], 2, 'Une vente doit être une décision raisonnée.')
) as v(position, question, options, correct, explanation);

-- Comprendre les SGI et les OPCVM
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('sgi_opcvm', 'Comprendre les SGI et les OPCVM', 'comprendre-sgi-et-opcvm', 'Le rôle de la SGI, vérifier un agrément, comprendre les frais, les OPCVM (FCP et SICAV), la valeur liquidative et une grille pour choisir un fonds.', 'debutant', 9, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-sgi-et-opcvm'), 1, 'Les intermédiaires');
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-sgi-et-opcvm'), 2, 'Les placements collectifs');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Le rôle de la SGI', 'le-role-de-la-sgi', $academie$La **Société de Gestion et d'Intermédiation (SGI)** est votre porte d'entrée sur la BRVM. Sans elle, impossible d'acheter ou de vendre un titre coté. Comprendre ce qu'elle fait — et ce qu'elle ne fait pas — vous permet de mieux l'utiliser.

## Les métiers d'une SGI

1. **La négociation** : elle transmet vos ordres au système de cotation de la BRVM et les fait exécuter.
2. **La tenue de compte et la conservation** : elle tient votre compte-titres et votre compte espèces, conserve vos titres et encaisse vos dividendes et coupons.
3. **L'information** : elle vous envoie les avis d'opéré, relevés de portefeuille et informations sur les opérations sur titres.
4. **Le placement d'opérations** : elle peut participer aux introductions en bourse et emprunts obligataires en recueillant les souscriptions.
5. **La gestion sous mandat** (si elle la propose) : vous lui confiez la gestion de votre portefeuille selon un mandat écrit.
6. **Le conseil** (si elle le propose) : elle vous accompagne dans vos choix, après avoir évalué votre profil.

## Ce que la SGI doit faire pour vous

- Vous **informer clairement** sur ses tarifs et sur les risques.
- **Évaluer votre profil** avant de vous proposer un service de conseil ou de gestion.
- **Exécuter vos ordres** dans votre intérêt.
- **Séparer** vos avoirs des siens.
- **Répondre** à vos réclamations.

## Ce qu'elle ne peut pas faire

- Vous **garantir** un rendement sur des actions.
- Utiliser vos titres ou votre argent **sans votre accord**.
- Vous demander de verser de l'argent sur un compte personnel d'employé.

## Gestion libre ou gestion sous mandat ?

| Mode | Qui décide ? | Pour qui ? |
|---|---|---|
| **Gestion libre** | Vous, ordre par ordre | Ceux qui veulent apprendre et décider eux-mêmes |
| **Gestion conseillée** | Vous, après conseil | Ceux qui veulent être accompagnés |
| **Gestion sous mandat** | La SGI, dans le cadre du mandat | Ceux qui manquent de temps et acceptent de déléguer |

> **À retenir**
> La SGI est un partenaire réglementé, agréé et contrôlé. Elle exécute, conserve et informe ; elle ne garantit jamais la performance des actions.$academie$, 3, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-sgi-et-opcvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Vérifier un agrément', 'verifier-un-agrement', $academie$Dans l'UMOA, les professionnels qui interviennent auprès des épargnants sur le marché financier doivent être **agréés par l'AMF-UMOA**. Vérifier l'agrément est le premier réflexe de protection.

## Les principaux acteurs agréés

- **Les SGI** : négociation et tenue de compte.
- **Les SGO** (Sociétés de Gestion d'OPCVM) : gestion des fonds collectifs.
- **Les banques teneurs de compte et conservateurs** : conservation de titres pour leurs clients.
- **Les conseillers en investissement** : conseil aux investisseurs.
- **Les apporteurs d'affaires et démarcheurs** : mise en relation, pour le compte d'un intermédiaire agréé.
- D'autres catégories, comme les agences de notation ou les sociétés de gestion de patrimoine.

## Comment vérifier

1. Notez le **nom exact** et la forme juridique de la société qui vous sollicite.
2. Consultez la liste officielle : la rubrique **Actualités › Acteurs agréés** de BRVM PILOT reprend la liste publiée par l'AMF-UMOA, et le site **amf-umoa.org** propose un outil de vérification.
3. Vérifiez que le **type d'agrément** correspond à l'activité proposée : un apporteur d'affaires ne peut pas tenir votre compte, par exemple.
4. Contactez la société par ses **coordonnées officielles** (siège, téléphone publié), pas par le numéro qui vous a contacté.

## Les pièges de l'usurpation

Des escrocs utilisent parfois le nom d'une société réellement agréée. Le nom figure bien sur la liste… mais ce n'est pas elle qui vous contacte. D'où l'importance de recontacter la société par ses canaux officiels avant tout versement.

> **Exemple fictif**
> Un message propose d'ouvrir un compte chez « Omega Capital SGI » avec un dépôt sur un numéro mobile. Vous vérifiez la liste : une société de ce nom existe. Vous appelez le standard officiel indiqué sur la liste : la société confirme qu'elle n'utilise jamais de numéro mobile personnel. C'était une usurpation.

> **Attention**
> La liste de BRVM PILOT est une reprise de l'information publiée par l'AMF-UMOA et peut avoir un décalage de mise à jour. En cas de doute, la source officielle fait foi.

> **À retenir**
> Nom exact, type d'agrément, coordonnées officielles : trois vérifications avant de confier le moindre franc.$academie$, 3, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-sgi-et-opcvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Comprendre les frais', 'les-frais', $academie$Les frais semblent petits sur une opération, mais ils se répètent et s'accumulent. Sur 10 ou 20 ans, ils peuvent représenter une part importante de votre rendement. Les comprendre permet de les maîtriser.

## Les frais liés au compte

- **Frais d'ouverture** du compte.
- **Frais de tenue de compte**, souvent annuels.
- **Droits de garde** : un pourcentage de la valeur des titres conservés ou un forfait.

## Les frais liés aux opérations

- **Commission de courtage** de la SGI, souvent un pourcentage du montant de l'ordre, parfois avec un minimum.
- **Frais de marché** perçus pour le fonctionnement du marché (bourse, dépositaire, régulateur), et les taxes éventuelles.

## Les frais liés aux revenus

- Frais éventuels sur l'**encaissement des dividendes et coupons**.

## Les frais des OPCVM

- **Droits d'entrée** (frais de souscription) et parfois **droits de sortie**.
- **Frais de gestion** annuels, prélevés directement sur la valeur du fonds.

> **Exemple fictif : l'effet des frais sur un aller-retour**
> Vous achetez pour 200 000 FCFA d'actions puis les revendez au même prix. Si les frais totaux sont de 1,5 % à l'achat et 1,5 % à la vente dans cet exemple, l'aller-retour vous coûte environ 6 000 FCFA, soit 3 % de votre mise. Le cours doit progresser d'environ 3 % rien que pour couvrir les frais.

## Comment réduire l'impact des frais

1. **Comparer** les grilles tarifaires écrites de plusieurs SGI.
2. **Éviter les allers-retours** fréquents : l'investissement de long terme réduit naturellement les frais.
3. **Regrouper** ses achats pour limiter l'effet des minimums par ordre.
4. **Vérifier** chaque avis d'opéré et chaque relevé.

> **À retenir**
> Demandez toujours la grille tarifaire **par écrit**, calculez le coût d'un aller-retour, et privilégiez une stratégie qui limite les transactions inutiles.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-sgi-et-opcvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les OPCVM : SICAV et FCP', 'les-opcvm-sicav-et-fcp', $academie$Un **OPCVM** (Organisme de Placement Collectif en Valeurs Mobilières) rassemble l'épargne de nombreux investisseurs pour l'investir dans un portefeuille de titres, géré par des professionnels. C'est une solution simple pour diversifier, même avec de petits montants.

## Les deux formes

| Forme | Nature juridique | Ce que vous détenez |
|---|---|---|
| **SICAV** (Société d'Investissement à Capital Variable) | Une société | Des actions de la SICAV, avec droit de vote |
| **FCP** (Fonds Commun de Placement) | Une copropriété de titres, sans personnalité juridique | Des parts du fonds |

Pour l'épargnant, le fonctionnement est très proche : on souscrit et on rachète des parts ou actions à la **valeur liquidative**.

## Les acteurs d'un OPCVM

- **La société de gestion (SGO)** : elle décide des investissements selon la politique du fonds.
- **Le dépositaire** : souvent une banque, il conserve les actifs du fonds et contrôle la régularité des opérations.
- **Le commissaire aux comptes** : il certifie les comptes du fonds.
- **L'AMF-UMOA** : elle agrée l'OPCVM et contrôle son fonctionnement.

## Les grandes catégories

- **Fonds monétaires** : placements à très court terme, faible risque, faible rendement.
- **Fonds obligataires** : principalement des obligations ; revenus plus réguliers.
- **Fonds actions** : principalement des actions ; potentiel de croissance et variations plus fortes.
- **Fonds diversifiés** : un mélange d'actions, d'obligations et de liquidités.

## Les avantages

- **Diversification** immédiate, même avec une petite somme.
- **Gestion professionnelle** et suivi permanent.
- **Simplicité** : un seul placement à suivre.

## Les limites

- Des **frais** de gestion qui réduisent la performance chaque année.
- Une **valeur non garantie** : elle suit les actifs du fonds.
- Moins de contrôle sur le choix des titres.

> **À retenir**
> Un OPCVM, c'est investir en groupe avec un gérant professionnel. Lisez toujours le document d'information du fonds avant de souscrire.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-sgi-et-opcvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'La valeur liquidative et la performance d''un OPCVM', 'valeur-liquidative', $academie$Le prix d'une part d'OPCVM ne résulte pas d'un carnet d'ordres comme pour une action : il est calculé régulièrement par le gestionnaire. C'est la **valeur liquidative (VL)**.

## Le calcul

**Valeur liquidative = (valeur des actifs du fonds − dettes et frais du fonds) ÷ nombre de parts.**

> **Exemple fictif**
> Le fonds Kappa Diversifié détient des titres et des liquidités pour 5 200 millions de FCFA et doit 50 millions de frais. Il compte 500 000 parts. VL = (5 200 − 50) millions ÷ 500 000 = **10 300 FCFA** par part.

## Souscrire et racheter

- Vous **souscrivez** à la prochaine VL calculée, augmentée d'éventuels droits d'entrée.
- Vous **demandez le rachat** à la prochaine VL calculée, diminuée d'éventuels droits de sortie.
- La fréquence de calcul (quotidienne, hebdomadaire…) et les délais sont précisés dans le document d'information.

## Mesurer la performance

Performance = (VL de fin − VL de début) ÷ VL de début, pour un fonds qui **capitalise** ses revenus. Si le fonds **distribue** ses revenus, il faut ajouter les sommes distribuées.

> **Exemple fictif**
> VL au 1er janvier : 10 000 FCFA. VL au 31 décembre : 10 650 FCFA. Le fonds capitalise ses revenus. Performance annuelle : 650 ÷ 10 000 = **6,5 %**, nette des frais de gestion, mais avant vos éventuels droits d'entrée et de sortie.

## Capitalisation ou distribution ?

- Un fonds **de capitalisation** réinvestit automatiquement les dividendes et coupons qu'il reçoit : la VL en profite.
- Un fonds **de distribution** reverse périodiquement tout ou partie de ces revenus aux porteurs.

Votre choix dépend de votre objectif : constituer un capital ou recevoir un revenu.

> **À retenir**
> La VL est le « prix » d'une part. Pour comparer des fonds, regardez la performance sur plusieurs années, à catégorie égale, et tenez compte des frais d'entrée et de sortie.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-sgi-et-opcvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Choisir un OPCVM : grille de lecture', 'choisir-un-opcvm', $academie$Tous les OPCVM ne se valent pas, et le meilleur fonds pour un voisin n'est pas forcément le meilleur pour vous. Voici une grille pour faire un choix éclairé.

## 1. L'objectif et la politique d'investissement

Que cherche le fonds ? Revenus réguliers, croissance à long terme, préservation du capital ? Dans quoi investit-il : actions, obligations, titres monétaires ? Cette politique doit correspondre à **votre** objectif et à **votre** horizon.

## 2. Le niveau de risque

Le document d'information indique le profil de risque et l'horizon de placement recommandé. Un fonds actions peut connaître de fortes baisses ; un fonds monétaire varie peu. Ne choisissez pas un fonds dont l'horizon recommandé dépasse le vôtre.

## 3. Les frais

| Frais | Où les trouver | Impact |
|---|---|---|
| Droits d'entrée | Document d'information | Payés une fois à la souscription |
| Frais de gestion | Document d'information, rapports | Chaque année, sur la VL |
| Droits de sortie | Document d'information | Payés au rachat |

Des frais de gestion plus élevés doivent être justifiés par une gestion réellement plus performante sur la durée.

## 4. L'historique

Regardez la performance sur **3 à 5 ans** au moins, comparée à des fonds de la même catégorie. Les performances passées ne préjugent pas des performances futures, mais un fonds régulièrement en retard sur ses semblables mérite des questions.

## 5. La société de gestion et le dépositaire

Vérifiez que la SGO est **agréée** par l'AMF-UMOA, et identifiez le dépositaire. Une société de gestion transparente publie régulièrement ses rapports, sa composition de portefeuille et ses VL.

## 6. La liquidité

À quelle fréquence la VL est-elle calculée ? Sous quel délai l'argent est-il versé après une demande de rachat ? Existe-t-il des conditions particulières ?

> **Exercice**
> Prenez deux OPCVM d'une même catégorie. Remplissez pour chacun : objectif, horizon recommandé, frais d'entrée, frais de gestion, performance sur 3 ans, société de gestion, fréquence de la VL. Le tableau rendra votre choix bien plus clair.

> **À retenir**
> Objectif compatible, risque accepté, frais raisonnables, historique cohérent, acteurs agréés, liquidité adaptée : six critères pour choisir un OPCVM.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-sgi-et-opcvm'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — SGI et OPCVM', 'Dix questions sur les intermédiaires et les placements collectifs.', 70 from public.courses c
where c.slug = 'comprendre-sgi-et-opcvm' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — SGI et OPCVM');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-sgi-et-opcvm' and z.title = 'Évaluation finale — SGI et OPCVM' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-sgi-et-opcvm' and z.title = 'Évaluation finale — SGI et OPCVM' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Qui peut transmettre vos ordres à la BRVM ?', array['N''importe quelle banque', 'Une SGI agréée', 'L''AMF-UMOA', 'Un apporteur d''affaires']::text[], 1, 'Seules les SGI agréées négocient à la BRVM.'),
  (2, 'Dans la gestion sous mandat, qui prend les décisions d''investissement ?', array['Vous, ordre par ordre', 'La SGI, dans le cadre du mandat écrit', 'La BRVM', 'Le dépositaire central']::text[], 1, 'Vous déléguez la gestion selon un mandat.'),
  (3, 'Un message utilise le nom d''une SGI agréée et demande un dépôt sur un numéro mobile. Que faire ?', array['Payer, puisque la SGI est agréée', 'Recontacter la SGI par ses coordonnées officielles avant tout versement', 'Répondre avec ses codes d''accès', 'Transférer le message à ses amis']::text[], 1, 'Les escrocs usurpent parfois le nom de sociétés réellement agréées.'),
  (4, 'Un aller-retour de 200 000 FCFA avec 1,5 % de frais à l''achat et à la vente coûte environ…', array['1 500 FCFA', '3 000 FCFA', '6 000 FCFA', '30 000 FCFA']::text[], 2, '3 000 FCFA à l''achat + 3 000 FCFA à la vente.'),
  (5, 'Quelle est la différence principale entre une SICAV et un FCP ?', array['La SICAV est réservée aux banques', 'La SICAV est une société, le FCP une copropriété sans personnalité juridique', 'Le FCP ne contient que des actions', 'Il n''y a aucune différence']::text[], 1, 'Le fonctionnement pour l''épargnant est proche, la nature juridique diffère.'),
  (6, 'Qui conserve les actifs d''un OPCVM ?', array['Le gérant lui-même', 'Le dépositaire', 'Les porteurs de parts', 'La BRVM']::text[], 1, 'Le dépositaire conserve les actifs et contrôle la régularité des opérations.'),
  (7, 'Actifs 5 200 millions, dettes 50 millions, 500 000 parts. Quelle est la VL ?', array['10 400 FCFA', '10 300 FCFA', '5 150 FCFA', '1 030 FCFA']::text[], 1, '(5 200 − 50) millions ÷ 500 000 = 10 300 FCFA.'),
  (8, 'Un fonds de capitalisation…', array['Verse tous ses revenus chaque mois', 'Réinvestit automatiquement les revenus qu''il reçoit', 'Ne détient que des liquidités', 'Garantit le capital']::text[], 1, 'Les revenus réinvestis profitent à la valeur liquidative.'),
  (9, 'Pourquoi comparer un OPCVM à des fonds de la même catégorie ?', array['Parce que c''est obligatoire', 'Parce qu''un fonds actions et un fonds monétaire n''ont pas le même risque ni le même rendement attendu', 'Parce que tous les fonds ont la même performance', 'Pour choisir la VL la plus basse']::text[], 1, 'Une comparaison n''a de sens qu''entre fonds comparables.'),
  (10, 'La valeur d''un OPCVM actions est-elle garantie ?', array['Oui, toujours', 'Oui, par la BRVM', 'Non, elle suit la valeur des actifs détenus', 'Oui, après un an']::text[], 2, 'Sauf garantie expresse mentionnée dans le document d''information, la valeur n''est pas garantie.')
) as v(position, question, options, correct, explanation);

-- Comprendre les obligations
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('comprendre_obligations', 'Comprendre les obligations', 'comprendre-les-obligations', 'Ce qu''est une obligation, coupon, taux et prix, rendement actuariel, emprunts obligataires par appel public à l''épargne, titres publics de l''UMOA et risques des obligations.', 'intermediaire', 10, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-les-obligations'), 1, 'Les bases');
select pg_temp.academie_module((select id from public.courses where slug = 'comprendre-les-obligations'), 2, 'La dette dans l''UEMOA');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Qu''est-ce qu''une obligation ?', 'quest-ce-quune-obligation', $academie$Une **obligation** est un titre de créance : en l'achetant, vous **prêtez** de l'argent à un émetteur (un État, une collectivité, une institution ou une entreprise), qui s'engage à vous verser des intérêts et à vous rembourser selon un calendrier fixé à l'avance.

## Les caractéristiques d'une obligation

| Élément | Définition |
|---|---|
| **Émetteur** | Celui qui emprunte |
| **Valeur nominale** | Le montant de référence d'un titre (par exemple 10 000 FCFA) |
| **Taux de coupon** | Le taux d'intérêt annuel appliqué à la valeur nominale |
| **Coupon** | Les intérêts versés, en FCFA, à chaque échéance |
| **Maturité** | La durée de l'emprunt (par exemple 5, 7 ou 10 ans) |
| **Modalités de remboursement** | En une fois à l'échéance, ou par tranches (amortissement) |
| **Garanties éventuelles** | Sûretés ou garanties apportées par un tiers |

> **Exemple fictif**
> L'État fictif de Sahelia émet un emprunt de 7 ans, valeur nominale 10 000 FCFA, taux de coupon 6,5 %. Chaque année, un titre rapporte 650 FCFA d'intérêts. Pour 100 titres (1 000 000 FCFA), vous recevez 65 000 FCFA par an, avant fiscalité éventuelle.

## In fine ou amortissable ?

- **In fine** : tout le capital est remboursé à l'échéance ; les coupons sont calculés chaque année sur la totalité du nominal.
- **Amortissable** : le capital est remboursé par tranches, souvent après une période de **différé**. Les coupons diminuent au fil des remboursements, puisqu'ils sont calculés sur le capital restant dû.

Beaucoup d'emprunts de la région sont amortissables : l'investisseur récupère une partie de son capital chaque année, qu'il peut réinvestir. Lisez le tableau d'amortissement dans la note d'information.

## Action ou obligation : la différence essentielle

| | Action | Obligation |
|---|---|---|
| Vous êtes | Propriétaire | Prêteur |
| Revenu | Dividende variable, non garanti | Coupon fixé au contrat |
| Remboursement | Aucun : il faut revendre | Prévu au calendrier |
| En cas de faillite | Payé en dernier | Payé avant les actionnaires |
| Potentiel de gain | Illimité en théorie | Limité aux coupons et au remboursement |

> **À retenir**
> L'obligation offre des revenus plus prévisibles que l'action, mais son rendement est limité et elle n'est pas sans risque : tout dépend de la capacité de l'émetteur à payer.$academie$, 4, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-obligations'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Coupon, taux et prix : la relation inverse', 'coupon-taux-et-prix', $academie$Une obligation cotée peut être revendue avant son échéance. Son prix varie alors, et une règle fondamentale s'applique : **quand les taux d'intérêt du marché montent, le prix des obligations existantes baisse, et inversement**.

## Pourquoi ?

Imaginez que vous détenez une obligation qui rapporte 6 % par an. Si de nouvelles obligations de même qualité sont émises à 7 %, personne n'acceptera de vous acheter la vôtre au même prix : elle rapporte moins. Pour la vendre, vous devrez baisser son prix jusqu'à ce que son rendement devienne comparable.

> **Exemple fictif**
> Votre obligation : nominal 10 000 FCFA, coupon 600 FCFA (6 %), remboursement dans 4 ans. Les nouvelles émissions comparables rapportent désormais 7 %. Le prix de votre obligation sur le marché baisse, autour de 9 660 FCFA, pour qu'un acheteur obtienne environ 7 % par an en tenant compte des coupons et du remboursement à 10 000 FCFA.

## La sensibilité

Plus l'échéance est lointaine, plus le prix d'une obligation réagit aux variations de taux. Une obligation qui arrive à échéance dans un an varie très peu ; une obligation à dix ans varie beaucoup plus. Cette réaction s'appelle la **sensibilité** (ou duration).

## Le prix : en pourcentage ou en FCFA

Le prix d'une obligation est souvent exprimé en **pourcentage de la valeur nominale** (par exemple 98 % signifie 9 800 FCFA pour un nominal de 10 000 FCFA) ou directement en FCFA par titre. Vérifiez la convention utilisée par la cote et par votre SGI.

## Le coupon couru

Entre deux dates de paiement, les intérêts s'accumulent jour après jour : c'est le **coupon couru**. Lors d'une vente en cours d'année, l'acheteur paie en général au vendeur la part des intérêts courus depuis le dernier paiement. Votre SGI vous indiquera comment il est calculé et affiché.

## Si vous gardez jusqu'à l'échéance

Si l'émetteur honore ses engagements, les variations de prix en cours de route ne vous affectent pas : vous recevez tous les coupons prévus et le remboursement du capital. Le risque de taux concerne surtout ceux qui doivent **vendre avant l'échéance**.

> **À retenir**
> Taux du marché en hausse = prix des obligations existantes en baisse. Plus l'échéance est lointaine, plus l'effet est fort.$academie$, 3, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-obligations'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Le rendement actuariel expliqué simplement', 'rendement-actuariel', $academie$Le **taux de coupon** ne suffit pas à mesurer ce que rapporte une obligation achetée sur le marché, car vous ne la payez pas forcément à sa valeur nominale. Le **rendement actuariel** (ou rendement à l'échéance) tient compte du prix payé, des coupons et du remboursement.

## Une approximation pratique

Le calcul exact demande une calculatrice financière, mais une formule approchée donne un bon ordre de grandeur :

**Rendement ≈ [coupon annuel + (valeur de remboursement − prix payé) ÷ années restantes] ÷ [(valeur de remboursement + prix payé) ÷ 2]**

> **Exemple fictif**
> Obligation in fine : nominal 10 000 FCFA, coupon 650 FCFA (6,5 %), 5 ans restants. Vous l'achetez 9 800 FCFA.
> - Gain sur le capital étalé par an : (10 000 − 9 800) ÷ 5 = 40 FCFA.
> - Revenu annuel moyen : 650 + 40 = 690 FCFA.
> - Capital moyen investi : (10 000 + 9 800) ÷ 2 = 9 900 FCFA.
> - Rendement approché : 690 ÷ 9 900 ≈ **6,97 %**.
> Acheté en dessous du nominal, le titre rapporte un peu plus que son taux de coupon.

## Au-dessus, au pair, en dessous

| Prix payé | Rendement par rapport au coupon |
|---|---|
| En dessous du nominal (décote) | Rendement supérieur au taux de coupon |
| Au nominal (au pair) | Rendement égal au taux de coupon |
| Au-dessus du nominal (prime) | Rendement inférieur au taux de coupon |

## Le rendement net

N'oubliez pas les **frais** d'achat et la **fiscalité** éventuelle des intérêts, qui réduisent le rendement réellement perçu. Certains emprunts publics bénéficient de régimes fiscaux particuliers : la note d'information le précise.

## Comparer avec les actions

Le rendement actuariel d'une obligation d'État de la région donne une référence utile : une action risquée devrait offrir, sur le long terme, un rendement attendu **supérieur**, pour rémunérer son risque. C'est la logique du « rendement exigé » utilisé dans le cours « Analyser une entreprise ».

> **À retenir**
> Le rendement actuariel combine coupons, prix payé et remboursement. C'est lui, et non le seul taux de coupon, qu'il faut comparer entre obligations.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'comprendre-les-obligations'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les emprunts obligataires par appel public à l''épargne', 'emprunts-obligataires-par-ape', $academie$Dans l'UEMOA, États, institutions et entreprises lèvent régulièrement des fonds auprès du public par des **emprunts obligataires par appel public à l'épargne (APE)**. Ces emprunts sont ensuite cotés à la BRVM.

## Le déroulement

1. L'émetteur choisit un **arrangeur** (souvent une SGI) et prépare l'opération.
2. Une **note d'information** est soumise au **visa de l'AMF-UMOA**.
3. La **période de souscription** est ouverte : les investisseurs souscrivent auprès des SGI membres du syndicat de placement.
4. Les titres sont **admis à la cote** de la BRVM et peuvent ensuite être échangés.

## Ce que dit la note d'information

- Le **montant** de l'emprunt et l'**utilisation des fonds**.
- Le **taux**, la **maturité**, le **différé** éventuel et le **tableau d'amortissement**.
- Les **garanties** éventuelles.
- Le **régime fiscal** des intérêts.
- La présentation de l'**émetteur** : finances publiques pour un État, comptes pour une entreprise.
- Les **facteurs de risque**.

## La notation

Certains émetteurs sont **notés** par des agences de notation agréées, qui donnent une opinion sur leur capacité à rembourser. Une bonne note signale un risque de crédit plus faible ; elle n'est pas une garantie. Les notations publiées apparaissent dans les publications de la BRVM, que BRVM PILOT reprend dans la rubrique Actualités (« Notation financière »).

## Les sukuk

Des États de la région ont aussi émis des **sukuk**, des titres conformes aux principes de la finance islamique : au lieu d'intérêts, les porteurs reçoivent une rémunération liée à des actifs ou à des projets sous-jacents. Leur fonctionnement est décrit dans leur propre document d'information.

> **Exemple d'usage**
> Lors d'une nouvelle émission, comparez son rendement à celui d'emprunts comparables déjà cotés (même type d'émetteur, durée proche). Lisez la note d'information, notamment le tableau d'amortissement : il vous dira combien de capital vous récupérerez chaque année.

> **À retenir**
> Un emprunt par APE se juge sur la qualité de l'émetteur, le rendement, la durée, le calendrier de remboursement et les garanties. La note d'information visée par l'AMF-UMOA est le document de référence.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-les-obligations'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les titres publics de l''UMOA', 'titres-publics-umoa', $academie$Les États de l'UMOA financent une grande partie de leurs besoins par l'émission de **titres publics**. Comprendre ce marché aide à lire l'environnement des taux de la région.

## Deux grands circuits

1. **Les emprunts par appel public à l'épargne**, ouverts aux particuliers, souscrits auprès des SGI et cotés à la BRVM (voir la leçon précédente).
2. **Les adjudications sur le marché des titres publics**, organisées régulièrement avec l'appui de l'agence **UMOA-Titres** et de la BCEAO. Les États y émettent des **bons du Trésor** (court terme) et des **obligations du Trésor** (moyen et long terme). Les participants directs sont principalement les **banques** et des intermédiaires spécialisés.

## Comment les particuliers y accèdent

- Directement, via les **emprunts par APE** ouverts au public.
- Indirectement, via des **OPCVM obligataires ou monétaires** qui investissent dans ces titres.
- Selon les cas et les intermédiaires, par l'intermédiaire de sa **banque** ou de sa **SGI** pour certaines émissions : renseignez-vous auprès d'eux.

## Pourquoi c'est utile de suivre ces taux

Les taux auxquels les États empruntent servent de **référence** pour toute l'économie : ils influencent les taux des crédits bancaires, le rendement des obligations d'entreprises et le rendement que les investisseurs exigent des actions. Une hausse générale des taux rend les nouveaux placements obligataires plus rémunérateurs et peut peser sur le prix des obligations existantes et sur les cours des actions.

## Le risque souverain

Un État peut, lui aussi, rencontrer des difficultés de paiement. La qualité d'un emprunt d'État dépend de la situation de ses finances publiques, de son économie et de son contexte politique. Diversifier entre plusieurs émetteurs publics réduit ce risque.

> **Attention**
> « Titre d'État » ne veut pas dire « risque nul ». Lisez la note d'information et suivez l'actualité économique des pays émetteurs.

> **À retenir**
> Les États de l'UMOA empruntent par adjudication (surtout auprès des banques) et par appel public à l'épargne (ouvert à tous). Leurs taux sont la référence de tout le marché.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-les-obligations'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les risques d''une obligation', 'risques-des-obligations', $academie$Les obligations sont souvent présentées comme des placements « sûrs ». Elles sont généralement moins risquées que les actions, mais elles comportent des **risques spécifiques** qu'il faut connaître.

## 1. Le risque de crédit

L'émetteur peut payer en retard, ou ne pas payer ses coupons ou son capital. C'est le risque principal. Il dépend de sa santé financière, de ses garanties et du contexte. Une notation, quand elle existe, aide à l'apprécier.

## 2. Le risque de taux

Si les taux montent, le prix de votre obligation baisse. Ce risque ne se matérialise que si vous **vendez avant l'échéance**.

## 3. Le risque de liquidité

Sur le marché secondaire, certaines obligations s'échangent rarement. Revendre avant l'échéance peut prendre du temps ou obliger à accepter un prix plus bas.

## 4. Le risque de réinvestissement

Quand vous recevez un coupon ou un remboursement partiel, vous devez réinvestir cet argent. Si les taux ont baissé entre-temps, vous le réinvestirez à un rendement plus faible.

## 5. Le risque d'inflation

Le coupon est fixe : si l'inflation augmente fortement, le pouvoir d'achat des intérêts et du capital remboursé diminue.

## 6. Le risque de remboursement anticipé

Certains emprunts permettent à l'émetteur de rembourser plus tôt que prévu, notamment si les taux baissent. Vous récupérez alors votre capital au moment où il est plus difficile de le replacer aussi bien.

> **Exemple fictif : construire une échelle d'obligations**
> Plutôt que de placer 3 000 000 FCFA sur un seul emprunt à 7 ans, Adjoa répartit son placement sur trois émetteurs et trois échéances (3, 5 et 7 ans). Elle réduit le risque de crédit (plusieurs émetteurs), le risque de taux (échéances variées) et le risque de réinvestissement (l'argent revient à différentes dates).

## La grille de vérification

1. Qui est l'émetteur et quelle est sa solidité ?
2. Quel est le rendement actuariel, frais et fiscalité compris ?
3. Quel est le calendrier de remboursement ?
4. Existe-t-il des garanties ou une notation ?
5. Pourrai-je garder le titre jusqu'à l'échéance ?

> **À retenir**
> Une obligation n'est pas sans risque. Diversifiez entre émetteurs et échéances, et n'investissez que l'argent que vous pouvez immobiliser jusqu'aux dates de remboursement.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'comprendre-les-obligations'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Comprendre les obligations', 'Dix questions sur les obligations et la dette dans l''UEMOA.', 70 from public.courses c
where c.slug = 'comprendre-les-obligations' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Comprendre les obligations');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-les-obligations' and z.title = 'Évaluation finale — Comprendre les obligations' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'comprendre-les-obligations' and z.title = 'Évaluation finale — Comprendre les obligations' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'En achetant une obligation, vous devenez…', array['Propriétaire de l''entreprise', 'Prêteur de l''émetteur', 'Client de la BRVM', 'Actionnaire de l''État']::text[], 1, 'L''obligation est un titre de créance.'),
  (2, 'Nominal 10 000 FCFA, taux de coupon 6,5 %. Quel est le coupon annuel ?', array['65 FCFA', '650 FCFA', '6 500 FCFA', '1 650 FCFA']::text[], 1, '10 000 × 6,5 % = 650 FCFA.'),
  (3, 'Dans une obligation amortissable…', array['Tout le capital est remboursé à la fin', 'Le capital est remboursé par tranches, souvent après un différé', 'Aucun coupon n''est versé', 'Le capital n''est jamais remboursé']::text[], 1, 'Les coupons diminuent au fil des remboursements.'),
  (4, 'Les taux d''intérêt du marché montent. Que devient le prix des obligations existantes ?', array['Il monte', 'Il baisse', 'Il ne change pas', 'Il double']::text[], 1, 'Les obligations existantes rapportent moins que les nouvelles : leur prix baisse.'),
  (5, 'Quelle obligation réagit le plus aux variations de taux ?', array['Celle qui arrive à échéance dans un mois', 'Celle dont l''échéance est la plus lointaine', 'Toutes réagissent de la même façon', 'Aucune ne réagit']::text[], 1, 'La sensibilité augmente avec la durée restante.'),
  (6, 'Une obligation achetée en dessous de son nominal offre un rendement actuariel…', array['Inférieur au taux de coupon', 'Supérieur au taux de coupon', 'Égal au taux de coupon', 'Nul']::text[], 1, 'Le gain sur le capital à l''échéance s''ajoute aux coupons.'),
  (7, 'Quel document décrit un emprunt obligataire par appel public à l''épargne ?', array['Le Bulletin Officiel de la Cote', 'La note d''information visée par l''AMF-UMOA', 'L''avis d''opéré', 'Le rapport de gestion d''une autre société']::text[], 1, 'La note d''information décrit l''émetteur, les conditions et les risques.'),
  (8, 'Qui participe principalement aux adjudications de titres publics de l''UMOA ?', array['Uniquement les particuliers', 'Principalement les banques et des intermédiaires spécialisés', 'Uniquement la BRVM', 'Les sociétés cotées']::text[], 1, 'Les particuliers y accèdent surtout via les emprunts par APE et les OPCVM.'),
  (9, 'Le risque de réinvestissement, c''est…', array['Le risque que l''émetteur fasse faillite', 'Le risque de devoir replacer coupons et remboursements à un taux plus faible', 'Le risque de payer trop de frais', 'Le risque de change']::text[], 1, 'Il apparaît quand les taux ont baissé au moment de réinvestir.'),
  (10, 'Pourquoi construire une « échelle » d''obligations ?', array['Pour payer plus de frais', 'Pour répartir les risques entre émetteurs et échéances', 'Pour obtenir un coupon garanti plus élevé', 'Pour éviter de lire les notes d''information']::text[], 1, 'Plusieurs émetteurs et échéances réduisent les risques de crédit, de taux et de réinvestissement.')
) as v(position, question, options, correct, explanation);

-- Psychologie de l'investisseur
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('psychologie_investisseur', 'Psychologie de l''investisseur', 'psychologie-de-linvestisseur', 'Pourquoi nous nous trompons avec l''argent, les biais les plus coûteux, le cycle peur et avidité, décider avec une liste de contrôle, la patience, et se protéger des rumeurs et des réseaux sociaux.', 'debutant', 11, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'psychologie-de-linvestisseur'), 1, 'Le cerveau face à l''argent');
select pg_temp.academie_module((select id from public.courses where slug = 'psychologie-de-linvestisseur'), 2, 'Construire sa discipline');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Pourquoi nous nous trompons avec l''argent', 'pourquoi-nous-nous-trompons', $academie$Connaître la finance ne suffit pas pour bien investir. Des personnes très instruites prennent de mauvaises décisions financières, et des personnes aux connaissances modestes réussissent très bien sur le long terme. La différence se joue souvent dans le **comportement**.

## Un cerveau fait pour survivre, pas pour investir

Notre cerveau a été façonné pour réagir vite aux dangers immédiats. Face à une perte d'argent, il réagit comme face à une menace : envie de fuir, de « faire quelque chose ». Or en bourse, l'action réflexe est souvent la mauvaise.

Les recherches en **économie comportementale** ont montré que nous ne sommes pas des calculateurs parfaitement rationnels : nous utilisons des raccourcis mentaux, utiles dans la vie quotidienne, mais trompeurs face aux marchés financiers.

## Deux façons de penser

- **La pensée rapide** : intuitive, automatique, émotionnelle. Elle décide en une seconde.
- **La pensée lente** : réfléchie, analytique, fatigante. Elle demande un effort.

La plupart des erreurs d'investissement viennent de décisions prises avec la pensée rapide alors qu'elles méritaient la pensée lente.

## L'asymétrie entre gains et pertes

Pour la plupart des gens, **perdre** une somme fait davantage souffrir que **gagner** la même somme ne fait plaisir. Cette « aversion aux pertes » explique pourquoi on vend parfois dans la panique, ou pourquoi on refuse de reconnaître une erreur en gardant indéfiniment une action perdante.

> **Exemple fictif**
> Kader voit son portefeuille passer de 1 000 000 à 900 000 FCFA. Il dort mal pendant une semaine. Un an plus tôt, quand il était passé de 900 000 à 1 000 000 FCFA, il s'en était à peine réjoui. Même montant, émotions très différentes.

## La bonne nouvelle

On ne supprime pas ses émotions, mais on peut **organiser** ses décisions pour qu'elles pèsent moins : règles écrites, plans automatiques, délais de réflexion, listes de contrôle. C'est l'objet de ce cours.

> **À retenir**
> Le principal adversaire de l'investisseur n'est pas le marché : ce sont ses propres réflexes. Les reconnaître est la première étape pour les maîtriser.$academie$, 3, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'psychologie-de-linvestisseur'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les biais les plus coûteux', 'les-biais-cognitifs', $academie$Un **biais cognitif** est une erreur de raisonnement systématique. Voici ceux qui coûtent le plus cher aux investisseurs, avec un antidote pour chacun.

## 1. L'excès de confiance

Nous surestimons nos connaissances et notre capacité à prévoir. Conséquence : trop de transactions, des positions trop concentrées.
**Antidote** : plafonds par ligne, journal d'investisseur pour confronter ses prévisions à la réalité.

## 2. Le biais de confirmation

Nous cherchons les informations qui confirment notre opinion et ignorons celles qui la contredisent.
**Antidote** : pour chaque investissement, écrire trois raisons pour lesquelles il pourrait mal tourner.

## 3. L'ancrage

Nous restons accrochés à un chiffre de référence, souvent notre prix d'achat ou un ancien plus haut. « Je vendrai quand elle reviendra à mon prix d'achat. » Mais le marché ignore votre prix d'achat.
**Antidote** : se demander « si je n'avais pas cette action, l'achèterais-je aujourd'hui à ce prix ? ».

## 4. L'effet de disposition

Nous avons tendance à vendre trop tôt les actions gagnantes (pour « sécuriser ») et à garder trop longtemps les perdantes (pour ne pas « matérialiser » la perte).
**Antidote** : juger chaque ligne sur la qualité de l'entreprise, pas sur la plus-value ou la moins-value affichée.

## 5. Le mimétisme

Nous faisons ce que fait la foule : acheter quand tout le monde achète, vendre quand tout le monde vend.
**Antidote** : plan d'investissement programmé et rééquilibrage selon des règles décidées à l'avance.

## 6. Le biais de récence

Nous croyons que ce qui vient de se passer va continuer : une action qui a monté trois mois de suite « va continuer de monter ».
**Antidote** : regarder les résultats de l'entreprise sur cinq ans plutôt que l'évolution du cours sur trois mois.

## 7. La comptabilité mentale

Nous traitons l'argent différemment selon son origine : un dividende ou une prime est dépensé plus facilement qu'un salaire, l'argent « gagné en bourse » est risqué plus volontiers.
**Antidote** : se rappeler qu'un franc reste un franc, quelle que soit son origine.

| Biais | Phrase typique |
|---|---|
| Excès de confiance | « Je sais que cette action va monter. » |
| Confirmation | « Tous les articles que j'ai lus disent que c'est bien. » |
| Ancrage | « J'attends qu'elle revienne à mon prix d'achat. » |
| Disposition | « Je vends celle qui a gagné, je garde celle qui a perdu. » |
| Mimétisme | « Tout le monde en achète dans le groupe. » |
| Récence | « Elle a monté trois mois de suite, ça va continuer. » |

> **Exercice**
> Relisez vos trois dernières décisions financières. Repérez-vous l'un de ces biais ? Notez-le dans votre journal d'investisseur.

> **À retenir**
> Nommer un biais, c'est déjà lui retirer une partie de son pouvoir. Chaque biais a un antidote : une règle, une question, une habitude.$academie$, 4, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'psychologie-de-linvestisseur'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Peur et avidité : le cycle des émotions', 'peur-et-avidite', $academie$Les marchés financiers alternent des phases d'optimisme et de pessimisme. Les émotions des investisseurs suivent un cycle qui pousse, trop souvent, à **acheter cher et vendre bon marché**.

## Le cycle typique

1. **Optimisme** : les cours montent, on se sent intelligent.
2. **Enthousiasme** : on en parle partout, on investit davantage.
3. **Euphorie** : « cette fois, c'est différent », on emprunte, on concentre. C'est souvent le point de risque maximal.
4. **Inquiétude** : les premières baisses, on se rassure.
5. **Peur** : la baisse s'accélère.
6. **Panique** : on vend tout pour « arrêter de perdre ». C'est souvent le point où les prix sont les plus attractifs.
7. **Découragement** : on se jure de ne plus jamais investir.
8. **Espoir** : les cours remontent lentement, sans nous.

## Pourquoi c'est coûteux

Celui qui suit ses émotions achète pendant l'euphorie (prix élevés) et vend pendant la panique (prix bas) : il fait exactement l'inverse de ce qui crée de la richesse.

> **Exemple fictif**
> Deux investisseurs placent chacun 100 000 FCFA par mois pendant cinq ans. Le premier suit son plan sans interruption. Le second arrête d'investir et vend tout pendant une baisse, puis réinvestit seulement après la remontée. À la fin, le premier a accumulé davantage de titres, achetés en partie à bas prix ; le second a vendu bas et racheté plus haut.

## Reconnaître les signaux d'euphorie

- Tout le monde autour de vous parle de bourse, même ceux qui n'y connaissent rien.
- On entend « on ne peut pas perdre ».
- Des personnes empruntent pour investir.
- Les promesses de gains rapides se multiplient.

## Reconnaître les signaux de panique

- Les titres des médias annoncent la catastrophe.
- Votre premier réflexe est de tout vendre.
- Vous ne voulez plus entendre parler de bourse.

> **À retenir**
> Quand l'euphorie vous gagne, ralentissez ; quand la panique vous gagne, relisez vos règles. Votre plan, écrit à froid, est votre meilleur guide dans la tempête.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'psychologie-de-linvestisseur'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Décider avec une liste de contrôle', 'decider-avec-une-liste', $academie$Les pilotes d'avion et les chirurgiens utilisent des **listes de contrôle** pour éviter les erreurs, même quand ils sont expérimentés. L'investisseur peut faire de même.

## La liste avant un achat

1. Est-ce que je comprends comment cette entreprise gagne de l'argent ?
2. Ai-je lu le dernier rapport annuel et les derniers communiqués officiels ?
3. Les bénéfices sont-ils réguliers sur plusieurs années ?
4. L'endettement est-il raisonnable ?
5. Le prix me paraît-il raisonnable au regard des bénéfices et des dividendes ?
6. Cet achat respecte-t-il mes plafonds par ligne et par secteur ?
7. Le titre est-il suffisamment échangé pour la quantité que je veux acheter ?
8. Ai-je écrit trois raisons pour lesquelles cet investissement pourrait mal tourner ?
9. Est-ce que j'achète à cause d'une rumeur ou d'une pression du moment ?
10. L'argent investi est-il disponible pour au moins cinq ans ?

Si vous répondez « non » à l'une des questions 1 à 8 ou 10, ou « oui » à la question 9, **attendez**.

## La liste avant une vente

1. Ma situation personnelle a-t-elle changé ?
2. L'entreprise s'est-elle durablement dégradée (résultats, dette, gouvernance) ?
3. La ligne dépasse-t-elle mon plafond ?
4. Est-ce que je vends parce que j'ai peur, ou parce que j'ai une raison écrite ?
5. Si je n'avais pas cette action, l'achèterais-je aujourd'hui ?

## Le délai de réflexion

Une règle simple et efficace : **48 heures** entre l'idée et l'ordre, sauf pour les achats de votre plan programmé. La plupart des « opportunités à ne pas manquer » perdent leur urgence après deux jours.

> **Exemple fictif**
> Un vendredi, Rose entend parler d'une société « qui va exploser ». Elle remplit sa liste : elle ne connaît pas l'activité, n'a lu aucun document et achète à cause d'une rumeur. Elle attend. Le mardi suivant, elle a lu le rapport annuel : la société est très endettée. Elle renonce.

> **À retenir**
> Une liste de contrôle transforme une décision émotionnelle en décision méthodique. Imprimez-la et gardez-la à portée de main.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'psychologie-de-linvestisseur'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Le temps, allié de l''investisseur', 'patience-et-temps', $academie$En bourse, le temps travaille pour ceux qui savent attendre. C'est sans doute l'avantage le plus puissant — et le plus sous-estimé — de l'investisseur particulier.

## Les intérêts composés

Quand les gains et les dividendes sont réinvestis, ils produisent à leur tour des gains. Plus la durée est longue, plus l'effet s'accélère.

> **Exemple fictif : la valeur de commencer tôt**
> Hypothèse de calcul : rendement annuel moyen constant de 8 %, réinvesti. Ce n'est pas une prévision.
> - Aminata investit 50 000 FCFA par mois de 25 à 35 ans (10 ans, 6 000 000 FCFA versés), puis plus rien.
> - Oumar investit 50 000 FCFA par mois de 35 à 60 ans (25 ans, 15 000 000 FCFA versés).
> À 60 ans, dans cette hypothèse, Aminata disposerait d'environ 67 millions de FCFA et Oumar d'environ 48 millions. Aminata a versé deux fois et demie moins, mais son argent a travaillé quinze ans de plus.

## Le bruit et le signal

Au jour le jour, les cours bougent pour mille raisons sans importance : c'est le **bruit**. Sur plusieurs années, ils reflètent davantage l'évolution des bénéfices : c'est le **signal**. Plus on regarde souvent, plus on voit de bruit et plus on est tenté d'agir à tort.

## La patience active

Être patient ne veut pas dire être passif. La patience active consiste à :

- continuer d'investir régulièrement ;
- lire les publications de ses sociétés ;
- revoir son portefeuille à date fixe ;
- garder ses règles, même quand le marché s'agite.

## Le coût de l'impatience

Changer souvent de lignes multiplie les frais, fait souvent vendre au mauvais moment et empêche les bonnes entreprises de produire leurs effets sur la durée. Le meilleur investissement est parfois celui que l'on ne touche pas pendant des années.

> **À retenir**
> Le temps est l'ingrédient que ni l'argent ni l'intelligence ne remplacent. Commencez tôt, restez régulier, laissez travailler les intérêts composés.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'psychologie-de-linvestisseur'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Rumeurs, réseaux sociaux et « bons plans »', 'rumeurs-et-reseaux-sociaux', $academie$Les réseaux sociaux et les groupes de messagerie ont rendu l'information financière plus accessible. Ils ont aussi multiplié les rumeurs, les faux experts et les arnaques. Savoir trier est devenu une compétence essentielle.

## Les types de messages à reconnaître

| Type de message | Exemple | Réaction |
|---|---|---|
| **Information officielle** | Communiqué publié par la société ou la BRVM | Lire la source originale |
| **Analyse argumentée** | Explication chiffrée, sources citées | Vérifier les chiffres et les dates |
| **Opinion** | « Je pense que cette société est solide » | À prendre comme un avis, pas comme un fait |
| **Rumeur** | « On m'a dit qu'elle va annoncer… » | Ignorer, attendre l'information officielle |
| **Sollicitation** | « Envoie-moi ton argent, je le fais fructifier » | Refuser, vérifier l'agrément, signaler |

## Les questions à se poser devant un « bon plan »

1. **Qui parle ?** Est-ce une personne agréée ? A-t-elle un intérêt à ce que j'achète (elle détient déjà le titre, elle touche une commission) ?
2. **Quelle est la source ?** Un document officiel daté, ou « quelqu'un a dit » ?
3. **Pourquoi maintenant ?** L'urgence est un signal d'alerte.
4. **Qu'est-ce que je risque ?** Le message parle-t-il des risques ?

## Le piège du « pump and dump »

Certains achètent discrètement un titre peu échangé, puis lancent une campagne enthousiaste pour faire monter le cours (« pump »), et revendent au plus haut aux nouveaux arrivants (« dump »). Ceux qui ont acheté sur la rumeur se retrouvent avec des titres achetés trop cher. Ces manipulations de cours sont interdites et sanctionnées.

## Utiliser les sources officielles

Pour chaque société cotée, BRVM PILOT rassemble dans la rubrique **Actualités** les communiqués, avis et publications officielles de la BRVM et de l'AMF-UMOA, avec un lien vers le document original. Prenez l'habitude de remonter à la source avant de croire ou de partager une information.

> **Attention**
> Partager une fausse information financière peut causer des pertes à d'autres personnes. Avant de transférer un message, vérifiez la source.

> **À retenir**
> Information officielle > analyse argumentée > opinion > rumeur. Ne prenez jamais une décision d'investissement sur la base d'un message que vous ne pouvez pas vérifier.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'psychologie-de-linvestisseur'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Psychologie de l''investisseur', 'Huit questions pour reconnaître vos réflexes et les maîtriser.', 70 from public.courses c
where c.slug = 'psychologie-de-linvestisseur' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Psychologie de l''investisseur');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'psychologie-de-linvestisseur' and z.title = 'Évaluation finale — Psychologie de l''investisseur' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'psychologie-de-linvestisseur' and z.title = 'Évaluation finale — Psychologie de l''investisseur' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Qu''est-ce que l''aversion aux pertes ?', array['Le fait de ne jamais perdre d''argent', 'Le fait qu''une perte fait davantage souffrir qu''un gain équivalent ne fait plaisir', 'Une règle de la BRVM', 'Une technique d''analyse financière']::text[], 1, 'Elle explique beaucoup de décisions irrationnelles, comme la vente dans la panique.'),
  (2, '« J''attends qu''elle revienne à mon prix d''achat pour vendre. » Quel biais ?', array['Le mimétisme', 'L''ancrage', 'Le biais de récence', 'La comptabilité mentale']::text[], 1, 'Le prix d''achat sert d''ancre, alors que le marché l''ignore.'),
  (3, 'Vendre ses actions gagnantes trop tôt et garder les perdantes trop longtemps, c''est…', array['L''effet de disposition', 'L''excès de confiance', 'La diversification', 'Le rééquilibrage']::text[], 0, 'On juge selon la plus-value affichée plutôt que selon la qualité de l''entreprise.'),
  (4, 'À quel moment du cycle des émotions le risque est-il souvent le plus élevé ?', array['La panique', 'Le découragement', 'L''euphorie', 'L''espoir']::text[], 2, 'Pendant l''euphorie, les prix sont élevés et la prudence a disparu.'),
  (5, 'Quel est l''intérêt d''un délai de réflexion de 48 heures ?', array['Payer moins de frais', 'Laisser retomber l''urgence et vérifier l''information', 'Obtenir un meilleur cours', 'C''est obligatoire']::text[], 1, 'La plupart des « opportunités urgentes » perdent leur attrait après vérification.'),
  (6, 'Pourquoi commencer à investir tôt est-il si puissant ?', array['Parce que les frais sont plus faibles', 'Parce que les intérêts composés ont plus de temps pour agir', 'Parce que les cours sont toujours bas', 'Parce que les dividendes sont garantis']::text[], 1, 'Le temps multiplie l''effet des gains réinvestis.'),
  (7, 'Qu''est-ce qu''un « pump and dump » ?', array['Une stratégie de dividende', 'Une manipulation consistant à faire monter un titre par une campagne enthousiaste puis à revendre au plus haut', 'Une opération sur titres officielle', 'Un type d''obligation']::text[], 1, 'C''est une pratique interdite, dont les victimes sont ceux qui achètent sur la rumeur.'),
  (8, 'Quelle source d''information est la plus fiable pour une décision d''investissement ?', array['Un message transféré dans un groupe', 'Une rumeur entendue au bureau', 'Un communiqué officiel publié par la société ou la BRVM', 'Une opinion sur un réseau social']::text[], 2, 'Remontez toujours à la source officielle et datée.')
) as v(position, question, options, correct, explanation);

-- Suivre l'information officielle
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('suivre_information', 'Suivre l''information officielle', 'suivre-linformation-officielle', 'Qui publie quoi (BRVM, AMF-UMOA, BCEAO, sociétés), lire le Bulletin Officiel de la Cote, un communiqué de résultats, une convocation d''assemblée, un franchissement de seuil, une notation et les avis de la BRVM.', 'intermediaire', 12, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'suivre-linformation-officielle'), 1, 'Les sources');
select pg_temp.academie_module((select id from public.courses where slug = 'suivre-linformation-officielle'), 2, 'Les publications des sociétés');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Qui publie quoi : les sources officielles', 'les-sources-officielles', $academie$Un investisseur bien informé ne dépend pas des rumeurs : il sait **où trouver l'information officielle** et comment la lire. Voici la carte des sources de référence pour le marché financier régional.

## La BRVM

Sur son site officiel (brvm.org), la BRVM publie notamment :

- les **cours** et **indices** de chaque séance ;
- le **Bulletin Officiel de la Cote (BOC)**, document quotidien de référence ;
- les **avis** sur la vie du marché (opérations sur titres, suspensions, admissions) ;
- les **publications des sociétés cotées** : communiqués, états financiers, convocations d'assemblées, projets de résolution, franchissements de seuil, changements de dirigeants, notations ;
- la liste et les fiches des **sociétés cotées**.

## L'AMF-UMOA

Sur son site officiel (amf-umoa.org), le régulateur publie :

- ses **communiqués** et **actualités** ;
- ses **décisions**, **instructions** et **circulaires** (la réglementation du marché) ;
- ses **rapports** ;
- la liste des **acteurs agréés** et un outil de vérification ;
- les opérations soumises à son visa.

## La BCEAO

La Banque Centrale des États de l'Afrique de l'Ouest publie les décisions de **politique monétaire** (taux directeurs), les statistiques d'**inflation** et de **crédit**, et des études économiques. Ces informations éclairent l'environnement dans lequel évoluent les sociétés cotées, en particulier les banques.

## Les sociétés elles-mêmes

Beaucoup de sociétés cotées publient sur leur propre site leurs rapports annuels, présentations et communiqués. C'est souvent là que se trouvent les documents les plus détaillés.

## Dans BRVM PILOT

La rubrique **Actualités** collecte automatiquement, plusieurs fois par jour, les publications officielles de la BRVM et de l'AMF-UMOA. Chaque publication indique sa source, sa date et un lien vers le document original. Vous pouvez :

- **rechercher** par mot-clé (« dividende », « assemblée », nom d'une société) ;
- **filtrer** par catégorie (dont « Réglementation » pour les textes de l'AMF-UMOA) ;
- afficher **toutes les annonces d'une société** depuis sa fiche ;
- recevoir une **notification** quand une société que vous détenez ou suivez publie un communiqué.

> **À retenir**
> BRVM pour la vie du marché et les publications des sociétés, AMF-UMOA pour la réglementation et les agréments, BCEAO pour l'environnement monétaire. Remontez toujours au document original.$academie$, 3, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'suivre-linformation-officielle'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Lire le Bulletin Officiel de la Cote', 'le-bulletin-officiel-de-la-cote', $academie$Le **Bulletin Officiel de la Cote (BOC)** est publié par la BRVM après chaque séance. C'est le document de référence qui fait foi sur les cours et l'activité du marché. Sa lecture devient rapide avec un peu d'habitude.

## Ce que contient le BOC

Le contenu exact peut évoluer d'une édition à l'autre, mais on y trouve généralement :

1. **Un résumé de la séance** : évolution des indices, capitalisation du marché, volume et valeur des échanges.
2. **Les plus fortes hausses et baisses** de la séance.
3. **Les indices** : BRVM Composite, BRVM 30, indices sectoriels.
4. **La cote des actions** : pour chaque titre, le cours précédent, le cours de la séance, la variation, le volume et la valeur échangés, et souvent des informations sur le dernier dividende versé et des indicateurs comme le rendement ou le PER.
5. **La cote des obligations** : cours, coupons, échéances.
6. **Des annonces** : avis, opérations sur titres, paiements de dividendes et de coupons.

## Comment le lire efficacement

> **Méthode en 5 minutes**
> 1. Regardez l'évolution du BRVM Composite et du BRVM 30 : quelle a été la tendance générale ?
> 2. Vérifiez la valeur totale des échanges : la séance était-elle active ou calme ?
> 3. Repérez vos sociétés dans la cote : cours, variation et surtout **volume**.
> 4. Lisez les annonces : un dividende, une opération sur titres concerne-t-il l'une de vos sociétés ?
> 5. Notez ce qui mérite une recherche plus approfondie.

## Les pièges de lecture

- **Une forte variation sans volume** n'a pas grande signification.
- **Un cours inchangé** peut simplement signifier qu'aucun titre ne s'est échangé.
- **Le rendement affiché** est calculé sur le dernier dividende : il ne dit rien des dividendes futurs.
- **Le PER** dépend du bénéfice retenu : vérifiez de quel exercice il s'agit.

## Dans BRVM PILOT

Les cours, variations et volumes affichés dans la rubrique **Marché** et dans le bilan de séance proviennent de l'import des publications officielles de la BRVM lorsque celles-ci sont disponibles. En cas de doute sur un chiffre, le BOC publié par la BRVM fait foi.

> **À retenir**
> Le BOC est la source officielle des cours. Lisez toujours ensemble la variation et le volume, et surveillez les annonces qui concernent vos sociétés.$academie$, 3, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'suivre-linformation-officielle'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Lire un communiqué de résultats', 'lire-un-communique-de-resultats', $academie$Quand une société publie ses résultats annuels ou semestriels, elle diffuse souvent un **communiqué** résumant les chiffres clés. C'est un document court, mais il faut savoir le lire avec méthode.

## Ce qu'on y trouve habituellement

- Le **chiffre d'affaires** (ou le PNB pour une banque) et son évolution.
- Le **résultat d'exploitation** et le **résultat net**.
- Parfois l'**EBE**, l'endettement, les investissements.
- Les **explications** de la direction sur l'évolution.
- La **proposition de dividende**, le cas échéant.
- Les **perspectives**.

## La méthode de lecture

1. **Notez la période** : exercice complet ou semestre ? Comptes sociaux ou consolidés ? Audités ou non ?
2. **Comparez à la même période de l'année précédente**, jamais à un autre semestre.
3. **Regardez la cascade** : le chiffre d'affaires progresse-t-il autant que le résultat ? Si le résultat progresse beaucoup plus vite, cherchez pourquoi (élément exceptionnel, baisse des charges, effet fiscal).
4. **Cherchez les éléments non récurrents** : cessions, provisions exceptionnelles, reprises.
5. **Lisez les explications et les perspectives** avec un esprit critique.

> **Exemple fictif de communiqué**
> « La société Tau Industries annonce un chiffre d'affaires de 25,4 milliards de FCFA (+6 %) et un résultat net de 3,1 milliards de FCFA (+35 %). Cette progression intègre une plus-value de cession de 0,7 milliard de FCFA. Le conseil proposera un dividende brut de 450 FCFA par action (contre 400 FCFA). »
> Lecture : le résultat net hors plus-value de cession serait d'environ 2,4 milliards. Le résultat de l'année précédente était d'environ 3,1 ÷ 1,35 ≈ 2,3 milliards. Hors élément exceptionnel, la progression est donc d'environ 4,5 %, proche de celle du chiffre d'affaires. Le dividende progresse de 12,5 %.

## Après le communiqué

Le communiqué ne remplace pas les **états financiers complets** et le **rapport des commissaires aux comptes**, publiés ensuite. Lorsqu'ils sont disponibles, vérifiez les flux de trésorerie et l'endettement.

> **À retenir**
> Un communiqué de résultats se lit en comparant à la même période de l'année précédente, en isolant les éléments exceptionnels et en confrontant le récit de la direction aux chiffres.$academie$, 3, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'suivre-linformation-officielle'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Assemblées générales et projets de résolution', 'assemblees-generales-et-resolutions', $academie$Chaque année, les sociétés cotées réunissent leurs actionnaires en **assemblée générale**. Les documents publiés à cette occasion contiennent des informations précieuses, notamment sur le dividende.

## La convocation

La société publie un **avis de convocation** qui indique la date, l'heure, le lieu (ou les modalités à distance) et l'**ordre du jour**. Dans BRVM PILOT, ces publications sont classées sous « Convocation d'AG ».

## Les projets de résolution

Ce sont les textes qui seront soumis au vote. Les plus fréquents :

| Résolution | Ce qu'elle décide |
|---|---|
| Approbation des comptes | Les actionnaires approuvent les états financiers de l'exercice |
| Affectation du résultat | Le montant du dividende, des réserves et du report à nouveau |
| Conventions réglementées | Les accords entre la société et ses dirigeants ou actionnaires importants |
| Nominations et renouvellements | Les administrateurs et commissaires aux comptes |
| Rémunération des administrateurs | Les indemnités de fonction |
| Résolutions extraordinaires | Modification des statuts, augmentation de capital, fractionnement |

## Ce qu'il faut y chercher

1. **Le dividende proposé** : montant brut par action, et parfois dates de détachement et de paiement.
2. **Les opérations sur le capital** : augmentation de capital, fractionnement, attribution d'actions gratuites.
3. **Les conventions réglementées** : des accords importants avec l'actionnaire principal ou les dirigeants méritent attention.
4. **Les changements de gouvernance** : nouveaux administrateurs, changement de commissaire aux comptes.

## Participer

En tant qu'actionnaire, vous pouvez assister à l'assemblée, voter ou vous faire représenter selon les modalités prévues. Renseignez-vous auprès de votre SGI, qui peut vous fournir l'attestation de détention de vos titres nécessaire pour participer.

> **Exemple d'usage**
> La société Upsilon publie ses projets de résolution : la troisième résolution propose un dividende brut de 1 200 FCFA par action, contre 1 000 FCFA l'année précédente, et une résolution extraordinaire propose un fractionnement par 10. Vous savez désormais que le cours sera divisé par 10 après l'opération, et que le dividende par action suivra la même division.

> **À retenir**
> Les projets de résolution annoncent souvent le dividende et les opérations sur le capital **avant** qu'ils ne soient effectifs. Lisez-les chaque année pour vos sociétés.$academie$, 3, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'suivre-linformation-officielle'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Franchissements de seuil, dirigeants et notations', 'franchissements-de-seuil-et-dirigeants', $academie$Certaines publications ne concernent ni les résultats ni le dividende, mais elles renseignent sur **qui contrôle** la société, **qui la dirige** et **comment sa solidité est jugée**.

## Les franchissements de seuil

Lorsqu'un actionnaire franchit, à la hausse ou à la baisse, certains seuils de détention du capital ou des droits de vote fixés par la réglementation, il doit le déclarer. La publication indique qui a franchi le seuil, dans quel sens et la nouvelle participation.

Pourquoi c'est utile :

- **Une montée au capital** d'un investisseur important peut annoncer un intérêt stratégique, une future offre ou un changement de contrôle.
- **Une sortie** d'un actionnaire de référence peut modifier la stratégie ou la gouvernance.
- L'évolution de l'actionnariat influence aussi le **flottant** et donc la liquidité du titre.

## Les changements de dirigeants

La nomination ou le départ d'un directeur général ou d'un président de conseil d'administration est publié. Un changement n'est ni bon ni mauvais en soi :

- Une transition **préparée** et expliquée est rassurante.
- Des départs **répétés** ou **inexpliqués** méritent attention.
- Un nouveau dirigeant peut annoncer une **nouvelle stratégie** : suivez ses premières communications.

## Les notations financières

Certains émetteurs (entreprises, États) sont **notés** par des agences de notation agréées. La note exprime une opinion sur la capacité à honorer les engagements financiers, sur une échelle allant des meilleures notes aux plus risquées. La publication précise souvent une **perspective** (positive, stable, négative).

- Une **dégradation** de note ou une perspective négative est un signal d'alerte, en particulier pour les porteurs d'obligations.
- Une **amélioration** reflète un renforcement de la solidité perçue.
- Une note est une **opinion**, pas une garantie.

> **Exemple d'usage**
> Dans la rubrique Actualités de BRVM PILOT, les publications sont classées par type : « Franchissement de seuil », « Changement de dirigeants », « Notation financière ». Depuis la fiche d'une société, le bouton « Toutes ses annonces » affiche son historique complet.

> **À retenir**
> Actionnariat, direction et notation : trois informations qui ne font pas les gros titres mais qui annoncent souvent les évolutions importantes d'une société.$academie$, 3, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'suivre-linformation-officielle'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les avis de la BRVM', 'les-avis-de-la-brvm', $academie$Les **avis** sont des publications de la BRVM qui informent le marché des événements touchant les titres cotés ou le fonctionnement du marché. Ils sont courts, techniques, mais importants.

## Les principaux types d'avis

| Type d'avis | Ce qu'il annonce |
|---|---|
| **Paiement de dividende** | Montant, date de détachement, date de paiement |
| **Paiement de coupon ou d'amortissement** | Pour les obligations : intérêts et remboursements |
| **Opération sur titres** | Fractionnement, regroupement, attribution gratuite, augmentation de capital |
| **Admission à la cote** | Arrivée d'une nouvelle société ou d'un nouvel emprunt |
| **Suspension de cotation** | Arrêt temporaire des échanges sur un titre, en attente d'une information |
| **Reprise de cotation** | Fin de la suspension |
| **Radiation** | Retrait d'un titre de la cote |
| **Fonctionnement du marché** | Jours fériés, changements de règles ou d'horaires |

## Pourquoi une cotation est-elle suspendue ?

Une suspension intervient souvent **dans l'attente d'une information importante** (opération sur le capital, offre, événement majeur), afin que tous les investisseurs en disposent avant de reprendre les échanges. Elle peut aussi sanctionner un manquement aux obligations d'information. Lisez l'avis pour en connaître la raison.

## Les avis et votre portefeuille

- Un **avis de dividende** vous donne les dates exactes : vérifiez-les avant d'acheter ou de vendre.
- Un **avis d'opération sur titres** explique comment votre nombre de titres et votre cours de référence vont changer.
- Un **avis de suspension** signifie que vous ne pourrez pas vendre ce titre tant qu'elle dure.

> **Exemple fictif**
> Un avis annonce le fractionnement par 5 des actions Phi à compter d'une date précise. Vous détenez 40 actions Phi à 50 000 FCFA. À la date d'effet, votre compte affichera 200 actions et le cours de référence sera ajusté à 10 000 FCFA. Si votre SGI ou votre application affichent temporairement l'ancien nombre de titres, c'est l'avis officiel qui fait foi.

> **À retenir**
> Les avis de la BRVM annoncent les événements qui modifient concrètement vos titres : dividendes, coupons, opérations sur titres, suspensions. Prenez l'habitude de les consulter pour vos sociétés.$academie$, 3, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'suivre-linformation-officielle'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — Suivre l''information officielle', 'Huit questions pour devenir autonome face à l''information financière.', 70 from public.courses c
where c.slug = 'suivre-linformation-officielle' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — Suivre l''information officielle');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'suivre-linformation-officielle' and z.title = 'Évaluation finale — Suivre l''information officielle' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'suivre-linformation-officielle' and z.title = 'Évaluation finale — Suivre l''information officielle' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Où trouver la réglementation du marché financier régional (instructions, décisions, circulaires) ?', array['Sur les réseaux sociaux', 'Sur le site de l''AMF-UMOA', 'Dans le rapport annuel d''une société', 'Dans un groupe de discussion']::text[], 1, 'Le régulateur publie ses textes sur son site officiel ; BRVM PILOT les classe dans « Réglementation ».'),
  (2, 'Quel document publié par la BRVM fait foi sur les cours de la séance ?', array['Un article de presse', 'Le Bulletin Officiel de la Cote', 'La note d''information', 'Le rapport de gestion']::text[], 1, 'Le BOC est le document officiel de référence.'),
  (3, 'Un cours inchangé dans la cote peut signifier…', array['Que la société a fait faillite', 'Qu''aucun titre ne s''est échangé pendant la séance', 'Que le dividende a été payé', 'Que la BRVM était fermée']::text[], 1, 'Sans échange, le cours reste celui de référence.'),
  (4, 'Résultat net +35 %, dont une plus-value de cession exceptionnelle. Que faire ?', array['Conclure que le métier progresse de 35 %', 'Isoler l''élément exceptionnel pour mesurer la progression récurrente', 'Ignorer le communiqué', 'Vendre immédiatement']::text[], 1, 'Les éléments non récurrents faussent la lecture de la tendance.'),
  (5, 'Où trouve-t-on souvent le dividende proposé avant qu''il soit voté ?', array['Dans le BOC de l''année précédente', 'Dans les projets de résolution de l''assemblée générale', 'Dans la liste des acteurs agréés', 'Dans les statistiques de la BCEAO']::text[], 1, 'La résolution d''affectation du résultat indique le dividende proposé.'),
  (6, 'Que révèle une déclaration de franchissement de seuil ?', array['Le cours maximum autorisé', 'Qu''un actionnaire a franchi un seuil de détention du capital, à la hausse ou à la baisse', 'Que la société dépasse ses objectifs de vente', 'Que le titre est suspendu']::text[], 1, 'Elle renseigne sur l''évolution de l''actionnariat.'),
  (7, 'Une notation financière est…', array['Une garantie de remboursement', 'Une opinion sur la capacité à honorer ses engagements financiers', 'Un ordre d''achat', 'Un indice de la BRVM']::text[], 1, 'Une note n''est pas une garantie, mais un indicateur utile.'),
  (8, 'Pendant une suspension de cotation…', array['Les échanges sur le titre sont arrêtés temporairement', 'Le titre est automatiquement vendu', 'Le dividende est doublé', 'Le cours monte de 7,5 %']::text[], 0, 'La suspension intervient souvent dans l''attente d''une information importante.')
) as v(position, question, options, correct, explanation);

-- La méthode de Roméo Pacôme : de l'épargne au patrimoine
insert into public.courses (category, title, slug, summary, level, position, is_premium, is_published)
values ('methode_fondateur', 'La méthode de Roméo Pacôme : de l''épargne au patrimoine', 'methode-romeo-pacome', 'Le parcours du fondateur de BRVM PILOT et sa méthode pas à pas : organiser son argent, distinguer actifs et passifs, reconnaître les familles d''actions, préparer un ordre complet, lire une grille de frais et bâtir un patrimoine qui finit par payer une partie des dépenses.', 'debutant', 13, false, true)
on conflict (slug) do update set category = excluded.category, title = excluded.title, summary = excluded.summary,
  level = excluded.level, position = excluded.position;
select pg_temp.academie_module((select id from public.courses where slug = 'methode-romeo-pacome'), 1, 'L''état d''esprit');
select pg_temp.academie_module((select id from public.courses where slug = 'methode-romeo-pacome'), 2, 'Organiser son argent');
select pg_temp.academie_module((select id from public.courses where slug = 'methode-romeo-pacome'), 3, 'Choisir et acheter');
select pg_temp.academie_module((select id from public.courses where slug = 'methode-romeo-pacome'), 4, 'Bâtir son patrimoine');
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Pourquoi la BRVM : le parcours de Roméo Pacôme', 'le-parcours-du-fondateur', $academie$Avant de parler de méthode, il est utile de savoir **d'où elle vient**. BRVM PILOT a été créée par **Roméo Pacôme Tsanang Fouelefack**, investisseur particulier et formateur, auteur du livre « La BRVM pour les nuls ». Ce parcours reprend, avec d'autres mots et des exemples fictifs, les idées qu'il enseigne dans son livre et dans sa formation d'initiation.

## Un investisseur ordinaire, pas un banquier

De formation et de métier, Roméo Pacôme est **graphiste, gestionnaire de réseaux sociaux, photographe et vidéaste**. Il n'est ni banquier, ni économiste, ni conseiller financier agréé. Il le dit lui-même : c'est justement ce qui rend son regard utile au débutant. Il parle depuis la place de l'épargnant qui a douté, qui s'est trompé et qui a dû tout apprendre.

## Trois détours avant la bonne route

Comme beaucoup de jeunes à la recherche de liberté financière, il est passé par plusieurs étapes avant de découvrir la BRVM :

1. **Les « systèmes » qui promettaient des gains rapides et quasi garantis.** Derrière les promesses se cachaient des mécanismes flous. Résultat : de l'argent, du temps et de la confiance perdus.
2. **Le trading sur le marché des changes (Forex).** Malgré la motivation, les formations et les heures devant les graphiques, les pertes répétées et le stress lui ont montré que ce modèle ne correspondait ni à sa personnalité, ni à une vision de long terme.
3. **La bourse américaine.** Passionnante, mais peu adaptée à sa situation : capital de départ, fiscalité, accès, décalage horaire et éloignement des réalités économiques locales.

## La découverte

C'est en regardant des vidéos consacrées à la BRVM qu'il découvre une bourse **proche de sa réalité** : régulée, accessible avec des montants modestes, composée d'entreprises qu'il connaît et qu'il utilise, et adaptée à une démarche patrimoniale. D'abord par curiosité, puis par conviction, il s'y forme sérieusement. Sa relation à l'argent change : l'argent devient un **outil** au service de projets, et non un but en soi.

## Les trois leçons qu'il en retient

| Leçon | Ce que cela veut dire en pratique |
|---|---|
| Le secret n'est pas l'argent, mais la connaissance | On peut commencer petit ; on ne peut pas commencer sans comprendre |
| Méfiance envers les gains rapides | Un rendement élevé et « garanti » est presque toujours un signal d'alerte |
| La discipline bat l'intuition | Un plan écrit, suivi dans la durée, protège de la peur et de l'euphorie |

> **Attention**
> Ce parcours est éducatif. Il ne contient aucun conseil d'achat ou de vente d'un titre précis. Les sociétés citées le sont pour illustrer une notion. Avant toute décision, informez-vous auprès des sources officielles et, si besoin, d'un professionnel agréé par l'AMF-UMOA.

> **À retenir**
> - La méthode présentée ici vient d'un parcours d'investisseur particulier, pas d'une institution.
> - Son fil conducteur : se former, organiser son argent, investir régulièrement et patienter.
> - Aucune méthode ne supprime le risque ; elle aide à le comprendre et à le limiter.$academie$, 4, 1, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Épargner, investir, spéculer : trois choses différentes', 'epargner-investir-speculer', $academie$Beaucoup de débutants utilisent ces trois mots comme s'ils voulaient dire la même chose. Pourtant, ils correspondent à des objectifs, des durées et des risques très différents. Les confondre est l'une des premières causes de déception.

## Trois démarches, trois logiques

| Démarche | Objectif | Durée | Risque | Pour qui ? |
|---|---|---|---|---|
| **Épargner** | Mettre de l'argent de côté et le garder disponible | Court terme | Très faible, mais l'inflation grignote le pouvoir d'achat | Tout le monde, en premier |
| **Investir** | Faire grandir un capital grâce à la croissance d'entreprises ou aux intérêts | Cinq ans et plus | Réel, mais maîtrisable par la diversification et la durée | Le débutant qui a déjà une réserve |
| **Spéculer (trader)** | Profiter des variations de prix à court terme | Quelques jours à quelques semaines | Élevé ; demande du temps, de l'expérience et une grande discipline | Déconseillé au débutant |

L'épargne est **la fondation** : sans elle, le moindre imprévu vous obligerait à vendre vos titres au mauvais moment. L'investissement est **la construction** : il fait travailler l'argent dont vous n'aurez pas besoin avant longtemps. La spéculation, elle, ressemble davantage à un métier qu'à une méthode d'épargne.

## Les quatre grands véhicules d'enrichissement

Dans sa formation, Roméo Pacôme rappelle que, partout dans le monde, quatre grandes voies ont permis de bâtir un patrimoine :

1. **L'immobilier** (par exemple un logement mis en location) ;
2. **L'entrepreneuriat** (créer ou développer une activité) ;
3. **Les placements financiers** (comptes rémunérés, fonds, produits d'épargne) ;
4. **La bourse** (devenir actionnaire ou prêteur d'entreprises et d'États).

Ces voies ne s'opposent pas. La bourse a cependant deux qualités particulières pour un débutant : elle est **accessible avec de petits montants** et elle **ne demande pas de gérer soi-même une entreprise ou un locataire**.

> **Exemple fictif**
> Awa garde 600 000 FCFA sur un compte d'épargne pour les imprévus. Chaque mois, elle place 30 000 FCFA en bourse pour un objectif à dix ans. Elle ne cherche pas à acheter et revendre dans la semaine : elle épargne d'abord, puis investit, et laisse la spéculation à ceux dont c'est le métier.

> **À retenir**
> - Épargner protège, investir construit, spéculer expose.
> - Commencez toujours par l'épargne de précaution.
> - Pour débuter, choisissez d'investir à long terme, pas de trader.$academie$, 4, 2, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Actifs et passifs : dans quel sens va l''argent ?', 'actifs-et-passifs', $academie$Une idée popularisée par l'auteur américain **Robert Kiyosaki** dans « Père riche, père pauvre » revient souvent dans l'enseignement de Roméo Pacôme. Elle tient en une phrase : **un actif met de l'argent dans votre poche, un passif en retire.**

## Une définition volontairement simple

En comptabilité, le mot « actif » a un sens plus large. Mais pour piloter ses finances personnelles, cette définition pratique est très utile, car elle oblige à poser **une seule question** devant chaque achat : « dans quel sens va l'argent ? »

| Bien | Rapporte-t-il de l'argent ? | Coûte-t-il de l'argent ? | Classement pratique |
|---|---|---|---|
| Actions d'une société qui verse un dividende | Oui (dividendes, plus-value possible) | Peu (frais de garde) | Actif |
| Obligation qui paie un coupon | Oui (intérêts) | Peu | Actif |
| Voiture personnelle | Non | Oui (carburant, entretien, assurance) | Passif |
| Téléphone dernier cri acheté à crédit | Non | Oui (mensualités, intérêts) | Passif |
| Logement mis en location | Oui (loyers) | Oui (entretien, impôts) | Actif si les loyers dépassent les charges |

## Ce que cela change au quotidien

Chaque franc dépensé dans un passif est un franc qui ne pourra pas travailler pour vous. Il ne s'agit pas de renoncer à tout confort, mais de **choisir en connaissance de cause** et de faire passer la construction d'actifs avant les dépenses de plaisir.

La traduction concrète, c'est de **se payer en premier** : dès que le revenu arrive, une somme fixe part vers l'investissement, comme s'il s'agissait d'un loyer ou d'une facture. On vit ensuite avec le reste.

> **Exemple fictif**
> Ibrahim hésite entre changer de téléphone à crédit (25 000 FCFA par mois pendant un an) et garder l'ancien. S'il garde l'ancien et place ces 25 000 FCFA chaque mois, il aura au bout d'un an 300 000 FCFA de titres qui peuvent lui verser des dividendes, au lieu d'un appareil qui perd de la valeur dès l'achat.

## Les limites de l'idée

- Un actif n'est pas sans risque : une société peut réduire son dividende, un cours peut baisser.
- **Ne vous endettez jamais pour acheter des actions** : si le cours baisse, vous devrez rembourser quand même.
- Ce principe est un outil de motivation et de tri, pas une méthode d'analyse : il ne remplace pas l'étude d'une entreprise.

> **À retenir**
> - Devant chaque dépense, demandez-vous dans quel sens va l'argent.
> - Se payer en premier : l'investissement passe avant les dépenses non essentielles.
> - Jamais de crédit pour acheter des actions.$academie$, 4, 3, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 1
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'La règle des 70/10/10/10', 'la-regle-70-10-10-10', $academie$Investir suppose d'avoir de l'argent à investir. Avant de choisir une action, il faut donc **organiser ses revenus**. Dans sa formation, Roméo Pacôme propose une répartition simple, inspirée des méthodes dites « 70/30 » : on vit avec 70 % de ses revenus et l'on consacre 30 % à son avenir, répartis en trois épargnes.

## Les quatre enveloppes

| Enveloppe | Part du revenu | À quoi elle sert |
|---|---|---|
| **Dépenses courantes** | 70 % | Logement, nourriture, transport, factures, famille |
| **Épargne de sécurité** | 10 % | Constituer puis entretenir une réserve pour les imprévus |
| **Épargne d'investissement** | 10 % | Faire travailler l'argent : actions, obligations, fonds, projets |
| **Épargne de développement** | 10 % | 5 % pour se former (livres, cours) et 5 % pour partager et donner |

L'idée forte est la troisième épargne : **investir aussi en soi-même**. Une formation qui évite une seule erreur coûteuse peut rapporter bien plus qu'elle n'a coûté. Le partage, lui, rappelle que l'argent est un moyen et non une fin.

> **Exemple fictif : un revenu de 300 000 FCFA par mois**
> - Dépenses courantes : 210 000 FCFA
> - Épargne de sécurité : 30 000 FCFA (jusqu'à atteindre l'équivalent de trois à six mois de dépenses)
> - Épargne d'investissement : 30 000 FCFA
> - Formation : 15 000 FCFA ; partage : 15 000 FCFA
>
> Sur un an, cela représente 360 000 FCFA investis et 360 000 FCFA ajoutés à la réserve, sans rien changer d'autre.

## Adapter la règle à sa situation

Ces pourcentages sont des **repères**, pas une loi. Si votre budget ne permet pas encore 30 %, commencez par 5 % ou 10 % et augmentez à chaque hausse de revenu. L'essentiel est l'**ordre des priorités** :

1. d'abord la réserve de sécurité ;
2. ensuite l'investissement régulier ;
3. et, dans tous les cas, un peu de formation.

Quand la réserve de sécurité a atteint son objectif, sa part peut être redirigée vers l'investissement.

## Une règle de prudence pour débuter

Roméo Pacôme insiste sur un point : on n'investit en bourse **que l'argent dont on n'aura pas besoin avant plusieurs années**. Investir l'argent du quotidien crée du stress, pousse aux décisions émotionnelles et peut obliger à vendre au plus mauvais moment.

> **À retenir**
> - 70 % pour vivre, 30 % pour l'avenir : sécurité, investissement, développement.
> - La réserve d'abord, l'investissement ensuite.
> - Commencer avec un petit pourcentage vaut mieux que ne jamais commencer.$academie$, 4, 4, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Lire une grille de frais et garder une réserve', 'lire-une-grille-de-frais', $academie$Les frais sont l'ennemi silencieux du petit investisseur : ils sont prélevés que le marché monte ou baisse. Savoir lire la grille tarifaire de sa SGI est donc une compétence aussi importante que savoir lire un bilan.

## Les tarifs sont encadrés

À la BRVM, les tarifs des intermédiaires ne sont pas libres de toute règle : ils font l'objet d'une **homologation par le régulateur** (l'AMF-UMOA, anciennement CREPMF). Une décision d'homologation de 2017 consultée pour ce parcours imposait par exemple à la SGI concernée d'**afficher en permanence ses tarifs dans ses locaux** et de les transmettre à la BRVM pour publication au Bulletin Officiel de la Cote. Vous avez donc le droit de demander la grille complète avant d'ouvrir un compte.

## Les lignes à repérer

| Ligne de la grille | Ce qu'elle signifie | Point d'attention |
|---|---|---|
| **Courtage** (achat ou vente) | Un pourcentage du montant de chaque ordre | Vérifiez s'il existe un **minimum** par ordre |
| **Droits de garde** | La conservation de vos titres, souvent facturée chaque trimestre | Souvent un pourcentage de la valeur du portefeuille, avec un minimum |
| **Tenue de compte** | Un forfait annuel ou par ligne | Parfois offert, parfois non |
| **Transfert de titres** | Quand vous changez de SGI | Peut coûter cher : à connaître avant de s'engager |
| **Attestations et relevés** | Documents à la demande | Prix unitaire par document |
| **Gestion sous mandat** | Si vous confiez la gestion | Pourcentage annuel du portefeuille géré |

Les montants sont souvent indiqués **hors taxes** : ajoutez les taxes applicables pour connaître le coût réel.

## L'effet du minimum sur les petits ordres

> **Exemple fictif : une grille avec 1 % de courtage et un minimum de 1 000 FCFA par ordre**
> Le tableau ci-dessous montre ce que coûte réellement chaque ordre, selon son montant.

| Montant de l'ordre | Courtage calculé | Courtage facturé | Coût réel en % |
|---|---|---|---|
| 20 000 FCFA | 200 FCFA | 1 000 FCFA | 5 % |
| 50 000 FCFA | 500 FCFA | 1 000 FCFA | 2 % |
| 100 000 FCFA | 1 000 FCFA | 1 000 FCFA | 1 % |
| 300 000 FCFA | 3 000 FCFA | 3 000 FCFA | 1 % |

Avec un ordre de 20 000 FCFA, il faut que le titre monte de 5 % rien que pour payer l'achat, et autant à la revente. Regrouper ses achats tous les deux ou trois mois peut donc coûter beaucoup moins cher que d'acheter un peu chaque semaine.

## La règle des 80/20 au premier dépôt

Le montant versé à l'ouverture du compte n'est pas une caution : il peut servir à acheter vos premiers titres. Roméo Pacôme conseille pourtant de **n'investir qu'environ 80 % du premier dépôt** et de garder environ 20 % sur le compte espèces pour couvrir les frais de courtage, les droits de garde et les taxes. Vous évitez ainsi un ordre refusé faute de provision ou un compte à découvert de frais.

> **À retenir**
> - Demandez la grille tarifaire complète avant d'ouvrir un compte.
> - Repérez le minimum par ordre : il pèse lourd sur les petits montants.
> - Gardez une réserve sur le compte espèces pour les frais.$academie$, 5, 5, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 2
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Les sept familles d''actions', 'les-sept-familles-dactions', $academie$Toutes les actions ne se ressemblent pas. Les ranger par **familles** permet de savoir ce qu'on peut raisonnablement attendre de chacune, et d'éviter de demander à une action ce qu'elle ne peut pas donner. La formation de Roméo Pacôme en distingue sept.

## Le tableau des familles

| Famille | Ce qui la caractérise | Ce qu'on peut en attendre | Le risque principal |
|---|---|---|---|
| **Cycliques** | Résultats liés à la conjoncture ou aux prix des matières premières (hévéa, huile de palme, sucre, coton…) | Fortes hausses quand le cycle est favorable | Fortes baisses quand les prix mondiaux chutent |
| **Défensives** | Activités utiles en toutes circonstances (eau, électricité, télécommunications, distribution de produits essentiels) | Stabilité relative et dividendes réguliers | Croissance souvent modeste |
| **De croissance** | Entreprises qui se développent vite et réinvestissent beaucoup | Progression du bénéfice et du cours | Sanction sévère si la croissance déçoit |
| **De rendement** | Sociétés qui distribuent une grande partie de leur bénéfice | Revenu régulier sous forme de dividendes | Dividende réduit si les résultats baissent |
| **Valeurs phares** (« blue chips ») | Leaders de leur secteur, solides, fortement capitalisés | Stabilité, notoriété, liquidité | Peu de surprises… dans un sens comme dans l'autre |
| **Spéculatives** | Cours très variables, résultats irréguliers | Mouvements de prix importants | Pertes rapides, dividendes rares |
| **Liquides** | Titres échangés en grande quantité chaque jour | Achat et vente faciles, cours fiable | Aucun en soi : la liquidité est une qualité, pas une stratégie |

## Un exemple de raisonnement

Prenons une société fictive, **Hévéa Plantations**, qui cultive et exporte du caoutchouc naturel. Son chiffre d'affaires dépend directement du prix mondial du caoutchouc : quand ce prix monte, ses résultats s'envolent ; quand il baisse, ils chutent. C'est une **action cyclique** typique. L'acheter pour un revenu stable serait une erreur de famille ; l'acheter en connaissant le cycle, et en acceptant les à-coups, est une décision cohérente.

## Une même société peut changer de famille

Ces familles ne sont pas des cases fermées :

- une société peut être à la fois **défensive et de rendement** ;
- une valeur de croissance peut devenir une **valeur de rendement** en mûrissant ;
- un titre peu échangé aujourd'hui peut devenir **liquide** demain, et inversement.

Classez donc une société **à partir de ses chiffres et de son activité actuelle**, pas d'une réputation ancienne. L'outil **Carte du marché** et le **Classement** de l'onglet Outils vous aident à observer les rendements, les PER et les variations des sociétés cotées.

> **Exemple fictif : relier famille et profil**
> - Fatou, prudente, cherche un revenu : elle étudie d'abord des sociétés défensives et de rendement.
> - Kouamé, dynamique et patient, accepte des variations : il ajoute à sa base quelques sociétés de croissance et une petite part de cycliques.
> - Ni l'un ni l'autre ne mise une part importante de son capital sur des titres spéculatifs.

> **À retenir**
> - Il n'existe pas de « meilleure action », seulement des actions adaptées à un objectif.
> - Identifiez la famille d'une société avant de juger son cours ou son dividende.
> - Revoyez ce classement quand l'activité ou les résultats changent.$academie$, 5, 6, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Une séance de bourse heure par heure', 'une-seance-heure-par-heure', $academie$Savoir **quand** et **comment** le marché fonctionne évite bien des surprises : un ordre transmis trop tard, un cours qui « ne bouge pas », un argent qui n'arrive pas encore. Voici le déroulé d'une séance ordinaire.

## Les phases d'une séance normale

Les horaires ci-dessous sont ceux publiés par la BRVM, en **temps universel (UTC)**. Ils peuvent être modifiés exceptionnellement, notamment la veille de certains jours fériés ; la BRVM l'annonce alors par un avis.

| Heure (UTC) | Phase | Ce qui se passe |
|---|---|---|
| 9 h 00 – 9 h 45 | Pré-ouverture | Les ordres s'accumulent dans le carnet, sans échange |
| 9 h 45 | Fixing d'ouverture | Un premier cours d'équilibre est calculé |
| 9 h 45 – 14 h 00 | Négociation en continu | Les ordres compatibles s'exécutent au fil de l'eau |
| 14 h 00 – 14 h 30 | Pré-clôture | Les ordres s'accumulent de nouveau |
| 14 h 30 | Fixing de clôture | Le cours de clôture est déterminé |
| 14 h 30 – 15 h 00 | Négociation au dernier cours | Échanges possibles au cours de clôture uniquement |
| 15 h 00 | Fermeture | La séance est officialisée |

## Convertir dans votre heure locale

Six pays de l'UEMOA vivent à l'heure UTC : la **Côte d'Ivoire, le Sénégal, le Mali, le Burkina Faso, le Togo et la Guinée-Bissau**. Au **Bénin** et au **Niger**, il faut ajouter une heure : la séance y ouvre à 10 h 00 et ferme à 16 h 00, heure locale.

## Deux règles qui encadrent les prix et l'argent

1. **La limite de variation journalière.** En règle générale, le cours d'une action ne peut pas varier de plus de **7,5 %** à la hausse ou à la baisse par rapport à son cours de référence au cours d'une même séance. C'est pourquoi un titre très demandé peut rester plusieurs jours de suite au plafond.
2. **Le règlement-livraison en deux jours ouvrés (J+2).** Depuis le **4 décembre 2025**, une opération exécutée un lundi est réglée le mercredi : les titres arrivent sur le compte de l'acheteur et l'argent sur celui du vendeur. Les week-ends et jours fériés ne comptent pas. Auparavant, le délai était de trois jours ouvrés.

> **Exemple fictif**
> Moussa, à Cotonou, transmet un ordre d'achat limité à sa SGI un jeudi à 16 h 30, heure locale (15 h 30 UTC). La séance est fermée : son ordre ne pourra être présenté qu'à la séance suivante, le vendredi. S'il est exécuté le vendredi, le règlement interviendra le mardi suivant (deux jours ouvrés, sans compter le week-end).

## Pourquoi ces détails comptent

- Un ordre transmis après la clôture attend la séance suivante.
- L'argent d'une vente n'est disponible qu'après le règlement-livraison : ne prévoyez pas une dépense le jour même.
- Pour recevoir un dividende, l'achat doit être exécuté **avant** la date de détachement : le délai de règlement est déjà pris en compte dans le calendrier publié.

> **À retenir**
> - Séance normale de 9 h 00 à 15 h 00 UTC, négociation en continu de 9 h 45 à 14 h 00.
> - Variation limitée à 7,5 % par séance, en règle générale.
> - Règlement-livraison en J+2 depuis le 4 décembre 2025.$academie$, 5, 7, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'La fiche d''ordre complète : validité et conditions', 'la-fiche-dordre-complete', $academie$La leçon « Passer son premier ordre » du parcours « Débuter en Bourse » présente les mentions de base. Allons plus loin avec ce que Roméo Pacôme appelle la **fiche d'ordre complète** : celle qui ne laisse aucune place au malentendu avec votre SGI.

## Les six informations indispensables

| Information | Rôle | Exemple fictif |
|---|---|---|
| **Code client** | Identifie votre compte chez la SGI | CLI-00847 |
| **Symbole du titre** | Désigne précisément la valeur | ALPHA |
| **Sens** | Achat ou vente | Achat |
| **Quantité** | Nombre de titres | 10 |
| **Prix limite** | Maximum à l'achat, minimum à la vente | 5 050 FCFA |
| **Validité** | Période pendant laquelle l'ordre reste actif | Du 3 au 28 du mois |

Sans l'une de ces informations, la SGI ne peut pas exécuter correctement votre ordre, ou l'exécutera selon des règles par défaut que vous n'avez pas choisies.

## Les durées de validité

Le Règlement général de la BRVM (dans sa version de 2005, que les règles ultérieures ont pu préciser) décrit plusieurs durées de validité :

- **jour** : l'ordre n'est présenté qu'à la séance suivant sa transmission ;
- **à date déterminée** : l'ordre reste valable jusqu'à la séance indiquée ;
- **fin de mois** : jusqu'à la dernière séance du mois ;
- **jusqu'à exécution** : sans date, mais avec une durée de présentation limitée (trois mois dans ce texte).

Dans ce même texte, un ordre transmis **sans précision de validité** est considéré comme valable pour **une seule séance**. Les formules proposées varient selon les SGI et leurs plateformes : vérifiez celles que prévoit votre convention de compte.

## Exécution partielle ou « tout ou rien »

Par défaut, la quantité demandée est un **maximum** : vous pouvez être servi en plusieurs fois. La mention **« tout ou rien »** interdit l'exécution partielle : soit toute la quantité est exécutée, soit rien. Elle évite de se retrouver avec quelques titres seulement, mais réduit les chances d'exécution sur un titre peu échangé.

## Modifier ou annuler

Un ordre peut être modifié ou annulé **tant qu'il n'a pas été exécuté**. Faites-le le plus tôt possible : une demande transmise pendant la séance peut arriver trop tard. Gardez une trace écrite (courriel, capture de la plateforme) de chaque ordre et de chaque annulation.

## La provision

La SGI peut exiger que l'argent (pour un achat) ou les titres (pour une vente) soient disponibles **avant** de transmettre l'ordre. Sur une plateforme en ligne, un achat est refusé si le solde ne couvre pas le montant **et les frais**.

## Avant de signer la convention de compte

Quatre points méritent une lecture attentive : **les frais**, la **procédure en cas de panne** de la plateforme, le **délai pour contester** une opération, et les **conditions de résiliation**. Et une règle absolue : ne communiquez jamais vos codes d'accès, à personne.

> **À retenir**
> - Une fiche d'ordre complète : code client, symbole, sens, quantité, prix limite, validité.
> - Sans validité précisée, l'ordre risque de ne vivre qu'une séance.
> - Annulez ou modifiez tôt, et gardez une trace écrite.$academie$, 5, 8, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Perte latente, perte réelle et autres risques', 'perte-latente-et-perte-reelle', $academie$Le mot « perte » fait peur. Encore faut-il savoir de quelle perte on parle. La formation de Roméo Pacôme distingue clairement la perte **sur le papier** et la perte **définitive**, puis passe en revue les autres risques que tout débutant doit connaître.

## Deux sortes de pertes

| | Perte latente (ou virtuelle) | Perte réelle (ou définitive) |
|---|---|---|
| **Quand ?** | Le cours est sous votre prix de revient, mais vous n'avez pas vendu | Vous vendez sous votre prix de revient |
| **Réversible ?** | Oui, si le cours remonte | Non |
| **Ce qu'elle doit déclencher** | Une vérification des raisons de la baisse | Un bilan de la décision pour en tirer une leçon |

> **Exemple fictif**
> Aïcha a acheté des actions Bêta à 10 000 FCFA. Le cours tombe à 7 500 FCFA : elle a une **moins-value latente** de 2 500 FCFA par action. Si elle vend à 7 500 FCFA, cette perte devient **réelle et définitive**. Si elle garde ses titres et que le cours revient à 10 500 FCFA, la perte latente se transforme en gain.

## Attention au faux réconfort

« Tant que je n'ai pas vendu, je n'ai pas perdu » est vrai **seulement si la société reste solide**. Si la baisse s'explique par une dégradation durable (résultats en chute, dette excessive, perte d'un marché important), la valeur a bel et bien diminué, vendue ou non. Une perte latente n'est donc pas une raison d'ignorer les mauvaises nouvelles : c'est un signal pour **vérifier les fondamentaux**.

## Les autres risques à connaître

1. **Le risque de revenu inférieur aux attentes.** Une société peut réduire ou supprimer son dividende une année, à cause de difficultés, d'un gros investissement ou d'un choix stratégique. Comprenez la raison avant d'agir.
2. **Le risque de défaut**, surtout pour les obligations : l'émetteur peut ne pas payer ses intérêts ou ne pas rembourser à l'échéance. Plus le taux proposé est élevé, plus le risque est souvent important.
3. **Le risque de volatilité** : sur un titre peu échangé, quelques ordres suffisent à faire bouger fortement le cours.
4. **Le risque lié à l'investisseur lui-même** : impatience, investissement de l'argent du quotidien, décisions prises sous le coup de l'émotion. C'est souvent le plus grand de tous.

> **Attention**
> À la BRVM comme ailleurs, le risque zéro n'existe pas. Méfiez-vous de toute offre qui promet un capital garanti ou un rendement élevé sans risque.

> **À retenir**
> - Une perte latente devient réelle à la vente ; elle reste un signal à analyser.
> - Le dividende et le coupon ne sont jamais certains.
> - Le premier risque à maîtriser, c'est son propre comportement.$academie$, 4, 9, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 3
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Répartir entre obligations et actions : la base 30/70', 'la-repartition-30-70', $academie$Comment répartir son capital quand on débute ? La formation de Roméo Pacôme propose un point de départ simple : **30 % en obligations et 70 % en actions**. Voyons la logique de cette base et comment l'adapter.

## Deux moteurs complémentaires

| Poche | Rôle | Ce qu'elle apporte |
|---|---|---|
| **Obligations (30 %)** | Stabilisateur | Des coupons réguliers et des variations de valeur en général plus faibles |
| **Actions (70 %)** | Moteur de croissance | Des dividendes et une possible hausse du capital, avec plus de variations |

Quand les actions baissent, la poche obligataire amortit le choc et continue de verser des intérêts. Quand les actions montent, la part de 70 % fait progresser l'ensemble.

> **Exemple fictif : 1 000 000 FCFA répartis en 30/70**
> - 300 000 FCFA en obligations qui versent un coupon de 6 % par an : environ 18 000 FCFA d'intérêts par an, si l'émetteur paie comme prévu.
> - 700 000 FCFA en actions de plusieurs secteurs.
> - Si les actions baissent de 20 %, la poche actions passe à 560 000 FCFA ; le portefeuille total vaut environ 878 000 FCFA (coupons compris), soit une baisse d'environ 12 % au lieu de 20 %.

## Adapter la base à son profil

La base 30/70 convient à un investisseur **équilibré à dynamique**, avec un horizon d'au moins cinq ans. Elle doit être ajustée :

- **profil prudent ou horizon court** : davantage d'obligations et de placements peu risqués ;
- **profil dynamique et horizon très long** : la part d'actions peut être plus élevée, à condition de supporter de fortes baisses temporaires ;
- **à l'approche d'un objectif** (achat d'un terrain, études d'un enfant) : on réduit progressivement la part d'actions pour sécuriser le montant.

## Diversifier à l'intérieur de chaque poche

Répartir entre obligations et actions ne suffit pas. Dans la poche actions, variez les **secteurs** (banques, télécommunications, agro-industrie, énergie, distribution…) et les **pays** de l'UEMOA. Dans la poche obligations, ne concentrez pas tout sur un seul émetteur.

## Rééquilibrer une fois par an

Avec le temps, les proportions dérivent. Une fois par an, comparez votre répartition réelle à votre cible et corrigez, de préférence **en orientant les nouveaux versements** vers la poche en retard plutôt qu'en vendant.

> **À retenir**
> - 30 % d'obligations pour la stabilité, 70 % d'actions pour la croissance : un point de départ, pas une obligation.
> - Plus l'horizon est court, plus la part prudente doit grandir.
> - Diversifiez dans chaque poche et rééquilibrez une fois par an.$academie$, 4, 10, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 4
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Vivre de ses placements : les trois étapes', 'vivre-de-ses-placements', $academie$« Ne travaillez pas pour l'argent, faites en sorte que l'argent travaille pour vous » : cette idée, très répandue dans la littérature sur la liberté financière, résume l'objectif final de la méthode. Concrètement, **vivre de ses placements**, c'est payer une partie de ses dépenses avec les revenus du capital (dividendes, coupons), **sans entamer le capital lui-même**.

## Trois étapes plutôt qu'un saut

| Étape | Objectif | Ce que cela change |
|---|---|---|
| 1. **Le complément de revenu** | Les revenus du capital paient une dépense précise (internet, scolarité d'un enfant…) | La première preuve que la méthode fonctionne |
| 2. **Les charges fixes couvertes** | Les revenus du capital paient le loyer, les factures, les charges incompressibles | Le salaire devient plus libre |
| 3. **L'indépendance financière** | Les revenus du capital couvrent toutes les dépenses | Le travail devient un choix |

Penser en étapes rend l'objectif concret et motivant : chaque palier atteint est une victoire.

## Le calcul de base

Le capital nécessaire se calcule simplement : **revenu annuel souhaité ÷ rendement annuel supposé**.

> **Exemple fictif**
> Pour obtenir 12 000 000 FCFA de revenus par an avec un rendement supposé de 8 %, il faut 12 000 000 ÷ 0,08 = **150 000 000 FCFA** de capital. Pour un premier palier de 50 000 FCFA par mois (600 000 FCFA par an) avec un rendement supposé de 6 %, il faut 600 000 ÷ 0,06 = **10 000 000 FCFA**.
>
> Ces taux sont des **hypothèses de calcul**, pas des promesses : les dividendes varient d'une année à l'autre, peuvent baisser ou être supprimés, et des impôts sont prélevés à la source.

L'outil **Vivre de ses dividendes**, dans l'onglet Outils, fait ce calcul pour vous et estime la durée nécessaire selon votre capital de départ et votre effort mensuel.

## La voie réaliste : la régularité

Personne n'atteint ces montants d'un coup. La voie réaliste combine trois leviers :

1. **des versements mensuels réguliers**, même modestes ;
2. **le réinvestissement des dividendes**, pour que les revenus produisent à leur tour des revenus ;
3. **la durée** : dix à vingt ans, parfois plus.

Fixez-vous un **objectif de revenu mensuel** et suivez-le. Par exemple : « 50 000 FCFA de dividendes par mois dans huit ans ». Un objectif chiffré aide à rester discipliné quand le marché baisse.

> **À retenir**
> - Vivre de ses placements = payer ses dépenses avec les revenus du capital, sans le consommer.
> - Capital nécessaire = revenu annuel souhaité ÷ rendement supposé.
> - Avancez par paliers : complément, charges fixes, indépendance.$academie$, 4, 11, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 4
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Ce que les grands investisseurs nous apprennent', 'lecons-des-grands-investisseurs', $academie$La bibliothèque de Roméo Pacôme compte plusieurs classiques de l'investissement. Leurs auteurs ont investi sur d'autres marchés, à d'autres époques, mais certaines de leurs idées restent précieuses pour l'investisseur de la BRVM. En voici l'essentiel, résumé avec nos mots.

## Benjamin Graham : la marge de sécurité

Dans « L'investisseur intelligent », Benjamin Graham défend trois idées :

- **Investir, c'est analyser, protéger son capital et viser un gain raisonnable.** Ce qui ne remplit pas ces conditions relève de la spéculation.
- **La marge de sécurité** : acheter nettement moins cher que la valeur estimée, parce que toute estimation peut être fausse.
- **Le marché est comme un associé d'humeur changeante** qui vous propose chaque jour un prix. Vous pouvez accepter, refuser ou attendre : son prix du jour n'est pas un jugement sur l'entreprise.

Il distingue aussi l'investisseur **défensif**, qui veut peu d'efforts et peu d'erreurs (sociétés solides, dividendes réguliers, diversification), de l'investisseur **entreprenant**, qui accepte d'y consacrer beaucoup de temps.

## Peter Lynch : savoir ce que l'on possède

Le gérant américain Peter Lynch encourage le particulier à observer les entreprises qui l'entourent, tout en insistant sur trois règles :

- une bonne impression de client est **un point de départ pour étudier**, jamais une raison suffisante d'acheter ;
- il faut pouvoir **expliquer en quelques phrases simples** pourquoi on détient un titre ;
- on vend quand **l'histoire de départ n'est plus vraie**, pas parce que le cours a bougé.

Il recommande aussi de **classer** chaque société (croissance lente, valeur sûre, forte croissance, cyclique, redressement…) et de toujours **vérifier la dette**.

## Warren Buffett : la qualité dans la durée

Les idées associées à la méthode de Warren Buffett se résument ainsi : rester dans les **métiers que l'on comprend**, chercher un **avantage durable** face aux concurrents, juger l'**honnêteté et les choix des dirigeants**, préférer une **bonne entreprise à un prix correct** plutôt qu'une entreprise moyenne à bas prix, et la garder longtemps tant que l'activité reste solide.

## L'adaptation à la BRVM

Sur un marché où certains titres s'échangent peu, la marge de sécurité doit couvrir **deux risques** : l'erreur d'estimation et la **difficulté de revendre**. Un titre qui paraît bon marché mais qui ne s'échange presque jamais mérite une décote supplémentaire.

> **Exemple fictif**
> Koffi estime la valeur d'une action Gamma à environ 12 000 FCFA. Le titre s'échange peu. Plutôt que d'acheter à 11 500 FCFA, il se fixe un prix limite de 9 500 FCFA environ, soit une marge d'environ 20 % pour couvrir son incertitude et la faible liquidité. Il accepte que son ordre puisse ne jamais être exécuté.

> **À retenir**
> - Marge de sécurité : acheter nettement sous la valeur estimée.
> - Le cours du jour est une proposition, pas un verdict.
> - Comprendre ce qu'on possède, et vendre quand l'histoire change.$academie$, 4, 12, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 4
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.lessons (course_id, module_id, title, slug, content, duration_minutes, position, is_published)
select c.id, m.id, 'Votre plan d''action : du premier pas à la routine', 'votre-plan-daction', $academie$Chaque chapitre du livre de Roméo Pacôme se termine par un **« Passage à l'action »**. Cette dernière leçon les rassemble en un plan sur quatre semaines, suivi d'une routine simple pour durer.

## Le plan sur quatre semaines

| Semaine | Ce que vous faites |
|---|---|
| **1. Clarifier** | Écrire trois objectifs chiffrés (montant en FCFA et date). Se demander honnêtement comment on réagirait à une baisse de 10 %, puis de 20 % de son capital investi. |
| **2. Organiser** | Appliquer la règle des 70/10/10/10 (ou une version adaptée). Vérifier la réserve de sécurité. Décider du montant investi chaque mois. |
| **3. Étudier** | Choisir deux ou trois sociétés cotées dont vous connaissez les produits. Lire leurs résultats sur trois à cinq ans dans « Sociétés cotées » et noter leur famille, leur dette et leur historique de dividendes. |
| **4. Préparer** | Comparer au moins deux SGI agréées et leurs grilles de frais. Rassembler les documents d'ouverture de compte. Rédiger sa première fiche d'ordre complète. |

## S'entraîner sans risquer d'argent

Avant votre premier achat réel, vous pouvez **noter pendant un mois des achats imaginaires** dans un carnet ou un tableur : date, titre, prix, raison de l'achat. Suivez-les comme s'ils étaient réels. Vous découvrirez vos réactions face aux variations sans que cela vous coûte un franc.

## La routine qui dure

- **Chaque semaine, 15 minutes** : consulter le Bilan de clôture, les actualités officielles et votre portefeuille.
- **Chaque trimestre** : relire les résultats publiés des sociétés détenues et vérifier que les raisons d'achat restent vraies.
- **Chaque année** : rééquilibrer, revoir ses objectifs et son profil.
- **À chaque opération** : noter dans un **journal d'investissement** la raison de l'achat ou de la vente. Relire ce journal est le meilleur moyen de repérer ses propres biais.

## La règle des trois pièces du puzzle

Devant une information surprenante (rumeur, message de groupe, vidéo), Roméo Pacôme conseille de ne rien conclure tant qu'on n'a pas **au moins trois éléments qui concordent**, dont une **source officielle** : communiqué de la société, avis de la BRVM, décision de l'AMF-UMOA. Une information importante est toujours publiée officiellement.

> **Exemple fictif : la checklist d'Ama avant son premier achat**
> - Mes objectifs sont écrits, avec montant et date.
> - Ma réserve de sécurité est constituée.
> - Je connais mon profil et ma répartition cible.
> - J'ai choisi une SGI agréée et lu sa grille de frais.
> - J'ai étudié les comptes des sociétés retenues et je sais à quelle famille elles appartiennent.
> - Ma fiche d'ordre précise le prix limite et la validité.
> - Je n'investis que de l'argent dont je n'aurai pas besoin avant au moins cinq ans.

> **À retenir**
> - Quatre semaines pour passer de l'intention à un premier ordre préparé.
> - Une routine courte mais régulière vaut mieux qu'une surveillance quotidienne anxieuse.
> - Pas de décision sans source officielle.$academie$, 4, 13, true
from public.courses c
join public.course_modules m on m.course_id = c.id and m.position = 4
where c.slug = 'methode-romeo-pacome'
order by m.id limit 1
on conflict (course_id, slug) do update set module_id = excluded.module_id, title = excluded.title,
  content = excluded.content, duration_minutes = excluded.duration_minutes, position = excluded.position;
insert into public.quizzes (course_id, title, description, pass_score)
select c.id, 'Évaluation finale — La méthode de Roméo Pacôme', 'Dix questions pour vérifier que vous maîtrisez la méthode, de l''organisation du budget au premier ordre.', 70 from public.courses c
where c.slug = 'methode-romeo-pacome' and not exists (select 1 from public.quizzes z where z.course_id = c.id and z.title = 'Évaluation finale — La méthode de Roméo Pacôme');
delete from public.quiz_questions where quiz_id = (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'methode-romeo-pacome' and z.title = 'Évaluation finale — La méthode de Roméo Pacôme' order by z.created_at limit 1);
insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, position)
select (select z.id from public.quizzes z join public.courses c on c.id = z.course_id
  where c.slug = 'methode-romeo-pacome' and z.title = 'Évaluation finale — La méthode de Roméo Pacôme' order by z.created_at limit 1), v.question, v.options, v.correct, v.explanation, v.position
from (values
  (1, 'Selon la définition pratique popularisée par Robert Kiyosaki, qu''est-ce qu''un actif ?', array['Tout bien qui coûte cher', 'Un bien qui met de l''argent dans votre poche', 'Un bien acheté à crédit', 'Un bien que l''on peut revendre rapidement']::text[], 1, 'Un actif rapporte de l''argent (dividendes, coupons, loyers) ; un passif en retire.'),
  (2, 'Dans la règle des 70/10/10/10, à quoi sert l''épargne de développement ?', array['À acheter des actions spéculatives', 'À se former et à partager', 'À rembourser ses dettes', 'À payer le loyer']::text[], 1, 'Elle se partage entre la formation (livres, cours) et le partage ou le don.'),
  (3, 'Une grille prévoit 1 % de courtage avec un minimum de 1 000 FCFA. Quel est le coût réel d''un ordre de 20 000 FCFA ?', array['0,5 %', '1 %', '2 %', '5 %']::text[], 3, 'Le courtage calculé (200 FCFA) est inférieur au minimum : 1 000 FCFA sont facturés, soit 5 % de l''ordre.'),
  (4, 'Une société de plantations dont les résultats suivent le prix mondial du caoutchouc est une action…', array['défensive', 'cyclique', 'spéculative par nature', 'sans risque']::text[], 1, 'Ses résultats dépendent d''un cycle de prix : c''est la définition d''une valeur cyclique.'),
  (5, 'Vous habitez à Niamey. À quelle heure locale la séance normale de la BRVM ferme-t-elle ?', array['15 h 00', '16 h 00', '14 h 00', '17 h 00']::text[], 1, 'La séance ferme à 15 h 00 UTC ; le Niger vit à UTC+1, soit 16 h 00.'),
  (6, 'Depuis le 4 décembre 2025, quel est le délai de règlement-livraison à la BRVM ?', array['Le jour même', 'Deux jours ouvrés après l''exécution (J+2)', 'Trois jours ouvrés après l''exécution (J+3)', 'Une semaine']::text[], 1, 'La BRVM est passée de J+3 à J+2 le 4 décembre 2025.'),
  (7, 'Que signifie la mention « tout ou rien » sur un ordre ?', array['L''ordre est exécuté au meilleur prix disponible', 'L''ordre ne peut pas être exécuté partiellement', 'L''ordre est valable jusqu''à la fin du mois', 'L''ordre est annulé à la clôture']::text[], 1, 'Soit toute la quantité est exécutée, soit rien.'),
  (8, 'Vous avez acheté à 10 000 FCFA ; le cours est à 7 500 FCFA et vous n''avez pas vendu. Que constatez-vous ?', array['Une perte réelle et définitive', 'Une moins-value latente, qui doit vous inciter à vérifier les raisons de la baisse', 'Aucune perte, quoi qu''il arrive à la société', 'Un gain']::text[], 1, 'La perte n''est définitive qu''à la vente, mais une baisse durable des fondamentaux réduit la valeur même sans vendre.'),
  (9, 'Pour obtenir 600 000 FCFA de revenus par an avec un rendement supposé de 6 %, quel capital faut-il ?', array['3 600 000 FCFA', '6 000 000 FCFA', '10 000 000 FCFA', '36 000 000 FCFA']::text[], 2, '600 000 ÷ 0,06 = 10 000 000 FCFA, dans l''hypothèse d''un rendement constant.'),
  (10, 'Que recommande la règle des « trois pièces du puzzle » face à une rumeur ?', array['Agir vite avant les autres', 'Suivre l''avis du groupe le plus actif', 'Attendre au moins trois éléments concordants, dont une source officielle', 'Vendre par précaution']::text[], 2, 'Une information importante est toujours publiée officiellement : on vérifie avant d''agir.')
) as v(position, question, options, correct, explanation);
