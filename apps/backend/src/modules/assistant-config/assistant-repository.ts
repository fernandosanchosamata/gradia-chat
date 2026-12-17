import type pg from 'pg';

export interface AssistantProfile {
  id: string;
  tenantId: string;
  name: string;
  language: string;
  businessName: string | null;
  businessDescription: string | null;
  businessActivity: string | null;
  businessGoal: string | null;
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
  allowKnownAvailability: boolean;
  handoffOnPurchaseIntent: boolean;
  handoffOnUnauthorizedDiscount: boolean;
  handoffOnUnknownInformation: boolean;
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
  allow_known_availability: boolean;
  handoff_on_purchase_intent: boolean;
  handoff_on_unauthorized_discount: boolean;
  handoff_on_unknown_information: boolean;
  created_at: Date;
  updated_at: Date;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function getAssistantForTenant(
  client: pg.PoolClient,
  tenantId: string,
): Promise<AssistantProfile | null> {
  const result = await client.query<AssistantRow>(
    `select id, tenant_id, name, language, business_name, business_description,
            business_activity, business_goal, tone, formality, response_length,
            use_emojis, custom_instructions, enabled, config_revision, activation_epoch,
            can_query_catalog, can_query_knowledge, can_record_preferences, can_recommend,
            allow_price_information, allow_authorized_discount, allow_known_availability,
            handoff_on_purchase_intent, handoff_on_unauthorized_discount,
            handoff_on_unknown_information, created_at, updated_at
       from app.assistants
      where tenant_id = $1::uuid`,
    [tenantId],
  );
  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    language: row.language,
    businessName: row.business_name,
    businessDescription: row.business_description,
    businessActivity: row.business_activity,
    businessGoal: row.business_goal,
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
    allowKnownAvailability: row.allow_known_availability,
    handoffOnPurchaseIntent: row.handoff_on_purchase_intent,
    handoffOnUnauthorizedDiscount: row.handoff_on_unauthorized_discount,
    handoffOnUnknownInformation: row.handoff_on_unknown_information,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
