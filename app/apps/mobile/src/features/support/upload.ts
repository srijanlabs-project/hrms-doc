import { api, apiBlob } from "@/lib/api/client";
import type { StoredFile } from "@/features/expenses/types";
import { deliverFile, safeFileName } from "./deliverFile";

/** POST /files (multipart, 10 MB limit) → the stored file's id. */
export async function uploadFile(file: File): Promise<StoredFile> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  return api<StoredFile>("/files", { method: "POST", body: fd });
}

/** GET /files/:id → hand to the share sheet / new tab. Returns false if the user dismissed the sheet. */
export async function openStoredFile(fileId: string, title: string, original?: string): Promise<boolean> {
  const blob = await apiBlob(`/files/${fileId}`);
  return deliverFile(blob, safeFileName(title, blob.type, original), blob.type);
}
