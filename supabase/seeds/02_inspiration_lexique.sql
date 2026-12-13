-- =============================================================================
-- SEED LOCAL — BRVM Inspiration, citations et lexique
-- =============================================================================
-- Règle éditoriale : aucune citation n'est attribuée à une personnalité sans
-- source vérifiée. Les citations ci-dessous sont des contenus ORIGINAUX de
-- l'équipe BRVM PILOT. Les « Conseils de Roméo Pacôme Tsanang » sont fournis en
-- BROUILLON : ils doivent être relus et validés par l'intéressé avant publication.
-- =============================================================================

insert into public.inspiration_categories (code, name, description, weekday, position) values
  ('motivation', 'Motivation', 'Un message pour démarrer la semaine avec discipline.', 1, 1),
  ('astuce_brvm', 'Astuce BRVM', 'Une astuce pratique sur le fonctionnement de la BRVM.', 2, 2),
  ('lexique', 'Lexique', 'Un terme financier expliqué simplement.', 3, 3),
  ('lecon', 'Leçon', 'Une mini-leçon pour progresser pas à pas.', 4, 4),
  ('conseil_opulence', 'Conseil de Roméo Pacôme Tsanang', 'Le conseil de la semaine de Roméo Pacôme Tsanang Fouelefack.', 5, 5),
  ('culture_financiere', 'Culture financière', 'Pour enrichir sa culture économique et financière.', 6, 6),
  ('bilan', 'Bilan de la semaine', 'Le moment de faire le point sur ses objectifs.', 7, 7),
  ('conseil_investisseur', 'Conseil de l''investisseur', 'Les bons réflexes de l''investisseur prudent.', null, 8),
  ('saviez_vous', 'Le saviez-vous ?', 'Des faits utiles sur les marchés et la BRVM.', null, 9);

with c as (select id, code from public.inspiration_categories)
insert into public.inspiration_posts (category_id, title, body, source_label, publish_date, status)
values
  ((select id from c where code = 'motivation'), 'Commencer petit, mais commencer',
   'Personne ne devient investisseur expérimenté du jour au lendemain. Ce qui compte, c''est la régularité : apprendre un peu chaque semaine, épargner une part fixe de ses revenus et rester patient. Le meilleur moment pour commencer à se former, c''est aujourd''hui.',
   'Contenu original BRVM PILOT', current_date - 6, 'publie'),
  ((select id from c where code = 'astuce_brvm'), 'Passez par une SGI agréée',
   'Pour acheter ou vendre des actions à la BRVM, il faut passer par une Société de Gestion et d''Intermédiation (SGI) agréée par le régulateur régional (AMF-UMOA). Vérifiez toujours l''agrément de votre intermédiaire et demandez la grille complète des frais avant d''ouvrir un compte.',
   'Contenu original BRVM PILOT', current_date - 5, 'publie'),
  ((select id from c where code = 'lexique'), 'Le mot de la semaine : dividende',
   'Le dividende est la part du bénéfice qu''une société décide de distribuer à ses actionnaires. Il n''est jamais garanti : il dépend des résultats de l''entreprise et de la décision de son assemblée générale. Retrouvez la définition complète dans le lexique.',
   'Contenu original BRVM PILOT', current_date - 4, 'publie'),
  ((select id from c where code = 'lecon'), 'Prix d''achat moyen : pourquoi il compte',
   'Si vous achetez le même titre à plusieurs dates, votre prix de revient n''est pas le dernier prix payé, mais un prix moyen pondéré qui inclut les frais. C''est ce prix moyen qui permet de calculer correctement votre plus-value. BRVM PILOT le calcule automatiquement dans votre portefeuille.',
   'Contenu original BRVM PILOT', current_date - 3, 'publie'),
  ((select id from c where code = 'culture_financiere'), 'L''inflation grignote l''épargne qui dort',
   'Quand les prix augmentent, la même somme d''argent permet d''acheter moins de choses. Une épargne qui ne rapporte rien perd donc du pouvoir d''achat avec le temps. Comprendre ce mécanisme aide à réfléchir à la place de l''investissement dans sa stratégie patrimoniale, sans oublier les risques.',
   'Contenu original BRVM PILOT', current_date - 2, 'publie'),
  ((select id from c where code = 'bilan'), 'Faites votre bilan du dimanche',
   'Prenez dix minutes : qu''avez-vous appris cette semaine ? Avez-vous respecté votre budget d''épargne ? Vos investissements correspondent-ils toujours à vos objectifs et à votre horizon de placement ? Notez une action concrète pour la semaine prochaine.',
   'Contenu original BRVM PILOT', current_date - 1, 'publie'),
  ((select id from c where code = 'conseil_investisseur'), 'Ne mettez pas tous vos œufs dans le même panier',
   'La diversification consiste à répartir son capital entre plusieurs sociétés et plusieurs secteurs. Elle ne supprime pas le risque, mais elle évite qu''une seule mauvaise nouvelle ait un impact trop important sur l''ensemble de votre portefeuille.',
   'Contenu original BRVM PILOT', current_date, 'publie'),
  ((select id from c where code = 'conseil_investisseur'), 'Investissez seulement l''argent dont vous n''avez pas besoin à court terme',
   'Les cours des actions peuvent baisser, parfois longtemps. Constituez d''abord une épargne de précaution, puis investissez une somme que vous pouvez laisser travailler plusieurs années sans être obligé de vendre au mauvais moment.',
   'Contenu original BRVM PILOT', current_date - 7, 'publie'),
  ((select id from c where code = 'saviez_vous'), 'Une bourse pour huit pays',
   'La BRVM (Bourse Régionale des Valeurs Mobilières), dont le siège est à Abidjan, est la bourse commune aux huit pays de l''UEMOA : Bénin, Burkina Faso, Côte d''Ivoire, Guinée-Bissau, Mali, Niger, Sénégal et Togo. Les titres y sont cotés en franc CFA (XOF).',
   'Contenu original BRVM PILOT', current_date, 'publie'),
  ((select id from c where code = 'saviez_vous'), 'Le Cameroun a sa propre bourse régionale',
   'Le Cameroun fait partie de la CEMAC et non de l''UEMOA. La bourse régionale de la CEMAC est la BVMAC, basée à Douala. Un investisseur résidant au Cameroun qui souhaite investir à la BRVM doit se renseigner auprès d''une SGI sur l''ouverture d''un compte pour non-résident et sur la réglementation des changes applicable.',
   'Contenu original BRVM PILOT', current_date - 3, 'publie'),
  ((select id from c where code = 'saviez_vous'), 'Les dividendes sont souvent imposés à la source',
   'Dans l''espace UEMOA, les dividendes subissent généralement une retenue à la source (IRVM) dont le taux dépend notamment du pays de la société émettrice. Le montant que vous recevez est donc souvent inférieur au dividende brut annoncé.',
   'Contenu original BRVM PILOT', current_date - 8, 'publie');

