import type pg from 'pg';
import type { MemberRole } from './permissions.js';

export interface TenantProfile {
  id: string;
  name: string;
  status: 'active' | 'disabled';
  createdAt: string;
  updatedAt: string;
}

export interface TenantMemberSummary {
  userId: string;
  role: MemberRole;
  status: 'active' | 'disabled';
  createdAt: string;
  updatedAt: string;
}

export interface PlatformTenantSummary {
  id: string;
  name: string;
  status: 'active' | 'disabled';
  createdAt: string;
}

interface TenantRow {
  id: string;
  name: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

interface MemberRow {
  user_id: string;
  role: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

interface PlatformTenantRow {
  id: string;
  name: string;
  status: string;
  created_at: Date;
}

function toTenantStatus(value: string): 'active' | 'disabled' {
  return value === 'active' ? 'active' : 'disabled';
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function getTenantProfile(
  client: pg.PoolClient,
  tenantId: string,
): Promise<TenantProfile | null> {
  const result = await client.query<TenantRow>(
    `select id, name, status, created_at, updated_at
       from app.tenants
      where id = $1::uuid`,
    [tenantId],
  );
  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    status: toTenantStatus(row.status),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function listTenantMembers(
  client: pg.PoolClient,
  tenantId: string,
): Promise<TenantMemberSummary[]> {
  const result = await client.query<MemberRow>(
    `select user_id, role, status, created_at, updated_at
       from app.tenant_members
      where tenant_id = $1::uuid
      order by created_at, user_id`,
    [tenantId],
  );

  return result.rows.map((row) => ({
    userId: row.user_id,
    role: row.role === 'admin' ? 'admin' : 'operator',
    status: row.status === 'active' ? 'active' : 'disabled',
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }));
}

export async function listPlatformTenants(
  pool: pg.Pool,
  platformAdminUserId: string,
): Promise<PlatformTenantSummary[]> {
  const result = await pool.query<PlatformTenantRow>(
    `select id, name, status, created_at
       from app.list_platform_tenants($1::uuid)`,
    [platformAdminUserId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    status: toTenantStatus(row.status),
    createdAt: toIso(row.created_at),
  }));
}
