import { Building2, Globe, Landmark, Scale } from "lucide-react";
import { SectionHeading } from "./section-heading";

const COUNTRIES = ["Bénin", "Burkina Faso", "Côte d'Ivoire", "Guinée-Bissau", "Mali", "Niger", "Sénégal", "Togo"];

const FACTS = [
  { icon: Landmark, title: "Une bourse régionale", text: "La BRVM est la bourse commune aux huit pays de l'UEMOA. Son siège est à Abidjan." },
  { icon: Scale, title: "Un marché réglementé", text: "Le régulateur régional, l'AMF-UMOA, agrée les intervenants et protège les épargnants." },
  { icon: Building2, title: "Des intermédiaires agréés", text: "Pour acheter ou vendre des titres, on passe par une SGI agréée qui tient le compte-titres." },
  { icon: Globe, title: "Ouverte aux épargnants", text: "Les titres sont cotés en franc CFA (XOF). Les non-résidents, par exemple au Cameroun, se renseignent auprès d'une SGI." },
];

export function BrvmPresentation() {
  return (
    <section id="decouvrir" className="scroll-mt-20 border-t py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="La BRVM en bref"
          title="Comprendre avant d'investir"
          description="La Bourse Régionale des Valeurs Mobilières permet aux entreprises de financer leur croissance et aux épargnants d'en devenir actionnaires."
        />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border bg-card p-6">
              <div className="flex size-10 items-center justify-center rounded-xl bg-gold-soft">
                <Icon className="size-5 text-gold-text" />
              </div>
              <h3 className="mt-4 font-medium">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {COUNTRIES.map((c) => (
            <span key={c} className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
              {c}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
