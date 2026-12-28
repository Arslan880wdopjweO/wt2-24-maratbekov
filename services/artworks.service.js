import { randomUUID } from "node:crypto";
import * as repository from "../models/artworks.repository.js";
import { getArtworkById as getExternalArtworkById } from "./art-institute.client.js";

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
  externalArtworkId: { type: "integer", min: 1 },
});

function badRequest(message, errors) {
  return Object.assign(new Error(message), { code: "bad_request", errors });
}

export async function listArtworks(query = {}) {
  const allowedSorts = ["title", "artist", "year", "createdAt", "medium"];
  const sort = query.sort === undefined ? "title" : query.sort;
  const order = query.order === undefined ? "asc" : query.order;
  const errors = {};
  if (!allowedSorts.includes(sort)) errors.sort = [`Sort must be one of: ${allowedSorts.join(", ")}`];
  if (!["asc", "desc"].includes(order)) errors.order = ["Order must be asc or desc"];
  const medium = query.medium || "";
  if (medium && !mediums.includes(medium)) errors.medium = [`Medium must be one of: ${mediums.join(", ")}`];
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1) errors.page = ["Page must be a positive integer"];
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) errors.limit = ["Limit must be an integer from 1 to 50"];
  let onDisplay;
  if (query.onDisplay !== undefined) {
    if (!["true", "false"].includes(String(query.onDisplay))) errors.onDisplay = ["onDisplay must be true or false"];
    else onDisplay = String(query.onDisplay) === "true";
  }
  if (Object.keys(errors).length) throw badRequest("Invalid list filters", errors);

  const search = String(query.q || "").trim().toLocaleLowerCase();
  if (search.length > 200) throw badRequest("Search text is too long", { q: ["Search must be at most 200 characters"] });
  const result = await repository.list({ q: search, medium, onDisplay, page, limit, sort, order });
  if (query.api === true) return { data: result.data, meta: { page, limit, total: result.total } };
  return result.data;
}

export function getArtwork(id) {
  return repository.findById(id);
}

export function createArtwork(values) {
  return serializeBusinessRule(async () => {
    const now = new Date().toISOString();
    let imageUrl;
    if (values.externalArtworkId) imageUrl = (await getExternalArtworkById(values.externalArtworkId)).imageUrl;
    return repository.create({ id: randomUUID(), ...values, imageUrl, createdAt: now, updatedAt: now });
  });
}

export function updateArtwork(id, values) {
  return serializeBusinessRule(async () => {
    let imageUrl;
    if (values.externalArtworkId) imageUrl = (await getExternalArtworkById(values.externalArtworkId)).imageUrl;
    const updated = await repository.update(id, { ...values, imageUrl, updatedAt: new Date().toISOString() });
    if (!updated) throw Object.assign(new Error("Artwork not found."), { code: "not_found" });
    return updated;
  });
}

export async function deleteArtwork(id) {
  const removed = await repository.remove(id);
  if (!removed) throw Object.assign(new Error("Artwork not found."), { code: "not_found" });
}

export async function enrichArtwork(artwork) {
  if (!artwork.externalArtworkId) return artwork;
  const external = await getExternalArtworkById(artwork.externalArtworkId);
  return { ...artwork, external };
}

export const repositoryOperations = Object.freeze({
  listExhibitionsForArtwork: repository.listExhibitionsForArtwork,
  attachArtworkToExhibition: repository.attachArtworkToExhibition,
  createExhibitionWithArtworks: repository.createExhibitionWithArtworks,
  findExhibitionById: repository.findExhibitionById,
  getExhibitionById: repository.getExhibitionById,
  reportExhibitionArtworkCounts: repository.reportExhibitionArtworkCounts,
  reportArtworkCountsByMedium: repository.reportArtworkCountsByMedium,
});
