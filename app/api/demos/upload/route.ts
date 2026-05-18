/**
 * POST /api/demos/upload
 *
 * Příjem .dem souboru přes multipart/form-data.
 * Soubor je streamován přímo na disk (bez bufferu v paměti).
 *
 * Pola formuláře:
 *  - file:      .dem soubor (povinné)
 *  - mapName:   string (povinné, musí být z MAP_NAMES)
 *  - matchType: "SCRIM" | "OFFICIAL" | "PRAXI" (volitelné, výchozí SCRIM)
 *  - notes:     string (volitelné, max 500 znaků)
 *
 * Response:
 *  201: { demoId, storageKey, status: "queued", jobId }
 *  400: Neplatný soubor nebo metadata
 *  401: Nepřihlášen
 *  429: Rate limit překročen
 */

import { type NextRequest, NextResponse } from "next/server";
import { Readable } from "node:stream";
import busboy from "busboy";
import { v4 as uuidv4 } from "uuid";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { initStorage, writeDemoStream, getDemoStorageKey } from "@/lib/storage/local";
import { validateDemoHeader, validateUploadMeta } from "@/lib/validators/demo-file";
import { enqueueDemoParse } from "@/lib/queue/queue";
import { handleApiError, NotFoundError, getRequestId } from "@/lib/errors";
import { rateLimiter, LIMITS } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { DemoStatus, JobStatus, MatchType } from "@prisma/client";
import { env } from "@/lib/env";

// Next.js App Router – žádný body size limit na Node.js runtime
export const runtime = "nodejs";

// ─── Povolené mapy ────────────────────────────────────────────
const VALID_MAPS = new Set([
  "de_mirage", "de_inferno", "de_ancient", "de_nuke",
  "de_dust2", "de_overpass", "de_vertigo", "de_anubis",
  "de_cache", "de_train",
]);

