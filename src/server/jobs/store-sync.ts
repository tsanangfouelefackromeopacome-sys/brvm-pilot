import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { redactErrorMessage } from "@/lib/security/redact";
import { ChariowError, chariowConfigured, listPaidSales, purchaseCodeKey, type KeyRefusal } from "@/lib/store/chariow";
import { subscriptionsOf } from "@/server/jobs/notifications";
import { deliverPush } from "@/server/push";

type Db = SupabaseClient<Database>;

export type StoreSyncResult =
  | { status: "non_configure" }
  | { status: "refusee"; httpStatus?: number; refusal?: KeyRefusal }
  | { status: "injoignable" }
  | {
      status: "ok";
      /** Ventes lues dans la boutique (toutes offres confondues) */
      read: number;
      /** Ventes payées des offres BRVM PILOT */
      matching: number;
      /** Ventes jusque-là inconnues de l'application, maintenant enregistrées */
      recorded: number;
      /** Dont activées tout de suite (compte existant ou numéro de commande déjà saisi) */
      activated: number;
      /** Dont en attente : l'acheteur saisira son numéro de commande */
      waiting: number;
      truncated: boolean;
      errors: number;
    };

/** Accès activé après une vente confirmée : prévient le membre sur ses appareils (la notification in-app est créée en base). */
export async function notifyStoreActivation(db: Db, saleId: string) {
  try {
    const { data: purchase } = await db.from("store_purchases").select("user_id, subscriptions(ends_at, subscription_plans(name))").eq("code_key", purchaseCodeKey(saleId)).maybeSingle();
    if (!purchase?.user_id) return;
    const targets = await subscriptionsOf(db, [purchase.user_id]);
    if (!targets.length) return;
    const plan = purchase.subscriptions?.subscription_plans?.name ?? "Premium";
    const res = await deliverPush(targets, { title: `Votre accès ${plan} est actif`, body: "Merci pour votre achat ! Il a été confirmé par la boutique.", url: "/profil/abonnement", tag: "abonnement" });
    if (res.gone.length) await db.from("push_subscriptions").delete().in("id", res.gone);
  } catch (e) {
    console.error("[boutique] notification d'activation", e);
  }
}

const SYNC_EVENT = "rattrapage_api";

/**
 * Rattrapage des ventes : lit les ventes payées de la boutique par son API et enregistre
 * celles des offres BRVM PILOT que la boutique n'a pas notifiées (notification manquée,
 * vente antérieure au branchement du produit). Les règles d'activation restent celles
 * des notifications : compte créé avant l'achat, ou numéro de commande saisi par le membre.
 * Les ventes enregistrées sont notées dans le journal des notifications (Administration >
 * Paiements). En mode discret (tâche quotidienne), un passage sans nouveauté n'est pas noté
 * et un même refus de la boutique n'est noté qu'une fois par semaine.
 */
export async function syncStoreSales(db: Db, { quiet = false }: { quiet?: boolean } = {}): Promise<StoreSyncResult> {
  if (!chariowConfigured()) return { status: "non_configure" };
  /** Refus déjà noté récemment : inutile de le répéter chaque jour */
  const alreadyLogged = async (result: string) => {
    if (!quiet) return false;
    const since = new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString();
    const { count } = await db.from("store_pulse_deliveries").select("id", { count: "exact", head: true }).eq("event", SYNC_EVENT).eq("result", result).gte("received_at", since);
    return (count ?? 0) > 0;
  };
  const log = (result: string, extra: { sale_id?: string; product_id?: string; detail?: string | null } = {}) =>
    db.from("store_pulse_deliveries").insert({
      event: SYNC_EVENT,
      verification: "api_boutique",
      result: result.slice(0, 60),
      sale_id: extra.sale_id?.slice(0, 80) ?? null,
      product_id: extra.product_id?.slice(0, 80) ?? null,
      detail: extra.detail?.slice(0, 600) ?? null,
    });

  let page;
  try {
    page = await listPaidSales();
  } catch (e) {
    if (e instanceof ChariowError && e.kind === "non_configure") {
      const r = e.refusal;
      const detail = [r?.message, r?.missingScopes.length ? `permissions manquantes : ${r.missingScopes.join(", ")}` : null, r?.detail].filter(Boolean).join(" · ") || null;
      const result = e.httpStatus === 401 ? "cle_inconnue" : "acces_refuse";
      if (!(await alreadyLogged(result))) await log(result, { detail });
      return { status: "refusee", httpStatus: e.httpStatus, refusal: r };
    }
    if (!(await alreadyLogged("boutique_injoignable"))) await log("boutique_injoignable");
    return { status: "injoignable" };
  }

  const { data: plans } = await db.from("subscription_plans").select("store_product_id").gt("price_fcfa", 0).not("store_product_id", "is", null);
  const products = new Set((plans ?? []).map((p) => p.store_product_id as string));
  const matching = page.sales.filter((s) => products.has(s.productId));

  // Ventes déjà connues (notification reçue, numéro saisi ou rattrapage précédent)
  const keys = matching.map((s) => purchaseCodeKey(s.id));
  const known = new Set<string>();
  for (let i = 0; i < keys.length; i += 200) {
    const { data } = await db.from("store_purchases").select("code_key").in("code_key", keys.slice(i, i + 200));
    for (const row of data ?? []) if (row.code_key) known.add(row.code_key);
  }

  let recorded = 0;
  let activated = 0;
  let waiting = 0;
  let errors = 0;
  for (const sale of matching) {
    if (known.has(purchaseCodeKey(sale.id))) continue;
    const { data, error } = await db.rpc("record_store_sale", {
      p_sale_id: sale.id,
      p_product_id: sale.productId,
      p_email: sale.email ?? "",
      p_amount: sale.amount ?? undefined,
      p_currency: sale.currency ?? undefined,
      p_sold_at: sale.soldAt ?? undefined,
      p_source: "api_boutique",
    });
    if (error) {
      errors++;
      await log(`erreur : ${redactErrorMessage(error.message, 40)}`, { sale_id: sale.id, product_id: sale.productId });
      continue;
    }
    recorded++;
    if (data === "active" || data === "active_par_code") {
      activated++;
      await notifyStoreActivation(db, sale.id);
    } else if (data === "en_attente_code") waiting++;
    await log(data ?? "inconnu", { sale_id: sale.id, product_id: sale.productId });
  }
  if (!quiet || recorded || errors)
    await log(`bilan : ${recorded} nouvelle(s)`, {
      detail: `${page.read} vente(s) lue(s), ${matching.length} payée(s) pour les offres, ${activated} activée(s), ${waiting} en attente du numéro de commande${errors ? `, ${errors} erreur(s)` : ""}${page.truncated ? " ; lecture limitée aux ventes les plus récentes" : ""}`,
    });
  return { status: "ok", read: page.read, matching: matching.length, recorded, activated, waiting, truncated: page.truncated, errors };
}
