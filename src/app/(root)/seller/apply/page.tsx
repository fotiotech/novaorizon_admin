"use client";

// app/(root)/seller/apply/page.tsx
// Clean 3-step seller onboarding for signed-in customers:
// 1 Account -> 2 Store -> 3 Payment -> submit (role gains seller access).

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  getSellerOnboarding,
  saveOnboardingAccount,
  saveOnboardingPayment,
  saveOnboardingStore,
  savePreferredLanguage,
  submitSellerOnboarding,
  type SellerOnboarding,
} from "@/lib/api/seller-onboarding";
import { normalizeLocale, translate, type Locale } from "@/i18n";

const INPUT =
  "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-primary focus:ring-2 focus:ring-primary/15";
const LABEL =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const SECTION = "space-y-4 rounded-2xl bg-muted/40 p-4 sm:p-5";

type Step = 1 | 2 | 3;

const OPERATORS = [
  { value: "CM_MTNMOBILEMONEY", key: "seller.payment.operator.mtn" },
  { value: "CM_ORANGEMONEY", key: "seller.payment.operator.orange" },
  { value: "CM_EUMM", key: "seller.payment.operator.eu" },
] as const;

function field(
  form: Record<string, any>,
  key: string,
  value: unknown,
): Record<string, any> {
  return { ...form, [key]: value };
}

