import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Phone, Mail, MapPin } from 'lucide-react';
import { VitlojasLogo } from './VitlojasLogo';

export const Footer: React.FC = () => {
  return (
    <footer
      style={{
        backgroundColor: 'var(--color-brand-dark)',
        color: 'var(--color-border-strong)',
        padding: 'var(--space-8) 0 var(--space-6)',
        marginTop: 'auto',
        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      <div
        className="container footer-grid-desktop"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div>
          <div style={{ marginBottom: 'var(--space-4)' }}>
            <VitlojasLogo size="md" theme="dark" />
          </div>
          <p style={{ fontSize: 'var(--text-sm)', lineHeight: 1.5, marginBottom: 'var(--space-3)' }}>
            Verified doorstep Physiotherapy, Occupational Therapy, Elder Care, and Laboratory Sample Collection in Indore.
          </p>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              color: 'var(--color-brand-accent-on-dark)',
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
            }}
          >
            <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
            <span>Admin-verified professionals and diagnostic centres</span>
          </div>
        </div>

        <div>
          <h4 style={{ color: 'var(--color-text-inverse)', fontSize: 'var(--text-base)', fontWeight: 700, marginBottom: 'var(--space-3)' }}>
            Services
          </h4>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: 'var(--text-sm)' }}>
            <li><Link to="/services/physiotherapy">Home Physiotherapy</Link></li>
            <li><Link to="/services/occupational-therapy">Occupational Therapy</Link></li>
            <li><Link to="/services/elder-care">Elder Care</Link></li>
            <li><Link to="/services/laboratory-test">Laboratory Test</Link></li>
          </ul>
        </div>

        <div>
          <h4 style={{ color: 'var(--color-text-inverse)', fontSize: 'var(--text-base)', fontWeight: 700, marginBottom: 'var(--space-3)' }}>
            For Partners &amp; Users
          </h4>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: 'var(--text-sm)' }}>
            <li><Link to="/auth/register">Register as Provider or Lab</Link></li>
            <li><Link to="/providers">Browse Verified Specialists</Link></li>
            <li><Link to="/labs">Diagnostic Centres</Link></li>
            <li><Link to="/auth/login">Sign In</Link></li>
          </ul>
        </div>

        <div>
          <h4 style={{ color: 'var(--color-text-inverse)', fontSize: 'var(--text-base)', fontWeight: 700, marginBottom: 'var(--space-3)' }}>
            Contact &amp; Support
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', fontSize: 'var(--text-sm)' }}>
            <a href="tel:+918120966578" style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <Phone size={15} strokeWidth={2} color="var(--color-brand-accent-on-dark)" aria-hidden="true" />
              <span>+91 81209 66578</span>
            </a>
            <a href="mailto:support@vitlojas.com" style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <Mail size={15} strokeWidth={2} color="var(--color-brand-accent-on-dark)" aria-hidden="true" />
              <span>support@vitlojas.com</span>
            </a>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <MapPin size={15} strokeWidth={2} color="var(--color-brand-accent-on-dark)" aria-hidden="true" />
              <span>Indore, Madhya Pradesh</span>
            </div>
          </div>
        </div>
      </div>

      <div
        className="container"
        style={{
          borderTop: '1px solid rgba(255, 255, 255, 0.12)',
          paddingTop: 'var(--space-4)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-3)',
          fontSize: 'var(--text-xs)',
        }}
      >
        <p style={{ margin: 0 }}>&copy; {new Date().getFullYear()} Vitlojas Healthcare Services Marketplace.</p>
        <div style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'center' }}>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/delete-account" style={{ color: '#fecaca' }}>
            Delete Account
          </Link>
        </div>
      </div>
    </footer>
  );
};
