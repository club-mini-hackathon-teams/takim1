// Quick Node check of the parser: node extensions/fixtures/check-parser.mjs
// Runs srs-selectors.js in a vm sandbox, tests the pure helpers, then feeds rows
// of ge250-sample.html (crudely extracted with regexes, no DOM) to parseRowData.
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
for (const ext of ["admin", "student"]) {
  const src = fs.readFileSync(path.join(here, "..", ext, "srs-selectors.js"), "utf8");
  const ctx = vm.createContext({});
  vm.runInContext(src, ctx);
  const S = ctx.BilkentSRS;

  assert.equal(S.parseDateTime("05.03.2026", "13:30"), "2026-03-05T10:30:00.000Z");
  assert.equal(S.parseDateTime("2026-03-19 17:40"), "2026-03-19T14:40:00.000Z");
  assert.equal(S.parseDateTime("01.01.2026", "01:00"), "2025-12-31T22:00:00.000Z");
  assert.equal(S.extractIdFromString("if(confirm('x')) register(1234)"), "1234");
  assert.equal(S.extractIdFromString("activityDetail.php?eventId=1237"), "1237");
  assert.equal(S.extractIdFromString("doCancel('5678', 1)"), "5678");
  assert.equal(S.hash("abc"), S.hash("abc"));

  const html = fs.readFileSync(path.join(here, "ge250-sample.html"), "utf8");
  const strip = (s) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const attrs = (tag) => [...tag.matchAll(/\b(href|onclick|value|data-[\w-]+)\s*=\s*"([^"]*)"/g)].map((m) => m[2]);
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[1]);
  const events = rows.map((r) => {
    const cells = [...r.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => strip(c[1]));
    const buttons = [...r.matchAll(/<(input|button|a)\b([^>]*)>(?:([\s\S]*?)<\/\1>)?/g)].map((b) => ({
      text: b[1] === "input" ? (/value="([^"]*)"/.exec(b[2]) || [])[1] : strip(b[3] || ""),
      source: attrs(b[0]).join(" "),
    }));
    const idSources = [...r.matchAll(/<[a-z]+\b[^>]*(?:href|onclick)=[^>]*>/g)].flatMap((t) => attrs(t[0]));
    return S.parseRowData({ cells, idSources, buttons });
  }).filter(Boolean);

  console.log(`[${ext}]`, JSON.stringify(events.map(({ srs_id, title, location, starts_at, ends_at, registered }) => ({ srs_id, title, location, starts_at, ends_at, registered })), null, 1));
  assert.equal(events.length, 5);
  assert.deepEqual(events.map((e) => e.srs_id).slice(0, 4), ["1234", "1235", "1236", "1237"]);
  assert.ok(events[4].srs_id.startsWith("h-"));
  assert.equal(events[0].title, "Career Planning Seminar: Life After Bilkent");
  assert.equal(events[0].location, "B-Z01");
  assert.equal(events[0].starts_at, "2026-03-05T10:30:00.000Z");
  assert.equal(events[0].ends_at, "2026-03-05T12:20:00.000Z");
  assert.equal(events[2].location, "Mithat Çoruh Amfi");
  assert.deepEqual(events.filter((e) => e.registered).map((e) => e.srs_id), ["1236", "1237"]);
  assert.equal(S.hasMarker("SRS - GE 250/251 Activities"), true);
}
console.log("OK: parser checks passed");
