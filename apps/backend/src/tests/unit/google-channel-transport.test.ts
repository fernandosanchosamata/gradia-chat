import { generateKeyPair, SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { createGoogleChannelTransport } from '../../infrastructure/google-channel-transport.js';

const config = {
  origin: 'https://synthetic.invalid',
  queue: 'projects/test/locations/us-east4/queues/channel',
  deliveryEmail: 'delivery@synthetic.invalid',
  subjects: { execute: '111', sweep: '222' },
};

describe('A08 Google transport', () => {
  it('isolates the signed audience and subject for each operation', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const { authorize } = createGoogleChannelTransport(config, fetch, async () => publicKey);
    const token = (sub: string, path: string, issuer = 'https://accounts.google.com', exp = '5m') =>
      new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setIssuer(issuer).setSubject(sub)
        .setAudience(config.origin + '/internal/channel/' + path).setIssuedAt().setExpirationTime(exp)
        .sign(privateKey);
    expect(await authorize(await token('111', 'execute'), 'execute')).toBe(true);
    expect(await authorize(await token('222', 'sweep'), 'sweep')).toBe(true);
    expect(await authorize(await token('222', 'execute'), 'execute')).toBe(false);
    expect(await authorize(await token('111', 'sweep'), 'execute')).toBe(false);
    expect(await authorize(await token('111', 'execute', 'https://synthetic.invalid'), 'execute')).toBe(false);
    expect(await authorize(await token('111', 'execute', undefined, '1h ago'), 'execute')).toBe(false);
    expect(await authorize('invalid', 'execute')).toBe(false);
  });

  it('encodes only the opaque body, uses the delivery identity and reuses the access token', async () => {
    const requests: string[] = [];
    const transport = createGoogleChannelTransport(config, async (url, init) => {
      requests.push(String(url));
      if (String(url).startsWith('http://metadata.google.internal/')) {
        expect(init?.headers).toEqual({ 'Metadata-Flavor': 'Google' });
        return Response.json({ access_token: 'synthetic', expires_in: 300 });
      }
      expect(url).toBe('https://cloudtasks.googleapis.com/v2/' + config.queue + '/tasks');
      const { task } = JSON.parse(String(init?.body));
      expect(task.httpRequest.oidcToken).toEqual({
        audience: config.origin + '/internal/channel/execute', serviceAccountEmail: config.deliveryEmail,
      });
      expect(JSON.parse(Buffer.from(task.httpRequest.body, 'base64').toString())).toEqual(body);
      expect(task.dispatchDeadline).toBe('55s');
      return new Response(null, { status: requests.length === 2 ? 200 : 409 });
    });
    const body = { destination: crypto.randomUUID(), jobId: crypto.randomUUID() };
    const task = { name: 'synthetic', scheduleTime: new Date(), body };
    const signal = AbortSignal.timeout(1000);
    expect(await transport.publish(task, signal)).toBe('created');
    expect(await transport.publish(task, signal)).toBe('already_exists');
    expect(requests).toHaveLength(3);
  });
});
