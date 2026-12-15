-- =============================================================================
-- BOC : import manuel du PDF par un administrateur
-- -----------------------------------------------------------------------------
-- Quand le bulletin n'est pas encore trouvé sur brvm.org, l'administrateur peut
-- envoyer lui-même le PDF officiel. Le fichier transite par ce compartiment privé :
--  * aucune règle d'accès (RLS) n'est créée : seul le serveur (clé de service)
--    le lit, et l'envoi se fait par un lien signé, délivré après contrôle du rôle
--    administrateur côté serveur ;
--  * le fichier est lu, contrôlé (mêmes vérifications que l'import automatique)
--    puis supprimé aussitôt ; il n'est jamais rendu public.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('boc-manuel', 'boc-manuel', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;
