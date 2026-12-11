-- =============================================================================
-- Bilan de la séance : notification du soir et notifications du navigateur
-- -----------------------------------------------------------------------------
-- * Nouveau type de notification « bilan_seance » (une seule par séance réelle).
-- * Préférence « bilan_du_soir » activée par défaut pour les nouveaux profils
--   (les profils existants sans la clé sont traités comme « activée » côté serveur).
-- * push_subscriptions : appareils ayant accepté les notifications (Web Push,
--   gratuit). Chaque membre ne voit et ne supprime que les siens ; l'ajout passe
--   par une fonction qui rattache l'appareil au membre connecté.
-- =============================================================================

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('citation_du_jour', 'dividende', 'academie', 'actualite', 'systeme', 'bilan_seance'));

-- Dédoublonnage des annonces (« une notification par séance »)
create index notifications_kind_title_idx on public.notifications (kind, title);

alter table public.profiles alter column notification_preferences set default
  '{"bilan_du_soir": true, "citation_du_jour": true, "alertes_dividendes": true, "actualites": false, "academie": true}'::jsonb;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Uniquement les services de notification des navigateurs (Chrome/Android, Firefox, Safari/iPhone, Edge)
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{20,200}={0,2}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{8,100}={0,2}$'),
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "push : lecture propriétaire" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "push : suppression propriétaire" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
-- Pas de politique d'ajout ni de modification : passage obligé par register_push_subscription.
revoke insert, update, truncate, trigger, references on public.push_subscriptions from authenticated, anon;

/**
 * Enregistre l'appareil du membre connecté. Si le même navigateur était rattaché
 * à un autre compte (appareil partagé), il est rattaché au compte connecté :
 * seul ce navigateur connaît l'adresse d'abonnement.
 */
create function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Authentification requise' using errcode = '42501';
  end if;
  if not exists (select 1 from public.push_subscriptions where endpoint = p_endpoint and user_id = v_user)
     and (select count(*) from public.push_subscriptions where user_id = v_user) >= 10 then
    raise exception 'Nombre maximal d''appareils atteint' using errcode = 'P0001';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_user, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
    where push_subscriptions.user_id is distinct from excluded.user_id
       or push_subscriptions.p256dh is distinct from excluded.p256dh
       or push_subscriptions.auth is distinct from excluded.auth;
end;
$$;

revoke all on function public.register_push_subscription(text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text) to authenticated;