const VALID_MATCH_TYPES = new Set(["SCRIM", "OFFICIAL", "PRAXI"]);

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

    // ── Rate limiting: max 20 uploadů za hodinu per uživatel ─────
    const { limited } = rateLimiter.check(`upload:${session.id}`, LIMITS.upload);
    if (limited) {
      return NextResponse.json(
        { error: "Překročen limit nahrávání (20/hod). Zkuste to za hodinu.", code: "RATE_LIMITED" },
        { status: 429, headers: { "X-Request-ID": requestId } }
      );
    }

    // ── Tým uživatele ─────────────────────────────────────────────
    const team = await prisma.team.findFirst({
      where: { organizationId: session.organizationId },
    });
    if (!team) throw new NotFoundError("Tým");

    // ── Inicializace storage ──────────────────────────────────────
    await initStorage();

    // ── Parsování multipart streamu ───────────────────────────────
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Očekává se multipart/form-data požadavek", code: "INVALID_CONTENT_TYPE" },
        { status: 400, headers: { "X-Request-ID": requestId } }
      );
    }

    const maxMb   = env.MAX_UPLOAD_MB ?? 200;
    const demoId  = uuidv4();
    let   mapName      = "de_mirage";
    let   matchType    = "SCRIM";
    let   notes        = "";
    let   origFilename = "";
    let   fileWritten  = false;
    let   fileSizeBytes = 0;
    let   headerValidated = false;

    // Promise která se splní po zparsování celého multipart requestu
    const parsed = await new Promise<{ ok: boolean; error?: string }>(
      (resolve) => {
        const bb = busboy({
          headers: { "content-type": contentType },
          limits: {
            fileSize: maxMb * 1024 * 1024,
            files:    1,  // Max 1 soubor
            fields:   10,
          },
        });

        let fileStreamRef: NodeJS.ReadableStream | null = null;
        let filePromise: Promise<void> = Promise.resolve();

        // ─── Textová pole formuláře ────────────────────────────────
        bb.on("field", (name, value) => {
          if (name === "mapName"   && VALID_MAPS.has(value))       mapName   = value;
          if (name === "matchType" && VALID_MATCH_TYPES.has(value)) matchType = value;
          if (name === "notes")    notes = value.slice(0, 500);
        });

        // ─── Soubor ─────────────────────────────────────────────────
        bb.on("file", (_fieldname, fileStream, info) => {
          origFilename = info.filename || "demo.dem";

          // Validace přípony souboru
          const metaCheck = validateUploadMeta(origFilename, 1, maxMb);
          if (!metaCheck.valid) {
            fileStream.resume(); // Vyprázdnit stream
            resolve({ ok: false, error: metaCheck.error });
            return;
          }

          // Zachytit první chunk pro validaci magic bytes
          let headerChecked = false;

          fileStream.on("data", (chunk: Buffer) => {
            fileSizeBytes += chunk.length;

            if (!headerChecked) {
              headerChecked = true;
              const validation = validateDemoHeader(chunk);
              if (!validation.valid) {
                fileStream.destroy(new Error(validation.error));
                return;
              }
              headerValidated = true;
              logger.info("Demo hlavička validována", {
                demoId,
                format: validation.format,
                requestId,
              });
            }
          });

          fileStream.on("limit", () => {
            fileStream.destroy(
              new Error(`Soubor je příliš velký. Maximum: ${maxMb} MB`)
            );
          });

          // Stream souboru na disk
          fileStreamRef = fileStream;
          filePromise = writeDemoStream(demoId, fileStream)
            .then(() => { fileWritten = true; })
            .catch((err: Error) => {
              resolve({ ok: false, error: err.message });
            });
        });

        // ─── Dokončení busboy parsování ────────────────────────────
        bb.on("finish", async () => {
          await filePromise;
          if (!fileWritten) {
            resolve({ ok: false, error: "Soubor nebyl nahrán nebo je poškozen" });
            return;
          }
          if (!headerValidated) {
            resolve({ ok: false, error: "Nelze ověřit formát souboru" });
            return;
          }
          resolve({ ok: true });
        });

        bb.on("error", (err: Error) => {
          resolve({ ok: false, error: err.message });
        });

        // ─── Pipe Web ReadableStream → Node.js busboy ──────────────
        if (request.body) {
          const nodeStream = Readable.fromWeb(
            request.body as import("stream/web").ReadableStream
          );
          nodeStream.pipe(bb);
          nodeStream.on("error", (err) => {
            resolve({ ok: false, error: `Chyba čtení požadavku: ${err.message}` });
          });
        } else {
          resolve({ ok: false, error: "Tělo požadavku je prázdné" });
        }
      }
    );

    // ── Výsledek parsování ────────────────────────────────────────
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error ?? "Nahrání selhalo", code: "UPLOAD_FAILED" },
        { status: 400, headers: { "X-Request-ID": requestId } }
      );
    }

    // Finální validace velikosti
    const sizeCheck = validateUploadMeta(origFilename, fileSizeBytes, maxMb);
    if (!sizeCheck.valid) {
      return NextResponse.json(
        { error: sizeCheck.error, code: "FILE_TOO_LARGE" },
        { status: 413, headers: { "X-Request-ID": requestId } }
      );
    }

    const storageKey = getDemoStorageKey(demoId);

    // ── Uložení záznamu dema do DB ────────────────────────────────
    const demo = await prisma.demo.create({
      data: {
        id:               demoId,
        filename:         origFilename,
        originalFilename: origFilename,
        mapName,
        matchType:        matchType as MatchType,
        fileSize:         fileSizeBytes,
        storageKey,
        status:           DemoStatus.UPLOADED,
        teamId:           team.id,
        uploadedById:     session.id,
        importSource: {
          create: {
            sourceType: "upload",
          },
        },
      },
    });

    logger.info("Demo soubor přijat", {
      demoId,
      filename:   origFilename,
      sizeBytes:  fileSizeBytes,
      mapName,
      matchType,
      userId:     session.id,
      requestId,
    });

    // ── Zařazení do BullMQ fronty ─────────────────────────────────
    await prisma.demo.update({
      where: { id: demoId },
      data:  { status: DemoStatus.QUEUED },
    });

    let jobId: string | null = null;
    try {
      jobId = await enqueueDemoParse({
        demoId,
        teamId:     team.id,
        userId:     session.id,
        mapName,
        matchType,
        sourceType: "upload",
      });

      logger.info("Demo zařazeno do fronty", { demoId, jobId, requestId });
    } catch (queueErr) {
      // Fronta není dostupná (Redis offline) – demo zůstane v QUEUED stavu
      // Worker ho zpracuje jakmile se Redis obnoví
      logger.warn("BullMQ fronta není dostupná, demo čeká", {
        demoId,
        err: queueErr,
        requestId,
      });
    }

    return NextResponse.json(
      {
        demoId,
        storageKey,
        filename:   origFilename,
        sizeBytes:  fileSizeBytes,
        mapName,
        matchType,
        status:     "queued",
        jobId,
        message:    "Demo nahráno a zařazeno do fronty ke zpracování.",
      },
      { status: 201, headers: { "X-Request-ID": requestId } }
    );

  } catch (err) {
    return handleApiError(err, requestId);
  }
}
