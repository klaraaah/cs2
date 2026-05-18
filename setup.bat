@echo off
:: ============================================================
::  RoundForge AI – Windows Setup (CMD verze)
::  Spustit dvojklikem nebo z příkazové řádky:
::    cd /d "C:\Users\homolkova\Weby\cs2 asistent\roundforge-ai"
::    setup.bat
:: ============================================================

cd /d "%~dp0"

echo.
echo ============================================================
echo   RoundForge AI - Windows Setup
echo ============================================================
echo.

:: Ověření Node.js
echo [1/5] Overuji Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo   CHYBA: Node.js neni nainstalovan!
    echo   Stahnete z: https://nodejs.org ^(LTS verze^)
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('node --version') do echo       Node.js: %%i  OK

:: npm install
echo.
echo [2/5] Instaluji zavislosti ^(npm install^)...
call npm install
if errorlevel 1 (
    echo   CHYBA: npm install selhal
    pause
    exit /b 1
)
echo       Zavislosti nainstalovany  OK

:: .env soubor
echo.
echo [3/5] Kontroluji .env soubor...
if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo       Vytvoren .env ze .env.example  OK
) else (
    echo       .env jiz existuje  OK
)

:: Prisma
echo.
echo [4/5] Generuji Prisma klienta a aplikuji schema...
call npx prisma generate
if errorlevel 1 goto :db_error

call npx prisma db push --accept-data-loss
if errorlevel 1 goto :db_error

call npx tsx prisma/seed.ts
if errorlevel 1 (
    echo   VAROVANI: Seed selhal ^(zkontrolujte .env^)
) else (
    echo       Schema a seed data OK
)
goto :start_dev

:db_error
echo.
echo   CHYBA: Databaze neni dostupna!
echo.
echo   Moznosti:
echo   A^) Docker Desktop: https://www.docker.com/products/docker-desktop
echo      Po instalaci spustte: docker compose up -d db
echo.
echo   B^) PostgreSQL pro Windows: https://www.postgresql.org/download/windows/
echo      Vytvorte databazi 'roundforge' a upravte DATABASE_URL v .env
echo.
echo   C^) Supabase ^(cloud, zdarma^): https://supabase.com
echo      Zkopirujte connection string do DATABASE_URL v .env
echo.
pause
exit /b 1

:start_dev
echo.
echo [5/5] Spoustim vyvojovy server...
echo.
echo ============================================================
echo   Aplikace bezi na: http://localhost:3000
echo.
echo   Prihlaseni:
echo   Email:  jana@storm-esports.cz
echo   Heslo:  heslo123
echo ============================================================
echo.
call npm run dev
