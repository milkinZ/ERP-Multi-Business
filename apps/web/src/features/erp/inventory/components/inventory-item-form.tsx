"use client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

import React, { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { SectionHeader } from "@/components/data-display/states";
import {
  createInventoryItem,
  inventoryKeys,
  updateInventoryItem,
  type InventoryItemCreationType,
  type InventoryItem,
  type UpdateInventoryItemInput,
} from "@/features/erp/inventory/api/queries";
import { useAuthStore } from "@/stores/auth.store";

const inventoryItemTypes: InventoryItemCreationType[] = [
  "INGREDIENT",
  "MATERIAL",
  "ASSET",
  "SUPPLY",
  "SERVICE",
];

export function InventoryItemForm({
  item,
  onSaved,
}: {
  item?: InventoryItem;
  onSaved?: (savedItem: InventoryItem) => void;
}) {
  const token = useAuthStore((state) => state.accessToken);
  const tenantId = useAuthStore((state) => state.session?.tenantId);
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [successMessage, setSuccessMessage] = useState("");
  const mutation = useMutation({
    mutationFn: (input: UpdateInventoryItemInput) => {
      if (!token) throw new Error("Authentication required");
      if (item) return updateInventoryItem(token, item.id, input);
      return createInventoryItem(token, {
        name: input.name ?? "",
        type: input.type ?? "INGREDIENT",
        ...(input.code ? { code: input.code } : {}),
        ...(input.description ? { description: input.description } : {}),
        ...(input.unit ? { unit: input.unit } : {}),
      });
    },
    retry: 0,
    onSuccess: async (savedItem) => {
      setSuccessMessage(
        item ? "Inventory item updated." : "Inventory item created.",
      );
      if (formRef.current && !item) formRef.current.reset();
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: inventoryKeys.list(tenantId),
        });
        await queryClient.invalidateQueries({
          queryKey: inventoryKeys.all(tenantId),
        });
        if (item) {
          await queryClient.invalidateQueries({
            queryKey: inventoryKeys.item(tenantId, item.id),
          });
        }
      }
      onSaved?.(savedItem);
    },
  });

  return (
    <Card
      id="inventory-item-create"
      className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5"
    >
      <SectionHeader
        eyebrow={item ? "Inventory catalog" : "Catalog action"}
        title={item ? "Edit inventory item" : "Create inventory item"}
      />
      <form
        ref={formRef}
        className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
        onSubmit={(event) => {
          event.preventDefault();
          setSuccessMessage("");
          const values = new FormData(event.currentTarget);
          const code = String(values.get("code") ?? "").trim();
          const description = String(values.get("description") ?? "").trim();
          const unit = String(values.get("unit") ?? "").trim();
          const type =
            item?.type === "PRODUCT"
              ? undefined
              : inventoryItemTypes.find(
                  (itemType) => itemType === String(values.get("type")),
                );
          const name = String(values.get("name") ?? "").trim();
          if (item) {
            if (item.type !== "PRODUCT" && !type) return;
            mutation.mutate({
              code,
              name,
              description: description || null,
              unit: unit || null,
              ...(type ? { type } : {}),
            });
            return;
          }
          if (!type) return;
          mutation.mutate({
            ...(code ? { code } : {}),
            name,
            ...(description ? { description } : {}),
            ...(unit ? { unit } : {}),
            type,
          });
        }}
      >
        <label className="text-sm font-medium text-[var(--foreground)]">
          Item name
          <Input
            name="name"
            required
            maxLength={160}
            defaultValue={item?.name ?? ""}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3"
          />
        </label>
        <label className="text-sm font-medium text-[var(--foreground)]">
          Code{" "}
          {!item ? (
            <span className="font-normal text-[var(--muted-foreground)]">
              (optional)
            </span>
          ) : null}
          <Input
            name="code"
            required={Boolean(item)}
            maxLength={100}
            defaultValue={item?.code ?? ""}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3"
          />
        </label>
        <label className="text-sm font-medium text-[var(--foreground)]">
          Type
          {item?.type === "PRODUCT" ? (
            <span className="mt-1 flex h-10 items-center rounded-xl border border-[var(--border)] bg-[var(--muted)] px-3 text-sm text-[var(--muted-foreground)]">
              PRODUCT · Managed in Products
            </span>
          ) : (
            <Select
              name="type"
              defaultValue={item?.type ?? "INGREDIENT"}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3"
            >
              {inventoryItemTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          )}
        </label>
        <label className="text-sm font-medium text-[var(--foreground)]">
          Unit
          <Input
            name="unit"
            maxLength={32}
            required
            defaultValue={item?.unit ?? ""}
            placeholder="e.g. kg, L, each"
            className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3"
          />
        </label>
        <label className="text-sm font-medium text-[var(--foreground)]">
          Description
          <Input
            name="description"
            maxLength={1000}
            defaultValue={item?.description ?? ""}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3"
          />
        </label>
        <div className="sm:col-span-2 lg:col-span-5">
          {mutation.isError ? (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {mutation.error instanceof Error
                ? mutation.error.message
                : "Unable to save the inventory item."}
            </p>
          ) : successMessage ? (
            <p role="status" className="mb-3 text-sm text-success">
              {successMessage}
            </p>
          ) : null}
          <Button
            type="submit"
            disabled={mutation.isPending}
            className="h-10 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {mutation.isPending
              ? item
                ? "Saving…"
                : "Creating…"
              : item
                ? "Save changes"
                : "Create item"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
