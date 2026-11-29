"use client";

import { useEffect } from "react";
import { useAppSetting } from "@/hooks/use-app-setting";
import { useLightweightMode } from "@/hooks/use-lightweight-mode";
import { DEFAULT_FONT_CONFIG, googleFontUrl, type FontConfig } from "@/lib/fonts";

const LINK_ID = "sw-google-font-link";

/**
 * Applies the shop-wide font (family/weight/size) chosen in Settings → Font to the
 * whole app. Renders nothing — injects a Google Fonts <link> and sets inline styles
 * on <html>, which win over Tailwind's font-sans utility via normal CSS specificity.
 *
 * Under Light Weight mode, the webfont request/swap is skipped entirely (font-family/weight
 * stay on Tailwind's system `font-sans` stack, and any previously-injected <link> is removed) —
 * one fewer network round-trip and no flash-of-unstyled-text, on every page load. Text size
 * (--base-font-size) still applies either way; that's a separate, size-only concern.
 */
export function FontLoader() {
  const { data } = useAppSetting<FontConfig>("font", DEFAULT_FONT_CONFIG);
  const [lite] = useLightweightMode();

  useEffect(() => {
    const cfg = data || DEFAULT_FONT_CONFIG;
    const root = document.documentElement;

    root.style.setProperty("--base-font-size", `${cfg.size}px`);

    const link = document.getElementById(LINK_ID) as HTMLLinkElement | null;
    if (lite) {
      link?.remove();
      root.style.removeProperty("font-family");
      root.style.removeProperty("font-weight");
      return;
    }

    if (link) {
      link.href = googleFontUrl(cfg.family, cfg.weight);
    } else {
      const newLink = document.createElement("link");
      newLink.id = LINK_ID;
      newLink.rel = "stylesheet";
      newLink.href = googleFontUrl(cfg.family, cfg.weight);
      document.head.appendChild(newLink);
    }

    root.style.setProperty("font-family", `"${cfg.family}", sans-serif`);
    root.style.setProperty("font-weight", String(cfg.weight));

    // Cached so the blocking <script> in layout.tsx's <head> can re-apply this choice on the
    // very next page load before React (and this effect) even runs — see that script's comment.
    try {
      localStorage.setItem("shop-font-config", JSON.stringify(cfg));
    } catch {
      // Private browsing / storage disabled — fine, this is just a perf nicety.
    }
  }, [data, lite]);

  return null;
}
