import { Router } from "express";
import { calculatorPage, calculatorApi } from "../controllers/calculator.controller.js";

const router = Router();
router.get("/calculator", calculatorPage);
router.get("/api/calculate", calculatorApi);
export default router;
