# RoundForge AI – Bezpečnostní dokumentace

Tento dokument popisuje bezpečnostní opatření implementovaná v aplikaci.

---

## 1. Autentifikace a session

### middleware.ts — centrální auth guard
- Každý request prochází Next.js Edge Middleware PŘED dosažením jakékoli page nebo API route
- JWT token je ověřen pomocí `jose` (edge-compatible, bez Node.js závislostí)
- Neplatný nebo expirovaný token → automatické smazání cookie + redirect na /login
- Každý request dostane unikátní `X-Request-ID` (UUID v4) pro korelaci logů
- User ID, role a organizationID jsou injektovány do request hlaviček pro downstream handlery

### JWT bezpečnost
- Algoritmus: **HS256** (HMAC-SHA256)
- Expirace: **7 dní** (access token)
- Storage: **HTTP-only cookie** (nedostupné JavaScriptu v prohlížeči)
- SameSite: `lax` (ochrana před CSRF)
- Secure flag: automaticky v produkci

### Prevence user enumeration
- Login endpoint vrací vždy stejnou chybovou zprávu bez ohledu na to, zda email existuje nebo ne

---

## 2. Validace vstupů (Zod)

### `lib/validators/index.ts`
Každý API endpoint validuje vstup přes Zod schéma:

| Endpoint | Schema | Klíčová omezení |
|---|---|---|
| POST /api/auth/login | `loginSchema` | email format, max délky |
| POST /api/demos | `createDemoSchema` | mapName whitelist enum, fileSize max 200 MB |
| PATCH /api/demos/:id | `updateDemoSchema` | jen povolené pole |
| POST /api/comments | `createCommentSchema` | HTML sanitizace, max 2000 znaků |
| PATCH /api/demos/:id/rounds/:roundId | `updateRoundSchema` | max 2000 znaků |
| GET /api/demos | `demoQuerySchema` | limit max 100, whitelisted enums |

### HTML sanitizace
Komentáře jsou sanitizovány přes `sanitizeHtml()` funkci v Zod transformu:
- `<` → `&lt;`, `>` → `&gt;`, `"` → `&quot;`, `'` → `&#x27;`
- V produkci doporučujeme doplnit `sanitize-html` nebo DOMPurify (server-side)

### SQL injection
Prisma ORM používá parametrizované dotazy — SQL injection je strukturálně nemožná

---

## 3. Rate limiting

### `lib/rate-limit.ts`
In-memory sliding window counter (singleton per Node.js proces).

| Endpoint | Limit | Okno |
|---|---|---|
| POST /api/auth/login | 5 pokusů | 15 minut |
| POST /api/demos (upload) | 20 uploadů | 1 hodina |
| POST /api/comments | 30 komentářů | 1 minuta |
| Ostatní API | 120 requestů | 1 minuta |

Response hlavičky:
- `X-RateLimit-Remaining` — zbývající pokusy
- `Retry-After` — kdy zkusit znovu (sekundy)

**Upozornění pro produkci:** In-memory limiter je per-instance (nepřežívá restarty, nefunguje v multi-instance deployi). Nahraďte `@upstash/ratelimit` nebo vlastní Redis implementací.

---

## 4. HTTP Security Headers

Nastaveno v `next.config.ts` pro všechny routes:

| Header | Hodnota | Účel |
|---|---|---|
| `X-Frame-Options` | `SAMEORIGIN` | Ochrana před clickjackingem |
| `X-Content-Type-Options` | `nosniff` | Prevence MIME-type sniffingu |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | HTTPS vynucení (2 roky) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Omezení Referrer leaku |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Zakáže nebezpečné Browser APIs |
| `Content-Security-Policy` | viz níže | XSS ochrana |

### Content Security Policy
```
default-src 'self';
script-src  'self' 'unsafe-inline';
style-src   'self' 'unsafe-inline' fonts.googleapis.com;
font-src    'self' fonts.gstatic.com;
img-src     'self' data: blob:;
connect-src 'self';
frame-src   'none';
object-src  'none';
```

**Upozornění:** `'unsafe-inline'` je potřeba pro Next.js (inline style + script). Pro přísnější CSP lze aktivovat nonce-based CSP přes Next.js middleware.

---

## 5. Error handling

