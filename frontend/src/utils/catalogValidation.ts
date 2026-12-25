import { Service, ServiceCategory } from '../types';
import { formatCategoryName } from './nameUtils';

export const ALLOWED_CATEGORY_SLUGS = new Set([
  'physiotherapy',
  'occupational-therapy',
  'elder-care',
  'lab-test',
]);

export interface ResponseLike {
  data?: any;
  status?: number;
  headers?: Record<string, any>;
}

const isHtmlPayload = (data: unknown, contentType?: unknown): boolean => {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('text/html')) return true;
  if (typeof data === 'string') {
    const sample = data.trim().slice(0, 200).toLowerCase();
    return sample.startsWith('<!doctype html') || sample.startsWith('<html') || sample.includes('<body');
  }
  return false;
};

/**
 * Validates that a catalog Axios response contains structured JSON with the expected array,
 * throwing a clear diagnostic error when HTML (e.g. unproxied SPA fallback) or invalid JSON arrives.
 */
export function validateCatalogArrayResponse<T = any>(
  res: ResponseLike | null | undefined,
  key: 'categories' | 'services'
): T[] {
  const data = res?.data;
  const contentType = res?.headers?.['content-type'] ?? res?.headers?.['Content-Type'];

  if (isHtmlPayload(data, contentType)) {
    throw new Error(
      'Catalog API returned HTML instead of JSON. Ensure Nginx /api/ proxy and API Gateway are running.'
    );
  }

  if (!data || typeof data !== 'object' || data.success === false || !Array.isArray(data[key])) {
    const msg =
      typeof data === 'object' && data !== null && typeof data.message === 'string' && data.message.trim()
        ? data.message.trim()
        : `Unexpected response format while loading ${key}.`;
    throw new Error(msg);
  }

  return data[key] as T[];
}

export function normalizePublicCategories(rawCategories: ServiceCategory[]): ServiceCategory[] {
  const seen = new Set<string>();
  return rawCategories
    .map((c) => ({
      ...c,
      name: formatCategoryName(c.name),
    }))
    .filter((c) => {
      if (!ALLOWED_CATEGORY_SLUGS.has(c.slug)) return false;
      if (seen.has(c.slug)) return false;
      seen.add(c.slug);
      return true;
    });
}

export function filterActiveServices(rawServices: Service[]): Service[] {
  return rawServices.filter((s) => s.isActive !== false);
}

export function isLabCategoryLike(
  catOrSlug?: { slug?: string; name?: string } | string | null
): boolean {
  if (!catOrSlug) return false;
  if (typeof catOrSlug === 'string') {
    const normalized = catOrSlug.trim().toLowerCase();
    return (
      normalized === 'lab-test' ||
      normalized === 'lab-tests' ||
      normalized.includes('lab') ||
      /^(lab|laboratory)[\s_-]*tests?$/.test(normalized)
    );
  }
  const slug = String(catOrSlug.slug || '').trim().toLowerCase();
  const name = String(catOrSlug.name || '').trim().toLowerCase();
  return (
    slug === 'lab-test' ||
    slug === 'lab-tests' ||
    slug.includes('lab') ||
    name.includes('lab') ||
    /^(lab|laboratory)[\s_-]*tests?$/.test(name)
  );
}

export function readBookingTargetServiceId(paramServiceId?: string, search = ''): string {
  const fromParam = String(paramServiceId || '').trim();
  if (fromParam) return fromParam;
  const fromQuery = new URLSearchParams(search || '').get('serviceId');
  return String(fromQuery || '').trim();
}

