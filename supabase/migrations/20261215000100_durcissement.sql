-- =============================================================================
-- BRVM PILOT · Migration 10 : durcissement (revue de sécurité P5)
-- =============================================================================
-- 1. TRUNCATE et TRIGGER ne sont jamais nécessaires aux rôles de l'API.
--    TRUNCATE contourne la RLS : on le retire par défense en profondeur (il n'est
--    pas exposé par l'API REST, mais aucun rôle public ne doit le détenir).
revoke truncate, trigger on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke truncate, trigger on tables from anon, authenticated;

-- 2. Fonctions de déclencheur : jamais appelables directement par l'API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_new_profile() from public, anon, authenticated;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- 3. Sources de données : les messages d'erreur, URL de flux et notes de licence
--    sont réservés aux administrateurs (la politique « écriture administrateur »
--    couvre déjà la lecture). Le public ne voit que l'état de la source de marché,
--    via une fonction qui n'expose aucune colonne sensible.
drop policy if exists "lecture publique" on public.data_sources;

create or replace function public.market_source_status(p_code text)
returns table (code text, name text, provider text, is_demo boolean, status text, last_sync_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.code, d.name, d.provider, d.is_demo, d.status, d.last_sync_at
  from public.data_sources d
  where d.code = p_code and d.kind = 'marche'
  limit 1;
$$;

revoke all on function public.market_source_status(text) from public;
grant execute on function public.market_source_status(text) to anon, authenticated;

comment on function public.market_source_status(text) is
  'État public d''une source de données de marché (sans message d''erreur ni configuration).';
