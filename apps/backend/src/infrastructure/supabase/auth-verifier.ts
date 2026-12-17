import { createClient } from '@supabase/supabase-js';

export type TokenVerification =
  | { ok: true; userId: string }
  | { ok: false; reason: 'invalid' | 'unavailable' };

export interface AuthVerifier {
  verifyAccessToken(token: string): Promise<TokenVerification>;
}

function errorStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null;
  const status = (error as { status?: unknown }).status;
  return typeof status === 'number' ? status : null;
}

export function createSupabaseAuthVerifier(config: { url: string; anonKey: string }): AuthVerifier {
  const client = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return {
    async verifyAccessToken(token: string): Promise<TokenVerification> {
      const trimmed = token.trim();
      if (!trimmed || trimmed.length > 8_192) return { ok: false, reason: 'invalid' };

      try {
        const { data, error } = await client.auth.getUser(trimmed);
        if (error || !data.user) {
          const status = errorStatus(error);
          if (status !== null && status >= 400 && status < 500) {
            return { ok: false, reason: 'invalid' };
          }
          return { ok: false, reason: 'unavailable' };
        }
        return { ok: true, userId: data.user.id };
      } catch {
        return { ok: false, reason: 'unavailable' };
      }
    },
  };
}
