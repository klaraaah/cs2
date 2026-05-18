/**
 * BullMQ fronta pro zpracování CS2 demo souborů.
 *
 * Architektura:
 *  - Queue "demo-parse": API server přidává joby
 *  - Worker process: konzumuje joby, spouští parser
 *  - Redis: persistence fronty a stavu jobů
 *
 * Pro vývoj:
 *  - Spustit Redis: docker-compose up redis
 *  - Spustit worker: npm run worker
 *  - Spustit app: npm run dev
 */

import { Queue, QueueEvents, type ConnectionOptions } from "bullmq";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

// ─── Redis konfigurace ────────────────────────────────────────

function parseRedisConnection(redisUrl: string): ConnectionOptions {
  const url = new URL(redisUrl);
  return {
    host:     url.hostname,
    port:     parseInt(url.port || "6379", 10),
    password: url.password || undefined,
    db:       url.pathname ? parseInt(url.pathname.slice(1), 10) || 0 : 0,
    // Retry strategie
    maxRetriesPerRequest: null, // BullMQ požadavek
    enableReadyCheck: false,
  };
}

export const REDIS_CONNECTION: ConnectionOptions = parseRedisConnection(
  env.REDIS_URL ?? "redis://localhost:6379"
);

// ─── Názvy front ──────────────────────────────────────────────

export const DEMO_PARSE_QUEUE = "demo-parse";

// ─── Typy jobů ────────────────────────────────────────────────

export interface DemoParseJobData {
  demoId:    string;
  teamId:    string;
  userId:    string;
  mapName:   string;
  matchType: string;
  sourceType: "upload" | "faceit" | "url";
}

export interface DemoParseJobResult {
  demoId:      string;
  roundCount:  number;
  durationMs:  number;
}

// ─── Progress typy ───────────────────────────────────────────

export type ParseProgressStep =
  | "queued"
  | "loading_file"
  | "parsing_header"
  | "parsing_rounds"
  | "saving_rounds"
  | "analyzing_economy"
  | "analyzing_mapcontrol"
  | "finalizing"
  | "done"
  | "error";

export interface ParseProgress {
  step:       ParseProgressStep;
  pct:        number;     // 0–100
  message:    string;
  roundsDone?: number;
  roundsTotal?: number;
}

// ─── Queue singleton ─────────────────────────────────────────

const globalForQueue = globalThis as unknown as {
  rfDemoQueue?: Queue<DemoParseJobData, DemoParseJobResult>;
};

export function getDemoQueue(): Queue<DemoParseJobData, DemoParseJobResult> {
  if (!globalForQueue.rfDemoQueue) {
    globalForQueue.rfDemoQueue = new Queue<DemoParseJobData, DemoParseJobResult>(
      DEMO_PARSE_QUEUE,
      {
        connection: REDIS_CONNECTION,
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 5000, // 5s, 10s, 20s
          },
          removeOnComplete: { count: 100 }, // Posledních 100 dokončených jobů
          removeOnFail:     { count: 200 }, // Posledních 200 chybných jobů
        },
      }
    );

    logger.info("BullMQ queue inicializována", { queue: DEMO_PARSE_QUEUE });
  }

  return globalForQueue.rfDemoQueue;
}

// ─── QueueEvents singleton ────────────────────────────────────

const globalForEvents = globalThis as unknown as {
  rfQueueEvents?: QueueEvents;
};

export function getQueueEvents(): QueueEvents {
  if (!globalForEvents.rfQueueEvents) {
    globalForEvents.rfQueueEvents = new QueueEvents(DEMO_PARSE_QUEUE, {
      connection: REDIS_CONNECTION,
    });
  }
  return globalForEvents.rfQueueEvents;
}

// ─── Helper: přidání jobu ─────────────────────────────────────

/**
 * Přidá demo parse job do fronty.
 * Vrátí ID jobu pro sledování průběhu.
 */
export async function enqueueDemoParse(
  data: DemoParseJobData
): Promise<string> {
  const queue = getDemoQueue();

  const job = await queue.add("parse", data, {
    jobId: `demo-${data.demoId}`, // Deterministické ID pro deduplikaci
  });

  logger.info("Demo parse job přidán do fronty", {
    jobId: job.id,
    demoId: data.demoId,
  });

  return job.id ?? data.demoId;
}

// ─── Helper: stav jobu ────────────────────────────────────────

/**
 * Vrátí aktuální stav a progress jobu z BullMQ.
 */
export async function getJobStatus(demoId: string): Promise<{
  state: string;
  progress: number | ParseProgress | null;
  failedReason?: string;
} | null> {
  const queue = getDemoQueue();
  const job   = await queue.getJob(`demo-${demoId}`);

  if (!job) return null;

  const state    = await job.getState();
  const progress = job.progress as number | ParseProgress | null;

  return {
    state,
    progress,
    failedReason: job.failedReason,
  };
}
