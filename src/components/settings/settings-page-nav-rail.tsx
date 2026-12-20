"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SETTINGS_PAGE_SECTIONS } from "@/components/app-shell/nav-config";
import { cn } from "@/lib/utils";

/**
 * Desktop-only section browser for settings pages that merge several long sections onto one
 * page (Personalize, WhatsApp) — mirrors ReportsNavRail's pattern of a persistent second column
 * next to the page content, rather than a small indented list under the sidebar leaf (which
 * only applies on mobile now — see nav-content.tsx).
 */
export function SettingsPageNavRail({ pathname }: { pathname: string }) {
  const sections = SETTINGS_PAGE_SECTIONS[pathname];
  const [activeId, setActiveId] = useState<string | undefined>(undefined);

  useEffect(() => {
    function checkHash() {
      setActiveId(window.location.hash ? window.location.hash.slice(1) : undefined);
    }
    checkHash();
    window.addEventListener("hashchange", checkHash);
    return () => window.removeEventListener("hashchange", checkHash);
  }, []);

  if (!sections) return null;

  return (
    <nav className="flex flex-col gap-1 p-3 text-sm">
      <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
      {sections.map((s) => (
        <Link
          key={s.id}
          href={`${pathname}#${s.id}`}
          onClick={() => setActiveId(s.id)}
          className={cn(
            "block truncate rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
            activeId === s.id ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          {s.label}
        </Link>
      ))}
    </nav>
  );
}
