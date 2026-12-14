import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SERVICE_CATALOG, SERVICE_CATEGORIES, getServicesForShelfTab, matchesProviderSearch, normalizeServiceCategoryId } from "../src/lib/serviceCatalog.ts";

test("shelf categories resolve on every direct tab switch", () => {
  const expectations = [
    ["all", 24, "Caretaking"],
    ["mens", 5, "Men's Hand & Foot Detailing"],
    ["salon", 6, "Hair Spa"],
    ["care-others", 14, "Nursing"],
    ["mens", 5, "Beard Trim & Shaping"],
    ["all", 24, "Gentle Assisted Senior Grooming"],
  ];
  for (const [tab, count, expectedName] of expectations) {
    const visible = getServicesForShelfTab(SERVICE_CATALOG, tab);
    assert.equal(visible.length, count, tab);
    assert.ok(visible.some((service) => service.name === expectedName), tab);
  }
  assert.equal(normalizeServiceCategoryId("women"), "salon");
  assert.equal(normalizeServiceCategoryId("men's"), "mens");
});

test("catalog has unique services, rates, durations and all requested categories", () => {
  assert.equal(SERVICE_CATEGORIES.length, 5);
  assert.equal(new Set(SERVICE_CATALOG.map((item) => item.name)).size, SERVICE_CATALOG.length);
  for (const item of SERVICE_CATALOG) {
    assert.ok(SERVICE_CATEGORIES.some((group) => group.id === item.categoryId));
    assert.ok(item.baseHourlyRate > 0);
    assert.ok(item.estimatedMinutes > 0);
  }
});

test("database seed contains every catalog service in the same category", () => {
  const sql = readFileSync(new URL("../supabase/027_service_catalog.sql", import.meta.url), "utf8");
  const seeded = new Map([...sql.matchAll(/^\s*\('((?:[^']|'')+)','(care|nails|salon|mens|wellness)'/gm)]
    .map((match) => [match[1].replaceAll("''", "'"), match[2]]));
  for (const item of SERVICE_CATALOG) assert.equal(seeded.get(item.name), item.categoryId, item.name);
  assert.equal(seeded.size, SERVICE_CATALOG.length);
});

test("service keywords match only providers who offer that service", () => {
  const nailProvider = { name: "Maya", bio: "At home appointments", skills: [], services: ["Classic Manicure"] };
  const salonProvider = { name: "Rina", bio: "Beauty specialist", skills: [], services: ["Eyebrow Threading & Waxing"] };
  assert.equal(matchesProviderSearch(nailProvider, "MANIC", "nails"), true);
  assert.equal(matchesProviderSearch(nailProvider, "pedicure"), false);
  assert.equal(matchesProviderSearch(nailProvider, "waxing"), false);
  assert.equal(matchesProviderSearch(salonProvider, "wax", "salon"), true);
  assert.equal(matchesProviderSearch(salonProvider, "salon", "nails"), false);
});

test("category, provider name, specialty and bio search are case insensitive", () => {
  const provider = { name: "Aarav Barber", bio: "Home visits in Pune", skills: ["Styling"], services: ["Beard Trim & Shaping"] };
  assert.equal(matchesProviderSearch(provider, "GROOMING"), true);
  assert.equal(matchesProviderSearch(provider, "aar"), true);
  assert.equal(matchesProviderSearch(provider, "styl"), true);
  assert.equal(matchesProviderSearch(provider, "VISITS"), true);
  assert.equal(matchesProviderSearch(provider, "massage"), false);
});
