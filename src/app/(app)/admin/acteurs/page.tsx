import type { Metadata } from "next";
import { CircleAlert, CircleCheck, CircleDashed, ExternalLink } from "lucide-react";
import { ActorCorrectionButton, ActorLinksCheckButton } from "@/components/admin/actor-correction";
import { BrokerTariffsAdmin } from "@/components/admin/broker-tariffs";
import { TariffDecisionsAdmin, type AdminTariffDecision } from "@/components/admin/tariff-decisions";
import { tariffProposalSchema } from "@/lib/market/brvm-pages/tariff-decisions";
import { documentReaderAvailable } from "@/lib/ai/documents";
import { Pagination } from "@/components/common/pagination";
import { NativeSelect } from "@/components/forms/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatDateTime } from "@/lib/format";
import { actorCoordinates, joinFr, websiteLabel } from "@/lib/news/actors";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Acteurs agréés · Administration" };
// Le contrôle immédiat des liens (bouton) dure jusqu'à 45 s
export const maxDuration = 60;

const PAGE_SIZE = 25;
const FILTERS: Record<string, string> = {
  tous: "Tous les acteurs",
  panne: "Liens en panne",
  corriges: "Corrigés par l'équipe",
  sans_site: "Sans site internet",
};
// Acteur dont au moins une coordonnée affichée vient de l'équipe
const CORRECTED =
  "website_verified.not.is.null,website_hidden.is.true,email_override.not.is.null,phone_override.not.is.null,head_office_override.not.is.null";
const COLUMNS =
  "id, name, type_label, country, website, email, phone, head_office, website_verified, website_verified_on, website_hidden, email_override, phone_override, head_office_override, corrected_at, website_check_status, website_checked_at, website_check_note, website_failing_since";

