import assert from "node:assert/strict";
import { createPrivateKey, generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import { normalizePrivateKey } from "../src/lib/server/github-app";

const pem = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs1", format: "pem" }).toString();

test("reads the private key however it was pasted into a hosting dashboard", () => {
  const forms = {
    "as downloaded": pem,
    "Windows line endings": pem.replace(/\n/g, "\r\n"),
    "one line with \\n": pem.trim().replace(/\n/g, "\\n"),
    "quoted one line": `"${pem.trim().replace(/\n/g, "\\n")}"`,
    "quoted multi-line": `"${pem}"`,
    "line breaks turned into spaces": pem.trim().replace(/\n/g, " "),
    "base64 of the file": Buffer.from(pem).toString("base64"),
    "extra blank lines": `\n\n${pem}\n\n`,
  };
  for (const [name, value] of Object.entries(forms)) {
    assert.doesNotThrow(() => createPrivateKey(normalizePrivateKey(value)), name);
  }
  assert.equal(normalizePrivateKey(undefined), "");
});
