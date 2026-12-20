"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { useAppSetting } from "@/hooks/use-app-setting";
import { useSyncFromSource } from "@/hooks/use-synced-state";
import { isValidHexColor } from "@/lib/color-themes";
import { DEFAULT_DASHBOARD_FX, type DashboardFxConfig } from "@/lib/dashboard-fx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** The KPI tiles StatCard renders on the dashboard (see kpi-widgets.tsx) — these are the only
 *  cards a per-card accent override makes sense for; the chart/list widgets don't use StatCard. */
const OVERRIDABLE_CARDS = [
  "Stitching Dues",
  "Product Sales Dues",
  "Total Receivable",
  "Inventory Value",
  "Low Stock Items",
  "Purchases Payable",
  "Active Work Orders",
  "Production Cost",
];

const TOGGLES: { key: keyof DashboardFxConfig; label: string; hint: string }[] = [
  { key: "countUp", label: "Live number count-up", hint: "A card's value animates from its old number to its new one instead of snapping." },
  { key: "pulseOnChange", label: "Pulse on change", hint: "A card's icon briefly pulses when its value just changed since your last visit." },
  { key: "progressFillAnim", label: "Progress bar fill animation", hint: "The collected/paid bar fills in from 0% on page load instead of appearing already full." },
  { key: "gradientIconBg", label: "Gradient icon background", hint: "A soft tone-colored gradient wash behind each card's icon badge." },
  { key: "hoverTilt", label: "Hover tilt/lift", hint: "Cards lift slightly with a soft shadow on hover or tap." },
  { key: "sparklineGlowDot", label: "Animated sparkline glow", hint: "The trend-line dot on cards with a sparkline gets a soft pulsing glow." },
  { key: "confettiMilestone", label: "Milestone confetti", hint: "A brief burst when a card's progress crosses 50/75/90/100%, or a due clears to zero." },
  { key: "sidebarGlow", label: "Sidebar active-item glow", hint: "The current page's sidebar link gets the same travelling glow ring as the dashboard cards." },
  { key: "clockGlow", label: "Clock colon glow", hint: "The dashboard header's digital clock gets a soft pulsing glow on its colons." },
  { key: "auroraBackground", label: "Dark-mode aurora background", hint: "A very subtle, slow-moving color wash behind the whole app — dark mode only." },
  { key: "entranceStagger", label: "Card entrance stagger", hint: "Dashboard cards fade/slide in one after another on page load instead of all at once." },
  { key: "skeletonShimmer", label: "Skeleton shimmer", hint: "Loading placeholders get a moving highlight sweep instead of a plain pulsing fade." },
];

/** Shop-wide "Dashboard effects" settings — every dashboard polish feature from Settings →
 *  Personalize → Appearance, all off by default (see dashboard-fx.ts). Shares one accent color
 *  across every effect that needs one; an individual card can still break from it below. */
