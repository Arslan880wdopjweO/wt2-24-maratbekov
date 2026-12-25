import * as service from "../services/artworks.service.js";

function listOptions(query) {
  return { q: query.q || "", medium: query.medium || "", sort: query.sort || "title", order: query.order || "asc" };
}

export async function listArtworks(req, res) {
  const artworks = await service.listArtworks(req.query);
  if (req.originalUrl.startsWith("/api/")) return res.json(artworks);
  res.render("artworks/list", {
    pageTitle: "Collection",
    artworks,
    filters: listOptions(req.query),
    mediums: service.mediums,
    message: req.query.msg || "",
  });
}

export function newArtworkForm(req, res) {
  res.render("artworks/form", {
    pageTitle: "Add an artwork",
    artwork: {},
    errors: {},
    message: "",
    isEditing: false,
    mediums: service.mediums,
  });
}

export function showArtwork(req, res) {
  if (req.originalUrl.startsWith("/api/")) return res.json(req.item);
  res.render("artworks/show", { pageTitle: req.item.title, artwork: req.item, message: req.query.msg || "" });
}

export async function createArtwork(req, res) {
  const artwork = await service.createArtwork(req.validatedBody);
  res.redirect(303, `/artworks/${artwork.id}?msg=created`);
}

export function editArtworkForm(req, res) {
  res.render("artworks/form", {
    pageTitle: "Edit artwork",
    artwork: req.item,
    errors: {},
    message: "",
    isEditing: true,
    mediums: service.mediums,
  });
}

export async function updateArtwork(req, res) {
  const artwork = await service.updateArtwork(req.item.id, req.validatedBody);
  res.redirect(303, `/artworks/${artwork.id}?msg=updated`);
}

export async function deleteArtwork(req, res) {
  await service.deleteArtwork(req.item.id);
  res.redirect(303, "/artworks?msg=deleted");
}
