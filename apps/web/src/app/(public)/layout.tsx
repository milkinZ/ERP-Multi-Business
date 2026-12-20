"use client";

import type { ReactNode } from "react";
import React from "react";
import { usePathname } from "next/navigation";
import { PreferenceSwitches } from "@/components/layout/preference-switches";

export default function PublicLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const pageOwnsPreferences =
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/platform/login" ||
    pathname.startsWith("/pricing") ||
    pathname.startsWith("/products") ||
    pathname.startsWith("/docs");

  return (
    <div className="relative min-h-dvh bg-[var(--background)]">
      {!pageOwnsPreferences ? (
        <div className="absolute right-4 top-4 z-50">
          <PreferenceSwitches />
        </div>
      ) : null}
      {children}
    </div>
  );
}
