import type pg from 'pg';
import type { AssistantConfigUpdate } from './assistant-schema.js';

export interface AssistantProfile {
  id: string;
  tenantId: string;
  name: string;
  language: string;
  businessName: string | null;
  businessDescription: string | null;
  businessActivity: string | null;
  businessGoal: string | null;
  defaultOfferRef?: string | null;
  tone: string;
  formality: string;
  responseLength: string;
  useEmojis: boolean;
  customInstructions: string;
  enabled: boolean;
  configRevision: string;
  activationEpoch: string;
  canQueryCatalog: boolean;
  canQueryKnowledge: boolean;
  canRecordPreferences: boolean;
  canRecommend: boolean;
  allowPriceInformation: boolean;
  allowAuthorizedDiscount: boolean;
  discountResponse?: AssistantConfigUpdate['policies']['discountResponse'];
  allowKnownAvailability: boolean;
  handoffOnPurchaseIntent: boolean;
  handoffOnUnauthorizedDiscount: boolean;
  handoffOnUnknownInformation: boolean;
  priceObjectionAlternative?: boolean;
  conversationDebounce?: {
    windowMs: number;
    maxWaitMs: number;
  };
  createdAt: string;
  updatedAt: string;
}

interface AssistantRow {
  id: string;
  tenant_id: string;
  name: string;
  language: string;
  business_name: string | null;
  business_description: string | null;
  business_activity: string | null;
  business_goal: string | null;
  default_offer_ref: string | null;
  tone: string;
  formality: string;
  response_length: string;
  use_emojis: boolean;
  custom_instructions: string;
  enabled: boolean;
  config_revision: string;
  activation_epoch: string;
  can_query_catalog: boolean;
  can_query_knowledge: boolean;
  can_record_preferences: boolean;
  can_recommend: boolean;
  allow_price_information: boolean;
  allow_authorized_discount: boolean;
  discount_response: NonNullable<AssistantProfile['discountResponse']>;
  allow_known_availability: boolean;
  handoff_on_purchase_intent: boolean;
  handoff_on_unauthorized_discount: boolean;
  handoff_on_unknown_information: boolean;
  price_objection_alternative: boolean;
  inbound_debounce_window_ms: number;
  inbound_debounce_max_wait_ms: number;
  created_at: Date;
  updated_at: Date;
}

