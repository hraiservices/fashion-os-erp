import { isValidHexColor } from "@/lib/color-themes";

/** Shop-wide "dashboard polish" toggles — Settings → Personalize → Appearance → Dashboard
 *  effects. Every one of these defaults to off; turning one on never changes any underlying
 *  data, only how it's presented. They share one accent color (accentColor) so the settings
 *  page doesn't need a dozen separate color pickers — cardAccentOverrides lets an individual
 *  card break from that shared color (keyed by the widget's builtinKey, or the custom card's
 *  widget id for a custom card). */
export interface DashboardFxConfig {
  accentColor: "auto" | string;
  countUp: boolean;
  pulseOnChange: boolean;
  progressFillAnim: boolean;
  gradientIconBg: boolean;
  hoverTilt: boolean;
  sidebarGlow: boolean;
  clockGlow: boolean;
  sparklineGlowDot: boolean;
  auroraBackground: boolean;
  entranceStagger: boolean;
  confettiMilestone: boolean;
  skeletonShimmer: boolean;
  cardAccentOverrides: Record<string, string>;
}

export const DEFAULT_DASHBOARD_FX: DashboardFxConfig = {
  accentColor: "auto",
  countUp: false,
  pulseOnChange: false,
  progressFillAnim: false,
  gradientIconBg: false,
  hoverTilt: false,
  sidebarGlow: false,
  clockGlow: false,
  sparklineGlowDot: false,
  auroraBackground: false,
  entranceStagger: false,
  confettiMilestone: false,
  skeletonShimmer: false,
  cardAccentOverrides: {},
};

export function isValidDashboardFxColor(color: string): boolean {
  return color === "auto" || isValidHexColor(color);
}

/** The literal CSS color to use for a given card — its own override if it has a valid one,
 *  otherwise the shared accent (which itself falls back to the live theme color). */
export function resolveDashboardFxColor(config: DashboardFxConfig, cardKey?: string): string {
  const override = cardKey ? config.cardAccentOverrides[cardKey] : undefined;
  if (override && isValidHexColor(override)) return override;
  return config.accentColor !== "auto" && isValidHexColor(config.accentColor) ? config.accentColor : "var(--primary)";
}

/** Parses a formatted display value ("₹1,47,610", "19", "—") into a prefix, a numeric
 *  magnitude, and a suffix, so a value can be re-rendered mid-tween without knowing which
 *  widget it came from or how that widget formatted it. Returns null when there's no number
 *  in the string at all (e.g. the "—" empty state) — nothing to animate then. */
export function parseDisplayValue(value: string | number): { prefix: string; number: number; suffix: string } | null {
  const str = String(value);
  const match = str.match(/-?[\d,]*\.?\d+/);
  if (!match || match.index === undefined) return null;
  const number = parseFloat(match[0].replace(/,/g, ""));
  if (Number.isNaN(number)) return null;
  return { prefix: str.slice(0, match.index), number, suffix: str.slice(match.index + match[0].length) };
}

/** Re-renders a tweened numeric value with the same prefix/suffix and the same Indian-style
 *  digit grouping inr()/plain counts already use, so a count-up frame looks identical to the
 *  final value except for the digits themselves still moving. */
export function formatDisplayValue(prefix: string, n: number, suffix: string): string {
  return `${prefix}${Math.round(n).toLocaleString("en-IN")}${suffix}`;
}
