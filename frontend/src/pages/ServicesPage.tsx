import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ServiceCategory, Service } from '../types';
import { formatCategoryName } from '../utils/nameUtils';
import { fetchVerifiedCatalog } from '../utils/catalogApi';
import { extractCatalogErrorMessage } from '../utils/catalogValidation';
import { Activity, HeartHandshake, UserCheck, FlaskConical, Clock, ShieldCheck, ArrowRight, Home, Building2, Search, X } from 'lucide-react';

export const ServicesPage: React.FC = () => {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('ALL');
  const [selectedMode, setSelectedMode] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchData = useCallback(async () => {
    setLoading(true);
    setCatalogError(null);
    try {
      const { categories: verifiedCategories, services: verifiedServices } = await fetchVerifiedCatalog();
      setCategories(verifiedCategories);
      setServices(verifiedServices);
    } catch (err: any) {
      console.error('Failed to load services data', err);
      setCategories([]);
      setServices([]);
      setCatalogError(
        extractCatalogErrorMessage(err, 'Unable to load services from the server.')
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      // 1. Category Filter
      if (selectedCategorySlug !== 'ALL') {
        const catObj = typeof s.categoryId === 'object' ? s.categoryId : null;
        if (!catObj) return false;

        const isLabSelected = selectedCategorySlug === 'lab-test' || selectedCategorySlug === 'lab-tests';
        const isLabService = catObj.slug === 'lab-test' || catObj.slug === 'lab-tests';

        if (isLabSelected) {
          if (!isLabService) return false;
        } else if (catObj.slug !== selectedCategorySlug) {
          return false;
        }
      }

      // 2. Service Mode Filter
      if (selectedMode !== 'ALL') {
        if (!s.serviceModesSupported.includes(selectedMode as any)) return false;
      }

      // 3. Search Query Filter (Case-insensitive matching across name, description, category, testCategory, prep, sample)
      if (searchQuery.trim()) {
        const tokens = searchQuery.toLowerCase().trim().split(/\s+/);
        const name = (s.name || '').toLowerCase();
        const desc = (s.description || '').toLowerCase();
        const testCategory = ((s as any).testCategory || '').toLowerCase();
        const prep = ((s as any).prepInstructions || '').toLowerCase();
        const sample = ((s as any).sampleCollectionInfo || '').toLowerCase();
        const catName = (typeof s.categoryId === 'object' && s.categoryId ? s.categoryId.name : '').toLowerCase();

        const searchableText = `${name} ${desc} ${testCategory} ${prep} ${sample} ${catName}`;

        const matches = tokens.every((token) => searchableText.includes(token));
        if (!matches) return false;
      }

      return true;
    });
  }, [services, selectedCategorySlug, selectedMode, searchQuery]);

  return (
    <div className="container" style={{ padding: '3.5rem 1.5rem' }}>
      <div style={{ textAlign: 'center', maxWidth: '750px', margin: '0 auto 3rem' }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Healthcare Marketplace Services Catalog
        </span>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.3rem', marginBottom: '0.75rem' }}>
          Explore Healthcare Verticals & Services
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', lineHeight: 1.6 }}>
          Book verified physiotherapists, occupational therapists, senior elder caregivers, and laboratory test sample collections.
        </p>
      </div>

      {/* Filter Toolbar */}
      <div style={{ backgroundColor: 'white', padding: '1.25rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
          <button
            onClick={() => setSelectedCategorySlug('ALL')}
            className={`btn btn-sm ${selectedCategorySlug === 'ALL' ? 'btn-primary' : 'btn-outline'}`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              onClick={() => setSelectedCategorySlug(cat.slug)}
              className={`btn btn-sm ${selectedCategorySlug === cat.slug ? 'btn-primary' : 'btn-outline'}`}
            >
              {formatCategoryName(cat.name)}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--primary)', backgroundColor: 'var(--primary-light)', padding: '0.3rem 0.75rem', borderRadius: '8px' }}>
            🏠 100% Home Visit Services
          </span>
        </div>
      </div>

      {/* Smart Search Bar */}
      <div style={{ marginBottom: '2.5rem' }}>
        <div
          style={{
            position: 'relative',
            width: '100%',
            maxWidth: '640px',
            margin: '0 auto',
          }}
        >
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: '1.25rem',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#64748b',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            placeholder="Search services..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '0.85rem 3rem 0.85rem 3rem',
              borderRadius: '999px',
              border: '1.5px solid #cbd5e1',
              backgroundColor: '#ffffff',
              fontSize: '0.95rem',
              color: 'var(--text-main)',
              outline: 'none',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
              transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
              boxSizing: 'border-box',
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = 'var(--primary)';
              e.currentTarget.style.boxShadow = '0 0 0 3px rgba(2, 132, 199, 0.15)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = '#cbd5e1';
              e.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.04)';
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search text"
              style={{
                position: 'absolute',
                right: '0.85rem',
                top: '50%',
                transform: 'translateY(-50%)',
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '50%',
                width: '28px',
                height: '28px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#64748b',
                padding: 0,
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#e2e8f0';
                e.currentTarget.style.color = '#0f172a';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#f1f5f9';
                e.currentTarget.style.color = '#64748b';
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        {searchQuery.trim() && (
          <div
            style={{
              textAlign: 'center',
              marginTop: '0.65rem',
              fontSize: '0.85rem',
              color: '#64748b',
              fontWeight: 500,
            }}
          >
            Found <strong>{filteredServices.length}</strong> {filteredServices.length === 1 ? 'service' : 'services'} matching "<strong>{searchQuery}</strong>"
            {selectedCategorySlug !== 'ALL' && (
              <span> in <strong>{categories.find((c) => c.slug === selectedCategorySlug)?.name || selectedCategorySlug}</strong></span>
            )}
          </div>
        )}
      </div>

      {/* Services Grid */}
      {loading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading services marketplace...</div>
      ) : catalogError ? (
        <div className="card" style={{ padding: '3rem 1.5rem', textAlign: 'center', borderRadius: '16px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#991b1b' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '0.5rem' }}>
            Unable to load services
          </h3>
          <p style={{ fontSize: '0.9rem', maxWidth: '520px', margin: '0 auto 1.25rem', lineHeight: 1.5, color: '#7f1d1d' }}>
            {catalogError}
          </p>
          <button type="button" onClick={() => void fetchData()} className="btn btn-primary btn-sm" style={{ fontWeight: 700 }}>
            Retry Loading Services
          </button>
        </div>
      ) : filteredServices.length === 0 ? (
        <div className="card" style={{ padding: '4rem 1.5rem', textAlign: 'center', borderRadius: '16px', border: '1px dashed var(--border)' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#f1f5f9', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
            <Search size={26} />
          </div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
            No services found. Try another search.
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '420px', margin: '0 auto 1.5rem', lineHeight: 1.5 }}>
            {searchQuery.trim() ? (
              <>
                No services match "<strong>{searchQuery}</strong>"
                {selectedCategorySlug !== 'ALL' && (
                  <span> in {categories.find((c) => c.slug === selectedCategorySlug)?.name || 'this category'}</span>
                )}.
              </>
            ) : (
              'No healthcare services found matching your filter options.'
            )}
          </p>
          {searchQuery.trim() && (
            <button
              onClick={() => setSearchQuery('')}
              className="btn btn-outline btn-sm"
              style={{ fontWeight: 700 }}
            >
              Clear Search
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.75rem' }}>
          {filteredServices.map((srv) => {
            const catName = typeof srv.categoryId === 'object' ? formatCategoryName(srv.categoryId.name) : 'Healthcare Service';
            return (
              <div key={srv._id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.75rem', backgroundColor: 'var(--primary-light)', color: 'var(--primary-dark)', fontWeight: 700, padding: '0.25rem 0.65rem', borderRadius: '999px' }}>
                      {catName}
                    </span>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.2rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>₹{srv.basePrice}</span>
                        {srv.originalPrice && srv.originalPrice > srv.basePrice && (
                          <>
                            <span style={{ fontSize: '0.85rem', textDecoration: 'line-through', color: '#94a3b8', fontWeight: 500 }}>₹{srv.originalPrice}</span>
                            <span style={{ fontSize: '0.7rem', fontWeight: 800, backgroundColor: '#dcfce7', color: '#15803d', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                              {srv.discountPercent ? `${srv.discountPercent}% OFF` : `${Math.round(((srv.originalPrice - srv.basePrice) / srv.originalPrice) * 100)}% OFF`}
                            </span>
                          </>
                        )}
                      </div>
                      {/* Visit Charges Label for Blood Tests */}
                      {(catName.toLowerCase().includes('lab') || srv.testCategory === 'Blood Test') && (
                        <div style={{ marginTop: '0.2rem' }}>
                          {srv.visitChargeType === 'PAID' && (srv.visitChargeAmount || 0) > 0 ? (
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', backgroundColor: '#f1f5f9', padding: '0.15rem 0.5rem', borderRadius: '4px', border: '1px solid #e2e8f0', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              Visit Charges: <strong style={{ color: '#0f172a' }}>₹{srv.visitChargeAmount}</strong>
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#15803d', backgroundColor: '#dcfce7', padding: '0.15rem 0.5rem', borderRadius: '4px', border: '1px solid #bbf7d0', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              ✓ Visit Charges FREE
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.4rem' }}>{srv.name}</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem', lineHeight: 1.5 }}>{srv.description}</p>

                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                    {srv.serviceModesSupported.map((mode) => (
                      <span key={mode} style={{ fontSize: '0.75rem', background: '#f1f5f9', padding: '0.2rem 0.55rem', borderRadius: '6px', fontWeight: 600, color: '#475569' }}>
                        {mode.replace('_', ' ')}
                      </span>
                    ))}
                  </div>
                </div>

                {catName.toLowerCase().includes('lab') || srv.testCategory === 'Blood Test' || srv.testCategory ? (
                  <button onClick={() => navigate('/labs')} className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', backgroundColor: '#0284c7' }}>
                    Select Diagnostic Centre &amp; Add to Cart <ArrowRight size={16} />
                  </button>
                ) : (
                  <button onClick={() => navigate(`/book/${srv._id}`)} className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                    Book Service Now <ArrowRight size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ServicesPage;
