"use client";

import React from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Menu } from "lucide-react";
import { PreferenceSwitches } from "@/components/layout/preference-switches";
import { usePreferences } from "@/providers/preferences-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const links = [
  { href: "/products", label: "Produk" },
  { href: "/pricing", label: "Harga" },
  { href: "/docs", label: "Dokumentasi" },
];

export function PublicHeader() {
  const { t } = usePreferences();

  return (
    <header className="shrink-0 border-b border-[var(--border)] bg-[var(--panel)]/90">
      <nav
        aria-label={t("Main navigation")}
        className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:gap-3 sm:px-8"
      >
        <Link
          href="/"
          aria-label="NuraERP"
          className="flex min-h-11 items-center gap-2.5"
        >
          <Image
            src="/assets/nuraerp-app-icon.svg"
            alt=""
            aria-hidden="true"
            width={40}
            height={40}
            priority
            className="h-9 w-9 rounded-xl"
          />
          <span className="hidden text-base font-semibold tracking-tight text-[var(--foreground)] sm:inline">
            NuraERP
          </span>
        </Link>
        <div className="hidden items-center justify-center gap-6 sm:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="min-h-11 py-3 text-sm font-medium text-[var(--muted-foreground)] transition-colors duration-150 hover:text-[var(--foreground)]"
            >
              {t(link.label)}
            </Link>
          ))}
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          <PreferenceSwitches />
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[var(--foreground)] transition hover:bg-[var(--muted)]"
          >
            {t("Sign in")}
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-sm font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 sm:px-4"
          >
            {t("Get started")}
            <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </div>
        <div className="flex items-center gap-1 sm:hidden">
          <PreferenceSwitches />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t("Open navigation")}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                <Menu aria-hidden="true" size={18} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {links.map((link) => (
                <DropdownMenuItem key={link.href} asChild>
                  <Link href={link.href}>{t(link.label)}</Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/login">{t("Sign in")}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/register" className="font-semibold text-[var(--primary)]">
                  {t("Get started")}
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>
    </header>
  );
}

export function PublicFooter() {
  const { t } = usePreferences();

  return (
    <footer className="border-t border-[var(--border)] bg-[var(--panel)]">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-7 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <Link
            href="/"
            className="flex items-center gap-2.5 font-semibold text-[var(--foreground)]"
          >
            <Image
              src="/assets/nuraerp-app-icon.svg"
              alt=""
              aria-hidden="true"
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg"
            />
            NuraERP
          </Link>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            {t("Business operations in one workspace.")}
          </p>
        </div>
        <nav aria-label={t("Footer navigation")} className="flex flex-wrap gap-5">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-[var(--muted-foreground)] transition hover:text-[var(--foreground)]"
            >
              {t(link.label)}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

export function PublicPageShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-[var(--background)]">
      <PublicHeader />
      <div className="independent-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        {children}
        <PublicFooter />
      </div>
    </main>
  );
}
