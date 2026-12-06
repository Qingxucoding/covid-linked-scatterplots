export const FULL_DATA_COLUMNS = [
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

export const NUMERIC_COLUMNS = FULL_DATA_COLUMNS.slice(2);
export const CORE_SCATTER_COLUMNS = [
  "new_cases",
  "new_deaths",
  "total_cases",
  "total_deaths",
];

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function firstUnique(values, limit = 10) {
  return [...new Set(values)].slice(0, limit);
}

export function parseIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return match[0];
}

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === "";
}

function auditNumericColumn(records, column) {
  let missing = 0;
  let invalid = 0;
  let negative = 0;
  let zero = 0;
  let positive = 0;
  let minimum = null;
  let maximum = null;
  let sum = 0;
  const invalidExamples = [];

  records.forEach((record, index) => {
    const rawValue = record[column];
    if (isBlank(rawValue)) {
      missing += 1;
      return;
    }

    const value = Number(rawValue);
    if (!Number.isFinite(value)) {
      invalid += 1;
      if (invalidExamples.length < 10) {
        invalidExamples.push({ row: index + 2, value: String(rawValue) });
      }
      return;
    }

    if (value < 0) negative += 1;
    if (value === 0) zero += 1;
    if (value > 0) positive += 1;
    minimum = minimum === null ? value : Math.min(minimum, value);
    maximum = maximum === null ? value : Math.max(maximum, value);
    sum += value;
  });

  const present = records.length - missing - invalid;
  return {
    missing,
    invalid,
    negative,
    zero,
    positive,
    present,
    minimum,
    maximum,
    mean: present > 0 ? sum / present : null,
    invalidExamples,
  };
}

