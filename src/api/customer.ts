import { Elysia, t } from 'elysia';
import { rateLimit } from '../middleware/rateLimit';

export const customerRoutes = new Elysia({ prefix: '/api' })
  .use(rateLimit({ max: 100 }))
  .post(
    '/process-customer',
    async ({ body }) => {
      const { id, name, email } = body;
      // 200 - 500 ms delay
      await new Promise((resolve) =>
        setTimeout(resolve, Math.floor(Math.random() * 300 + 200))
      );
      return {
        status: 'ok',
        timestamp: new Date().toISOString(),
        id,
        name,
        email,
      };
    },
    {
      body: t.Object({
        id: t.Number({ minimum: 1 }),
        name: t.String({ minimumLength: 1 }),
        email: t.String({ format: 'email' }),
      }),
      tags: ['Customer'],
    }
  );
