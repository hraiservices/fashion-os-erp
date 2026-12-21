"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight, ChevronDown, Plus } from "lucide-react";
import { cn, PRESS_FEEDBACK } from "@/lib/utils";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { PRIMARY_NAV, SECONDARY_NAV, REPORTS_GROUP, resolveReportSection, MANUFACTURING_NAV_ITEM, COPILOT_NAV_ITEM, POS_NAV_ITEM, TARGETS_NAV_ITEM, PAYMENTS_RECEIVED_NAV_ITEM, settingsLeafVisible, employeesLeafVisible, ordersLeafVisible, SETTINGS_PAGE_SECTIONS, type NavGroup, type NavLeaf, type NavFlatItem } from "@/components/app-shell/nav-config";
import { resolveNavLayout, DEFAULT_NAV_LAYOUT, type NavLayoutSetting } from "@/lib/nav-layout";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useAppSetting } from "@/hooks/use-app-setting";
import { useModuleEntitlements } from "@/hooks/use-module-entitlements";
import { isModuleEnabled, isReportEnabled, isSettingEnabled } from "@/lib/entitlements";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Some flat nav items share a base path but differ only by query string (e.g. Orders
 * "/orders" vs Board "/orders?view=board") — a plain pathname compare would mark both
 * active at once. Among items sharing a path, an item with query params wins only if
 * every one of its params matches the current URL exactly; otherwise the bare (no
 * query) item is the active one. This keeps exactly one match per path group.
 */
/** True for the leaf's own page, and (when it carries no query string, so there's no ambiguity
 *  about which variant of the base path it means) any sub-route under it too — e.g. the
 *  "Invoices" leaf ("/sales/invoices") stays active while viewing a single invoice at
 *  "/sales/invoices/abc123". Query-bearing leaves (e.g. "/orders?view=board") keep requiring
 *  an exact match, since several of them can share a base path and only the query tells them apart. */
function pathMatchesLeaf(leafPath: string, pathname: string): boolean {
  return pathname === leafPath || pathname.startsWith(`${leafPath}/`);
}

function computeActiveHref(items: { href: string }[], pathname: string, searchParams: URLSearchParams): string | undefined {
  const candidates = items.filter((i) => pathMatchesLeaf(i.href.split("?")[0], pathname));
  if (candidates.length === 0) return undefined;
  const withQuery = candidates.filter((i) => i.href.includes("?"));
  const matched = withQuery.find((i) => {
    const q = new URLSearchParams(i.href.split("?")[1]);
    return Array.from(q.entries()).every(([k, v]) => searchParams.get(k) === v);
  });
  if (matched) return matched.href;
  const plain = candidates.filter((i) => !i.href.includes("?"));
  if (plain.length === 0) return undefined;
  // Several plain leaves can match at once when one leaf's path is a literal prefix of
  // another's (e.g. Inventory's "Overview" at "/inventory" vs "Products" at
  // "/inventory/products") — the longest (most specific) match is the real active one.
  return plain.reduce((best, cur) => (cur.href.length > best.href.length ? cur : best)).href;
}

/** Small "+" quick-add icon next to a nav row — jumps straight into that module's create flow. */
function NewLink({ href, onNavigate, label }: { href: string; onNavigate?: () => void; label: string }) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-label={`Add new ${label}`}
      title={`Add new ${label}`}
      className={cn("flex size-9 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/40 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground sm:size-6", PRESS_FEEDBACK)}
    >
      <Plus className="size-[18px] sm:size-3.5" />
    </Link>
  );
}

function FlatLink({ item, active, onNavigate, collapsed }: { item: NavFlatItem; active: boolean; onNavigate?: () => void; collapsed?: boolean }) {
  const Icon = item.icon;
  return (
    <div className="flex items-center gap-0.5">
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        title={collapsed ? item.label : undefined}
        className={cn(
          "flex flex-1 items-center gap-3 rounded-lg px-3 py-3.5 text-[17px] font-medium transition-colors sm:py-2 sm:text-sm",
          PRESS_FEEDBACK,
          collapsed && "justify-center px-0",
          active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/50"
        )}
      >
        <Icon className="size-[22px] shrink-0 sm:size-[18px]" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
      {!collapsed && item.newHref && <NewLink href={item.newHref} onNavigate={onNavigate} label={item.label} />}
    </div>
  );
}