export function DashboardFxSection() {
  const { data, isLoading, save } = useAppSetting<DashboardFxConfig>("dashboardFx", DEFAULT_DASHBOARD_FX);
  const [cfg, setCfg] = useState<DashboardFxConfig>(DEFAULT_DASHBOARD_FX);
  const [customHex, setCustomHex] = useState("#6d28d9");
  const [overrideHex, setOverrideHex] = useState("#6d28d9");
  const [overrideTarget, setOverrideTarget] = useState<string>(OVERRIDABLE_CARDS[0]);
  const [saving, setSaving] = useState(false);

  useSyncFromSource(data, (d) => {
    if (!d) return;
    setCfg(d);
    if (isValidHexColor(d.accentColor)) setCustomHex(d.accentColor);
  });

  function toggle(key: keyof DashboardFxConfig) {
    setCfg((c) => ({ ...c, [key]: !c[key] }));
  }

  function onHexInput(raw: string) {
    const hex = raw.startsWith("#") ? raw : `#${raw}`;
    setCustomHex(hex);
    if (isValidHexColor(hex)) setCfg((c) => ({ ...c, accentColor: hex }));
  }

  function setOverride(target: string, hex: string | null) {
    setCfg((c) => {
      const next = { ...c.cardAccentOverrides };
      if (hex === null) delete next[target];
      else next[target] = hex;
      return { ...c, cardAccentOverrides: next };
    });
  }

  async function onSave() {
    setSaving(true);
    try {
      await save.mutateAsync(cfg);
      toast.success("Dashboard effects saved and applied for everyone");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <Skeleton className="h-96 w-full" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Dashboard effects</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-xs text-muted-foreground">
          Optional dashboard polish — every one of these is off until you turn it on, and none of them change any underlying numbers.
        </p>

        <div className="space-y-1">
          {TOGGLES.map((t) => (
            <div key={t.key} className="flex items-start gap-2.5 rounded-lg border p-2.5">
              <button
                type="button"
                onClick={() => toggle(t.key)}
                className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border"
                aria-label={cfg[t.key] ? `Disable ${t.label}` : `Enable ${t.label}`}
              >
                {cfg[t.key] && <Check className="size-3.5" />}
              </button>
              <div className="min-w-0">
                <p className="text-sm font-medium">{t.label}</p>
                <p className="text-xs text-muted-foreground">{t.hint}</p>
              </div>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-3 text-xs font-medium text-muted-foreground">Shared accent color</div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCfg((c) => ({ ...c, accentColor: "auto" }))}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                cfg.accentColor === "auto" ? "border-primary bg-primary/5" : "hover:bg-muted"
              )}
              aria-pressed={cfg.accentColor === "auto"}
            >
              {cfg.accentColor === "auto" && <Check className="size-3.5 text-primary" strokeWidth={3} />}
              Match theme color
            </button>
            <button
              type="button"
              onClick={() => setCfg((c) => ({ ...c, accentColor: isValidHexColor(customHex) ? customHex : "#6d28d9" }))}
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg border p-0 transition-colors",
                cfg.accentColor !== "auto" ? "border-primary" : "hover:bg-muted"
              )}
              aria-pressed={cfg.accentColor !== "auto"}
              aria-label="Use custom accent color"
            >
              <input
                type="color"
                value={isValidHexColor(customHex) ? customHex : "#6d28d9"}
                onChange={(e) => onHexInput(e.target.value)}
                className="size-6 cursor-pointer rounded border-0 bg-transparent p-0"
                aria-label="Pick a custom accent color"
              />
            </button>
            <input
              type="text"
              value={customHex}
              onChange={(e) => onHexInput(e.target.value)}
              placeholder="#6d28d9"
              maxLength={7}
              className="h-9 w-28 rounded-md border bg-transparent px-2 text-xs font-mono"
              aria-label="Custom accent color hex"
            />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">Used by the glow, pulse, progress fill, sparkline, and sidebar effects above.</p>
        </div>

        <div>
          <div className="mb-3 text-xs font-medium text-muted-foreground">Per-card color override</div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={overrideTarget}
              onChange={(e) => setOverrideTarget(e.target.value)}
              className="h-9 rounded-md border bg-transparent px-2 text-xs"
              aria-label="Card to override"
            >
              {OVERRIDABLE_CARDS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="color"
              value={isValidHexColor(cfg.cardAccentOverrides[overrideTarget] || "") ? cfg.cardAccentOverrides[overrideTarget] : overrideHex}
              onChange={(e) => {
                setOverrideHex(e.target.value);
                setOverride(overrideTarget, e.target.value);
              }}
              className="size-9 cursor-pointer rounded-md border p-0"
              aria-label="Pick this card's override color"
            />
            {cfg.cardAccentOverrides[overrideTarget] && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setOverride(overrideTarget, null)}>
                Use shared color instead
              </Button>
            )}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Lets one card (e.g. Purchases Payable) keep its own color regardless of the shared accent color above.
          </p>
        </div>

        <Button className="h-12 px-6 text-base sm:h-8 sm:px-2.5 sm:text-sm" onClick={onSave} disabled={saving}>
          Save &amp; apply
        </Button>
      </CardContent>
    </Card>
  );
}
