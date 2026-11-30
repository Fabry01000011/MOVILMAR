"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_NAV, isActiveNavItem } from "@/features/admin/nav";
import { cn } from "@/lib/utils";

/**
 * Section navigation. Vertical sidebar on large screens; a horizontally
 * scrollable tab bar on phones so every section stays one tap away.
 */
export function AdminNav({ layout }: { layout: "sidebar" | "bar" }) {
  const pathname = usePathname();
  const vertical = layout === "sidebar";

  return (
    <nav
      aria-label="Secciones del panel"
      className={cn(
        vertical
          ? "grid gap-1"
          : "-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4",
      )}
    >
      {ADMIN_NAV.map((item) => {
        const Icon = item.icon;
        const base = cn(
          "flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium",
          !vertical && "min-h-10",
        );
        if (item.soon) {
          return (
            <span
              key={item.href}
              aria-disabled="true"
              className={cn(base, "text-muted-foreground/70 cursor-default")}
            >
              <Icon className="size-4" aria-hidden="true" />
              {item.label}
              <span className="bg-muted rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase">
                Pronto
              </span>
            </span>
          );
        }
        const active = isActiveNavItem(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              base,
              active
                ? "bg-primary/10 text-primary"
                : "hover:bg-accent text-foreground/80",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
