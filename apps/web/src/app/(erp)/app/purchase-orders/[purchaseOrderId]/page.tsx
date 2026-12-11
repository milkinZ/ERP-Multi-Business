"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CalendarDays, Warehouse, Wallet } from "lucide-react";

import {
  PageHeader,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import {
  getAllInventoryItems,
  inventoryKeys,
} from "@/features/erp/inventory/api/queries";
import {
  getSuppliers,
  supplierKeys,
} from "@/features/erp/suppliers/api/queries";
import {
  getWarehouses,
  warehouseKeys,
} from "@/features/erp/warehouses/api/queries";
import { PurchaseOrderForm } from "@/features/erp/purchase-orders/components/purchase-order-form";
import {
  cancelPurchaseOrder,
  deletePurchaseOrder,
  getPurchaseOrder,
  getPurchaseOrderReceipts,
  getPurchaseOrderReturnableReceiptItems,
  getPurchaseOrderReturns,
  purchaseOrderKeys,
  receivePurchaseOrder,
  returnPurchaseOrder,
  updatePurchaseOrderStatus,
  type PurchaseOrderStatus,
  type ReceivePurchaseOrderInput,
  type ReturnPurchaseOrderInput,
} from "@/features/erp/purchase-orders/api/queries";
import {
  cancellablePurchaseOrderStatuses,
  purchaseOrderStatusTransitions,
  purchaseOrderTransitionLabel,
} from "@/features/erp/purchase-orders/purchase-order-lifecycle";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

function statusTone(status: PurchaseOrderStatus) {
  if (status === "COMPLETED" || status === "RECEIVED")
    return "success" as const;
  if (status === "CANCELLED" || status === "REJECTED") return "danger" as const;
  if (status === "APPROVED" || status === "PARTIALLY_RECEIVED")
    return "info" as const;
  return "warning" as const;
}

type PendingReceiptSubmission = {
  key: string;
  payload: string;
  input: ReceivePurchaseOrderInput;
};

function receiptRequestPayload(input: ReceivePurchaseOrderInput) {
  const items = [...input.items].sort((left, right) =>
    left.purchaseOrderItemId.localeCompare(right.purchaseOrderItemId),
  );
  return JSON.stringify({ items, note: input.note?.trim() || null });
}

function isReceiptRequestItem(
  value: unknown,
): value is ReceivePurchaseOrderInput["items"][number] {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.purchaseOrderItemId === "string" &&
    typeof item.receivedQuantity === "number" &&
    Number.isFinite(item.receivedQuantity) &&
    item.receivedQuantity >= 0.1
  );
}

function isReceivePurchaseOrderInput(
  value: unknown,
): value is ReceivePurchaseOrderInput {
  if (typeof value !== "object" || value === null) return false;
  const input = value as Record<string, unknown>;
  return (
    Array.isArray(input.items) &&
    input.items.length > 0 &&
    input.items.every(isReceiptRequestItem) &&
    (input.note === undefined ||
      (typeof input.note === "string" && input.note.length <= 500))
  );
}

function isPendingReceiptSubmission(
  value: unknown,
): value is PendingReceiptSubmission {
  if (typeof value !== "object" || value === null) return false;
  const pending = value as Record<string, unknown>;
  return (
    typeof pending.key === "string" &&
    typeof pending.payload === "string" &&
    isReceivePurchaseOrderInput(pending.input) &&
    pending.payload === receiptRequestPayload(pending.input)
  );
}

type PendingReturnSubmission = {
  key: string;
  payload: string;
  input: ReturnPurchaseOrderInput;
};

function returnRequestPayload(input: ReturnPurchaseOrderInput) {
  const items = [...input.items].sort((left, right) =>
    left.purchaseOrderReceiptItemId.localeCompare(
      right.purchaseOrderReceiptItemId,
    ),
  );
  return JSON.stringify({ items, note: input.note?.trim() || null });
}

function isReturnPurchaseOrderInput(
  value: unknown,
): value is ReturnPurchaseOrderInput {
  if (typeof value !== "object" || value === null) return false;
  const input = value as Record<string, unknown>;
  return (
    Array.isArray(input.items) &&
    input.items.length > 0 &&
    input.items.every((item) => {
      if (typeof item !== "object" || item === null) return false;
      const returnItem = item as Record<string, unknown>;
      return (
        typeof returnItem.purchaseOrderReceiptItemId === "string" &&
        typeof returnItem.quantity === "number" &&
        Number.isFinite(returnItem.quantity) &&
        returnItem.quantity > 0
      );
    }) &&
    (input.note === undefined ||
      (typeof input.note === "string" && input.note.length <= 1000))
  );
}

function isPendingReturnSubmission(
  value: unknown,
): value is PendingReturnSubmission {
  if (typeof value !== "object" || value === null) return false;
  const pending = value as Record<string, unknown>;
  return (
    typeof pending.key === "string" &&
    typeof pending.payload === "string" &&
    isReturnPurchaseOrderInput(pending.input) &&
    pending.payload === returnRequestPayload(pending.input)
  );
}

