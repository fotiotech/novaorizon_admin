import { NextResponse, type NextRequest } from "next/server";

const ADMIN_SESSION_COOKIE = "session_admin";

function sharedCookieDomains(request: NextRequest): Array<string | undefined> {
  const domains = new Set<string | undefined>([undefined]);
  const configured = process.env.COOKIE_DOMAIN?.trim().replace(/^\.+/, "");
  if (configured) domains.add(`.${configured}`);

  const hostname = request.nextUrl.hostname.toLowerCase();
  if (hostname === "novaorizon.com" || hostname.endsWith(".novaorizon.com")) {
    domains.add(".novaorizon.com");
  }
  return [...domains];
}

export async function POST(request: NextRequest) {
  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  for (const domain of sharedCookieDomains(request)) {
    const attributes = [
      `${ADMIN_SESSION_COOKIE}=`,
      "Path=/",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      "Max-Age=0",
      "HttpOnly",
      "SameSite=Lax",
    ];
    if (request.nextUrl.protocol === "https:") attributes.push("Secure");
    if (domain && /^[a-z0-9.-]+$/i.test(domain)) attributes.push(`Domain=${domain}`);
    response.headers.append("Set-Cookie", attributes.join("; "));
  }
  return response;
}
