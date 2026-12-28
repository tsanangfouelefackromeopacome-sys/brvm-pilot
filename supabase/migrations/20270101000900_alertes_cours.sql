-- =============================================================================
-- Alertes de cours
-- -----------------------------------------------------------------------------
-- Chaque membre peut demander à être prévenu quand le cours de clôture d'une action :
--   * monte au niveau d'un seuil ou au-dessus (« au_dessus ») ;
--   * descend au niveau d'un seuil ou en dessous (« en_dessous ») ;
--   * varie d'au moins X % en une séance, à la hausse ou à la baisse (« variation »).
-- Une alerte ne porte que sur les séances publiées APRÈS sa création (created_session)
-- et ne se déclenche qu'une fois (triggered_at), par le contrôle lancé après chaque
-- import des cours (clé de service). Le membre ne voit, ne crée et ne supprime que
-- ses propres alertes ; il ne peut pas les marquer lui-même comme déclenchées.
-- =============================================================================

create table public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  security_id uuid not null references public.securities (id) on delete cascade,
  kind text not null check (kind in ('au_dessus', 'en_dessous', 'variation')),
  -- Seuil en FCFA (au_dessus, en_dessous) ou en % (variation)
  threshold numeric(14, 2) not null check (
    threshold > 0
    and (kind <> 'variation' or threshold between 0.5 and 50)
    and threshold <= 100000000
  ),
  -- Dernière séance connue à la création : seules les séances suivantes comptent
  created_session date,
  -- Cours de clôture connu à la création (affiché dans la liste des alertes)
  reference_price numeric(14, 2),
  created_at timestamptz not null default now(),
  triggered_at timestamptz,
  triggered_session date,
  triggered_price numeric(14, 2),
  triggered_change_pct numeric(8, 2)
);

create index price_alerts_user_idx on public.price_alerts (user_id, created_at desc);
create index price_alerts_active_idx on public.price_alerts (security_id) where triggered_at is null;

alter table public.price_alerts enable row level security;

create policy "alertes de cours : lecture propriétaire" on public.price_alerts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "alertes de cours : création propriétaire" on public.price_alerts for insert to authenticated
  with check (user_id = (select auth.uid()) and triggered_at is null and triggered_session is null and triggered_price is null and triggered_change_pct is null);
create policy "alertes de cours : suppression propriétaire" on public.price_alerts for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, delete on public.price_alerts to authenticated;

-- 30 alertes actives au plus par membre ; séance et cours de référence fixés par la base
create function public.price_alerts_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  active_count integer;
begin
  select count(*) into active_count from public.price_alerts where user_id = new.user_id and triggered_at is null;
  if active_count >= 30 then
    raise exception 'Vous avez déjà 30 alertes actives : supprimez-en une avant d''en créer une autre.' using errcode = 'P0001';
  end if;
  select p.price_date, p.close into new.created_session, new.reference_price
  from public.market_prices p
  where p.security_id = new.security_id
  order by p.price_date desc
  limit 1;
  new.created_at := now();
  return new;
end;
$$;

revoke all on function public.price_alerts_before_insert() from public, anon, authenticated;

create trigger price_alerts_before_insert before insert on public.price_alerts
  for each row execute function public.price_alerts_before_insert();

-- Nouveau type de notification
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('citation_du_jour', 'dividende', 'academie', 'actualite', 'systeme', 'bilan_seance', 'alerte_cours'));
