-- =============================================================================
-- BRVM PILOT — Migration 2 : données de marché
-- =============================================================================
-- IMPORTANT : aucune donnée boursière réelle n'est fabriquée. Les cours chargés
-- par le seed local sont FICTIFS et marqués is_demo = true. Une source officielle
-- ou licenciée pourra alimenter ces tables via un adaptateur (voir
-- src/lib/market/adapters) ; elle sera déclarée dans data_sources.
-- =============================================================================

-- Sources de données (marché, actualités) et leur état de synchronisation
create table public.data_sources (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,40}$'),
  name text not null,
  kind text not null check (kind in ('marche', 'actualites', 'dividendes')),
  provider text not null check (provider in ('demo', 'saisie_manuelle', 'api_licenciee', 'rss_autorise')),
  is_demo boolean not null default false,
  is_enabled boolean not null default true,
  url text check (url is null or url ~* '^https://'),
  license_note text not null default '',
  status text not null default 'inactif' check (status in ('ok', 'erreur', 'inactif', 'non_configure')),
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger data_sources_updated_at before update on public.data_sources
  for each row execute function public.set_updated_at();

-- Sociétés cotées (référentiel)
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  sector text not null check (char_length(sector) between 2 and 60),
  country text not null check (char_length(country) between 2 and 60),
  description text not null default '',
  website text check (website is null or website ~* '^https?://'),
  -- false tant qu'un administrateur n'a pas vérifié le référentiel auprès d'une source officielle
  reference_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index companies_sector_idx on public.companies (sector);
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- Titres (actions, obligations) rattachés à une société
create table public.securities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  symbol text not null unique check (symbol ~ '^[A-Z0-9]{2,12}$'),
  isin text unique check (isin is null or isin ~ '^[A-Z]{2}[A-Z0-9]{9}[0-9]$'),
  security_type text not null default 'action' check (security_type in ('action', 'obligation')),
  currency text not null default 'XOF' check (currency in ('XOF')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index securities_company_idx on public.securities (company_id);

-- Cours historiques (clôture journalière). Pas de flux temps réel simulé.
create table public.market_prices (
  id bigint generated always as identity primary key,
  security_id uuid not null references public.securities (id) on delete cascade,
  price_date date not null,
  open numeric(14, 2) check (open is null or open > 0),
  high numeric(14, 2) check (high is null or high > 0),
  low numeric(14, 2) check (low is null or low > 0),
  close numeric(14, 2) not null check (close > 0),
  volume bigint not null default 0 check (volume >= 0),
  traded_value numeric(18, 2) not null default 0 check (traded_value >= 0),
  source_id uuid references public.data_sources (id) on delete set null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (security_id, price_date),
  check (high is null or low is null or high >= low)
);

create index market_prices_security_date_idx on public.market_prices (security_id, price_date desc);
create index market_prices_date_idx on public.market_prices (price_date desc);

-- Indices de marché
create table public.market_indices (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_]{2,30}$'),
  name text not null,
  description text not null default '',
  position smallint not null default 0
);

create table public.market_index_values (
  id bigint generated always as identity primary key,
  index_id uuid not null references public.market_indices (id) on delete cascade,
  value_date date not null,
  value numeric(14, 2) not null check (value > 0),
  source_id uuid references public.data_sources (id) on delete set null,
  is_demo boolean not null default false,
  unique (index_id, value_date)
);

create index market_index_values_idx on public.market_index_values (index_id, value_date desc);

-- Données financières annuelles publiées (saisies depuis les états financiers officiels)
create table public.company_financials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  fiscal_year smallint not null check (fiscal_year between 1990 and 2100),
  revenue numeric(18, 0),
  net_income numeric(18, 0),
  equity numeric(18, 0),
  shares_outstanding bigint check (shares_outstanding is null or shares_outstanding > 0),
  source_label text not null default '',
  source_url text check (source_url is null or source_url ~* '^https?://'),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, fiscal_year)
);

-- Publications officielles (lien vers le document source, jamais de copie)
create table public.company_publications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 200),
  publication_type text not null check (publication_type in
    ('etats_financiers', 'communique', 'avis_assemblee', 'dividende', 'autre')),
  published_on date not null,
  url text check (url is null or url ~* '^https?://'),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index company_publications_company_idx on public.company_publications (company_id, published_on desc);

-- -----------------------------------------------------------------------------
-- RLS : lecture publique, écriture réservée aux administrateurs
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['data_sources', 'companies', 'securities', 'market_prices',
                           'market_indices', 'market_index_values', 'company_financials',
                           'company_publications']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "lecture publique" on public.%I for select using (true)', t);
    execute format('create policy "écriture administrateur" on public.%I for all to authenticated
                    using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end;
$$;

-- Vue : dernier cours et variation par rapport à la séance précédente.
-- (calcul à la volée : aucune variation n'est stockée)
create view public.latest_quotes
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
  prev_p.close as previous_close,
  case when prev_p.close is null or prev_p.close = 0 then null
       else round((last_p.close - prev_p.close) / prev_p.close * 100, 2) end as change_pct
from public.securities s
join public.companies c on c.id = s.company_id
left join lateral (
  select mp.price_date, mp.close, mp.volume, mp.traded_value, mp.is_demo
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
