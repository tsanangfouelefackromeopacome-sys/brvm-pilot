import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { ProductForm } from "@/components/admin/product-form";
import { SectionCard } from "@/components/common/section-card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatFCFA } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ebook et accompagnement · Administration" };

/** Début de la fenêtre glissante de 30 jours (hors rendu pour rester pur). */
function thirtyDaysAgo() {
  return new Date(Date.now() - 30 * 86_400_000).toISOString();
}

const ORDER_STATUS: Record<string, string> = { en_attente: "En attente", payee: "Payée", annulee: "Annulée", remboursee: "Remboursée" };

export default async function AdminEbookPage() {
  const supabase = await createClient();
  const since = thirtyDaysAgo();
  const [{ data: products }, { data: clicks }, { data: orders }] = await Promise.all([
    supabase.from("ebook_products").select("id, slug, product_type, title, subtitle, price_fcfa, compare_at_price_fcfa, purchase_url, file_info, is_active").order("product_type"),
    supabase.from("app_events").select("entity_id").in("event_type", ["clic_ebook", "clic_accompagnement"]).gte("created_at", since).limit(5000),
    supabase.from("ebook_orders").select("id, customer_email, amount_fcfa, status, created_at, paid_at, ebook_products(title)").order("created_at", { ascending: false }).limit(20),
  ]);
  const clickCount = new Map<string, number>();
  for (const c of clicks ?? []) if (c.entity_id) clickCount.set(c.entity_id, (clickCount.get(c.entity_id) ?? 0) + 1);

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Les ventes se font sur la boutique externe : BRVM PILOT ne reçoit ni ne confirme les paiements de l&apos;ebook. Les clics ci-dessous mesurent l&apos;intérêt (boutons
        « Obtenir »), pas les ventes.
      </p>
      <div className="grid gap-6 xl:grid-cols-2">
        {products?.map((p) => (
          <SectionCard
            key={p.id}
            title={p.product_type === "ebook" ? "Ebook" : "Accompagnement"}
            description={`${clickCount.get(p.id) ?? 0} clic(s) vers la boutique sur 30 jours · ${formatFCFA(p.price_fcfa)}`}
            action={
              p.purchase_url ? (
                <a href={p.purchase_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-gold-text hover:underline">
                  Boutique <ExternalLink className="size-3" aria-hidden />
                </a>
              ) : (
                <Badge variant="outline">Sans lien d&apos;achat</Badge>
              )
            }
          >
            <ProductForm product={p} />
          </SectionCard>
        ))}
      </div>

      <SectionCard title="Commandes enregistrées" description="Alimentées uniquement par une intégration de paiement vérifiée (voir docs/INTEGRATIONS.md).">
        {orders?.length ? (
          <ul className="divide-y text-sm">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="min-w-0">
                  {o.ebook_products?.title} <span className="text-muted-foreground">· {o.customer_email}</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline">{ORDER_STATUS[o.status] ?? o.status}</Badge>
                  {formatFCFA(o.amount_fcfa)} · {formatDateTime(o.paid_at ?? o.created_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Aucune commande enregistrée dans BRVM PILOT : les ventes sont suivies sur la boutique externe.</p>
        )}
      </SectionCard>
    </div>
  );
}