### Pravidla úniku informací
- **Nikdy** neposíláme stack trace nebo interní chybové zprávy klientovi
- Klient dostane vždy strukturovanou odpověď: `{ error: string, code: string }`
- Interní chyby jsou plně zalogované na serveru (včetně stack trace)
- Aplikační chyby (operační) mají user-friendly zprávy v češtině

### Chybové kódy
| Code | HTTP | Popis |
|---|---|---|
| `UNAUTHORIZED` | 401 | Nepřihlášen |
| `TOKEN_INVALID` | 401 | Neplatný JWT |
| `FORBIDDEN` | 403 | Přístup odepřen (špatná role) |
| `NOT_FOUND` | 404 | Zdroj neexistuje |
| `VALIDATION_ERROR` | 400 | Neplatná data (Zod) |
| `CONFLICT` | 409 | Konflikt dat |
| `RATE_LIMITED` | 429 | Překročen rate limit |
| `INTERNAL_ERROR` | 500 | Neočekávaná chyba |

---

## 6. Strukturované logy

### `lib/logger.ts`
- **Development:** barevný human-readable výstup s timestamp
- **Production:** JSON lines (kompatibilní s Loki, Datadog, CloudWatch)
- Automatická redakce citlivých polí: `password`, `token`, `secret`, `authorization`, `cookie`
- Stack trace logován jen v development módu

### Co se loguje
| Událost | Level |
|---|---|
| Startup aplikace | info |
| Úspěšné přihlášení | info |
| Neúspěšné přihlášení | info (bez hesla) |
| Rate limit překročen | warn |
| Demo nahráno/smazáno | info |
| Komentář přidán | info |
| DB nedostupná (health check) | error |
| Neočekávaná chyba | error + stack (dev only) |

---

## 7. Validace prostředí (`lib/env.ts`)

Při startu aplikace jsou ověřeny všechny povinné env proměnné:

| Proměnná | Povinná | Validace |
|---|---|---|
| `DATABASE_URL` | ✅ | platná URL, začíná `postgresql://` |
| `JWT_SECRET` | ✅ | minimálně 32 znaků, nesmí být dev hodnota v produkci |
| `NEXTAUTH_URL` | ✅ | platná URL |
| `MAX_UPLOAD_MB` | Ne | číslo 1–500, default 200 |
| `NODE_ENV` | Ne | `development`/`test`/`production` |

Při chybě: aplikace zobrazí přehledný výpis chybějících proměnných a v produkci **okamžitě selže** (`process.exit(1)`).

---

## 8. Autorizace na základě rolí (RBAC)

| Role | Demo smazat | Poznámky ke kolům | Přidat komentář |
|---|:---:|:---:|:---:|
| OWNER | ✅ | ✅ | ✅ |
| COACH | ✅ | ✅ | ✅ |
| ANALYST | ❌ | ✅ | ✅ |
| IGL | ❌ | ❌ | ✅ |
| PLAYER | ❌ | ❌ | ✅ |
| VIEWER | ❌ | ❌ | ❌ |

Role jsou kontrolovány na API vrstvě (ne jen UI).

---

## 9. Databáze

- Všechny user-owned záznamy jsou izolované přes `organizationId`
- Cross-organization přístup je explicitně blokován na API vrstvě (`ForbiddenError`)
- Soft delete (`deletedAt`) – tvrdé smazání jen přes GDPR request
- Slow query logování v dev: >500ms query → warning log

---

## 10. Doporučení pro produkci

### Kritická (před go-live)
- [ ] Změnit `JWT_SECRET` na náhodný 64-znakový řetězec
- [ ] Zapnout HTTPS (nebo Cloudflare proxy)
- [ ] Nastavit `NODE_ENV=production`
- [ ] Přejít na Redis-backed rate limiter pro multi-instance deploy
- [ ] Aktivovat Prisma connection pooling (PgBouncer nebo `connection_limit` v URL)

### Doporučená (do 30 dní)
- [ ] WAF (Cloudflare nebo AWS WAF) před aplikací
- [ ] Pravidelné penetrační testy (alespoň 1× ročně)
- [ ] Nonce-based CSP (místo `unsafe-inline`)
- [ ] Přidat `sanitize-html` npm balíček pro robustnější HTML sanitizaci
- [ ] Sentry nebo Datadog pro error tracking
- [ ] DB zálohy s testovaným restore postupem

---

*RoundForge AI Security Doc v1.0 – aktualizováno 2026-05-08*
