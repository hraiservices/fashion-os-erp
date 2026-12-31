import {
  History,
  Calculator,
  Settings,
  Package,
  Truck,
  Factory,
  ShoppingCart,
  Sparkles,
  Scissors,
  UserCog,
  ScanBarcode,
  User,
  CalendarCheck,
  Target,
} from "lucide-react";
import {
  HouseDuotoneIcon,
  ClipboardTextDuotoneIcon,
  SquaresFourDuotoneIcon,
  UsersThreeDuotoneIcon,
  UsersDuotoneIcon,
  ReceiptDuotoneIcon,
  ChartBarDuotoneIcon,
  WalletDuotoneIcon,
  type IconComponent,
} from "@/components/icons/duotone-icons";

export type { IconComponent };

export interface NavLeaf {
  href: string;
  label: string;
  /** Deep-links straight to that module's create flow — powers the sidebar's "+" quick-add icon. */
  newHref?: string;
  /** When set, a small section header is rendered above this leaf whenever it differs from the previous leaf's section — groups a flat children list into categories without changing the data shape. */
  section?: string;
  /** Profit/margin reports — gated on perms.viewFinancialReports specifically, not just
   *  viewReports (which every other report leaf uses). Hidden from the Reports index/sidebar
   *  entirely without it; the destination page enforces the same check independently in case
   *  of a direct link. Field name kept as `adminOnly` for historical reasons (it defaulted to
   *  admin-only before viewFinancialReports existed) — it now means "needs viewFinancialReports". */
  adminOnly?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  icon: IconComponent;
  children: NavLeaf[];
  /** When set, the group's own label is a link to this page (its landing/index), separate from the expand/collapse chevron. */
  indexHref?: string;
}

export interface NavFlatItem {
  href: string;
  label: string;
  icon: IconComponent;
  /** Hidden from restricted roles (tailor/sales) — mirrors _RESTRICTED_TABS. */
  restricted?: boolean;
  /** Deep-links straight to that module's create flow — powers the sidebar's "+" quick-add icon. */
  newHref?: string;
}

export const PRIMARY_NAV: NavFlatItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: HouseDuotoneIcon, restricted: true },
  { href: "/orders?view=board", label: "Board", icon: SquaresFourDuotoneIcon },
  { href: "/orders?type=alteration", label: "Alterations", icon: Scissors, newHref: "/orders/new?type=alteration" },
  { href: "/crm", label: "Customers", icon: UsersDuotoneIcon, restricted: true, newHref: "/crm/new" },
];

/** Stitching Orders as a dropdown: the order list itself plus the measurement search tool. */
export const ORDERS_GROUP: NavGroup = {
  id: "orders",
  label: "Stitching Orders",
  icon: ClipboardTextDuotoneIcon,
  children: [
    { href: "/orders?view=list", label: "All Orders", newHref: "/orders/new" },
    { href: "/orders/measurements", label: "Search Measurement" },
    { href: "/orders/try-on", label: "Try-on Preview" },
    { href: "/settings/rates", label: "Rate Card" },
    { href: "/settings/measurements", label: "Measurements" },
    { href: "/settings/expense-categories", label: "Stitching Expense Categories" },
  ],
};

/** Rate Card / Measurements / Expense Categories are shop-config pages, gated the same as when
 *  they lived under Settings — everyone can see the order list/measurement search, but only a
 *  non-restricted user should see the config links (the pages themselves also enforce this via
 *  SettingsGuard). */
export function ordersLeafVisible(href: string, canManageShop: boolean): boolean {
  if (href === "/settings/rates" || href === "/settings/measurements" || href === "/settings/expense-categories") return canManageShop;
  return true;
}

