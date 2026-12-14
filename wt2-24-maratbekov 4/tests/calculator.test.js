import test from "node:test";
import assert from "node:assert/strict";
import { calculateExhibitionCapacity } from "../lib/calculator.js";

const standard = { hallArea: 240, m2PerVisitor: 4, openingHours: 8, visitLengthMin: 60 };

test("calculates a typical 240 m² hall", () => {
  const result = calculateExhibitionCapacity(standard);
  assert.equal(result.maxVisitorsAtOnce, 60);
  assert.equal(result.slotsPerDay, 8);
  assert.equal(result.visitorsPerDay, 480);
  assert.equal(result.schedule.length, 8);
  assert.deepEqual(result.schedule[0], { slot: 1, start: "00:00", end: "01:00" });
});

test("floors the hall capacity when the area does not divide evenly", () => {
  const result = calculateExhibitionCapacity({ hallArea: 199, m2PerVisitor: 4, openingHours: 4, visitLengthMin: 60 });
  assert.equal(result.maxVisitorsAtOnce, 49);
  assert.equal(result.capacityCategory.key, "medium");
});

test("uses only complete visit slots", () => {
  const result = calculateExhibitionCapacity({ hallArea: 100, m2PerVisitor: 4, openingHours: 8, visitLengthMin: 50 });
  assert.equal(result.slotsPerDay, 9);
  assert.equal(result.visitorsPerDay, 225);
  assert.equal(result.schedule.at(-1).end, "07:30");
});

test("supports fractional opening hours and exact slot boundaries", () => {
  const result = calculateExhibitionCapacity({ hallArea: 64, m2PerVisitor: 4, openingHours: 7.5, visitLengthMin: 45 });
  assert.equal(result.slotsPerDay, 10);
  assert.equal(result.visitorsPerDay, 160);
  assert.equal(result.schedule.at(-1).end, "07:30");
});

test("returns zero daily visitors when a visit is longer than opening time", () => {
  const result = calculateExhibitionCapacity({ hallArea: 80, m2PerVisitor: 4, openingHours: 0.25, visitLengthMin: 30 });
  assert.equal(result.maxVisitorsAtOnce, 20);
  assert.equal(result.slotsPerDay, 0);
  assert.equal(result.visitorsPerDay, 0);
  assert.deepEqual(result.schedule, []);
});

test("uses the small capacity category at its upper boundary", () => {
  const result = calculateExhibitionCapacity({ hallArea: 100, m2PerVisitor: 4, openingHours: 1, visitLengthMin: 30 });
  assert.equal(result.maxVisitorsAtOnce, 25);
  assert.equal(result.capacityCategory.key, "small");
  assert.equal(result.capacityCategory.tone, "green");
});

test("uses the medium capacity category at its upper boundary", () => {
  const result = calculateExhibitionCapacity({ hallArea: 400, m2PerVisitor: 4, openingHours: 1, visitLengthMin: 30 });
  assert.equal(result.maxVisitorsAtOnce, 100);
  assert.equal(result.capacityCategory.key, "medium");
  assert.equal(result.capacityCategory.tone, "yellow");
});

test("uses the large capacity category above 100 visitors", () => {
  const result = calculateExhibitionCapacity({ hallArea: 404, m2PerVisitor: 4, openingHours: 1, visitLengthMin: 30 });
  assert.equal(result.maxVisitorsAtOnce, 101);
  assert.equal(result.capacityCategory.key, "large");
  assert.equal(result.capacityCategory.tone, "orange");
});
