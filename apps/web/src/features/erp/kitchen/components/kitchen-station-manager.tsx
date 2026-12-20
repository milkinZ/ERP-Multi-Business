"use client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/client";
import { usePreferences } from "@/providers/preferences-provider";
import {
  createKitchenStation,
  kitchenKeys,
  updateKitchenStation,
  type KitchenOutlet,
  type KitchenStation,
} from "@/features/erp/kitchen/api/queries";

function parseCategories(value: string) {
  return [
    ...new Set(
      value
        .split(",")
        .map((category) => category.trim())
        .filter(Boolean),
    ),
  ];
}

function StationEditor({
  station,
  accessToken,
  onSaved,
}: {
  station: KitchenStation;
  accessToken: string;
  onSaved: () => void;
}) {
  const { t } = usePreferences();
  const [name, setName] = useState(station.name);
  const [categories, setCategories] = useState(
    station.Categories.map((category) => category.category).join(", "),
  );
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () =>
      updateKitchenStation(accessToken, station.id, {
        name: name.trim(),
        categories: parseCategories(categories),
        isActive: station.isActive,
        displayOrder: station.displayOrder,
      }),
    onSuccess: () => {
      setError(null);
      onSaved();
    },
    onError: (cause) => {
      setError(
        cause instanceof ApiError
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : t("Unable to update station."),
      );
    },
  });
  const activationMutation = useMutation({
    mutationFn: () =>
      updateKitchenStation(accessToken, station.id, {
        isActive: !station.isActive,
      }),
    onSuccess: () => {
      setError(null);
      onSaved();
    },
    onError: (cause) => {
      setError(
        cause instanceof ApiError
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : t("Unable to update station status."),
      );
    },
  });

  return (
    <form
      className="grid gap-3 rounded-xl border border-border p-3 md:grid-cols-[1fr_2fr_auto_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
    >
      <label className="text-xs font-medium text-muted-foreground">
        {t("Station name")}
        <Input
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          className="mt-1 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        />
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        {t("Routed categories (comma separated)")}
        <Input
          value={categories}
          maxLength={1000}
          required
          onChange={(event) => setCategories(event.target.value)}
          className="mt-1 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        />
      </label>
      <Button
        type="submit"
        disabled={
          mutation.isPending ||
          !name.trim() ||
          !parseCategories(categories).length
        }
        className="self-end rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50"
      >
        {mutation.isPending ? "Saving…" : "Save"}
      </Button>
      <Button
        type="button"
        disabled={activationMutation.isPending}
        onClick={() => activationMutation.mutate()}
        className="self-end rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50"
      >
        {activationMutation.isPending
          ? "Updating..."
          : station.isActive
            ? "Deactivate"
            : "Activate"}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive md:col-span-3">
          {t(error)}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground md:col-span-3">
        {t(
          station.Categories.length === 1
            ? "{status} · {count} routing category"
            : "{status} · {count} routing categories",
          {
            status: t(station.isActive ? "Active" : "Inactive"),
            count: station.Categories.length,
          },
        )}
      </p>
    </form>
  );
}

export function KitchenStationManager({
  tenantId,
  accessToken,
  outlets,
  stations,
  canUpdate,
}: {
  tenantId: string;
  accessToken: string;
  outlets: KitchenOutlet[];
  stations: KitchenStation[];
  canUpdate: boolean;
}) {
  const { t } = usePreferences();
  const queryClient = useQueryClient();
  const [outletId, setOutletId] = useState(outlets[0]?.id ?? "");
  const [name, setName] = useState("");
  const [categories, setCategories] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!outlets.some((outlet) => outlet.id === outletId)) {
      setOutletId(outlets[0]?.id ?? "");
    }
  }, [outletId, outlets]);

  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: kitchenKeys.stations(tenantId),
    });
  };
  const createMutation = useMutation({
    mutationFn: () => {
      if (!outletId) throw new Error("Select an outlet.");
      return createKitchenStation(accessToken, {
        outletId,
        name: name.trim(),
        categories: parseCategories(categories),
        displayOrder: stations.length,
      });
    },
    onSuccess: async () => {
      setName("");
      setCategories("");
      setError(null);
      await refresh();
    },
    onError: (cause) => {
      setError(
        cause instanceof ApiError
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : t("Unable to create station."),
      );
    },
  });

  return (
    <Card className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">
        {t("Stations and category routing")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("Each category maps to one active station at an outlet. New tickets snapshot the route when they are released.")}
      </p>
      {canUpdate ? (
        <form
          className="mt-4 grid gap-3 border-t border-border pt-4 md:grid-cols-[1fr_1fr_2fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            createMutation.mutate();
          }}
        >
          <label className="text-xs font-medium text-muted-foreground">
            {t("Outlet")}
            <Select
              value={outletId}
              onChange={(event) => setOutletId(event.target.value)}
              required
              className="mt-1 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="">Select outlet</option>
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            {t("Station")}
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={80}
              className="mt-1 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            {t("Product categories")}
            <Input
              value={categories}
              onChange={(event) => setCategories(event.target.value)}
              placeholder="coffee, espresso"
              maxLength={1000}
              required
              className="mt-1 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            />
          </label>
          <Button
            type="submit"
            disabled={
              createMutation.isPending ||
              !outletId ||
              !name.trim() ||
              !parseCategories(categories).length
            }
            className="self-end rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {createMutation.isPending ? "Creating…" : "Add station"}
          </Button>
          {error ? (
            <p role="alert" className="text-xs text-destructive md:col-span-4">
              {t(error)}
            </p>
          ) : null}
        </form>
      ) : null}
      <div className="mt-4 space-y-3">
        {stations.length ? (
          stations.map((station) => (
            <StationEditor
              key={station.id}
              station={station}
              accessToken={accessToken}
              onSaved={() => void refresh()}
            />
          ))
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("No Kitchen stations are configured yet.")}
          </p>
        )}
      </div>
    </Card>
  );
}