export const REPORTS_GROUP: NavGroup = {
  id: "reports",
  label: "Reports",
  icon: ChartBarDuotoneIcon,
  indexHref: "/reports",
  children: [
    { href: "/reports/live", label: "LIVE Report", section: "Summary" },
    { href: "/reports/day-book", label: "Day Book" },
    { href: "/reports/combined-pl", label: "Combined P&L", adminOnly: true },
    { href: "/reports/daily-snapshot", label: "Today's Snapshot", adminOnly: true },
    { href: "/reports/ledger-reconciliation", label: "Ledger Reconciliation", adminOnly: true },
    { href: "/reports/payments-received", label: "Payments Received" },

    { href: "/reports/monthly", label: "Stitching Monthly P&L", section: "Stitching Orders" },
    { href: "/reports/stage-amounts", label: "Stages Wise Amount" },
    { href: "/reports/payment-collection", label: "Payment Collection" },
    { href: "/reports/custom-garment-rev", label: "Custom Garment Rev" },
    { href: "/reports/garments", label: "Garment Analysis" },
    { href: "/reports/seasonal-trends", label: "Seasonal Trends" },
    { href: "/reports/tailors", label: "Tailor Performance" },
    { href: "/reports/tailor-turnaround", label: "Tailor Turnaround Time" },
    { href: "/reports/staff-efficiency", label: "Staff Efficiency" },
    { href: "/reports/stage-timing", label: "Stage Change Speed" },
    { href: "/reports/tailor-workload", label: "Tailor Workload" },
    { href: "/reports/tailor-worksheet", label: "Daily Tailor Worksheet" },
    { href: "/reports/material-availability", label: "Raw Material & Work Available" },
    { href: "/reports/tailor-payable-details", label: "Tailor Payable Report" },
    { href: "/reports/collections", label: "Collections" },
    { href: "/reports/aging", label: "Balance Aging" },
    { href: "/reports/pending-orders", label: "Pending Orders" },
    { href: "/reports/overdue", label: "Overdue in Production" },
    { href: "/reports/ready-uncollected", label: "Ready & Uncollected" },
    { href: "/reports/today-deliverables", label: "Today Deliverables" },
    { href: "/reports/rework-rate", label: "Rework Rate" },
    { href: "/reports/rework-instances", label: "Rework Report" },
    { href: "/reports/deposit-compliance", label: "Deposit Compliance" },
    { href: "/reports/order-profitability", label: "Order Profitability", adminOnly: true },
    { href: "/reports/booking-sources", label: "Booking Sources" },
    { href: "/reports/reorder-candidates", label: "Reorder Candidates" },
    { href: "/reports/top-referrers", label: "Top Referrers" },

    { href: "/reports/employees", label: "Employee Directory", section: "Employees" },
    { href: "/reports/attendance-summary", label: "Attendance Summary" },
    { href: "/reports/daily-employee-activity", label: "Daily Employee Activity" },
    { href: "/reports/employee-commission", label: "Employee Commission" },
    { href: "/reports/payroll-summary", label: "Salary Report" },
    { href: "/reports/tailor-payables", label: "Tailor Payables" },

    { href: "/reports/sales", label: "Sales Summary", section: "Sales" },
    { href: "/reports/sales-pl", label: "Product Sales P&L", adminOnly: true },
    { href: "/reports/sales/by-customer", label: "Sales by Customer" },
    { href: "/reports/sales/by-item", label: "Sales by Item" },
    { href: "/reports/sales/profit-by-item", label: "Profit by Item", adminOnly: true },
    { href: "/sales/payments", label: "Payments Received" },
    { href: "/reports/sales/time-to-get-paid", label: "Time to Get Paid" },
    { href: "/reports/sales/credit-notes", label: "Credit Note Details" },
    { href: "/reports/sales/aging-details", label: "AR Aging Details" },
    { href: "/reports/sales/vendor-cost", label: "Sale → Vendor Payable" },
    { href: "/reports/gst-summary", label: "GST Summary" },
    { href: "/reports/payment-methods", label: "Payment Methods" },

    { href: "/reports/customer-balances", label: "Customer Balances", section: "Customers" },
    { href: "/reports/customers", label: "Customer Lifetime" },
    { href: "/reports/loyalty-impact", label: "Loyalty Impact" },
    { href: "/reports/recommendations", label: "Recommendation Performance" },
    { href: "/reports/social-planner", label: "Instagram Planner" },

    { href: "/reports/inventory", label: "Inventory", section: "Inventory" },
    { href: "/reports/inventory/aging", label: "Aging Inventory" },
    { href: "/reports/fabric-forecast", label: "Fabric Demand Forecast" },

    { href: "/reports/purchases", label: "Payable Summary", section: "Purchases" },
    { href: "/reports/payables/vendor-balance-summary", label: "Vendor Balance Summary" },
    { href: "/reports/payables/aging-summary", label: "AP Aging Summary" },
    { href: "/reports/payables/aging-details", label: "AP Aging Details" },
    { href: "/reports/payables/payable-details", label: "Payable Details" },
    { href: "/purchases/bills", label: "Bill Details" },
    { href: "/reports/payables/vendor-credits", label: "Vendor Credit Details" },
    { href: "/purchases/payments", label: "Payments Made" },
    { href: "/purchases/orders", label: "Purchase Order Details" },
    { href: "/reports/payables/po-by-vendor", label: "Purchase Orders by Vendor" },
    { href: "/reports/payables/po-by-item", label: "Purchase Order By Item" },

    { href: "/reports/expenses/details", label: "Expense Details", section: "Expenses" },
    { href: "/reports/expenses/by-category", label: "Expenses by Category" },
    { href: "/reports/expenses/by-employee", label: "Expenses by Employee" },
    { href: "/reports/expenses/trends", label: "Expense Trends" },

    { href: "/reports/manufacturing", label: "Manufacturing", section: "Manufacturing" },

    { href: "/reports/targets-vs-achievement", label: "Target vs Achievement", section: "Targets" },
    { href: "/reports/sales-leaderboard", label: "Sales Leaderboard" },
    { href: "/reports/lead-pipeline", label: "Lead Pipeline" },
    { href: "/reports/lead-sources", label: "Lead Sources & Win Rate" },
    { href: "/reports/lead-owners", label: "Lead Conversion by Owner" },
    { href: "/reports/lead-response", label: "Lead Response Time" },
    { href: "/reports/lost-leads", label: "Lost Leads & Reasons" },
    { href: "/reports/tasks-followups", label: "Tasks & Follow-ups" },
    { href: "/reports/project-progress", label: "Project Progress" },
  ],
};

