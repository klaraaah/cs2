/**
 * BullMQ Worker – zpracování CS2 demo souborů.
 *
 * SPUŠTĚNÍ: npm run worker  (samostatný Node.js proces)
 *
 * Pipeline:
 *  1. Načtení .dem souboru z disku
 *  2. Validace hlavičky
 *  3. Parsování kol (mock → later: @laihoe/demoparser2)
 *  4. Uložení dat do PostgreSQL
 *  5. Analýza ekonomiky a taggeru
 *  6. Aktualizace stavu dema na DONE
 *
 * Worker je horizontálně škálovatelný – každá instance zpracovává
 * joby paralelně. Redis fronta zajišťuje, že jeden job je zpracován
 * právě jednou workerem.
 */

import { Worker, type Job } from "bullmq";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { initStorage, getDemoFilePath, demoFileExists } from "@/lib/storage/local";
import { readDemoHeader } from "@/lib/storage/local";
import { validateDemoHeader } from "@/lib/validators/demo-file";
import { applyTagRules } from "@/lib/demo-parser/tag-engine";
import type {
  ParsedRound,
} from "@/lib/demo-parser/mock-parser";
import {
  DEMO_PARSE_QUEUE,
  REDIS_CONNECTION,
  type DemoParseJobData,
  type DemoParseJobResult,
  type ParseProgress,
} from "@/lib/queue/queue";
import { DemoStatus, JobStatus, RoundTag } from "@prisma/client";

// ─── Konstanta ────────────────────────────────────────────────

const WORKER_ID = `worker-${process.pid}-${Date.now()}`;

// ─── Progress helper ──────────────────────────────────────────

async function updateProgress(
  job: Job,
  dbJobId: string,
  progress: ParseProgress
): Promise<void> {
  await Promise.all([
    job.updateProgress(progress),
    prisma.processingJob.update({
      where: { id: dbJobId },
      data: { progress: progress.pct },
    }),
  ]);
}

// ─── Hlavní handler jobu ──────────────────────────────────────

