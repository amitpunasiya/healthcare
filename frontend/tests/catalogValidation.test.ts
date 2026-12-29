import {
  compareLaboratoryServicesByPrice,
  extractCatalogErrorMessage,
  filterActiveServices,
  isLabCategoryLike,
  normalizePublicCategories,
  readBookingTargetServiceId,
  resolveWizardInitialSelection,
  sortServicesWithLabPriceOrder,
  validateCatalogArrayResponse,
} from '../src/utils/catalogValidation';
import { createDeduplicatedTtlLoader } from '../src/utils/catalogCache';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertThrows(fn: () => unknown, pattern: RegExp, message: string): void {
  try {
    fn();
  } catch (err: any) {
    if (!pattern.test(String(err?.message || ''))) {
      throw new Error(`${message}: unexpected error message "${err?.message}"`);
    }
    return;
  }
  throw new Error(`${message}: expected error to be thrown`);
}

// 1. Detects HTML fallback responses instead of silently returning empty lists
assertThrows(
  () =>
    validateCatalogArrayResponse(
      {
        status: 200,
        headers: { 'content-type': 'text/html' },
        data: '<!doctype html><html lang="en"><body>Vitlojas</body></html>',
      },
      'categories'
    ),
  /HTML instead of JSON/,
  'HTML SPA fallback on /api/v1/services/categories must throw'
);

assertThrows(
  () =>
    validateCatalogArrayResponse(
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
        data: { success: false, message: 'Catalog unavailable' },
      },
      'services'
    ),
  /Catalog unavailable/,
  'success: false payload must throw server message'
);

// 2. Validates PostgreSQL catalog response format & maps all 4 active categories cleanly
const cats = validateCatalogArrayResponse(
  {
    status: 200,
    headers: { 'content-type': 'application/json' },
    data: {
      success: true,
      categories: [
        { _id: '1', name: 'Physiotherapy', slug: 'physiotherapy', isActive: true, displayOrder: 1, description: 'P' },
        { _id: '2', name: 'Occupational Therapy', slug: 'occupational-therapy', isActive: true, displayOrder: 2, description: 'O' },
        { _id: '3', name: 'Elder Care', slug: 'elder-care', isActive: true, displayOrder: 3, description: 'E' },
        { _id: '4', name: 'Lab Test', slug: 'lab-test', isActive: true, displayOrder: 4, description: 'L' },
        { _id: '5', name: 'Child Care', slug: 'child-care', isActive: false, displayOrder: 0, description: 'C' },
      ],
    },
  },
  'categories'
);
const normalizedCats = normalizePublicCategories(cats);
assertEqual(
  normalizedCats.map((c) => c.slug),
  ['physiotherapy', 'occupational-therapy', 'elder-care', 'lab-test'],
  'Filters cleanly to the 4 supported categories'
);
assertEqual(
  normalizedCats.map((c) => c.name),
  ['Physiotherapy', 'Occupational Therapy', 'Elder Care', 'Laboratory Test'],
  'Normalizes Lab Test display name to Laboratory Test cleanly'
);

// 3. Preserves active services & extracts descriptive error messages
const srvs = validateCatalogArrayResponse(
  {
    status: 200,
    headers: { 'content-type': 'application/json' },
    data: {
      success: true,
      services: [
        { _id: 's1', name: 'Balance & Fall Prevention', isActive: true, basePrice: 450, description: '', categoryId: '1', serviceModesSupported: [], engagementTypesSupported: [], durationMinutes: 50 },
        { _id: 's2', name: 'Inactive Old Service', isActive: false, basePrice: 100, description: '', categoryId: '1', serviceModesSupported: [], engagementTypesSupported: [], durationMinutes: 30 },
      ],
    },
  },
  'services'
);
assertEqual(filterActiveServices(srvs).map((s) => s._id), ['s1'], 'Filters active services only');

assertEqual(
  extractCatalogErrorMessage({ message: 'Network Error' }),
  'Network Error',
  'Extracts network error string'
);

