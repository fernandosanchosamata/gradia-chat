import { createHash } from 'node:crypto';
import type { AppConfig } from '../config/config.js';
import { createGoogleChannelTransport } from '../infrastructure/google-channel-transport.js';
import type { Logger } from '../infrastructure/observability/logger.js';
import { PostgresDatabase } from '../infrastructure/postgres/database.js';
import { createLlmBudgetService } from '../modules/tracing/llm-budget.js';
import type { ChannelTask } from './channel-tasks.js';
import { createChannelExecutor, type ChannelModels } from './channel-worker.js';
import { createRealModels } from './model-factory.js';
import {
  createEnvSecretResolver,
  type SecretResolver,
} from '../modules/channels/credential-resolver.js';

export interface LiveChannelOptions {
  transport: {
    authorize(token: string, operation: 'execute' | 'sweep'): Promise<boolean>;
    publish(task: ChannelTask, signal: AbortSignal): Promise<'created' | 'already_exists'>;
  };
  models: ChannelModels;
  fetchImpl?: typeof fetch;
  secretResolver?: SecretResolver;
  db?: PostgresDatabase;
}

function destinationFor(tenantId: string, accountId: string, contactKey: string): string {
  const digest = createHash('sha256')
    .update(['gradia:channel-target:v1', tenantId, accountId, contactKey].join('\n'))
    .digest('hex');
  const hex = digest.slice(0, 32);
  // UUID v4-shaped opaque identifier; it carries no tenant or personal data.
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Canal real: resuelve la conexión activa y su credencial desde base de datos
 * (referencia a secreto montado) para los contactos de la allowlist. El
 * transporte no acepta destinos arbitrarios ni credenciales del cliente.
 */
export function createLiveChannelTasks(
  config: AppConfig,
  options: LiveChannelOptions,
  logger: Logger,
) {
  const allowlist = config.channel.allowlist;
  if (!allowlist.length || allowlist.length > 200) throw new Error('invalid_channel_allowlist');
  const resolverDb = options.db ?? new PostgresDatabase({ ...config.database, poolMax: 1 });
  const secretResolver = options.secretResolver ?? createEnvSecretResolver();
  const executor = createChannelExecutor(config, options.models, logger);
  const destinations = new Map<string, (typeof allowlist)[number]>();
  for (const entry of allowlist) {
    destinations.set(destinationFor(entry.tenantId, entry.accountId, entry.contactKey), entry);
  }

  async function resolveTarget(entry: (typeof allowlist)[number]) {
    const digits = entry.contactKey.replace(/[^0-9]/g, '');
    const phone = digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
    const row = await resolverDb.withTenant(entry.tenantId, async (client) => {
      const result = await client.query<{ credential_ref: string; external_contact_key: string }>(
        `select ch.credential_ref, ct.external_contact_key
           from app.channel_connections ch
           join app.contacts ct
             on ct.tenant_id = ch.tenant_id and ct.connection_id = ch.id
           join app.conversations c
             on c.tenant_id = ch.tenant_id and c.connection_id = ch.id and c.contact_id = ct.id
          where ch.tenant_id = $1::uuid and ch.provider = 'zernio' and ch.channel = 'whatsapp'
            and ch.status = 'active' and ch.external_account_id = $2
            and c.archived_at is null
            and (ct.external_contact_key = $3 or ($4::text is not null and ct.phone_e164 = $4))
          limit 1`,
        [entry.tenantId, entry.accountId, entry.contactKey, phone],
      );
      return result.rows[0] ?? null;
    });
    if (!row) return null;
    const apiKey = secretResolver(row.credential_ref);
    if (!apiKey) {
      logger.warn('channel_task.credential_unavailable');
      return null;
    }
    return {
      key: destinationFor(entry.tenantId, entry.accountId, entry.contactKey),
      tenantId: entry.tenantId,
      accountId: entry.accountId,
      conversationId: row.external_contact_key,
      apiBaseUrl: config.zernio.apiBaseUrl,
      apiKey,
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    };
  }

  async function publish(destination: string, jobId: string, generation: string, scheduleTime: Date) {
    const name = createHash('sha256').update([destination, jobId, generation].join('/')).digest('hex');
    const signal = AbortSignal.timeout(500);
    const timeout = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('publication_timeout')), { once: true });
    });
    try {
      const result = await Promise.race([
        options.transport.publish({ name, body: { destination, jobId }, scheduleTime }, signal),
        timeout,
      ]);
      logger.info('channel_task.published', { result });
      return true;
    } catch {
      logger.warn('channel_task.publication_pending');
      return false;
    }
  }

  return {
    authorize: options.transport.authorize,
    async afterCommit(
      tenantId: string,
      accountId: string,
      contactKey: string,
      jobId: string,
      scheduledAt: Date = new Date(),
    ) {
      const candidates = allowlist.filter((candidate) =>
        candidate.tenantId === tenantId && candidate.accountId === accountId);
      for (const entry of candidates) {
        const target = await resolveTarget(entry);
        if (!target) continue;
        await publish(
          destinationFor(entry.tenantId, entry.accountId, entry.contactKey),
          jobId, 'initial/' + scheduledAt.toISOString(), scheduledAt,
        );
        return;
      }
    },
    async execute(destination: string, jobId: string) {
      const entry = destinations.get(destination);
      if (!entry) return false;
      const target = await resolveTarget(entry);
      if (!target) return false;
      const step = await executor.run(target, jobId);
      if (step !== null && step !== 'stale') {
        const next = await executor.head(target, true);
        if (next) await publish(target.key, next.id, 'next/' + next.fence, next.available_at);
      }
      logger.info('channel_task.executed', { outcome: typeof step === 'object' ? step?.kind ?? 'noop' : step });
      return true;
    },
    async sweep() {
      const minute = Math.floor(Date.now() / 60000);
      let failures = 0;
      for (let i = 0; i < allowlist.length; i++) {
        const entry = allowlist[(minute + i) % allowlist.length]!;
        try {
          const target = await resolveTarget(entry);
          if (!target) continue;
          const head = await executor.head(target, false);
          if (head && !await publish(target.key, head.id, 'recover/' + head.fence + '/' + minute,
            head.available_at)) failures++;
        } catch {
          failures++;
        }
      }
      logger.info('channel_task.swept', { failures });
      if (failures) {
        logger.warn('channel_task.sweep_incomplete', { failures });
        throw new Error('sweep_incomplete');
      }
    },
    async close() {
      await Promise.all([executor.close(), resolverDb.close()]);
    },
  };
}

