import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import zlib from 'node:zlib';

const API_BASE = process.env.QA_API_BASE_URL || 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const SCRATCH_DIR = path.join(ROOT_DIR, 'scratch');
const ADMIN_CRED_FILE = path.join(SCRATCH_DIR, 'qa-admin-cred.json');
const MANIFEST_FILE = path.join(ROOT_DIR, 'qa', 'seed-manifest.json');

// Valid 1x1 RGB PNG generator so every role/employee gets a distinct valid PNG binary
function makePngBuffer(r, g, b) {
  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, c]);
  }
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const rawScanline = Buffer.from([0, r & 255, g & 255, b & 255]);
  const idat = zlib.deflateSync(rawScanline);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

async function apiJson(method, urlPath, { token, body } = {}) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function uploadPng(documentType, rgb, token) {
  const form = new FormData();
  form.append('documentType', documentType);
  form.append('document', new Blob([makePngBuffer(rgb[0], rgb[1], rgb[2])], { type: 'image/png' }), `${documentType.toLowerCase()}.png`);
  const res = await fetch(`${API_BASE}/documents/upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Upload failed (${documentType}) HTTP ${res.status}: ${data.message || JSON.stringify(data)}`);
  }
  return data.docId || data.id || data._id || data.document?.id;
}

async function waitFor(fn, label, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

function execNodeInContainer(container, script, payloadObj = {}) {
  const wrappedScript = `const __QA_INPUT = ${JSON.stringify(payloadObj)};\n${script}`;
  return execFileSync('docker', ['exec', '-i', container, 'node', '-'], {
    input: wrappedScript,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
}

function ensureAdminAccount() {
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
  let creds;
  if (fs.existsSync(ADMIN_CRED_FILE)) {
    creds = JSON.parse(fs.readFileSync(ADMIN_CRED_FILE, 'utf8'));
  } else {
    creds = {
      email: 'qa.admin@vitlojas.test',
      phone: '9000000000',
      carePulseId: 'CP-ADM-900001',
      password: `QaAdm!${crypto.randomBytes(8).toString('hex')}`,
    };
    fs.writeFileSync(ADMIN_CRED_FILE, JSON.stringify(creds, null, 2), 'utf8');
  }

  const idOut = execNodeInContainer(
    'vitlojas-identity-service',
    `
    const { PrismaClient } = require('@prisma/client');
    const bcrypt = require('bcryptjs');
    (async () => {
      const prisma = new PrismaClient();
      const hash = await bcrypt.hash(__QA_INPUT.pw, 12);
      const user = await prisma.user.upsert({
        where: { email: __QA_INPUT.email },
        create: {
          carePulseId: __QA_INPUT.cpid,
          email: __QA_INPUT.email,
          phone: __QA_INPUT.phone,
          isPhoneVerified: true,
          isEmailVerified: true,
          role: 'ADMIN',
          verificationStatus: 'NOT_REQUIRED',
          isActive: true,
          isBlocked: false,
          isDeleted: false,
          passwordHash: hash,
        },
        update: {
          phone: __QA_INPUT.phone,
          isPhoneVerified: true,
          isEmailVerified: true,
          role: 'ADMIN',
          verificationStatus: 'NOT_REQUIRED',
          isActive: true,
          isBlocked: false,
          isDeleted: false,
          passwordHash: hash,
        },
      });
      console.log(JSON.stringify({ id: user.id, carePulseId: user.carePulseId, role: user.role }));
      await prisma.$disconnect();
    })().catch((e) => { console.error(e); process.exit(1); });
    `,
    { email: creds.email, phone: creds.phone, cpid: creds.carePulseId, pw: creds.password }
  );
  const adminUser = JSON.parse(idOut);

  execNodeInContainer(
    'vitlojas-directory-service',
    `
    const { PrismaClient } = require('@prisma/client');
    (async () => {
      const prisma = new PrismaClient();
      await prisma.directoryUserRef.upsert({
        where: { userId: __QA_INPUT.uid },
        create: {
          userId: __QA_INPUT.uid,
          carePulseId: __QA_INPUT.cpid,
          email: __QA_INPUT.email,
          phone: __QA_INPUT.phone,
          role: 'ADMIN',
          verificationStatus: 'NOT_REQUIRED',
          isPhoneVerified: true,
          isActive: true,
          isBlocked: false,
        },
        update: {
          email: __QA_INPUT.email,
          phone: __QA_INPUT.phone,
          role: 'ADMIN',
          verificationStatus: 'NOT_REQUIRED',
          isActive: true,
          isBlocked: false,
        },
      });
      await prisma.$disconnect();
    })().catch((e) => { console.error(e); process.exit(1); });
    `,
    { uid: adminUser.id, email: creds.email, phone: creds.phone, cpid: creds.carePulseId }
  );

  return creds;
}

async function loginOtp(phone, expectedRole) {
  const s = await apiJson('POST', '/auth/login/send-otp', { body: { phone, expectedRole } });
  if (!s.ok) return { ok: false, status: s.status, data: s.data };
  const otp = s.data.devOtp || '123456';
  const v = await apiJson('POST', '/auth/login/verify-otp', { body: { phone, otp, expectedRole } });
  if (!v.ok) return { ok: false, status: v.status, data: v.data };
  return { ok: true, token: v.data.token || v.data.accessToken, user: v.data.user };
}

async function registerWithOtp(rolePath, phone, email, payloadOrFactory) {
  const existing = await loginOtp(phone);
  if (existing.ok) {
    return existing;
  }
  const s = await apiJson('POST', '/auth/register/send-phone-otp', { body: { phone } });
  if (!s.ok) {
    throw new Error(`send-phone-otp failed for ${rolePath}: HTTP ${s.status} ${s.data.message}`);
  }
  const otp = s.data.devOtp || '123456';
  const extraPayload = typeof payloadOrFactory === 'function' ? await payloadOrFactory() : payloadOrFactory;
  const reg = await apiJson('POST', `/auth/register/${rolePath}`, {
    body: { phone, email, phoneOtp: otp, ...extraPayload },
  });
  if (!reg.ok) {
    throw new Error(`register/${rolePath} failed: HTTP ${reg.status} ${reg.data.message}`);
  }
  return { ok: true, token: reg.data.token || reg.data.accessToken, user: reg.data.user };
}

async function main() {
  console.log('=== VITLOJAS PHASE 0 SEEDING START ===');
  const adminCreds = ensureAdminAccount();
  const adminLogin = await apiJson('POST', '/auth/login', {
    body: { email: adminCreds.email, password: adminCreds.password },
  });
  if (!adminLogin.ok || !adminLogin.data.token) {
    throw new Error(`Admin login failed: HTTP ${adminLogin.status} ${adminLogin.data.message}`);
  }
  const adminToken = adminLogin.data.token;
  console.log('  [OK] Admin authenticated:', adminLogin.data.user.id);

  // Load categories & services cleanly from catalog API
  const catsRes = await apiJson('GET', '/services/categories');
  const cats = catsRes.data.categories || [];
  const catBySlug = Object.fromEntries(cats.map((c) => [c.slug, c]));
  const svcsRes = await apiJson('GET', '/services');
  const allServices = svcsRes.data.services || [];

  const physioCat = catBySlug['physiotherapy'];
  const otCat = catBySlug['occupational-therapy'];
  const elderCat = catBySlug['elder-care'];
  const labCat = catBySlug['lab-test'];

  const getCatId = (s) => (typeof s.categoryId === 'object' ? s.categoryId?.id : s.categoryId);
  const physioSvcIds = allServices.filter((s) => getCatId(s) === physioCat.id).map((s) => s.id);
  const otSvcIds = allServices.filter((s) => getCatId(s) === otCat.id).map((s) => s.id);
  const elderSvcIds = allServices.filter((s) => getCatId(s) === elderCat.id).map((s) => s.id);
  const labTestSvcs = allServices.filter((s) => getCatId(s) === labCat.id).slice(0, 12);

  // Store test phones only in runtime memory / scratch; never persist OTP/tokens/phones into seed-manifest.json
  const patientsCfg = [
    {
      key: 'qa-patient-1',
      phone: '9000000101',
      email: 'qa.patient1@gmail.com',
      fullName: 'QA Patient One',
      addresses: [
        {
          label: 'Home (Rajwada Center)',
          addressLine1: '14 Rajwada Chowk',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          landmark: 'Near Rajwada Palace',
          isDefault: true,
        },
        {
          label: 'Secondary (Vijay Nagar)',
          addressLine1: '205 Scheme 54 Vijay Nagar',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452010',
          landmark: 'Near Meghdoot Garden',
          isDefault: false,
        },
      ],
    },
    {
      key: 'qa-patient-2',
      phone: '9000000102',
      email: 'qa.patient2@gmail.com',
      fullName: 'QA Patient Two',
      addresses: [
        {
          label: 'Home (Palasia)',
          addressLine1: '42 New Palasia',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          landmark: 'Near 56 Dukaan',
          isDefault: true,
        },
      ],
    },
  ];

  const manifestAccounts = [
    {
      key: 'qa-admin',
      role: 'ADMIN',
      userId: adminLogin.data.user.id,
      carePulseId: adminLogin.data.user.carePulseId,
      verificationStatus: adminLogin.data.user.verificationStatus,
      isActive: true,
      radiusBucket: 'N/A',
    },
  ];

  const sessionMap = {};

  // 1. Patients
  for (const p of patientsCfg) {
    const auth = await registerWithOtp('customer', p.phone, p.email, { fullName: p.fullName });
    await waitFor(async () => {
      const r = await apiJson('GET', '/auth/customer-profile', { token: auth.token });
      return r.ok ? r.data : null;
    }, `customer sync ${p.key}`);
    await apiJson('PUT', '/auth/customer-profile', {
      token: auth.token,
      body: { fullName: p.fullName, gender: 'MALE', addresses: p.addresses },
    });
    manifestAccounts.push({
      key: p.key,
      role: 'CUSTOMER',
      userId: auth.user.id,
      carePulseId: auth.user.carePulseId,
      verificationStatus: auth.user.verificationStatus,
      isActive: true,
      radiusBucket: 'CENTER_22.7196_75.8577',
    });
    sessionMap[p.key] = { phone: p.phone, userId: auth.user.id };
    console.log(`  [OK] Patient seeded: ${p.key} (${auth.user.id})`);
  }

  // 2. Providers (2 verified: 1 inside 5km, 1 outside 5km; 1 unverified inside 5km)
  const providersCfg = [
    {
      key: 'qa-provider-1',
      phone: '9000000201',
      email: 'qa.provider1@gmail.com',
      fullName: 'Dr. QA Physio Near',
      category: physioCat,
      serviceIds: physioSvcIds.slice(0, 5),
      lat: 22.7244, // ~2.7 km from Rajwada 22.7196, 75.8577
      lng: 75.8839,
      radiusBucket: 'INSIDE_5KM (~2.7km)',
      verify: true,
      available: true,
      rgb: [15, 118, 110],
    },
    {
      key: 'qa-provider-2',
      phone: '9000000202',
      email: 'qa.provider2@gmail.com',
      fullName: 'Dr. QA Physio Far',
      category: physioCat,
      serviceIds: physioSvcIds.slice(0, 5),
      lat: 22.79, // ~10.1 km from Rajwada 22.7196, 75.8577
      lng: 75.92,
      radiusBucket: 'OUTSIDE_5KM (~10.1km)',
      verify: true,
      available: true,
      rgb: [3, 105, 161],
    },
    {
      key: 'qa-provider-3',
      phone: '9000000203',
      email: 'qa.provider3@gmail.com',
      fullName: 'Dr. QA ElderCare Unverified',
      category: elderCat,
      serviceIds: elderSvcIds.slice(0, 3),
      lat: 22.705, // ~2.0 km from Rajwada
      lng: 75.87,
      radiusBucket: 'INSIDE_5KM (~2.0km)',
      verify: false,
      available: false,
      rgb: [180, 83, 9],
    },
  ];

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  for (const pr of providersCfg) {
    const auth = await registerWithOtp('provider', pr.phone, pr.email, async () => {
      const photoDocId = await uploadPng('PROFILE_PHOTO', pr.rgb);
      const degreeDocId = await uploadPng('DEGREE', [pr.rgb[0] + 10, pr.rgb[1], pr.rgb[2]]);
      const aadhaarDocId = await uploadPng('AADHAAR', [pr.rgb[0], pr.rgb[1] + 10, pr.rgb[2]]);
      return {
        fullName: pr.fullName,
        categoryId: pr.category.id,
        qualification: 'MPT Orthopedics',
        experienceYears: 5,
        profilePhotoDocId: photoDocId,
        degreeDocId,
        aadhaarDocId,
      };
    });

    await waitFor(async () => {
      const r = await apiJson('GET', '/providers/me', { token: auth.token });
      return r.ok ? r.data : null;
    }, `provider sync ${pr.key}`);

    await apiJson('PUT', '/providers/me', {
      token: auth.token,
      body: {
        fullName: pr.fullName,
        qualification: 'MPT Orthopedics',
        experienceYears: 5,
        chargesPerSession: 450,
        homeVisitAvailable: true,
        servicesOffered: pr.serviceIds,
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452001',
        workingHours: days.map((day) => ({ day, available: true, startTime: '07:00', endTime: '22:00' })),
      },
    });

    // Set exact lat/lng and registration progress cleanly in db_directory
    execNodeInContainer(
      'vitlojas-directory-service',
      `
      const { PrismaClient } = require('@prisma/client');
      (async () => {
        const prisma = new PrismaClient();
        await prisma.providerProfile.update({
          where: { userId: __QA_INPUT.uid },
          data: {
            latitude: __QA_INPUT.lat,
            longitude: __QA_INPUT.lng,
            registrationProgress: 100,
            completedSteps: ['personal','professional','documents','bank','submission'],
          },
        });
        await prisma.$disconnect();
      })().catch((e) => { console.error(e); process.exit(1); });
      `,
      { uid: auth.user.id, lat: pr.lat, lng: pr.lng }
    );

    let finalVerif = 'PENDING_VERIFICATION';
    if (pr.verify) {
      const vRes = await apiJson('PATCH', `/verifications/${auth.user.id}`, {
        token: adminToken,
        body: { status: 'VERIFIED' },
      });
      if (!vRes.ok) throw new Error(`Verify provider ${pr.key} failed: ${vRes.data.message}`);
      finalVerif = 'VERIFIED';
      if (pr.available) {
        await apiJson('PATCH', '/provider/availability', {
          token: auth.token,
          body: { isAvailable: true },
        });
      }
    }

    manifestAccounts.push({
      key: pr.key,
      role: 'PROVIDER',
      userId: auth.user.id,
      carePulseId: auth.user.carePulseId,
      verificationStatus: finalVerif,
      isAvailable: pr.available,
      categorySlug: pr.category.slug,
      lat: pr.lat,
      lng: pr.lng,
      radiusBucket: pr.radiusBucket,
    });
    sessionMap[pr.key] = { phone: pr.phone, userId: auth.user.id };
    console.log(`  [OK] Provider seeded: ${pr.key} (${auth.user.id}, ${finalVerif}, ${pr.radiusBucket})`);
  }

  // 3. Labs (2 verified: Lab 1 inside 5km, Lab 2 outside 5km)
  const labsCfg = [
    {
      key: 'qa-lab-1',
      phone: '9000000301',
      email: 'qa.lab1@gmail.com',
      fullName: 'QA Lab Owner Alpha',
      labName: 'QA PathLab Alpha (Near)',
      lat: 22.7244, // ~2.7 km from Rajwada
      lng: 75.8839,
      radiusBucket: 'INSIDE_5KM (~2.7km)',
      tests: labTestSvcs.slice(0, 10),
      rgb: [30, 64, 175],
    },
    {
      key: 'qa-lab-2',
      phone: '9000000302',
      email: 'qa.lab2@gmail.com',
      fullName: 'QA Lab Owner Beta',
      labName: 'QA PathLab Beta (Far)',
      lat: 22.625, // ~11.8 km from Rajwada
      lng: 75.805,
      radiusBucket: 'OUTSIDE_5KM (~11.8km)',
      tests: labTestSvcs.slice(0, 6),
      rgb: [79, 70, 229],
    },
  ];

  const labOwnerTokens = {};
  const labProfileIds = {};

  for (const lb of labsCfg) {
    const auth = await registerWithOtp('lab', lb.phone, lb.email, async () => {
      const ownerPhotoDocId = await uploadPng('PROFILE_PHOTO', lb.rgb);
      const labLicenseDocId = await uploadPng('LAB_LICENSE', [lb.rgb[0] + 5, lb.rgb[1], lb.rgb[2]]);
      return {
        fullName: lb.fullName,
        labName: lb.labName,
        ownerPhotoDocId,
        labLicenseDocId,
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452001',
      };
    });

    await waitFor(async () => {
      const r = await apiJson('GET', '/owner/profile', { token: auth.token });
      return r.ok ? r.data : null;
    }, `lab sync ${lb.key}`);

    const profRes = await apiJson('PUT', '/owner/profile', {
      token: auth.token,
      body: {
        labName: lb.labName,
        contactPerson: lb.fullName,
        ownerFullName: lb.fullName,
        addressLine1: `${lb.labName} Campus`,
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452001',
        latitude: lb.lat,
        longitude: lb.lng,
        homeSampleCollectionAvailable: true,
        labVisitAvailable: true,
        openingHours: days.map((day) => ({ day, available: true, startTime: '07:00', endTime: '20:00' })),
      },
    });
    const labId = profRes.data.lab?.id;

    // Enable catalog tests in both testsOfferedIds and labCustomPricing
    for (const t of lb.tests) {
      await apiJson('POST', `/owner/tests/${t.id}/pricing`, {
        token: auth.token,
        body: { customPrice: Number(t.basePrice), isEnabled: true },
      });
    }
    execNodeInContainer(
      'vitlojas-directory-service',
      `
      const { PrismaClient } = require('@prisma/client');
      (async () => {
        const prisma = new PrismaClient();
        await prisma.labProfile.update({
          where: { userId: __QA_INPUT.uid },
          data: { testsOfferedIds: __QA_INPUT.testIds },
        });
        await prisma.$disconnect();
      })().catch((e) => { console.error(e); process.exit(1); });
      `,
      { uid: auth.user.id, testIds: lb.tests.map((t) => t.id) }
    );

    const vRes = await apiJson('PATCH', `/verifications/${auth.user.id}`, {
      token: adminToken,
      body: { status: 'VERIFIED' },
    });
    if (!vRes.ok) throw new Error(`Verify lab ${lb.key} failed: ${vRes.data.message}`);

    labOwnerTokens[lb.key] = auth.token;
    labProfileIds[lb.key] = labId;
    manifestAccounts.push({
      key: lb.key,
      role: 'LAB',
      userId: auth.user.id,
      profileId: labId,
      carePulseId: auth.user.carePulseId,
      verificationStatus: 'VERIFIED',
      lat: lb.lat,
      lng: lb.lng,
      radiusBucket: lb.radiusBucket,
    });
    sessionMap[lb.key] = { phone: lb.phone, userId: auth.user.id, labId };
    console.log(`  [OK] Lab seeded: ${lb.key} (user=${auth.user.id}, lab=${labId})`);
  }

  // 4. Lab Employees (3 under qa-lab-1: 1 VERIFIED active, 1 PENDING_VERIFICATION unverified, 1 SUSPENDED)
  const ownerToken = labOwnerTokens['qa-lab-1'];
  const existingEmpsRes = await apiJson('GET', '/owner/employees', { token: ownerToken });
  const existingEmps = existingEmpsRes.data.employees || [];

  const empsCfg = [
    {
      key: 'qa-emp-1',
      phone: '9000000401',
      email: 'qa.emp1@gmail.com',
      fullName: 'QA Collector Active',
      action: 'VERIFY',
      rgb: [16, 185, 129],
    },
    {
      key: 'qa-emp-2',
      phone: '9000000402',
      email: 'qa.emp2@gmail.com',
      fullName: 'QA Collector Unverified',
      action: 'UNVERIFIED',
      rgb: [245, 158, 11],
    },
    {
      key: 'qa-emp-3',
      phone: '9000000403',
      email: 'qa.emp3@gmail.com',
      fullName: 'QA Collector Suspended',
      action: 'SUSPEND',
      rgb: [220, 38, 38],
    },
  ];

  for (const em of empsCfg) {
    let empObj = existingEmps.find((x) => x.phone === em.phone || x.email === em.email);
    if (!empObj) {
      const photoDocId = await uploadPng('PROFILE_PHOTO', em.rgb, ownerToken);
      const idProofDocId = await uploadPng('AADHAAR', [em.rgb[0] + 5, em.rgb[1], em.rgb[2]], ownerToken);
      const dmltDocId = await uploadPng('DMLT_CERT', [em.rgb[0], em.rgb[1] + 5, em.rgb[2]], ownerToken);
      const createdRes = await apiJson('POST', '/owner/employees', {
        token: ownerToken,
        body: {
          fullName: em.fullName,
          phone: em.phone,
          email: em.email,
          gender: 'MALE',
          role: 'PHLEBOTOMIST',
          qualification: 'DMLT Certified',
          experienceYears: 3,
          photoDocId,
          idProofDocId,
          dmltCertDocId: dmltDocId,
        },
      });
      if (!createdRes.ok) {
        throw new Error(`Create employee ${em.key} failed: HTTP ${createdRes.status} ${createdRes.data.message}`);
      }
      empObj = createdRes.data.employee;
    }

    if (em.action === 'VERIFY' || em.action === 'SUSPEND') {
      const vr = await apiJson('PATCH', `/admin/lab-employees/${empObj.id}/verify`, {
        token: adminToken,
        body: { status: 'VERIFIED' },
      });
      if (!vr.ok) throw new Error(`Verify employee ${em.key} failed: ${vr.data.message}`);
      empObj = vr.data.employee || empObj;
    }
    if (em.action === 'SUSPEND') {
      const sr = await apiJson('PATCH', `/admin/lab-employees/${empObj.id}/status`, {
        token: adminToken,
        body: { isSuspended: true, isActive: false },
      });
      if (!sr.ok) throw new Error(`Suspend employee ${em.key} failed: ${sr.data.message}`);
      empObj = sr.data.employee || empObj;
    }

    manifestAccounts.push({
      key: em.key,
      role: 'LAB_EMPLOYEE',
      userId: empObj.userId,
      profileId: empObj.id,
      employeeId: empObj.employeeId,
      labId: labProfileIds['qa-lab-1'],
      verificationStatus: em.action === 'UNVERIFIED' ? 'PENDING_VERIFICATION' : 'VERIFIED',
      isActive: em.action !== 'SUSPEND',
      isSuspended: em.action === 'SUSPEND',
      radiusBucket: 'INSIDE_5KM (Lab Alpha)',
    });
    sessionMap[em.key] = { phone: em.phone, userId: empObj.userId, employeeDbId: empObj.id, employeeId: empObj.employeeId };
    console.log(`  [OK] Employee seeded: ${em.key} (${empObj.employeeId}, action=${em.action})`);
  }

  fs.mkdirSync(path.dirname(MANIFEST_FILE), { recursive: true });
  fs.writeFileSync(
    MANIFEST_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        referenceCenter: { label: 'Indore Rajwada', lat: 22.7196, lng: 75.8577, radiusKm: 5 },
        categories: {
          physiotherapy: physioCat?.id,
          occupationalTherapy: otCat?.id,
          elderCare: elderCat?.id,
          laboratoryTest: labCat?.id,
        },
        accounts: manifestAccounts,
      },
      null,
      2
    ),
    'utf8'
  );
  fs.writeFileSync(path.join(SCRATCH_DIR, 'qa-test-accounts.json'), JSON.stringify(sessionMap, null, 2), 'utf8');
  console.log(`=== SEED COMPLETE: ${manifestAccounts.length} accounts -> qa/seed-manifest.json ===`);
}

main().catch((err) => {
  console.error('SEED FAILED:', err);
  process.exit(1);
});
