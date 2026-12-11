-- =============================================================================
-- BRVM PILOT — Migration 15 : activation automatique après un achat sur la boutique
-- -----------------------------------------------------------------------------
-- Un achat n'active un accès QUE s'il est confirmé par la boutique (Chariow) :
--   * soit le membre saisit le code de sa commande, et le serveur interroge l'API
--     de la boutique (vente « completed » ou « settled », produit reconnu) ;
--   * soit la boutique notifie la vente (Pulse signé, vérifié côté serveur) et le
--     compte BRVM PILOT ayant la même adresse e-mail est activé, y compris s'il
--     est créé plus tard.
-- Une vente n'active qu'un seul compte. Les écritures passent uniquement par des
-- fonctions réservées au rôle serveur (service_role).
-- =============================================================================

-- Produit de la boutique associé à chaque offre payante
alter table public.subscription_plans
  add column store_product_id text unique check (store_product_id is null or store_product_id ~ '^prd_[A-Za-z0-9]{2,40}$');
update public.subscription_plans set store_product_id = 'prd_zdl29x' where code = 'premium';
update public.subscription_plans set store_product_id = 'prd_m9s4lf' where code = 'expert';

-- Paiement confirmé par l'API du prestataire
alter table public.payments drop constraint if exists payments_confirmed_via_check;
alter table public.payments add constraint payments_confirmed_via_check
  check (confirmed_via is null or confirmed_via in ('validation_admin', 'webhook_verifie', 'api_verifiee'));

create table public.store_purchases (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'chariow' check (provider = 'chariow'),
  sale_id text not null unique check (sale_id ~ '^sal_[A-Za-z0-9]{2,60}$'),
  store_product_id text not null check (char_length(store_product_id) <= 60),
  plan_code text not null check (plan_code in ('premium', 'expert')),
  customer_email text check (customer_email is null or (char_length(customer_email) <= 254 and customer_email = lower(customer_email))),
  amount numeric(14, 2),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  sold_at timestamptz,
  source text not null check (source in ('code_membre', 'notification_boutique')),
  user_id uuid references public.profiles (id) on delete set null,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  -- Compte supprimé : user_id repasse à null (l'acheteur peut réactiver avec un nouveau compte)
  check (user_id is null or claimed_at is not null)
);
create index store_purchases_email_idx on public.store_purchases (customer_email) where user_id is null;
create index store_purchases_user_idx on public.store_purchases (user_id);

alter table public.store_purchases enable row level security;
create policy store_purchases_admin_read on public.store_purchases for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.store_purchases from anon, authenticated;

-- Active l'offre d'un achat confirmé pour un compte (interne)
create or replace function public.grant_store_purchase(p_purchase_id uuid, p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.store_purchases%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_start timestamptz;
  v_payment uuid;
  v_sub uuid;
  v_current text;
begin
  select * into v_p from public.store_purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'Achat introuvable' using errcode = 'P0002';
  end if;
  if v_p.user_id is not null then
    if v_p.user_id = p_user_id then
      return v_p.subscription_id;
    end if;
    raise exception 'Cet achat a déjà activé un autre compte' using errcode = '23505';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and not suspended) then
    raise exception 'Compte introuvable ou suspendu' using errcode = 'P0002';
  end if;
  select * into v_plan from public.subscription_plans where code = v_p.plan_code;

  -- Un accès Accompagnement déjà actif et sans limite n'est pas remplacé par un accès Premium
  select sp.code into v_current from public.subscriptions s join public.subscription_plans sp on sp.id = s.plan_id
  where s.user_id = p_user_id and s.status = 'active' and s.ends_at is null
  order by (sp.code = 'expert') desc limit 1;

  insert into public.payments (user_id, purpose, amount_fcfa, provider, provider_reference, status, confirmed_via, confirmed_at, metadata)
  values (p_user_id, 'abonnement', v_plan.price_fcfa, 'lien_externe', v_p.sale_id, 'reussi', 'api_verifiee', now(),
          jsonb_build_object('boutique', 'chariow', 'produit', v_p.store_product_id, 'montant_boutique', v_p.amount,
                             'devise_boutique', v_p.currency, 'source', v_p.source))
  returning id into v_payment;

  if v_current = 'expert' and v_p.plan_code = 'premium' then
    v_sub := null;
  else
    select now() into v_start;
    update public.subscriptions set status = 'expiree' where user_id = p_user_id and status = 'active';
    -- Une demande manuelle en attente devient sans objet
    update public.payments set status = 'annule'
      where id in (select payment_id from public.subscriptions where user_id = p_user_id and status = 'en_attente') and status = 'en_attente';
    update public.subscriptions set status = 'annulee' where user_id = p_user_id and status = 'en_attente';
    -- Achat unique : accès sans limite de durée
    insert into public.subscriptions (user_id, plan_id, status, starts_at, ends_at, source, payment_id)
    values (p_user_id, v_plan.id, 'active', v_start, null, 'paiement_verifie', v_payment)
    returning id into v_sub;
  end if;

  update public.store_purchases set user_id = p_user_id, subscription_id = v_sub, claimed_at = now() where id = v_p.id;

  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user_id, 'systeme', 'Votre accès ' || v_plan.name || ' est actif',
          'Merci pour votre achat ! Il a été confirmé par la boutique : votre accès est actif, sans limite de durée.',
          '/profil/abonnement');
  return v_sub;
