-- =============================================================================
-- BRVM PILOT — Migration : obligations cotées à la BRVM
-- -----------------------------------------------------------------------------
-- * Référentiel des obligations (classiques, GSS, FCTC, sukuk, convertibles) tenu à
--   jour automatiquement depuis le Bulletin Officiel de la Cote (BOC) et la page
--   publique « Cours obligations » de brvm.org.
-- * Historique officiel par séance (BOC uniquement).
-- * Premières cotations annoncées dans le BOC (« Opérations en cours »).
-- * Lien entre les avis / communiqués de la BRVM et les obligations concernées.
-- Écriture réservée au serveur (fonctions ci-dessous) ; lecture publique comme le marché.
-- =============================================================================

create table public.bonds (
  id uuid primary key default gen_random_uuid(),
  symbol text not null unique check (symbol ~ '^[A-Z0-9]{2,8}\.[A-Z][0-9]{1,3}$'),
  name text not null check (char_length(name) between 3 and 200),
  family text check (family in ('classique', 'gss', 'fctc', 'sukuk', 'convertible')),
  issuer_type text check (issuer_type in ('etat', 'institution', 'entreprise')),
  coupon_rate numeric(6, 3) check (coupon_rate is null or (coupon_rate > 0 and coupon_rate < 30)),
  start_year smallint check (start_year is null or start_year between 1990 and 2100),
  end_year smallint check (end_year is null or end_year between 1990 and 2100),
  nominal_value numeric(14, 2) check (nominal_value is null or nominal_value > 0),
  periodicity text check (periodicity is null or periodicity in ('A', 'S', 'T', 'M')),
  amortization text check (amortization is null or amortization ~ '^[A-Z]{2,4}$'),
  -- annoncee : première cotation annoncée ; cotee : figure dans la cote ; sortie : n'y figure plus
  status text not null default 'cotee' check (status in ('annoncee', 'cotee', 'sortie')),
  issue_date date,
  maturity_date date,
  announced_listing_date date,
  first_seen_on date,
  last_seen_on date,
  previous_price numeric(14, 2) check (previous_price is null or previous_price > 0),
  reference_price numeric(14, 2) check (reference_price is null or reference_price > 0),
  reference_on date,
  reference_source text check (reference_source is null or reference_source in ('boc', 'brvm')),
  last_price numeric(14, 2) check (last_price is null or last_price > 0),
  last_traded_on date,
  accrued_coupon numeric(14, 2) check (accrued_coupon is null or accrued_coupon >= 0),
  accrued_on date,
  next_coupon_date date,
  next_coupon_amount numeric(14, 2) check (next_coupon_amount is null or next_coupon_amount >= 0),
  last_coupon_date date,
  last_coupon_amount numeric(14, 2) check (last_coupon_amount is null or last_coupon_amount >= 0),
  ex_coupon boolean not null default false,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.bonds is 'Obligations cotées à la BRVM (BOC et brvm.org). Aucune donnée saisie à la main ni inventée.';
comment on column public.bonds.issue_date is 'Colonne « Date émission » de la page Cours obligations de brvm.org.';
comment on column public.bonds.first_seen_on is 'Première séance où l''obligation apparaît dans la cote ; vide pour celles déjà cotées au premier import.';
comment on column public.bonds.nominal_value is 'Valeur nominale restante (après les remboursements déjà effectués), en FCFA.';

create trigger bonds_updated_at before update on public.bonds
  for each row execute function public.set_updated_at();
create index bonds_status_idx on public.bonds (status, symbol);

-- Historique officiel : une ligne par obligation et par séance (BOC)
create table public.bond_quotes (
  bond_id uuid not null references public.bonds (id) on delete cascade,
  session_date date not null,
  nominal_value numeric(14, 2),
  previous_price numeric(14, 2),
  price numeric(14, 2),
  reference_price numeric(14, 2),
  volume bigint not null default 0 check (volume >= 0),
  traded_value numeric(20, 2) not null default 0 check (traded_value >= 0),
  accrued_coupon numeric(14, 2),
  primary key (bond_id, session_date)
);
create index bond_quotes_date_idx on public.bond_quotes (session_date desc);

-- Avis et communiqués de la BRVM rattachés aux obligations qu'ils citent
create table public.bond_news (
  bond_id uuid not null references public.bonds (id) on delete cascade,
  news_id uuid not null references public.news_articles (id) on delete cascade,
  primary key (bond_id, news_id)
);
create index bond_news_news_idx on public.bond_news (news_id);

alter table public.bonds enable row level security;
alter table public.bond_quotes enable row level security;
alter table public.bond_news enable row level security;
create policy "lecture publique" on public.bonds for select using (true);
create policy "lecture publique" on public.bond_quotes for select using (true);
create policy "lecture publique" on public.bond_news for select using (true);
revoke insert, update, delete, truncate on public.bonds, public.bond_quotes, public.bond_news from anon, authenticated;

-- Suivi de l'import des obligations pour chaque séance du BOC
alter table public.market_sessions
  add column bond_lines smallint check (bond_lines is null or bond_lines >= 0),
  add column bond_status text check (bond_status is null or bond_status in ('ok', 'erreur'));

-- Source affichée dans l'administration (état de la dernière lecture de la page brvm.org)
insert into public.data_sources (code, name, kind, provider, is_demo, is_enabled, status, url, license_note)
values (
  'brvm_obligations', 'Cours des obligations (brvm.org)', 'marche', 'publication_officielle', false, true, 'inactif',
  'https://www.brvm.org/fr/cours-obligations/0',
  'Page publique de la BRVM : cours affiché, coupon couru et dernier coupon payé de chaque obligation. Lue après chaque passage de l''import du BOC, au plus toutes les 2 heures (10 s entre deux pages de brvm.org).'
)
on conflict (code) do nothing;

-- -----------------------------------------------------------------------------
-- Import des obligations d'une séance du BOC (une seule transaction)
-- p_complete : la liste a été contrôlée contre le nombre de lignes annoncé ; les
-- obligations absentes de la dernière séance passent alors en « sortie ».
-- -----------------------------------------------------------------------------
create or replace function public.import_boc_bonds(
  p_session date,
  p_bonds jsonb,
  p_listings jsonb default '[]'::jsonb,
  p_complete boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_initial boolean := not exists (select 1 from public.bonds where status <> 'annoncee');
  -- Dernière séance du BOC déjà importée (la page brvm.org n'entre pas en compte)
  v_latest date := (select max(session_date) from public.bond_quotes);
  v_is_latest boolean;
  v_new text[] := '{}';
  v_retired text[] := '{}';
  v_announced text[] := '{}';
  v_count int := 0;
  v_id uuid;
  v_status text;
  v_inserted boolean;
  b jsonb;
  l jsonb;
begin
  if p_session is null then
    raise exception 'Date de séance manquante.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_bonds) <> 'array' or jsonb_array_length(p_bonds) = 0 then
    raise exception 'Aucune obligation à importer.' using errcode = '22023';
  end if;
  v_is_latest := v_latest is null or p_session >= v_latest;

  for b in select value from jsonb_array_elements(p_bonds)
  loop
    v_id := null;
    select id, status into v_id, v_status from public.bonds where symbol = b ->> 'symbol';
    if v_id is null then
      insert into public.bonds (symbol, name, family, issuer_type, coupon_rate, start_year, end_year, status, first_seen_on, last_seen_on)
      values (
        b ->> 'symbol', b ->> 'name', b ->> 'family', b ->> 'issuer_type', (b ->> 'coupon_rate')::numeric,
        (b ->> 'start_year')::smallint, (b ->> 'end_year')::smallint,
        case when v_is_latest then 'cotee' else 'sortie' end,
        case when v_initial then null else p_session end,
        p_session
      )
      returning id into v_id;
      if not v_initial and v_is_latest then
        v_new := v_new || (b ->> 'symbol');
      end if;
    elsif v_status = 'annoncee' and v_is_latest then
      update public.bonds set status = 'cotee', first_seen_on = p_session where id = v_id;
      v_new := v_new || (b ->> 'symbol');
    end if;
    -- Un bulletin plus ancien corrige la date de première séance
    update public.bonds set first_seen_on = p_session where id = v_id and first_seen_on > p_session;

    -- Fiche : seulement depuis la séance la plus récente (un ancien bulletin n'écrase rien)
    if v_is_latest then
      update public.bonds set
        family = coalesce(b ->> 'family', family),
        issuer_type = coalesce(b ->> 'issuer_type', issuer_type),
        coupon_rate = coalesce(coupon_rate, (b ->> 'coupon_rate')::numeric),
        start_year = coalesce(start_year, (b ->> 'start_year')::smallint),
        end_year = coalesce(end_year, (b ->> 'end_year')::smallint),
        nominal_value = (b ->> 'nominal_value')::numeric,
        periodicity = b ->> 'periodicity',
        amortization = b ->> 'amortization',
        previous_price = (b ->> 'previous_price')::numeric,
        -- Un cours plus récent lu sur brvm.org (bulletin publié en retard) n'est pas remplacé
        reference_price = case when b ->> 'reference_price' is not null and (reference_on is null or p_session >= reference_on)
          then (b ->> 'reference_price')::numeric else reference_price end,
        reference_on = case when b ->> 'reference_price' is not null and (reference_on is null or p_session >= reference_on)
          then p_session else reference_on end,
        reference_source = case when b ->> 'reference_price' is not null and (reference_on is null or p_session >= reference_on)
          then 'boc' else reference_source end,
        last_price = coalesce((b ->> 'price')::numeric, last_price),
        last_traded_on = case when coalesce((b ->> 'volume')::bigint, 0) > 0 then p_session else last_traded_on end,
        accrued_coupon = case when b ->> 'accrued_coupon' is not null and (accrued_on is null or p_session >= accrued_on)
          then (b ->> 'accrued_coupon')::numeric else accrued_coupon end,
        accrued_on = case when b ->> 'accrued_coupon' is not null and (accrued_on is null or p_session >= accrued_on)
          then p_session else accrued_on end,
        next_coupon_date = (b ->> 'next_coupon_date')::date,
        next_coupon_amount = (b ->> 'next_coupon_amount')::numeric,
        ex_coupon = coalesce((b ->> 'ex_coupon')::boolean, false),
        suspended = coalesce((b ->> 'suspended')::boolean, false),
        status = 'cotee',
        last_seen_on = greatest(coalesce(last_seen_on, p_session), p_session)
      where id = v_id;
    end if;

    insert into public.bond_quotes (bond_id, session_date, nominal_value, previous_price, price, reference_price, volume, traded_value, accrued_coupon)
    values (
      v_id, p_session, (b ->> 'nominal_value')::numeric, (b ->> 'previous_price')::numeric, (b ->> 'price')::numeric,
      (b ->> 'reference_price')::numeric, coalesce((b ->> 'volume')::bigint, 0), coalesce((b ->> 'traded_value')::numeric, 0),
      (b ->> 'accrued_coupon')::numeric
    )
    on conflict (bond_id, session_date) do update set
      nominal_value = excluded.nominal_value, previous_price = excluded.previous_price, price = excluded.price,
      reference_price = excluded.reference_price, volume = excluded.volume, traded_value = excluded.traded_value,
      accrued_coupon = excluded.accrued_coupon;
    v_count := v_count + 1;
  end loop;

  if p_complete and v_is_latest then
    with gone as (
      update public.bonds set status = 'sortie'
      where status = 'cotee'
        and symbol not in (select value ->> 'symbol' from jsonb_array_elements(p_bonds))
      returning symbol
    )
    select coalesce(array_agg(symbol order by symbol), '{}') into v_retired from gone;
  end if;

  for l in select value from jsonb_array_elements(coalesce(p_listings, '[]'::jsonb))
  loop
    v_inserted := null;
    insert into public.bonds (symbol, name, coupon_rate, start_year, end_year, status, announced_listing_date)
    values (
      l ->> 'symbol', l ->> 'name', (l ->> 'coupon_rate')::numeric, (l ->> 'start_year')::smallint,
      (l ->> 'end_year')::smallint, 'annoncee', (l ->> 'listing_date')::date
    )
    on conflict (symbol) do update set
      announced_listing_date = coalesce(excluded.announced_listing_date, public.bonds.announced_listing_date)
    where public.bonds.status = 'annoncee'
    returning (xmax = 0) into v_inserted;
    if v_inserted then
      v_announced := v_announced || (l ->> 'symbol');
    end if;
  end loop;

  update public.market_sessions
  set bond_lines = jsonb_array_length(p_bonds), bond_status = 'ok'
  where session_date = p_session;

  return jsonb_build_object(
    'session_date', p_session, 'bonds', v_count, 'initial', v_initial, 'latest', v_is_latest,
    'new', to_jsonb(v_new), 'retired', to_jsonb(v_retired), 'announced', to_jsonb(v_announced)
  );
end;
$$;

revoke all on function public.import_boc_bonds(date, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.import_boc_bonds(date, jsonb, jsonb, boolean) to service_role;

-- -----------------------------------------------------------------------------
-- Mise à jour depuis la page « Cours obligations » de brvm.org
-- Cours affiché, coupon couru, dernier coupon payé, nom complet, date d'émission.
-- Un code inconnu n'est ajouté que si sa date d'émission est récente : la page liste
-- aussi les obligations déjà remboursées.
-- -----------------------------------------------------------------------------
create or replace function public.sync_bonds_page(p_date date, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_initial boolean := not exists (select 1 from public.bonds where status <> 'annoncee');
  v_new text[] := '{}';
  v_updated int := 0;
  v_id uuid;
  v_status text;
  v_issue date;
  v_ref_on date;
  v_ref_source text;
  v_accrued_on date;
  v_price_ok boolean;
  v_accrued_ok boolean;
  r jsonb;
begin
  if p_date is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Page des obligations invalide.' using errcode = '22023';
  end if;

  for r in select value from jsonb_array_elements(p_rows)
  loop
    v_id := null;
    v_issue := (r ->> 'issue_date')::date;
    select id, status, reference_on, reference_source, accrued_on
      into v_id, v_status, v_ref_on, v_ref_source, v_accrued_on
    from public.bonds where symbol = r ->> 'symbol';

    if v_id is null then
      if v_initial or v_issue is null or v_issue < p_date - 10 or v_issue > p_date then
        continue;
      end if;
      insert into public.bonds (symbol, name, coupon_rate, start_year, end_year, status, first_seen_on, last_seen_on)
      values (
        r ->> 'symbol', r ->> 'name', (r ->> 'coupon_rate')::numeric, (r ->> 'start_year')::smallint,
        (r ->> 'end_year')::smallint, 'cotee', least(v_issue, p_date), p_date
      )
      returning id, status, reference_on, reference_source, accrued_on into v_id, v_status, v_ref_on, v_ref_source, v_accrued_on;
      v_new := v_new || (r ->> 'symbol');
    elsif v_status = 'annoncee' then
      if v_issue is null or v_issue > p_date then
        continue;
      end if;
      update public.bonds set status = 'cotee', first_seen_on = least(v_issue, p_date), last_seen_on = p_date where id = v_id;
      v_status := 'cotee';
      v_new := v_new || (r ->> 'symbol');
    end if;

    -- Un chiffre du BOC n'est jamais remplacé par celui de la page pour la même séance
    v_price_ok := r ->> 'price' is not null
      and (v_ref_on is null or p_date > v_ref_on or (p_date = v_ref_on and v_ref_source = 'brvm'));
    v_accrued_ok := r ->> 'accrued_coupon' is not null and (v_accrued_on is null or p_date > v_accrued_on);

    update public.bonds set
      name = r ->> 'name',
      coupon_rate = coalesce((r ->> 'coupon_rate')::numeric, coupon_rate),
      start_year = coalesce((r ->> 'start_year')::smallint, start_year),
      end_year = coalesce((r ->> 'end_year')::smallint, end_year),
      issue_date = coalesce(v_issue, issue_date),
      maturity_date = coalesce((r ->> 'maturity_date')::date, maturity_date),
      last_coupon_date = coalesce((r ->> 'last_coupon_date')::date, last_coupon_date),
      last_coupon_amount = coalesce((r ->> 'last_coupon_amount')::numeric, last_coupon_amount),
      reference_price = case when v_price_ok then (r ->> 'price')::numeric else reference_price end,
      reference_source = case when v_price_ok then 'brvm' else reference_source end,
      reference_on = case when v_price_ok then p_date else reference_on end,
      accrued_coupon = case when v_accrued_ok then (r ->> 'accrued_coupon')::numeric else accrued_coupon end,
      accrued_on = case when v_accrued_ok then p_date else accrued_on end,
      last_seen_on = case when v_status = 'cotee' then greatest(coalesce(last_seen_on, p_date), p_date) else last_seen_on end
    where id = v_id;
    v_updated := v_updated + 1;
  end loop;

  update public.data_sources set status = 'ok', last_sync_at = now(), last_error = null where code = 'brvm_obligations';

  return jsonb_build_object('page_date', p_date, 'updated', v_updated, 'new', to_jsonb(v_new), 'initial', v_initial);
end;
$$;

revoke all on function public.sync_bonds_page(date, jsonb) from public, anon, authenticated;
grant execute on function public.sync_bonds_page(date, jsonb) to service_role;
