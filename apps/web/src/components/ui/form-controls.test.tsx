import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker, DateRangePicker } from "@/components/ui/date-picker";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({ t: (text: string) => text }),
}));

describe("shared form controls", () => {
  it("associates labels, help text, and field errors", () => {
    render(
      <Field>
        <FieldLabel htmlFor="supplier-name">Supplier name</FieldLabel>
        <input
          id="supplier-name"
          aria-describedby="supplier-help supplier-error"
          aria-invalid="true"
        />
        <FieldDescription id="supplier-help">
          Use the registered business name.
        </FieldDescription>
        <FieldError id="supplier-error">This field is required.</FieldError>
      </Field>,
    );

    expect(screen.getByLabelText("Supplier name")).toHaveAttribute(
      "aria-describedby",
      "supplier-help supplier-error",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This field is required.",
    );
  });

  it("exposes checkbox, switch, and radio controls with their accessible names", () => {
    render(
      <>
        <Checkbox aria-label="Select tenant" />
        <Switch aria-label="Enable tenant" />
        <RadioGroup aria-label="Report format" defaultValue="summary">
          <label>
            <RadioGroupItem value="summary" />
            Summary
          </label>
        </RadioGroup>
      </>,
    );

    expect(screen.getByRole("checkbox", { name: "Select tenant" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Enable tenant" })).toBeTruthy();
    expect(
      screen.getByRole("radiogroup", { name: "Report format" }),
    ).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Summary" })).toBeTruthy();
  });

  it("keeps select options keyboard-accessible and selectable", () => {
    const onChange = vi.fn(
      (event: React.ChangeEvent<HTMLSelectElement>) => event.currentTarget.value,
    );
    render(
      <Select
        aria-label="Report status"
        defaultValue="draft"
        onChange={onChange}
        className="mt-1 block h-11 w-full min-w-0 rounded-xl px-3"
      >
        <option value="draft">Draft</option>
        <option value="published">Published</option>
      </Select>,
    );

    const select = screen.getByRole("combobox", { name: "Report status" });
    expect(select).toHaveTextContent("Draft");
    expect(select).toHaveClass(
      "flex",
      "flex-row",
      "justify-between",
      "h-11",
      "rounded-xl",
    );
    expect(select).not.toHaveClass("block");

    fireEvent.click(select);
    expect(screen.getByRole("listbox")).toHaveClass("rounded-xl");
    fireEvent.click(screen.getByRole("option", { name: "Published" }));

    expect(select).toHaveTextContent("Published");
    expect(onChange).toHaveReturnedWith("published");
  });

  it("opens and changes a select with the keyboard", () => {
    render(
      <Select aria-label="Report status" defaultValue="draft">
        <option value="draft">Draft</option>
        <option value="published">Published</option>
      </Select>,
    );

    const select = screen.getByRole("combobox", { name: "Report status" });
    fireEvent.keyDown(select, { key: "ArrowDown" });
    expect(select).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(select, { key: "ArrowDown" });
    fireEvent.keyDown(select, { key: "Enter" });

    expect(select).toHaveTextContent("Published");
    expect(select).toHaveAttribute("aria-expanded", "false");
  });

  it("supports the custom dropdown for multiple select values", () => {
    const onChange = vi.fn(
      (event: React.ChangeEvent<HTMLSelectElement>) =>
        Array.from(event.currentTarget.selectedOptions, (option) => option.value),
    );
    render(
      <Select
        aria-label="Tax rules"
        defaultValue={["vat"]}
        multiple
        onChange={onChange}
      >
        <option value="vat">VAT</option>
        <option value="withholding">Withholding</option>
      </Select>,
    );

    const select = screen.getByRole("combobox", { name: "Tax rules" });
    fireEvent.click(select);
    expect(screen.getByRole("listbox")).toHaveAttribute(
      "aria-multiselectable",
      "true",
    );
    fireEvent.click(screen.getByRole("option", { name: "Withholding" }));

    expect(select).toHaveTextContent("VAT, Withholding");
    expect(onChange).toHaveReturnedWith(["vat", "withholding"]);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("keeps date range bounds and reports date changes", () => {
    const onStartValueChange = vi.fn();
    const onEndValueChange = vi.fn();
    render(
      <DateRangePicker
        startId="from"
        endId="to"
        startLabel="From date"
        endLabel="To date"
        startValue="2026-01-02"
        endValue="2026-01-20"
        onStartValueChange={onStartValueChange}
        onEndValueChange={onEndValueChange}
      />,
    );

    expect(screen.getByLabelText("From date")).toHaveAttribute(
      "max",
      "2026-01-20",
    );
    expect(screen.getByLabelText("To date")).toHaveAttribute(
      "min",
      "2026-01-02",
    );
    fireEvent.change(screen.getByLabelText("From date"), {
      target: { value: "2026-01-05" },
    });
    expect(onStartValueChange).toHaveBeenCalledWith("2026-01-05");
  });

  it("updates and clears the controlled search value", () => {
    const onValueChange = vi.fn();
    const onClear = vi.fn();
    render(
      <SearchInput
        label="Search suppliers"
        clearLabel="Hapus pencarian pemasok"
        value="Acme"
        onValueChange={onValueChange}
        onClear={onClear}
      />,
    );

    fireEvent.change(screen.getByRole("searchbox", { name: "Search suppliers" }), {
      target: { value: "Acme Foods" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Hapus pencarian pemasok" }),
    );

    expect(onValueChange).toHaveBeenCalledWith("Acme Foods");
    expect(onClear).toHaveBeenCalledOnce();
  });

  it("uses a native date input with an accessible label", () => {
    const onValueChange = vi.fn();
    render(
      <DatePicker
        id="delivery-date"
        label="Delivery date"
        value=""
        onValueChange={onValueChange}
      />,
    );

    fireEvent.change(screen.getByLabelText("Delivery date"), {
      target: { value: "2026-12-14" },
    });
    expect(onValueChange).toHaveBeenCalledWith("2026-12-14");
  });
});
