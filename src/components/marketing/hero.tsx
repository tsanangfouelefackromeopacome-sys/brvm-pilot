import { ArrowRight, PlayCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { InstallAppButton } from "@/components/pwa/install-app";
import { buttonVariants } from "@/components/ui/button";

function Sparkline() {
  // Courbe purement illustrative (aperçu de l'interface, valeurs fictives)
  const pts = [8, 14, 11, 18, 16, 24, 22, 30, 27, 35, 33, 41, 39, 46];
  const max = Math.max(...pts);
  const d = pts.map((v, i) => `${(i / (pts.length - 1)) * 100},${40 - (v / max) * 36}`).join(" L ");
  return (
    <svg viewBox="0 0 100 40" className="h-20 w-full" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="hero-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#D4AF65" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#D4AF65" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M 0,40 L ${d} L 100,40 Z`} fill="url(#hero-area)" />
      <path d={`M ${d}`} fill="none" stroke="#D4AF65" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function ProductPreview() {
  const rows = [
    { s: "TEL", n: "Société A (fictive)", v: "+1,24 %", up: true },
    { s: "BNK", n: "Société B (fictive)", v: "-0,62 %", up: false },
    { s: "AGR", n: "Société C (fictive)", v: "+0,85 %", up: true },
  ];
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-[2rem] bg-gold/10 blur-3xl" aria-hidden />
      <div className="relative rounded-2xl border bg-card/90 p-5 shadow-2xl backdrop-blur">
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Valeur du portefeuille</p>
          <span className="rounded-full border border-gold/40 bg-gold-soft px-2 py-0.5 text-[10px] font-medium text-gold-text">
            Aperçu · données fictives
          </span>
        </div>
        <p className="tabular mt-1 text-3xl font-semibold tracking-tight">2 450 000 FCFA</p>
        <p className="tabular mt-0.5 text-xs text-positive">+184 500 FCFA de plus-value latente</p>
        <Sparkline />
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[
            ["Investi", "2,27 M"],
            ["Dividendes", "96 000"],
            ["Titres", "6"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-muted px-2 py-2">
              <p className="text-[10px] text-muted-foreground">{k}</p>
              <p className="tabular text-sm font-medium">{v}</p>
            </div>
          ))}
        </div>
        <ul className="mt-4 divide-y rounded-lg border">
          {rows.map((r) => (
            <li key={r.s} className="flex items-center justify-between px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2.5">
                <span className="flex size-7 items-center justify-center rounded-md bg-gold-soft text-[10px] font-semibold text-gold-text">{r.s}</span>
                <span className="text-muted-foreground">{r.n}</span>
              </span>
              <span className={`tabular text-xs font-medium ${r.up ? "text-positive" : "text-negative"}`}>{r.v}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="hero-glow absolute inset-0" aria-hidden />
      <div className="grid-pattern absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" aria-hidden />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:pt-24 lg:pb-28">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border bg-card/60 px-3 py-1 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-gold" aria-hidden />
            Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.
          </p>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-[3.5rem] lg:leading-[1.05]">
            Investissez avec <span className="gold-gradient-text">connaissance</span>.
            <br className="hidden sm:block" /> Construisez avec <span className="gold-gradient-text">stratégie</span>.
          </h1>
          <p className="mt-6 max-w-xl text-base text-muted-foreground sm:text-lg">
            Votre compagnon intelligent pour comprendre la BRVM, suivre vos investissements et développer votre culture
            financière.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="#decouvrir" className={buttonVariants({ size: "lg", variant: "outline", className: "h-11 px-5 text-[15px]" })}>
              Découvrir BRVM PILOT
            </Link>
            <Link href="/inscription" className={buttonVariants({ size: "lg", className: "h-11 px-5 text-[15px]" })}>
              Créer mon compte <ArrowRight />
            </Link>
          </div>
          <div className="mt-4 flex flex-col items-start gap-2.5">
            <Link href="#video" className="inline-flex items-center gap-2 text-sm font-medium text-gold-text hover:underline hover:underline-offset-2">
              <PlayCircle className="size-4" aria-hidden /> Voir la présentation en vidéo (4 min)
            </Link>
            <InstallAppButton variant="lien" />
          </div>
          <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 text-gold-text" aria-hidden />
            Plateforme éducative — ni SGI, ni conseiller en investissement agréé. Vos données restent privées.
          </p>
        </div>
        <ProductPreview />
      </div>
    </section>
  );
}
