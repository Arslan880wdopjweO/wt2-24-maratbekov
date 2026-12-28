const cache = new Map();
const cacheTtlMs = 10 * 60 * 1000;
const defaultBaseUrl = "https://api.artic.edu/api/v1";
const fields = "id,title,artist_title,date_display,medium_display,dimensions,image_id,credit_line";

function error(message, code) {
  return Object.assign(new Error(message), { code });
}

function yearFromDisplay(value) {
  const text = String(value || "");
  const match = text.match(/(\d{1,4})(?:\s*(BCE|BC))?/i);
  if (!match) return null;
  const year = Number(match[1]);
  return /BCE|BC/i.test(match[2] || "") ? -year : year;
}

function cleanArtwork(item) {
  if (!item || !Number.isInteger(Number(item.id)) || !String(item.title || "").trim()) {
    throw error("The external collection returned an invalid artwork record.", "upstream_bad_gateway");
  }
  const mediumText = String(item.medium_display || "");
  const medium = /sculpt|bronze|marble|wood/i.test(mediumText) ? "Sculpture"
    : /photograph/i.test(mediumText) ? "Photography"
      : /print|etching|woodblock|lithograph/i.test(mediumText) ? "Print"
        : /textile|fabric|tapestry/i.test(mediumText) ? "Textile"
          : /drawing|pencil|charcoal/i.test(mediumText) ? "Drawing"
            : /installation/i.test(mediumText) ? "Installation" : "Painting";
  const year = yearFromDisplay(item.date_display);
  const imageUrl = item.image_id
    ? `https://www.artic.edu/iiif/2/${encodeURIComponent(item.image_id)}/full/843,/0/default.jpg`
    : null;
  const result = {
    id: Number(item.id),
    title: String(item.title).trim().slice(0, 200),
    artist: String(item.artist_title || "Unknown artist").trim().slice(0, 120),
    year,
    yearLabel: year === null ? "Date unknown" : year < 0 ? `${Math.abs(year)} BCE` : `${year} CE`,
    medium,
    dimensions: String(item.dimensions || mediumText || "Dimensions unavailable").trim().slice(0, 100),
    imageUrl,
    creditLine: String(item.credit_line || "").trim().slice(0, 180),
    sourceUrl: `https://www.artic.edu/artworks/${Number(item.id)}`,
  };
  return result;
}

async function requestJson(url, cacheKey) {
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.value;
  if (hit) cache.delete(cacheKey);

  let response;
  try {
    response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
  } catch (cause) {
    if (cause?.name === "TimeoutError" || cause?.name === "AbortError") {
      throw error("The external collection request timed out.", "upstream_timeout");
    }
    throw error("The external collection is unavailable.", "upstream_bad_gateway");
  }
  if (response.status === 404) throw error("Artwork was not found in the external collection.", "upstream_not_found");
  if (response.status === 400 || response.status === 422) throw error("The external collection rejected this search.", "upstream_bad_request");
  if (!response.ok) throw error("The external collection returned an error.", "upstream_bad_gateway");
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw error("The external collection returned invalid JSON.", "upstream_bad_gateway");
  }
  cache.set(cacheKey, { value: payload, expiresAt: Date.now() + cacheTtlMs });
  return payload;
}

function endpoint(pathname) {
  const baseUrl = process.env.ART_INSTITUTE_API_BASE_URL || defaultBaseUrl;
  try {
    return new URL(pathname, `${baseUrl.replace(/\/+$/, "")}/`);
  } catch {
    throw error("ART_INSTITUTE_API_BASE_URL is invalid.", "upstream_bad_gateway");
  }
}

export async function searchArtworks(query) {
  const text = String(query || "").trim();
  if (!text || text.length > 120) throw error("Search query must contain 1 to 120 characters.", "bad_request");
  const url = endpoint("artworks/search");
  url.searchParams.set("q", text);
  url.searchParams.set("limit", "10");
  url.searchParams.set("fields", fields);
  const payload = await requestJson(url, `search:${url.toString()}`);
  if (!Array.isArray(payload.data)) throw error("The external collection returned invalid JSON.", "upstream_bad_gateway");
  return payload.data.slice(0, 10).map(cleanArtwork);
}

export async function getArtworkById(id) {
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId < 1) throw error("External artwork ID must be a positive integer.", "bad_request");
  const url = endpoint(`artworks/${numericId}`);
  url.searchParams.set("fields", fields);
  const payload = await requestJson(url, `artwork:${numericId}:${url.origin}`);
  return cleanArtwork(payload.data);
}

export function clearExternalCache() {
  cache.clear();
}
