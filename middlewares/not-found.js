export default function notFound(req, res, next) {
  if (req.originalUrl.startsWith("/api/")) {
    return next(Object.assign(new Error("The requested API endpoint was not found."), { status: 404 }));
  }
  res.status(404).render("error", {
    pageTitle: "Page not found",
    status: 404,
    message: "The page you requested could not be found.",
    errors: {},
  });
}
