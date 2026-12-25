import { personal } from "../lib/personal.js";

export function home(req, res) {
  res.render("home", { pageTitle: "Museum & Gallery", personal });
}

export function about(req, res) {
  res.render("about", { pageTitle: "About", personal, variant: 24, domain: "Museum and Art Gallery Catalog" });
}
