# Variant 24 — Museum and Art Gallery Catalog

A1 is a small web service built with Node.js' built-in HTTP module. It does not use Express or runtime dependencies. The calculator estimates exhibition hall capacity, complete visit slots, and daily visitor flow, then stores successful calculations in a JSON file.

## Setup and run

1. Install Node.js 24.x LTS and npm.
2. Run npm install.
3. Run npm test and npm start.
4. Open http://localhost:3000.

The student name and ID are configured in lib/personal.js. The server reads PORT from the environment and defaults to 3000; copy .env.example to .env only if you want to set a different port. The data directory and history.json are created if missing. The included seed record contains the required personal element, and successful calculations are appended to the JSON history.

## Variant and calculation

Variant 24 is Museum and Art Gallery Catalog. The formulas are:

- Maximum visitors at once = floor(hall area / area per visitor).
- Visit slots per day = floor(opening hours × 60 / visit length).
- Visitors per day = maximum visitors at once × visit slots per day.

The schedule includes only complete visit slots and shows times relative to opening; the first slot starts at 00:00. The variant does not specify an actual opening time, so the application does not invent one. The interface displays three capacity bands to provide a readable category: small (up to 25 visitors), medium (26–100), and large (over 100). The variant card does not define category thresholds, so these are presentation choices.

The form and server use the same bounds: hall area 1–10,000 m² in 0.1 m² steps; area per visitor 0.5–100 m² in 0.1 m² steps (default 4); opening hours 0.25–24 in 0.25-hour steps; visit length 15–480 minutes in 1-minute steps.

## Project structure

- server.js — HTTP server, route table, and request logging.
- lib/calculator.js — pure calculation function.
- lib/validate.js — server-side input validation.
- lib/storage.js — async JSON history and serialized writes.
- lib/http-utils.js — HTTP and HTML helpers.
- public/index.html and public/style.css — responsive form.
- tests/calculator.test.js — node:test calculator tests.

## Routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | / | Calculation form |
| GET | /style.css | Stylesheet |
| POST | /calculate | form-urlencoded HTML calculation; validation errors return 400, body over 10 KB returns 413 |
| GET | /api/calculate | Same calculation from query parameters; returns JSON |
| GET | /api/history?limit=20 | History, limit 1–100, newest first |
| DELETE | /api/history | Clear history, returns 204 |
| GET | /api/history.csv | Download history as CSV (bonus route) |
| GET | /about | Name, student ID, variant, and domain |
| any | unknown path | 404; /api/* paths return JSON errors |
| wrong method | known path | 405 with the Allow header |

For the calculator API, pass hallArea, m2PerVisitor, openingHours, and visitLengthMin. Example: /api/calculate?hallArea=240&m2PerVisitor=4&openingHours=8&visitLengthMin=60. You may omit m2PerVisitor to use the default value of 4.

## Screenshots

The form, result, validation page, and API JSON response were captured from the local application. The Postman collection in postman/Variant-24-A1.postman_collection.json is ready to import; capture the successful API request in Postman and save it as screenshots/postman-api.png before LMS submission.

![Calculation form](screenshots/form.png)

![Calculation result](screenshots/result.png)

![Validation error page](screenshots/validation-400.png)

![API JSON response](screenshots/api-response.png)

## Decisions

The project uses the built-in http module as required by A1, with incoming requests handled by a small route table. The calculator is separate from HTTP and file operations so its formulas can be tested independently. Hall capacity is rounded down to whole visitors and only complete visit slots are counted. A Promise queue serializes history writes so concurrent requests do not overwrite each other. The schedule is relative to opening because the variant does not provide an opening clock time.

## Personal details and AI use

The full name Arslan Maratbekov and student ID 242610 are configured in lib/personal.js. They appear in every HTML footer, on /about, and in the seed history record. The AI-assisted implementation is disclosed in AI_USAGE.md; review every part and make changes you can explain during the defense.

Before LMS submission, follow the course workflow: use branch a1, make at least six meaningful commits on different days, open a pull request in the course repository, add tag a1-final, and create a ZIP without node_modules. Those steps require your GitHub repository and LMS access.
