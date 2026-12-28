function statusName(status) {
  return ({ 400: "BadRequest", 404: "NotFound", 409: "Conflict", 502: "BadGateway", 504: "GatewayTimeout" })[status] || "InternalServerError";
}

export default function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const postgresStatuses = { "23505": 409, "23503": 409, "23514": 400, "22P02": 400 };
  const codeStatuses = {
    bad_request: 400,
    not_found: 404,
    conflict: 409,
    upstream_bad_request: 400,
    upstream_not_found: 404,
    upstream_bad_gateway: 502,
    upstream_timeout: 504,
  };
  const mappedDatabaseStatus = postgresStatuses[err.code];
  if (mappedDatabaseStatus) console.error("PostgreSQL request failed:", err);
  const status = codeStatuses[err.code] || ([400, 404, 409].includes(err.status) ? err.status : 500);
  const responseStatus = mappedDatabaseStatus || status;
  if (responseStatus >= 500 && !mappedDatabaseStatus) console.error(err.stack || err);
  const message = responseStatus >= 500 || mappedDatabaseStatus
    ? (responseStatus === 502 ? "The external service is unavailable." : responseStatus === 504
      ? "The external service timed out." : err.code === "23503" ? "The request conflicts with a catalog relationship."
        : err.code === "23514" ? "One or more fields violate catalog rules."
          : err.code === "22P02" ? "The request contains a malformed value."
            : mappedDatabaseStatus ? "The request conflicts with catalog data." : "Something went wrong. Please try again later.")
    : err.message;

  if (req.originalUrl.startsWith("/api/")) {
    const body = { error: statusName(responseStatus), message };
    if (err.errors) body.errors = err.errors;
    return res.status(responseStatus).json(body);
  }

  const formRoute = req.method === "POST" && /^\/artworks(?:\/[^/]+)?(?:\?.*)?$/.test(req.originalUrl);
  if (formRoute) {
    return res.status(responseStatus).render("artworks/form", {
      pageTitle: req.item ? "Edit artwork" : "Add an artwork",
      artwork: { ...(req.item || {}), ...(res.locals.formValues || {}) },
      errors: err.errors || {},
      message: responseStatus === 409 ? message : "",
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
  res.status(responseStatus).render("error", { pageTitle: "Request error", status: responseStatus, message, errors: err.errors || {} });
}
