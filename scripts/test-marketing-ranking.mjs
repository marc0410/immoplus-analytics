import assert from "node:assert/strict";
import test from "node:test";
import { marketingValue, rankMarketingSlots, wilsonLower } from "../lib/dashboard/marketing.ts";

const cell = (values = {}) => ({ day: 0, hour: 9, count: 20, qualified: 5, eligible: 20, active_days: 4, active_months: 2, qualified_days: 3, qualified_months: 2, eligible_days: 4, occurrences: 4, ...values });

test("normalization makes four and five occurrences comparable", () => {
  assert.equal(marketingValue(cell({ count: 20, occurrences: 4 }), "volume"), marketingValue(cell({ count: 25, occurrences: 5 }), "volume"));
});
test("a one-day spike is not a recurring campaign candidate", () => {
  assert.equal(rankMarketingSlots([cell({ count: 500, active_days: 1 })], "volume").length, 0);
});
test("qualification requires qualified outcomes on multiple dates", () => {
  assert.equal(rankMarketingSlots([cell({ qualified: 10, qualified_days: 1 })], "qualified").length, 0);
});
test("immature days cannot make a quality rate look recurrent", () => {
  assert.equal(rankMarketingSlots([cell({ active_days: 5, eligible_days: 1 })], "quality").length, 0);
});
test("tiny denominators are hidden and excluded from quality ranking", () => {
  assert.equal(marketingValue(cell({ eligible: 2, qualified: 2 }), "quality"), null);
  assert.equal(rankMarketingSlots([cell({ eligible: 2, qualified: 2 })], "quality").length, 0);
});
test("Wilson ranking penalizes uncertain rates instead of choosing raw percentage", () => {
  const small = cell({ eligible: 20, qualified: 14 });
  const larger = cell({ day: 1, eligible: 200, qualified: 130 });
  assert.ok(wilsonLower(130, 200) > wilsonLower(14, 20));
  assert.equal(rankMarketingSlots([small, larger], "quality")[0].day, 1);
});
