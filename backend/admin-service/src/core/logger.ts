import { Writable } from 'node:stream';
import type { FastifyServerOptions } from 'fastify';

const PINO_LEVEL_MAP: Record<number, string> = {
  10: 'trace',
  20: 'debug',
  30: 'info',
  40: 'warn',
  50: 'error',
  60: 'fatal',
};

let buffer: Array<Record<string, unknown>> = [];
let flushTimer: ReturnType<typeof setInterval> | null = null;
let flushing = false;
let lastErrorLoggedAt = 0;

function getElkConfig() {
  const url = process.env.ELASTICSEARCH_URL?.trim().replace(/\/+$/, '');
  if (!url) return null;

  const apiKey = process.env.ELASTIC_API_KEY?.trim();
  const username = process.env.ELASTIC_USERNAME?.trim();
  const password = process.env.ELASTIC_PASSWORD?.trim();
  const authHeader = apiKey
    ? `ApiKey ${apiKey}`
    : username && password
      ? `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
      : null;

  return {
    url,
    authHeader,
    indexPrefix: process.env.ELASTIC_INDEX_PREFIX?.trim() || 'microservices-logs',
    batchSize: Math.max(1, Number(process.env.ELASTIC_BATCH_SIZE) || 50),
    flushIntervalMs: Math.max(250, Number(process.env.ELASTIC_FLUSH_INTERVAL_MS) || 2000),
    environment: process.env.NODE_ENV?.trim() || 'development',
  };
}

function getDailyIndexName(prefix: string): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return `${prefix}-${yyyy}.${mm}.${dd}`;
}

async function flushLogs(): Promise<void> {
  const config = getElkConfig();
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
    if (config.authHeader) headers.authorization = config.authHeader;

    const response = await fetch(`${config.url}/_bulk`, {
      method: 'POST',
      headers,
      body: ndjson,
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok && Date.now() - lastErrorLoggedAt > 30_000) {
      lastErrorLoggedAt = Date.now();
      process.stderr.write(`[elk-logger] Elasticsearch returned HTTP ${response.status}\n`);
    }
  } catch (err) {
    if (Date.now() - lastErrorLoggedAt > 30_000) {
      lastErrorLoggedAt = Date.now();
      const reason = err instanceof Error ? err.message : String(err);
      process.stderr.write(`[elk-logger] Failed to ship logs: ${reason}\n`);
    }
  } finally {
    flushing = false;
  }
}

export function createLoggerOptions(
  serviceName: string,
  level = 'info'
): NonNullable<FastifyServerOptions['logger']> {
  const config = getElkConfig();
  if (config && !flushTimer) {
    flushTimer = setInterval(() => {
      void flushLogs();
    }, config.flushIntervalMs);
    flushTimer.unref?.();
  }

  const stream = new Writable({
    write(chunk, _encoding, callback) {
      const raw = chunk.toString();
      process.stdout.write(raw);

      const current = getElkConfig();
      if (current) {
        for (const line of raw.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const parsed = JSON.parse(trimmed) as Record<string, unknown>;
            const numericLevel = typeof parsed.level === 'number' ? parsed.level : 30;
            if (buffer.length >= 1000) buffer.shift();
            buffer.push({
              ...parsed,
              service: parsed.service ?? serviceName,
              '@timestamp':
                typeof parsed.time === 'number'
                  ? new Date(parsed.time).toISOString()
                  : new Date().toISOString(),
              level: PINO_LEVEL_MAP[numericLevel] ?? String(parsed.level ?? 'info'),
              message: typeof parsed.msg === 'string' ? parsed.msg : undefined,
              environment: current.environment,
            });
            if (buffer.length >= current.batchSize) {
              void flushLogs();
            }
          } catch {
            // ignore non-JSON chunks
          }
        }
      }
      callback();
    },
  });

  return {
    level,
    base: {
      service: serviceName,
    },
    stream,
  };
}
