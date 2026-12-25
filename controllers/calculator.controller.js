import { calculateCapacity } from "../services/calculator.service.js";

export function calculatorPage(req, res) {
  const hasInput = ["hallArea", "m2PerVisitor", "openingHours", "visitLengthMin"].some((field) => req.query[field] !== undefined);
  if (!hasInput) {
    return res.render("calculator", { pageTitle: "Exhibition capacity calculator", values: { m2PerVisitor: "4" }, errors: {}, result: null });
  }
  const { values, result } = calculateCapacity(req.query);
  res.render("calculator", { pageTitle: "Exhibition capacity calculator", values, errors: {}, result });
}

export function calculatorApi(req, res) {
  const { values, result } = calculateCapacity(req.query);
  res.json({ input: values, ...result });
}
