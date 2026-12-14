const fieldRules = {
  hallArea: { label: "Hall area", min: 1, max: 10000, step: 0.1 },
  m2PerVisitor: { label: "Area per visitor", min: 0.5, max: 100, step: 0.1 },
  openingHours: { label: "Opening hours per day", min: 0.25, max: 24, step: 0.25 },
  visitLengthMin: { label: "Visit length", min: 15, max: 480, step: 1 },
};

function matchesStep(value, min, step) {
  const units = (value - min) / step;
  return Math.abs(units - Math.round(units)) < 1e-8;
}

export function validateInput(raw = {}) {
  const rawValues = {
    hallArea: raw.hallArea ?? "",
    m2PerVisitor: raw.m2PerVisitor === undefined || raw.m2PerVisitor === "" ? "4" : raw.m2PerVisitor,
    openingHours: raw.openingHours ?? "",
    visitLengthMin: raw.visitLengthMin ?? "",
  };
  const errors = {};
  const values = {};

  for (const [field, rule] of Object.entries(fieldRules)) {
    const text = String(rawValues[field]).trim();
    if (text === "") {
      errors[field] = rule.label + " is required";
      continue;
    }
    const number = Number(text);
    if (!Number.isFinite(number)) {
      errors[field] = rule.label + " must be a number";
      continue;
    }
    if (number < rule.min || number > rule.max) {
      errors[field] = rule.label + " must be between " + rule.min + " and " + rule.max;
      continue;
    }
    if (!matchesStep(number, rule.min, rule.step)) {
      errors[field] = rule.label + " must match the step " + rule.step;
      continue;
    }
    values[field] = number;
  }

  return { ok: Object.keys(errors).length === 0, values, errors, rawValues };
}

export const inputRules = Object.freeze({ ...fieldRules });
