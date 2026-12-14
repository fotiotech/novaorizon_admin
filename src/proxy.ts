import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify, type JWTPayload } from "jose";

const SESSION_COOKIE = "session_admin";

/**
 * Paths that render without any authentication check.
 * Seller registration is public; it creates a seller account with an initial
 * draft store. Staff roles are managed by an existing administrator.
 */
const PUBLIC_PATHS = [
  "/auth/login",
  "/auth/sign_up",
  "/auth/error",
  "/auth/unauthorized",
  "/auth/logout",
  "/auth/verify",
  "/auth/reset-password",
];

type AppRole = "customer" | "seller" | "admin" | "support";

const SELLER_SHARED_ROUTES = new Set([
  "/",
  "/dashboard/overview",
  "/catalog/products",
  "/orders/orders",
]);

const SELLER_SHARED_PREFIXES = [
  "/catalog/collections",
  "/marketing/promotions",
  "/channels/store/content/placements",
];

interface SessionClaims extends JWTPayload {
  sub: string;
  role: AppRole;
  email?: string | null;
  name?: string | null;
  image?: string | null;
}

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      "JWT_SECRET is not set in the admin app's environment. " +
        "It must match server/.env's JWT_SECRET.",
    );
  }
  return new TextEncoder().encode(secret);
}

async function verifyToken(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || typeof payload.role !== "string") {
      return null;
    }
    return payload as SessionClaims;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*         Next.js 15.5+: export `proxy`, not `middleware`             */
/* ------------------------------------------------------------------ */

export default async function proxy(request: NextRequest) {
  // Server actions POST to page URLs. Preserve the original guard so
  // rewrites below can't turn the action's JSON response into the HTML
  // of `/auth/unauthorized`.
  if (request.headers.get("next-action")) {
    return NextResponse.next();
  }

  const { nextUrl } = request;
  const pathname = nextUrl.pathname;

  // Placements were renamed from "blocks"; keep old links working.
  if (pathname.startsWith("/channels/store/content/blocks")) {
    const url = nextUrl.clone();
    url.pathname = pathname.replace(
      "/channels/store/content/blocks",
      "/channels/store/content/placements",
    );
    return NextResponse.redirect(url);
  }
  if (pathname === "/seller/storefront") {
    const url = nextUrl.clone();
    url.pathname = "/channels/store/content/placements";
    return NextResponse.redirect(url);
  }
  const cookie = request.cookies.get(SESSION_COOKIE);

  console.log(
    "[proxy]",
    request.method,
    pathname,
    "| cookie:",
    cookie ? "present (" + cookie.value.slice(0, 20) + "…)" : "absent",
  );

  if (request.headers.get("next-action")) {
    console.log("[proxy] next-action → bypass");
    return NextResponse.next();
  }

  // A signed-in admin should not sit on the login page.
  if (pathname === "/auth/login" && cookie) {
    const claims = await verifyToken(cookie.value);
    if (claims?.role === "admin") {
      const requested = nextUrl.searchParams.get("callbackUrl") || "/";
      const target =
        requested.startsWith("/") && !requested.startsWith("//")
          ? requested
          : "/";
      console.log("[proxy] already signed in → redirect", target);
      return NextResponse.redirect(new URL(target, nextUrl.origin));
    }
  }

  if (isPublic(pathname)) {
    console.log("[proxy] public path → allow");
    return NextResponse.next();
  }

  if (cookie) {
    try {
      const { payload } = await jwtVerify(cookie.value, getSecret(), {
        algorithms: ["HS256"],
      });
      console.log("[proxy] verified OK:", {
        sub: payload.sub,
        role: payload.role,
      });
    } catch (err: any) {
      console.log("[proxy] verify FAILED:", err?.message ?? err);
    }
  } else {
    console.log("[proxy] no cookie → will redirect to /auth/login");
  }

  if (isPublic(pathname)) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const claims = token ? await verifyToken(token) : null;

  if (!claims) {
    const loginUrl = new URL("/auth/login", nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", pathname + nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  // Account profile pages belong to the signed-in user, regardless of
  // whether the account is a platform admin, seller, customer, or support.
  // Keep profile sub-pages (addresses and payment methods) under the same
  // shared access rule.
  if (
    pathname === "/profile" ||
    pathname.startsWith("/profile/") ||
    pathname === "/settings/notifications" ||
    pathname.startsWith("/settings/notifications/")
  ) {
    return NextResponse.next();
  }

  if (claims.role === "seller") {
    if (
      SELLER_SHARED_ROUTES.has(pathname) ||
      pathname === "/catalog/products/new" ||
      pathname.startsWith("/catalog/products/edit/") ||
      pathname.startsWith("/catalog/products/list/") ||
      pathname.startsWith("/catalog/products/request-edit/") ||
      SELLER_SHARED_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
      pathname === "/seller" ||
      pathname.startsWith("/seller/")
    ) {
      return NextResponse.next();
    }
    return NextResponse.rewrite(new URL("/auth/unauthorized", nextUrl.origin));
  }

  if (claims.role === "customer") {
    if (pathname === "/seller/apply") return NextResponse.next();
    return NextResponse.redirect(new URL("/seller/apply", nextUrl.origin));
  }

  if (claims.role !== "admin") {
    return NextResponse.rewrite(new URL("/auth/unauthorized", nextUrl.origin));
  }

  // Shared store views live at the same route for admins and sellers. Keep
  // compatibility redirects for older seller-only paths while preserving the
  // store-specific shipping, payout, and setup routes.
  const sharedRoute = pathname === "/seller"
    ? "/dashboard/overview"
    : pathname === "/seller/catalog"
      ? "/catalog/products"
      : pathname === "/seller/orders"
        ? "/orders/orders"
        : pathname === "/seller/catalog/products/new"
          ? "/catalog/products/new"
          : pathname.startsWith("/seller/catalog/products/list/")
            ? pathname.replace("/seller/catalog/products/list/", "/catalog/products/list/")
            : null;
  if (sharedRoute) {
    const redirectUrl = new URL(sharedRoute, nextUrl.origin);
    redirectUrl.search = nextUrl.search;
    return NextResponse.redirect(redirectUrl);
  }
  if (
    pathname.startsWith("/seller/") &&
    !["/seller/apply", "/seller/shipping", "/seller/payments"].includes(pathname)
  ) {
    return NextResponse.rewrite(new URL("/auth/unauthorized", nextUrl.origin));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)",
  ],
};
