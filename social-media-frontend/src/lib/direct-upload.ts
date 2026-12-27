import type { PostMedia } from "./types";

interface PresignResponse {
  success: boolean;
  data?: {
    key: string;
    uploadUrl: string;
    method: "PUT";
    headers: Record<string, string>;
    expiresIn: number;
  };
  error?: { message?: string };
}

interface CompleteResponse {
  success: boolean;
  data?: PostMedia;
  error?: { message?: string };
}

/**
 * 3-step direct-to-object-storage upload:
 * 1) Request short-lived presigned PUT URL from API
 * 2) PUT raw binary directly from the browser to object storage
 * 3) Notify API to verify existence and save metadata
 */
export async function uploadImageDirectToPost(
  postId: string,
  file: File,
  caption?: string | null
): Promise<PostMedia> {
  // Step 1: Presign
  const presignRes = await fetch(
    `/api/posts/${encodeURIComponent(postId)}/images/presign`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        originalName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      }),
    }
  );
  const presignPayload = (await presignRes.json().catch(() => null)) as PresignResponse | null;
  if (!presignRes.ok || !presignPayload?.success || !presignPayload.data) {
    throw new Error(presignPayload?.error?.message ?? "Failed to initialize image upload");
  }

  const { key, uploadUrl, method, headers } = presignPayload.data;

  // Step 2: Upload raw binary directly to object storage (no base64, bypasses Node.js)
  const putRes = await fetch(uploadUrl, {
    method,
    headers,
    body: file,
  });
  if (!putRes.ok) {
    throw new Error(`Direct storage upload failed (HTTP ${putRes.status})`);
  }

  // Step 3: Complete & persist metadata
  const completeRes = await fetch(
    `/api/posts/${encodeURIComponent(postId)}/images/complete`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        storageKey: key,
        originalName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        caption: caption ?? null,
      }),
    }
  );
  const completePayload = (await completeRes.json().catch(() => null)) as CompleteResponse | null;
  if (!completeRes.ok || !completePayload?.success || !completePayload.data) {
    throw new Error(completePayload?.error?.message ?? "Failed to finalize image upload");
  }

  return completePayload.data;
}
