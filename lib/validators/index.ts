/**
 * Zod validační schémata pro všechny API vstupy.
 *
 * Pravidla:
 * - Vždy .trim() na stringy
 * - Maximální délky pro prevenci DOS
 * - Explicitní whitelisting hodnot enum (nikdy volný string)
 * - Soubory validovány podle MIME + velikosti
 */

import { z } from "zod";

// ─── Sdílené primitiva ────────────────────────────────────────

const safeString = (max = 255) =>
  z.string().trim().min(1).max(max);

const optionalSafeString = (max = 255) =>
  z.string().trim().max(max).optional();

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Neplatný formát emailu")
  .max(255);

const password = z
  .string()
  .min(8, "Heslo musí mít alespoň 8 znaků")
  .max(128, "Heslo je příliš dlouhé");

// ─── Auth schémata ─────────────────────────────────────────────

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Heslo je povinné").max(128),
});

export const registerSchema = z.object({
  email,
  password,
  name: safeString(100),
  organizationName: safeString(100),
});

export type LoginInput    = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;

// ─── Demo schémata ────────────────────────────────────────────

const MAP_NAMES = [
  "de_mirage", "de_inferno", "de_ancient", "de_nuke",
  "de_dust2",  "de_overpass", "de_vertigo", "de_anubis",
  "de_cache", "de_train",
] as const;

const MATCH_TYPES = ["SCRIM", "OFFICIAL", "PRAXI"] as const;

export const createDemoSchema = z.object({
  filename:   safeString(255),
  mapName:    z.enum(MAP_NAMES, { errorMap: () => ({ message: "Nepodporovaná mapa" }) }),
  matchType:  z.enum(MATCH_TYPES).default("SCRIM"),
  fileSize:   z
    .number()
    .int()
    .min(1, "Soubor je prázdný")
    .max(200 * 1024 * 1024, "Soubor je větší než 200 MB"),
});

export const updateDemoSchema = z.object({
  mapName:   z.enum(MAP_NAMES).optional(),
  matchType: z.enum(MATCH_TYPES).optional(),
}).refine((d) => Object.keys(d).length > 0, {
  message: "Alespoň jedno pole musí být vyplněno",
});

export type CreateDemoInput = z.infer<typeof createDemoSchema>;
export type UpdateDemoInput = z.infer<typeof updateDemoSchema>;

// ─── Demo query parametry ─────────────────────────────────────

// Nový processing pipeline + zpětná kompatibilita
const DEMO_STATUSES = [
  "UPLOADED", "QUEUED", "PARSING", "ANALYZING", "DONE", "ERROR",
  // Deprecated
  "PENDING", "PROCESSING",
] as const;

export const demoQuerySchema = z.object({
  map:    z.enum(MAP_NAMES).optional(),
  type:   z.enum(MATCH_TYPES).optional(),
  status: z.enum(DEMO_STATUSES).optional(),
  limit:  z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// ─── Import schémata ──────────────────────────────────────────

export const importDemoSchema = z.object({
  source:    z.enum(["faceit", "url"]),
  url:       z.string().url("Neplatná URL"),
  mapName:   z.enum(MAP_NAMES, { errorMap: () => ({ message: "Nepodporovaná mapa" }) }),
  matchType: z.enum(MATCH_TYPES).default("OFFICIAL"),
});

export type ImportDemoInput = z.infer<typeof importDemoSchema>;

// ─── Kola ─────────────────────────────────────────────────────

export const updateRoundSchema = z.object({
  notes: z.string().trim().max(2000, "Poznámka je příliš dlouhá").optional().nullable(),
});

export const roundQuerySchema = z.object({
  tag:  z.string().max(50).optional(),
  side: z.enum(["ct", "t"]).optional(),
});

export type UpdateRoundInput = z.infer<typeof updateRoundSchema>;

// ─── Komentáře ────────────────────────────────────────────────

export const createCommentSchema = z.object({
  // Sanitizace: odstraní HTML tagy, ořeže whitespace
  body: z
    .string()
    .trim()
    .min(1, "Komentář nesmí být prázdný")
    .max(2000, "Komentář je příliš dlouhý")
    .transform((s) => sanitizeHtml(s)),
  demoId:  z.string().cuid("Neplatné ID dema").optional().nullable(),
  roundId: z.string().cuid("Neplatné ID kola").optional().nullable(),
}).refine((d) => d.demoId || d.roundId, {
  message: "Komentář musí být přiřazen k demu nebo kolu",
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;

// ─── Map Control query ────────────────────────────────────────

export const mapControlQuerySchema = z.object({
  round: z.coerce.number().int().min(1).max(50).optional(),
});

// ─── ID parametry ─────────────────────────────────────────────

export const cuidParamSchema = z.object({
  id: z.string().cuid("Neplatné ID"),
});

export const roundParamSchema = z.object({
  id:      z.string().cuid("Neplatné ID dema"),
  roundId: z.string().cuid("Neplatné ID kola"),
});

// ─── Sanitizace HTML ──────────────────────────────────────────
// Jednoduchá ochrana před XSS bez závislosti na třetí knihovně.
// V produkci nahradit `sanitize-html` nebo `DOMPurify` (server-side).

export function sanitizeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

// ─── Helper: bezpečné parsování query parametrů ───────────────

export function parseQuery<T extends z.ZodTypeAny>(
  schema: T,
  searchParams: URLSearchParams
): z.SafeParseReturnType<z.input<T>, z.output<T>> {
  const raw: Record<string, string> = {};
  searchParams.forEach((v, k) => { raw[k] = v; });
  return schema.safeParse(raw);
}
