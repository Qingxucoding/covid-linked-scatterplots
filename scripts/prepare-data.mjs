import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { analyzeCovidData } from "./lib/audit.mjs";
import { parseCsvObjects } from "./lib/csv.mjs";
import { buildLatestCountryDataset } from "./lib/dataset.mjs";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDirectory, "..");
const rawDataRoot = resolve(projectRoot, "data", "raw");
const processedDataRoot = resolve(projectRoot, "data", "processed");
const outputRoot = resolve(projectRoot, "outputs");

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

await mkdir(processedDataRoot, { recursive: true });
await mkdir(outputRoot, { recursive: true });

const fullDataBuffer = await readFile(resolve(rawDataRoot, "full_data.csv"));
const locationsBuffer = await readFile(resolve(rawDataRoot, "locations.csv"));
const fullData = parseCsvObjects(fullDataBuffer.toString("utf8"));
const locations = parseCsvObjects(locationsBuffer.toString("utf8"));
const audit = analyzeCovidData({
  fullHeader: fullData.header,
  fullRecords: fullData.records,
  locationHeader: locations.header,
  locationRecords: locations.records,
});

const dataset = buildLatestCountryDataset(audit);
const sourceFiles = {
  full_data: {
    path: "data/raw/full_data.csv",
    bytes: fullDataBuffer.length,
    sha256: sha256(fullDataBuffer),
  },
  locations: {
    path: "data/raw/locations.csv",
    bytes: locationsBuffer.length,
    sha256: sha256(locationsBuffer),
  },
};

const output = {
  ...dataset,
  sourceFiles,
};

const plottableCumulative = dataset.countries.filter(
  (country) => country.total_cases !== null && country.total_deaths !== null,
).length;
const plottableNew = dataset.countries.filter(
  (country) => country.new_cases !== null && country.new_deaths !== null,
).length;

const summary = {
  generatedAt: dataset.generatedAt,
  latestDate: dataset.latestDate,
  countryOrRegionCount: dataset.countries.length,
  plottableCumulative,
  omittedCumulative: dataset.countries.length - plottableCumulative,
  plottableNew,
  omittedNew: dataset.countries.length - plottableNew,
  caseFatalityRateMissing: dataset.countries.filter(
    (country) => country.case_fatality_rate_percent === null,
  ).length,
  output: "data/processed/latest_country_data.json",
  sourceFiles,
};

await Promise.all([
  writeFile(
    resolve(processedDataRoot, "latest_country_data.json"),
    `${JSON.stringify(output, null, 2)}\n`,
    "utf8",
  ),
  writeFile(
    resolve(outputRoot, "prepare_data_summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
    "utf8",
  ),
]);

console.log(`Latest date: ${dataset.latestDate}`);
console.log(`Country/region records: ${dataset.countries.length}`);
console.log(`Plottable cumulative records: ${plottableCumulative}`);
console.log(`Plottable new-case records: ${plottableNew}`);
console.log(`Case-fatality rate unavailable: ${summary.caseFatalityRateMissing}`);
console.log("Output: data/processed/latest_country_data.json");
