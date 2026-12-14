"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import api from "@/lib/api";
import { createMySellerStore, setSelectedSellerStoreId } from "@/lib/api/seller";
import { useAuth } from "@/hooks/useAuth";

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-700 dark:text-white";

export default function SignupPage() {
  const router = useRouter();
  const { user, loading: authLoading, refresh } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [countryCode, setCountryCode] = useState("+237");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      let store: { _id?: string } | undefined;
      if (user) {
        store = await createMySellerStore(businessName.trim());
        await refresh();
      } else {
        const phoneDigits = phone.replace(/\D/g, "");
        if (phoneDigits.length < 6 || phoneDigits.length > 15) {
          throw new Error("Enter a valid phone number.");
        }
        const response = await api.post("/auth/signup", {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          businessName: businessName.trim(),
          phone: {
            countryCode: countryCode.trim() || "+237",
            number: phone.trim(),
          },
        });
        store = response.data?.data?.store;
        await refresh();
      }

      const storeId = store?._id?.toString();
      if (!storeId) {
        throw new Error(
          "Your account was created, but the store could not be opened. Sign in to continue.",
        );
      }
      setSelectedSellerStoreId(storeId);
      router.replace(`/seller/apply?storeId=${encodeURIComponent(storeId)}`);
    } catch (err: any) {
      const body = err?.response?.data;
      const fieldErrors = body?.fieldErrors;
      setError(
        body?.error ||
          Object.values(fieldErrors ?? {}).flat().join(" ") ||
          err?.message ||
          "We could not create your seller account. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-lg py-24 text-center text-sm text-gray-500">
        Loading your account…
      </div>
    );
  }

  if (user?.role === "support") {
    return (
      <main className="mx-auto max-w-lg px-5 py-16">
        <section className="rounded-2xl border border-gray-200 bg-white p-7 shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <h1 className="text-2xl font-semibold">Create a seller account</h1>
          <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
            Support accounts cannot own stores. Sign in with a seller, customer,
            or admin account to continue.
          </p>
          <Link
            className="mt-6 inline-flex rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
            href="/auth/login"
          >
            Sign in with another account
          </Link>
        </section>
      </main>
    );
  }

  if (user?.role === "admin") {
    return (
      <main className="mx-auto max-w-lg px-5 py-16">
        <section className="rounded-2xl border border-gray-200 bg-white p-7 shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600">Platform account</p>
          <h1 className="mt-2 text-2xl font-semibold text-gray-900 dark:text-white">Use a seller account for your store</h1>
          <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">
            This account is reserved for platform management. Sign out and create or sign in to a seller account to manage a store. An administrator can transfer an existing store to that seller account.
          </p>
          <Link
            className="mt-6 inline-flex rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
            href="/sellers/stores"
          >
            Manage seller stores
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-5 py-12 sm:py-16">
      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600">
          Sell on Novaorizon
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-gray-900 dark:text-white">
          {user ? "Create a store" : "Create your seller account"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-300">
          {user
            ? `You’re signed in as ${user.email}. Create a store, then complete its business and delivery details.`
            : "Create your account and name your first store. Next you will add your store and payment details."}
        </p>

        <form onSubmit={submit} className="mt-7 space-y-4">
          {!user && (
            <>
              <label className="block space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                Full name
                <input
                  className={inputClass}
                  autoComplete="name"
                  required
                  minLength={3}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="block space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                Email
                <input
                  className={inputClass}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <div className="space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                <span>Phone number</span>
                <div className="flex gap-2">
                  <input
                    className={`${inputClass} w-24`}
                    inputMode="tel"
                    autoComplete="tel-country-code"
                    aria-label="Country code"
                    value={countryCode}
                    onChange={(event) => setCountryCode(event.target.value)}
                  />
                  <input
                    className={inputClass}
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder="6XX XXX XXX"
                    required
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </div>
                <span className="block text-xs font-normal text-gray-500">
                  Used for account and payout confirmations. Store and payment
                  details are completed next.
                </span>
              </div>
              <label className="block space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                Password
                <input
                  className={inputClass}
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <span className="block text-xs font-normal text-gray-500">
                  Use a letter, a number, and a special character.
                </span>
              </label>
            </>
          )}

          <label className="block space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
            Store name
            <input
              className={inputClass}
              required
              minLength={2}
              maxLength={120}
              autoComplete="organization"
              value={businessName}
              onChange={(event) => setBusinessName(event.target.value)}
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
          >
            {saving
              ? "Creating…"
              : user
                ? "Create store and continue"
                : "Create seller account and continue"}
          </button>
        </form>

        {!user && (
          <p className="mt-6 text-center text-sm text-gray-600 dark:text-gray-300">
            Already have an account?{" "}
            <Link
              className="font-semibold text-blue-600 hover:underline"
              href="/auth/login?callbackUrl=%2Fseller%2Fapply"
            >
              Sign in to create a store
            </Link>
          </p>
        )}
      </section>
    </main>
  );
}
