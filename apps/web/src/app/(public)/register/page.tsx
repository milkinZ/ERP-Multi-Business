"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PreferenceSwitches } from "@/components/layout/preference-switches";
import { apiRequest } from "@/lib/api/client";

const businessTypes = [
  "CAFE",
  "RETAIL",
  "LAUNDRY",
  "GYM",
  "HOTEL",
  "MANUFACTURING",
] as const;
const currencies = ["IDR", "USD", "SGD", "MYR", "PHP"] as const;

const registrationSchema = z.object({
  name: z.string().trim().min(2, "Enter your business name").max(100),
  email: z.string().trim().email("Enter a valid email address").max(254),
  planId: z.string().min(1, "Choose a plan"),
  businessType: z.enum(businessTypes),
  currencyCode: z.enum(currencies),
});

const passwordSchema = z.object({
  password: z
    .string()
    .min(12, "Use at least 12 characters")
    .refine(
      (value) => new TextEncoder().encode(value).length <= 72,
      "Password must be no more than 72 bytes",
    ),
});

type RegistrationValues = z.infer<typeof registrationSchema>;
type PasswordValues = z.infer<typeof passwordSchema>;

type RegistrationPlan = {
  id: string;
  type: string;
  name: string;
  priceCents: number;
  maxOutlets: number | null;
  maxUsers: number | null;
  maxMonthlyOrders: number | null;
  modules: Array<{ key: string; name: string; description: string | null }>;
};

const money = (amount: number) =>
  amount === 0 ? "Free" : `IDR ${amount.toLocaleString("id-ID")} / month`;

