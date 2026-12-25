/**
 * Deterministic sorting helpers for catalog services.
 * Ensures all Laboratory Test services are ordered by actual selling price (basePrice)
 * ascending, with equal prices sorted alphabetically by name and missing/invalid prices last.
 * Services in other categories preserve their existing order.
 */

export function isLaboratoryTestService(srv: any): boolean {
  if (!srv || typeof srv !== 'object') return false;
  const cat = srv.category && typeof srv.category === 'object'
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
 * Sorts Laboratory Test services by selling price ascending (name tie-breaker,
 * invalid/missing prices last) while leaving all other categories in their original order.
 */
export function sortCatalogServices<T>(services: T[]): T[] {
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
