"use client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { FilterBar, FilterChips } from "@/components/ui/filter-bar";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FormActions,
  FormSection,
} from "@/components/ui/field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  PageHeader,
  SectionHeader,
  StatusBadge,
} from "@/components/data-display/states";
import {
  createPlatformTenant,
  getPlatformFeatureModules,
  getPlatformPlans,
  getPlatformTenants,
  type PlatformTenant,
} from "@/features/platform/api/queries";
import { useAuthStore } from "@/stores/auth.store";

function tenantLifecycleLabel(tenant: PlatformTenant) {
  return tenant.deletedAt ? "Deactivated" : "Active";
}

function formatProvisioningDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function findProvisioningTenantId(message: string) {
  const match = message.match(/Tenant\s+([A-Za-z0-9_-]+)\s+was created/i);
  return match?.[1] ?? null;
}

function findProvisioningSubscriptionId(message: string) {
  const match = message.match(/subscription\s+([A-Za-z0-9_-]+)/i);
  return match?.[1] ?? null;
}

function ProvisioningDate({
  value,
  label,
}: {
  value: string | null | undefined;
  label: string;
}) {
  const formatted = formatProvisioningDate(value);
  return (
    <span>
      {label}: {formatted ?? "not returned"}
    </span>
  );
}

export default function TenantsPage() {
  const token = useAuthStore((state) => state.accessToken);
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [businessType, setBusinessType] = useState<"CAFE" | "RETAIL">("CAFE");
  const [planId, setPlanId] = useState("");
  const [moduleIds, setModuleIds] = useState<string[]>([]);
  const [tenantSearch, setTenantSearch] = useState("");
  const [nameError, setNameError] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [partialTenantId, setPartialTenantId] = useState<string | null>(null);
  const [partialSubscriptionId, setPartialSubscriptionId] = useState<
    string | null
  >(null);
  const query = useQuery({
    queryKey: ["platform-tenants"],
    queryFn: () => getPlatformTenants(token as string),
    enabled: Boolean(token),
  });
  const plansQuery = useQuery({
    queryKey: ["platform-plans"],
    queryFn: () => getPlatformPlans(token as string),
    enabled: Boolean(token),
  });
  const modulesQuery = useQuery({
    queryKey: ["platform-feature-modules"],
    queryFn: () => getPlatformFeatureModules(token as string),
    enabled: Boolean(token),
  });
  const createTenant = useMutation({
    mutationFn: () => {
      const selectedPlan = plansQuery.data?.find((plan) => plan.id === planId);
      const includedIds = new Set(
        selectedPlan?.modules.map((item) => item.moduleId) ?? [],
      );
      const selectedAddons = (modulesQuery.data ?? []).filter(
        (module) =>
          moduleIds.includes(module.id) && !includedIds.has(module.id),
      );
      const recurringTotal =
        (selectedPlan?.priceCents ?? 0) +
        selectedAddons.reduce(
          (total, module) => total + module.monthlyPriceCents,
          0,
        );
      if (!token || !planId || recurringTotal <= 0) {
        throw new Error(
          "Choose a plan and paid add-ons with a positive monthly total.",
        );
      }
      return createPlatformTenant(token, {
        name,
        ownerEmail,
        businessType,
        currencyCode: "IDR",
        planId,
        moduleIds,
      });
    },
    onSuccess: async () => {
      setReviewOpen(false);
      setPartialTenantId(null);
      setPartialSubscriptionId(null);
      await queryClient.invalidateQueries({ queryKey: ["platform-tenants"] });
    },
    onError: async (error) => {
      setReviewOpen(false);
      const message = error instanceof Error ? error.message : "";
      setPartialTenantId(findProvisioningTenantId(message));
      setPartialSubscriptionId(findProvisioningSubscriptionId(message));
      await queryClient.invalidateQueries({ queryKey: ["platform-tenants"] });
    },
  });

  const tenants = query.data?.data ?? [];
  const filteredTenants = tenants.filter((tenant) =>
    `${tenant.name} ${tenant.contactEmail ?? ""} ${tenant.id}`
      .toLocaleLowerCase()
      .includes(tenantSearch.trim().toLocaleLowerCase()),
  );
  const tenantColumns: DataTableColumn<PlatformTenant>[] = [
    {
      id: "tenant",
      header: "Tenant",
      cell: (tenant) => (
        <div className="min-w-0">
          <Link
            href={`/platform/tenants/${tenant.id}`}
            className="font-semibold text-foreground hover:text-primary"
          >
            {tenant.name}
          </Link>
          <p className="mt-1 break-all text-xs text-muted-foreground">
            {tenant.id}
          </p>
        </div>
      ),
    },
    {
      id: "business",
      header: "Business",
      cell: (tenant) => (
        <div>
          <p>{tenant.businessType ?? "Unavailable"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {tenant.contactEmail ?? "No contact email"}
          </p>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (tenant) => (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex cursor-help" tabIndex={0}>
              <StatusBadge tone={tenant.deletedAt ? "neutral" : "success"}>
                {tenantLifecycleLabel(tenant)}
              </StatusBadge>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {tenant.deletedAt
              ? `Deactivated ${new Date(tenant.deletedAt).toLocaleDateString()}.`
              : "This tenant is active."}
          </TooltipContent>
        </Tooltip>
      ),
    },
    {
      id: "created",
      header: "Created",
      cell: (tenant) => new Date(tenant.createdAt).toLocaleDateString(),
    },
  ];
  const selectedPlanId =
    planId ||
    plansQuery.data?.find((plan) => plan.type === "STARTER")?.id ||
    plansQuery.data?.find((plan) => plan.priceCents > 0)?.id ||
    plansQuery.data?.[0]?.id ||
    "";
  const selectedPlan = plansQuery.data?.find(
    (plan) => plan.id === selectedPlanId,
  );
  const includedModuleIds = new Set(
    selectedPlan?.modules.map((item) => item.moduleId) ?? [],
  );
  const selectedAddons = (modulesQuery.data ?? []).filter(
    (module) =>
      moduleIds.includes(module.id) && !includedModuleIds.has(module.id),
  );
  const recurringTotal =
    (selectedPlan?.priceCents ?? 0) +
    selectedAddons.reduce(
      (total, module) => total + module.monthlyPriceCents,
      0,
    );

  React.useEffect(() => {
    if (!planId && selectedPlanId) setPlanId(selectedPlanId);
  }, [planId, selectedPlanId]);
  React.useEffect(() => {
    if (selectedPlan) {
      setModuleIds((current) =>
        current.filter(
          (id) => !selectedPlan.modules.some((item) => item.moduleId === id),
        ),
      );
    }
  }, [selectedPlan]);

  return (
    <>
      <PageHeader
        title="Tenants"
        description="Provision and manage tenant workspaces."
      />

      {!token ? (
        <Card
          as="div"
          className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-6 text-sm text-[var(--muted-foreground)]"
        >
          Platform authentication is required to view tenant records.
        </Card>
      ) : query.isPending ? (
        <div
          role="status"
          aria-label="Loading tenant directory"
          className="space-y-3 rounded-xl border border-border p-5"
        >
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : query.isError ? (
        <Alert variant="danger" title="Unable to load tenant directory">
          Tenant records could not be loaded. Reload this page to try again;
          verify your Platform access if the issue persists.
        </Alert>
      ) : (
        <>
          <Card className="mx-auto w-full max-w-5xl p-5">
            <FormSection
              title="Create tenant workspace"
              description="Creates the tenant and active subscription, assigns the Owner role, and generates the first invoice."
            >
              <form
                className="mt-5 grid gap-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!name.trim()) {
                    setNameError(true);
                    return;
                  }
                  setNameError(false);
                  if (!createTenant.isPending) createTenant.reset();
                  setReviewOpen(true);
                }}
              >
                <FieldGroup className="md:grid-cols-2">
                  <FieldLegend className="mb-0 md:col-span-2">
                    Workspace details
                  </FieldLegend>
                  <Field>
                    <FieldLabel htmlFor="tenant-name">Tenant name</FieldLabel>
                    <Input
                      id="tenant-name"
                      required
                      maxLength={100}
                      value={name}
                      aria-invalid={nameError}
                      aria-describedby={
                        nameError ? "tenant-name-error" : undefined
                      }
                      onChange={(event) => {
                        setName(event.target.value);
                        if (event.target.value.trim()) setNameError(false);
                      }}
                    />
                    <FieldError id="tenant-name-error">
                      {nameError ? "Enter a tenant name." : null}
                    </FieldError>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="tenant-owner-email">
                      Initial Owner email
                    </FieldLabel>
                    <Input
                      id="tenant-owner-email"
                      required
                      type="email"
                      maxLength={254}
                      value={ownerEmail}
                      onChange={(event) => setOwnerEmail(event.target.value)}
                    />
                    <FieldDescription>
                      A one-time setup invitation will be sent to this address.
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel id="tenant-business-type-label">
                      Business type
                    </FieldLabel>
                    <RadioGroup
                      aria-labelledby="tenant-business-type-label"
                      value={businessType}
                      onValueChange={(value) => {
                        if (value === "CAFE" || value === "RETAIL") {
                          setBusinessType(value);
                        }
                      }}
                      className="grid gap-2 sm:grid-cols-2"
                    >
                      {(
                        [
                          ["CAFE", "Cafe / F&B"],
                          ["RETAIL", "Retail"],
                        ] as const
                      ).map(([value, label]) => (
                        <label
                          key={value}
                          className="flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm font-medium"
                        >
                          <RadioGroupItem value={value} />
                          {label}
                        </label>
                      ))}
                    </RadioGroup>
                  </Field>
                </FieldGroup>
                {plansQuery.isError || modulesQuery.isError ? (
                  <Alert
                    variant="danger"
                    title="Provisioning options unavailable"
                  >
                    Could not load required provisioning options. Retry the
                    failed request before continuing.
                    <div className="mt-3 flex flex-wrap gap-2">
                      {plansQuery.isError ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void plansQuery.refetch()}
                        >
                          Retry plans
                        </Button>
                      ) : null}
                      {modulesQuery.isError ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void modulesQuery.refetch()}
                        >
                          Retry modules
                        </Button>
                      ) : null}
                    </div>
                  </Alert>
                ) : null}
                <FieldGroup className="border-t border-[var(--border)] pt-5">
                  <FieldLegend className="mb-0">
                    Plan and add-on modules
                  </FieldLegend>
                  <FieldDescription>
                    Only add-on modules not included in the plan add to the
                    monthly subscription.
                  </FieldDescription>
                  <Field>
                    <FieldLabel htmlFor="tenant-plan">Plan</FieldLabel>
                    <Select
                      id="tenant-plan"
                      required
                      value={selectedPlanId}
                      onChange={(event) => setPlanId(event.target.value)}
                      disabled={
                        plansQuery.isPending ||
                        (plansQuery.data ?? []).length === 0
                      }
                    >
                      {(plansQuery.data ?? []).map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.name} · IDR{" "}
                          {plan.priceCents.toLocaleString("id-ID")}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,16rem)] sm:items-end">
                    <Field>
                      <FieldLabel htmlFor="tenant-addons">
                        Optional add-on modules
                      </FieldLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            id="tenant-addons"
                            type="button"
                            variant="outline"
                          >
                            Choose modules ({selectedAddons.length})
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="max-w-[calc(100vw-2rem)]">
                          <div className="space-y-2">
                            {(modulesQuery.data ?? [])
                              .filter(
                                (module) =>
                                  module.isActive &&
                                  !includedModuleIds.has(module.id),
                              )
                              .map((module) => (
                                <label
                                  key={module.id}
                                  className="flex min-h-11 items-center gap-3 rounded-lg border border-border p-3 text-sm"
                                >
                                  <Checkbox
                                    checked={moduleIds.includes(module.id)}
                                    onCheckedChange={(checked) =>
                                      setModuleIds((current) =>
                                        checked === true
                                          ? [...current, module.id]
                                          : current.filter(
                                              (id) => id !== module.id,
                                            ),
                                      )
                                    }
                                  />
                                  <span className="flex-1">{module.name}</span>
                                  <span className="text-right text-xs text-muted-foreground">
                                    {module.monthlyPriceCents.toLocaleString(
                                      "id-ID",
                                    )}{" "}
                                    IDR/month
                                  </span>
                                </label>
                              ))}
                            {!modulesQuery.isPending &&
                            !modulesQuery.data?.some(
                              (module) =>
                                module.isActive &&
                                !includedModuleIds.has(module.id),
                            ) ? (
                              <p className="text-sm text-muted-foreground">
                                No optional add-on modules are currently
                                available.
                              </p>
                            ) : null}
                          </div>
                        </PopoverContent>
                      </Popover>
                      {selectedAddons.length ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {selectedAddons.map((module) => (
                            <span
                              key={module.id}
                              className="inline-flex min-h-7 items-center rounded-full border border-border px-2.5 text-xs text-foreground"
                            >
                              {module.name}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </Field>
                    <div className="flex flex-col justify-end gap-1 sm:items-end sm:text-right">
                      <p className="text-xs font-medium text-[var(--muted-foreground)]">
                        Monthly subscription total
                      </p>
                      <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--foreground)]">
                        IDR {recurringTotal.toLocaleString("id-ID")}
                      </p>
                    </div>
                  </div>
                </FieldGroup>
                {createTenant.isError ? (
                  <Alert variant="danger" title="Provisioning did not finish">
                    {createTenant.error instanceof Error
                      ? createTenant.error.message
                      : "Tenant provisioning failed."}
                    <p className="mt-2">
                      The tenant directory has been refreshed. If the response
                      names a tenant or subscription, review it before retrying
                      because a later provisioning step may have failed after
                      the tenant was created.
                    </p>
                    {partialTenantId ? (
                      <Link
                        href={`/platform/tenants/${partialTenantId}`}
                        className="mt-2 inline-flex min-h-11 items-center font-medium underline underline-offset-4"
                      >
                        Open tenant {partialTenantId}
                      </Link>
                    ) : null}
                    {partialSubscriptionId ? (
                      <Link
                        href={`/platform/subscriptions/${partialSubscriptionId}`}
                        className="mt-2 block min-h-11 underline underline-offset-4"
                      >
                        Open subscription {partialSubscriptionId}
                      </Link>
                    ) : null}
                  </Alert>
                ) : null}
                {createTenant.isSuccess ? (
                  <Alert variant="success" title="Tenant created">
                    <div className="space-y-1">
                      <p>
                        Invoice {createTenant.data.invoice.invoiceNumber} ·{" "}
                        {createTenant.data.invoice.status} ·{" "}
                        {createTenant.data.invoice.currency}{" "}
                        {createTenant.data.invoice.amountCents.toLocaleString(
                          "id-ID",
                        )}
                      </p>
                      <ProvisioningDate
                        value={createTenant.data.invoice.dueAt}
                        label="Invoice due"
                      />
                      <p>
                        Owner invitation sent to{" "}
                        {createTenant.data.ownerInvitation.email}
                      </p>
                      <ProvisioningDate
                        value={createTenant.data.ownerInvitation.expiresAt}
                        label="Invitation expires"
                      />
                    </div>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Button asChild>
                        <Link
                          href={`/platform/tenants/${createTenant.data.tenant.id}`}
                        >
                          Open tenant workspace
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          createTenant.reset();
                          setName("");
                          setOwnerEmail("");
                        }}
                      >
                        Create another with this setup
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          createTenant.reset();
                          setName("");
                          setOwnerEmail("");
                          setBusinessType("CAFE");
                          setModuleIds([]);
                          setPlanId(
                            plansQuery.data?.find(
                              (plan) => plan.type === "STARTER",
                            )?.id ??
                              plansQuery.data?.find(
                                (plan) => plan.priceCents > 0,
                              )?.id ??
                              plansQuery.data?.[0]?.id ??
                              "",
                          );
                        }}
                      >
                        Reset setup
                      </Button>
                    </div>
                  </Alert>
                ) : null}
                <AlertDialog
                  open={reviewOpen}
                  onOpenChange={(open) => {
                    if (!createTenant.isPending) {
                      if (!open) createTenant.reset();
                      setReviewOpen(open);
                    }
                  }}
                >
                  <AlertDialogContent>
                    <div className="space-y-2">
                      <AlertDialogTitle>
                        Review tenant provisioning
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        Confirm the workspace details and subscription
                        configuration before creating the tenant.
                      </AlertDialogDescription>
                    </div>
                    <dl className="grid gap-3 border-y border-border py-4 sm:grid-cols-2">
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Tenant
                        </dt>
                        <dd className="mt-1 break-words text-sm font-semibold">
                          {name.trim()}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Initial Owner
                        </dt>
                        <dd className="mt-1 break-all text-sm font-semibold">
                          {ownerEmail}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Business type
                        </dt>
                        <dd className="mt-1 text-sm">
                          {businessType === "CAFE" ? "Cafe / F&B" : "Retail"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Plan
                        </dt>
                        <dd className="mt-1 text-sm">
                          {selectedPlan?.name ?? "Unavailable"}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-xs font-medium text-muted-foreground">
                          Add-on modules
                        </dt>
                        <dd className="mt-1 text-sm">
                          {selectedAddons.length
                            ? selectedAddons
                                .map((module) => module.name)
                                .join(", ")
                            : "None"}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-xs font-medium text-muted-foreground">
                          Monthly subscription total
                        </dt>
                        <dd className="mt-1 text-base font-semibold tabular-nums">
                          IDR {recurringTotal.toLocaleString("id-ID")}
                        </dd>
                      </div>
                    </dl>
                    {createTenant.isError ? (
                      <p role="alert" className="text-sm text-destructive">
                        {createTenant.error instanceof Error
                          ? createTenant.error.message
                          : "Provisioning could not be completed."}
                      </p>
                    ) : null}
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={createTenant.isPending}
                        onClick={() => {
                          createTenant.reset();
                          setReviewOpen(false);
                        }}
                      >
                        Back
                      </Button>
                      <Button
                        type="button"
                        disabled={
                          createTenant.isPending ||
                          plansQuery.isError ||
                          modulesQuery.isError
                        }
                        onClick={() => createTenant.mutate()}
                      >
                        {createTenant.isPending
                          ? "Creating tenant..."
                          : "Create tenant"}
                      </Button>
                    </div>
                  </AlertDialogContent>
                </AlertDialog>
                <FormActions>
                  <Button
                    type="submit"
                    disabled={
                      createTenant.isPending ||
                      plansQuery.isPending ||
                      modulesQuery.isPending ||
                      plansQuery.isError ||
                      modulesQuery.isError ||
                      !selectedPlanId ||
                      recurringTotal <= 0
                    }
                  >
                    {createTenant.isPending
                      ? "Provisioning..."
                      : "Create tenant"}
                  </Button>
                </FormActions>
              </form>
            </FormSection>
          </Card>

          <Card id="tenant-registry" className="p-5">
            <SectionHeader title="Tenant registry" />
            <FilterBar label="Tenant filters" className="mt-4">
              <label className="grid gap-2 text-sm font-medium">
                Search tenants
                <SearchInput
                  label="Search tenants"
                  value={tenantSearch}
                  onValueChange={setTenantSearch}
                  clearLabel="Clear tenant search"
                  onClear={() => setTenantSearch("")}
                  placeholder="Name, contact email, or ID"
                />
              </label>
            </FilterBar>
            <FilterChips
              className="mt-3"
              filters={
                tenantSearch.trim()
                  ? [
                      {
                        id: "tenant-search",
                        label: "Search",
                        value: tenantSearch.trim(),
                        onRemove: () => setTenantSearch(""),
                      },
                    ]
                  : []
              }
            />
            <TooltipProvider delayDuration={300}>
              <DataTable
                label="Tenant registry"
                caption={`${filteredTenants.length} of ${tenants.length} tenants`}
                columns={tenantColumns}
                rows={filteredTenants}
                getRowId={(tenant) => tenant.id}
                emptyTitle={
                  tenants.length
                    ? "No tenants match this search"
                    : "No tenants have been provisioned"
                }
                emptyDescription={
                  tenants.length
                    ? "Adjust the search term to find another tenant."
                    : "The tenant registry is currently empty."
                }
                renderMobileRow={(tenant) => (
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/platform/tenants/${tenant.id}`}
                          className="font-semibold text-foreground hover:text-primary"
                        >
                          {tenant.name}
                        </Link>
                        <p className="mt-1 break-all text-xs text-muted-foreground">
                          {tenant.id}
                        </p>
                      </div>
                      <StatusBadge
                        tone={tenant.deletedAt ? "neutral" : "success"}
                      >
                        {tenantLifecycleLabel(tenant)}
                      </StatusBadge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {tenant.businessType ?? "Unavailable"} ·{" "}
                      {tenant.contactEmail ?? "No contact email"}
                    </p>
                  </div>
                )}
                className="mt-4"
              />
            </TooltipProvider>
          </Card>
        </>
      )}
    </>
  );
}
