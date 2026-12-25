import { getArtwork } from "../services/artworks.service.js";

export default async function loadItem(req, res, next) {
  const artwork = await getArtwork(req.params.id);
  if (!artwork) {
    return next(Object.assign(new Error("Artwork not found."), { status: 404 }));
  }
  req.item = artwork;
  res.locals.item = artwork;
  next();
}
