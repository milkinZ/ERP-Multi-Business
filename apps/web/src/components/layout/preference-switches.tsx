"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { usePreferences } from "@/providers/preferences-provider";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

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
    <TooltipProvider delayDuration={300}>
      <div className="flex shrink-0 items-center gap-1" role="group" aria-label={t("Display preferences")}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={t(locale === "id" ? "Switch to English" : "Switch to Indonesian")}
              className="inline-flex h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border)] px-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              {locale.toUpperCase()}
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {t(locale === "id" ? "Switch to English" : "Switch to Indonesian")}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t(resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme")}
              aria-pressed={resolvedTheme === "dark"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              {resolvedTheme === "dark" ? (
                <Sun aria-hidden="true" size={16} />
              ) : (
                <Moon aria-hidden="true" size={16} />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {t(resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme")}
          </TooltipContent>
        </Tooltip>
        {persistenceError ? (
          <span role="status" className="sr-only">
            {t("Preferences could not be saved in this browser.")}
          </span>
        ) : null}
      </div>
    </TooltipProvider>
  );
}
