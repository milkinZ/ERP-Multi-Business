"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { translateText } from "@/lib/i18n";
import type { Locale, TranslationValues } from "@/lib/i18n";

export type ThemePreference = "system" | "light" | "dark";

type PreferencesContextValue = {
  locale: Locale;
  theme: ThemePreference;
  resolvedTheme: "light" | "dark";
  persistenceError: boolean;
  setLocale: (locale: Locale) => void;
  setTheme: (theme: ThemePreference) => void;
  toggleLocale: () => void;
  toggleTheme: () => void;
  t: (text: string, values?: TranslationValues) => string;
};

const localeStorageKey = "nuraerp-locale";
const themeStorageKey = "nuraerp-theme";

const PreferencesContext = createContext<PreferencesContextValue>({
  locale: "id",
  theme: "system",
  resolvedTheme: "light",
  persistenceError: false,
  setLocale: () => undefined,
  setTheme: () => undefined,
  toggleLocale: () => undefined,
  toggleTheme: () => undefined,
  t: (text, values) => translateText(text, "id", values),
});

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("id");
  const [theme, setThemeState] = useState<ThemePreference>("system");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");
  const [persistenceError, setPersistenceError] = useState(false);

  const setLocale = useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale);
    try {
      window.localStorage.setItem(localeStorageKey, nextLocale);
      setPersistenceError(false);
    } catch {
      setPersistenceError(true);
    }
  }, []);

  const setTheme = useCallback((nextTheme: ThemePreference) => {
    setThemeState(nextTheme);
    try {
      window.localStorage.setItem(themeStorageKey, nextTheme);
      setPersistenceError(false);
    } catch {
      setPersistenceError(true);
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "id" ? "en" : "id");
  }, [locale, setLocale]);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setTheme]);

  useLayoutEffect(() => {
    try {
      const savedLocale = window.localStorage.getItem(localeStorageKey);
      const savedTheme = window.localStorage.getItem(themeStorageKey);
      if (savedLocale === "id" || savedLocale === "en") {
        setLocaleState(savedLocale);
      }
      if (savedTheme === "system" || savedTheme === "light" || savedTheme === "dark") {
        setThemeState(savedTheme);
      }
    } catch {
      setPersistenceError(true);
    }
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const systemTheme = window.matchMedia?.("(prefers-color-scheme: dark)");
    const applyPreferences = () => {
      const resolved = theme === "system"
        ? systemTheme?.matches ? "dark" : "light"
        : theme;
      setResolvedTheme(resolved);
      root.lang = locale;
      root.dataset.theme = theme;
      root.style.colorScheme = resolved;
      document
        .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
        ?.setAttribute("content", resolved === "dark" ? "#0b1424" : "#f3f6fb");
    };

    applyPreferences();
    systemTheme?.addEventListener("change", applyPreferences);
    return () => systemTheme?.removeEventListener("change", applyPreferences);
  }, [locale, theme]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      locale,
      theme,
      resolvedTheme,
      persistenceError,
      setLocale,
      setTheme,
      toggleLocale,
      toggleTheme,
      t: (text, values) => translateText(text, locale, values),
    }),
    [
      locale,
      theme,
      resolvedTheme,
      persistenceError,
      setLocale,
      setTheme,
      toggleLocale,
      toggleTheme,
    ],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
