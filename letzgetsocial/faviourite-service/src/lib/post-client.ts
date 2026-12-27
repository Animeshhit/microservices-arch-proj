import { AppError, NotFoundError } from '@app/core/errors';

export interface PostLinkClientOptions {
  baseUrl: string;
  timeoutMs?: number;
}

export interface LinkedPostSummary {
  id: string;
  userId: string;
  title: string;
  isDeleted: boolean;
}

interface PostApiEnvelope {
  success: boolean;
  data?: LinkedPostSummary;
  error?: {
    code?: string;
    message?: string;
  };
}

export class PostLinkClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options: PostLinkClientOptions) {
    this.baseUrl = options.baseUrl.trim().replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 5_000;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  /**
   * Verifies that a post exists and is not soft-deleted in post-image-service.
   */
  public async assertPostExists(postId: string): Promise<LinkedPostSummary> {
    const cleanId = postId.trim();
    const url = `${this.baseUrl}/v1/posts/${encodeURIComponent(cleanId)}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new AppError(
        `Unable to verify post with post-image-service at ${this.baseUrl}: ${reason}`,
        503,
        'POST_SERVICE_UNREACHABLE'
      );
    }

    const payload = (await response.json().catch(() => null)) as PostApiEnvelope | null;

    if (response.status === 404) {
      throw new NotFoundError('Post not found or has been deleted in post-image-service');
    }

    if (!response.ok || !payload?.success || !payload.data) {
      throw new AppError(
        payload?.error?.message ?? `post-image-service returned HTTP ${response.status}`,
        response.status >= 400 ? response.status : 502,
        payload?.error?.code ?? 'POST_SERVICE_ERROR'
      );
    }

    if (payload.data.isDeleted) {
      throw new NotFoundError('Post has been deleted');
    }

    return payload.data;
  }
}
