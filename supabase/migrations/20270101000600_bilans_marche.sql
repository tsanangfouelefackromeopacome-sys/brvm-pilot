-- Bilans du marché en image : bilan de chaque séance et bilan du mois.
-- Chaque bilan garde les chiffres affichés sur son image (data), son résumé et son statut.
-- Écriture par les tâches automatiques (rôle de service) et par l'administration ;
-- lecture publique des bilans publiés (pages de partage et images).
create table if not exists public.market_reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('seance', 'mois')),
  slug text not null unique check (slug ~ '^(seance-[0-9]{4}-[0-9]{2}-[0-9]{2}|mois-[0-9]{4}-[0-9]{2})$'),
  period_start date not null,
  period_end date not null check (period_end >= period_start),
  title text not null check (char_length(title) between 5 and 160),
  summary text not null check (char_length(summary) between 20 and 6000),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  provisional boolean not null default false,
  ai_generated boolean not null default false,
  status text not null default 'publie' check (status in ('publie', 'masque')),
  -- Texte corrigé par un administrateur : les mises à jour automatiques ne l'écrasent plus
  edited_by uuid references public.profiles (id) on delete set null,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists market_reports_kind_period_idx on public.market_reports (kind, period_end desc);
create index if not exists market_reports_published_idx on public.market_reports (period_end desc) where status = 'publie';
create index if not exists market_reports_edited_by_idx on public.market_reports (edited_by) where edited_by is not null;

create trigger market_reports_updated_at before update on public.market_reports
  for each row execute function public.set_updated_at();

alter table public.market_reports enable row level security;

create policy "bilans : lecture des bilans publiés" on public.market_reports for select to anon, authenticated
  using (status = 'publie' or (select public.is_admin()));
create policy "bilans : modification par l'administration" on public.market_reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke insert, delete, truncate on public.market_reports from anon, authenticated;
revoke update on public.market_reports from anon;
