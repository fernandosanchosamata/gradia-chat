import type { MiddlewareHandler } from 'hono';
import type { IdentityService } from '../../modules/identity/identity-service.js';
import type { AuthVerifier } from '../../infrastructure/supabase/auth-verifier.js';
import { AppError } from '../../infrastructure/errors.js';
import type { ActorResolutionFailure } from '../../modules/identity/actor.js';
import type { AppEnv } from '../types.js';

function actorFailureError(code: ActorResolutionFailure): AppError {
  switch (code) {
    case 'membership_required':
      return new AppError('membership_required', 403, 'El usuario no tiene acceso activo a un negocio');
    case 'account_inactive':
      return new AppError('account_inactive', 403, 'La cuenta está inactiva');
    case 'tenant_disabled':
      return new AppError('tenant_disabled', 403, 'El negocio está deshabilitado');
    case 'inconsistent_identity':
      return new AppError('inconsistent_identity', 403, 'Identidad no autorizada');
  }
}

export interface AuthMiddlewareDependencies {
  authVerifier: AuthVerifier;
  identity: IdentityService;
}

export function createAuthMiddleware(deps: AuthMiddlewareDependencies): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const authorization = c.req.header('authorization');
    if (!authorization) {
      throw new AppError('unauthenticated', 401, 'Credenciales requeridas');
    }

    const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
    const token = match?.[1];
    if (!token) {
      throw new AppError('unauthenticated', 401, 'Credenciales inválidas');
    }

    const verification = await deps.authVerifier.verifyAccessToken(token);
    if (!verification.ok) {
      if (verification.reason === 'unavailable') {
        throw new AppError('auth_unavailable', 503, 'Servicio de autenticación no disponible');
      }
      throw new AppError('unauthenticated', 401, 'Credenciales inválidas');
    }

    c.set('authUserId', verification.userId);

    const resolution = await deps.identity.resolveActor(verification.userId);
    if (!resolution.ok) {
      throw actorFailureError(resolution.code);
    }

    c.set('actor', resolution.actor);
    await next();
  };
}
