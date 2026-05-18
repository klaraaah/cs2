# RoundForge AI — Demo Ingestion System

## Architektura

```
[Browser]
  │  XHR multipart upload (s progress)
  ▼
[Next.js API: /api/demos/upload]
  │  Busboy stream → disk (./uploads/{demoId}.dem)
  │  Validace CS2 magic bytes (PBDEMS2 / HL2DEMO)
  │  Vytvoří DB záznam (status: UPLOADED → QUEUED)
  ▼
[Redis / BullMQ fronta: "demo-parse"]
  │
  ▼
[Worker process (scripts/start-worker.ts)]
  │  PARSING → ANALYZING → DONE
  │  Ukládá: Match, Round, RoundPlayer, KillEvent, PositionSample
  ▼
[PostgreSQL]
  │
  ▼
[Browser: polling /api/demos/{id}]
  └─ Zobrazí výsledek po DONE
```

## Spuštění pro vývoj

### Požadavky
- Node.js 20+
- PostgreSQL 16 (nebo Docker)
- Redis 7 (nebo Docker)

### 1. Spustit infrastrukturu
```bash
cd roundforge-ai
docker-compose up db redis -d
```

### 2. Nainstalovat závislosti
```bash
npm install
```

### 3. Nastavit databázi
```bash
npm run db:push    # Vytvoří tabulky z Prisma schématu
npm run db:seed    # Naplní testovacími daty
```

### 4. Spustit vše najednou (doporučeno)
```bash
npm run dev:full   # Spustí Next.js + Worker souběžně
```

Nebo v oddělených terminálech:
```bash
# Terminál 1: Next.js dev server
npm run dev

# Terminál 2: BullMQ worker
npm run worker
```

## Processing stavy

| Stav       | Popis                                        |
|------------|----------------------------------------------|
| UPLOADED   | Soubor na disku, čeká na zařazení do fronty  |
| QUEUED     | Zařazen do BullMQ fronty                     |
| PARSING    | Worker parsuje .dem soubor                   |
| ANALYZING  | Post-parse analýza (tagging, economy)        |
| DONE       | Vše dokončeno, analýza dostupná              |
| ERROR      | Parsování nebo analýza selhala               |

## Způsoby importu

### 1. Přímý upload souboru
- Drag & drop nebo výběr souboru
- Max 200 MB (konfigurovatelné MAX_UPLOAD_MB)
- Upload progress přes XMLHttpRequest
- Parsing progress přes polling

### 2. FACEIT import
- URL: `https://www.faceit.com/en/cs2/room/{matchId}`
- Vyžaduje `FACEIT_API_KEY` v `.env`
- Stahuje demo přes FACEIT Data API v4

### 3. URL import
- Přímý odkaz na .dem soubor
- Soubor musí být veřejně dostupný
- Validuje CS2 magic bytes po stažení

## Validace .dem souboru

```
CS2 (ProtoBuf):  magic bytes = "PBDEMS2\0" (0x50 0x42 0x44 0x45 0x4D 0x53 0x32 0x00)
CS:GO (Source):  magic bytes = "HL2DEMO\0" (0x48 0x4C 0x32 0x44 0x45 0x4D 0x4F 0x00)
```

## Produkční nasazení

### Docker Compose (doporučeno pro MVP)
```bash
docker-compose up -d  # Spustí app + worker + db + redis
```

### Worker škálování
```bash
docker-compose up --scale worker=3  # 3 instance workeru
```

### Env proměnné pro produkci
```
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
JWT_SECRET=<32+ náhodných znaků>
UPLOADS_DIR=/app/uploads
MAX_UPLOAD_MB=200
WORKER_CONCURRENCY=4
NODE_ENV=production
```

## Přechod na skutečný CS2 parser

Nahradit mock parser v `lib/queue/worker.ts`:

```typescript
// Stávající (mock):
const { generateMockRoundsFromFile } = await import("@/lib/demo-parser/mock-parser");
const parsedRounds = await generateMockRoundsFromFile(demoId, mapName, onProgress);

// Produkční (skutečný parser):
// npm install @laihoe/demoparser2
const { DemoParser } = await import("@laihoe/demoparser2");
const filePath = getDemoFilePath(demoId);
// ... parsing logic
```

Parser rozhraní je záměrně abstrahované. `ParsedRound[]` typ z `mock-parser.ts`
zůstane stejný – stačí implementovat konverzi dat z @laihoe/demoparser2.
