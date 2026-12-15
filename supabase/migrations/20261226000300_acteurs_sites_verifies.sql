-- =============================================================================
-- Acteurs agréés : sites internet vérifiés par l'équipe BRVM PILOT
-- -----------------------------------------------------------------------------
-- L'annuaire de l'AMF-UMOA ne publie pas le site de toutes les SGI et SGO.
-- Ces adresses complètent la fiche quand la liste officielle n'en donne pas.
-- Chacune a été ouverte et lue le 15 décembre 2026 : le site répond et se
-- présente bien comme celui de la société (nom, agrément ou activité).
-- Une liste tierce n'a servi que de piste ; seule l'adresse du site est reprise.
--
-- Colonne distincte de « website » : la lecture quotidienne de l'AMF-UMOA ne
-- la touche jamais. L'adresse publiée par l'AMF-UMOA reste prioritaire.
-- =============================================================================

alter table public.market_actors
  add column website_verified text check (
    website_verified is null
    or (char_length(website_verified) <= 200 and website_verified ~* '^https://[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/[^\s]*)?$')
  ),
  add column website_verified_on date,
  add constraint market_actors_website_verified_dated check ((website_verified is null) = (website_verified_on is null));

comment on column public.market_actors.website_verified is
  'Site officiel vérifié par l''équipe BRVM PILOT quand l''AMF-UMOA n''en publie pas. Jamais modifié par la lecture quotidienne.';
comment on column public.market_actors.website_verified_on is 'Date de la vérification du site.';

update public.market_actors as m
set website_verified = v.url, website_verified_on = date '2026-12-15'
from (values
  -- SGI
  (79, 'https://www.abcobourse.com'),
  (7, 'https://www.africabourse.com'),
  (80, 'https://sgi-agi.com'),
  (5, 'https://www.biic-financialservices.com'),
  (151, 'https://www.bridge-securities.com'),
  (163, 'https://bsiccapital.com'),
  (74, 'https://everestfin.com'),
  (176, 'https://www.fgi-bourse.com'),
  (201, 'https://www.sgiglobalcapital.com'),
  (1000002714, 'https://image-finance.com'),
  (1000003406, 'https://www.mansacapital.com'),
  (213, 'https://oragroupsecurities.net'),
  (4, 'https://sgibenin.com'),
  (212, 'https://www.sa2if.com'),
  -- SGO
  (11, 'https://www.sbifbourse.bf'),
  (169, 'https://aga-funds.com'),
  (60, 'https://www.atlanticassetmanagement.net'),
  (1000002303, 'https://www.baobab-am.com'),
  (12, 'https://coris-asset.com'),
  (181, 'https://enkocapital.com'),
  (166, 'https://nsia-asset.com'),
  (1000002657, 'https://unitedcapitalplcgroup.com')
) as v(amf_id, url)
where m.amf_id = v.amf_id;
