import type { Metadata, Viewport } from "next";
import React from "react";
import type { ReactNode } from "react";
import "./globals.css";
import { QueryProvider } from "@/providers/query-provider";
import { PreferencesProvider } from "@/providers/preferences-provider";
import { AuthProvider } from "@/components/auth/auth-provider";

export const metadata: Metadata = {
  title: "NuraERP",
  description:
    "Satu workspace untuk mengelola penjualan, persediaan, pembelian, keuangan, dan operasional bisnis.",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: "#f6f8fb",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id" data-theme="system">
      <body>
        <QueryProvider>
          <PreferencesProvider>
            <AuthProvider>{children}</AuthProvider>
          </PreferencesProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
