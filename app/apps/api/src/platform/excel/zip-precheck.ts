/**
 * Pre-flight inspection of an .xlsx (zip) upload BEFORE it is handed to the parser, so a
 * zip bomb or absurdly large workbook is rejected from the central directory alone — nothing
 * is decompressed here.
 */
import { createInflateRaw } from "node:zlib";

// exceljs parses the whole workbook into memory on the event loop: an 8 MB upload that expanded to 32 MB of XML
// (1M cells) blocked it for ~4 s. The caps below keep a legitimate import template (<= 5,000 rows) well inside and
// refuse anything that could not be one.
export const MAX_XLSX_UNCOMPRESSED_BYTES = 15 * 1024 * 1024; // total across all parts
export const MAX_XLSX_ENTRIES = 200;
export const MAX_XLSX_ENTRY_RATIO = 50; // uncompressed : compressed, per entry (applied once an entry exceeds 1 MiB)
/** Worksheet cells (`<c ` elements) across the workbook; counted by a streaming scan, see scanXlsxWorksheets. */
export const MAX_XLSX_CELLS = 100_000;
/** Physical `<row ` elements in any single worksheet (5,000 data rows + header + slack for blank formatted rows). */
export const MAX_XLSX_SHEET_ROWS = 6_000;

export type ZipPrecheckResult = { ok: true } | { ok: false; message: string };

const EOCD_SIG = 0x06054b50;
const CDH_SIG = 0x02014b50;

export function precheckXlsxZip(buf: Buffer): ZipPrecheckResult {
  if (buf.length < 22 || buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
    return { ok: false, message: "This is not a valid .xlsx file. Upload the Excel template as an .xlsx workbook." };
  }
  const malformed: ZipPrecheckResult = { ok: false, message: "The Excel file is damaged or not a valid .xlsx workbook." };

  // Locate the end-of-central-directory record (it may be followed by a comment of up to 65535 bytes).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return malformed;

  const declaredEntries = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (declaredEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    return { ok: false, message: "Excel files using ZIP64 are not supported. Re-save the workbook as a standard .xlsx." };
  }
  if (declaredEntries > MAX_XLSX_ENTRIES) {
    return { ok: false, message: `The Excel file contains too many internal parts (limit ${MAX_XLSX_ENTRIES}).` };
  }
  if (cdOffset + cdSize > eocd) return malformed;

  let pos = cdOffset;
  let entries = 0;
  let total = 0;
  while (pos < cdOffset + cdSize) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== CDH_SIG) return malformed;
    const compressed = buf.readUInt32LE(pos + 20);
    const uncompressed = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    entries++;
    if (entries > MAX_XLSX_ENTRIES) {
      return { ok: false, message: `The Excel file contains too many internal parts (limit ${MAX_XLSX_ENTRIES}).` };
    }
    total += uncompressed;
    if (total > MAX_XLSX_UNCOMPRESSED_BYTES) {
      return { ok: false, message: "The Excel file expands to more than 15 MB and cannot be processed. Remove unused sheets or data and re-upload." };
    }
    if (uncompressed > 1024 * 1024 && uncompressed / Math.max(compressed, 1) > MAX_XLSX_ENTRY_RATIO) {
      return { ok: false, message: "The Excel file is compressed abnormally and was rejected." };
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  if (entries !== declaredEntries) return malformed;
  return { ok: true };
}

interface CentralEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

/** Lists the central-directory entries of a zip that precheckXlsxZip already accepted (null when it cannot be read). */
function readCentralEntries(buf: Buffer): CentralEntry[] | null {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const entries: CentralEntry[] = [];
  let pos = cdOffset;
  while (pos < cdOffset + cdSize) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== CDH_SIG) return null;
    const nameLen = buf.readUInt16LE(pos + 28);
    entries.push({
      method: buf.readUInt16LE(pos + 10),
      compressedSize: buf.readUInt32LE(pos + 20),
      uncompressedSize: buf.readUInt32LE(pos + 24),
      localOffset: buf.readUInt32LE(pos + 42),
      name: buf.toString("utf8", pos + 46, pos + 46 + nameLen),
    });
    pos += 46 + nameLen + buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32);
  }
  return entries;
}

