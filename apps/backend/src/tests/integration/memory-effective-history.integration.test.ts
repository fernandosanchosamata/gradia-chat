import { Agent } from '@mastra/core/agent';
import type { MastraDBMessage } from '@mastra/core/agent';
import type { MastraModelConfig } from '@mastra/core/llm';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import { Memory } from '@mastra/memory';
import { PostgresStore } from '@mastra/pg';
import type { Pool } from 'pg';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TENANT_ALPHA,
  TENANT_BETA,
  createAdminPool,
  createRuntimePool,
  requireIntegrationEnv,
} from '../helpers/local-env.js';

/**
 * T03 / VAL-04 — spike determinista de historial efectivo y Working Memory.
 *
 * Componentes reales: PostgreSQL local, Mastra Memory 1.44.0, PostgresStore 1.40.1
 * y Agent 1.89.0 sobre un esquema aislado. Componentes sustituidos: modelo LLM
 * (`MastraLanguageModelV2Mock`, sin red) y canal de mensajería (funciones de
 * dominio sintéticas en memoria). Ninguna prueba llama a proveedores pagados.
 */

const SPIKE_SCHEMA = 'gradia_val04_spike';

const workingMemorySchema = z.strictObject({
  needSummary: z.string().nullable(),
  preferences: z.array(z.string()).max(10),
  relevantDetails: z.array(z.string()).max(10),
  currentItemRef: z.string().nullable(),
});

type WorkingMemoryData = z.infer<typeof workingMemorySchema>;

const EMPTY_WORKING_MEMORY: WorkingMemoryData = {
  needSummary: null,
  preferences: [],
  relevantDetails: [],
  currentItemRef: null,
};

const BASE_MEMORY_OPTIONS = {
  lastMessages: 20,
  generateTitle: false,
  semanticRecall: false,
  workingMemory: {
    enabled: true,
    scope: 'thread' as const,
    schema: workingMemorySchema,
    agentManaged: false,
  },
};

const M2_MEMORY_OPTIONS = {
  ...BASE_MEMORY_OPTIONS,
  lastMessages: false as const,
  readOnly: true,
};

type AuthorType = 'customer' | 'assistant' | 'human_operator';
type DeliveryState = 'received' | 'accepted' | 'blocked' | 'failed' | 'uncertain';

interface SyntheticDomainMessage {
  id: string;
  tenantId: string;
  conversationId: string;
  sequence: number;
  createdAt: string;
  authorType: AuthorType;
  operatorId?: string;
  text: string;
  state: DeliveryState;
}

function conversationThreadId(tenantId: string, externalConversationId: string): string {
  return `${tenantId}:${externalConversationId}`;
}

function syntheticMessage(input: {
  id: string;
  tenantId?: string;
  conversationId: string;
  sequence: number;
  createdAt: string;
  authorType: AuthorType;
  operatorId?: string;
  text: string;
  state: DeliveryState;
}): SyntheticDomainMessage {
  return {
    tenantId: TENANT_ALPHA,
    ...input,
  };
}

function isEffectiveMessage(message: SyntheticDomainMessage): boolean {
  return message.authorType === 'customer'
    ? message.state === 'received'
    : message.state === 'accepted';
}

function displayTextFor(message: SyntheticDomainMessage): string {
  if (message.authorType !== 'human_operator') return message.text;
  const operator = message.operatorId ? ` ${message.operatorId}` : '';
  return `[Operador humano${operator}] ${message.text}`;
}

type AgentInputMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string };

function toAgentInputMessage(message: SyntheticDomainMessage): AgentInputMessage {
  return message.authorType === 'customer'
    ? { role: 'user', content: displayTextFor(message) }
    : { role: 'assistant', content: displayTextFor(message) };
}

function projectEffectiveContext(
  messages: readonly SyntheticDomainMessage[],
  tenantId: string,
  conversationId: string,
  cutoffSequence: number,
): AgentInputMessage[] {
  const seen = new Set<string>();
  return messages
    .filter(
      (message) =>
        message.tenantId === tenantId && message.conversationId === conversationId,
    )
    .filter((message) => message.sequence <= cutoffSequence)
    .filter(isEffectiveMessage)
    .sort(
      (left, right) =>
        left.sequence - right.sequence ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    )
    .filter((message) => {
      if (seen.has(message.id)) return false;
      seen.add(message.id);
      return true;
    })
    .map(toAgentInputMessage);
}

function toMastraMessage(
  message: SyntheticDomainMessage,
  threadId: string,
): MastraDBMessage {
  const metadata: Record<string, unknown> = {
    authorType: message.authorType,
    state: message.state,
    sequence: message.sequence,
  };
  if (message.operatorId !== undefined) metadata.operatorId = message.operatorId;

  return {
    id: message.id,
    role: message.authorType === 'customer' ? 'user' : 'assistant',
    type: 'text',
    createdAt: new Date(message.createdAt),
    threadId,
    resourceId: threadId,
    content: {
      format: 2,
      parts: [{ type: 'text', text: displayTextFor(message) }],
      metadata,
    },
  };
}

interface PromptMessage {
  role: string;
  text: string;
}

function extractContentText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part) => {
      if (typeof part !== 'object' || part === null) return '';
      const text = (part as { text?: unknown }).text;
      return typeof text === 'string' ? text : '';
    })
    .join('');
}

function promptMessages(prompt: unknown): PromptMessage[] {
  if (!Array.isArray(prompt)) return [];
  const segments: PromptMessage[] = [];
  for (const raw of prompt) {
    const message = raw as { role?: unknown; content?: unknown };
    const role = typeof message.role === 'string' ? message.role : '';
    if (typeof message.content === 'string') {
      segments.push({ role, text: message.content });
      continue;
    }
    if (!Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (typeof part !== 'object' || part === null) continue;
      const text = (part as { text?: unknown }).text;
      if (typeof text === 'string') segments.push({ role, text });
    }
  }
  return segments;
}

