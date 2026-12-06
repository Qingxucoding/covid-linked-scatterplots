import { CORE_SCATTER_COLUMNS } from "./audit.mjs";

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function calculateCaseFatalityRatePercent(totalCases, totalDeaths) {
  const cases = numberOrNull(totalCases);
  const deaths = numberOrNull(totalDeaths);

  if (cases === null || deaths === null || cases <= 0) {
    return null;
  }

  return (deaths / cases) * 100;
}

export function buildLatestCountryDataset(audit) {
  const countries = audit.latestDate.countryEntries
    .map((entry) => {
      const record = {
        location: entry.location,
        date: entry.date,
        ...Object.fromEntries(
          CORE_SCATTER_COLUMNS.map((column) => [column, numberOrNull(entry.values[column])]),
        ),
      };

      return {
        ...record,
        case_fatality_rate_percent: calculateCaseFatalityRatePercent(
          record.total_cases,
          record.total_deaths,
        ),
      };
    })
    .sort((left, right) => left.location.localeCompare(right.location));

  return {
    generatedAt: new Date().toISOString(),
    selectedPolicy: audit.latestDate.selectedPolicy,
    latestDate: audit.latestDate.date,
    counts: {
      allRowsOnDate: audit.latestDate.allRowsOnDate,
      countryOrRegionCountOnDate: audit.latestDate.countryOrRegionCountOnDate,
      excludedRowsOnDate: audit.latestDate.excludedRowsOnDate,
    },
    coreMissingCounts: audit.latestDate.coreMissingCounts,
    countries,
  };
}
