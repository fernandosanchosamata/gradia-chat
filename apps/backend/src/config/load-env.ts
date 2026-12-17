import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Carga un archivo de entorno local solo fuera de producción.
 * En producción las variables provienen de la plataforma/gestor de secretos.
 */
export function loadLocalEnvironment(options?: { cwd?: string }): void {
  if (process.env.NODE_ENV === 'production') return;

  const cwd = options?.cwd ?? process.cwd();
  const explicit = process.env.GRADIA_ENV_FILE;
  const candidates = explicit
    ? [resolve(cwd, explicit)]
    : [
        resolve(cwd, '.env.local'),
        resolve(cwd, '../../.env.local'),
        resolve(cwd, '.env'),
        resolve(cwd, '../../.env'),
      ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
  }
}
