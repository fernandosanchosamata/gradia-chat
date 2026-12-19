import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { ChannelTask } from '../application/channel-tasks.js';

interface GoogleChannelConfig {
  queue: string;
  origin: string;
  deliveryEmail: string;
  subjects: { execute: string; sweep: string };
}

const metadata = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';
const googleKeys = new URL('https://www.googleapis.com/oauth2/v3/certs');

export function createGoogleChannelTransport(
  config: GoogleChannelConfig, http: typeof fetch = fetch,
  keys: JWTVerifyGetKey = createRemoteJWKSet(googleKeys, { timeoutDuration: 4000 }),
) {
  const endpoint = (operation: 'execute' | 'sweep') => config.origin + '/internal/channel/' + operation;
  let cached: { value: string; until: number } | undefined;
  async function accessToken(signal: AbortSignal) {
    if (cached && cached.until > Date.now()) return cached.value;
    const result = await http(metadata, { signal, redirect: 'error', headers: { 'Metadata-Flavor': 'Google' } });
    if (!result.ok) throw new Error('metadata_unavailable');
    const token = await result.json() as { access_token?: string; expires_in?: number };
    if (!token.access_token || !token.expires_in) throw new Error('metadata_invalid');
    cached = { value: token.access_token, until: Date.now() + (token.expires_in - 60) * 1000 };
    return cached.value;
  }

  return {
    async authorize(token: string, operation: 'execute' | 'sweep') {
      try {
        const { payload } = await jwtVerify(token, keys, {
          algorithms: ['RS256'], issuer: 'https://accounts.google.com',
          audience: endpoint(operation), subject: config.subjects[operation], requiredClaims: ['exp', 'iat'],
          maxTokenAge: '65m', clockTolerance: 5,
        });
        return payload.aud === endpoint(operation);
      } catch (error) {
        // A key endpoint outage must be retried, never treated as valid authentication.
        if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout)) return false;
        throw new Error('oidc_keys_unavailable');
      }
    },
    async publish(task: ChannelTask, signal: AbortSignal): Promise<'created' | 'already_exists'> {
      const url = endpoint('execute');
      const result = await http('https://cloudtasks.googleapis.com/v2/' + config.queue + '/tasks', {
        method: 'POST', signal, redirect: 'error',
        headers: { authorization: 'Bearer ' + await accessToken(signal), 'content-type': 'application/json' },
        body: JSON.stringify({ task: {
          name: config.queue + '/tasks/' + task.name,
          scheduleTime: task.scheduleTime.toISOString(), dispatchDeadline: '55s',
          httpRequest: {
            httpMethod: 'POST', url, headers: { 'Content-Type': 'application/json' },
            body: Buffer.from(JSON.stringify(task.body)).toString('base64'),
            oidcToken: { serviceAccountEmail: config.deliveryEmail, audience: url },
          },
        } }),
      });
      await result.body?.cancel();
      if (result.ok) return 'created';
      if (result.status === 409) return 'already_exists';
      if (result.status === 401) cached = undefined;
      throw new Error('create_task_failed');
    },
  };
}
