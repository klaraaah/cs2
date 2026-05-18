/**
 * Lokální souborový storage pro .dem soubory.
 *
 * Odpovědnosti:
 *  - Inicializace adresáře při startu
 *  - Uložení streamovaného souboru na disk
 *  - Čtení souboru (pro worker)
 *  - Smazání souboru (GDPR, error cleanup)
 *  - Výpočet cesty k souboru
 *
 * V produkci: nahradit AWS S3 / MinIO presigned URL mechanismem.
 * Rozhraní je záměrně abstrahované pro jednoduchou výměnu backend storage.
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

// ─── Konfigurace ──────────────────────────────────────────────

const UPLOADS_DIR = path.resolve(env.UPLOADS_DIR ?? "./uploads");

// ─── Inicializace adresáře ────────────────────────────────────

/**
 * Inicializuje uploads adresář. Volat jednou při startu aplikace/workeru.
 */
export async function initStorage(): Promise<void> {
  await fsp.mkdir(UPLOADS_DIR, { recursive: true });
  logger.info("Storage inicializován", { uploadsDir: UPLOADS_DIR });
}

// ─── Cesty ────────────────────────────────────────────────────

/**
 * Vrátí absolutní cestu k .dem souboru daného dema.
 */
export function getDemoFilePath(demoId: string): string {
  return path.join(UPLOADS_DIR, `${demoId}.dem`);
}

/**
 * Vrátí storage key (relativní cesta) pro uložení do DB.
 */
export function getDemoStorageKey(demoId: string): string {
  return `demos/${demoId}.dem`;
}

// ─── Write: stream do souboru ─────────────────────────────────

export interface WriteResult {
  path:      string;
  storageKey: string;
  sizeBytes: number;
}

/**
 * Zapíše Node.js Readable stream do souboru na disku.
 * Vhodné pro streamované nahrávání velkých souborů (do 200 MB) bez bufferu v paměti.
 *
 * @param demoId  ID dema (používá se jako název souboru)
 * @param stream  Node.js Readable stream (busboy file stream)
 * @returns       Informace o zapsaném souboru
 */
export async function writeDemoStream(
  demoId: string,
  stream: NodeJS.ReadableStream
): Promise<WriteResult> {
  await initStorage();

  const filePath   = getDemoFilePath(demoId);
  const storageKey = getDemoStorageKey(demoId);

  return new Promise((resolve, reject) => {
    const writeStream = fs.createWriteStream(filePath);
    let bytesWritten  = 0;

    stream.on("data", (chunk: Buffer) => {
      bytesWritten += chunk.length;
    });

    stream.pipe(writeStream);

    writeStream.on("finish", () => {
      logger.info("Demo soubor uložen", { demoId, filePath, bytesWritten });
      resolve({ path: filePath, storageKey, sizeBytes: bytesWritten });
    });

    writeStream.on("error", (err) => {
      logger.error("Chyba při ukládání demo souboru", { demoId, err });
      // Cleanup neúplného souboru
      fsp.unlink(filePath).catch(() => {});
      reject(err);
    });

    stream.on("error", (err) => {
      writeStream.destroy();
      fsp.unlink(filePath).catch(() => {});
      reject(err);
    });
  });
}

/**
 * Stáhne soubor z URL a uloží ho na disk.
 * Používá se pro FACEIT a URL import.
 */
export async function downloadDemoFromUrl(
  demoId: string,
  url: string,
  onProgress?: (downloadedBytes: number, totalBytes: number | null) => void
): Promise<WriteResult> {
  await initStorage();

  const filePath   = getDemoFilePath(demoId);
  const storageKey = getDemoStorageKey(demoId);

  logger.info("Stahování demo souboru", { demoId, url });

  const response = await fetch(url, {
    headers: {
      "User-Agent": "RoundForge-AI/1.0 (post-match demo analysis)",
    },
  });

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} při stahování demo souboru: ${response.statusText}`
    );
  }

  const contentLength = response.headers.get("content-length");
  const totalBytes    = contentLength ? parseInt(contentLength, 10) : null;

  if (!response.body) {
    throw new Error("Response body je prázdný");
  }

  return new Promise((resolve, reject) => {
    const writeStream   = fs.createWriteStream(filePath);
    let downloadedBytes = 0;

    const reader = response.body!.getReader();

    async function pump() {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            writeStream.end();
            break;
          }
          downloadedBytes += value.length;
          onProgress?.(downloadedBytes, totalBytes);
          if (!writeStream.write(Buffer.from(value))) {
            // Backpressure – počkáme na drain
            await new Promise<void>((r) => writeStream.once("drain", r));
          }
        }
      } catch (err) {
        writeStream.destroy();
        fsp.unlink(filePath).catch(() => {});
        reject(err);
      }
    }

    writeStream.on("finish", () => {
      logger.info("Demo stažen", { demoId, downloadedBytes });
      resolve({ path: filePath, storageKey, sizeBytes: downloadedBytes });
    });

    writeStream.on("error", (err) => {
      fsp.unlink(filePath).catch(() => {});
      reject(err);
    });

    pump();
  });
}

// ─── Read ─────────────────────────────────────────────────────

/**
 * Vrátí první N bajtů souboru pro validaci hlavičky.
 */
export async function readDemoHeader(demoId: string, bytes = 16): Promise<Buffer> {
  const filePath = getDemoFilePath(demoId);
  const fd       = await fsp.open(filePath, "r");
  const buffer   = Buffer.alloc(bytes);

  try {
    await fd.read(buffer, 0, bytes, 0);
    return buffer;
  } finally {
    await fd.close();
  }
}

/**
 * Ověří zda soubor existuje na disku.
 */
export async function demoFileExists(demoId: string): Promise<boolean> {
  const filePath = getDemoFilePath(demoId);
  try {
    await fsp.access(filePath);
    return true;
  } catch {
    return false;
  }
}

// ─── Delete ───────────────────────────────────────────────────

/**
 * Smaže .dem soubor z disku.
 * GDPR: volat při smazání dema nebo vypršení retention policy.
 */
export async function deleteDemoFile(demoId: string): Promise<void> {
  const filePath = getDemoFilePath(demoId);
  try {
    await fsp.unlink(filePath);
    logger.info("Demo soubor smazán", { demoId, filePath });
  } catch (err: unknown) {
    // ENOENT = soubor neexistuje – to je OK
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.error("Chyba při mazání demo souboru", { demoId, err });
      throw err;
    }
  }
}

// ─── Stats ────────────────────────────────────────────────────

/**
 * Vrátí velikost souboru v bajtech (nebo null pokud neexistuje).
 */
export async function getDemoFileSize(demoId: string): Promise<number | null> {
  const filePath = getDemoFilePath(demoId);
  try {
    const stat = await fsp.stat(filePath);
    return stat.size;
  } catch {
    return null;
  }
}
