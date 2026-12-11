// components/AdminTopBar.tsx
"use client";

import { Menu, Notifications, ExpandMore, Logout, PersonOutline } from "@mui/icons-material";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ToastContainer } from "react-toastify";
import Pusher from "pusher-js";
import api from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { ThemeToggle } from "./theme-toggle";
import { findNavContext } from "@/components/ui/menu-config";

interface AdminTopBarProps {
  sideBarToggle: boolean;
  screenSize: number;
  setSideBarToggle: (param: (arg: boolean) => boolean) => void;
}

type NotificationType = {
  _id: string;
  message: string;
  type?: "order" | "payment" | "promotion" | "product" | "system";
  isRead: boolean;
  timestamp: string;
};

const AdminTopBar = ({ sideBarToggle, setSideBarToggle }: AdminTopBarProps) => {
  const pathname = usePathname();
  const router = useRouter();
  const nav = useMemo(() => findNavContext(pathname), [pathname]);

  const [notifications, setNotifications] = useState<NotificationType[]>([]);
  const [titleOpen, setTitleOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const titleRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const { user, logout } = useAuth();

  /* ── Close title dropdown on outside click / Escape ─────────────── */
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (titleRef.current && !titleRef.current.contains(e.target as Node)) {
        setTitleOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
        setSignOutError("");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTitleOpen(false);
        setAccountOpen(false);
        setSignOutError("");
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    setTitleOpen(false);
    setAccountOpen(false);
    setSignOutError("");
  }, [pathname]);

  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError("");
    try {
      await logout();
      window.location.replace("/auth/login");
    } catch (error: any) {
      console.error("[AdminTopBar] Sign out failed:", error);
      setSignOutError(
        error?.response?.data?.error ||
          "Could not sign out. Check your connection and try again.",
      );
      setSigningOut(false);
    }
  };

  /* ── Notifications ──────────────────────────────────────────────────
   * Previously: axios.get("/api/notify") — a Next.js API route in the
   * NextAuth era. The Express backend exposes GET /api/notifications
   * which returns { data: { notifications, total, unreadCount, … } }.
   * Cookie is sent automatically via `api` (withCredentials: true).
   * ────────────────────────────────────────────────────────────────── */
  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get<{
        data: { notifications: NotificationType[] };
      }>("/notifications");
      setNotifications(res.data.data.notifications ?? []);
    } catch (err: any) {
      console.error(
        "[AdminTopBar] Failed to load notifications:",
        err?.response?.status,
        err?.response?.data ?? err?.message,
      );
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    // Polling fallback: Pusher is optional (needs server credentials), so the
    // bell must still refresh on its own.
    const timer = setInterval(fetchNotifications, 30_000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  /* ── Pusher — realtime admin notifications ────────────────────────
   * Env var names unified with `useLiveEvents`:
   *   NEXT_PUBLIC_PUSHER_KEY
   *   NEXT_PUBLIC_PUSHER_CLUSTER
   * Backend channel: "admin-notifications", event: "new-notification"
   * (see server/utils/notification.service.ts).
   * ──────────────────────────────────────────────────────────────── */
  useEffect(() => {
    const key =
      process.env.NEXT_PUBLIC_PUSHER_APP_KEY ??
      process.env.NEXT_PUBLIC_PUSHER_KEY;
    const cluster =
      process.env.NEXT_PUBLIC_PUSHER_APP_CLUSTER ??
      process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
    if (!key || !cluster) return;

    const pusher = new Pusher(key, { cluster, forceTLS: true });
    const channel = pusher.subscribe("admin-notifications");
    channel.bind(
      "new-notification",
      () => {
        // Broadcast carries one id, but each admin has their own document —
        // refetch instead of appending a potentially foreign id.
        void fetchNotifications();
      },
    );

    return () => {
      channel.unbind_all();
      pusher.unsubscribe("admin-notifications");
      pusher.disconnect();
    };
  }, []);

  const unreadNotifications = notifications.filter((n) => !n.isRead).length;

  const siblingCount = nav
    ? nav.siblings.filter((s) => s.href !== nav.current.href).length
    : 0;
  const hasMenu = siblingCount > 0;

  return (
    <header className="sticky top-0 z-40 flex items-center justify-between gap-2 bg-background py-2.5 pl-1 pr-3 lg:px-4">
      {/* Left: menu toggle + page title */}
      <div className="flex min-w-0 items-center gap-2">
        <div>
          <button
            title="Toggle menu"
            type="button"
            onClick={() => setSideBarToggle((v) => !v)}
            aria-expanded={sideBarToggle}
            aria-label="Toggle sidebar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <Menu sx={{ fontSize: 22 }} />
          </button>
        </div>

        {nav && (
          <div className="relative min-w-0" ref={titleRef}>
            {hasMenu ? (
              <button
                type="button"
                onClick={() => setTitleOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={titleOpen}
                className={`group -mx-2 flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 transition-colors ${
                  titleOpen ? "bg-muted/60" : "hover:bg-muted/60"
                }`}
              >
                <h1 className="truncate text-lg font-semibold text-foreground">
                  {nav.current.name}
                </h1>
                <ExpandMore
                  sx={{ fontSize: 20 }}
                  className={`shrink-0 text-muted-foreground transition-transform duration-200 ${
                    titleOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            ) : (
              <h1 className="truncate text-lg font-semibold text-foreground">
                {nav.current.name}
              </h1>
            )}

            {hasMenu && titleOpen && (
              <div
                role="menu"
                className="title-dropdown-enter absolute left-0 top-full z-[60] mt-2 w-60 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg"
              >
                <div className="border-b border-border/60 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                  {nav.current.parentName ?? nav.current.sectionTitle}
                </div>

                <ul className="max-h-72 overflow-y-auto py-1">
                  {nav.siblings.map((s) => {
                    const isCurrent = s.href === nav.current.href;
                    return (
                      <li key={s.href}>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            router.push(s.href);
                            setTitleOpen(false);
                          }}
                          aria-current={isCurrent ? "page" : undefined}
                          className={`group flex w-full items-center gap-2.5 px-3 py-2 text-left text-[15px] transition-colors ${
                            isCurrent
                              ? "bg-primary/10 text-primary"
                              : "text-foreground/80 hover:bg-muted/60 hover:text-foreground"
                          }`}
                        >
                          {s.icon && (
                            <span className="shrink-0 text-muted-foreground [&>svg]:text-lg group-hover:text-foreground">
                              {s.icon}
                            </span>
                          )}
                          <span className="min-w-0 flex-1 truncate">
                            {s.name}
                          </span>
                          {isCurrent && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right cluster: theme + notifications */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex h-10 items-center">
          <ThemeToggle />
        </div>

        <Link
          href="/settings/notifications"
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          <Notifications sx={{ fontSize: 22 }} />
          {unreadNotifications > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-semibold text-destructive-foreground">
              {unreadNotifications > 99 ? "99+" : unreadNotifications}
            </span>
          )}
          <ToastContainer position="top-right" autoClose={3000} />
        </Link>

        {user && (
          <div className="relative" ref={accountRef}>
            <button
              type="button"
              aria-label="Open account menu"
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              onClick={() => {
                setSignOutError("");
                setAccountOpen((open) => !open);
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary transition hover:bg-primary/15 focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              {(user.name?.trim()[0] || user.email[0] || "A").toUpperCase()}
            </button>
            {accountOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full z-[60] mt-2 w-64 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg"
              >
                <div className="border-b border-border/70 px-4 py-3">
                  <p className="truncate text-sm font-semibold">{user.name || "Account"}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </div>
                <Link
                  href="/profile"
                  role="menuitem"
                  onClick={() => setAccountOpen(false)}
                  className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted"
                >
                  <PersonOutline fontSize="small" />
                  Profile
                </Link>
                {signOutError && (
                  <p role="alert" className="px-4 pb-2 text-xs text-destructive">
                    {signOutError}
                  </p>
                )}
                <button
                  type="button"
                  role="menuitem"
                  disabled={signingOut}
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center gap-3 border-t border-border/70 px-4 py-3 text-left text-sm text-destructive transition-colors hover:bg-destructive/5 disabled:cursor-wait disabled:opacity-60"
                >
                  <Logout fontSize="small" />
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <style jsx>{`
        @keyframes titleDropdown {
          from {
            opacity: 0;
            transform: translateY(-6px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        .title-dropdown-enter {
          animation: titleDropdown 160ms cubic-bezier(0.22, 1, 0.36, 1) both;
          transform-origin: top left;
        }
      `}</style>
    </header>
  );
};

export default AdminTopBar;
