# FilmMatch.nl

Een filmapp die laat zien welke films bij jou passen en waar je ze in Nederland kunt kijken
(Netflix, Prime Video, Disney+, HBO Max en Videoland).

- **Aanbevolen**: een matchscore per film, op basis van je hartjes, cijfers en watchlist.
- **Watchlist en Gezien**: je eigen lijsten, met cijfers en "Kies er een voor vanavond".
- **In de bioscoop**: wat nu draait en wat binnenkort uitkomt.
- **Vrienden**: vriendschapsverzoeken, smaakmatch en tips van vrienden.
- **Samen kijken**: films die jullie allebei nog niet zagen, op jullie diensten.
- **Pushmeldingen**: bij vriendschapsverzoeken en wanneer een film van je watchlist op je dienst komt.
- Installeerbaar als app (PWA).

Gebouwd met Next.js 16 (App Router), React 19, Tailwind CSS 4 en Supabase. Filmgegevens komen van
TMDB, IMDb-cijfers via OMDb. Draait op Vercel.

> Let op: deze Next.js-versie wijkt af van oudere versies. Zie `AGENTS.md`.

## Lokaal starten

Nodig: Node.js 22.18 of nieuwer (voor `npm test`).

```bash
npm install
cp .env.example .env.local   # en vul de waarden in
npm run dev                  # http://localhost:3000
```

| Opdracht | Wat het doet |
| --- | --- |
| `npm run dev` | Ontwikkelserver |
| `npm run build` | Productiebuild |
| `npm test` | Tests (de testrunner van Node zelf, geen extra pakketten) |
| `npm run lint` | ESLint |

De registratie kun je lokaal bekijken zonder account: `http://localhost:3000/?preview=register&step=1`.

## Omgevingsvariabelen

| Naam | Nodig voor |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase-project |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Inloggen en gegevens vanuit de browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Server: filmcache, nachtelijke taken en pushmeldingen. **Geheim.** |
| `TMDB_API_KEY` | Filmgegevens |
| `OMDB_API_KEY` | IMDb-cijfers (optioneel; anders het TMDB-cijfer) |
| `CRON_SECRET` | Beveiliging van de nachtelijke taken (Vercel stuurt dit mee) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Pushmeldingen (maak ze met `npx web-push generate-vapid-keys`) |
| `VAPID_SUBJECT` | Contactadres voor pushmeldingen (optioneel) |

## Database (Supabase)

De SQL staat in `supabase/`. Op een lege database in deze volgorde uitvoeren (in de SQL Editor):

1. `schema.sql`: profielen en filmcijfers
2. `social.sql`: watchlist, gezien, vrienden, Samen kijken en pushmeldingen
3. `movie-cache.sql`: filmcache en IMDb-cijfers
4. `catalog.sql`: nachtelijke catalogus van de streamingdiensten
5. `cinema.sql`: bioscooplijsten
6. `imdb-refresh-job.sql`: nachtelijke verversing van IMDb-cijfers

Alle bestanden kun je veilig vaker uitvoeren.

`social.sql` en `movie-cache.sql` zijn **nagebouwd uit de code**, omdat de echte tabellen nooit in de
repo stonden. Ze werken op een lege database, maar kunnen in details afwijken van de live database.
Voer ze daarom niet uit op productie: `create or replace function` zou daar de echte functies
overschrijven. Beter is een echte dump te maken en die in de repo te zetten:

```bash
npx supabase db dump --schema public -f supabase/dump.sql
```

## Nachtelijke taken

Ingesteld in `vercel.json` (tijden in UTC):

| Tijd | Route | Wat |
| --- | --- | --- |
| 03:00 | `/api/cron/catalog` | Films op de NL-streamingdiensten klaarzetten |
| 03:30 | `/api/cron/cinema` | Bioscooplijsten klaarzetten |
| 05:00 | `/api/cron/imdb` | IMDb-cijfers verversen |
| 16:00 | `/api/cron/watchlist-alerts` | Melding als een watchlistfilm op je dienst komt |

## Mappen

```
app/                 pagina's en API-routes (api/movies is de film-API van de site)
components/          schermonderdelen
lib/filmmatch/       dashboardlogica: filters, sorteren, films ophalen
lib/recommendations/ matchscore, spreiding en de films uit de registratie
lib/friends/         smaakmatch en tips van vrienden
lib/push/            pushmeldingen versturen
supabase/            database (zie hierboven)
proxy.ts             houdt de logincookies vers
```

Tests staan naast de code (`*.test.ts`).
