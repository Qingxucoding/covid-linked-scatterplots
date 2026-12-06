import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  groupCountriesByCoordinate,
  sortLocationsAlphabetically,
  summarizeCaseFatalityRates,
} from "../js/data-utils.js";

const dataUrl = new URL("../data/processed/latest_country_data.json", import.meta.url);

test("coincident new-case points are grouped into one marker with every country retained", async () => {
  const dataset = JSON.parse(await readFile(dataUrl, "utf8"));
  const plottable = dataset.countries.filter(
    (country) => country.new_cases !== null && country.new_deaths !== null,
  );
  const groups = groupCountriesByCoordinate(plottable, "new_cases", "new_deaths");
  const zeroZero = groups.find((group) => group.xValue === 0 && group.yValue === 0);

  assert.ok(zeroZero, "Expected a group at the origin");
  assert.equal(zeroZero.count, 124);
  assert.equal(zeroZero.locations.length, 124);
  assert.equal(new Set(zeroZero.locations).size, 124);
  assert.ok(zeroZero.locations.includes("China"));
  assert.ok(zeroZero.locations.includes("Vietnam"));
});

test("grouping retains every plottable country exactly once", async () => {
  const dataset = JSON.parse(await readFile(dataUrl, "utf8"));
  const plottable = dataset.countries.filter(
    (country) => country.new_cases !== null && country.new_deaths !== null,
  );
  const groups = groupCountriesByCoordinate(plottable, "new_cases", "new_deaths");
  const groupedLocations = groups.flatMap((group) => group.locations);

  assert.equal(groupedLocations.length, plottable.length);
  assert.deepEqual(new Set(groupedLocations), new Set(plottable.map((country) => country.location)));
});

test("case-fatality summary returns the range for a coincident group", async () => {
  const dataset = JSON.parse(await readFile(dataUrl, "utf8"));
  const plottable = dataset.countries.filter(
    (country) => country.new_cases !== null && country.new_deaths !== null,
  );
  const groups = groupCountriesByCoordinate(plottable, "new_cases", "new_deaths");
  const zeroZero = groups.find((group) => group.xValue === 0 && group.yValue === 0);
  const summary = summarizeCaseFatalityRates(zeroZero.countries);

  assert.ok(summary.count > 1);
  assert.ok(summary.minimum <= summary.maximum);
});
test("locations are sorted alphabetically without mutating the input", () => {
  const input = ["Vietnam", "andorra", "China", "Afghanistan", "Zambia"];
  const output = sortLocationsAlphabetically(input);

  assert.deepEqual(output, ["Afghanistan", "andorra", "China", "Vietnam", "Zambia"]);
  assert.deepEqual(input, ["Vietnam", "andorra", "China", "Afghanistan", "Zambia"]);
});
