/**
 * Entry point pro BullMQ worker proces.
 *
 * Spuštění:
 *   npm run worker
 *
 * Docker:
 *   docker-compose up worker
 *
 * Popis:
 *   Tento skript spustí samostatný Node.js proces, který konzumuje joby
 *   z BullMQ fronty "demo-parse" a zpracovává CS2 demo soubory.
 *
 *   Worker musí běžet souběžně s Next.js aplikací.
 *   V produkci doporučeno: Railway Worker service nebo Fly.io Process.
 */

// Inicializace env validace
import "@/lib/env";

import { initStorage } from "@/lib/storage/local";
import { getOrCreateWorker } from "@/lib/queue/worker";
import { logger } from "@/lib/logger";

async function main() {
  logger.info("=== RoundForge AI Worker START ===", {
    pid:         process.pid,
    node:        process.version,
    env:         process.env.NODE_ENV,
    concurrency: process.env.WORKER_CONCURRENCY ?? "2",
    redisUrl:    (process.env.REDIS_URL ?? "redis://localhost:6379").replace(/:[^:@]+@/, ":***@"),
  });

  // Inicializace uploads adresáře
  await initStorage();

  // Spuštění workeru
  const worker = getOrCreateWorker();

  logger.info("Worker naslouchá na frontě", { queue: "demo-parse" });

  // Keep alive
  await new Promise<void>(() => {
    // Tento promise nikdy nesplní – worker běží dokud není zastaven
    // Graceful shutdown je řešen přes SIGTERM/SIGINT v worker.ts
  });
}

main().catch((err) => {
  logger.error("Fatální chyba workeru", { err });
  process.exit(1);
});
