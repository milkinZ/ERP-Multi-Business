"use client";

import React from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PreferenceSwitches } from "@/components/layout/preference-switches";
import { usePreferences } from "@/providers/preferences-provider";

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
        className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8"
      >
        <Link href="/" className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary)] text-xs font-bold tracking-wide text-[var(--primary-foreground)]">
            N
          </span>
          <span className="text-sm font-semibold tracking-tight text-[var(--foreground)]">
            NuraERP
          </span>
        </Link>
        <div className="order-3 flex w-full items-center justify-center gap-5 sm:order-none sm:w-auto sm:gap-6">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-[var(--muted-foreground)] transition hover:text-[var(--foreground)]"
            >
              {t(link.label)}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2">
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
          <p className="font-semibold text-[var(--foreground)]">NuraERP</p>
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
