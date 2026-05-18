/**
 * Next.js Instrumentation Hook (verze 14.x)
 * Spustí se jednou při startu serveru – ideální místo pro startup validace.
 *
 * Povoleno v next.config.ts: experimental.instrumentationHook = true (dev)
 * V produkci je automaticky aktivní.
 */

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Importujeme env validaci – při chybě shodí proces
    const { env } = await import("@/lib/env");
    const { logger } = await import("@/lib/logger");

    logger.info("RoundForge AI startuje", {
      env:        env.NODE_ENV,
      version:    process.env.npm_package_version ?? "0.1.0",
      node:       process.version,
      uploadsDir: env.UPLOADS_DIR ?? "./uploads",
    });

    // Inicializace uploads adresáře (vytvoří pokud neexistuje)
    const { initStorage } = await import("@/lib/storage/local");
    await initStorage();
  }
}
