import api from '../api/client';
import { Service, ServiceCategory } from '../types';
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

/**
 * Fetches categories and services concurrently from the API Gateway,
 * rejecting HTML fallbacks or invalid JSON shapes rather than silently masking failures.
 */
export async function fetchVerifiedCatalog(): Promise<VerifiedCatalogResult> {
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
}
