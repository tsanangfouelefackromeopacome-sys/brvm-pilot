-- =============================================================================
-- BRVM PILOT — Frais de courtage et import de documents par l'IA
-- =============================================================================
-- Frais d'une opération à la BRVM (avis d'opéré) :
--   * commissions de marché, identiques pour toutes les SGI : BRVM 0,2 % et DC/BR 0,1 % du
--     montant de la transaction, payées par l'acheteur et par le vendeur (brvm.org, « Quels sont
--     les frais applicables ? ») ;
--   * courtage de la SGI : tarif libre de chaque SGI, homologué par l'autorité du marché ;
--   * taxes éventuelles sur le courtage (selon le pays).
-- broker_tariffs : grille officielle d'une SGI, renseignée par l'administrateur d'après le
--   document publié par la SGI (source obligatoire). Aucune grille n'est inventée.
-- user_broker_fees : tarif personnel de l'utilisateur (saisi ou lu sur sa fiche de tarification).
-- document_imports : journal des lectures par l'IA (limite quotidienne). Le fichier lui-même
--   n'est jamais conservé.
-- =============================================================================

create table public.broker_tariffs (
  market_actor_id uuid primary key references public.market_actors (id) on delete cascade,
  buy_commission_pct numeric(6, 4) not null check (buy_commission_pct >= 0 and buy_commission_pct <= 10),
  sell_commission_pct numeric(6, 4) not null check (sell_commission_pct >= 0 and sell_commission_pct <= 10),
  min_commission numeric(12, 2) check (min_commission is null or min_commission >= 0),
  -- Taxe appliquée au courtage de la SGI (%), 0 si la grille n'en indique pas
  tax_pct numeric(5, 2) not null default 0 check (tax_pct >= 0 and tax_pct <= 50),
  -- Le taux de courtage inclut-il déjà les commissions BRVM et DC/BR ?
  market_fees_included boolean not null default false,
  source_label text not null check (char_length(source_label) between 3 and 200),
  source_url text check (source_url is null or (source_url ~* '^https://' and char_length(source_url) <= 500)),
  effective_date date,
  note text check (note is null or char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

alter table public.broker_tariffs enable row level security;
create policy "grilles SGI : lecture" on public.broker_tariffs for select using (true);
create policy "grilles SGI : écriture administrateur" on public.broker_tariffs for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create table public.user_broker_fees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  broker_name text not null check (char_length(btrim(broker_name)) between 2 and 120),
  market_actor_id uuid references public.market_actors (id) on delete set null,
  -- global : un taux tout compris ; detail : courtage SGI + taxe, commissions BRVM et DC/BR en plus
  mode text not null check (mode in ('global', 'detail')),
  buy_rate_pct numeric(6, 4) not null check (buy_rate_pct >= 0 and buy_rate_pct <= 10),
  sell_rate_pct numeric(6, 4) not null check (sell_rate_pct >= 0 and sell_rate_pct <= 10),
  min_commission numeric(12, 2) check (min_commission is null or min_commission >= 0),
  tax_pct numeric(5, 2) not null default 0 check (tax_pct >= 0 and tax_pct <= 50),
  market_fees_included boolean not null default false,
  source text not null check (source in ('saisie', 'fiche_importee')),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index user_broker_fees_name_idx on public.user_broker_fees (user_id, lower(btrim(broker_name)));
create unique index user_broker_fees_default_idx on public.user_broker_fees (user_id) where is_default;
create trigger user_broker_fees_updated_at before update on public.user_broker_fees
  for each row execute function public.set_updated_at();

alter table public.user_broker_fees enable row level security;
create policy "tarifs personnels : propriétaire" on public.user_broker_fees for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.document_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('releve', 'tarif', 'grille_sgi')),
  file_type text not null check (char_length(file_type) <= 40),
  status text not null check (status in ('lu', 'echec')),
  lines integer check (lines is null or lines >= 0),
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create index document_imports_user_idx on public.document_imports (user_id, created_at desc);

-- Lecture et ajout par le propriétaire uniquement : pas de modification ni de suppression
-- (le journal sert à la limite quotidienne).
alter table public.document_imports enable row level security;
create policy "imports : lecture propriétaire" on public.document_imports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "imports : ajout propriétaire" on public.document_imports for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Grille publiée par Ecobank Investment Corporation (EIC) : courtage SGI 1,00 % de la valeur de
-- la transaction, commissions BRVM et DC/BR (0,30 %) en plus ; taxes non indiquées sur la grille.
insert into public.broker_tariffs (market_actor_id, buy_commission_pct, sell_commission_pct, min_commission, tax_pct, market_fees_included, source_label, source_url, note)
select id, 1.0, 1.0, null, 0, false,
  'Grille tarifaire EIC publiée par Ecobank (date non indiquée sur le document)',
  'https://edctradingportal.ecobank.com/IWECI/Content/GRILLE%20TARIFAIRE%20EIC.pdf',
  'Taux normal ; les taxes éventuelles sur le courtage ne figurent pas sur la grille.'
from public.market_actors
where is_active and name ilike 'ECOBANK INVESTMENT CORPORATION%'
on conflict (market_actor_id) do nothing;