/** Per-report, per-role visibility — alongside viewReports/viewFinancialReports (coarse,
 *  all-or-nothing-ish toggles), lets an admin hide individual reports from a role (e.g. Sales
 *  reports but not Employee reports for a given manager). Absent = visible, so adding a new
 *  report to REPORTS_GROUP never silently hides it from everyone until someone opts it out.
 *  Stored in app_settings.reportRoleAccess — see add_report_role_access_lockdown.sql for why
 *  writes are routed through /api/settings/report-access rather than a direct app_settings
 *  upsert (same sensitivity as roleDefaultOverrides). */
export type ReportRoleAccess = Partial<Record<"admin" | "manager" | "sales" | "tailor", Record<string, boolean>>>;
export const DEFAULT_REPORT_ROLE_ACCESS: ReportRoleAccess = {};

export function isReportAllowedForRole(href: string, role: string, access: ReportRoleAccess | null | undefined): boolean {
  const key = (["admin", "manager", "sales", "tailor"] as const).includes(role as "admin" | "manager" | "sales" | "tailor") ? (role as "admin" | "manager" | "sales" | "tailor") : "tailor";
  return access?.[key]?.[href] !== false;
}

/** Resolves the effective section for a REPORTS_GROUP leaf, filling forward from the last `section`-tagged leaf — mirrors how the sidebar/Reports index visually group unlabeled leaves under the preceding section header. Needed anywhere a single leaf's conceptual category matters (module-licensing cascade), not just the sequential render. */
export function resolveReportSection(href: string): string | undefined {
  let category: string | undefined;
  for (const leaf of REPORTS_GROUP.children) {
    if (leaf.section) category = leaf.section;
    if (leaf.href === href) return category;
  }
  return undefined;
}

export const INVENTORY_GROUP: NavGroup = {
  id: "inventory",
  label: "Inventory",
  icon: Package,
  children: [
    { href: "/inventory", label: "Overview" },
    { href: "/inventory/raw-materials", label: "Raw Materials", newHref: "/inventory/raw-materials?new=1" },
    { href: "/inventory/products", label: "Products", newHref: "/inventory/products?new=1" },
    { href: "/inventory/adjustments", label: "Adjustments" },
    { href: "/inventory/warehouses", label: "Warehouses" },
    { href: "/inventory/stock-transfer", label: "Stock Transfer" },
  ],
};