/** Coordonnées des acteurs agréés : corrections de l'équipe et état des liens (contrôlés chaque lundi). */
export default async function AdminActeursPage({ searchParams }: { searchParams: Promise<{ statut?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const filter = sp.statut && FILTERS[sp.statut] ? sp.statut : "tous";
  const search = (sp.q ?? "").replace(/[%_\\,()]/g, " ").trim().slice(0, 60);
  const page = Math.max(1, Math.min(100, Number(sp.page) || 1));
  const supabase = await createClient();

  let q = supabase.from("market_actors").select(COLUMNS, { count: "exact" }).eq("is_active", true);
  if (filter === "panne") q = q.eq("website_check_status", "erreur");
  else if (filter === "corriges") q = q.or(CORRECTED);
  else if (filter === "sans_site") q = q.is("website", null).is("website_verified", null);
  if (search) q = q.ilike("name", `%${search}%`);
  q = filter === "panne" ? q.order("website_failing_since").order("name") : q.order("type_label").order("name");

  const count = (f: (b: ReturnType<typeof base>) => ReturnType<typeof base>) => f(base()).then((r) => r.count ?? 0);
  function base() {
    return supabase.from("market_actors").select("id", { count: "exact", head: true }).eq("is_active", true);
  }
  const DECISION_COLUMNS = "url, title, published_on, status, note, market_actor_id, proposal";
  const [{ data: actors, count: total }, active, failing, corrected, lastCheck, { data: sgis }, { data: grids }, { data: openDecisions }, { data: recentDecisions }] = await Promise.all([
    q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    count((b) => b),
    count((b) => b.eq("website_check_status", "erreur")),
    count((b) => b.or(CORRECTED)),
    supabase.from("market_actors").select("website_checked_at").not("website_checked_at", "is", null).order("website_checked_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("market_actors").select("id, name").eq("is_active", true).eq("type_label", "Sociétés de Gestion et d'Intermédiation (SGI)").order("name"),
    supabase
      .from("broker_tariffs")
      .select(
        "market_actor_id, buy_commission_pct, sell_commission_pct, min_commission, tax_pct, market_fees_included, source_label, source_url, effective_date, note, commission_is_max, prices_excl_tax, source_kind, grid_lines",
      ),
    supabase.from("tariff_decisions").select(DECISION_COLUMNS).in("status", ["a_valider", "nouvelle", "echec"]).order("published_on", { ascending: false, nullsFirst: false }).limit(20),
    supabase.from("tariff_decisions").select(DECISION_COLUMNS).in("status", ["integree", "ignoree"]).order("updated_at", { ascending: false }).limit(6),
  ]);
  const decisions: AdminTariffDecision[] = [...(openDecisions ?? []), ...(recentDecisions ?? [])].map((d) => {
    const p = tariffProposalSchema.safeParse(d.proposal);
    return {
      url: d.url,
      title: d.title,
      publishedOn: d.published_on,
      status: d.status,
      note: d.note,
      actorId: d.market_actor_id,
      proposal: p.success ? { buyPct: p.data.buyPct, isMax: p.data.isMax, exclTax: p.data.exclTax, lines: p.data.lines.length, decidedOn: p.data.decidedOn } : null,
    };
  });
  const sgiName = new Map((sgis ?? []).map((x) => [x.id, x.name]));
  const tariffs = (grids ?? [])
    .map((g) => ({
      marketActorId: g.market_actor_id,
      name: sgiName.get(g.market_actor_id) ?? "SGI",
      schedule: {
        mode: "detail" as const,
        buyPct: Number(g.buy_commission_pct),
        sellPct: Number(g.sell_commission_pct),
        minCommission: g.min_commission === null ? null : Number(g.min_commission),
        taxPct: Number(g.tax_pct),
        marketFeesIncluded: g.market_fees_included,
      },
      sourceLabel: g.source_label,
      sourceUrl: g.source_url,
      effectiveDate: g.effective_date,
      note: g.note,
      isMax: g.commission_is_max,
      exclTax: g.prices_excl_tax,
      sourceKind: g.source_kind,
      lineCount: Array.isArray(g.grid_lines) ? g.grid_lines.length : 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const href = (p: number) => {
    const params = new URLSearchParams({ statut: filter });
    if (search) params.set("q", search);
    if (p > 1) params.set("page", String(p));
    return `/admin/acteurs?${params}`;
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Les coordonnées viennent de la liste officielle de l&apos;AMF-UMOA, lue chaque jour. Quand elle n&apos;est pas à jour, corrigez ici le site,
        l&apos;e-mail, le téléphone ou l&apos;adresse : votre correction s&apos;affiche à la place de la valeur officielle et n&apos;est jamais
        effacée par la lecture quotidienne. Les liens des sites sont contrôlés chaque lundi matin.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <p className="text-sm">
          {active} acteurs actifs · <span className={failing ? "font-medium text-negative" : undefined}>{failing} lien(s) en panne</span> · {corrected}{" "}
          corrigé(s) par l&apos;équipe
          <span className="block text-xs text-muted-foreground">
            {lastCheck.data?.website_checked_at ? `Dernier contrôle des liens : ${formatDateTime(lastCheck.data.website_checked_at)}` : "Liens pas encore contrôlés."}
          </span>
        </p>
        <ActorLinksCheckButton />
      </div>

      <TariffDecisionsAdmin decisions={decisions} brokers={sgis ?? []} aiAvailable={documentReaderAvailable()} />
      <BrokerTariffsAdmin brokers={sgis ?? []} tariffs={tariffs} aiAvailable={documentReaderAvailable()} />

      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs text-muted-foreground">
          Afficher
          <NativeSelect name="statut" defaultValue={filter} className="w-56">
            {Object.entries(FILTERS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Nom
          <Input name="q" defaultValue={search} placeholder="Ex. : NSIA" className="h-10 w-56" />
        </label>
        <Button type="submit" variant="outline" className="h-10">
          Filtrer
        </Button>
      </form>

      <p className="text-xs text-muted-foreground">{total ?? 0} acteur(s)</p>

      {actors?.length ? (
        <ul className="space-y-3">
          {actors.map((a) => {
            const c = actorCoordinates(a);
            return (
              <li key={a.id} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-balance">{a.name}</p>
                    <p className="text-xs text-muted-foreground">{[a.type_label, a.country].filter(Boolean).join(" · ")}</p>
                  </div>
                  <ActorCorrectionButton
                    actor={{
                      id: a.id,
                      name: a.name,
                      website: a.website,
                      email: a.email,
                      phone: a.phone,
                      head_office: a.head_office,
                      website_verified: a.website_verified,
                      website_hidden: a.website_hidden,
                      email_override: a.email_override,
                      phone_override: a.phone_override,
                      head_office_override: a.head_office_override,
                    }}
                  />
                </div>
                <div className="mt-3 space-y-1.5 border-t pt-3 text-sm">
                  {c.site ? (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <a href={c.site.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 break-all text-gold-text hover:underline">
                        {websiteLabel(c.site.url)} <ExternalLink className="size-3 shrink-0" aria-hidden />
                        <span className="sr-only">(nouvel onglet)</span>
                      </a>
                      <LinkStatus status={a.website_check_status} checkedAt={a.website_checked_at} failingSince={a.website_failing_since} />
                    </p>
                  ) : (
                    <p className="text-muted-foreground">{c.siteHidden ? "Site de l'AMF-UMOA masqué, aucun site affiché" : "Aucun site internet connu"}</p>
                  )}
                  {a.website_check_note && <p className="text-xs text-muted-foreground">{a.website_check_note}</p>}
                  {c.site?.replacesOfficial && <p className="text-xs text-muted-foreground">Remplace l&apos;adresse publiée par l&apos;AMF-UMOA : {a.website}</p>}
                  {c.corrected.length > 0 && (
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="outline" className="border-gold/40 text-gold-text">
                        Corrigé{a.corrected_at ? ` le ${formatDate(a.corrected_at)}` : ""}
                      </Badge>
                      {joinFr(c.corrected)}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun acteur dans cette liste.</p>
      )}

      <Pagination page={page} pages={Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE))} href={href} />
    </div>
  );
}

function LinkStatus({ status, checkedAt, failingSince }: { status: string | null; checkedAt: string | null; failingSince: string | null }) {
  if (status === "erreur") {
    return (
      <Badge variant="outline" className="border-negative/40 text-negative">
        <CircleAlert aria-hidden /> En panne{failingSince ? ` depuis le ${formatDate(failingSince)}` : ""}
      </Badge>
    );
  }
  if (status === "ok") {
    return (
      <Badge variant="outline" className="text-positive">
        <CircleCheck aria-hidden /> En ligne{checkedAt ? ` (contrôlé le ${formatDate(checkedAt)})` : ""}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-muted-foreground">
      <CircleDashed aria-hidden /> Pas encore contrôlé
    </Badge>
  );
}
