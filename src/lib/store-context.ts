export const SELLER_STORE_STORAGE_KEY = "novaorizon.activeSellerStoreId";
export const PLATFORM_STORE_CONTEXT = "__platform__";

export function getSelectedSellerStoreId(): string | null {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(SELLER_STORE_STORAGE_KEY);
  return value && value !== PLATFORM_STORE_CONTEXT ? value : null;
}

export function isPlatformStoreContext(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(SELLER_STORE_STORAGE_KEY) === PLATFORM_STORE_CONTEXT;
}

export function setPlatformStoreContext(): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SELLER_STORE_STORAGE_KEY, PLATFORM_STORE_CONTEXT);
}
