export type ErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'membership_required'
  | 'account_inactive'
  | 'tenant_disabled'
  | 'inconsistent_identity'
  | 'not_found'
  | 'conflict'
  | 'invalid_request'
  | 'auth_unavailable'
  | 'service_unavailable'
  | 'internal_error';

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class AuthorizationError extends AppError {
  constructor() {
    super('forbidden', 403, 'Permiso insuficiente');
    this.name = 'AuthorizationError';
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
