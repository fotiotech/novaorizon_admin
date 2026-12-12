"use client";

import api from "@/lib/api";
import { useRouter } from "next/navigation";
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type AppRole = "customer" | "seller" | "admin" | "support";

export interface AuthUser {
  id: string;
  name: string | null;
  email: string;
  role: AppRole;
  image: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get<{ data: any }>("/auth/me");
      setUser({
        id: res.data.data._id,
        name: res.data.data.name ?? null,
        email: res.data.data.email,
        role: res.data.data.role,
        image: res.data.data.image ?? null,
      });
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<{ data: { user: AuthUser } }>("/auth/login", {
      email,
      password,
      audience: "admin",
    });
    setUser(res.data.data.user);
    return res.data.data.user;
  }, []);

  const logout = useCallback(async () => {
    // Include the audience in the body as well as the shared API header so
    // logout still targets the admin cookie if a proxy drops custom headers.
    await api.post("/auth/logout", { audience: "admin" });
    // The API normally clears the shared session cookie. Expire it once more
    // from this origin so Vercel also clears host-only cookies and cookies
    // scoped to the admin site's parent domain.
    const response = await fetch("/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Could not clear the admin session cookie");
    setUser(null);
  }, []);

  return createElement(
    AuthContext.Provider,
    {
      value: {
        user,
        loading,
        login,
        logout,
        refresh,
      },
    },
    children,
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/**
 * Route guards — drop into any page as a hook.
 *   useRequireRole("admin");         // admin only
 *   useRequireRole(["customer"]);    // customers only
 *   useRequireUser();                // any logged-in user
 */
export function useRequireRole(roles: AppRole | AppRole[]) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const allowed = Array.isArray(roles) ? roles : [roles];

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(
        `/auth/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`,
      );
      return;
    }
    if (!allowed.includes(user.role)) {
      router.replace("/auth/error?error=forbidden");
    }
  }, [user, loading, allowed, router]);

  return { user, loading };
}

export function useRequireUser() {
  return useRequireRole(["customer", "seller", "admin", "support"]);
}
