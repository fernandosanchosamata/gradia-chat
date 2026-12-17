import { describe, expect, it } from 'vitest';
import type { ActorRecord } from '../../modules/identity/actor.js';
import { decideActor, toSessionProfile } from '../../modules/identity/actor.js';

const userId = '00000000-0000-4000-8000-000000000010';
const tenantId = '11111111-1111-4111-8111-111111111111';

const activeMember: ActorRecord = {
  tenantId,
  memberRole: 'operator',
  memberStatus: 'active',
  tenantStatus: 'active',
  tenantName: 'Negocio Sintético Alfa',
  isPlatformAdmin: false,
  platformAdminStatus: null,
};

describe('resolución de actor (RF-TEN-02/03/05)', () => {
  it('resuelve un miembro activo con su tenant y rol', () => {
    expect(decideActor(userId, activeMember)).toEqual({
      ok: true,
      actor: { kind: 'member', userId, tenantId, role: 'operator' },
    });
    expect(toSessionProfile({ kind: 'member', userId, tenantId, role: 'operator' })).toEqual({
      kind: 'member',
      userId,
      role: 'operator',
      tenantId,
    });
  });

  it('resuelve un platform_admin activo sin tenant', () => {
    const record: ActorRecord = {
      tenantId: null,
      memberRole: null,
      memberStatus: null,
      tenantStatus: null,
      tenantName: null,
      isPlatformAdmin: true,
      platformAdminStatus: 'active',
    };
    const result = decideActor(userId, record);
    expect(result).toEqual({ ok: true, actor: { kind: 'platform_admin', userId } });
    expect(toSessionProfile({ kind: 'platform_admin', userId })).toEqual({
      kind: 'platform_admin',
      userId,
      role: 'platform_admin',
    });
  });

  it('deniega membresía inactiva, negocio deshabilitado y platform_admin inactivo', () => {
    expect(decideActor(userId, { ...activeMember, memberStatus: 'disabled' })).toEqual({
      ok: false,
      code: 'account_inactive',
    });
    expect(decideActor(userId, { ...activeMember, tenantStatus: 'disabled' })).toEqual({
      ok: false,
      code: 'tenant_disabled',
    });
    expect(
      decideActor(userId, {
        tenantId: null,
        memberRole: null,
        memberStatus: null,
        tenantStatus: null,
        tenantName: null,
        isPlatformAdmin: true,
        platformAdminStatus: 'disabled',
      }),
    ).toEqual({ ok: false, code: 'account_inactive' });
  });

  it('deniega ausencia de membresía y estados incoherentes', () => {
    const empty: ActorRecord = {
      tenantId: null,
      memberRole: null,
      memberStatus: null,
      tenantStatus: null,
      tenantName: null,
      isPlatformAdmin: false,
      platformAdminStatus: null,
    };
    expect(decideActor(userId, empty)).toEqual({ ok: false, code: 'membership_required' });
    expect(decideActor(userId, { ...activeMember, memberRole: 'owner' })).toEqual({
      ok: false,
      code: 'inconsistent_identity',
    });
    expect(
      decideActor(userId, {
        ...activeMember,
        isPlatformAdmin: true,
        platformAdminStatus: 'active',
      }),
    ).toEqual({ ok: false, code: 'inconsistent_identity' });
    expect(decideActor(userId, { ...activeMember, tenantId: null })).toEqual({
      ok: false,
      code: 'inconsistent_identity',
    });
  });
});
