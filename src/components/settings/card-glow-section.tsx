"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { useAppSetting } from "@/hooks/use-app-setting";
import { useSyncFromSource } from "@/hooks/use-synced-state";
import { isValidHexColor } from "@/lib/color-themes";
import { DEFAULT_CARD_GLOW_CONFIG, resolveCardGlowColor, type CardGlowConfig } from "@/lib/card-glow";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Shop-wide toggle for the animated glow ring around every dashboard stat card (Stitching
 *  Dues, Total Receivable, etc. — see stat-card.tsx's [data-stat-card] and globals.css's
 *  .card-glow-on rules). Saved to app_settings, applied everywhere via CardGlowLoader. */
export function CardGlowSection() {
  const { data, isLoading, save } = useAppSetting<CardGlowConfig>("cardGlow", DEFAULT_CARD_GLOW_CONFIG);
  const [cfg, setCfg] = useState<CardGlowConfig>(DEFAULT_CARD_GLOW_CONFIG);
  const [customHex, setCustomHex] = useState("#6d28d9");
  const [saving, setSaving] = useState(false);

  useSyncFromSource(data, (d) => {
    if (!d) return;
    setCfg(d);
    if (isValidHexColor(d.color)) setCustomHex(d.color);
  });

  function onHexInput(raw: string) {
    const hex = raw.startsWith("#") ? raw : `#${raw}`;
    setCustomHex(hex);
    if (isValidHexColor(hex)) setCfg((c) => ({ ...c, color: hex }));
  }

  async function onSave() {
    setSaving(true);
    try {
      await save.mutateAsync(cfg);
      toast.success("Card glow saved and applied for everyone");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <Skeleton className="h-48 w-full" />;

  const previewColor = resolveCardGlowColor(cfg);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Animated card glow</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          A thin, slowly travelling glow around every dashboard stat card (Stitching Dues, Total Receivable, and the rest).
        </p>

        <div className="flex items-center gap-3">
          <div
            className="relative flex h-16 w-24 shrink-0 items-center justify-center rounded-xl border bg-card text-[10px] font-medium text-muted-foreground"
            style={
              cfg.enabled
                ? ({
                    "--card-glow-color": previewColor,
                    position: "relative",
                  } as React.CSSProperties)
                : undefined
            }
          >
            Preview
            {cfg.enabled && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-xl"
                style={{
                  padding: "1.5px",
                  background: `conic-gradient(from 0deg, transparent 0deg, ${previewColor} 35deg, transparent 85deg, transparent 265deg, ${previewColor} 315deg, transparent 360deg)`,
                  WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
                  WebkitMaskComposite: "xor",
                  maskComposite: "exclude",
                  filter: `drop-shadow(0 0 3px ${previewColor})`,
                }}
              />
            )}
          </div>
          <Button
            type="button"
            variant={cfg.enabled ? "outline" : "default"}
            size="sm"
            onClick={() => setCfg((c) => ({ ...c, enabled: !c.enabled }))}
          >
            {cfg.enabled ? "Disable" : "Enable"}
          </Button>
        </div>

        {cfg.enabled && (
          <div>
            <div className="mb-3 text-xs font-medium text-muted-foreground">Glow color</div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCfg((c) => ({ ...c, color: "auto" }))}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  cfg.color === "auto" ? "border-primary bg-primary/5" : "hover:bg-muted"
                )}
                aria-pressed={cfg.color === "auto"}
              >
                {cfg.color === "auto" && <Check className="size-3.5 text-primary" strokeWidth={3} />}
                Match theme color
              </button>
              <button
                type="button"
                onClick={() => setCfg((c) => ({ ...c, color: isValidHexColor(customHex) ? customHex : "#6d28d9" }))}
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg border p-0 transition-colors",
                  cfg.color !== "auto" ? "border-primary" : "hover:bg-muted"
                )}
                aria-pressed={cfg.color !== "auto"}
                aria-label="Use custom glow color"
              >
                <input
                  type="color"
                  value={isValidHexColor(customHex) ? customHex : "#6d28d9"}
                  onChange={(e) => onHexInput(e.target.value)}
                  className="size-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  aria-label="Pick a custom glow color"
                />
              </button>
              <input
                type="text"
                value={customHex}
                onChange={(e) => onHexInput(e.target.value)}
                placeholder="#6d28d9"
                maxLength={7}
                className="h-9 w-28 rounded-md border bg-transparent px-2 text-xs font-mono"
                aria-label="Custom glow color hex"
              />
            </div>
          </div>
        )}

        <Button className="h-12 px-6 text-base sm:h-8 sm:px-2.5 sm:text-sm" onClick={onSave} disabled={saving}>
          Save &amp; apply
        </Button>
      </CardContent>
    </Card>
  );
}
