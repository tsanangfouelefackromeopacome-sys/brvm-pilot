"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function SubNav({ items, label, variant = "underline" }: { items: readonly { href: string; label: string; exact?: boolean }[]; label: string; variant?: "underline" | "pills" }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className={cn("relative -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0", variant === "underline" && "border-b")}>
      {items.map((item) => {
        const active = "exact" in item && item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              variant === "underline"
                ? cn("-mb-px border-b-2 px-3 py-2.5", active ? "border-gold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")
                : cn("rounded-full border px-3 py-1.5 text-xs", active ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted"),
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
