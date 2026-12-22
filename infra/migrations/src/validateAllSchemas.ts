import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

const ROOT_DIR = path.resolve(__dirname, '../../../');
const SERVICES = [
  'identity-service',
  'directory-service',
  'catalog-pricing-service',
  'booking-dispatch-service',
  'payment-ledger-service',
  'media-document-service',
  'notification-realtime-service',
  'compliance-support-service',
];

const prismaBin = path.resolve(
  __dirname,
  '../node_modules/.bin',
  process.platform === 'win32' ? 'prisma.cmd' : 'prisma'
);

let passed = 0;
let failed = 0;

console.log('=== Vitlojas Prisma Schema Validation Across All 8 Services ===\n');

for (const svc of SERVICES) {
  const schemaPath = path.join(ROOT_DIR, 'services', svc, 'prisma', 'schema.prisma');
  if (!fs.existsSync(schemaPath)) {
    console.error(`[FAIL] ${svc}: Missing schema at ${schemaPath}`);
    failed++;
    continue;
  }

  try {
    execSync(`"${prismaBin}" validate --schema="${schemaPath}"`, {
      stdio: 'pipe',
      env: { ...process.env, DATABASE_URL: `postgresql://postgres:postgres@localhost:5432/db_${svc.split('-')[0]}` },
    });
    console.log(`[PASS] ${svc}: prisma/schema.prisma validated cleanly`);
    passed++;
  } catch (err: any) {
    console.error(`[FAIL] ${svc}: Prisma validation error:\n${err.stderr?.toString() || err.message}`);
    failed++;
  }
}

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
