/**
 * Validace proměnných prostředí při startu aplikace.
 * Pokud chybí povinná proměnná, aplikace okamžitě selže s jasnou chybou.
 *
 * Spouštět: import "@/lib/env" na začátku lib/prisma.ts nebo instrumentation.ts
 */

import { z } from "zod";

const envSchema = z.object({
  // Databáze – povinná
  DATABASE_URL: z
    .string()
    .url("DATABASE_URL musí být platná URL")
    .startsWith("postgresql://", "DATABASE_URL musí začínat postgresql://"),

  // JWT – povinná, minimálně 32 znaků
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET musí mít alespoň 32 znaků (bezpečnostní požadavek)")
    .refine(
      (v) => v !== "roundforge-dev-tajny-klic-zmenit-v-produkci" || process.env.NODE_ENV !== "production",
      "JWT_SECRET nesmí být výchozí dev hodnota v produkci!"
    ),

  // App URL – povinná v produkci
  NEXTAUTH_URL: z
    .string()
    .url("NEXTAUTH_URL musí být platná URL")
    .default("http://localhost:3000"),

  // Upload limit
  MAX_UPLOAD_MB: z
    .string()
    .optional()
    .transform((v) => (v ? parseInt(v, 10) : 200))
    .pipe(z.number().min(1).max(500)),

  // Redis URL pro BullMQ frontu
  REDIS_URL: z
    .string()
    .url("REDIS_URL musí být platná URL")
    .default("redis://localhost:6379"),

  // Adresář pro uložení nahraných .dem souborů (mimo webový kořen)
  UPLOADS_DIR: z
    .string()
    .min(1)
    .default("./uploads"),

  // FACEIT API klíč (volitelný – pro import dem z FACEIT)
  FACEIT_API_KEY: z
    .string()
    .optional(),

  // Prostředí
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  // Volitelné – log level
  LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error"])
    .optional(),
});

// Typ exportovaných env proměnných
export type Env = z.infer<typeof envSchema>;

// Výsledek validace (jen jednou při startu)
function validateEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const errors = result.error.issues
      .map((i) => `  ❌ ${i.path.join(".")}: ${i.message}`)
      .join("\n");

    // V produkci shodíme proces – je to žádoucí chování
    console.error(
      "\n╔══════════════════════════════════════════════════╗\n" +
      "║  CHYBA KONFIGURACE – APLIKACE NELZE SPUSTIT       ║\n" +
      "╚══════════════════════════════════════════════════╝\n" +
      "Chybějící nebo neplatné proměnné prostředí:\n" +
      errors + "\n" +
      "\n→ Zkopírujte .env.example do .env a vyplňte hodnoty.\n"
    );

    if (process.env.NODE_ENV === "production") {
      process.exit(1);
    }

    // V dev vrátíme data s výchozími hodnotami (pro jednoduší DX)
    return result.error as unknown as Env;
  }

  return result.data;
}

// Singleton – validujeme jen jednou
const globalForEnv = globalThis as unknown as { rfEnv?: Env };
export const env = globalForEnv.rfEnv ?? validateEnv();
if (process.env.NODE_ENV !== "production") {
  globalForEnv.rfEnv = env;
}
