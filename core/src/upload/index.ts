import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BadRequestError } from '../errors/index.js';

export interface UploadInput {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder?: string;
}

export interface UploadedFile {
  key: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
}

export interface UploadValidationOptions {
  maxSizeBytes?: number;
  allowedMimeTypes?: string[];
}

export interface StorageProvider {
  save(input: UploadInput): Promise<UploadedFile>;
  delete(key: string): Promise<void>;
}

export interface LocalStorageOptions extends UploadValidationOptions {
  baseDir: string;
  publicBaseUrl?: string;
}

const DEFAULT_MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function sanitizeExtension(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  return /^\.[a-z0-9]{1,10}$/.test(ext) ? ext : '';
}

function sanitizeSegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase();
}

/** Builds a collision-free, sanitized object key: `<folder>/<uuid><.ext>`. Shared by all storage providers. */
export function buildStorageKey(originalName: string, folder?: string): string {
  const ext = sanitizeExtension(originalName);
  const safeFolder = folder
    ? folder
        .split(/[\\/]+/)
        .map(sanitizeSegment)
        .filter(Boolean)
        .join('/')
    : '';
  const fileName = `${randomUUID()}${ext}`;
  return safeFolder ? `${safeFolder}/${fileName}` : fileName;
}

export function validateUpload(input: UploadInput, options: UploadValidationOptions = {}): void {
  const maxSizeBytes = options.maxSizeBytes ?? DEFAULT_MAX_SIZE_BYTES;
  if (input.buffer.byteLength === 0) {
    throw new BadRequestError('Uploaded file is empty');
  }
  if (input.buffer.byteLength > maxSizeBytes) {
    throw new BadRequestError(`File exceeds maximum allowed size of ${maxSizeBytes} bytes`);
  }
  if (
    options.allowedMimeTypes &&
    options.allowedMimeTypes.length > 0 &&
    !options.allowedMimeTypes.includes(input.mimeType)
  ) {
    throw new BadRequestError(`Unsupported file type: ${input.mimeType}`, {
      allowedMimeTypes: options.allowedMimeTypes,
    });
  }
}

export class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;
  private readonly publicBaseUrl: string;
  private readonly maxSizeBytes?: number;
  private readonly allowedMimeTypes?: string[];

  constructor(options: LocalStorageOptions) {
    this.baseDir = path.resolve(options.baseDir);
    this.publicBaseUrl = (options.publicBaseUrl ?? '/uploads').replace(/\/+$/, '');
    this.maxSizeBytes = options.maxSizeBytes;
    this.allowedMimeTypes = options.allowedMimeTypes;
  }

  public resolveKeyPath(key: string): string {
    const resolved = path.resolve(this.baseDir, key);
    const relative = path.relative(this.baseDir, resolved);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new BadRequestError('Invalid storage key');
    }
    return resolved;
  }

  public async save(input: UploadInput): Promise<UploadedFile> {
    validateUpload(input, {
      maxSizeBytes: this.maxSizeBytes,
      allowedMimeTypes: this.allowedMimeTypes,
    });

    const key = buildStorageKey(input.originalName, input.folder);
    const targetPath = this.resolveKeyPath(key);

    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, input.buffer);

    return {
      key,
      originalName: input.originalName,
      mimeType: input.mimeType,
      size: input.buffer.byteLength,
      url: `${this.publicBaseUrl}/${key}`,
    };
  }

  public async delete(key: string): Promise<void> {
    const targetPath = this.resolveKeyPath(key);
    try {
      await unlink(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return;
      }
      throw err;
    }
  }
}
