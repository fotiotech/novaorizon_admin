import axios from "axios";
import { PLATFORM_STORE_CONTEXT, SELLER_STORE_STORAGE_KEY } from "@/lib/store-context";

export const api = axios.create({
  baseURL: `${process.env.NEXT_PUBLIC_SERVER_URL}/api`,
  // Critical for cookies: tells the browser to include them on every
  // cross-origin request. Backend has `credentials: true` on CORS.
  withCredentials: true,
  timeout: 20_000,
  headers: {
    "Content-Type": "application/json",
    // Tells the API which session cookie this app owns (admin vs storefront).
    "x-auth-audience": "admin",
  },
});

api.interceptors.request.use((config) => {
  const url = config.url ?? "";
  const usesStoreWorkspace =
    url.includes("/sellers/me") ||
    url.startsWith("/collections") ||
    url.startsWith("/promotions") ||
    url.startsWith("/blocks") ||
    url.startsWith("/upload/s3");
  if (typeof window !== "undefined" && usesStoreWorkspace) {
    const storeId = window.localStorage.getItem(SELLER_STORE_STORAGE_KEY);
    if (storeId && storeId !== PLATFORM_STORE_CONTEXT) config.headers.set("x-seller-store-id", storeId);
  }
  return config;
});

/**
 * No token interceptor needed — the session cookie travels automatically.
 * Adding an `Authorization: Bearer` header here would be redundant AND
 * less secure (localStorage theft risk we just moved away from).
 *
 * If you ever need to support an API-token-mode (mobile app, CLI), that
 * client lives in a separate module with its own token storage.
 */
export default api;
