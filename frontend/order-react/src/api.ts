import type { ListQuery, Paginated, Product, ProductInput, ShellContext } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { message?: string };
}

export function createProductsApi(ctx: ShellContext) {
  const base = `${ctx.apiBase}/order/v1/products`;

  async function request<T>(
    path: string,
    init: { method?: string; json?: unknown; form?: FormData; signal?: AbortSignal } = {}
  ): Promise<T> {
    const headers: Record<string, string> = {
      accept: 'application/json',
      authorization: `Bearer ${ctx.getToken()}`,
    };
    let body: BodyInit | undefined;
    if (init.json !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(init.json);
    } else if (init.form) {
      body = init.form; // the browser sets the multipart boundary
    }

    let response: Response;
    try {
      response = await fetch(`${base}${path}`, {
        method: init.method ?? 'GET',
        headers,
        body,
        signal: init.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      throw new ApiError('Cannot reach the order service', 0);
    }

    const payload = (await response.json().catch(() => null)) as Envelope<T> | null;
    if (!response.ok || !payload?.success) {
      const message =
        response.status === 401
          ? 'Your session has expired. Please sign in again.'
          : (payload?.error?.message ?? `Request failed (${response.status})`);
      throw new ApiError(message, response.status);
    }
    return payload.data as T;
  }

  return {
    list(query: ListQuery, signal?: AbortSignal) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') params.set(key, String(value));
      }
      return request<Paginated<Product>>(`?${params}`, { signal });
    },
    get: (id: string) => request<Product>(`/${id}`),
    create: (input: ProductInput) => request<Product>('', { method: 'POST', json: input }),
    update: (id: string, patch: Partial<ProductInput>) =>
      request<Product>(`/${id}`, { method: 'PATCH', json: patch }),
    remove: (id: string) => request<Product>(`/${id}`, { method: 'DELETE' }),
    restore: (id: string) => request<Product>(`/${id}/restore`, { method: 'POST' }),
    uploadImages(id: string, files: File[]) {
      const form = new FormData();
      for (const file of files) form.append('images', file, file.name);
      return request<Product>(`/${id}/images`, { method: 'POST', form });
    },
    removeImage: (id: string, imageId: string) =>
      request<Product>(`/${id}/images/${imageId}`, { method: 'DELETE' }),
  };
}

export type ProductsApi = ReturnType<typeof createProductsApi>;
