-- =============================================================================
-- BRVM PILOT — Migration 5 : ebook, paiements, abonnements, notifications, IA,
--                            événements d'usage, stockage
-- =============================================================================
-- Règles :
--  * Aucun numéro de carte bancaire n'est stocké (paiements délégués à un
--    prestataire externe ; seule une référence est conservée).
--  * Un paiement n'est JAMAIS confirmé côté client : seul un administrateur
--    (validation manuelle) ou un webhook vérifié (rôle service) peut le passer
--    au statut « reussi ».
-- =============================================================================

create table public.ebook_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  product_type text not null default 'ebook' check (product_type in ('ebook', 'accompagnement')),
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  cover_url text check (cover_url is null or cover_url ~* '^(https?://|/)'),
  price_fcfa integer not null check (price_fcfa >= 0),
  compare_at_price_fcfa integer check (compare_at_price_fcfa is null or compare_at_price_fcfa >= 0),
  purchase_url text check (purchase_url is null or purchase_url ~* '^https://'),
  benefits text[] not null default '{}',
  audience text[] not null default '{}',
  contents text[] not null default '{}',
  faq jsonb not null default '[]'::jsonb check (jsonb_typeof(faq) = 'array'),
  -- Témoignages : affichés uniquement s'ils sont authentiques ET autorisés ("autorise": true)
  testimonials jsonb not null default '[]'::jsonb check (jsonb_typeof(testimonials) = 'array'),
  file_info text not null default '',
  delivery_mode text not null default 'lien_externe'
    check (delivery_mode in ('lien_externe', 'telechargement_securise')),
  storage_path text, -- chemin dans le bucket privé « ebooks »
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger ebook_products_updated_at before update on public.ebook_products
  for each row execute function public.set_updated_at();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  purpose text not null check (purpose in ('ebook', 'abonnement', 'formation')),
  amount_fcfa integer not null check (amount_fcfa >= 0),
  currency text not null default 'XOF' check (currency = 'XOF'),
  provider text not null check (provider in ('lien_externe', 'manuel', 'mobile_money', 'agregateur')),
  provider_reference text check (provider_reference is null or char_length(provider_reference) <= 120),
  status text not null default 'en_attente'
    check (status in ('en_attente', 'reussi', 'echoue', 'rembourse', 'annule')),
  confirmed_via text check (confirmed_via is null or confirmed_via in ('validation_admin', 'webhook_verifie')),
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'reussi' or (confirmed_via is not null and confirmed_at is not null))
);

create index payments_user_idx on public.payments (user_id, created_at desc);
create index payments_status_idx on public.payments (status, created_at desc);
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

create table public.ebook_orders (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.ebook_products (id) on delete restrict,
  user_id uuid references public.profiles (id) on delete set null,
  customer_email text not null check (customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  amount_fcfa integer not null check (amount_fcfa >= 0),
  status text not null default 'en_attente' check (status in ('en_attente', 'payee', 'annulee', 'remboursee')),
  payment_id uuid references public.payments (id) on delete set null,
  download_count integer not null default 0 check (download_count >= 0),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'payee' or paid_at is not null)
);

create index ebook_orders_user_idx on public.ebook_orders (user_id);
create index ebook_orders_status_idx on public.ebook_orders (status, created_at desc);
create trigger ebook_orders_updated_at before update on public.ebook_orders
  for each row execute function public.set_updated_at();

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('gratuit', 'premium', 'expert')),
  name text not null,
  description text not null default '',
  price_fcfa integer not null check (price_fcfa >= 0),
  billing_period text not null default 'mensuel' check (billing_period in ('mensuel', 'annuel', 'aucun')),
  is_price_indicative boolean not null default true,
  features text[] not null default '{}',
  purchase_url text check (purchase_url is null or purchase_url ~* '^https://'),
  is_active boolean not null default true,
  position smallint not null default 0,
  updated_at timestamptz not null default now()
);

