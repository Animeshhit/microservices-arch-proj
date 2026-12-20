import { getEnv } from '@app/core/config';
import {
  createConfigManager,
  createGlobalConfigManager,
} from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';
import { startServiceServer } from '@app/core/http';
import { buildApp } from './app.js';
import {
  AuthService,
  ensureAuthSchema,
  seedAdminUser,
} from './modules/auth/index.js';

const serviceName = getEnv('SERVICE_NAME', 'auth-service') ?? 'auth-service';

// Shared infra config ("global config") holds DATABASE_URL and JWT_SECRET;
// service-level config ("auth-service") holds service-specific settings and optional overrides.
const globalConfig = createGlobalConfigManager();
const serviceConfig = createConfigManager({ group: serviceName });

await Promise.all([globalConfig.load(), serviceConfig.load()]);

const port = serviceConfig.getNumber('PORT', Number(process.env.PORT) || 3003) ?? 3003;
const host = serviceConfig.getString('HOST', process.env.HOST ?? '0.0.0.0') ?? '0.0.0.0';
const logLevel = serviceConfig.getString('LOG_LEVEL', process.env.LOG_LEVEL ?? 'info') ?? 'info';
const jwtSecret =
  serviceConfig.getString('JWT_SECRET') ??
  globalConfig.getString('JWT_SECRET') ??
  process.env.JWT_SECRET?.trim();

if (!jwtSecret) {
  throw new Error(
    `Missing required JWT_SECRET. Add "JWT_SECRET" to the "global config" group (recommended) or "${serviceName}" group in config manager, or set JWT_SECRET in your environment.`
  );
}

const jwtExpiresIn =
  serviceConfig.getString('JWT_EXPIRES_IN', process.env.JWT_EXPIRES_IN ?? '1d') ?? '1d';
const saltRounds =
  serviceConfig.getNumber('BCRYPT_SALT_ROUNDS', Number(process.env.BCRYPT_SALT_ROUNDS) || 10) ?? 10;

const db = await createPostgresPoolFromGlobalConfig({
  configManager: globalConfig,
  applicationName: serviceName,
});

await ensureAuthSchema(db);

const seedResult = await seedAdminUser(db, {
  name: serviceConfig.getString('SEED_ADMIN_NAME', process.env.SEED_ADMIN_NAME ?? 'Admin'),
  email: serviceConfig.getString('SEED_ADMIN_EMAIL', process.env.SEED_ADMIN_EMAIL ?? 'admin@admin.com'),
  password: serviceConfig.getString('SEED_ADMIN_PASSWORD', process.env.SEED_ADMIN_PASSWORD ?? 'admin'),
  saltRounds,
});

const authService = new AuthService({
  db,
  jwt: {
    secret: jwtSecret,
    expiresIn: jwtExpiresIn,
  },
  saltRounds,
});

const app = buildApp({
  serviceName,
  logLevel,
  readinessCheck: () => db.ping(),
  authService,
});

if (seedResult.seeded) {
  app.log.info({ email: seedResult.email }, 'Seeded default admin user');
}

await startServiceServer({
  app,
  serviceName,
  port,
  host,
  onShutdown: () => db.close(),
});
