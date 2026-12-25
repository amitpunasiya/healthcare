/**
 * Decommissioned legacy database connector.
 * Vitlojas operates exclusively on PostgreSQL 16 via the microservices stack in services/*.
 */
export const connectDB = async (): Promise<void> => {
  throw new Error(
    '[Decommissioned] MongoDB support has been permanently removed from Vitlojas. Use PostgreSQL microservices via docker-compose.yml.'
  );
};
