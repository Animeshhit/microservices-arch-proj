import { createConfigManager, createGlobalConfigManager } from '@app/core/config-manager';
import type { ConfigManagerClient } from '@app/core/config-manager';
import { createNeonStorageFromGlobalConfig, type NeonStorageProvider } from '@app/core/storage';

/**
 * Bootstrap bindings. Only what @app/core needs to reach the config manager (same as the Node
 * service); everything else (DATABASE_URL, JWT_SECRET, AWS_*, bucket) comes from the config manager.
 * @app/core reads these through `process.env`, which Workers fills from vars/secrets (nodejs_compat).
 */
export interface Env {
  ADMIN_SERVICE_URL: string;
  AUTH_SERVICE_URL: string;
  SERVICE_EMAIL: string;
  SERVICE_PASSWORD: string;
  NODE_ENV?: string;
  SERVICE_NAME?: string;
}

export interface Runtime {
  serviceName: string;
  globalConfig: ConfigManagerClient;
  jwtSecret: string;
  storage: NeonStorageProvider;
}

// Isolates are reused across requests, so config is fetched once per isolate (not per request).
let runtime: Runtime | undefined;

/** Same boot sequence as server.ts, minus the long-lived pool/server. */
export async function getRuntime(env: Env): Promise<Runtime> {
  if (runtime) return runtime;

  const serviceName = env.SERVICE_NAME?.trim() || 'order-service';

  // Logs in to auth-service with SERVICE_EMAIL / SERVICE_PASSWORD, then reads "global config".
  const globalConfig = createGlobalConfigManager();
  await globalConfig.load();

  const serviceConfig = createConfigManager({
    group: serviceName,
    token: globalConfig.getToken() ?? undefined,
  });
  await serviceConfig.load();

  const jwtSecret = globalConfig.getString('JWT_SECRET');
  if (!jwtSecret) {
    throw new Error(`Missing required config key "JWT_SECRET" in group "${globalConfig.group}"`);
  }

  const storage = await createNeonStorageFromGlobalConfig({
    configManager: globalConfig,
    bucket:
      serviceConfig.getString('STORAGE_BUCKET') ??
      globalConfig.getString('STORAGE_BUCKET') ??
      'uploads',
  });

  runtime = { serviceName, globalConfig, jwtSecret, storage };
  return runtime;
}