async function processDemoJob(
  job: Job<DemoParseJobData, DemoParseJobResult>
): Promise<DemoParseJobResult> {
  const { demoId, mapName, matchType } = job.data;
  const startedAt = Date.now();

  logger.info("Zahájení zpracování dema", { demoId, workerId: WORKER_ID, jobId: job.id });

  // ─── 1. Aktualizace stavu na PARSING ──────────────────────────

  await prisma.demo.update({
    where: { id: demoId },
    data:  { status: DemoStatus.PARSING },
  });

  const dbJob = await prisma.processingJob.create({
    data: {
      demoId,
      status:    JobStatus.RUNNING,
      progress:  0,
      workerId:  WORKER_ID,
      startedAt: new Date(),
    },
  });

  await updateProgress(job, dbJob.id, {
    step:    "loading_file",
    pct:     5,
    message: "Načítám soubor…",
  });

  // ─── 2. Ověření existence souboru ─────────────────────────────

  const fileExists = await demoFileExists(demoId);
  if (!fileExists) {
    const filePath = getDemoFilePath(demoId);
    throw new Error(`Demo soubor nenalezen na disku: ${filePath}`);
  }

  // ─── 3. Validace hlavičky .dem souboru ────────────────────────

  await updateProgress(job, dbJob.id, {
    step:    "parsing_header",
    pct:     10,
    message: "Validuji formát souboru…",
  });

  // readDemoHeader přečte prvních 16 bajtů pro validaci
  const headerBytes = await readDemoHeader(demoId, 16);
  const validation  = validateDemoHeader(headerBytes);

  if (!validation.valid) {
    throw new Error(`Neplatný formát demo souboru: ${validation.error}`);
  }

  logger.info("Demo formát ověřen", { demoId, format: validation.format });

  // ─── 4. Parsování kol ─────────────────────────────────────────
  // PRODUKCE: Nahradit @laihoe/demoparser2
  // Mock parser generuje realistická data ze souboru

  await updateProgress(job, dbJob.id, {
    step:    "parsing_rounds",
    pct:     20,
    message: "Parsování kol…",
  });

  // Import mock parseru (v produkci: import real parseru)
  const { generateMockRoundsFromFile } = await import("@/lib/demo-parser/mock-parser");
  const parsedRounds: ParsedRound[] = await generateMockRoundsFromFile(
    demoId,
    mapName,
    async (roundsDone, roundsTotal) => {
      const pct = 20 + Math.round((roundsDone / roundsTotal) * 40);
      await updateProgress(job, dbJob.id, {
        step:         "parsing_rounds",
        pct,
        message:      `Parsování kola ${roundsDone}/${roundsTotal}…`,
        roundsDone,
        roundsTotal,
      });
    }
  );

  // ─── 5. Uložení zápasu do DB ──────────────────────────────────

  await updateProgress(job, dbJob.id, {
    step:    "saving_rounds",
    pct:     65,
    message: "Ukládám data do databáze…",
  });

  const totalRounds = parsedRounds.length;
  const ctScore     = parsedRounds.filter((r) => r.winnerSide === "ct").length;
  const tScore      = totalRounds - ctScore;

  // Smazat existující zápas pokud existuje (re-parse)
  await prisma.match.deleteMany({ where: { demoId } });

  const match = await prisma.match.create({
    data: {
      demoId,
      mapName,
      teamCtName: "Storm A",       // TODO: extrahovat z .dem hlavičky
      teamTName:  "Soupeř XYZ",    // TODO: extrahovat z .dem hlavičky
      scoreCt:    ctScore,
      scoreT:     tScore,
      overtimes:  0,
      playedAt:   new Date(),
      tickrate:   128,
    },
  });

  // ─── 6. Uložení kol s tagy ────────────────────────────────────

  for (const r of parsedRounds) {
    const tagResult = applyTagRules(r);

    const round = await prisma.round.create({
      data: {
        matchId:       match.id,
        roundNumber:   r.roundNumber,
        winnerSide:    r.winnerSide,
        endReason:     r.endReason,
        durationSec:   r.durationSec,
        ctEconomy:     r.ctEconomy,
        tEconomy:      r.tEconomy,
        ctCash:        r.ctCash,
        tCash:         r.tCash,
        autoTag:       tagResult.tag as RoundTag,
        tagConfidence: tagResult.confidence,
        tagDetail:     tagResult.detail,
        bombPlanted:   r.bombPlanted,
        bombSite:      r.bombSite,
        bombDefused:   r.bombDefused,
      },
    });

    // Hráči kola
    await prisma.roundPlayer.createMany({
      data:           r.players.map((p) => ({ roundId: round.id, ...p })),
      skipDuplicates: true,
    });

    // Kill eventy
    await prisma.killEvent.createMany({
      data:           r.killEvents.map((k) => ({ roundId: round.id, ...k })),
      skipDuplicates: true,
    });

    // Pozice hráčů (každé 4. kolo pro výkon – v produkci každé 2. kolo)
    if (r.roundNumber % 4 === 0) {
      await prisma.positionSample.createMany({
        data:           r.positions.map((p) => ({ roundId: round.id, ...p })),
        skipDuplicates: true,
      });
    }
  }

  // ─── 7. Post-parse analýza ────────────────────────────────────

  await prisma.demo.update({
    where: { id: demoId },
    data:  { status: DemoStatus.ANALYZING },
  });

  await prisma.processingJob.update({
    where: { id: dbJob.id },
    data:  { status: JobStatus.ANALYZING, progress: 85 },
  });

  await updateProgress(job, dbJob.id, {
    step:    "analyzing_economy",
    pct:     85,
    message: "Analyzuji ekonomiku…",
  });

  // Economy a tagging jsou součástí parsování výše.
  // Zde by šlo spustit LLM komentáře nebo pokročilou analýzu.
  // Pro MVP: krátká simulace zpracování
  await new Promise((r) => setTimeout(r, 200));

  await updateProgress(job, dbJob.id, {
    step:    "analyzing_mapcontrol",
    pct:     92,
    message: "Zpracovávám kontrolu mapy…",
  });

  await new Promise((r) => setTimeout(r, 100));

  // ─── 8. Finalizace ────────────────────────────────────────────

  await updateProgress(job, dbJob.id, {
    step:    "finalizing",
    pct:     98,
    message: "Finalizuji…",
  });

  await prisma.demo.update({
    where: { id: demoId },
    data:  { status: DemoStatus.DONE },
  });

  await prisma.processingJob.update({
    where: { id: dbJob.id },
    data: {
      status:     JobStatus.COMPLETED,
      progress:   100,
      finishedAt: new Date(),
    },
  });

  const durationMs = Date.now() - startedAt;

  logger.info("Demo zpracováno úspěšně", {
    demoId,
    roundCount: totalRounds,
    durationMs,
    workerId: WORKER_ID,
  });

  return { demoId, roundCount: totalRounds, durationMs };
}

