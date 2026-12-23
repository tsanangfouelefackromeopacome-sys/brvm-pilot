import type { Metadata } from "next";
import { Bot, MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AssistantChat } from "@/components/assistant/chat";
import { PortfolioAccessSwitch } from "@/components/assistant/portfolio-access-switch";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { EssentielLock } from "@/components/subscription/essentiel-lock";
import { buttonVariants } from "@/components/ui/button";
import { getAiProvider } from "@/lib/ai/provider";
import { getAiUsage } from "@/lib/ai/usage";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { deleteConversationAction } from "@/server/actions/assistant";
import { getConversationMessages, getConversations } from "@/server/queries/assistant";

export const metadata: Metadata = { title: "Assistant PILOT IA" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string; q?: string }> }) {
  const { profile } = await requireUser();
  const { c, q } = await searchParams;
  const provider = getAiProvider();

  if (!provider) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Apprendre" title="Assistant PILOT IA" />
        <EmptyState
          icon={Bot}
          title="L'assistant n'est pas encore activé"
          description={
            profile.role === "administrateur"
              ? "Aucun fournisseur d'IA n'est configuré. Renseignez ANTHROPIC_API_KEY (côté serveur uniquement) dans les variables d'environnement, puis redémarrez l'application. Voir docs/INTEGRATIONS.md."
              : "L'assistant PILOT sera bientôt disponible. En attendant, l'Académie et BRVM Inspiration sont là pour vous accompagner."
          }
          action={
            <Link href="/academie" className={buttonVariants({ variant: "outline" })}>
              Aller à l'Académie
            </Link>
          }
        />
      </div>
    );
  }

  const conversationId = c && z.uuid().safeParse(c).success ? c : null;
  if (c && !conversationId) notFound();
  const supabase = await createClient();
  const [conversations, current, usage] = await Promise.all([
    getConversations(),
    conversationId ? getConversationMessages(conversationId) : Promise.resolve(null),
    getAiUsage(supabase),
  ]);
  if (conversationId && !current) notFound();

  if (usage.locked && usage.access.essentielPlan) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Apprendre" title="Assistant PILOT IA" description="Posez vos questions sur la BRVM et l'investissement : PILOT vous répond simplement, en quelques secondes." />
        <EssentielLock feature="L'Assistant PILOT IA" plan={usage.access.essentielPlan} />
      </div>
    );
  }

  const list = (
    <ul className="space-y-1">
      {conversations.map((conv) => (
        <li key={conv.id} className="group flex items-center gap-1">
          <Link
            href={`/assistant?c=${conv.id}`}
            aria-current={conv.id === conversationId ? "page" : undefined}
            className={cn(
              "min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              conv.id === conversationId && "bg-muted font-medium",
            )}
          >
            {conv.title}
          </Link>
          {conv.id === conversationId && (
            <ConfirmActionButton
              action={deleteConversationAction.bind(null, conv.id)}
              label="Supprimer"
              variant="ghost"
              confirmTitle="Supprimer cette conversation ?"
              confirmText="Les messages seront définitivement effacés."
            />
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Link href="/assistant" className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
          <MessageSquarePlus aria-hidden /> Nouvelle conversation
        </Link>
        {conversations.length > 0 && (
          <>
            <div className="hidden lg:block">
              <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">Historique</p>
              {list}
            </div>
            <details className="rounded-xl border bg-card px-2 py-1.5 lg:hidden">
              <summary className="cursor-pointer px-2 py-1.5 text-sm font-medium">Historique ({conversations.length})</summary>
              <div className="pt-1 pb-1">{list}</div>
            </details>
          </>
        )}
        <div className="rounded-xl border bg-card p-4">
          <PortfolioAccessSwitch enabled={profile.ai_portfolio_access} />
        </div>
        <Disclaimer className="hidden px-1 lg:block" />
      </aside>

      <section aria-label="Conversation avec PILOT" className="min-w-0">
        <AssistantChat
          key={conversationId ?? "nouvelle"}
          conversationId={conversationId}
          initialMessages={current?.messages ?? []}
          remaining={usage.remaining}
          limit={usage.limit}
          initialInput={!conversationId && typeof q === "string" ? q.slice(0, 600) : ""}
        />
      </section>
    </div>
  );
}
