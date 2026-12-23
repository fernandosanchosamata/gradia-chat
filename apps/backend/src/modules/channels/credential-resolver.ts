/**
 * Resuelve la credencial de una conexión a partir de `credential_ref`.
 * Solo se admiten referencias a variables de entorno (en Cloud Run, secretos
 * montados desde Secret Manager) con nombre válido; nunca valores embebidos.
 */
export type SecretResolver = (credentialRef: string) => string | null;

const ENV_NAME = /^[A-Z][A-Z0-9_]{1,127}$/;

export function createEnvSecretResolver(env: NodeJS.ProcessEnv = process.env): SecretResolver {
  return (credentialRef) => {
    const raw = credentialRef.trim();
    const name = raw.startsWith('env:')
      ? raw.slice(4).trim()
      : raw.startsWith('secret:')
        ? raw.slice(7).trim()
        : raw;
    if (!ENV_NAME.test(name)) return null;
    const value = env[name]?.trim();
    return value ? value : null;
  };
}
