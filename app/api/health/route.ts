/**
 * GET /api/health
 * Health-check endpoint pro Docker, load balancer a monitoring.
 * Veřejný – nevyžaduje přihlášení.
 *
 * Kontroluje:
 *  - Živost serveru (liveness)
 *  - Dostupnost databáze (readiness)
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

const START_TIME = Date.now();

export async function GET(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") ?? "health";
  const start = Date.now();

  // ─── DB ping ───────────────────────────────────────────────
  let dbStatus: "ok" | "error" = "ok";
  let dbLatencyMs: number | null = null;

  try {
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - dbStart;
  } catch (err) {
    dbStatus = "error";
    logger.error("Health check: DB nedostupná", { err, requestId });
  }

  const status    = dbStatus === "ok" ? "healthy" : "degraded";
  const httpCode  = dbStatus === "ok" ? 200 : 503;
  const uptimeSec = Math.floor((Date.now() - START_TIME) / 1000);

  const body = {
    status,
    timestamp:    new Date().toISOString(),
    uptimeSeconds: uptimeSec,
    version:      process.env.npm_package_version ?? "0.1.0",
    environment:  process.env.NODE_ENV ?? "unknown",
    checks: {
      database: {
        status:    dbStatus,
        latencyMs: dbLatencyMs,
      },
      server: {
        status:         "ok",
        responseTimeMs: Date.now() - start,
      },
    },
  };

  return NextResponse.json(body, {
    status: httpCode,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Request-ID":  requestId,
    },
  });
}
