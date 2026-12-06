import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parseCsvObjects } from "./lib/csv.mjs";
import { analyzeCovidData, CORE_SCATTER_COLUMNS, FULL_DATA_COLUMNS } from "./lib/audit.mjs";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDirectory, "..");
const rawDataRoot = resolve(projectRoot, "data", "raw");
const outputRoot = resolve(projectRoot, "outputs");

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function formatValue(value) {
  return value === null || value === undefined ? "N/A" : String(value);
}

function buildMarkdown(audit, sourceFiles, generatedAt) {
  const latest = audit.latestDate;
  const numericRows = Object.entries(audit.numericColumns)
    .map(([column, stats]) => {
      return `| \`${column}\` | ${stats.missing} | ${stats.invalid} | ${stats.negative} | ${stats.zero} | ${stats.positive} | ${formatValue(stats.minimum)} | ${formatValue(stats.maximum)} |`;
    })
    .join("\n");

  const missingCoreRows = CORE_SCATTER_COLUMNS
    .map((column) => `| \`${column}\` | ${latest.coreMissingCounts[column]} |`)
    .join("\n");

  const excludedText = latest.excludedLocationsOnDate.length > 0
    ? latest.excludedLocationsOnDate.map((name) => `\`${name}\``).join(", ")
    : "无";

  return `# COVID-19 数据审计与最新日期摘要

生成时间（UTC）：${generatedAt}

## 1. 数据来源

- 来源项目：Our World in Data COVID-19 data（JHU 汇总目录）
- 原始目录：https://github.com/owid/covid-19-data/tree/master/public/data/jhu
- \`full_data.csv\`：${sourceFiles.full_data.bytes} bytes，SHA-256 \`${sourceFiles.full_data.sha256}\`
- \`locations.csv\`：${sourceFiles.locations.bytes} bytes，SHA-256 \`${sourceFiles.locations.sha256}\`

## 2. 表结构检查

- 实际列数：${audit.header.actualColumnCount}
- 期望列数：${audit.header.expectedColumnCount}
- 表头是否完全匹配：${audit.header.matchesExpected ? "是" : "否"}
- 数据行数：${audit.rows.count}
- 日期范围：${formatValue(audit.dates.minimum)} 至 ${formatValue(audit.dates.maximum)}
- 数据中的唯一日期数：${audit.dates.uniqueCount}
- 数据中的唯一 location 数：${audit.locations.uniqueInFullData}
- \`locations.csv\` 中的唯一 location 数：${audit.locations.uniqueInMetadata}
- 重复的 \`date + location\` 键：${audit.rows.duplicateDateLocationPairs}
- 无法解析的日期：${audit.dates.invalidCount}

## 3. 数值字段质量检查

空单元格按缺失值处理，不会自动当作 0。\`invalid\` 表示非空且无法转换为有限数值。

| 字段 | 缺失 | 非法值 | 负值 | 零 | 正值 | 最小值 | 最大值 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${numericRows}

## 4. 最新日期选择结果

- 选择规则：${latest.selectedPolicy}
- 全局最新日期：**${formatValue(latest.date)}**
- 当日总行数：${latest.allRowsOnDate}
- 当日唯一 location 数：${latest.uniqueLocationsOnDate}
- 可匹配到 \`locations.csv\` 的国家/地区记录数：${latest.countryOrRegionCountOnDate}
- 未匹配国家/地区元数据的当日记录数：${latest.excludedRowsOnDate}
- 未匹配的 location：${excludedText}
- \`locations.csv\` 中在最新日期没有记录的实体数：${latest.locationsMissingOnDateCount}

### 最新日期核心字段缺失/非法值

| 字段 | 记录数 |
| --- | ---: |
${missingCoreRows}

## 5. 后续实现注意事项

1. 截至本次下载，全局最新日期是 \`${formatValue(latest.date)}\`。后续两张散点图应先按该日期筛选，再使用 \`location\` 连接两图。
2. “空值”与真实零值必须分开处理；病死率在 \`total_cases\` 为 0、缺失或非法时显示 \`N/A\`。
3. 未匹配 \`locations.csv\` 的 location 已在审计中列出。后续制图使用 \`locations.csv\` 作为国家/地区白名单，避免把汇总实体当成国家。
4. 原始 CSV 保持不变；所有清理和派生结果应写入 \`data/processed/\` 或 \`outputs/\`。
`;
}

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

if (!audit.header.matchesExpected) {
  throw new Error(
    `Unexpected full_data.csv header. Missing: ${audit.header.missingColumns.join(", ") || "none"}; extra: ${audit.header.extraColumns.join(", ") || "none"}.`,
  );
}

const generatedAt = new Date().toISOString();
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

const report = {
  generatedAt,
  sourceFiles,
  expectedColumns: FULL_DATA_COLUMNS,
  audit,
};

const latestSummary = {
  generatedAt,
  sourceFiles,
  selectedPolicy: audit.latestDate.selectedPolicy,
  latestDate: audit.latestDate.date,
  allRowsOnDate: audit.latestDate.allRowsOnDate,
  uniqueLocationsOnDate: audit.latestDate.uniqueLocationsOnDate,
  countryOrRegionCountOnDate: audit.latestDate.countryOrRegionCountOnDate,
  excludedRowsOnDate: audit.latestDate.excludedRowsOnDate,
  excludedLocationsOnDate: audit.latestDate.excludedLocationsOnDate,
  locationsMissingOnDate: audit.latestDate.locationsMissingOnDate,
  coreMissingCounts: audit.latestDate.coreMissingCounts,
  countryEntries: audit.latestDate.countryEntries,
};

await Promise.all([
  writeFile(
    resolve(outputRoot, "data_audit.json"),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8",
  ),
  writeFile(
    resolve(outputRoot, "latest_date_summary.json"),
    `${JSON.stringify(latestSummary, null, 2)}\n`,
    "utf8",
  ),
  writeFile(
    resolve(outputRoot, "data_audit.md"),
    buildMarkdown(audit, sourceFiles, generatedAt),
    "utf8",
  ),
]);

console.log(`Rows: ${audit.rows.count}`);
console.log(`Dates: ${audit.dates.minimum} to ${audit.dates.maximum}`);
console.log(`Latest date: ${audit.latestDate.date}`);
console.log(`Country/region entries on latest date: ${audit.latestDate.countryOrRegionCountOnDate}`);
console.log(`Excluded locations on latest date: ${audit.latestDate.excludedRowsOnDate}`);
console.log(`Outputs: outputs/data_audit.json, outputs/data_audit.md, outputs/latest_date_summary.json`);
