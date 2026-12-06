import {
  groupCountriesByCoordinate,
  sortLocationsAlphabetically,
  summarizeCaseFatalityRates,
} from "./data-utils.js";

const DATA_URL = "./data/processed/latest_country_data.json";
const numberFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const compactFormatter = d3.format("~s");
const percentFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

const elements = {
  statusGrid: document.querySelector("#status-grid"),
  latestDate: document.querySelector("#latest-date"),
  tooltip: document.querySelector("#tooltip"),
  selectionPanel: document.querySelector("#selection-panel"),
  selectionTitle: document.querySelector("#selection-title"),
  selectionMeta: document.querySelector("#selection-meta"),
  selectionValues: document.querySelector("#selection-values"),
  selectionCount: document.querySelector("#selection-count"),
  selectionCountries: document.querySelector("#selection-countries"),
  selectionClose: document.querySelector("#selection-close"),
};

const chartDefinitions = [
  {
    key: "cumulative",
    panelTitle: "累计病例与累计死亡 / Cumulative cases and deaths",
    host: document.querySelector("#cumulative-chart"),
    summary: document.querySelector("#cumulative-summary"),
    note: document.querySelector("#cumulative-note"),
    xKey: "total_cases",
    yKey: "total_deaths",
    xLabel: "Total cases (symlog scale)",
    yLabel: "Total deaths (symlog scale)",
    summaryText:
      "每个国家/地区对应一个观测值。横轴为累计病例，纵轴为累计死亡；两轴均使用 symlog 尺度。完全重合的数据点合并为带数字的分组标记。",
    tooltipRows(country) {
      return [
        ["Total cases", formatNumber(country.total_cases)],
        ["Total deaths", formatNumber(country.total_deaths)],
      ];
    },
  },
  {
    key: "new",
    panelTitle: "新增病例与新增死亡 / New cases and deaths",
    host: document.querySelector("#new-chart"),
    summary: document.querySelector("#new-summary"),
    note: document.querySelector("#new-note"),
    xKey: "new_cases",
    yKey: "new_deaths",
    xLabel: "New cases (symlog scale)",
    yLabel: "New deaths (symlog scale)",
    summaryText:
      "每个国家/地区对应一个观测值。横轴为新增病例，纵轴为新增死亡；完全重合的数据点合并为带数字的分组标记，悬停时会选中整组并联动另一幅图。",
    tooltipRows(country) {
      return [
        ["New cases", formatNumber(country.new_cases)],
        ["New deaths", formatNumber(country.new_deaths)],
      ];
    },
  },
];

let activeLocations = new Set();
let activeGroupKey = null;
let pinnedSelection = null;

function addStatus(label, value) {
  const wrapper = document.createElement("div");
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = label;
  description.textContent = value;
  wrapper.append(term, description);
  elements.statusGrid.append(wrapper);
}

function formatNumber(value) {
  return value === null || value === undefined ? "N/A" : numberFormatter.format(value);
}

function formatPercent(value) {
  return value === null || value === undefined ? "N/A" : `${percentFormatter.format(value)}%`;
}

function formatFatalityRange(countries) {
  const summary = summarizeCaseFatalityRates(countries);
  if (summary.count === 0) return "N/A";
  if (summary.count === 1 || summary.minimum === summary.maximum) {
    return formatPercent(summary.minimum);
  }
  return `${formatPercent(summary.minimum)} – ${formatPercent(summary.maximum)}`;
}

function formatAxisTick(value) {
  if (value === 0) return "0";
  return compactFormatter(value).replace("G", "B");
}

function makeSymlogTicks(maximum) {
  if (!Number.isFinite(maximum) || maximum <= 0) return [0];
  const maximumPower = Math.floor(Math.log10(maximum));
  const startPower = Math.max(0, maximumPower >= 7 ? 3 : maximumPower - 5);
  const ticks = [0];
  for (let power = startPower; power <= maximumPower; power += 1) {
    ticks.push(10 ** power);
  }
  return ticks;
}

function getPlottableCountries(dataset, definition) {
  return dataset.countries.filter(
    (country) => country[definition.xKey] !== null && country[definition.yKey] !== null,
  );
}

function getCoordinateGroups(dataset, definition) {
  const countries = getPlottableCountries(dataset, definition);
  return {
    countries,
    groups: groupCountriesByCoordinate(countries, definition.xKey, definition.yKey),
  };
}

