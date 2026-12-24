export interface MemberSession {
  kind: 'member';
  userId: string;
  role: 'admin' | 'operator';
  tenantId: string;
}

export interface PlatformAdminSession {
  kind: 'platform_admin';
  userId: string;
  role: 'platform_admin';
}

export type SessionProfile = MemberSession | PlatformAdminSession;

export interface TenantProfile {
  id: string;
  name: string;
  status: 'active' | 'disabled';
  createdAt: string;
  updatedAt: string;
}

export interface AssistantProfile {
  id: string;
  tenantId: string;
  name: string;
  language: string;
  businessName: string | null;
  businessDescription: string | null;
  defaultOfferRef?: string | null;
  priceObjectionAlternative?: boolean;
  conversationDebounce?: { windowMs: number; maxWaitMs: number };
  tone: string;
  formality: string;
  responseLength: string;
  enabled: boolean;
  configRevision: string;
  canQueryCatalog: boolean;
  canQueryKnowledge: boolean;
  allowPriceInformation: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectionProfile {
  id: string;
  assistantId: string;
  channel: 'whatsapp';
  provider: 'zernio';
  externalConnectionKey: string;
  phoneE164: string | null;
  status: 'active' | 'disabled' | 'invalid';
  configRevision: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformTenantSummary {
  id: string;
  name: string;
  status: 'active' | 'disabled';
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  contact: {
    displayName: string | null;
    externalContactKey: string;
    phoneE164: string | null;
  };
  lastActivityAt: string;
  createdAt: string;
  archivedAt: string | null;
}

export interface ConversationMessage {
  id: string;
  seq: string;
  direction: 'inbound' | 'outbound';
  origin: 'customer' | 'assistant' | 'operator' | 'system';
  kind: 'text';
  body: string;
  deliveryStatus:
    | 'received'
    | 'pending'
    | 'sending'
    | 'accepted'
    | 'failed'
    | 'uncertain'
    | 'cancelled';
  createdAt: string;
  acceptedAt: string | null;
}

export interface ConversationListResponse {
  conversations: ConversationSummary[];
  nextCursor: string | null;
}

export interface ConversationHistoryResponse {
  conversation: ConversationSummary;
  messages: ConversationMessage[];
  hasMore: boolean;
  nextBeforeSeq: string | null;
}

export interface TurnTraceData {
  inbound: { text: string; messageId: string; seq: string };
  models: { semanticModel: string; commercialModel: string } | null;
  semantic: {
    status: 'ok' | 'error' | 'not_reached';
    result?: {
      intents: string[];
      references: Array<{ mention: string; resolution: string }>;
      facts: Array<{ kind: string; operation: string }>;
      catalogQuery: string | null;
      knowledgeQuery: string | null;
      safetySignal: string;
      ambiguities: string[];
    };
    durationMs?: number;
    inputTokens?: number | null;
    outputTokens?: number | null;
  };
  catalog: {
    status: string;
    query: string | null;
    offers: Array<{ name: string; price: string | null; currency: string }>;
  } | null;
  knowledge: { status: string; hits: Array<{ title: string; score: number }> } | null;
  actions: Array<{ actionType: string; status: string }>;
  tools: string[];
  commercial: {
    mode?: string;
    outcome?: string;
    modelSteps?: number;
    inputTokens?: number | null;
    outputTokens?: number | null;
    durationMs?: number;
  } | null;
  response: string | null;
  error: string | null;
}

export interface TurnTrace {
  id: string;
  turnId: string;
  inboundMessageId: string;
  createdAt: string;
  updatedAt: string;
  deliveryStatus: string | null;
  data: TurnTraceData;
}