// 4. Sorts Laboratory Test services by selling price (basePrice) ascending, alphabetical ties, invalid last
const labCategory = { _id: 'cat-lab', name: 'Laboratory Test', slug: 'lab-test', isActive: true, displayOrder: 4, description: 'Labs' };
const physioCategory = { _id: 'cat-phys', name: 'Physiotherapy', slug: 'physiotherapy', isActive: true, displayOrder: 1, description: 'Physio' };
const unsortedMixed: any[] = [
  { _id: 'l1', name: 'TB GOLD', basePrice: 2000, originalPrice: 2500, category: labCategory, isActive: true },
  { _id: 'p1', name: 'Neuro Rehab', basePrice: 600, originalPrice: 800, category: physioCategory, isActive: true },
  { _id: 'l2', name: 'SGPT', basePrice: 120, originalPrice: 150, category: labCategory, isActive: true },
  { _id: 'l3', name: 'RBS', basePrice: 40, originalPrice: 100, category: labCategory, isActive: true },
  { _id: 'l4', name: 'Missing Price', basePrice: null, originalPrice: 90, category: labCategory, isActive: true },
  { _id: 'l5', name: 'FBS', basePrice: 40, originalPrice: 80, category: labCategory, isActive: true },
  { _id: 'p2', name: 'Balance & Fall Prevention', basePrice: 450, originalPrice: 600, category: physioCategory, isActive: true },
  { _id: 'l6', name: 'Anti SSA', basePrice: 2000, originalPrice: 2200, category: labCategory, isActive: true },
  { _id: 'l7', name: 'ANTI SSB', basePrice: 2000, originalPrice: 2200, category: labCategory, isActive: true },
];
assertEqual(
  sortServicesWithLabPriceOrder(unsortedMixed).map((s) => s._id),
  ['p1', 'p2', 'l5', 'l3', 'l2', 'l6', 'l7', 'l1', 'l4'],
  'Sorts Laboratory Tests by basePrice ASC, alphabetical tie-breaker, invalid price last while preserving Physiotherapy order'
);
assertEqual(
  compareLaboratoryServicesByPrice(
    { name: 'B', basePrice: 40, originalPrice: 999 },
    { name: 'A', basePrice: 40, originalPrice: 10 }
  ),
  1,
  'Comparator ties on basePrice ignoring originalPrice and sorts A before B'
);

// 5. HomePage ?serviceId=... and /book/:serviceId resolution opens Laboratory Test multi-test UI immediately
assertEqual(
  readBookingTargetServiceId(undefined, '?serviceId=8f63ebd2&mode=HOME_VISIT'),
  '8f63ebd2',
  'Extracts target serviceId from ?serviceId query parameter'
);
assertEqual(
  readBookingTargetServiceId('param-123', '?serviceId=8f63ebd2'),
  'param-123',
  'Route :serviceId parameter takes precedence cleanly'
);

const bookingCats: any[] = [
  physioCategory,
  { _id: 'cat-ot', name: 'Occupational Therapy', slug: 'occupational-therapy', isActive: true, displayOrder: 2, description: 'OT' },
  { _id: 'cat-elder', name: 'Elder Care', slug: 'elder-care', isActive: true, displayOrder: 3, description: 'Elder' },
  labCategory,
];
const labResolved = resolveWizardInitialSelection({
  categories: bookingCats,
  services: unsortedMixed,
  targetServiceId: 'l5', // FBS Lab Test
});
assertEqual(labResolved.category?._id, 'cat-lab', 'Lab Test ?serviceId opens Laboratory Test category on first load');
assertEqual(labResolved.selectedTest?._id, 'l5', 'Preselects requested Laboratory Test in multi-test cart');
assertEqual(labResolved.selectedService, null, 'Clears single non-lab service when Lab Test opens');

const physioResolved = resolveWizardInitialSelection({
  categories: bookingCats,
  services: unsortedMixed,
  targetServiceId: 'p2',
});
assertEqual(physioResolved.category?._id, 'cat-phys', 'Non-lab ?serviceId selects Physiotherapy');
assertEqual(physioResolved.selectedService?._id, 'p2', 'Preselects matching Physiotherapy service');

const aliasResolved = resolveWizardInitialSelection({
  categories: bookingCats,
  services: unsortedMixed,
  prevCategory: { _id: 'cat_lab_test', slug: 'lab-tests', name: 'Lab Tests' } as any,
});
assertEqual(aliasResolved.category?._id, 'cat-lab', 'Prevents legacy lab-tests alias from snapping back to Physiotherapy');
assertEqual(isLabCategoryLike({ slug: 'lab-test', name: 'Laboratory Test' }), true, 'Matches canonical Laboratory Test');

// Verify catalog loader deduplication, TTL cache, error non-caching, and force refresh
async function verifyCatalogLoader() {
  let calls = 0;
  let shouldFail = false;
  const loader = createDeduplicatedTtlLoader(async () => {
    calls += 1;
    if (shouldFail) throw new Error('429 rate limit');
    return { ok: calls };
  }, 30_000);

  const [a, b] = await Promise.all([loader.load(), loader.load()]);
  assertEqual(calls, 1, 'Concurrent catalog calls share one request');
  assertEqual(a.ok, 1, 'First caller receives payload');
  assertEqual(b.ok, 1, 'Second concurrent caller receives same payload');

  const c = await loader.load();
  assertEqual(calls, 1, 'Subsequent call within TTL uses cache');
  assertEqual(c.ok, 1, 'Cached value matches');

  const d = await loader.load({ force: true });
  assertEqual(calls, 2, 'Force refresh bypasses TTL cache');
  assertEqual(d.ok, 2, 'Force refresh returns fresh count');

  loader.clear();
  shouldFail = true;
  let threw = false;
  try {
    await loader.load();
  } catch {
    threw = true;
  }
  assertEqual(threw, true, 'Failure propagates cleanly');
  shouldFail = false;
  const recovered = await loader.load();
  assertEqual(recovered.ok, 4, 'Retry after failure executes fresh network fetch');
}

verifyCatalogLoader()
  .then(() => {
    console.log('✓ PASS: frontend catalogValidation unit tests');
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
