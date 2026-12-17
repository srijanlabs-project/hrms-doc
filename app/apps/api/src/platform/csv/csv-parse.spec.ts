import { CsvParseError, parseCsv } from "./csv-parse";

describe("parseCsv", () => {
  it("parses quoted cells, doubled quotes, embedded commas and newlines, CRLF and a BOM", () => {
    const text = '﻿namespace,key,value\r\nleave,"a,b","say ""hi""\nthere"\r\n\r\nx,y,z';
    expect(parseCsv(text)).toEqual([
      ["namespace", "key", "value"],
      ["leave", "a,b", 'say "hi"\nthere'],
      ["x", "y", "z"],
    ]);
  });

  it("keeps empty trailing cells and a quoted empty value", () => {
    expect(parseCsv('a,b,\nc,d,""')).toEqual([
      ["a", "b", ""],
      ["c", "d", ""],
    ]);
  });

  it("rejects an unterminated quote and enforces the row cap", () => {
    expect(() => parseCsv('a,"b')).toThrow(CsvParseError);
    expect(() => parseCsv("a\nb\nc", { maxRows: 2 })).toThrow(/more than 2 rows/);
  });
});
