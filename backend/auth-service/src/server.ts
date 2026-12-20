import { getEnv, getEnvNumber, requireEnv } from '@app/core/config';
import { createPrismaPgAdapter } from '@app/core/prisma';
import { startServiceServer } from '@app/core/http';
import { buildApp } from './app.js';
import { PrismaClient } from './generated/prisma/client.js';
import {
  AuthService,
  ensureAuthSchema,
  seedAdminUser,
} from './modules/auth/index.js';

const serviceName = getEnv('SERVICE_NAME', 'auth-service') ?? 'auth-service';
const port = getEnvNumber('PORT', 3003);
const host = getEnv('HOST', '0.0.0.0') ?? '0.0.0.0';
const logLevel = getEnv('LOG_LEVEL', 'info') ?? 'info';

// auth-service is the identity provider, so it bootstraps directly from its own .env
// (avoids a circular dependency where it would need a JWT from itself to read config).
const databaseUrl = requireEnv('DATABASE_URL');
const jwtSecret = requireEnv('JWT_SECRET');
const jwtExpiresIn = getEnv('JWT_EXPIRES_IN', '1d') ?? '1d';
const saltRounds = getEnvNumber('BCRYPT_SALT_ROUNDS', 10);

const prisma = new PrismaClient({
  adapter: createPrismaPgAdapter({
    connectionString: databaseUrl,
    applicationName: serviceName,
  }),
});

await ensureAuthSchema(prisma);

const seedResult = await seedAdminUser(prisma, {
  name: getEnv('SEED_ADMIN_NAME', 'Admin'),
  email: getEnv('SEED_ADMIN_EMAIL', 'admin@admin.com'),
  password: getEnv('SEED_ADMIN_PASSWORD', 'admin'),
  saltRounds,
});

const adminEmail = getEnv('ADMIN_EMAIL', getEnv('SEED_ADMIN_EMAIL', 'admin@admin.com')) ?? 'admin@admin.com';

const builtinServices = [
  {
    name: 'auth-service',
    url: getEnv('AUTH_SERVICE_URL', `http://127.0.0.1:${port}`) ?? `http://127.0.0.1:${port}`,
  },
  {
    name: 'admin-service',
    url: getEnv('ADMIN_SERVICE_URL', 'http://127.0.0.1:3002') ?? 'http://127.0.0.1:3002',
  },
];

const authService = new AuthService({
  prisma,
  jwt: {
    secret: jwtSecret,
    expiresIn: jwtExpiresIn,
  },
  saltRounds,
  adminEmail,
  builtinServices,
});

const app = buildApp({
  serviceName,
  logLevel,
  readinessCheck: () => prisma.$queryRaw`SELECT 1`.then(() => true),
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
  onShutdown: () => prisma.$disconnect(),
});
