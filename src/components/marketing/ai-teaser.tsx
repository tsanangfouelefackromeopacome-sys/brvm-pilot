import { Bot, Check } from "lucide-react";
import { SectionHeading } from "./section-heading";

const RULES = [
  "N'invente jamais de cours, de dividendes ni de chiffres financiers",
  "Distingue clairement les faits, les hypothèses et les opinions",
  "Explique les risques et ne promet jamais de rendement",
  "Ne consulte votre portefeuille qu'avec votre autorisation",
  "Rappelle qu'il ne remplace pas un conseiller agréé",
];

export function AiTeaser() {
  return (
    <section className="border-t py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div className="order-2 rounded-2xl border bg-card p-5 lg:order-1">
          <p className="mb-4 text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Exemple d&apos;échange</p>
          <div className="space-y-3 text-sm">
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-gold px-4 py-2.5 text-primary-foreground">
              C&apos;est quoi la date de détachement d&apos;un dividende ?
            </div>
            <div className="flex max-w-[92%] gap-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gold-soft">
                <Bot className="size-4 text-gold-text" />
              </span>
              <div className="rounded-2xl rounded-tl-sm bg-muted px-4 py-2.5 leading-relaxed">
                C&apos;est la date à partir de laquelle l&apos;action s&apos;échange <strong>sans</strong> le droit au prochain
                dividende. Pour le percevoir, il faut détenir l&apos;action <strong>avant</strong> cette date. Vérifiez toujours
                les dates dans la communication officielle de la société.
              </div>
            </div>
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <SectionHeading
            align="left"
            eyebrow="Assistant PILOT IA"
            title="Un assistant pédagogique, rigoureux et transparent"
            description="Posez vos questions sur la BRVM, les dividendes, les SGI ou la lecture des états financiers. L'assistant explique, illustre et vous oriente vers les leçons de l'Académie."
          />
          <ul className="mt-6 space-y-2.5">
            {RULES.map((r) => (
              <li key={r} className="flex items-start gap-2.5 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-positive" />
                {r}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
