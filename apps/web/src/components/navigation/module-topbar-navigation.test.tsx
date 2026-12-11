import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { moduleTopbarNavigationFor } from "@/components/navigation/navigation";
import { ModuleTopbarNavigation } from "./module-topbar-navigation";

describe("ModuleTopbarNavigation", () => {
  it("centers desktop links and opens the mobile module menu accessibly", async () => {
    const navigation = moduleTopbarNavigationFor(
      "erp",
      "/app/inventory/activity",
    );

    render(
      <ModuleTopbarNavigation
        label="Inventory"
        items={navigation.items}
        pathname="/app/inventory/activity"
      />,
    );

    const nav = screen.getByRole("navigation", {
      name: "Inventory module navigation",
    });
    const centeredLinks = nav.querySelector(".mx-auto");
    const activeDesktopLink = nav.querySelector('a[aria-current="page"]');
    const trigger = screen.getByRole("button", {
      name: "Movement History navigation",
    });

    expect(centeredLinks?.className).toContain("mx-auto");
    expect(activeDesktopLink?.className).toContain("text-primary");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.className).not.toContain("border");
    expect(trigger.className).toContain("max-w-[60vw]");
    await userEvent.click(trigger);

    const menu = await screen.findByRole("menu");
    const transferLink = within(menu).getByRole("menuitem", {
      name: "Warehouse transfers",
    });
    expect(transferLink.getAttribute("href")).toBe("/app/inventory/transfers");

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
