"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/inspiration", label: "Aujourd'hui" },
  { href: "/inspiration/lexique", label: "Lexique" },
  { href: "/inspiration/quiz", label: "Quiz" },
  { href: "/inspiration/archives", label: "Archives" },
  { href: "/inspiration/favoris", label: "Mes favoris" },
];

export function InspirationSubNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="BRVM Inspiration" className="relative -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 rounded-xl border bg-card p-1">
        {LINKS.map((l) => {
          const active = l.href === "/inspiration" ? pathname === l.href : pathname.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn("block rounded-lg px-3 py-1.5 text-sm transition-colors", active ? "bg-gold-soft font-medium text-gold-text" : "text-muted-foreground hover:text-foreground")}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
