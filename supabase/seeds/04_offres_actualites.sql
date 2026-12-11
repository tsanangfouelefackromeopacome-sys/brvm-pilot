-- =============================================================================
-- SEED — Offres, ebook et actualités de démonstration (sans compte utilisateur)
-- =============================================================================

insert into public.ebook_products (slug, product_type, title, subtitle, description, cover_url, price_fcfa,
  compare_at_price_fcfa, purchase_url, benefits, audience, contents, faq, file_info, delivery_mode, is_active)
values
('la-brvm-pour-les-nuls', 'ebook', 'La BRVM pour les Nuls',
 'Le guide pour comprendre la bourse de l''UEMOA et faire ses premiers pas en toute sérénité.',
 'Un guide pédagogique pour découvrir le fonctionnement de la Bourse Régionale des Valeurs Mobilières, comprendre le vocabulaire de l''investisseur et préparer son premier investissement avec méthode.',
 '/images/ebook-couverture.jpg', 5000, 30000, 'https://digitalagency.mychariow.shop/prd_zdl29x',
 array['Comprendre le fonctionnement de la BRVM et de ses acteurs',
       'Maîtriser le vocabulaire essentiel : actions, dividendes, SGI, OPCVM…',
       'Savoir comment ouvrir un compte-titres et passer un ordre',
       'Structurer son apprentissage pas à pas'],
 array['Les débutants qui veulent comprendre la bourse avant d''investir',
       'Les épargnants de l''UEMOA et du Cameroun curieux de la BRVM',
       'Les étudiants et jeunes actifs qui veulent développer leur culture financière'],
 array['Guide principal (112 pages)', 'Document complémentaire (73 pages)'],
 '[{"q": "Sous quel format est livré l''ebook ?", "a": "L''ebook est livré au format numérique par la boutique en ligne après paiement."},
   {"q": "Comment se passe le paiement ?", "a": "Le paiement s''effectue sur la page sécurisée de notre boutique partenaire, qui propose les moyens de paiement disponibles dans votre pays."},
   {"q": "L''ebook remplace-t-il un conseiller financier ?", "a": "Non. Il s''agit d''un contenu éducatif. Il ne constitue pas un conseil en investissement personnalisé."}]'::jsonb,
 '2 fichiers numériques', 'lien_externe', true),
('accompagnement-premier-investissement', 'accompagnement', 'De zéro à ton premier investissement à la BRVM',
 'Un accompagnement pour passer de la théorie à la pratique, à ton rythme.',
 'Un programme d''accompagnement éducatif pour comprendre les étapes, préparer ses questions à une SGI et réaliser son premier investissement en connaissance de cause. Places limitées.',
 null, 30000, null, 'https://digitalagency.mychariow.shop/prd_m9s4lf',
 array['Un parcours guidé étape par étape', 'Des séances d''échange', 'Une méthode pour préparer son premier investissement'],
 array['Les débutants qui veulent être accompagnés'],
 array[]::text[], '[]'::jsonb, 'Places limitées', 'lien_externe', true);

insert into public.subscription_plans (code, name, description, price_fcfa, billing_period, is_price_indicative, features, position) values
('gratuit', 'Gratuit', 'Pour découvrir la BRVM et commencer à apprendre.', 0, 'aucun', false,
 array['Tableau de bord et marché (données de démonstration)', 'Portefeuille et suivi des dividendes',
       'BRVM Inspiration au quotidien', 'Lexique complet', 'Cours d''introduction de l''Académie'], 1),
('premium', 'Premium', 'Pour apprendre plus vite et suivre son patrimoine avec méthode.', 2500, 'mensuel', true,
 array['Tout le plan Gratuit', 'Toute l''Académie (cours avancés)', 'Assistant PILOT IA étendu',
       'Alertes dividendes', 'Archives complètes de BRVM Inspiration'], 2),
('expert', 'Expert', 'Pour les investisseurs qui veulent aller plus loin.', 5000, 'mensuel', true,
 array['Tout le plan Premium', 'Contenus experts et études de cas', 'Priorité sur les nouveautés',
       'Accès anticipé aux sessions en direct'], 3);

-- Actualités de démonstration (aucune source réelle, aucun contenu repris)
insert into public.news_articles (category, title, source_name, summary, published_at, status, is_demo, data_source_id)
select x.category, x.title, 'BRVM PILOT (démonstration)', x.summary, now() - (x.h || ' hours')::interval, 'publie', true,
       (select id from public.data_sources where code = 'actualites_manuelles')
from (values
  ('education_financiere', 'Exemple : comment lire une annonce de dividende',
   'Article d''exemple pour la démonstration. Les actualités réelles seront saisies par l''équipe avec un résumé original et un lien vers la source.', 5),
  ('actualites_brvm', 'Exemple : point hebdomadaire du marché',
   'Article d''exemple pour la démonstration. Aucun chiffre réel n''est présenté ici.', 30),
  ('economie_uemoa', 'Exemple : les grands indicateurs économiques de l''UEMOA',
   'Article d''exemple pour la démonstration. Les sources officielles seront citées pour chaque actualité réelle.', 54),
  ('dividendes', 'Exemple : calendrier des dividendes à surveiller',
   'Article d''exemple pour la démonstration. Consultez la page Dividendes pour le calendrier (données fictives).', 80)
) as x(category, title, summary, h);

