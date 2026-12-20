import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  ClipboardList,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Users,
  Wallet,
} from "lucide-react";

import { PublicPageShell } from "@/components/public/public-site";

export const metadata: Metadata = {
  title: "Produk | NuraERP",
  description:
    "Kenali modul operasional, persediaan, pembelian, keuangan, analitik, dan administrasi bisnis NuraERP.",
};

const productAreas = [
  {
    name: "Penjualan & pesanan",
    category: "Operasional inti",
    description:
      "Kelola katalog produk, pesanan, pembayaran, dan alur layanan harian dari workspace bisnis.",
    icon: ShoppingBag,
    items: ["Produk", "Pesanan", "Pembayaran"],
  },
  {
    name: "Dapur",
    category: "Operasional inti",
    description:
      "Lihat pesanan yang perlu diproses dan kelola alur kerja dapur sesuai kebutuhan outlet.",
    icon: ClipboardList,
    items: ["Antrean pesanan", "Detail tiket", "Stasiun dapur"],
  },
  {
    name: "Persediaan",
    category: "Modul paket · Inventory",
    description:
      "Kelola bahan, stok, resep, gudang, dan perpindahan persediaan antar lokasi.",
    icon: Boxes,
    items: ["Inventaris", "Bahan & resep", "Gudang & transfer"],
  },
  {
    name: "Pembelian",
    category: "Modul paket · Procurement",
    description:
      "Atur supplier dan purchase order serta catat penerimaan dan retur pembelian.",
    icon: Truck,
    items: ["Supplier", "Purchase order", "Penerimaan & retur"],
  },
  {
    name: "Keuangan",
    category: "Modul paket · Finance",
    description:
      "Kelola tagihan supplier, credit note, pembayaran utang, jurnal, pajak, dan periode akuntansi.",
    icon: Wallet,
    items: ["Invoice & pembayaran", "Credit note", "Jurnal & pengaturan"],
  },
  {
    name: "Analitik",
    category: "Modul paket · Analytics",
    description:
      "Tinjau ringkasan penjualan, pesanan, pembayaran, dan produk berdasarkan data yang tersedia.",
    icon: BarChart3,
    items: ["Ringkasan operasional", "Status pesanan", "Produk teratas"],
  },
  {
    name: "Tim & akses",
    category: "Administrasi bisnis",
    description:
      "Kelola pengguna, peran, izin, outlet, notifikasi, dan jejak aktivitas workspace.",
    icon: Users,
    items: ["Pengguna & peran", "Outlet", "Notifikasi & audit"],
  },
];

const accessNotes = [
  {
    icon: Package,
    title: "Paket menentukan modul",
    description:
      "Persediaan, pembelian, keuangan, dan analitik tersedia mengikuti konfigurasi paket dan entitlement bisnis.",
  },
  {
    icon: ShieldCheck,
    title: "Akses mengikuti izin",
    description:
      "Menu dan kemampuan pengguna mengikuti peran serta izin yang diberikan di workspace.",
  },
  {
    icon: Store,
    title: "Konteks outlet tetap terlihat",
    description:
      "Pengguna yang memiliki akses ke beberapa outlet dapat memilih konteks outlet aktif dari workspace NuraERP.",
  },
];

export default function ProductsPage() {
  return (
    <PublicPageShell>
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="max-w-3xl border-b border-[var(--border)] pb-8">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-5xl">
            Kenali bagian-bagian produk.
          </h1>
          <p className="mt-2 text-sm font-medium text-[var(--muted-foreground)]">
            Satu workspace, modul yang saling melengkapi
          </p>
          <p className="mt-3 max-w-prose text-pretty text-base leading-7 text-[var(--muted-foreground)]">
            Mulai dari pesanan harian hingga pengelolaan keuangan. Pilih modul
            berdasarkan alur kerja, paket, dan izin tim NuraERP Anda.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/pricing"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] transition hover:opacity-90"
            >
              Bandingkan paket
              <ArrowRight aria-hidden="true" size={15} />
            </Link>
            <Link
              href="/docs"
              className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] bg-[var(--panel)] px-4 text-sm font-medium text-[var(--foreground)] transition hover:border-[var(--primary)]"
            >
              Baca dokumentasi
            </Link>
          </div>
        </div>

        <ul className="mt-10 divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {productAreas.map((area) => {
            const Icon = area.icon;
            return (
              <li
                key={area.name}
                className="grid gap-3 py-5 sm:grid-cols-[minmax(12rem,0.8fr)_2fr] sm:gap-6"
              >
                <div className="flex items-start gap-3">
                  <Icon
                    aria-hidden="true"
                    size={18}
                    className="mt-0.5 shrink-0 text-[var(--primary)]"
                  />
                  <div>
                    <h2 className="text-base font-semibold text-[var(--foreground)]">
                      {area.name}
                    </h2>
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                      {area.category}
                    </p>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                  <p className="max-w-prose text-sm leading-6 text-[var(--muted-foreground)]">
                    {area.description}
                  </p>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted-foreground)]">
                    {area.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>

        <section className="mt-12">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--foreground)]">
              Tetap jelas siapa, di mana, dan apa yang bisa diakses.
            </h2>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Dibangun untuk konteks bisnis
            </p>
          </div>
          <ul className="mt-5 grid gap-x-6 divide-y divide-[var(--border)] border-y border-[var(--border)] md:grid-cols-3 md:divide-y-0">
            {accessNotes.map((note) => {
              const Icon = note.icon;
              return (
                <li
                  key={note.title}
                  className="py-5 md:pr-6 md:last:pr-0"
                >
                  <div className="flex items-start gap-3">
                    <Icon
                      aria-hidden="true"
                      size={18}
                      className="mt-0.5 shrink-0 text-[var(--primary)]"
                    />
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">
                        {note.title}
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
                        {note.description}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-12 flex flex-col gap-5 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="max-w-2xl">
            <h2 className="text-xl font-semibold text-[var(--foreground)]">
              Temukan modul yang cocok untuk tahap bisnis Anda.
            </h2>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Siap melihat cakupan paket?
            </p>
          </div>
          <Link
            href="/pricing"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--panel)] px-4 text-sm font-semibold text-[var(--primary)] transition hover:opacity-90"
          >
            Lihat harga
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </section>
      </section>
    </PublicPageShell>
  );
}
