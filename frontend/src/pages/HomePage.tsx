import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ServiceCategory, ProviderProfile, Service } from '../types';
import { fetchVerifiedCatalog } from '../utils/catalogApi';
import { extractCatalogErrorMessage, isLaboratoryTestService } from '../utils/catalogValidation';
import {
  Activity,
  HeartHandshake,
  UserCheck,
  FlaskConical,
  Search,
  MapPin,
  User,
  ArrowRight,
  Clock,
  Sparkles,
  ShieldCheck,
  CalendarCheck,
  X,
  ChevronRight,
  AlertCircle,
  Home,
} from 'lucide-react';

export const HomePage: React.FC = () => {
  const { user, token, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const normalizedRole = String(user?.role || '').toUpperCase().trim();
  const isNonCustomerRole = Boolean(token && user && ['PROVIDER', 'LAB', 'LAB_EMPLOYEE', 'CLINIC'].includes(normalizedRole));

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [activeBooking, setActiveBooking] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('all');
  const catalogLoadedRef = useRef(false);
  const catalogLoadingRef = useRef(false);

  const loadCatalog = useCallback(async (force = false) => {
    if (catalogLoadingRef.current) return;
    if (!force && catalogLoadedRef.current) return;

    catalogLoadingRef.current = true;
    setLoading(true);
    setCatalogError(null);
    try {
      const { categories: nextCats, services: nextServices } = await fetchVerifiedCatalog();
      setCategories(nextCats);
      setServices(nextServices);
      catalogLoadedRef.current = true;
    } catch (err: any) {
      console.error('Failed to load marketplace data', err);
      catalogLoadedRef.current = false;
      setCategories([]);
      setServices([]);
      setCatalogError(
        extractCatalogErrorMessage(
          err,
          'Unable to load healthcare categories and services from the server.'
        )
      );
    } finally {
      catalogLoadingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isNonCustomerRole) return;
    if (authLoading && token) return;
    void loadCatalog(false);
  }, [authLoading, token, isNonCustomerRole, user?.id, user?.role, loadCatalog]);

  useEffect(() => {
    if (isNonCustomerRole || (authLoading && token)) return;
    if (!token || !user || normalizedRole !== 'CUSTOMER') {
      setActiveBooking(null);
      return;
    }
    let cancelled = false;
    api
      .get('/bookings/active')
      .then((activeRes) => {
        if (!cancelled && activeRes.data?.success && activeRes.data.hasActive && activeRes.data.booking) {
          setActiveBooking(activeRes.data.booking);
        }
      })
      .catch(() => {
        // Ignore non-critical active booking check
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, token, isNonCustomerRole, normalizedRole, user?.id]);

  const getCategoryIcon = (slugOrName: string) => {
    const normalized = (slugOrName || '').toLowerCase();
    if (normalized.includes('physio')) {
      return <Activity size={24} color="#0284c7" />;
    }
    if (normalized.includes('occupat')) {
      return <HeartHandshake size={24} color="#0d9488" />;
    }
    if (normalized.includes('elder') || normalized.includes('adult')) {
      return <UserCheck size={24} color="#6366f1" />;
    }
    if (normalized.includes('lab') || normalized.includes('test')) {
      return <FlaskConical size={24} color="#0284c7" />;
    }
    return <Activity size={24} color="#0284c7" />;
  };

  // Filter services by category and search query
  const filteredServices = services.filter((s) => {
    const catId = typeof s.categoryId === 'object' ? s.categoryId?._id : s.categoryId;
    const catSlug = typeof s.categoryId === 'object' ? s.categoryId?.slug : '';

    if (selectedCategorySlug !== 'all') {
      const matchCat = categories.find((c) => c.slug === selectedCategorySlug);
      const isLabSelected = selectedCategorySlug === 'lab-test' || selectedCategorySlug === 'lab-tests';
      const isMatch =
        (matchCat && (catId === matchCat._id || catSlug === matchCat.slug)) ||
        (isLabSelected && isLaboratoryTestService(s));
      if (!isMatch) return false;
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      const matchName = s.name.toLowerCase().includes(query);
      const matchDesc = (s.description || '').toLowerCase().includes(query);
      return matchName || matchDesc;
    }

    return true;
  });

  // Never flash Customer Homepage while restoring an authenticated session or for non-customer roles
  if (authLoading && token) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '65vh', gap: '1rem' }}>
        <div style={{ width: '38px', height: '38px', border: '3px solid #e2e8f0', borderTopColor: '#0284c7', borderRadius: '50%', animation: 'vitlojas-spin 0.8s linear infinite' }} />
        <p style={{ color: '#64748b', fontSize: '0.9rem', fontWeight: 600 }}>Loading your account...</p>
        <style>{`@keyframes vitlojas-spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }
  if (token && user) {
    if (normalizedRole === 'PROVIDER') return <Navigate to="/provider/dashboard" replace />;
    if (normalizedRole === 'LAB') return <Navigate to="/lab/dashboard" replace />;
    if (normalizedRole === 'LAB_EMPLOYEE') return <Navigate to="/employee/portal" replace />;
    if (normalizedRole === 'CLINIC') return <Navigate to="/clinic/dashboard" replace />;
  }

  return (
    <div className="home-mobile-shell" style={{ width: '100%', maxWidth: '100%', overflowX: 'hidden' }}>
      {/* 1. Mobile App Native Header Bar with Official Vitlojas Brand Identity */}
      <section
        style={{
          backgroundColor: '#0f172a',
          color: '#ffffff',
          padding: '1.25rem 1rem 1.5rem',
          borderBottomLeftRadius: '24px',
          borderBottomRightRadius: '24px',
          boxShadow: '0 8px 24px -4px rgba(15, 23, 42, 0.25)',
        }}
      >
        <div className="container" style={{ padding: 0 }}>
          {/* Brand Headline Presentation */}
          <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
                <span style={{ fontSize: '1.6rem', fontWeight: 900, color: '#ffffff', letterSpacing: '0.04em', lineHeight: 1 }}>
                  VITLOJAS
                </span>
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#38bdf8', letterSpacing: '0.01em', marginTop: '3px' }}>
                Your Health, Our Care.
              </div>
            </div>

            <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.3rem', backgroundColor: 'rgba(255,255,255,0.08)', padding: '0.35rem 0.65rem', borderRadius: '10px' }}>
              <MapPin size={12} color="#38bdf8" /> Indore • Home Healthcare
            </div>
          </div>

          <div style={{ marginBottom: '0.75rem', fontSize: '0.9rem', color: '#e2e8f0', fontWeight: 600 }}>
            Welcome back, <strong style={{ color: '#ffffff' }}>{user?.fullName || 'Patient'}</strong> 👋
          </div>

          {/* Touch-Friendly Search Input */}
          <div
            style={{
              position: 'relative',
              backgroundColor: 'rgba(255, 255, 255, 0.95)',
              borderRadius: '16px',
              display: 'flex',
              alignItems: 'center',
              padding: '0.65rem 0.85rem',
              boxShadow: '0 4px 15px rgba(0,0,0,0.15)',
            }}
          >
            <Search size={18} color="#0284c7" style={{ flexShrink: 0, marginRight: '0.5rem' }} />
            <input
              type="text"
              placeholder="Search services, blood tests, therapy..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                outline: 'none',
                width: '100%',
                fontSize: '0.925rem',
                color: '#0f172a',
                fontWeight: 500,
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0 4px' }}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="container" style={{ paddingTop: '1.25rem', paddingBottom: '2.5rem' }}>
        {/* 2. Persistent Active Booking Tracker Banner (if active appointment in progress) */}
        {activeBooking && (
          <div
            style={{
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '18px',
              padding: '1rem 1.15rem',
              marginBottom: '1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.12)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: 0 }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  backgroundColor: '#10b981',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Clock size={20} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#047857', textTransform: 'uppercase' }}>
                  Active Home Visit • {activeBooking.bookingNumber || 'In Progress'}
                </div>
                <div style={{ fontSize: '0.85rem', color: '#064e3b', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {activeBooking.serviceId?.name || 'Healthcare Service'}
                </div>
              </div>
            </div>

            <button
              onClick={() => navigate(`/booking-live/${activeBooking._id}`)}
              style={{
                backgroundColor: '#059669',
                color: 'white',
                border: 'none',
                padding: '0.5rem 0.85rem',
                borderRadius: '10px',
                fontSize: '0.785rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Track Live <ArrowRight size={14} />
            </button>
          </div>
        )}

        {/* 3. Promotional App Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
            borderRadius: '20px',
            color: '#ffffff',
            padding: '1.35rem 1.25rem',
            marginBottom: '1.75rem',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 8px 20px -2px rgba(2, 132, 199, 0.35)',
          }}
        >
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', backgroundColor: 'rgba(255,255,255,0.18)', padding: '0.25rem 0.65rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 800, marginBottom: '0.65rem' }}>
              <Sparkles size={13} color="#eff76e" /> VITLOJAS OFFICIAL HEALTHCARE
            </div>
            <h2 style={{ fontSize: '1.75rem', fontWeight: 900, lineHeight: 1.1, marginBottom: '0.25rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              VITLOJAS
            </h2>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#e0f2fe', marginBottom: '0.65rem', letterSpacing: '0.01em' }}>
              Your Health, Our Care.
            </div>
            <p style={{ fontSize: '0.85rem', color: '#f1f5f9', lineHeight: 1.45, marginBottom: '1rem', maxWidth: '440px' }}>
              No clinic lines or travel stress. Certified physiotherapists, occupational therapists, elder caregivers, and verified pathology laboratories visiting your doorstep in Indore.
            </p>
            <button
              onClick={() => navigate('/book?mode=HOME_VISIT')}
              style={{
                backgroundColor: '#ffffff',
                color: '#0284c7',
                border: 'none',
                padding: '0.65rem 1.15rem',
                borderRadius: '12px',
                fontSize: '0.875rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                cursor: 'pointer',
                boxShadow: '0 4px 10px rgba(0,0,0,0.12)',
              }}
            >
              <CalendarCheck size={16} /> Book Home Visit Now <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {/* 4. Exactly 4 Healthcare Categories */}
        <div style={{ marginBottom: '1.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
              Healthcare Verticals
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>4 Specialized Services</span>
          </div>

          {loading ? (
            <div style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Loading categories...</div>
          ) : catalogError && categories.length === 0 ? (
            <div
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                borderRadius: '14px',
                padding: '0.9rem 1rem',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <span>Could not load healthcare verticals: {catalogError}</span>
              <button
                type="button"
                onClick={() => void loadCatalog(true)}
                className="btn btn-primary btn-sm"
                style={{ borderRadius: '8px' }}
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="category-scroll-row">
              {categories.map((cat) => {
                const isSelected = selectedCategorySlug === cat.slug;
                return (
                  <button
                    key={cat._id}
                    onClick={() => setSelectedCategorySlug(isSelected ? 'all' : cat.slug)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: '105px',
                      maxWidth: '120px',
                      padding: '0.85rem 0.65rem',
                      borderRadius: '16px',
                      backgroundColor: isSelected ? '#0284c7' : '#ffffff',
                      color: isSelected ? '#ffffff' : '#0f172a',
                      border: isSelected ? '1px solid #0284c7' : '1px solid #e2e8f0',
                      boxShadow: isSelected ? '0 6px 14px rgba(2, 132, 199, 0.3)' : '0 1px 3px rgba(0,0,0,0.04)',
                      cursor: 'pointer',
                      flexShrink: 0,
                      transition: 'all 0.18s ease-in-out',
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '12px',
                        backgroundColor: isSelected ? 'rgba(255,255,255,0.2)' : '#f0fdf4',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: '0.5rem',
                      }}
                    >
                      {getCategoryIcon(cat.slug)}
                    </div>
                    <span style={{ fontSize: '0.785rem', fontWeight: 700, lineHeight: 1.2 }}>
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 5. Available Healthcare Services Section */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                Available Medical Services
              </h3>
              <p style={{ fontSize: '0.785rem', color: '#64748b' }}>
                {selectedCategorySlug !== 'all'
                  ? `Showing services in ${categories.find((c) => c.slug === selectedCategorySlug)?.name || 'category'}`
                  : 'Certified home visits available for booking today'}
              </p>
            </div>

            {selectedCategorySlug !== 'all' && (
              <button
                onClick={() => setSelectedCategorySlug('all')}
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: '#0284c7',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Clear Filter
              </button>
            )}
          </div>

          {loading ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>Loading available services...</div>
          ) : catalogError ? (
            <div
              style={{
                backgroundColor: '#fef2f2',
                borderRadius: '16px',
                padding: '2rem 1.5rem',
                textAlign: 'center',
                border: '1px solid #fecaca',
                color: '#991b1b',
              }}
            >
              <AlertCircle size={36} color="#dc2626" style={{ margin: '0 auto 0.75rem' }} />
              <div style={{ fontSize: '1rem', fontWeight: 800 }}>Unable to load healthcare services</div>
              <p style={{ fontSize: '0.85rem', color: '#7f1d1d', marginTop: '0.35rem', maxWidth: '540px', marginInline: 'auto' }}>
                {catalogError}
              </p>
              <button
                type="button"
                onClick={() => void loadCatalog(true)}
                className="btn btn-primary btn-sm"
                style={{ marginTop: '1rem', borderRadius: '10px' }}
              >
                Retry Loading Services
              </button>
            </div>
          ) : filteredServices.length === 0 ? (
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '2.5rem 1.5rem',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
              }}
            >
              <AlertCircle size={36} color="#94a3b8" style={{ margin: '0 auto 0.75rem' }} />
              <div style={{ fontSize: '1rem', fontWeight: 700, color: '#1e293b' }}>No services found</div>
              <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.25rem' }}>
                Try adjusting your search query or selecting a different category.
              </p>
              <button
                onClick={() => { setSearchQuery(''); setSelectedCategorySlug('all'); }}
                className="btn btn-primary btn-sm"
                style={{ marginTop: '1rem', borderRadius: '10px' }}
              >
                View All Services
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
              {filteredServices.map((srv) => (
                <div
                  key={srv._id}
                  className="card"
                  style={{
                    padding: '1.15rem',
                    borderRadius: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          backgroundColor: '#e0f2fe',
                          color: '#0369a1',
                          padding: '0.2rem 0.55rem',
                          borderRadius: '6px',
                        }}
                      >
                        🏠 Home Visit Available
                      </span>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#64748b', fontSize: '0.75rem', fontWeight: 600 }}>
                        <Clock size={13} /> {srv.durationMinutes || 60} mins
                      </div>
                    </div>

                    <h4 style={{ fontSize: '1.025rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.35rem', lineHeight: 1.3 }}>
                      {srv.name}
                    </h4>

                    <p style={{ fontSize: '0.8rem', color: '#64748b', lineHeight: 1.4, marginBottom: '1rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {srv.description}
                    </p>
                  </div>

                  <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                        ₹{srv.basePrice}
                      </div>
                      {srv.originalPrice && srv.originalPrice > srv.basePrice && (
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', textDecoration: 'line-through', marginTop: '2px' }}>
                          ₹{srv.originalPrice} ({srv.discountPercent}% off)
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => navigate(`/book?serviceId=${srv._id}&mode=HOME_VISIT`)}
                      className="btn btn-primary btn-sm"
                      style={{
                        padding: '0.5rem 0.95rem',
                        borderRadius: '10px',
                        fontWeight: 800,
                        fontSize: '0.825rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      Book Visit <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 6. Why Vitlojas 3-Step Trust Section */}
        <div
          style={{
            marginTop: '2.5rem',
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            padding: '1.5rem',
            border: '1px solid #e2e8f0',
          }}
        >
          <h4 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={20} color="#10b981" /> How Doorstep Healthcare Works
          </h4>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <div style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
                1
              </div>
              <div>
                <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a' }}>Select Service & Address</div>
                <div style={{ fontSize: '0.785rem', color: '#64748b', marginTop: '2px' }}>Choose therapy or test and enter your doorstep location.</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <div style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#ccfbf1', color: '#0d9488', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
                2
              </div>
              <div>
                <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a' }}>Nearby Specialist Assigned</div>
                <div style={{ fontSize: '0.785rem', color: '#64748b', marginTop: '2px' }}>Verified professionals within 5 km accept your visit request.</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <div style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
                3
              </div>
              <div>
                <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a' }}>Home Care & Easy Pay</div>
                <div style={{ fontSize: '0.785rem', color: '#64748b', marginTop: '2px' }}>OTP verified arrival, quality care, and secure payment after visit.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
