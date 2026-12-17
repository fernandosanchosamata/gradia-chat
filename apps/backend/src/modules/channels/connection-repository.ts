import type pg from 'pg';

/**
 * Metadatos públicos de la conexión. `credential_ref` nunca sale del backend:
 * solo es una referencia a un secreto resuelto en servidor.
 */
export interface ConnectionProfile {
  id: string;
  assistantId: string;
  channel: 'whatsapp';
  provider: 'zernio';
  externalConnectionKey: string;
  externalAccountId: string | null;
  externalProfileId: string | null;
  phoneE164: string | null;
  status: 'active' | 'disabled' | 'invalid';
  configRevision: string;
  createdAt: string;
  updatedAt: string;
}

interface ConnectionRow {
  id: string;
  assistant_id: string;
  channel: string;
  provider: string;
  external_connection_key: string;
  external_account_id: string | null;
  external_profile_id: string | null;
  phone_e164: string | null;
  status: string;
  config_revision: string;
  created_at: Date;
  updated_at: Date;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toConnectionStatus(value: string): ConnectionProfile['status'] {
  if (value === 'active' || value === 'invalid') return value;
  return 'disabled';
}

export async function getConnectionForTenant(
  client: pg.PoolClient,
  tenantId: string,
): Promise<ConnectionProfile | null> {
  const result = await client.query<ConnectionRow>(
    `select id, assistant_id, channel, provider, external_connection_key,
            external_account_id, external_profile_id, phone_e164, status,
            config_revision, created_at, updated_at
       from app.channel_connections
      where tenant_id = $1::uuid`,
    [tenantId],
  );
  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    assistantId: row.assistant_id,
    channel: 'whatsapp',
    provider: 'zernio',
    externalConnectionKey: row.external_connection_key,
    externalAccountId: row.external_account_id,
    externalProfileId: row.external_profile_id,
    phoneE164: row.phone_e164,
    status: toConnectionStatus(row.status),
    configRevision: String(row.config_revision),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
