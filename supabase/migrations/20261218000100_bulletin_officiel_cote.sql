-- =============================================================================
-- BRVM PILOT — Migration 13 : import du Bulletin Officiel de la Cote (BOC)
-- =============================================================================
-- Le BOC est publié gratuitement par la BRVM après chaque séance
-- (https://www.brvm.org/fr/bulletins-officiels-de-la-cote). L'application en reprend
-- les chiffres (cours, variations, volumes, indices, capitalisation) avec la source
-- et le lien vers le document officiel. Le PDF lui-même n'est pas republié.
-- =============================================================================

-- Nouveau type de source : publication officielle gratuite
alter table public.data_sources drop constraint data_sources_provider_check;
alter table public.data_sources add constraint data_sources_provider_check
  check (provider in ('demo', 'saisie_manuelle', 'api_licenciee', 'rss_autorise', 'publication_officielle'));

insert into public.data_sources (code, name, kind, provider, is_demo, is_enabled, status, url, license_note)
values (
  'boc_brvm', 'Bulletin Officiel de la Cote (BRVM)', 'marche', 'publication_officielle', false, false, 'inactif',
  'https://www.brvm.org/fr/bulletins-officiels-de-la-cote',
  'Bulletin publié gratuitement par la BRVM après chaque séance. Chiffres repris avec mention de la source et lien vers le document officiel ; le PDF n''est pas republié.'
)
on conflict (code) do nothing;

-- Données officielles par titre et par séance (toutes facultatives : seul le BOC les fournit)
alter table public.market_prices
  add column previous_close numeric(14, 2) check (previous_close is null or previous_close > 0),
  add column change_pct numeric(8, 2),
  add column ytd_change_pct numeric(9, 2),
  add column reference_price numeric(14, 2) check (reference_price is null or reference_price > 0),
  add column per numeric(10, 2),
  add column net_yield numeric(8, 2),
  add column last_dividend_net numeric(14, 2) check (last_dividend_net is null or last_dividend_net >= 0),
  add column last_dividend_date date,
  add column suspended boolean not null default false;

comment on column public.market_prices.change_pct is 'Variation officielle du jour (BOC), en %. Sinon calculée par la vue latest_quotes.';
comment on column public.market_prices.reference_price is 'Cours de référence officiel (sert de cours quand le titre est suspendu).';

alter table public.market_index_values
  add column change_pct numeric(8, 2),
  add column ytd_change_pct numeric(9, 2);

-- Synthèse officielle de chaque séance
create table public.market_sessions (
  session_date date primary key,
  boc_number integer check (boc_number is null or boc_number > 0),
  source_url text check (source_url is null or source_url ~ '^https://www\.brvm\.org/'),
  capitalisation numeric(20, 0),
  capitalisation_change_pct numeric(8, 2),
  volume bigint,
  traded_value numeric(20, 0),
  traded_count smallint,
  up_count smallint,
  down_count smallint,
  flat_count smallint,
  bond_capitalisation numeric(20, 0),
  bond_volume bigint,
  bond_traded_value numeric(20, 0),
  market_per numeric(8, 2),
  market_net_yield numeric(8, 2),
  listed_count smallint,
  sgi_count smallint,
  source_id uuid references public.data_sources (id) on delete set null,
  imported_at timestamptz not null default now()
);

alter table public.market_sessions enable row level security;
create policy "lecture publique" on public.market_sessions for select using (true);
create policy "écriture administrateur" on public.market_sessions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Journal des tentatives d'import (consulté par l'administration)
create table public.market_import_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  trigger text not null check (trigger in ('planifie', 'administrateur')),
  outcome text not null check (outcome in ('importe', 'a_jour', 'en_attente', 'erreur', 'format_inconnu', 'desactive')),
  session_date date,
  message text not null default '' check (char_length(message) <= 2000)
);

create index market_import_runs_ran_at_idx on public.market_import_runs (ran_at desc);
alter table public.market_import_runs enable row level security;
create policy "lecture administrateur" on public.market_import_runs for select to authenticated
  using ((select public.is_admin()));
revoke insert, update, delete, truncate on public.market_import_runs from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Vue des derniers cours : la variation officielle prime sur le calcul
-- -----------------------------------------------------------------------------
create or replace view public.latest_quotes
with (security_invoker = true)
as
select
  s.id as security_id,
  s.symbol,
  c.id as company_id,
  c.name as company_name,
  c.slug as company_slug,
  c.sector,
  c.country,
  c.reference_verified,
  last_p.price_date,
  last_p.close,
  last_p.volume,
  last_p.traded_value,
  last_p.is_demo,
  coalesce(last_p.previous_close, prev_p.close) as previous_close,
  coalesce(
    last_p.change_pct,
    case when prev_p.close is null or prev_p.close = 0 then null
         else round((last_p.close - prev_p.close) / prev_p.close * 100, 2) end
  ) as change_pct,
  last_p.ytd_change_pct,
  last_p.per,
  last_p.net_yield,
  last_p.last_dividend_net,
  last_p.last_dividend_date,
  last_p.suspended
