import type { Metadata, Viewport } from "next";
import React from "react";
import type { ReactNode } from "react";
import "./globals.css";
import { QueryProvider } from "@/providers/query-provider";
import { PreferencesProvider } from "@/providers/preferences-provider";
import { ToastProvider } from "@/providers/toast-provider";
import { AuthProvider } from "@/components/auth/auth-provider";

export const metadata: Metadata = {
  title: "NuraERP",
  description:
    "Satu workspace untuk mengelola penjualan, persediaan, pembelian, keuangan, dan operasional bisnis.",
  icons: {
    icon: "/assets/nuraerp-app-icon.svg",
  },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: "#f3f6fb",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id" data-theme="system">
      <body>
        <QueryProvider>
          <PreferencesProvider>
            <AuthProvider>
              <ToastProvider>{children}</ToastProvider>
            </AuthProvider>
          </PreferencesProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
