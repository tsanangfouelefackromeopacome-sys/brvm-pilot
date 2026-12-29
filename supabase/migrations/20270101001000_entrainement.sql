-- =============================================================================
-- Mode « Entraînement » : portefeuilles d'argent fictif
-- -----------------------------------------------------------------------------
-- Un membre peut ouvrir jusqu'à 3 portefeuilles d'entraînement pour s'exercer avec un
-- capital fictif qu'il choisit. Ils vivent dans des tables à part : ils ne sont jamais
-- additionnés aux vrais portefeuilles, au tableau de bord, aux dividendes ni aux
-- notifications.
-- Chaque ordre est exécuté par la base (fonction place_training_order) :
--   * au cours de clôture de la dernière séance publiée dans le Bulletin Officiel de la Cote ;
--   * avec les frais de la grille homologuée de la SGI choisie (courtage, minimum, taxe,
--     commissions BRVM 0,2 % et DC/BR 0,1 % sauf si la grille les inclut) ;
--   * seulement si les liquidités fictives suffisent (achat) ou si les actions sont détenues (vente).
-- Le membre ne peut ni saisir un cours, ni modifier des frais, ni toucher aux ordres passés.
-- =============================================================================

create table public.training_portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  starting_cash numeric(16, 2) not null check (starting_cash between 50000 and 50000000),
  -- SGI dont la grille tarifaire sert au calcul des frais
  broker_actor_id uuid not null references public.market_actors (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index training_portfolios_user_idx on public.training_portfolios (user_id, created_at);

create table public.training_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  portfolio_id uuid not null references public.training_portfolios (id) on delete cascade,
  security_id uuid not null references public.securities (id) on delete restrict,
  side text not null check (side in ('achat', 'vente')),
  -- Séance dont le cours de clôture officiel a servi
  session_date date not null,
  quantity integer not null check (quantity > 0 and quantity <= 10000000),
  unit_price numeric(14, 2) not null check (unit_price > 0),
  fees numeric(14, 2) not null check (fees >= 0),
  created_at timestamptz not null default now()
);

create index training_orders_portfolio_idx on public.training_orders (portfolio_id, created_at);
create index training_orders_user_idx on public.training_orders (user_id);

alter table public.training_portfolios enable row level security;
alter table public.training_orders enable row level security;

create policy "entraînement : lecture propriétaire" on public.training_portfolios for select to authenticated
  using (user_id = (select auth.uid()));
create policy "entraînement : création propriétaire" on public.training_portfolios for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "entraînement : suppression propriétaire" on public.training_portfolios for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "ordres d'entraînement : lecture propriétaire" on public.training_orders for select to authenticated
  using (user_id = (select auth.uid()));

-- Les ordres ne s'écrivent que par place_training_order (aucun droit d'écriture direct)
-- Droits au plus juste (en plus des règles RLS) : aucune modification, aucun ordre écrit directement
revoke all on public.training_portfolios, public.training_orders from anon, authenticated;
grant select, insert, delete on public.training_portfolios to authenticated;
grant select on public.training_orders to authenticated;

-- 3 portefeuilles d'entraînement au plus ; la SGI doit avoir une grille enregistrée
create function public.training_portfolios_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.training_portfolios where user_id = new.user_id) >= 3 then
    raise exception 'Vous avez déjà 3 portefeuilles d''entraînement : supprimez-en un avant d''en ouvrir un autre.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.broker_tariffs where market_actor_id = new.broker_actor_id) then
    raise exception 'La grille tarifaire de cette SGI n''est pas encore enregistrée : choisissez-en une autre.' using errcode = 'P0001';
  end if;
  new.name := btrim(new.name);
  new.created_at := now();
  return new;
end;
$$;

revoke all on function public.training_portfolios_before_insert() from public, anon, authenticated;

create trigger training_portfolios_before_insert before insert on public.training_portfolios
  for each row execute function public.training_portfolios_before_insert();

-- Exécution d'un ordre fictif
create function public.place_training_order(p_portfolio uuid, p_security uuid, p_side text, p_quantity integer)
returns public.training_orders
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pf public.training_portfolios;
  tariff public.broker_tariffs;
  session date;
  price numeric;
  is_suspended boolean;
  gross numeric;
  rate numeric;
  commission numeric;
  total_fees numeric;
  cash numeric;
  held numeric;
  order_count integer;
  result public.training_orders;
