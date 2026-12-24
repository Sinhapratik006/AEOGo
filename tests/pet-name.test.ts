import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPetName, validatePetName, verifyPetName } from "@/lib/server/password";

test("pet name matches regardless of case and extra spaces", async () => {
  const stored = await hashPetName("Mr Whiskers");
  assert.equal(await verifyPetName("mr whiskers", stored), true);
  assert.equal(await verifyPetName("  MR   WHISKERS ", stored), true);
  assert.equal(await verifyPetName("Mr Whisker", stored), false);
  assert.equal(await verifyPetName("", stored), false);
});

test("the stored value is a hash, not the answer", async () => {
  const stored = await hashPetName("Bella");
  assert.ok(stored.startsWith("scrypt$"));
  assert.ok(!stored.toLowerCase().includes("bella"));
});

test("validatePetName rejects empty and overly long answers", () => {
  assert.ok(validatePetName(" "));
  assert.ok(validatePetName("x"));
  assert.ok(validatePetName("a".repeat(51)));
  assert.equal(validatePetName("Rex"), null);
});
