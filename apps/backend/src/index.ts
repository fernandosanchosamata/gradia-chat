import { serve } from '@hono/node-server';
import { createRuntime } from './bootstrap.js';
import { ConfigError, loadConfig } from './config/config.js';
import { loadLocalEnvironment } from './config/load-env.js';

async function main(): Promise<void> {
  loadLocalEnvironment();

  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    const message = error instanceof ConfigError ? error.message : 'configuración inválida';
    console.error(`No se pudo iniciar la API: ${message}`);
    process.exit(1);
  }

  const channelMode = config.channel.mode;
  if (channelMode === 'live' && (!config.channel.allowlist.length || config.llm.budgetMaxUsd === null)) {
    console.error('No se pudo iniciar la API: A08_ALLOWED_CONTACTS y LLM_BUDGET_MAX_USD son obligatorios en modo live');
    process.exit(1);
  }
  const channelFactory = channelMode === 'staging-synthetic'
    ? (await import('./application/staging-channel.js')).createStagingChannel
    : channelMode === 'live'
      ? (await import('./application/live-channel.js')).createLiveChannel
      : undefined;
  const runtime = createRuntime(config, undefined, channelFactory);

  const server = serve(
    {
      fetch: runtime.app.fetch,
      hostname: config.host,
      port: config.port,
    },
    (info) => {
      runtime.logger.info('server.listening', { host: config.host, port: info.port });
    },
  );

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    runtime.logger.info('server.shutdown', { signal });

    const forceTimer = setTimeout(() => {
      runtime.logger.error('server.shutdown_timeout', { signal });
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(() => {
      clearTimeout(forceTimer);
      runtime
        .close()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'error desconocido';
  console.error(`Fallo de arranque: ${message}`);
  process.exit(1);
});
