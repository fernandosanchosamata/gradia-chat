import { createHash } from 'node:crypto';
import type { AppConfig } from '../config/config.js';
import type { Logger } from '../infrastructure/observability/logger.js';
import { isUuid } from '../infrastructure/postgres/database.js';
import type { ChannelTarget } from '../modules/jobs/channel-job-repository.js';
import { createChannelExecutor, type ChannelModels } from './channel-worker.js';

export interface ChannelTask {
  name: string;
  body: { destination: string; jobId: string };
  scheduleTime: Date;
}

export interface LocalChannelTasks {
  targets: readonly (ChannelTarget & { key: string })[];
  models: ChannelModels;
  fetchImpl: typeof fetch;
  publish(task: ChannelTask, signal: AbortSignal): Promise<'created' | 'already_exists'>;
  authorize(token: string, operation: 'execute' | 'sweep'): Promise<boolean>;
}

export function createLocalChannelTasks(config: AppConfig, options: LocalChannelTasks, logger: Logger) {
  if (config.nodeEnv === 'production' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(new URL(config.database.connectionString).hostname) ||
      typeof options.fetchImpl !== 'function') throw new Error('local_transport_only');

  return createSyntheticChannelTasks(config, options, logger);
}

export function createSyntheticChannelTasks(config: AppConfig, options: LocalChannelTasks, logger: Logger) {
  // One bounded synthetic allowlist. The request never chooses credentials or a tenant.
  const targets = options.targets.map(target => Object.freeze({
    ...target, apiKey: 'synthetic', apiBaseUrl: 'https://synthetic.invalid', fetchImpl: options.fetchImpl,
  }));
  if (!targets.length || targets.length > 20 ||
      targets.some(t => !isUuid(t.key) || !isUuid(t.tenantId) || !t.accountId || !t.conversationId) ||
      new Set(targets.map(t => t.key)).size !== targets.length ||
      new Set(targets.map(t => JSON.stringify([t.tenantId, t.accountId, t.conversationId]))).size !== targets.length) {
    throw new Error('invalid_channel_targets');
  }
  const executor = createChannelExecutor(config, options.models, logger);

  async function publish(destination: string, jobId: string, generation: string, scheduleTime: Date) {
    const name = createHash('sha256').update([destination, jobId, generation].join('/')).digest('hex');
    const signal = AbortSignal.timeout(500);
    const timeout = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('publication_timeout')), { once: true });
    });
    try {
      const result = await Promise.race([
        options.publish({ name, body: { destination, jobId }, scheduleTime }, signal), timeout,
      ]);
      logger.info('channel_task.published', { result });
      return true;
    } catch {
      logger.warn('channel_task.publication_pending');
      return false;
    }
  }

  return {
    authorize: options.authorize,
    async afterCommit(
      tenantId: string,
      accountId: string,
      contact: string,
      jobId: string,
      scheduledAt: Date = new Date(),
    ) {
      const target = targets.find(t => t.tenantId === tenantId && t.accountId === accountId &&
        t.conversationId === contact);
      if (target) {
        await publish(target.key, jobId, 'initial/' + scheduledAt.toISOString(), scheduledAt);
      }
    },
    async execute(destination: string, jobId: string) {
      const target = targets.find(t => t.key === destination);
      if (!target) return false;
      const step = await executor.run(target, jobId);
      if (step !== null && step !== 'stale') {
        // A committed checkpoint (including recovery) can expose another head.
        // Use a distinct name if an early inbound wakeup was already consumed.
        const next = await executor.head(target, true);
        if (next) await publish(target.key, next.id, 'next/' + next.fence, next.available_at);
      }
      logger.info('channel_task.executed', { outcome: typeof step === 'object' ? step?.kind ?? 'noop' : step });
      return true;
    },
    async sweep() {
      const minute = Math.floor(Date.now() / 60000);
      let failures = 0;
      for (let i = 0; i < targets.length; i++) {
        const target = targets[(minute + i) % targets.length]!;
        try {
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
    close: executor.close,
  };
}

export type ChannelTasks = ReturnType<typeof createLocalChannelTasks>;
