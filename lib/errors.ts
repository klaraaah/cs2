/**
 * Centrální error handling pro RoundForge AI API.
 *
 * Pravidla:
 * - Nikdy neexponovat interní stack trace nebo DB chyby klientovi
 * - Vždy použít strukturovaný JSON formát
 * - Logovat plné chyby na serveru, klientovi poslat jen user-friendly zprávy
 */

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "@/lib/logger";

// ─── Typ pro standardizovanou API chybu ──────────────────────

export interface ApiErrorResponse {
  error:   string;           // User-friendly zpráva
  code:    string;           // Strojově čitelný kód
  details?: Record<string, string[]>; // Zod validation errors
}

// ─── Vlastní chybové třídy ────────────────────────────────────

export class AppError extends Error {
  constructor(
    public readonly message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = "INTERNAL_ERROR",
    public readonly isOperational: boolean = true
  ) {
    super(message);
    this.name = "AppError";
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message = "Neplatná data požadavku") {
    super(message, 400, "VALIDATION_ERROR");
    this.name = "ValidationError";
  }
}

export class AuthError extends AppError {
  constructor(message = "Nepřihlášen nebo neplatná session") {
    super(message, 401, "UNAUTHORIZED");
    this.name = "AuthError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Přístup odepřen") {
    super(message, 403, "FORBIDDEN");
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(resource = "Zdroj") {
    super(`${resource} nenalezen`, 404, "NOT_FOUND");
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(message = "Konflikt dat") {
    super(message, 409, "CONFLICT");
    this.name = "ConflictError";
  }
}

export class RateLimitError extends AppError {
  constructor() {
    super("Příliš mnoho požadavků. Zkuste to za chvíli.", 429, "RATE_LIMITED");
    this.name = "RateLimitError";
  }
}

// ─── Centrální error handler pro API routes ───────────────────

export function handleApiError(
  err: unknown,
  requestId?: string
): NextResponse<ApiErrorResponse> {
  const headers: Record<string, string> = {};
  if (requestId) headers["X-Request-ID"] = requestId;

  // Zod validační chyba
  if (err instanceof ZodError) {
    const details: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const path = issue.path.join(".") || "root";
      if (!details[path]) details[path] = [];
      details[path].push(issue.message);
    }
    return NextResponse.json(
      {
        error:   "Neplatná data požadavku",
        code:    "VALIDATION_ERROR",
        details,
      },
      { status: 400, headers }
    );
  }

  // Aplikační chyba (operační – bezpečné odeslat zprávu klientovi)
  if (err instanceof AppError && err.isOperational) {
    if (err.statusCode >= 500) {
      logger.error("Operační chyba serveru", { err, requestId });
    }
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.statusCode, headers }
    );
  }

  // Neočekávaná chyba – logovat, ale klientovi poslat generickou zprávu
  logger.error("Neočekávaná chyba", {
    err: err instanceof Error ? { message: err.message, stack: err.stack } : err,
    requestId,
  });

  return NextResponse.json(
    {
      error: "Interní chyba serveru. Zkuste to znovu za chvíli.",
      code:  "INTERNAL_ERROR",
    },
    { status: 500, headers }
  );
}

// ─── Helper pro ruční vrácení chyby z API route ───────────────

export function apiError(
  message: string,
  status: number,
  code: string,
  requestId?: string
): NextResponse<ApiErrorResponse> {
  const headers: Record<string, string> = {};
  if (requestId) headers["X-Request-ID"] = requestId;
  return NextResponse.json({ error: message, code }, { status, headers });
}

// ─── Extrakce request ID z hlaviček ──────────────────────────

export function getRequestId(req: Request): string {
  return req.headers.get("x-request-id") ?? "unknown";
}
