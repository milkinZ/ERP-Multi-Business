"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";

import { Button } from "@/components/ui/button";
import { PreferenceSwitches } from "@/components/layout/preference-switches";
import { startPlatformLogin } from "@/lib/api/client";
import { usePreferences } from "@/providers/preferences-provider";

export default function PlatformLoginPage() {
  const { t } = usePreferences();

  return (
    <main className="flex min-h-dvh flex-col bg-[var(--background)] px-5 py-5 sm:px-8">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2.5">
          <Image
            src="/assets/nuraerp-app-icon.svg"
            alt=""
            aria-hidden="true"
            width={40}
            height={40}
            priority
            className="h-10 w-10 rounded-xl"
          />
          <span className="font-semibold tracking-tight text-foreground">
            NuraERP
          </span>
        </Link>
        <PreferenceSwitches />
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center py-10">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-[0.85fr_1.15fr]">
          <section className="hidden flex-col justify-between bg-[#0B1F44] p-9 text-white lg:flex xl:p-12">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9BBDFF]">
                {t("Platform control plane")}
              </p>
              <h1 className="mt-5 max-w-[14ch] text-3xl font-semibold leading-tight tracking-[-0.03em] xl:text-4xl">
                {t("Manage the NuraERP platform with confidence.")}
              </h1>
              <p className="mt-4 max-w-sm text-sm leading-6 text-[#C3D0E2]">
                {t("Continue with your provisioned organization identity. Platform access requires your identity provider to verify MFA.")}
              </p>
            </div>
            <p className="text-xs text-[#9FB0C9]">
              {t("Platform access is separate from business workspaces.")}
            </p>
          </section>
          <section className="p-6 sm:p-9 lg:p-12">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary lg:hidden">
              {t("Platform control plane")}
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {t("Administrator sign in")}
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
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
      </div>
    </main>
  );
}
