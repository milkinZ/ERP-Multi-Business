"use client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

import React from "react";
import {
  Controller,
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";

import type { InventoryItem } from "@/features/erp/inventory/api/queries";
import type {
  RecipeFormInput,
  RecipeFormValues,
} from "@/features/erp/recipes/schemas/recipe.schema";
import { SearchableCombobox } from "@/features/erp/recipes/components/searchable-combobox";

export function RecipeItemsEditor({
  control,
  register,
  errors,
  inventoryItems,
}: {
  control: Control<RecipeFormInput, unknown, RecipeFormValues>;
  register: UseFormRegister<RecipeFormInput>;
  errors: FieldErrors<RecipeFormInput>;
  inventoryItems: InventoryItem[];
}) {
  const { fields, append, remove } = useFieldArray({ control, name: "items" });

  return (
    <div className="space-y-3">
      {fields.map((field, index) => {
        const itemError = errors.items?.[index];
        return (
          <div
            key={field.id}
            className="rounded-2xl border border-border bg-muted/30 p-3"
          >
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_auto] sm:items-end">
              <div className="text-sm font-medium text-foreground">
                Recipe item
                <div className="mt-2">
                  <Controller
                    control={control}
                    name={`items.${index}.inventoryItemId`}
                    render={({ field }) => (
                      <SearchableCombobox
                        label="Recipe item"
                        placeholder="Select recipe item"
                        items={inventoryItems.map((item) => ({
                          id: item.id,
                          label: item.name,
                          description: `${item.code} · ${item.type} · ${item.unit ?? "no unit"}`,
                        }))}
                        value={field.value}
                        onChange={field.onChange}
                        ariaInvalid={Boolean(itemError?.inventoryItemId)}
                      />
                    )}
                  />
                </div>
                {itemError?.inventoryItemId ? (
                  <span className="mt-1 block text-xs text-destructive">
                    {itemError.inventoryItemId.message}
                  </span>
                ) : null}
              </div>
              <label className="block text-sm font-medium text-foreground">
                Quantity
                <Input
                  {...register(`items.${index}.quantity`, {
                    valueAsNumber: true,
                  })}
                  type="number"
                  min="0.000001"
                  max="1000000000"
                  step="0.000001"
                  inputMode="decimal"
                  aria-invalid={Boolean(itemError?.quantity)}
                  className="mt-2 h-11 w-full rounded-xl border border-border bg-card px-3 outline-none focus:border-primary focus:ring-2 focus:ring-ring"
                />
                {itemError?.quantity ? (
                  <span className="mt-1 block text-xs text-destructive">
                    {itemError.quantity.message}
                  </span>
                ) : null}
              </label>
              <label className="block text-sm font-medium text-foreground">
                Recipe unit
                <Input
                  {...register(`items.${index}.unit`)}
                  maxLength={32}
                  placeholder="Stock unit"
                  aria-invalid={Boolean(itemError?.unit)}
                  className="mt-2 h-11 w-full rounded-xl border border-border bg-card px-3 outline-none focus:border-primary focus:ring-2 focus:ring-ring"
                />
                {itemError?.unit ? (
                  <span className="mt-1 block text-xs text-destructive">
                    {itemError.unit.message}
                  </span>
                ) : null}
              </label>
              <Button
                type="button"
                onClick={() => remove(index)}
                className="h-11 rounded-xl border border-border px-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground transition hover:bg-muted hover:text-foreground"
                aria-label={`Remove recipe item row ${index + 1}`}
              >
                Remove
              </Button>
            </div>
          </div>
        );
      })}
      <Button
        type="button"
        onClick={() => append({ inventoryItemId: "", quantity: 1 })}
        className="rounded-xl border border-dashed border-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary transition hover:bg-primary/10"
      >
        Add recipe item
      </Button>
      {typeof errors.items?.message === "string" ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.items.message}
        </p>
      ) : null}
    </div>
  );
}
