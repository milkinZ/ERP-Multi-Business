import * as React from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function FilterBar({
  label,
  children,
  actions,
  className,
  ...props
}: React.ComponentProps<"section"> & {
  label: string;
  actions?: React.ReactNode;
}) {
  return (
    <section
      data-slot="filter-bar"
      aria-label={label}
      className={cn(
        "rounded-xl border border-border bg-card p-4 sm:p-5",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div role="group" aria-label={label} className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {children}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>
    </section>
  );
}

type ActiveFilter = {
  id: string;
  label: string;
  value: string;
  onRemove: () => void;
};

function FilterChips({
  filters,
  label = "Active filters",
  className,
}: {
  filters: ActiveFilter[];
  label?: string;
  className?: string;
}) {
  if (!filters.length) return null;

  return (
    <ul
      aria-label={label}
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      {filters.map((filter) => (
        <li
          key={filter.id}
          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-muted px-3 text-sm text-foreground"
        >
          <span className="text-muted-foreground">{filter.label}:</span>
          <span className="max-w-48 truncate font-medium">{filter.value}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Remove ${filter.label} filter`}
            onClick={filter.onRemove}
            className="-mr-2 ml-0.5"
          >
            <X aria-hidden="true" size={14} />
          </Button>
        </li>
      ))}
    </ul>
  );
}

export { FilterBar, FilterChips };
