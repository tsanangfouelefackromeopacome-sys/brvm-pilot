-- =============================================================================
-- Espèces du portefeuille : dépôts, retraits et frais du compte titres
-- -----------------------------------------------------------------------------
-- Le membre reporte les mouvements d'argent de son compte chez la SGI (versements,
-- retraits, frais de tenue de compte ou droits de garde), et s'il le souhaite un solde de
-- départ (le solde de son relevé espèces à une date). L'application en déduit le solde :
-- solde de départ + dépôts − retraits − frais − achats (frais compris) + ventes (nettes de
-- frais) + dividendes nets perçus, pour les opérations postérieures au point de départ.
-- Les calculs de positions, de PMP et de plus-values ne changent pas.
-- Chacun ne voit et ne modifie que ses mouvements, dans ses propres portefeuilles.
-- =============================================================================

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  portfolio_id uuid not null references public.portfolios (id) on delete cascade,
  kind text not null check (kind in ('solde_depart', 'depot', 'retrait', 'frais')),
  movement_date date not null check (movement_date >= date '1998-09-16'),
  -- Un solde de départ peut être nul (compte vide) ; les autres mouvements sont positifs
  amount numeric(16, 2) not null check (amount <= 1000000000000 and (amount > 0 or (kind = 'solde_depart' and amount = 0))),
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now()
);

create index cash_movements_portfolio_idx on public.cash_movements (portfolio_id, movement_date);
create index cash_movements_user_idx on public.cash_movements (user_id);
-- Un seul solde de départ par portefeuille
create unique index cash_movements_one_start on public.cash_movements (portfolio_id) where kind = 'solde_depart';

alter table public.cash_movements enable row level security;

create policy "espèces : propriétaire" on public.cash_movements for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.portfolios p
                where p.id = portfolio_id and p.user_id = (select auth.uid()))
  );

-- Droits au plus juste : lecture, ajout et suppression (une correction = supprimer puis ressaisir)
revoke all on public.cash_movements from anon, authenticated;
grant select, insert, delete on public.cash_movements to authenticated;

-- Pas de mouvement daté dans le futur (heure d'Abidjan = UTC)
create function public.cash_movements_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.movement_date > (now() at time zone 'utc')::date then
    raise exception 'La date ne peut pas être dans le futur.' using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end;
$$;

revoke all on function public.cash_movements_before_insert() from public, anon, authenticated;

create trigger cash_movements_before_insert before insert on public.cash_movements
  for each row execute function public.cash_movements_before_insert();