create trigger subscription_plans_updated_at before update on public.subscription_plans
  for each row execute function public.set_updated_at();

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_id uuid not null references public.subscription_plans (id) on delete restrict,
  status text not null default 'en_attente' check (status in ('en_attente', 'active', 'expiree', 'annulee')),
  starts_at timestamptz,
  ends_at timestamptz,
  source text not null check (source in ('validation_admin', 'paiement_verifie')),
  payment_id uuid references public.payments (id) on delete set null,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create index subscriptions_user_idx on public.subscriptions (user_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('citation_du_jour', 'dividende', 'academie', 'actualite', 'systeme')),
  title text not null check (char_length(title) between 2 and 160),
  body text not null default '' check (char_length(body) <= 1000),
  link text check (link is null or link ~ '^/[A-Za-z0-9/_?=&#%.-]*$'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default 'Nouvelle conversation' check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 40000),
  provider text,
  model text,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);

-- Événements d'usage anonymisables (statistiques d'administration)
create table public.app_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in
    ('vue_contenu', 'clic_ebook', 'clic_abonnement', 'partage', 'clic_accompagnement')),
  entity_type text check (entity_type is null or char_length(entity_type) <= 40),
  entity_id text check (entity_id is null or char_length(entity_id) <= 80),
  user_id uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index app_events_type_date_idx on public.app_events (event_type, created_at desc);

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.ebook_products enable row level security;
alter table public.payments enable row level security;
alter table public.ebook_orders enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.notifications enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.app_events enable row level security;

create policy "ebook : lecture des produits actifs" on public.ebook_products for select
  using (is_active or (select public.is_admin()));
create policy "ebook : admin" on public.ebook_products for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "paiements : lecture propriétaire ou admin" on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "paiements : écriture admin" on public.payments for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "commandes : lecture propriétaire ou admin" on public.ebook_orders for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "commandes : écriture admin" on public.ebook_orders for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "offres : lecture" on public.subscription_plans for select
  using (is_active or (select public.is_admin()));
create policy "offres : admin" on public.subscription_plans for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "abonnements : lecture propriétaire ou admin" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "abonnements : écriture admin" on public.subscriptions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "notifications : lecture propriétaire" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "notifications : marquer comme lue" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications : suppression propriétaire" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "notifications : envoi admin" on public.notifications for insert to authenticated
  with check ((select public.is_admin()));
-- L'utilisateur ne peut modifier que la date de lecture
revoke update on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;

create policy "conversations IA : propriétaire" on public.ai_conversations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "messages IA : propriétaire" on public.ai_messages for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.ai_conversations c
    where c.id = conversation_id and c.user_id = (select auth.uid())));

create policy "événements : enregistrement" on public.app_events for insert
  with check (user_id is null or user_id = (select auth.uid()));
create policy "événements : lecture admin" on public.app_events for select to authenticated
  using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- Fonctions d'administration
-- -----------------------------------------------------------------------------

-- Diffusion d'une notification à tous les utilisateurs (ou à ceux ayant activé une préférence)
create or replace function public.admin_broadcast_notification(
  p_kind text, p_title text, p_body text, p_link text, p_preference text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;

  insert into public.notifications (user_id, kind, title, body, link)
  select p.id, p_kind, p_title, coalesce(p_body, ''), p_link
  from public.profiles p
  where not p.suspended
    and (p_preference is null or coalesce((p.notification_preferences ->> p_preference)::boolean, false));
  get diagnostics v_count = row_count;

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'diffusion_notification', 'notification', null,
          jsonb_build_object('titre', p_title, 'destinataires', v_count, 'preference', p_preference));
  return v_count;
end;
$$;

