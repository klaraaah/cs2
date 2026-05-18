/**
 * POST /api/demos/:id/process
 *
 * Spustí nebo restartuje zpracování dema.
 * Používá BullMQ frontu (ne fire-and-forget).
 *
 * Použití:
 *  - Ruční re-parse po chybě
 *  - Spuštění parsování pro dema nahrána přes starý flow
 *
 * Preferovaný flow pro nové dema: upload přes /api/demos/upload
 * → automaticky zařadí do fronty.
 */

import { type NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueueDemoParse } from "@/lib/queue/queue";
import { demoFileExists } from "@/lib/storage/local";
import { handleApiError, NotFoundError, getRequestId } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { DemoStatus } from "@prisma/client";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const requestId = getRequestId(request);

  try {
    // ── Autentifikace ─────────────────────────────────────────────
    const token   = request.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json(
        { error: "Nepřihlášen", code: "UNAUTHORIZED" },
        { status: 401, headers: { "X-Request-ID": requestId } }
      );
    }

    // ── Načtení dema ─────────────────────────────────────────────
    const demo = await prisma.demo.findFirst({
      where:   { id: params.id, deletedAt: null },
      include: { team: { select: { organizationId: true } } },
    });

    if (!demo) throw new NotFoundError("Demo");

    // ── Ownership check ──────────────────────────────────────────
    if (demo.team.organizationId !== session.organizationId) {
      return NextResponse.json(
        { error: "Přístup odepřen", code: "FORBIDDEN" },
        { status: 403, headers: { "X-Request-ID": requestId } }
      );
    }

    // ── Kontrola stavu ────────────────────────────────────────────
    const activeStatuses: DemoStatus[] = [DemoStatus.QUEUED, DemoStatus.PARSING, DemoStatus.ANALYZING];
    if (activeStatuses.includes(demo.status as DemoStatus)) {
      return NextResponse.json(
        { error: "Demo se právě zpracovává.", code: "ALREADY_PROCESSING", status: demo.status },
        { status: 409, headers: { "X-Request-ID": requestId } }
      );
    }

    // ── Ověření existence souboru ─────────────────────────────────
    const fileExists = await demoFileExists(params.id);
    if (!fileExists) {
      return NextResponse.json(
        {
          error: "Demo soubor nenalezen na disku. Nahrajte demo znovu.",
          code:  "FILE_NOT_FOUND",
        },
        { status: 404, headers: { "X-Request-ID": requestId } }
      );
    }

    // ── Aktualizace stavu a zařazení do fronty ────────────────────
    await prisma.demo.update({
      where: { id: params.id },
      data:  { status: DemoStatus.QUEUED },
    });

    let jobId: string | null = null;
    try {
      jobId = await enqueueDemoParse({
        demoId:     params.id,
        teamId:     demo.teamId,
        userId:     session.id,
        mapName:    demo.mapName,
        matchType:  demo.matchType,
        sourceType: "upload",
      });
    } catch (queueErr) {
      // Fronta offline – stav QUEUED zůstane, worker ho zpracuje po obnovení
      logger.warn("BullMQ fronta nedostupná při re-parse", {
        demoId: params.id,
        err:    queueErr,
        requestId,
      });
    }

    logger.info("Demo re-parse spuštěn", {
      demoId:    params.id,
      jobId,
      userId:    session.id,
      requestId,
    });

    return NextResponse.json(
      {
        message: "Parsování bylo spuštěno",
        demoId:  params.id,
        jobId,
        status:  "queued",
      },
      { headers: { "X-Request-ID": requestId } }
    );

  } catch (err) {
    return handleApiError(err, requestId);
  }
}
