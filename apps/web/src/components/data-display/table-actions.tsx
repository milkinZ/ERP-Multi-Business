"use client";

import Link from "next/link";
import React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const actionControlClassName =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md px-2 text-sm font-medium leading-5 underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2";

function TableActionLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        className,
        actionControlClassName,
        "text-primary hover:underline",
      )}
      {...props}
    />
  );
}

type TableActionButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  "variant" | "size"
>;

function TableActionButton({
  className,
  ...props
}: TableActionButtonProps) {
  return (
    <Button
      variant="link"
      size="default"
      className={cn(
        className,
        actionControlClassName,
        "border-transparent bg-transparent no-underline hover:bg-transparent hover:underline active:bg-transparent",
      )}
      {...props}
    />
  );
}

export { TableActionButton, TableActionLink };
