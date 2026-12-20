import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DataTable, type DataTableColumn } from "@/components/ui/data-table";

type Tenant = { id: string; name: string; status: string };

const columns: DataTableColumn<Tenant>[] = [
  { id: "name", header: "Tenant", cell: (tenant) => tenant.name },
  { id: "status", header: "Status", cell: (tenant) => tenant.status },
];

describe("DataTable", () => {
  it("renders accessible desktop rows and a responsive mobile presentation", () => {
    render(
      <DataTable
        label="Tenants"
        columns={columns}
        rows={[{ id: "tenant-1", name: "Northwind", status: "Active" }]}
        getRowId={(tenant) => tenant.id}
        renderMobileRow={(tenant) => (
          <p>
            {tenant.name}: {tenant.status}
          </p>
        )}
      />,
    );

    expect(screen.getByRole("table", { name: "Tenants" })).toBeTruthy();
    expect(screen.getByRole("row", { name: "Northwind Active" })).toBeTruthy();
    expect(screen.getByText("Northwind: Active")).toBeTruthy();
  });

  it("announces loading and error states instead of showing an empty table", () => {
    const { rerender } = render(
      <DataTable
        label="Tenants"
        columns={columns}
        rows={[]}
        getRowId={(tenant) => tenant.id}
        isLoading
      />,
    );

    expect(
      screen.getByRole("status", { name: "Loading tenants" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("table")).toBeNull();

    rerender(
      <DataTable
        label="Tenants"
        columns={columns}
        rows={[]}
        getRowId={(tenant) => tenant.id}
        error="Tenant records are unavailable."
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tenant records are unavailable.",
    );
  });

  it("shows a real empty state when there are no rows", () => {
    render(
      <DataTable
        label="Tenants"
        columns={columns}
        rows={[]}
        getRowId={(tenant) => tenant.id}
        emptyTitle="Tidak ada tenant"
        emptyDescription="Ubah filter atau kata kunci."
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Tidak ada tenant" }),
    ).toBeTruthy();
    expect(screen.getByText("Ubah filter atau kata kunci.")).toBeTruthy();
  });
});
