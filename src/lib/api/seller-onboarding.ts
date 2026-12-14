// lib/api/seller-onboarding.ts
import api from "@/lib/api";
import { isAxiosError } from "axios";

/** Clean self-serve seller onboarding — /api/sellers/onboarding. */

export type OnboardingLocale = "en" | "fr";

export interface OnboardingPhone {
  countryCode: string;
  number: string;
}

export interface OnboardingPayoutDetails {
  beneficiaryName: string;
  phone: string;
  operator: string;
}

export interface OnboardingStore {
  _id: string;
  businessName: string;
  legalName: string;
  email: string;
  phone: string;
  website: string;
  registrationNumber: string;
  pickupAddress: {
    street: string;
    city: string;
    region: string;
    country: string;
  };
  deliveryRegions: string[];
  deliveryFee: number;
  freeDeliveryThreshold: number | null;
  estimatedDeliveryDays: number;
  deliveryInstructions: string;
  payoutDetails: OnboardingPayoutDetails;
  status: string;
}

export interface SellerOnboarding {
  user: {
    _id: string;
    name: string | null;
    email: string | null;
    phone: OnboardingPhone;
    role: string;
    language: string;
  };
  store: OnboardingStore | null;
  steps: {
    accountComplete: boolean;
    storeComplete: boolean;
    paymentComplete: boolean;
    currentStep: number;
  };
  currentStep: number;
  status: string;
  completed: boolean;
  supportedLanguages: string[];
}

export interface OnboardingResult {
  success: boolean;
  onboarding?: SellerOnboarding;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

export interface StoreInput {
  businessName: string;
  legalName: string;
  phone: string;
  email: string;
  website?: string;
  registrationNumber?: string;
  pickupAddress: {
    street: string;
    city: string;
    region: string;
    country: string;
  };
  deliveryRegions: string[];
  deliveryFee: number;
  freeDeliveryThreshold: number | null;
  estimatedDeliveryDays: number;
  deliveryInstructions?: string;
}

function toResult(err: unknown, fallback: string): OnboardingResult {
  if (isAxiosError(err)) {
    const data = err.response?.data as
      | {
          error?: string;
          message?: string;
          fieldErrors?: Record<string, string[]>;
          errors?: Record<string, string[]>;
        }
      | undefined;
    const fieldErrors = data?.fieldErrors ?? data?.errors;
    const firstFieldError = fieldErrors
      ? Object.values(fieldErrors).flat()[0]
      : undefined;
    return {
      success: false,
      error: firstFieldError || data?.error || data?.message || fallback,
      fieldErrors,
    };
  }
  return { success: false, error: err instanceof Error ? err.message : fallback };
}

export async function getSellerOnboarding(): Promise<OnboardingResult> {
  try {
    const res = await api.get<{ data: SellerOnboarding }>(
      "/sellers/onboarding",
    );
    return { success: true, onboarding: res.data?.data };
  } catch (err) {
    return toResult(err, "Could not load your seller setup.");
  }
}

export async function saveOnboardingAccount(input: {
  name: string;
  phone: OnboardingPhone;
  language: string;
}): Promise<OnboardingResult> {
  try {
    const res = await api.patch<{ data: SellerOnboarding }>(
      "/sellers/onboarding/account",
      input,
    );
    return { success: true, onboarding: res.data?.data };
  } catch (err) {
    return toResult(err, "Could not save your account details.");
  }
}

export async function saveOnboardingStore(
  input: StoreInput,
): Promise<OnboardingResult> {
  try {
    const res = await api.patch<{ data: SellerOnboarding }>(
      "/sellers/onboarding/store",
      input,
    );
    return { success: true, onboarding: res.data?.data };
  } catch (err) {
    return toResult(err, "Could not save your store details.");
  }
}

export async function saveOnboardingPayment(input: {
  beneficiaryName: string;
  phone: string;
  operator: string;
}): Promise<OnboardingResult> {
  try {
    const res = await api.patch<{ data: SellerOnboarding }>(
      "/sellers/onboarding/payment",
      input,
    );
    return { success: true, onboarding: res.data?.data };
  } catch (err) {
    return toResult(err, "Could not save your payout details.");
  }
}

export async function submitSellerOnboarding(): Promise<OnboardingResult> {
  try {
    const res = await api.post<{ data: SellerOnboarding }>(
      "/sellers/onboarding/submit",
    );
    return { success: true, onboarding: res.data?.data };
  } catch (err) {
    return toResult(err, "Could not submit your application.");
  }
}

/** Persist the preferred UI language on the signed-in user. */
export async function savePreferredLanguage(language: string): Promise<void> {
  try {
    await api.patch("/users/me", { preferences: { language } });
  } catch {
    // Non-fatal: the language still applies to this wizard session.
  }
}
