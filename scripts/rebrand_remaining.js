const fs = require('fs');
const path = require('path');

const fileUpdates = [
  // FRONTEND
  {
    path: 'frontend/src/pages/HelpSupportPage.tsx',
    replacements: [
      { from: 'Thank you for contacting CarePulse.', to: 'Thank you for contacting Vitlojas.' },
      { from: '{/* CarePulse AI Chatbot Box */}', to: '{/* Vitlojas AI Chatbot Box */}' },
      { from: '<span>CarePulse assistant is typing...</span>', to: '<span>Vitlojas assistant is typing...</span>' },
      { from: 'CarePulse Support Helpline', to: 'Vitlojas Support Helpline' },
    ]
  },
  {
    path: 'frontend/src/pages/ProviderComplaintsPage.tsx',
    replacements: [
      { from: 'CarePulse Administrative Council', to: 'Vitlojas Administrative Council' },
      { from: '<strong>CarePulse Admin Response:</strong>', to: '<strong>Vitlojas Admin Response:</strong>' },
      { from: 'CarePulse admin will verify', to: 'Vitlojas admin will verify' },
      { from: 'CarePulse Help Center', to: 'Vitlojas Help Center' }
    ]
  },
  {
    path: 'frontend/src/pages/ProviderDashboard.tsx',
    replacements: [
      { from: 'CarePulse commission accumulated', to: 'Vitlojas commission accumulated' },
      { from: 'CarePulse Commission', to: 'Vitlojas Commission' },
      { from: 'CarePulse Platform Fee', to: 'Vitlojas Platform Fee' },
      { from: 'carepulse.pay@icici', to: 'vitlojas.pay@icici' },
    ]
  },
  {
    path: 'frontend/src/pages/ProviderEarningsPage.tsx',
    replacements: [
      { from: 'CarePulse commission', to: 'Vitlojas commission' },
      { from: 'Total CarePulse Platform Charges', to: 'Total Vitlojas Platform Charges' },
      { from: 'CarePulse Platform Fee:', to: 'Vitlojas Platform Fee:' },
      { from: 'carepulse.pay@icici', to: 'vitlojas.pay@icici' }
    ]
  },
  {
    path: 'frontend/src/pages/ProviderHelpSupportPage.tsx',
    replacements: [
      { from: 'CarePulse Specialist Helpdesk', to: 'Vitlojas Specialist Helpdesk' },
      { from: 'CarePulse Provider Support', to: 'Vitlojas Provider Support' }
    ]
  },

  // ADMIN
  {
    path: 'admin/src/pages/GlobalUserSearchPage.tsx',
    replacements: [
      { from: 'across CarePulse IDs', to: 'across Vitlojas IDs' },
      { from: 'by full CarePulse ID', to: 'by full Vitlojas ID' },
      { from: '<strong style={{ color: \'#64748b\' }}>CarePulse ID:</strong>', to: '<strong style={{ color: \'#64748b\' }}>Vitlojas ID:</strong>' },
      { from: '<th style={{ padding: \'0.6rem 0.8rem\' }}>Reporter CarePulse ID</th>', to: '<th style={{ padding: \'0.6rem 0.8rem\' }}>Reporter Vitlojas ID</th>' },
      { from: '<th style={{ padding: \'0.6rem 0.8rem\' }}>Reported CarePulse ID</th>', to: '<th style={{ padding: \'0.6rem 0.8rem\' }}>Reported Vitlojas ID</th>' }
    ]
  },
  {
    path: 'admin/src/pages/NotificationManagementPage.tsx',
    replacements: [
      { from: 'through CarePulse with zero advance payment.', to: 'through Vitlojas with zero advance payment.' },
      { from: 'in your CarePulse dashboard.', to: 'in your Vitlojas dashboard.' },
      { from: '>CarePulse</span>', to: '>Vitlojas</span>' },
      { from: "'CarePulse Platform'", to: "'Vitlojas Platform'" },
      { from: '"CarePulse Platform"', to: '"Vitlojas Platform"' },
    ]
  },
  {
    path: 'admin/src/pages/ServiceManagementPage.tsx',
    replacements: [
      { from: 'CarePulse Commission', to: 'Vitlojas Commission' },
      { from: 'CarePulse platform commission is fully protected', to: 'Vitlojas platform commission is fully protected' },
      { from: 'Split between CarePulse and Provider', to: 'Split between Vitlojas and Provider' },
      { from: '= CarePulse ₹', to: '= Vitlojas ₹' }
    ]
  },

  // MOBILE
  {
    path: 'mobile/src/components/common/ProviderProfileModal.tsx',
    replacements: [
      { from: 'verified by CarePulse.', to: 'verified by Vitlojas.' }
    ]
  },
  {
    path: 'mobile/src/screens/common/ReportIssueScreen.tsx',
    replacements: [
      { from: 'CarePulse takes safety allegations with zero tolerance.', to: 'Vitlojas takes safety allegations with zero tolerance.' }
    ]
  },
  {
    path: 'mobile/src/screens/common/ShareInviteScreen.tsx',
    replacements: [
      { from: 'Join CarePulse Healthcare', to: 'Join Vitlojas Healthcare' },
      { from: 'Invite friends & family to CarePulse', to: 'Invite friends & family to Vitlojas' },
      { from: 'CarePulse - Home Healthcare Services', to: 'Vitlojas - Home Healthcare Services' },
      { from: 'My CarePulse Invite Code:', to: 'My Vitlojas Invite Code:' },
      { from: 'title: \'CarePulse Referral Code\'', to: 'title: \'Vitlojas Referral Code\'' },
      { from: 'Invite Friends & Family to CarePulse', to: 'Invite Friends & Family to Vitlojas' },
      { from: 'Invite your friends to CarePulse', to: 'Invite your friends to Vitlojas' },
      { from: 'CarePulse par trusted healthcare', to: 'Vitlojas par trusted healthcare' },
      { from: '📤 Share CarePulse', to: '📤 Share Vitlojas' },
      { from: 'personalized CarePulse invite link', to: 'personalized Vitlojas invite link' },
      { from: 'Friends Install CarePulse', to: 'Friends Install Vitlojas' }
    ]
  },
  {
    path: 'mobile/src/screens/common/SupportChatScreen.tsx',
    replacements: [
      { from: 'CarePulse Assistant', to: 'Vitlojas Assistant' },
      { from: 'CarePulse Assistant is typing...', to: 'Vitlojas Assistant is typing...' }
    ]
  },
  {
    path: 'mobile/src/screens/customer/BookingDetailScreen.tsx',
    replacements: [
      { from: 'Thank you for choosing CarePulse!', to: 'Thank you for choosing Vitlojas!' },
      { from: 'CarePulse Helpdesk', to: 'Vitlojas Helpdesk' }
    ]
  },
  {
    path: 'mobile/src/screens/provider/ProviderBookingDetailsScreen.tsx',
    replacements: [
      { from: 'CarePulse Platform Fee', to: 'Vitlojas Platform Fee' },
      { from: 'shown on their CarePulse app', to: 'shown on their Vitlojas app' }
    ]
  },
  {
    path: 'mobile/src/screens/provider/ProviderDashboardScreen.tsx',
    replacements: [
      { from: 'carepulse.pay@upi', to: 'vitlojas.pay@upi' },
      { from: 'shown on their CarePulse app', to: 'shown on their Vitlojas app' },
      { from: 'CarePulse commission', to: 'Vitlojas commission' }
    ]
  },
  {
    path: 'mobile/src/screens/provider/ProviderPendingBookingsScreen.tsx',
    replacements: [
      { from: 'verified by CarePulse Compliance.', to: 'verified by Vitlojas Compliance.' }
    ]
  },
  {
    path: 'mobile/src/screens/provider/ProviderProfileScreen.tsx',
    replacements: [
      { from: 'authenticated by CarePulse Compliance.', to: 'authenticated by Vitlojas Compliance.' },
      { from: 'CarePulse compliant cloud storage.', to: 'Vitlojas compliant cloud storage.' }
    ]
  }
];

let totalModified = 0;
fileUpdates.forEach(item => {
  const fullPath = path.resolve(item.path);
  if (!fs.existsSync(fullPath)) {
    console.warn('File not found:', item.path);
    return;
  }
  let content = fs.readFileSync(fullPath, 'utf8');
  let modified = false;
  item.replacements.forEach(r => {
    if (content.includes(r.from)) {
      content = content.split(r.from).join(r.to);
      modified = true;
    }
  });
  if (modified) {
    fs.writeFileSync(fullPath, content, 'utf8');
    console.log('[OK] Updated:', item.path);
    totalModified++;
  } else {
    console.log('[SKIP] No matches or already updated:', item.path);
  }
});

console.log(`\nCompleted remaining user-facing rebranding in ${totalModified} files.`);