from public.securities s
join public.companies c on c.id = s.company_id
left join lateral (
  select mp.price_date, mp.close, mp.volume, mp.traded_value, mp.is_demo, mp.previous_close, mp.change_pct,
         mp.ytd_change_pct, mp.per, mp.net_yield, mp.last_dividend_net, mp.last_dividend_date, mp.suspended
  from public.market_prices mp
  where mp.security_id = s.id
  order by mp.price_date desc
  limit 1
) last_p on true
left join lateral (
  select mp.close
  from public.market_prices mp
  where mp.security_id = s.id and mp.price_date < last_p.price_date
  order by mp.price_date desc
  limit 1
) prev_p on true
where s.is_active;

-- -----------------------------------------------------------------------------
-- Import d'une séance, en une seule transaction (appelé par le serveur uniquement)
-- -----------------------------------------------------------------------------
create or replace function public.import_boc_session(
  p_session jsonb,
  p_quotes jsonb,
  p_indices jsonb,
  p_purge_demo boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date := (p_session ->> 'session_date')::date;
  v_source uuid;
  v_purged boolean := false;
  v_created int := 0;
  v_prices int := 0;
  v_indices int := 0;
  v_sec uuid;
  v_company uuid;
  v_slug text;
  q jsonb;
  i jsonb;
  v_index uuid;
begin
  if v_date is null then
    raise exception 'Date de séance manquante.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_quotes) <> 'array' or jsonb_array_length(p_quotes) = 0 then
    raise exception 'Aucune cotation à importer.' using errcode = '22023';
  end if;

  select id into v_source from public.data_sources where code = 'boc_brvm';

  -- Premier import réel : les données fictives de démonstration disparaissent
  if p_purge_demo and exists (select 1 from public.market_prices where is_demo) then
    delete from public.market_prices where is_demo;
    delete from public.market_index_values where is_demo;
    delete from public.dividends where source_type = 'demo';
    delete from public.company_financials where is_demo;
    delete from public.company_publications where is_demo;
    update public.data_sources set is_enabled = false, status = 'inactif' where code = 'demo_marche';
    update public.market_indices set description = 'Indice de l''ensemble des actions cotées à la BRVM.' where code = 'BRVM_COMPOSITE';
    update public.market_indices set description = 'Indice des 30 actions les plus liquides de la BRVM.' where code = 'BRVM_30';
    update public.market_indices set description = 'Indice des sociétés du compartiment Prestige de la BRVM.' where code = 'BRVM_PRESTIGE';
    v_purged := true;
  end if;

  for q in select value from jsonb_array_elements(p_quotes)
  loop
    select id into v_sec from public.securities where symbol = q ->> 'symbol';
    if v_sec is null then
      v_slug := q ->> 'slug';
      if v_slug is null or exists (select 1 from public.companies where slug = v_slug) then
        v_slug := left(coalesce(v_slug, 'societe'), 70) || '-' || lower(q ->> 'symbol');
      end if;
      insert into public.companies (name, slug, sector, country, description, reference_verified)
      values (q ->> 'company_name', v_slug, coalesce(q ->> 'sector', 'Autres secteurs'), coalesce(q ->> 'country', 'UEMOA'),
              'Société cotée à la BRVM (référentiel créé depuis le Bulletin Officiel de la Cote).', false)
      returning id into v_company;
      insert into public.securities (company_id, symbol, security_type)
      values (v_company, q ->> 'symbol', 'action')
      returning id into v_sec;
      v_created := v_created + 1;
    elsif q ->> 'sector' is not null then
      -- Le secteur officiel BRVM remplace la classification de départ
      update public.companies c set sector = q ->> 'sector'
      from public.securities s
      where s.id = v_sec and c.id = s.company_id and c.sector is distinct from q ->> 'sector';
    end if;

    insert into public.market_prices (
      security_id, price_date, open, close, volume, traded_value, previous_close, change_pct, ytd_change_pct,
      reference_price, per, net_yield, last_dividend_net, last_dividend_date, suspended, source_id, is_demo
    ) values (
      v_sec, v_date, (q ->> 'open')::numeric, (q ->> 'close')::numeric, coalesce((q ->> 'volume')::bigint, 0),
      coalesce((q ->> 'traded_value')::numeric, 0), (q ->> 'previous_close')::numeric, (q ->> 'change_pct')::numeric,
      (q ->> 'ytd_change_pct')::numeric, (q ->> 'reference_price')::numeric, (q ->> 'per')::numeric,
      (q ->> 'net_yield')::numeric, (q ->> 'last_dividend_net')::numeric, (q ->> 'last_dividend_date')::date,
      coalesce((q ->> 'suspended')::boolean, false), v_source, false
    )
    on conflict (security_id, price_date) do update set
      open = excluded.open, high = null, low = null, close = excluded.close, volume = excluded.volume,
      traded_value = excluded.traded_value, previous_close = excluded.previous_close, change_pct = excluded.change_pct,
      ytd_change_pct = excluded.ytd_change_pct, reference_price = excluded.reference_price, per = excluded.per,
      net_yield = excluded.net_yield, last_dividend_net = excluded.last_dividend_net,
      last_dividend_date = excluded.last_dividend_date, suspended = excluded.suspended,
      source_id = excluded.source_id, is_demo = false;
    v_prices := v_prices + 1;
  end loop;

  for i in select value from jsonb_array_elements(coalesce(p_indices, '[]'::jsonb))
  loop
    insert into public.market_indices (code, name, description, position)
    values (i ->> 'code', i ->> 'name', coalesce(i ->> 'description', ''), coalesce((i ->> 'position')::smallint, 50))
    on conflict (code) do nothing;
    select id into v_index from public.market_indices where code = i ->> 'code';
    insert into public.market_index_values (index_id, value_date, value, change_pct, ytd_change_pct, source_id, is_demo)
    values (v_index, v_date, (i ->> 'value')::numeric, (i ->> 'change_pct')::numeric, (i ->> 'ytd_change_pct')::numeric, v_source, false)
    on conflict (index_id, value_date) do update set
      value = excluded.value, change_pct = excluded.change_pct, ytd_change_pct = excluded.ytd_change_pct,
      source_id = excluded.source_id, is_demo = false;
    v_indices := v_indices + 1;
  end loop;

  insert into public.market_sessions (
    session_date, boc_number, source_url, capitalisation, capitalisation_change_pct, volume, traded_value,
    traded_count, up_count, down_count, flat_count, bond_capitalisation, bond_volume, bond_traded_value,
    market_per, market_net_yield, listed_count, sgi_count, source_id, imported_at
  ) values (
    v_date, (p_session ->> 'boc_number')::int, p_session ->> 'source_url', (p_session ->> 'capitalisation')::numeric,
    (p_session ->> 'capitalisation_change_pct')::numeric, (p_session ->> 'volume')::bigint, (p_session ->> 'traded_value')::numeric,
    (p_session ->> 'traded_count')::smallint, (p_session ->> 'up_count')::smallint, (p_session ->> 'down_count')::smallint,
    (p_session ->> 'flat_count')::smallint, (p_session ->> 'bond_capitalisation')::numeric, (p_session ->> 'bond_volume')::bigint,
    (p_session ->> 'bond_traded_value')::numeric, (p_session ->> 'market_per')::numeric, (p_session ->> 'market_net_yield')::numeric,
    (p_session ->> 'listed_count')::smallint, (p_session ->> 'sgi_count')::smallint, v_source, now()
  )
  on conflict (session_date) do update set
    boc_number = excluded.boc_number, source_url = excluded.source_url, capitalisation = excluded.capitalisation,
    capitalisation_change_pct = excluded.capitalisation_change_pct, volume = excluded.volume,
    traded_value = excluded.traded_value, traded_count = excluded.traded_count, up_count = excluded.up_count,
    down_count = excluded.down_count, flat_count = excluded.flat_count,
    bond_capitalisation = excluded.bond_capitalisation, bond_volume = excluded.bond_volume,
    bond_traded_value = excluded.bond_traded_value, market_per = excluded.market_per,
    market_net_yield = excluded.market_net_yield, listed_count = excluded.listed_count,
    sgi_count = excluded.sgi_count, source_id = excluded.source_id, imported_at = now();

  update public.data_sources
  set status = 'ok', is_enabled = true, last_sync_at = now(), last_error = null
  where id = v_source;

  return jsonb_build_object(
    'session_date', v_date, 'prices', v_prices, 'indices', v_indices,
    'created_securities', v_created, 'purged_demo', v_purged
  );
end;
$$;

revoke all on function public.import_boc_session(jsonb, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.import_boc_session(jsonb, jsonb, jsonb, boolean) to service_role;

comment on function public.import_boc_session(jsonb, jsonb, jsonb, boolean) is
  'Importe une séance lue dans le Bulletin Officiel de la Cote (cours, indices, synthèse). Réservé au serveur.';