export function createLiveChannel(config: AppConfig, logger: Logger) {
  const { transport: channelTransport } = config.channel;
  const { llm } = config;
  if (!channelTransport.queue || !channelTransport.origin || !channelTransport.deliveryEmail ||
      !channelTransport.executeSubject || !channelTransport.sweepSubject) {
    throw new Error('live_channel_transport_not_configured');
  }
  const transport = createGoogleChannelTransport({
    queue: channelTransport.queue,
    origin: channelTransport.origin,
    deliveryEmail: channelTransport.deliveryEmail,
    subjects: { execute: channelTransport.executeSubject, sweep: channelTransport.sweepSubject },
  });
  const db = new PostgresDatabase({ ...config.database, poolMax: 1 });
  const budget = createLlmBudgetService(db, {
    budgetKey: 'staging-s0',
    maxUsd: llm.budgetMaxUsd,
    chatReserveUsd: llm.chatReserveUsd,
    embeddingReserveUsd: llm.embeddingReserveUsd,
  });
  const { models } = createRealModels(config, budget);
  logger.info('channel.live_configured', {
    semanticModel: `${llm.providerId}/${llm.semanticModel}`,
    commercialModel: `${llm.providerId}/${llm.commercialModel}`,
    allowedContacts: String(config.channel.allowlist.length),
    budgetMaxUsd: String(llm.budgetMaxUsd),
  });
  return createLiveChannelTasks(config, { transport, models, db }, logger);
}

export const liveChannelDestinationFor = destinationFor;
