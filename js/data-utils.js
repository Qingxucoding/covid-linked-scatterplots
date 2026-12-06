function coordinateValue(value) {
  return Number.isFinite(value) ? String(value) : "non-finite";
}

export function groupCountriesByCoordinate(countries, xKey, yKey) {
  const groups = new Map();

  for (const country of countries) {
    const key = `${coordinateValue(country[xKey])}\u0000${coordinateValue(country[yKey])}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        xValue: country[xKey],
        yValue: country[yKey],
        countries: [],
      });
    }
    groups.get(key).countries.push(country);
  }

  return [...groups.values()].map((group) => ({
    ...group,
    count: group.countries.length,
    locations: group.countries.map((country) => country.location),
    country: group.countries[0],
  }));
}

export function summarizeCaseFatalityRates(countries) {
  const rates = countries
    .map((country) => country.case_fatality_rate_percent)
    .filter((value) => Number.isFinite(value));

  if (rates.length === 0) {
    return { minimum: null, maximum: null, count: 0 };
  }

  return {
    minimum: Math.min(...rates),
    maximum: Math.max(...rates),
    count: rates.length,
  };
}
export function sortLocationsAlphabetically(locations) {
  return [...locations].sort((left, right) =>
    left.localeCompare(right, "en", { sensitivity: "base" }),
  );
}
