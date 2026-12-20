import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Only the Prisma CLI reads this (generate does not connect). The app connects via the driver adapter.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
