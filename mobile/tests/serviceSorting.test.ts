import {
  compareLaboratoryServicesByPrice,
  getSortableSellingPrice,
  isLabCategoryLike,
  isLaboratoryTestService,
  sortServicesWithLabPriceOrder,
} from '../src/utils/serviceSorting';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

const labCat = { _id: 'cat-lab', slug: 'lab-test', name: 'Laboratory Test' };
const elderCat = { _id: 'cat-elder', slug: 'elder-care', name: 'Elder Care' };

const sample = [
  { _id: 'l1', name: 'TB GOLD', basePrice: 2000, originalPrice: 2500, categoryId: labCat },
  { _id: 'e1', name: '24/7 Caregiver', basePrice: 1200, originalPrice: 1500, categoryId: elderCat },
  { _id: 'l2', name: 'Missing Price', basePrice: undefined, originalPrice: 100, categoryId: labCat },
  { _id: 'l3', name: 'PPBS', basePrice: 40, originalPrice: 120, categoryId: labCat },
  { _id: 'l4', name: 'FBS', basePrice: 40, originalPrice: 80, categoryId: labCat },
  { _id: 'l5', name: 'ALBUMIN', basePrice: 120, originalPrice: 150, categoryId: labCat },
  { _id: 'e2', name: 'Companion Visit', basePrice: 500, originalPrice: 600, categoryId: elderCat },
  { _id: 'l6', name: 'Anti SSA', basePrice: 2000, originalPrice: 2100, categoryId: labCat },
];

assertEqual(getSortableSellingPrice(sample[3]), 40, 'Uses basePrice rather than originalPrice');
assertEqual(getSortableSellingPrice(sample[2]), Number.POSITIVE_INFINITY, 'Missing price maps to Infinity');
assertEqual(isLaboratoryTestService(sample[0]), true, 'Identifies Laboratory Test service');
assertEqual(isLaboratoryTestService(sample[1]), false, 'Preserves non-lab category');

assertEqual(
  sortServicesWithLabPriceOrder(sample).map((s) => s._id),
  ['e1', 'e2', 'l4', 'l3', 'l5', 'l6', 'l1', 'l2'],
  'Sorts Laboratory Tests by basePrice ASC, alphabetical ties, invalid last, preserving Elder Care'
);

assertEqual(
  compareLaboratoryServicesByPrice({ name: 'RBS', basePrice: 40 }, { name: 'PPBS', basePrice: 40 }),
  1,
  'Tie-breaker orders PPBS before RBS'
);

assertEqual(isLabCategoryLike({ slug: 'lab-test', name: 'Laboratory Test' }), true, 'Matches canonical lab category');
assertEqual(isLabCategoryLike({ slug: 'lab-tests', name: 'Lab Tests' }), true, 'Matches legacy lab-tests slug alias');
assertEqual(isLabCategoryLike({ slug: 'physiotherapy', name: 'Physiotherapy' }), false, 'Excludes non-lab category');

console.log('✓ PASS: mobile serviceSorting unit tests');