export const PURCHASES_GROUP: NavGroup = {
  id: "purchases",
  label: "Purchases",
  icon: Truck,
  children: [
    { href: "/purchases/vendors", label: "Vendors", newHref: "/purchases/vendors?new=1" },
    { href: "/purchases/orders", label: "Purchase Orders", newHref: "/purchases/orders/new" },
    { href: "/purchases/bills", label: "Bills", newHref: "/purchases/bills/new" },
    { href: "/purchases/payments", label: "Payments Made" },
    { href: "/purchases/vendor-credits", label: "Vendor Credits" },
  ],
};

/** Single link, not a group — tailors need this visible too, so it's rendered outside the restricted-only block. */
export const MANUFACTURING_NAV_ITEM: NavFlatItem = { href: "/manufacturing", label: "Manufacturing", icon: Factory, newHref: "/manufacturing/new" };

/** Admin/Manager only — gated on user.perms.useChatbot in nav-content.tsx, not a role-restriction list. */
export const COPILOT_NAV_ITEM: NavFlatItem = { href: "/copilot", label: "AI Copilot", icon: Sparkles };

/** Gated on user.perms.usePOS in nav-content.tsx. */
export const POS_NAV_ITEM: NavFlatItem = { href: "/pos", label: "POS", icon: ScanBarcode };

/** Sales Targets: one sidebar entry, tabs inside (Today | Leads | Targets). Gated on perms.accessTargets + the "targets" module in nav-content.tsx. */
export const TARGETS_NAV_ITEM: NavFlatItem = { href: "/targets", label: "Targets", icon: Target };

/** Also lives under Reports (nested), but surfaced here too as a top-level shortcut since it's
 *  cross-module and used often. Gated on user.perms.viewReports in nav-content.tsx. */
export const PAYMENTS_RECEIVED_NAV_ITEM: NavFlatItem = { href: "/reports/payments-received", label: "Payments Received", icon: WalletDuotoneIcon };

export const EMPLOYEES_GROUP: NavGroup = {
  id: "employees",
  label: "Employees",
  icon: UserCog,
  children: [
    { href: "/employees", label: "All Employees", newHref: "/employees/new" },
    { href: "/employees/attendance", label: "Attendance" },
    { href: "/employees/leave", label: "Leave" },
    { href: "/employees/payroll", label: "Payroll" },
    { href: "/employees/advances", label: "Advances" },
    { href: "/settings/attendance-payroll", label: "Attendance & Payroll Settings" },
    { href: "/settings/leave-policy", label: "Leave Policy" },
    { href: "/settings/users", label: "Users & Roles" },
  ],
};

export const SALES_GROUP: NavGroup = {
  id: "sales",
  label: "Product Sales",
  icon: ShoppingCart,
  children: [
    { href: "/sales/quotations", label: "Quotations", newHref: "/sales/quotations/new" },
    { href: "/sales/invoices", label: "Invoices", newHref: "/sales/invoices/new" },
    { href: "/sales/recurring-invoices", label: "Recurring Invoices", newHref: "/sales/recurring-invoices/new" },
    { href: "/sales/payments", label: "Payments Received" },
  ],
};

export const EXPENSES_GROUP: NavGroup = {
  id: "expenses",
  label: "Expenses",
  icon: WalletDuotoneIcon,
  indexHref: "/expenses",
  children: [
    { href: "/expenses", label: "All Expenses", newHref: "/expenses/new" },
    { href: "/expenses/categories", label: "Categories" },
  ],
};

export const SECONDARY_NAV: NavFlatItem[] = [
  { href: "/activity-log", label: "Activity Log", icon: History, restricted: true },
  { href: "/cost-estimator", label: "Cost Estimator", icon: Calculator, restricted: true, newHref: "/cost-estimator/new" },
];

