import type pg from 'pg';
import type { ActorRecord, ActorResolution } from './actor.js';
import { decideActor } from './actor.js';

export interface IdentityService {
  resolveActor(userId: string): Promise<ActorResolution>;
}

interface ResolveActorRow {
  tenant_id: string | null;
  member_role: string | null;
  member_status: string | null;
  tenant_status: string | null;
  tenant_name: string | null;
  is_platform_admin: boolean;
  platform_admin_status: string | null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createIdentityService(db: { pool: pg.Pool }): IdentityService {
  return {
    async resolveActor(userId: string): Promise<ActorResolution> {
      if (!UUID_PATTERN.test(userId)) {
        return { ok: false, code: 'membership_required' };
      }

      const result = await db.pool.query<ResolveActorRow>(
        `select tenant_id, member_role, member_status, tenant_status, tenant_name,
                is_platform_admin, platform_admin_status
           from app.resolve_actor($1::uuid)`,
        [userId],
      );
      const row = result.rows[0];
      if (!row) return { ok: false, code: 'membership_required' };

      const record: ActorRecord = {
        tenantId: row.tenant_id,
        memberRole: row.member_role,
        memberStatus: row.member_status,
        tenantStatus: row.tenant_status,
        tenantName: row.tenant_name,
        isPlatformAdmin: row.is_platform_admin === true,
        platformAdminStatus: row.platform_admin_status,
      };

      return decideActor(userId, record);
    },
  };
}
