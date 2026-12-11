"use client";

import React from "react";

import { PageHeader } from "@/components/data-display/states";
import { PurchasePriceVarianceReport } from "@/features/erp/purchase-orders/components/purchase-price-variance-report";

export default function PurchasePriceVariancePage() {
  return (
    <>
      <PageHeader
        eyebrow="Tenant application / procurement"
        title="Purchase price variance"
        description="Review differences between standard cost and actual purchase receipt prices."
      />
      <PurchasePriceVarianceReport />
    </>
  );
}
