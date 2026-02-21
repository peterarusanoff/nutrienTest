import { cors } from '@elysiajs/cors';
import { swagger } from '@elysiajs/swagger';
import { Elysia } from 'elysia';
import { csvRoutes } from './api/csv';
import { customerRoutes } from './api/customer';
import { rateLimit } from './middleware/rateLimit';

const app = new Elysia()
  .use(
    swagger({
      documentation: {
        info: {
          title: 'Test App',
          version: '1.0.0',
          description: 'Interview API',
        },
        tags: [
          { name: 'Customer', description: 'process-customer' },
          { name: 'CSV', description: 'CSV data export' },
        ],
      },
    })
  )
  .use(
    cors({
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
      credentials: true,
    })
  )
  .use(customerRoutes)
  .use(csvRoutes)
  .use(rateLimit({ max: 100 }))
  .get('/health', () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    runtime: 'bun',
    environment: 'development',
  }))
  .listen(3000);

console.log(`Server running at http://localhost:3000`);
