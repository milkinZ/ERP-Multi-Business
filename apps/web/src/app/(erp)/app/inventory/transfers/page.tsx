"use client";

import React from "react";

import { PageHeader, StatusBadge } from "@/components/data-display/states";
import { WarehouseTransferWorkspace } from "@/features/erp/inventory/components/warehouse-transfer-workspace";

export default function WarehouseTransfersPage() {
  return (
    <>
      <PageHeader
        eyebrow="Tenant application / stock"
        title="Warehouse transfers"
        description="Review tenant-scoped warehouse transfers, ship available stock, and record destination receipts."
        actions={<StatusBadge tone="info">Two-phase</StatusBadge>}
      />
      <WarehouseTransferWorkspace />
    </>
  );
}
