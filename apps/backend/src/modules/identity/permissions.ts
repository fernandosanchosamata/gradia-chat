export const MEMBER_ROLES = ['admin', 'operator'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const PERMISSIONS = [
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
  'conversations.manage',
  'platform.tenants.read',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type Actor =
  | { kind: 'member'; userId: string; tenantId: string; role: MemberRole }
  | { kind: 'platform_admin'; userId: string };

const ADMIN_PERMISSIONS: readonly Permission[] = [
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
  'conversations.manage',
];

// El operador atiende conversaciones y consulta contexto, pero no administra
// usuarios, configuración, catálogo, conocimiento ni conexión.
const OPERATOR_PERMISSIONS: readonly Permission[] = [
  'tenant.read',
  'assistant.read',
  'conversations.read',
  'conversations.manage',
];

// El superadministrador solo gestiona metadatos de plataforma; no recibe acceso
// automático a conversaciones, configuración ni conexiones de un negocio.
const PLATFORM_ADMIN_PERMISSIONS: readonly Permission[] = ['platform.tenants.read'];

const PERMISSIONS_BY_ROLE: Record<MemberRole, readonly Permission[]> = {
  admin: ADMIN_PERMISSIONS,
  operator: OPERATOR_PERMISSIONS,
};

export function permissionsFor(actor: Actor): readonly Permission[] {
  return actor.kind === 'member' ? PERMISSIONS_BY_ROLE[actor.role] : PLATFORM_ADMIN_PERMISSIONS;
}

export function can(actor: Actor, permission: Permission): boolean {
  return permissionsFor(actor).includes(permission);
}

export function isMemberRole(value: string): value is MemberRole {
  return value === 'admin' || value === 'operator';
}
