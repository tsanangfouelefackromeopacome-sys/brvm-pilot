-- =============================================================================
-- BRVM PILOT — Migration : OPCVM (FCP et SICAV) de l'UEMOA
-- -----------------------------------------------------------------------------
-- * Référentiel des OPCVM publiés en fin de Bulletin Officiel de la Cote (tableau
--   « OPCVM : Fonds communs de placement et sociétés d'investissement à capital
--   variable ») : nom, société de gestion, dépositaire, catégorie, périodicité,
--   valeur et date d'origine. Tenu à jour automatiquement à chaque bulletin.
-- * Historique des valeurs liquidatives (chaque bulletin en donne deux par fonds).
-- * Lien entre les actualités (BRVM, AMF-UMOA) et les OPCVM qu'elles citent.
-- Écriture réservée au serveur (fonction ci-dessous) ; lecture publique comme le marché.
-- =============================================================================

create table public.funds (
  id uuid primary key default gen_random_uuid(),
  -- Nom normalisé (majuscules sans accents ni ponctuation) : identifiant d'un bulletin à l'autre
  name_key text not null unique check (name_key ~ '^[A-Z0-9]+( [A-Z0-9]+)*$' and char_length(name_key) <= 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  name text not null check (char_length(name) between 2 and 120),
  manager_name text check (manager_name is null or char_length(manager_name) between 2 and 160),
  depositary_name text check (depositary_name is null or char_length(depositary_name) between 2 and 160),
  -- Code de catégorie du BOC : A, OCT, OMLT, C, D (légende) ou autre code imprimé tel quel
  category_code text check (category_code is null or category_code ~ '^[A-Z]{1,8}$'),
  periodicity text check (periodicity is null or periodicity in ('quotidienne', 'hebdomadaire', 'mensuelle')),
  origin_value numeric(20, 2) check (origin_value is null or origin_value > 0),
  origin_date date,
  origin_label text check (origin_label is null or char_length(origin_label) <= 40),
  -- actif : figure dans le dernier bulletin ; sorti : n'y figure plus
  status text not null default 'actif' check (status in ('actif', 'sorti')),
  first_seen_on date,
  last_seen_on date not null,
  -- Dernière et avant-dernière valeurs liquidatives connues (recalculées depuis fund_navs)
  nav numeric(20, 4) check (nav is null or nav > 0),
  nav_date date,
  previous_nav numeric(20, 4) check (previous_nav is null or previous_nav > 0),
  previous_nav_date date,
  updated_at timestamptz not null default now()
);

comment on table public.funds is 'OPCVM (FCP et SICAV) publiés dans le Bulletin Officiel de la Cote de la BRVM.';
comment on column public.funds.first_seen_on is 'Premier bulletin où le fonds apparaît ; vide pour ceux déjà présents au premier import.';

create index funds_status_idx on public.funds (status, name);

-- Valeurs liquidatives : une par fonds et par date ; session_date = bulletin qui l'a publiée
create table public.fund_navs (
  fund_id uuid not null references public.funds (id) on delete cascade,
  nav_date date not null,
  nav numeric(20, 4) not null check (nav > 0),
  session_date date not null,
  primary key (fund_id, nav_date)
);
create index fund_navs_date_idx on public.fund_navs (nav_date desc);

-- Actualités rattachées aux OPCVM qu'elles citent
create table public.fund_news (
  fund_id uuid not null references public.funds (id) on delete cascade,
  news_id uuid not null references public.news_articles (id) on delete cascade,
  primary key (fund_id, news_id)
);
create index fund_news_news_idx on public.fund_news (news_id);

alter table public.funds enable row level security;
alter table public.fund_navs enable row level security;
alter table public.fund_news enable row level security;
create policy "lecture publique" on public.funds for select using (true);
create policy "lecture publique" on public.fund_navs for select using (true);
create policy "lecture publique" on public.fund_news for select using (true);
revoke insert, update, delete, truncate on public.funds, public.fund_navs, public.fund_news from anon, authenticated;

-- Suivi de l'import des OPCVM pour chaque séance du BOC
alter table public.market_sessions
  add column fund_lines smallint check (fund_lines is null or fund_lines >= 0),
  add column fund_status text check (fund_status is null or fund_status in ('ok', 'erreur'));

-- -----------------------------------------------------------------------------
-- Import des OPCVM d'une séance du BOC (une seule transaction)
-- Chaque fonds : { name, name_key, slug, manager, depositary, category, periodicity,
--   origin_value, origin_date, origin_label, navs: [{ date, nav }] }
-- Un bulletin plus ancien que le dernier importé (rattrapage) ajoute ses valeurs
-- liquidatives sans changer les fiches. Les fonds absents du dernier bulletin passent
-- en « sorti » si la liste lue est complète (au moins 80 % des fonds actifs).
-- -----------------------------------------------------------------------------
create or replace function public.import_boc_funds(p_session date, p_funds jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_initial boolean := not exists (select 1 from public.funds);
  v_latest date := (select max(session_date) from public.market_sessions where fund_status = 'ok');
  v_is_latest boolean;
  v_active int := (select count(*) from public.funds where status = 'actif');
  v_new text[] := '{}';
  v_retired text[] := '{}';
  v_ids uuid[] := '{}';
  v_navs int := 0;
  v_id uuid;
  v_inserted boolean;
  f jsonb;
  n jsonb;
begin
  if p_session is null or jsonb_typeof(p_funds) <> 'array' or jsonb_array_length(p_funds) = 0 then
    raise exception 'OPCVM : séance ou liste manquante';
  end if;
  v_is_latest := v_latest is null or p_session >= v_latest;

  for f in select * from jsonb_array_elements(p_funds)
  loop
    v_inserted := null;
    insert into public.funds (
      name_key, slug, name, manager_name, depositary_name, category_code, periodicity,
      origin_value, origin_date, origin_label, status, first_seen_on, last_seen_on
    )
    values (
      f ->> 'name_key', f ->> 'slug', f ->> 'name', f ->> 'manager', f ->> 'depositary',
      f ->> 'category', f ->> 'periodicity', (f ->> 'origin_value')::numeric,
      (f ->> 'origin_date')::date, f ->> 'origin_label',
      case when v_is_latest then 'actif' else 'sorti' end,
      case when v_initial then null else p_session end,
      p_session
    )
    on conflict (name_key) do update set
      -- Fiche mise à jour seulement par un bulletin au moins aussi récent que le dernier lu
      name = case when p_session >= public.funds.last_seen_on then excluded.name else public.funds.name end,
      manager_name = case when p_session >= public.funds.last_seen_on then coalesce(excluded.manager_name, public.funds.manager_name) else public.funds.manager_name end,
      depositary_name = case when p_session >= public.funds.last_seen_on then coalesce(excluded.depositary_name, public.funds.depositary_name) else public.funds.depositary_name end,
      category_code = case when p_session >= public.funds.last_seen_on then coalesce(excluded.category_code, public.funds.category_code) else public.funds.category_code end,
      periodicity = case when p_session >= public.funds.last_seen_on then coalesce(excluded.periodicity, public.funds.periodicity) else public.funds.periodicity end,
      origin_value = coalesce(public.funds.origin_value, excluded.origin_value),
      origin_date = coalesce(public.funds.origin_date, excluded.origin_date),
      origin_label = coalesce(public.funds.origin_label, excluded.origin_label),
      status = case when p_session >= public.funds.last_seen_on and v_is_latest then 'actif' else public.funds.status end,
      first_seen_on = case when public.funds.first_seen_on is not null then least(public.funds.first_seen_on, p_session) end,
      last_seen_on = greatest(public.funds.last_seen_on, p_session),
      updated_at = now()
    returning id, (xmax = 0) into v_id, v_inserted;

    if v_inserted and not v_initial and v_is_latest then
      v_new := v_new || (f ->> 'name');
    end if;
    v_ids := v_ids || v_id;

    for n in select * from jsonb_array_elements(coalesce(f -> 'navs', '[]'::jsonb))
    loop
      -- Aucune valeur liquidative datée après le bulletin qui la publie
      if (n ->> 'date')::date > p_session or (n ->> 'nav')::numeric <= 0 then
        continue;
      end if;
      insert into public.fund_navs (fund_id, nav_date, nav, session_date)
      values (v_id, (n ->> 'date')::date, (n ->> 'nav')::numeric, p_session)
      on conflict (fund_id, nav_date) do update set nav = excluded.nav, session_date = excluded.session_date
      -- Un bulletin plus récent corrige une valeur déjà publiée
      where excluded.session_date >= public.fund_navs.session_date;
      v_navs := v_navs + 1;
    end loop;
  end loop;

  -- Fonds absents du dernier bulletin : sortis (liste complète seulement)
  if v_is_latest and not v_initial and jsonb_array_length(p_funds) >= v_active * 0.8 then
    with gone as (
      update public.funds set status = 'sorti', updated_at = now()
      where status = 'actif' and last_seen_on < p_session and not (id = any (v_ids))
      returning name
    )
    select coalesce(array_agg(name order by name), '{}') into v_retired from gone;
  end if;

  -- Dernière et avant-dernière valeurs liquidatives de chaque fonds du bulletin
  update public.funds f set
    nav = l.nav, nav_date = l.nav_date, previous_nav = l.previous_nav, previous_nav_date = l.previous_nav_date
  from (
    select fund_id,
      (array_agg(nav order by nav_date desc))[1] as nav,
      (array_agg(nav_date order by nav_date desc))[1] as nav_date,
      (array_agg(nav order by nav_date desc))[2] as previous_nav,
      (array_agg(nav_date order by nav_date desc))[2] as previous_nav_date
    from public.fund_navs
    where fund_id = any (v_ids)
    group by fund_id
  ) l
  where f.id = l.fund_id;

  update public.market_sessions
  set fund_lines = jsonb_array_length(p_funds), fund_status = 'ok'
  where session_date = p_session;

  return jsonb_build_object(
    'session_date', p_session, 'funds', jsonb_array_length(p_funds), 'navs', v_navs,
    'initial', v_initial, 'latest', v_is_latest, 'new', to_jsonb(v_new), 'retired', to_jsonb(v_retired)
  );
end;
$$;

revoke all on function public.import_boc_funds(date, jsonb) from public, anon, authenticated;
grant execute on function public.import_boc_funds(date, jsonb) to service_role;
