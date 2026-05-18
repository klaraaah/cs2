/**
 * Next.js Edge Middleware
 * Centrální auth guard – spouští se před každým requestem.
 *
 * Odpovědnosti:
 *  1. Ověření JWT tokenu ze session cookie (edge-compatible jose)
 *  2. Přidání X-Request-ID a X-User-Id do request hlaviček
 *  3. Přidání security hlaviček do response
 *  4. Přesměrování nepřihlášených uživatelů na /login
 */

import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { v4 as uuidv4 } from "uuid";

// ─── Konfigurace ──────────────────────────────────────────────

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "roundforge-dev-tajny-klic-zmenit-v-produkci"
);

// Cesty, které NEVYŽADUJÍ přihlášení
const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/register",
  "/api/health",
  "/_next",
  "/favicon.ico",
];

// Cesty, kde přihlášený uživatel nemá co dělat (přesměrovat na dashboard)
const AUTH_ONLY_PATHS = ["/login", "/register"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/") || pathname.startsWith("/_next")
  );
}

// ─── Security response hlavičky ───────────────────────────────

function applySecurityHeaders(response: NextResponse): NextResponse {
  // Zabraňuje clickjackingu
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  // Zabraňuje MIME-type sniffingu
  response.headers.set("X-Content-Type-Options", "nosniff");
  // Referrer policy
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // Zakáže nebezpečné Browser APIs
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), interest-cohort=()"
  );
  // DNS prefetch
  response.headers.set("X-DNS-Prefetch-Control", "on");
  return response;
}

// ─── Middleware handler ────────────────────────────────────────

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Generujeme unikátní ID pro každý request (korelace logů)
  const requestId = uuidv4();

  // Veřejné cesty – přidat jen request ID a security headers
  if (isPublic(pathname)) {
    const response = NextResponse.next({
      request: {
        headers: new Headers({
          ...Object.fromEntries(request.headers.entries()),
          "x-request-id": requestId,
        }),
      },
    });
    response.headers.set("X-Request-ID", requestId);
    return applySecurityHeaders(response);
  }

  // Ověření JWT
  const token = request.cookies.get("rf_session")?.value;

  if (!token) {
    // API route → vrátit 401
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Nepřihlášen", code: "UNAUTHORIZED" },
        {
          status: 401,
          headers: {
            "X-Request-ID": requestId,
            "X-Content-Type-Options": "nosniff",
          },
        }
      );
    }
    // Stránka → přesměrovat na login
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Verify token
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);

    // Přidáme user info do hlaviček pro downstream handlers
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-request-id", requestId);
    requestHeaders.set("x-user-id", payload.id as string);
    requestHeaders.set("x-user-role", payload.role as string);
    requestHeaders.set("x-org-id", payload.organizationId as string);

    // Přihlášený uživatel se snaží dostat na /login → přesměrovat na dema
    if (AUTH_ONLY_PATHS.includes(pathname)) {
      return NextResponse.redirect(new URL("/demo", request.url));
    }

    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("X-Request-ID", requestId);
    return applySecurityHeaders(response);

  } catch (err) {
    // Neplatný nebo expirovaný token
    const response = pathname.startsWith("/api/")
      ? NextResponse.json(
          { error: "Neplatná nebo expirovaná session", code: "TOKEN_INVALID" },
          { status: 401, headers: { "X-Request-ID": requestId } }
        )
      : NextResponse.redirect(new URL("/login", request.url));

    // Smazat neplatnou cookie
    response.cookies.delete("rf_session");
    return applySecurityHeaders(response);
  }
}

// ─── Matcher ──────────────────────────────────────────────────

export const config = {
  matcher: [
    // Všechny cesty kromě statických Next.js assetů
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
