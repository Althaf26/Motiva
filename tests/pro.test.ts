import assert from "node:assert/strict";
import test from "node:test";
import { parseProArgs, planProChange } from "@/lib/pro";

const now = new Date("2026-12-20T00:00:00Z");
const id = "d8dd21d5-06e2-42e6-971e-8ee612014ffe";
const rider = { id, role: "rider", subscriptionTier: "free" as const, subscriptionExpiresAt: null };
const activate = ["activate", id, "--expires", "2027-12-31T23:59:59+07:00"];

test("Pro defaults to preview and requires an explicit final flag", () => {
  const plan = planProChange(parseProArgs(activate, now), rider);
  assert.equal(plan.write, null);
  assert.equal(plan.after.subscriptionExpiresAt?.toISOString(), "2027-12-31T16:59:59.000Z");
  const confirmed = planProChange(parseProArgs([...activate, "--confirm"], now), rider);
  assert.deepEqual(confirmed.write?.where, rider);
  assert.equal(confirmed.write?.data.subscriptionTier, "pro");
});

test("Pro rejects invalid UUID, missing expiry, past or unzoned times, and stray flags", () => {
  for (const args of [
    ["activate", id], ["revoke", "abc"], ["revoke", id, "--expires", activate[3]],
    ["activate", id, "--expires", now.toISOString()], ["activate", id, "--expires", "2027-01-01T00:00:00"],
    [...activate, "--confirm", "--confirm"], [...activate, "--yes"],
  ]) assert.throws(() => parseProArgs(args, now));
});

test("Pro only changes the specified rider and clears the expiry on revocation", () => {
  const command = parseProArgs(["revoke", id, "--confirm"], now);
  assert.throws(() => planProChange(command, null));
  assert.throws(() => planProChange(command, { ...rider, role: "workshop_admin" }));
  assert.throws(() => planProChange(command, { ...rider, id: "other" }));
  assert.equal(planProChange(command, rider).write, null);
  const pro = { ...rider, subscriptionTier: "pro" as const, subscriptionExpiresAt: new Date(activate[3]) };
  const plan = planProChange(command, pro);
  assert.deepEqual(plan.write?.where, pro);
  assert.deepEqual(plan.write?.data, { subscriptionTier: "free", subscriptionExpiresAt: null });
});
