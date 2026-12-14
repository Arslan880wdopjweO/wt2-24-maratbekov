import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { calculateExhibitionCapacity } from "./lib/calculator.js";
import { validateInput } from "./lib/validate.js";
import { appendHistory, clearHistory, ensureHistoryFile, readHistory, syncSeedPersonalElement } from "./lib/storage.js";
import { personal } from "./lib/personal.js";
import { BodyTooLargeError, escapeHtml, parseFormBody, parseQuery, readBody, sendHtml, sendJson } from "./lib/http-utils.js";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(rootDir, "public");
const MAX_BODY_BYTES = 10 * 1024;

function footer() {
  return "<strong>" + escapeHtml(personal.fullName) + "</strong> · Student ID: <strong>" + escapeHtml(personal.studentId) + "</strong>";
}

function documentPage(title, body) {
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>" + escapeHtml(title) + "</title><link rel=\"stylesheet\" href=\"/style.css\"></head><body><header class=\"site-header\"><a class=\"brand\" href=\"/\"><span class=\"brand-mark\" aria-hidden=\"true\">M</span><span><strong>Museum Collection</strong><small>Web Technologies 2 · A1</small></span></a><nav aria-label=\"Main navigation\"><a href=\"/\">Calculator</a><a href=\"/about\">About</a><a href=\"/api/history?limit=10\">JSON history</a></nav></header><main class=\"page-shell\">" + body + "</main><footer class=\"site-footer\"><p>A1 coursework · Node.js without Express</p><p>" + footer() + "</p></footer></body></html>";
}

function renderForm(statusMessage = "", rawValues = {}, errors = {}) {
  const defaults = { hallArea: "240", m2PerVisitor: "4", openingHours: "8", visitLengthMin: "60" };
  const values = { ...defaults, ...rawValues };
  const fields = ["hallArea", "m2PerVisitor", "openingHours", "visitLengthMin"];
  const tokens = {
    "{{HALL_AREA}}": escapeHtml(values.hallArea),
    "{{M2_PER_VISITOR}}": escapeHtml(values.m2PerVisitor),
    "{{OPENING_HOURS}}": escapeHtml(values.openingHours),
    "{{VISIT_LENGTH_MIN}}": escapeHtml(values.visitLengthMin),
    "{{FOOTER}}": footer(),
    "{{STATUS_MESSAGE}}": statusMessage,
  };
  const tokenByField = {
    hallArea: ["{{HALL_AREA_ERROR_ID}}", "{{HALL_AREA_ERROR}}"],
    m2PerVisitor: ["{{M2_PER_VISITOR_ERROR_ID}}", "{{M2_PER_VISITOR_ERROR}}"],
    openingHours: ["{{OPENING_HOURS_ERROR_ID}}", "{{OPENING_HOURS_ERROR}}"],
    visitLengthMin: ["{{VISIT_LENGTH_MIN_ERROR_ID}}", "{{VISIT_LENGTH_MIN_ERROR}}"],
  };
  for (const field of fields) {
    const [idToken, errorToken] = tokenByField[field];
    const error = errors[field];
    tokens[idToken] = error ? field + "-error" : "";
    tokens[errorToken] = error ? "<span class=\"field-error\" id=\"" + field + "-error\">" + escapeHtml(error) + "</span>" : "";
  }
  return readFile(path.join(publicDir, "index.html"), "utf8").then((template) => {
    let html = template;
    for (const [token, value] of Object.entries(tokens)) html = html.replaceAll(token, value);
    for (const field of fields) {
      if (errors[field]) html = html.replace('id="' + field + '"', 'id="' + field + '" aria-invalid="true"');
    }
    return html;
  });
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Almaty" }).format(date);
}

