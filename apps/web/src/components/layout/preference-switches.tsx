"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { usePreferences } from "@/providers/preferences-provider";

export function PreferenceSwitches() {
  const {
    locale,
    resolvedTheme,
    persistenceError,
    toggleLocale,
    toggleTheme,
    t,
  } = usePreferences();

  return (
    <div className="flex shrink-0 items-center gap-1" role="group" aria-label={t("Display preferences")}>
      <button
        type="button"
        onClick={toggleLocale}
        aria-label={t(locale === "id" ? "Switch to English" : "Switch to Indonesian")}
        title={t(locale === "id" ? "Switch to English" : "Switch to Indonesian")}
        className="inline-flex h-10 min-w-10 items-center justify-center rounded-lg border border-[var(--border)] px-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        {locale.toUpperCase()}
      </button>
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={t(resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme")}
        title={t(resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme")}
        aria-pressed={resolvedTheme === "dark"}
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        {resolvedTheme === "dark" ? (
          <Sun aria-hidden="true" size={16} />
        ) : (
          <Moon aria-hidden="true" size={16} />
        )}
      </button>
      {persistenceError ? (
        <span role="status" className="sr-only">
          {t("Preferences could not be saved in this browser.")}
        </span>
      ) : null}
    </div>
  );
}
