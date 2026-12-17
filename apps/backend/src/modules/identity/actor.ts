import type { Actor, MemberRole } from './permissions.js';
import { isMemberRole } from './permissions.js';

export interface ActorRecord {
  tenantId: string | null;
  memberRole: string | null;
  memberStatus: string | null;
  tenantStatus: string | null;
  tenantName: string | null;
  isPlatformAdmin: boolean;
  platformAdminStatus: string | null;
}

export type ActorResolutionFailure =
  | 'membership_required'
  | 'account_inactive'
  | 'tenant_disabled'
  | 'inconsistent_identity';

export type ActorResolution =
  | { ok: true; actor: Actor }
  | { ok: false; code: ActorResolutionFailure };

export type SessionProfile =
  | { kind: 'member'; userId: string; role: MemberRole; tenantId: string }
  | { kind: 'platform_admin'; userId: string; role: 'platform_admin' };

/**
 * Traduce el registro devuelto por `app.resolve_actor` a un actor autorizado.
 * Cualquier estado incompleto o incoherente se rechaza (fail-closed).
 */
export function decideActor(userId: string, record: ActorRecord): ActorResolution {
  const hasMemberData =
    record.tenantId !== null || record.memberRole !== null || record.memberStatus !== null;
  const hasPlatformData = record.isPlatformAdmin || record.platformAdminStatus !== null;

  if (hasMemberData && hasPlatformData) {
    return { ok: false, code: 'inconsistent_identity' };
  }

  if (hasMemberData) {
    if (
      record.tenantId === null ||
      record.memberRole === null ||
      record.memberStatus === null ||
      record.tenantStatus === null ||
      !isMemberRole(record.memberRole)
    ) {
      return { ok: false, code: 'inconsistent_identity' };
    }
    if (record.memberStatus !== 'active') {
      return { ok: false, code: 'account_inactive' };
    }
    if (record.tenantStatus !== 'active') {
      return { ok: false, code: 'tenant_disabled' };
    }
    return {
      ok: true,
      actor: {
        kind: 'member',
        userId,
        tenantId: record.tenantId,
        role: record.memberRole,
      },
    };
  }

  if (hasPlatformData) {
    if (!record.isPlatformAdmin || record.platformAdminStatus === null) {
      return { ok: false, code: 'inconsistent_identity' };
    }
    if (record.platformAdminStatus !== 'active') {
      return { ok: false, code: 'account_inactive' };
    }
    return { ok: true, actor: { kind: 'platform_admin', userId } };
  }

  return { ok: false, code: 'membership_required' };
}

export function toSessionProfile(actor: Actor): SessionProfile {
  if (actor.kind === 'platform_admin') {
    return { kind: 'platform_admin', userId: actor.userId, role: 'platform_admin' };
  }
  return { kind: 'member', userId: actor.userId, role: actor.role, tenantId: actor.tenantId };
}
