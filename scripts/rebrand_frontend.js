const fs = require('fs');
const path = require('path');

const dir = path.resolve(__dirname, '../frontend/src');

function walk(currentDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts') || entry.name.endsWith('.css'))) {
      let content = fs.readFileSync(fullPath, 'utf8');
      let original = content;

      // Safe user-facing replacements
      content = content.replace(/CarePulse Partner Portal/g, 'Vitlojas Partner Portal');
      content = content.replace(/CarePulse Partner Operations/g, 'Vitlojas Partner Operations');
      content = content.replace(/CarePulse Partner Line/g, 'Vitlojas Partner Line');
      content = content.replace(/CarePulse Partner Specialist/g, 'Vitlojas Partner Specialist');
      content = content.replace(/CarePulse Partner Payout/g, 'Vitlojas Partner Payout');
      content = content.replace(/CarePulse Partner/g, 'Vitlojas Partner');
      content = content.replace(/CarePulse Customer Account/g, 'Vitlojas Customer Account');
      content = content.replace(/CarePulse Customer/g, 'Vitlojas Customer');
      content = content.replace(/CarePulse Patient/g, 'Vitlojas Patient');
      content = content.replace(/CarePulse patient account/g, 'Vitlojas patient account');
      content = content.replace(/CarePulse profile/g, 'Vitlojas profile');
      content = content.replace(/CarePulse database/g, 'Vitlojas database');
      content = content.replace(/CarePulse servers/g, 'Vitlojas servers');
      content = content.replace(/CarePulse compliance administrators/g, 'Vitlojas compliance administrators');
      content = content.replace(/CarePulse verification administrators/g, 'Vitlojas verification administrators');
      content = content.replace(/CarePulse administrative desk/g, 'Vitlojas administrative desk');
      content = content.replace(/CarePulse AI Support Assistant/g, 'Vitlojas AI Support Assistant');
      content = content.replace(/CarePulse Support Bot/g, 'Vitlojas Support Bot');
      content = content.replace(/CarePulse Assistant/g, 'Vitlojas Assistant');
      content = content.replace(/CarePulse 24\/7 Priority Support/g, 'Vitlojas 24/7 Priority Support');
      content = content.replace(/CarePulse Priority Support/g, 'Vitlojas Priority Support');
      content = content.replace(/CarePulse Support/g, 'Vitlojas Support');
      content = content.replace(/Install CarePulse App/g, 'Install Vitlojas App');
      content = content.replace(/native CarePulse app/g, 'native Vitlojas app');
      content = content.replace(/CarePulse Home Visit Booking/g, 'Vitlojas Home Visit Booking');
      content = content.replace(/CarePulse Mobile Booking/g, 'Vitlojas Mobile Booking');
      content = content.replace(/CarePulse Diagnostic Center/g, 'Vitlojas Diagnostic Center');
      content = content.replace(/CarePulse Verified Guarantee/g, 'Vitlojas Verified Guarantee');
      content = content.replace(/approved by CarePulse/g, 'approved by Vitlojas');
      content = content.replace(/using CarePulse/g, 'using Vitlojas');
      content = content.replace(/across CarePulse/g, 'across Vitlojas');
      content = content.replace(/CarePulse is not a substitute/g, 'Vitlojas is not a substitute');
      content = content.replace(/CarePulse is not a replacement/g, 'Vitlojas is not a replacement');
      content = content.replace(/CarePulse support is not/g, 'Vitlojas support is not');
      content = content.replace(/How are CarePulse healthcare specialists verified/g, 'How are Vitlojas healthcare specialists verified');
      content = content.replace(/CarePulse Marketplace/g, 'Vitlojas Marketplace');
      content = content.replace(/CarePulse marketplace/g, 'Vitlojas marketplace');
      content = content.replace(/support@carepulse\.in/g, 'support@vitlojas.com');
      content = content.replace(/support@carepulse\.com/g, 'support@vitlojas.com');
      content = content.replace(/CarePulse ID:/g, 'Vitlojas ID:');
      content = content.replace(/CarePulse ID on your/g, 'Vitlojas ID on your');
      content = content.replace(/CUSTOMER CAREPULSE ID/g, 'CUSTOMER VITLOJAS ID');
      content = content.replace(/PROVIDER CAREPULSE ID/g, 'PROVIDER VITLOJAS ID');
      content = content.replace(/carepulse-spin/g, 'vitlojas-spin');

      if (content !== original) {
        fs.writeFileSync(fullPath, content, 'utf8');
        console.log(`[Frontend Rebranded] ${path.relative(dir, fullPath)}`);
      }
    }
  }
}

walk(dir);
console.log('Frontend rebranding pass complete.');

