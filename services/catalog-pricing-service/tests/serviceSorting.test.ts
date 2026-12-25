import {
  compareLaboratoryServicesByPrice,
  getSortableSellingPrice,
  isLaboratoryTestService,
  sortCatalogServices,
} from '../src/utils/serviceSorting';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

const labCat = { id: 'lab-uuid', slug: 'lab-test', name: 'Laboratory Test' };
const physioCat = { id: 'phys-uuid', slug: 'physiotherapy', name: 'Physiotherapy' };

const sample = [
  { id: '1', name: 'TB GOLD', basePrice: 2000, originalPrice: 2500, category: labCat },
  { id: '2', name: 'Missing Price Test', basePrice: null, originalPrice: 500, category: labCat },
  { id: '3', name: 'SGPT', basePrice: 120, originalPrice: 150, category: labCat },
  { id: '4', name: 'RBS', basePrice: 40, originalPrice: 100, category: labCat },
  { id: '5', name: 'Balance & Fall Prevention', basePrice: 450, originalPrice: 600, category: physioCat },
  { id: '6', name: 'FBS', basePrice: 40, originalPrice: 50, category: labCat },
  { id: '7', name: 'Invalid Negative', basePrice: -10, originalPrice: 100, category: labCat },
  { id: '8', name: 'ALBUMIN', basePrice: 120, originalPrice: 150, category: labCat },
  { id: '9', name: 'Anti SSA', basePrice: 2000, originalPrice: 2500, category: labCat },
  { id: '10', name: 'Geriatric Physiotherapy', basePrice: 450, originalPrice: 600, category: physioCat },
  { id: '11', name: 'Anti SSB', basePrice: 2000, originalPrice: 2500, category: labCat },
  { id: '12', name: 'NaN Price', basePrice: 'bad', originalPrice: 90, category: labCat },
];

// 1. Selling price used (not originalPrice); invalid/missing prices become Infinity
assertEqual(getSortableSellingPrice(sample[3]), 40, 'Uses basePrice rather than originalPrice');
assertEqual(getSortableSellingPrice(sample[1]), Number.POSITIVE_INFINITY, 'Null price -> Infinity');
assertEqual(getSortableSellingPrice(sample[6]), Number.POSITIVE_INFINITY, 'Negative price -> Infinity');
assertEqual(getSortableSellingPrice(sample[11]), Number.POSITIVE_INFINITY, 'NaN price -> Infinity');

// 2. Category identification preserves non-lab services intact
assertEqual(isLaboratoryTestService(sample[0]), true, 'Recognizes Laboratory Test service');
assertEqual(isLaboratoryTestService(sample[4]), false, 'Excludes Physiotherapy service');

// 3. Sorted order: non-lab preserved in original order, then lab tests basePrice ASC, name ASC, invalid last
const sorted = sortCatalogServices(sample);
assertEqual(
  sorted.map((s) => s.id),
  ['5', '10', '6', '4', '8', '3', '9', '11', '1', '7', '2', '12'],
  'Sorts Laboratory Tests strictly by basePrice ASC, alphabetical ties, invalid last while keeping Physiotherapy order untouched'
);

// Direct comparator check
const onlyLab = sample.filter(isLaboratoryTestService).sort(compareLaboratoryServicesByPrice);
assertEqual(onlyLab[0].name, 'FBS', 'Lowest price alphabetical first is FBS');
assertEqual(onlyLab[1].name, 'RBS', 'Equal lowest price alphabetical second is RBS');
assertEqual(onlyLab[onlyLab.length - 1].name, 'NaN Price', 'Invalid/missing price last alphabetically');

console.log('✓ PASS: backend serviceSorting unit tests');
