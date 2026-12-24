import type {
  AssistantProfile,
  ConnectionProfile,
  ConversationSummary,
  ConversationHistoryResponse,
  ConversationListResponse,
  PlatformTenantSummary,
  SessionProfile,
  TenantProfile,
  TurnTrace,
} from './types';

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8080').replace(
  /\/$/,
  '',
);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, accessToken: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    throw new ApiError(0, 'network_error', 'No se pudo contactar con la API.');
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: unknown; message?: unknown } } | null)?.error;
    const code = typeof error?.code === 'string' ? error.code : 'request_failed';
    const message =
      typeof error?.message === 'string' ? error.message : 'La solicitud no pudo completarse.';
    throw new ApiError(response.status, code, message);
  }

  return payload as T;
}

export async function fetchSession(accessToken: string): Promise<SessionProfile> {
  const payload = await request<{ actor: SessionProfile }>('/api/session', accessToken);
  return payload.actor;
}

export async function fetchTenant(accessToken: string): Promise<TenantProfile> {
  const payload = await request<{ tenant: TenantProfile }>('/api/tenant', accessToken);
  return payload.tenant;
}

export async function fetchAssistant(accessToken: string): Promise<AssistantProfile> {
  const payload = await request<{ assistant: AssistantProfile }>('/api/assistant', accessToken);
  return payload.assistant;
}

export async function fetchConnection(accessToken: string): Promise<ConnectionProfile> {
  const payload = await request<{ connection: ConnectionProfile }>('/api/connection', accessToken);
  return payload.connection;
}

export async function fetchPlatformTenants(
  accessToken: string,
): Promise<PlatformTenantSummary[]> {
  const payload = await request<{ tenants: PlatformTenantSummary[] }>(
    '/api/platform/tenants',
    accessToken,
  );
  return payload.tenants;
}

export async function fetchConversations(
  accessToken: string,
  cursor?: string,
): Promise<ConversationListResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  const query = params.toString();
  return request<ConversationListResponse>(
    `/api/conversations${query ? `?${query}` : ''}`,
    accessToken,
  );
}

export async function updateAssistantActivation(
  accessToken: string,
  enabled: boolean,
): Promise<AssistantProfile> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api/assistant/activation`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ enabled }),
    });
  } catch {
    throw new ApiError(0, 'network_error', 'No se pudo contactar con la API.');
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const error = (payload as { error?: { code?: unknown; message?: unknown } } | null)?.error;
    throw new ApiError(
      response.status,
      typeof error?.code === 'string' ? error.code : 'request_failed',
      typeof error?.message === 'string' ? error.message : 'La solicitud no pudo completarse.',
    );
  }
  return (payload as { assistant: AssistantProfile }).assistant;
}

export async function archiveConversation(
  accessToken: string,
  conversationId: string,
): Promise<ConversationSummary> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api/conversations/${encodeURIComponent(conversationId)}/archive`, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    throw new ApiError(0, 'network_error', 'No se pudo contactar con la API.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (payload as { error?: { code?: unknown; message?: unknown } } | null)?.error;
    throw new ApiError(
      response.status,
      typeof error?.code === 'string' ? error.code : 'request_failed',
      typeof error?.message === 'string' ? error.message : 'No se pudo archivar la conversación.',
    );
  }
  return (payload as { conversation: ConversationSummary }).conversation;
}

export async function fetchConversationTraces(
  accessToken: string,
  conversationId: string,
): Promise<TurnTrace[]> {
  const payload = await request<{ traces: TurnTrace[] }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/traces`,
    accessToken,
  );
  return payload.traces;
}

export async function fetchConversationHistory(
  accessToken: string,
  conversationId: string,
  beforeSeq?: string,
): Promise<ConversationHistoryResponse> {
  const params = new URLSearchParams();
  if (beforeSeq) params.set('beforeSeq', beforeSeq);
  const query = params.toString();
  return request<ConversationHistoryResponse>(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages${query ? `?${query}` : ''}`,
    accessToken,
  );
}
