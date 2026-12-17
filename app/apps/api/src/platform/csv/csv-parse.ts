/**
 * Minimal RFC-4180 CSV parser for server-side imports: quoted cells, doubled quotes, embedded
 * commas / CR / LF, optional UTF-8 BOM. Blank lines are skipped. Deliberately strict about
 * size: callers pass the byte/row limits they accept, and an unterminated quote is an error
 * rather than silently swallowing the rest of the file.
 */
export class CsvParseError extends Error {}

export function parseCsv(text: string, opts: { maxRows?: number } = {}): string[][] {
  const maxRows = opts.maxRows ?? Number.POSITIVE_INFINITY;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let cellWasQuoted = false;

  const endRow = () => {
    row.push(cell);
    // Skip blank lines (a single empty, unquoted cell).
    const blank = row.length === 1 && row[0] === "" && !cellWasQuoted;
    cell = "";
    cellWasQuoted = false;
    if (!blank) rows.push(row);
    row = [];
    if (rows.length > maxRows) throw new CsvParseError(`File has more than ${maxRows} rows.`);
  };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") {
      inQuotes = true;
      cellWasQuoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
      cellWasQuoted = false;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      endRow();
    } else cell += ch;
  }
  if (inQuotes) throw new CsvParseError("The file has an unterminated quoted value.");
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}
