import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import validate from "../middlewares/validate.js";

const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), "artwork-app-test-"));
const testDataFile = path.join(temporaryDirectory, "artworks.json");
const seed = await readFile(new URL("../data/artworks.json", import.meta.url), "utf8");
await writeFile(testDataFile, seed, "utf8");
process.env.ARTWORKS_DATA_FILE = testDataFile;
const { default: app } = await import("../app.js");
const validArtwork = {
  title: "Test Gallery Study",
  artist: "Test Artist",
  year: "2020",
  medium: "Drawing",
  dimensions: "20 × 30 cm",
  onDisplay: "false",
};

after(async () => {
  await rm(temporaryDirectory, { recursive: true, force: true });
  delete process.env.ARTWORKS_DATA_FILE;
});

test("GET / renders the Express home page", async () => {
  const response = await request(app).get("/").expect(200).expect("Content-Type", /html/);
  assert.match(response.text, /Art, seen/);
  assert.match(response.text, /Arslan Maratbekov/);
});

test("GET /api/artworks returns the seeded collection", async () => {
  const response = await request(app).get("/api/artworks").expect(200).expect("Content-Type", /json/);
  assert.equal(response.body.length, 9);
  assert.ok(response.body.some((artwork) => artwork.id === "7e10ea1e-48ed-4c35-b748-f3b13206f879"));
});

test("list search, medium filter, and sort share the page query rules", async () => {
  const response = await request(app).get("/api/artworks?q=the&medium=Painting&sort=year&order=desc").expect(200);
  assert.ok(response.body.length >= 1);
  assert.ok(response.body.every((artwork) => artwork.medium === "Painting"));
  assert.deepEqual(response.body.map((artwork) => artwork.year), [...response.body.map((artwork) => artwork.year)].sort((a, b) => b - a));
});

test("invalid sort options return a JSON 400", async () => {
  const response = await request(app).get("/api/artworks?sort=unknown&order=sideways").expect(400);
  assert.equal(response.body.error, "BadRequest");
  assert.ok(response.body.errors.sort);
  assert.ok(response.body.errors.order);
});

test("an unknown artwork returns the documented JSON 404", async () => {
  const response = await request(app).get("/api/artworks/no-such-artwork").expect(404);
  assert.equal(response.body.error, "NotFound");
  assert.match(response.body.message, /not found/i);
});

test("calculator API preserves the Assignment 1 calculation", async () => {
  const response = await request(app).get("/api/calculate?hallArea=240&m2PerVisitor=4&openingHours=8&visitLengthMin=60").expect(200);
  assert.equal(response.body.maxVisitorsAtOnce, 60);
  assert.equal(response.body.slotsPerDay, 8);
  assert.equal(response.body.visitorsPerDay, 480);
});

test("invalid calculator input returns JSON 400", async () => {
  const response = await request(app).get("/api/calculate?hallArea=0&openingHours=8&visitLengthMin=60").expect(400);
  assert.equal(response.body.error, "BadRequest");
  assert.ok(response.body.errors.hallArea);
});

test("the shared validator collects all required field errors", async () => {
  const response = await request(app).post("/artworks").type("form").send({ title: "x" }).expect(400);
  for (const field of ["title", "artist", "year", "medium", "dimensions", "onDisplay"]) {
    assert.match(response.text, new RegExp(`id="${field}-error"`));
  assert.match(response.text, /value="x"/);
  }
});

test("duplicate title, artist, and year returns 409 Conflict", async () => {
  const response = await request(app).post("/artworks").type("form").send({
    title: "Girl with a Pearl Earring", artist: "Johannes Vermeer", year: "1665",
    medium: "Painting", dimensions: "44.5 × 39 cm", onDisplay: "true",
  }).expect(409);
  assert.match(response.text, /already exists/i);
});

test("HTML create, update, and delete use PRG and persist JSON data", async () => {
  const created = await request(app).post("/artworks").type("form").send(validArtwork).expect(303);
  const location = created.headers.location;
  const detail = await request(app).get(location).expect(200);
  assert.match(detail.text, /Test Gallery Study/);
  const id = location.split("/")[2].split("?")[0];
  const update = await request(app).post(`/artworks/${id}`).type("form").send({ ...validArtwork, title: "Updated Gallery Study" }).expect(303);
  assert.match(update.headers.location, /msg=updated/);
  const apiRecord = await request(app).get(`/api/artworks/${id}`).expect(200);
  assert.equal(apiRecord.body.title, "Updated Gallery Study");
  await request(app).post(`/artworks/${id}/delete`).expect(303);
  await request(app).get(`/api/artworks/${id}`).expect(404);
});

