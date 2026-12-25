function statusName(status) {
  return ({ 400: "BadRequest", 404: "NotFound", 409: "Conflict" })[status] || "InternalServerError";
}

export default function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const codeStatuses = { bad_request: 400, not_found: 404, conflict: 409 };
  const status = codeStatuses[err.code] || ([400, 404, 409].includes(err.status) ? err.status : 500);
  if (status === 500) console.error(err.stack || err);
  const message = status === 500 ? "Something went wrong. Please try again later." : err.message;

  if (req.originalUrl.startsWith("/api/")) {
    const body = { error: statusName(status), message };
    if (err.errors) body.errors = err.errors;
    return res.status(status).json(body);
  }

  const formRoute = req.method === "POST" && /^\/artworks(?:\/[^/]+)?(?:\?.*)?$/.test(req.originalUrl);
  if (formRoute) {
    return res.status(status).render("artworks/form", {
      pageTitle: req.item ? "Edit artwork" : "Add an artwork",
      artwork: { ...(req.item || {}), ...(res.locals.formValues || {}) },
      errors: err.errors || {},
      message: status === 409 ? message : "",
      isEditing: Boolean(req.item),
      mediums: req.app.locals.mediums,
    });
  }
  if (req.path === "/calculator") {
    return res.status(status).render("calculator", {
      pageTitle: "Exhibition capacity calculator",
      values: res.locals.formValues || req.query,
      errors: err.errors || {},
      result: null,
    });
  }
  res.status(status).render("error", { pageTitle: "Request error", status, message, errors: err.errors || {} });
}
