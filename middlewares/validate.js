function missing(value) {
  return value === undefined || value === null || (typeof value === "string" && value.trim() === "");
}

function parseValue(raw, rule) {
  if (rule.type === "string") return typeof raw === "string" ? raw.trim() : String(raw).trim();
  if (rule.type === "number" || rule.type === "integer") {
    const value = typeof raw === "number" ? raw : Number(String(raw).trim());
    if (!Number.isFinite(value) || (rule.type === "integer" && !Number.isInteger(value))) return { invalid: true };
    return value;
  }
  if (rule.type === "boolean") {
    if (raw === true || raw === "true") return true;
    if (raw === false || raw === "false") return false;
    return { invalid: true };
  }
  if (rule.type === "date") {
    const value = String(raw).trim();
    const timestamp = Date.parse(value);
    if (!value || !Number.isFinite(timestamp)) return { invalid: true };
    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(timestamp).toISOString().slice(0, 10) !== value) return { invalid: true };
    return value;
  }
  if (rule.type === "enum") return String(raw).trim();
  return { invalid: true };
}

export function validate(schema) {
  return function validateRequest(req, res, next) {
    const input = req.body ?? {};
    const values = {};
    const errors = {};

    for (const [field, rule] of Object.entries(schema)) {
      const raw = input[field];
      const fieldErrors = [];
      if (missing(raw)) {
        if (rule.required) fieldErrors.push("is required");
        if (fieldErrors.length) errors[field] = fieldErrors;
        continue;
      }

      const value = parseValue(raw, rule);
      if (value && typeof value === "object" && value.invalid) {
        fieldErrors.push(rule.type === "integer" ? "must be an integer" : `must be a valid ${rule.type}`);
      } else {
        if (rule.type === "enum" && !rule.values.includes(value)) {
          fieldErrors.push(`must be one of: ${rule.values.join(", ")}`);
        }
        if (rule.type === "date") {
          const timestamp = Date.parse(value);
          const minimum = rule.min === undefined ? undefined : Date.parse(rule.min);
          const maximum = rule.max === undefined ? undefined : Date.parse(rule.max);
          if (minimum !== undefined && timestamp < minimum) fieldErrors.push(`must be on or after ${rule.min}`);
          if (maximum !== undefined && timestamp > maximum) fieldErrors.push(`must be on or before ${rule.max}`);
        } else if (typeof value === "string") {
          if (rule.min !== undefined && value.length < rule.min) fieldErrors.push(`must be at least ${rule.min} characters`);
          if (rule.max !== undefined && value.length > rule.max) fieldErrors.push(`must be at most ${rule.max} characters`);
        } else if (typeof value === "number") {
          if (rule.min !== undefined && value < rule.min) fieldErrors.push(`must be at least ${rule.min}`);
          if (rule.max !== undefined && value > rule.max) fieldErrors.push(`must be at most ${rule.max}`);
        }
        values[field] = value;
      }
      if (fieldErrors.length) errors[field] = fieldErrors;
    }

    if (Object.keys(errors).length) {
      res.locals.formValues = input;
      res.locals.formErrors = errors;
      return next(Object.assign(new Error("Please correct the highlighted fields."), { status: 400, errors }));
    }
    req.validatedBody = values;
    next();
  };
}

export default validate;
