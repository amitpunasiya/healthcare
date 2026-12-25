import React from 'react';
import { Link } from 'react-router-dom';
import { VitlojasLogo } from '../components/VitlojasLogo';
import { Shield, Lock, FileText, CheckCircle2, AlertTriangle, ArrowLeft, Mail, Phone, MapPin } from 'lucide-react';

export const PrivacyPolicyPage: React.FC = () => {
  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0b0f17', color: '#e2e8f0', fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      {/* Top Navbar */}
      <header style={{ borderBottom: '1px solid #1e293b', backgroundColor: 'rgba(15, 23, 42, 0.9)', backdropFilter: 'blur(12px)', position: 'sticky', top: 0, zIndex: 50 }}>
        <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '1rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <VitlojasLogo size="sm" variant="full" theme="dark" />
          </Link>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <Link to="/delete-account" style={{ color: '#f87171', fontSize: '0.85rem', fontWeight: 600, textDecoration: 'none' }}>
              Account Deletion
            </Link>
            <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#EFF76E', fontSize: '0.85rem', fontWeight: 700, textDecoration: 'none' }}>
              <ArrowLeft size={16} /> Home
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ maxWidth: '900px', margin: '0 auto', padding: '3rem 1.5rem 5rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', backgroundColor: 'rgba(239, 247, 110, 0.1)', border: '1px solid #EFF76E', padding: '0.35rem 1rem', borderRadius: '999px', color: '#EFF76E', fontSize: '0.85rem', fontWeight: 700, marginBottom: '1rem' }}>
            <Shield size={16} /> Google Play Policy & Regulatory Compliant
          </div>
          <h1 style={{ color: '#ffffff', fontSize: '2.5rem', fontWeight: 900, letterSpacing: '-0.02em', margin: '0 0 1rem' }}>
            Vitlojas Privacy Policy
          </h1>
          <p style={{ color: '#94a3b8', fontSize: '0.95rem', margin: 0 }}>
            Effective Date: November 4, 2026 • Last Updated: November 4, 2026
          </p>
        </div>

        {/* Medical & Technology Intermediary Disclaimer Box */}
        <div style={{ backgroundColor: 'rgba(30, 41, 59, 0.7)', border: '1px solid #334155', borderRadius: '12px', padding: '1.5rem', marginBottom: '2.5rem', display: 'flex', gap: '1rem' }}>
          <AlertTriangle size={24} color="#EFF76E" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h3 style={{ margin: '0 0 0.5rem', color: '#EFF76E', fontSize: '1rem', fontWeight: 800 }}>
              Important Healthcare & Intermediary Disclaimer
            </h3>
            <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: 1.6, color: '#cbd5e1' }}>
              <strong>Vitlojas</strong> is a digital technology platform and intermediary healthcare marketplace operated in India. Vitlojas connects verified individuals and families with certified independent healthcare service providers (certified physiotherapists, occupational therapists, elder care professionals, and accredited diagnostic laboratories). <strong>Vitlojas is NOT a diagnostic medical device and does NOT independently provide clinical diagnoses, medical prescriptions, or emergency medical treatment.</strong> Always consult licensed medical physicians for diagnosis and treatment. In case of acute medical emergencies, call national emergency services (<strong>112 / 108</strong>) or visit the nearest emergency room immediately.
            </p>
          </div>
        </div>

        {/* Section 1: Introduction */}
        <section style={{ marginBottom: '2.5rem' }}>
          <h2 style={{ color: '#ffffff', fontSize: '1.35rem', fontWeight: 800, borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
            1. Introduction & Scope
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: '0.95rem', color: '#cbd5e1' }}>
            Vitlojas (&quot;we&quot;, &quot;our&quot;, &quot;us&quot;) values your personal trust and privacy. This Privacy Policy governs your use of our mobile applications (Android/iOS), web portals, APIs, and associated home visit healthcare services. It explains what personal and healthcare-related information we collect, how it is processed and protected, who it may be shared with, and your statutory rights to access, manage, and permanently delete your data.
          </p>
        </section>

        {/* Section 2: Data Collection */}
        <section style={{ marginBottom: '2.5rem' }}>
          <h2 style={{ color: '#ffffff', fontSize: '1.35rem', fontWeight: 800, borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
            2. Personal & Health Data We Collect
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: '0.95rem', color: '#cbd5e1', marginBottom: '1rem' }}>
            We collect personal information solely for the legitimate purpose of facilitating, securing, and dispatching in-person home healthcare appointments:
          </p>
          <ul style={{ paddingLeft: '1.5rem', lineHeight: 1.8, fontSize: '0.95rem', color: '#cbd5e1' }}>
            <li><strong>Authentication Information:</strong> Verified 10-digit mobile phone number (primary identifier verified via SMS OTP) and Gmail/Email address.</li>
            <li><strong>Patient Profile Data:</strong> Full name, gender, date of birth / age, emergency contact phone numbers, and designated home visit addresses (including landmark, city, postal code).</li>
            <li><strong>Service & Appointment Information:</strong> Selected healthcare vertical (Physiotherapy, Occupational Therapy, Elder Care, Laboratory Test), appointment schedules, service mode, session notes, and booking reference IDs.</li>
            <li><strong>Practitioner Credentials & Verification:</strong> Certified degrees, professional council registration certificates, government photo IDs, clinic/lab accreditations, and mandatory live facial selfie photos for identity verification.</li>
            <li><strong>Geographic Location (GPS):</strong> Approximate and precise foreground location data collected solely when an active home visit booking is in progress to calculate travel distance, display arrival timelines, and coordinate routing between patient and healthcare specialist.</li>
            <li><strong>Device & Notification Data:</strong> Device hardware identifiers, OS version, Firebase Cloud Messaging (FCM) push notification tokens, and temporary diagnostic logs for crash prevention.</li>
            <li><strong>Payment & Transaction Information:</strong> Payment reference numbers, transaction status, GST invoices, and settlement records processed via RBI-licensed payment aggregators (Razorpay). Vitlojas does NOT store raw credit card numbers or UPI MPINs.</li>
          </ul>
        </section>

        {/* Section 3: Third Party Sharing */}
        <section style={{ marginBottom: '2.5rem' }}>
          <h2 style={{ color: '#ffffff', fontSize: '1.35rem', fontWeight: 800, borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
            3. Third-Party Service Providers & Data Sharing
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: '0.95rem', color: '#cbd5e1', marginBottom: '1rem' }}>
            Vitlojas never sells, rents, or monetizes personal health information. Data is shared strictly on a need-to-know basis with trusted technology infrastructure providers and assigned service specialists:
          </p>
          <ul style={{ paddingLeft: '1.5rem', lineHeight: 1.8, fontSize: '0.95rem', color: '#cbd5e1' }}>
            <li><strong>Assigned Healthcare Specialist:</strong> Once an appointment is confirmed, patient name, contact number, and home visit address are securely shared with the assigned provider to enable clinical visitation. Zero health data is shared with unassigned third parties.</li>
            <li><strong>Razorpay Software Private Limited:</strong> For secure processing of regulated clinical service payments, refunds, and bank settlements. Real-world in-person clinical services are exempt from Google Play In-App Billing under Google Play Payments policy.</li>
            <li><strong>Google Firebase / FCM:</strong> For reliable real-time push notifications regarding appointment confirmations, specialist arrival updates, and security alerts.</li>
            <li><strong>Telephony & SMS Gateways:</strong> For dispatching one-time login and registration verification passwords (OTP) and booking SMS notifications.</li>
            <li><strong>Legal & Regulatory Authorities:</strong> We may disclose data when legally compelled under Indian law, court subpoenas, or to protect vital life interests in critical safety emergencies.</li>
          </ul>
        </section>

        {/* Section 4: Location Policy */}
        <section style={{ marginBottom: '2.5rem' }}>
          <h2 style={{ color: '#ffffff', fontSize: '1.35rem', fontWeight: 800, borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
            4. Location Permissions & Real-Time Tracking
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: '0.95rem', color: '#cbd5e1' }}>
            Vitlojas uses foreground location permissions (<code>ACCESS_FINE_LOCATION</code> and <code>ACCESS_COARSE_LOCATION</code>) exclusively while an active booking is in progress. We do <strong>NOT</strong> request background location access (<code>ACCESS_BACKGROUND_LOCATION</code>). Location updates automatically terminate as soon as the service session concludes. Users may also enter their home address manually without granting GPS access.
          </p>
        </section>

        {/* Section 5: Data Retention & Account Deletion */}
        <section style={{ marginBottom: '2.5rem' }}>
          <h2 style={{ color: '#ffffff', fontSize: '1.35rem', fontWeight: 800, borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
            5. User Rights & Complete Account Deletion
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: '0.95rem', color: '#cbd5e1', marginBottom: '1rem' }}>
            Under Google Play Developer Policies and applicable data protection regulations, you hold the absolute right to request complete deletion of your account and associated personal data at any time:
          </p>
          <div style={{ backgroundColor: '#1e293b', padding: '1.25rem', borderRadius: '8px', borderLeft: '4px solid #EFF76E', marginBottom: '1rem' }}>
            <h4 style={{ margin: '0 0 0.5rem', color: '#ffffff', fontSize: '0.95rem' }}>How to Delete Your Account:</h4>
            <p style={{ margin: '0 0 0.5rem', fontSize: '0.875rem', color: '#cbd5e1' }}>
              <strong>In-App:</strong> Open the Vitlojas app &gt; Navigate to Profile / Settings &gt; Select &quot;Delete Account&quot; &gt; Confirm deletion.
            </p>
            <p style={{ margin: 0, fontSize: '0.875rem', color: '#cbd5e1' }}>
              <strong>External Web Portal:</strong> Visit our dedicated public account deletion portal at{' '}
              <Link to="/delete-account" style={{ color: '#EFF76E', fontWeight: 700, textDecoration: 'underline' }}>
                vitlojas.com/delete-account
              </Link>{' '}
              (no app installation required).
            </p>
          </div>
          <p style={{ lineHeight: 1.7, fontSize: '0.9rem', color: '#94a3b8' }}>
            <strong>Statutory Financial Retention Disclosure:</strong> Upon confirmed deletion, all personal data (name, email, phone number, saved addresses, emergency contacts, profile photos, practitioner credentials, and device tokens) is permanently erased or irreversibly scrambled. Historical booking ledger invoices and payment transaction references are retained in an anonymized state strictly for statutory tax and financial audit obligations under Section 44AA of the Indian Income Tax Act and GST regulations for up to 8 years.
          </p>
        </section>

        {/* Section 6: Security & Encryption */}
        <section style={{ marginBottom: '2.5rem' }}>
          <h2 style={{ color: '#ffffff', fontSize: '1.35rem', fontWeight: 800, borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem', marginBottom: '1rem' }}>
            6. Security Measures & Encryption
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: '0.95rem', color: '#cbd5e1' }}>
            All communications between our mobile apps, web portals, and backend servers are strictly enforced using Transport Layer Security (TLS 1.3 / HTTPS encryption in transit). Sensitive authentication tokens are signed with cryptographically secure JSON Web Tokens (JWT) stored in protected mobile OS storage (AsyncStorage / KeyStore). Uploaded credential documents are stored in access-controlled, firewalled storage with strict role-based authorization.
          </p>
        </section>

        {/* Section 7: Grievance Officer & Contact */}
        <section style={{ backgroundColor: '#1e293b', padding: '1.75rem', borderRadius: '12px', border: '1px solid #334155' }}>
          <h2 style={{ color: '#ffffff', fontSize: '1.25rem', fontWeight: 800, margin: '0 0 1rem' }}>
            7. Privacy Grievance Officer & Inquiries
          </h2>
          <p style={{ lineHeight: 1.6, fontSize: '0.9rem', color: '#cbd5e1', marginBottom: '1rem' }}>
            If you have questions, concerns, or requests regarding this Privacy Policy or your data, please contact our designated Data Protection & Grievance Officer:
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Mail size={18} color="#EFF76E" />
              <span style={{ fontSize: '0.875rem' }}>privacy@vitlojas.com</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Phone size={18} color="#EFF76E" />
              <span style={{ fontSize: '0.875rem' }}>+91 8120966578 (Support Desk)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MapPin size={18} color="#EFF76E" />
              <span style={{ fontSize: '0.875rem' }}>Vitlojas Healthcare, India</span>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer style={{ borderTop: '1px solid #1e293b', padding: '2rem 1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
        <p style={{ margin: '0 0 0.5rem' }}>© 2026 Vitlojas Healthcare Marketplace. All rights reserved.</p>
        <p style={{ margin: 0 }}>Home Healthcare Services • Physiotherapy • Occupational Therapy • Elder Care • Laboratory Test</p>
      </footer>
    </div>
  );
};

