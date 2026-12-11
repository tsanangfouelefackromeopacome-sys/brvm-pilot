import { Crown } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PremiumUpsell({ title, className }: { title: string; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-gold/40 bg-gold-soft p-5 sm:p-6", className)}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold text-[#101114]">
          <Crown className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Ce contenu est réservé aux membres Premium (offert avec l'achat de l'e-book) et Accompagnement. Le plan du cours reste consultable pour vous aider à décider.
          </p>
          <Link href="/tarifs" className={cn(buttonVariants({ size: "sm" }), "mt-4")}>
            Voir les formules
          </Link>
        </div>
      </div>
    </div>
  );
}
