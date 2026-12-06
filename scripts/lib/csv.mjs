/**
 * Parse RFC 4180-style CSV text without external dependencies.
 *
 * Supports commas in quoted fields, escaped quotes, CRLF/LF, blank cells,
 * and an optional UTF-8 BOM.
 */
export function parseCsv(text) {
  if (typeof text !== "string") {
    throw new TypeError("CSV input must be a string.");
  }

  const input = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];

    if (inQuotes) {
      if (character === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"') {
      if (field.length !== 0) {
        throw new Error(`Unexpected quote in CSV at character ${index}.`);
      }
      inQuotes = true;
      continue;
    }

    if (character === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (character === "\n" || character === "\r") {
      if (character === "\r" && input[index + 1] === "\n") {
        index += 1;
      }
      row.push(field);
      field = "";
      if (row.some((value) => value.length > 0)) {
        rows.push(row);
      }
      row = [];
      continue;
    }

    field += character;
  }

  if (inQuotes) {
    throw new Error("Unclosed quoted field in CSV input.");
  }

  row.push(field);
  if (row.some((value) => value.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export function parseCsvObjects(text) {
  const rows = parseCsv(text);
  if (rows.length === 0) {
    throw new Error("CSV input contains no header row.");
  }

  const header = rows[0];
  if (new Set(header).size !== header.length) {
    throw new Error("CSV header contains duplicate column names.");
  }

  const records = rows.slice(1).map((values, rowIndex) => {
    if (values.length !== header.length) {
      throw new Error(
        `CSV row ${rowIndex + 2} has ${values.length} values; expected ${header.length}.`,
      );
    }

    return Object.fromEntries(
      header.map((column, columnIndex) => [column, values[columnIndex]]),
    );
  });

  return { header, records };
}
