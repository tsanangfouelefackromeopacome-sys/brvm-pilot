-- =============================================================================
-- BRVM PILOT — Dividendes collectés sur brvm.org (« Paiement de dividendes »)
-- =============================================================================
-- La BRVM publie pour chaque dividende : exercice, date de paiement, date ex-dividende,
-- montant NET par action et l'avis officiel (PDF). Le montant brut et le taux d'IRVM
-- (impôt sur le revenu des valeurs mobilières) figurent dans l'avis ; ils sont repris
-- quand l'avis est lisible.
--  - amount_per_share      : dividende BRUT par action (peut rester inconnu)
--  - net_amount_per_share  : dividende NET par action (montant affiché par la BRVM)
--  - withholding_rate      : taux d'IRVM des personnes physiques indiqué dans l'avis (%)
--  - amount_note           : montant tel qu'annoncé quand il n'est pas en FCFA
--                            (ex. « 0,16 cents de dollars », contre-valeur publiée plus tard)
-- =============================================================================

alter table public.dividends
  alter column amount_per_share drop not null,
  alter column amount_per_share type numeric(14, 4),
  add column net_amount_per_share numeric(14, 4) check (net_amount_per_share is null or net_amount_per_share > 0),
  add column withholding_rate numeric(5, 2) check (withholding_rate is null or (withholding_rate >= 0 and withholding_rate < 100)),
  add column amount_note text check (amount_note is null or char_length(amount_note) <= 120),
  add column notice_date date,
  add column notice_checked_at timestamptz,
  add column issuer_label text check (issuer_label is null or char_length(issuer_label) <= 160);

alter table public.dividends add constraint dividends_amount_known
  check (amount_per_share is not null or net_amount_per_share is not null or amount_note is not null);
alter table public.dividends add constraint dividends_net_le_gross
  check (amount_per_share is null or net_amount_per_share is null or net_amount_per_share <= amount_per_share);

-- Avancement de la lecture des pages d'historique (page suivante à lire, dernière page connue…)
alter table public.data_sources add column sync_state jsonb not null default '{}'::jsonb;

insert into public.data_sources (code, name, kind, provider, is_demo, is_enabled, status, url, license_note)
values (
  'brvm_dividendes', 'Paiement de dividendes (brvm.org)', 'dividendes', 'publication_officielle', false, true, 'inactif',
  'https://www.brvm.org/fr/esv/paiement-de-dividendes',
  'Page publique de la BRVM (Annonces émetteurs > Évènements sur valeurs) : exercice, date de paiement, date ex-dividende, montant net par action et avis officiel. Lue plusieurs fois par jour (10 s entre deux pages de brvm.org) ; l''historique est repris progressivement.'
)
on conflict (code) do nothing;
