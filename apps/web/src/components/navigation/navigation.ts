import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bell,
  Boxes,
  Building2,
  ClipboardList,
  CreditCard,
  FileClock,
  FileText,
  Gauge,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  Shield,
  ShoppingBag,
  Store,
  Truck,
  Users,
  Wallet,
  Warehouse,
  Workflow,
} from "lucide-react";

export type Surface = "platform" | "erp";
export type NavigationGroup =
  | "Overview"
  | "Sales & service"
  | "Inventory"
  | "Procurement"
  | "Finance"
  | "People & access"
  | "Platform operations"
  | "Governance";

export type NavigationItem = {
  label: string;
  href: string;
  group: NavigationGroup;
  icon: LucideIcon;
  permission?: string;
  featureModule?: string;
};

export type ModuleTopbarNavigationLink = {
  label: string;
  href: string;
  permissions?: readonly string[];
};

export type ModuleTopbarNavigationMenu = {
  label: string;
  links: readonly ModuleTopbarNavigationLink[];
};

export type ModuleTopbarNavigationItem =
  | { type: "link"; link: ModuleTopbarNavigationLink }
  | { type: "menu"; menu: ModuleTopbarNavigationMenu };

type ModuleTopbarNavigationConfig = {
  routePrefix: string;
  items: readonly ModuleTopbarNavigationItem[];
};

const erpModuleTopbarNavigation: readonly ModuleTopbarNavigationConfig[] = [
  {
    routePrefix: "/app/purchase-orders",
    items: [
      {
        type: "link",
        link: {
          label: "Purchase Orders",
          href: "/app/purchase-orders",
          permissions: ["purchase_order.read"],
        },
      },
      {
        type: "link",
        link: {
          label: "Purchase price variance",
          href: "/app/purchase-orders/price-variance",
          permissions: ["purchase_order.read"],
        },
      },
    ],
  },
  {
    routePrefix: "/app/inventory",
    items: [
      {
        type: "link",
        link: {
          label: "Inventory items",
          href: "/app/inventory",
          permissions: ["inventory.read"],
        },
      },
      {
        type: "link",
        link: {
          label: "Movement History",
          href: "/app/inventory/activity",
          permissions: ["inventory.read"],
        },
      },
      {
        type: "link",
        link: {
          label: "Warehouse transfers",
          href: "/app/inventory/transfers",
          permissions: ["inventory.read"],
        },
      },
    ],
  },
];

export function moduleTopbarNavigationFor(
  surface: Surface,
  pathname: string,
): Pick<ModuleTopbarNavigationConfig, "items"> {
  if (surface !== "erp") return { items: [] };
  return (
    erpModuleTopbarNavigation.find(
      ({ routePrefix }) =>
        pathname === routePrefix || pathname.startsWith(`${routePrefix}/`),
    ) ?? { items: [] }
  );
}

const platformNavigation: NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/platform/dashboard",
    group: "Overview",
    icon: LayoutDashboard,
  },
  {
    label: "Tenants",
    href: "/platform/tenants",
    group: "Platform operations",
    icon: Building2,
  },
  {
    label: "Plans & modules",
    href: "/platform/plans",
    group: "Platform operations",
    icon: Boxes,
    permission: "super-admin.read",
  },
  {
    label: "Subscriptions",
    href: "/platform/subscriptions",
    group: "Platform operations",
    icon: Workflow,
  },
  {
    label: "Billing",
    href: "/platform/billing",
    group: "Platform operations",
    icon: ReceiptText,
  },
  {
    label: "Observability",
    href: "/platform/observability",
    group: "Platform operations",
    icon: Activity,
  },
  {
    label: "Workers",
    href: "/platform/workers",
    group: "Platform operations",
    icon: Workflow,
  },
  {
    label: "Jobs",
    href: "/platform/jobs",
    group: "Platform operations",
    icon: ClipboardList,
  },
  {
    label: "Audit logs",
    href: "/platform/audit-logs",
    group: "Governance",
    icon: FileClock,
  },
  {
    label: "Settings",
    href: "/platform/settings",
    group: "Governance",
    icon: Settings,
  },
];

const erpNavigation: NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/app/dashboard",
    group: "Overview",
    icon: Gauge,
  },
  {
    label: "Products",
    href: "/app/products",
    group: "Sales & service",
    icon: Package,
  },
  {
    label: "Orders",
    href: "/app/orders",
    group: "Sales & service",
    icon: ShoppingBag,
  },
  {
    label: "Kitchen",
    href: "/app/kitchen",
    group: "Sales & service",
    icon: ClipboardList,
  },
  {
    label: "Inventory",
    href: "/app/inventory",
    group: "Inventory",
    icon: Boxes,
    featureModule: "INVENTORY",
  },
  {
    label: "Recipes",
    href: "/app/recipes",
    group: "Inventory",
    icon: FileText,
    featureModule: "INVENTORY",
  },
  {
    label: "Warehouses",
    href: "/app/warehouses",
    group: "Inventory",
    icon: Warehouse,
    featureModule: "INVENTORY",
  },
  {
    label: "Suppliers",
    href: "/app/suppliers",
    group: "Procurement",
    icon: Truck,
    featureModule: "PROCUREMENT",
  },
  {
    label: "Purchase orders",
    href: "/app/purchase-orders",
    group: "Procurement",
    icon: ClipboardList,
    featureModule: "PROCUREMENT",
  },
  {
    label: "Finance",
    href: "/app/finance",
    group: "Finance",
    icon: Wallet,
    permission: "finance.read",
    featureModule: "FINANCE",
  },
  {
    label: "Payments",
    href: "/app/payments",
    group: "Finance",
    icon: CreditCard,
  },
  {
    label: "Billing",
    href: "/app/billing",
    group: "Finance",
    icon: ReceiptText,
  },
  {
    label: "Subscriptions",
    href: "/app/subscriptions",
    group: "Finance",
    icon: Workflow,
  },
  {
    label: "Users",
    href: "/app/users",
    group: "People & access",
    icon: Users,
  },
  {
    label: "Roles",
    href: "/app/roles",
    group: "People & access",
    icon: Shield,
  },
  {
    label: "Notifications",
    href: "/app/notifications",
    group: "Governance",
    icon: Bell,
  },
  {
    label: "Audit logs",
    href: "/app/audit-logs",
    group: "Governance",
    icon: FileClock,
    permission: "audit-log.read",
  },
  {
    label: "Outlets",
    href: "/app/outlets",
    group: "Governance",
    icon: Store,
  },
  {
    label: "Settings",
    href: "/app/settings",
    group: "Governance",
    icon: Settings,
  },
];

export function navigationFor(
  surface: Surface,
  featureModules?: readonly string[],
) {
  const items = surface === "platform" ? platformNavigation : erpNavigation;
  if (surface === "platform" || featureModules === undefined) return items;
  const entitledModules = new Set(featureModules);
  return items.filter(
    (item) => !item.featureModule || entitledModules.has(item.featureModule),
  );
}
