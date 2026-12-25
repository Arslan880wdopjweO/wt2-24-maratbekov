import { randomUUID } from "node:crypto";
import * as repository from "../models/artworks.repository.js";

export const mediums = Object.freeze([
  "Painting",
  "Sculpture",
  "Photography",
  "Drawing",
  "Print",
  "Textile",
  "Installation",
]);

let businessRuleQueue = Promise.resolve();

function serializeBusinessRule(operation) {
  const result = businessRuleQueue.then(operation);
  businessRuleQueue = result.catch(() => {});
  return result;
}

export const artworkSchema = Object.freeze({
  title: { type: "string", required: true, min: 2, max: 200 },
  artist: { type: "string", required: true, min: 2, max: 120 },
  year: { type: "integer", required: true, min: -4000, max: new Date().getFullYear() },
  medium: { type: "enum", required: true, values: mediums },
  dimensions: { type: "string", required: true, min: 2, max: 100 },
  onDisplay: { type: "boolean", required: true },
});

function badRequest(message, errors) {
  return Object.assign(new Error(message), { code: "bad_request", errors });
}

function duplicateArtwork(title, artist, year, records, excludedId) {
  const normalize = (value) => String(value).trim().toLocaleLowerCase();
  return records.some((item) => item.id !== excludedId
    && normalize(item.title) === normalize(title)
    && normalize(item.artist) === normalize(artist)
    && Number(item.year) === Number(year));
}

export async function listArtworks(query = {}) {
  const allowedSorts = ["title", "artist", "year", "createdAt"];
  const sort = query.sort === undefined ? "title" : query.sort;
  const order = query.order === undefined ? "asc" : query.order;
  const errors = {};
  if (!allowedSorts.includes(sort)) errors.sort = [`Sort must be one of: ${allowedSorts.join(", ")}`];
  if (!["asc", "desc"].includes(order)) errors.order = ["Order must be asc or desc"];
  const medium = query.medium || "";
  if (medium && !mediums.includes(medium)) errors.medium = [`Medium must be one of: ${mediums.join(", ")}`];
  if (Object.keys(errors).length) throw badRequest("Invalid list filters", errors);

  const search = String(query.q || "").trim().toLocaleLowerCase();
  const records = await repository.findAll();
  return records
    .filter((item) => !search || [item.title, item.artist, item.medium, item.dimensions]
      .some((value) => String(value).toLocaleLowerCase().includes(search)))
    .filter((item) => !medium || item.medium === medium)
    .sort((a, b) => {
      const left = a[sort];
      const right = b[sort];
      const comparison = sort === "year" ? Number(left) - Number(right)
        : String(left).localeCompare(String(right), undefined, { sensitivity: "base", numeric: true });
      return order === "desc" ? -comparison : comparison;
    });
}

export function getArtwork(id) {
  return repository.findById(id);
}

export function createArtwork(values) {
  return serializeBusinessRule(async () => {
    const records = await repository.findAll();
    if (duplicateArtwork(values.title, values.artist, values.year, records)) {
      throw Object.assign(new Error("An artwork with this title, artist, and year already exists."), { code: "conflict" });
    }
    const now = new Date().toISOString();
    return repository.create({ id: randomUUID(), ...values, createdAt: now, updatedAt: now });
  });
}

export function updateArtwork(id, values) {
  return serializeBusinessRule(async () => {
    const records = await repository.findAll();
    if (duplicateArtwork(values.title, values.artist, values.year, records, id)) {
      throw Object.assign(new Error("An artwork with this title, artist, and year already exists."), { code: "conflict" });
    }
    const updated = await repository.update(id, { ...values, updatedAt: new Date().toISOString() });
    if (!updated) throw Object.assign(new Error("Artwork not found."), { code: "not_found" });
    return updated;
  });
}

export async function deleteArtwork(id) {
  const removed = await repository.remove(id);
  if (!removed) throw Object.assign(new Error("Artwork not found."), { code: "not_found" });
}
