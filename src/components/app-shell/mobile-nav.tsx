"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Menu, ClipboardList, Receipt, Wallet, UserPlus, Sparkles, X, CreditCard, Target, ListTodo } from "lucide-react";
import { PlusGlyphIcon } from "@/components/icons/duotone-icons";
import { cn } from "@/lib/utils";
import {
  MOBILE_TABS_ADMIN_LEFT,
  MOBILE_TABS_ADMIN_RIGHT,
  MOBILE_TABS_ADMIN_RIGHT_BACKFILL,
  MOBILE_TABS_RESTRICTED_LEFT,
  MOBILE_TABS_RESTRICTED_FALLBACK,
  type NavFlatItem,
} from "@/components/app-shell/nav-config";
import { NavContent, NavBrand } from "@/components/app-shell/nav-content";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useHydrated } from "@/hooks/use-hydrated";
import { useSyncFromSource } from "@/hooks/use-synced-state";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { useModuleEntitlements } from "@/hooks/use-module-entitlements";
import { isModuleEnabled, DEFAULT_ENTITLEMENTS } from "@/lib/entitlements";
import { buildSupportWhatsAppHref } from "@/components/app-shell/copilot-bubble";
import { useCopilotOpen } from "@/components/app-shell/copilot-context";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { Sheet, SheetContent, SheetTitle, SheetHeader } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

/**
 * Mobile drawer trigger — the app previously had NO mobile navigation at all
 * (the sidebar was `hidden md:flex` with nothing replacing it), so on a phone
 * users were stranded on whatever page they landed on.
 */
