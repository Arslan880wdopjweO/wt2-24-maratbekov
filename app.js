import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pagesRouter from "./routes/pages.routes.js";
import itemsRouter from "./routes/items.routes.js";
import apiRouter from "./routes/api.routes.js";
import calculatorRouter from "./routes/calculator.routes.js";
import logger from "./middlewares/logger.js";
import notFound from "./middlewares/not-found.js";
import errorHandler from "./middlewares/error-handler.js";
import { personal } from "./lib/personal.js";
import { mediums } from "./services/artworks.service.js";

const app = express();
const directory = path.dirname(fileURLToPath(import.meta.url));
app.set("views", path.join(directory, "views"));
app.set("view engine", "ejs");
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(directory, "public")));
app.use((req, res, next) => {
  res.locals.personal = personal;
  res.locals.mediums = mediums;
  next();
});
app.use(logger);
app.use("/", pagesRouter);
app.use("/artworks", itemsRouter);
app.use("/api", apiRouter);
app.use("/", calculatorRouter);
app.use(notFound);
app.use(errorHandler);

export default app;
