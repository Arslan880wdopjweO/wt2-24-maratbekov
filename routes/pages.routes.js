import { Router } from "express";
import { home, about } from "../controllers/pages.controller.js";

const router = Router();
router.get("/", home);
router.get("/about", about);
export default router;
