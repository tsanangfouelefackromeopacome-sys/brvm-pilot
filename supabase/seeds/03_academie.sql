-- =============================================================================
-- SEED LOCAL — Académie BRVM PILOT : quiz d'origine
-- =============================================================================
-- Les cours, modules et leçons sont désormais créés par la migration
-- 20261222000200_academie_programme.sql, générée depuis content/academie/*.md
-- (npx tsx scripts/academie-sql.mts). Ce fichier ne garde que les trois quiz
-- d'origine, déjà présents en production.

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
