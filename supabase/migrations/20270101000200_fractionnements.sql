-- =============================================================================
-- BRVM PILOT — Fractionnements et regroupements d'actions (brvm.org, Évènements sur valeurs)
-- =============================================================================
-- Un fractionnement « 10 actions nouvelles pour 1 ancienne » divise par 10 le dividende par
-- action. Les dividendes détachés avant l'opération sont ajustés à l'affichage pour être
-- comparés au cours actuel (rendement, montant « si reconduit »). Le montant publié reste
-- enregistré tel quel dans public.dividends.
-- =============================================================================

create table public.stock_splits (
  id uuid primary key default gen_random_uuid(),
  security_id uuid not null references public.securities (id) on delete cascade,
  split_date date not null,
  new_shares integer not null check (new_shares between 1 and 10000),
  old_shares integer not null check (old_shares between 1 and 10000),
  parity text not null default '' check (char_length(parity) <= 160),
  issuer_label text check (issuer_label is null or char_length(issuer_label) <= 160),
  source_url text check (source_url is null or source_url ~* '^https://'),
  created_at timestamptz not null default now(),
  unique (security_id, split_date),
  check (new_shares <> old_shares)
);

create index stock_splits_security_idx on public.stock_splits (security_id, split_date desc);

alter table public.stock_splits enable row level security;
create policy "fractionnements : lecture publique" on public.stock_splits for select using (true);
create policy "fractionnements : écriture administrateur" on public.stock_splits for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
