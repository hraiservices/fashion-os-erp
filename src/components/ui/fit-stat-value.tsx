import { cn } from "@/lib/utils";

/**
 * A big headline figure that always fits its card. KPI tiles sit in 2–5 column grids whose card
 * width varies from ~140px (phone, tablet, narrow laptop with the sidebar open) to 300px+, and a
 * fixed `text-2xl` + `truncate` simply cut long amounts off ("₹6,43,…") — hiding the one thing the
 * tile exists to show. This sizes the text from the card's own width and the figure's length
 * (via container query units, see `.fit-stat` in globals.css), up to the usual large size, so
 * short numbers stay big and long ones shrink just enough to stay fully visible.
 */
export function FitStatValue({ value, className }: { value: React.ReactNode; className?: string }) {
  // Only plain text/number figures can be measured; anything richer keeps the default size.
  const text = typeof value === "string" || typeof value === "number" ? String(value) : null;
  const chars = Math.max(4, text?.length ?? 0);
  return (
    <div className="fit-stat-box">
      <p
        className={cn("fit-stat truncate font-semibold tabular-nums tracking-tight", className)}
        style={text ? ({ "--stat-n": chars } as React.CSSProperties) : undefined}
      >
        {value}
      </p>
    </div>
  );
}
