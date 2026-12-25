import { Router } from "express";
import * as controller from "../controllers/artworks.controller.js";
import loadItem from "../middlewares/load-item.js";
import validate from "../middlewares/validate.js";
import { artworkSchema } from "../services/artworks.service.js";

const router = Router();
router.get("/", controller.listArtworks);
router.get("/new", controller.newArtworkForm);
router.post("/", validate(artworkSchema), controller.createArtwork);
router.get("/:id", loadItem, controller.showArtwork);
router.get("/:id/edit", loadItem, controller.editArtworkForm);
router.post("/:id", loadItem, validate(artworkSchema), controller.updateArtwork);
router.post("/:id/delete", loadItem, controller.deleteArtwork);
export default router;