function sortedHistory(history) {
  return [...history].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function renderHistoryRows(history) {
  if (history.length === 0) return "<p class=\"history-empty\">There are no calculations yet.</p>";
  const rows = sortedHistory(history).slice(0, 10).map((record) => {
    const input = record.input || {};
    const result = record.result || {};
    const category = result.capacityCategory?.label || "—";
    return "<tr><td>" + escapeHtml(formatDate(record.createdAt)) + "</td><td>" + escapeHtml(formatNumber(result.maxVisitorsAtOnce ?? 0)) + "</td><td>" + escapeHtml(formatNumber(result.slotsPerDay ?? 0)) + "</td><td>" + escapeHtml(formatNumber(result.visitorsPerDay ?? 0)) + "</td><td>" + escapeHtml(category) + "</td></tr>";
  }).join("");
  return "<div class=\"table-wrap\"><table><thead><tr><th>Date</th><th>At once</th><th>Slots</th><th>Per day</th><th>Band</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
}

function renderResult(input, result, record, history) {
  const category = result.capacityCategory;
  const tone = ["green", "yellow", "orange"].includes(category.tone) ? category.tone : "green";
  const schedule = result.schedule.length
    ? "<ol class=\"schedule-list\">" + result.schedule.map((slot) => "<li><span>Visit slot " + escapeHtml(slot.slot) + "</span><strong>" + escapeHtml(slot.start) + "–" + escapeHtml(slot.end) + "</strong></li>").join("") + "</ol>"
    : "<p class=\"schedule-empty\">No complete visit slot fits in the selected opening time. Increase opening hours or shorten the visit length.</p>";
  const body = "<p class=\"breadcrumb\"><a href=\"/\">Calculator</a> / Result</p><section class=\"result-card\"><div class=\"result-summary\"><div><p class=\"eyebrow\">EXHIBITION CALCULATION</p><h1>Capacity calculated</h1><p>Saved to history · " + escapeHtml(formatDate(record.createdAt)) + "</p></div><span class=\"capacity-badge tone-" + tone + "\">" + escapeHtml(category.label) + "</span></div><div class=\"metric-grid\"><div class=\"metric\"><p class=\"metric-label\">Visitors in the hall at once</p><p class=\"metric-value\">" + escapeHtml(formatNumber(result.maxVisitorsAtOnce)) + "</p><span class=\"metric-unit\">visitors</span></div><div class=\"metric\"><p class=\"metric-label\">Complete visit slots per day</p><p class=\"metric-value\">" + escapeHtml(formatNumber(result.slotsPerDay)) + "</p><span class=\"metric-unit\">slots</span></div><div class=\"metric\"><p class=\"metric-label\">Estimated daily visitors</p><p class=\"metric-value\">" + escapeHtml(formatNumber(result.visitorsPerDay)) + "</p><span class=\"metric-unit\">visitors</span></div></div><div class=\"detail-grid\"><section class=\"detail-box\"><h3>Input values</h3><dl class=\"input-list\"><dt>Hall area</dt><dd>" + escapeHtml(formatNumber(input.hallArea)) + " m²</dd><dt>Area per visitor</dt><dd>" + escapeHtml(formatNumber(input.m2PerVisitor)) + " m²</dd><dt>Opening hours</dt><dd>" + escapeHtml(formatNumber(input.openingHours)) + " hours</dd><dt>Visit length</dt><dd>" + escapeHtml(formatNumber(input.visitLengthMin)) + " min</dd></dl></section><section class=\"detail-box\"><h3>Visit schedule</h3><p class=\"schedule-empty\">Times are relative to opening.</p>" + schedule + "</section></div><div class=\"result-actions\"><a class=\"button button-primary\" href=\"/\">Calculate again <span aria-hidden=\"true\">→</span></a><a class=\"button button-secondary\" href=\"/api/history?limit=10\">Open JSON history</a></div></section><section class=\"history-card\"><h2>Recent calculations</h2>" + renderHistoryRows(history) + "</section>";
  return documentPage("Calculation result · Variant 24", body);
}

function renderAbout() {
  const body = "<p class=\"eyebrow\">A1 · SERVER-SIDE FUNDAMENTALS</p><section class=\"about-card\"><h1>About</h1><p>This museum catalog service estimates hall capacity and daily visitor flow, validates submitted values on the server, and stores successful calculations in a JSON history file.</p><dl><dt>Student</dt><dd>" + escapeHtml(personal.fullName) + "</dd><dt>Student ID</dt><dd>" + escapeHtml(personal.studentId) + "</dd><dt>Variant</dt><dd>24</dd><dt>Domain</dt><dd>Museum and Art Gallery Catalog</dd><dt>Technology</dt><dd>Node.js http, no Express</dd></dl><p style=\"margin-top:24px\"><a class=\"button button-secondary\" href=\"/\">Return to calculator</a></p></section>";
  return documentPage("About · Variant 24", body);
}

function renderErrorPage(status, heading, message, backLink = "/") {
  const body = "<section class=\"about-card\"><p class=\"status-code\">" + escapeHtml(status) + "</p><h1>" + escapeHtml(heading) + "</h1><p>" + escapeHtml(message) + "</p><a class=\"button button-secondary\" href=\"" + escapeHtml(backLink) + "\">Go back</a></section>";
  return documentPage(heading + " · Variant 24", body);
}

function jsonError(status, error, message, details) {
  const payload = { error, message };
  if (details) payload.details = details;
  return { status, payload };
}

function serializeCsv(history) {
  const headers = ["id", "createdAt", "hallArea", "m2PerVisitor", "openingHours", "visitLengthMin", "maxVisitorsAtOnce", "slotsPerDay", "visitorsPerDay", "capacityCategory"];
  const quote = (value) => '"' + String(value ?? "").replaceAll('"', '""') + '"';
  const rows = sortedHistory(history).map((record) => {
    const input = record.input || {};
    const result = record.result || {};
    return [record.id, record.createdAt, input.hallArea, input.m2PerVisitor, input.openingHours, input.visitLengthMin, result.maxVisitorsAtOnce, result.slotsPerDay, result.visitorsPerDay, result.capacityCategory?.label].map(quote).join(",");
  });
  return [headers.map(quote).join(","), ...rows].join("\r\n") + "\r\n";
}

const routes = new Map();
function route(method, pathname, handler) {
  routes.set(method + " " + pathname, handler);
}

route("GET", "/", async (_req, res) => sendHtml(res, 200, await renderForm()));
route("GET", "/style.css", async (_req, res) => {
  const css = await readFile(path.join(publicDir, "style.css"), "utf8");
  res.writeHead(200, { "Content-Type": "text/css; charset=utf-8" });
  res.end(css);
});
route("GET", "/about", async (_req, res) => sendHtml(res, 200, renderAbout()));
route("POST", "/calculate", async (req, res) => {
  const body = await readBody(req, MAX_BODY_BYTES);
  const rawValues = parseFormBody(body);
  const validation = validateInput(rawValues);
  if (!validation.ok) {
    const errorCount = Object.keys(validation.errors).length;
    const message = "<div role=\"alert\">Please correct the form errors. Number of errors: " + errorCount + ".</div>";
    sendHtml(res, 400, await renderForm(message, validation.rawValues, validation.errors));
    return;
  }
  const result = calculateExhibitionCapacity(validation.values);
  const record = await appendHistory({ input: validation.values, result });
  const history = await readHistory();
  sendHtml(res, 200, renderResult(validation.values, result, record, history));
});
route("GET", "/api/calculate", async (req, res, url) => {
  const validation = validateInput(parseQuery(url));
  if (!validation.ok) {
    sendJson(res, 400, { error: "ValidationError", details: validation.errors });
    return;
  }
  const result = calculateExhibitionCapacity(validation.values);
  const calculatedAt = new Date().toISOString();
  await appendHistory({ input: validation.values, result, createdAt: calculatedAt });
  sendJson(res, 200, { input: validation.values, result, calculatedAt });
});
route("GET", "/api/history", async (_req, res, url) => {
  const rawLimit = url.searchParams.get("limit");
  let limit = 20;
  if (rawLimit !== null) {
    if (!/^\d+$/.test(rawLimit)) {
      sendJson(res, 400, { error: "ValidationError", details: { limit: "Limit must be an integer from 1 to 100" } });
      return;
    }
    limit = Number(rawLimit);
    if (limit < 1 || limit > 100) {
      sendJson(res, 400, { error: "ValidationError", details: { limit: "Limit must be an integer from 1 to 100" } });
      return;
    }
  }
  sendJson(res, 200, sortedHistory(await readHistory()).slice(0, limit));
});
route("DELETE", "/api/history", async (_req, res) => {
  await clearHistory();
  res.writeHead(204);
  res.end();
});
route("GET", "/api/history.csv", async (_req, res) => {
  const csv = serializeCsv(await readHistory());
  res.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="history.csv"',
  });
  res.end(csv);
});

