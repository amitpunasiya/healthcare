/**
 * Decommissioned Legacy Monolith Entrypoint.
 * Vitlojas runtime services operate exclusively on PostgreSQL 16 microservices.
 */
console.error(
  '[Decommissioned] The legacy Express/MongoDB backend (backend/src/server.ts) has been permanently retired. ' +
    'Start the Vitlojas PostgreSQL microservices stack instead: docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d'
);
process.exit(1);