const ASSISTANT_COLUMNS = `id, tenant_id, name, language, business_name, business_description,
  business_activity, business_goal, default_offer_ref, tone, formality, response_length, use_emojis,
  custom_instructions, enabled, config_revision, activation_epoch, can_query_catalog,
  can_query_knowledge, can_record_preferences, can_recommend, allow_price_information,
  allow_authorized_discount, discount_response, allow_known_availability, handoff_on_purchase_intent,
  handoff_on_unauthorized_discount, handoff_on_unknown_information, price_objection_alternative,
  inbound_debounce_window_ms, inbound_debounce_max_wait_ms, created_at, updated_at`;

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapAssistantRow(row: AssistantRow): AssistantProfile {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    language: row.language,
    businessName: row.business_name,
    businessDescription: row.business_description,
    businessActivity: row.business_activity,
    businessGoal: row.business_goal,
    defaultOfferRef: row.default_offer_ref,
    tone: row.tone,
    formality: row.formality,
    responseLength: row.response_length,
    useEmojis: row.use_emojis,
    customInstructions: row.custom_instructions,
    enabled: row.enabled,
    configRevision: String(row.config_revision),
    activationEpoch: String(row.activation_epoch),
    canQueryCatalog: row.can_query_catalog,
    canQueryKnowledge: row.can_query_knowledge,
    canRecordPreferences: row.can_record_preferences,
    canRecommend: row.can_recommend,
    allowPriceInformation: row.allow_price_information,
    allowAuthorizedDiscount: row.allow_authorized_discount,
    discountResponse: row.discount_response,
    allowKnownAvailability: row.allow_known_availability,
    handoffOnPurchaseIntent: row.handoff_on_purchase_intent,
    handoffOnUnauthorizedDiscount: row.handoff_on_unauthorized_discount,
    handoffOnUnknownInformation: row.handoff_on_unknown_information,
    priceObjectionAlternative: row.price_objection_alternative,
    conversationDebounce: {
      windowMs: Number(row.inbound_debounce_window_ms ?? 0),
      maxWaitMs: Number(row.inbound_debounce_max_wait_ms ?? 0),
    },
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function getAssistantForTenant(
  client: pg.PoolClient,
  tenantId: string,
): Promise<AssistantProfile | null> {
  const result = await client.query<AssistantRow>(
    `select ${ASSISTANT_COLUMNS}
       from app.assistants
      where tenant_id = $1::uuid`,
    [tenantId],
  );
  const row = result.rows[0];
  return row ? mapAssistantRow(row) : null;
}

export async function updateAssistantConfigRecord(
  client: pg.PoolClient,
  tenantId: string,
  input: AssistantConfigUpdate,
): Promise<AssistantProfile | null> {
  const result = await client.query<AssistantRow>(
    `update app.assistants
        set name = $2,
            language = $3,
            business_name = $4,
            business_description = $5,
            business_activity = $6,
            business_goal = $7,
            tone = $8,
            formality = $9,
            response_length = $10,
            use_emojis = $11,
            custom_instructions = $12,
            can_query_catalog = $13,
            can_query_knowledge = $14,
            can_record_preferences = $15,
            can_recommend = $16,
            allow_price_information = $17,
            allow_authorized_discount = $18,
            allow_known_availability = $19,
            handoff_on_purchase_intent = $20,
            handoff_on_unauthorized_discount = $21,
            handoff_on_unknown_information = $22,
            discount_response = coalesce($23, discount_response),
            default_offer_ref = case when $24::boolean then $25::text else default_offer_ref end,
            price_objection_alternative = coalesce($26::boolean, price_objection_alternative),
            inbound_debounce_window_ms = coalesce($27::int, inbound_debounce_window_ms),
            inbound_debounce_max_wait_ms = coalesce($28::int, inbound_debounce_max_wait_ms),
            config_revision = config_revision + 1
      where tenant_id = $1::uuid
      returning ${ASSISTANT_COLUMNS}`,
    [
      tenantId,
      input.identity.name,
      input.identity.language,
      input.business.name,
      input.business.description,
      input.business.activity,
      input.business.goal,
      input.communication.tone,
      input.communication.formality,
      input.communication.responseLength,
      input.communication.useEmojis,
      input.customInstructions,
      input.capabilities.queryCatalog,
      input.capabilities.queryKnowledge,
      input.capabilities.recordPreferences,
      input.capabilities.recommendAlternatives,
      input.policies.priceInformation,
      input.policies.authorizedDiscount,
      input.policies.knownAvailability,
      input.policies.handoffOnPurchaseIntent,
      input.policies.handoffOnUnauthorizedDiscount,
      input.policies.handoffOnUnknownInformation,
      input.policies.discountResponse ?? null,
      input.business.defaultOfferRef !== undefined,
      input.business.defaultOfferRef ?? null,
      input.policies.priceObjectionAlternative ?? null,
      input.conversationDebounce?.windowMs ?? null,
      input.conversationDebounce?.maxWaitMs ?? null,
    ],
  );
  const row = result.rows[0];
  return row ? mapAssistantRow(row) : null;
}

export async function updateAssistantActivationRecord(
  client: pg.PoolClient,
  tenantId: string,
  enabled: boolean,
): Promise<AssistantProfile | null> {
  const result = await client.query<AssistantRow>(
    `update app.assistants
        set enabled = $2,
            activation_epoch = activation_epoch + case when enabled is distinct from $2 then 1 else 0 end,
            config_revision = config_revision + case when enabled is distinct from $2 then 1 else 0 end
      where tenant_id = $1::uuid
      returning ${ASSISTANT_COLUMNS}`,
    [tenantId, enabled],
  );
  const row = result.rows[0];
  return row ? mapAssistantRow(row) : null;
}