export default function PurchaseOrderDetailPage() {
  const { purchaseOrderId } = useParams<{ purchaseOrderId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "purchase_order.read");
  const canUpdate = hasPermission(session, "purchase_order.update");
  const canDelete = hasPermission(session, "purchase_order.delete");
  const canReceive = hasPermission(session, "purchase_order.receive");
  const canTransition =
    hasPermission(session, "purchase_order.approve") &&
    hasPermission(session, "purchase_order.receive");
  const [isEditing, setIsEditing] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [unknownResult, setUnknownResult] = useState(false);
  const [receiptQuantities, setReceiptQuantities] = useState<
    Record<string, string>
  >({});
  const [receiptPage, setReceiptPage] = useState(1);
  const receiptPageSize = 10;
  useEffect(() => {
    setReceiptPage(1);
    setReturnPage(1);
    setReturnableItemsPage(1);
  }, [purchaseOrderId]);
  const [receiptNote, setReceiptNote] = useState("");
  const [receiptStorageError, setReceiptStorageError] = useState<string | null>(
    null,
  );
  const pendingReceiptKey = useRef<PendingReceiptSubmission | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<
    Record<string, string>
  >({});
  const [returnNote, setReturnNote] = useState("");
  const [returnPage, setReturnPage] = useState(1);
  const returnPageSize = 10;
  const [returnableItemsPage, setReturnableItemsPage] = useState(1);
  const returnableItemsPageSize = 100;
  const [returnStorageError, setReturnStorageError] = useState<string | null>(
    null,
  );
  const pendingReturnKey = useRef<PendingReturnSubmission | null>(null);

  const query = useQuery({
    queryKey: tenantId
      ? purchaseOrderKeys.detail(tenantId, purchaseOrderId)
      : ["purchase-orders", "unauthenticated", purchaseOrderId],
    queryFn: () => getPurchaseOrder(token as string, purchaseOrderId),
    enabled: Boolean(token && tenantId && canRead && purchaseOrderId),
    staleTime: 30_000,
  });
  const receiptsQuery = useQuery({
    queryKey: tenantId
      ? purchaseOrderKeys.receipts(
          tenantId,
          purchaseOrderId,
          (receiptPage - 1) * receiptPageSize,
          receiptPageSize,
        )
      : ["purchase-orders", "unauthenticated", purchaseOrderId, "receipts"],
    queryFn: () =>
      getPurchaseOrderReceipts(
        token as string,
        purchaseOrderId,
        (receiptPage - 1) * receiptPageSize,
        receiptPageSize,
      ),
    enabled: Boolean(token && tenantId && canRead && purchaseOrderId),
    staleTime: 30_000,
  });
  const returnsQuery = useQuery({
    queryKey: tenantId
      ? purchaseOrderKeys.returns(
          tenantId,
          purchaseOrderId,
          (returnPage - 1) * returnPageSize,
          returnPageSize,
        )
      : ["purchase-orders", "unauthenticated", purchaseOrderId, "returns"],
    queryFn: () =>
      getPurchaseOrderReturns(
        token as string,
        purchaseOrderId,
        (returnPage - 1) * returnPageSize,
        returnPageSize,
      ),
    enabled: Boolean(token && tenantId && canRead && purchaseOrderId),
    staleTime: 30_000,
  });
  const returnableReceiptItemsQuery = useQuery({
    queryKey: tenantId
      ? purchaseOrderKeys.returnableReceiptItems(
          tenantId,
          purchaseOrderId,
          (returnableItemsPage - 1) * returnableItemsPageSize,
          returnableItemsPageSize,
        )
      : [
          "purchase-orders",
          "unauthenticated",
          purchaseOrderId,
          "returnable-receipt-items",
        ],
    queryFn: () =>
      getPurchaseOrderReturnableReceiptItems(
        token as string,
        purchaseOrderId,
        (returnableItemsPage - 1) * returnableItemsPageSize,
        returnableItemsPageSize,
      ),
    enabled: Boolean(token && tenantId && canRead && purchaseOrderId),
    staleTime: 30_000,
  });
  const suppliersQuery = useQuery({
    queryKey: tenantId
      ? supplierKeys.options(tenantId)
      : ["suppliers", "unauthenticated"],
    queryFn: () => getSuppliers(token as string),
    enabled: Boolean(token && tenantId && canRead && canUpdate),
    staleTime: 60_000,
  });
  const warehousesQuery = useQuery({
    queryKey: tenantId
      ? warehouseKeys.all(tenantId)
      : ["warehouses", "unauthenticated"],
    queryFn: () => getWarehouses(token as string),
    enabled: Boolean(token && tenantId && canRead && canUpdate),
    staleTime: 60_000,
  });
  const inventoryQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.all(tenantId)
      : ["inventory", "unauthenticated"],
    queryFn: () => getAllInventoryItems(token as string),
    enabled: Boolean(token && tenantId && canRead && canUpdate),
    staleTime: 15_000,
  });
  const pendingReceiptStorageKey = tenantId
    ? `purchase-order:${tenantId}:${purchaseOrderId}:pending-receipt`
    : null;
  const pendingReturnStorageKey = tenantId
    ? `purchase-order:${tenantId}:${purchaseOrderId}:pending-return`
    : null;

  useEffect(() => {
    if (!pendingReceiptStorageKey || !query.data) return;
    let saved: string | null;
    try {
      saved = window.sessionStorage.getItem(pendingReceiptStorageKey);
    } catch {
      setReceiptStorageError(
        "Browser storage is unavailable. Verify receipt history before submitting a receipt.",
      );
      return;
    }
    if (!saved) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(saved);
    } catch {
      setReceiptStorageError(
        "Saved receipt retry data is invalid. Verify receipt history before submitting another receipt.",
      );
      return;
    }
    if (!isPendingReceiptSubmission(parsed)) {
      setReceiptStorageError(
        "Saved receipt retry data is invalid. Verify receipt history before submitting another receipt.",
      );
      return;
    }

    pendingReceiptKey.current = parsed;
    setReceiptQuantities(
      Object.fromEntries(
        parsed.input.items.map((item) => [
          item.purchaseOrderItemId,
          String(item.receivedQuantity),
        ]),
      ),
    );
    setReceiptNote(parsed.input.note ?? "");
    setMutationError(
      "A previous receipt request may still be pending. Retry without changing the quantities to reuse its idempotency key, or verify receipt history first.",
    );
    setUnknownResult(true);
  }, [pendingReceiptStorageKey, query.data]);

  useEffect(() => {
    if (!pendingReturnStorageKey || !query.data) return;
    let saved: string | null;
    try {
      saved = window.sessionStorage.getItem(pendingReturnStorageKey);
    } catch {
      setReturnStorageError(
        "Browser storage is unavailable. Verify return history before submitting a return.",
      );
      return;
    }
    if (!saved) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(saved);
    } catch {
      setReturnStorageError(
        "Saved return retry data is invalid. Verify return history before submitting another return.",
      );
      return;
    }
    if (!isPendingReturnSubmission(parsed)) {
      setReturnStorageError(
        "Saved return retry data is invalid. Verify return history before submitting another return.",
      );
      return;
    }

    pendingReturnKey.current = parsed;
    setReturnQuantities(
      Object.fromEntries(
        parsed.input.items.map((item) => [
          item.purchaseOrderReceiptItemId,
          String(item.quantity),
        ]),
      ),
    );
    setReturnNote(parsed.input.note ?? "");
    setMutationError(
      "A previous supplier return may still be pending. Retry without changing the quantities to reuse its idempotency key, or verify return history first.",
    );
    setUnknownResult(true);
  }, [pendingReturnStorageKey, query.data]);

  const invalidate = async (inventoryChanged = false) => {
    if (!tenantId) return;
    await queryClient.invalidateQueries({
      queryKey: purchaseOrderKeys.all(tenantId),
    });
    await queryClient.invalidateQueries({
      queryKey: purchaseOrderKeys.detail(tenantId, purchaseOrderId),
    });
    if (inventoryChanged) {
      await queryClient.invalidateQueries({
        queryKey: inventoryKeys.list(tenantId),
      });
      await queryClient.invalidateQueries({
        queryKey: inventoryKeys.all(tenantId),
      });
      await queryClient.invalidateQueries({
        queryKey: inventoryKeys.history(tenantId),
      });
      await queryClient.invalidateQueries({
        queryKey: inventoryKeys.stockBalancesForTenant(tenantId),
      });
    }
  };
  const statusMutation = useMutation({
    mutationFn: (status: PurchaseOrderStatus) => {
      if (!token) throw new Error("Authentication required");
      return updatePurchaseOrderStatus(token, purchaseOrderId, status);
    },
    retry: 0,
    onSuccess: async (_, status) => {
      await invalidate(
        ["PARTIALLY_RECEIVED", "RECEIVED", "COMPLETED"].includes(status),
      );
      setMutationError(null);
      setUnknownResult(false);
    },
    onError: (cause) => {
      if (!(cause instanceof ApiError)) {
        setUnknownResult(true);
        setMutationError(
          "The status request may have been processed. Verify the Purchase Order and Inventory state before trying again.",
        );
        return;
      }
      setMutationError(
        cause.status === 403
          ? "You do not have permission to change this Purchase Order status."
          : cause.message,
      );
      setUnknownResult(false);
    },
  });
  const cancelMutation = useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Authentication required");
      return cancelPurchaseOrder(token, purchaseOrderId);
    },
    retry: 0,
    onSuccess: async () => {
      await invalidate();
      setMutationError(null);
      setUnknownResult(false);
    },
    onError: (cause) => {
      setMutationError(
        cause instanceof Error
          ? cause.message
          : "Unable to cancel Purchase Order",
      );
      setUnknownResult(!(cause instanceof ApiError));
    },
  });
  const receiptMutation = useMutation({
    mutationFn: ({
      key,
      input,
    }: {
      key: string;
      input: ReceivePurchaseOrderInput;
    }) => {
      if (!token) throw new Error("Authentication required");
      return receivePurchaseOrder(token, purchaseOrderId, key, input);
    },
    retry: 0,
    onSuccess: async () => {
      if (pendingReceiptStorageKey) {
        try {
          window.sessionStorage.removeItem(pendingReceiptStorageKey);
        } catch {
          setReceiptStorageError(
            "Receipt was recorded, but retry data could not be cleared. Verify receipt history before recording another receipt.",
          );
        }
      }
      pendingReceiptKey.current = null;
      setReceiptQuantities({});
      setReceiptNote("");
      await invalidate(true);
      if (tenantId)
        await queryClient.invalidateQueries({
          queryKey: purchaseOrderKeys.receipts(tenantId, purchaseOrderId),
        });
      setMutationError(null);
      setUnknownResult(false);
    },
    onError: (cause) => {
      if (!(cause instanceof ApiError)) {
        setUnknownResult(true);
        setMutationError(
          "The receipt may have been processed. Retry without changing the quantities to reuse the same idempotency key, or refresh the Purchase Order.",
        );
        return;
      }
      setMutationError(
        cause.status === 403
          ? "You do not have permission to receive this Purchase Order."
          : cause.message,
      );
      setUnknownResult(false);
    },
  });
  const returnMutation = useMutation({
    mutationFn: ({
      key,
      input,
    }: {
      key: string;
      input: ReturnPurchaseOrderInput;
    }) => {
      if (!token) throw new Error("Authentication required");
      return returnPurchaseOrder(token, purchaseOrderId, key, input);
    },
    retry: 0,
    onSuccess: async () => {
      if (pendingReturnStorageKey) {
        try {
          window.sessionStorage.removeItem(pendingReturnStorageKey);
        } catch {
          setReturnStorageError(
            "Return was recorded, but retry data could not be cleared. Verify return history before recording another return.",
          );
        }
      }
      pendingReturnKey.current = null;
      setReturnQuantities({});
      setReturnNote("");
      await invalidate(true);
      if (tenantId)
        await queryClient.invalidateQueries({
          queryKey: purchaseOrderKeys.returns(tenantId, purchaseOrderId),
        });
      if (tenantId)
        await queryClient.invalidateQueries({
          queryKey: purchaseOrderKeys.returnableReceiptItems(
            tenantId,
            purchaseOrderId,
          ),
        });
      setMutationError(null);
      setUnknownResult(false);
    },
    onError: (cause) => {
      if (!(cause instanceof ApiError)) {
        setUnknownResult(true);
        setMutationError(
          "The supplier return may have been processed. Retry without changing the quantities to reuse the same idempotency key, or refresh return history.",
        );
        return;
      }
      setMutationError(
        cause.status === 403
          ? "You do not have permission to return this Purchase Order."
          : cause.message,
      );
      setUnknownResult(false);
    },
  });
  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Authentication required");
      return deletePurchaseOrder(token, purchaseOrderId);
    },
    retry: 0,
    onSuccess: async () => {
      await invalidate();
      router.push("/app/purchase-orders");
    },
    onError: (cause) =>
      setMutationError(
        cause instanceof Error
          ? cause.message
          : "Unable to delete Purchase Order",
      ),
  });

  if (!canRead)
    return (
      <UnavailableState
        title="Purchase Order access is restricted"
        description="Your current tenant session does not include the purchase_order.read permission."
      />
    );
  if (query.isPending)
    return <div className="h-56 animate-pulse rounded-xl bg-muted" />;
  if (query.isError)
    return (
      <UnavailableState
        title="Unable to load Purchase Order"
        description={
          query.error instanceof ApiError &&
          (query.error.status === 400 || query.error.status === 404)
            ? "This Purchase Order was not found in the current tenant."
            : "The Purchase Order detail API could not be reached."
        }
      />
    );
  if (!query.data)
    return (
      <UnavailableState
        title="Purchase Order not found"
        description="The API returned no Purchase Order for this tenant-scoped route."
      />
    );
  const order = query.data;
  const suppliers = suppliersQuery.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const inventoryItems = inventoryQuery.data ?? [];
  const canEdit =
    canUpdate && (order.status === "DRAFT" || order.status === "PENDING");
  const canReceiveNow =
    canReceive &&
    (order.status === "APPROVED" || order.status === "PARTIALLY_RECEIVED");
  const canCancel =
    canUpdate && cancellablePurchaseOrderStatuses.includes(order.status);
  const canReturnNow =
    canReceive &&
    Boolean(order.warehouseId) &&
    (returnableReceiptItemsQuery.data?.data.some(
      (item) => item.returnableQuantity > 1e-9,
    ) ??
      false);
  const summaryItems = [
    {
      label: "Supplier",
      value: order.Supplier?.name ?? order.supplierId,
      icon: Building2,
    },
    {
      label: "Warehouse",
      value: order.Warehouse?.name ?? order.warehouseId ?? "Unassigned",
      icon: Warehouse,
    },
    {
      label: "Total",
      value: order.currencyCode
        ? new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: order.currencyCode,
            maximumFractionDigits: 2,
          }).format(order.totalAmount)
        : new Intl.NumberFormat("en-US", {
            maximumFractionDigits: 2,
          }).format(order.totalAmount),
      icon: Wallet,
    },
    {
      label: "Created",
      value: new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
      }).format(new Date(order.createdAt)),
      icon: CalendarDays,
    },
  ];
  const lifecycleStatuses = canTransition
    ? purchaseOrderStatusTransitions[order.status]
    : [];
  const hasLifecycleActions = lifecycleStatuses.length > 0 || canCancel;

  const submitReceipt = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (receiptStorageError) return;
    const requestedItems = order.PurchaseOrderItem.filter((item) =>
      receiptQuantities[item.id]?.trim(),
    ).map((item) => ({
      purchaseOrderItemId: item.id,
      receivedQuantity: Number(receiptQuantities[item.id]),
    }));

    if (
      !requestedItems.length ||
      requestedItems.some(
        (item) =>
          !Number.isFinite(item.receivedQuantity) ||
          item.receivedQuantity < 0.1,
      )
    ) {
      setUnknownResult(false);
      setMutationError(
        "Enter a received quantity of at least 0.1 for one or more items.",
      );
      return;
    }

    const input: ReceivePurchaseOrderInput = {
      items: requestedItems,
      ...(receiptNote.trim() ? { note: receiptNote.trim() } : {}),
    };
    const payload = receiptRequestPayload(input);
    const key =
      pendingReceiptKey.current?.payload === payload
        ? pendingReceiptKey.current.key
        : crypto.randomUUID();
    const pendingSubmission = { payload, key, input };
    if (!pendingReceiptStorageKey) {
      setReceiptStorageError(
        "The Purchase Order tenant context is unavailable. The receipt request was not sent.",
      );
      return;
    }
    try {
      window.sessionStorage.setItem(
        pendingReceiptStorageKey,
        JSON.stringify(pendingSubmission),
      );
    } catch {
      setReceiptStorageError(
        "Unable to save receipt retry data in this browser. The receipt request was not sent.",
      );
      return;
    }
    pendingReceiptKey.current = pendingSubmission;
    setMutationError(null);
    setUnknownResult(false);
    receiptMutation.mutate({ key, input });
  };

  const submitReturn = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (returnStorageError) return;
    if (
      returnableReceiptItemsQuery.isPending ||
      returnableReceiptItemsQuery.isError
    ) {
      setMutationError(
        "Returnable receipt quantities could not be verified. Refresh the receipt list before submitting.",
      );
      setUnknownResult(false);
      return;
    }
    const requestedItems = returnableReceiptItemsQuery.data.data
      .filter((item) => returnQuantities[item.id]?.trim())
      .map((item) => ({
        purchaseOrderReceiptItemId: item.id,
        quantity: Number(returnQuantities[item.id]),
        remaining: item.returnableQuantity,
      }));
    if (
      !requestedItems.length ||
      requestedItems.some(
        (item) =>
          !Number.isFinite(item.quantity) ||
          item.quantity < 0.000001 ||
          item.quantity - item.remaining > 1e-9,
      )
    ) {
      setUnknownResult(false);
      setMutationError(
        "Enter valid return quantities that do not exceed the received and not-yet-returned quantity.",
      );
      return;
    }
    const input: ReturnPurchaseOrderInput = {
      items: requestedItems.map(({ purchaseOrderReceiptItemId, quantity }) => ({
        purchaseOrderReceiptItemId,
        quantity,
      })),
      ...(returnNote.trim() ? { note: returnNote.trim() } : {}),
    };
    const payload = returnRequestPayload(input);
    const pending = pendingReturnKey.current;
    if (pending && pending.payload !== payload) {
      setMutationError(
        "Retry or resolve the pending return before changing its quantities.",
      );
      setUnknownResult(true);
      return;
    }
    const key = pending?.key ?? crypto.randomUUID();
    const pendingSubmission = { payload, key, input };
    if (!pendingReturnStorageKey) {
      setReturnStorageError(
        "The Purchase Order tenant context is unavailable. The return request was not sent.",
      );
      return;
    }
    try {
      window.sessionStorage.setItem(
        pendingReturnStorageKey,
        JSON.stringify(pendingSubmission),
      );
    } catch {
      setReturnStorageError(
        "Unable to save return retry data in this browser. The return request was not sent.",
      );
      return;
    }
    pendingReturnKey.current = pendingSubmission;
    setMutationError(null);
    setUnknownResult(false);
    returnMutation.mutate({ key, input });
  };

  return (
    <>
      <PageHeader
        eyebrow="Tenant application / procurement"
        title={order.poNumber}
        description="Purchase Order detail and lifecycle state returned by the transactional backend API."
        actions={
          <div className="flex w-full min-w-0 flex-col gap-2 lg:w-auto">
            <div
              id="lifecycle-actions"
              role="group"
              aria-label="Purchase Order lifecycle actions"
              className="flex flex-wrap items-center gap-2"
            >
              <StatusBadge tone={statusTone(order.status)}>
                {order.status}
              </StatusBadge>
              {!isEditing && hasLifecycleActions ? (
                <>
                  {lifecycleStatuses.map((nextStatus) => (
                    <button
                      key={nextStatus}
                      type="button"
                      disabled={statusMutation.isPending}
                      onClick={() => {
                        setMutationError(null);
                        setUnknownResult(false);
                        statusMutation.mutate(nextStatus);
                      }}
                      className="cursor-pointer rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {statusMutation.isPending &&
                      statusMutation.variables === nextStatus
                        ? "Updating..."
                        : purchaseOrderTransitionLabel(nextStatus)}
                    </button>
                  ))}
                  {canCancel ? (
                    <button
                      type="button"
                      disabled={cancelMutation.isPending}
                      onClick={() => {
                        const partial = order.PurchaseOrderItem.some(
                          (item) => item.receivedQuantity > 0,
                        );
                        const action = partial
                          ? "Cancel the remaining unreceived quantities"
                          : "Cancel this Purchase Order";
                        if (
                          window.confirm(`${action} for ${order.poNumber}?`)
                        ) {
                          setMutationError(null);
                          setUnknownResult(false);
                          cancelMutation.mutate();
                        }
                      }}
                      className="cursor-pointer rounded-xl border border-destructive/30 px-3 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {cancelMutation.isPending
                        ? "Cancelling..."
                        : "Cancel"}
                    </button>
                  ) : null}
                </>
              ) : null}
            </div>
            <span
              role="separator"
              aria-orientation="horizontal"
              className="h-px w-full bg-[var(--border)]"
            />
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:justify-end">
              {!isEditing && canEdit ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(true);
                    setMutationError(null);
                  }}
                  className="w-full rounded-xl bg-[var(--primary)] px-4 py-2 text-center text-sm font-semibold text-primary-foreground hover:opacity-90 sm:w-auto"
                >
                  Edit Purchase Order
                </button>
              ) : null}
              {!isEditing && canDelete && order.status === "DRAFT" ? (
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete ${order.poNumber}? This cannot be undone.`,
                      )
                    )
                      deleteMutation.mutate();
                  }}
                  className="w-full rounded-xl border border-destructive/30 px-4 py-2 text-center text-sm font-semibold text-destructive hover:bg-destructive/10 sm:w-auto"
                >
                  {deleteMutation.isPending
                    ? "Deleting…"
                    : "Delete Purchase Order"}
                </button>
              ) : null}
              <Link
                href="/app/purchase-orders"
                className="inline-flex w-full items-center justify-center rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] sm:w-auto"
              >
                Back to Purchase Orders
              </Link>
            </div>
          </div>
        }
      />
      {mutationError ? (
        <p
          role="alert"
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${unknownResult ? "border-warning/30 bg-warning/10 text-warning" : "border-destructive/30 bg-destructive/10 text-destructive"}`}
        >
          {mutationError}
        </p>
      ) : null}
      {receiptStorageError ? (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning"
        >
          {receiptStorageError}
        </p>
      ) : null}
      {returnStorageError ? (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning"
        >
          {returnStorageError}
        </p>
      ) : null}
      {isEditing && canEdit ? (
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <SectionHeader
            eyebrow="Transaction action"
            title="Edit Purchase Order"
          />
          {suppliersQuery.isPending ||
          warehousesQuery.isPending ||
          inventoryQuery.isPending ? (
            <div className="h-32 animate-pulse rounded-2xl bg-muted" />
          ) : (
            <PurchaseOrderForm
              purchaseOrder={order}
              suppliers={suppliers}
              warehouses={warehouses}
              inventoryItems={inventoryItems}
              onSaved={() => {
                setIsEditing(false);
                query.refetch();
              }}
            />
          )}
        </section>
      ) : (
        <>
          <section
            aria-label="Purchase Order overview"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4"
          >
            {summaryItems.map(({ label, value, icon: Icon }) => (
              <article
                key={label}
                className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
                    {label}
                  </p>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                    <Icon aria-hidden="true" size={16} />
                  </span>
                </div>
                <p className="mt-3 break-words text-sm font-semibold text-[var(--foreground)] sm:text-base">
                  {value}
                </p>
              </article>
            ))}
          </section>
          {canReturnNow ? (
            <section className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-5">
              <SectionHeader
                eyebrow="Supplier return"
                title="Return received stock"
              />
              <p className="mb-4 text-sm text-muted-foreground">
                Returns are limited to received quantities and stock currently
                available in the receiving warehouse. Reserved stock cannot be
                returned; inventory valuation determines the outgoing cost.
              </p>
              <form onSubmit={submitReturn} className="space-y-4">
                <div className="hidden overflow-x-auto rounded-2xl border border-border md:block">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-muted text-muted-foreground">
                      <tr>
                        {[
                          "Inventory item",
                          "Received",
                          "Previously returned",
                          "Return now",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {returnableReceiptItemsQuery.data?.data.map((item) => {
                        return (
                          <tr key={item.id} className="border-t border-border">
                            <td className="px-4 py-3">
                              {item.InventoryItem.name}
                              <p className="text-xs text-muted-foreground">
                                GR {item.Receipt.id}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              {item.receivedQuantity}
                            </td>
                            <td className="px-4 py-3">
                              {item.returnedQuantity}
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                min="0.000001"
                                max={item.returnableQuantity}
                                step="any"
                                value={returnQuantities[item.id] ?? ""}
                                disabled={
                                  item.returnableQuantity <= 0 ||
                                  returnMutation.isPending ||
                                  Boolean(returnStorageError) ||
                                  returnableReceiptItemsQuery.isPending ||
                                  returnableReceiptItemsQuery.isError
                                }
                                onChange={(change) =>
                                  setReturnQuantities((current) => ({
                                    ...current,
                                    [item.id]: change.target.value,
                                  }))
                                }
                                className="h-10 w-36 rounded-lg border border-border bg-background px-3"
                                aria-label={`Quantity returned for ${item.InventoryItem.name}, receipt ${item.Receipt.id}`}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-3 md:hidden">
                  {returnableReceiptItemsQuery.data?.data.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-border bg-background p-4"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold">
                          {item.InventoryItem.name}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          GR {item.Receipt.id}
                        </p>
                      </div>
                      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <dt className="text-xs text-muted-foreground">
                            Received
                          </dt>
                          <dd className="mt-1 font-medium">
                            {item.receivedQuantity}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">
                            Previously returned
                          </dt>
                          <dd className="mt-1 font-medium">
                            {item.returnedQuantity}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <label className="block text-xs text-muted-foreground">
                            Return now
                            <input
                              type="number"
                              min="0.000001"
                              max={item.returnableQuantity}
                              step="any"
                              value={returnQuantities[item.id] ?? ""}
                              disabled={
                                item.returnableQuantity <= 0 ||
                                returnMutation.isPending ||
                                Boolean(returnStorageError) ||
                                returnableReceiptItemsQuery.isPending ||
                                returnableReceiptItemsQuery.isError
                              }
                              onChange={(change) =>
                                setReturnQuantities((current) => ({
                                  ...current,
                                  [item.id]: change.target.value,
                                }))
                              }
                              className="mt-1 h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
                              aria-label={`Quantity returned for ${item.InventoryItem.name}, receipt ${item.Receipt.id}`}
                            />
                          </label>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
                {returnableReceiptItemsQuery.data &&
                returnableReceiptItemsQuery.data.pagination.pages > 1 ? (
                  <div className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-muted-foreground">
                      Receipt items · Page {returnableItemsPage} of{" "}
                      {returnableReceiptItemsQuery.data.pagination.pages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={
                          returnableItemsPage <= 1 ||
                          returnableReceiptItemsQuery.isFetching
                        }
                        onClick={() =>
                          setReturnableItemsPage((value) => value - 1)
                        }
                        className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={
                          returnableItemsPage >=
                            returnableReceiptItemsQuery.data.pagination.pages ||
                          returnableReceiptItemsQuery.isFetching
                        }
                        onClick={() =>
                          setReturnableItemsPage((value) => value + 1)
                        }
                        className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                ) : null}
                <label className="block text-sm font-medium">
                  Return note (optional)
                  <input
                    value={returnNote}
                    maxLength={1000}
                    disabled={Boolean(returnStorageError)}
                    onChange={(change) => setReturnNote(change.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3"
                  />
                </label>
                <button
                  type="submit"
                  disabled={
                    returnMutation.isPending ||
                    Boolean(returnStorageError) ||
                    returnableReceiptItemsQuery.isPending ||
                    returnableReceiptItemsQuery.isError
                  }
                  className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {returnMutation.isPending
                    ? "Recording return..."
                    : "Record supplier return"}
                </button>
              </form>
            </section>
          ) : null}
          <section className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-5">
            <SectionHeader eyebrow="Ordered items" title="Line items" />
            <div className="hidden overflow-x-auto rounded-2xl border border-border md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-muted text-muted-foreground">
                  <tr>
                    {[
                      "Inventory item",
                      "Ordered",
                      "Received",
                      "Unit price",
                      "Subtotal",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {order.PurchaseOrderItem.map((item) => (
                    <tr key={item.id} className="border-t border-border">
                      <td className="px-4 py-4 font-medium text-foreground">
                        {item.InventoryItem?.name ?? item.inventoryItemId}
                        <p className="text-xs text-muted-foreground">
                          {item.InventoryItem?.code ?? ""}
                        </p>
                      </td>
                      <td className="px-4 py-4">{item.quantity}</td>
                      <td className="px-4 py-4">{item.receivedQuantity}</td>
                      <td className="px-4 py-4">{item.unitPrice}</td>
                      <td className="px-4 py-4">{item.subtotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 md:hidden">
              {order.PurchaseOrderItem.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-border bg-background p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">
                        {item.InventoryItem?.name ?? item.inventoryItemId}
                      </p>
                      {item.InventoryItem?.code ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.InventoryItem.code}
                        </p>
                      ) : null}
                    </div>
                    <p className="shrink-0 text-right text-sm font-semibold">
                      {item.subtotal}
                      <span className="mt-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Subtotal
                      </span>
                    </p>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Ordered</dt>
                      <dd className="mt-1 font-medium">{item.quantity}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Received</dt>
                      <dd className="mt-1 font-medium">
                        {item.receivedQuantity}
                      </dd>
                    </div>
                    <div className="col-span-2 border-t border-border pt-3">
                      <dt className="text-xs text-muted-foreground">Unit price</dt>
                      <dd className="mt-1 font-medium">{item.unitPrice}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Received quantities and totals are backend-authoritative.
            </p>
          </section>
          {canReceiveNow ? (
            <section
              id="receive-purchase-order"
              className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-5"
            >
              <SectionHeader
                eyebrow="Inventory receipt"
                title="Receive items"
              />
              <p className="mb-4 text-sm text-muted-foreground">
                Enter quantities received in this delivery. Values are
                incremental, and quantities above the remaining order amount are
                rejected.
              </p>
              <form onSubmit={submitReceipt} className="space-y-4">
                <div className="hidden overflow-x-auto rounded-2xl border border-border md:block">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-muted text-muted-foreground">
                      <tr>
                        {["Inventory item", "Remaining", "Received now"].map(
                          (heading) => (
                            <th
                              key={heading}
                              className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                            >
                              {heading}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {order.PurchaseOrderItem.map((item) => {
                        const remaining = Math.max(
                          0,
                          item.quantity - item.receivedQuantity,
                        );
                        return (
                          <tr key={item.id} className="border-t border-border">
                            <td className="px-4 py-3 font-medium">
                              {item.InventoryItem?.name ?? item.inventoryItemId}
                            </td>
                            <td className="px-4 py-3">
                              {remaining} {item.InventoryItem?.unit ?? ""}
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                min="0.1"
                                max={remaining}
                                step="any"
                                value={receiptQuantities[item.id] ?? ""}
                                disabled={
                                  remaining <= 0 ||
                                  receiptMutation.isPending ||
                                  Boolean(receiptStorageError)
                                }
                                onChange={(change) =>
                                  setReceiptQuantities((current) => ({
                                    ...current,
                                    [item.id]: change.target.value,
                                  }))
                                }
                                className="h-10 w-36 rounded-lg border border-border bg-background px-3"
                                aria-label={`Quantity received for ${item.InventoryItem?.name ?? item.inventoryItemId}`}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-3 md:hidden">
                  {order.PurchaseOrderItem.map((item) => {
                    const remaining = Math.max(
                      0,
                      item.quantity - item.receivedQuantity,
                    );
                    const itemName =
                      item.InventoryItem?.name ?? item.inventoryItemId;
                    return (
                      <article
                        key={item.id}
                        className="rounded-2xl border border-border bg-background p-4"
                      >
                        <p className="break-words text-sm font-semibold">
                          {itemName}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Remaining: {remaining}{" "}
                          {item.InventoryItem?.unit ?? ""}
                        </p>
                        <label className="mt-4 block text-xs text-muted-foreground">
                          Received now
                          <input
                            type="number"
                            min="0.1"
                            max={remaining}
                            step="any"
                            value={receiptQuantities[item.id] ?? ""}
                            disabled={
                              remaining <= 0 ||
                              receiptMutation.isPending ||
                              Boolean(receiptStorageError)
                            }
                            onChange={(change) =>
                              setReceiptQuantities((current) => ({
                                ...current,
                                [item.id]: change.target.value,
                              }))
                            }
                            className="mt-1 h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
                            aria-label={`Quantity received for ${itemName}`}
                          />
                        </label>
                      </article>
                    );
                  })}
                </div>
                <label className="block text-sm font-medium">
                  Receipt note (optional)
                  <input
                    value={receiptNote}
                    maxLength={500}
                    disabled={Boolean(receiptStorageError)}
                    onChange={(change) => setReceiptNote(change.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3"
                  />
                </label>
                <button
                  type="submit"
                  disabled={
                    receiptMutation.isPending || Boolean(receiptStorageError)
                  }
                  className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {receiptMutation.isPending
                    ? "Recording receipt..."
                    : "Record receipt"}
                </button>
              </form>
            </section>
          ) : null}
          <section className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-5">
            <SectionHeader
              eyebrow="Receipt audit trail"
              title="Receipt history"
            />
            {receiptsQuery.isPending ? (
              <p className="text-sm text-muted-foreground">
                Loading receipt history...
              </p>
            ) : receiptsQuery.isError ? (
              <p role="alert" className="text-sm text-destructive">
                Unable to load the receipt history.
              </p>
            ) : !receiptsQuery.data?.data.length ? (
              <p className="text-sm text-muted-foreground">
                No receipts have been recorded.
              </p>
            ) : (
              <div className="space-y-4">
                {receiptsQuery.data.data.map((receipt) => (
                  <article
                    key={receipt.id}
                    className="rounded-xl border border-border p-4"
                  >
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-semibold">
                        {receipt.statusAfter.replaceAll("_", " ")}
                      </span>
                      <time
                        dateTime={receipt.createdAt}
                        className="text-muted-foreground"
                      >
                        {new Date(receipt.createdAt).toLocaleString()}
                      </time>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Recorded by{" "}
                      {receipt.User?.email ?? receipt.createdById ?? "unknown"}
                      {receipt.note ? ` · ${receipt.note}` : ""}
                    </p>
                    <ul className="mt-3 space-y-1 text-sm">
                      {receipt.Items.map((item) => (
                        <li key={item.id}>
                          {item.InventoryItem?.name ?? item.inventoryItemId}: +
                          {item.receivedQuantity}{" "}
                          {item.InventoryItem?.unit ?? ""}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
                <div className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-muted-foreground">
                    {receiptsQuery.data.pagination.total} receipt
                    {receiptsQuery.data.pagination.total === 1 ? "" : "s"} ·
                    Page {receiptPage} of{" "}
                    {Math.max(receiptsQuery.data.pagination.pages, 1)}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={receiptPage <= 1 || receiptsQuery.isFetching}
                      onClick={() => setReceiptPage((value) => value - 1)}
                      className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={
                        receiptPage >= receiptsQuery.data.pagination.pages ||
                        receiptsQuery.isFetching
                      }
                      onClick={() => setReceiptPage((value) => value + 1)}
                      className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
          <section className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-5">
            <SectionHeader
              eyebrow="Return audit trail"
              title="Supplier return history"
            />
            {returnsQuery.isPending ? (
              <p className="text-sm text-muted-foreground">
                Loading return history...
              </p>
            ) : returnsQuery.isError ? (
              <p role="alert" className="text-sm text-destructive">
                Unable to load the return history.
              </p>
            ) : !returnsQuery.data?.data.length ? (
              <p className="text-sm text-muted-foreground">
                No supplier returns have been recorded.
              </p>
            ) : (
              <div className="space-y-4">
                {returnsQuery.data.data.map((record) => (
                  <article
                    key={record.id}
                    className="rounded-xl border border-border p-4"
                  >
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-semibold">
                        Supplier credit (pre-tax): {record.creditAmount}{" "}
                        {record.currencyCode ?? ""}
                      </span>
                      <time
                        dateTime={record.createdAt}
                        className="text-muted-foreground"
                      >
                        {new Date(record.createdAt).toLocaleString()}
                      </time>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Recorded by{" "}
                      {record.User?.email ?? record.createdById ?? "unknown"}
                      {record.note ? ` · ${record.note}` : ""}
                    </p>
                    <ul className="mt-3 space-y-1 text-sm">
                      {record.Items.map((item) => (
                        <li key={item.id}>
                          {item.InventoryItem?.name ?? item.inventoryItemId}: -
                          {item.quantity} {item.unit ?? ""} · GR{" "}
                          {item.ReceiptItem?.receiptId ?? "unknown"}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
                <div className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-muted-foreground">
                    {returnsQuery.data.pagination.total} return
                    {returnsQuery.data.pagination.total === 1 ? "" : "s"} · Page{" "}
                    {returnPage} of{" "}
                    {Math.max(returnsQuery.data.pagination.pages, 1)}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={returnPage <= 1 || returnsQuery.isFetching}
                      onClick={() => setReturnPage((value) => value - 1)}
                      className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={
                        returnPage >= returnsQuery.data.pagination.pages ||
                        returnsQuery.isFetching
                      }
                      onClick={() => setReturnPage((value) => value + 1)}
                      className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
