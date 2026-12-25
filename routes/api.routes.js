import { Router } from "express";
import * as controller from "../controllers/artworks.controller.js";
import loadItem from "../middlewares/load-item.js";

const router = Router();
router.get("/artworks", controller.listArtworks);
router.get("/artworks/:id", loadItem, controller.showArtwork);
export default router;
