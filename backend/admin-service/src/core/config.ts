import 'dotenv/config';

export interface AdminServiceConfig {
  serviceName: string;
  nodeEnv: string;
  port: number;
  host: string;
  logLevel: string;
  mongoUri: string;
  mongoDbName?: string;
  jwtSecret?: string;
  authServiceUrl?: string;
  adminEmail: string;
  globalConfigSlug: string;
}

function getEnv(key: string, fallback?: string): string | undefined {
  const value = process.env[key];
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  return value.trim();
}

function requireEnv(key: string): string {
  const value = getEnv(key);
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getEnvNumber(key: string, fallback: number): number {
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

export function loadConfig(): AdminServiceConfig {
  return {
    serviceName: getEnv('SERVICE_NAME', 'admin-service') ?? 'admin-service',
    nodeEnv: getEnv('NODE_ENV', 'development') ?? 'development',
    port: getEnvNumber('PORT', 3002),
    host: getEnv('HOST', '0.0.0.0') ?? '0.0.0.0',
    logLevel: getEnv('LOG_LEVEL', 'info') ?? 'info',
    mongoUri: requireEnv('MONGODB_URI'),
    mongoDbName: getEnv('MONGODB_DB_NAME'),
    jwtSecret: getEnv('JWT_SECRET'),
    authServiceUrl: getEnv('AUTH_SERVICE_URL'),
    adminEmail: (getEnv('ADMIN_EMAIL', 'admin@admin.com') ?? 'admin@admin.com').toLowerCase(),
    globalConfigSlug: (getEnv('GLOBAL_CONFIG_SLUG', 'global-config') ?? 'global-config').toLowerCase(),
  };
}