export const SETTINGS_GROUP: NavGroup = {
  id: "settings",
  label: "Settings",
  icon: Settings,
  children: [
    { href: "/settings/personalize", label: "Personalize" },
    { href: "/settings/whatsapp", label: "WhatsApp" },
    { href: "/settings/loyalty", label: "Loyalty" },
    { href: "/settings/invoice-terms", label: "Invoice Terms" },
    { href: "/settings/invoice-template", label: "Invoice Template" },
    { href: "/settings/stitching-order-template", label: "Stitching Order Template" },
    { href: "/settings/price-lists", label: "Price Lists" },
    { href: "/settings/lead-stages", label: "Lead Stage Names" },
    { href: "/settings/lead-types", label: "Lead Types" },
    { href: "/settings/lead-templates", label: "Lead WhatsApp Messages" },
    { href: "/settings/lead-sequences", label: "Follow-up Plans" },
    { href: "/settings/enquiry-link", label: "Enquiry Link & QR" },
    { href: "/settings/copilot", label: "AI Copilot" },
    { href: "/settings/ai-assist", label: "AI Helpers" },
    { href: "/settings/shop-links", label: "UPI Payments" },
    { href: "/settings/navigation", label: "Sidebar Navigation" },
    { href: "/settings/module-licensing", label: "Module Licensing" },
    { href: "/settings/signup-requests", label: "Signup Requests" },
    { href: "/settings/admin-console", label: "Admin Console" },
  ],
};

/** The policy/config leaves living under Employees — everyone with manageEmployees can see
 *  Attendance/Leave/Payroll data, but the specific settings pages each need their own
 *  permission (the pages themselves also enforce this via SettingsGuard). Payroll settings are
 *  financial, so they ride on managePayroll rather than manageEmployees; Users & Roles edits the
 *  permission system itself, so it rides on manageUsers specifically (previously hardcoded to
 *  isAdmin, which made the manageUsers toggle meaningless for this one page). */
export function employeesLeafVisible(href: string, perms: { manageEmployees: boolean; managePayroll: boolean; manageUsers: boolean }): boolean {
  if (href === "/settings/attendance-payroll") return perms.managePayroll;
  if (href === "/settings/leave-policy") return perms.manageEmployees;
  if (href === "/settings/users") return perms.manageUsers;
  return true;
}

/** Sub-sections shown under the Personalize/WhatsApp sidebar leaves while that page is open —
 *  both pages merge several long settings sections onto one page (see their own file comments),
 *  so jumping straight to one from the sidebar instead of scrolling past the rest. Each `id`
 *  must match the matching MobileSection's `id` prop on that page (an anchor target, not a route
 *  — clicking one of these just scrolls the current/newly-loaded page to that section). */
export const SETTINGS_PAGE_SECTIONS: Record<string, { id: string; label: string }[]> = {
  "/settings/personalize": [
    { id: "company-profile", label: "Company Profile" },
    { id: "account", label: "Account" },
    { id: "appearance", label: "Appearance" },
    { id: "document-numbering", label: "Document Numbering" },
  ],
  "/settings/whatsapp": [
    { id: "sales-templates", label: "Sales WhatsApp templates" },
    { id: "stitching-templates", label: "Stitching order WhatsApp templates" },
    { id: "recommendations", label: "Product recommendation messages" },
    { id: "proactive-sends", label: "Proactive sends" },
    { id: "send-log", label: "Send log" },
  ],
};

/** Per-section Settings gating, mirroring the old app's rules. Module Licensing/Signup
 *  Requests/Admin Console are platform-owner-only — invisible to every shop's own admin,
 *  including the "admin" role. AI Copilot holds a live Gemini API key, so it's a deliberate
 *  exception kept admin-only rather than permission-toggleable, same as the WhatsApp Cloud API
 *  credentials page (not in this nav list, gated separately) — both hold secrets, not business
 *  configuration. Personalize merges Shop Profile/Account/Appearance/Document Numbering onto one
 *  page, so it stays visible to everyone the same way Account did — the page itself hides the
 *  admin/manager-only sections inline. */
