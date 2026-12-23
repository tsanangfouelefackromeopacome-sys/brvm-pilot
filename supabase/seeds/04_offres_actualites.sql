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

insert into public.subscription_plans (code, name, description, price_fcfa, billing_period, is_price_indicative, features, purchase_url, position, store_product_id) values
('gratuit', 'Gratuit', 'Pour découvrir la BRVM et commencer à apprendre.', 0, 'aucun', false,
 array['Tableau de bord et marché (cours de clôture officiels de la BRVM)', 'Portefeuille et suivi des dividendes',
       'Bilan de la séance chaque soir', 'BRVM Inspiration au quotidien', 'Lexique complet',
       'Académie : tous les parcours Débutant'], null, 1, null),
('premium', 'Premium + e-book', 'Achetez l''e-book « La BRVM pour les Nuls » et débloquez Premium dans BRVM PILOT.', 5000, 'aucun', false,
 array['Tout le plan Essentiel : Assistant PILOT IA et Vidéos BRVM', 'E-books « La BRVM pour les Nuls » et « Comment investir à la BRVM »',
       'Toute l''Académie : parcours Intermédiaire et Expert', 'Assistant PILOT IA étendu : plus de questions chaque jour', 'Alertes dividendes',
       'Archives complètes de BRVM Inspiration'], 'https://digitalagency.mychariow.shop/prd_zdl29x', 3, 'prd_zdl29x'),
('expert', 'Accompagnement', 'De zéro à votre premier investissement à la BRVM, accompagné pas à pas.', 30000, 'aucun', false,
 array['Tout le plan Premium + e-book', 'Mise en relation avec une SGI pour ouvrir votre compte-titres',
                   'Stratégie définie ensemble selon votre profil et vos objectifs',
                   'Liste d''actions à étudier, établie ensemble selon votre profil', 'Outils de suivi de portefeuille'], 'https://digitalagency.mychariow.shop/prd_m9s4lf', 4, 'prd_m9s4lf');
-- L'offre Essentiel (position 2) est créée, désactivée, par la migration 20261230000100_offre_essentiel.sql

-- Actualités : plus d'exemples de démonstration. Les publications officielles de la BRVM et de
-- l'AMF-UMOA sont collectées automatiquement (migration 21, tâche /api/cron/actus).

