"use client";

import React from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import type {
  ModuleTopbarNavigationItem,
  ModuleTopbarNavigationLink,
  ModuleTopbarNavigationMenu,
} from "@/components/navigation/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePreferences } from "@/providers/preferences-provider";

export function ModuleTopbarNavigation({
  label,
  items,
  pathname,
}: {
  label: string;
  items: readonly ModuleTopbarNavigationItem[];
  pathname: string;
}) {
  const { t } = usePreferences();
  if (!items.length) return null;

  const links = items.flatMap((item) =>
    item.type === "link" ? [item.link] : [],
  );
  const menus = items.flatMap((item) =>
    item.type === "menu" ? [item.menu] : [],
  );

  const isPathActive = (href: string) =>
    pathname === href || pathname === href.split("#")[0];
  const activeLink = links.find((link) => isPathActive(link.href));

  const topbarItemClassName = (isActive: boolean) =>
    `inline-flex h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
      isActive ? "text-primary" : "text-[var(--foreground)]"
    }`;

  const renderMenuLinks = (menu: ModuleTopbarNavigationMenu) =>
    menu.links.map((link) => (
      <DropdownMenuItem key={link.href} asChild>
        <Link
          href={link.href}
          aria-current={isPathActive(link.href) ? "page" : undefined}
        >
          {t(link.label)}
        </Link>
      </DropdownMenuItem>
    ));

  const renderMobileLink = (link: ModuleTopbarNavigationLink) => (
    <DropdownMenuItem key={link.href} asChild>
      <Link
        href={link.href}
        aria-current={isPathActive(link.href) ? "page" : undefined}
      >
        {t(link.label)}
      </Link>
    </DropdownMenuItem>
  );

  return (
    <nav aria-label={`${t(label)} ${t("module navigation")}`} className="block min-w-0 flex-1">
      <div className="hidden h-full min-w-0 lg:flex">
        <div className="flex min-w-0 flex-1 items-center overflow-x-auto px-2">
          <div className="mx-auto flex w-max items-center gap-2">
            {items.map((item) => {
              if (item.type === "link") {
                const { link } = item;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={isPathActive(link.href) ? "page" : undefined}
                    className={`hover:cursor-pointer ${topbarItemClassName(isPathActive(link.href))}`}
                  >
                    {t(link.label)}
                  </Link>
                );
              }

              const { menu } = item;
              const isActive = menu.links.some((link) =>
                isPathActive(link.href),
              );
              return (
                <DropdownMenu key={menu.label}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={`${topbarItemClassName(isActive)} gap-1.5`}
                    >
                      {t(menu.label)}
                      <ChevronDown aria-hidden="true" size={14} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    {renderMenuLinks(menu)}
                  </DropdownMenuContent>
                </DropdownMenu>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex min-w-0 items-center lg:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger
            type="button"
            aria-label={`${t(activeLink?.label ?? label)} navigation`}
            className="inline-flex h-11 min-w-0 max-w-[60vw] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            <span className="truncate">{t(activeLink?.label ?? label)}</span>
            <ChevronDown aria-hidden="true" size={14} className="shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[70vh] w-56 overflow-y-auto">
              {links.map(renderMobileLink)}
              {menus.map((menu) => (
                <div key={menu.label}>
                  <DropdownMenuSeparator />
                  <p className="px-3 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--muted-foreground)]">
                    {t(menu.label)}
                  </p>
                  {renderMenuLinks(menu)}
                </div>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}