function setChartSummary(definition, dataset, countries, groups) {
  const omitted = dataset.countries.length - countries.length;
  const groupedCountries = groups
    .filter((group) => group.count > 1)
    .reduce((total, group) => total + group.count, 0);
  const groupedPositions = groups.filter((group) => group.count > 1).length;

  const omittedText = omitted === 0
    ? "所有国家/地区均有可绘制数值。"
    : `共 ${countries.length} 个国家/地区进入图表；${omitted} 个因 ${definition.xKey} 或 ${definition.yKey} 缺失而未绘制，且未用 0 替代。`;

  const groupingText = groupedCountries === 0
    ? ""
    : ` ${groups.length} 个唯一坐标中有 ${groupedPositions} 个完全重合组，共涉及 ${groupedCountries} 个国家/地区；数字徽标表示该组数量，悬停会选中整组。`;

  definition.summary.textContent = definition.summaryText;
  definition.note.textContent = `${omittedText}${groupingText}`;
}

function groupHasActiveLocation(group) {
  return group.locations.some((location) => activeLocations.has(location));
}

function showTooltip(event, group, definition) {
  const isGroup = group.count > 1;
  const cfrText = isGroup
    ? formatFatalityRange(group.countries)
    : formatPercent(group.country.case_fatality_rate_percent);
  const rows = [
    ...definition.tooltipRows(group.country),
    [isGroup ? "Case fatality rate range" : "Case fatality rate", cfrText],
  ];

  const heading = document.createElement("strong");
  heading.textContent = isGroup
    ? `${group.count} coincident countries / regions`
    : group.country.location;

  const fragment = document.createDocumentFragment();
  fragment.append(heading);

  if (isGroup) {
    const note = document.createElement("div");
    note.className = "tooltip-note";
    note.textContent = `Exact coordinate: (${formatNumber(group.xValue)}, ${formatNumber(group.yValue)}). All ${group.count} countries are selected together.`;
    fragment.append(note);
  }

  for (const [label, value] of rows) {
    const row = document.createElement("div");
    row.className = "tooltip-row";
    const labelNode = document.createElement("span");
    labelNode.className = "tooltip-label";
    labelNode.textContent = label;
    const valueNode = document.createElement("span");
    valueNode.className = "tooltip-value";
    valueNode.textContent = value;
    row.append(labelNode, valueNode);
    fragment.append(row);
  }

  if (isGroup) {
    const names = sortLocationsAlphabetically(group.locations);
    const visibleNames = names.slice(0, 8);
    const remaining = names.length - visibleNames.length;
    const nameList = document.createElement("div");
    nameList.className = "tooltip-names";
    nameList.textContent = `${visibleNames.join(", ")}${remaining > 0 ? ` + ${remaining} more` : ""}`;
    fragment.append(nameList);
  }

  elements.tooltip.replaceChildren(fragment);
  elements.tooltip.hidden = false;
  moveTooltip(event);
}

function moveTooltip(event) {
  const offset = 14;
  const tooltipWidth = elements.tooltip.offsetWidth;
  const tooltipHeight = elements.tooltip.offsetHeight;
  let left = event.clientX + offset;
  let top = event.clientY + offset;

  if (left + tooltipWidth > window.innerWidth - 10) {
    left = event.clientX - tooltipWidth - offset;
  }
  if (top + tooltipHeight > window.innerHeight - 10) {
    top = event.clientY - tooltipHeight - offset;
  }

  elements.tooltip.style.left = `${Math.max(10, left)}px`;
  elements.tooltip.style.top = `${Math.max(10, top)}px`;
}

function hideTooltip() {
  elements.tooltip.hidden = true;
}

function syncHighlight() {
  d3.selectAll(".scatter-point")
    .classed("is-active", groupHasActiveLocation)
    .classed("is-dimmed", (group) => activeLocations.size > 0 && !groupHasActiveLocation(group));

  d3.selectAll(".group-count-label")
    .classed("is-active", groupHasActiveLocation)
    .classed("is-dimmed", (group) => activeLocations.size > 0 && !groupHasActiveLocation(group));
}

function restorePinnedHighlight() {
  activeLocations = pinnedSelection
    ? new Set(pinnedSelection.group.locations)
    : new Set();
  syncHighlight();
}

function clearHover() {
  activeGroupKey = null;
  restorePinnedHighlight();
  hideTooltip();
}

function closeSelectionPanel() {
  pinnedSelection = null;
  activeGroupKey = null;
  activeLocations = new Set();
  elements.selectionPanel.hidden = true;
  hideTooltip();
  syncHighlight();
}

