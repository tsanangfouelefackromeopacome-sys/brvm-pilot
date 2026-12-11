import { cn } from "@/lib/utils";

export const DISCLAIMER_TEXT =
  "BRVM PILOT est une plateforme éducative. Elle n'est ni une SGI, ni une bourse, ni un conseiller en investissement agréé. Les informations présentées ne constituent pas un conseil financier personnalisé. Investir comporte des risques, notamment de perte en capital.";

export function Disclaimer({ className }: { className?: string }) {
  return <p className={cn("text-[11px] leading-relaxed text-muted-foreground", className)}>{DISCLAIMER_TEXT}</p>;
}
