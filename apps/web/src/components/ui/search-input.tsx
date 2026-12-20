"use client";

import * as React from "react";
import { Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type SearchInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "value" | "onChange" | "aria-label"
> & {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  onClear?: () => void;
  clearLabel?: string;
};

function SearchInput({
  label,
  value,
  onValueChange,
  onClear,
  clearLabel,
  className,
  ...props
}: SearchInputProps) {
  return (
    <div className="relative min-w-0">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        size={16}
      />
      <Input
        {...props}
        type="search"
        aria-label={label}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className={cn("h-10 pl-9", value && onClear && "pr-10", className)}
      />
      {value && onClear ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={
            clearLabel ?? `Clear ${label.toLocaleLowerCase("en-US")}`
          }
          className="absolute right-1 top-1/2 -translate-y-1/2"
          onClick={onClear}
        >
          <X aria-hidden="true" size={16} />
        </Button>
      ) : null}
    </div>
  );
}

export { SearchInput };