-- Alerte dividende : notifie les détenteurs d'un titre (sans exposer leurs transactions)
create or replace function public.admin_notify_dividend_holders(p_dividend_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_symbol text;
  v_dpa numeric;
  v_date date;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;

  select s.symbol, d.amount_per_share, d.payment_date into v_symbol, v_dpa, v_date
  from public.dividends d join public.securities s on s.id = d.security_id
  where d.id = p_dividend_id;
  if not found then
    raise exception 'Dividende introuvable' using errcode = 'P0002';
  end if;

  insert into public.notifications (user_id, kind, title, body, link)
  select h.user_id, 'dividende',
         'Dividende annoncé : ' || v_symbol,
         'Un dividende de ' || v_dpa || ' FCFA par action a été enregistré'
           || coalesce(' (paiement prévu le ' || to_char(v_date, 'DD/MM/YYYY') || ')', '')
           || '. Vérifiez la source avant toute décision.',
         '/dividendes'
  from (
    select t.user_id
    from public.transactions t
    join public.dividends d on d.security_id = t.security_id and d.id = p_dividend_id
    group by t.user_id
    having sum(case when t.side = 'achat' then t.quantity else -t.quantity end) > 0
  ) h
  join public.profiles p on p.id = h.user_id
  where not p.suspended
    and coalesce((p.notification_preferences ->> 'alertes_dividendes')::boolean, true);
  get diagnostics v_count = row_count;

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'alerte_dividende', 'dividende', p_dividend_id::text,
          jsonb_build_object('destinataires', v_count));
  return v_count;
end;
$$;

-- Statistiques agrégées (aucune donnée personnelle détaillée)
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : rôle administrateur requis' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'inscriptions_total', (select count(*) from public.profiles),
    'inscriptions_30j', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'utilisateurs_actifs_30j', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'utilisateurs_premium', (select count(*) from public.profiles where role = 'premium'),
    'utilisateurs_suspendus', (select count(*) from public.profiles where suspended),
    'vues_contenu_30j', (select count(*) from public.app_events
                         where event_type = 'vue_contenu' and created_at > now() - interval '30 days'),
    'clics_ebook_30j', (select count(*) from public.app_events
                        where event_type = 'clic_ebook' and created_at > now() - interval '30 days'),
    'commandes_total', (select count(*) from public.ebook_orders),
    'commandes_payees', (select count(*) from public.ebook_orders where status = 'payee'),
    'revenus_confirmes_fcfa', (select coalesce(sum(amount_fcfa), 0) from public.payments where status = 'reussi'),
    'transactions_enregistrees', (select count(*) from public.transactions),
    'conversations_ia', (select count(*) from public.ai_conversations)
  );
end;
$$;

revoke all on function public.admin_broadcast_notification(text, text, text, text, text) from public, anon;
revoke all on function public.admin_notify_dividend_holders(uuid) from public, anon;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_broadcast_notification(text, text, text, text, text) to authenticated;
grant execute on function public.admin_notify_dividend_holders(uuid) to authenticated;
grant execute on function public.admin_stats() to authenticated;

-- -----------------------------------------------------------------------------
-- Stockage : images de contenus (public) et fichiers ebook (privé)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('contenus', 'contenus', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('ebooks', 'ebooks', false, 52428800, array['application/pdf', 'application/zip', 'application/epub+zip'])
on conflict (id) do nothing;

create policy "contenus : lecture publique" on storage.objects for select
  using (bucket_id = 'contenus');
create policy "contenus : écriture admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'contenus' and (select public.is_admin()));
create policy "contenus : modification admin" on storage.objects for update to authenticated
  using (bucket_id = 'contenus' and (select public.is_admin()));
create policy "contenus : suppression admin" on storage.objects for delete to authenticated
  using (bucket_id = 'contenus' and (select public.is_admin()));

-- Un fichier ebook n'est lisible (lien signé) que par l'admin ou un acheteur dont la
-- commande a été confirmée.
create policy "ebooks : lecture acheteurs confirmés" on storage.objects for select to authenticated
  using (bucket_id = 'ebooks' and (
    (select public.is_admin())
    or exists (
      select 1 from public.ebook_orders o
      join public.ebook_products p on p.id = o.product_id
      where o.user_id = (select auth.uid()) and o.status = 'payee' and p.storage_path = name)));
create policy "ebooks : écriture admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'ebooks' and (select public.is_admin()));
create policy "ebooks : suppression admin" on storage.objects for delete to authenticated
  using (bucket_id = 'ebooks' and (select public.is_admin()));
