-- =============================================================================
-- BRVM PILOT — Migration 17 : journal des notifications de la boutique
-- -----------------------------------------------------------------------------
-- Chaque notification Chariow dont la signature est valide est notée, avec ce
-- que l'application en a fait. Lecture réservée aux administrateurs ; écriture
-- par le serveur uniquement. Les 500 dernières sont conservées.
-- =============================================================================

create table public.store_pulse_deliveries (
  id uuid primary key default gen_random_uuid(),
  delivery_id text check (delivery_id is null or char_length(delivery_id) <= 120),
  event text not null check (char_length(event) <= 60),
  sale_id text check (sale_id is null or char_length(sale_id) <= 80),
  product_id text check (product_id is null or char_length(product_id) <= 80),
  result text not null check (char_length(result) <= 60),
  verification text check (verification is null or verification in ('api_boutique', 'signature_seule')),
  received_at timestamptz not null default now()
);
create index store_pulse_deliveries_received_idx on public.store_pulse_deliveries (received_at desc);

alter table public.store_pulse_deliveries enable row level security;
create policy store_pulse_deliveries_admin_read on public.store_pulse_deliveries
  for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.store_pulse_deliveries from anon, authenticated;

-- Conservation : les 500 dernières notifications
create or replace function public.trim_store_pulse_deliveries()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.store_pulse_deliveries
  where id in (select id from public.store_pulse_deliveries order by received_at desc offset 500);
  return null;
end;
$$;
revoke all on function public.trim_store_pulse_deliveries() from public, anon, authenticated;

create trigger store_pulse_deliveries_trim after insert on public.store_pulse_deliveries
  for each statement execute function public.trim_store_pulse_deliveries();
