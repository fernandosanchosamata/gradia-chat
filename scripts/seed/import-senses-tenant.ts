import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import { loadConfig } from '../../apps/backend/src/config/config.js';
import { PostgresDatabase } from '../../apps/backend/src/infrastructure/postgres/database.js';
import { createKnowledgeService } from '../../apps/backend/src/modules/knowledge/knowledge-service.js';
import { createPgVectorKnowledgeStore } from '../../apps/backend/src/modules/knowledge/knowledge-vector-store.js';
import { createOpenRouterEmbeddings } from '../../apps/backend/src/modules/knowledge/openrouter-embeddings.js';
import { createLlmBudgetService } from '../../apps/backend/src/modules/tracing/llm-budget.js';
import { encodeCatalogOfferRef } from '../../apps/backend/src/modules/catalog/catalog-contracts.js';

const TENANT_ID = '33333333-3333-4333-8333-333333333333';
const ASSISTANT_ID = 'a3333333-3333-4333-8333-333333333333';
const CONNECTION_ID = 'c3333333-3333-4333-8333-333333333333';
const ADMIN_EMAIL = 'admin.senses@gradia.test';
const ZERNIO_ACCOUNT_ID = '6ad0e26189d4b73baaf2fdcb';
const AUTHORIZED_PHONE_E164 = '+51924332770';

interface D1Offer {
  id: string;
  name: string;
  category: string;
  description: string;
  modality: string;
  sessions: number | null;
  includes_report: number;
  price_minor: number | null;
  advance_minor: number | null;
  terms: string;
  active: number;
  valid_until: number | null;
  audiences: string;
  age_min: number | null;
  age_max: number | null;
}

interface D1Doc {
  id: string;
  title: string;
  content: string;
}

interface D1Setting {
  key: string;
  value: string;
}

function stableUuid(seed: string): string {
  const hex = createHash('sha256').update(seed, 'utf8').digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function moneyFromMinor(minor: number | null): string | null {
  if (minor === null || minor === undefined) return null;
  return (minor / 100).toFixed(4);
}

function moneyLabel(minor: number | null): string | null {
  if (minor === null || minor === undefined) return null;
  return `S/ ${(minor / 100).toFixed(2)}`;
}

function offerConditions(offer: D1Offer): string {
  const parts: string[] = [];
  const terms = offer.terms.trim();
  if (terms) parts.push(terms);
  if (offer.modality.trim()) parts.push(`Modalidad: ${offer.modality.trim()}`);
  if (offer.sessions !== null) parts.push(`Sesiones: ${offer.sessions}`);
  if (offer.advance_minor !== null) parts.push(`Adelanto: ${moneyLabel(offer.advance_minor)}`);
  if (offer.includes_report === 1) parts.push('Incluye informe');
  if (offer.audiences.trim()) parts.push(`Dirigido a: ${offer.audiences.trim()}`);
  if (offer.age_min !== null || offer.age_max !== null) {
    parts.push(`Edad: ${offer.age_min ?? 'sin mínimo'}-${offer.age_max ?? 'sin máximo'}`);
  }
  return parts.join('. ');
}

function variantDescription(offer: D1Offer): string {
  const conditions = offerConditions(offer);
  return [offer.description.trim(), conditions].filter(Boolean).join(' ');
}

const SENSES_INTERNAL_CATEGORIES = new Set(['Junior', 'Senior', 'Máster']);

export function buildCatalogPlan(offers: D1Offer[]) {
  const active = offers.filter((offer) => offer.active === 1);
  const groups = new Map<string, D1Offer[]>();
  for (const offer of active) {
    const list = groups.get(offer.name) ?? [];
    list.push(offer);
    groups.set(offer.name, list);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, group]) => {
    const withCategory = group.filter((offer) => offer.category.trim() !== '');
    const hasVariants = withCategory.length > 0;
    const item = {
      id: stableUuid(`senses:item:${name}`),
      name,
      description: hasVariants ? '' : (group[0]?.description.trim() ?? ''),
      commercialConditions: hasVariants ? '' : offerConditions(group[0]!),
      priceAmount: hasVariants ? null : moneyFromMinor(group[0]?.price_minor ?? null),
      variants: hasVariants ? withCategory.map((offer) => {
        const category = offer.category.trim();
        const internalCategory = SENSES_INTERNAL_CATEGORIES.has(category);
        return {
          id: stableUuid(`senses:variant:${name}:${category}`),
          name: category,
          publicLabel: internalCategory ? name : `${name} ${category}`,
          description: offer.description.trim(),
          commercialConditions: offerConditions(offer),
          priceAmount: moneyFromMinor(offer.price_minor),
          visibility: internalCategory ? 'internal' : 'public',
          isDefault: category === 'Senior',
        };
      }) : [],
    };
    return item;
  });
}

