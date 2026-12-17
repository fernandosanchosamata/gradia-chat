import { describe, expect, it } from 'vitest';
import {
  AuthorizationError,
  isAppError,
} from '../../infrastructure/errors.js';
import {
  authorize,
  requireMemberActor,
  requirePlatformAdminActor,
} from '../../modules/identity/authorization.js';
import type { Actor } from '../../modules/identity/permissions.js';
import { can, permissionsFor } from '../../modules/identity/permissions.js';

const admin: Actor = {
  kind: 'member',
  userId: '00000000-0000-4000-8000-000000000001',
  tenantId: '11111111-1111-4111-8111-111111111111',
  role: 'admin',
};

const operator: Actor = {
  kind: 'member',
  userId: '00000000-0000-4000-8000-000000000002',
  tenantId: '11111111-1111-4111-8111-111111111111',
  role: 'operator',
};

const platformAdmin: Actor = {
  kind: 'platform_admin',
  userId: '00000000-0000-4000-8000-000000000003',
};

describe('matriz de permisos de identidad (RF-TEN-05)', () => {
  it('el administrador gestiona su negocio y atiende conversaciones', () => {
    for (const permission of [
      'tenant.read',
      'assistant.read',
      'assistant.manage',
      'connection.read',
      'connection.manage',
      'members.read',
      'members.manage',
      'catalog.manage',
      'knowledge.manage',
      'conversations.read',
    ] as const) {
      expect(can(admin, permission)).toBe(true);
    }
    expect(can(admin, 'platform.tenants.read')).toBe(false);
  });

  it('el operador consulta negocio/asistente y atiende, pero no administra', () => {
    expect(can(operator, 'tenant.read')).toBe(true);
    expect(can(operator, 'assistant.read')).toBe(true);
    expect(can(operator, 'conversations.read')).toBe(true);
    for (const denied of [
      'assistant.manage',
      'connection.read',
      'connection.manage',
      'members.read',
      'members.manage',
      'catalog.manage',
      'knowledge.manage',
      'platform.tenants.read',
    ] as const) {
      expect(can(operator, denied)).toBe(false);
    }
  });

  it('el superadministrador no obtiene acceso automático a datos privados', () => {
    expect(permissionsFor(platformAdmin)).toEqual(['platform.tenants.read']);
    expect(can(platformAdmin, 'platform.tenants.read')).toBe(true);
    for (const denied of [
      'tenant.read',
      'assistant.read',
      'connection.read',
      'members.read',
      'conversations.read',
      'catalog.manage',
      'knowledge.manage',
    ] as const) {
      expect(can(platformAdmin, denied)).toBe(false);
    }
  });

  it('authorize rechaza permisos insuficientes con un error 403 saneado', () => {
    expect(() => authorize(operator, 'members.read')).toThrow(AuthorizationError);
    try {
      authorize(operator, 'connection.read');
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe('forbidden');
        expect(error.status).toBe(403);
        expect(error.message).not.toContain('operator');
      }
    }
    expect(() => requireMemberActor(platformAdmin)).toThrow(AuthorizationError);
    expect(() => requirePlatformAdminActor(admin)).toThrow(AuthorizationError);
  });
});
