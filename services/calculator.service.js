import { calculateExhibitionCapacity } from "../lib/calculator.js";
import { validateInput } from "../lib/validate.js";

export function calculateCapacity(raw) {
  const validation = validateInput(raw);
  if (!validation.ok) {
    throw Object.assign(new Error("Please enter valid calculator values."), {
      code: "bad_request",
      errors: Object.fromEntries(Object.entries(validation.errors).map(([field, message]) => [field, [message]])),
      values: validation.rawValues,
    });
  }
  return { values: validation.values, result: calculateExhibitionCapacity(validation.values) };
}
