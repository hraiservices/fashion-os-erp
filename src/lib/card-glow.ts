import { isValidHexColor } from "@/lib/color-themes";

/** "auto" tracks whatever accent color is set in Color theme (var(--primary)) — a hex string is
 *  a fixed override chosen independently of the theme. */
export type CardGlowColor = "auto" | string;

export interface CardGlowConfig {
  enabled: boolean;
  color: CardGlowColor;
}

export const DEFAULT_CARD_GLOW_CONFIG: CardGlowConfig = { enabled: false, color: "auto" };

export function isValidCardGlowColor(color: string): boolean {
  return color === "auto" || isValidHexColor(color);
}

/** The literal CSS color value to glow with — "auto" resolves to the live --primary var so it
 *  always matches whatever Color theme is currently applied, including a custom hex theme. */
export function resolveCardGlowColor(config: CardGlowConfig): string {
  return config.color === "auto" || !isValidHexColor(config.color) ? "var(--primary)" : config.color;
}
