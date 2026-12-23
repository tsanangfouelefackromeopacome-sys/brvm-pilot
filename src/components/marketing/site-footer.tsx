import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Disclaimer } from "@/components/common/disclaimer";
import { COMMUNITY_LINKS, FOUNDER } from "@/lib/founder";

const COLUMNS = [
  {
    title: "Produit",
    links: [
      { href: "/#fonctionnalites", label: "Fonctionnalités" },
      { href: "/tarifs", label: "Tarifs" },
      { href: "/ebook", label: "Ebook « La BRVM pour les Nuls »" },
      { href: "/inscription", label: "Créer un compte" },
    ],
  },
  {
    title: "Apprendre",
    links: [
      { href: "/#inspiration", label: "BRVM Inspiration" },
      { href: "/#academie", label: "Académie" },
      { href: "/lexique", label: "Lexique de la bourse" },
      { href: "/#faq", label: "Questions fréquentes" },
    ],
  },
  {
    title: "Informations",
    links: [
      { href: "/mentions-legales", label: "Mentions légales" },
      { href: "/confidentialite", label: "Politique de confidentialité" },
      { href: "/conditions", label: "Conditions d'utilisation" },
      { href: "/contact", label: "Contact" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.4fr_2fr] lg:px-8">
        <div className="max-w-sm space-y-4">
          <Logo />
          <p className="text-sm text-muted-foreground">
            Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.
          </p>
          <Disclaimer />
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.14em] uppercase">Suivre {FOUNDER.shortName}</p>
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {COMMUNITY_LINKS.map((l) => (
                <li key={l.href}>
                  <a href={l.href} target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="mb-3 text-xs font-semibold tracking-[0.14em] uppercase">{col.title}</p>
              <ul className="space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:px-8">
          © {new Date().getFullYear()} BRVM PILOT · Plateforme éducative indépendante, non affiliée à la BRVM.
        </p>
      </div>
    </footer>
  );
}