/** Groups whose index page already is the full browsing UI (category rail + searchable table) — no need to duplicate that structure as a sidebar dropdown too. Clicking just navigates straight there. */
function GroupIndexLink({ group, pathname, onNavigate, collapsed }: { group: NavGroup; pathname: string; onNavigate?: () => void; collapsed?: boolean }) {
  const Icon = group.icon;
  const active = pathname.startsWith(`/${group.id}`);
  return (
    <Link
      href={group.indexHref!}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? group.label : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-3.5 text-[17px] font-medium transition-colors sm:py-2 sm:text-sm",
        PRESS_FEEDBACK,
        collapsed && "justify-center px-0",
        active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/50"
      )}
    >
      <Icon className="size-[22px] shrink-0 sm:size-[18px]" />
      {!collapsed && <span className="truncate">{group.label}</span>}
    </Link>
  );
}

/**
 * Collapsed-sidebar stand-in for GroupNav's inline dropdown — a hover flyout (portaled via
 * base-ui Menu, so it isn't clipped by the sidebar's own scroll container) listing the same
 * sections/leaves GroupNav would show inline when expanded. Opens on hover for mouse users
 * and on click/focus for keyboard and touch, since a collapsed icon rail is desktop-only but
 * still needs to be operable without a mouse.
 */
