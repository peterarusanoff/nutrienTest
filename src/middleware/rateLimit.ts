import { Elysia } from 'elysia';

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

interface RateLimitOptions {
  max: number;
}

export const rateLimit = ({ max }: RateLimitOptions) => {
  const store = new Map<string, RateLimitEntry>();
  const windowMs = 60_000;

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (now > entry.resetTime) store.delete(key);
    }
  }, windowMs);

  if (cleanup.unref) cleanup.unref();

  return new Elysia({
    name: 'rateLimit',
    seed: { max, windowMs },
  }).onBeforeHandle({ as: 'scoped' }, ({ request, set, server }) => {
    const ip =
      request.headers.get('x-forwarded-for') ??
      server?.requestIP(request)?.address ??
      'unknown';

    const now = Date.now();
    const entry = store.get(ip);

    if (!entry || now > entry.resetTime) {
      store.set(ip, { count: 1, resetTime: now + windowMs });
      set.headers['x-ratelimit-limit'] = String(max);
      set.headers['x-ratelimit-remaining'] = String(max - 1);
      return;
    }

    entry.count++;

    if (entry.count > max) {
      const retryAfterSec = Math.ceil((entry.resetTime - now) / 1000);
      set.headers['retry-after'] = String(retryAfterSec);

      set.status = 429;

      return {
        error: 'Too Many Requests',
        message: `Rate limit of ${max} requests per ${windowMs / 1000}s exceeded. Try again in ${retryAfterSec}s.`,
      };
    }
    set.headers['x-ratelimit-limit'] = String(max);
    set.headers['x-ratelimit-remaining'] = String(max - entry.count);
  });
};