function appendSelectionValue(label, value) {
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = label;
  description.textContent = value;
  elements.selectionValues.append(term, description);
}

function renderSelectionPanel(definition, group) {
  const isGroup = group.count > 1;
  const sortedLocations = sortLocationsAlphabetically(group.locations);

  elements.selectionTitle.textContent = isGroup
    ? `${group.count} coincident countries / regions`
    : group.country.location;
  elements.selectionMeta.textContent = isGroup
    ? `${definition.panelTitle} · Exact coordinate (${formatNumber(group.xValue)}, ${formatNumber(group.yValue)}) · Sorted A–Z`
    : `${definition.panelTitle} · Exact coordinate (${formatNumber(group.xValue)}, ${formatNumber(group.yValue)})`;

  elements.selectionValues.replaceChildren();
  appendSelectionValue("Group size", String(group.count));
  for (const [label, value] of definition.tooltipRows(group.country)) {
    appendSelectionValue(label, value);
  }
  appendSelectionValue(
    isGroup ? "Case fatality rate range" : "Case fatality rate",
    isGroup ? formatFatalityRange(group.countries) : formatPercent(group.country.case_fatality_rate_percent),
  );

  elements.selectionCount.textContent = `${group.count} ${group.count === 1 ? "country / region" : "countries / regions"}`;
  const listFragment = document.createDocumentFragment();
  for (const location of sortedLocations) {
    const item = document.createElement("li");
    item.textContent = location;
    listFragment.append(item);
  }
  elements.selectionCountries.replaceChildren(listFragment);
  elements.selectionPanel.hidden = false;
  elements.selectionPanel.scrollTop = 0;
}

function pinGroup(definition, group) {
  pinnedSelection = { definition, group };
  activeLocations = new Set(group.locations);
  syncHighlight();
  hideTooltip();
  renderSelectionPanel(definition, group);
}

function activateGroup(event, group, definition) {
  activeLocations = new Set(group.locations);
  activeGroupKey = `${definition.key}:${group.key}`;
  syncHighlight();
  showTooltip(event, group, definition);
}

