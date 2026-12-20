"use client";

import { usePathname } from "next/navigation";
import { SETTINGS_PAGE_SECTIONS } from "@/components/app-shell/nav-config";
import { SettingsPageNavRail } from "@/components/settings/settings-page-nav-rail";

/**
 * Adds a persistent desktop-only section rail (like ReportsNavRail — see
 * src/app/(app)/reports/layout.tsx) next to Personalize and WhatsApp, the two settings pages
 * long enough to have SETTINGS_PAGE_SECTIONS entries. Every other /settings/* page renders
 * unchanged. Mobile keeps the sidebar's own indented sub-links + MobileSection auto-expand
 * instead (no room for a second column there) — see nav-content.tsx.
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (!SETTINGS_PAGE_SECTIONS[pathname]) return <>{children}</>;

  return (
    <div className="flex lg:flex-row">
      <div className="hidden shrink-0 lg:block lg:w-64 lg:border-r print:hidden">
        <SettingsPageNavRail pathname={pathname} />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
