"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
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
    <div className="mx-auto flex min-h-dvh max-w-6xl items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className="grid w-full overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[1.05fr_0.95fr]">
        <div className="hidden bg-[var(--primary-soft)] p-8 text-foreground lg:flex lg:flex-col lg:justify-between xl:p-10">
          <div>
            <h1 className="max-w-[18ch] text-4xl font-semibold tracking-tight">
              {t("Kelola aktivitas bisnis dari satu workspace.")}
            </h1>
          </div>
          <dl className="divide-y divide-border">
            <div className="py-4 first:pt-0">
              <dt className="font-semibold">
                {t("Workspace operasional terhubung")}
              </dt>
              <dd className="mt-1 text-sm leading-6 text-muted-foreground">
                {t("Hubungkan pekerjaan penjualan, persediaan, dan keuangan dalam alur kerja yang lebih jelas.")}
              </dd>
            </div>
            <div className="py-4 last:pb-0">
              <dt className="font-semibold">{t("Konteks bisnis terjaga")}</dt>
              <dd className="mt-1 text-sm leading-6 text-muted-foreground">
                {t("Gunakan outlet aktif, peran, dan izin agar tim bekerja sesuai tanggung jawabnya.")}
              </dd>
            </div>
          </dl>
        </div>

        <div className="p-6 sm:p-9 lg:p-10">
          <div className="mx-auto max-w-md">
            <div className="mb-5 flex justify-end">
              <PreferenceSwitches />
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-foreground">
              {t("Masuk ke NuraERP")}
            </h2>
            <p className="mt-2 text-pretty text-sm text-muted-foreground">
              {t("Masuk menggunakan akun bisnis Anda. Akses workspace mengikuti peran dan izin yang diberikan.")}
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
                    className="mt-1 block text-xs text-destructive"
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
                    className="mt-1 block text-xs text-destructive"
                  >
                    {t(errors.password.message ?? "")}
                  </span>
                )}
              </label>

              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                className="mt-2 w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? t("Sedang masuk…") : t("Sign in")}
              </Button>
            </form>
            <p className="mt-6 text-center text-sm text-muted-foreground">
              {t("Bisnis baru?")}{" "}
              <Link
                href="/register"
                className="font-semibold text-primary hover:underline"
              >
                {t("Buat workspace")}
              </Link>
            </p>
            {/* <p className="mt-3 text-center text-sm text-muted-foreground">
              Operator?{" "}
              <Link
                href="/platform/login"
                className="font-semibold text-primary hover:underline"
              >
                Masuk melalui SSO
              </Link>
            </p> */}
          </div>
        </div>
      </div>
    </div>
  );
}
