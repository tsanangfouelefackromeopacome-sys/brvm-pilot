-- =============================================================================
-- Sentiment des investisseurs : avis des membres sur une action (achat, vente, conserver)
-- -----------------------------------------------------------------------------
-- Un avis par membre et par action, modifiable à tout moment, compté pendant 30 jours.
-- Seul le total est visible (jamais l'avis d'un autre membre). Ce n'est pas un conseil.
-- =============================================================================

create table public.stock_sentiments (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  security_id uuid not null references public.securities (id) on delete cascade,
  opinion text not null check (opinion in ('achat', 'vente', 'conserver')),
  updated_at timestamptz not null default now(),
  primary key (user_id, security_id)
);

create index stock_sentiments_security_idx on public.stock_sentiments (security_id, updated_at desc);

alter table public.stock_sentiments enable row level security;

create policy "sentiment : propriétaire" on public.stock_sentiments for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.stock_sentiments from anon, authenticated;
grant select, insert, update, delete on public.stock_sentiments to authenticated;

-- La date est fixée par la base (un avis ne peut pas être antidaté ni prolongé artificiellement)
create function public.stock_sentiments_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.stock_sentiments_touch() from public, anon, authenticated;

create trigger stock_sentiments_touch before insert or update on public.stock_sentiments
  for each row execute function public.stock_sentiments_touch();

-- Total des avis des 30 derniers jours pour une action (sans aucune information personnelle)
create function public.stock_sentiment(p_security uuid)
returns table (achat integer, vente integer, conserver integer)
language sql stable security definer set search_path = '' as $$
  select
    count(*) filter (where opinion = 'achat')::integer,
    count(*) filter (where opinion = 'vente')::integer,
    count(*) filter (where opinion = 'conserver')::integer
  from public.stock_sentiments
  where security_id = p_security and updated_at > now() - interval '30 days';
$$;

revoke all on function public.stock_sentiment(uuid) from public, anon;
grant execute on function public.stock_sentiment(uuid) to authenticated;
