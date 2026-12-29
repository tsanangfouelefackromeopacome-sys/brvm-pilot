-- OPCVM : valeurs liquidatives de référence pour les performances « depuis janvier » et « sur 1 an ».
-- Pour chaque fonds actif : dernière VL publiée au plus tard le 31 décembre de l'année précédant sa dernière VL,
-- dernière VL publiée au plus tard un an avant sa dernière VL, et date de la dernière rupture de l'historique
-- (VL multipliée ou divisée par plus de 1,5 d'une publication à la suivante : division de parts, changement
-- d'unité ou correction du bulletin). Le calcul du pourcentage, le refus à travers une rupture et le contrôle
-- d'ancienneté de la référence (selon la périodicité) se font dans l'application (lib/market/funds.ts).
-- Vue en security_invoker : mêmes droits de lecture que funds et fund_navs (lecture publique).

create or replace view public.fund_performance_refs
with (security_invoker = true)
as
select
  f.id as fund_id,
  y.nav_date as ytd_ref_date,
  y.nav as ytd_ref_nav,
  a.nav_date as year_ref_date,
  a.nav as year_ref_nav,
  b.last_break_date
from public.funds f
left join lateral (
  select n.nav_date, n.nav
  from public.fund_navs n
  where n.fund_id = f.id
    and n.nav_date <= make_date(extract(year from f.nav_date)::int - 1, 12, 31)
  order by n.nav_date desc
  limit 1
) y on true
left join lateral (
  select n.nav_date, n.nav
  from public.fund_navs n
  where n.fund_id = f.id
    and n.nav_date <= (f.nav_date - interval '1 year')::date
  order by n.nav_date desc
  limit 1
) a on true
left join lateral (
  select max(j.nav_date) as last_break_date
  from (
    select n.nav_date, n.nav, lag(n.nav) over (order by n.nav_date) as prev
    from public.fund_navs n
    where n.fund_id = f.id
  ) j
  where j.prev is not null and (j.nav > j.prev * 1.5 or j.nav * 1.5 < j.prev)
) b on true
where f.status = 'actif' and f.nav_date is not null;

comment on view public.fund_performance_refs is 'VL de référence des OPCVM actifs pour « depuis janvier » et « sur 1 an », et dernière rupture de l''historique (calcul dans l''application).';

revoke all on public.fund_performance_refs from anon, authenticated;
grant select on public.fund_performance_refs to anon, authenticated;
