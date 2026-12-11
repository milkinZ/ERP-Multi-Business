import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Boxes,
  CircleHelp,
  ClipboardList,
  CreditCard,
  FileClock,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  UserRoundPlus,
  Users,
  Wallet,
} from "lucide-react";

import { PublicPageShell } from "@/components/public/public-site";

export const metadata: Metadata = {
  title: "Dokumentasi | NuraERP",
  description:
    "Panduan per modul dan alur kerja NuraERP untuk membantu tim menyiapkan workspace, operasional, persediaan, pembelian, dan keuangan.",
};

const modules = [
  {
    id: "modul-dashboard",
    icon: BarChart3,
    title: "Dashboard & analitik",
    availability: "Dashboard bisnis",
    description:
      "Dashboard merangkum metrik penjualan dan pesanan, termasuk status pesanan, pembayaran, nilai rata-rata pesanan, dan produk teratas sesuai data yang tersedia.",
    guidance:
      "Gunakan ringkasan sebagai titik awal untuk meninjau aktivitas. Angka yang ditampilkan berasal dari data workspace yang diizinkan untuk akun Anda.",
  },
  {
    id: "modul-produk",
    icon: Package,
    title: "Produk",
    availability: "Operasional inti",
    description:
      "Kelola katalog produk dan pilih apakah produk tersedia di seluruh outlet atau hanya pada satu outlet.",
    guidance:
      "Pilih scope outlet saat membuat atau mengedit produk. Produk tenant-wide tersedia untuk semua outlet; produk dengan outlet tertentu hanya dapat digunakan di outlet tersebut.",
  },
  {
    id: "modul-pesanan",
    icon: ShoppingBag,
    title: "Pesanan",
    availability: "Operasional inti",
    description:
      "Buat dan tinjau pesanan dalam konteks bisnis dan outlet yang sedang aktif.",
    guidance:
      "Halaman daftar membantu memantau status pesanan. Buka detail pesanan untuk memeriksa informasi yang dikembalikan sistem.",
  },
  {
    id: "modul-pembayaran",
    icon: CreditCard,
    title: "Pembayaran",
    availability: "Operasional inti",
    description:
      "Catat dan tinjau transaksi pembayaran yang terhubung dengan operasional bisnis.",
    guidance:
      "Pastikan referensi dan status pembayaran sesuai bukti transaksi sebelum menindaklanjuti pencatatan.",
  },
  {
    id: "modul-dapur",
    icon: ClipboardList,
    title: "Kitchen",
    availability: "Operasional layanan",
    description:
      "Kelola antrean tiket dapur, penugasan operator, prioritas, dan perubahan status tiket.",
    guidance:
      "Tiket dapat diproses melalui status seperti mulai memasak, siap, disajikan, dipanggil kembali, atau dibatalkan sesuai kondisi yang tersedia.",
  },
  {
    id: "modul-inventaris",
    icon: Boxes,
    title: "Inventaris",
    availability: "Modul paket · Inventory",
    description:
      "Tinjau item inventaris, saldo dan riwayat pergerakan, serta lakukan stok masuk, penyesuaian, dan pencatatan waste sesuai izin.",
    guidance:
      "Pilih gudang dan item yang benar. Pergerakan stok dikirim ke backend dan dicatat sebagai aktivitas inventaris.",
  },
  {
    id: "modul-bahan-resep",
    icon: Package,
    title: "Bahan & resep",
    availability: "Modul paket · Inventory",
    description:
      "Kelola bahan, satuan, konversi satuan, dan resep untuk kebutuhan operasional bisnis.",
    guidance:
      "Periksa satuan dan konversi sebelum menggunakan bahan dalam alur yang terkait agar kuantitas mudah ditafsirkan.",
  },
  {
    id: "modul-gudang",
    icon: Store,
    title: "Gudang & transfer",
    availability: "Modul paket · Inventory",
    description:
      "Kelola lokasi gudang dan perpindahan stok. Transfer dapat dibuat, dikirim, dan diterima sebagian sesuai statusnya.",
    guidance:
      "Tinjau gudang asal dan tujuan, lalu catat pengiriman dan penerimaan berdasarkan barang yang benar-benar berpindah.",
  },
  {
    id: "modul-supplier",
    icon: Truck,
    title: "Supplier & pembelian",
    availability: "Modul paket · Procurement",
    description:
      "Kelola data supplier dan purchase order untuk mendukung proses pengadaan bisnis.",
    guidance:
      "Gunakan status purchase order untuk mengikuti siklusnya. Penerimaan dan retur terkait tersedia pada detail yang didukung sistem.",
  },
  {
    id: "modul-keuangan",
    icon: Wallet,
    title: "Finance",
    availability: "Modul paket · Finance",
    description:
      "Kelola invoice supplier, pembayaran utang, credit note, aturan pajak, akun akuntansi, periode, dan tinjauan jurnal.",
    guidance:
      "Persetujuan, posting, pengelolaan setup, dan penutupan periode memerlukan izin yang sesuai. Jurnal yang ditampilkan adalah catatan yang sudah diposting.",
  },
  {
    id: "modul-tagihan",
    icon: CreditCard,
    title: "Billing & langganan",
    availability: "Informasi akun bisnis",
    description:
      "Tinjau invoice layanan dan informasi langganan yang terkait dengan workspace bisnis.",
    guidance:
      "Ketersediaan tindakan bergantung pada status langganan dan izin akun. Periksa rincian invoice sebelum melakukan tindak lanjut.",
  },
  {
    id: "modul-pengguna",
    icon: Users,
    title: "Pengguna, peran & outlet",
    availability: "Administrasi bisnis",
    description:
      "Kelola pengguna, undangan, peran, izin, dan outlet yang menjadi bagian dari workspace.",
    guidance:
      "Berikan akses outlet dan izin sesuai tanggung jawab. Pengguna dengan lebih dari satu outlet yang dapat diakses bisa memilih outlet aktif.",
  },
  {
    id: "modul-notifikasi-audit",
    icon: FileClock,
    title: "Notifikasi, audit & pengaturan",
    availability: "Administrasi bisnis",
    description:
      "Tinjau notifikasi, preferensi, log aktivitas workspace, dan pengaturan bisnis yang tersedia.",
    guidance:
      "Gunakan riwayat aktivitas untuk memahami perubahan yang tercatat. Pengaturan tertentu hanya dapat diubah oleh peran berizin.",
  },
];

