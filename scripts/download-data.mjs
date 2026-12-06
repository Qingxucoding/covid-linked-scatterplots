import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDirectory, "..");
const dataRoot = resolve(projectRoot, "data", "raw");

const SOURCES = [
  {
    name: "full_data.csv",
    url: "https://raw.githubusercontent.com/owid/covid-19-data/master/public/data/jhu/full_data.csv",
  },
  {
    name: "locations.csv",
    url: "https://raw.githubusercontent.com/owid/covid-19-data/master/public/data/jhu/locations.csv",
  },
];

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function downloadSource(source) {
  const response = await fetch(source.url);
  if (!response.ok) {
    throw new Error(`Failed to download ${source.url}: HTTP ${response.status}.`);
  }

  const contents = Buffer.from(await response.arrayBuffer());
  const destination = resolve(dataRoot, source.name);
  await writeFile(destination, contents);

  return {
    name: source.name,
    url: source.url,
    bytes: contents.length,
    sha256: sha256(contents),
  };
}

await mkdir(dataRoot, { recursive: true });

const downloadedAt = new Date().toISOString();
const files = [];
for (const source of SOURCES) {
  files.push(await downloadSource(source));
}

const metadata = {
  sourceProject: "Our World in Data COVID-19 data",
  sourceDirectory: "https://github.com/owid/covid-19-data/tree/master/public/data/jhu",
  downloadedAt,
  files,
};

await writeFile(
  resolve(projectRoot, "data", "source.json"),
  `${JSON.stringify(metadata, null, 2)}\n`,
  "utf8",
);

for (const file of files) {
  console.log(`Downloaded ${file.name}: ${file.bytes} bytes, sha256 ${file.sha256}`);
}
