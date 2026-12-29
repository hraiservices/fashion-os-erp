"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { IconComponent } from "@/components/icons/duotone-icons";
import { useAppSetting } from "@/hooks/use-app-setting";
import { DEFAULT_DASHBOARD_FX, formatDisplayValue, parseDisplayValue, resolveDashboardFxColor, type DashboardFxConfig } from "@/lib/dashboard-fx";
import { cn } from "@/lib/utils";

/** Glanceable KPI tile. Tone conveys urgency without relying on colour alone (icon + label carry meaning too). */
export type StatTone = "default" | "warning" | "danger" | "success";

const TONE: Record<StatTone, { icon: string; value: string }> = {
  default: { icon: "bg-muted text-foreground/70", value: "" },
  warning: { icon: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300", value: "text-amber-700 dark:text-amber-400" },
  danger: { icon: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300", value: "text-red-700 dark:text-red-400" },
  success: { icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", value: "text-emerald-700 dark:text-emerald-400" },
};

const SPARK_STROKE: Record<StatTone, string> = {
  default: "stroke-sky-500",
  warning: "stroke-amber-500",
  danger: "stroke-red-500",
  success: "stroke-emerald-500",
};

// Milestones a progress percent "crosses" worth celebrating — checked against the previous
// render's percent so a card that loads already at 90% doesn't fire on mount, only on genuine
// forward movement through one of these points.
const CONFETTI_MILESTONES = [50, 75, 90, 100];
const COUNT_UP_MS = 700;
const PULSE_MS = 900;
const CONFETTI_MS = 1100;

function Sparkline({ values, tone, glowDot }: { values: number[]; tone: StatTone; glowDot: boolean }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const w = 100;
  const h = 24;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 2 - ((v - min) / span) * (h - 4)}`);
  const last = pts[pts.length - 1].split(",");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="mt-2 h-6 w-full overflow-visible" aria-hidden>
      <polyline points={pts.join(" ")} fill="none" strokeWidth="1.5" vectorEffect="non-scaling-stroke" className={SPARK_STROKE[tone]} />
      <circle
        cx={last[0]}
        cy={last[1]}
        r="2"
        className={cn("fill-current", SPARK_STROKE[tone].replace("stroke-", "text-"), glowDot && "fx-spark-dot")}
      />
    </svg>
  );
}

/** A handful of small colored dots that burst outward from the card and fade — a one-shot,
 *  non-persistent celebration, not an ongoing effect. Pure CSS animation, unmounts itself. */
function ConfettiBurst() {
  const dots = [0, 1, 2, 3, 4, 5];
  return (
    <span className="pointer-events-none absolute top-2 right-2 z-10" aria-hidden>
      {dots.map((i) => (
        <span key={i} className="fx-confetti-dot" style={{ "--fx-confetti-i": i } as React.CSSProperties} />
      ))}
    </span>
  );
}

/** Phone-width size for the headline figure. Cards are only ~half the screen wide there, so a
 *  long amount (₹1,10,00,000) used to be cut off by `truncate` with an ellipsis — the one thing
 *  a KPI tile must never hide. Longer figures step down a size so the whole number stays visible;
 *  `sm:` and up keeps the large size, where cards are wide enough. */
function valueSizeClass(value: string | number): string {
  const len = String(value).length;
  if (len > 11) return "text-base";
  if (len > 9) return "text-xl";
  return "text-2xl";
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  href,
  progress,
  delta,
  spark,
  onClick,
  fxKey,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: IconComponent;
  tone?: StatTone;
  href?: string;
  /** Optional collected/settled-vs-total readout — percent (0-100) of the underlying total
   *  already collected/paid, with a caption explaining what the bar means. */
  progress?: { percent: number; caption: string };
  /** Change vs a comparison period. `pct` null = nothing to compare against. `goodWhenUp`
   *  false flips the colors for cost-like figures (expenses, purchases, refunds). */
  delta?: { pct: number | null; label: string; goodWhenUp?: boolean };
  /** Small trend line — one value per day, oldest first. Needs at least two points. */
  spark?: number[];
  /** Makes the whole card a button (e.g. to filter a list below it) instead of a link. */
  onClick?: () => void;
  /** Identifies this card for the per-card accent color override in Settings → Personalize →
   *  Appearance → Dashboard effects. Defaults to `label`, which is unique per dashboard. */
  fxKey?: string;
}) {
  const { data: fx } = useAppSetting<DashboardFxConfig>("dashboardFx", DEFAULT_DASHBOARD_FX);
  const cfg = fx || DEFAULT_DASHBOARD_FX;
  const accentColor = resolveDashboardFxColor(cfg, fxKey || label);

  const t = TONE[tone];
  const pct = progress ? Math.min(100, Math.max(0, progress.percent)) : 0;

  // Count-up: tween the displayed value's digits from their previous value to the new one
  // whenever `value` changes, instead of just swapping the text. Falls back to the plain
  // value untouched when disabled or the value isn't actually numeric (e.g. "—").
  const [displayValue, setDisplayValue] = useState(value);
  const prevParsedRef = useRef(parseDisplayValue(value));
  const rafRef = useRef<number | null>(null);
  useEffect(() => {
    const prev = prevParsedRef.current;
    const next = parseDisplayValue(value);
    prevParsedRef.current = next;
    if (!cfg.countUp || !prev || !next || prev.number === next.number) {
      setDisplayValue(value);
      return;
    }
    const start = performance.now();
    const fromNum = prev.number;
    const toNum = next.number;
    const prefix = next.prefix;
    const suffix = next.suffix;
    function tick(now: number) {
      const t = Math.min(1, (now - start) / COUNT_UP_MS);
      const eased = 1 - (1 - t) * (1 - t);
      setDisplayValue(formatDisplayValue(prefix, fromNum + (toNum - fromNum) * eased, suffix));
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only `value` should retrigger the tween; cfg.countUp is read fresh each run
  }, [value]);

  // Pulse-on-change: a brief ring around the icon badge whenever the underlying value actually
  // moves since the last render — skipped on first mount (nothing "changed" yet, it just loaded).
  const [pulsing, setPulsing] = useState(false);
  const mountedRef = useRef(false);
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!cfg.pulseOnChange) return;
    const raf = requestAnimationFrame(() => setPulsing(true));
    const id = setTimeout(() => setPulsing(false), PULSE_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only `value` should retrigger the pulse
  }, [value]);

  // Progress-fill animation: paint the bar at 0% for one frame, then transition it up to its
  // real percent — plain two-phase mount instead of a CSS @keyframes, since the target width
  // isn't known until render (it's a prop, not a fixed value).
  const [fillPct, setFillPct] = useState(cfg.progressFillAnim ? 0 : pct);
  useEffect(() => {
    if (!cfg.progressFillAnim) {
      const raf = requestAnimationFrame(() => setFillPct(pct));
      return () => cancelAnimationFrame(raf);
    }
    const zeroRaf = requestAnimationFrame(() => setFillPct(0));
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setFillPct(pct)));
    return () => {
      cancelAnimationFrame(zeroRaf);
      cancelAnimationFrame(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only `pct` should retrigger the fill-in
  }, [pct]);

  // Confetti milestone: a one-shot burst the first time progress crosses one of
  // CONFETTI_MILESTONES going forward, or the underlying value reaches exactly zero from above
  // (a due fully cleared) — never on first mount, so loading a card already at 100% is silent.
  const [confetti, setConfetti] = useState(false);
  const prevPctRef = useRef(pct);
  const prevValueNumRef = useRef(parseDisplayValue(value)?.number);
  useEffect(() => {
    const prevPct = prevPctRef.current;
    prevPctRef.current = pct;
    const prevNum = prevValueNumRef.current;
    const nextNum = parseDisplayValue(value)?.number;
    prevValueNumRef.current = nextNum;
    if (!cfg.confettiMilestone || !mountedRef.current) return;
    const crossedMilestone = progress && CONFETTI_MILESTONES.some((m) => prevPct < m && pct >= m);
    const clearedToZero = prevNum !== undefined && prevNum > 0 && nextNum === 0;
    if (crossedMilestone || clearedToZero) {
      setConfetti(true);
      const id = setTimeout(() => setConfetti(false), CONFETTI_MS);
      return () => clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only `value`/`pct` should retrigger this check
  }, [value, pct]);

  const fxStyle = { "--card-fx-color": accentColor } as React.CSSProperties;

  const body = (
    <>
      {confetti && <ConfettiBurst />}
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <span
          className={cn(
            "relative flex size-7 shrink-0 items-center justify-center rounded-lg",
            t.icon,
            cfg.gradientIconBg && "fx-icon-gradient",
            pulsing && "fx-icon-pulse"
          )}
        >
          <Icon className="relative z-10 size-4" />
        </span>
      </div>
      <p className={cn("mt-2 truncate font-semibold tabular-nums tracking-tight sm:text-3xl", valueSizeClass(displayValue), t.value)}>{displayValue}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
      {delta && (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
          {delta.pct === null ? (
            <span>no {delta.label} data</span>
          ) : Math.abs(delta.pct) < 0.5 ? (
            <span>— flat vs {delta.label}</span>
          ) : (
            <>
              <span
                className={cn(
                  "font-medium tabular-nums",
                  delta.pct > 0 === (delta.goodWhenUp !== false) ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                )}
              >
                {delta.pct > 0 ? "▲" : "▼"} {Math.abs(Math.round(delta.pct))}%
              </span>
              <span>vs {delta.label}</span>
            </>
          )}
        </p>
      )}
      {spark && spark.length >= 2 && <Sparkline values={spark} tone={tone} glowDot={cfg.sparklineGlowDot} />}
      {progress && (
        <div className="mt-4">
          <div className="mb-2 h-2 overflow-hidden rounded-full bg-muted">
            <div className="flex h-full">
              <div className="h-full rounded-l-full bg-emerald-500 transition-all duration-700 ease-out" style={{ width: `${fillPct}%` }} />
              <div className="h-full flex-1 rounded-r-full bg-red-500" />
            </div>
          </div>
          <p className="flex items-baseline justify-between text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="inline-block size-2.5 rounded-full bg-emerald-500" />
              {progress.caption}
            </span>
            <span className="font-medium tabular-nums text-foreground">{Math.round(pct)}%</span>
          </p>
        </div>
      )}
    </>
  );

  const className = cn(
    "rounded-xl border bg-card p-4 transition-colors",
    href && "hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    cfg.hoverTilt && "fx-hover-tilt-card"
  );

  if (onClick && !href) {
    return (
      <button
        type="button"
        data-stat-card
        style={fxStyle}
        onClick={onClick}
        className={cn(className, "block w-full text-left hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none")}
      >
        {body}
      </button>
    );
  }

  return href ? (
    <Link href={href} data-stat-card style={fxStyle} className={cn(className, "block")}>
      {body}
    </Link>
  ) : (
    <div data-stat-card style={fxStyle} className={className}>
      {body}
    </div>
  );
}