const workflows = [
  {
    id: "alur-memulai",
    icon: UserRoundPlus,
    title: "Menyiapkan workspace",
    steps: [
      "Pilih paket yang sesuai berdasarkan harga, batas outlet/pengguna/pesanan, dan modul yang disertakan.",
      "Daftarkan nama bisnis, email pemilik, jenis bisnis, dan mata uang.",
      "Verifikasi email melalui tautan yang dikirim, lalu buat kata sandi Owner.",
      "Setelah masuk, siapkan outlet, produk, pengguna, peran, dan izin yang diperlukan tim.",
    ],
    note: "Paket dan modul ditampilkan pada halaman Harga dan juga saat pendaftaran.",
  },
  {
    id: "alur-pesanan",
    icon: ShoppingBag,
    title: "Dari katalog ke pesanan dan pembayaran",
    steps: [
      "Siapkan katalog produk yang akan digunakan untuk transaksi.",
      "Buat pesanan pada outlet aktif, lalu tinjau detail dan status pesanan.",
      "Jika pesanan perlu diproses dapur, gunakan antrean Kitchen untuk menetapkan operator dan memperbarui status tiket.",
      "Catat atau tinjau pembayaran melalui proses Pembayaran, lalu pastikan status transaksi sesuai bukti.",
    ],
    note: "Langkah yang tersedia dapat berbeda menurut izin akun dan konfigurasi bisnis.",
  },
  {
    id: "alur-persediaan",
    icon: Boxes,
    title: "Mencatat pergerakan persediaan",
    steps: [
      "Siapkan item inventaris dan gudang yang digunakan.",
      "Catat stok masuk, penyesuaian, atau waste sesuai jenis pergerakan.",
      "Untuk perpindahan lokasi, buat transfer dengan gudang asal dan tujuan.",
      "Catat pengiriman, kemudian terima jumlah yang benar-benar sampai; penerimaan dapat dilakukan sebagian.",
      "Tinjau riwayat aktivitas untuk memastikan pergerakan tercatat.",
    ],
    note: "Ketersediaan modul dan tindakan mengikuti paket serta izin inventaris.",
  },
  {
    id: "alur-pembelian",
    icon: Truck,
    title: "Dari purchase order ke utang supplier",
    steps: [
      "Siapkan data supplier, lalu buat purchase order dengan item dan kuantitas yang diperlukan.",
      "Ikuti status pesanan pembelian dan catat penerimaan atau retur sesuai kondisi barang.",
      "Buat invoice supplier menggunakan item penerimaan yang relevan dan lengkapi informasi pajak yang diperlukan.",
      "Minta persetujuan dan lakukan posting sesuai izin dan prosedur bisnis.",
      "Buat pembayaran supplier dan alokasikan nilai pembayaran ke invoice yang sesuai.",
      "Tinjau jurnal yang telah diposting untuk memeriksa catatan akuntansi.",
    ],
    note: "Proses invoice, approval, posting, dan pembayaran tersedia pada modul Finance sesuai entitlement dan izin.",
  },
  {
    id: "alur-periode",
    icon: ClipboardList,
    title: "Menyiapkan dan menutup periode akuntansi",
    steps: [
      "Tinjau pengaturan akuntansi dan akun yang digunakan.",
      "Periksa aturan pajak dan periode akuntansi yang tersedia.",
      "Pastikan transaksi yang perlu diproses telah melalui persetujuan dan posting.",
      "Tinjau jurnal yang tercatat, lalu tutup periode jika Anda memiliki izin dan seluruh pemeriksaan internal selesai.",
    ],
    note: "Penutupan periode adalah tindakan penting; ikuti kontrol dan persetujuan keuangan organisasi Anda.",
  },
  {
    id: "alur-tim",
    icon: ShieldCheck,
    title: "Mengatur akses tim dan outlet",
    steps: [
      "Undang pengguna yang perlu bekerja di workspace.",
      "Tetapkan peran dan izin yang sesuai dengan tanggung jawab masing-masing.",
      "Berikan akses ke outlet yang diperlukan.",
      "Periksa notifikasi dan log aktivitas workspace untuk membantu mengikuti perubahan.",
    ],
    note: "Izin menentukan menu dan tindakan yang dapat digunakan setiap pengguna.",
  },
];

