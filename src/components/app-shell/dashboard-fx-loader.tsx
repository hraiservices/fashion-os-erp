"use client";

import { useEffect } from "react";
import { useAppSetting } from "@/hooks/use-app-setting";
import { DEFAULT_DASHBOARD_FX, resolveDashboardFxColor, type DashboardFxConfig } from "@/lib/dashboard-fx";

const TOGGLE_CLASSES: { key: keyof DashboardFxConfig; className: string }[] = [
  { key: "sidebarGlow", className: "fx-sidebar-glow" },
  { key: "clockGlow", className: "fx-clock-glow" },
  { key: "auroraBackground", className: "fx-aurora" },
  { key: "entranceStagger", className: "fx-entrance-stagger" },
  { key: "skeletonShimmer", className: "fx-skeleton-shimmer" },
];

/**
 * Applies the global (non-per-card) half of Settings → Personalize → Appearance → Dashboard
 * effects: toggles one <html> class per boolean toggle above, plus the shared --fx-accent-color
 * CSS var every effect's CSS reads. The per-card effects (count-up, pulse-on-change, gradient
 * icon background, sparkline glow dot, confetti) are read directly inside stat-card.tsx instead,
 * since they need per-instance state (previous value, animation frame) a global loader can't
 * hold. Renders nothing.
 */
export function DashboardFxLoader() {
  const { data: config } = useAppSetting<DashboardFxConfig>("dashboardFx", DEFAULT_DASHBOARD_FX);

  useEffect(() => {
    const cfg = config || DEFAULT_DASHBOARD_FX;
    const root = document.documentElement;
    TOGGLE_CLASSES.forEach(({ key, className }) => root.classList.toggle(className, !!cfg[key]));
    root.style.setProperty("--fx-accent-color", resolveDashboardFxColor(cfg));
  }, [config]);

  return null;
}
