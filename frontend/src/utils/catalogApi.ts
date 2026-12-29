import api from '../api/client';
import { Service, ServiceCategory } from '../types';
import { createDeduplicatedTtlLoader, CachedFetchOptions } from './catalogCache';
import {
  filterActiveServices,
  normalizePublicCategories,
  sortServicesWithLabPriceOrder,
  validateCatalogArrayResponse,
} from './catalogValidation';

export interface VerifiedCatalogResult {
  categories: ServiceCategory[];
  services: Service[];
}

const catalogLoader = createDeduplicatedTtlLoader<VerifiedCatalogResult>(async () => {
  const [catRes, srvRes] = await Promise.all([
    api.get('/services/categories'),
    api.get('/services'),
  ]);

  const rawCategories = validateCatalogArrayResponse<ServiceCategory>(catRes, 'categories');
  const rawServices = validateCatalogArrayResponse<Service>(srvRes, 'services');

  return {
    categories: normalizePublicCategories(rawCategories),
    services: sortServicesWithLabPriceOrder(filterActiveServices(rawServices)),
  };
}, 30_000);

export function clearCatalogCache(): void {
  catalogLoader.clear();
}

/**
 * Fetches categories and services concurrently from the API Gateway,
 * deduplicating parallel page mounts and caching fresh results for 30s
 * while rejecting HTML fallbacks or invalid JSON shapes.
 */
export async function fetchVerifiedCatalog(
  options?: CachedFetchOptions
): Promise<VerifiedCatalogResult> {
  return catalogLoader.load(options);
}
