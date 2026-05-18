# ============================================================
#  RoundForge AI – Windows Setup Skript (PowerShell)
#  Spustit z adresáře projektu:
#    cd "C:\Users\homolkova\Weby\cs2 asistent\roundforge-ai"
#    Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
#    .\setup.ps1
# ============================================================

$ErrorActionPreference = "Stop"
$ProjectDir = $PSScriptRoot

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  RoundForge AI – Instalace a spuštění" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# ─── Krok 1: Ověření Node.js ─────────────────────────────────
Write-Host "[1/6] Ověřuji Node.js..." -ForegroundColor Yellow
try {
    $nodeVersion = node --version 2>&1
    Write-Host "      Node.js: $nodeVersion  OK" -ForegroundColor Green
} catch {
    Write-Host ""
    Write-Host "  CHYBA: Node.js není nainstalován!" -ForegroundColor Red
    Write-Host "  Stáhněte z: https://nodejs.org (LTS verze)" -ForegroundColor White
    exit 1
}

# ─── Krok 2: npm install ──────────────────────────────────────
Write-Host "[2/6] Instaluji npm závislosti..." -ForegroundColor Yellow
Set-Location $ProjectDir
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "  CHYBA: npm install selhal" -ForegroundColor Red
    exit 1
}
Write-Host "      Závislosti nainstalovány  OK" -ForegroundColor Green

# ─── Krok 3: .env soubor ─────────────────────────────────────
Write-Host "[3/6] Kontroluji .env soubor..." -ForegroundColor Yellow
if (-not (Test-Path "$ProjectDir\.env")) {
    Copy-Item "$ProjectDir\.env.example" "$ProjectDir\.env"
    Write-Host "      Vytvořen .env ze .env.example  OK" -ForegroundColor Green
} else {
    Write-Host "      .env již existuje  OK" -ForegroundColor Green
}

# ─── Krok 4: Databáze ────────────────────────────────────────
Write-Host "[4/6] Nastavuji databázi..." -ForegroundColor Yellow

# Zjistíme, jestli je k dispozici Docker
$dockerOk = $false
try {
    $dockerVersion = docker --version 2>&1
    if ($dockerVersion -like "*Docker version*") {
        $dockerOk = $true
        Write-Host "      Docker nalezen: $dockerVersion" -ForegroundColor Green
    }
} catch { }

if ($dockerOk) {
    Write-Host "      Spouštím PostgreSQL přes Docker..." -ForegroundColor Yellow
    docker compose up -d db
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  VAROVÁNÍ: Docker Compose selhal. Zkuste ruční instalaci PostgreSQL." -ForegroundColor Yellow
        $dockerOk = $false
    } else {
        Write-Host "      PostgreSQL běží v Docker kontejneru  OK" -ForegroundColor Green
        Write-Host "      Čekám 3 sekundy na start databáze..." -ForegroundColor Yellow
        Start-Sleep -Seconds 3
    }
}

if (-not $dockerOk) {
    Write-Host ""
    Write-Host "  Docker není dostupný. Možnosti:" -ForegroundColor Yellow
    Write-Host "  A) Nainstalujte Docker Desktop: https://www.docker.com/products/docker-desktop" -ForegroundColor White
    Write-Host "  B) Nainstalujte PostgreSQL přímo: https://www.postgresql.org/download/windows/" -ForegroundColor White
    Write-Host "  C) Použijte Supabase (cloud, zdarma): https://supabase.com" -ForegroundColor White
    Write-Host ""
    Write-Host "  Po instalaci spusťte znovu: .\setup.ps1" -ForegroundColor White
    Write-Host ""

    $choice = Read-Host "  Chcete pokračovat s existující DB nebo přerušit? [ano/ne]"
    if ($choice -ne "ano") {
        exit 0
    }
}

# ─── Krok 5: Prisma migrate + seed ───────────────────────────
Write-Host "[5/6] Aplikuji databázové schema a seed data..." -ForegroundColor Yellow

npx prisma generate
if ($LASTEXITCODE -ne 0) {
    Write-Host "  CHYBA: Prisma generate selhal" -ForegroundColor Red
    exit 1
}

npx prisma db push --accept-data-loss
if ($LASTEXITCODE -ne 0) {
    Write-Host "  CHYBA: Prisma db push selhal" -ForegroundColor Red
    Write-Host "  Zkontrolujte DATABASE_URL v .env souboru" -ForegroundColor Yellow
    exit 1
}

npx tsx prisma/seed.ts
if ($LASTEXITCODE -ne 0) {
    Write-Host "  VAROVÁNÍ: Seed selhal (databáze může být prázdná)" -ForegroundColor Yellow
} else {
    Write-Host "      Schema a seed data aplikovány  OK" -ForegroundColor Green
}

# ─── Krok 6: Spuštění ────────────────────────────────────────
Write-Host "[6/6] Spouštím vývojový server..." -ForegroundColor Yellow
Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  Aplikace bude dostupná na: http://localhost:3000" -ForegroundColor Green
Write-Host ""
Write-Host "  Přihlašovací údaje:" -ForegroundColor White
Write-Host "  Email:  jana@storm-esports.cz" -ForegroundColor White
Write-Host "  Heslo:  heslo123" -ForegroundColor White
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""

npm run dev
