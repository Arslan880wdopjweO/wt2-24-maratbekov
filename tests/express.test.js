import test, { after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { pool, closePool } from "../models/db.js";
import { clearExternalCache } from "../services/art-institute.client.js";
import validate from "../middlewares/validate.js";

const { default: app } = await import("../app.js");
const seededArtworkId = "7e10ea1e-48ed-4c35-b748-f3b13206f879";
const seededExhibitionId = "20000000-0000-4000-8000-000000000005";
const prefix = `A3-${randomUUID()}`;

function artworkPayload(overrides = {}) {
  return {
    title: `${prefix} artwork`,
    artist: `${prefix} artist`,
    year: 2024,
    medium: "Drawing",
    dimensions: "20 × 30 cm",
    onDisplay: false,
    ...overrides,
  };
}

async function createArtwork(overrides = {}) {
  const response = await request(app).post("/api/artworks").send(artworkPayload(overrides)).expect(201);
  return response.body;
}

after(async () => closePool());

test("GET / renders the Express home page", async () => {
  const response = await request(app).get("/").expect(200).expect("Content-Type", /html/);
  assert.match(response.text, /Art, seen/);
  assert.match(response.text, /Arslan Maratbekov/);
});

test("GET /api/artworks returns paginated PostgreSQL records and metadata", async () => {
  const response = await request(app).get("/api/artworks?page=1&limit=5").expect(200);
  assert.equal(response.body.data.length, 5);
  assert.equal(response.body.meta.page, 1);
  assert.equal(response.body.meta.limit, 5);
  assert.ok(response.body.meta.total >= 10);
  assert.ok(response.body.data[0].createdAt);
  assert.ok(response.body.data[0].artist);
});

test("API search, filter, sorting, and pagination use the database query", async () => {
  const response = await request(app).get("/api/artworks?q=the&medium=Painting&onDisplay=true&sort=year&order=desc&limit=3").expect(200);
  assert.ok(response.body.data.length >= 1);
  assert.ok(response.body.data.every((artwork) => artwork.medium === "Painting" && artwork.onDisplay));
  assert.deepEqual(response.body.data.map((artwork) => artwork.year), [...response.body.data.map((artwork) => artwork.year)].sort((a, b) => b - a));
  assert.equal(response.body.meta.limit, 3);
});

test("bad sort and page values return JSON 400", async () => {
  const response = await request(app).get("/api/artworks?sort=title;drop%20table&order=sideways&page=zero&limit=51").expect(400);
  assert.equal(response.body.error, "BadRequest");
  assert.ok(response.body.errors.sort);
  assert.ok(response.body.errors.order);
  assert.ok(response.body.errors.page);
  assert.ok(response.body.errors.limit);
});

test("invalid and missing artwork identifiers return distinct 400 and 404", async () => {
  const invalid = await request(app).get("/api/artworks/not-a-uuid").expect(400);
  assert.equal(invalid.body.error, "BadRequest");
  const missing = await request(app).get("/api/artworks/00000000-0000-4000-8000-000000000099").expect(404);
  assert.equal(missing.body.error, "NotFound");
});

test("calculator API preserves the Assignment 1 calculation and validation", async () => {
  const response = await request(app).get("/api/calculate?hallArea=240&m2PerVisitor=4&openingHours=8&visitLengthMin=60").expect(200);
  assert.equal(response.body.maxVisitorsAtOnce, 60);
  assert.equal(response.body.slotsPerDay, 8);
  assert.equal(response.body.visitorsPerDay, 480);
  const invalid = await request(app).get("/api/calculate?hallArea=0&openingHours=8&visitLengthMin=60").expect(400);
  assert.equal(invalid.body.error, "BadRequest");
  assert.ok(invalid.body.errors.hallArea);
});

test("shared validator still reports all A2 required form fields", async () => {
  const response = await request(app).post("/artworks").type("form").send({ title: "x" }).expect(400);
  for (const field of ["title", "artist", "year", "medium", "dimensions", "onDisplay"]) {
    assert.match(response.text, new RegExp(`id="${field}-error"`));
  }
  assert.match(response.text, /value="x"/);
});

test("duplicate artwork from the seed is rejected with sanitized 409", async () => {
  const response = await request(app).post("/api/artworks").send({
    title: "Girl with a Pearl Earring", artist: "Johannes Vermeer", year: 1665,
    medium: "Painting", dimensions: "44.5 × 39 cm", onDisplay: true,
  }).expect(409);
  assert.equal(response.body.error, "Conflict");
  assert.doesNotMatch(JSON.stringify(response.body), /23505|constraint|postgres/i);
});

test("joined artwork detail includes its related exhibitions in one response", async () => {
  const response = await request(app).get(`/api/artworks/${seededArtworkId}`).expect(200);
  assert.equal(response.body.artist, "Johannes Vermeer");
  assert.ok(Array.isArray(response.body.exhibitions));
  assert.ok(response.body.exhibitions.some((item) => item.id === "20000000-0000-4000-8000-000000000001"));
});

test("JSON create returns 201 and Location, then PUT returns 200", async () => {
  const createdResponse = await request(app).post("/api/artworks").send(artworkPayload()).expect(201);
  assert.equal(createdResponse.headers.location, `/api/artworks/${createdResponse.body.id}`);
  const updated = await request(app).put(`/api/artworks/${createdResponse.body.id}`)
    .send(artworkPayload({ title: `${prefix} revised` })).expect(200);
  assert.equal(updated.body.title, `${prefix} revised`);
  await request(app).delete(`/api/artworks/${createdResponse.body.id}`).expect(204);
});

test("JSON DELETE returns 404 on a missing row and 409 for an artwork referenced by an exhibition", async () => {
  await request(app).delete("/api/artworks/00000000-0000-4000-8000-000000000099").expect(404);
  const restricted = await request(app).delete(`/api/artworks/${seededArtworkId}`).expect(409);
  assert.equal(restricted.body.error, "Conflict");
});

test("HTML create, update, and delete still use PRG against PostgreSQL", async () => {
  const title = `${prefix} HTML work`;
  const created = await request(app).post("/artworks").type("form").send({
    title, artist: `${prefix} HTML artist`, year: "2020", medium: "Drawing", dimensions: "20 × 30 cm", onDisplay: "false",
  }).expect(303);
  const detail = await request(app).get(created.headers.location).expect(200);
  assert.match(detail.text, new RegExp(title));
  const id = created.headers.location.split("/")[2].split("?")[0];
  await request(app).post(`/artworks/${id}`).type("form").send({
    title: `${title} updated`, artist: `${prefix} HTML artist`, year: "2020", medium: "Drawing", dimensions: "20 × 30 cm", onDisplay: "true",
  }).expect(303);
  assert.equal((await request(app).get(`/api/artworks/${id}`).expect(200)).body.title, `${title} updated`);
  await request(app).post(`/artworks/${id}/delete`).expect(303);
  await request(app).get(`/api/artworks/${id}`).expect(404);
});

test("EJS escapes a script title while storing it in PostgreSQL", async () => {
  const created = await request(app).post("/artworks").type("form").send({
    title: `<script>${prefix}</script>`, artist: `${prefix} XSS artist`, year: "2023",
    medium: "Drawing", dimensions: "20 × 30 cm", onDisplay: "true",
  }).expect(303);
  const detail = await request(app).get(created.headers.location).expect(200);
  assert.match(detail.text, /&lt;script&gt;/);
  assert.doesNotMatch(detail.text, /<script>A3-/);
  const id = created.headers.location.split("/")[2].split("?")[0];
  await request(app).post(`/artworks/${id}/delete`).expect(303);
});

test("nested exhibition routes return arrays and create child associations", async () => {
  const artwork = await createArtwork();
  const exhibition = await request(app).post("/api/exhibitions").send({
    title: `${prefix} exhibition`, venue: "Test gallery", startDate: "2027-01-01", endDate: "2027-02-01", artworkIds: [],
  }).expect(201);
  const empty = await request(app).get(`/api/artworks/${artwork.id}/exhibitions`).expect(200);
  assert.deepEqual(empty.body, []);
  const attached = await request(app).post(`/api/artworks/${artwork.id}/exhibitions`).send({ exhibitionId: exhibition.body.id, position: 1 }).expect(201);
  assert.equal(attached.body.id, exhibition.body.id);
  const children = await request(app).get(`/api/artworks/${artwork.id}/exhibitions`).expect(200);
  assert.equal(children.body.length, 1);
  assert.equal(children.body[0].position, 1);
  assert.equal((await request(app).get(`/api/exhibitions/${exhibition.body.id}`).expect(200)).body.artworks[0].id, artwork.id);
  await pool.query("DELETE FROM exhibitions WHERE id = $1", [exhibition.body.id]);
  await pool.query("DELETE FROM artworks WHERE id = $1", [artwork.id]);
});

test("exhibition and exhibition_artworks writes roll back together on a bad artwork reference", async () => {
  const before = Number((await pool.query("SELECT count(*) FROM exhibitions WHERE title = $1", [`${prefix} rollback`])).rows[0].count);
  const bad = await request(app).post("/api/exhibitions").send({
    title: `${prefix} rollback`, venue: "Test gallery", startDate: "2027-01-01", endDate: "2027-02-01",
    artworkIds: [seededArtworkId, "00000000-0000-4000-8000-000000000099"],
  }).expect(409);
  assert.equal(bad.body.error, "Conflict");
  const afterFailure = Number((await pool.query("SELECT count(*) FROM exhibitions WHERE title = $1", [`${prefix} rollback`])).rows[0].count);
  assert.equal(afterFailure, before);
  const success = await request(app).post("/api/exhibitions").send({
    title: `${prefix} rollback`, venue: "Test gallery", startDate: "2027-01-01", endDate: "2027-02-01", artworkIds: [seededArtworkId],
  }).expect(201);
  assert.equal(success.body.artworks.length, 1);
  await pool.query("DELETE FROM exhibitions WHERE id = $1", [success.body.id]);
});

test("SQL reports aggregate related artwork counts", async () => {
  const exhibitionReport = await request(app).get("/api/reports/exhibition-artwork-counts").expect(200);
  assert.ok(exhibitionReport.body.data.some((item) => item.artworkCount >= 1));
  const mediumReport = await request(app).get("/api/reports/artwork-counts-by-medium").expect(200);
  assert.ok(mediumReport.body.data.some((item) => item.medium === "Painting" && item.artworkCount >= 1));
  await request(app).get("/api/reports/no-such-report").expect(404);
});

test("external collection data is cleaned and enriches artwork create and detail", async () => {
  clearExternalCache();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls += 1;
    const item = {
      id: 99100001, title: "External Study", artist_title: "External Artist", date_display: "1890",
      medium_display: "Oil on canvas", dimensions: "25 × 30 cm", image_id: "test-image", credit_line: "Museum gift",
    };
    return new Response(JSON.stringify({ data: String(url).includes("/search?") ? [item] : item }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  };
  try {
    const search = await request(app).get("/api/external/artworks?q=external-study").expect(200);
    assert.equal(search.body.data[0].yearLabel, "1890 CE");
    assert.equal(Object.keys(search.body.data[0]).length, 10);
    const artwork = await createArtwork({ externalArtworkId: 99100001 });
    assert.match(artwork.imageUrl, /test-image/);
    const detail = await request(app).get(`/api/artworks/${artwork.id}`).expect(200);
    assert.equal(detail.body.external.title, "External Study");
    assert.equal(calls, 2);
    await request(app).delete(`/api/artworks/${artwork.id}`).expect(204);
  } finally {
    globalThis.fetch = originalFetch;
    clearExternalCache();
  }
});

test("external invalid queries and upstream timeouts map to 400 and 504", async () => {
  await request(app).get("/api/external/artworks").expect(400);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw Object.assign(new Error("timeout"), { name: "TimeoutError" }); };
  clearExternalCache();
  try {
    const response = await request(app).get("/api/external/artworks?q=timeout-test").expect(504);
    assert.equal(response.body.error, "GatewayTimeout");
    assert.doesNotMatch(JSON.stringify(response.body), /timeout-test|TimeoutError/);
  } finally {
    globalThis.fetch = originalFetch;
    clearExternalCache();
  }
});

test("concurrent duplicate submissions are stopped by the PostgreSQL unique index", async () => {
  const payload = artworkPayload({ title: `${prefix} concurrent`, artist: `${prefix} concurrent artist` });
  const results = await Promise.all([
    request(app).post("/api/artworks").send(payload),
    request(app).post("/api/artworks").send(payload),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  const created = results.find((result) => result.status === 201);
  await request(app).delete(`/api/artworks/${created.body.id}`).expect(204);
});

test("about and artwork form pages keep the A2 personal and collection content", async () => {
  const about = await request(app).get("/about").expect(200);
  assert.match(about.text, /Variant 24/);
  assert.match(about.text, /242610/);
  const blankForm = await request(app).get("/artworks/new").expect(200);
  assert.match(blankForm.text, /name="title"/);
  const editForm = await request(app).get(`/artworks/${seededArtworkId}/edit`).expect(200);
  assert.match(editForm.text, /value="Girl with a Pearl Earring"/);
});

test("unknown API paths return JSON and unknown pages render HTML", async () => {
  const api = await request(app).get("/api/no-such-route").expect(404).expect("Content-Type", /json/);
  assert.equal(api.body.error, "NotFound");
  const page = await request(app).get("/no-such-page").expect(404).expect("Content-Type", /html/);
  assert.match(page.text, /could not be found/i);
});

test("shared validator still parses number, integer, date, enum, and booleans", () => {
  const schema = {
    label: { type: "string", required: true, min: 2, max: 8 }, score: { type: "number", required: true, min: 0, max: 10 },
    year: { type: "integer", required: true, min: 1, max: 5 }, date: { type: "date", required: true, min: "2020-01-01", max: "2030-12-31" },
    medium: { type: "enum", required: true, values: ["Painting", "Drawing"] }, onDisplay: { type: "boolean", required: true },
  };
  const req = { body: { label: "Work", score: "8.5", year: "3", date: "2025-04-01", medium: "Drawing", onDisplay: "false" } };
  const res = { locals: {} };
  let error;
  validate(schema)(req, res, (nextError) => { error = nextError; });
  assert.equal(error, undefined);
  assert.equal(req.validatedBody.score, 8.5);
  assert.equal(req.validatedBody.year, 3);
  assert.equal(req.validatedBody.onDisplay, false);
});
