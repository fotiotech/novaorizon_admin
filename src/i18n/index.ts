// Small runtime for the shared EN/FR message bundles.
import { LOCALES, messages, type Locale } from "./messages.generated";

export { LOCALES, messages };
export type { Locale };

export const DEFAULT_LOCALE: Locale = "en";

export function normalizeLocale(value: unknown): Locale {
  const locale = String(value ?? "").trim().toLowerCase().slice(0, 2);
  return (LOCALES as readonly string[]).includes(locale)
    ? (locale as Locale)
    : DEFAULT_LOCALE;
}

export function translate(
  locale: Locale,
  key: string,
  fallback?: string,
): string {
  return messages[locale]?.[key] ?? messages.en[key] ?? fallback ?? key;
}