begin
  if uid is null then
    raise exception 'Session expirée : reconnectez-vous.' using errcode = 'P0001';
  end if;
  if p_side not in ('achat', 'vente') then
    raise exception 'Sens de l''ordre invalide.' using errcode = 'P0001';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 10000000 then
    raise exception 'Quantité invalide.' using errcode = 'P0001';
  end if;

  -- Verrou : deux ordres simultanés ne peuvent pas dépenser deux fois les mêmes liquidités
  select * into pf from public.training_portfolios where id = p_portfolio and user_id = uid for update;
  if not found then
    raise exception 'Portefeuille d''entraînement introuvable.' using errcode = 'P0001';
  end if;

  select count(*) into order_count from public.training_orders where portfolio_id = pf.id;
  if order_count >= 1000 then
    raise exception 'Ce portefeuille compte déjà 1 000 ordres : ouvrez-en un nouveau pour continuer.' using errcode = 'P0001';
  end if;

  -- Dernière séance publiée dans le Bulletin Officiel de la Cote (pas les cours provisoires)
  select s.session_date into session from public.market_sessions s
  where s.boc_number is not null
    and exists (select 1 from public.market_prices p where p.price_date = s.session_date and not p.is_demo)
  order by s.session_date desc
  limit 1;
  if session is null then
    raise exception 'Aucun cours officiel n''est disponible pour le moment.' using errcode = 'P0001';
  end if;

  select p.close, coalesce(p.suspended, false) into price, is_suspended
  from public.market_prices p
  where p.security_id = p_security and p.price_date = session and not p.is_demo;
  if price is null or price <= 0 then
    raise exception 'Ce titre n''a pas de cours officiel à la séance du %.', to_char(session, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  if is_suspended then
    raise exception 'La cotation de ce titre est suspendue : aucun ordre n''est possible.' using errcode = 'P0001';
  end if;

  select * into tariff from public.broker_tariffs where market_actor_id = pf.broker_actor_id;
  if not found then
    raise exception 'La grille tarifaire de la SGI choisie n''est plus disponible.' using errcode = 'P0001';
  end if;

  -- Frais : même calcul que l'estimation affichée dans l'application (src/lib/finance/fees.ts)
  gross := p_quantity * price;
  rate := case when p_side = 'vente' then tariff.sell_commission_pct else tariff.buy_commission_pct end;
  commission := gross * rate / 100;
  if tariff.min_commission is not null and tariff.min_commission > commission then
    commission := tariff.min_commission;
  end if;
  total_fees := round(commission, 2);
  if tariff.tax_pct > 0 then
    total_fees := total_fees + round(commission * tariff.tax_pct / 100, 2);
  end if;
  if not tariff.market_fees_included then
    total_fees := total_fees + round(gross * 0.2 / 100, 2) + round(gross * 0.1 / 100, 2);
  end if;

  select pf.starting_cash - coalesce(sum(case when o.side = 'achat' then o.quantity * o.unit_price + o.fees else -(o.quantity * o.unit_price - o.fees) end), 0)
  into cash
  from public.training_orders o
  where o.portfolio_id = pf.id;

  if p_side = 'achat' then
    if gross + total_fees > cash then
      raise exception 'Liquidités fictives insuffisantes : l''achat coûte % FCFA frais compris, il reste % FCFA.',
        replace(to_char(round(gross + total_fees), 'FM999,999,999,990'), ',', ' '), replace(to_char(round(cash), 'FM999,999,999,990'), ',', ' ') using errcode = 'P0001';
    end if;
  else
    -- Actions détenues, en actions d'aujourd'hui (fractionnements survenus depuis l'achat)
    select coalesce(sum(
      (case when o.side = 'achat' then o.quantity else -o.quantity end)
      * coalesce((select exp(sum(ln(sp.new_shares::numeric / sp.old_shares)))
                  from public.stock_splits sp
                  where sp.security_id = o.security_id and sp.split_date > o.session_date and sp.old_shares > 0 and sp.new_shares > 0), 1)
    ), 0)
    into held
    from public.training_orders o
    where o.portfolio_id = pf.id and o.security_id = p_security;
    held := round(held);
    if p_quantity > held then
      raise exception 'Vous ne détenez que % action(s) de ce titre dans ce portefeuille.', held using errcode = 'P0001';
    end if;
    if cash + gross - total_fees < 0 then
      raise exception 'Les frais de cette vente dépassent vos liquidités fictives.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.training_orders (user_id, portfolio_id, security_id, side, session_date, quantity, unit_price, fees)
  values (uid, pf.id, p_security, p_side, session, p_quantity, price, total_fees)
  returning * into result;
  return result;
end;
$$;

revoke all on function public.place_training_order(uuid, uuid, text, integer) from public, anon;
grant execute on function public.place_training_order(uuid, uuid, text, integer) to authenticated;
