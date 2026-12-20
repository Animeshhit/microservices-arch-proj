export interface BaseServiceConfig {
  serviceName: string;
  nodeEnv: string;
  port: number;
  host: string;
  logLevel: string;
  databaseUrl?: string;
}

export function getEnv(key: string, fallback?: string): string | undefined {
  const value = process.env[key];
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  return value.trim();
}

export function requireEnv(key: string): string {
  const value = getEnv(key);
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export function getEnvNumber(key: string, fallback: number): number {
  const raw = getEnv(key);
  if (raw === undefined) {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Environment variable ${key} must be a valid number, received "${raw}"`);
  }
  return parsed;
}

export function getEnvBoolean(key: string, fallback: boolean): boolean {
  const raw = getEnv(key);
  if (raw === undefined) {
    return fallback;
  }
  const normalized = raw.toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }
  throw new Error(`Environment variable ${key} must be a boolean, received "${raw}"`);
}

export function loadBaseServiceConfig(defaults: {
  serviceName: string;
  port: number;
  host?: string;
  logLevel?: string;
  requireDatabase?: boolean;
}): BaseServiceConfig {
  const databaseUrl = defaults.requireDatabase
    ? requireEnv('DATABASE_URL')
    : getEnv('DATABASE_URL');

  return {
    serviceName: getEnv('SERVICE_NAME', defaults.serviceName) ?? defaults.serviceName,
    nodeEnv: getEnv('NODE_ENV', 'development') ?? 'development',
    port: getEnvNumber('PORT', defaults.port),
    host: getEnv('HOST', defaults.host ?? '0.0.0.0') ?? '0.0.0.0',
    logLevel: getEnv('LOG_LEVEL', defaults.logLevel ?? 'info') ?? 'info',
    databaseUrl,
  };
}
