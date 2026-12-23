import "server-only";
import { BROKER_TARIFF_COLUMNS, officialTariffFromRow, parseGridLines, type BrokerTariffRow } from "@/lib/finance/sgi-grid";
import { createClient } from "@/lib/supabase/server";

export const SGI_TYPE_LABEL = "Sociétés de Gestion et d'Intermédiation (SGI)";

export type SgiTariff = ReturnType<typeof officialTariffFromRow> & { updatedAt: string };

/** Grilles publiées des SGI, par identifiant d'acteur agréé (sans le détail complet des lignes). */
export async function getSgiTariffs(): Promise<Map<string, SgiTariff>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("broker_tariffs").select(`${BROKER_TARIFF_COLUMNS}, updated_at`);
  if (error || !data) return new Map();
  return new Map(data.map((row) => [row.market_actor_id, { ...officialTariffFromRow(row as BrokerTariffRow), updatedAt: row.updated_at }]));
}

/** SGI agréées en activité, avec leur grille quand elle est connue (comparateur). */
export async function getSgiFeeList() {
  const supabase = await createClient();
  const [{ data: actors }, tariffs] = await Promise.all([
    supabase.from("market_actors").select("id, name, country, account_minimum").eq("is_active", true).eq("type_label", SGI_TYPE_LABEL).order("name"),
    getSgiTariffs(),
  ]);
  return (actors ?? []).map((a) => ({ ...a, tariff: tariffs.get(a.id) ?? null }));
}

/** Fiche d'une SGI : coordonnées utiles et grille complète, ligne par ligne. */
export async function getSgiFeeDetail(actorId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(actorId)) return null;
  const supabase = await createClient();
  const [{ data: actor }, { data: row }] = await Promise.all([
    supabase
      .from("market_actors")
      .select("id, name, country, type_label, website, website_verified, website_verified_on, website_hidden, account_minimum")
      .eq("id", actorId)
      .eq("type_label", SGI_TYPE_LABEL)
      .maybeSingle(),
    supabase.from("broker_tariffs").select(`${BROKER_TARIFF_COLUMNS}, updated_at`).eq("market_actor_id", actorId).maybeSingle(),
  ]);
  if (!actor) return null;
  return {
    actor,
    tariff: row ? { ...officialTariffFromRow(row as BrokerTariffRow), updatedAt: row.updated_at, lines: parseGridLines(row.grid_lines) } : null,
  };
}
