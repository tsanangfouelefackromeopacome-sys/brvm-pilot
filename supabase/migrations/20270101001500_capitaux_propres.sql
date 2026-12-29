-- =============================================================================
-- Propositions de comptes : détail des capitaux propres
-- -----------------------------------------------------------------------------
-- Au format SYSCOHADA, le total « capitaux propres et ressources assimilées » (ligne CP)
-- comprend les subventions d'investissement (CL) et les provisions réglementées (CM).
-- L'IA recopie ces trois lignes ; l'application calcule les capitaux propres au sens strict
-- (total − subventions − provisions réglementées), utilisés pour la rentabilité des fonds propres.
-- =============================================================================

alter table public.company_financial_proposals
  add column equity_total numeric(18, 0),
  add column investment_subsidies numeric(18, 0),
  add column regulated_provisions numeric(18, 0);
