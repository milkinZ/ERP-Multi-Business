import * as React from "react";

import { EmptyState } from "@/components/data-display/states";
import { MobileDataList } from "@/components/data-display/patterns";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type DataTableColumn<T> = {
  id: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
};

function DataTable<T>({
  label,
  caption,
  columns,
  rows,
  getRowId,
  isLoading = false,
  loadingLabel = "Loading",
  error,
  emptyState,
  emptyTitle,
  emptyDescription,
  renderMobileRow,
  className,
}: {
  label: string;
  caption?: React.ReactNode;
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  getRowId: (row: T) => string;
  isLoading?: boolean;
  loadingLabel?: string;
  error?: React.ReactNode;
  emptyState?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  renderMobileRow?: (row: T) => React.ReactNode;
  className?: string;
}) {
  if (isLoading) {
    return (
      <div
        role="status"
        aria-label={`${loadingLabel} ${label.toLocaleLowerCase("en-US")}`}
        aria-busy="true"
        className="space-y-3 rounded-xl border border-border p-4"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton
            key={index}
            className={cn("h-10 w-full", index === 3 && "w-2/3")}
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
      >
        {error}
      </div>
    );
  }

  if (!rows.length) {
    return (
      <>
        {emptyState ?? (
          <EmptyState
            title={
              emptyTitle ?? `No ${label.toLocaleLowerCase("en-US")} found`
            }
            description={
              emptyDescription ??
              "Try adjusting the filters or search terms."
            }
          />
        )}
      </>
    );
  }

  return (
    <div data-slot="data-table" className={cn("space-y-3", className)}>
      {renderMobileRow ? (
        <MobileDataList
          label={`${label} mobile list`}
          items={rows}
          getItemId={getRowId}
          renderItem={renderMobileRow}
        />
      ) : null}
      <div className={renderMobileRow ? "hidden md:block" : undefined}>
        <Table aria-label={label} className="min-w-full text-left">
          {caption ? <TableCaption>{caption}</TableCaption> : null}
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead
                  key={column.id}
                  className={column.headerClassName}
                >
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={getRowId(row)}>
                {columns.map((column) => (
                  <TableCell key={column.id} className={column.className}>
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export { DataTable };
