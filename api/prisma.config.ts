import { defineConfig, env } from 'prisma/config';

// Bun loads .env automatically, so DATABASE_URL comes from api/.env locally
// and from compose.yaml inside Docker.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
