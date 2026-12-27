import { Writable } from 'node:stream';
import type { FastifyServerOptions } from 'fastify';
import type { ConfigManagerClient } from '../config-manager/index.js';

export interface ElkLoggerConfig {
  /** Elasticsearch endpoint URL (e.g. https://xxxx.es.asia-south1.gcp.elastic-cloud.com:443). */
  url?: string;
  /** Elastic Cloud API key (recommended; generated under "API keys" in Elastic Cloud). */
  apiKey?: string;
  /** Optional basic auth username (for local/self-hosted ELK without API keys). */
  username?: string;
  /** Optional basic auth password (for local/self-hosted ELK without API keys). */
  password?: string;
  /** Daily index prefix (writes to `<indexPrefix>-YYYY.MM.DD`). Default: "microservices-logs". */
  indexPrefix?: string;
  /** Max log entries per bulk request. Default: 50. */
  batchSize?: number;
  /** Interval in ms between automatic flushes. Default: 2000. */
  flushIntervalMs?: number;
  /** Max buffered entries before oldest are dropped (prevents memory leaks during outages). Default: 1000. */
  maxBufferSize?: number;
  /** Environment tag added to every document (defaults to NODE_ENV or "development"). */
  environment?: string;
}

export interface LoggerConfig {
  serviceName: string;
  level?: string;
  elk?: ElkLoggerConfig;
}

interface NormalizedElkConfig {
  url: string;
  authHeader: string | null;
  indexPrefix: string;
  batchSize: number;
  flushIntervalMs: number;
  maxBufferSize: number;
  environment: string;
}

const PINO_LEVEL_MAP: Record<number, string> = {
  10: 'trace',
  20: 'debug',
  30: 'info',
  40: 'warn',
  50: 'error',
  60: 'fatal',
};

let activeElkConfig: NormalizedElkConfig | null = null;
let buffer: Array<Record<string, unknown>> = [];
let flushTimer: ReturnType<typeof setInterval> | null = null;
let flushing = false;
let lastErrorLoggedAt = 0;

function normalizeElkConfig(input?: ElkLoggerConfig): NormalizedElkConfig | null {
  const rawUrl = (input?.url ?? process.env.ELASTICSEARCH_URL)?.trim();
  if (!rawUrl) return null;

  const url = rawUrl.replace(/\/+$/, '');
  const apiKey = (input?.apiKey ?? process.env.ELASTIC_API_KEY)?.trim();
  const username = (input?.username ?? process.env.ELASTIC_USERNAME)?.trim();
  const password = (input?.password ?? process.env.ELASTIC_PASSWORD)?.trim();

  let authHeader: string | null = null;
  if (apiKey) {
    authHeader = `ApiKey ${apiKey}`;
  } else if (username && password) {
    authHeader = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
  }

  return {
    url,
    authHeader,
    indexPrefix:
      (input?.indexPrefix ?? process.env.ELASTIC_INDEX_PREFIX)?.trim() || 'microservices-logs',
    batchSize: Math.max(1, input?.batchSize ?? (Number(process.env.ELASTIC_BATCH_SIZE) || 50)),
    flushIntervalMs: Math.max(
      250,
      input?.flushIntervalMs ?? (Number(process.env.ELASTIC_FLUSH_INTERVAL_MS) || 2000)
    ),
    maxBufferSize: Math.max(100, input?.maxBufferSize ?? 1000),
    environment: (input?.environment ?? process.env.NODE_ENV)?.trim() || 'development',
  };
}

function getDailyIndexName(prefix: string): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return `${prefix}-${yyyy}.${mm}.${dd}`;
}

function warnThrottled(message: string): void {
  const now = Date.now();
  if (now - lastErrorLoggedAt > 30_000) {
    lastErrorLoggedAt = now;
    process.stderr.write(`[elk-logger] ${message}\n`);
  }
}

function startFlushTimer(config: NormalizedElkConfig): void {
  if (flushTimer) {
    clearInterval(flushTimer);
  }
  flushTimer = setInterval(() => {
    void flushElkLogs();
  }, config.flushIntervalMs);
  // Never keep the Node.js event loop alive solely for log flushing
  flushTimer.unref?.();
}

/**
 * Configures the shared ELK / Elastic Cloud logger globally.
 * Call this after `globalConfig.load()` (or simply set `ELASTICSEARCH_URL` and `ELASTIC_API_KEY` env vars).
 */
