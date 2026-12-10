import { defineConfig } from 'vitest/config';

// Pruebas contra el Supabase real definido en .env.local. Se corren a mano: `npm run test:e2e`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['e2e/**/*.e2e.test.ts'],
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
