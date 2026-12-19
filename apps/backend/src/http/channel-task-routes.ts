import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import type { ChannelTasks } from '../application/channel-tasks.js';
import type { AppEnv } from './types.js';

const task = z.object({ destination: z.string().uuid(), jobId: z.string().uuid() }).strict();

export function channelTaskRoutes(tasks: ChannelTasks) {
  const routes = new Hono<AppEnv>();
  routes.use('*', bodyLimit({ maxSize: 1024 }));
  for (const operation of ['execute', 'sweep'] as const) {
    routes.post('/' + operation, async c => {
      const token = /^Bearer ([^\s,]+)$/.exec(c.req.header('authorization') ?? '')?.[1];
      if (!token || !await tasks.authorize(token, operation)) return c.body(null, 403);
      if (operation === 'sweep') {
        await tasks.sweep();
      } else {
        const parsed = task.safeParse(await c.req.json().catch(() => null));
        if (!parsed.success) return c.body(null, 400);
        const { destination, jobId } = parsed.data;
        if (!await tasks.execute(destination, jobId)) return c.body(null, 403);
      }
      return c.body(null, 204);
    });
  }
  return routes;
}
