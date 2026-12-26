import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Shield, AlertTriangle, ArrowLeft, Mail, Phone, MapPin } from 'lucide-react';

export const PrivacyPolicyPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="vit-page vit-page--narrow">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing[3],
          flexWrap: 'wrap',
          marginBottom: spacing[4],
        }}
      >
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} strokeWidth={2} />} onClick={() => navigate('/')}>
          Home
        </Button>
        <Link
          to="/delete-account"
          style={{ color: colors.dangerText, fontSize: fontSize.sm, fontWeight: 700, textDecoration: 'none' }}
        >
          Account Deletion Portal
        </Link>
      </div>

      <div className="vit-page-header vit-page-header--center">
        <div style={{ marginBottom: spacing[2] }}>
          <Badge variant="info" icon={<Shield size={13} strokeWidth={2} aria-hidden="true" />}>
            Google Play Policy &amp; Regulatory Compliant
          </Badge>
        </div>
        <h1 className="vit-h1">Vitlojas Privacy Policy</h1>
        <p className="vit-subtitle" style={{ fontSize: fontSize.sm }}>
          Effective Date: November 4, 2026 • Last Updated: November 4, 2026
        </p>
      </div>

      {/* Healthcare & Intermediary Disclaimer */}
      <Card
        padding="md"
        style={{
          marginBottom: spacing[6],
          backgroundColor: colors.warningBg,
          borderColor: colors.warningBorder,
        }}
      >
        <div style={{ display: 'flex', gap: spacing[3], alignItems: 'flex-start' }}>
          <AlertTriangle size={22} strokeWidth={2} color={colors.warning} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h2 style={{ margin: `0 0 ${spacing[1]} 0`, color: colors.warningText, fontSize: fontSize.base, fontWeight: 700 }}>
              Important Healthcare &amp; Intermediary Disclaimer
            </h2>
            <p style={{ margin: 0, fontSize: fontSize.sm, lineHeight: 1.6, color: colors.warningText }}>
              <strong>Vitlojas</strong> is a digital technology platform and intermediary healthcare marketplace operated in India. Vitlojas connects verified individuals and families with certified independent healthcare service providers (certified physiotherapists, occupational therapists, elder care professionals, and accredited diagnostic laboratories). <strong>Vitlojas is NOT a diagnostic medical device and does NOT independently provide clinical diagnoses, medical prescriptions, or emergency medical treatment.</strong> Always consult licensed medical physicians for diagnosis and treatment. In case of acute medical emergencies, call national emergency services (<strong>112 / 108</strong>) or visit the nearest emergency room immediately.
            </p>
          </div>
        </div>
      </Card>

      <Card padding="lg" style={{ marginBottom: spacing[6] }}>
        <section style={{ marginBottom: spacing[6] }}>
          <h2 className="vit-h2" style={{ borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2], marginBottom: spacing[3] }}>
            1. Introduction &amp; Scope
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: fontSize.sm, color: colors.textSecondary, margin: 0 }}>
            Vitlojas (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;) values your personal trust and privacy. This Privacy Policy governs your use of our mobile applications (Android/iOS), web portals, APIs, and associated home visit healthcare services. It explains what personal and healthcare-related information we collect, how it is processed and protected, who it may be shared with, and your statutory rights to access, manage, and permanently delete your data.
          </p>
        </section>

        <section style={{ marginBottom: spacing[6] }}>
          <h2 className="vit-h2" style={{ borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2], marginBottom: spacing[3] }}>
            2. Personal &amp; Health Data We Collect
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: fontSize.sm, color: colors.textSecondary, margin: `0 0 ${spacing[3]} 0` }}>
            We collect personal information solely for the legitimate purpose of facilitating, securing, and dispatching in-person home healthcare appointments:
          </p>
          <ul style={{ paddingLeft: '1.35rem', lineHeight: 1.75, fontSize: fontSize.sm, color: colors.textSecondary, margin: 0 }}>
            <li><strong>Authentication Information:</strong> Verified 10-digit mobile phone number (primary identifier verified via SMS OTP) and Gmail/Email address.</li>
            <li><strong>Patient Profile Data:</strong> Full name, gender, date of birth / age, emergency contact phone numbers, and designated home visit addresses (including landmark, city, postal code).</li>
            <li><strong>Service &amp; Appointment Information:</strong> Selected healthcare vertical (Physiotherapy, Occupational Therapy, Elder Care, Laboratory Test), appointment schedules, service mode, session notes, and booking reference IDs.</li>
            <li><strong>Practitioner Credentials &amp; Verification:</strong> Certified degrees, professional council registration certificates, government photo IDs, clinic/lab accreditations, and mandatory live facial selfie photos for identity verification.</li>
            <li><strong>Geographic Location (GPS):</strong> Approximate and precise foreground location data collected solely when an active home visit booking is in progress to calculate travel distance, display arrival timelines, and coordinate routing between patient and healthcare specialist.</li>
            <li><strong>Device &amp; Notification Data:</strong> Device hardware identifiers, OS version, Firebase Cloud Messaging (FCM) push notification tokens, and temporary diagnostic logs for crash prevention.</li>
            <li><strong>Payment &amp; Transaction Information:</strong> Payment reference numbers, transaction status, GST invoices, and settlement records processed via RBI-licensed payment aggregators (Razorpay). Vitlojas does NOT store raw credit card numbers or UPI MPINs.</li>
          </ul>
        </section>

        <section style={{ marginBottom: spacing[6] }}>
          <h2 className="vit-h2" style={{ borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2], marginBottom: spacing[3] }}>
            3. Third-Party Service Providers &amp; Data Sharing
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: fontSize.sm, color: colors.textSecondary, margin: `0 0 ${spacing[3]} 0` }}>
            Vitlojas never sells, rents, or monetizes personal health information. Data is shared strictly on a need-to-know basis with trusted technology infrastructure providers and assigned service specialists:
          </p>
          <ul style={{ paddingLeft: '1.35rem', lineHeight: 1.75, fontSize: fontSize.sm, color: colors.textSecondary, margin: 0 }}>
            <li><strong>Assigned Healthcare Specialist:</strong> Once an appointment is confirmed, patient name, contact number, and home visit address are securely shared with the assigned provider to enable clinical visitation. Zero health data is shared with unassigned third parties.</li>
            <li><strong>Razorpay Software Private Limited:</strong> For secure processing of regulated clinical service payments, refunds, and bank settlements. Real-world in-person clinical services are exempt from Google Play In-App Billing under Google Play Payments policy.</li>
            <li><strong>Google Firebase / FCM:</strong> For reliable real-time push notifications regarding appointment confirmations, specialist arrival updates, and security alerts.</li>
            <li><strong>Telephony &amp; SMS Gateways:</strong> For dispatching one-time login and registration verification passwords (OTP) and booking SMS notifications.</li>
            <li><strong>Legal &amp; Regulatory Authorities:</strong> We may disclose data when legally compelled under Indian law, court subpoenas, or to protect vital life interests in critical safety emergencies.</li>
          </ul>
        </section>

        <section style={{ marginBottom: spacing[6] }}>
          <h2 className="vit-h2" style={{ borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2], marginBottom: spacing[3] }}>
            4. Location Permissions &amp; Real-Time Tracking
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: fontSize.sm, color: colors.textSecondary, margin: 0 }}>
            Vitlojas uses foreground location permissions (<code>ACCESS_FINE_LOCATION</code> and <code>ACCESS_COARSE_LOCATION</code>) exclusively while an active booking is in progress. We do <strong>NOT</strong> request background location access (<code>ACCESS_BACKGROUND_LOCATION</code>). Location updates automatically terminate as soon as the service session concludes. Users may also enter their home address manually without granting GPS access.
          </p>
        </section>

        <section style={{ marginBottom: spacing[6] }}>
          <h2 className="vit-h2" style={{ borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2], marginBottom: spacing[3] }}>
            5. User Rights &amp; Complete Account Deletion
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: fontSize.sm, color: colors.textSecondary, margin: `0 0 ${spacing[3]} 0` }}>
            Under Google Play Developer Policies and applicable data protection regulations, you hold the absolute right to request complete deletion of your account and associated personal data at any time:
          </p>
          <div
            style={{
              backgroundColor: colors.surfaceSubtle,
              padding: spacing[4],
              borderRadius: radius.sm,
              borderLeft: `4px solid ${colors.primary}`,
              marginBottom: spacing[3],
            }}
          >
            <h3 style={{ margin: `0 0 ${spacing[2]} 0`, color: colors.text, fontSize: fontSize.sm, fontWeight: 700 }}>
              How to Delete Your Account
            </h3>
            <p style={{ margin: `0 0 ${spacing[2]} 0`, fontSize: fontSize.sm, color: colors.textSecondary }}>
              <strong>In-App:</strong> Open the Vitlojas app &gt; Navigate to Profile / Settings &gt; Select &ldquo;Delete Account&rdquo; &gt; Confirm deletion.
            </p>
            <p style={{ margin: 0, fontSize: fontSize.sm, color: colors.textSecondary }}>
              <strong>External Web Portal:</strong> Visit{' '}
              <Link to="/delete-account" style={{ color: colors.primary, fontWeight: 700, textDecoration: 'underline' }}>
                vitlojas.com/delete-account
              </Link>{' '}
              (no app installation required).
            </p>
          </div>
          <p style={{ lineHeight: 1.7, fontSize: fontSize.sm, color: colors.textMuted, margin: 0 }}>
            <strong>Statutory Financial Retention Disclosure:</strong> Upon confirmed deletion, all personal data (name, email, phone number, saved addresses, emergency contacts, profile photos, practitioner credentials, and device tokens) is permanently erased or irreversibly scrambled. Historical booking ledger invoices and payment transaction references are retained in an anonymized state strictly for statutory tax and financial audit obligations under Section 44AA of the Indian Income Tax Act and GST regulations for up to 8 years.
          </p>
        </section>

        <section>
          <h2 className="vit-h2" style={{ borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2], marginBottom: spacing[3] }}>
            6. Security Measures &amp; Encryption
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: fontSize.sm, color: colors.textSecondary, margin: 0 }}>
            All communications between our mobile apps, web portals, and backend servers are strictly enforced using Transport Layer Security (TLS 1.3 / HTTPS encryption in transit). Sensitive authentication tokens are signed with cryptographically secure JSON Web Tokens (JWT) stored in protected mobile OS storage (AsyncStorage / KeyStore). Uploaded credential documents are stored in access-controlled, firewalled storage with strict role-based authorization.
          </p>
        </section>
      </Card>

      {/* Grievance Officer */}
      <Card padding="lg" variant="subtle">
        <h2 className="vit-h2" style={{ marginBottom: spacing[2] }}>
          7. Privacy Grievance Officer &amp; Inquiries
        </h2>
        <p style={{ lineHeight: 1.6, fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing[4] }}>
          If you have questions, concerns, or requests regarding this Privacy Policy or your data, please contact our designated Data Protection &amp; Grievance Officer:
        </p>
        <div className="vit-grid">
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], fontSize: fontSize.sm, color: colors.text }}>
            <Mail size={17} strokeWidth={2} color={colors.primary} aria-hidden="true" />
            <span>privacy@vitlojas.com</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], fontSize: fontSize.sm, color: colors.text }}>
            <Phone size={17} strokeWidth={2} color={colors.primary} aria-hidden="true" />
            <span>+91 8120966578 (Support Desk)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], fontSize: fontSize.sm, color: colors.text }}>
            <MapPin size={17} strokeWidth={2} color={colors.primary} aria-hidden="true" />
            <span>Vitlojas Healthcare, India</span>
          </div>
        </div>
      </Card>
    </div>
  );
};
