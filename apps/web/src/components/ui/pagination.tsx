import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";

type PaginationProps = {
  page: number;
  onPageChange: (page: number) => void;
  label?: string;
  disabled?: boolean;
} & (
  | { pageCount: number; hasNextPage?: boolean }
  | { pageCount?: never; hasNextPage: boolean }
);

export function Pagination({
  page,
  pageCount,
  onPageChange,
  label = "Pagination",
  disabled = false,
  hasNextPage,
}: PaginationProps) {
  const hasMultiplePages =
    pageCount !== undefined ? pageCount > 1 : page > 1 || hasNextPage;

  if (!hasMultiplePages) return null;

  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"
    >
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Page <span className="font-medium tabular-nums text-foreground">{page}</span>
        {pageCount !== undefined ? (
          <>
            {" "}of{" "}
            <span className="font-medium tabular-nums text-foreground">
              {pageCount}
            </span>
          </>
        ) : null}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || page <= 1}
          aria-label="Previous page"
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden="true" size={16} />
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={
            disabled ||
            (pageCount !== undefined && page >= pageCount) ||
            hasNextPage === false
          }
          aria-label="Next page"
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight aria-hidden="true" size={16} />
        </Button>
      </div>
    </nav>
  );
}