export function MobileNavTrigger() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { data: user } = useCurrentUser();
  const { data: shop } = useShopSettings();
  const { data: entitlements } = useModuleEntitlements();
  const { setOpen: setCopilotOpen } = useCopilotOpen();
  const restricted = !!user?.restricted;
  const canUseCopilot = !!user?.perms.useChatbot && isModuleEnabled(entitlements ?? DEFAULT_ENTITLEMENTS, "copilot");
  const supportHref = buildSupportWhatsAppHref(shop?.name);

  // Close the drawer whenever navigation happens, so it never lingers over the new page.
  useSyncFromSource(pathname, () => setOpen(false));

  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label="Open menu" className="size-11 sm:size-9 lg:hidden" onClick={() => setOpen(true)}>
        <Menu className="size-5" />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[17rem] gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground" showCloseButton={false}>
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          <NavBrand />
          <div className="flex-1 overflow-y-auto">
            <NavContent onNavigate={() => setOpen(false)} />
            {/* Admin/manager reach Support and Copilot from here instead of the bottom tab bar
                (see MobileTabBar) — tailor/sales already have them as bottom-nav tabs, so no
                need to duplicate here for that role. */}
            {!restricted && (
              <div className="space-y-0.5 border-t border-sidebar-border/60 px-3 py-2">
                <a
                  href={supportHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 rounded-lg px-3 py-3.5 text-[17px] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent/50 sm:py-2 sm:text-sm"
                >
                  <WhatsAppIcon className="size-[22px] shrink-0 text-[#25D366] sm:size-4" />
                  Support
                </a>
                {canUseCopilot && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setCopilotOpen(true);
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-3.5 text-[17px] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent/50 sm:py-2 sm:text-sm"
                  >
                    <Sparkles className="size-[22px] shrink-0 sm:size-4" />
                    AI Copilot
                  </button>
                )}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/**
 * Thumb-reachable bottom tab bar with a centre "New order" action, in the style of
 * native mobile apps. Hidden on lg+ where the sidebar takes over.
 */
export function MobileTabBar() {
  return (
    <Suspense fallback={<MobileTabBarInner searchParams={null} />}>
      <MobileTabBarWithSearchParams />
    </Suspense>
  );
}

function MobileTabBarWithSearchParams() {
  const searchParams = useSearchParams();
  return <MobileTabBarInner searchParams={searchParams} />;
}

function MobileTabBarInner({ searchParams }: { searchParams: ReturnType<typeof useSearchParams> | null }) {
  const pathname = usePathname();
  const { data: user } = useCurrentUser();
  const { data: shop } = useShopSettings();
  const { data: entitlements } = useModuleEntitlements();
  const { open: copilotOpen, setOpen: setCopilotOpen } = useCopilotOpen();
  const [createOpen, setCreateOpen] = useState(false);
  // Pages that stack their own second fixed bar above this one (currently just the Dashboard's
  // own Dashboard/Getting Started/Updates/Support tabs) used to guess this bar's rendered height
  // (a flat "3rem" assumption) to position themselves flush above it — close in theory, but a
  // real device's actual box height (icon/label line-height, safe-area inset) didn't always
  // match the guess, leaving a visible gap between the two bars. Publishing the real measured
  // height as a CSS variable lets any such page anchor to it exactly instead of re-guessing.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = navRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const h = entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight;
      document.documentElement.style.setProperty("--mobile-primary-bar-h", `${h}px`);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Every tab in this bar depends on the signed-in user's permissions, and those only arrive on
  // the client. Rendering a guessed bar on the server and the real one on the client made React
  // report a hydration mismatch and throw the server HTML away — on EVERY page of the app, not
  // just this nav — so the bar holds a same-height placeholder until the permissions are known.
  // The placeholder is what both the server and the first client render produce, so they agree.
  const ready = useHydrated() && !!user;
  const restricted = !!user?.restricted;
  // Admin/manager: Home, Orders, Board, +, Clients, Invoices, Reports — Support/Copilot live in
  // the hamburger drawer instead (see NavContent). Tailor/sales: Orders, Board, +, Support,
  // Copilot — day-to-day is just the board, so Support/Copilot fill the space admin/manager
  // spends on Clients/Invoices/Reports.
  const left = restricted ? MOBILE_TABS_RESTRICTED_LEFT : MOBILE_TABS_ADMIN_LEFT;
  // Hidden on a create/edit form itself — it's already the "+" sheet's destination, so floating
  // it there (right above that form's own Cancel/Save bar, per feedback on the Invoice form) is
  // confusing rather than useful.
  const hideCreateFab = pathname.endsWith("/new") || pathname.endsWith("/edit");
  const canAdd = user?.perms.addOrder && !hideCreateFab;
  const canUseCopilot = !!user?.perms.useChatbot && isModuleEnabled(entitlements ?? DEFAULT_ENTITLEMENTS, "copilot");
  const supportHref = buildSupportWhatsAppHref(shop?.name);
  // MOBILE_TABS_ADMIN_RIGHT's Invoices/Reports respect the same manageSales/viewReports
  // permissions the sidebar and the desktop route guard already use (Clients has no dedicated
  // permission anywhere else in the app, so it stays ungated here too) — but whichever of those
  // gets filtered out is backfilled from MOBILE_TABS_ADMIN_RIGHT_BACKFILL (also permission-aware,
  // with Account/Settings as an always-eligible floor) so the right side always ends up with the
  // same item count as the fixed-size left side. A plain sequential flex row otherwise puts the
  // centre "+" wherever the uneven left/right widths happen to leave it, instead of centred.
  const adminRightBase = MOBILE_TABS_ADMIN_RIGHT.filter((t) => {
    if (t.href === "/sales/invoices") return !!user?.perms.manageSales;
    if (t.href === "/reports") return !!user?.perms.viewReports;
    return true;
  });
  const adminRightBackfill = MOBILE_TABS_ADMIN_RIGHT_BACKFILL.filter((t) => {
    if (t.href === "/expenses") return !!user?.perms.manageExpenses;
    if (t.href === "/employees") return !!(user?.perms.manageEmployees || user?.perms.managePayroll || user?.perms.manageUsers);
    return true; // Account and Settings — always eligible, guarantees enough to pad back up to 3
  });
  const right = restricted ? [] : [...adminRightBase, ...adminRightBackfill].slice(0, MOBILE_TABS_ADMIN_LEFT.length);

  const createOptions = [
    { href: "/orders/new", label: "New Order", icon: ClipboardList, show: user?.perms.addOrder },
    { href: "/sales/invoices/new", label: "New Invoice", icon: Receipt, show: user?.perms.manageSales },
    { href: "/expenses/new", label: "New Expense", icon: Wallet, show: user?.perms.manageExpenses },
    { href: "/payments/new", label: "New Payment", icon: CreditCard, show: user?.perms.managePayments },
    { href: "/crm/new", label: "New Customer", icon: UserPlus, show: user?.perms.manageCustomers || user?.role === "admin" || user?.role === "manager" },
    { href: "/targets/leads/new", label: "New Lead", icon: Target, show: user?.perms.manageLeads && isModuleEnabled(entitlements ?? DEFAULT_ENTITLEMENTS, "targets") },
    { href: "/targets/tasks/new", label: "New Task", icon: ListTodo, show: user?.perms.accessTargets && isModuleEnabled(entitlements ?? DEFAULT_ENTITLEMENTS, "targets") },
  ].filter((o) => o.show);

  function TabLink({ href, label, icon: Icon }: NavFlatItem) {
    const [hrefPath, hrefQuery] = href.split("?");
    // Compare the query string too — otherwise every tab whose href points at the same
    // pathname with a different `?view=` (e.g. "Orders" vs "Board", both /orders) lights
    // up together regardless of which one is actually selected.
    const active = pathname === hrefPath && (hrefQuery ?? "") === (searchParams?.toString() ?? "");
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
          active ? "text-primary" : "text-muted-foreground"
        )}
      >
        <span className={cn("flex items-center justify-center rounded-full px-2 py-0.5 transition-colors", active && "bg-primary/10")}>
          <Icon className={cn("size-5 transition-transform", active && "scale-110")} fill={active ? "currentColor" : "none"} fillOpacity={active ? 0.15 : 0} />
        </span>
        <span className="max-w-full truncate px-0.5">{label}</span>
      </Link>
    );
  }

  const navClass = "fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden";

  // min-h-12 matches a real tab's height so the bar doesn't jump when the tabs land.
  if (!ready) return <nav ref={navRef} aria-label="Primary" className={cn(navClass, "min-h-12")} aria-busy="true" />;

  return (
    <nav ref={navRef} aria-label="Primary" className={navClass}>
      {left.map(TabLink)}
      {canAdd && (
        <button
          type="button"
          aria-label="Create new…"
          onClick={() => setCreateOpen(true)}
          className="relative -top-3 mx-1 flex size-12 shrink-0 items-center justify-center self-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 transition-transform active:scale-95"
        >
          <PlusGlyphIcon className="size-6" />
        </button>
      )}
      {restricted ? (
        // WhatsApp support + AI Copilot live here instead of floating over page content — see
        // CopilotBubble, whose own FAB stack is now desktop (lg+) only. Admin/manager get these
        // from the hamburger drawer instead (NavContent) — see right.map(TabLink) below.
        <>
          <a
            href={supportHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-muted-foreground transition-colors"
          >
            <span className="flex items-center justify-center rounded-full px-2 py-0.5">
              <WhatsAppIcon className="size-5 text-[#25D366]" />
            </span>
            Support
          </a>
          {canUseCopilot ? (
            <button
              type="button"
              onClick={() => setCopilotOpen((o) => !o)}
              aria-pressed={copilotOpen}
              className={cn("flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors", copilotOpen ? "text-primary" : "text-muted-foreground")}
            >
              <span className={cn("flex items-center justify-center rounded-full px-2 py-0.5 transition-colors", copilotOpen && "bg-primary/10")}>
                {copilotOpen ? <X className="size-5" /> : <Sparkles className={cn("size-5 transition-transform", copilotOpen && "scale-110")} />}
              </span>
              Copilot
            </button>
          ) : (
            // Keeps the right side at 2 items (matching Orders/Board on the left) even when
            // Copilot isn't available, instead of leaving Support alone and pushing the centre
            // "+" off to one side.
            TabLink(MOBILE_TABS_RESTRICTED_FALLBACK)
          )}
        </>
      ) : (
        right.map(TabLink)
      )}

      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Create new</SheetTitle>
          </SheetHeader>
          {/* Up to 4 tiles, each independently permission-gated (addOrder/manageSales/
              manageExpenses/manageCustomers) — a plain grid-cols-2 leaves an odd one out alone
              in its own row with a conspicuous empty cell beside it for any role missing one of
              those permissions (Admin always has all 4, so this only ever showed up for other
              roles). Same orphan-span fix as order-row.tsx's button row. */}
          <div className="grid grid-cols-2 gap-3 px-4 pb-4 [&>*:last-child:nth-child(odd)]:col-span-2">
            {createOptions.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setCreateOpen(false)}
                className="flex flex-col items-center justify-center gap-2 rounded-xl border bg-card p-4 text-sm font-medium transition-colors active:bg-muted/50"
              >
                <Icon className="size-6 text-primary" />
                {label}
              </Link>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
