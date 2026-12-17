import { deflateRawSync } from "node:zlib";
import { MAX_XLSX_ENTRIES, precheckXlsxZip } from "./zip-precheck";

/** Minimal zip writer: entries with explicit (possibly lying) declared sizes. */
function crc32(buf: Buffer): number {
  let c, crc = 0xffffffff;
  for (const b of buf) {
    c = (crc ^ b) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZip(entries: { name: string; data: Buffer; declaredUncompressed?: number }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const comp = deflateRawSync(e.data);
    const name = Buffer.from(e.name);
    const unc = e.declaredUncompressed ?? e.data.length;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc32(e.data), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(unc, 22); lh.writeUInt16LE(name.length, 26);
    const local = Buffer.concat([lh, name, comp]);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc32(e.data), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(unc, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([ch, name]));
    locals.push(local);
    offset += local.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

describe("precheckXlsxZip", () => {
  it("accepts a small well-formed zip", () => {
    expect(precheckXlsxZip(buildZip([{ name: "a.xml", data: Buffer.from("<a/>") }]))).toEqual({ ok: true });
  });
  it("rejects non-zip bytes", () => {
    expect(precheckXlsxZip(Buffer.from("not a zip at all, definitely not"))).toMatchObject({ ok: false });
    expect(precheckXlsxZip(Buffer.from("PK\u0003\u0004"))).toMatchObject({ ok: false });
  });
  it("rejects too many entries", () => {
    const entries = Array.from({ length: MAX_XLSX_ENTRIES + 1 }, (_, i) => ({ name: `f${i}.xml`, data: Buffer.from("x") }));
    expect(precheckXlsxZip(buildZip(entries))).toMatchObject({ ok: false });
  });
  it("rejects declared total uncompressed size over the cap", () => {
    const z = buildZip([{ name: "big.xml", data: Buffer.from("x"), declaredUncompressed: 60 * 1024 * 1024 }]);
    expect(precheckXlsxZip(z)).toMatchObject({ ok: false });
  });
  it("rejects an abnormal compression ratio", () => {
    const z = buildZip([{ name: "bomb.xml", data: Buffer.alloc(30 * 1024 * 1024, 0x41) }]);
    const r = precheckXlsxZip(z);
    expect(r).toMatchObject({ ok: false });
  });
  it("rejects a truncated archive", () => {
    const z = buildZip([{ name: "a.xml", data: Buffer.from("<a/>") }]);
    expect(precheckXlsxZip(z.subarray(0, z.length - 10))).toMatchObject({ ok: false });
  });
});
