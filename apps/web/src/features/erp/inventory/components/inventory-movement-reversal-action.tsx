"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  inventoryKeys,
  reverseInventoryMovement,
  type InventoryMovement,
} from "@/features/erp/inventory/api/queries";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

export function InventoryMovementReversalAction({
  movement,
}: {
  movement: InventoryMovement;
}) {
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canAdjust = hasPermission(session, "inventory.adjust");
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const canReverse =
    ["STOCK_IN", "ADJUSTMENT", "WASTE"].includes(movement.type) &&
    !movement.referenceType &&
    !movement.referenceId;
  const [reversalId, setReversalId] = useState<string | null>(
    movement.reversedByMovementId ?? null,
  );
  const mutation = useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Authentication required");
      return reverseInventoryMovement(token, movement.id, {
        ...(note.trim() ? { note: note.trim() } : {}),
      });
    },
    retry: 0,
    onSuccess: async (reversal) => {
      if (tenantId) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.history(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.itemHistory(
              tenantId,
              movement.inventoryItemId,
            ),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.list(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.all(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.stockBalancesForTenant(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.item(
              tenantId,
              movement.inventoryItemId,
            ),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.movement(tenantId, movement.id),
          }),
        ]);
      }
      setConfirming(false);
      setNote("");
      setReversalId(reversal.id);
    },
  });

  if (reversalId) {
    return (
      <p className="text-xs text-[var(--muted-foreground)]">
        Reversed ·{" "}
        <Link
          href={`/app/inventory/movements/${reversalId}`}
          className="font-semibold text-[var(--primary)] hover:underline"
        >
          View reversal
        </Link>
      </p>
    );
  }
  if (!canAdjust || !canReverse) return null;

  return (
    <div className="mt-2">
      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="text-xs font-semibold text-[var(--primary)] hover:underline"
        >
          Reverse with adjustment
        </button>
      ) : (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[var(--muted-foreground)]">
            Reason (optional)
            <input
              value={note}
              maxLength={500}
              onChange={(event) => setNote(event.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 text-sm text-[var(--foreground)]"
            />
          </label>
          {mutation.isError ? (
            <p role="alert" className="text-xs text-destructive">
              {mutation.error instanceof Error
                ? mutation.error.message
                : "Unable to reverse this movement."}
            </p>
          ) : null}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
              className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              {mutation.isPending ? "Reversing..." : "Confirm reversal"}
            </button>
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={() => setConfirming(false)}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
