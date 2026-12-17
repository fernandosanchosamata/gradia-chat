import { AuthorizationError } from '../../infrastructure/errors.js';
import type { Actor, Permission } from './permissions.js';
import { can } from './permissions.js';

/** Única puerta de autorización para acciones del dominio. */
export function authorize(actor: Actor, permission: Permission): void {
  if (!can(actor, permission)) {
    throw new AuthorizationError();
  }
}

export function requireMemberActor(actor: Actor): Extract<Actor, { kind: 'member' }> {
  if (actor.kind !== 'member') {
    throw new AuthorizationError();
  }
  return actor;
}

export function requirePlatformAdminActor(
  actor: Actor,
): Extract<Actor, { kind: 'platform_admin' }> {
  if (actor.kind !== 'platform_admin') {
    throw new AuthorizationError();
  }
  return actor;
}