export function resolveWizardInitialSelection(options: {
  categories: ServiceCategory[];
  services: Service[];
  targetServiceId?: string;
  queryCategory?: string;
  prevCategory?: ServiceCategory | null;
}): {
  category: ServiceCategory | null;
  selectedService: Service | null;
  selectedTest: Service | null;
} {
  const { categories, services, targetServiceId, queryCategory, prevCategory } = options;
  if (!Array.isArray(categories) || categories.length === 0) {
    return { category: null, selectedService: null, selectedTest: null };
  }

  const trimmedServiceId = String(targetServiceId || '').trim();
  if (trimmedServiceId && Array.isArray(services) && services.length > 0) {
    const found = services.find(
      (s: any) => s._id === trimmedServiceId || s.id === trimmedServiceId
    );
    if (found) {
      const isBloodTest =
        found.testCategory === 'Blood Test' || isLaboratoryTestService(found);
      if (isBloodTest) {
        const labCat = categories.find((c) => isLabCategoryLike(c)) || categories[0];
        return { category: labCat, selectedService: null, selectedTest: found };
      }
      const cId =
        typeof found.categoryId === 'object' && found.categoryId
          ? found.categoryId._id || (found.categoryId as any).id
          : found.categoryId;
      const cSlug =
        typeof found.categoryId === 'object' && found.categoryId
          ? found.categoryId.slug
          : (found as any).category?.slug;
      const matchedCat =
        categories.find(
          (c) => c._id === cId || (c as any).id === cId || (cSlug && c.slug === cSlug)
        ) || categories[0];
      return { category: matchedCat, selectedService: found, selectedTest: null };
    }
  }

  const trimmedQueryCat = String(queryCategory || '').trim();
  if (trimmedQueryCat) {
    const lowerQ = trimmedQueryCat.toLowerCase();
    const matched =
      categories.find(
        (c) =>
          c.slug === trimmedQueryCat ||
          c._id === trimmedQueryCat ||
          (isLabCategoryLike(trimmedQueryCat) && isLabCategoryLike(c)) ||
          c.name.toLowerCase().includes(lowerQ)
      ) || categories[0];
    return { category: matched, selectedService: null, selectedTest: null };
  }

  if (prevCategory) {
    const matchedPrev = categories.find(
      (c) =>
        c._id === prevCategory._id ||
        c.slug === prevCategory.slug ||
        (isLabCategoryLike(prevCategory) && isLabCategoryLike(c))
    );
    if (matchedPrev) {
      return { category: matchedPrev, selectedService: null, selectedTest: null };
    }
  }

  return { category: categories[0], selectedService: null, selectedTest: null };
}

export function isLaboratoryTestService(srv: any): boolean {
  if (!srv || typeof srv !== 'object') return false;
  const cat =
    srv.category && typeof srv.category === 'object'
      ? srv.category
      : srv.categoryId && typeof srv.categoryId === 'object'
      ? srv.categoryId
      : null;
  const slug = String(cat?.slug || srv.categorySlug || '').trim().toLowerCase();
  if (slug === 'lab-test' || slug === 'lab-tests') return true;
  const catName = String(cat?.name || srv.categoryName || '').trim().toLowerCase();
  return /^(lab|laboratory)[\s_-]*tests?$/.test(catName);
}

export function getSortableSellingPrice(srv: any): number {
  const raw = srv?.basePrice;
  if (raw === null || raw === undefined) return Number.POSITIVE_INFINITY;
  if (typeof raw === 'string' && raw.trim() === '') return Number.POSITIVE_INFINITY;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return Number.POSITIVE_INFINITY;
  return parsed;
}

export function compareLaboratoryServicesByPrice(a: any, b: any): number {
  const priceA = getSortableSellingPrice(a);
  const priceB = getSortableSellingPrice(b);
  if (priceA !== priceB) {
    if (priceA === Number.POSITIVE_INFINITY) return 1;
    if (priceB === Number.POSITIVE_INFINITY) return -1;
    return priceA - priceB;
  }
  const lowerA = String(a?.name || '').trim().toLowerCase();
  const lowerB = String(b?.name || '').trim().toLowerCase();
  if (lowerA < lowerB) return -1;
  if (lowerA > lowerB) return 1;
  const rawA = String(a?.name || '').trim();
  const rawB = String(b?.name || '').trim();
  if (rawA < rawB) return -1;
  if (rawA > rawB) return 1;
  return 0;
}

/**
 * Sorts Laboratory Test services by actual selling price (basePrice) ascending,
 * keeping ties alphabetical and invalid/missing prices last while preserving other categories.
 */
export function sortServicesWithLabPriceOrder<T>(services: T[]): T[] {
  if (!Array.isArray(services) || services.length <= 1) return services;
  const nonLab: T[] = [];
  const lab: T[] = [];
  for (const srv of services) {
    if (isLaboratoryTestService(srv)) {
      lab.push(srv);
    } else {
      nonLab.push(srv);
    }
  }
  lab.sort(compareLaboratoryServicesByPrice);
  return [...nonLab, ...lab];
}

export function extractCatalogErrorMessage(err: any, fallback = 'Unable to load healthcare services right now.'): string {
  if (!err) return fallback;
  if (typeof err?.response?.data === 'string' && isHtmlPayload(err.response.data, err.response?.headers?.['content-type'])) {
    return 'Catalog API returned HTML instead of JSON. Ensure Nginx /api/ proxy and API Gateway are running.';
  }
  const serverMsg = err?.response?.data?.message;
  if (typeof serverMsg === 'string' && serverMsg.trim()) {
    return serverMsg.trim();
  }
  if (typeof err?.message === 'string' && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
}
