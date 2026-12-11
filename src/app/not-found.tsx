import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-gold-soft">
        <Compass className="size-5 text-gold-text" />
      </div>
      <h1 className="text-xl font-semibold">Page introuvable</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        La page demandée n&apos;existe pas ou vous n&apos;avez pas l&apos;autorisation d&apos;y accéder.
      </p>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>
        Revenir à l&apos;accueil
      </Link>
    </div>
  );
}
