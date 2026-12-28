import {
  findComplaintsForReport,
  formatBytes,
  getDeliveryBadgeMeta,
  getRecordStatusBadgeMeta,
  isReportRelatedComplaint,
  normalizeAdminReport,
} from '../src/utils/labReportAdminHelpers';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
  }
}

const rep = normalizeAdminReport({
  id: 'rep-adm-1',
  bookingId: 'bk-101',
  bookingNumber: 'CP-LAB-101',
  customerId: 'cus-101',
  patientCarePulseId: 'CP-CUS-0009',
  patientName: 'Ananya Verma',
  patientPhone: '9826099999',
  labId: 'lab-1',
  labName: 'Indore Diagnostics',
  testName: 'Thyroid Profile Total',
  reportTitle: 'Thyroid Profile Report',
  fileName: 'thyroid.pdf',
  fileType: 'application/pdf',
  fileSize: 524288,
  status: 'ACTIVE',
  version: 2,
  deliveryStatus: 'DELIVERED',
  viewedAt: '2026-12-28T11:30:00.000Z',
  uploadedAt: '2026-12-28T11:00:00.000Z',
});

assertEqual(rep.isViewed, true, 'Admin report isViewed reflects viewedAt');
assertEqual(getDeliveryBadgeMeta(rep.deliveryStatus), { label: 'Delivered', variant: 'success' }, 'Delivery badge');
assertEqual(getRecordStatusBadgeMeta('SUPERSEDED'), { label: 'Replaced', variant: 'warning' }, 'Replaced badge');
assertEqual(formatBytes(rep.fileSize), '512.0 KB', 'Byte formatting');

const complaints = [
  {
    _id: 'cmp-1',
    complaintNumber: 'CMP-1001',
    bookingId: { _id: 'bk-101', bookingNumber: 'CP-LAB-101' },
    category: 'Quality Issue',
    description: 'Wrong age printed on my blood test report',
    reporterId: { _id: 'cus-101', carePulseId: 'CP-CUS-0009' },
  },
  {
    _id: 'cmp-2',
    complaintNumber: 'CMP-1002',
    bookingId: { _id: 'bk-other', bookingNumber: 'CP-OTHER-2' },
    category: 'Billing',
    description: 'Cash receipt not received for physio visit',
    reporterId: { _id: 'cus-other', carePulseId: 'CP-CUS-0099' },
  },
];

assertEqual(isReportRelatedComplaint(complaints[0]), true, 'Detects report keyword in complaint');
assertEqual(isReportRelatedComplaint(complaints[1]), false, 'Does not misclassify unrelated physio complaint');

const matched = findComplaintsForReport(complaints, rep);
assertEqual(matched.map((m) => m._id), ['cmp-1'], 'Matches booking complaint strictly to target report');

console.log('✓ PASS: admin labReportAdminHelpers unit tests');
