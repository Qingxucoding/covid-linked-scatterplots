import test from "node:test";
import assert from "node:assert/strict";

import { parseCsv, parseCsvObjects } from "../scripts/lib/csv.mjs";

test("parseCsv handles BOM, CRLF, quoted commas, and escaped quotes", () => {
  const input = "\uFEFFdate,location,note\r\n2023-01-01,\"A, B\",\"said \"\"hello\"\"\"\r\n";
  assert.deepEqual(parseCsv(input), [
    ["date", "location", "note"],
    ["2023-01-01", "A, B", 'said "hello"'],
  ]);
});

test("parseCsv preserves blank numeric cells", () => {
  const input = "date,location,new_cases\n2023-01-01,A,\n";
  assert.deepEqual(parseCsv(input), [
    ["date", "location", "new_cases"],
    ["2023-01-01", "A", ""],
  ]);
});

test("parseCsvObjects rejects rows with the wrong column count", () => {
  assert.throws(
    () => parseCsvObjects("date,location\n2023-01-01\n"),
    /has 1 values; expected 2/,
  );
});

test("parseCsv rejects unclosed quotes", () => {
  assert.throws(() => parseCsv('date,location\n2023-01-01,"A\n'), /Unclosed quoted field/);
});