export function settingsLeafVisible(
  href: string,
  isAdmin: boolean,
  canManageShop: boolean,
  isSuperAdmin: boolean,
  perms: { manageWhatsappSettings: boolean; manageLoyaltySettings: boolean; manageDocumentTemplates: boolean; managePriceLists: boolean; manageNavigationSettings: boolean; manageTargets: boolean }
): boolean {
  if (href === "/settings/module-licensing" || href === "/settings/signup-requests" || href === "/settings/admin-console") return isSuperAdmin;
  if (href === "/settings/copilot" || href === "/settings/ai-assist" || href === "/settings/shop-links") return isAdmin;
  if (href === "/settings/whatsapp") return perms.manageWhatsappSettings;
  if (href === "/settings/loyalty") return perms.manageLoyaltySettings;
  if (href === "/settings/invoice-terms" || href === "/settings/invoice-template" || href === "/settings/stitching-order-template") return perms.manageDocumentTemplates;
  if (href === "/settings/price-lists") return perms.managePriceLists;
  if (href === "/settings/navigation") return perms.manageNavigationSettings;
  if (href === "/settings/lead-stages" || href === "/settings/lead-types" || href === "/settings/lead-templates" || href === "/settings/lead-sequences" || href === "/settings/enquiry-link") return perms.manageTargets;
  return true; // /settings/personalize and /settings/account — everyone (canManageShop kept as a param for callers/backward compat)
}

/** Bottom tab bar on mobile for admin/manager (unrestricted) logins — sits left of the centre
 *  "+"; MOBILE_TABS_ADMIN_RIGHT sits right of it. Support/WhatsApp and AI Copilot are NOT here
 *  for this role — they live in the hamburger side drawer instead (NavContent), since an
 *  admin/manager already has a full set of nav destinations competing for the bar's limited
 *  space. */
export const MOBILE_TABS_ADMIN_LEFT: NavFlatItem[] = [
  { href: "/dashboard", label: "Home", icon: HouseDuotoneIcon },
  { href: "/orders?view=list", label: "Orders", icon: ClipboardTextDuotoneIcon },
  { href: "/orders?view=board", label: "Board", icon: SquaresFourDuotoneIcon },
];

export const MOBILE_TABS_ADMIN_RIGHT: NavFlatItem[] = [
  { href: "/crm", label: "Clients", icon: UsersThreeDuotoneIcon },
  { href: "/sales/invoices", label: "Invoices", icon: ReceiptDuotoneIcon },
  { href: "/reports", label: "Reports", icon: ChartBarDuotoneIcon },
];

/** Backfill candidates for the right side of the admin/manager bottom tab bar — tried in order
 *  whenever Invoices/Reports get filtered out by permissions (see MobileTabBarInner), so the
 *  right side always ends up with the same item count as the fixed 3-item left side (Home/
 *  Orders/Board) instead of drifting the centre "+" button off-centre. Account and Settings have
 *  no permission gate (everyone reaches their own account/settings in some form), so there's
 *  always enough here to pad back up to 3 regardless of which other permissions are missing. */
export const MOBILE_TABS_ADMIN_RIGHT_BACKFILL: NavFlatItem[] = [
  { href: "/expenses", label: "Expenses", icon: WalletDuotoneIcon },
  { href: "/employees", label: "Employees", icon: UserCog },
  { href: "/settings/personalize", label: "Account", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Bottom tab bar on mobile for tailor/sales (restricted) logins — day-to-day work is just
 *  Orders/Board, so Support and Copilot (rendered separately in MobileTabBar, not part of this
 *  list) fill the space admin/manager instead spends on Clients/Invoices/Reports. */
export const MOBILE_TABS_RESTRICTED_LEFT: NavFlatItem[] = [
  { href: "/orders?view=list", label: "Orders", icon: ClipboardTextDuotoneIcon },
  { href: "/orders?view=board", label: "Board", icon: SquaresFourDuotoneIcon },
];

/** Restricted role's right-side pairs with Support 1:1 — "My Attendance" fills the second slot
 *  whenever Copilot isn't available (no useChatbot permission or the copilot module is off), so
 *  the right side always has 2 items to match the 2-item left side (Orders/Board). */
export const MOBILE_TABS_RESTRICTED_FALLBACK: NavFlatItem = { href: "/employees/my-attendance", label: "Attendance", icon: CalendarCheck };