export default function DocumentationPage() {
  return (
    <PublicPageShell>
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="max-w-3xl">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-5xl">
            Panduan modul dan alur kerja.
          </h1>
          <p className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-[var(--muted-foreground)]">
            <BookOpen aria-hidden="true" size={15} />
            Pusat panduan NuraERP
          </p>
          <p className="mt-3 max-w-prose text-pretty text-base leading-7 text-[var(--muted-foreground)]">
            Pelajari fungsi tiap area NuraERP, cara modul saling mendukung, dan
            langkah kerja dari persiapan workspace hingga proses operasional dan
            keuangan.
          </p>
          <Link
            href="/products"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)] hover:underline"
          >
            Lihat ringkasan produk
            <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </div>

        <div className="mt-9 grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="h-fit rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4 lg:sticky lg:top-6">
            <h2 className="text-xs font-semibold text-[var(--foreground)]">
              Daftar isi
            </h2>
            <nav aria-label="Daftar isi dokumentasi" className="mt-3 space-y-4">
              <div>
                <p className="px-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  Per modul
                </p>
                <div className="mt-1 space-y-0.5">
                  {modules.map((module) => (
                    <a
                      key={module.id}
                      href={`#${module.id}`}
                      className="block rounded-lg px-3 py-1.5 text-xs text-[var(--muted-foreground)] transition hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                    >
                      {module.title}
                    </a>
                  ))}
                </div>
              </div>
              <div>
                <p className="px-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  Per workflow
                </p>
                <div className="mt-1 space-y-0.5">
                  {workflows.map((workflow) => (
                    <a
                      key={workflow.id}
                      href={`#${workflow.id}`}
                      className="block rounded-lg px-3 py-1.5 text-xs text-[var(--muted-foreground)] transition hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                    >
                      {workflow.title}
                    </a>
                  ))}
                </div>
              </div>
              <a
                href="#bantuan"
                className="block rounded-lg px-3 py-1.5 text-xs text-[var(--muted-foreground)] transition hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              >
                Pertanyaan umum
              </a>
            </nav>
          </aside>

          <div className="min-w-0 space-y-12">
            <section aria-labelledby="panduan-modul">
              <div className="mb-4">
                <h2
                  id="panduan-modul"
                  className="text-2xl font-semibold tracking-tight text-[var(--foreground)]"
                >
                  Panduan per modul
                </h2>
                <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
                  Modul opsional mengikuti paket. Tindakan yang dapat dilakukan
                  juga bergantung pada izin pengguna.
                </p>
              </div>
              <div className="space-y-3">
                {modules.map((module) => {
                  const Icon = module.icon;
                  return (
                    <article
                      key={module.id}
                      id={module.id}
                      className="scroll-mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6"
                    >
                      <div className="flex items-start gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
                          <Icon aria-hidden="true" size={18} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-[var(--foreground)]">
                              {module.title}
                            </h3>
                            <span className="rounded-full bg-[var(--muted)] px-2 py-0.5 text-xs font-medium text-[var(--muted-foreground)]">
                              {module.availability}
                            </span>
                          </div>
                          <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
                            {module.description}
                          </p>
                          <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">
                            {module.guidance}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section aria-labelledby="panduan-workflow">
              <div className="mb-4">
                <p className="text-xs font-medium text-[var(--primary)]">
                  Dari langkah ke langkah
                </p>
                <h2
                  id="panduan-workflow"
                  className="mt-1 text-2xl font-semibold tracking-tight text-[var(--foreground)]"
                >
                  Panduan per workflow
                </h2>
                <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
                  Urutan berikut adalah panduan operasional. Sesuaikan dengan
                  prosedur internal dan izin yang diberikan di workspace Anda.
                </p>
              </div>
              <div className="space-y-4">
                {workflows.map((workflow) => {
                  const Icon = workflow.icon;
                  return (
                    <article
                      key={workflow.id}
                      id={workflow.id}
                      className="scroll-mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6"
                    >
                      <div className="flex items-start gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
                          <Icon aria-hidden="true" size={18} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-[var(--foreground)]">
                            {workflow.title}
                          </h3>
                          <ol className="mt-3 space-y-2.5">
                            {workflow.steps.map((step, index) => (
                              <li
                                key={step}
                                className="flex items-start gap-2.5 text-sm leading-6 text-[var(--muted-foreground)]"
                              >
                                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--muted)] text-xs font-semibold text-[var(--foreground)]">
                                  {index + 1}
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ol>
                          <p className="mt-4 rounded-lg bg-[var(--panel-alt)] px-3 py-2.5 text-xs leading-5 text-[var(--muted-foreground)]">
                            {workflow.note}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section
              id="bantuan"
              className="scroll-mt-6 rounded-2xl border border-[var(--border)] bg-[var(--panel-alt)] p-5 sm:p-7"
            >
              <div className="flex items-start gap-3">
                <CircleHelp
                  aria-hidden="true"
                  size={20}
                  className="mt-0.5 shrink-0 text-[var(--primary)]"
                />
                <div>
                  <h2 className="text-lg font-semibold text-[var(--foreground)]">
                    Pertanyaan umum
                  </h2>
                  <dl className="mt-4 space-y-4">
                    <div>
                      <dt className="text-sm font-semibold text-[var(--foreground)]">
                        Mengapa modul tertentu tidak terlihat?
                      </dt>
                      <dd className="mt-1 text-sm leading-6 text-[var(--muted-foreground)]">
                        Modul dapat bergantung pada paket bisnis dan izin peran
                        Anda. Periksa paket dan akses workspace yang diberikan.
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm font-semibold text-[var(--foreground)]">
                        Apakah seluruh tindakan tersedia untuk semua pengguna?
                      </dt>
                      <dd className="mt-1 text-sm leading-6 text-[var(--muted-foreground)]">
                        Tidak. Persetujuan, posting, pengaturan, dan tindakan
                        lain mengikuti izin yang ditetapkan untuk peran
                        pengguna.
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm font-semibold text-[var(--foreground)]">
                        Bagaimana cara mengetahui isi paket?
                      </dt>
                      <dd className="mt-1 text-sm leading-6 text-[var(--muted-foreground)]">
                        Halaman Harga menampilkan harga, batas penggunaan, dan
                        modul yang tersedia saat ini.
                      </dd>
                    </div>
                  </dl>
                  <Link
                    href="/pricing"
                    className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)] hover:underline"
                  >
                    Lihat paket dan harga
                    <ArrowRight aria-hidden="true" size={15} />
                  </Link>
                </div>
              </div>
            </section>
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