/** Counts occurrences of `<c ` (cells) and `<row ` (rows) in a stream of XML chunks without holding the document. */
export class WorksheetCounter {
  cells = 0;
  rows = 0;
  bytes = 0;
  private tail = "";

  push(chunk: Buffer): void {
    this.bytes += chunk.length;
    const text = this.tail + chunk.toString("latin1");
    const carried = this.tail.length;
    // A match lying entirely inside the carried tail was already counted with the previous chunk.
    for (let i = text.indexOf("<c "); i !== -1; i = text.indexOf("<c ", i + 1)) if (i + 3 > carried) this.cells++;
    for (let i = text.indexOf("<row "); i !== -1; i = text.indexOf("<row ", i + 1)) if (i + 5 > carried) this.rows++;
    this.tail = text.slice(-4);
  }
}

/**
 * Streaming scan of every worksheet part of an .xlsx that already passed precheckXlsxZip. Inflates each sheet in
 * chunks (never the whole 15 MB at once, aborting as soon as a limit trips), counting cells and rows, and enforces the
 * ACTUAL inflated size too (the central directory's declared sizes can lie). Rejects > MAX_XLSX_CELLS cells in total or
 * > MAX_XLSX_SHEET_ROWS rows in one sheet with a clear message.
 */
export async function scanXlsxWorksheets(buf: Buffer): Promise<ZipPrecheckResult> {
  const malformed: ZipPrecheckResult = { ok: false, message: "The Excel file is damaged or not a valid .xlsx workbook." };
  const entries = readCentralEntries(buf);
  if (!entries) return malformed;
  const tooBig: ZipPrecheckResult = {
    ok: false,
    message: `The Excel file is too large to import (limit ${MAX_XLSX_CELLS.toLocaleString("en-US")} cells). Import at most 5,000 rows per file using the downloaded template.`,
  };
  let totalCells = 0;
  let totalBytes = 0;

  for (const entry of entries) {
    if (!/^xl\/worksheets\/[^/]+\.xml$/i.test(entry.name)) continue;
    const lh = entry.localOffset;
    if (lh + 30 > buf.length || buf.readUInt32LE(lh) !== 0x04034b50) return malformed;
    const dataStart = lh + 30 + buf.readUInt16LE(lh + 26) + buf.readUInt16LE(lh + 28);
    const data = buf.subarray(dataStart, dataStart + entry.compressedSize);
    if (data.length !== entry.compressedSize) return malformed;

    const counter = new WorksheetCounter();
    if (entry.method === 0) {
      counter.push(data);
    } else if (entry.method === 8) {
      const outcome = await new Promise<ZipPrecheckResult>((resolve) => {
        const inflate = createInflateRaw();
        let settled = false;
        const done = (r: ZipPrecheckResult) => {
          if (settled) return;
          settled = true;
          inflate.destroy();
          resolve(r);
        };
        inflate.on("data", (chunk: Buffer) => {
          counter.push(chunk);
          if (totalBytes + counter.bytes > MAX_XLSX_UNCOMPRESSED_BYTES) {
            done({ ok: false, message: "The Excel file expands to more than 15 MB and cannot be processed. Remove unused sheets or data and re-upload." });
          } else if (totalCells + counter.cells > MAX_XLSX_CELLS || counter.rows > MAX_XLSX_SHEET_ROWS) {
            done(tooBig);
          }
        });
        inflate.on("end", () => done({ ok: true }));
        inflate.on("error", () => done(malformed));
        inflate.end(data);
      });
      if (!outcome.ok) return outcome;
    } else {
      return malformed;
    }
    totalCells += counter.cells;
    totalBytes += counter.bytes;
    if (totalCells > MAX_XLSX_CELLS || counter.rows > MAX_XLSX_SHEET_ROWS) return tooBig;
  }
  return { ok: true };
}
