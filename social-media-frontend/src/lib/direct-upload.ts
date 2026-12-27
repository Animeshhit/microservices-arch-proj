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

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image file"));
      }
    };
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });
}

async function fallbackServerUpload(
  postId: string,
  file: File,
  caption?: string | null
): Promise<PostMedia> {
  const dataBase64 = await fileToDataUrl(file);
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/images`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      originalName: file.name,
      mimeType: file.type,
      dataBase64,
      caption: caption ?? null,
    }),
  });
  const payload = (await res.json().catch(() => null)) as CompleteResponse | null;
  if (!res.ok || !payload?.success || !payload.data) {
    throw new Error(payload?.error?.message ?? `Server upload failed (HTTP ${res.status})`);
  }
  return payload.data;
}

/**
 * 3-step direct-to-object-storage upload:
 * 1) Request short-lived presigned PUT URL from API
 * 2) PUT raw binary directly from the browser to object storage
 * 3) Notify API to verify existence and save metadata
 *
 * If the direct browser PUT is blocked by bucket CORS or rejected by the storage host,
 * falls back automatically to the server-side upload route so uploads still succeed.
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
    throw new Error(
      presignPayload?.error?.message ??
        `Failed to initialize image upload (HTTP ${presignRes.status})`
    );
  }

  const { key, uploadUrl, method, headers } = presignPayload.data;

  // Step 2: Upload raw binary directly to object storage
  let putSucceeded = false;
  let putErrorMessage = "";
  try {
    const putRes = await fetch(uploadUrl, {
      method,
      headers,
      body: file,
    });
    if (putRes.ok) {
      putSucceeded = true;
    } else {
      putErrorMessage = `HTTP ${putRes.status}`;
    }
  } catch (err) {
    putErrorMessage = err instanceof Error ? err.message : "CORS or network error";
  }

  if (!putSucceeded) {
    console.warn(
      `[direct-upload] Direct browser PUT failed (${putErrorMessage}). Falling back to server-side upload. Check Neon bucket CORS for PUT from ${window.location.origin}.`
    );
    return fallbackServerUpload(postId, file, caption);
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
    throw new Error(
      completePayload?.error?.message ??
        `Failed to finalize image upload (HTTP ${completeRes.status})`
    );
  }

  return completePayload.data;
}
