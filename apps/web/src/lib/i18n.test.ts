import { describe, expect, it } from "vitest";
import { getIntlLocale, translateText } from "./i18n";

describe("translateText", () => {
  it("translates the login experience consistently in both locales", () => {
    expect(translateText("Sign in to NuraERP", "id")).toBe("Masuk ke NuraERP");
    expect(translateText("Masuk ke NuraERP", "en")).toBe("Sign in to NuraERP");
    expect(translateText("Welcome back", "id")).toBe("Selamat datang kembali");
    expect(
      translateText("Manage your business with clarity. Ready to", "id"),
    ).toBe("Lebih jelas mengelola bisnis. Lebih siap untuk");
    expect(
      translateText("Lebih jelas mengelola bisnis. Lebih siap untuk", "en"),
    ).toBe("Manage your business with clarity. Ready to");
  });

  it("translates complete messages with structured values", () => {
    expect(
      translateText("Purchase Order {number} cancelled.", "id", {
        number: "PO-104",
      }),
    ).toBe("Pesanan pembelian PO-104 dibatalkan.");
    expect(
      translateText("Purchase Order {number} cancelled.", "en", {
        number: "PO-104",
      }),
    ).toBe("Purchase Order PO-104 cancelled.");
    expect(
      translateText("{action} ticket {ticketNumber}?", "id", {
        action: "Mulai memasak",
        ticketNumber: "KIT-13",
      }),
    ).toBe("Mulai memasak tiket KIT-13?");
    expect(
      translateText("Return {id} · {quantity} available", "id", {
        id: "RET-102",
        quantity: 2,
      }),
    ).toBe("Retur RET-102 · 2 tersedia");
  });

  it("uses the selected locale for browser number and date formatting", () => {
    expect(getIntlLocale("id")).toBe("id-ID");
    expect(getIntlLocale("en")).toBe("en-US");
  });

  it("translates inventory copy and interpolates localized values", () => {
    expect(
      translateText("Search and status filters apply to this page only.", "id"),
    ).toBe("Pencarian dan filter status hanya berlaku untuk halaman ini.");
    expect(
      translateText("Before: {quantity}", "id", { quantity: "1.234,5" }),
    ).toBe("Sebelum: 1.234,5");
  });
});
