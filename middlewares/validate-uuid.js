const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function validateUuid(parameter = "id") {
  return function validateUuidParameter(req, res, next) {
    if (!uuidPattern.test(String(req.params[parameter] || ""))) {
      return next(Object.assign(new Error(`${parameter} must be a valid UUID.`), { code: "bad_request" }));
    }
    next();
  };
}
