/**
 * POST /api/demos/import
 *
 * Import CS2 demo souboru z externího zdroje:
 *  - FACEIT match URL (https://www.faceit.com/en/cs2/room/{matchId})
 *  - Přímý URL odkaz na .dem soubor
 *
 * Pola JSON:
 *  - source:    "faceit" | "url"
 *  - url:       FACEIT match URL nebo přímý .dem URL (povinné)
 *  - mapName:   string (povinné)
 *  - matchType: "SCRIM" | "OFFICIAL" | "PRAXI" (volitelné, výchozí OFFICIAL)
 *
 * Response:
 *  202: { demoId, status: "downloading" | "queued", message }
 *  400: Neplatný zdroj nebo URL
 *  401: Nepřihlášen
 *  502: Chyba při stahování demo souboru
 */

import { type NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  initStorage,
  downloadDemoFromUrl,
  getDemoStorageKey,
  readDemoHeader,
  deleteDemoFile,
} from "@/lib/storage/local";
import { validateDemoHeader } from "@/lib/validators/demo-file";
import { enqueueDemoParse } from "@/lib/queue/queue";
import { handleApiError, NotFoundError, getRequestId } from "@/lib/errors";
import { rateLimiter, LIMITS } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { DemoStatus, MatchType } from "@prisma/client";
import { env } from "@/lib/env";

export const runtime = "nodejs";

// ─── Validační schema ─────────────────────────────────────────

const importSchema = z.object({
  source:    z.enum(["faceit", "url"]),
  url:       z.string().url("Neplatná URL"),
  mapName:   z.enum([
    "de_mirage", "de_inferno", "de_ancient", "de_nuke",
    "de_dust2", "de_overpass", "de_vertigo", "de_anubis",
    "de_cache", "de_train",
  ]),
  matchType: z.enum(["SCRIM", "OFFICIAL", "PRAXI"]).default("OFFICIAL"),
});

// ─── FACEIT URL parser ────────────────────────────────────────

/**
 * Extrahuje match ID z FACEIT URL.
 * Podporuje:
 *  - https://www.faceit.com/en/cs2/room/{matchId}
 *  - https://www.faceit.com/en/csgo/room/{matchId}
 *  - https://faceit.com/cs2/room/{matchId}
 */
