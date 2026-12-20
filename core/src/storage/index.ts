import { Files } from 'files-sdk';
import { neon } from 'files-sdk/neon';
import type { ConfigManagerClient } from '../config-manager/index.js';
import { BadRequestError, NotFoundError } from '../errors/index.js';
import {
  buildStorageKey,
  validateUpload,
  type StorageProvider,
  type UploadedFile,
  type UploadInput,
  type UploadValidationOptions,
} from '../upload/index.js';

export interface NeonStorageOptions extends UploadValidationOptions {
  /** Neon Object Storage bucket name (e.g. "uploads"). */
  bucket: string;
  /** Falls back to env `AWS_ENDPOINT_URL_S3`. */
  endpoint?: string;
  /** Falls back to env `AWS_REGION`. */
  region?: string;
  /** Falls back to env `AWS_ACCESS_KEY_ID`. */
  accessKeyId?: string;
  /** Falls back to env `AWS_SECRET_ACCESS_KEY`. */
  secretAccessKey?: string;
  /** Default expiry (seconds) for presigned read URLs. Default: 3600. */
  urlExpiresIn?: number;
}

export interface StoredObject {
  key: string;
  size: number;
  contentType?: string;
  lastModified?: number;
}

const DEFAULT_URL_EXPIRES_IN = 3600;

/** Config-manager key names, used in error messages. */
const CONFIG_KEYS = {
  bucket: 'STORAGE_BUCKET',
  endpoint: 'AWS_ENDPOINT_URL_S3',
  accessKeyId: 'AWS_ACCESS_KEY_ID',
  secretAccessKey: 'AWS_SECRET_ACCESS_KEY',
} as const;

/** Rejects keys that could escape their prefix or are otherwise malformed. */
function assertSafeKey(key: string): void {
  if (
    !key ||
    key.startsWith('/') ||
    key.includes('\\') ||
    key.split('/').some((segment) => segment === '..' || segment === '')
  ) {
    throw new BadRequestError('Invalid storage key');
  }
}

/**
 * Neon Object Storage (S3-compatible) provider. Works with private buckets by handing out
 * short-lived presigned URLs, so only the object `key` needs to be persisted in your database.
 */
export class NeonStorageProvider implements StorageProvider {
  public readonly bucket: string;
  private readonly files: Files;
  private readonly urlExpiresIn: number;
  private readonly validation: UploadValidationOptions;

  constructor(options: NeonStorageOptions) {
    this.bucket = options.bucket;
    this.urlExpiresIn = options.urlExpiresIn ?? DEFAULT_URL_EXPIRES_IN;
    this.validation = {
      maxSizeBytes: options.maxSizeBytes,
      allowedMimeTypes: options.allowedMimeTypes,
    };
    this.files = new Files({
      adapter: neon({
        bucket: options.bucket,
        endpoint: options.endpoint,
        region: options.region,
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
        defaultUrlExpiresIn: this.urlExpiresIn,
      }),
    });
  }

  /** Validates, stores under `<folder>/<uuid><ext>`, and returns metadata plus a presigned read URL. */
  public async save(input: UploadInput): Promise<UploadedFile> {
    validateUpload(input, this.validation);
    const key = buildStorageKey(input.originalName, input.folder);

    await this.files.upload(key, input.buffer, { contentType: input.mimeType });

    return {
      key,
      originalName: input.originalName,
      mimeType: input.mimeType,
      size: input.buffer.byteLength,
      url: await this.url(key),
    };
  }

  /** Idempotent: deleting a missing key is not an error. */
  public async delete(key: string): Promise<void> {
    assertSafeKey(key);
    await this.files.delete(key);
  }

  /** Presigned GET URL (no network call; signed locally). */
  public async url(key: string, expiresIn?: number): Promise<string> {
    assertSafeKey(key);
    return this.files.url(key, { expiresIn: expiresIn ?? this.urlExpiresIn });
  }

  public async exists(key: string): Promise<boolean> {
    assertSafeKey(key);
    return this.files.exists(key);
  }

  public async read(key: string): Promise<{ body: Buffer; contentType?: string }> {
    assertSafeKey(key);
    if (!(await this.files.exists(key))) {
      throw new NotFoundError('File not found');
    }
    const file = await this.files.download(key);
    return {
      body: Buffer.from(await file.arrayBuffer()),
      contentType: file.type || undefined,
    };
  }

  public async list(prefix?: string): Promise<StoredObject[]> {
    const result = await this.files.list(prefix ? { prefix } : undefined);
    return result.items.map((item) => ({
      key: item.key,
      size: item.size ?? 0,
      contentType: item.contentType,
      lastModified: item.lastModified,
    }));
  }
}

export function createNeonStorage(options: NeonStorageOptions): NeonStorageProvider {
  return new NeonStorageProvider(options);
}

export interface NeonStorageFromGlobalConfigOptions extends UploadValidationOptions {
  /** Bucket name. When omitted it is read from the `bucketKey` config key. */
  bucket?: string;
  /** Config key holding the bucket name (default: "STORAGE_BUCKET"). */
  bucketKey?: string;
  urlExpiresIn?: number;
  /** Pre-created global config manager to reuse (avoids an extra HTTP fetch). */
  configManager?: ConfigManagerClient;
  globalGroup?: string;
  baseUrl?: string;
  apiKey?: string;
  /** Fall back to process.env for keys missing in global config (default: false, config manager only). */
  fallbackToEnv?: boolean;
}

/**
 * Builds a Neon storage provider from the "global config" group (same pattern as
 * `createPostgresPoolFromGlobalConfig`). Reads AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
 * AWS_ENDPOINT_URL_S3 and AWS_REGION from the config manager (env fallback is opt-in).
 */
export async function createNeonStorageFromGlobalConfig(
  options: NeonStorageFromGlobalConfigOptions = {}
): Promise<NeonStorageProvider> {
  const {
    configManager,
    globalGroup,
    baseUrl,
    apiKey,
    fallbackToEnv = false,
    bucket,
    bucketKey = 'STORAGE_BUCKET',
    ...rest
  } = options;

  const { createGlobalConfigManager } = await import('../config-manager/index.js');
  const client =
    configManager ?? createGlobalConfigManager({ group: globalGroup, baseUrl, apiKey });

  if (!client.isLoaded()) {
    await client.load();
  }

  const pick = (key: string): string | undefined =>
    client.getString(key)?.trim() ||
    (fallbackToEnv ? process.env[key]?.trim() || undefined : undefined);

  const resolved = {
    bucket: bucket ?? pick(bucketKey),
    endpoint: pick('AWS_ENDPOINT_URL_S3'),
    region: pick('AWS_REGION'),
    accessKeyId: pick('AWS_ACCESS_KEY_ID'),
    secretAccessKey: pick('AWS_SECRET_ACCESS_KEY'),
  };

  const missing = Object.entries(resolved)
    .filter(([name, value]) => !value && name !== 'region')
    .map(([name]) => CONFIG_KEYS[name as keyof typeof CONFIG_KEYS] ?? name);
  if (missing.length > 0) {
    throw new Error(
      `Neon storage is not configured: missing ${missing.join(', ')} ` +
        `(add them to the "${client.group}" config group in the config manager).`
    );
  }

  return new NeonStorageProvider({ ...rest, ...resolved, bucket: resolved.bucket as string });
}
