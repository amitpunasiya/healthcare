import {
  compareLaboratoryServicesByPrice,
  getSortableSellingPrice,
  isLaboratoryTestService,
  sortServicesWithLabPriceOrder,
} from '../src/utils/serviceSorting';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

const labCat = { _id: 'cat-lab', slug: 'lab-test', name: 'Laboratory Test' };
const occCat = { _id: 'cat-occ', slug: 'occupational-therapy', name: 'Occupational Therapy' };

const sample = [
  { _id: 'l1', name: 'HISTOPATHOLOGY SPECIAL', basePrice: 3200, originalPrice: 4000, category: labCat },
  { _id: 'o1', name: 'Fine Motor Rehabilitation', basePrice: 600, originalPrice: 750, category: occCat },
  { _id: 'l2', name: 'Invalid Bad', basePrice: 'invalid', originalPrice: 100, category: labCat },
  { _id: 'l3', name: 'RBS', basePrice: 40, originalPrice: 100, category: labCat },
  { _id: 'l4', name: 'FBS', basePrice: 40, originalPrice: 50, category: labCat },
  { _id: 'l5', name: 'ALBUMIN', basePrice: 120, originalPrice: 150, category: labCat },
  { _id: 'l6', name: 'ESR', basePrice: 80, originalPrice: 90, category: labCat },
  { _id: 'o2', name: 'ADL Training', basePrice: 500, originalPrice: 600, category: occCat },
];

assertEqual(getSortableSellingPrice(sample[3]), 40, 'Uses basePrice rather than originalPrice');
assertEqual(getSortableSellingPrice(sample[2]), Number.POSITIVE_INFINITY, 'Invalid price -> Infinity');
assertEqual(isLaboratoryTestService(sample[0]), true, 'Detects Laboratory Test item');
assertEqual(isLaboratoryTestService(sample[1]), false, 'Preserves Occupational Therapy item');

assertEqual(
  sortServicesWithLabPriceOrder(sample).map((s) => s._id),
  ['o1', 'o2', 'l4', 'l3', 'l6', 'l5', 'l1', 'l2'],
  'Sorts Admin Laboratory Tests by basePrice ASC, alphabetical ties, invalid last while preserving other categories'
);

assertEqual(
  compareLaboratoryServicesByPrice({ name: 'RBS', basePrice: 40 }, { name: 'PPBS', basePrice: 40 }),
  1,
  'Comparator ties on basePrice alphabetically'
);

console.log('✓ PASS: admin serviceSorting unit tests');
