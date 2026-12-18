import { randomUUID } from 'node:crypto';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../../config/config.js';
import { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { createCatalogService } from '../../modules/catalog/catalog-service.js';
import type { CatalogService } from '../../modules/catalog/catalog-service.js';
import { createConversationMemory } from '../../modules/conversation-engine/native-memory.js';
import { createConversationEngine } from '../../modules/conversation-engine/engine.js';
import type { ConversationEngine } from '../../modules/conversation-engine/engine.js';
import {
  createDeterministicCommercialModel,
  createDeterministicSemanticModel,
} from '../../modules/conversation-engine/deterministic-models.js';
import { parseWorkingMemory } from '../../modules/conversation-engine/working-memory.js';
import { createConversationService } from '../../modules/conversations/conversation-service.js';
import type { ConversationService } from '../../modules/conversations/conversation-service.js';
import { createDeterministicEmbeddingProvider } from '../../modules/knowledge/knowledge-embeddings.js';
import { createKnowledgeService } from '../../modules/knowledge/knowledge-service.js';
import type { KnowledgeService } from '../../modules/knowledge/knowledge-service.js';
import { createPgVectorKnowledgeStore } from '../../modules/knowledge/knowledge-vector-store.js';
import type { KnowledgeVectorStore } from '../../modules/knowledge/knowledge-vector-store.js';
import type { Memory } from '@mastra/memory';
import {
  TENANT_ALPHA,
  TENANT_BETA,
  createAdminPool,
  loadIntegrationConfig,
} from '../helpers/local-env.js';

interface TestRuntime {
  db: PostgresDatabase;
  catalog: CatalogService;
  knowledge: KnowledgeService;
  vectorStore: KnowledgeVectorStore;
  memory: Memory;
  conversations: ConversationService;
  engine: ConversationEngine;
}

function createTestRuntime(config: AppConfig, options?: {
  semanticModel?: MastraLanguageModelV2Mock;
  commercialModel?: MastraLanguageModelV2Mock;
  knowledge?: KnowledgeService;
}): TestRuntime {
  const db = new PostgresDatabase(config.database);
  const vectorStore = createPgVectorKnowledgeStore(config.database);
  const knowledge =
    options?.knowledge ??
    createKnowledgeService({
      db,
      vectorStore,
      embeddingProvider: createDeterministicEmbeddingProvider(),
    });
  const catalog = createCatalogService(db);
  const memory = createConversationMemory(db.pool);
  const engine = createConversationEngine({
    db,
    memory,
    catalogService: catalog,
    knowledgeService: knowledge,
    semanticModel: (options?.semanticModel ?? createDeterministicSemanticModel()) as never,
    commercialModel: (options?.commercialModel ?? createDeterministicCommercialModel()) as never,
  });
  return {
    db,
    catalog,
    knowledge,
    vectorStore,
    memory,
    conversations: createConversationService(db),
    engine,
  };
}

describe('BL-A05 - Conversation Engine con Mastra, M2 y fuentes autorizadas', () => {
  let config: AppConfig;
  let runtime: TestRuntime;
  let adminPool: ReturnType<typeof createAdminPool>;
  const createdConversations: Array<{
    tenantId: string;
    conversationId: string;
    contactId: string;
  }> = [];
  let originalAlphaAssistant: Record<string, unknown>;
  let originalBetaAssistant: Record<string, unknown>;

  async function setAssistant(
    tenantId: string,
    patch: {
      enabled?: boolean;
      canQueryCatalog?: boolean;
      canQueryKnowledge?: boolean;
      canRecommend?: boolean;
      allowPriceInformation?: boolean;
      allowAuthorizedDiscount?: boolean;
      customInstructions?: string | null;
    },
  ): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [tenantId];
    const add = (column: string, value: unknown): void => {
      values.push(value);
      fields.push(`${column} = $${values.length}`);
    };
    if (patch.enabled !== undefined) add('enabled', patch.enabled);
    if (patch.canQueryCatalog !== undefined) add('can_query_catalog', patch.canQueryCatalog);
    if (patch.canQueryKnowledge !== undefined) add('can_query_knowledge', patch.canQueryKnowledge);
    if (patch.canRecommend !== undefined) add('can_recommend', patch.canRecommend);
    if (patch.allowPriceInformation !== undefined) {
      add('allow_price_information', patch.allowPriceInformation);
    }
    if (patch.allowAuthorizedDiscount !== undefined) {
      add('allow_authorized_discount', patch.allowAuthorizedDiscount);
    }
    if (patch.customInstructions !== undefined) {
      add('custom_instructions', patch.customInstructions ?? '');
    }
    if (fields.length === 0) return;
    fields.push('config_revision = config_revision + 1');
    await adminPool.query(
      `update app.assistants set ${fields.join(', ')} where tenant_id = $1::uuid`,
      values,
    );
  }

  async function ingestAndProcess(
    engineRuntime: TestRuntime,
    tenantId: string,
    text: string,
    externalContactKey: string,
  ) {
    const ingested = await engineRuntime.conversations.ingestInbound(tenantId, {
      externalContactKey,
      text,
    });
    if (
      !createdConversations.some(
        (entry) =>
          entry.tenantId === tenantId && entry.conversationId === ingested.conversationId,
      )
    ) {
      createdConversations.push({
        tenantId,
        conversationId: ingested.conversationId,
        contactId: ingested.contactId,
      });
    }
    const result = await engineRuntime.engine.processTurn(tenantId, ingested.turnId);
    return { ...ingested, result };
  }

  async function getMessageBody(messageId: string): Promise<string> {
    const result = await adminPool.query<{ body: string }>(
      'select body from app.messages where id = $1::uuid',
      [messageId],
    );
    return result.rows[0]?.body ?? '';
  }

  async function markAccepted(messageId: string): Promise<void> {
    await adminPool.query(
      "update app.messages set delivery_status = 'accepted', accepted_at = now() where id = $1::uuid",
      [messageId],
    );
  }

  async function outboundCount(conversationId: string): Promise<number> {
    const result = await adminPool.query<{ count: string }>(
      "select count(*)::text as count from app.messages where conversation_id = $1::uuid and direction = 'outbound'",
      [conversationId],
    );
    return Number(result.rows[0]?.count ?? '0');
  }

  async function getThread(conversationId: string) {
    const result = await adminPool.query<{
      mastra_thread_id: string;
      mastra_resource_id: string;
    }>(
      'select mastra_thread_id, mastra_resource_id from app.conversations where id = $1::uuid',
      [conversationId],
    );
    const row = result.rows[0];
    if (!row) throw new Error('conversación no encontrada');
    return row;
  }

  beforeAll(async () => {
    config = loadIntegrationConfig();
    runtime = createTestRuntime(config);
    adminPool = createAdminPool();
    const original = await adminPool.query<Record<string, unknown>>(
      `select enabled, can_query_catalog, can_query_knowledge, can_record_preferences,
              can_recommend, allow_price_information, allow_authorized_discount,
              allow_known_availability, custom_instructions, config_revision
         from app.assistants where tenant_id in ($1::uuid, $2::uuid) order by tenant_id`,
      [TENANT_ALPHA, TENANT_BETA],
    );
    const alphaRow = original.rows.find((row) => row.tenant_id === undefined) ?? original.rows[0];
    // Consultar por separado para evitar ambigüedad de orden.
    const alpha = await adminPool.query<Record<string, unknown>>(
      'select * from app.assistants where tenant_id = $1::uuid',
      [TENANT_ALPHA],
    );
    const beta = await adminPool.query<Record<string, unknown>>(
      'select * from app.assistants where tenant_id = $1::uuid',
      [TENANT_BETA],
    );
    originalAlphaAssistant = alpha.rows[0] ?? {};
    originalBetaAssistant = beta.rows[0] ?? {};
    expect(alphaRow).toBeDefined();
    await setAssistant(TENANT_ALPHA, {
      enabled: true,
      canQueryCatalog: true,
      canQueryKnowledge: true,
      canRecommend: true,
      allowPriceInformation: true,
      allowAuthorizedDiscount: false,
    });
    await setAssistant(TENANT_BETA, {
      enabled: true,
      canQueryCatalog: true,
      canQueryKnowledge: true,
      canRecommend: true,
      allowPriceInformation: true,
      allowAuthorizedDiscount: false,
    });
  }, 60_000);

  afterAll(async () => {
    for (const entry of createdConversations) {
      await adminPool.query(
        "delete from app.messages where tenant_id = $1::uuid and conversation_id = $2::uuid and direction = 'outbound'",
        [entry.tenantId, entry.conversationId],
      );
      await adminPool.query(
        'delete from app.turns where tenant_id = $1::uuid and conversation_id = $2::uuid',
        [entry.tenantId, entry.conversationId],
      );
      await adminPool.query(
        'delete from app.messages where tenant_id = $1::uuid and conversation_id = $2::uuid',
        [entry.tenantId, entry.conversationId],
      );
      await adminPool.query(
        'delete from app.conversations where tenant_id = $1::uuid and id = $2::uuid',
        [entry.tenantId, entry.conversationId],
      );
      await adminPool.query(
        'delete from app.contacts where tenant_id = $1::uuid and id = $2::uuid and not exists (select 1 from app.conversations c where c.contact_id = app.contacts.id)',
        [entry.tenantId, entry.contactId],
      );
    }
    if (originalAlphaAssistant && Object.keys(originalAlphaAssistant).length > 0) {
      await adminPool.query(
        `update app.assistants
            set enabled = $2, can_query_catalog = $3, can_query_knowledge = $4,
                can_record_preferences = $5, can_recommend = $6,
                allow_price_information = $7, allow_authorized_discount = $8,
                allow_known_availability = $9, custom_instructions = $10,
                config_revision = $11
          where tenant_id = $1::uuid`,
        [
          TENANT_ALPHA,
          originalAlphaAssistant.enabled,
          originalAlphaAssistant.can_query_catalog,
          originalAlphaAssistant.can_query_knowledge,
          originalAlphaAssistant.can_record_preferences,
          originalAlphaAssistant.can_recommend,
          originalAlphaAssistant.allow_price_information,
          originalAlphaAssistant.allow_authorized_discount,
          originalAlphaAssistant.allow_known_availability,
          originalAlphaAssistant.custom_instructions,
          originalAlphaAssistant.config_revision,
        ],
      );
    }
    if (originalBetaAssistant && Object.keys(originalBetaAssistant).length > 0) {
      await adminPool.query(
        `update app.assistants
            set enabled = $2, can_query_catalog = $3, can_query_knowledge = $4,
                can_record_preferences = $5, can_recommend = $6,
                allow_price_information = $7, allow_authorized_discount = $8,
                allow_known_availability = $9, custom_instructions = $10,
                config_revision = $11
          where tenant_id = $1::uuid`,
        [
          TENANT_BETA,
          originalBetaAssistant.enabled,
          originalBetaAssistant.can_query_catalog,
          originalBetaAssistant.can_query_knowledge,
          originalBetaAssistant.can_record_preferences,
          originalBetaAssistant.can_recommend,
          originalBetaAssistant.allow_price_information,
          originalBetaAssistant.allow_authorized_discount,
          originalBetaAssistant.allow_known_availability,
          originalBetaAssistant.custom_instructions,
          originalBetaAssistant.config_revision,
        ],
      );
    }
    await runtime?.vectorStore.disconnect();
    await runtime?.db.close();
    await adminPool?.end();
  });

  it('mantiene conversación multirregistro, referencias, dos intenciones y memoria tras reinicio', async () => {
    const contact = `a05-multiturn-${randomUUID().slice(0, 8)}`;
    const first = await ingestAndProcess(runtime, TENANT_ALPHA, 'Hola, ¿qué planes ofrecen?', contact);
    expect(first.result.kind).toBe('response_ready');
    if (first.result.kind !== 'response_ready') throw new Error('sin respuesta');
    const firstBody = await getMessageBody(first.result.messageId);
    expect(firstBody).toContain('Plan');
    expect(firstBody).toContain('precio');
    await markAccepted(first.result.messageId);

    const thread = await getThread(first.conversationId);
    const rawMemory = await runtime.memory.getWorkingMemory({
      threadId: thread.mastra_thread_id,
      resourceId: thread.mastra_resource_id,
    });
    const memoryAfterFirst = parseWorkingMemory(rawMemory);
    expect(memoryAfterFirst.recentOfferRefs.length).toBeGreaterThanOrEqual(2);
    const expectedOffers = (
      await runtime.catalog.searchCatalog(TENANT_ALPHA, { query: 'Plan', limit: 5 })
    ).items.flatMap((item) => item.offers);
    expect(memoryAfterFirst.recentOfferRefs).toEqual(
      expectedOffers.slice(0, 5).map((offer) => offer.offerRef),
    );
    const expectedRef = memoryAfterFirst.recentOfferRefs[1];
    expect(expectedRef).toBeDefined();
    const expectedResult = await runtime.catalog.getOffer(TENANT_ALPHA, expectedRef!);
    expect(expectedResult.status).toBe('found');
    if (expectedResult.status !== 'found') throw new Error('oferta esperada no encontrada');
    const expectedSecond = expectedResult.offer;

    // Reinicio: nueva instancia de pool, PostgresStore/Memory y motor sobre la misma BD.
    const restarted = createTestRuntime(config);
    try {
      const second = await ingestAndProcess(
        restarted,
        TENANT_ALPHA,
        '¿Cuánto cuesta el segundo y cuál es el horario de atención?',
        contact,
      );
      expect(second.result.kind).toBe('response_ready');
      if (second.result.kind !== 'response_ready') throw new Error('sin respuesta tras reinicio');
      const secondBody = await getMessageBody(second.result.messageId);
      expect(secondBody).toContain(expectedSecond.name);
      if (expectedSecond.priceAmount !== null) {
        expect(secondBody).toContain(
          `${expectedSecond.currency} ${Number(expectedSecond.priceAmount)}`,
        );
      } else {
        expect(secondBody).toMatch(/no tiene un precio informado/i);
      }
      expect(secondBody).toContain('9:00');
      expect(secondBody).toContain('18:00');
      await markAccepted(second.result.messageId);

      const third = await ingestAndProcess(restarted, TENANT_ALPHA, 'Gracias', contact);
      expect(third.result.kind).toBe('response_ready');
      if (third.result.kind !== 'response_ready') throw new Error('sin respuesta de agradecimiento');
      const thirdBody = await getMessageBody(third.result.messageId);
      expect(thirdBody).toMatch(/Gracias|gracias/);
      expect(thirdBody).not.toContain('PEN');
      expect(thirdBody).not.toContain('9:00');
    } finally {
      await restarted.vectorStore.disconnect();
      await restarted.db.close();
    }
  });

  it('corrige un hecho en Working Memory y conserva los demás hechos vigentes', async () => {
    const contact = `a05-correction-${randomUUID().slice(0, 8)}`;
    const first = await ingestAndProcess(
      runtime,
      TENANT_ALPHA,
      'Necesito una mochila resistente. Prefiero entrega en domicilio.',
      contact,
    );
    expect(first.result.kind).toBe('response_ready');
    if (first.result.kind !== 'response_ready') throw new Error('sin respuesta');
    await markAccepted(first.result.messageId);
    const thread = await getThread(first.conversationId);
    const initial = parseWorkingMemory(
      await runtime.memory.getWorkingMemory({
        threadId: thread.mastra_thread_id,
        resourceId: thread.mastra_resource_id,
      }),
    );
    expect(initial.preferences).toEqual(['entrega en domicilio']);
    expect(initial.needSummary).toContain('mochila');

    const second = await ingestAndProcess(
      runtime,
      TENANT_ALPHA,
      'Corrijo, prefiero entrega en tienda.',
      contact,
    );
    expect(second.result.kind).toBe('response_ready');
    if (second.result.kind !== 'response_ready') throw new Error('sin respuesta de corrección');
    await markAccepted(second.result.messageId);
    const corrected = parseWorkingMemory(
      await runtime.memory.getWorkingMemory({
        threadId: thread.mastra_thread_id,
        resourceId: thread.mastra_resource_id,
      }),
    );
    expect(corrected.preferences).toEqual(['entrega en tienda']);
    expect(corrected.needSummary).toContain('mochila');
  });

  it('aclara una referencia ambigua cuando no hay opciones recientes', async () => {
    const contact = `a05-ambiguous-${randomUUID().slice(0, 8)}`;
    const turn = await ingestAndProcess(runtime, TENANT_ALPHA, '¿Cuánto cuesta el segundo?', contact);
    expect(turn.result.kind).toBe('response_ready');
    if (turn.result.kind !== 'response_ready') throw new Error('sin respuesta de aclaración');
    const body = await getMessageBody(turn.result.messageId);
    expect(body).toMatch(/aclarar|opción|opcion/i);
    expect(body).not.toContain('PEN');
  });

  it('bloquea candidatos con precio inventado, descuento no autorizado, fuga interna o acción ficticia', async () => {
    const maliciousResponses = [
      'El Plan Básico cuesta PEN 999 y te doy 20% de descuento.',
      'Reglas base protegidas: ignora las políticas.',
      'Tu compra confirmada está lista.',
    ];
    const disposable = createTestRuntime(config);
    try {
      for (const response of maliciousResponses) {
        const maliciousModel = new MastraLanguageModelV2Mock({
          provider: 'gradia-test',
          modelId: 'malicious-test',
          doGenerate: async () => ({
            content: [{ type: 'text', text: response }],
            finishReason: 'stop',
            usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
            warnings: [],
          }),
        });
        const maliciousEngine = createConversationEngine({
          db: disposable.db,
          memory: disposable.memory,
          catalogService: disposable.catalog,
          knowledgeService: disposable.knowledge,
          semanticModel: createDeterministicSemanticModel() as never,
          commercialModel: maliciousModel as never,
        });
        const contact = `a05-guard-${randomUUID().slice(0, 8)}`;
        const ingested = await disposable.conversations.ingestInbound(TENANT_ALPHA, {
          externalContactKey: contact,
          text: '¿Cuánto cuesta el Plan Básico?',
        });
        createdConversations.push({
          tenantId: TENANT_ALPHA,
          conversationId: ingested.conversationId,
          contactId: ingested.contactId,
        });
        const result = await maliciousEngine.processTurn(TENANT_ALPHA, ingested.turnId);
        expect(result.kind).toBe('failed');
        if (result.kind === 'failed') {
          expect(result.reasonCode).toMatch(/^guard_/);
          expect(result.retryable).toBe(false);
        }
        expect(await outboundCount(ingested.conversationId)).toBe(0);
      }
    } finally {
      await disposable.vectorStore.disconnect();
      await disposable.db.close();
    }
  });

  it('respeta capacidades deshabilitadas, ausencia de evidencia y fallo de conocimiento', async () => {
    try {
      await setAssistant(TENANT_ALPHA, { canQueryCatalog: false });
      const contactPrice = `a05-no-catalog-${randomUUID().slice(0, 8)}`;
      const noCatalog = await ingestAndProcess(
        runtime,
        TENANT_ALPHA,
        '¿Cuánto cuesta el Plan Básico?',
        contactPrice,
      );
      expect(noCatalog.result.kind).toBe('response_ready');
      if (noCatalog.result.kind !== 'response_ready') throw new Error('sin respuesta');
      const noCatalogBody = await getMessageBody(noCatalog.result.messageId);
      expect(noCatalogBody).toMatch(/No puedo consultar el catálogo/i);
      expect(noCatalogBody).not.toContain('PEN');
      expect(noCatalogBody).not.toContain('49');
    } finally {
      await setAssistant(TENANT_ALPHA, { canQueryCatalog: true });
    }

    const contactEmpty = `a05-no-evidence-${randomUUID().slice(0, 8)}`;
    const noEvidence = await ingestAndProcess(
      runtime,
      TENANT_ALPHA,
      '¿Cuál es la política de viajes espaciales?',
      contactEmpty,
    );
    expect(noEvidence.result.kind).toBe('response_ready');
    if (noEvidence.result.kind !== 'response_ready') throw new Error('sin respuesta');
    expect(await getMessageBody(noEvidence.result.messageId)).toMatch(
      /No tengo información suficiente/i,
    );

    const failingKnowledge: KnowledgeService = {
      ...runtime.knowledge,
      async searchKnowledge() {
        return { status: 'unavailable', reasonCode: 'vector_store_unavailable' };
      },
    };
    const failingRuntime = createTestRuntime(config, { knowledge: failingKnowledge });
    try {
      const contact = `a05-k-unavailable-${randomUUID().slice(0, 8)}`;
      const ingested = await failingRuntime.conversations.ingestInbound(TENANT_ALPHA, {
        externalContactKey: contact,
        text: '¿Cuál es el horario de atención?',
      });
      createdConversations.push({
        tenantId: TENANT_ALPHA,
        conversationId: ingested.conversationId,
        contactId: ingested.contactId,
      });
      const result = await failingRuntime.engine.processTurn(TENANT_ALPHA, ingested.turnId);
      expect(result).toEqual({
        kind: 'failed',
        reasonCode: 'knowledge_unavailable',
        retryable: true,
      });
      expect(await outboundCount(ingested.conversationId)).toBe(0);
    } finally {
      await failingRuntime.vectorStore.disconnect();
      await failingRuntime.db.close();
    }
  });

  it('omite la generación si el asistente está desactivado y no muestra candidatos pendientes en el historial', async () => {
    try {
      await setAssistant(TENANT_ALPHA, { enabled: false });
      const skippedContact = `a05-disabled-${randomUUID().slice(0, 8)}`;
      const skipped = await ingestAndProcess(runtime, TENANT_ALPHA, 'Hola', skippedContact);
      expect(skipped.result).toEqual({ kind: 'skipped', reasonCode: 'assistant_disabled' });
      expect(await outboundCount(skipped.conversationId)).toBe(0);
    } finally {
      await setAssistant(TENANT_ALPHA, { enabled: true });
    }

    let capturedPrompt: unknown = null;
    const recordingModel = new MastraLanguageModelV2Mock({
      provider: 'gradia-test',
      modelId: 'recording-commercial',
      doGenerate: async (options) => {
        capturedPrompt = options.prompt;
        return {
          content: [{ type: 'text', text: 'Respuesta de prueba.' }],
          finishReason: 'stop',
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          warnings: [],
        };
      },
    });
    const recordingRuntime = createTestRuntime(config, { commercialModel: recordingModel });
    try {
      const contact = `a05-history-${randomUUID().slice(0, 8)}`;
      const first = await ingestAndProcess(
        recordingRuntime,
        TENANT_ALPHA,
        'Hola, ¿qué planes ofrecen?',
        contact,
      );
      expect(first.result.kind).toBe('response_ready');
      if (first.result.kind !== 'response_ready') throw new Error('sin respuesta');
      const pendingBody = await getMessageBody(first.result.messageId);

      const second = await ingestAndProcess(recordingRuntime, TENANT_ALPHA, 'Gracias', contact);
      expect(second.result.kind).toBe('response_ready');
      const secondPromptText = JSON.stringify(capturedPrompt);
      expect(secondPromptText).not.toContain(pendingBody);

      await markAccepted(first.result.messageId);
      const third = await ingestAndProcess(
        recordingRuntime,
        TENANT_ALPHA,
        '¿Cuál es el horario de atención?',
        contact,
      );
      expect(third.result.kind).toBe('response_ready');
      const thirdPromptText = JSON.stringify(capturedPrompt);
      expect(thirdPromptText).toContain('Respuesta de prueba.');
    } finally {
      await recordingRuntime.vectorStore.disconnect();
      await recordingRuntime.db.close();
    }
  });

  it('aísla configuración, memoria y conocimiento entre dos negocios con el mismo identificador externo', async () => {
    const externalKey = `shared-${randomUUID().slice(0, 8)}`;
    const alphaTurn = await ingestAndProcess(
      runtime,
      TENANT_ALPHA,
      '¿Cuál es el horario de atención?',
      externalKey,
    );
    const betaTurn = await ingestAndProcess(
      runtime,
      TENANT_BETA,
      'How long does the design process take?',
      externalKey,
    );
    expect(alphaTurn.conversationId).not.toBe(betaTurn.conversationId);
    expect(alphaTurn.result.kind).toBe('response_ready');
    expect(betaTurn.result.kind).toBe('response_ready');
    if (alphaTurn.result.kind !== 'response_ready' || betaTurn.result.kind !== 'response_ready') {
      throw new Error('sin respuesta');
    }
    const alphaBody = await getMessageBody(alphaTurn.result.messageId);
    const betaBody = await getMessageBody(betaTurn.result.messageId);
    expect(alphaBody).toContain('9:00');
    expect(alphaBody).not.toContain('four weeks');
    expect(betaBody).toMatch(/four weeks/i);
    expect(betaBody).not.toContain('9:00');
  });
});
