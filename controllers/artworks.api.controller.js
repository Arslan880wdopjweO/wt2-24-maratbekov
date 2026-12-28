import * as service from "../services/artworks.service.js";
import { searchArtworks, getArtworkById } from "../services/art-institute.client.js";

export async function list(req, res) {
  res.json(await service.listArtworks({ ...req.query, api: true }));
}

export async function detail(req, res) {
  res.json(await service.enrichArtwork(req.item));
}

export async function create(req, res) {
  const artwork = await service.createArtwork(req.validatedBody);
  res.location(`/api/artworks/${artwork.id}`);
  res.status(201).json(artwork);
}

export async function update(req, res) {
  res.json(await service.updateArtwork(req.params.id, req.validatedBody));
}

export async function remove(req, res) {
  await service.deleteArtwork(req.params.id);
  res.status(204).end();
}

export async function exhibitions(req, res) {
  const items = await service.repositoryOperations.listExhibitionsForArtwork(req.params.id);
  res.json(items);
}

export async function addExhibition(req, res) {
  const { exhibitionId, position } = req.validatedBody;
  const exhibition = await service.repositoryOperations.findExhibitionById(exhibitionId);
  if (!exhibition) throw Object.assign(new Error("Exhibition not found."), { code: "not_found" });
  const association = await service.repositoryOperations.attachArtworkToExhibition(req.params.id, exhibitionId, position);
  res.location(`/api/artworks/${req.params.id}/exhibitions`);
  res.status(201).json(association);
}

export async function createExhibition(req, res) {
  const artworkIds = req.body.artworkIds ?? [];
  if (!Array.isArray(artworkIds) || artworkIds.length > 50
      || artworkIds.some((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id)))) {
    throw Object.assign(new Error("artworkIds must be an array of at most 50 valid artwork UUIDs."), {
      status: 400, errors: { artworkIds: ["must contain valid artwork UUIDs"] },
    });
  }
  if (new Set(artworkIds).size !== artworkIds.length) {
    throw Object.assign(new Error("Each artwork can appear only once in an exhibition."), {
      status: 400, errors: { artworkIds: ["must not contain duplicates"] },
    });
  }
  const exhibition = await service.repositoryOperations.createExhibitionWithArtworks({
    ...req.validatedBody,
    artworkIds,
  });
  res.location(`/api/exhibitions/${exhibition.id}`);
  res.status(201).json(exhibition);
}

export async function exhibitionDetail(req, res) {
  const exhibition = await service.repositoryOperations.getExhibitionById(req.params.id);
  if (!exhibition) throw Object.assign(new Error("Exhibition not found."), { code: "not_found" });
  res.json(exhibition);
}

export async function report(req, res) {
  const reports = {
    "exhibition-artwork-counts": service.repositoryOperations.reportExhibitionArtworkCounts,
    "artwork-counts-by-medium": service.repositoryOperations.reportArtworkCountsByMedium,
  };
  const getReport = reports[req.params.name];
  if (!getReport) throw Object.assign(new Error("Report not found."), { code: "not_found" });
  res.json({ data: await getReport() });
}

export async function externalSearch(req, res) {
  res.json({ data: await searchArtworks(req.query.q) });
}

export async function externalDetail(req, res) {
  res.json(await getArtworkById(req.params.id));
}

export const artworkApiSchema = Object.freeze({
  exhibitionId: { type: "string", required: true, min: 36, max: 36 },
  position: { type: "integer", required: true, min: 1, max: 10000 },
});

export const exhibitionSchema = Object.freeze({
  title: { type: "string", required: true, min: 2, max: 200 },
  venue: { type: "string", required: true, min: 2, max: 200 },
  startDate: { type: "date", required: true },
  endDate: { type: "date", required: true },
});
