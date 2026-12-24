"use client";

import { BadgeCheck, FileDown, LogOut, PlayCircle, ShieldCheck, UserCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { USER_GUIDE_PDF } from "@/lib/guide";
import { signOutAction } from "@/server/actions/auth";

const ROLE_LABELS: Record<string, string> = {
  gratuit: "Compte gratuit",
  premium: "Premium",
  administrateur: "Administrateur",
};

export function initials(name: string, email: string) {
  const source = name.trim() || email;
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "BP";
}

export function UserMenu({ name, email, role }: { name: string; email: string; role: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-lg" className="rounded-full" />}>
        <Avatar className="size-8 border border-gold/40">
          <AvatarFallback className="bg-gold-soft text-xs font-semibold text-gold-text">{initials(name, email)}</AvatarFallback>
        </Avatar>
        {/* Nom accessible qui contient le texte visible (initiales) : « DM, menu du compte ». */}
        <span className="sr-only">, menu du compte</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
            <span className="truncate text-sm font-medium text-foreground">{name || "Mon compte"}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
            <span className="mt-1 text-[11px] font-medium text-gold-text">{ROLE_LABELS[role] ?? role}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/profil")}>
          <UserCog /> Profil et paramètres
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/abonnement")}>
          <BadgeCheck /> Mon abonnement
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => window.open(USER_GUIDE_PDF, "_blank", "noopener")}>
          <FileDown /> Guide d&apos;utilisation (PDF)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/presentation")}>
          <PlayCircle /> Présentation en vidéo
        </DropdownMenuItem>
        {role === "administrateur" && (
          <DropdownMenuItem onClick={() => router.push("/admin")}>
            <ShieldCheck /> Administration
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={pending}
          onClick={() => startTransition(() => signOutAction())}
        >
          <LogOut /> Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