end;
$$;

-- Code saisi par un membre, vente vérifiée par le serveur auprès de l'API de la boutique
create or replace function public.claim_store_sale(
  p_user_id uuid, p_sale_id text, p_product_id text, p_email text,
  p_amount numeric default null, p_currency text default null, p_sold_at timestamptz default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_id uuid;
begin
  select code into v_plan from public.subscription_plans where store_product_id = p_product_id and price_fcfa > 0;
  if v_plan is null then
    raise exception 'Produit non associé à une offre' using errcode = 'P0002';
  end if;
  insert into public.store_purchases (sale_id, store_product_id, plan_code, customer_email, amount, currency, sold_at, source)
  values (p_sale_id, p_product_id, v_plan, nullif(lower(btrim(coalesce(p_email, ''))), ''), p_amount, upper(p_currency), p_sold_at, 'code_membre')
  on conflict (sale_id) do nothing;
  select id into v_id from public.store_purchases where sale_id = p_sale_id;
  return public.grant_store_purchase(v_id, p_user_id);
end;
$$;

-- Vente notifiée par la boutique (signature vérifiée par le serveur) : activation du
-- compte de même adresse e-mail s'il existe ; sinon, activation à sa création.
create or replace function public.record_store_sale(
  p_sale_id text, p_product_id text, p_email text,
  p_amount numeric default null, p_currency text default null, p_sold_at timestamptz default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_purchase public.store_purchases%rowtype;
  v_user uuid;
begin
  select code into v_plan from public.subscription_plans where store_product_id = p_product_id and price_fcfa > 0;
  if v_plan is null then
    return 'produit_ignore';
  end if;
  insert into public.store_purchases (sale_id, store_product_id, plan_code, customer_email, amount, currency, sold_at, source)
  values (p_sale_id, p_product_id, v_plan, v_email, p_amount, upper(p_currency), p_sold_at, 'notification_boutique')
  on conflict (sale_id) do nothing;
  select * into v_purchase from public.store_purchases where sale_id = p_sale_id;
  if v_purchase.user_id is not null then
    return 'deja_active';
  end if;
  if v_email is null then
    return 'en_attente_code';
  end if;
  select id into v_user from public.profiles where lower(email) = v_email and not suspended limit 1;
  if v_user is null then
    return 'en_attente_compte';
  end if;
  perform public.grant_store_purchase(v_purchase.id, v_user);
  return 'active';
end;
$$;

-- À la création d'un compte : activation des achats confirmés faits avec la même adresse
create or replace function public.claim_store_purchases_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select id from public.store_purchases
    where user_id is null and customer_email = lower(new.email)
    order by (plan_code = 'expert'), sold_at nulls first
  loop
    -- Une activation qui échoue ne doit jamais empêcher la création du compte :
    -- l'achat reste en attente et peut être activé par le code ou par l'admin.
    begin
      perform public.grant_store_purchase(v_id, new.id);
    exception when others then
      raise warning 'Activation de l''achat % impossible à l''inscription : %', v_id, sqlerrm;
    end;
  end loop;
  return new;
end;
$$;

create trigger profiles_claim_store_purchases after insert on public.profiles
  for each row execute function public.claim_store_purchases_on_signup();

revoke all on function public.grant_store_purchase(uuid, uuid) from public, anon, authenticated;
revoke all on function public.claim_store_sale(uuid, text, text, text, numeric, text, timestamptz) from public, anon, authenticated;
revoke all on function public.record_store_sale(text, text, text, numeric, text, timestamptz) from public, anon, authenticated;
revoke all on function public.claim_store_purchases_on_signup() from public, anon, authenticated;
grant execute on function public.claim_store_sale(uuid, text, text, text, numeric, text, timestamptz) to service_role;
grant execute on function public.record_store_sale(text, text, text, numeric, text, timestamptz) to service_role;
