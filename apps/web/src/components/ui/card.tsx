import * as React from "react";

import { cn } from "@/lib/utils";

type CardProps =
  | ({ as: "div" } & React.ComponentProps<"div">)
  | ({ as?: "section" } & React.ComponentProps<"section">);

function omitAs<T extends { as?: unknown }>(props: T): Omit<T, "as"> {
  const result = { ...props };
  delete result.as;
  return result;
}

function Card(props: CardProps) {
  const className = cn(
    "rounded-xl border border-border bg-card",
    props.className,
  );

  if (props.as === "div") {
    return (
      <div
        {...omitAs(props)}
        data-slot="card"
        className={className}
      />
    );
  }

  return (
    <section
      {...omitAs(props)}
      data-slot="card"
      className={className}
    />
  );
}

function CardHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex flex-col gap-1.5 p-4 sm:p-5", className)}
      {...props}
    />
  );
}

function CardTitle({
  className,
  ...props
}: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="card-title"
      className={cn("text-base font-semibold leading-6 text-foreground", className)}
      {...props}
    />
  );
}

function CardDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("text-sm leading-5 text-muted-foreground", className)}
      {...props}
    />
  );
}

function CardContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-4 pb-4 sm:px-5 sm:pb-5", className)}
      {...props}
    />
  );
}

function CardFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex flex-wrap items-center gap-2 border-t border-border px-4 py-3 sm:px-5",
        className,
      )}
      {...props}
    />
  );
}

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
