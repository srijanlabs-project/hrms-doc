import { Controller, Get, HttpCode, Param, Post, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { ValidationAppError } from "../errors/errors";
import { contentDisposition, downloadContentType, isInlineSafe } from "./file-policy";
import { FilesService } from "./files.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** File Storage engine — HTTP only, no business logic. See files.service.ts. */
@Controller("files")
export class FilesController {
  constructor(private readonly service: FilesService) {}

  @Post()
  @HttpCode(201)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 10, parts: 12 } }))
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new ValidationAppError([{ field: "file", code: "REQUIRED", message: "A file is required." }]);
    }
    const data = await this.service.uploadFromUser(file);
    return { data };
  }

  @Get(":id")
  async download(@Param("id", new StrictUuidPipe()) id: string, @Res() res: Response) {
    const { file, stream } = await this.service.getForDownload(id);
    // Files are user-supplied content served from the app's origin: never let the browser
    // sniff or execute them. Only raster images and PDF render inline; all else downloads.
    const inline = isInlineSafe(file.mimeType);
    stream.on("error", (err: NodeJS.ErrnoException) => {
      stream.destroy();
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const missing = err.code === "ENOENT";
      res.removeHeader("Content-Disposition");
      res.status(missing ? 404 : 500).json({
        error: {
          errorRef: missing ? "ERR-NOTFOUND-001" : "ERR-INTERNAL-001",
          message: missing ? "File not found." : "The file could not be read.",
        },
      });
    });
    stream.once("open", () => {
      res.setHeader("Content-Type", downloadContentType(file.mimeType));
      res.setHeader("Content-Disposition", contentDisposition(inline ? "inline" : "attachment", file.originalName));
      res.setHeader("X-Content-Type-Options", "nosniff");
      // Chrome's built-in PDF viewer refuses to render under a `sandbox` CSP; a PDF cannot run script
      // in the app origin, so it gets the rest of the lockdown without `sandbox`.
      const isPdf = downloadContentType(file.mimeType) === "application/pdf";
      res.setHeader("Content-Security-Policy", isPdf ? "default-src 'none'; style-src 'unsafe-inline'" : "sandbox; default-src 'none'");
      res.setHeader("Cache-Control", "private, no-store");
      stream.pipe(res);
    });
    res.on("close", () => stream.destroy());
  }
}
