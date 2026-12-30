"use client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import {
  TableActionButton,
  TableActionLink,
} from "@/components/data-display/table-actions";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/client";
import {
  EmptyState,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import {
  cancelWarehouseTransfer,
  createWarehouseTransfer,
  getInventoryItem,
  getInventoryItems,
  getWarehouseTransfers,
  inventoryKeys,
  receiveWarehouseTransfer,
  shipWarehouseTransfer,
  type CreateWarehouseTransferInput,
  type InventoryItem,
  type ReceiveWarehouseTransferInput,
  type WarehouseTransfer,
} from "@/features/erp/inventory/api/queries";
import {
  getWarehouses,
  warehouseKeys,
  type Warehouse,
} from "@/features/erp/warehouses/api/queries";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";
import { usePreferences } from "@/providers/preferences-provider";
import { getIntlLocale } from "@/lib/i18n";

type DraftLine = { rowId: string; inventoryItemId: string; quantity: string };
type PendingCreate = {
  key: string;
  payload: string;
  input: CreateWarehouseTransferInput;
};
type PendingReceipt = {
  key: string;
  payload: string;
  input: ReceiveWarehouseTransferInput;
};

const EMPTY_INVENTORY_ITEMS: InventoryItem[] = [];

function InventoryItemPicker({
  label,
  placeholder,
  emptyMessage,
  loadingMessage,
  errorMessage,
  selectedIds,
  value,
  disabled,
  onItemDetails,
  onChange,
}: {
  label: string;
  placeholder: string;
  emptyMessage: string;
  loadingMessage: string;
  errorMessage: string;
  selectedIds: string[];
  value: string;
  disabled: boolean;
  onItemDetails: (item: InventoryItem) => void;
  onChange: (value: string) => void;
}) {
  const inputId = React.useId();
  const token = useAuthStore((state) => state.accessToken);
  const tenantId = useAuthStore((state) => state.session?.tenantId);
  const { t } = usePreferences();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [search]);

  const queryParams = {
    page: 1,
    limit: 100,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
  };
  const itemsQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.list(tenantId, queryParams)
      : ["inventory", "unauthenticated", "picker", debouncedSearch],
    queryFn: () => getInventoryItems(token as string, queryParams),
    enabled: Boolean(token && tenantId),
    placeholderData: (previousData) => previousData,
    staleTime: 30_000,
  });
  const results = itemsQuery.data?.data ?? EMPTY_INVENTORY_ITEMS;
  const currentSelection = results.find((item) => item.id === value);
  const selectedItemQuery = useQuery({
    queryKey:
      tenantId && value
        ? inventoryKeys.item(tenantId, value)
        : ["inventory-item", "unselected"],
    queryFn: () => getInventoryItem(token as string, value),
    enabled: Boolean(
      token && tenantId && value && !currentSelection,
    ),
    staleTime: 30_000,
  });

  useEffect(() => {
    for (const item of results) onItemDetails(item);
  }, [onItemDetails, results]);

  useEffect(() => {
    if (selectedItemQuery.data) onItemDetails(selectedItemQuery.data);
  }, [onItemDetails, selectedItemQuery.data]);

  const availableItems = results.filter(
    (item) => item.id === value || !selectedIds.includes(item.id),
  );
  const options: ComboboxOption[] = availableItems.map((item) => ({
    id: item.id,
    label: item.name,
    description: `${item.code} · ${item.unit ?? t("Unit not set")}`,
  }));
  const selectedInventoryItem =
    currentSelection ??
    (selectedItemQuery.data?.id === value ? selectedItemQuery.data : undefined);
  const selectedOption = selectedInventoryItem
    ? {
        id: selectedInventoryItem.id,
        label: selectedInventoryItem.name,
        description: `${selectedInventoryItem.code} · ${selectedInventoryItem.unit ?? t("Unit not set")}`,
      }
    : undefined;

  return (
    <div className="space-y-1">
      <label
        htmlFor={inputId}
        className="text-sm font-medium text-[var(--foreground)]"
      >
        {label}
      </label>
      {itemsQuery.isPending ? (
        <p role="status" className="text-xs text-muted-foreground">
          {loadingMessage}
        </p>
      ) : null}
      {itemsQuery.isError || selectedItemQuery.isError ? (
        <p role="alert" className="text-xs text-destructive">
          {errorMessage}
        </p>
      ) : null}
      <Combobox
        label={label}
        id={inputId}
        name={`${inputId}-search`}
        placeholder={placeholder}
        items={options}
        value={value}
        selectedItem={selectedOption}
        required
        onSearchChange={setSearch}
        onChange={(nextValue) => {
          onChange(nextValue);
        }}
        disabled={disabled || (!itemsQuery.data && itemsQuery.isPending)}
        emptyMessage={emptyMessage}
        showOptionsLabel={t("Show inventory item options")}
        hideOptionsLabel={t("Hide inventory item options")}
      />
    </div>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function canonicalCreatePayload(input: CreateWarehouseTransferInput) {
  const items = [...input.items].sort((left, right) =>
    left.inventoryItemId.localeCompare(right.inventoryItemId),
  );
  return JSON.stringify({
    sourceWarehouseId: input.sourceWarehouseId,
    destinationWarehouseId: input.destinationWarehouseId,
    items,
    note: input.note?.trim() || null,
  });
}

function canonicalReceiptPayload(input: ReceiveWarehouseTransferInput) {
  const items = [...input.items].sort((left, right) =>
    left.transferItemId.localeCompare(right.transferItemId),
  );
  return JSON.stringify({ items, note: input.note?.trim() || null });
}

function isCreateInput(value: unknown): value is CreateWarehouseTransferInput {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    value.items.length < 1 ||
    value.items.length > 100
  )
    return false;
  return (
    typeof value.sourceWarehouseId === "string" &&
    typeof value.destinationWarehouseId === "string" &&
    value.items.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.inventoryItemId === "string" &&
        typeof entry.quantity === "number" &&
        Number.isFinite(entry.quantity) &&
        entry.quantity >= 0.1,
    ) &&
    (value.note === undefined ||
      (typeof value.note === "string" && value.note.length <= 500))
  );
}