function parseFaceitMatchId(url: string): string | null {
  try {
    const parsed = new URL(url);
    // /en/cs2/room/{matchId} nebo /en/csgo/room/{matchId}
    const match  = parsed.pathname.match(/\/(?:en\/)?(?:cs2|csgo)\/room\/([a-z0-9-]+)/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

// ─── FACEIT API: získání URL dema ────────────────────────────

/**
 * Zavolá FACEIT Data API v4 a vrátí URL ke stažení dema.
 * Vyžaduje FACEIT_API_KEY v env.
 */
async function getFaceitDemoUrl(matchId: string): Promise<string> {
  const apiKey = env.FACEIT_API_KEY;
  if (!apiKey) {
    throw new Error(
      "FACEIT_API_KEY není nastaven. Přidejte ho do .env pro import z FACEIT."
    );
  }

  // FACEIT Data API v4 – match detail
  const matchRes = await fetch(
    `https://open.faceit.com/data/v4/matches/${matchId}`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept:        "application/json",
      },
    }
  );

  if (!matchRes.ok) {
    if (matchRes.status === 404) {
      throw new Error(`FACEIT zápas ${matchId} nenalezen`);
    }
    if (matchRes.status === 401) {
      throw new Error("Neplatný FACEIT API klíč");
    }
    throw new Error(
      `FACEIT API chyba: HTTP ${matchRes.status} ${matchRes.statusText}`
    );
  }

  const matchData = await matchRes.json();

  // Demo URL je typicky v demo_url poli nebo v resources sekci
  const demoUrl =
    matchData.demo_url?.[0] ??
    matchData.resources?.demo?.[0] ??
    null;

  if (!demoUrl) {
    throw new Error(
      "FACEIT nevrátil URL dema pro tento zápas. Demo nemusí být ještě dostupné."
    );
  }

  return demoUrl;
}

// ─── Handler ──────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);

  try {
    // ── Autentifikace ────────────────────────────────────────────
    const token   = request.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json(
        { error: "Nepřihlášen", code: "UNAUTHORIZED" },
        { status: 401, headers: { "X-Request-ID": requestId } }
      );
    }

    // ── Rate limiting ─────────────────────────────────────────────
    const { limited } = rateLimiter.check(`upload:${session.id}`, LIMITS.upload);
    if (limited) {
      return NextResponse.json(
        { error: "Překročen limit nahrávání (20/hod).", code: "RATE_LIMITED" },
        { status: 429, headers: { "X-Request-ID": requestId } }
      );
    }

    // ── Validace vstupu ───────────────────────────────────────────
    const body   = await request.json().catch(() => ({}));
    const parsed = importSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Neplatná data", code: "VALIDATION_ERROR", details: parsed.error.flatten() },
        { status: 400, headers: { "X-Request-ID": requestId } }
      );
    }

    const { source, url, mapName, matchType } = parsed.data;

    // ── Tým uživatele ─────────────────────────────────────────────
    const team = await prisma.team.findFirst({
      where: { organizationId: session.organizationId },
    });
    if (!team) throw new NotFoundError("Tým");

    // ── Přeložení zdroje na download URL ─────────────────────────
    let downloadUrl    = url;
    let faceitMatchId: string | null = null;
    let faceitRoomId:  string | null = null;

    if (source === "faceit") {
      const matchId = parseFaceitMatchId(url);
      if (!matchId) {
        return NextResponse.json(
          {
            error:   "Nepodporovaný formát FACEIT URL. Příklad: https://www.faceit.com/en/cs2/room/{matchId}",
            code:    "INVALID_FACEIT_URL",
          },
          { status: 400, headers: { "X-Request-ID": requestId } }
        );
      }

      faceitMatchId = matchId;
      faceitRoomId  = matchId;

      try {
        downloadUrl = await getFaceitDemoUrl(matchId);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Neznámá chyba";
        return NextResponse.json(
          { error: `FACEIT import selhal: ${msg}`, code: "FACEIT_ERROR" },
          { status: 502, headers: { "X-Request-ID": requestId } }
        );
      }
    }

    // ── Validace URL (musí být přímý odkaz na .dem) ───────────────
    // Pro přímé URL: zkontrolujeme že URL končí .dem nebo obsahuje indikaci demo souboru
    if (source === "url") {
      const urlLower = downloadUrl.toLowerCase();
      const looksLikeDem = urlLower.includes(".dem") ||
                           urlLower.includes("demo") ||
                           urlLower.includes("download");
      if (!looksLikeDem) {
        logger.warn("URL neobsahuje indikátor .dem souboru", { url: downloadUrl, requestId });
        // Nepokračujeme – hrozí stažení HTML stránky místo demo souboru
        return NextResponse.json(
          {
            error: "URL nevypadá jako přímý odkaz na .dem soubor. Ujistěte se, že URL vede přímo ke stažení demo souboru.",
            code:  "INVALID_DEMO_URL",
          },
          { status: 400, headers: { "X-Request-ID": requestId } }
        );
      }
    }

    // ── Inicializace storage a stažení souboru ────────────────────
    await initStorage();

    const demoId = uuidv4();

    logger.info("Zahájení importu dema", {
      demoId,
      source,
      downloadUrl: downloadUrl.replace(/token=[^&]+/, "token=***"), // Skrýt tokeny z URL
      requestId,
    });

    // Stažení souboru na disk
    let fileSizeBytes = 0;
    try {
      const result = await downloadDemoFromUrl(demoId, downloadUrl);
      fileSizeBytes = result.sizeBytes;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Neznámá chyba";
      return NextResponse.json(
        { error: `Stažení demo souboru selhalo: ${msg}`, code: "DOWNLOAD_FAILED" },
        { status: 502, headers: { "X-Request-ID": requestId } }
      );
    }

    // ── Validace staženého souboru ────────────────────────────────
    const headerBytes  = await readDemoHeader(demoId, 16);
    const headerCheck  = validateDemoHeader(headerBytes);

    if (!headerCheck.valid) {
      // Smazat stažený soubor
      await deleteDemoFile(demoId);

      return NextResponse.json(
        {
          error: `Stažený soubor není platný CS2 demo: ${headerCheck.error}`,
          code:  "INVALID_DEMO_FORMAT",
        },
        { status: 400, headers: { "X-Request-ID": requestId } }
      );
    }

    // Název souboru ze zdroje
    const filename = faceitMatchId
      ? `faceit_${faceitMatchId}.dem`
      : `imported_${demoId}.dem`;

    const storageKey = getDemoStorageKey(demoId);

    // ── Uložení záznamu do DB ─────────────────────────────────────
    await prisma.demo.create({
      data: {
        id:               demoId,
        filename,
        originalFilename: filename,
        mapName,
        matchType:        matchType as MatchType,
        fileSize:         fileSizeBytes,
        storageKey,
        status:           DemoStatus.QUEUED,
        teamId:           team.id,
        uploadedById:     session.id,
        importSource: {
          create: {
            sourceType:    source,
            sourceUrl:     url,
            faceitMatchId: faceitMatchId ?? undefined,
            faceitRoomId:  faceitRoomId  ?? undefined,
            downloadedAt:  new Date(),
            fileSizeBytes: BigInt(fileSizeBytes),
          },
        },
      },
    });

    logger.info("Demo importován a uložen", {
      demoId,
      source,
      fileSizeBytes,
      requestId,
    });

    // ── Zařazení do fronty ────────────────────────────────────────
    let jobId: string | null = null;
    try {
      jobId = await enqueueDemoParse({
        demoId,
        teamId:     team.id,
        userId:     session.id,
        mapName,
        matchType,
        sourceType: source as "faceit" | "url",
      });
    } catch (queueErr) {
      logger.warn("BullMQ fronta není dostupná", { demoId, err: queueErr, requestId });
    }

    return NextResponse.json(
      {
        demoId,
        storageKey,
        filename,
        sizeBytes:  fileSizeBytes,
        source,
        faceitMatchId,
        status:     "queued",
        jobId,
        message:    "Demo importován a zařazen do fronty ke zpracování.",
      },
      { status: 202, headers: { "X-Request-ID": requestId } }
    );

  } catch (err) {
    return handleApiError(err, requestId);
  }
}
