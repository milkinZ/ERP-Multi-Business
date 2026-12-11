"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  ChartNoAxesCombined,
  Check,
  ClipboardCheck,
  LockKeyhole,
  Layers3,
  ListChecks,
  ShoppingBag,
  Store,
} from "lucide-react";
import { PublicPageShell } from "@/components/public/public-site";
import { usePreferences } from "@/providers/preferences-provider";

const benefits = [
  {
    icon: ShoppingBag,
    title: "Operasional dalam satu alur",
    description:
      "Hubungkan produk, pesanan, dan aktivitas layanan agar tim memiliki gambaran kerja yang lebih konsisten.",
  },
  {
    icon: Boxes,
    title: "Persediaan lebih tertata",
    description:
      "Kelola stok, bahan, gudang, supplier, dan pembelian sesuai modul yang aktif di bisnis Anda.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Informasi untuk mengambil langkah",
    description:
      "Gunakan ringkasan operasional dan analitik untuk memahami kondisi bisnis dari data yang tercatat.",
  },
];

const highlights = [
  "Modul mengikuti kebutuhan dan paket bisnis",
  "Akses tim mengikuti peran dan izin",
  "Konteks outlet yang lebih terarah",
];

const customerOutcomes = [
  {
    icon: Layers3,
    title: "Workspace bisnis yang siap digunakan",
    description:
      "Kelola katalog, pesanan, outlet, serta pekerjaan harian di satu ruang kerja.",
  },
  {
    icon: ListChecks,
    title: "Modul yang relevan untuk tim",
    description:
      "Pilih cakupan persediaan, pembelian, keuangan, dan analitik sesuai paket yang tersedia.",
  },
  {
    icon: LockKeyhole,
    title: "Akses berdasarkan tanggung jawab",
    description:
      "Atur pengguna dan peran agar setiap anggota tim melihat kemampuan yang sesuai dengan izinnya.",
  },
  {
    icon: ClipboardCheck,
    title: "Catatan operasional yang tertata",
    description:
      "Ikuti status, aktivitas, notifikasi, dan riwayat yang tersedia untuk membantu koordinasi.",
  },
];

const differentiators = [
  {
    title: "Dirancang untuk pekerjaan nyata",
    description:
      "NuraERP menghubungkan aktivitas yang saling berkaitan—dari katalog dan pesanan hingga stok dan pembelian—dalam alur yang mudah diikuti.",
  },
  {
    title: "Mulai dari kebutuhan, berkembang bertahap",
    description:
      "Pahami paket dan modul yang tersedia, mulai dengan cakupan yang sesuai, lalu sesuaikan pilihan ketika kebutuhan operasional berubah.",
  },
  {
    title: "Konteks bisnis tetap terjaga",
    description:
      "Workspace, outlet aktif, peran, dan izin membantu tim bekerja dengan konteks yang tepat.",
  },
];

