import { NextRequest, NextResponse } from "next/server";
import { login } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";
import { handleApiError, getRequestId } from "@/lib/errors";
import { rateLimiter } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);

  // Rate limiting: max 5 pokusů za 15 minut per IP
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? req.headers.get("x-real-ip")
    ?? "unknown";

  const { limited, remaining, resetInMs } = rateLimiter.check(`login:${ip}`, {
    maxRequests: 5,
    windowMs: 15 * 60 * 1000, // 15 minut
  });

  if (limited) {
    logger.warn("Příliš mnoho přihlašovacích pokusů", { ip, requestId });
    return NextResponse.json(
      { error: "Příliš mnoho pokusů o přihlášení. Zkuste to za 15 minut.", code: "RATE_LIMITED" },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(resetInMs / 1000)),
          "X-RateLimit-Remaining": "0",
          "X-Request-ID": requestId,
        },
      }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));

    // Zod validace
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return handleApiError(parsed.error, requestId);
    }

    const { email, password } = parsed.data;
    const result = await login(email, password);

    if ("error" in result) {
      // Použijeme generickou zprávu (prevence user enumeration)
      logger.info("Neúspěšné přihlášení", { email, requestId });
      return NextResponse.json(
        { error: "Neplatný email nebo heslo", code: "INVALID_CREDENTIALS" },
        {
          status: 401,
          headers: {
            "X-RateLimit-Remaining": String(remaining),
            "X-Request-ID": requestId,
          },
        }
      );
    }

    logger.info("Úspěšné přihlášení", { userId: result.user.id, requestId });

    const response = NextResponse.json(
      { user: result.user },
      {
        status: 200,
        headers: {
          "X-RateLimit-Remaining": String(remaining),
          "X-Request-ID": requestId,
        },
      }
    );

    response.cookies.set("rf_session", result.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 dní
      path: "/",
    });

    return response;

  } catch (err) {
    return handleApiError(err, requestId);
  }
}
