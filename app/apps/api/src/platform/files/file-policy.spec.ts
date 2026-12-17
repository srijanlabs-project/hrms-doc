import { checkUpload, pdfHasActiveContent, contentDisposition, downloadContentType, isInlineSafe, sanitizeStorageName, sniffMimeType } from "./file-policy";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const PDF = Buffer.from("%PDF-1.7\n...");
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
const HTML = Buffer.from("<html><script>alert(1)</script></html>");

describe("file-policy checkUpload", () => {
  it("accepts matching images and pdf, storing the canonical type", () => {
    expect(checkUpload("image/png", PNG)).toEqual({ ok: true, mimeType: "image/png" });
    expect(checkUpload("image/jpg", JPEG)).toEqual({ ok: true, mimeType: "image/jpeg" });
    expect(checkUpload("application/pdf; charset=binary", PDF)).toEqual({ ok: true, mimeType: "application/pdf" });
  });
  it("derives type from bytes when the client sends none", () => {
    expect(checkUpload("", PNG)).toEqual({ ok: true, mimeType: "image/png" });
    expect(checkUpload("application/octet-stream", PDF)).toEqual({ ok: true, mimeType: "application/pdf" });
    expect(checkUpload("application/octet-stream", HTML).ok).toBe(false);
  });
  it("rejects disallowed types", () => {
    for (const t of ["text/html", "image/svg+xml", "application/javascript", "application/x-msdownload", "application/zip"]) {
      expect(checkUpload(t, HTML).ok).toBe(false);
    }
  });
  it("rejects image/pdf declared type that does not match bytes", () => {
    expect(checkUpload("image/png", HTML).ok).toBe(false);
    expect(checkUpload("application/pdf", PNG).ok).toBe(false);
    expect(checkUpload("image/jpeg", PNG).ok).toBe(false);
  });
  it("requires zip signature for OOXML and text-ness for text/csv", () => {
    const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    expect(checkUpload(docx, ZIP).ok).toBe(true);
    expect(checkUpload(docx, HTML).ok).toBe(false);
    expect(checkUpload("text/plain", Buffer.from("hello")).ok).toBe(true);
    expect(checkUpload("text/csv", Buffer.from("a,b\n1,2")).ok).toBe(true);
    expect(checkUpload("text/plain", PNG).ok).toBe(false);
    expect(checkUpload("text/plain", Buffer.from([1, 0, 2])).ok).toBe(false);
  });
  it("rejects empty files", () => {
    expect(checkUpload("text/plain", Buffer.alloc(0)).ok).toBe(false);
  });
  it("sniffs webp and heic", () => {
    const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")]);
    const heic = Buffer.concat([Buffer.alloc(4), Buffer.from("ftypheic")]);
    expect(sniffMimeType(webp)).toBe("image/webp");
    expect(sniffMimeType(heic)).toBe("image/heic");
  });
});

describe("PDF active content", () => {
  const pdf = (body: string) => Buffer.from(`%PDF-1.7\n${body}\n%%EOF`, "latin1");
  it("accepts an ordinary PDF, including words that merely contain the names", () => {
    expect(pdfHasActiveContent(pdf("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj /JSON /Javascript /launch"))).toBe(false);
    expect(checkUpload("application/pdf", pdf("1 0 obj << /Type /Page >> endobj"))).toEqual({ ok: true, mimeType: "application/pdf" });
  });
  it.each([
    "<< /S /JavaScript /JS (app.alert(1)) >>",
    "<< /S /Launch /F (cmd.exe) >>",
    "<< /Type /Filespec /EF << /F 5 0 R >> /Type /EmbeddedFile >>",
    "<< /Type /Catalog /OpenAction 4 0 R >>",
    "<< /JS <6170702e616c657274283129> >>",
    "<< /JS (x) >>",
  ])("rejects %s", (body) => {
    expect(pdfHasActiveContent(pdf(body))).toBe(true);
    expect(checkUpload("application/pdf", pdf(body))).toMatchObject({ ok: false });
    expect(checkUpload(undefined, pdf(body))).toMatchObject({ ok: false });
  });
  it("sees through #xx name escapes", () => {
    expect(pdfHasActiveContent(pdf("<< /S /J#61vaScript >>"))).toBe(true);
    expect(pdfHasActiveContent(pdf("<< /#4Aavascript >>"))).toBe(false); // not a name we block ("/Javascript" is not "/JavaScript")
    expect(pdfHasActiveContent(pdf("<< /Open#41ction 1 0 R >>"))).toBe(true);
  });
  it("does not affect non-PDF uploads", () => {
    expect(checkUpload("text/plain", Buffer.from("/JavaScript is a topic"))).toEqual({ ok: true, mimeType: "text/plain" });
  });
});

describe("file-policy download", () => {
  it("only renders safe types inline", () => {
    expect(isInlineSafe("image/png")).toBe(true);
    expect(isInlineSafe("application/pdf")).toBe(true);
    expect(isInlineSafe("text/html")).toBe(false);
    expect(isInlineSafe("image/svg+xml")).toBe(false);
    expect(isInlineSafe("text/plain")).toBe(false);
  });
  it("downgrades unknown stored types to octet-stream", () => {
    expect(downloadContentType("text/html")).toBe("application/octet-stream");
    expect(downloadContentType("image/svg+xml")).toBe("application/octet-stream");
    expect(downloadContentType("image/png")).toBe("image/png");
  });
  it("builds a safe Content-Disposition", () => {
    const h = contentDisposition("attachment", 'a"b\r\nSet-Cookie: x=1.html');
    expect(h).not.toMatch(/[\r\n]/);
    expect(h.startsWith("attachment; filename=\"")).toBe(true);
    expect(h).not.toContain('a"b');
  });
});

describe("sanitizeStorageName", () => {
  it("strips paths and odd characters", () => {
    expect(sanitizeStorageName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeStorageName("my résumé (final).pdf")).toMatch(/^[A-Za-z0-9._-]+\.pdf$/);
    expect(sanitizeStorageName("...")).toBe("file");
  });
  it("bounds length while keeping extension", () => {
    const n = sanitizeStorageName(`${"a".repeat(400)}.pdf`);
    expect(n.length).toBeLessThanOrEqual(80);
    expect(n.endsWith(".pdf")).toBe(true);
  });
});