export default function Page() {
  const { t } = usePreferences();

  return (
    <PublicPageShell>
      <section className="border-b border-[var(--border)]">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 pb-16 pt-14 sm:px-8 sm:pb-20 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:pb-24">
          <div>
            <h1 className="max-w-3xl text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-[var(--foreground)] sm:text-6xl">
              {t("Lebih jelas mengelola bisnis. Lebih siap untuk")}{" "}
              <span className="text-[var(--primary)]">{t("bertumbuh.")}</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-[var(--muted-foreground)] sm:text-lg">
              {t("NuraERP membantu Anda menghubungkan penjualan, persediaan, pembelian, dan keuangan dalam satu workspace. Kurangi pekerjaan yang terpencar dan bantu tim memahami apa yang perlu dikerjakan.")}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--primary-foreground)] transition hover:opacity-90"
              >
                {t("Mulai dengan NuraERP")}
                <ArrowRight aria-hidden="true" size={16} />
              </Link>
              <Link
                href="/products"
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] bg-[var(--panel)] px-5 text-sm font-medium text-[var(--foreground)] transition hover:border-[var(--primary)]"
              >
                {t("Lihat modul NuraERP")}
              </Link>
            </div>
            <ul className="mt-7 grid gap-2.5 text-sm text-[var(--muted-foreground)] sm:grid-cols-2">
              {highlights.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check
                    aria-hidden="true"
                    size={16}
                    className="mt-0.5 shrink-0 text-[var(--success)]"
                  />
                  <span>{t(item)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <section
              aria-label={t("Pratinjau workspace")}
              className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--panel)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
                <p className="text-sm font-semibold text-[var(--foreground)]">
                  {t("Area kerja yang saling terhubung")}
                </p>
                <span className="rounded-full bg-[var(--success-soft)] px-2.5 py-1 text-xs font-medium text-[var(--success)]">
                  {t("Multi-bisnis")}
                </span>
              </div>
              <div className="grid gap-x-8 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">
                {[
                  {
                    icon: ShoppingBag,
                    title: "Penjualan & layanan",
                    detail: "Pesanan · Produk · Dapur",
                  },
                  {
                    icon: Boxes,
                    title: "Persediaan",
                    detail: "Stok · Resep · Gudang",
                  },
                  {
                    icon: ChartNoAxesCombined,
                    title: "Keuangan",
                    detail: "Tagihan · Pembayaran · Jurnal",
                  },
                  {
                    icon: Store,
                    title: "Tim & outlet",
                    detail: "Outlet · Pengguna · Peran",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex min-w-0 items-start gap-3 border-b border-[var(--border)] py-3 last:border-b-0 sm:border-b-0"
                    >
                      <span className="mt-0.5 inline-flex shrink-0 text-[var(--primary)]">
                        <Icon aria-hidden="true" size={17} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--foreground)]">
                          {t(item.title)}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">
                          {t(item.detail)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="border-t border-[var(--border)] px-5 py-4">
                <p className="text-sm text-[var(--muted-foreground)]">
                  {t("Ikuti aktivitas operasional dengan konteks outlet dan akses yang sesuai.")}
                </p>
              </div>
            </section>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="max-w-2xl">
          <h2 className="text-balance text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-4xl">
            {t("Bukan sekadar mencatat—bantu tim bergerak dengan arah yang sama.")}
          </h2>
          <p className="mt-4 text-base leading-7 text-[var(--muted-foreground)]">
            {t("NuraERP menyatukan informasi dan aktivitas bisnis agar pekerjaan sehari-hari lebih mudah dipahami, dikoordinasikan, dan ditindaklanjuti.")}
          </p>
        </div>
        <ul className="mt-9 grid divide-y divide-[var(--border)] md:grid-cols-3 md:divide-y-0 md:gap-8">
          {benefits.map((item) => {
            const Icon = item.icon;
            return (
              <li
                key={item.title}
                className="py-5 md:border-t md:border-[var(--border)] md:py-6"
              >
                <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--foreground)]">
                  <Icon
                    aria-hidden="true"
                    size={17}
                    className="shrink-0 text-[var(--primary)]"
                  />
                  <span>{t(item.title)}</span>
                </h3>
                <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
                  {t(item.description)}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="border-y border-[var(--border)] bg-[var(--panel)]">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="max-w-2xl">
            <h2 className="text-balance text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-4xl">
              {t("Perangkat kerja untuk mengelola bisnis dengan lebih teratur.")}
            </h2>
            <p className="mt-4 text-base leading-7 text-[var(--muted-foreground)]">
              {t("Mulai dengan fondasi operasional, lalu gunakan modul tambahan sesuai paket dan izin yang diberikan kepada tim.")}
            </p>
          </div>
          <ul className="mt-9 grid divide-y divide-[var(--border)] sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0">
            {customerOutcomes.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.title}
                  className="flex gap-3 py-5 sm:border-t sm:border-[var(--border)]"
                >
                  <span className="mt-0.5 inline-flex shrink-0 text-[var(--primary)]">
                    <Icon aria-hidden="true" size={18} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">
                      {t(item.title)}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
                      {t(item.description)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <div>
            <h2 className="text-balance text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-4xl">
              {t("Fokus pada alur, bukan kerumitan.")}
            </h2>
            <p className="mt-4 text-sm leading-6 text-[var(--muted-foreground)]">
              {t("Setiap bisnis punya cara kerja sendiri. NuraERP membantu mengorganisirnya dengan area kerja dan akses yang lebih jelas.")}
            </p>
            <Link
              href="/docs"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)] hover:underline"
            >
              {t("Pelajari cara kerja NuraERP")}
              <ArrowRight aria-hidden="true" size={15} />
            </Link>
          </div>
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {differentiators.map((item) => (
              <li
                key={item.title}
                className="py-5"
              >
                <div>
                  <h3 className="text-base font-semibold text-[var(--foreground)]">
                    {t(item.title)}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
                    {t(item.description)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-y border-[var(--border)] bg-[var(--panel)]">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 className="text-balance text-2xl font-semibold tracking-tight text-[var(--foreground)]">
              {t("Temukan paket dan modul untuk bisnis Anda.")}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted-foreground)]">
              {t("Tinjau harga, batas penggunaan, dan cakupan modul sebelum membuat workspace.")}
            </p>
          </div>
          <Link
            href="/pricing"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-5 text-sm font-semibold text-[var(--foreground)] transition hover:border-[var(--primary)]"
          >
            {t("Lihat harga")}
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </div>
      </section>
    </PublicPageShell>
  );
}