// ─── Error handler jobu ──────────────────────────────────────

async function handleJobError(
  job: Job<DemoParseJobData, DemoParseJobResult>,
  err: Error
): Promise<void> {
  const { demoId } = job.data;
  const errorMsg   = err.message;

  logger.error("Chyba zpracování dema", {
    demoId,
    jobId:    job.id,
    workerId: WORKER_ID,
    err,
  });

  try {
    await prisma.demo.update({
      where: { id: demoId },
      data:  { status: DemoStatus.ERROR },
    });

    // Aktualizace existujícího jobu pokud existuje
    const existingJob = await prisma.processingJob.findFirst({
      where:   { demoId, status: { in: [JobStatus.RUNNING, JobStatus.ANALYZING] } },
      orderBy: { createdAt: "desc" },
    });

    if (existingJob) {
      await prisma.processingJob.update({
        where: { id: existingJob.id },
        data: {
          status:     JobStatus.FAILED,
          errorMsg,
          finishedAt: new Date(),
        },
      });
    }
  } catch (dbErr) {
    logger.error("Chyba při aktualizaci stavu chyby v DB", { demoId, err: dbErr });
  }
}

// ─── Worker factory ───────────────────────────────────────────

/**
 * Vytvoří a spustí BullMQ worker.
 * Volat z scripts/start-worker.ts.
 */
export function createDemoWorker(): Worker<DemoParseJobData, DemoParseJobResult> {
  const worker = new Worker<DemoParseJobData, DemoParseJobResult>(
    DEMO_PARSE_QUEUE,
    processDemoJob,
    {
      connection:  REDIS_CONNECTION,
      concurrency: parseInt(process.env.WORKER_CONCURRENCY ?? "2", 10),
    }
  );

  worker.on("completed", (job, result) => {
    logger.info("Worker: job dokončen", {
      jobId:      job.id,
      demoId:     result.demoId,
      roundCount: result.roundCount,
      durationMs: result.durationMs,
    });
  });

  worker.on("failed", async (job, err) => {
    if (job) {
      await handleJobError(job, err);
    }
    logger.error("Worker: job selhal", { jobId: job?.id, err });
  });

  worker.on("error", (err) => {
    logger.error("Worker: obecná chyba", { err });
  });

  logger.info("BullMQ worker spuštěn", {
    queue:       DEMO_PARSE_QUEUE,
    workerId:    WORKER_ID,
    concurrency: process.env.WORKER_CONCURRENCY ?? "2",
  });

  return worker;
}

// ─── Graceful shutdown ────────────────────────────────────────

let workerInstance: Worker | null = null;

export function getOrCreateWorker(): Worker {
  if (!workerInstance) {
    workerInstance = createDemoWorker();
  }
  return workerInstance;
}

async function gracefulShutdown(): Promise<void> {
  logger.info("Worker: začátek graceful shutdown…");

  if (workerInstance) {
    await workerInstance.close();
    logger.info("Worker: worker zastaven");
  }

  await prisma.$disconnect();
  logger.info("Worker: DB odpojeno, konec");
  process.exit(0);
}

process.on("SIGTERM", gracefulShutdown);
process.on("SIGINT",  gracefulShutdown);
