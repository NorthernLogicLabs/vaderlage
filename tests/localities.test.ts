import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildIndex, findPlaces, presets } from "../lib/localities";
const data: unknown = JSON.parse(
  readFileSync("public/localities.json", "utf8"),
);
const index = buildIndex(data);

test("AC-18 catalogue covers every county and retains preset points", (): void => {
  assert.equal(new Set(index.map((p) => p.county.sv)).size, 21);
  for (const p of presets) {
    const result = findPlaces(index, p.name)[0];
    assert.equal(result.lat, p.lat);
    assert.equal(result.lon, p.lon);
  }
});
test("AC-18 local search recognises accents, small settlements and ambiguous names", (): void => {
  assert.equal(findPlaces(index, "  malmo ")[0].name, "Malmö");
  assert.equal(findPlaces(index, "GOTEBORG")[0].name, "Göteborg");
  assert.equal(findPlaces(index, "sundborn")[0].municipality, "Falu kommun");
  const sund = findPlaces(index, "Sund");
  assert.ok(sund.some((p) => p.name === "Sundsvall"));
  assert.ok(sund.some((p) => p.name === "Sundbyberg"));
  assert.equal(
    sund.filter((p) => p.name === "Sund").length,
    index.filter((p) => p.name === "Sund").length,
  );
  assert.equal(
    findPlaces(index, "Sundby, ekero")[0].municipality,
    "Ekerö kommun",
  );
  assert.deepEqual(findPlaces(index, "zzzzzzzzzz"), []);
});
test("AC-18 reject invalid catalogue coordinates before selection", (): void => {
  assert.throws(() =>
    buildIndex({ municipalities: {}, places: [["Outside", 0, 0, "", 1]] }),
  );
});
