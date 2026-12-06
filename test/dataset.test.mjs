import test from "node:test";
import assert from "node:assert/strict";

import {
  buildLatestCountryDataset,
  calculateCaseFatalityRatePercent,
} from "../scripts/lib/dataset.mjs";

test("calculateCaseFatalityRatePercent returns a percentage and rejects unusable denominators", () => {
  assert.equal(calculateCaseFatalityRatePercent(1000, 25), 2.5);
  assert.equal(calculateCaseFatalityRatePercent(0, 0), null);
  assert.equal(calculateCaseFatalityRatePercent(null, 4), null);
  assert.equal(calculateCaseFatalityRatePercent(10, null), null);
});

test("buildLatestCountryDataset preserves missing values and sorts locations", () => {
  const dataset = buildLatestCountryDataset({
    latestDate: {
      selectedPolicy: "global maximum date",
      date: "2023-03-09",
      allRowsOnDate: 3,
      countryOrRegionCountOnDate: 2,
      excludedRowsOnDate: 1,
      coreMissingCounts: { new_cases: 1, new_deaths: 0, total_cases: 0, total_deaths: 1 },
      countryEntries: [
        {
          location: "Zimbabwe",
          date: "2023-03-09",
          values: { new_cases: null, new_deaths: 0, total_cases: 100, total_deaths: 2 },
        },
        {
          location: "Afghanistan",
          date: "2023-03-09",
          values: { new_cases: 5, new_deaths: 1, total_cases: 200, total_deaths: null },
        },
      ],
    },
  });

  assert.equal(dataset.countries.length, 2);
  assert.deepEqual(
    dataset.countries.map((country) => country.location),
    ["Afghanistan", "Zimbabwe"],
  );
  assert.equal(dataset.countries[0].case_fatality_rate_percent, null);
  assert.equal(dataset.countries[1].case_fatality_rate_percent, 2);
  assert.equal(dataset.countries[1].new_cases, null);
});
