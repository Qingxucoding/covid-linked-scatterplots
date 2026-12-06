import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { calculateCaseFatalityRatePercent } from "../scripts/lib/dataset.mjs";

const dataUrl = new URL("../data/processed/latest_country_data.json", import.meta.url);

test("prepared data contains unique latest-date country records", async () => {
  const dataset = JSON.parse(await readFile(dataUrl, "utf8"));
  const locations = dataset.countries.map((country) => country.location);

  assert.equal(dataset.latestDate, "2023-03-09");
  assert.equal(dataset.countries.length, 219);
  assert.equal(new Set(locations).size, locations.length);
  assert.ok(dataset.countries.every((country) => country.date === dataset.latestDate));
});

test("prepared data supports the required scatterplot coverage", async () => {
  const dataset = JSON.parse(await readFile(dataUrl, "utf8"));
  const cumulative = dataset.countries.filter(
    (country) => country.total_cases !== null && country.total_deaths !== null,
  );
  const newCases = dataset.countries.filter(
    (country) => country.new_cases !== null && country.new_deaths !== null,
  );

  assert.equal(cumulative.length, 215);
  assert.equal(newCases.length, 183);
});

test("case fatality rates match cumulative values and use null when unavailable", async () => {
  const dataset = JSON.parse(await readFile(dataUrl, "utf8"));

  for (const country of dataset.countries) {
    const expected = calculateCaseFatalityRatePercent(country.total_cases, country.total_deaths);
    if (expected === null) {
      assert.equal(country.case_fatality_rate_percent, null, country.location);
    } else {
      assert.ok(
        Math.abs(country.case_fatality_rate_percent - expected) < 1e-12,
        country.location,
      );
    }
  }

  assert.equal(
    dataset.countries.filter((country) => country.case_fatality_rate_percent === null).length,
    4,
  );
});