export default function RegisterPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [plans, setPlans] = useState<RegistrationPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [registrationSent, setRegistrationSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const registrationForm = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      businessType: "CAFE",
      currencyCode: "IDR",
    },
  });
  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
  });
  const selectedPlan = plans.find(
    (plan) => plan.id === registrationForm.watch("planId"),
  );

  useEffect(() => {
    let active = true;
    const invitationToken =
      new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(invitationToken);
    if (!invitationToken) {
      apiRequest<RegistrationPlan[]>("/auth/tenant-registration/plans")
        .then((availablePlans) => {
          if (active) setPlans(availablePlans);
        })
        .catch((cause: unknown) => {
          if (active) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Unable to load registration plans",
            );
          }
        })
        .finally(() => {
          if (active) setPlansLoading(false);
        });
    } else {
      setPlansLoading(false);
    }

    return () => {
      active = false;
    };
  }, []);

  async function submitRegistration(values: RegistrationValues) {
    setError(null);
    try {
      await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setRegistrationSent(true);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to start registration",
      );
    }
  }

  async function submitPassword(values: PasswordValues) {
    setError(null);
    if (!token) {
      setError(
        "This verification link is missing its setup token. Ask your administrator to send a new invitation.",
      );
      return;
    }

    try {
      await apiRequest("/auth/invitations/accept", {
        method: "POST",
        body: JSON.stringify({ token, password: values.password }),
      });
      setComplete(true);
      window.setTimeout(() => router.push("/login"), 1500);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to set up the account",
      );
    }
  }

  return (
    <main className="min-h-dvh bg-[var(--background)]">
      <div className="mx-auto grid min-h-dvh w-full max-w-[1440px] lg:grid-cols-[minmax(0,0.9fr)_minmax(34rem,1.1fr)]">
        <aside className="relative hidden min-h-dvh flex-col justify-between overflow-hidden bg-[#0B1F44] p-10 text-white lg:flex xl:p-14">
          <div className="relative z-10">
            <Link
              href="/"
              className="inline-flex items-center gap-3 text-white"
            >
              <Image
                src="/assets/nuraerp-app-icon.svg"
                alt=""
                aria-hidden="true"
                width={48}
                height={48}
                priority
                className="h-12 w-12 rounded-2xl"
              />
              <span className="text-lg font-semibold tracking-tight">
                NuraERP
              </span>
            </Link>
            <h1 className="mt-14 max-w-[16ch] text-balance text-4xl font-semibold leading-[1.12] tracking-[-0.035em] xl:text-5xl">
              {token
                ? "Verify your email and set up your workspace."
                : "Create your business workspace."}
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-[#C3D0E2]">
              {token
                ? "This one-time link verifies your email address and lets you create the Owner password."
                : "Choose a plan and tell us about your business. We will email a one-time link to verify your address."}
            </p>
          </div>
          <p className="relative z-10 max-w-lg text-sm leading-6 text-[#B8C6DC]">
            {token
              ? "Invitation links can be used once and expire after seven days."
              : "Plan and module details come from the available registration configuration."}
          </p>
          <div
            aria-hidden="true"
            className="absolute -bottom-36 -right-32 h-[28rem] w-[28rem] rounded-full border border-white/[0.06]"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-24 -right-20 h-[22rem] w-[22rem] rounded-full border border-white/[0.08]"
          />
        </aside>
        <section className="flex min-h-dvh flex-col px-5 py-5 sm:px-8 lg:px-14 xl:px-16">
          <div className="flex items-center justify-between gap-4">
            <Link href="/" className="inline-flex items-center gap-2.5 lg:hidden">
              <Image
                src="/assets/nuraerp-app-icon.svg"
                alt=""
                aria-hidden="true"
                width={40}
                height={40}
                priority
                className="h-10 w-10 rounded-xl"
              />
              <span className="font-semibold tracking-tight text-foreground">
                NuraERP
              </span>
            </Link>
            <span className="hidden lg:block" />
            <PreferenceSwitches />
          </div>
          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-10">
            <Link
              href="/"
              className="w-fit text-xs font-semibold uppercase tracking-[0.16em] text-primary hover:underline"
            >
              Back to overview
            </Link>
            {token ? (
              <>
                <h2 className="mt-4 text-3xl font-semibold tracking-tight">
                  Set up your Owner account
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Verify this email by setting a password. Invitation links are
                  single-use and expire after seven days.
                </p>
                {complete ? (
                  <div
                    role="status"
                    className="mt-8 rounded-xl border border-[var(--success)] bg-[var(--success-soft)] p-4 text-sm text-[var(--foreground)]"
                  >
                    Account activated. Taking you to sign in...
                  </div>
                ) : (
                  <form
                    onSubmit={passwordForm.handleSubmit(submitPassword)}
                    className="mt-8 space-y-5"
                  >
                    <label className="block text-sm font-medium text-foreground">
                      Owner password
                      <Input
                        {...passwordForm.register("password")}
                        id="owner-password"
                        type="password"
                        autoComplete="new-password"
                        aria-invalid={Boolean(
                          passwordForm.formState.errors.password,
                        )}
                        aria-describedby={
                          passwordForm.formState.errors.password
                            ? "password-hint password-error"
                            : "password-hint"
                        }
                        className="mt-2"
                      />
                      <span
                        id="password-hint"
                        className="mt-1 block text-xs text-muted-foreground"
                      >
                        At least 12 characters; maximum 72 bytes.
                      </span>
                      {passwordForm.formState.errors.password ? (
                        <span
                          id="password-error"
                          role="alert"
                          className="mt-1 block text-xs text-destructive"
                        >
                          {passwordForm.formState.errors.password.message}
                        </span>
                      ) : null}
                    </label>
                    {error ? (
                      <p role="alert" className="text-sm text-destructive">
                        {error}
                      </p>
                    ) : null}
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={passwordForm.formState.isSubmitting}
                    >
                      {passwordForm.formState.isSubmitting
                        ? "Activating account..."
                        : "Verify email and set password"}
                    </Button>
                  </form>
                )}
              </>
            ) : (
              <>
                <h2 className="mt-4 text-3xl font-semibold tracking-tight">
                  Register your business
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  We will email a verification link before activating your Owner
                  account.
                </p>
                {registrationSent ? (
                  <div
                    role="status"
                    className="mt-8 rounded-xl border border-[var(--success)] bg-[var(--success-soft)] p-4 text-sm text-[var(--foreground)]"
                  >
                    If registration can proceed, a verification link will be
                    sent to that email address. Check your inbox and spam
                    folder.
                  </div>
                ) : plansLoading ? (
                  <p className="mt-8 text-sm text-muted-foreground">
                    Loading available plans...
                  </p>
                ) : (
                  <form
                    onSubmit={registrationForm.handleSubmit(submitRegistration)}
                    className="mt-8 space-y-4"
                  >
                    <label className="block text-sm font-medium text-foreground">
                      Business name
                      <Input
                        {...registrationForm.register("name")}
                        id="business-name"
                        autoComplete="organization"
                        aria-invalid={Boolean(
                          registrationForm.formState.errors.name,
                        )}
                        aria-describedby={
                          registrationForm.formState.errors.name
                            ? "business-name-error"
                            : undefined
                        }
                        className="mt-2"
                      />
                      {registrationForm.formState.errors.name ? (
                        <span
                          id="business-name-error"
                          role="alert"
                          className="mt-1 block text-xs text-destructive"
                        >
                          {registrationForm.formState.errors.name.message}
                        </span>
                      ) : null}
                    </label>
                    <label className="block text-sm font-medium text-foreground">
                      Owner email
                      <Input
                        {...registrationForm.register("email")}
                        id="owner-email"
                        type="email"
                        autoComplete="email"
                        aria-invalid={Boolean(
                          registrationForm.formState.errors.email,
                        )}
                        aria-describedby={
                          registrationForm.formState.errors.email
                            ? "owner-email-error"
                            : undefined
                        }
                        className="mt-2"
                      />
                      {registrationForm.formState.errors.email ? (
                        <span
                          id="owner-email-error"
                          role="alert"
                          className="mt-1 block text-xs text-destructive"
                        >
                          {registrationForm.formState.errors.email.message}
                        </span>
                      ) : null}
                    </label>
                    <label className="block text-sm font-medium text-foreground">
                      Plan
                      <Select
                        {...registrationForm.register("planId")}
                        id="plan-id"
                        aria-invalid={Boolean(
                          registrationForm.formState.errors.planId,
                        )}
                        aria-describedby={
                          registrationForm.formState.errors.planId
                            ? "plan-id-error"
                            : selectedPlan
                              ? "selected-plan-summary"
                              : undefined
                        }
                        className="mt-2"
                      >
                        <option value="">Choose a plan</option>
                        {plans.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {plan.name} — {money(plan.priceCents)}
                          </option>
                        ))}
                      </Select>
                      {registrationForm.formState.errors.planId ? (
                        <span
                          id="plan-id-error"
                          role="alert"
                          className="mt-1 block text-xs text-destructive"
                        >
                          {registrationForm.formState.errors.planId.message}
                        </span>
                      ) : null}
                      {selectedPlan ? (
                        <span
                          id="selected-plan-summary"
                          className="mt-2 block rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground"
                        >
                          {selectedPlan.maxOutlets === null
                            ? "Unlimited"
                            : selectedPlan.maxOutlets}{" "}
                          outlets ·{" "}
                          {selectedPlan.maxUsers === null
                            ? "Unlimited"
                            : selectedPlan.maxUsers}{" "}
                          users ·{" "}
                          {selectedPlan.maxMonthlyOrders === null
                            ? "Unlimited"
                            : selectedPlan.maxMonthlyOrders}{" "}
                          monthly orders
                          {selectedPlan.modules.length ? (
                            <span className="mt-2 block text-foreground">
                              Includes:{" "}
                              {selectedPlan.modules
                                .map((module) => module.name)
                                .join(", ")}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-sm font-medium text-foreground">
                        Business type
                        <Select
                          {...registrationForm.register("businessType")}
                          id="business-type"
                          aria-invalid={Boolean(
                            registrationForm.formState.errors.businessType,
                          )}
                          aria-describedby={
                            registrationForm.formState.errors.businessType
                              ? "business-type-error"
                              : undefined
                          }
                          className="mt-2"
                        >
                          {businessTypes.map((type) => (
                            <option key={type} value={type}>
                              {type.charAt(0) + type.slice(1).toLowerCase()}
                            </option>
                          ))}
                        </Select>
                        {registrationForm.formState.errors.businessType ? (
                          <span
                            id="business-type-error"
                            role="alert"
                            className="mt-1 block text-xs text-destructive"
                          >
                            {
                              registrationForm.formState.errors.businessType
                                .message
                            }
                          </span>
                        ) : null}
                      </label>
                      <label className="block text-sm font-medium text-foreground">
                        Business currency
                        <Select
                          {...registrationForm.register("currencyCode")}
                          id="business-currency"
                          aria-invalid={Boolean(
                            registrationForm.formState.errors.currencyCode,
                          )}
                          aria-describedby={
                            registrationForm.formState.errors.currencyCode
                              ? "business-currency-error"
                              : undefined
                          }
                          className="mt-2"
                        >
                          {currencies.map((currency) => (
                            <option key={currency} value={currency}>
                              {currency}
                            </option>
                          ))}
                        </Select>
                        {registrationForm.formState.errors.currencyCode ? (
                          <span
                            id="business-currency-error"
                            role="alert"
                            className="mt-1 block text-xs text-destructive"
                          >
                            {
                              registrationForm.formState.errors.currencyCode
                                .message
                            }
                          </span>
                        ) : null}
                      </label>
                    </div>
                    {error ? (
                      <p role="alert" className="text-sm text-destructive">
                        {error}
                      </p>
                    ) : null}
                    {plans.length === 0 ? (
                      <p role="alert" className="text-sm text-destructive">
                        Tenant registration is temporarily unavailable because
                        no plans are configured.
                      </p>
                    ) : (
                      <Button
                        type="submit"
                        className="w-full"
                        disabled={registrationForm.formState.isSubmitting}
                      >
                        {registrationForm.formState.isSubmitting
                          ? "Starting registration..."
                          : "Continue with email verification"}
                      </Button>
                    )}
                  </form>
                )}
              </>
            )}
            <p className="mt-6 text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-primary hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
