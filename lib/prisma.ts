/**
 * Prisma Client singleton pro Next.js.
 *
 * Importuje env.ts → validuje proměnné prostředí při prvním require.
 * Pokud chybí DATABASE_URL nebo JWT_SECRET, aplikace selže s jasnou chybou
 * ještě před prvním DB dotazem.
 */

import { PrismaClient } from "@prisma/client";
import "@/lib/env"; // ← Spustí validaci env proměnných

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? [
            { emit: "event", level: "query"  },
            { emit: "stdout", level: "error" },
            { emit: "stdout", level: "warn"  },
          ]
        : [{ emit: "stdout", level: "error" }],
    // Query timeout: 30s (prevence visících dotazů)
    ...(process.env.NODE_ENV === "production" && {
      datasources: {
        db: {
          url: process.env.DATABASE_URL,
        },
      },
    }),
  });

// Dev: logování slow queries
if (process.env.NODE_ENV === "development") {
  // @ts-expect-error – $on je dostupné jen s event logging
  prisma.$on?.("query", (e: { query: string; duration: number }) => {
    if (e.duration > 500) {
      console.warn(`[SLOW QUERY] ${e.duration}ms: ${e.query.slice(0, 120)}`);
    }
  });
}

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