export function configureElkLogger(config?: ElkLoggerConfig): boolean {
  const normalized = normalizeElkConfig(config);
  if (!normalized) {
    activeElkConfig = null;
    if (flushTimer) {
      clearInterval(flushTimer);
      flushTimer = null;
    }
    return false;
  }

  activeElkConfig = normalized;
  startFlushTimer(normalized);
  return true;
}

/**
 * Reads `ELASTICSEARCH_URL`, `ELASTIC_API_KEY`, `ELASTIC_INDEX_PREFIX` from the Config Manager
 * global config group (with optional fallback to `process.env`).
 */
export function configureElkLoggerFromGlobalConfig(
  configManager: ConfigManagerClient,
  options: { fallbackToEnv?: boolean } = {}
): boolean {
  const fallback = options.fallbackToEnv ?? true;
  const pick = (key: string): string | undefined =>
    configManager.getString(key)?.trim() ||
    (fallback ? process.env[key]?.trim() || undefined : undefined);

  return configureElkLogger({
    url: pick('ELASTICSEARCH_URL'),
    apiKey: pick('ELASTIC_API_KEY'),
    username: pick('ELASTIC_USERNAME'),
    password: pick('ELASTIC_PASSWORD'),
    indexPrefix: pick('ELASTIC_INDEX_PREFIX'),
  });
}

function enqueueLog(entry: Record<string, unknown>, config: NormalizedElkConfig): void {
  const numericLevel = typeof entry.level === 'number' ? entry.level : 30;
  const doc: Record<string, unknown> = {
    ...entry,
    '@timestamp':
      typeof entry.time === 'number'
        ? new Date(entry.time).toISOString()
        : new Date().toISOString(),
    level: PINO_LEVEL_MAP[numericLevel] ?? String(entry.level ?? 'info'),
    message: typeof entry.msg === 'string' ? entry.msg : undefined,
    environment: config.environment,
  };

  if (buffer.length >= config.maxBufferSize) {
    buffer.shift();
  }
  buffer.push(doc);

  if (buffer.length >= config.batchSize) {
    void flushElkLogs();
  }
}

/**
 * Sends all buffered log entries to Elasticsearch via the `_bulk` NDJSON API.
 * Safe to call repeatedly and on graceful shutdown.
 */
export async function flushElkLogs(): Promise<void> {
  const config = activeElkConfig;
  if (!config || flushing || buffer.length === 0) return;

  flushing = true;
  const batch = buffer.splice(0, config.batchSize);
  const index = getDailyIndexName(config.indexPrefix);

  const ndjson =
    batch
      .map((doc) => `${JSON.stringify({ index: { _index: index } })}\n${JSON.stringify(doc)}`)
      .join('\n') + '\n';

  try {
    const headers: Record<string, string> = {
      'content-type': 'application/x-ndjson',
      accept: 'application/json',
    };
    if (config.authHeader) {
      headers.authorization = config.authHeader;
    }

    const response = await fetch(`${config.url}/_bulk`, {
      method: 'POST',
      headers,
      body: ndjson,
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      warnThrottled(
        `Elasticsearch _bulk returned HTTP ${response.status}: ${text.slice(0, 200)}`
      );
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    warnThrottled(`Failed to ship ${batch.length} log(s) to Elasticsearch: ${reason}`);
  } finally {
    flushing = false;
  }

  // Drain any remaining entries accumulated during the previous request
  if (buffer.length >= config.batchSize) {
    void flushElkLogs();
  }
}

function createElkWritableStream(serviceName: string): Writable {
  return new Writable({
    write(chunk, _encoding, callback) {
      const raw = chunk.toString();
      // Always preserve standard stdout logs for local dev / container stdout
      process.stdout.write(raw);

      const config = activeElkConfig;
      if (config) {
        const lines = raw.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const parsed = JSON.parse(trimmed) as Record<string, unknown>;
            if (!parsed.service) {
              parsed.service = serviceName;
            }
            enqueueLog(parsed, config);
          } catch {
            enqueueLog({ service: serviceName, level: 30, msg: trimmed }, config);
          }
        }
      }

      callback();
    },
  });
}

export function createLoggerOptions(
  config: LoggerConfig
): NonNullable<FastifyServerOptions['logger']> {
  if (config.elk) {
    configureElkLogger(config.elk);
  } else if (!activeElkConfig) {
    // Auto-enable when ELASTICSEARCH_URL is present in the environment
    configureElkLogger();
  }

  const level = config.level ?? process.env.LOG_LEVEL ?? 'info';

  return {
    level,
    base: {
      service: config.serviceName,
    },
    stream: createElkWritableStream(config.serviceName),
  };
}
