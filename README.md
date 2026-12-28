# Assignment 3 — PostgreSQL and API Integration

Variant 24 is a **Museum and Art Gallery Catalog**. This branch keeps the A1 exhibition-capacity calculator and the A2 Express/EJS pages, and replaces the artwork JSON repository with PostgreSQL. The relational model includes artists, artworks, exhibitions, and an exhibition-artwork join table.

## Run from a clean clone

Use Node.js 20.6 or later and PostgreSQL 14 or later.

```sh
npm install
cp .env.example .env
```

Edit `.env` with a PostgreSQL URL. For example, create a role and database using `psql`:

```sql
CREATE ROLE museum_app LOGIN PASSWORD 'choose-a-local-password';
CREATE DATABASE museum_catalog OWNER museum_app;
```

Set `DATABASE_URL` in `.env` to `postgresql://museum_app:choose-a-local-password@localhost:5432/museum_catalog`, then initialize and run:

```sh
npm run db:setup
npm test
npm start
```

Open [http://localhost:3000](http://localhost:3000). `npm run dev` starts Node's watch mode. The app reads `.env` through Node's built-in env-file support; `pg` uses one shared connection pool, which closes on SIGINT and SIGTERM. `.env` is ignored by Git. `.env.example` contains placeholders only.

## Relational model

```mermaid
erDiagram
    ARTISTS ||--o{ ARTWORKS : creates
    ARTWORKS ||--o{ EXHIBITION_ARTWORKS : appears_in
    EXHIBITIONS ||--o{ EXHIBITION_ARTWORKS : includes

    ARTISTS {
        uuid id PK
        text name UK
        text nationality
        timestamptz created_at
    }
    ARTWORKS {
        uuid id PK
        uuid artist_id FK
        text title
        integer year
        text medium
        text dimensions
        boolean on_display
        bigint external_artwork_id UK
        text image_url
        timestamptz created_at
        timestamptz updated_at
    }
    EXHIBITIONS {
        uuid id PK
        text title
        text venue
        date start_date
        date end_date
        timestamptz created_at
    }
    EXHIBITION_ARTWORKS {
        uuid id PK
        uuid exhibition_id FK
        uuid artwork_id FK
        integer position
        timestamptz created_at
    }
```

| Relation | Cardinality | Main rules |
| --- | --- | --- |
| `artists` → `artworks` | One artist to zero or more artworks | `artworks.artist_id` is required; artist deletion is `RESTRICT` so catalog records never lose their creator. Artist names have a case-insensitive unique index. |
| `artworks` ↔ `exhibitions` | Many to many through `exhibition_artworks` | Deleting an exhibition cascades its join rows. Deleting a referenced artwork is restricted so its curated exhibition placement must be addressed first. |

`db/schema.sql` defines all four tables with UUID primary keys, foreign keys, `created_at timestamptz NOT NULL DEFAULT now()`, search and foreign-key indexes, and checks for title/name/dimension lengths, supported mediums, year bounds, positive display positions, and exhibition date order. The assignment's general requirement mentions three tables; Variant 24 also explicitly requires the M:N junction, so the implementation contains the four domain tables shown above.

`db/seed.sql` inserts ten artists and ten artworks, five exhibitions, and seven exhibition-artwork rows. The artwork `Student Curator Study` credits Arslan Maratbekov, and the seed retains the A2 sample artwork IDs.

## Existing application behavior

The A2 EJS pages still use the same routes, forms, validation schema, and `artist` text field. The repository joins `artists` so the views continue receiving the artwork shape they expect. It supports search and sorting through parameterized PostgreSQL queries. The calculator remains a pure function in `lib/calculator.js`, with HTML and JSON routes.

The database repository is `models/artworks.repository.js`; `models/db.js` owns the single `pg.Pool`. Values use query parameters. Sort fields are selected from an explicit allowlist before they are used in SQL. The database enforces the duplicate rule with a unique index on normalized title, artist, and year, including concurrent requests.

## JSON API

All request and response bodies use JSON. Artwork create and replace requests use the shared A2 validator.

| Method | Path | Success response |
| --- | --- | --- |
| GET | `/api/artworks?q=&medium=&onDisplay=&sort=&order=&page=&limit=` | `{ data: [...], meta: { page, limit, total } }`; default page 1, default limit 20, maximum limit 50. `sort`: `title`, `artist`, `year`, `createdAt`, or `medium`. |
| GET | `/api/artworks/:id` | Artwork row joined with its artist and exhibition records in one query. |
| POST | `/api/artworks` | `201`, created row, and `Location: /api/artworks/:id`. Optional `externalArtworkId` requests external image metadata. |
| PUT | `/api/artworks/:id` | `200` and the replaced row. |
| DELETE | `/api/artworks/:id` | `204`; returns `404` if absent and `409` if an exhibition references it. |
| GET | `/api/artworks/:id/exhibitions` | Array of exhibition children and their positions. |
| POST | `/api/artworks/:id/exhibitions` | `201`; attaches the artwork to `{ "exhibitionId": "…", "position": 1 }`. |
| POST | `/api/exhibitions` | `201`; creates an exhibition and associates optional `artworkIds` in one transaction. |
| GET | `/api/exhibitions/:id` | Exhibition with its artwork rows. |
| GET | `/api/reports/exhibition-artwork-counts` | `{ data: [...] }`, grouped counts using JOIN and `COUNT`. |
| GET | `/api/reports/artwork-counts-by-medium` | `{ data: [...] }`, grouped medium counts. |
| GET | `/api/external/artworks?q=painting` | Up to ten cleaned Art Institute search results. |
| GET | `/api/external/artworks/:id` | One cleaned external artwork record. |
| GET | `/api/calculate?...` | Assignment 1 calculator result. |

Malformed UUIDs return `400`; valid but missing IDs return `404`. Database errors map to `409` for unique and foreign-key conflicts, `400` for check and malformed-value errors, and return a safe message without PostgreSQL details. Server logs retain the database error for diagnosis.

## Transaction and report

`POST /api/exhibitions` obtains a pool client, begins a transaction, inserts the exhibition, inserts its `exhibition_artworks` rows in position order, and commits. If a referenced artwork is missing or any insert fails, it rolls back both the exhibition and association rows. The automated test checks that the exhibition count does not change after a deliberately invalid second insert.

The exhibition report uses `LEFT JOIN`, `GROUP BY`, and `COUNT`, so exhibitions with no artworks remain visible with count zero. The medium report groups the artworks table by its medium.

## External collection

The integration uses the Art Institute of Chicago public API, which requires no API key. `services/art-institute.client.js` uses global `fetch`, a five-second `AbortSignal.timeout`, upstream status and JSON checks, and a process-local `Map` cache with a ten-minute TTL for successful replies. Results contain at most ten cleaned fields and include the computed `yearLabel`. The client maps request errors to `400`, external missing records to `404`, upstream failures or invalid JSON to `502`, and timeouts to `504`.

Set `ART_INSTITUTE_API_BASE_URL` in `.env` to override the default `https://api.artic.edu/api/v1`. To exercise the upstream-failure case in Postman, stop the app, temporarily start it with `ART_INSTITUTE_API_BASE_URL=http://127.0.0.1:9/api/v1 npm start`, and run the collection's “External upstream failure” request. It returns `502` after a connection failure. Restart normally afterward.

## Postman

Import `postman/Variant-24-A3.postman_collection.json` and `postman/Variant-24-A3.postman_environment.json`, select **A3 Local**, and start the server. The create request saves `artworkId`; later requests use it for detail, update, child reads/writes, and deletion checks. The collection includes every A3 API route plus checks for validation `400`, malformed UUID `400`, missing row `404`, duplicate `409`, referenced-artwork delete `409`, invalid pagination `400`, and external `502`/`504` behavior.

## Tests

Run `npm test` after configuring `.env` and running `npm run db:setup`. The 30 tests include the eight Assignment 1 calculator tests and A2 HTML behavior, plus PostgreSQL pagination and filters, joins, CRUD statuses, unique-index races, nested relations, transaction rollback, SQL reports, external mapping/cache enrichment, and upstream timeouts. The external client is mocked in tests; running the suite does not depend on the public Art Institute service.

## A2 screenshots

- Home: ![Home page](screenshots/a2/home.png)
- Filtered collection: ![Filtered artwork list](screenshots/a2/artworks-filtered.png)
- Validation: ![Artwork form validation](screenshots/a2/artwork-form-error.png)
- Artwork detail: ![Artwork detail page](screenshots/a2/artwork-detail.png)
- Calculator: ![Exhibition capacity calculator](screenshots/a2/calculator.png)
