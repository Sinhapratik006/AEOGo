import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_FREE_AUDIT_MESSAGE, fillPlaceholders, parseFreeAuditMessage } from "../src/lib/free-audit-message";

test("fillPlaceholders fills name and domain and leaves others alone", () => {
  assert.equal(
    fillPlaceholders("Hi {name}, {domain} is ready {other}", { name: "Ana", domain: "example.com" }),
    "Hi Ana, example.com is ready {other}",
  );
});

test("parseFreeAuditMessage falls back to the default for missing or bad values", () => {
  assert.deepEqual(parseFreeAuditMessage(null), DEFAULT_FREE_AUDIT_MESSAGE);
  assert.deepEqual(parseFreeAuditMessage({ enabled: "yes", subject: "  ", body: 5 }), DEFAULT_FREE_AUDIT_MESSAGE);
  assert.deepEqual(parseFreeAuditMessage({ enabled: false, subject: "S", body: "B" }), { enabled: false, subject: "S", body: "B" });
});

test("the default message stays within the message limits", () => {
  assert.ok(DEFAULT_FREE_AUDIT_MESSAGE.subject.length <= 150);
  assert.ok(DEFAULT_FREE_AUDIT_MESSAGE.body.length <= 5000);
});
