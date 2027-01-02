export interface UploadedObjectResult {
  key: string;
  url: string;
}

export async function uploadFileToNeonStorage(
  file: File | Blob,
  folder:
    | "posts"
    | "avatars"
    | "banners"
    | "voice"
    | "messages"
    | "stories"
    | "verifications",
  filename?: string
): Promise<UploadedObjectResult> {
  const form = new FormData();
  if (file instanceof File) {
    form.append("file", file);
  } else {
    form.append("file", file, filename ?? `upload-${Date.now()}.webm`);
  }
  form.append("folder", folder);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Upload failed (${res.status})`);
  }

  return (await res.json()) as UploadedObjectResult;
}
