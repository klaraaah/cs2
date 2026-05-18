# RoundForge AI

Profesionální webová SaaS platforma pro post-match analýzu CS2 demo souborů.  
Určena pro CS2 kouče, analytiky, IGL a týmy.

> ⚠️ **Bezpečnostní pravidla:** Žádné cheaty. Žádný přístup k živé paměti CS2. Žádné overlay. Žádné real-time rady. Výhradně post-match analýza.

---

## Rychlý start — Windows

### Krok 1: Přejděte do správné složky

Otevřete **Příkazový řádek** (cmd) nebo **PowerShell** a napište:

```cmd
cd /d "C:\Users\homolkova\Weby\cs2 asistent\roundforge-ai"
```

> ⚠️ Důležité: `/d` je potřeba při přechodu na jiný disk nebo při mezerách v cestě.  
> Ověřte, že jste ve správné složce: příkazový řádek musí zobrazovat  
> `C:\Users\homolkova\Weby\cs2 asistent\roundforge-ai>`

### Krok 2: Automatická instalace (nejjednodušší)

**PowerShell:**
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\setup.ps1
```

**CMD:**
```cmd
setup.bat
```

Skript automaticky: nainstaluje závislosti → zkontroluje .env → spustí databázi → aplikuje schema → načte testovací data → spustí server.

---

## Ruční instalace krok za krokem

### Předpoklady
- **Node.js 20+** — stáhnout z [nodejs.org](https://nodejs.org) (LTS verze)
- **Databáze** — viz možnosti níže

### 1. Přejít do složky projektu

```cmd
cd /d "C:\Users\homolkova\Weby\cs2 asistent\roundforge-ai"
```

### 2. Instalace závislostí

```cmd
npm install
```

### 3. Databáze — vyberte jednu z možností

#### Možnost A: Docker Desktop (doporučeno pro lokální vývoj)

1. Stáhněte a nainstalujte [Docker Desktop](https://www.docker.com/products/docker-desktop)
2. Po instalaci restartujte počítač
3. Spusťte Docker Desktop (musí běžet v systray)
4. V projektu spusťte:

```cmd
docker compose up -d db
```

PostgreSQL poběží na `localhost:5432`, databáze `roundforge`, heslo `roundforge`.

#### Možnost B: Lokální PostgreSQL

1. Stáhněte [PostgreSQL pro Windows](https://www.postgresql.org/download/windows/)
2. Při instalaci nastavte heslo pro uživatele `postgres`
3. Po instalaci otevřete **pgAdmin** nebo **psql** a vytvořte databázi:

```sql
CREATE USER roundforge WITH PASSWORD 'roundforge';
CREATE DATABASE roundforge OWNER roundforge;
```

4. Upravte `.env` soubor:

```
DATABASE_URL="postgresql://roundforge:roundforge@localhost:5432/roundforge"
```

#### Možnost C: Supabase (cloud, zdarma, bez instalace)

1. Jděte na [supabase.com](https://supabase.com) → New Project
2. Vytvořte projekt (zdarma)
3. V dashboardu: **Settings → Database → Connection string → URI**
4. Zkopírujte connection string do `.env`:

```
DATABASE_URL="postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres"
```

### 4. Prostředí (.env)

```cmd
copy .env.example .env
```

Soubor `.env` je předvyplněn pro Docker. Pokud používáte jinou DB, upravte `DATABASE_URL`.

### 5. Schema a testovací data

```cmd
npx prisma generate
npx prisma db push
npx tsx prisma/seed.ts
```

### 6. Spuštění

```cmd
npm run dev
```

Aplikace běží na **http://localhost:3000**

---

## Přihlašovací údaje (testovací)

| Jméno | Email | Heslo | Role |
|---|---|---|---|
| Jana Procházková | jana@storm-esports.cz | heslo123 | Kouč |
| Martin Novák | martin@storm-esports.cz | heslo123 | Vlastník |
| Tomáš Beneš | tomas@storm-esports.cz | heslo123 | Analytik |

---

## Řešení problémů

### `'docker' is not recognized`
Docker Desktop není nainstalován. Použijte [Možnost B](#možnost-b-lokální-postgresql) nebo [Možnost C](#možnost-c-supabase-cloud-zdarma-bez-instalace).

### `cd "cs2 asistent/roundforge-ai"` nefunguje
Na Windows jsou lomítka opačně a mezery v cestě vyžadují uvozovky:
```cmd
cd /d "C:\Users\homolkova\Weby\cs2 asistent\roundforge-ai"
```

### `npm error: Could not read package.json`
Jste ve špatné složce. Ověřte příkazem:
```cmd
dir package.json
```
Pokud soubor neexistuje, nejste ve složce projektu. Použijte `cd /d` s úplnou cestou výše.

### `prisma db push` selže s chybou připojení
- Ověřte, že PostgreSQL nebo Docker kontejner běží
- Zkontrolujte `DATABASE_URL` v souboru `.env`
- Docker: `docker compose ps` — kontejner `roundforge_db` musí být `running`

### Port 3000 je obsazený
```cmd
npx next dev -p 3001
```

### PowerShell: `cannot be loaded because running scripts is disabled`
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\setup.ps1
```

