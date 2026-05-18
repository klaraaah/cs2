/**
 * GET /api/demos/:id/status
 *
 * Server-Sent Events (SSE) endpoint pro real-time sledování průběhu parsování.
 *
 * Událost formát:
 *  data: { status, progress, step, message, roundsDone?, roundsTotal? }
 *
 * Klient se odpojí po přijetí status "done" nebo "error".
 * Fallback: polling GET /api/demos/:id každé 3 sekundy.
 *
 * Poznámka: SSE nefunguje na Vercel Edge Functions – používejte polling.
 * Na Railway/Fly.io/VPS SSE funguje správně.
 */

import { type NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getJobStatus } from "@/lib/queue/queue";
import { getRequestId } from "@/lib/errors";

export const runtime = "nodejs";
// Zakázat Next.js caching pro SSE
export const dynamic = "force-dynamic";

// Mapování DemoStatus → procent completion
const STATUS_PCT: Record<string, number> = {
  PENDING:    0,
  UPLOADED:   5,
  QUEUED:     10,
  PARSING:    30,
  ANALYZING:  80,
  DONE:       100,
  ERROR:      0,
  // Deprecated
  PROCESSING: 30,
};

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const requestId = getRequestId(request);

  // ── Autentifikace ─────────────────────────────────────────────
  const token   = request.cookies.get("rf_session")?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) {
    return NextResponse.json({ error: "Nepřihlášen" }, { status: 401 });
  }

  const demoId = params.id;

  // ── Ověření dema ──────────────────────────────────────────────
  const demo = await prisma.demo.findFirst({
    where:   { id: demoId, deletedAt: null },
    include: {
      jobs: {
        orderBy: { createdAt: "desc" },
        take:    1,
      },
    },
  });

  if (!demo) {
    return NextResponse.json({ error: "Demo nenalezeno" }, { status: 404 });
  }

  // ── SSE Stream ────────────────────────────────────────────────
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      function sendEvent(data: object) {
        const payload = `data: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(payload));
      }

      // Okamžitý první stav
      const jobStatus = await getJobStatus(demoId).catch(() => null);
      const dbStatus  = demo.status;
      const dbJob     = demo.jobs[0];

      sendEvent({
        status:   dbStatus,
        progress: jobStatus?.progress ?? dbJob?.progress ?? STATUS_PCT[dbStatus] ?? 0,
        step:     typeof jobStatus?.progress === "object"
          ? (jobStatus?.progress as any)?.step ?? "unknown"
          : "unknown",
        message:  typeof jobStatus?.progress === "object"
          ? (jobStatus?.progress as any)?.message ?? getStatusMessage(dbStatus)
          : getStatusMessage(dbStatus),
      });

      // Pokud je demo již dokončeno/chybné, pošleme finální stav a zavřeme
      if (dbStatus === "DONE" || dbStatus === "ERROR") {
        controller.close();
        return;
      }

      // Polling loop: každé 2 sekundy zjistíme stav z DB a BullMQ
      let retries = 0;
      const MAX_RETRIES = 150; // 5 minut (150 × 2s)

      const interval = setInterval(async () => {
        retries++;

        if (retries >= MAX_RETRIES) {
          sendEvent({ status: "timeout", message: "Parsování trvá déle než očekáváno." });
          clearInterval(interval);
          controller.close();
          return;
        }

        try {
          const [currentDemo, queueJob] = await Promise.all([
            prisma.demo.findFirst({
              where:   { id: demoId },
              include: { jobs: { orderBy: { createdAt: "desc" }, take: 1 } },
            }),
            getJobStatus(demoId).catch(() => null),
          ]);

          if (!currentDemo) {
            clearInterval(interval);
            controller.close();
            return;
          }

          const currentStatus = currentDemo.status;
          const dbJobCurrent  = currentDemo.jobs[0];

          let progressPct: number;
          let stepName: string;
          let message: string;

          if (queueJob?.progress && typeof queueJob.progress === "object") {
            const p      = queueJob.progress as any;
            progressPct  = p.pct ?? STATUS_PCT[currentStatus] ?? 0;
            stepName     = p.step ?? "unknown";
            message      = p.message ?? getStatusMessage(currentStatus);
          } else {
            progressPct  = dbJobCurrent?.progress ?? STATUS_PCT[currentStatus] ?? 0;
            stepName     = "unknown";
            message      = getStatusMessage(currentStatus);
          }

          sendEvent({
            status:      currentStatus,
            progress:    progressPct,
            step:        stepName,
            message,
            failedReason: queueJob?.failedReason,
          });

          // Konečné stavy → zavřít stream
          if (currentStatus === "DONE" || currentStatus === "ERROR") {
            clearInterval(interval);
            controller.close();
          }
        } catch (err) {
          // DB chyba – ignorovat a zkusit příště
        }
      }, 2000);

      // Cleanup při zavření spojení
      request.signal.addEventListener("abort", () => {
        clearInterval(interval);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type":  "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection":    "keep-alive",
      "X-Accel-Buffering": "no", // Nginx: zakáže buffering pro SSE
      "X-Request-ID":  requestId,
    },
  });
}

// ─── Helper: stav → zpráva ────────────────────────────────────

function getStatusMessage(status: string): string {
  const messages: Record<string, string> = {
    PENDING:    "Čeká na zpracování…",
    UPLOADED:   "Soubor nahrán, čeká na zařazení do fronty…",
    QUEUED:     "Zařazeno do fronty ke zpracování…",
    PARSING:    "Parsování kol a událostí…",
    ANALYZING:  "Analýza ekonomiky a kontroly mapy…",
    DONE:       "Zpracování dokončeno!",
    ERROR:      "Zpracování selhalo.",
    PROCESSING: "Zpracovávám…",
  };
  return messages[status] ?? "Neznámý stav";
}
