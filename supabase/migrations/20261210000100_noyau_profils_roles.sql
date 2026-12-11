-- =============================================================================
-- BRVM PILOT — Migration 1 : noyau (rôles, profils, journal admin, utilitaires)
-- =============================================================================
-- Principes :
--  * RLS activé sur TOUTES les tables.
--  * Les colonnes sensibles (rôle, suspension) ne sont modifiables que par des
--    fonctions SECURITY DEFINER qui vérifient le rôle administrateur.
--  * Aucune donnée recalculable n'est stockée inutilement.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Utilitaire : mise à jour automatique de updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Rôles applicatifs
-- -----------------------------------------------------------------------------
create table public.roles (
  code text primary key check (code in ('visiteur', 'gratuit', 'premium', 'administrateur')),
  libelle text not null,
  description text not null default '',
  rang smallint not null unique
);

insert into public.roles (code, libelle, description, rang) values
  ('visiteur', 'Visiteur', 'Personne non connectée : pages publiques uniquement.', 0),
  ('gratuit', 'Utilisateur gratuit', 'Compte créé : fonctionnalités essentielles.', 1),
  ('premium', 'Utilisateur Premium', 'Abonnement Premium ou Expert actif.', 2),
  ('administrateur', 'Administrateur', 'Gestion des contenus, utilisateurs et paramètres.', 3);

alter table public.roles enable row level security;
create policy "roles lisibles par tous" on public.roles for select using (true);

-- -----------------------------------------------------------------------------
-- Profils (1-1 avec auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '' check (char_length(full_name) <= 120),
  country text not null default '' check (char_length(country) <= 60),
  avatar_url text check (avatar_url is null or avatar_url ~* '^https?://'),
  role text not null default 'gratuit' references public.roles (code),
  suspended boolean not null default false,
  investor_level text not null default 'debutant'
    check (investor_level in ('debutant', 'intermediaire', 'avance')),
  onboarding_completed boolean not null default false,
  -- Préférences de notification (citation du jour, alertes dividendes, actualités…)
  notification_preferences jsonb not null default
    '{"citation_du_jour": true, "alertes_dividendes": true, "actualites": false, "academie": true}'::jsonb,
  -- L'assistant IA ne lit le portefeuille qu'avec l'accord explicite de l'utilisateur.
  ai_portfolio_access boolean not null default false,
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);
create index profiles_created_at_idx on public.profiles (created_at desc);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Fonction d'autorisation centrale (SECURITY DEFINER pour éviter la récursion RLS)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'administrateur'
      and p.suspended = false
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.profiles enable row level security;

create policy "profil lisible par son propriétaire"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profil modifiable par son propriétaire"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Privilèges par colonne : un utilisateur ne peut JAMAIS modifier son rôle,
-- sa suspension ou son e-mail via l'API.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, country, avatar_url, investor_level, onboarding_completed,
              notification_preferences, ai_portfolio_access, theme)
  on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated, anon;

-- Création automatique du profil à l'inscription
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Synchronisation de l'e-mail si l'utilisateur le change (après confirmation)
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- Journal des opérations administratives
-- -----------------------------------------------------------------------------
create table public.admin_logs (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(action) between 2 and 80),
  entity_type text not null check (char_length(entity_type) between 2 and 60),
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_logs_created_at_idx on public.admin_logs (created_at desc);
create index admin_logs_admin_idx on public.admin_logs (admin_id);

alter table public.admin_logs enable row level security;

create policy "journal lisible par les administrateurs"
  on public.admin_logs for select to authenticated
  using ((select public.is_admin()));

create policy "journal alimenté par les administrateurs"
  on public.admin_logs for insert to authenticated
  with check ((select public.is_admin()) and admin_id = (select auth.uid()));

-- Le journal est en ajout seul : ni modification, ni suppression via l'API.
revoke update, delete on public.admin_logs from authenticated, anon;

-- -----------------------------------------------------------------------------
-- Fonctions d'administration des utilisateurs (vérification côté base)
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_user_role(target_user uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_role text;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  if new_role not in ('gratuit', 'premium', 'administrateur') then
    raise exception 'Rôle invalide : %', new_role using errcode = '22023';
  end if;
  if target_user = (select auth.uid()) and new_role <> 'administrateur' then
    raise exception 'Vous ne pouvez pas retirer votre propre rôle administrateur' using errcode = '42501';
  end if;

  select role into old_role from public.profiles where id = target_user for update;
  if not found then
    raise exception 'Utilisateur introuvable' using errcode = 'P0002';
  end if;

  update public.profiles set role = new_role where id = target_user;

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'modification_role', 'profil', target_user::text,
          jsonb_build_object('ancien_role', old_role, 'nouveau_role', new_role));
end;
$$;

create or replace function public.admin_set_user_suspended(target_user uuid, is_suspended boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  if target_user = (select auth.uid()) then
    raise exception 'Vous ne pouvez pas suspendre votre propre compte' using errcode = '42501';
  end if;

  update public.profiles set suspended = is_suspended where id = target_user;
  if not found then
    raise exception 'Utilisateur introuvable' using errcode = 'P0002';
  end if;

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), case when is_suspended then 'suspension' else 'reactivation' end,
          'profil', target_user::text, '{}'::jsonb);
end;
$$;

revoke all on function public.admin_set_user_role(uuid, text) from public, anon;
revoke all on function public.admin_set_user_suspended(uuid, boolean) from public, anon;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;
grant execute on function public.admin_set_user_suspended(uuid, boolean) to authenticated;
