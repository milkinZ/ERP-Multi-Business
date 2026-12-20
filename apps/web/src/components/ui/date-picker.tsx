"use client";

import * as React from "react";

import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type DatePickerProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "aria-label"
> & {
  id?: string;
  label?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
};

function DatePicker({
  id,
  label,
  value,
  onValueChange,
  onChange,
  inputRef,
  className,
  ...props
}: DatePickerProps) {
  const input = (
    <Input
      {...props}
      ref={inputRef}
      id={id}
      type="date"
      value={value}
      onChange={(event) => {
        onValueChange?.(event.target.value);
        onChange?.(event);
      }}
      className={cn("h-10", className)}
    />
  );

  if (!label || !id) return input;
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {input}
    </Field>
  );
}

type DateRangePickerProps = {
  startId: string;
  endId: string;
  startLabel: string;
  endLabel: string;
  startValue: string;
  endValue: string;
  endMax?: string;
  ariaInvalid?: boolean;
  onStartValueChange: (value: string) => void;
  onEndValueChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
};

function DateRangePicker({
  startId,
  endId,
  startLabel,
  endLabel,
  startValue,
  endValue,
  endMax,
  ariaInvalid = false,
  onStartValueChange,
  onEndValueChange,
  className,
  disabled = false,
}: DateRangePickerProps) {
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2", className)}>
      <DatePicker
        id={startId}
        label={startLabel}
        value={startValue}
        max={endValue || undefined}
        aria-invalid={ariaInvalid}
        disabled={disabled}
        onValueChange={onStartValueChange}
      />
      <DatePicker
        id={endId}
        label={endLabel}
        value={endValue}
        min={startValue || undefined}
        max={endMax}
        aria-invalid={ariaInvalid}
        disabled={disabled}
        onValueChange={onEndValueChange}
      />
    </div>
  );
}

export { DatePicker, DateRangePicker };
