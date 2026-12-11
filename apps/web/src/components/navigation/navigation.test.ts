import { describe, expect, it } from "vitest";

import { moduleTopbarNavigationFor, navigationFor } from "./navigation";

describe("navigationFor", () => {
  it("only includes modular ERP menus with an active purchased entitlement", () => {
    const navigationItems = navigationFor("erp", ["INVENTORY", "ANALYTICS"]);
    const navigation = navigationItems.map((item) => item.label);

    expect(navigation).toContain("Inventory");
    expect(
      navigationItems.find((item) => item.label === "Inventory")?.href,
    ).toBe("/app/inventory");
    expect(navigation).not.toContain("Ingredients");
    expect(navigation).toContain("Recipes");
    expect(navigation).toContain("Warehouses");
    expect(navigation).not.toContain("Suppliers");
    expect(navigation).not.toContain("Purchase orders");
    expect(navigation).not.toContain("Finance");
  });

  it("keeps core ERP menus available without optional module entitlements", () => {
    const navigation = navigationFor("erp", []).map((item) => item.label);

    expect(navigation).toContain("Dashboard");
    expect(navigation).toContain("Products");
    expect(navigation).toContain("Orders");
    expect(navigation).toContain("Payments");
    expect(navigation).not.toContain("Inventory");
    expect(navigation).not.toContain("Suppliers");
  });

  it("does not apply tenant module filtering to the platform console", () => {
    const navigation = navigationFor("platform", []).map((item) => item.label);

    expect(navigation).toContain("Plans & modules");
    expect(navigation).toContain("Tenants");
  });

  it("groups Finance and ERP administration by the work they support", () => {
    const navigation = navigationFor("erp", ["FINANCE"]);

    expect(navigation.find((item) => item.href === "/app/finance")?.group).toBe(
      "Finance",
    );
    expect(navigation.find((item) => item.href === "/app/orders")?.group).toBe(
      "Sales & service",
    );
    expect(navigation.find((item) => item.href === "/app/users")?.group).toBe(
      "People & access",
    );
  });

  it("keeps every visible navigation item uniquely addressable", () => {
    for (const surface of ["erp", "platform"] as const) {
      const hrefs = navigationFor(surface, ["FINANCE", "INVENTORY"]).map(
        (item) => item.href,
      );

      expect(new Set(hrefs).size).toBe(hrefs.length);
    }
  });
});

describe("moduleTopbarNavigationFor", () => {
  it("provides separate purchase order and price variance routes", () => {
    const navigation = moduleTopbarNavigationFor(
      "erp",
      "/app/purchase-orders/price-variance",
    );

    expect(navigation.items).toEqual([
      {
        type: "link",
        link: {
          label: "Purchase Orders",
          href: "/app/purchase-orders",
          permissions: ["purchase_order.read"],
        },
      },
      {
        type: "link",
        link: {
          label: "Purchase price variance",
          href: "/app/purchase-orders/price-variance",
          permissions: ["purchase_order.read"],
        },
      },
    ]);
  });

  it("provides inventory feature routes throughout the inventory area", () => {
    const navigation = moduleTopbarNavigationFor(
      "erp",
      "/app/inventory/transfers",
    );

    expect(
      navigation.items.map((item) =>
        item.type === "link" ? item.link.href : item.menu.label,
      ),
    ).toEqual([
      "/app/inventory",
      "/app/inventory/activity",
      "/app/inventory/transfers",
    ]);
  });

  it("does not show inventory navigation outside the ERP inventory module", () => {
    expect(moduleTopbarNavigationFor("platform", "/app/inventory")).toEqual({
      items: [],
    });
    expect(moduleTopbarNavigationFor("erp", "/app/inventory-old")).toEqual({
      items: [],
    });
  });
});
