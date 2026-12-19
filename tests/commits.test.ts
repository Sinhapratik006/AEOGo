import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { buildFixList } from "@/lib/aeo/fix-list";
import { parsePayload, pushedCommits, repositoryName, verifySignature } from "@/lib/github";

const sign = (body: string, secret: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

test("only payloads signed with the website's secret are accepted", () => {
  assert.equal(verifySignature("body", sign("body", "s1"), "s1"), true);
  assert.equal(verifySignature("body", sign("body", "s2"), "s1"), false);
  assert.equal(verifySignature("changed", sign("body", "s1"), "s1"), false);
  for (const bad of [null, "", "sha256=", "sha1=abc", sign("body", "s1").slice(0, -1)]) assert.equal(verifySignature("body", bad, "s1"), false);
});

const sha = (c: string) => c.repeat(40);
const push = {
  ref: "refs/heads/main",
  repository: { full_name: "me/site", default_branch: "main" },
  commits: [
    { id: sha("a"), message: "Fix titles\n\nLong body", author: { name: "Sam" }, url: "https://github.com/me/site/commit/a" },
    { id: sha("b"), message: "x", url: "javascript:alert(1)" },
    { id: "nope", message: "bad sha" },
  ],
};

test("commits are read from pushes to the default branch only", () => {
  assert.deepEqual(pushedCommits(push), [
    { sha: sha("a"), message: "Fix titles", author: "Sam", url: "https://github.com/me/site/commit/a" },
    { sha: sha("b"), message: "x", author: "", url: null },
  ]);
  assert.deepEqual(pushedCommits({ ...push, ref: "refs/heads/feature" }), []);
  assert.deepEqual(pushedCommits({ ...push, ref: "refs/tags/main" }), []);
  assert.deepEqual(pushedCommits({ ...push, deleted: true }), []);
  assert.deepEqual(pushedCommits({}), []);
});

test("both GitHub content types are understood", () => {
  const json = JSON.stringify(push);
  assert.equal(repositoryName(parsePayload(json, "application/json")!), "me/site");
  const form = new URLSearchParams({ payload: json }).toString();
  assert.equal(repositoryName(parsePayload(form, "application/x-www-form-urlencoded")!), "me/site");
  assert.equal(parsePayload("not json", "application/json"), null);
});

test("the fix list groups fixes by score, worst first, and compares with the audit before", () => {
  const page = (url: string) => ({ url, statusCode: 200 });
  const issue = (url: string, code: string, severity: "high" | "medium" | "low") => ({ url, code, severity });
  const before = { pages: [page("/a"), page("/b")], issues: [issue("/a", "TITLE_MISSING", "high")] };
  const now = {
    pages: [page("/a"), page("/b")],
    issues: [
      issue("/a", "SEO_VIEWPORT_MISSING", "medium"),
      issue("/b", "SEO_VIEWPORT_MISSING", "medium"),
      issue("/robots.txt", "AI_BOT_BLOCKED", "high"),
      issue("/a", "CRAWL_TIME_LIMIT", "low"),
    ],
  };
  const list = buildFixList(now, before);
  assert.deepEqual(list.required.aeo, [{ code: "AI_BOT_BLOCKED", severity: "high", pages: 0, examples: [] }]);
  assert.deepEqual(list.required.seo, [{ code: "SEO_VIEWPORT_MISSING", severity: "medium", pages: 2, examples: ["/a", "/b"] }]);
  assert.deepEqual(list.required.geo, []);
  assert.deepEqual(list.fixed?.map((f) => f.code), ["TITLE_MISSING"]);
  assert.deepEqual(list.broke?.map((f) => f.code), ["AI_BOT_BLOCKED", "SEO_VIEWPORT_MISSING"]);
  assert.equal(buildFixList(now, null).fixed, null);
});
