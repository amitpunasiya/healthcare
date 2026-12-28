import {
  filterAndSortMobileReports,
  formatDeliveryStatusLabel,
  formatFileSize,
  normalizeMobileReport,
  resolveAbsoluteReportUrl,
  resolveNotificationDeepLink,
  sanitizeSafeFilename,
} from '../src/utils/labReportHelpers';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
  }
}

// 1. Report normalization maps canonical PostgreSQL & legacy fields identically
const rep = normalizeMobileReport({
  id: 'rep-123',
  reportTitle: 'Complete Blood Count (CBC)',
  testName: 'CBC Panel',
  description: 'Fasting morning sample',
  labName: 'Indore Central Diagnostics',
  bookingId: 'bk-987654321',
  bookingNumber: 'BK-2026-0042',
  fileType: 'application/pdf',
  fileName: 'cbc-report.pdf',
  fileSize: 204800,
  deliveryStatus: 'DELIVERED',
  status: 'ACTIVE',
  version: 2,
  viewedAt: null,
  createdAt: '2026-12-28T10:00:00.000Z',
});

assertEqual(rep.id, 'rep-123', 'Normalized ID');
assertEqual(rep.reportTitle, 'Complete Blood Count (CBC)', 'Report title');
assertEqual(rep.testName, 'CBC Panel', 'Test name');
assertEqual(rep.labName, 'Indore Central Diagnostics', 'Lab name');
assertEqual(rep.bookingNumber, 'BK-2026-0042', 'Booking number');
assertEqual(rep.isPdf, true, 'PDF detection');
assertEqual(rep.isImage, false, 'Not an image');
assertEqual(rep.isViewed, false, 'Unviewed report shows isViewed=false');
assertEqual(rep.fileSizeLabel, '200.0 KB', 'Formatted size');
assertEqual(rep.deliveryStatusLabel, 'Delivered', 'Delivery label');

const imgRep = normalizeMobileReport({
  _id: 'rep-img-1',
  title: 'Chest X-Ray Scan',
  mimeType: 'image/jpeg',
  originalFilename: 'xray.jpg',
  viewedAt: '2026-12-28T11:00:00.000Z',
});
assertEqual(imgRep.isPdf, false, 'Image is not PDF');
assertEqual(imgRep.isImage, true, 'JPEG detected as image');
assertEqual(imgRep.isViewed, true, 'Viewed report detected');

// 2. Signed backend stream URL resolution never duplicates /api/v1
assertEqual(
  resolveAbsoluteReportUrl(
    '/api/v1/reports/rep-123/download?inline=false&token=abc',
    'http://192.168.29.14:5000/api/v1'
  ),
  'http://192.168.29.14:5000/api/v1/reports/rep-123/download?inline=false&token=abc',
  'Resolves /api/v1 relative URL against LAN base URL'
);
assertEqual(
  resolveAbsoluteReportUrl(
    '/reports/rep-123/download?inline=true&token=xyz',
    'https://vitlojas.com/api/v1/'
  ),
  'https://vitlojas.com/api/v1/reports/rep-123/download?inline=true&token=xyz',
  'Resolves /reports relative URL against production API URL'
);
assertEqual(
  resolveAbsoluteReportUrl(
    'https://vitlojas.com/api/v1/reports/rep-123/download?token=1',
    'http://localhost:5000/api/v1'
  ),
  'https://vitlojas.com/api/v1/reports/rep-123/download?token=1',
  'Preserves absolute HTTPS URLs'
);

// 3. Safe filename sanitization for Android/iOS local filesystem
assertEqual(
  sanitizeSafeFilename('../../Blood Test: Report?.pdf', true, '550e8400-e29b-41d4-a716-446655440000'),
  'Blood_Test_Report_55440000.pdf',
  'Sanitizes unsafe path chars & appends report suffix'
);
// Direct exact assertion on clean stem:
assertEqual(
  sanitizeSafeFilename('CBC Report 2026', false, 'rep12345678', 'image/png'),
  'CBC_Report_2026_12345678.png',
  'Appends .png extension when missing'
);

// 4. Filter, search, and notification focus pinning
const filtered = filterAndSortMobileReports(
  [
    {
      id: 'old-viewed',
      reportTitle: 'Thyroid Profile',
      labName: 'City Lab',
      bookingNumber: 'BK-001',
      viewedAt: '2026-12-27T10:00:00.000Z',
      createdAt: '2026-12-27T09:00:00.000Z',
    },
    {
      id: 'new-unviewed',
      reportTitle: 'Lipid Profile',
      labName: 'Indore Lab',
      bookingNumber: 'BK-002',
      viewedAt: null,
      createdAt: '2026-12-28T08:00:00.000Z',
    },
  ],
  { filter: 'NEW', focusReportId: 'new-unviewed' }
);
assertEqual(filtered.map((r) => r.id), ['new-unviewed'], 'NEW filter returns only unread reports');

const focused = filterAndSortMobileReports(
  [
    { id: 'r1', reportTitle: 'A', createdAt: '2026-12-28T12:00:00.000Z' },
    { id: 'r2', reportTitle: 'B', createdAt: '2026-12-27T12:00:00.000Z' },
  ],
  { focusReportId: 'r2' }
);
assertEqual(focused.map((r) => r.id), ['r2', 'r1'], 'Focus reportId pins target report first');

// 5. Push / in-app notification deep link resolution (cold, warm, NotificationScreen)
assertEqual(
  resolveNotificationDeepLink({
    type: 'LAB_REPORT_READY',
    reportId: 'rep-999',
    bookingId: 'bk-888',
    actionUrl: '/my-reports?reportId=rep-999',
  }),
  { screen: 'MyLabReports', params: { reportId: 'rep-999', bookingId: 'bk-888' } },
  'Lab report push routes to MyLabReports with reportId'
);
assertEqual(
  resolveNotificationDeepLink({ actionUrl: '/my-reports?reportId=rep-555' }, 'CUSTOMER'),
  { screen: 'MyLabReports', params: { reportId: 'rep-555', bookingId: undefined } },
  'actionUrl /my-reports routes to MyLabReports even without explicit screen'
);
assertEqual(
  resolveNotificationDeepLink({ bookingId: 'bk-100' }, 'CUSTOMER'),
  { screen: 'BookingDetail', params: { bookingId: 'bk-100' } },
  'Customer booking notification routes to BookingDetail'
);
assertEqual(
  resolveNotificationDeepLink({ bookingId: 'bk-100' }, 'PROVIDER'),
  { screen: 'ProviderBookingDetails', params: { bookingId: 'bk-100' } },
  'Provider booking notification routes to ProviderBookingDetails'
);
assertEqual(
  formatFileSize(1572864),
  '1.50 MB',
  'Formats MB nicely'
);
assertEqual(
  formatDeliveryStatusLabel('SENT', 'SUPERSEDED'),
  'Replaced Version',
  'Formats superseded label clearly'
);

console.log('✓ PASS: mobile labReportHelpers & deep link resolution unit tests');
