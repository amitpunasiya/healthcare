import React from 'react';
import { ShieldCheck, Phone, Mail, MapPin } from 'lucide-react';
import { VitlojasLogo } from './VitlojasLogo';

export const Footer: React.FC = () => {
  return (
    <footer style={{ backgroundColor: '#0f172a', color: '#94a3b8', padding: '3rem 0 1.5rem', marginTop: 'auto' }}>
      <div className="container" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem', marginBottom: '2.5rem' }}>
        <div>
          <div style={{ marginBottom: '1rem' }}>
            <VitlojasLogo size="md" theme="dark" />
          </div>
          <p style={{ fontSize: '0.875rem', lineHeight: '1.5', marginBottom: '0.85rem' }}>
            Empowering patients & certified healthcare professionals with transparent Home Visits, Home Physiotherapy, Occupational Therapy, Elder Care, and Home Laboratory Sample Collection.
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#ccff00', fontSize: '0.8rem' }}>
            <ShieldCheck size={16} /> 100% Admin Verified Home Visit Professionals
          </div>
        </div>

        <div>
          <h4 style={{ color: 'white', fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.85rem' }}>Services Marketplace</h4>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
            <li>Home Physiotherapy</li>
            <li>Occupational Therapy</li>
            <li>Elder & Geriatric Care</li>
            <li>Laboratory Test &amp; Sample Collection</li>
          </ul>
        </div>

        <div>
          <h4 style={{ color: 'white', fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.85rem' }}>For Partners & Providers</h4>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
            <li>Join as Healthcare Professional</li>
            <li>Register Clinic / Health Center</li>
            <li>Register Diagnostic Lab</li>
            <li>Manual Booking Staff Portal</li>
            <li>Verification Process Guide</li>
          </ul>
        </div>

        <div>
          <h4 style={{ color: 'white', fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.85rem' }}>Contact & Support</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Phone size={15} color="#ccff00" /> +1 (800) 227-3785</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Mail size={15} color="#ccff00" /> support@vitlojas.com</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><MapPin size={15} color="#ccff00" /> Healthcare Hub, Medical District</div>
          </div>
        </div>
      </div>

      <div className="container" style={{ borderTop: '1px solid #1e293b', paddingTop: '1.25rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', fontSize: '0.8rem' }}>
        <p style={{ margin: 0 }}>&copy; {new Date().getFullYear()} Vitlojas Healthcare Services Marketplace. All Rights Reserved.</p>
        <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center' }}>
          <a href="/privacy" style={{ color: '#94a3b8', textDecoration: 'none' }}>Privacy Policy</a>
          <a href="/delete-account" style={{ color: '#f87171', textDecoration: 'none' }}>Delete Account</a>
        </div>
      </div>
    </footer>
  );
};
