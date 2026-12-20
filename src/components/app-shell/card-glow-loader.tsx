"use client";

import { useEffect } from "react";
import { useAppSetting } from "@/hooks/use-app-setting";
import { DEFAULT_CARD_GLOW_CONFIG, resolveCardGlowColor, type CardGlowConfig } from "@/lib/card-glow";

/**
 * Applies the "Animated card glow" setting from Settings → Appearance everywhere: toggles the
 * `card-glow-on` class on <html> and sets the --card-glow-color CSS var every [data-stat-card]
 * picks up (see globals.css). Renders nothing.
 */
export function CardGlowLoader() {
  const { data: config } = useAppSetting<CardGlowConfig>("cardGlow", DEFAULT_CARD_GLOW_CONFIG);

  useEffect(() => {
    const cfg = config || DEFAULT_CARD_GLOW_CONFIG;
    const root = document.documentElement;
    root.classList.toggle("card-glow-on", cfg.enabled);
    root.style.setProperty("--card-glow-color", resolveCardGlowColor(cfg));
  }, [config]);

  return null;
}
