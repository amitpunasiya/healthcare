const fs = require('fs');
const path = require('path');

const dir = path.resolve(__dirname, '../mobile/src');

function walk(currentDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts'))) {
      // Don't rebrand client.ts AsyncStorage keys or types/index.ts internal identifiers
      if (entry.name === 'index.ts' && currentDir.endsWith('types')) continue;
      
      let content = fs.readFileSync(fullPath, 'utf8');
      let original = content;

      content = content.replace(/CarePulse Specialist/g, 'Vitlojas Specialist');
      content = content.replace(/CarePulse Safe Matching/g, 'Vitlojas Safe Matching');
      content = content.replace(/CarePulse Partner Portal/g, 'Vitlojas Partner Portal');
      content = content.replace(/CarePulse Provider v1\.0/g, 'Vitlojas Provider v1.0');
      content = content.replace(/CarePulse Provider/g, 'Vitlojas Provider');
      content = content.replace(/CarePulse Customer Account/g, 'Vitlojas Customer Account');
      content = content.replace(/CarePulse Customer/g, 'Vitlojas Customer');
      content = content.replace(/CarePulse Patient/g, 'Vitlojas Patient');
      content = content.replace(/CarePulse Verified Guarantee/g, 'Vitlojas Verified Guarantee');
      content = content.replace(/CarePulse Verified/g, 'Vitlojas Verified');
      content = content.replace(/CarePulse Help Center/g, 'Vitlojas Help Center');
      content = content.replace(/CarePulse Assistance/g, 'Vitlojas Assistance');
      content = content.replace(/CarePulse support/g, 'Vitlojas support');
      content = content.replace(/CarePulse Support/g, 'Vitlojas Support');
      content = content.replace(/CarePulse servers/g, 'Vitlojas servers');
      content = content.replace(/CarePulse database/g, 'Vitlojas database');
      content = content.replace(/CarePulse operational share/g, 'Vitlojas operational share');
      content = content.replace(/CarePulse network/g, 'Vitlojas network');
      content = content.replace(/Welcome to CarePulse/g, 'Welcome to Vitlojas');
      content = content.replace(/log out of CarePulse/g, 'log out of Vitlojas');
      content = content.replace(/Sign Out of CarePulse/g, 'Sign Out of Vitlojas');
      content = content.replace(/CarePulse ID Copied/g, 'Vitlojas ID Copied');
      content = content.replace(/CAREPULSE ID/g, 'VITLOJAS ID');
      content = content.replace(/CarePulse ID/g, 'Vitlojas ID');
      content = content.replace(/CarePulse Alerts/g, 'Vitlojas Alerts');
      content = content.replace(/CarePulse Announcements/g, 'Vitlojas Announcements');
      content = content.replace(/support@carepulse\.in/g, 'support@vitlojas.com');
      content = content.replace(/support@carepulse\.com/g, 'support@vitlojas.com');

      if (content !== original) {
        fs.writeFileSync(fullPath, content, 'utf8');
        console.log(`[Mobile Rebranded] ${path.relative(dir, fullPath)}`);
      }
    }
  }
}

walk(dir);
console.log('Mobile rebranding pass complete.');

