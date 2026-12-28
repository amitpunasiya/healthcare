import assert from 'node:assert/strict';
import {
  filterLabBookings,
  formatReportFileSize,
  isBookingEligibleForReport,
  REPORT_MAX_BYTES,
  validateReportFile,
} from '../src/utils/reportHelpers';

// 1. Report file validation (PDF, JPG, JPEG, PNG; <= 15 MB)
assert.equal(validateReportFile(null), 'Select a report file (PDF, JPG, JPEG, or PNG).');
assert.equal(validateReportFile({ name: 'cbc.pdf', type: 'application/pdf', size: 1024 }), null);
assert.equal(validateReportFile({ name: 'scan.JPEG', type: 'image/jpeg', size: 2048 }), null);
assert.equal(validateReportFile({ name: 'lipid.png', type: 'image/png', size: 4096 }), null);
assert.ok(validateReportFile({ name: 'scan.webp', type: 'image/webp', size: 1024 }));
assert.ok(validateReportFile({ name: 'payload.exe', type: 'application/octet-stream', size: 1024 }));
assert.ok(validateReportFile({ name: 'empty.pdf', type: 'application/pdf', size: 0 }));
assert.ok(validateReportFile({ name: 'huge.pdf', type: 'application/pdf', size: REPORT_MAX_BYTES + 1 }));

// 2. Booking eligibility check
assert.equal(isBookingEligibleForReport('SAMPLE_COLLECTED'), true);
assert.equal(isBookingEligibleForReport('REPORTS_PENDING'), true);
assert.equal(isBookingEligibleForReport('COMPLETED'), true);
assert.equal(isBookingEligibleForReport('CANCELLED'), false);
assert.equal(isBookingEligibleForReport('REJECTED'), false);

// 3. Search by Patient ID, Patient Name, Booking ID, Mobile Number
const sampleBookings = [
  {
    id: 'b-1',
    bookingNumber: 'CP-20261228-AAA1',
    customerId: 'cust-uuid-1',
    customerCarePulseId: 'CP-CUS-000101',
    customerDetails: { name: 'Riya Verma', phone: '9826011122' },
    items: [{ serviceName: 'Complete Blood Count' }],
  },
  {
    id: 'b-2',
    bookingNumber: 'CP-20261228-BBB2',
    customerId: 'cust-uuid-2',
    customerCarePulseId: 'CP-CUS-000202',
    customerDetails: { name: 'Amit Joshi', phone: '9977044556' },
    items: [{ serviceName: 'Thyroid Profile Total' }],
  },
];

assert.equal(filterLabBookings(sampleBookings, 'CP-CUS-000101').length, 1);
assert.equal(filterLabBookings(sampleBookings, 'amit joshi').length, 1);
assert.equal(filterLabBookings(sampleBookings, 'BBB2').length, 1);
assert.equal(filterLabBookings(sampleBookings, '9826011122').length, 1);
assert.equal(filterLabBookings(sampleBookings, 'Thyroid').length, 1);
assert.equal(filterLabBookings(sampleBookings, '').length, 2);

assert.equal(formatReportFileSize(1536), '1.5 KB');
assert.equal(formatReportFileSize(2 * 1024 * 1024), '2.00 MB');

console.log('✓ PASS: frontend reportHelpers unit tests');
