"use client";

import type { ReactNode } from "react";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import {
  navigationFor,
  moduleTopbarNavigationFor,
  type ModuleTopbarNavigationItem,
  type Surface,
} from "@/components/navigation/navigation";
import { ModuleTopbarNavigation } from "@/components/navigation/module-topbar-navigation";
import { PreferenceSwitches } from "@/components/layout/preference-switches";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getNotifications,
  getUnreadCount,
  markNotificationAsRead,
  notificationKeys,
  type NotificationRecord,
} from "@/features/erp/notifications/api/queries";
import { getSubscriptionFeatureEntitlements } from "@/features/erp/billing/api/queries";
import {
  apiRequest,
  getCsrfToken,
  getPlatformCsrfToken,
} from "@/lib/api/client";
import {
  getAccessibleOutlets,
  getSession,
  switchActiveOutlet,
} from "@/lib/auth/session";
import { useAuthStore } from "@/stores/auth.store";
import { canAccessPlatform, hasPermission } from "@/lib/permissions";
import { usePreferences } from "@/providers/preferences-provider";

export function AppShell({
  surface,
  children,
}: {
  surface: Surface;
  children: ReactNode;
}) {
  const isPlatform = surface === "platform";
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { locale, t } = usePreferences();
  const clear = useAuthStore((state) => state.clear);
  const setAccessToken = useAuthStore((state) => state.setAccessToken);
  const setSession = useAuthStore((state) => state.setSession);
  const accessToken = useAuthStore((state) => state.accessToken);
  const tenantId = useAuthStore((state) => state.session?.tenantId);
  const session = useAuthStore((state) => state.session);
  const featureEntitlementsQuery = useQuery({
    queryKey: tenantId
      ? ["subscriptions", tenantId, "feature-entitlements"]
      : ["subscriptions", "unauthenticated", "feature-entitlements"],
    queryFn: () => getSubscriptionFeatureEntitlements(accessToken as string),
    enabled: Boolean(!isPlatform && accessToken && tenantId),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const items = navigationFor(
    surface,
    featureEntitlementsQuery.data?.featureModules ?? [],
  ).filter(
    (item) =>
      (!item.permission || hasPermission(session, item.permission)) &&
      (!item.featureModule ||
        featureEntitlementsQuery.data?.featureModules.includes(
          item.featureModule,
        )),
  );
  const groups = [...new Set(items.map((item) => item.group))];
  const activeItem = items.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const moduleTopbarNavigation = activeItem
    ? moduleTopbarNavigationFor(surface, pathname)
    : { items: [] };
  const moduleTopbarItems =
    moduleTopbarNavigation.items.flatMap<ModuleTopbarNavigationItem>((item) => {
      if (item.type === "link") {
        const { permissions } = item.link;
        return !permissions ||
          permissions.every((permission) => hasPermission(session, permission))
          ? [item]
          : [];
      }

      const links = item.menu.links.filter(
        (link) =>
          !link.permissions ||
          link.permissions.every((permission) =>
            hasPermission(session, permission),
          ),
      );
      return links.length ? [{ ...item, menu: { ...item.menu, links } }] : [];
    });
  const hasModuleTopbarMenus = moduleTopbarItems.some(
    (item) => item.type === "menu",
  );
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [outletError, setOutletError] = useState<string | null>(null);
  const [switchingOutlet, setSwitchingOutlet] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarTooltip, setSidebarTooltip] = useState<{
    id: string;
    label: string;
    top: number;
  } | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const unreadQuery = useQuery({
    queryKey:
      tenantId && !isPlatform
        ? notificationKeys.unread(tenantId)
        : ["notifications", "skip"],
    queryFn: () => getUnreadCount(accessToken as string),
    enabled: Boolean(!isPlatform && accessToken && tenantId),
    staleTime: 30_000,
  });
  const notificationsQuery = useQuery({
    queryKey:
      tenantId && !isPlatform
        ? notificationKeys.all(tenantId)
        : ["notifications", "skip", "list"],
    queryFn: () => getNotifications(accessToken as string),
    enabled: Boolean(
      notificationOpen && !isPlatform && accessToken && tenantId,
    ),
    staleTime: 30_000,
  });
  const readNotificationMutation = useMutation({
    mutationFn: (notificationId: string) => {
      if (!accessToken) throw new Error("Authentication required");
      return markNotificationAsRead(accessToken, notificationId);
    },
    retry: 0,
    onSuccess: async () => {
      if (!tenantId) return;
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: notificationKeys.all(tenantId),
        }),
        queryClient.invalidateQueries({
          queryKey: notificationKeys.unread(tenantId),
        }),
      ]);
    },
  });
  const accessibleOutletsQuery = useQuery({
    queryKey: tenantId
      ? ["auth", tenantId, "accessible-outlets"]
      : ["auth", "outlets", "skip"],
    queryFn: () => getAccessibleOutlets(accessToken as string),
    enabled: Boolean(!isPlatform && accessToken && tenantId),
    staleTime: 60_000,
  });

  const unreadCount = unreadQuery.data?.unreadCount ?? 0;
  const previewNotifications = (notificationsQuery.data ?? []).slice(0, 6);

  useEffect(() => {
    if (!mobileSidebarOpen) return;

    const sidebar = document.getElementById("app-sidebar");
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const getFocusableElements = () =>
      Array.from(
        sidebar?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.getClientRects().length > 0);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileSidebarOpen(false);
        return;
      }

      if (event.key !== "Tab") return;
      const focusable = getFocusableElements();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const desktopBreakpoint = window.matchMedia("(min-width: 64rem)");
    const handleBreakpointChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileSidebarOpen(false);
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    desktopBreakpoint.addEventListener("change", handleBreakpointChange);
    getFocusableElements()[0]?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      desktopBreakpoint.removeEventListener("change", handleBreakpointChange);
      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected &&
        previousFocus.getClientRects().length
      ) {
        previousFocus.focus();
      }
    };
  }, [mobileSidebarOpen]);

  async function handleSignOut() {
    setSignOutError(null);
    try {
      const csrfToken = isPlatform
        ? await getPlatformCsrfToken()
        : await getCsrfToken();
      await apiRequest(isPlatform ? "/auth/platform/logout" : "/auth/logout", {
        method: "POST",
        body: JSON.stringify({ csrfToken }),
        headers: { "x-csrf-token": csrfToken },
      });
      clear();
      queryClient.clear();
      router.push(isPlatform ? "/platform/login" : "/login");
    } catch (cause) {
      setSignOutError(
        cause instanceof Error ? cause.message : "Unable to sign out",
      );
    }
  }

  async function handleOutletChange(outletId: string) {
    if (!accessToken || !outletId || switchingOutlet) return;
    setOutletError(null);
    setSwitchingOutlet(true);
    try {
      const csrfToken = await getCsrfToken();
      const result = await switchActiveOutlet(accessToken, outletId, csrfToken);
      const nextSession = await getSession(result.accessToken);
      if (nextSession.scope !== "tenant") {
        throw new Error("The outlet switch did not return a tenant session");
      }
      setAccessToken(result.accessToken);
      setSession(nextSession);
      queryClient.clear();
      router.refresh();
    } catch (cause) {
      setOutletError(
        cause instanceof Error ? cause.message : "Unable to switch outlet",
      );
    } finally {
      setSwitchingOutlet(false);
    }
  }

  const accessibleOutlets = accessibleOutletsQuery.data ?? [];
  const renderNavigationItem = (item: (typeof items)[number]) => {
    const Icon = item.icon;
    const label = t(item.label);
    const tooltipId = `sidebar-tooltip-${item.href.replace(/[^a-z0-9]+/gi, "-")}`;
    const isActive =
      pathname === item.href || pathname.startsWith(`${item.href}/`);
    const isNotificationsItem = item.href === "/app/notifications";
    const showUnreadBadge =
      !isPlatform && isNotificationsItem && unreadCount > 0;

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => {
          setMobileSidebarOpen(false);
          setSidebarTooltip(null);
        }}
        onMouseEnter={(event) => {
          if (!sidebarCollapsed || window.innerWidth < 1024) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          setSidebarTooltip({
            id: tooltipId,
            label,
            top: bounds.top + bounds.height / 2,
          });
        }}
        onMouseLeave={() =>
          setSidebarTooltip((current) =>
            current?.id === tooltipId ? null : current,
          )
        }
        onFocus={(event) => {
          if (!sidebarCollapsed || window.innerWidth < 1024) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          setSidebarTooltip({
            id: tooltipId,
            label,
            top: bounds.top + bounds.height / 2,
          });
        }}
        onBlur={() =>
          setSidebarTooltip((current) =>
            current?.id === tooltipId ? null : current,
          )
        }
        aria-current={isActive ? "page" : undefined}
        aria-label={sidebarCollapsed ? label : undefined}
        aria-describedby={
          sidebarTooltip?.id === tooltipId ? tooltipId : undefined
        }
        className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
          isActive
            ? "bg-[var(--primary-soft)] text-[var(--primary)]"
            : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
        } ${sidebarCollapsed ? "lg:justify-center lg:px-2" : ""}`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Icon aria-hidden="true" size={16} className="shrink-0 opacity-80" />
          <span className={`truncate ${sidebarCollapsed ? "lg:hidden" : ""}`}>
            {label}
          </span>
        </span>
        {showUnreadBadge ? (
          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--warning-soft)] px-1.5 py-0.5 text-xs font-bold text-[var(--warning)]">
            {unreadCount}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <Dialog open={notificationOpen} onOpenChange={setNotificationOpen}>
      <a
        href="#main-content"
        className="sr-only z-[100] rounded-md bg-background px-4 py-2 text-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t("Skip to main content")}
      </a>
      <div className="min-h-dvh bg-[var(--background)] lg:fixed lg:inset-0 lg:flex lg:h-dvh lg:overflow-hidden">
      {mobileSidebarOpen ? (
        <button
          type="button"
          aria-label={t("Close sidebar")}
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      ) : null}
      <aside
        id="app-sidebar"
        aria-label={t(isPlatform ? "Platform sidebar" : "ERP sidebar")}
        role={mobileSidebarOpen ? "dialog" : undefined}
        aria-modal={mobileSidebarOpen ? true : undefined}
        className={`app-sidebar ${mobileSidebarOpen ? "fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(20rem,85vw)] flex-col overflow-hidden shadow-2xl" : "hidden"} min-w-0 border-r border-[var(--border)] bg-[var(--panel)] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:shrink-0 lg:flex-col lg:overflow-visible ${
          sidebarCollapsed ? "lg:w-[var(--layout-sidebar-collapsed)]" : "lg:w-[var(--layout-sidebar-width)]"
        } lg:transition-[width] lg:duration-200 lg:ease-in-out ${isPlatform ? "lg:border-t-2 lg:border-t-[var(--platform)]" : ""}`}
      >
        <div
          className={`shrink-0 px-4 py-4 sm:px-6 lg:py-6 ${sidebarCollapsed ? "lg:px-2" : ""}`}
        >
          <div className="flex items-center justify-between gap-3">
            <Link
              href={isPlatform ? "/platform/dashboard" : "/app/dashboard"}
              aria-label={isPlatform ? "NuraERP Platform" : "NuraERP"}
              className={`flex min-w-0 items-center gap-3 ${sidebarCollapsed ? "lg:mx-auto" : ""}`}
            >
              <Image
                src="/assets/nuraerp-app-icon.svg"
                alt=""
                aria-hidden="true"
                width={40}
                height={40}
                priority
                className="h-10 w-10 shrink-0 rounded-xl"
              />
              <span
                className={`truncate text-base font-semibold tracking-tight text-[var(--foreground)] ${sidebarCollapsed ? "lg:hidden" : ""}`}
              >
                {isPlatform ? "Platform" : "NuraERP"}
              </span>
            </Link>
            <div className="hidden items-center gap-2 lg:flex">
              {!sidebarCollapsed ? (
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
                  {isPlatform ? t("Control plane") : "ERP"}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label={t("Close sidebar")}
                className="rounded-lg p-2 text-[var(--muted-foreground)] transition hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>
          </div>

          {!sidebarCollapsed ? (
            <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] p-3 lg:mt-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--foreground)]">
                  {t(isPlatform ? "Platform administration" : "Your business")}
                </span>
                <span
                  className={`rounded-full px-2 py-1 text-xs font-semibold ${isPlatform ? "bg-[var(--platform-soft)] text-[var(--platform)]" : "bg-[var(--primary-soft)] text-[var(--primary)]"}`}
                >
                  {session?.role ?? (isPlatform ? "Operator" : "Team member")}
                </span>
              </div>
              {!isPlatform ? (
                <div className="mt-2">
                  <label className="block text-xs font-medium text-[var(--muted-foreground)]">
                    {t("Location")}
                    {accessibleOutletsQuery.isError ? (
                      <div
                        role="alert"
                        className="mt-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs text-destructive">
                          {t("Unable to load outlet access.")}
                        </span>
                        <button
                          type="button"
                          onClick={() => void accessibleOutletsQuery.refetch()}
                          disabled={accessibleOutletsQuery.isFetching}
                          className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)] disabled:opacity-50"
                        >
                          {t("Retry")}
                        </button>
                      </div>
                    ) : accessibleOutlets.length > 1 ? (
                      <select
                        aria-label="Active outlet"
                        value={session?.outletId ?? ""}
                        disabled={switchingOutlet}
                        onChange={(event) =>
                          void handleOutletChange(event.target.value)
                        }
                        className="mt-1.5 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 text-xs font-medium text-[var(--foreground)] disabled:opacity-60"
                      >
                        <option value="" disabled>
                          {t("Select an outlet")}
                        </option>
                        {accessibleOutlets.map((outlet) => (
                          <option key={outlet.id} value={outlet.id}>
                            {outlet.name}
                          </option>
                        ))}
                      </select>
                    ) : accessibleOutlets.length === 1 ? (
                      <span className="mt-1.5 block truncate text-xs font-medium text-[var(--foreground)]">
                        {accessibleOutlets[0]?.name}
                      </span>
                    ) : accessibleOutletsQuery.isPending ? (
                      <span className="mt-1.5 block text-xs font-normal">
                        {t("Loading…")}
                      </span>
                    ) : (
                      <span className="mt-1.5 block text-xs font-normal">
                        {t("No outlet assigned")}
                      </span>
                    )}
                  </label>
                  {switchingOutlet ? (
                    <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
                      {t("Switching outlet…")}
                    </p>
                  ) : null}
                  {outletError ? (
                    <p role="alert" className="mt-1.5 text-xs text-destructive">
                      {outletError}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => {
            setSidebarTooltip(null);
            setSidebarCollapsed((collapsed) => !collapsed);
          }}
          aria-label={t(sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar")}
          aria-controls="app-sidebar"
          aria-describedby="sidebar-toggle-tooltip"
          aria-expanded={!sidebarCollapsed}
          className="group absolute right-0 top-1/2 z-40 hidden h-10 w-8 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border border-border bg-muted text-foreground shadow-sm transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring lg:flex"
        >
          {sidebarCollapsed ? (
            <ChevronRight aria-hidden="true" size={16} />
          ) : (
            <ChevronLeft aria-hidden="true" size={16} />
          )}
          <span
            id="sidebar-toggle-tooltip"
            role="tooltip"
            className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            {t(sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar")}
          </span>
        </button>

        <nav
          aria-label={t(surface === "erp" ? "ERP navigation" : "Platform navigation")}
          className={`independent-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3 ${mobileSidebarOpen ? "block" : "hidden"} lg:block`}
        >
          {!isPlatform && featureEntitlementsQuery.isError ? (
            <div
              role="alert"
              className="col-span-full flex items-center justify-between gap-2 px-3 py-2"
            >
              <p className="text-xs text-destructive">
                {t("Module access could not be loaded.")}
              </p>
              <button
                type="button"
                onClick={() => void featureEntitlementsQuery.refetch()}
                disabled={featureEntitlementsQuery.isFetching}
                className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)] disabled:opacity-50"
              >
                {t("Retry")}
              </button>
            </div>
          ) : null}
          {!isPlatform && featureEntitlementsQuery.isPending ? (
            <p
              role="status"
              className="col-span-full px-3 py-2 text-xs text-[var(--muted-foreground)]"
            >
              {t("Loading purchased modules…")}
            </p>
          ) : null}
          {groups.map((group) => (
            <section
              key=              {t(group)}
              className={`mb-4 ${sidebarCollapsed ? "border-b border-[var(--border)] pb-3 last:mb-0 last:border-b-0" : ""}`}
            >
              {!sidebarCollapsed ? (
                <h2 className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
                  {t(group)}
                </h2>
              ) : null}
              <div className="space-y-0.5">
                {items
                  .filter((item) => item.group === group)
                  .map(renderNavigationItem)}
              </div>
            </section>
          ))}
        </nav>

        {sidebarCollapsed && sidebarTooltip ? (
          <div
            id={sidebarTooltip.id}
            role="tooltip"
            className="pointer-events-none fixed left-[5.5rem] z-[60] hidden -translate-y-1/2 whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] opacity-100 shadow-md lg:block"
            style={{ top: sidebarTooltip.top }}
          >
            {sidebarTooltip.label}
          </div>
        ) : null}

        <div
          className={`flex shrink-0 flex-wrap items-center gap-2 border-t border-[var(--border)] px-4 py-2.5 text-xs text-[var(--muted-foreground)] sm:px-6 lg:mt-auto lg:py-4 ${sidebarCollapsed ? "lg:flex-col lg:px-2" : ""}`}
        >
          <button
            type="button"
            onClick={() => {
              setSidebarTooltip(null);
              void handleSignOut();
            }}
            onMouseEnter={(event) => {
              if (!sidebarCollapsed || window.innerWidth < 1024) return;
              const bounds = event.currentTarget.getBoundingClientRect();
              setSidebarTooltip({
                id: "sidebar-tooltip-sign-out",
                label: t("Sign out"),
                top: bounds.top + bounds.height / 2,
              });
            }}
            onMouseLeave={() =>
              setSidebarTooltip((current) =>
                current?.id === "sidebar-tooltip-sign-out" ? null : current,
              )
            }
            onFocus={(event) => {
              if (!sidebarCollapsed || window.innerWidth < 1024) return;
              const bounds = event.currentTarget.getBoundingClientRect();
              setSidebarTooltip({
                id: "sidebar-tooltip-sign-out",
                label: t("Sign out"),
                top: bounds.top + bounds.height / 2,
              });
            }}
            onBlur={() =>
              setSidebarTooltip((current) =>
                current?.id === "sidebar-tooltip-sign-out" ? null : current,
              )
            }
            aria-label={sidebarCollapsed ? t("Sign out") : undefined}
            aria-describedby={
              sidebarTooltip?.id === "sidebar-tooltip-sign-out"
                ? "sidebar-tooltip-sign-out"
                : undefined
            }
            className="inline-flex hover:cursor-pointer items-center gap-2 rounded-lg px-2 py-2 transition hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
          >
            <LogOut size={14} />
            {!sidebarCollapsed ? t("Sign out") : null}
          </button>
          {signOutError ? (
            <p role="alert" className="basis-full text-xs text-destructive">
              {t(signOutError)}
            </p>
          ) : null}
          {isPlatform ? (
            <Link
              href="/app/dashboard"
              className="inline-flex items-center gap-2 rounded-lg px-2 py-2 transition hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
            >
              <ArrowLeft size={14} />
              {!sidebarCollapsed ? "ERP" : null}
            </Link>
          ) : (
            canAccessPlatform(session) && (
              <Link
                href="/platform/dashboard"
                className="inline-flex items-center gap-2 rounded-lg px-2 py-2 transition hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              >
                <ArrowLeft size={14} />
                {!sidebarCollapsed ? t("Platform") : null}
              </Link>
            )
          )}
        </div>
      </aside>

      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 lg:flex lg:h-dvh lg:min-h-0 lg:flex-col lg:overflow-hidden">
        <header className="sticky top-0 z-30 flex h-[var(--layout-header-height)] items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--panel)] px-4 sm:px-7 lg:shrink-0 lg:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label={t("Open navigation")}
              aria-controls="app-sidebar"
              aria-expanded={mobileSidebarOpen}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--muted-foreground)] transition hover:bg-[var(--muted)] hover:text-[var(--foreground)] lg:hidden"
            >
              <Menu aria-hidden="true" size={18} />
            </button>
            <span
              className={`truncate text-sm font-semibold text-[var(--foreground)] ${moduleTopbarItems.length ? "hidden lg:inline" : ""}`}
            >
              {t(activeItem?.label ?? (isPlatform ? "Platform" : "Workspace"))}
            </span>
            {session?.role && !hasModuleTopbarMenus ? (
              <span
                className={`hidden rounded-full bg-[var(--muted)] px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)] ${moduleTopbarItems.length ? "lg:inline-flex" : "sm:inline-flex"}`}
              >
                {session.role}
              </span>
            ) : null}
          </div>
          <ModuleTopbarNavigation
            label={t(activeItem?.label ?? "Module")}
            items={moduleTopbarItems}
            pathname={pathname}
          />
          <div className="flex shrink-0 items-center gap-2">
            <PreferenceSwitches />
            {!isPlatform ? (
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DialogTrigger asChild>
                      <button
                        type="button"
                        aria-label={`${t("Notifications")}${unreadCount ? `, ${unreadCount} ${t("unread")}` : ""}`}
                        className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                      >
                        <Bell aria-hidden="true" size={18} />
                        {unreadCount > 0 ? (
                          <span className="absolute right-1 top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--warning-soft)] px-1 text-xs font-bold leading-4 text-[var(--warning)]">
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        ) : null}
                      </button>
                    </DialogTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t("Notifications")}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={t("Open profile menu")}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border)] px-2.5 text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                    <CircleUserRound aria-hidden="true" size={17} />
                  </span>
                  <span className="hidden max-w-32 truncate text-xs font-medium sm:inline">
                    {session?.role ?? t("My profile")}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    size={14}
                    className="hidden text-[var(--muted-foreground)] sm:block"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="border-b border-border px-3 py-2">
                  <p className="text-sm font-semibold text-foreground">
                    {t(isPlatform ? "Platform account" : "Business account")}
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    ID: {session?.userId ?? "—"}
                  </p>
                </div>
                {isPlatform || hasPermission(session, "user.read") ? (
                  <DropdownMenuItem asChild>
                    <Link
                      href={
                        isPlatform
                          ? "/platform/settings"
                          : `/app/users/${session?.userId ?? ""}`
                      }
                    >
                      <CircleUserRound aria-hidden="true" size={15} />
                      {t("My profile")}
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={() => void handleSignOut()}>
                  <LogOut aria-hidden="true" size={15} />
                  {t("Sign out")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <div className="independent-scroll min-h-0 flex-1 px-4 py-5 sm:px-7 sm:py-7 lg:overflow-x-hidden lg:overflow-y-auto lg:px-9 lg:py-8">
          <div className="mx-auto max-w-[var(--layout-content-max)]">
            {children}
          </div>
        </div>
      </main>
      {!isPlatform ? (
        <DialogContent className="max-w-lg overflow-hidden">
            <DialogHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <DialogTitle>{t("Notifications")}</DialogTitle>
                <DialogDescription className="mt-1">
                  {unreadCount
                    ? `${unreadCount} ${t("unread")}`
                    : t("You're all caught up")}
                </DialogDescription>
              </div>
              <DialogClose asChild>
                <button
                  type="button"
                  aria-label={t("Close notifications")}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X aria-hidden="true" size={17} />
                </button>
              </DialogClose>
            </DialogHeader>
            <div className="max-h-[55vh] overflow-y-auto">
              {notificationsQuery.isPending ? (
                <p
                  role="status"
                  className="px-5 py-8 text-center text-sm text-[var(--muted-foreground)]"
                >
                  {t("Loading notifications…")}
                </p>
              ) : notificationsQuery.isError ? (
                <div role="alert" className="px-5 py-8 text-center">
                  <p className="text-sm text-destructive">
                    {t("Notifications could not be loaded.")}
                  </p>
                  <button
                    type="button"
                    onClick={() => void notificationsQuery.refetch()}
                    disabled={notificationsQuery.isFetching}
                    className="mt-3 min-h-11 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--muted)] disabled:opacity-50"
                  >
                    {t("Retry")}
                  </button>
                </div>
              ) : previewNotifications.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-[var(--muted-foreground)]">
                  {t("No notifications yet.")}
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {previewNotifications.map(
                    (notification: NotificationRecord) => (
                      <li
                        key={notification.id}
                        className="flex gap-3 px-5 py-4"
                      >
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.readAt ? "bg-[var(--border)]" : "bg-[var(--primary)]"}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[var(--foreground)]">
                            {notification.title || notification.type}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--muted-foreground)]">
                            {notification.message || t("You have a new update.")}
                          </p>
                          <p className="mt-2 text-xs text-[var(--muted-foreground)]">
                            {new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(notification.createdAt))}
                          </p>
                        </div>
                        {!notification.readAt ? (
                          <button
                            type="button"
                            disabled={readNotificationMutation.isPending}
                            onClick={() =>
                              readNotificationMutation.mutate(notification.id)
                            }
                            className="min-h-11 shrink-0 self-center rounded-md px-2 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)] disabled:opacity-50"
                          >
                            {t("Mark read")}
                          </button>
                        ) : null}
                      </li>
                    ),
                  )}
                </ul>
              )}
              {readNotificationMutation.isError ? (
                <p role="alert" className="px-5 pb-3 text-xs text-destructive">
                  {t("This notification could not be marked as read.")}
                </p>
              ) : null}
            </div>
            <div className="border-t border-[var(--border)] p-3">
              <Link
                href="/app/notifications"
                onClick={() => setNotificationOpen(false)}
                className="block rounded-lg px-3 py-2 text-center text-sm font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)]"
              >
                {t("View all notifications")}
              </Link>
            </div>
        </DialogContent>
      ) : null}
      </div>
    </Dialog>
  );
}
