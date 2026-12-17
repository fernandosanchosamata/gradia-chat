import type { Actor } from '../modules/identity/permissions.js';

export interface AppVariables {
  requestId: string;
  startedAt: number;
  authUserId: string;
  actor: Actor;
}

export type AppEnv = {
  Variables: AppVariables;
};
