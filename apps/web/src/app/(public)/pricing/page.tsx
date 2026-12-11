"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, CircleHelp } from "lucide-react";

import { PublicPageShell } from "@/components/public/public-site";
import { apiRequest } from "@/lib/api/client";

type PublicPlan = {
  id: string;
  type: string;
  name: string;
  priceCents: number;
  maxOutlets: number | null;
  maxUsers: number | null;
  maxMonthlyOrders: number | null;
  modules: Array<{
    key: string;
    name: string;
    description: string | null;
  }>;
};

function formatPrice(amount: number) {
  return amount === 0
    ? "Gratis"
    : new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(amount);
}

function usageLimit(value: number | null, label: string) {
  return value === null ? `${label} tanpa batas` : `Hingga ${value} ${label}`;
}

export default function PricingPage() {
  const plansQuery = useQuery({
    queryKey: ["public", "tenant-registration-plans"],
    queryFn: () => apiRequest<PublicPlan[]>("/auth/tenant-registration/plans"),
    staleTime: 5 * 60_000,
  });

  return (
    <PublicPageShell>
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-5xl">
            Harga dan modul, tanpa tebakan.
          </h1>
          <p className="mt-3 text-sm font-medium text-[var(--muted-foreground)]">
            Paket yang mengikuti kebutuhan bisnis
          </p>
          <p className="mx-auto mt-3 max-w-prose text-pretty text-base leading-7 text-[var(--muted-foreground)]">
            Bandingkan harga, batas penggunaan, dan modul dari paket yang
            tersedia saat ini. Informasi ditampilkan langsung dari konfigurasi
            pendaftaran.
          </p>
        </div>

        {plansQuery.isPending ? (
          <div
            role="status"
            className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            <span className="sr-only">Memuat paket yang tersedia</span>
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="h-80 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--panel)]"
              />
            ))}
          </div>
        ) : null}

        {plansQuery.isError ? (
          <section
            role="alert"
            className="mx-auto mt-10 max-w-2xl rounded-xl border border-[var(--danger)]/30 bg-[var(--panel)] p-6 text-center"
          >
            <p className="font-semibold text-[var(--foreground)]">
              Paket belum dapat dimuat
            </p>
            <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
              Informasi harga dari layanan pendaftaran sedang tidak tersedia.
              Coba muat ulang, atau kunjungi kembali beberapa saat lagi.
            </p>
            <button
              type="button"
              onClick={() => void plansQuery.refetch()}
              className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] px-4 text-sm font-medium text-[var(--foreground)] transition hover:bg-[var(--muted)]"
            >
              Coba lagi
            </button>
          </section>
        ) : null}

        {plansQuery.isSuccess && plansQuery.data.length === 0 ? (
          <section className="mx-auto mt-10 max-w-2xl rounded-xl border border-dashed border-[var(--border)] bg-[var(--panel)] p-7 text-center">
            <p className="font-semibold text-[var(--foreground)]">
              Belum ada paket yang tersedia
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Silakan hubungi tim Anda untuk mengetahui langkah berikutnya.
            </p>
          </section>
        ) : null}

        {plansQuery.isSuccess && plansQuery.data.length > 0 ? (
          <div className="mt-10 grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plansQuery.data.map((plan) => (
              <article
                key={plan.id}
                className={`flex h-full flex-col rounded-xl border bg-[var(--panel)] p-5 sm:p-6 ${
                  plan.type === "BUSINESS"
                    ? "border-[var(--primary)]"
                    : "border-[var(--border)]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[var(--muted-foreground)]">
                      Paket {plan.type.toLowerCase()}
                    </p>
                    <h2 className="mt-1 text-xl font-semibold text-[var(--foreground)]">
                      {plan.name}
                    </h2>
                  </div>
                  {plan.type === "BUSINESS" ? (
                    <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)]">
                      Bisnis
                    </span>
                  ) : null}
                </div>
                <p className="mt-5 text-3xl font-semibold tracking-tight text-[var(--foreground)]">
                  {formatPrice(plan.priceCents)}
                  <span className="ml-1 text-sm font-normal text-[var(--muted-foreground)]">
                    / bulan
                  </span>
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-[var(--border)] pt-5 text-sm text-[var(--muted-foreground)]">
                  {[
                    usageLimit(plan.maxOutlets, "outlet"),
                    usageLimit(plan.maxUsers, "pengguna"),
                    usageLimit(plan.maxMonthlyOrders, "pesanan per bulan"),
                  ].map((limit) => (
                    <li key={limit} className="flex items-start gap-2">
                      <Check
                        aria-hidden="true"
                        size={16}
                        className="mt-0.5 shrink-0 text-[var(--success)]"
                      />
                      <span>{limit}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-5 flex-1 border-t border-[var(--border)] pt-5">
                  <h3 className="text-xs font-semibold text-[var(--foreground)]">
                    Modul yang termasuk
                  </h3>
                  {plan.modules.length ? (
                    <ul className="mt-3 space-y-3">
                      {plan.modules.map((module) => (
                        <li key={module.key}>
                          <p className="text-sm font-medium text-[var(--foreground)]">
                            {module.name}
                          </p>
                          {module.description ? (
                            <p className="mt-0.5 text-xs leading-5 text-[var(--muted-foreground)]">
                              {module.description}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-[var(--muted-foreground)]">
                      Paket ini belum mencantumkan modul tambahan.
                    </p>
                  )}
                </div>

                <Link
                  href="/register"
                  className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] transition hover:opacity-90"
                >
                  Pilih paket
                  <ArrowRight aria-hidden="true" size={16} />
                </Link>
              </article>
            ))}
          </div>
        ) : null}

        <section className="mx-auto mt-12 max-w-3xl rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <CircleHelp
              aria-hidden="true"
              size={19}
              className="mt-0.5 shrink-0 text-[var(--primary)]"
            />
            <div>
              <h2 className="font-semibold text-[var(--foreground)]">
                Bagaimana pendaftaran bekerja?
              </h2>
              <p className="mt-2 max-w-prose text-pretty text-sm leading-6 text-[var(--muted-foreground)]">
                Pilih paket yang tersedia, isi informasi bisnis dan email
                pemilik, lalu konfirmasi melalui tautan verifikasi yang dikirim
                ke email. Anda dapat meninjau modul dan batas paket sebelum
                melanjutkan.
              </p>
              <Link
                href="/docs"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)] hover:underline"
              >
                Baca panduan memulai
                <ArrowRight aria-hidden="true" size={15} />
              </Link>
            </div>
          </div>
        </section>
      </section>
    </PublicPageShell>
  );
}
