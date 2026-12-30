import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SearchableCombobox } from "./searchable-combobox";

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({ t: (text: string) => text }),
}));

describe("SearchableCombobox", () => {
  it("filters options and reports the selected item", () => {
    const onChange = vi.fn();
    render(
      <SearchableCombobox
        label="Product"
        placeholder="Select product"
        items={[
          { id: "mocha", label: "Mocha", description: "MOCHA-1" },
          { id: "tea", label: "Tea", description: "TEA-1" },
        ]}
        value=""
        onChange={onChange}
      />,
    );

    const combobox = screen.getByRole("combobox", { name: "Product" });
    fireEvent.focus(combobox);
    fireEvent.change(combobox, {
      target: { value: "mocha" },
    });

    expect(screen.getByRole("option", { name: /Mocha/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Tea/ })).toBeNull();

    fireEvent.click(screen.getByRole("option", { name: /Mocha/ }));
    expect(onChange).toHaveBeenCalledWith("mocha");
  });

  it("selects the active option with the keyboard", () => {
    const onChange = vi.fn();
    render(
      <SearchableCombobox
        label="Product"
        placeholder="Select product"
        items={[
          { id: "mocha", label: "Mocha" },
          { id: "tea", label: "Tea" },
        ]}
        value=""
        onChange={onChange}
      />,
    );

    const combobox = screen.getByRole("combobox", { name: "Product" });
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "tea" } });
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    fireEvent.keyDown(combobox, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith("tea");
  });

  it("forwards remote search and retains the selected label when results change", () => {
    const onChange = vi.fn();
    const onSearchChange = vi.fn();
    const { rerender } = render(
      <SearchableCombobox
        label="Inventory item"
        placeholder="Select item"
        items={[{ id: "flour", label: "Flour", description: "FLR · kg" }]}
        value=""
        onChange={onChange}
        onSearchChange={onSearchChange}
      />,
    );

    const combobox = screen.getByRole("combobox", { name: "Inventory item" });
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "flour" } });
    expect(onSearchChange).toHaveBeenCalledWith("flour");
    fireEvent.click(screen.getByRole("option", { name: /Flour/ }));

    rerender(
      <SearchableCombobox
        label="Inventory item"
        placeholder="Select item"
        items={[]}
        value="flour"
        onChange={onChange}
        onSearchChange={onSearchChange}
      />,
    );

    expect(combobox).toHaveValue("Flour (FLR · kg)");
  });
});