const SENSES_COMMERCIAL_GUIDANCE = 'Objetivo comercial: cuando la persona pida ayuda o no indique un servicio concreto, recomienda y facilita la contratación de una consulta psicológica inicial. Identifica primero, con una sola pregunta útil si hace falta, si es primera atención, continuidad con Senses o atención previa externa. Recoge solo lo necesario para orientar comercialmente; no hagas entrevista clínica ni diagnóstico. Explica el servicio antes de mencionar el precio, comparte precio y condiciones del catálogo y haz una invitación natural a continuar. Respeta si pide un servicio específico, si prefiere pensarlo o si hay una señal de seguridad. No prometas pagos, comprobantes, tickets ni confirmación de citas.';
const SENSES_DEFAULT_OFFER_REF = encodeCatalogOfferRef({
  type: 'variant',
  id: stableUuid('senses:variant:Consulta o sesión regular:Senior'),
});

function adaptAssistant(settings: Map<string, string>) {
  const businessName = settings.get('business_name')?.trim() || 'Senses psicólogos';
  const businessContext = settings.get('business_context')?.trim() || '';
  const originalCustom = settings.get('custom_instructions')?.trim() || '';
  const custom = `${originalCustom}\n\n${SENSES_COMMERCIAL_GUIDANCE}`.trim();
  return {
    name: 'Asistente Senses',
    language: 'es',
    businessName,
    businessDescription: businessContext,
    businessActivity: 'Centro de atención psicológica',
    businessGoal: 'Recomendar y facilitar la contratación de una consulta psicológica inicial cuando el cliente no solicite un servicio específico, identificando si es primera atención, continuidad con Senses o atención previa externa, sin entrevistas clínicas prolongadas ni prometer operaciones no implementadas.',
    defaultOfferRef: SENSES_DEFAULT_OFFER_REF,
    tone: 'cercano',
    formality: 'informal',
    responseLength: 'breve',
    useEmojis: true,
    customInstructions: custom.slice(0, 2000),
    canQueryCatalog: true,
    canQueryKnowledge: true,
    canRecordPreferences: true,
    canRecommend: true,
    allowPriceInformation: true,
    allowAuthorizedDiscount: false,
    allowKnownAvailability: false,
    handoffOnPurchaseIntent: false,
    handoffOnUnauthorizedDiscount: false,
    handoffOnUnknownInformation: false,
    priceObjectionAlternative: true,
    conversationDebounce: { windowMs: 5000, maxWaitMs: 20000 },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const skipIndex = args.includes('--skip-index');
  const skipAuth = args.includes('--skip-auth');
  const envFile = args.find((arg) => arg.startsWith('--env='))?.slice(6) ?? '.env.local';
  const inputDir = resolve(args.find((arg) => arg.startsWith('--input='))?.slice(8) ?? '.tmp/senses-import');
  process.loadEnvFile(envFile);

  const offers: D1Offer[] = JSON.parse(readFileSync(resolve(inputDir, 'offers.json'), 'utf8'));
  const documents: D1Doc[] = JSON.parse(readFileSync(resolve(inputDir, 'kb_docs.json'), 'utf8'));
  const settingsRows: D1Setting[] = JSON.parse(readFileSync(resolve(inputDir, 'settings.json'), 'utf8'));
  const settings = new Map(settingsRows.map((row) => [row.key, row.value]));

  const catalogPlan = buildCatalogPlan(offers);
  const assistant = adaptAssistant(settings);
  const activeOfferCount = offers.filter((offer) => offer.active === 1).length;
  const variantCount = catalogPlan.reduce((sum, item) => sum + item.variants.length, 0);

  const summary = {
    mode: apply ? 'apply' : 'dry-run',
    envFile,
    tenantId: TENANT_ID,
    activeOffers: activeOfferCount,
    catalogItems: catalogPlan.length,
    variants: variantCount,
    documents: documents.length,
    documentChars: documents.reduce((sum, doc) => sum + doc.content.length, 0),
    assistant: {
      name: assistant.name,
      businessName: assistant.businessName,
      customInstructionsChars: assistant.customInstructions.length,
      defaultOfferRef: assistant.defaultOfferRef,
      capabilities: {
        catalog: assistant.canQueryCatalog,
        knowledge: assistant.canQueryKnowledge,
        preferences: assistant.canRecordPreferences,
        recommend: assistant.canRecommend,
      },
      policies: {
        priceInformation: assistant.allowPriceInformation,
        authorizedDiscount: assistant.allowAuthorizedDiscount,
        knownAvailability: assistant.allowKnownAvailability,
        priceObjectionAlternative: assistant.priceObjectionAlternative,
        conversationDebounce: assistant.conversationDebounce,
      },
    },
    connection: {
      provider: 'zernio',
      accountId: ZERNIO_ACCOUNT_ID,
      phoneE164: AUTHORIZED_PHONE_E164,
      credentialRef: 'env:ZERNIO_API_KEY',
      status: 'disabled',
    },
  };
  if (!apply) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  const ca = process.env.MIGRATION_DATABASE_CA_PATH
    ? readFileSync(process.env.MIGRATION_DATABASE_CA_PATH, 'utf8') : undefined;
  const admin = new pg.Client({
    connectionString: process.env.MIGRATION_DATABASE_URL,
    ssl: process.env.MIGRATION_DATABASE_SSL === 'disable' ? false
      : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
    connectionTimeoutMillis: 15000,
    application_name: 'gradia-senses-import',
  });
  await admin.connect();
  const runtimeConfig = loadConfig({
    ...process.env,
    NODE_ENV: 'development',
    CORS_ALLOWED_ORIGINS: process.env.CORS_ALLOWED_ORIGINS || 'http://127.0.0.1:5173',
  });
  const runtimeDb = new PostgresDatabase(runtimeConfig.database);
  const vectorStore = createPgVectorKnowledgeStore(runtimeConfig.database);
  try {
    await admin.query('begin');
    await admin.query(
      `insert into app.tenants (id, name, status)
       values ($1::uuid, 'Senses Psicólogos', 'active')
       on conflict (id) do update set name = excluded.name, status = 'active'`,
      [TENANT_ID],
    );
    await admin.query(
      `insert into app.assistants (
         id, tenant_id, name, language, business_name, business_description,
         business_activity, business_goal, tone, formality, response_length, use_emojis,
         default_offer_ref, custom_instructions, can_query_catalog, can_query_knowledge,
         can_record_preferences, can_recommend, allow_price_information, allow_authorized_discount,
         allow_known_availability, handoff_on_purchase_intent, handoff_on_unauthorized_discount,
         handoff_on_unknown_information, price_objection_alternative,
         inbound_debounce_window_ms, inbound_debounce_max_wait_ms, enabled
       ) values (
         $1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $24, $13,
         $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $25, $26, $27, false
       )
       on conflict (tenant_id) do update set
         name = excluded.name, language = excluded.language,
         business_name = excluded.business_name, business_description = excluded.business_description,
         business_activity = excluded.business_activity, business_goal = excluded.business_goal,
         default_offer_ref = excluded.default_offer_ref,
         tone = excluded.tone, formality = excluded.formality,
         response_length = excluded.response_length, use_emojis = excluded.use_emojis,
         custom_instructions = excluded.custom_instructions,
         can_query_catalog = excluded.can_query_catalog,
         can_query_knowledge = excluded.can_query_knowledge,
         can_record_preferences = excluded.can_record_preferences,
         can_recommend = excluded.can_recommend,
         allow_price_information = excluded.allow_price_information,
         allow_authorized_discount = excluded.allow_authorized_discount,
         allow_known_availability = excluded.allow_known_availability,
         handoff_on_purchase_intent = excluded.handoff_on_purchase_intent,
         handoff_on_unauthorized_discount = excluded.handoff_on_unauthorized_discount,
         handoff_on_unknown_information = excluded.handoff_on_unknown_information,
         price_objection_alternative = excluded.price_objection_alternative,
         inbound_debounce_window_ms = excluded.inbound_debounce_window_ms,
         inbound_debounce_max_wait_ms = excluded.inbound_debounce_max_wait_ms,
         config_revision = app.assistants.config_revision + 1`,
      [
        ASSISTANT_ID, TENANT_ID, assistant.name, assistant.language, assistant.businessName,
        assistant.businessDescription, assistant.businessActivity, assistant.businessGoal,
        assistant.tone, assistant.formality, assistant.responseLength, assistant.useEmojis,
        assistant.customInstructions, assistant.canQueryCatalog, assistant.canQueryKnowledge,
        assistant.canRecordPreferences, assistant.canRecommend, assistant.allowPriceInformation,
        assistant.allowAuthorizedDiscount, assistant.allowKnownAvailability,
        assistant.handoffOnPurchaseIntent, assistant.handoffOnUnauthorizedDiscount,
        assistant.handoffOnUnknownInformation, assistant.defaultOfferRef,
        assistant.priceObjectionAlternative,
        assistant.conversationDebounce.windowMs,
        assistant.conversationDebounce.maxWaitMs,
      ],
    );
    await admin.query(
      `insert into app.channel_connections (
         id, tenant_id, assistant_id, channel, provider, external_connection_key,
         external_account_id, phone_e164, credential_ref, status
       ) values ($1::uuid, $2::uuid, $3::uuid, 'whatsapp', 'zernio', $4, $5, $6, 'env:ZERNIO_API_KEY', 'disabled')
       on conflict (tenant_id) do update set
         external_connection_key = excluded.external_connection_key,
         external_account_id = excluded.external_account_id,
         phone_e164 = excluded.phone_e164,
         credential_ref = excluded.credential_ref,
         config_revision = app.channel_connections.config_revision + 1`,
      [CONNECTION_ID, TENANT_ID, ASSISTANT_ID, `zernio-${ZERNIO_ACCOUNT_ID}`, ZERNIO_ACCOUNT_ID, AUTHORIZED_PHONE_E164],
    );

    for (const item of catalogPlan) {
      await admin.query(
        `insert into app.catalog_items (
           id, tenant_id, kind, name, description, price_amount, currency,
           commercial_conditions, active, visibility
         ) values ($1::uuid, $2::uuid, 'service', $3, $4, $5::numeric, 'PEN', $6, true, 'public')
         on conflict (tenant_id, id) do update set
           kind = 'service', name = excluded.name, description = excluded.description,
           price_amount = excluded.price_amount, currency = excluded.currency,
           commercial_conditions = excluded.commercial_conditions,
           active = true, visibility = 'public'`,
        [item.id, TENANT_ID, item.name, item.description, item.priceAmount, item.commercialConditions],
      );
      for (const variant of item.variants) {
        await admin.query(
          `insert into app.catalog_variants (
             id, tenant_id, item_id, name, public_label, description, commercial_conditions,
             price_amount, active, visibility, is_default
           ) values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8::numeric, true, $9, $10)
           on conflict (tenant_id, item_id, id) do update set
             name = excluded.name, public_label = excluded.public_label,
             description = excluded.description,
             commercial_conditions = excluded.commercial_conditions,
             price_amount = excluded.price_amount,
             active = true, visibility = excluded.visibility, is_default = excluded.is_default`,
          [
            variant.id, TENANT_ID, item.id, variant.name, variant.publicLabel, variant.description,
            variant.commercialConditions, variant.priceAmount, variant.visibility, variant.isDefault,
          ],
        );
      }
    }

    if (!skipAuth) {
      const email = ADMIN_EMAIL;
      const existing = await admin.query<{ id: string }>('select id from auth.users where email = $1', [email]);
      let userId = existing.rows[0]?.id;
      if (!userId) {
        const password = process.env.SEED_SYNTHETIC_PASSWORD;
        if (!password || password.length < 24) throw new Error('SEED_SYNTHETIC_PASSWORD requerido');
        const supabase = createClient(
          String(process.env.SUPABASE_URL),
          String(process.env.SUPABASE_SERVICE_ROLE_KEY),
          { auth: { persistSession: false, autoRefreshToken: false } },
        );
        const created = await supabase.auth.admin.createUser({
          email, password, email_confirm: true,
        });
        if (created.error || !created.data.user) throw new Error('no_se_pudo_crear_admin_senses');
        userId = created.data.user.id;
      }
      await admin.query(
        `insert into app.tenant_members (tenant_id, user_id, role, status)
         values ($1::uuid, $2::uuid, 'admin', 'active')
         on conflict (user_id) do update set tenant_id = excluded.tenant_id, role = 'admin', status = 'active'`,
        [TENANT_ID, userId],
      );
    }
    await admin.query('commit');

    // Documentos e indexación mediante el servicio de dominio (no SQL paralelo).
    const embeddingKey = process.env.OPENROUTER_API_KEY || process.env.LLM_API_KEY;
    const budgetMax = Number(process.env.LLM_BUDGET_MAX_USD || '1');
    const budget = createLlmBudgetService(runtimeDb, {
      budgetKey: 'staging-s0', maxUsd: budgetMax, chatReserveUsd: 0.01, embeddingReserveUsd: 0.001,
    });
    const embeddingProvider = skipIndex
      ? undefined
      : createOpenRouterEmbeddings({
          apiKey: embeddingKey || '',
          reserve: async () => { if (!await budget.reserveEmbedding()) throw new Error('llm_budget_exhausted'); },
          record: async (usage) => { await budget.settleEmbedding(usage.cost); },
        });
    if (!skipIndex && !embeddingProvider) throw new Error('openrouter_api_key_missing');
    const knowledge = createKnowledgeService({
      db: runtimeDb,
      vectorStore,
      embeddingProvider: embeddingProvider ?? createOpenRouterEmbeddings({
        apiKey: 'unused-import-only', reserve: () => undefined, record: () => undefined,
      }),
    });
    const existingDocs = await runtimeDb.withTenant(TENANT_ID, async (client) =>
      (await client.query<{ id: string; title: string; content: string; index_status: string }>(
        'select id, title, content, index_status from app.knowledge_documents order by title',
      )).rows,
    );
    const byTitle = new Map(existingDocs.map((doc) => [doc.title, doc]));
    for (const doc of documents) {
      const existing = byTitle.get(doc.title);
      if (!existing) {
        await knowledge.createDocument(TENANT_ID, {
          title: doc.title,
          content: doc.content,
          active: true,
        });
      } else if (existing.content !== doc.content) {
        await knowledge.updateDocument(TENANT_ID, existing.id, {
          title: doc.title,
          content: doc.content,
          active: true,
        });
      } else if (existing.index_status === 'failed') {
        await knowledge.setDocumentActive(TENANT_ID, existing.id, false);
        await knowledge.setDocumentActive(TENANT_ID, existing.id, true);
      }
    }
    let indexed: unknown[] = [];
    if (!skipIndex) {
      indexed = await knowledge.processPendingIndexJobs(TENANT_ID, 'senses-import');
    }
    const documentsState = await runtimeDb.withTenant(TENANT_ID, async (client) =>
      (await client.query(
        `select title, active, index_status, content_revision, indexed_revision
           from app.knowledge_documents order by title`,
      )).rows,
    );
    const integrity = await admin.query(
      `select
         (select count(*)::int from app.catalog_items where tenant_id=$1 and active and visibility='public') as items,
         (select count(*)::int from app.catalog_variants where tenant_id=$1 and active and visibility='public') as variants,
         (select count(*)::int from app.knowledge_documents where tenant_id=$1 and active) as docs,
         (select count(*)::int from app.knowledge_documents where tenant_id=$1 and active and index_status='ready') as ready_docs`,
      [TENANT_ID],
    );
    console.log(JSON.stringify({
      ...summary,
      integrity: integrity.rows[0],
      indexedJobs: indexed.length,
      documentsState,
    }, null, 2));
  } catch (error) {
    try { await admin.query('rollback'); } catch { /* ignore */ }
    throw error;
  } finally {
    await Promise.all([vectorStore.disconnect(), runtimeDb.close(), admin.end()]);
  }
}

const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('import-senses-tenant.ts');
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'import_failed');
    process.exitCode = 1;
  });
}