const knownPaths = new Map();
for (const key of routes.keys()) {
  const [method, ...pathParts] = key.split(" ");
  const pathname = pathParts.join(" ");
  if (!knownPaths.has(pathname)) knownPaths.set(pathname, new Set());
  knownPaths.get(pathname).add(method);
}

async function dispatch(req, res) {
  const startedAt = performance.now();
  const requestedAt = new Date().toISOString();
  let pathname = "/";
  res.on("finish", () => {
    const duration = (performance.now() - startedAt).toFixed(1);
    console.log(requestedAt + " " + req.method + " " + pathname + " " + res.statusCode + " " + duration + "ms");
  });

  try {
    const url = new URL(req.url || "/", "http://localhost");
    pathname = url.pathname;
    const handler = routes.get(req.method + " " + pathname);
    if (handler) {
      await handler(req, res, url);
      return;
    }
    const allowedMethods = knownPaths.get(pathname);
    if (allowedMethods) {
      const allow = [...allowedMethods].sort().join(", ");
      if (pathname.startsWith("/api/")) {
        sendJson(res, 405, { error: "MethodNotAllowed", message: "Method not allowed" }, { Allow: allow });
      } else {
        sendHtml(res, 405, renderErrorPage(405, "Method not allowed", "Use a different HTTP method for this path."), { Allow: allow });
      }
      return;
    }
    if (pathname.startsWith("/api/")) {
      const error = jsonError(404, "NotFound", "Route not found");
      sendJson(res, error.status, error.payload);
    } else {
      sendHtml(res, 404, renderErrorPage(404, "Page not found", "This address does not exist in this application."));
    }
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      sendHtml(res, 413, renderErrorPage(413, "Request too large", "The request body must not exceed 10 KB."));
      return;
    }
    console.error("Request failed:", error);
    if (pathname.startsWith("/api/")) {
      if (!res.headersSent && !res.destroyed) sendJson(res, 500, { error: "InternalServerError", message: "An internal server error occurred" });
    } else if (!res.headersSent && !res.destroyed) {
      sendHtml(res, 500, renderErrorPage(500, "Internal server error", "The request could not be processed. Please try again."));
    }
  }
}

const server = createServer(dispatch);
const port = Number(process.env.PORT) || 3000;

try {
  await ensureHistoryFile();
  await syncSeedPersonalElement({ fullName: personal.fullName, studentId: personal.studentId });
  server.listen(port, () => console.log("Museum catalog A1 listening on port " + port));
} catch (error) {
  console.error("Could not initialize history storage:", error);
  process.exitCode = 1;
}
