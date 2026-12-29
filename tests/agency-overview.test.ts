import assert from "node:assert";
import { test } from "node:test";
import type { TrendAudit } from "@/lib/aeo/trend";
import { attentionReasons, changeIn, scheduledAudits } from "@/lib/agency-overview";

const DAY = 86_400_000;
const NOW = Date.UTC(2027, 5, 1);
const ago = (days: number) => NOW - days * DAY;

test("a change covers the chosen period", () => {
  const points = [{ at: ago(100), value: 10 }, { at: ago(40), value: 30 }, { at: ago(10), value: 50 }, { at: ago(3), value: 45 }];
  assert.deepEqual(changeIn(points, "last", NOW), { change: -5, since: ago(10) });
  assert.deepEqual(changeIn(points, "30", NOW), { change: 15, since: ago(40) });
  assert.deepEqual(changeIn(points, "90", NOW), { change: 35, since: ago(100) });
  // A new client: everything since its first audit.
  assert.deepEqual(changeIn(points.slice(2), "90", NOW), { change: -5, since: ago(10) });
  assert.equal(changeIn(points.slice(0, 2), "30", NOW), null, "nothing was measured in the last 30 days");
  assert.equal(changeIn(points.slice(0, 1), "last", NOW), null);
});

test("credits needed for scheduled audits until renewal", () => {
  const now = new Date(NOW);
  const until = new Date(NOW + 20 * DAY);
  const due = (schedule: "weekly" | "monthly" | "off", days: number | null) => ({ schedule, nextAuditAt: days === null ? null : new Date(NOW + days * DAY) });
  assert.equal(scheduledAudits([due("weekly", 5)], now, until), 3); // Days 5, 12 and 19.
  assert.equal(scheduledAudits([due("monthly", 5), due("off", 1)], now, until), 1);
  assert.equal(scheduledAudits([due("monthly", 25)], now, until), 0);
  assert.equal(scheduledAudits([due("monthly", -60), due("monthly", null)], now, until), 2);
  assert.equal(scheduledAudits([due("weekly", -1)], now, new Date(NOW - DAY)), 0);
});

test("attention: failures, waiting audits and real drops, but not normal movement", () => {
  const audit = (days: number, values: Partial<TrendAudit>): TrendAudit => ({
    finishedAt: new Date(ago(days)), visibility: 50, aeo: 60, seo: 70, geo: 80, cited: 0, answers: 0, questionsKey: "a", scoringKey: "1", ...values,
  });
  const reasons = (audits: TrendAudit[], lastFailed = false, waitingForCredit = false) => attentionReasons({ audits, lastFailed, waitingForCredit });
  assert.deepEqual(reasons([]), []);
  assert.deepEqual(reasons([audit(9, {}), audit(2, { visibility: 46, seo: 90 })]), []);
  assert.deepEqual(reasons([audit(9, {}), audit(2, { visibility: 42, geo: 75 })], true, true), [
    "The last audit failed",
    "An audit is waiting for a credit",
    "AI visibility fell 8 points since the previous audit",
    "GEO fell 5 points since the previous audit",
  ]);
  assert.deepEqual(reasons([audit(9, {}), audit(2, { visibility: 10, questionsKey: "b" })]), [], "other questions can't be compared");
  assert.deepEqual(reasons([audit(16, {}), audit(9, { visibility: 20 }), audit(2, { visibility: null, questionsKey: null })]), [], "an old drop isn't repeated");
});
