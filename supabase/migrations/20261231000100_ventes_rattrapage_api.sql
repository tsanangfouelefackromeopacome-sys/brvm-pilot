-- =============================================================================
-- Rattrapage des ventes de la boutique par son API
-- Une vente que la boutique n'a pas notifiée (notification manquée, vente antérieure
-- au branchement) est retrouvée par l'API (liste des ventes) et enregistrée comme une
-- notification, avec sa vraie origine : « api_boutique ». Les règles d'activation ne
-- changent pas (compte créé avant l'achat, ou numéro de commande saisi par le membre).
-- =============================================================================

alter table public.store_purchases drop constraint store_purchases_source_check;
alter table public.store_purchases add constraint store_purchases_source_check
  check (source in ('code_membre', 'notification_boutique', 'api_boutique'));

-- Nouvelle signature (origine en option) : l'ancienne est retirée pour éviter toute ambiguïté
drop function public.record_store_sale(text, text, text, numeric, text, timestamptz);

create function public.record_store_sale(
  p_sale_id text,
  p_product_id text,
  p_email text,
  p_amount numeric default null,
  p_currency text default null,
  p_sold_at timestamptz default null,
  p_source text default 'notification_boutique'
)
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
  if p_source not in ('notification_boutique', 'api_boutique') then
    raise exception 'Origine de vente invalide' using errcode = '22023';
  end if;
  select code into v_plan from public.subscription_plans where store_product_id = p_product_id and price_fcfa > 0;
  if v_plan is null then
    return 'produit_ignore';
  end if;
  insert into public.store_purchases (sale_id, store_product_id, plan_code, customer_email, amount, currency, sold_at, source)
  values (p_sale_id, p_product_id, v_plan, v_email, p_amount, upper(p_currency), p_sold_at, p_source)
  on conflict do nothing;
  select * into v_purchase from public.store_purchases where code_key = public.purchase_code_key(p_sale_id);
  if v_purchase.user_id is not null then
    return 'deja_active';
  end if;
  -- Code déjà validé par l'administrateur
  if public.link_purchase_to_validated_payment(v_purchase.id) is not null then
    return 'deja_active';
  end if;
  -- Code saisi par un membre avant la confirmation de la boutique : activation automatique
  select p.user_id into v_user
  from public.payments p join public.subscriptions s on s.payment_id = p.id
  where p.code_key = v_purchase.code_key and p.status = 'en_attente' and s.status = 'en_attente'
  order by p.created_at limit 1;
  if v_user is not null then
    perform public.grant_store_purchase(v_purchase.id, v_user);
    return 'active_par_code';
  end if;
  if v_email is null then
    return 'en_attente_code';
  end if;
  -- Seul un compte créé avant l'achat est activé à partir de l'adresse e-mail
  select id into v_user from public.profiles
  where lower(email) = v_email and not suspended
    and created_at <= coalesce(v_purchase.sold_at, now())
  limit 1;
  if v_user is null then
    return 'en_attente_code';
  end if;
  perform public.grant_store_purchase(v_purchase.id, v_user);
  return 'active';
end;
$$;

revoke all on function public.record_store_sale(text, text, text, numeric, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.record_store_sale(text, text, text, numeric, text, timestamptz, text) to service_role;

notify pgrst, 'reload schema';