function renderScatterPlot(dataset, definition) {
  const { countries, groups } = getCoordinateGroups(dataset, definition);
  setChartSummary(definition, dataset, countries, groups);
  definition.host.replaceChildren();

  const hostWidth = Math.max(420, definition.host.clientWidth || 620);
  const isNarrow = hostWidth < 560;
  const margin = {
    top: 18,
    right: isNarrow ? 18 : 24,
    bottom: 76,
    left: isNarrow ? 68 : 82,
  };
  const width = hostWidth;
  const height = isNarrow ? 470 : 520;
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  const svg = d3
    .select(definition.host)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .attr("aria-hidden", "true");

  const plot = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const xMaximum = d3.max(countries, (country) => country[definition.xKey]) ?? 1;
  const yMaximum = d3.max(countries, (country) => country[definition.yKey]) ?? 1;
  const x = d3.scaleSymlog().domain([0, xMaximum]).nice().range([0, innerWidth]);
  const y = d3.scaleSymlog().domain([0, yMaximum]).nice().range([innerHeight, 0]);
  const xTicks = makeSymlogTicks(xMaximum);
  const yTicks = makeSymlogTicks(yMaximum);

  plot
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickValues(xTicks).tickSize(-innerHeight).tickFormat(""));

  plot
    .append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).tickValues(yTicks).tickSize(-innerWidth).tickFormat(""));

  plot
    .append("g")
    .attr("class", "axis x-axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickValues(xTicks).tickFormat(formatAxisTick));

  plot
    .append("g")
    .attr("class", "axis y-axis")
    .call(d3.axisLeft(y).tickValues(yTicks).tickFormat(formatAxisTick));

  plot
    .append("text")
    .attr("class", "axis-label")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 54)
    .attr("text-anchor", "middle")
    .text(definition.xLabel);

  plot
    .append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", -58)
    .attr("text-anchor", "middle")
    .text(definition.yLabel);

  const points = plot
    .append("g")
    .attr("class", "scatter-points")
    .selectAll("circle")
    .data(groups, (group) => group.key)
    .join("circle")
    .attr("class", (group) => group.count > 1 ? "scatter-point is-group" : "scatter-point")
    .attr("cx", (group) => x(group.xValue))
    .attr("cy", (group) => y(group.yValue))
    .attr("r", (group) => group.count > 1 ? Math.min(11, 5.4 + Math.log2(group.count) * 0.85) : 4.6)
    .attr("tabindex", 0)
    .attr("data-location", (group) => group.count === 1 ? group.locations[0] : null)
    .attr("data-locations", (group) => group.locations.join("|"))
    .attr("data-group-count", (group) => group.count)
    .attr("data-chart", definition.key)
    .attr("aria-label", (group) => {
      const tooltipValues = definition
        .tooltipRows(group.country)
        .map(([label, value]) => `${label}: ${value}`)
        .join(", ");
      if (group.count > 1) {
        return `${group.count} coincident countries/regions: ${group.locations.slice(0, 5).join(", ")} and others. ${tooltipValues}. Case fatality rate range ${formatFatalityRange(group.countries)}`;
      }
      return `${group.country.location}: ${tooltipValues}, case fatality rate ${formatPercent(group.country.case_fatality_rate_percent)}`;
    })
    .on("pointerenter", function handlePointerEnter(event, group) {
      activateGroup(event, group, definition);
    })
    .on("pointermove", (event) => {
      moveTooltip(event);
    })
    .on("pointerleave", function handlePointerLeave(event, group) {
      if (activeGroupKey === `${definition.key}:${group.key}`) clearHover();
    })
    .on("click", function handleClick(event, group) {
      event.stopPropagation();
      pinGroup(definition, group);
    })
    .on("keydown", function handleKeyDown(event, group) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      pinGroup(definition, group);
    })
    .on("focus", function handleFocus(event, group) {
      const bounds = this.getBoundingClientRect();
      const syntheticEvent = {
        clientX: bounds.left + bounds.width / 2,
        clientY: bounds.top + bounds.height / 2,
      };
      activateGroup(syntheticEvent, group, definition);
    })
    .on("blur", function handleBlur(event, group) {
      if (activeGroupKey === `${definition.key}:${group.key}`) clearHover();
    });

  points.append("title").text((group) => {
    if (group.count === 1) return group.locations[0];
    return `${group.count} countries/regions overlap at (${formatNumber(group.xValue)}, ${formatNumber(group.yValue)})`;
  });

  plot
    .append("g")
    .attr("class", "group-count-labels")
    .selectAll("text")
    .data(groups.filter((group) => group.count > 1), (group) => group.key)
    .join("text")
    .attr("class", (group) => group.count >= 100 ? "group-count-label is-large-count" : "group-count-label")
    .attr("x", (group) => x(group.xValue))
    .attr("y", (group) => y(group.yValue) + 3.2)
    .attr("text-anchor", "middle")
    .attr("pointer-events", "none")
    .text((group) => group.count);

  syncHighlight();
}

function renderStatus(dataset) {
  const cumulative = getCoordinateGroups(dataset, chartDefinitions[0]);
  const newCases = getCoordinateGroups(dataset, chartDefinitions[1]);
  const groupedCountries = newCases.groups
    .filter((group) => group.count > 1)
    .reduce((total, group) => total + group.count, 0);

  elements.statusGrid.replaceChildren();
  addStatus("状态", "两个散点图已就绪");
  addStatus("最新日期", dataset.latestDate);
  addStatus("国家/地区", dataset.countries.length);
  addStatus("累计图 / 新增图", `${cumulative.countries.length} / ${newCases.countries.length}`);
  addStatus("新增图重合记录", groupedCountries);
  elements.latestDate.textContent = dataset.latestDate;
}

function renderAll(dataset) {
  activeLocations = new Set();
  activeGroupKey = null;
  pinnedSelection = null;
  elements.selectionPanel.hidden = true;
  hideTooltip();
  for (const definition of chartDefinitions) {
    renderScatterPlot(dataset, definition);
  }
  renderStatus(dataset);
}

async function initialize() {
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const dataset = await response.json();
    elements.selectionClose.addEventListener("click", closeSelectionPanel);
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !elements.selectionPanel.hidden) {
        closeSelectionPanel();
      }
    });
    renderAll(dataset);

    let resizeTimer;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => renderAll(dataset), 150);
    });
  } catch (error) {
    elements.statusGrid.replaceChildren();
    addStatus("状态", `加载失败：${error.message}`);
    for (const definition of chartDefinitions) {
      definition.summary.textContent = "无法加载最新日期数据，请先运行 prepare-data.cmd。";
      definition.host.replaceChildren();
    }
  }
}

await initialize();