test("EJS escapes a script title in the detail page", async () => {
  const created = await request(app).post("/artworks").type("form").send({ ...validArtwork, title: "<script>alert(1)</script>" }).expect(303);
  const location = created.headers.location;
  const detail = await request(app).get(location).expect(200);
  assert.match(detail.text, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(detail.text, /<script>alert\(1\)<\/script>/);
  const id = location.split("/")[2].split("?")[0];
  await request(app).post(`/artworks/${id}/delete`).expect(303);
});

test("unknown API paths return JSON while unknown pages render HTML", async () => {
  const api = await request(app).get("/api/no-such-route").expect(404).expect("Content-Type", /json/);
  assert.equal(api.body.error, "NotFound");
  const page = await request(app).get("/no-such-page").expect(404).expect("Content-Type", /html/);
  assert.match(page.text, /could not be found/i);
});


test("validator supports number, integer, date bounds, enum, and booleans", () => {
  const schema = {
    label: { type: "string", required: true, min: 2, max: 8 },
    score: { type: "number", required: true, min: 0, max: 10 },
    year: { type: "integer", required: true, min: 1, max: 5 },
    date: { type: "date", required: true, min: "2020-01-01", max: "2030-12-31" },
    medium: { type: "enum", required: true, values: ["Painting", "Drawing"] },
    onDisplay: { type: "boolean", required: true },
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

test("validator reports out-of-range dates and invalid field values", () => {
  const schema = {
    date: { type: "date", required: true, min: "2020-01-01" },
    medium: { type: "enum", required: true, values: ["Painting"] },
  };
  const req = { body: { date: "2019-12-31", medium: "Metal" } };
  const res = { locals: {} };
  let error;
  validate(schema)(req, res, (nextError) => { error = nextError; });
  assert.equal(error.status, 400);
  assert.ok(error.errors.date);
  assert.ok(error.errors.medium);
});

test("unexpected repository failures return a generic 500 API message", async () => {
  const original = await readFile(testDataFile, "utf8");
  await writeFile(testDataFile, "not valid JSON", "utf8");
  try {
    const response = await request(app).get("/api/artworks").expect(500);
    assert.equal(response.body.message, "Something went wrong. Please try again later.");
    assert.doesNotMatch(response.body.message, /JSON|SyntaxError/);
  } finally {
    await writeFile(testDataFile, original, "utf8");
  }
});

test("concurrent duplicate submissions still allow only one artwork", async () => {
  const payload = { ...validArtwork, title: "Concurrent Unique Study", artist: "Concurrency Test", year: "2024" };
  const results = await Promise.all([
    request(app).post("/artworks").type("form").send(payload),
    request(app).post("/artworks").type("form").send(payload),
  ]);
  assert.deepEqual(results.map((response) => response.status).sort(), [303, 409]);
  const created = results.find((response) => response.status === 303);
  const id = created.headers.location.split("/")[2].split("?")[0];
  await request(app).post(`/artworks/${id}/delete`).expect(303);
});

test("about, new, and edit pages render the correct personal and record data", async () => {
  const about = await request(app).get("/about").expect(200);
  assert.match(about.text, /Variant 24/);
  assert.match(about.text, /242610/);
  const blankForm = await request(app).get("/artworks/new").expect(200);
  assert.match(blankForm.text, /name="title"/);
  const editForm = await request(app).get("/artworks/7e10ea1e-48ed-4c35-b748-f3b13206f879/edit").expect(200);
  assert.match(editForm.text, /value="Girl with a Pearl Earring"/);
});

test("HTML list keeps selected search and sort controls", async () => {
  const response = await request(app).get("/artworks?q=the&medium=Painting&sort=year&order=desc").expect(200);
  assert.match(response.text, /name="q" type="search" value="the"/);
  assert.match(response.text, /value="Painting" selected/);
  assert.match(response.text, /value="year" selected/);
  assert.match(response.text, /value="desc" selected/);
});

test("calculator page renders its form and returns HTML validation errors", async () => {
  const blank = await request(app).get("/calculator").expect(200);
  assert.match(blank.text, /Exhibition capacity/);
  assert.match(blank.text, /name="hallArea"/);
  const invalid = await request(app).get("/calculator?hallArea=0&openingHours=8&visitLengthMin=60").expect(400);
  assert.match(invalid.text, /Hall area must be between/);
  assert.match(invalid.text, /name="hallArea"/);
});
