# Assignment 2 — Museum and Art Gallery Catalog

An Express 5 and EJS application for Variant 24. The catalog manages artworks and includes the exhibition capacity calculator carried forward from Assignment 1.

## Variant and resource

Variant 24 is **Museum and Art Gallery Catalog**. The main resource is `Artwork` with `title`, `artist`, `year`, `medium`, `dimensions`, and `onDisplay`, plus a UUID `id` and `createdAt` / `updatedAt` timestamps. Negative years represent BCE. The variant card does not enumerate medium names or detailed bounds, so the app uses these catalog values: Painting, Sculpture, Photography, Drawing, Print, Textile, and Installation. It validates title (2–200 characters), artist (2–120), year (−4000 through the current year), and dimensions (2–100 characters).

`data/artworks.json` contains nine sample records. The Student Curator Study record includes Arslan Maratbekov as its artist, which supplies the required personal element; the page footer also shows Arslan Maratbekov, student ID 242610, and group SE-2524.

## Install and run

Use Node.js 20 or later, then run:

```sh
npm install
npm test
npm start
```

Open [http://localhost:3000](http://localhost:3000). For automatic restart while editing, run `npm run dev`.

The application writes artwork records to `data/artworks.json`. Tests use an isolated temporary JSON file. The earlier Assignment 1 `data/history.json` and calculator implementation are retained. No database is required.

## MVC structure

| Layer | Responsibility | Project files |
| --- | --- | --- |
| App and server | Configure Express separately from the listener | `app.js`, `server.js` |
| Routes | Map URL and method to controllers and middleware | `routes/` |
| Controllers | Read request data and choose HTML or JSON responses | `controllers/` |
| Services | Search and sort artworks, enforce uniqueness, validate calculator input | `services/` |
| Repositories | Read and write JSON using `fs/promises` | `models/` |
| Middleware | Log, validate, load records, handle missing routes and errors | `middlewares/` |
| Views and assets | EJS pages, partials, CSS, and browser behavior | `views/`, `public/` |
| Assignment 1 calculator | Keep the tested calculation as a pure function | `lib/calculator.js` |

Middleware is registered as parsers and static files, request logger, routes, not-found handler, then central error handler. The logger writes method, URL, status, and elapsed milliseconds from `res.on("finish")`. The same `artworkSchema` is passed to both create and update validation. EJS `<%=` escapes artwork data; raw `<%-` is used only to include the header and footer partials.

## Business rule

The catalog rejects a second artwork with the same title, artist, and year, compared without case sensitivity. The service returns a conflict error, and the central handler responds with HTTP 409. This allows works with similar titles from different artists or years while preventing duplicate catalog records.

## HTML routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Home page and navigation |
| GET | `/artworks` | Collection with `q`, `medium`, `sort`, and `order` |
| GET | `/artworks/new` | New artwork form |
| POST | `/artworks` | Validate and create; redirects with 303 |
| GET | `/artworks/:id` | Artwork detail |
| GET | `/artworks/:id/edit` | Edit form |
| POST | `/artworks/:id` | Validate and update; redirects with 303 |
| POST | `/artworks/:id/delete` | Delete after browser confirmation |
| GET | `/calculator` | Assignment 1 exhibition capacity calculator |
| GET | `/about` | Student and variant details |
| GET | any unknown path | Rendered 404 page |

The list searches title, artist, medium, and dimensions without case sensitivity. It filters by the `medium` enum and sorts by `title`, `artist`, `year`, or `createdAt`. Invalid sort fields, order directions, or medium values return 400. Form submissions retain selected filters.

## JSON API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/artworks` | JSON array; accepts the same search, filter, sort, and order values as the list page |
| GET | `/api/artworks/:id` | JSON artwork or a 404 error object |
| GET | `/api/calculate` | Assignment 1 calculator result as JSON |

Calculator query example:

```text
/api/calculate?hallArea=240&m2PerVisitor=4&openingHours=8&visitLengthMin=60
```

Successful calculator results report 60 visitors at once, 8 slots, and 480 daily visitors for these values. Invalid calculator input returns 400. API errors use JSON with `error` and `message` fields.

## Screenshots

Captured from the running Express app:

- Home: ![Home page](screenshots/a2/home.png)
- Filtered collection: ![Filtered artwork list](screenshots/a2/artworks-filtered.png)
- Validation errors: ![Artwork form with validation errors](screenshots/a2/artwork-form-error.png)
- Artwork detail: ![Artwork detail page](screenshots/a2/artwork-detail.png)
- 404 page: ![Not found page](screenshots/a2/not-found.png)
- XSS check: ![Escaped script title](screenshots/a2/xss-escaped.png)
- Calculator: ![Exhibition capacity calculator](screenshots/a2/calculator.png)

The XSS test posts an artwork title of `<script>alert(1)</script>` and requests the detail page. EJS renders the angle brackets as text, so the browser receives `&lt;script&gt;...&lt;/script&gt;` and does not execute it.

## Tests

Run `npm test`. The suite includes the eight existing Assignment 1 calculator tests and nineteen Assignment 2 Supertest tests covering JSON listing and filters, bad sort values, missing records, calculator success and error responses, aggregated validation errors, duplicate conflict behavior, create/update/delete persistence, XSS escaping, and HTML/API 404 responses.