function isReceiptInput(
  value: unknown,
): value is ReceiveWarehouseTransferInput {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    value.items.length < 1 ||
    value.items.length > 100
  )
    return false;
  return (
    value.items.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.transferItemId === "string" &&
        typeof entry.receivedQuantity === "number" &&
        Number.isFinite(entry.receivedQuantity) &&
        entry.receivedQuantity > 0,
    ) &&
    (value.note === undefined ||
      (typeof value.note === "string" && value.note.length <= 500))
  );
}

function isPendingCreate(value: unknown): value is PendingCreate {
  return (
    isRecord(value) &&
    typeof value.key === "string" &&
    typeof value.payload === "string" &&
    isCreateInput(value.input) &&
    value.payload === canonicalCreatePayload(value.input)
  );
}

function isPendingReceipt(value: unknown): value is PendingReceipt {
  return (
    isRecord(value) &&
    typeof value.key === "string" &&
    typeof value.payload === "string" &&
    isReceiptInput(value.input) &&
    value.payload === canonicalReceiptPayload(value.input)
  );
}

function statusTone(status: WarehouseTransfer["status"]) {
  if (status === "RECEIVED") return "success" as const;
  if (status === "CANCELLED") return "danger" as const;
  if (status === "IN_TRANSIT" || status === "PARTIALLY_RECEIVED")
    return "info" as const;
  return "warning" as const;
}

function confirmedRejection(error: unknown) {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 409
  );
}

