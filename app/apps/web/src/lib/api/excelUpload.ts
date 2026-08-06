import { ApiError, type ApiErrorPayload } from "./http";

/**
 * "All upload across application should have a downloadable xlsx template
 * and xlsx upload" gap closure. Mirrors uploadFile()'s exact FormData/
 * credentials pattern in files.ts, generic over the response shape and
 * taking a full path (with query string) instead of being hardcoded to
 * /files.
 */
export async function uploadExcelFile<T>(path: string, file: File): Promise<T> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`/api/v1${path}`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  const body = await res.json();
  if (!res.ok) {
    throw new ApiError((body as { error: ApiErrorPayload }).error);
  }
  return (body as { data: T }).data;
}
