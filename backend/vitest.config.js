import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    env: {
      NODE_ENV: 'test',
      // La base n'est pas sollicitée par les tests actuels : aucune connexion
      // n'est ouverte tant qu'aucune requête Prisma n'est exécutée.
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/reem_test',
      JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef',
      JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef',
      COOKIE_SECRET: 'test-cookie-secret-0123456789abcdef',
      VOTE_TOKEN_HMAC_KEY: 'test-token-key-0123456789abcdefghij',
      VOTE_BALLOT_HMAC_KEY: 'test-ballot-key-0123456789abcdefgh',
    },
  },
});
