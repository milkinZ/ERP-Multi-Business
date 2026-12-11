"use client"

import React from "react"

import { PageHeader, StatusBadge } from "@/components/data-display/states"
import { WarehouseWorkspace } from "@/features/erp/warehouses/components/warehouse-workspace"

export default function WarehousesPage() {
	return (
		<>
			<PageHeader
				eyebrow="Tenant application / catalog"
				title="Warehouses"
				description="Warehouse management for the active tenant, including locations currently exposed by the backend API."
				actions={<StatusBadge tone="info">Warehouse scope</StatusBadge>}
			/>
			<WarehouseWorkspace />
		</>
	)
}
