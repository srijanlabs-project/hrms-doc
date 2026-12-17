/**
 * Pre-flight inspection of an .xlsx (zip) upload BEFORE it is handed to the parser, so a
 * zip bomb or absurdly large workbook is rejected from the central directory alone — nothing
 * is decompressed here.
 */
export const MAX_XLSX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
export const MAX_XLSX_ENTRIES = 200;
export const MAX_XLSX_ENTRY_RATIO = 200; // uncompressed : compressed, per entry (applied once an entry exceeds 1 MiB)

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
      return { ok: false, message: "The Excel file expands to more than 50 MB and cannot be processed. Remove unused sheets or data and re-upload." };
    }
    if (uncompressed > 1024 * 1024 && uncompressed / Math.max(compressed, 1) > MAX_XLSX_ENTRY_RATIO) {
      return { ok: false, message: "The Excel file is compressed abnormally and was rejected." };
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  if (entries !== declaredEntries) return malformed;
  return { ok: true };
}
