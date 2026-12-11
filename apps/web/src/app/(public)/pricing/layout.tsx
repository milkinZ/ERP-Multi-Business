import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Harga | NuraERP",
  description:
    "Bandingkan harga, batas penggunaan, dan modul dari paket NuraERP yang tersedia.",
};

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children;
}
