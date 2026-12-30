"use client";

import React from "react";
import { PageHeader } from "@/components/data-display/states";
import { ProductWorkspace } from "@/features/erp/products/components/product-workspace";

export default function ProductsPage() {
  return (
    <>
      <PageHeader
        title="Products"
        description="Catalog management for the active tenant, including the product records currently exposed by the backend API."
      />

      <ProductWorkspace />
    </>
  );
}