function CollapsedGroupFlyout({
  group,
  childrenOverride,
  pathname,
  searchParams,
  filterLeaf,
  onNavigate,
}: {
  group: NavGroup;
  childrenOverride?: NavLeaf[];
  pathname: string;
  searchParams: URLSearchParams;
  filterLeaf?: (href: string) => boolean;
  onNavigate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const Icon = group.icon;
  const groupActive = pathname.startsWith(`/${group.id}`);
  const children = (childrenOverride ?? group.children).filter((l) => (filterLeaf ? filterLeaf(l.href) : true));
  if (children.length === 0) return null;

  const showPinnedOverview = !!group.indexHref && !children.some((l) => l.href === group.indexHref);
  const activeLeafHref = computeActiveHref(children, pathname, searchParams);

  return (
    <div onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              title={group.label}
              aria-label={group.label}
              className={cn(
                "flex w-full items-center justify-center rounded-lg px-0 py-3.5 transition-colors sm:py-2",
                PRESS_FEEDBACK,
                groupActive ? "text-sidebar-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/50"
              )}
            >
              <Icon className="size-[22px] shrink-0 sm:size-[18px]" />
            </button>
          }
        />
        <DropdownMenuContent side="right" align="start" sideOffset={8} className="w-56">
          {/* DropdownMenuLabel (Base UI's Menu.GroupLabel) throws at render time —
              "MenuGroupContext is missing" — unless it's inside a DropdownMenuGroup (Menu.Group)
              ancestor; see quick-create-menu.tsx's own note on this crash. */}
          <DropdownMenuGroup>
            <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {showPinnedOverview && (
              <DropdownMenuItem key={group.indexHref} render={<Link href={group.indexHref!} onClick={onNavigate} />}>
                Overview
              </DropdownMenuItem>
            )}
            {children.map((leaf) => {
              const active = leaf.href === activeLeafHref;
              return (
                <DropdownMenuItem key={leaf.href} render={<Link href={leaf.href} onClick={onNavigate} />} className={active ? "bg-accent text-accent-foreground" : undefined}>
                  {leaf.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function GroupNav({
  group,
  childrenOverride,
  pathname,
  searchParams,
  filterLeaf,
  onNavigate,
}: {
  group: NavGroup;
  /** Resolved (reordered/re-grouped/hidden) children from the admin nav layout — falls back to the group's static default list. */
  childrenOverride?: NavLeaf[];
  pathname: string;
  searchParams: URLSearchParams;
  filterLeaf?: (href: string) => boolean;
  onNavigate?: () => void;
}) {
  const groupActive = pathname.startsWith(`/${group.id}`);
  const [open, setOpen] = useState(groupActive);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const Icon = group.icon;
  const children = (childrenOverride ?? group.children).filter((l) => (filterLeaf ? filterLeaf(l.href) : true));
  if (children.length === 0) return null;

  // Bucket the flat children list into sections (leaves without a `section` tag stay in one
  // unlabeled bucket, rendered exactly as before — this only changes groups that opt in).
  const sections: { label: string | null; items: typeof children }[] = [];
  children.forEach((leaf) => {
    if (leaf.section) sections.push({ label: leaf.section, items: [leaf] });
    else if (sections.length && sections[sections.length - 1].label === null) sections[sections.length - 1].items.push(leaf);
    else sections.push({ label: null, items: [leaf] });
  });

  function toggleSection(label: string) {
    setCollapsedSections((c) => ({ ...c, [label]: !c[label] }));
  }

  const rowClass = cn(
    "flex w-full items-center gap-3 rounded-lg px-3 py-3.5 text-[17px] font-medium transition-colors sm:py-2 sm:text-sm",
    PRESS_FEEDBACK,
    groupActive ? "text-sidebar-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/50"
  );

  // Only pin a separate "Overview" link when the group's index page isn't already one of
  // its listed items (e.g. Expenses already lists "All Expenses" — no need to duplicate it).
  const showPinnedOverview = !!group.indexHref && !children.some((l) => l.href === group.indexHref);
  const activeLeafHref = computeActiveHref(children, pathname, searchParams);

  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={rowClass}>
        <Icon className="size-[22px] shrink-0 sm:size-[18px]" />
        <span className="flex-1 truncate text-left">{group.label}</span>
        <ChevronRight className={cn("size-[18px] shrink-0 transition-transform duration-300 ease-out sm:size-3.5", open && "rotate-90")} />
      </button>
      {/* Always rendered (not {open && ...}) so the collapsible-rows grid trick has something
          to animate the height of — see globals.css. aria-hidden/inert keep the clipped-but-
          still-in-the-DOM content out of focus order and screen readers while closed. */}
      <div className={cn("collapsible-rows", open && "is-open")} aria-hidden={!open} inert={!open ? true : undefined}>
        <div className="mt-0.5 ml-[1.4rem] space-y-0.5 border-l pl-3">
          {showPinnedOverview && (
            <Link
              href={group.indexHref!}
              onClick={onNavigate}
              aria-current={pathname === group.indexHref ? "page" : undefined}
              tabIndex={open ? undefined : -1}
              className={cn(
                "block truncate rounded-md px-2.5 py-2.5 text-[15px] font-medium transition-colors sm:py-1.5 sm:text-[13px]",
                PRESS_FEEDBACK,
                pathname === group.indexHref ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/40"
              )}
            >
              Overview
            </Link>
          )}
          {sections.map((section, si) => {
            const sectionOpen = section.label ? !collapsedSections[section.label] : true;
            return (
              <div key={section.label ?? `_${si}`} className={si > 0 ? "mt-1" : undefined}>
                {section.label && (
                  <button
                    type="button"
                    onClick={() => toggleSection(section.label!)}
                    aria-expanded={sectionOpen}
                    tabIndex={open ? undefined : -1}
                    className={cn(
                      "flex w-full items-center gap-1 rounded px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/35 hover:text-sidebar-foreground/60 sm:py-0 sm:pb-0.5 sm:text-[10px]",
                      PRESS_FEEDBACK
                    )}
                  >
                    <span className="flex-1">{section.label}</span>
                    <ChevronDown className={cn("size-[14px] shrink-0 transition-transform duration-300 ease-out sm:size-3", !sectionOpen && "-rotate-90")} />
                  </button>
                )}
                <div className={cn("collapsible-rows", sectionOpen && "is-open")} aria-hidden={!sectionOpen} inert={!sectionOpen ? true : undefined}>
                  <div>
                    {section.items.map((leaf) => {
                      const active = leaf.href === activeLeafHref;
                      // Personalize/WhatsApp merge several long settings sections onto one page —
                      // while that leaf is the active page, list its sections right underneath so
                      // a tap jumps straight there instead of scrolling past the rest. Hidden the
                      // rest of the time, per the chosen "contextual table of contents" behavior.
                      const pageSections = active ? SETTINGS_PAGE_SECTIONS[leaf.href] : undefined;
                      return (
                        <div key={leaf.href}>
                          <div className="flex items-center gap-0.5">
                            <Link
                              href={leaf.href}
                              onClick={onNavigate}
                              aria-current={active ? "page" : undefined}
                              tabIndex={open && sectionOpen ? undefined : -1}
                              className={cn(
                                "block flex-1 truncate rounded-md px-2.5 py-2.5 text-[15px] transition-colors sm:py-1.5 sm:text-[13px]",
                                PRESS_FEEDBACK,
                                active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/40"
                              )}
                            >
                              {leaf.label}
                            </Link>
                            {leaf.newHref && <NewLink href={leaf.newHref} onNavigate={onNavigate} label={leaf.label} />}
                          </div>
                          {pageSections && (
                            <div className="ml-3 space-y-0.5 border-l pl-2.5 lg:hidden">
                              {pageSections.map((s) => (
                                <Link
                                  key={s.id}
                                  href={`${leaf.href}#${s.id}`}
                                  onClick={onNavigate}
                                  tabIndex={open && sectionOpen ? undefined : -1}
                                  className={cn(
                                    "block truncate rounded-md px-2.5 py-2 text-[13px] text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/40 hover:text-sidebar-foreground sm:py-1 sm:text-[12px]",
                                    PRESS_FEEDBACK
                                  )}
                                >
                                  {s.label}
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const NAV_SKELETON = (
  <div className="space-y-1.5 px-3">
    {Array.from({ length: 7 }).map((_, i) => (
      <Skeleton key={i} className="h-9 w-full" />
    ))}
  </div>
);

/**
 * Shared nav body used by both the desktop sidebar and the mobile drawer. Wrapped in its
 * own Suspense boundary because it reads useSearchParams() (to tell Orders vs Board apart)
 * — without this, every page rendered inside the (app) layout would be forced to bail out
 * of static prerendering just because the sidebar exists.
 */
export function NavContent(props: { onNavigate?: () => void; collapsed?: boolean }) {
  return (
    <Suspense fallback={NAV_SKELETON}>
      <NavContentInner {...props} />
    </Suspense>
  );
}

const ALL_FLAT_ITEMS: NavFlatItem[] = [...PRIMARY_NAV, ...SECONDARY_NAV, MANUFACTURING_NAV_ITEM, COPILOT_NAV_ITEM, POS_NAV_ITEM, TARGETS_NAV_ITEM, PAYMENTS_RECEIVED_NAV_ITEM];

function NavContentInner({ onNavigate, collapsed }: { onNavigate?: () => void; collapsed?: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: user, isLoading } = useCurrentUser();
  const { data: savedLayout, isLoading: layoutLoading } = useAppSetting<NavLayoutSetting>("navLayout", DEFAULT_NAV_LAYOUT);
  const { data: entitlements, isLoading: entitlementsLoading } = useModuleEntitlements();

  const isAdmin = user?.role === "admin";
  const canManageShop = !user?.restricted;
  const restricted = !!user?.restricted;
  const isSuperAdmin = !!user?.isSuperAdmin;

  if (isLoading || layoutLoading || entitlementsLoading || !entitlements) {
    return (
      <div className="space-y-1.5 px-3">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
    );
  }

  const activeHref = computeActiveHref(ALL_FLAT_ITEMS, pathname, searchParams);
  const { roots } = resolveNavLayout(savedLayout);

  /** Same visibility rules as before the layout became admin-editable — the admin can hide/reorder/regroup, but never bypass role permissions. */
  function rootVisible(node: (typeof roots)[number]): boolean {
    if (node.kind === "flat") {
      if (node.item.href === MANUFACTURING_NAV_ITEM.href) return !!user?.perms.manageManufacturing;
      if (node.item.href === COPILOT_NAV_ITEM.href) return !!user?.perms.useChatbot && isModuleEnabled(entitlements!, "copilot");
      if (node.item.href === POS_NAV_ITEM.href) return !!user?.perms.usePOS && isModuleEnabled(entitlements!, "pos");
      if (node.item.href === TARGETS_NAV_ITEM.href) return !!user?.perms.accessTargets && isModuleEnabled(entitlements!, "targets");
      if (node.item.href === PAYMENTS_RECEIVED_NAV_ITEM.href)
        return !restricted && !!user?.perms.viewReports && isModuleEnabled(entitlements!, "reports") && isReportEnabled(entitlements!, PAYMENTS_RECEIVED_NAV_ITEM.href, resolveReportSection(PAYMENTS_RECEIVED_NAV_ITEM.href));
      if (node.item.href === "/activity-log") return !restricted && !!user?.perms.viewActivityLog;
      if (node.item.href === "/cost-estimator") return !restricted && !!user?.perms.useCostEstimator;
      if (SECONDARY_NAV.some((i) => i.href === node.item.href)) return !restricted;
      return !(restricted && node.item.restricted);
    }
    switch (node.group.id) {
      case "reports":
        return !restricted && !!user?.perms.viewReports && isModuleEnabled(entitlements!, "reports") && REPORTS_GROUP.children.some((c) => isReportEnabled(entitlements!, c.href, resolveReportSection(c.href)));
      case "expenses":
        return !restricted && !!user?.perms.manageExpenses && isModuleEnabled(entitlements!, "expenses");
      case "sales":
        return !!user?.perms.manageSales && isModuleEnabled(entitlements!, "sales");
      case "inventory":
        return !!user?.perms.manageInventory && isModuleEnabled(entitlements!, "inventory");
      case "purchases":
        return !!user?.perms.managePurchases && isModuleEnabled(entitlements!, "purchases");
      case "employees":
        return !!user?.perms.manageEmployees && isModuleEnabled(entitlements!, "employees");
      case "settings":
        return true;
      default:
        return true;
    }
  }

  return (
    <nav className={cn("flex flex-1 flex-col gap-0.5 pb-4", collapsed ? "px-2" : "px-3")}>
      {roots.filter(rootVisible).map((node) => {
        if (node.kind === "flat") {
          return <FlatLink key={node.item.href} item={node.item} active={node.item.href === activeHref} onNavigate={onNavigate} collapsed={collapsed} />;
        }
        if (node.group.id === "reports") {
          return <GroupIndexLink key={node.group.id} group={node.group} pathname={pathname} onNavigate={onNavigate} collapsed={collapsed} />;
        }
        const filterLeaf =
          node.group.id === "settings"
            ? (href: string) => settingsLeafVisible(href, isAdmin, canManageShop, isSuperAdmin, user!.perms) && (isSuperAdmin || isSettingEnabled(entitlements!, href))
            : node.group.id === "employees"
              ? (href: string) => employeesLeafVisible(href, user!.perms) && (isSuperAdmin || isSettingEnabled(entitlements!, href))
              : node.group.id === "orders"
                ? (href: string) => ordersLeafVisible(href, canManageShop) && (isSuperAdmin || isSettingEnabled(entitlements!, href))
                : undefined;
        return collapsed ? (
          <CollapsedGroupFlyout
            key={node.group.id}
            group={node.group}
            childrenOverride={node.children}
            pathname={pathname}
            searchParams={searchParams}
            filterLeaf={filterLeaf}
            onNavigate={onNavigate}
          />
        ) : (
          <GroupNav key={node.group.id} group={node.group} childrenOverride={node.children} pathname={pathname} searchParams={searchParams} filterLeaf={filterLeaf} onNavigate={onNavigate} />
        );
      })}
    </nav>
  );
}

// The sidebar's own brand mark — always Fashion Flow, deliberately never the signed-in shop's
// logo/name (that lives in the dashboard greeting and elsewhere instead). Same marketing-site
// convention/fallback already used by admin-console-section.tsx and signup/page.tsx.
const MARKETING_SITE_URL = process.env.NEXT_PUBLIC_MARKETING_SITE_URL || "https://fashionflow.app";

export function NavBrand({ collapsed }: { collapsed?: boolean } = {}) {
  return (
    <a
      href={MARKETING_SITE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("flex items-center gap-3 py-4 transition-opacity hover:opacity-80", collapsed ? "justify-center px-2" : "px-5")}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon-512.png" alt="Fashion Flow" className="size-16 shrink-0 rounded-lg object-contain sm:size-[52px]" />
      {!collapsed && <span className="truncate text-[26px] font-bold tracking-tight sm:text-[22px]">Fashion Flow</span>}
    </a>
  );
}
