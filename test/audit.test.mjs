import test from "node:test";
import assert from "node:assert/strict";

import { analyzeCovidData, parseIsoDate } from "../scripts/lib/audit.mjs";

const header = [
  "date",
  "location",
  "new_cases",
  "new_deaths",
  "total_cases",
  "total_deaths",
  "weekly_cases",
  "weekly_deaths",
  "biweekly_cases",
  "biweekly_deaths",
];

function row(date, location, newCases, newDeaths, totalCases, totalDeaths) {
  return {
    date,
    location,
    new_cases: newCases,
    new_deaths: newDeaths,
    total_cases: totalCases,
    total_deaths: totalDeaths,
    weekly_cases: "",
    weekly_deaths: "",
    biweekly_cases: "",
    biweekly_deaths: "",
  };
}

test("parseIsoDate validates real ISO dates", () => {
  assert.equal(parseIsoDate("2024-02-29"), "2024-02-29");
  assert.equal(parseIsoDate("2023-02-29"), null);
  assert.equal(parseIsoDate("2023-2-01"), null);
});

test("analysis selects the global latest date and keeps missing values separate from zero", () => {
  const audit = analyzeCovidData({
    fullHeader: header,
    fullRecords: [
      row("2023-01-01", "A", "1", "0", "10", "1"),
      row("2023-01-02", "A", "2", "1", "12", "2"),
      row("2023-01-02", "B", "", "0", "5", "0"),
      row("2023-01-02", "World", "3", "1", "100", "5"),
    ],
    locationHeader: ["Country/Region", "location"],
    locationRecords: [{ location: "A" }, { location: "B" }],
  });

  assert.equal(audit.latestDate.date, "2023-01-02");
  assert.equal(audit.latestDate.allRowsOnDate, 3);
  assert.equal(audit.latestDate.countryOrRegionCountOnDate, 2);
  assert.deepEqual(audit.latestDate.excludedLocationsOnDate, ["World"]);
  assert.equal(audit.latestDate.coreMissingCounts.new_cases, 1);
  assert.equal(audit.numericColumns.new_cases.missing, 1);
  assert.equal(audit.numericColumns.new_cases.zero, 0);
});

test("analysis records duplicate date-location pairs", () => {
  const audit = analyzeCovidData({
    fullHeader: header,
    fullRecords: [
      row("2023-01-01", "A", "1", "0", "10", "1"),
      row("2023-01-01", "A", "1", "0", "10", "1"),
    ],
    locationHeader: ["location"],
    locationRecords: [{ location: "A" }],
  });

  assert.equal(audit.rows.duplicateDateLocationPairs, 1);
  assert.deepEqual(audit.rows.duplicateDateLocationExamples, [
    { location: "A", date: "2023-01-01" },
  ]);
});