export function WarehouseTransferWorkspace() {
  const { locale, t } = usePreferences();
  const intlLocale = getIntlLocale(locale);
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "inventory.read");
  const canAdjust = hasPermission(session, "inventory.adjust");
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [transferPage, setTransferPage] = useState(1);
  const [transferPageSize, setTransferPageSize] = useState(10);
  const [transferSearchDraft, setTransferSearchDraft] = useState("");
  const [transferSearch, setTransferSearch] = useState("");
  const [transferStatus, setTransferStatus] = useState<
    WarehouseTransfer["status"] | ""
  >("");
  const [sourceWarehouseId, setSourceWarehouseId] = useState("");
  const [destinationWarehouseId, setDestinationWarehouseId] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([
    { rowId: "line-1", inventoryItemId: "", quantity: "" },
  ]);
  const [selectedItemUnits, setSelectedItemUnits] = useState<
    Record<string, string | null | undefined>
  >({});
  const [transferNote, setTransferNote] = useState("");
  const [receiptQuantities, setReceiptQuantities] = useState<
    Record<string, Record<string, string>>
  >({});
  const [receiptNotes, setReceiptNotes] = useState<Record<string, string>>({});
  const [pendingCreate, setPendingCreate] = useState(false);
  const [pendingReceipts, setPendingReceipts] = useState<
    Record<string, boolean>
  >({});
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [unknownResult, setUnknownResult] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const pendingCreateRef = useRef<PendingCreate | null>(null);
  const pendingReceiptRefs = useRef(new Map<string, PendingReceipt>());
  const registerSelectedItem = useCallback((item: InventoryItem) => {
    setSelectedItemUnits((current) => {
      if (current[item.id] === item.unit) return current;
      return { ...current, [item.id]: item.unit };
    });
  }, []);

  const transfersQuery = useQuery({
    queryKey: tenantId
      ? [...inventoryKeys.transfers(tenantId), transferPage, transferPageSize]
      : ["inventory-transfers", "unauthenticated"],
    queryFn: () =>
      getWarehouseTransfers(
        token as string,
        (transferPage - 1) * transferPageSize,
        transferPageSize,
      ),
    enabled: Boolean(token && tenantId && canRead),
    placeholderData: (previousData) => previousData,
    staleTime: 15_000,
  });
  const warehousesQuery = useQuery({
    queryKey: tenantId
      ? warehouseKeys.all(tenantId)
      : ["warehouses", "unauthenticated"],
    queryFn: () => getWarehouses(token as string),
    enabled: Boolean(token && tenantId && canRead && canAdjust && isCreateOpen),
    staleTime: 30_000,
  });
  const createStorageKey = tenantId
    ? `warehouse-transfer:${tenantId}:pending-create`
    : null;

  useEffect(() => {
    if (!createStorageKey || !canAdjust) return;
    let stored: string | null;
    try {
      stored = window.sessionStorage.getItem(createStorageKey);
    } catch {
      setStorageError(
        "Browser storage is unavailable. Transfer mutations are disabled to preserve safe retries.",
      );
      return;
    }
    if (!stored) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(stored);
    } catch {
      setStorageError(
        "Saved transfer retry data is invalid. Clear the invalid session data before submitting.",
      );
      return;
    }
    if (!isPendingCreate(parsed)) {
      setStorageError(
        "Saved transfer retry data is invalid. Clear the invalid session data before submitting.",
      );
      return;
    }
    pendingCreateRef.current = parsed;
    setIsCreateOpen(true);
    setPendingCreate(true);
    setSourceWarehouseId(parsed.input.sourceWarehouseId);
    setDestinationWarehouseId(parsed.input.destinationWarehouseId);
    setTransferNote(parsed.input.note ?? "");
    setLines(
      parsed.input.items.map((item, index) => ({
        rowId: `restored-${index}`,
        inventoryItemId: item.inventoryItemId,
        quantity: String(item.quantity),
      })),
    );
    setMutationError(
      "A previous transfer request may still be pending. Retry with the saved details to reuse its idempotency key.",
    );
    setUnknownResult(true);
  }, [canAdjust, createStorageKey]);

  useEffect(() => {
    const transfers = transfersQuery.data?.data;
    if (!tenantId || !transfers) return;
    for (const transfer of transfers) {
      if (pendingReceiptRefs.current.has(transfer.id)) continue;
      const storageKey = `warehouse-transfer:${tenantId}:${transfer.id}:pending-receipt`;
      let stored: string | null;
      try {
        stored = window.sessionStorage.getItem(storageKey);
      } catch {
        setStorageError(
          "Browser storage is unavailable. Transfer mutations are disabled to preserve safe retries.",
        );
        return;
      }
      if (!stored) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(stored);
      } catch {
        setStorageError(
          "Saved receipt retry data is invalid. Clear the invalid session data before submitting.",
        );
        return;
      }
      if (!isPendingReceipt(parsed)) {
        setStorageError(
          "Saved receipt retry data is invalid. Clear the invalid session data before submitting.",
        );
        return;
      }
      pendingReceiptRefs.current.set(transfer.id, parsed);
      setPendingReceipts((current) => ({ ...current, [transfer.id]: true }));
      setReceiptQuantities((current) => ({
        ...current,
        [transfer.id]: Object.fromEntries(
          parsed.input.items.map((item) => [
            item.transferItemId,
            String(item.receivedQuantity),
          ]),
        ),
      }));
      setReceiptNotes((current) => ({
        ...current,
        [transfer.id]: parsed.input.note ?? "",
      }));
      setMutationError(
        "A previous transfer receipt may still be pending. Retry with the saved details to reuse its idempotency key.",
      );
      setUnknownResult(true);
    }
  }, [tenantId, transfersQuery.data]);

  const invalidateTransfers = async (inventoryChanged = false) => {
    if (!tenantId) return;
    await queryClient.invalidateQueries({
      queryKey: inventoryKeys.transfers(tenantId),
    });
    if (inventoryChanged) {
      await queryClient.invalidateQueries({
        queryKey: inventoryKeys.history(tenantId),
      });
      await queryClient.invalidateQueries({
        queryKey: inventoryKeys.list(tenantId),
      });
      await queryClient.invalidateQueries({
        queryKey: inventoryKeys.all(tenantId),
      });
      await queryClient.invalidateQueries({
        queryKey: inventoryKeys.stockBalancesForTenant(tenantId),
      });
    }
  };

  const createMutation = useMutation({
    mutationFn: ({ key, input }: PendingCreate) => {
      if (!token) throw new Error("Authentication required");
      return createWarehouseTransfer(token, key, input);
    },
    retry: 0,
    onSuccess: async () => {
      if (createStorageKey) {
        try {
          window.sessionStorage.removeItem(createStorageKey);
        } catch {
          setStorageError(
            "Transfer was created, but retry data could not be cleared. Verify the transfer list before creating another.",
          );
        }
      }
      pendingCreateRef.current = null;
      setPendingCreate(false);
      setLines([
        { rowId: crypto.randomUUID(), inventoryItemId: "", quantity: "" },
      ]);
      setSourceWarehouseId("");
      setDestinationWarehouseId("");
      setTransferNote("");
      setIsCreateOpen(false);
      setMutationError(null);
      setUnknownResult(false);
      await invalidateTransfers();
    },
    onError: (error) => {
      if (confirmedRejection(error)) {
        if (createStorageKey) {
          try {
            window.sessionStorage.removeItem(createStorageKey);
          } catch {
            setStorageError(
              "The request was rejected, but saved retry data could not be cleared.",
            );
          }
        }
        pendingCreateRef.current = null;
        setPendingCreate(false);
      }
      setMutationError(
        error instanceof Error
          ? error.message
          : "Unable to create warehouse transfer.",
      );
      setUnknownResult(!confirmedRejection(error));
    },
  });

  const shipMutation = useMutation({
    mutationFn: (transferId: string) => {
      if (!token) throw new Error("Authentication required");
      return shipWarehouseTransfer(token, transferId);
    },
    retry: 0,
    onSuccess: async () => {
      setMutationError(null);
      setUnknownResult(false);
      await invalidateTransfers(true);
    },
  });

  const receiptMutation = useMutation({
    mutationFn: ({
      transferId,
      key,
      input,
    }: {
      transferId: string;
      key: string;
      input: ReceiveWarehouseTransferInput;
    }) => {
      if (!token) throw new Error("Authentication required");
      return receiveWarehouseTransfer(token, transferId, key, input);
    },
    retry: 0,
    onSuccess: async (_, variables) => {
      const storageKey = `warehouse-transfer:${tenantId}:${variables.transferId}:pending-receipt`;
      try {
        window.sessionStorage.removeItem(storageKey);
      } catch {
        setStorageError(
          "Receipt was recorded but retry data could not be cleared. Verify transfer history before retrying.",
        );
      }
      pendingReceiptRefs.current.delete(variables.transferId);
      setPendingReceipts((current) => ({
        ...current,
        [variables.transferId]: false,
      }));
      setReceiptQuantities((current) => ({
        ...current,
        [variables.transferId]: {},
      }));
      setReceiptNotes((current) => ({
        ...current,
        [variables.transferId]: "",
      }));
      setMutationError(null);
      setUnknownResult(false);
      await invalidateTransfers(true);
    },
    onError: (error, variables) => {
      if (confirmedRejection(error)) {
        try {
          window.sessionStorage.removeItem(
            `warehouse-transfer:${tenantId}:${variables.transferId}:pending-receipt`,
          );
        } catch {
          setStorageError(
            "The receipt request was rejected, but saved retry data could not be cleared.",
          );
        }
        pendingReceiptRefs.current.delete(variables.transferId);
        setPendingReceipts((current) => ({
          ...current,
          [variables.transferId]: false,
        }));
      }
      setMutationError(
        error instanceof Error
          ? error.message
          : "Unable to record transfer receipt.",
      );
      setUnknownResult(!confirmedRejection(error));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (transferId: string) => {
      if (!token) throw new Error("Authentication required");
      return cancelWarehouseTransfer(token, transferId);
    },
    retry: 0,
    onSuccess: async () => {
      setMutationError(null);
      setUnknownResult(false);
      await invalidateTransfers();
    },
  });

  if (!canRead) {
    return (
      <UnavailableState
        title="Inventory access is restricted"
        description="Your session does not include inventory.read."
      />
    );
  }
  if (transfersQuery.isPending) {
    return <div className="h-48 animate-pulse rounded-xl bg-muted" />;
  }
  if (transfersQuery.isError) {
    return (
      <UnavailableState
        title="Unable to load warehouse transfers"
        description="The tenant-scoped Inventory API did not return transfer history."
      />
    );
  }

  const warehouses: Warehouse[] = warehousesQuery.data ?? [];
  const activeWarehouses = warehouses.filter((warehouse) => warehouse.isActive);
  const transfers = transfersQuery.data?.data ?? [];
  const visibleTransfers = transfers.filter((transfer) => {
    const search = transferSearch.trim().toLowerCase();
    const matchesSearch =
      !search ||
      [
        transfer.id,
        transfer.SourceWarehouse.name,
        transfer.SourceWarehouse.code,
        transfer.DestinationWarehouse.name,
        transfer.DestinationWarehouse.code,
        transfer.note ?? "",
        ...transfer.Items.map(
          (item) =>
            `${item.InventoryItem?.name ?? ""} ${item.InventoryItem?.code ?? ""}`,
        ),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search);
    return (
      matchesSearch && (!transferStatus || transfer.status === transferStatus)
    );
  });
  const transferPages = Math.max(1, transfersQuery.data?.pagination.pages ?? 1);
  const isMutating =
    createMutation.isPending ||
    shipMutation.isPending ||
    receiptMutation.isPending ||
    cancelMutation.isPending;

  const submitCreate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!tenantId || !createStorageKey || storageError) return;
    if (
      lines.some((line) => !line.inventoryItemId || !line.quantity.trim())
    ) {
      setMutationError(
        t("Select an inventory item and quantity for every transfer line."),
      );
      setUnknownResult(false);
      return;
    }
    const requestedItems = lines.map((line) => {
        const unit = selectedItemUnits[line.inventoryItemId];
        return {
          inventoryItemId: line.inventoryItemId,
          quantity: Number(line.quantity),
          ...(unit ? { unit } : {}),
        };
      });
    if (
      !sourceWarehouseId ||
      !destinationWarehouseId ||
      !requestedItems.length ||
      requestedItems.some(
        (item) => !Number.isFinite(item.quantity) || item.quantity < 0.1,
      )
    ) {
      setMutationError(
        "Choose different source and destination warehouses and enter valid transfer quantities.",
      );
      setUnknownResult(false);
      return;
    }
    const input: CreateWarehouseTransferInput = {
      sourceWarehouseId,
      destinationWarehouseId,
      items: requestedItems,
      ...(transferNote.trim() ? { note: transferNote.trim() } : {}),
    };
    const payload = canonicalCreatePayload(input);
    const pending = pendingCreateRef.current;
    if (pending && pending.payload !== payload) {
      setMutationError(
        "Retry or resolve the pending transfer before changing its details.",
      );
      setUnknownResult(true);
      return;
    }
    const submission = pending ?? { key: crypto.randomUUID(), payload, input };
    try {
      window.sessionStorage.setItem(
        createStorageKey,
        JSON.stringify(submission),
      );
    } catch {
      setStorageError(
        "Unable to save transfer retry data. The transfer was not submitted.",
      );
      return;
    }
    pendingCreateRef.current = submission;
    setPendingCreate(true);
    setMutationError(null);
    setUnknownResult(false);
    createMutation.mutate(submission);
  };

  const submitReceipt = (
    event: React.FormEvent<HTMLFormElement>,
    transfer: WarehouseTransfer,
  ) => {
    event.preventDefault();
    if (!tenantId || storageError) return;
    const quantities = receiptQuantities[transfer.id] ?? {};
    const items = transfer.Items.filter((item) =>
      quantities[item.id]?.trim(),
    ).map((item) => ({
      transferItemId: item.id,
      receivedQuantity: Number(quantities[item.id]),
    }));
    if (
      !items.length ||
      items.some(
        (item) =>
          !Number.isFinite(item.receivedQuantity) || item.receivedQuantity <= 0,
      )
    ) {
      setMutationError(
        "Enter valid receipt quantities for at least one transfer line.",
      );
      setUnknownResult(false);
      return;
    }
    const note = receiptNotes[transfer.id]?.trim();
    const input: ReceiveWarehouseTransferInput = {
      items,
      ...(note ? { note } : {}),
    };
    const payload = canonicalReceiptPayload(input);
    const pending = pendingReceiptRefs.current.get(transfer.id);
    if (pending && pending.payload !== payload) {
      setMutationError(
        "Retry or resolve the pending receipt before changing its quantities.",
      );
      setUnknownResult(true);
      return;
    }
    const submission = pending ?? { key: crypto.randomUUID(), payload, input };
    const storageKey = `warehouse-transfer:${tenantId}:${transfer.id}:pending-receipt`;
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(submission));
    } catch {
      setStorageError(
        "Unable to save receipt retry data. The receipt was not submitted.",
      );
      return;
    }
    pendingReceiptRefs.current.set(transfer.id, submission);
    setPendingReceipts((current) => ({ ...current, [transfer.id]: true }));
    setMutationError(null);
    setUnknownResult(false);
    receiptMutation.mutate({ transferId: transfer.id, ...submission });
  };

  const renderReceiptForm = (transfer: WarehouseTransfer) => {
    const receiptPending = pendingReceipts[transfer.id] ?? false;
    return (
      <form
        onSubmit={(event) => submitReceipt(event, transfer)}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_16rem_auto] lg:items-end"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {transfer.Items.map((item) => {
            const remaining = Math.max(
              0,
              item.quantity - item.receivedQuantity,
            );
            return (
              <label
                key={item.id}
                className="text-sm font-medium text-[var(--foreground)]"
              >
                {item.InventoryItem?.name ?? item.inventoryItemId}{" "}
                <span className="font-normal text-[var(--muted-foreground)]">
                  · {remaining} remaining
                </span>
                <Input
                  type="number"
                  max={remaining}
                  step="any"
                  value={receiptQuantities[transfer.id]?.[item.id] ?? ""}
                  disabled={
                    receiptPending ||
                    isMutating ||
                    Boolean(storageError) ||
                    remaining <= 0
                  }
                  onChange={(event) =>
                    setReceiptQuantities((current) => ({
                      ...current,
                      [transfer.id]: {
                        ...current[transfer.id],
                        [item.id]: event.target.value,
                      },
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3"
                />
              </label>
            );
          })}
        </div>
        <label className="text-sm font-medium text-[var(--foreground)]">
          Receipt note
          <Input
            maxLength={500}
            value={receiptNotes[transfer.id] ?? ""}
            disabled={receiptPending || isMutating || Boolean(storageError)}
            onChange={(event) =>
              setReceiptNotes((current) => ({
                ...current,
                [transfer.id]: event.target.value,
              }))
            }
            className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3"
          />
        </label>
        <Button
          type="submit"
          disabled={isMutating || Boolean(storageError)}
          className="h-10 w-full rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 sm:w-auto"
        >
          {receiptMutation.isPending &&
          receiptMutation.variables?.transferId === transfer.id
            ? "Recording..."
            : receiptPending
              ? "Retry receipt"
              : "Record receipt"}
        </Button>
      </form>
    );
  };

  return (
    <div className="space-y-6">
      {mutationError ? (
        <p
          role="alert"
          className={`rounded-xl border px-4 py-3 text-sm ${unknownResult ? "border-warning/30 bg-warning/10 text-warning" : "border-destructive/30 bg-destructive/10 text-destructive"}`}
        >
          {mutationError}
        </p>
      ) : null}
      {storageError ? (
        <p
          role="alert"
          className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning"
        >
          {storageError}
        </p>
      ) : null}
      <Card as="div" className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {t("Warehouse transfer workspace")}
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            {t("Manage stock transfers between warehouses.")}
          </p>
        </div>
        {canAdjust ? (
          <Button
            type="button"
            onClick={() => setIsCreateOpen((open) => !open)}
            aria-expanded={isCreateOpen}
            aria-controls="warehouse-transfer-create"
            className="inline-flex w-full items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:w-auto"
          >
            {isCreateOpen ? t("Close form") : t("New transfer")}
          </Button>
        ) : (
          <StatusBadge tone="neutral">{t("Read only")}</StatusBadge>
        )}
      </Card>
      {isCreateOpen && canAdjust ? (
        <Card
          id="warehouse-transfer-create"
          className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5"
        >
          <SectionHeader
            eyebrow="Warehouse operations"
            title="Create stock transfer"
          />
          <p className="mb-4 text-sm text-[var(--muted-foreground)]">
            Creating a transfer does not reserve stock. Stock is deducted
            atomically when shipped; destination stock increases as partial
            receipts are recorded.
          </p>
          {warehousesQuery.isPending ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Loading warehouses and inventory items...
            </p>
          ) : warehousesQuery.isError ? (
            <UnavailableState
              title="Transfer form unavailable"
              description={t("Warehouses could not be loaded. No transfer was submitted.")}
            />
          ) : (
            <form onSubmit={submitCreate} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium">
                  Source warehouse
                  <Select
                    required
                    value={sourceWarehouseId}
                    disabled={
                      pendingCreate || isMutating || Boolean(storageError)
                    }
                    onChange={(event) =>
                      setSourceWarehouseId(event.target.value)
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-[var(--foreground)]"
                  >
                    <option value="">Select source</option>
                    {activeWarehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.name} ({warehouse.code})
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="text-sm font-medium">
                  Destination warehouse
                  <Select
                    required
                    value={destinationWarehouseId}
                    disabled={
                      pendingCreate || isMutating || Boolean(storageError)
                    }
                    onChange={(event) =>
                      setDestinationWarehouseId(event.target.value)
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-[var(--foreground)]"
                  >
                    <option value="">Select destination</option>
                    {activeWarehouses.map((warehouse) => (
                      <option
                        key={warehouse.id}
                        value={warehouse.id}
                        disabled={warehouse.id === sourceWarehouseId}
                      >
                        {warehouse.name} ({warehouse.code})
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
              <div className="space-y-3">
                {lines.map((line, index) => (
                  <div
                    key={line.rowId}
                    className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]"
                  >
                    <div className="space-y-1">
                      <InventoryItemPicker
                        label={t("Inventory item")}
                        placeholder={t("Select item…")}
                        emptyMessage={t("No matching inventory items")}
                        loadingMessage={t("Loading inventory items...")}
                        errorMessage={t("Unable to load inventory items.")}
                        selectedIds={lines
                          .filter((entry) => entry.rowId !== line.rowId)
                          .map((entry) => entry.inventoryItemId)}
                        value={line.inventoryItemId}
                        disabled={
                          pendingCreate || isMutating || Boolean(storageError)
                        }
                        onItemDetails={registerSelectedItem}
                        onChange={(inventoryItemId) =>
                          setLines((current) =>
                            current.map((entry) =>
                              entry.rowId === line.rowId
                                ? { ...entry, inventoryItemId }
                                : entry,
                            ),
                          )
                        }
                      />
                    </div>
                    <label className="text-sm font-medium">
                      Quantity
                      <Input
                        required
                        type="number"
                        min="0.1"
                        step="any"
                        value={line.quantity}
                        disabled={
                          pendingCreate || isMutating || Boolean(storageError)
                        }
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((entry) =>
                              entry.rowId === line.rowId
                                ? { ...entry, quantity: event.target.value }
                                : entry,
                            ),
                          )
                        }
                        className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-[var(--foreground)]"
                      />
                    </label>
                    <Button
                      type="button"
                      aria-label={`Remove transfer line ${index + 1}`}
                      disabled={
                        lines.length === 1 ||
                        pendingCreate ||
                        isMutating ||
                        Boolean(storageError)
                      }
                      onClick={() =>
                        setLines((current) =>
                          current.filter((entry) => entry.rowId !== line.rowId),
                        )
                      }
                      className="self-end rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40"
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  disabled={
                    lines.length >= 100 ||
                    pendingCreate ||
                    isMutating ||
                    Boolean(storageError)
                  }
                  onClick={() =>
                    setLines((current) => [
                      ...current,
                      {
                        rowId: crypto.randomUUID(),
                        inventoryItemId: "",
                        quantity: "",
                      },
                    ])
                  }
                  className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40"
                >
                  Add item
                </Button>
              </div>
              <label className="block text-sm font-medium">
                Transfer note (optional)
                <Input
                  maxLength={500}
                  value={transferNote}
                  disabled={
                    pendingCreate || isMutating || Boolean(storageError)
                  }
                  onChange={(event) => setTransferNote(event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-[var(--foreground)]"
                />
              </label>
              <Button
                type="submit"
                disabled={isMutating || Boolean(storageError)}
                className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {createMutation.isPending
                  ? "Creating transfer..."
                  : pendingCreate
                    ? "Retry transfer"
                    : "Create transfer"}
              </Button>
            </form>
          )}
        </Card>
      ) : null}

      <Card
        id="warehouse-transfer-list"
        className="rounded-xl border border-border bg-card p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {t("Transfer catalog")}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Review transfer status, quantities, and warehouse routes.
            </p>
          </div>
          <form
            className="flex w-full gap-2 sm:w-auto"
            onSubmit={(event) => {
              event.preventDefault();
              setTransferPage(1);
              setTransferSearch(transferSearchDraft.trim());
            }}
            aria-describedby="warehouse-transfer-search-scope"
          >
            <label className="sr-only" htmlFor="warehouse-transfer-search">
              {t("Search transfers")}
            </label>
            <Input
              id="warehouse-transfer-search"
              value={transferSearchDraft}
              maxLength={100}
              onChange={(event) => setTransferSearchDraft(event.target.value)}
              placeholder={t("Search warehouse, item, or transfer…")}
              className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm sm:w-64 sm:flex-none"
            />
            <Button
              type="submit"
              className="h-10 shrink-0 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground"
            >
              {t("Search")}
            </Button>
          </form>
          <p
            id="warehouse-transfer-search-scope"
            className="mt-1 text-xs text-muted-foreground sm:text-right"
          >
            {t("Search and status filters apply to this page only.")}
          </p>
        </div>
        <div className="mt-3 grid gap-3 grid-cols-2">
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Status")}
            <Select
              aria-label={t("Transfer status")}
              value={transferStatus}
              onChange={(event) => {
                setTransferPage(1);
                setTransferStatus(
                  (
                    [
                      "PENDING",
                      "IN_TRANSIT",
                      "PARTIALLY_RECEIVED",
                      "RECEIVED",
                      "CANCELLED",
                    ] as const
                  ).find((status) => status === event.target.value) ?? "",
                );
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="">{t("All statuses")}</option>
              <option value="PENDING">{t("PENDING")}</option>
              <option value="IN_TRANSIT">{t("IN_TRANSIT")}</option>
              <option value="PARTIALLY_RECEIVED">{t("PARTIALLY_RECEIVED")}</option>
              <option value="RECEIVED">{t("RECEIVED")}</option>
              <option value="CANCELLED">{t("CANCELLED")}</option>
            </Select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Rows per page")}
            <Select
              aria-label={t("Transfer rows per page")}
              value={transferPageSize}
              onChange={(event) => {
                setTransferPage(1);
                setTransferPageSize(Number(event.target.value));
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              {[10, 20, 50].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {!visibleTransfers.length ? (
          <div className="mt-4">
            <EmptyState
              title={
                transferSearch || transferStatus
                  ? t("No matching transfers")
                  : t("No warehouse transfers")
              }
              description={
                transferSearch || transferStatus
                  ? t("No transfers on this page match your search and status filters.")
                  : t("Transfer requests and receipts will appear here after they are created.")
              }
            />
          </div>
        ) : (
          <>
            <section className="mt-4 hidden overflow-hidden rounded-2xl border border-[var(--border)] md:block">
              <div className="overflow-x-auto">
                <Table className="min-w-full text-left text-sm">
                  <TableHeader className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                    <TableRow>
                      {[
                        "Route",
                        "Items",
                        "Requested / received",
                        "Status",
                        "Created",
                        "Actions",
                      ].map((heading) => (
                        <TableHead
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                        >
                          {t(heading)}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleTransfers.map((transfer) => {
                      const canShip =
                        canAdjust && transfer.status === "PENDING";
                      const canReceive =
                        canAdjust &&
                        (transfer.status === "IN_TRANSIT" ||
                          transfer.status === "PARTIALLY_RECEIVED");
                      const requested = transfer.Items.reduce(
                        (total, item) => total + item.quantity,
                        0,
                      );
                      const received = transfer.Items.reduce(
                        (total, item) => total + item.receivedQuantity,
                        0,
                      );
                      return (
                        <React.Fragment key={transfer.id}>
                          <TableRow
                            id={`transfer-${transfer.id}`}
                            className="border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/50"
                          >
                            <TableCell className="px-4 py-4">
                              <Link
                                href={`/app/inventory/transfers/${transfer.id}`}
                                className="font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                              >
                                {transfer.SourceWarehouse.name} →{" "}
                                {transfer.DestinationWarehouse.name}
                              </Link>
                              <p className="mt-1 max-w-xs truncate text-xs text-[var(--muted-foreground)]">
                                {transfer.note ?? transfer.id}
                              </p>
                            </TableCell>
                            <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                              {t("{count} items", {
                                count: transfer.Items.length,
                              })}
                              <p className="mt-1 max-w-xs truncate text-xs">
                                {transfer.Items.map(
                                  (item) =>
                                    item.InventoryItem?.name ??
                                    item.inventoryItemId,
                                ).join(", ")}
                              </p>
                            </TableCell>
                            <TableCell className="px-4 py-4 font-medium text-[var(--foreground)]">
                              {requested} / {received}
                            </TableCell>
                            <TableCell className="px-4 py-4">
                              <StatusBadge tone={statusTone(transfer.status)}>
                                {t(transfer.status)}
                              </StatusBadge>
                            </TableCell>
                            <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                              {new Date(transfer.createdAt).toLocaleString(intlLocale)}
                            </TableCell>
                            <TableCell className="px-4 py-4">
                              <div className="flex flex-wrap gap-3">
                                <TableActionLink
                                  href={`/app/inventory/transfers/${transfer.id}`}
                                >
                                  {t("Details")}
                                </TableActionLink>
                                {canShip ? (
                                  <ConfirmDialog
                                    trigger={
                                      <TableActionButton
                                        type="button"
                                        disabled={
                                          isMutating || Boolean(storageError)
                                        }
                                        className="text-[var(--primary)]"
                                      >
                                        {t("Ship")}
                                      </TableActionButton>
                                    }
                                    title={t("Ship this transfer?")}
                                    description={t("Shipping deducts the requested quantities from the source warehouse and moves the transfer into transit.")}
                                    confirmLabel={t("Ship transfer")}
                                    cancelLabel={t("Keep transfer pending")}
                                    pendingLabel={t("Shipping…")}
                                    confirmVariant="default"
                                    disabled={isMutating}
                                    onConfirm={async () => {
                                      await shipMutation.mutateAsync(
                                        transfer.id,
                                      );
                                    }}
                                  />
                                ) : null}
                                {canAdjust && transfer.status === "PENDING" ? (
                                  <ConfirmDialog
                                    trigger={
                                      <TableActionButton
                                        type="button"
                                        disabled={
                                          isMutating || Boolean(storageError)
                                        }
                                        className="text-[var(--danger)]"
                                      >
                                        {t("Cancel")}
                                      </TableActionButton>
                                    }
                                    title={t("Cancel this transfer?")}
                                    description={t("This marks the pending transfer as cancelled. Only pending transfers can be cancelled.")}
                                    confirmLabel={t("Cancel transfer")}
                                    cancelLabel={t("Keep transfer")}
                                    pendingLabel={t("Cancelling…")}
                                    disabled={isMutating}
                                    onConfirm={async () => {
                                      await cancelMutation.mutateAsync(
                                        transfer.id,
                                      );
                                    }}
                                  />
                                ) : null}
                                {canReceive ? (
                                  <TableActionLink
                                    href="#"
                                    onClick={(event) => {
                                      event.preventDefault();
                                      document
                                        .getElementById(
                                          `receipt-desktop-${transfer.id}`,
                                        )
                                        ?.scrollIntoView({
                                          behavior: "smooth",
                                          block: "center",
                                        });
                                    }}
                                    className="text-[var(--primary)]"
                                  >
                                    {t("Receive")}
                                  </TableActionLink>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                          {canReceive ? (
                            <TableRow className="border-t border-[var(--border)] bg-[var(--muted)]/20">
                              <TableCell
                                id={`receipt-desktop-${transfer.id}`}
                                colSpan={6}
                                className="px-4 py-4"
                              >
                                {renderReceiptForm(transfer)}
                              </TableCell>
                            </TableRow>
                          ) : null}
                        </React.Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </section>
            <section className="mt-4 space-y-3 md:hidden">
              {visibleTransfers.map((transfer) => {
                const canShip = canAdjust && transfer.status === "PENDING";
                const canReceive =
                  canAdjust &&
                  (transfer.status === "IN_TRANSIT" ||
                    transfer.status === "PARTIALLY_RECEIVED");
                const requested = transfer.Items.reduce(
                  (total, item) => total + item.quantity,
                  0,
                );
                const received = transfer.Items.reduce(
                  (total, item) => total + item.receivedQuantity,
                  0,
                );
                return (
                  <article
                    key={transfer.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 transition-colors hover:border-[var(--primary)]"
                  >
                    <Link
                      href={`/app/inventory/transfers/${transfer.id}`}
                      className="block cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--foreground)]">
                            {transfer.SourceWarehouse.name} →{" "}
                            {transfer.DestinationWarehouse.name}
                          </p>
                          <p className="mt-1 break-words text-xs text-[var(--muted-foreground)]">
                            {transfer.note ?? transfer.id}
                          </p>
                        </div>
                        <StatusBadge tone={statusTone(transfer.status)}>
                          {t(transfer.status)}
                        </StatusBadge>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted-foreground)]">
                        <span>
                          {t("{count} items", {
                            count: transfer.Items.length,
                          })}
                        </span>
                        <span className="font-medium text-[var(--foreground)]">
                          {t("Requested / received: {requested} / {received}", {
                            requested,
                            received,
                          })}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs text-[var(--muted-foreground)]">
                        {transfer.Items.map(
                          (item) =>
                            item.InventoryItem?.name ?? item.inventoryItemId,
                        ).join(", ")}
                      </p>
                      <p className="mt-3 text-xs text-[var(--muted-foreground)]">
                        {t("Created {date}", {
                          date: new Date(transfer.createdAt).toLocaleString(intlLocale),
                        })}
                      </p>
                    </Link>
                    <div className="mt-3 border-t border-border pt-3 flex flex-wrap gap-3">
                      <TableActionLink
                        href={`/app/inventory/transfers/${transfer.id}`}
                      >
                        {t("Details")}
                      </TableActionLink>
                      {canShip ? (
                        <ConfirmDialog
                          trigger={
                            <TableActionButton
                              type="button"
                              disabled={isMutating || Boolean(storageError)}
                              className="text-[var(--primary)]"
                            >
                              {t("Ship")}
                            </TableActionButton>
                          }
                          title={t("Ship this transfer?")}
                          description={t("Shipping deducts the requested quantities from the source warehouse and moves the transfer into transit.")}
                          confirmLabel={t("Ship transfer")}
                          cancelLabel={t("Keep transfer pending")}
                          pendingLabel={t("Shipping…")}
                          confirmVariant="default"
                          disabled={isMutating}
                          onConfirm={async () => {
                            await shipMutation.mutateAsync(transfer.id);
                          }}
                        />
                      ) : null}
                      {canAdjust && transfer.status === "PENDING" ? (
                        <ConfirmDialog
                          trigger={
                            <TableActionButton
                              type="button"
                              disabled={isMutating || Boolean(storageError)}
                              className="text-[var(--danger)]"
                            >
                              {t("Cancel")}
                            </TableActionButton>
                          }
                          title={t("Cancel this transfer?")}
                          description={t("This marks the pending transfer as cancelled. Only pending transfers can be cancelled.")}
                          confirmLabel={t("Cancel transfer")}
                          cancelLabel={t("Keep transfer")}
                          pendingLabel={t("Cancelling…")}
                          disabled={isMutating}
                          onConfirm={async () => {
                            await cancelMutation.mutateAsync(transfer.id);
                          }}
                        />
                      ) : null}
                      {canReceive ? (
                        <TableActionButton
                          type="button"
                          onClick={() =>
                            document
                              .getElementById(`receipt-mobile-${transfer.id}`)
                              ?.scrollIntoView({
                                behavior: "smooth",
                                block: "center",
                              })
                          }
                          className="text-[var(--primary)]"
                        >
                          {t("Receive")}
                        </TableActionButton>
                      ) : null}
                    </div>
                    {canReceive ? (
                      <div
                        id={`receipt-mobile-${transfer.id}`}
                        className="mt-4 border-t border-[var(--border)] pt-4"
                      >
                        {renderReceiptForm(transfer)}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </section>
          </>
        )}
        <div className="mt-4 flex flex-col gap-3 px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
          <span>{transfersQuery.data?.pagination.total ?? 0} transfers</span>
          <Pagination
            page={transferPage}
            pageCount={transferPages}
            onPageChange={setTransferPage}
            disabled={transfersQuery.isFetching}
          />
        </div>
      </Card>
    </div>
  );
}
