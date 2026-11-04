const fs = require('fs');
const path = require('path');

const dir = path.resolve(__dirname, '../admin/src/pages');

function walk(currentDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts'))) {
      let content = fs.readFileSync(fullPath, 'utf8');
      let original = content;

      content = content.replace(/PLATFORM FEE DUE \(CAREPULSE\)/g, 'PLATFORM FEE DUE (VITLOJAS)');
      content = content.replace(/Provider & CarePulse ID/g, 'Provider & Vitlojas ID');
      content = content.replace(/CarePulse ID & Rebooking Audit Block/g, 'Vitlojas ID & Rebooking Audit Block');
      content = content.replace(/CUSTOMER CAREPULSE ID/g, 'CUSTOMER VITLOJAS ID');
      content = content.replace(/PROVIDER CAREPULSE ID/g, 'PROVIDER VITLOJAS ID');
      content = content.replace(/Search by ticket #, CarePulse ID/g, 'Search by ticket #, Vitlojas ID');
      content = content.replace(/Search by CarePulse ID/g, 'Search by Vitlojas ID');
      content = content.replace(/Search across CarePulse IDs/g, 'Search across Vitlojas IDs');
      content = content.replace(/Searching CarePulse database/g, 'Searching Vitlojas database');
      content = content.replace(/Copy CarePulse ID/g, 'Copy Vitlojas ID');
      content = content.replace(/>CarePulse ID</g, '>Vitlojas ID<');
      content = content.replace(/<th>CarePulse Commission<\/th>/g, '<th>Vitlojas Commission</th>');
      content = content.replace(/<strong>CarePulse Commission Absorbs:<\/strong>/g, '<strong>Vitlojas Commission Absorbs:</strong>');
      content = content.replace(/Search patient name, CarePulse ID/g, 'Search patient name, Vitlojas ID');
      content = content.replace(/Search provider name, CarePulse ID/g, 'Search provider name, Vitlojas ID');
      content = content.replace(/CarePulse ID: /g, 'Vitlojas ID: ');
      content = content.replace(/'CarePulse Admin'/g, "'Vitlojas Admin'");
      content = content.replace(/sender: 'CarePulse Team'/g, "sender: 'Vitlojas Team'");

      if (content !== original) {
        fs.writeFileSync(fullPath, content, 'utf8');
        console.log(`[Admin Rebranded] ${path.relative(dir, fullPath)}`);
      }
    }
  }
}

walk(dir);
console.log('Admin rebranding pass complete.');

