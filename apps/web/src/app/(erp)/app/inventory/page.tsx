"use client";

import React from "react";

import { InventoryWorkspace } from "@/features/erp/inventory/components/inventory-workspace";
import { PageHeader } from "@/components/data-display/states";

export default function InventoryPage() {
  return (
    <>
      <PageHeader
        eyebrow="Tenant application / stock"
        title="Inventory items"
        description="Manage inventory records and review their catalog status."
      />

      <InventoryWorkspace view="items" />
    </>
  );
}
