-- Deux adresses : support@ (assistance utilisateurs) et contact@ (communication générale).
-- Deux nouveaux objets dans le formulaire de contact : réclamation (assistance) et demande institutionnelle.
alter table public.contact_messages drop constraint if exists contact_messages_subject_check;
alter table public.contact_messages add constraint contact_messages_subject_check check (subject in (
  'question', 'compte', 'abonnement', 'reclamation',
  'autre', 'partenariat', 'institutionnel', 'donnees_personnelles'));