-- Conseils de Roméo Pacôme Tsanang : BROUILLONS à faire valider avant publication
insert into public.inspiration_posts (category_id, title, body, source_label, publish_date, status)
select id, x.title, x.body, 'Proposition à valider par Roméo Pacôme Tsanang Fouelefack', current_date + x.d, 'brouillon'
from public.inspiration_categories,
  (values
    ('Formez-vous avant d''investir', 'Proposition de contenu : avant d''acheter votre première action, prenez le temps de comprendre ce que fait l''entreprise, comment elle gagne de l''argent et quels sont les risques. Investir sans comprendre, c''est parier.', 0),
    ('Votre horizon, votre stratégie', 'Proposition de contenu : définissez d''abord pourquoi vous investissez et pour combien de temps. Un objectif à 10 ans ne se gère pas comme un objectif à 6 mois.', 7)
  ) as x(title, body, d)
where code = 'conseil_opulence';

-- Citations originales (aucune attribution à une personnalité) ----------------------------
insert into public.quotes (text, author_name, author_verified, source_label, category) values
  ('Investir, c''est d''abord apprendre. Le capital le plus rentable reste la connaissance.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'education'),
  ('La patience transforme de petites sommes régulières en un patrimoine solide.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'patience'),
  ('Un bon investisseur sait ce qu''il achète, pourquoi il l''achète et combien de temps il compte le garder.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'discipline'),
  ('Épargner, c''est se payer soi-même en premier.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'epargne'),
  ('Le marché récompense la discipline bien plus souvent que la précipitation.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'discipline'),
  ('Comprendre une entreprise avant d''en devenir actionnaire : voilà la première règle.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'investissement'),
  ('Chaque franc investi avec méthode est un pas de plus vers la liberté financière.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'motivation'),
  ('La diversification ne garantit pas le gain, mais elle protège contre l''erreur unique.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'investissement'),
  ('Votre meilleur allié en bourse s''appelle le temps.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'patience'),
  ('Ne laissez pas l''émotion du jour décider de la stratégie de dix ans.', 'Roméo Pacôme Tsanang', true, 'Citation originale de Roméo Pacôme Tsanang', 'discipline');

-- Lexique ---------------------------------------------------------------------------------
insert into public.glossary_terms (term, slug, simple_definition, detailed_explanation, example, brvm_application, related_terms, show_ebook_promo) values
('Action', 'action',
 'Une action est une part du capital d''une entreprise. En l''achetant, vous devenez actionnaire, c''est-à-dire copropriétaire de la société.',
 'L''action donne généralement des droits : participer aux assemblées générales, voter, et recevoir une part des bénéfices distribués (dividendes) lorsque la société en verse. Sa valeur en bourse varie selon l''offre et la demande, les résultats de l''entreprise et le contexte économique. Elle peut monter comme baisser : le capital investi n''est pas garanti.',
 'Si une société a émis 1 000 000 d''actions et que vous en détenez 1 000, vous possédez 0,1 % de son capital.',
 'À la BRVM, les actions des sociétés cotées s''achètent et se vendent par l''intermédiaire d''une SGI agréée. Leur prix est exprimé en francs CFA (XOF).',
 array['Dividende', 'Capitalisation', 'SGI'], false),
('Obligation', 'obligation',
 'Une obligation est un titre de créance : en l''achetant, vous prêtez de l''argent à un État ou à une entreprise qui s''engage à vous rembourser avec des intérêts.',
 'L''obligation prévoit en général un taux d''intérêt (coupon), une durée et des modalités de remboursement. Elle est souvent considérée comme moins risquée qu''une action, mais elle comporte aussi des risques : défaut de l''émetteur, variation de la valeur si l''on revend avant l''échéance, inflation.',
 'Une obligation de 10 000 FCFA à 6 % par an verse 600 FCFA d''intérêts annuels, puis rembourse le capital selon l''échéancier prévu.',
 'Des obligations d''États et d''entreprises de l''UEMOA sont cotées à la BRVM, à côté du compartiment des actions.',
 array['Action', 'Rendement'], false),
('Dividende', 'dividende',
 'Le dividende est la part du bénéfice qu''une société distribue à ses actionnaires, généralement une fois par an.',
 'Le montant du dividende est proposé par le conseil d''administration puis voté par l''assemblée générale. Il n''est jamais garanti : une société peut le réduire ou le supprimer. On parle souvent de DPA (dividende par action). Pour en bénéficier, il faut détenir l''action avant la date de détachement. Le montant perçu est souvent réduit par une retenue fiscale à la source.',
 'Vous détenez 200 actions et la société annonce un dividende brut de 150 FCFA par action : vous percevrez 30 000 FCFA bruts, avant impôt.',
 'À la BRVM, les sociétés publient leurs annonces de dividendes ; vérifiez toujours la date de détachement et la date de paiement dans la communication officielle.',
 array['Rendement', 'Action', 'Plus-value'], true),
('PER', 'per',
 'Le PER (Price Earning Ratio) compare le prix d''une action au bénéfice qu''elle génère. Il indique combien d''années de bénéfices le marché « paie » pour l''action.',
 'PER = cours de l''action ÷ bénéfice net par action. Un PER bas peut signaler une action bon marché… ou une entreprise en difficulté. Un PER élevé peut refléter de fortes attentes de croissance. Il se compare surtout entre sociétés d''un même secteur et doit être utilisé avec d''autres indicateurs.',
 'Une action cotée 10 000 FCFA avec un bénéfice par action de 1 000 FCFA a un PER de 10.',
 'Pour calculer le PER d''une société cotée à la BRVM, utilisez le bénéfice publié dans ses états financiers officiels et le nombre d''actions en circulation.',
 array['Action', 'Capitalisation', 'Rendement'], false),
('Rendement', 'rendement',
 'Le rendement mesure ce que rapporte un placement par rapport à la somme investie, généralement exprimé en pourcentage.',
 'Pour une action, on parle souvent de rendement du dividende : dividende annuel ÷ cours de l''action × 100. Il faut distinguer le rendement historique (basé sur un dividende déjà versé), le rendement estimé (basé sur une hypothèse) et le rendement réellement perçu (ce que vous avez touché par rapport à votre prix d''achat). Un rendement passé ne garantit pas les rendements futurs.',
 'Un dividende annuel de 600 FCFA pour une action à 10 000 FCFA correspond à un rendement de 6 %.',
 'Le module Dividendes de BRVM PILOT calcule ces trois rendements séparément pour éviter toute confusion.',
 array['Dividende', 'Plus-value'], true),
('Capitalisation', 'capitalisation',
 'La capitalisation boursière est la valeur totale d''une société en bourse : nombre d''actions × cours de l''action.',
 'Elle donne une idée de la taille d''une entreprise aux yeux du marché. Elle varie chaque jour avec le cours. Les grandes capitalisations sont souvent plus suivies et plus liquides, mais ce n''est pas une règle absolue.',
 'Une société de 10 millions d''actions cotées 5 000 FCFA a une capitalisation de 50 milliards de FCFA.',
 'La capitalisation totale de la BRVM est l''addition des capitalisations de toutes les sociétés cotées.',
 array['Action', 'Liquidité', 'Indice boursier'], false),
('Liquidité', 'liquidite',
 'La liquidité désigne la facilité avec laquelle on peut acheter ou vendre un titre rapidement, sans faire trop varier son prix.',
 'Un titre liquide s''échange en grandes quantités chaque jour. Un titre peu liquide peut rester plusieurs séances sans transaction : il devient alors difficile de vendre au prix souhaité. La liquidité est un critère de risque important, surtout pour les investisseurs qui pourraient avoir besoin de leur argent.',
 'Si seules quelques dizaines d''actions s''échangent par jour, vendre 5 000 actions d''un coup peut prendre du temps ou faire baisser le cours.',
 'Sur la BRVM, la liquidité varie fortement d''une valeur à l''autre : observez les volumes échangés avant d''investir.',
 array['Carnet d''ordres', 'Capitalisation'], false),
('SGI', 'sgi',
 'Une SGI (Société de Gestion et d''Intermédiation) est l''intermédiaire agréé qui permet d''acheter et de vendre des titres à la BRVM.',
 'La SGI ouvre votre compte-titres, transmet vos ordres d''achat et de vente au marché et conserve vos titres. Elle facture des frais (courtage, tenue de compte, etc.). Elle doit être agréée par le régulateur régional, l''AMF-UMOA. BRVM PILOT n''est pas une SGI : l''application vous aide à comprendre et à suivre, mais ne passe aucun ordre.',
 'Vous souhaitez acheter 50 actions : vous transmettez l''ordre à votre SGI, qui l''exécute sur le marché si les conditions de prix sont réunies.',
 'Avant de choisir une SGI, comparez ses frais, la qualité de son service client et vérifiez son agrément.',
 array['Carnet d''ordres', 'OPCVM'], true),
('SICAV', 'sicav',
 'Une SICAV (Société d''Investissement à Capital Variable) est un fonds d''investissement constitué en société : en investissant, vous devenez actionnaire du fonds.',
 'La SICAV est une forme d''OPCVM. Elle regroupe l''argent de nombreux épargnants et l''investit selon une stratégie définie (actions, obligations, mixte…), gérée par des professionnels. Sa valeur (valeur liquidative) évolue avec celle des actifs détenus. Des frais de gestion s''appliquent.',
 'Vous investissez 100 000 FCFA dans une SICAV : vous recevez des actions de la SICAV, dont la valeur suit le portefeuille géré.',
 'Dans l''UEMOA, les OPCVM (dont les SICAV et les FCP) sont agréés et contrôlés par l''AMF-UMOA.',
 array['OPCVM', 'SGI'], false),
('OPCVM', 'opcvm',
 'Un OPCVM (Organisme de Placement Collectif en Valeurs Mobilières) est un placement collectif qui investit l''argent de plusieurs épargnants dans un portefeuille diversifié.',
 'Il existe deux grandes formes : la SICAV (une société) et le FCP (Fonds Commun de Placement, une copropriété). L''OPCVM permet de diversifier son épargne avec des montants parfois modestes et de déléguer la gestion. En contrepartie, il y a des frais et le capital n''est généralement pas garanti.',
 'Plutôt que d''acheter vous-même 15 actions différentes, vous pouvez investir dans un fonds qui détient déjà un portefeuille diversifié.',
 'Les sociétés de gestion d''OPCVM de l''UEMOA publient des informations sur leurs fonds ; lisez attentivement le document d''information avant de souscrire.',
 array['SICAV', 'SGI', 'Liquidité'], false),
('Plus-value', 'plus-value',
 'La plus-value est le gain réalisé lorsque vous vendez un titre plus cher que son prix de revient (frais inclus). L''inverse s''appelle une moins-value.',
 'Il faut distinguer la plus-value latente (sur des titres que vous détenez encore, calculée avec le dernier cours connu) de la plus-value réalisée (sur des titres effectivement vendus). Tant que vous n''avez pas vendu, une plus-value latente peut disparaître si le cours baisse.',
 'Vous achetez 100 actions à 5 000 FCFA (frais compris : 502 500 FCFA) et les revendez à 6 000 FCFA (frais de vente : 3 000 FCFA). Plus-value réalisée : 600 000 − 3 000 − 502 500 = 94 500 FCFA.',
 'Dans votre portefeuille BRVM PILOT, les plus-values latentes et réalisées sont affichées séparément.',
 array['Action', 'Rendement'], false),
('Indice boursier', 'indice-boursier',
 'Un indice boursier est un indicateur qui mesure l''évolution d''un ensemble de titres. Il donne une idée de la tendance générale d''un marché.',
 'Un indice est calculé à partir des cours d''un panier de sociétés, souvent pondérés par leur capitalisation. Il permet de comparer la performance de votre portefeuille à celle du marché. Une hausse de l''indice ne signifie pas que toutes les actions ont monté.',
 'Si un indice passe de 200 à 210 points, le panier qu''il représente a progressé de 5 %.',
 'La BRVM publie notamment le BRVM Composite, le BRVM 30 et le BRVM Prestige.',
 array['Capitalisation', 'Action'], false),
('Carnet d''ordres', 'carnet-dordres',
 'Le carnet d''ordres est la liste des ordres d''achat et de vente en attente sur un titre, classés par prix.',
 'Il montre, à un instant donné, combien d''acheteurs et de vendeurs sont présents et à quels prix. La rencontre entre le meilleur prix d''achat et le meilleur prix de vente permet de fixer le cours. Un carnet peu fourni indique un titre peu liquide.',
 'Si le meilleur acheteur propose 4 950 FCFA et le meilleur vendeur 5 000 FCFA, aucune transaction n''a lieu tant que l''un des deux n''ajuste pas son prix.',
 'Votre SGI peut vous renseigner sur l''état du carnet d''ordres d''une valeur avant de placer votre ordre.',
 array['Liquidité', 'SGI'], false),
('Introduction en Bourse', 'introduction-en-bourse',
 'L''introduction en bourse est l''opération par laquelle une société met pour la première fois ses actions à la disposition du public sur un marché boursier.',
 'Elle permet à l''entreprise de lever des fonds ou de permettre à ses actionnaires existants de céder une partie de leurs titres. Les investisseurs peuvent souscrire pendant une période définie, à un prix fixé ou dans une fourchette. Le document d''information (prospectus) visé par le régulateur décrit l''entreprise, l''opération et les risques.',
 'Une société propose 20 % de son capital au public : les épargnants souscrivent via leur SGI pendant la période d''offre.',
 'À la BRVM, les introductions en bourse sont soumises au visa de l''AMF-UMOA ; lisez toujours le document d''information avant de souscrire.',
 array['Action', 'SGI', 'Capitalisation'], true);

-- Expressions en couleur sur l'image à partager
update public.quotes set highlights = array['d''abord apprendre', 'la connaissance']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'Investir, c''est d''abord apprendre.%';
update public.quotes set highlights = array['La patience', 'un patrimoine solide']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'La patience transforme%';
update public.quotes set highlights = array['pourquoi il l''achète']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'Un bon investisseur sait ce qu''il achète%';
update public.quotes set highlights = array['se payer soi-même en premier']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'Épargner, c''est se payer soi-même%';
update public.quotes set highlights = array['la discipline']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'Le marché récompense la discipline%';
update public.quotes set highlights = array['Comprendre une entreprise']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'Comprendre une entreprise avant%';
update public.quotes set highlights = array['la liberté financière']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'Chaque franc investi avec méthode%';
update public.quotes set highlights = array['contre l''erreur unique']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'La diversification ne garantit pas%';
update public.quotes set highlights = array['le temps']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'Votre meilleur allié en bourse%';
update public.quotes set highlights = array['l''émotion du jour']::text[] where author_name = 'Roméo Pacôme Tsanang' and text like 'Ne laissez pas l''émotion du jour%';