export function analyzeCovidData({
  fullHeader,
  fullRecords,
  locationHeader,
  locationRecords,
}) {
  if (!locationHeader.includes("location")) {
    throw new Error("locations.csv does not contain a location column.");
  }

  const missingColumns = FULL_DATA_COLUMNS.filter((column) => !fullHeader.includes(column));
  const extraColumns = fullHeader.filter((column) => !FULL_DATA_COLUMNS.includes(column));
  const duplicateDateLocationKeys = new Set();
  const seenDateLocationKeys = new Set();
  const locationSet = new Set();
  const validDates = [];
  const invalidDateExamples = [];
  let invalidDateCount = 0;
  const latestDateByLocation = new Map();
  const dateCounts = new Map();

  fullRecords.forEach((record, index) => {
    const location = String(record.location ?? "").trim();
    if (location) {
      locationSet.add(location);
    }

    const date = parseIsoDate(record.date);
    if (!date) {
      invalidDateCount += 1;
      if (invalidDateExamples.length < 10) {
        invalidDateExamples.push({
          row: index + 2,
          value: record.date ?? "",
        });
      }
      return;
    }

    validDates.push(date);
    dateCounts.set(date, (dateCounts.get(date) ?? 0) + 1);

    if (!location) {
      return;
    }

    const key = `${location}\u0000${date}`;
    if (seenDateLocationKeys.has(key)) {
      duplicateDateLocationKeys.add(key);
    } else {
      seenDateLocationKeys.add(key);
    }

    const previousLatest = latestDateByLocation.get(location);
    if (!previousLatest || date > previousLatest) {
      latestDateByLocation.set(location, date);
    }
  });

  const latestDate = validDates.length > 0 ? validDates.reduce((left, right) => (left > right ? left : right)) : null;
  const latestRows = fullRecords.filter((record) => record.date === latestDate);

  const metadataLocationRecords = locationRecords.map((record, index) => ({
    location: String(record.location ?? "").trim(),
    sourceRow: index + 2,
  }));
  const metadataLocationsWithBlankName = metadataLocationRecords.filter(
    (record) => record.location.length === 0,
  );
  const metadataLocationNames = new Set(
    metadataLocationRecords
      .map((record) => record.location)
      .filter((location) => location.length > 0),
  );
  const duplicateMetadataLocations = sorted(
    metadataLocationRecords
      .map((record) => record.location)
      .filter((location, index, values) => location && values.indexOf(location) !== index),
  );

  const latestLocationSet = new Set(
    latestRows
      .map((record) => String(record.location ?? "").trim())
      .filter((location) => location.length > 0),
  );
  const latestMatchedRows = latestRows.filter((record) =>
    metadataLocationNames.has(String(record.location ?? "").trim()),
  );
  const latestExcludedRows = latestRows.filter(
    (record) => !metadataLocationNames.has(String(record.location ?? "").trim()),
  );
  const latestExcludedLocations = sorted(
    latestExcludedRows.map((record) => String(record.location ?? "").trim()),
  );
  const metadataLocationsMissingOnLatestDate = sorted(
    [...metadataLocationNames].filter((location) => !latestLocationSet.has(location)),
  );
  const metadataLocationsWithNoData = sorted(
    [...metadataLocationNames].filter((location) => !locationSet.has(location)),
  );

  const coreMissingCounts = Object.fromEntries(
    CORE_SCATTER_COLUMNS.map((column) => {
      const missing = latestMatchedRows.filter((record) => {
        const value = record[column];
        return isBlank(value) || !Number.isFinite(Number(value));
      }).length;
      return [column, missing];
    }),
  );

  const latestCountryEntries = latestMatchedRows.map((record) => ({
    location: String(record.location).trim(),
    date: record.date,
    values: Object.fromEntries(
      CORE_SCATTER_COLUMNS.map((column) => {
        const value = record[column];
        return [column, isBlank(value) || !Number.isFinite(Number(value)) ? null : Number(value)];
      }),
    ),
  }));

  const lastDateGroups = new Map();
  for (const location of metadataLocationNames) {
    const lastDate = latestDateByLocation.get(location);
    if (!lastDate) continue;
    if (!lastDateGroups.has(lastDate)) {
      lastDateGroups.set(lastDate, []);
    }
    lastDateGroups.get(lastDate).push(location);
  }

  return {
    header: {
      columns: fullHeader,
      expected: FULL_DATA_COLUMNS,
      expectedColumnCount: FULL_DATA_COLUMNS.length,
      actualColumnCount: fullHeader.length,
      missingColumns,
      extraColumns,
      matchesExpected: missingColumns.length === 0 && extraColumns.length === 0,
    },
    rows: {
      count: fullRecords.length,
      uniqueDateLocationPairs: seenDateLocationKeys.size,
      duplicateDateLocationPairs: duplicateDateLocationKeys.size,
      duplicateDateLocationExamples: [...duplicateDateLocationKeys].slice(0, 10).map((key) => {
        const [location, date] = key.split("\u0000");
        return { location, date };
      }),
    },
    dates: {
      minimum: validDates.length > 0 ? validDates.reduce((left, right) => (left < right ? left : right)) : null,
      maximum: latestDate,
      uniqueCount: dateCounts.size,
      invalidCount: invalidDateCount,
      invalidExamples: invalidDateExamples,
    },
    locations: {
      uniqueInFullData: locationSet.size,
      uniqueInMetadata: metadataLocationNames.size,
      metadataBlankNameRecords: metadataLocationsWithBlankName.length,
      duplicateMetadataLocations: firstUnique(duplicateMetadataLocations),
      inFullDataButNotMetadata: sorted(
        [...locationSet].filter((location) => !metadataLocationNames.has(location)),
      ),
      metadataButNoDataAnyDate: metadataLocationsWithNoData,
    },
    numericColumns: Object.fromEntries(
      NUMERIC_COLUMNS.map((column) => [column, auditNumericColumn(fullRecords, column)]),
    ),
    latestDate: {
      selectedPolicy: "global maximum date present in full_data.csv",
      date: latestDate,
      allRowsOnDate: latestRows.length,
      uniqueLocationsOnDate: latestLocationSet.size,
      countryOrRegionRowsOnDate: latestMatchedRows.length,
      countryOrRegionCountOnDate: new Set(
        latestMatchedRows.map((record) => String(record.location).trim()),
      ).size,
      excludedRowsOnDate: latestExcludedRows.length,
      excludedLocationsOnDate: latestExcludedLocations,
      locationsMissingOnDate: metadataLocationsMissingOnLatestDate,
      locationsMissingOnDateCount: metadataLocationsMissingOnLatestDate.length,
      coreMissingCounts,
      countryEntries: latestCountryEntries,
      lastDateByCountry: sorted([...lastDateGroups.keys()]).map((date) => ({
        date,
        count: lastDateGroups.get(date).length,
        examples: firstUnique(lastDateGroups.get(date)),
      })),
    },
  };
}
