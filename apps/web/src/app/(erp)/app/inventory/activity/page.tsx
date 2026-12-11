"use client";

import React from "react";

import { PageHeader } from "@/components/data-display/states";
import { InventoryWorkspace } from "@/features/erp/inventory/components/inventory-workspace";

export default function InventoryActivityPage() {
  return (
    <>
      <PageHeader
        eyebrow="Tenant application / stock"
        title="Movement History"
        description="Record stock operations and review the complete tenant inventory movement ledger."
      />
      <InventoryWorkspace view="activity" />
    </>
  );
}
