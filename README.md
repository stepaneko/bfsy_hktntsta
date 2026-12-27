# BFSY — Výpůjčky vybavení (Frontend)

Webová React aplikace pro správu výpůjček vybavení napojená na lokální výukový REST backend (`backend-vypujcky`).

## Požadavky

- **Node.js 20+** a **npm**
- Lokální backend `backend-vypujcky` (OpenAPI specifikace na `/openapi.json`, výchozí adresa `http://127.0.0.1:3101`)

## Spuštění backendu a frontendu

### 1. Lokální backend (první terminál)

Ve složce `backend-vypujcky`:

```sh
npm run setup
npm start
```

Backend běží na `http://127.0.0.1:3101` (Swagger UI je dostupné na `http://127.0.0.1:3101/api-docs/`).

### 2. Frontend (druhý terminál)

V kořenové složce tohoto repozitáře:

```sh
npm install
npm start
```

Vite dev server standardně běží na `http://localhost:5173/`.

### Další skripty

- `npm start` — spustí lokální vývojový server (`vite`)
- `npm test` — jednorázově spustí automatizované testy (`vitest run`)
- `npm run lint` — spustí ESLint včetně pravidel přístupnosti `eslint-plugin-jsx-a11y`
- `npm run report` — vygeneruje HTML a JSON reporty ESLintu a Vitestu včetně coverage do složky `reports/` (`lint:report`, `test:report`)
- `npm run build` — vytvoří produkční sestavení do složky `dist/`

## Konfigurace adresy API

Výchozí adresa API je `http://127.0.0.1:3101`. Lze ji změnit pomocí proměnné prostředí `VITE_API_BASE_URL` (vzor v `.env.example`, lokální konfiguraci lze uložit do `.env.local`):

```env
VITE_API_BASE_URL=http://127.0.0.1:3101
```

## Cvičné účty (veřejná výuková data backendu)

| Uživatel | Heslo | Role | Oprávnění v aplikaci |
|---|---|---|---|
| `alice` | `demo-pass` | `editor` | Prohlížení katalogu a vlastních výpůjček, vytváření a vracení vlastních výpůjček |
| `bob` | `demo-pass` | `editor` | Prohlížení katalogu a vlastních výpůjček, vytváření a vracení vlastních výpůjček |
| `viewer` | `demo-pass` | `viewer` | Pouze čtení katalogu a vlastních výpůjček (bez akčních tlačítek) |

## Architektura a klíčové vlastnosti

- **Struktura projektu:**
  - `src/shared/api/httpClient.js` — jednotný HTTP klient, mapování backendových `errorCode` na české hlášky, ošetření `204 No Content`, síťových chyb a chráněného `401`.
  - `src/shared/components/SectionState.jsx` — jednotné stavy `loading`, `error` (s opakováním) a `empty`.
  - `src/features/auth/` — `authApi.js`, `AuthContext.jsx`, `useAuth.js`, `LoginForm.jsx` (přihlášení přes `POST /auth/login`, ověření identity přes `GET /auth/me`, odhlášení přes `POST /auth/logout` s `{}`).
  - `src/features/catalog/` — `catalogApi.js`, `CatalogList.jsx`.
  - `src/features/loans/` — `loansApi.js`, `LoansList.jsx`, `Dashboard.jsx` (vytváření výpůjček přes `POST /loans`, vrácení přes `POST /loans/{id}/return` s klávesnicově přístupným inline potvrzením).
- **Bezpečnost a izolace relace:** Bearer token je uložen výhradně v paměti (`AuthContext`, nikdy v `localStorage` ani `sessionStorage`). Při odhlášení, přepnutí uživatele nebo `401 UNAUTHENTICATED` se okamžitě vymaže token i soukromá data a zruší se běžící požadavky přes `AbortController`.
- **Stavová integrita a konflikty:** Během mutací je blokováno dvojí odeslání. Po úspěchu (`201`/`200`) i po konfliktu (`409 UNAVAILABLE`, `409 ALREADY_RETURNED`) se okamžitě obnovují data ze serveru (`GET /items`, `GET /loans`); při chybě aplikace nikdy nepředstírá úspěch.
- **Přístupnost (A11y):** Popisky `<label htmlFor>`, unikátní `aria-label` u akčních tlačítek, `role="alert"` pro chyby, `role="status"` pro načítání a potvrzení, plné ovládání klávesnicí.

## Výsledky ověření

Ověřeno po finální implementaci:

- **`npm test`** (`vitest run`): **PASS** — `4` testovací soubory, **`23` z `23` testů prošlo** (včetně testů `httpClient`, `LoginForm` + `AuthContext`, `Dashboard` s mockovaným API pro chybu `409 UNAVAILABLE` při vytvoření výpůjčky i `409 ALREADY_RETURNED` při vrácení, RBAC pro `viewer` a izolace dat při přepnutí uživatele / `401`).
- **`npm run lint`** (`eslint .`): **PASS** — `0 errors`, `0 warnings` (včetně `eslint-plugin-jsx-a11y`).
- **`npm run build`** (`vite build`): **PASS** — produkční sestavení (`40` modulů) bez chyb.
- **`npm start`** (`vite`): **PASS** — vývojový server startuje bez chyb.

## Známá omezení

- **Relace pouze v paměti:** Z bezpečnostních důvodů není token ukládán do `localStorage` ani `sessionStorage`. Obnovení stránky (`F5`) vymaže relaci v prohlížeči a vyžádá nové přihlášení.
- **Paměťové úložiště backendu:** Lokální backend drží všechna data i relace pouze v paměti; jeho restart obnoví výchozí data a zneplatní všechny vydané tokeny (aplikace na následné `401` automaticky odhlásí uživatele).
- **Podporované role:** Uživatelské rozhraní je navrženo dle zadání pro role `editor` a `viewer`.
