import { app } from '../server/app';

/**
 * Cloudflare Worker entry point.
 * - /api/* requests are handled by the Hono app (with the built-in Workers AI binding).
 * - Everything else is served from the static asset bundle (dist/) by Cloudflare.
 */
export default {
  async fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> {
    return app.fetch(request, env as never, ctx as never);
  },
};