---

## Struktura projektu

```
roundforge-ai/
├── app/
│   ├── (auth)/login/              # Přihlašovací stránka
│   ├── (dashboard)/               # Chráněné stránky (vyžadují přihlášení)
│   │   ├── page.tsx               # Dashboard
│   │   ├── demo/                  # Seznam, upload, detail, kola, economy, report
│   │   ├── team/                  # Správa týmu
│   │   └── opponents/             # Příprava na soupeře
│   └── api/                       # REST API endpointy
│       ├── auth/                  # Login, logout, me
│       ├── demos/                 # CRUD dem, process, rounds, economy, report
│       ├── comments/              # Komentáře
│       ├── team/                  # Tým a hráči
│       └── health/                # Health check
├── components/
│   ├── ui/                        # shadcn/ui komponenty
│   ├── layout/                    # Sidebar, Header
│   ├── rounds/                    # RoundTagBadge
│   ├── economy/                   # EconomyChart (Recharts)
│   └── mapcontrol/                # MapControlView (Canvas)
├── lib/
│   ├── prisma.ts                  # DB singleton
│   ├── auth.ts                    # JWT autentifikace
│   ├── env.ts                     # Validace env proměnných (Zod)
│   ├── errors.ts                  # Error třídy + centrální handler
│   ├── logger.ts                  # Strukturované logy
│   ├── rate-limit.ts              # In-memory rate limiter
│   ├── utils.ts                   # Pomocné funkce (češtinizace)
│   ├── validators/                # Zod schémata pro všechny API vstupy
│   ├── demo-parser/               # Mock CS2 parser + tag engine (8 pravidel)
│   ├── economy/                   # Buy type, risk score, doporučení
│   ├── mapzones/                  # Zóny Mirage, Inferno, Ancient
│   └── report/                    # Coach report generátor
├── prisma/
│   ├── schema.prisma              # 13 DB modelů
│   └── seed.ts                    # Česká testovací data
├── middleware.ts                  # Centrální auth guard (Edge)
├── instrumentation.ts             # Startup validace
├── docker-compose.yml             # PostgreSQL + Redis + App
├── Dockerfile
├── setup.bat                      # Windows CMD setup skript
├── setup.ps1                      # Windows PowerShell setup skript
├── SECURITY.md                    # Bezpečnostní dokumentace
└── README.md
```

---

## Dostupné příkazy

Všechny příkazy spouštějte ze složky projektu (`cd /d "C:\Users\...\roundforge-ai"`):

```cmd
npm run dev          # Vývojový server na http://localhost:3000
npm run build        # Produkční build
npm run start        # Spuštění produkčního buildu

npx prisma generate  # Vygenerovat Prisma Client
npx prisma db push   # Aplikovat schema na DB (bez migrace)
npx tsx prisma/seed.ts   # Načíst testovací data
npx prisma studio    # Databázový prohlížeč (http://localhost:5555)
```

---

## API Reference

Všechny endpointy vyžadují přihlášení (cookie `rf_session`).

```
GET  /api/health                      ← Veřejný, bez přihlášení

POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/me

GET  /api/demos                       ?map=de_mirage&type=SCRIM&status=DONE
POST /api/demos
GET  /api/demos/:id
PATCH /api/demos/:id
DELETE /api/demos/:id
POST /api/demos/:id/process           ← Spustí mock parser
GET  /api/demos/:id/rounds            ?tag=LOST_5V3&side=ct
GET  /api/demos/:id/rounds/:roundId
PATCH /api/demos/:id/rounds/:roundId
GET  /api/demos/:id/economy
GET  /api/demos/:id/mapcontrol        ?round=5
GET  /api/demos/:id/report

GET  /api/team
POST /api/comments
```

---

## Tech Stack

| Vrstva | Technologie |
|---|---|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, shadcn/ui |
| Grafy | Recharts (Economy Twin), Canvas API (Map Control) |
| Backend | Next.js App Router API Routes |
| Databáze | PostgreSQL 16 + Prisma ORM |
| Auth | jose (JWT) + bcryptjs |
| Validace | Zod (všechny API vstupy) |
| Infra | Docker Compose |

---

## Bezpečnost

Kompletní bezpečnostní dokumentace: [SECURITY.md](./SECURITY.md)

Stručně:
- **Edge Middleware** — JWT ověřen před každým requestem
- **Zod validace** — všechny API vstupy validovány + HTML sanitizace
- **Rate limiting** — login 5×/15min, upload 20×/hod
- **Security headers** — CSP, HSTS, X-Frame-Options, ...
- **Strukturované logy** — JSON v produkci, žádný PII únik
- **Env validace** — startup fail při chybějících proměnných

---

*RoundForge AI v0.1.0 · Vyvinuto pro CS2 komunitu v ČR/SK*