function nonSystemPrompt(prompt: unknown): PromptMessage[] {
  return promptMessages(prompt).filter((message) => message.role !== 'system');
}

function promptText(prompt: unknown): string {
  return promptMessages(prompt)
    .map((message) => `${message.role}:${message.text}`)
    .join('\n');
}

interface CapturingModel {
  model: MastraLanguageModelV2Mock;
  getPrompt(): unknown;
}

function createCapturingModel(reply: string): CapturingModel {
  let capturedPrompt: unknown = null;
  const model = new MastraLanguageModelV2Mock({
    provider: 'synthetic-test-provider',
    modelId: 'synthetic-test-model',
    doGenerate: async (options) => {
      capturedPrompt = options.prompt;
      return {
        content: [{ type: 'text', text: reply }],
        finishReason: 'stop',
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        warnings: [],
      };
    },
  });
  return { model, getPrompt: () => capturedPrompt };
}

function asAgentModel(model: MastraLanguageModelV2Mock): MastraModelConfig {
  // MastraLanguageModelV2Mock funciona en runtime; sus tipos chocan con exactOptionalPropertyTypes.
  return model as unknown as MastraModelConfig;
}

async function generateWithM2(input: {
  memory: Memory;
  threadId: string;
  effectiveHistory: ReadonlyArray<AgentInputMessage>;
  currentInput: string;
  reply: string;
}): Promise<{ prompt: unknown; text: string }> {
  const capturingModel = createCapturingModel(input.reply);
  const agent = new Agent({
    id: 'val04-m2-agent',
    name: 'val04-m2-agent',
    instructions: 'Asistente sintético de prueba; no usar en producción.',
    model: asAgentModel(capturingModel.model),
    memory: input.memory,
  });
  const result = await agent.generate(
    [...input.effectiveHistory, { role: 'user' as const, content: input.currentInput }],
    {
      memory: {
        thread: input.threadId,
        resource: input.threadId,
        options: M2_MEMORY_OPTIONS,
      },
    },
  );
  return { prompt: capturingModel.getPrompt(), text: result.text };
}

async function createSyntheticThread(
  memory: Memory,
  threadId: string,
  workingMemory: WorkingMemoryData = EMPTY_WORKING_MEMORY,
): Promise<void> {
  await memory.createThread({
    threadId,
    resourceId: threadId,
    title: 'Hilo sintético VAL-04',
  });
  await memory.updateWorkingMemory({
    threadId,
    resourceId: threadId,
    workingMemory: JSON.stringify(workingMemorySchema.parse(workingMemory)),
  });
}

async function readWorkingMemory(
  memory: Memory,
  threadId: string,
): Promise<WorkingMemoryData> {
  const raw = await memory.getWorkingMemory({
    threadId,
    resourceId: threadId,
  });
  if (!raw) throw new Error('Working Memory sintética ausente');
  return workingMemorySchema.parse(JSON.parse(raw));
}

async function writeWorkingMemory(
  memory: Memory,
  threadId: string,
  data: WorkingMemoryData,
): Promise<void> {
  const validated = workingMemorySchema.parse(data);
  await memory.updateWorkingMemory({
    threadId,
    resourceId: threadId,
    workingMemory: JSON.stringify(validated),
  });
}

async function withConversationLock<T>(
  pool: Pool,
  lockKey: string,
  action: () => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('select pg_advisory_lock(hashtextextended($1, 0))', [lockKey]);
    try {
      return await action();
    } finally {
      await client.query('select pg_advisory_unlock(hashtextextended($1, 0))', [lockKey]);
    }
  } finally {
    client.release();
  }
}

