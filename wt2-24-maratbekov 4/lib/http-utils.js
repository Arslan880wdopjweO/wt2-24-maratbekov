export class BodyTooLargeError extends Error {
  constructor() {
    super("Request body exceeds 10 KB");
    this.name = "BodyTooLargeError";
  }
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sendHtml(res, statusCode, html, headers = {}) {
  res.writeHead(statusCode, { "Content-Type": "text/html; charset=utf-8", ...headers });
  res.end(html);
}

export function sendJson(res, statusCode, payload, headers = {}) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8", ...headers });
  res.end(JSON.stringify(payload));
}

export async function readBody(req, maxBytes = 10 * 1024) {
  const chunks = [];
  let bytes = 0;
  let tooLarge = false;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.length;
    if (bytes > maxBytes) {
      tooLarge = true;
      chunks.length = 0;
      continue;
    }
    if (!tooLarge) chunks.push(buffer);
  }
  if (tooLarge) throw new BodyTooLargeError();
  return Buffer.concat(chunks).toString("utf8");
}

export function parseQuery(url) {
  return Object.fromEntries(url.searchParams.entries());
}

export function parseFormBody(body) {
  return Object.fromEntries(new URLSearchParams(body).entries());
}
