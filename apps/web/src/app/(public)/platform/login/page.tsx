"use client";

import React from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { startPlatformLogin } from "@/lib/api/client";
import { usePreferences } from "@/providers/preferences-provider";

export default function PlatformLoginPage() {
  const { t } = usePreferences();

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
      <section className="w-full max-w-xl rounded-xl border border-border bg-card p-6 sm:p-10">
        <Link
          href="/"
          className="text-sm font-semibold text-primary"
        >
          NuraERP
        </Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">
          {t("Administrator sign in")}
        </h1>
        <p className="mt-2 text-sm font-medium text-primary">
          {t("Platform control plane")}
        </p>
        <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
          {t("Continue with your provisioned organization identity. Platform access requires your identity provider to verify MFA.")}
        </p>
        <Button
          type="button"
          className="mt-8 w-full"
          onClick={startPlatformLogin}
        >
          {t("Continue with organization SSO")}
        </Button>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {t("Need tenant access?")}{" "}
          <Link
            href="/login"
            className="font-semibold text-primary hover:underline"
          >
            {t("Tenant sign in")}
          </Link>
        </p>
      </section>
    </div>
  );
}
