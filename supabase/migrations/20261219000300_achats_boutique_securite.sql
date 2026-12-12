-- =============================================================================
-- BRVM PILOT — Migration 16 : activation des achats, sécurité renforcée
-- -----------------------------------------------------------------------------
-- Tant que la confirmation d'inscription par e-mail est désactivée, l'adresse
-- d'un nouveau compte n'est pas prouvée. On ne s'y fie donc plus seule :
--   * plus d'activation automatique à la création d'un compte ;
--   * la notification de la boutique n'active que le compte de même adresse
--     qui existait déjà AVANT l'achat ;
--   * dans tous les autres cas, l'acheteur saisit son numéro de commande
--     (sal_…, unique, reçu par e-mail) : c'est la preuve d'achat.
-- =============================================================================

drop trigger if exists profiles_claim_store_purchases on public.profiles;
drop function if exists public.claim_store_purchases_on_signup();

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
  -- Seul un compte créé avant l'achat est activé automatiquement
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

revoke all on function public.record_store_sale(text, text, text, numeric, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_store_sale(text, text, text, numeric, text, timestamptz) to service_role;
