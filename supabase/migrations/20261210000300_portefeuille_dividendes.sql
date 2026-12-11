-- =============================================================================
-- BRVM PILOT — Migration 3 : portefeuilles, transactions, dividendes, favoris
-- =============================================================================
-- Confidentialité : chaque utilisateur ne voit QUE ses propres données.
-- Aucune politique ne donne accès aux transactions d'autrui, y compris aux
-- administrateurs (principe de minimisation).
-- Les positions (quantité détenue, PMP, plus-values) sont CALCULÉES à partir
-- des transactions (src/lib/finance/portfolio.ts) et ne sont pas stockées.
-- =============================================================================

create table public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create unique index portfolios_one_default_per_user on public.portfolios (user_id) where is_default;
create trigger portfolios_updated_at before update on public.portfolios
  for each row execute function public.set_updated_at();

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  portfolio_id uuid not null references public.portfolios (id) on delete cascade,
  security_id uuid not null references public.securities (id) on delete restrict,
  side text not null check (side in ('achat', 'vente')),
  trade_date date not null check (trade_date >= date '1998-01-01'),
  quantity integer not null check (quantity > 0 and quantity <= 100000000),
  unit_price numeric(14, 2) not null check (unit_price > 0),
  fees numeric(14, 2) not null default 0 check (fees >= 0),
  broker text check (broker is null or char_length(broker) <= 80),   -- SGI (facultatif)
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transactions_user_idx on public.transactions (user_id);
create index transactions_portfolio_date_idx on public.transactions (portfolio_id, trade_date, created_at);
create index transactions_security_idx on public.transactions (security_id);
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

-- Vue d'agrégats bruts par titre (la PMP et les plus-values sont calculées en TypeScript,
-- car elles dépendent de l'ordre chronologique des opérations).
create view public.portfolio_holdings
with (security_invoker = true)
as
select
  t.user_id,
  t.portfolio_id,
  t.security_id,
  sum(case when t.side = 'achat' then t.quantity else -t.quantity end)::bigint as net_quantity,
  sum(case when t.side = 'achat' then t.quantity else 0 end)::bigint as bought_quantity,
  sum(case when t.side = 'vente' then t.quantity else 0 end)::bigint as sold_quantity,
  count(*)::int as transaction_count,
  min(t.trade_date) as first_trade_date,
  max(t.trade_date) as last_trade_date
from public.transactions t
group by t.user_id, t.portfolio_id, t.security_id;

-- Annonces de dividendes (niveau société) — source vérifiée, saisie manuelle ou démo
create table public.dividends (
  id uuid primary key default gen_random_uuid(),
  security_id uuid not null references public.securities (id) on delete cascade,
  fiscal_year smallint not null check (fiscal_year between 1990 and 2100),
  amount_per_share numeric(14, 2) not null check (amount_per_share > 0), -- DPA brut
  ex_date date,
  record_date date,
  payment_date date,
  status text not null default 'annonce' check (status in ('estime', 'annonce', 'verse')),
  source_type text not null check (source_type in ('source_verifiee', 'saisie_manuelle', 'demo')),
  source_label text not null default '',
  source_url text check (source_url is null or source_url ~* '^https?://'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_type <> 'source_verifiee' or source_url is not null),
  check (ex_date is null or payment_date is null or ex_date <= payment_date),
  unique (security_id, fiscal_year)
);

create index dividends_payment_date_idx on public.dividends (payment_date);
create index dividends_security_idx on public.dividends (security_id, fiscal_year desc);
create trigger dividends_updated_at before update on public.dividends
  for each row execute function public.set_updated_at();

-- Dividendes réellement perçus (saisie manuelle par l'utilisateur)
create table public.dividend_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  portfolio_id uuid references public.portfolios (id) on delete set null,
  security_id uuid not null references public.securities (id) on delete restrict,
  dividend_id uuid references public.dividends (id) on delete set null,
  payment_date date not null,
  shares_held integer not null check (shares_held > 0),
  gross_amount numeric(14, 2) not null check (gross_amount >= 0),
  withholding_tax numeric(14, 2) not null default 0 check (withholding_tax >= 0),
  net_amount numeric(14, 2) not null check (net_amount >= 0),
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  check (net_amount <= gross_amount),
  check (withholding_tax <= gross_amount)
);

create index dividend_payments_user_idx on public.dividend_payments (user_id, payment_date desc);

-- Listes de suivi (favoris du marché)
create table public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null default 'Mes favoris' check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.watchlist_items (
  watchlist_id uuid not null references public.watchlists (id) on delete cascade,
  security_id uuid not null references public.securities (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (watchlist_id, security_id)
);

-- Favoris de contenus (citations, lexique, leçons, actualités…)
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  entity_type text not null check (entity_type in
    ('inspiration_post', 'quote', 'glossary_term', 'lesson', 'news_article')),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, entity_type, entity_id)
);

create index favorites_user_idx on public.favorites (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.portfolios enable row level security;
alter table public.transactions enable row level security;
alter table public.dividends enable row level security;
alter table public.dividend_payments enable row level security;
alter table public.watchlists enable row level security;
alter table public.watchlist_items enable row level security;
alter table public.favorites enable row level security;

create policy "portefeuilles : propriétaire" on public.portfolios for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "transactions : propriétaire" on public.transactions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.portfolios p
                where p.id = portfolio_id and p.user_id = (select auth.uid()))
  );

create policy "dividendes : lecture publique" on public.dividends for select using (true);
create policy "dividendes : écriture administrateur" on public.dividends for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "dividendes perçus : propriétaire" on public.dividend_payments for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (portfolio_id is null or exists (select 1 from public.portfolios p
         where p.id = portfolio_id and p.user_id = (select auth.uid())))
  );

create policy "listes de suivi : propriétaire" on public.watchlists for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "éléments de liste : propriétaire" on public.watchlist_items for all to authenticated
  using (exists (select 1 from public.watchlists w
                 where w.id = watchlist_id and w.user_id = (select auth.uid())))
  with check (exists (select 1 from public.watchlists w
                      where w.id = watchlist_id and w.user_id = (select auth.uid())));

create policy "favoris : propriétaire" on public.favorites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Note : la clause WITH CHECK (user_id = auth.uid()) empêche toute réattribution
-- d'une ligne à un autre utilisateur lors d'un UPDATE.

-- Portefeuille et liste de favoris par défaut à la création du profil
create or replace function public.handle_new_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.portfolios (user_id, name, is_default)
  values (new.id, 'Mon portefeuille', true)
  on conflict do nothing;
  insert into public.watchlists (user_id, name)
  values (new.id, 'Mes favoris')
  on conflict do nothing;
  return new;
end;
$$;

create trigger on_profile_created
  after insert on public.profiles
  for each row execute function public.handle_new_profile();
