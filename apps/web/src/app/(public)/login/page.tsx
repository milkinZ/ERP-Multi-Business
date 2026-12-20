"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  ArrowRight,
  Boxes,
  ChartNoAxesCombined,
  LoaderCircle,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PreferenceSwitches } from "@/components/layout/preference-switches";
import { apiRequest } from "@/lib/api/client";
import { usePreferences } from "@/providers/preferences-provider";
import { useAuthStore } from "@/stores/auth.store";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { t } = usePreferences();
  const setAccessToken = useAuthStore((state) => state.setAccessToken);
  const status = useAuthStore((state) => state.status);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/app/dashboard");
    }
  }, [router, status]);

  async function submit(values: LoginValues) {
    setError(null);

    try {
      const result = await apiRequest<{ accessToken: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });

      setAccessToken(result.accessToken);
      useAuthStore.getState().setStatus("authenticated");
      await useAuthStore.getState().hydrate();
      router.push("/app/dashboard");
    } catch (cause) {
      setError(t(cause instanceof Error ? cause.message : "Unable to sign in"));
    }
  }

  return (
    <main className="min-h-dvh bg-[var(--background)]">
      <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.08fr)_minmax(28rem,0.92fr)]">
        <section className="relative hidden min-h-dvh flex-col justify-between overflow-hidden bg-[#0B1F44] px-10 py-9 text-white lg:flex xl:px-16 xl:py-12">
          <Link
            href="/"
            className="relative z-10 inline-flex w-fit items-center gap-3"
          >
            <Image
              src="/assets/nuraerp-app-icon.svg"
              alt=""
              aria-hidden="true"
              width={48}
              height={48}
              priority
              className="h-12 w-12 rounded-2xl"
            />
            <span>
              <span className="block text-lg font-semibold tracking-tight">
                NuraERP
              </span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-[#B8C6DC]">
                Business workspace
              </span>
            </span>
          </Link>

          <div className="relative z-10 max-w-2xl py-12">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#D7E2F2]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#14B8A6]" />
              {t("Operations workspace").toUpperCase()}
            </span>
            <h1 className="mt-6 max-w-[15ch] text-balance text-4xl font-semibold leading-[1.12] tracking-[-0.035em] xl:text-5xl">
              {t("All your operations, moving in a clearer direction.")}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-[#C3D0E2]">
              {t("Connect daily work across products, orders, stock, teams, and outlets.")}
            </p>
            <ul className="mt-9 grid max-w-xl grid-cols-2 gap-3">
              {[
                { label: "Sales & orders", icon: ShoppingBag },
                { label: "Inventory", icon: Boxes },
                { label: "Business insights", icon: ChartNoAxesCombined },
                { label: "Role-based access", icon: ShieldCheck },
              ].map(({ label, icon: Icon }) => (
                <li
                  key={label}
                  className="flex min-h-14 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-sm font-medium text-[#E4EBF5]"
                >
                  <Icon
                    aria-hidden="true"
                    size={17}
                    className="shrink-0 text-[#9BBDFF]"
                  />
                  {t(label)}
                </li>
              ))}
            </ul>
          </div>

          <p className="relative z-10 text-xs text-[#9FB0C9]">
            {t("Managed access for every business and team.")}
          </p>
          <div
            aria-hidden="true"
            className="absolute -bottom-36 -right-32 h-[28rem] w-[28rem] rounded-full border border-white/[0.06]"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-24 -right-20 h-[22rem] w-[22rem] rounded-full border border-white/[0.08]"
          />
        </section>

        <section className="flex min-h-dvh flex-col px-5 py-5 sm:px-8 lg:px-12 xl:px-16">
          <div className="flex items-center justify-between gap-4">
            <Link href="/" className="inline-flex items-center gap-2.5 lg:hidden">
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
            <span className="hidden lg:block" />
            <PreferenceSwitches />
          </div>

          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary">
              {t("Welcome back")}
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-foreground sm:text-[2.1rem]">
              {t("Sign in to NuraERP")}
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {t("Sign in with your business account. Workspace access follows assigned roles and permissions.")}
            </p>

            <form onSubmit={handleSubmit(submit)} className="mt-8 space-y-5">
              <label className="block text-sm font-medium text-foreground">
                {t("Email")}
                <Input
                  {...register("email")}
                  id="email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  className="mt-2"
                />
                {errors.email && (
                  <span
                    id="email-error"
                    role="alert"
                    className="mt-1.5 block text-xs text-destructive"
                  >
                    {t(errors.email.message ?? "")}
                  </span>
                )}
              </label>

              <label className="block text-sm font-medium text-foreground">
                {t("Password")}
                <Input
                  {...register("password")}
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password ? "password-error" : undefined
                  }
                  className="mt-2"
                />
                {errors.password && (
                  <span
                    id="password-error"
                    role="alert"
                    className="mt-1.5 block text-xs text-destructive"
                  >
                    {t(errors.password.message ?? "")}
                  </span>
                )}
              </label>

              {error && (
                <p
                  role="alert"
                  aria-live="polite"
                  className="rounded-lg border border-[var(--danger)]/25 bg-[var(--danger-soft)] px-3.5 py-3 text-sm text-[var(--danger)]"
                >
                  {error}
                </p>
              )}

              <Button
                type="submit"
                className="mt-2 w-full gap-2"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <LoaderCircle
                      aria-hidden="true"
                      size={16}
                      className="animate-spin"
                    />
                    {t("Sedang masuk…")}
                  </>
                ) : (
                  <>
                    {t("Sign in")}
                    <ArrowRight aria-hidden="true" size={16} />
                  </>
                )}
              </Button>
            </form>

            <p className="mt-7 text-center text-sm text-muted-foreground">
              {t("New business?")}{" "}
              <Link
                href="/register"
                className="font-semibold text-primary hover:underline"
              >
                {t("Create a workspace")}
              </Link>
            </p>
            <p className="mt-3 text-center text-sm text-muted-foreground">
              {t("Operator?")}{" "}
              <Link
                href="/platform/login"
                className="font-semibold text-primary hover:underline"
              >
                {t("Sign in with SSO")}
              </Link>
            </p>
          </div>

          <p className="pb-2 text-center text-xs text-muted-foreground">
            {t("Secure access for your business workspace.")}
          </p>
        </section>
      </div>
    </main>
  );
}