export default function SellerOnboardingPage() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [locale, setLocale] = useState<Locale>(normalizeLocale("en"));
  const [onboarding, setOnboarding] = useState<SellerOnboarding | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<Step>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  const [form, setForm] = useState<Record<string, any>>({
    name: "",
    countryCode: "+237",
    phone: "",
    language: "en",
    businessName: "",
    legalName: "",
    storePhone: "+237",
    storeEmail: "",
    website: "",
    registrationNumber: "",
    street: "",
    city: "",
    region: "",
    country: "CM",
    deliveryRegions: "",
    deliveryFee: "0",
    freeDeliveryThreshold: "",
    estimatedDeliveryDays: "3",
    deliveryInstructions: "",
    beneficiaryName: "",
    payoutPhone: "+237",
    operator: "CM_MTNMOBILEMONEY",
  });

  const t = useCallback(
    (key: string) => translate(locale, key),
    [locale],
  );

  const hydrate = useCallback((data: SellerOnboarding) => {
    setOnboarding(data);
    const store = data.store;
    setLocale(normalizeLocale(data.user.language));
    setForm({
      name: data.user.name ?? "",
      countryCode: data.user.phone.countryCode || "+237",
      phone: data.user.phone.number || "",
      language: normalizeLocale(data.user.language),
      businessName: store?.businessName ?? "",
      legalName: store?.legalName ?? "",
      storePhone: store?.phone ?? "+237",
      storeEmail: store?.email || data.user.email || "",
      website: store?.website ?? "",
      registrationNumber: store?.registrationNumber ?? "",
      street: store?.pickupAddress?.street ?? "",
      city: store?.pickupAddress?.city ?? "",
      region: store?.pickupAddress?.region ?? "",
      country: store?.pickupAddress?.country || "CM",
      deliveryRegions: (store?.deliveryRegions ?? []).join(", "),
      deliveryFee: String(store?.deliveryFee ?? 0),
      freeDeliveryThreshold:
        store?.freeDeliveryThreshold == null
          ? ""
          : String(store.freeDeliveryThreshold),
      estimatedDeliveryDays: String(store?.estimatedDeliveryDays ?? 3),
      deliveryInstructions: store?.deliveryInstructions ?? "",
      beneficiaryName: store?.payoutDetails?.beneficiaryName ?? "",
      payoutPhone: store?.payoutDetails?.phone ?? "+237",
      operator: store?.payoutDetails?.operator || "CM_MTNMOBILEMONEY",
    });
    if (data.completed) {
      setDone(true);
      setPending(data.status !== "approved");
    } else {
      setDone(false);
      // A store that already has every field filled but is not approved yet
      // (for example a rejected legacy application) stays editable and lands
      // on the last step instead of showing the completion screen.
      setStep(
        data.currentStep >= 4
          ? 3
          : ((Math.min(Math.max(data.currentStep, 1), 3) as Step) || 1),
      );
    }  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const result = await getSellerOnboarding();
      if (!active) return;
      if (!result.success || !result.onboarding) {
        if (result.error?.toLowerCase().includes("sign in")) {
          router.replace("/auth/login?callbackUrl=/seller/apply");
          return;
        }
        setError(result.error ?? t("common.unexpectedError"));
        setLoading(false);
        return;
      }
      hydrate(result.onboarding);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeLocale = (next: Locale) => {
    setLocale(next);
    setForm((current) => ({ ...current, language: next }));
    void savePreferredLanguage(next);
  };

  const accountPayload = () => ({
    name: form.name.trim(),
    phone: { countryCode: form.countryCode.trim(), number: form.phone.trim() },
    language: locale,
  });

  const storePayload = () => ({
    businessName: form.businessName.trim(),
    legalName: form.legalName.trim(),
    phone: form.storePhone.trim(),
    email: form.storeEmail.trim(),
    website: form.website.trim(),
    registrationNumber: form.registrationNumber.trim(),
    pickupAddress: {
      street: form.street.trim(),
      city: form.city.trim(),
      region: form.region.trim(),
      country: form.country.trim().toUpperCase() || "CM",
    },
    deliveryRegions: String(form.deliveryRegions)
      .split(",")
      .map((value: string) => value.trim())
      .filter(Boolean),
    deliveryFee: Number(form.deliveryFee) || 0,
    freeDeliveryThreshold:
      form.freeDeliveryThreshold.trim() === ""
        ? null
        : Number(form.freeDeliveryThreshold),
    estimatedDeliveryDays: Number(form.estimatedDeliveryDays) || 3,
    deliveryInstructions: form.deliveryInstructions.trim(),
  });

  const paymentPayload = () => ({
    beneficiaryName: form.beneficiaryName.trim(),
    phone: form.payoutPhone.trim(),
    operator: form.operator,
  });

  const saveAccount = async (): Promise<boolean> => {
    if (!form.name.trim() || form.phone.replace(/\D/g, "").length < 6) {
      setError(t("seller.error.account"));
      return false;
    }
    const result = await saveOnboardingAccount(accountPayload());
    if (!result.success) {
      setError(result.error ?? t("common.unexpectedError"));
      return false;
    }
    if (result.onboarding) hydrate(result.onboarding);
    return true;
  };

  const saveStore = async (): Promise<boolean> => {
    if (
      !form.businessName.trim() ||
      !form.legalName.trim() ||
      !form.street.trim() ||
      !form.city.trim() ||
      !form.region.trim() ||
      !form.deliveryRegions.trim()
    ) {
      setError(t("seller.error.store"));
      return false;
    }
    const result = await saveOnboardingStore(storePayload());
    if (!result.success) {
      setError(result.error ?? t("common.unexpectedError"));
      return false;
    }
    if (result.onboarding) hydrate(result.onboarding);
    return true;
  };

  const next = async () => {
    setError(null);
    setSaving(true);
    try {
      if (step === 1) {
        if (await saveAccount()) setStep(2);
      } else if (step === 2) {
        if (await saveStore()) setStep(3);
      }
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    setError(null);
    setSaving(true);
    try {
      if (!form.beneficiaryName.trim() || form.payoutPhone.replace(/\D/g, "").length < 6) {
        setError(t("seller.error.payment"));
        return;
      }
      const payment = await saveOnboardingPayment(paymentPayload());
      if (!payment.success) {
        setError(payment.error ?? t("common.unexpectedError"));
        return;
      }
      const submitted = await submitSellerOnboarding();
      if (!submitted.success || !submitted.onboarding) {
        setError(submitted.error ?? t("seller.error.submit"));
        return;
      }
      setOnboarding(submitted.onboarding);
      setPending(submitted.onboarding.status !== "approved");
      setDone(true);
      await refresh();
      toast.success(t("seller.success.title"));
    } finally {
      setSaving(false);
    }
  };

  const steps = useMemo(
    () => [
      { id: 1, label: t("seller.step.account") },
      { id: 2, label: t("seller.step.store") },
      { id: 3, label: t("seller.step.payment") },
    ],
    [t],
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-3 py-10">
        <div className="h-2 w-40 animate-pulse rounded-full bg-muted" />
        <div className="mt-6 h-48 animate-pulse rounded-2xl bg-muted/60" />
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-3 py-12">
        <div className="rounded-2xl bg-muted/40 p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <span className="text-2xl">✓</span>
          </div>
          <h1 className="mt-4 text-2xl font-bold text-foreground">
            {t("seller.success.title")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {pending ? t("seller.success.pendingBody") : t("seller.success.body")}
          </p>
          <button
            type="button"
            onClick={() => router.replace("/dashboard/overview")}
            className="mt-6 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            {t("seller.success.openWorkspace")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-3 py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("seller.title")}
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            {t("seller.subtitle")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1 rounded-full bg-muted p-1">
          {(["en", "fr"] as Locale[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => changeLocale(option)}
              className={`rounded-full px-3 py-1 text-xs font-semibold uppercase transition ${
                locale === option
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {/* Step indicator */}
      <ol className="mt-7 flex items-center gap-2">
        {steps.map((entry, index) => {
          const active = step === entry.id;
          const complete = step > entry.id;
          return (
            <li key={entry.id} className="flex flex-1 items-center gap-2 last:flex-none">
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                    active || complete
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {complete ? "✓" : entry.id}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    active ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {entry.label}
                </span>
              </div>
              {index < steps.length - 1 && (
                <span className="mx-1 h-px flex-1 bg-border" aria-hidden />
              )}
            </li>
          );
        })}
      </ol>

      <p className="mt-5 text-sm text-muted-foreground">
        {step === 1
          ? t("seller.step.accountHint")
          : step === 2
            ? t("seller.step.storeHint")
            : t("seller.step.paymentHint")}
      </p>

      {error && (
        <div className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="mt-4">
        {step === 1 && (
          <div className={SECTION}>
            <label className="block">
              <span className={LABEL}>{t("seller.account.fullName")}</span>
              <input
                className={INPUT}
                value={form.name}
                onChange={(event) => setForm(field(form, "name", event.target.value))}
                autoComplete="name"
              />
            </label>
            <div>
              <span className={LABEL}>{t("seller.account.phone")}</span>
              <div className="flex gap-2">
                <input
                  className={`${INPUT} w-24`}
                  value={form.countryCode}
                  onChange={(event) =>
                    setForm(field(form, "countryCode", event.target.value))
                  }
                  inputMode="tel"
                />
                <input
                  className={INPUT}
                  value={form.phone}
                  onChange={(event) => setForm(field(form, "phone", event.target.value))}
                  placeholder="6XXXXXXXX"
                  inputMode="tel"
                  autoComplete="tel"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("seller.account.phoneHint")}
              </p>
            </div>
            <label className="block">
              <span className={LABEL}>{t("seller.account.email")}</span>
              <input
                className={`${INPUT} opacity-70`}
                value={form.storeEmail || onboarding?.user.email || ""}
                readOnly
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {t("seller.account.emailHint")}
              </p>
            </label>
            <label className="block">
              <span className={LABEL}>{t("seller.account.language")}</span>
              <select
                className={INPUT}
                value={locale}
                onChange={(event) => changeLocale(event.target.value as Locale)}
              >
                <option value="en">{t("common.english")}</option>
                <option value="fr">{t("common.french")}</option>
              </select>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("seller.account.languageHint")}
              </p>
            </label>
          </div>
        )}

        {step === 2 && (
          <div className={SECTION}>
            <label className="block">
              <span className={LABEL}>{t("seller.store.businessName")}</span>
              <input
                className={INPUT}
                value={form.businessName}
                onChange={(event) =>
                  setForm(field(form, "businessName", event.target.value))
                }
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {t("seller.store.businessNameHint")}
              </p>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>{t("seller.store.legalName")}</span>
                <input
                  className={INPUT}
                  value={form.legalName}
                  onChange={(event) =>
                    setForm(field(form, "legalName", event.target.value))
                  }
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("seller.store.storePhone")}</span>
                <input
                  className={INPUT}
                  value={form.storePhone}
                  onChange={(event) =>
                    setForm(field(form, "storePhone", event.target.value))
                  }
                  inputMode="tel"
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("seller.store.storeEmail")}</span>
                <input
                  className={INPUT}
                  value={form.storeEmail}
                  onChange={(event) =>
                    setForm(field(form, "storeEmail", event.target.value))
                  }
                  inputMode="email"
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("seller.store.website")}</span>
                <input
                  className={INPUT}
                  value={form.website}
                  onChange={(event) =>
                    setForm(field(form, "website", event.target.value))
                  }
                  placeholder="https://"
                />
              </label>
            </div>
            <label className="block">
              <span className={LABEL}>{t("seller.store.registrationNumber")}</span>
              <input
                className={INPUT}
                value={form.registrationNumber}
                onChange={(event) =>
                  setForm(field(form, "registrationNumber", event.target.value))
                }
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className={LABEL}>{t("seller.store.pickupStreet")}</span>
                <input
                  className={INPUT}
                  value={form.street}
                  onChange={(event) => setForm(field(form, "street", event.target.value))}
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("seller.store.pickupCity")}</span>
                <input
                  className={INPUT}
                  value={form.city}
                  onChange={(event) => setForm(field(form, "city", event.target.value))}
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("seller.store.pickupRegion")}</span>
                <input
                  className={INPUT}
                  value={form.region}
                  onChange={(event) => setForm(field(form, "region", event.target.value))}
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("seller.store.pickupCountry")}</span>
                <input
                  className={INPUT}
                  value={form.country}
                  maxLength={2}
                  onChange={(event) =>
                    setForm(field(form, "country", event.target.value.toUpperCase()))
                  }
                />
              </label>
            </div>
            <label className="block">
              <span className={LABEL}>{t("seller.store.deliveryRegions")}</span>
              <input
                className={INPUT}
                value={form.deliveryRegions}
                onChange={(event) =>
                  setForm(field(form, "deliveryRegions", event.target.value))
                }
                placeholder="Douala, Yaoundé"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {t("seller.store.deliveryRegionsHint")}
              </p>
            </label>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className={LABEL}>{t("seller.store.deliveryFee")}</span>
                <input
                  className={INPUT}
                  type="number"
                  min={0}
                  value={form.deliveryFee}
                  onChange={(event) =>
                    setForm(field(form, "deliveryFee", event.target.value))
                  }
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("seller.store.freeDeliveryThreshold")}</span>
                <input
                  className={INPUT}
                  type="number"
                  min={0}
                  value={form.freeDeliveryThreshold}
                  onChange={(event) =>
                    setForm(field(form, "freeDeliveryThreshold", event.target.value))
                  }
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("seller.store.estimatedDays")}</span>
                <input
                  className={INPUT}
                  type="number"
                  min={1}
                  max={90}
                  value={form.estimatedDeliveryDays}
                  onChange={(event) =>
                    setForm(field(form, "estimatedDeliveryDays", event.target.value))
                  }
                />
              </label>
            </div>
            <label className="block">
              <span className={LABEL}>{t("seller.store.deliveryInstructions")}</span>
              <textarea
                className={`${INPUT} min-h-[84px] resize-y`}
                value={form.deliveryInstructions}
                onChange={(event) =>
                  setForm(field(form, "deliveryInstructions", event.target.value))
                }
              />
            </label>
          </div>
        )}

        {step === 3 && (
          <div className={SECTION}>
            <label className="block">
              <span className={LABEL}>{t("seller.payment.beneficiaryName")}</span>
              <input
                className={INPUT}
                value={form.beneficiaryName}
                onChange={(event) =>
                  setForm(field(form, "beneficiaryName", event.target.value))
                }
              />
            </label>
            <label className="block">
              <span className={LABEL}>{t("seller.payment.phone")}</span>
              <input
                className={INPUT}
                value={form.payoutPhone}
                onChange={(event) =>
                  setForm(field(form, "payoutPhone", event.target.value))
                }
                inputMode="tel"
                placeholder="+237 6XX XX XX XX"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {t("seller.payment.phoneHint")}
              </p>
            </label>
            <label className="block">
              <span className={LABEL}>{t("seller.payment.operator")}</span>
              <select
                className={INPUT}
                value={form.operator}
                onChange={(event) => setForm(field(form, "operator", event.target.value))}
              >
                {OPERATORS.map((operator) => (
                  <option key={operator.value} value={operator.value}>
                    {t(operator.key)}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-muted-foreground">{t("seller.payment.note")}</p>

            <div className="mt-2 rounded-xl bg-background/70 p-4">
              <h2 className="text-sm font-semibold text-foreground">
                {t("seller.review.title")}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("seller.review.body")}
              </p>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">
                    {t("seller.account.fullName")}
                  </dt>
                  <dd className="font-medium text-foreground">{form.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    {t("seller.store.businessName")}
                  </dt>
                  <dd className="font-medium text-foreground">{form.businessName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    {t("seller.store.deliveryRegions")}
                  </dt>
                  <dd className="font-medium text-foreground">{form.deliveryRegions}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    {t("seller.payment.operator")}
                  </dt>
                  <dd className="font-medium text-foreground">
                    {t(
                      OPERATORS.find((entry) => entry.value === form.operator)?.key ??
                        "seller.payment.operator.mtn",
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={step === 1 || saving}
          onClick={() => {
            setError(null);
            setStep((current) => (current === 3 ? 2 : 1));
          }}
          className="rounded-xl px-4 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t("common.back")}
        </button>

        {step < 3 ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void next()}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? t("common.saving") : t("common.continue")}
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void submit()}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? t("seller.submitting") : t("seller.submit")}
          </button>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        {t("support.sellerHint")}
      </p>
    </div>
  );
}
