"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type ComboboxOption = {
  id: string;
  label: string;
  description?: string | null;
};

export function Combobox({
  label,
  placeholder,
  items,
  value,
  onChange,
  disabled = false,
  ariaInvalid = false,
  errorMessageId,
  showOptionsLabel,
  hideOptionsLabel,
  emptyMessage,
}: {
  label: string;
  placeholder: string;
  items: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaInvalid?: boolean;
  errorMessageId?: string;
  showOptionsLabel?: string;
  hideOptionsLabel?: string;
  emptyMessage?: React.ReactNode;
}) {
  const inputId = React.useId();
  const listboxId = React.useId();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const selectedItem = items.find((item) => item.id === value);
  const selectedLabel = selectedItem
    ? `${selectedItem.label}${selectedItem.description ? ` (${selectedItem.description})` : ""}`
    : "";
  const matchingItems = React.useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("en-US");
    return items.filter((item) =>
      `${item.label} ${item.description ?? ""}`
        .toLocaleLowerCase("en-US")
        .includes(normalizedSearch),
    );
  }, [items, search]);
  const filteredItems =
    value && !search
      ? [{ id: "", label: placeholder }, ...matchingItems]
      : matchingItems;

  const openList = () => {
    setSearch("");
    setActiveIndex(
      value
        ? Math.max(1, matchingItems.findIndex((item) => item.id === value) + 1)
        : 0,
    );
    setIsOpen(true);
  };

  const selectItem = (item: ComboboxOption) => {
    onChange(item.id);
    setSearch("");
    setIsOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        openList();
        return;
      }
      if (filteredItems.length) {
        setActiveIndex((index) =>
          Math.min(index + 1, filteredItems.length - 1),
        );
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        openList();
        return;
      }
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (
      event.key === "Enter" &&
      isOpen &&
      filteredItems[activeIndex]
    ) {
      event.preventDefault();
      selectItem(filteredItems[activeIndex]);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setSearch("");
      setIsOpen(false);
    }
  };

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        id={inputId}
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={
          isOpen && filteredItems[activeIndex]
            ? `${listboxId}-option-${activeIndex}`
            : undefined
        }
        aria-invalid={ariaInvalid}
        aria-errormessage={errorMessageId}
        autoComplete="off"
        value={isOpen ? search : selectedLabel}
        onFocus={() => {
          if (!isOpen) openList();
        }}
        onChange={(event) => {
          setSearch(event.target.value);
          setActiveIndex(0);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setSearch("");
          setIsOpen(false);
        }}
        placeholder={placeholder}
        disabled={disabled}
        className="h-10 w-full rounded-xl border border-border bg-card py-2 pl-3 pr-10 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring disabled:opacity-70"
      />
      <Button
        type="button"
        variant="ghost"
        aria-label={
          isOpen
            ? (hideOptionsLabel ?? `Hide ${label.toLocaleLowerCase("en-US")} options`)
            : (showOptionsLabel ?? `Show ${label.toLocaleLowerCase("en-US")} options`)
        }
        aria-expanded={isOpen}
        aria-controls={listboxId}
        tabIndex={-1}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (isOpen) {
            setSearch("");
            setIsOpen(false);
          } else {
            inputRef.current?.focus();
            openList();
          }
        }}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground disabled:opacity-70"
      >
        <ChevronDown
          aria-hidden="true"
          size={16}
          className={
            isOpen ? "rotate-180 transition-transform" : "transition-transform"
          }
        />
      </Button>
      {isOpen ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`${label} options`}
          className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-[var(--shadow-menu)]"
        >
          {filteredItems.length ? (
            filteredItems.map((item, index) => (
              <li
                key={item.id}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={item.id === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectItem(item)}
                className={`min-h-11 cursor-pointer rounded-lg px-3 py-2 text-sm ${
                  index === activeIndex
                    ? "bg-muted text-foreground"
                    : "text-foreground hover:bg-muted"
                }`}
              >
                <span className="block">{item.label}</span>
                {item.description ? (
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {item.description}
                  </span>
                ) : null}
              </li>
            ))
          ) : (
            <li
              role="status"
              className="px-3 py-2 text-sm text-muted-foreground"
            >
              {emptyMessage ??
                `No matching ${label.toLocaleLowerCase("en-US")}`}
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
