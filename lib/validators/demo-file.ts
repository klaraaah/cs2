/**
 * Validace CS2 .dem souboru.
 *
 * CS2 demo formáty:
 *  - CS2 (ProtoBuf, od 2023): magic bytes "PBDEMS2\0" (0x50 0x42 0x44 0x45 0x4D 0x53 0x32 0x00)
 *  - CS:GO (Source engine):   magic bytes "HL2DEMO\0" (0x48 0x4C 0x32 0x44 0x45 0x4D 0x4F 0x00)
 *
 * Validujeme první 8 bajtů souboru (hlavička).
 * Toto probíhá PŘED uložením souboru na disk (z prvního bufferu streamu).
 */

// ─── CS2 magic bytes ──────────────────────────────────────────

/** CS2 ProtoBuf demo formát (nový od CS2 release 2023) */
const CS2_MAGIC = Buffer.from([0x50, 0x42, 0x44, 0x45, 0x4d, 0x53, 0x32, 0x00]);

/** CS:GO Source Engine demo formát (starší, stále může být přijat) */
const CSGO_MAGIC = Buffer.from([0x48, 0x4c, 0x32, 0x44, 0x45, 0x4d, 0x4f, 0x00]);

const HEADER_SIZE = 8; // Minimum bajtů pro validaci

// ─── Typy ─────────────────────────────────────────────────────

export type DemoFormat = "cs2_protobuf" | "csgo_source" | "unknown";

export interface ValidationResult {
  valid:   boolean;
  format:  DemoFormat;
  error?:  string;
}

// ─── Funkce ───────────────────────────────────────────────────

/**
 * Ověří hlavičku .dem souboru z Buffer (prvních N bajtů).
 * Volat z busboy stream handleru po přijetí prvního chunku.
 */
export function validateDemoHeader(headerBytes: Buffer): ValidationResult {
  if (headerBytes.length < HEADER_SIZE) {
    return {
      valid:  false,
      format: "unknown",
      error:  `Soubor je příliš malý (${headerBytes.length} B) – minimálně ${HEADER_SIZE} B očekáváno`,
    };
  }

  const header = headerBytes.subarray(0, HEADER_SIZE);

  if (header.equals(CS2_MAGIC)) {
    return { valid: true, format: "cs2_protobuf" };
  }

  if (header.equals(CSGO_MAGIC)) {
    return { valid: true, format: "csgo_source" };
  }

  // Zobraz actual bytes pro debugging
  const hexActual = Array.from(header)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");

  return {
    valid:  false,
    format: "unknown",
    error:  `Neplatný formát souboru. Očekává se CS2 nebo CS:GO .dem soubor.\nNalezeno: ${hexActual}`,
  };
}

/**
 * Ověří název souboru – musí končit .dem.
 */
export function validateDemoFilename(filename: string): boolean {
  return filename.toLowerCase().endsWith(".dem");
}

/**
 * Ověří velikost souboru v bajtech.
 * max: 200 MB (konfigurovatelné přes MAX_UPLOAD_MB env)
 */
export function validateDemoFileSize(
  sizeBytes: number,
  maxMb = 200
): { valid: boolean; error?: string } {
  const maxBytes = maxMb * 1024 * 1024;

  if (sizeBytes <= 0) {
    return { valid: false, error: "Soubor je prázdný" };
  }

  if (sizeBytes > maxBytes) {
    return {
      valid: false,
      error: `Soubor je příliš velký (${(sizeBytes / 1e6).toFixed(1)} MB). Maximum: ${maxMb} MB`,
    };
  }

  return { valid: true };
}

/**
 * Kompletní validace metadat uploadu.
 */
export function validateUploadMeta(filename: string, sizeBytes: number, maxMb = 200) {
  if (!validateDemoFilename(filename)) {
    return { valid: false as const, error: "Soubor musí mít příponu .dem" };
  }

  const sizeCheck = validateDemoFileSize(sizeBytes, maxMb);
  if (!sizeCheck.valid) {
    return { valid: false as const, error: sizeCheck.error! };
  }

  return { valid: true as const };
}