describe('T03 / VAL-04 - historial efectivo y Working Memory (Mastra real, modelo/canal falsos)', () => {
  let adminPool: ReturnType<typeof createAdminPool>;
  let runtimePool: ReturnType<typeof createRuntimePool>;
  let runtimeStore: PostgresStore;
  let memory: Memory;
  const extraPools: Pool[] = [];

  beforeAll(async () => {
    requireIntegrationEnv('MIGRATION_DATABASE_URL');
    adminPool = createAdminPool();
    await adminPool.query(`drop schema if exists ${SPIKE_SCHEMA} cascade`);
    await adminPool.query(`create schema ${SPIKE_SCHEMA}`);

    const adminStore = new PostgresStore({
      id: 'val04-admin-store',
      pool: adminPool,
      schemaName: SPIKE_SCHEMA,
    });
    await adminStore.init();

    runtimePool = createRuntimePool(6);
    const roleResult = await runtimePool.query<{
      currentUser: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
    }>(
      'select current_user as "currentUser", rolsuper, rolbypassrls from pg_roles where rolname = current_user',
    );
    const runtimeRole = roleResult.rows[0];
    if (!runtimeRole) throw new Error('No se pudo resolver el rol runtime local');
    if (runtimeRole.rolsuper || runtimeRole.rolbypassrls) {
      throw new Error('El spike VAL-04 exige un rol runtime sin SUPERUSER ni BYPASSRLS');
    }

    const quotedRoleResult = await adminPool.query<{ roleIdent: string }>(
      'select quote_ident($1) as "roleIdent"',
      [runtimeRole.currentUser],
    );
    const roleIdent = quotedRoleResult.rows[0]?.roleIdent;
    if (!roleIdent) throw new Error('No se pudo citar el rol runtime local');

    await adminPool.query(`grant usage on schema ${SPIKE_SCHEMA} to ${roleIdent}`);
    await adminPool.query(
      `grant select, insert, update, delete on all tables in schema ${SPIKE_SCHEMA} to ${roleIdent}`,
    );
    await adminPool.query(
      `grant usage, select on all sequences in schema ${SPIKE_SCHEMA} to ${roleIdent}`,
    );

    runtimeStore = new PostgresStore({
      id: 'val04-runtime-store',
      pool: runtimePool,
      schemaName: SPIKE_SCHEMA,
      disableInit: true,
    });
    memory = new Memory({ storage: runtimeStore, options: BASE_MEMORY_OPTIONS });
  });

  afterAll(async () => {
    for (const pool of extraPools) {
      await pool.end().catch(() => undefined);
    }
    await runtimePool?.end().catch(() => undefined);
    if (adminPool) {
      await adminPool.query(`drop schema if exists ${SPIKE_SCHEMA} cascade`).catch(() => undefined);
      await adminPool.end().catch(() => undefined);
    }
  });

  it('reproduce el riesgo del smoke: generate sin readOnly persiste un candidato bloqueado y M1 con lastMessages lo vuelve a leer', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'risk-default-generate');
    await createSyntheticThread(memory, threadId);

    const firstModel = createCapturingModel('CANDIDATO-BLOQUEADO-NO-ENVIAR');
    const defaultAgent = new Agent({
      id: 'val04-default-agent',
      name: 'val04-default-agent',
      instructions: 'Asistente sintético de prueba.',
      model: asAgentModel(firstModel.model),
      memory,
    });
    await defaultAgent.generate('Entrada A sintética', {
      memory: { thread: threadId, resource: threadId },
    });

    // La aplicación bloquearía el candidato después de generate(); Mastra ya lo guardó.
    const persisted = await memory.recall({ threadId, resourceId: threadId, perPage: 50 });
    const persistedTexts = persisted.messages.map((message) =>
      extractContentText(message.content.parts),
    );
    expect(persistedTexts).toContain('Entrada A sintética');
    expect(persistedTexts).toContain('CANDIDATO-BLOQUEADO-NO-ENVIAR');

    // readOnly evita escrituras nuevas, pero M1 con lastMessages no aísla filas ya contaminadas.
    const probe = createCapturingModel('respuesta siguiente');
    const readOnlyAgent = new Agent({
      id: 'val04-readonly-agent',
      name: 'val04-readonly-agent',
      instructions: 'Asistente sintético de prueba.',
      model: asAgentModel(probe.model),
      memory,
    });
    await readOnlyAgent.generate('Entrada B sintética', {
      memory: {
        thread: threadId,
        resource: threadId,
        options: { ...BASE_MEMORY_OPTIONS, readOnly: true },
      },
    });
    expect(promptText(probe.getPrompt())).toContain('CANDIDATO-BLOQUEADO-NO-ENVIAR');
  });

  it('M1: readOnly no autopersiste; saveMessages con IDs estables es idempotente, ordena aceptación tardía y recupera tras reinicio', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'm1-projection');
    await createSyntheticThread(memory, threadId, {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'consulta inicial',
    });

    const blockedProbe = createCapturingModel('CANDIDATO-BLOQUEADO-M1');
    const m1Agent = new Agent({
      id: 'val04-m1-agent',
      name: 'val04-m1-agent',
      instructions: 'Asistente sintético de prueba.',
      model: asAgentModel(blockedProbe.model),
      memory,
    });
    await m1Agent.generate('Entrada M1', {
      memory: {
        thread: threadId,
        resource: threadId,
        options: { ...BASE_MEMORY_OPTIONS, readOnly: true },
      },
    });
    const afterReadOnly = await memory.recall({ threadId, resourceId: threadId, perPage: 50 });
    expect(afterReadOnly.messages).toHaveLength(0);

    const inbound = syntheticMessage({
      id: 'm1-in-1',
      conversationId: 'm1-projection',
      sequence: 1,
      createdAt: '2026-12-17T10:00:00.000Z',
      authorType: 'customer',
      text: 'Entrada efectiva M1',
      state: 'received',
    });
    const lateAccepted = syntheticMessage({
      id: 'm1-out-2',
      conversationId: 'm1-projection',
      sequence: 2,
      createdAt: '2026-12-17T10:01:00.000Z',
      authorType: 'assistant',
      text: 'Aceptación tardía M1',
      state: 'accepted',
    });
    const laterAccepted = syntheticMessage({
      id: 'm1-out-3',
      conversationId: 'm1-projection',
      sequence: 3,
      createdAt: '2026-12-17T10:02:00.000Z',
      authorType: 'assistant',
      text: 'Respuesta posterior M1',
      state: 'accepted',
    });

    await memory.saveMessages({
      messages: [
        toMastraMessage(inbound, threadId),
        toMastraMessage(laterAccepted, threadId),
      ],
    });
    await memory.saveMessages({ messages: [toMastraMessage(lateAccepted, threadId)] });
    // Replay idempotente del mismo lote/ID.
    await memory.saveMessages({
      messages: [
        toMastraMessage(inbound, threadId),
        toMastraMessage(lateAccepted, threadId),
        toMastraMessage(laterAccepted, threadId),
      ],
    });

    const recalled = await memory.recall({ threadId, resourceId: threadId, perPage: 50 });
    expect(recalled.messages.map((message) => message.id)).toEqual([
      'm1-in-1',
      'm1-out-2',
      'm1-out-3',
    ]);
    expect(
      recalled.messages.map((message) => extractContentText(message.content.parts)),
    ).toEqual(['Entrada efectiva M1', 'Aceptación tardía M1', 'Respuesta posterior M1']);

    // Actualización por ID estable: reemplaza contenido sin duplicar ni reordenar.
    const lateCorrected = syntheticMessage({
      id: 'm1-out-2',
      conversationId: 'm1-projection',
      sequence: 2,
      createdAt: '2026-12-17T09:59:00.000Z',
      authorType: 'assistant',
      text: 'Aceptación tardía M1 corregida',
      state: 'accepted',
    });
    await memory.saveMessages({ messages: [toMastraMessage(lateCorrected, threadId)] });
    const afterUpdate = await memory.recall({ threadId, resourceId: threadId, perPage: 50 });
    expect(afterUpdate.messages.map((message) => message.id)).toEqual([
      'm1-in-1',
      'm1-out-2',
      'm1-out-3',
    ]);
    expect(extractContentText(afterUpdate.messages[1]?.content.parts)).toBe(
      'Aceptación tardía M1 corregida',
    );
    expect(afterUpdate.messages[1]?.createdAt.toISOString()).toBe(
      '2026-12-17T10:01:00.000Z',
    );

    // Reinicio de proceso: nuevo pool/store/Memory sobre el mismo esquema.
    const restartedPool = createRuntimePool(2);
    extraPools.push(restartedPool);
    const restartedStore = new PostgresStore({
      id: 'val04-m1-restarted-store',
      pool: restartedPool,
      schemaName: SPIKE_SCHEMA,
      disableInit: true,
    });
    const restartedMemory = new Memory({
      storage: restartedStore,
      options: BASE_MEMORY_OPTIONS,
    });
    const recovered = await restartedMemory.recall({
      threadId,
      resourceId: threadId,
      perPage: 50,
    });
    expect(recovered.messages.map((message) => message.id)).toEqual([
      'm1-in-1',
      'm1-out-2',
      'm1-out-3',
    ]);
    expect(
      await restartedMemory.getWorkingMemory({ threadId, resourceId: threadId }),
    ).toContain('consulta inicial');
  });

  it('M1: lastMessages duplica el mensaje actual si ya fue proyectado antes de generate', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'm1-duplicate');
    await createSyntheticThread(memory, threadId);

    const inbound = syntheticMessage({
      id: 'm1-dup-in',
      conversationId: 'm1-duplicate',
      sequence: 1,
      createdAt: '2026-12-17T10:10:00.000Z',
      authorType: 'customer',
      text: 'Entrada actual duplicada',
      state: 'received',
    });
    await memory.saveMessages({ messages: [toMastraMessage(inbound, threadId)] });

    const probe = createCapturingModel('respuesta M1 duplicada');
    const agent = new Agent({
      id: 'val04-m1-dup-agent',
      name: 'val04-m1-dup-agent',
      instructions: 'Asistente sintético de prueba.',
      model: asAgentModel(probe.model),
      memory,
    });
    await agent.generate('Entrada actual duplicada', {
      memory: {
        thread: threadId,
        resource: threadId,
        options: { ...BASE_MEMORY_OPTIONS, readOnly: true },
      },
    });

    const occurrences = nonSystemPrompt(probe.getPrompt()).filter(
      (message) => message.text === 'Entrada actual duplicada',
    );
    expect(occurrences).toHaveLength(2);
  });

  it('M2: contexto explícito con lastMessages:false y readOnly:true excluye candidatos bloqueados, fallidos, inciertos y contaminación nativa', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'm2-effective');
    await createSyntheticThread(memory, threadId, {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'contexto efectivo M2',
    });

    const poison = syntheticMessage({
      id: 'm2-poison-native',
      conversationId: 'm2-effective',
      sequence: 99,
      createdAt: '2026-12-17T09:00:00.000Z',
      authorType: 'assistant',
      text: 'CANDIDATO-CONTAMINADO-NATIVO',
      state: 'blocked',
    });
    await memory.saveMessages({ messages: [toMastraMessage(poison, threadId)] });

    const messages: SyntheticDomainMessage[] = [
      syntheticMessage({
        id: 'm2-in-1',
        conversationId: 'm2-effective',
        sequence: 1,
        createdAt: '2026-12-17T10:00:00.000Z',
        authorType: 'customer',
        text: 'Hola, quiero información',
        state: 'received',
      }),
      syntheticMessage({
        id: 'm2-blocked-2',
        conversationId: 'm2-effective',
        sequence: 2,
        createdAt: '2026-12-17T10:01:00.000Z',
        authorType: 'assistant',
        text: 'CANDIDATO-BLOQUEADO',
        state: 'blocked',
      }),
      syntheticMessage({
        id: 'm2-failed-3',
        conversationId: 'm2-effective',
        sequence: 3,
        createdAt: '2026-12-17T10:02:00.000Z',
        authorType: 'assistant',
        text: 'CANDIDATO-ENVIO-FALLIDO',
        state: 'failed',
      }),
      syntheticMessage({
        id: 'm2-uncertain-4',
        conversationId: 'm2-effective',
        sequence: 4,
        createdAt: '2026-12-17T10:03:00.000Z',
        authorType: 'assistant',
        text: 'CANDIDATO-ENVIO-INCIERTO',
        state: 'uncertain',
      }),
    ];
    const effectiveHistory = projectEffectiveContext(
      messages,
      TENANT_ALPHA,
      'm2-effective',
      4,
    );
    expect(effectiveHistory).toEqual([
      { role: 'user', content: 'Hola, quiero información' },
    ]);

    const m2Result = await generateWithM2({
      memory,
      threadId,
      effectiveHistory,
      currentInput: '¿Tienen envío?',
      reply: 'CANDIDATO-NUEVO-NO-ACEPTADO',
    });
    const rendered = promptText(m2Result.prompt);
    expect(rendered).toContain('Hola, quiero información');
    expect(rendered).toContain('¿Tienen envío?');
    expect(rendered).toContain('working_memory_data');
    expect(rendered).toContain('contexto efectivo M2');
    expect(rendered).not.toContain('CANDIDATO-BLOQUEADO');
    expect(rendered).not.toContain('CANDIDATO-ENVIO-FALLIDO');
    expect(rendered).not.toContain('CANDIDATO-ENVIO-INCIERTO');
    expect(rendered).not.toContain('CANDIDATO-CONTAMINADO-NATIVO');
    expect(rendered).not.toContain('CANDIDATO-NUEVO-NO-ACEPTADO');
    expect(nonSystemPrompt(m2Result.prompt).map((message) => message.text)).toEqual([
      'Hola, quiero información',
      '¿Tienen envío?',
    ]);

    // readOnly impide que generate persista la entrada o el nuevo candidato.
    const nativeAfterM2 = await memory.recall({
      threadId,
      resourceId: threadId,
      perPage: 50,
    });
    expect(nativeAfterM2.messages.map((message) => message.id)).toEqual(['m2-poison-native']);

    // Con lastMessages activo, el contaminante nativo sí reaparece: M2 exige false explícito.
    const probeWithHistory = createCapturingModel('respuesta con historial nativo');
    const agentWithHistory = new Agent({
      id: 'val04-m2-history-agent',
      name: 'val04-m2-history-agent',
      instructions: 'Asistente sintético de prueba.',
      model: asAgentModel(probeWithHistory.model),
      memory,
    });
    await agentWithHistory.generate('Entrada con lastMessages activo', {
      memory: {
        thread: threadId,
        resource: threadId,
        options: { ...BASE_MEMORY_OPTIONS, readOnly: true },
      },
    });
    expect(promptText(probeWithHistory.getPrompt())).toContain(
      'CANDIDATO-CONTAMINADO-NATIVO',
    );
  });

  it('M2: mensajes humanos y dos operadores se conservan con autoría en contexto y metadata, sin rol system', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'm2-human');
    await createSyntheticThread(memory, threadId);

    const messages: SyntheticDomainMessage[] = [
      syntheticMessage({
        id: 'human-in-1',
        conversationId: 'm2-human',
        sequence: 1,
        createdAt: '2026-12-17T10:00:00.000Z',
        authorType: 'customer',
        text: 'Quiero retiro en tienda',
        state: 'received',
      }),
      syntheticMessage({
        id: 'human-out-2',
        conversationId: 'm2-human',
        sequence: 2,
        createdAt: '2026-12-17T10:01:00.000Z',
        authorType: 'assistant',
        text: 'Respuesta automática sintética',
        state: 'accepted',
      }),
      syntheticMessage({
        id: 'human-op-3',
        conversationId: 'm2-human',
        sequence: 3,
        createdAt: '2026-12-17T10:02:00.000Z',
        authorType: 'human_operator',
        operatorId: 'op-1',
        text: 'Te atiendo yo, Ana',
        state: 'accepted',
      }),
      syntheticMessage({
        id: 'human-op-4',
        conversationId: 'm2-human',
        sequence: 4,
        createdAt: '2026-12-17T10:03:00.000Z',
        authorType: 'human_operator',
        operatorId: 'op-2',
        text: 'Soy Bruno, continúo la atención',
        state: 'accepted',
      }),
      syntheticMessage({
        id: 'human-blocked-5',
        conversationId: 'm2-human',
        sequence: 5,
        createdAt: '2026-12-17T10:04:00.000Z',
        authorType: 'assistant',
        text: 'CANDIDATO-BLOQUEADO-HUMANO',
        state: 'blocked',
      }),
    ];

    const effectiveHistory = projectEffectiveContext(
      messages,
      TENANT_ALPHA,
      'm2-human',
      5,
    );
    const result = await generateWithM2({
      memory,
      threadId,
      effectiveHistory,
      currentInput: 'Quiero cambiar a envío a domicilio',
      reply: 'respuesta M2 humano',
    });

    const prompt = nonSystemPrompt(result.prompt);
    expect(prompt).toEqual([
      { role: 'user', text: 'Quiero retiro en tienda' },
      { role: 'assistant', text: 'Respuesta automática sintética' },
      { role: 'assistant', text: '[Operador humano op-1] Te atiendo yo, Ana' },
      {
        role: 'assistant',
        text: '[Operador humano op-2] Soy Bruno, continúo la atención',
      },
      { role: 'user', text: 'Quiero cambiar a envío a domicilio' },
    ]);
    expect(promptText(result.prompt)).not.toContain('CANDIDATO-BLOQUEADO-HUMANO');
    expect(prompt.some((message) => message.role === 'system')).toBe(false);

    // La proyección nativa de auditoría conserva autoría y metadata en Postgres.
    await memory.saveMessages({
      messages: [
        toMastraMessage(messages[2] as SyntheticDomainMessage, threadId),
        toMastraMessage(messages[3] as SyntheticDomainMessage, threadId),
      ],
    });
    const recalled = await memory.recall({ threadId, resourceId: threadId, perPage: 50 });
    const humanOperatorMessages = recalled.messages.filter((message) =>
      ['human-op-3', 'human-op-4'].includes(message.id),
    );
    expect(humanOperatorMessages).toHaveLength(2);
    expect(humanOperatorMessages.map((message) => message.role)).toEqual([
      'assistant',
      'assistant',
    ]);
    expect(
      humanOperatorMessages.map((message) => message.content.metadata),
    ).toEqual([
      {
        authorType: 'human_operator',
        operatorId: 'op-1',
        state: 'accepted',
        sequence: 3,
      },
      {
        authorType: 'human_operator',
        operatorId: 'op-2',
        state: 'accepted',
        sequence: 4,
      },
    ]);
    expect(
      humanOperatorMessages.map((message) => extractContentText(message.content.parts)),
    ).toEqual([
      '[Operador humano op-1] Te atiendo yo, Ana',
      '[Operador humano op-2] Soy Bruno, continúo la atención',
    ]);
  });

  it('M2: aceptación tardía, corte causal y replay determinista ordenan el contexto por secuencia', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'm2-late-cutoff');
    await createSyntheticThread(memory, threadId);

    const messages: SyntheticDomainMessage[] = [
      syntheticMessage({
        id: 'late-in-1',
        conversationId: 'm2-late-cutoff',
        sequence: 1,
        createdAt: '2026-12-17T10:00:00.000Z',
        authorType: 'customer',
        text: 'Cliente: quiero retiro',
        state: 'received',
      }),
      syntheticMessage({
        id: 'late-out-2',
        conversationId: 'm2-late-cutoff',
        sequence: 2,
        createdAt: '2026-12-17T10:01:00.000Z',
        authorType: 'assistant',
        text: 'Mensaje reconciliado tarde',
        state: 'uncertain',
      }),
      syntheticMessage({
        id: 'late-out-3',
        conversationId: 'm2-late-cutoff',
        sequence: 3,
        createdAt: '2026-12-17T10:02:00.000Z',
        authorType: 'assistant',
        text: 'Respuesta posterior confirmada',
        state: 'accepted',
      }),
      syntheticMessage({
        id: 'late-in-4',
        conversationId: 'm2-late-cutoff',
        sequence: 4,
        createdAt: '2026-12-17T10:05:00.000Z',
        authorType: 'customer',
        text: 'Mensaje posterior al corte',
        state: 'received',
      }),
    ];

    const cutoffHistory = projectEffectiveContext(
      messages,
      TENANT_ALPHA,
      'm2-late-cutoff',
      3,
    );
    expect(cutoffHistory).toEqual([
      { role: 'user', content: 'Cliente: quiero retiro' },
      { role: 'assistant', content: 'Respuesta posterior confirmada' },
    ]);

    const firstTurn = await generateWithM2({
      memory,
      threadId,
      effectiveHistory: cutoffHistory,
      currentInput: 'Entrada actual 1',
      reply: 'CANDIDATO-TURNO-1',
    });
    expect(nonSystemPrompt(firstTurn.prompt).map((message) => message.text)).toEqual([
      'Cliente: quiero retiro',
      'Respuesta posterior confirmada',
      'Entrada actual 1',
    ]);

    const replayTurn = await generateWithM2({
      memory,
      threadId,
      effectiveHistory: projectEffectiveContext(
        messages,
        TENANT_ALPHA,
        'm2-late-cutoff',
        3,
      ),
      currentInput: 'Entrada actual 1',
      reply: 'CANDIDATO-TURNO-1',
    });
    expect(replayTurn.prompt && nonSystemPrompt(replayTurn.prompt)).toEqual(
      nonSystemPrompt(firstTurn.prompt),
    );
    expect(promptText(replayTurn.prompt)).not.toContain('CANDIDATO-TURNO-1');

    // Expiración de incertidumbre: el mensaje con secuencia anterior se acepta tarde.
    messages[1] = { ...(messages[1] as SyntheticDomainMessage), state: 'accepted' };
    const reconciledHistory = projectEffectiveContext(
      messages,
      TENANT_ALPHA,
      'm2-late-cutoff',
      4,
    );
    expect(reconciledHistory.map((message) => message.content)).toEqual([
      'Cliente: quiero retiro',
      'Mensaje reconciliado tarde',
      'Respuesta posterior confirmada',
      'Mensaje posterior al corte',
    ]);

    const secondTurn = await generateWithM2({
      memory,
      threadId,
      effectiveHistory: reconciledHistory,
      currentInput: 'Entrada actual 2',
      reply: 'CANDIDATO-TURNO-2',
    });
    expect(nonSystemPrompt(secondTurn.prompt).map((message) => message.text)).toEqual([
      'Cliente: quiero retiro',
      'Mensaje reconciliado tarde',
      'Respuesta posterior confirmada',
      'Mensaje posterior al corte',
      'Entrada actual 2',
    ]);
    const nativeMessages = await memory.recall({
      threadId,
      resourceId: threadId,
      perPage: 50,
    });
    expect(nativeMessages.messages).toHaveLength(0);
  });

  it('M2: reinicio recupera Working Memory nativa y no requiere historial nativo contaminado', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'm2-restart');
    await createSyntheticThread(memory, threadId, {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'estado antes del reinicio',
    });

    const beforeRestart = await generateWithM2({
      memory,
      threadId,
      effectiveHistory: [{ role: 'user', content: 'Hola antes del reinicio' }],
      currentInput: 'Entrada previa',
      reply: 'respuesta previa',
    });
    expect(promptText(beforeRestart.prompt)).toContain('estado antes del reinicio');

    await writeWorkingMemory(memory, threadId, {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'retiro en tienda',
      preferences: ['retiro'],
      relevantDetails: ['mochila'],
      currentItemRef: 'sku-sintetico-1',
    });

    const restartedPool = createRuntimePool(2);
    extraPools.push(restartedPool);
    const restartedStore = new PostgresStore({
      id: 'val04-m2-restarted-store',
      pool: restartedPool,
      schemaName: SPIKE_SCHEMA,
      disableInit: true,
    });
    const restartedMemory = new Memory({
      storage: restartedStore,
      options: BASE_MEMORY_OPTIONS,
    });
    const restoredMemory = await readWorkingMemory(restartedMemory, threadId);
    expect(restoredMemory).toEqual({
      needSummary: 'retiro en tienda',
      preferences: ['retiro'],
      relevantDetails: ['mochila'],
      currentItemRef: 'sku-sintetico-1',
    });

    const afterRestart = await generateWithM2({
      memory: restartedMemory,
      threadId,
      effectiveHistory: [{ role: 'user', content: 'Hola antes del reinicio' }],
      currentInput: 'Entrada tras reinicio',
      reply: 'respuesta tras reinicio',
    });
    const rendered = promptText(afterRestart.prompt);
    expect(rendered).toContain('"needSummary":"retiro en tienda"');
    expect(rendered).toContain('"currentItemRef":"sku-sintetico-1"');
    expect(rendered).toContain('working_memory_data');
    expect(rendered).toContain('READ-ONLY');
    expect(nonSystemPrompt(afterRestart.prompt).map((message) => message.text)).toEqual([
      'Hola antes del reinicio',
      'Entrada tras reinicio',
    ]);
    const nativeAfterRestart = await restartedMemory.recall({
      threadId,
      resourceId: threadId,
      perPage: 50,
    });
    expect(nativeAfterRestart.messages).toHaveLength(0);
  });

  it('Working Memory: la API nativa no valida el schema; la aplicación debe validar Zod antes de escribir y aplicar correcciones', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'wm-validation');
    await memory.createThread({
      threadId,
      resourceId: threadId,
      title: 'Hilo sintético WM',
    });

    await memory.updateWorkingMemory({
      threadId,
      resourceId: threadId,
      workingMemory: '{invalid-json-sintetico',
    });
    expect(
      await memory.getWorkingMemory({ threadId, resourceId: threadId }),
    ).toBe('{invalid-json-sintetico');
    expect(() => JSON.parse('{invalid-json-sintetico')).toThrow();

    const invalidShape = { ...EMPTY_WORKING_MEMORY, preferences: 'no-es-array' };
    expect(workingMemorySchema.safeParse(invalidShape).success).toBe(false);

    const initial: WorkingMemoryData = {
      needSummary: 'necesita información',
      preferences: ['contacto rápido'],
      relevantDetails: ['mochila'],
      currentItemRef: 'sku-a',
    };
    await writeWorkingMemory(memory, threadId, initial);
    expect(await readWorkingMemory(memory, threadId)).toEqual(initial);

    const corrected = workingMemorySchema.parse({
      ...initial,
      needSummary: 'prefiere retiro en tienda',
      currentItemRef: 'sku-b',
      relevantDetails: [],
    });
    await writeWorkingMemory(memory, threadId, corrected);
    expect(await readWorkingMemory(memory, threadId)).toEqual(corrected);
    expect((await readWorkingMemory(memory, threadId)).preferences).toEqual([
      'contacto rápido',
    ]);

    const removed: WorkingMemoryData = {
      ...corrected,
      currentItemRef: null,
    };
    await writeWorkingMemory(memory, threadId, removed);
    expect(await readWorkingMemory(memory, threadId)).toEqual(removed);
    expect((await readWorkingMemory(memory, threadId)).preferences).toEqual([
      'contacto rápido',
    ]);

    // mergeWorkingMemory solo está soportado en scope resource, no en thread.
    await expect(
      memory.mergeWorkingMemory({
        threadId,
        resourceId: threadId,
        workingMemory: { preferences: ['otra'] },
      }),
    ).rejects.toThrow(/resource-scoped/i);
  });

  it('Working Memory: merge resource conserva campos concurrentes pero no evita sobrescritura obsoleta; thread no tiene CAS', async () => {
    const resourceSchema = workingMemorySchema;
    const resourceOptions = {
      ...BASE_MEMORY_OPTIONS,
      workingMemory: {
        enabled: true,
        scope: 'resource' as const,
        schema: resourceSchema,
        agentManaged: false,
      },
    };
    const resourceMemoryA = new Memory({ storage: runtimeStore, options: resourceOptions });
    const resourceMemoryB = new Memory({ storage: runtimeStore, options: resourceOptions });
    const resourceId = conversationThreadId(TENANT_ALPHA, 'wm-resource-lock');
    const resourceThreadId = `${resourceId}:thread`;
    await resourceMemoryA.createThread({
      threadId: resourceThreadId,
      resourceId,
      title: 'Recurso sintético WM',
    });
    await resourceMemoryA.updateWorkingMemory({
      threadId: resourceThreadId,
      resourceId,
      workingMemory: JSON.stringify(EMPTY_WORKING_MEMORY),
    });
    expect(await resourceMemoryA.supportsAtomicWorkingMemoryMerge()).toBe(true);

    await resourceMemoryA.mergeWorkingMemory({
      threadId: resourceThreadId,
      resourceId,
      workingMemory: { preferences: ['prefiere retiro'] },
    });
    await resourceMemoryB.mergeWorkingMemory({
      threadId: resourceThreadId,
      resourceId,
      workingMemory: { relevantDetails: ['mochila'] },
    });
    expect(
      JSON.parse(
        (await resourceMemoryA.getWorkingMemory({
          threadId: resourceThreadId,
          resourceId,
        })) ?? 'null',
      ),
    ).toEqual({
      needSummary: null,
      preferences: ['prefiere retiro'],
      relevantDetails: ['mochila'],
      currentItemRef: null,
    });

    // Merge atómico de campos distintos, pero mismo campo/versión obsoleta gana por último escritor.
    await resourceMemoryB.mergeWorkingMemory({
      threadId: resourceThreadId,
      resourceId,
      workingMemory: { preferences: ['valor obsoleto'] },
    });
    expect(
      JSON.parse(
        (await resourceMemoryA.getWorkingMemory({
          threadId: resourceThreadId,
          resourceId,
        })) ?? 'null',
      ).preferences,
    ).toEqual(['valor obsoleto']);

    const threadId = conversationThreadId(TENANT_ALPHA, 'wm-thread-stale');
    await createSyntheticThread(memory, threadId, {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'v1',
    });
    const memoryA = new Memory({ storage: runtimeStore, options: BASE_MEMORY_OPTIONS });
    const memoryB = new Memory({ storage: runtimeStore, options: BASE_MEMORY_OPTIONS });
    const staleBaseline = await readWorkingMemory(memoryA, threadId);
    await writeWorkingMemory(memoryB, threadId, {
      ...staleBaseline,
      needSummary: 'v2 corregido',
      preferences: ['corrección vigente'],
    });
    await writeWorkingMemory(memoryA, threadId, staleBaseline);
    expect(await readWorkingMemory(memoryB, threadId)).toEqual(staleBaseline);
  });

  it('Working Memory: coordinación de aplicación con advisory lock por conversación serializa operadores y rechaza escritor obsoleto', async () => {
    const threadId = conversationThreadId(TENANT_ALPHA, 'wm-advisory-lock');
    await createSyntheticThread(memory, threadId, {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'coordinado',
    });
    const lockKey = threadId;

    // Dos operadores actualizan campos distintos: el lock envuelve leer-validar-escribir.
    await Promise.all([
      withConversationLock(runtimePool, lockKey, async () => {
        const current = await readWorkingMemory(memory, threadId);
        await writeWorkingMemory(memory, threadId, {
          ...current,
          preferences: [...current.preferences, 'retiro'],
        });
      }),
      withConversationLock(runtimePool, lockKey, async () => {
        const current = await readWorkingMemory(memory, threadId);
        await writeWorkingMemory(memory, threadId, {
          ...current,
          relevantDetails: [...current.relevantDetails, 'mochila'],
        });
      }),
    ]);
    const afterOperators = await readWorkingMemory(memory, threadId);
    expect(afterOperators.preferences).toEqual(['retiro']);
    expect(afterOperators.relevantDetails).toEqual(['mochila']);

    // Escritor obsoleto: verifica la versión esperada dentro del mismo lock antes de escribir.
    const staleExpectedRaw = JSON.stringify(afterOperators);
    await withConversationLock(runtimePool, lockKey, async () => {
      const current = await readWorkingMemory(memory, threadId);
      await writeWorkingMemory(memory, threadId, {
        ...current,
        needSummary: 'corrección nueva',
      });
    });

    await expect(
      withConversationLock(runtimePool, lockKey, async () => {
        const currentRaw = await memory.getWorkingMemory({
          threadId,
          resourceId: threadId,
        });
        if ((currentRaw ?? '') !== staleExpectedRaw) {
          throw new Error('stale-working-memory-writer');
        }
        await writeWorkingMemory(memory, threadId, JSON.parse(staleExpectedRaw));
      }),
    ).rejects.toThrow('stale-working-memory-writer');

    const finalState = await readWorkingMemory(memory, threadId);
    expect(finalState.needSummary).toBe('corrección nueva');
    expect(finalState.preferences).toEqual(['retiro']);
    expect(finalState.relevantDetails).toEqual(['mochila']);
  });

  it('dos tenants con identificadores externos coincidentes mantienen hilos, mensajes y WM aislados', async () => {
    const externalConversationId = 'conversation-external-42';
    const threadAlpha = conversationThreadId(TENANT_ALPHA, externalConversationId);
    const threadBeta = conversationThreadId(TENANT_BETA, externalConversationId);
    await createSyntheticThread(memory, threadAlpha, {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'Resumen Alpha',
    });
    await createSyntheticThread(memory, threadBeta, {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'Resumen Beta',
    });

    const alphaMessage = syntheticMessage({
      id: 'tenant-alpha-msg-1',
      tenantId: TENANT_ALPHA,
      conversationId: externalConversationId,
      sequence: 1,
      createdAt: '2026-12-17T10:00:00.000Z',
      authorType: 'customer',
      text: 'Solo Alpha',
      state: 'received',
    });
    const betaMessage = syntheticMessage({
      id: 'tenant-beta-msg-1',
      tenantId: TENANT_BETA,
      conversationId: externalConversationId,
      sequence: 1,
      createdAt: '2026-12-17T10:00:00.000Z',
      authorType: 'customer',
      text: 'Solo Beta',
      state: 'received',
    });
    await memory.saveMessages({ messages: [toMastraMessage(alphaMessage, threadAlpha)] });
    await memory.saveMessages({ messages: [toMastraMessage(betaMessage, threadBeta)] });

    const alphaRecalled = await memory.recall({
      threadId: threadAlpha,
      resourceId: threadAlpha,
      perPage: 50,
    });
    const betaRecalled = await memory.recall({
      threadId: threadBeta,
      resourceId: threadBeta,
      perPage: 50,
    });
    expect(alphaRecalled.messages.map((message) => message.id)).toEqual([
      'tenant-alpha-msg-1',
    ]);
    expect(betaRecalled.messages.map((message) => message.id)).toEqual(['tenant-beta-msg-1']);

    const alphaResult = await generateWithM2({
      memory,
      threadId: threadAlpha,
      effectiveHistory: projectEffectiveContext(
        [alphaMessage, betaMessage],
        TENANT_ALPHA,
        externalConversationId,
        1,
      ),
      currentInput: 'Entrada actual Alpha',
      reply: 'respuesta Alpha',
    });
    const alphaRendered = promptText(alphaResult.prompt);
    expect(alphaRendered).toContain('Solo Alpha');
    expect(alphaRendered).toContain('Resumen Alpha');
    expect(alphaRendered).not.toContain('Solo Beta');
    expect(alphaRendered).not.toContain('Resumen Beta');

    const betaResult = await generateWithM2({
      memory,
      threadId: threadBeta,
      effectiveHistory: projectEffectiveContext(
        [alphaMessage, betaMessage],
        TENANT_BETA,
        externalConversationId,
        1,
      ),
      currentInput: 'Entrada actual Beta',
      reply: 'respuesta Beta',
    });
    const betaRendered = promptText(betaResult.prompt);
    expect(betaRendered).toContain('Solo Beta');
    expect(betaRendered).toContain('Resumen Beta');
    expect(betaRendered).not.toContain('Solo Alpha');
    expect(betaRendered).not.toContain('Resumen Alpha');
  });
});
