import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Home } from 'lucide-react';
import { Button, Card } from '../components/ui';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="vit-page" style={{ display: 'flex', justifyContent: 'center', paddingTop: 'var(--space-12)', paddingBottom: 'var(--space-12)' }}>
      <Card padding="lg" style={{ maxWidth: 520, width: '100%', textAlign: 'center' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 56,
            height: 56,
            background: 'var(--color-primary-tint)',
            color: 'var(--color-primary)',
            marginBottom: 'var(--space-4)',
          }}
        >
          <AlertCircle size={28} strokeWidth={2} aria-hidden="true" />
        </div>
        <p style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--color-primary)', letterSpacing: '0.06em', marginBottom: 'var(--space-2)' }}>
          404 — PAGE NOT FOUND
        </p>
        <h1 className="vit-h1" style={{ marginBottom: 'var(--space-3)' }}>
          We couldn&apos;t find that page
        </h1>
        <p className="vit-subtitle" style={{ marginBottom: 'var(--space-6)' }}>
          The link you opened may have moved or no longer exists. Head back home or browse our verified home healthcare services.
        </p>
        <div style={{ display: 'flex', gap: 'var(--space-3)', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <Button variant="primary" leftIcon={<Home size={16} aria-hidden="true" />}>
              Go Home
            </Button>
          </Link>
          <Link to="/services" style={{ textDecoration: 'none' }}>
            <Button variant="secondary" leftIcon={<ArrowLeft size={16} aria-hidden="true" />}>
              Browse Services
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
};
