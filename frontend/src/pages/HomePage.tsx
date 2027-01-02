import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ServiceCategory, Service } from '../types';
import { fetchVerifiedCatalog } from '../utils/catalogApi';
import {
  compareLaboratoryServicesByPrice,
  extractCatalogErrorMessage,
  isLaboratoryTestService,
} from '../utils/catalogValidation';
import { Button, EmptyState, SkeletonCard } from '../components/ui';
import { HomeSearchSuggestions } from '../components/HomeSearchSuggestions';
import {
  HeroCarouselBackdrop,
  HeroCarouselDots,
  HOME_HERO_SLIDES,
  useInfiniteHeroCarousel,
} from '../components/HeroCarousel';
import { colors, spacing, fontSize } from '../theme/tokens';
import {
  Activity,
  HeartHandshake,
  UserCheck,
  FlaskConical,
  ArrowRight,
  ChevronRight,
  Clock,
  ShieldCheck,
  Lock,
  IndianRupee,
  Phone,
  X,
} from 'lucide-react';

export const HomePage: React.FC = () => {
  const { user, token, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const heroCarousel = useInfiniteHeroCarousel(HOME_HERO_SLIDES);

  const normalizedRole = String(user?.role || '').toUpperCase().trim();
  const isNonCustomerRole = Boolean(
    token && user && ['PROVIDER', 'LAB', 'LAB_EMPLOYEE', 'CLINIC'].includes(normalizedRole)
  );

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [activeBooking, setActiveBooking] = useState<any | null>(null);
  const [overlayDismissedId, setOverlayDismissedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [stepPaused, setStepPaused] = useState(false);
  const [catalogTab, setCatalogTab] = useState<'THERAPIES' | 'LABS'>('THERAPIES');
  const catalogLoadedRef = useRef(false);
  const catalogLoadingRef = useRef(false);

  // Gently cycle active step (1 -> 2 -> 3) when idle
  useEffect(() => {
    if (stepPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const t = window.setInterval(() => {
      setActiveStepIdx((prev) => (prev + 1) % 3);
    }, 3500);
    return () => window.clearInterval(t);
  }, [stepPaused]);

  const loadCatalog = useCallback(async (force = false) => {
    if (catalogLoadingRef.current) return;
    if (!force && catalogLoadedRef.current) return;

    catalogLoadingRef.current = true;
    setLoading(true);
    setCatalogError(null);
    try {
      const { categories: nextCats, services: nextServices } = await fetchVerifiedCatalog({ force });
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
    const fetchActive = () => {
      api
        .get('/bookings/active')
        .then((activeRes) => {
          if (cancelled) return;
          const bk = activeRes.data?.success ? activeRes.data.booking : null;
          setActiveBooking(bk || null);
        })
        .catch(() => {
          // Non-critical check
        });
    };
    fetchActive();
    const timer = window.setInterval(fetchActive, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authLoading, token, isNonCustomerRole, normalizedRole, user?.id]);

  const getCategoryIcon = (slugOrName: string) => {
    const normalized = (slugOrName || '').toLowerCase();
    if (normalized.includes('occupat')) return <HeartHandshake size={20} strokeWidth={2} aria-hidden="true" />;
    if (normalized.includes('elder') || normalized.includes('adult')) return <UserCheck size={20} strokeWidth={2} aria-hidden="true" />;
    if (normalized.includes('lab') || normalized.includes('test')) return <FlaskConical size={20} strokeWidth={2} aria-hidden="true" />;
    return <Activity size={20} strokeWidth={2} aria-hidden="true" />;
  };

  const getCategoryCount = (cat: ServiceCategory) =>
    services.filter((s) => {
      const catId = typeof s.categoryId === 'object' ? s.categoryId?._id : s.categoryId;
      const catSlug = typeof s.categoryId === 'object' ? s.categoryId?.slug : '';
      return catId === cat._id || catSlug === cat.slug;
    }).length;

  const { homeTherapies, popularLabTests, totalLabTests } = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const matches = (s: Service) =>
      !q || s.name.toLowerCase().includes(q) || (s.description || '').toLowerCase().includes(q);

    const labAll = services
      .filter((s) => isLaboratoryTestService(s))
      .sort(compareLaboratoryServicesByPrice);
    const therapyAll = services.filter((s) => !isLaboratoryTestService(s));

    return {
      homeTherapies: therapyAll.filter(matches).slice(0, 6),
      popularLabTests: labAll.filter(matches).slice(0, 6),
      totalLabTests: labAll.length,
    };
  }, [services, searchQuery]);

  if (authLoading && token) {
    return (
      <div
        role="status"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
          gap: spacing[3],
        }}
      >
        <span
          className="ui-spinner"
          aria-hidden="true"
          style={{ width: '32px', height: '32px', borderWidth: '3px', color: colors.primary }}
        />
        <p style={{ color: colors.textMuted, fontSize: fontSize.sm, fontWeight: 600 }}>
          Loading your account...
        </p>
      </div>
    );
  }

  if (token && user) {
    if (normalizedRole === 'PROVIDER') return <Navigate to="/provider/dashboard" replace />;
    if (normalizedRole === 'LAB') return <Navigate to="/lab/dashboard" replace />;
    if (normalizedRole === 'LAB_EMPLOYEE') return <Navigate to="/employee/portal" replace />;
    if (normalizedRole === 'CLINIC') return <Navigate to="/clinic/dashboard" replace />;
  }

  const showOverlay =
    activeBooking && (activeBooking._id || activeBooking.id) && overlayDismissedId !== (activeBooking._id || activeBooking.id);

  return (
    <div style={{ width: '100%' }}>
      {/* Hero Band */}
      <section className="vit-hero-band" style={{ position: 'relative', overflow: 'visible', zIndex: 20 }}>
        <HeroCarouselBackdrop controller={heroCarousel} />

        <div className="vit-hero-band__inner" style={{ position: 'relative', zIndex: 2, width: '100%' }}>
          <div style={{ maxWidth: '680px' }}>
            <h1
              style={{
                fontSize: fontSize['2xl'],
                fontWeight: 800,
                color: colors.textInverse,
                margin: 0,
                lineHeight: 1.18,
                letterSpacing: '-0.025em',
              }}
            >
              Verified home healthcare at your doorstep
            </h1>
            <p
              style={{
                margin: `${spacing[2]} 0 ${spacing[4]} 0`,
                fontSize: fontSize.base,
                color: '#e2e8f0',
                lineHeight: 1.45,
                maxWidth: '520px',
              }}
            >
              Physiotherapy, Occupational Therapy, Elder Care, and Lab Tests at home in Indore.
            </p>

            <HomeSearchSuggestions value={searchQuery} onChange={setSearchQuery} />
          </div>
        </div>

        <HeroCarouselDots slides={HOME_HERO_SLIDES} controller={heroCarousel} />
      </section>

      <div className={`vit-page${showOverlay ? ' vit-page--with-floating-bar' : ''}`} style={{ paddingTop: spacing[4] }}>
        {/* 1. MERGED PANEL: How Home Booking Works + Trust Strip (single clean card) */}
        <section
          className="vit-promise-panel vit-reveal"
          style={{ marginBottom: spacing[4] }}
          aria-labelledby="how-it-works-heading"
          onMouseEnter={() => setStepPaused(true)}
          onMouseLeave={() => setStepPaused(false)}
          onFocus={() => setStepPaused(true)}
          onBlur={() => setStepPaused(false)}
        >
          <div className="vit-promise-panel__top">
            <div className="vit-promise-panel__header">
              <h2 id="how-it-works-heading" style={{ margin: 0, fontSize: fontSize.base, fontWeight: 700, color: colors.text }}>
                How home booking works
              </h2>
              <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.primary }}>
                Step {activeStepIdx + 1} of 3
              </span>
            </div>

            <div className="vit-how-rail" aria-hidden="true">
              <div className="vit-how-rail__fill" style={{ width: `${((activeStepIdx + 1) / 3) * 100}%` }} />
            </div>

            <div className="vit-how-steps-inline">
              {[
                {
                  num: 1,
                  title: 'Pick service & slot',
                  desc: 'See upfront prices before confirming.',
                },
                {
                  num: 2,
                  title: 'Verified specialist accepts',
                  desc: 'Track live arrival status at home.',
                },
                {
                  num: 3,
                  title: 'OTP start & pay after care',
                  desc: 'Cash, UPI QR, or bank transfer.',
                },
              ].map((st, idx) => {
                const isActive = activeStepIdx === idx;
                return (
                  <button
                    key={st.num}
                    type="button"
                    className={`vit-how-step${isActive ? ' vit-how-step--active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => setActiveStepIdx(idx)}
                  >
                    <span className="vit-how-step__num" aria-hidden="true">{st.num}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text, lineHeight: 1.3 }}>
                        {st.title}
                      </div>
                      <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: '2px', lineHeight: 1.35 }}>
                        {st.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="vit-trust-bar" aria-label="Safety and trust guarantees">
            <div className="vit-trust-pill">
              <span className="vit-trust-pill__icon"><ShieldCheck size={15} strokeWidth={2.2} aria-hidden="true" /></span>
              <span>Admin-verified providers</span>
            </div>
            <div className="vit-trust-pill">
              <span className="vit-trust-pill__icon"><Lock size={15} strokeWidth={2.2} aria-hidden="true" /></span>
              <span>Private health records</span>
            </div>
            <div className="vit-trust-pill">
              <span className="vit-trust-pill__icon"><IndianRupee size={15} strokeWidth={2.2} aria-hidden="true" /></span>
              <span>Upfront visible prices</span>
            </div>
            <a href="tel:+918120966578" className="vit-trust-pill">
              <span className="vit-trust-pill__icon"><Phone size={15} strokeWidth={2.2} aria-hidden="true" /></span>
              <span style={{ color: colors.primary }}>+91 81209 66578</span>
            </a>
          </div>
        </section>

        {/* 2. Choose a Service (sleek compact horizontal cards) */}
        <section style={{ marginBottom: spacing[6] }} aria-labelledby="core-services-heading">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2], marginBottom: spacing[3] }}>
            <h2 id="core-services-heading" style={{ margin: 0, fontSize: fontSize.lg, fontWeight: 700, color: colors.text }}>
              Choose a service
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/book?mode=HOME_VISIT')} rightIcon={<ArrowRight size={15} />}>
              Book visit
            </Button>
          </div>

          {loading ? (
            <div className="vit-home-cat-grid">
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
            </div>
          ) : catalogError && categories.length === 0 ? (
            <EmptyState
              variant="error"
              title="Could not load services"
              description={catalogError}
              actionLabel="Retry"
              onAction={() => void loadCatalog(true)}
            />
          ) : (
            <div className="vit-home-cat-grid">
              {categories.map((cat) => {
                const count = getCategoryCount(cat);
                return (
                  <button
                    key={cat._id}
                    type="button"
                    className="vit-home-cat-card"
                    onClick={() => navigate(`/book?category=${encodeURIComponent(cat.slug)}&mode=HOME_VISIT`)}
                  >
                    <div className="vit-home-cat-card__left">
                      <div className="vit-home-cat-card__icon">{getCategoryIcon(cat.slug)}</div>
                      <div style={{ minWidth: 0 }}>
                        <div className="vit-home-cat-card__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {cat.name}
                        </div>
                        {count > 0 ? (
                          <div className="vit-home-cat-card__meta">
                            {count} {cat.slug.includes('lab') ? 'tests' : 'services'}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <ChevronRight size={16} color={colors.textMuted} aria-hidden="true" style={{ flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. MERGED CATALOG SECTION: Segmented tabs (Home Therapies | Lab Tests) */}
        <section aria-labelledby="featured-catalog-heading">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing[3],
              marginBottom: spacing[3],
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap', flex: 1 }}>
              <h2 id="featured-catalog-heading" style={{ margin: 0, fontSize: fontSize.lg, fontWeight: 700, color: colors.text }}>
                Popular bookings
              </h2>
              <div className="vit-seg-tabs" role="tablist" aria-label="Popular booking categories">
                <button
                  type="button"
                  role="tab"
                  className={`vit-seg-tab${catalogTab === 'THERAPIES' ? ' vit-seg-tab--active' : ''}`}
                  aria-selected={catalogTab === 'THERAPIES'}
                  onClick={() => setCatalogTab('THERAPIES')}
                >
                  Home therapies
                </button>
                <button
                  type="button"
                  role="tab"
                  className={`vit-seg-tab${catalogTab === 'LABS' ? ' vit-seg-tab--active' : ''}`}
                  aria-selected={catalogTab === 'LABS'}
                  onClick={() => setCatalogTab('LABS')}
                >
                  Lab tests{totalLabTests > 0 ? ` (${totalLabTests})` : ''}
                </button>
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              rightIcon={<ArrowRight size={15} />}
              onClick={() => navigate(catalogTab === 'LABS' ? '/services/lab-test' : '/services')}
            >
              {catalogTab === 'LABS' ? 'View all tests' : 'View all services'}
            </Button>
          </div>

          {loading ? (
            <div className="vit-grid">
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </div>
          ) : catalogTab === 'THERAPIES' ? (
            <div className="vit-grid">
              {homeTherapies.map((srv) => (
                <article key={srv._id} className="vit-modern-card">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2], marginBottom: '6px' }}>
                      <span style={{ fontSize: fontSize.xs, fontWeight: 600, color: colors.primary }}>
                        Home visit
                      </span>
                      <span style={{ fontSize: fontSize.xs, color: colors.textMuted, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} aria-hidden="true" />
                        {srv.durationMinutes || 60} mins
                      </span>
                    </div>
                    <h3 style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text, margin: '0 0 4px 0', lineHeight: 1.3 }}>
                      {srv.name}
                    </h3>
                    <p className="vit-service-card__desc">{srv.description}</p>
                  </div>

                  <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: spacing[2], display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                      <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.text }}>₹{srv.basePrice}</span>
                      {srv.originalPrice && srv.originalPrice > srv.basePrice ? (
                        <span style={{ fontSize: fontSize.xs, color: colors.textMuted, textDecoration: 'line-through' }}>
                          ₹{srv.originalPrice}
                        </span>
                      ) : null}
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      rightIcon={<ArrowRight size={14} />}
                      onClick={() => navigate(`/book?serviceId=${srv._id}&mode=HOME_VISIT`)}
                    >
                      Book
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="vit-grid">
              {popularLabTests.map((test) => (
                <article key={test._id} className="vit-modern-card" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: fontSize.xs, fontWeight: 600, color: colors.primary, marginBottom: '2px' }}>
                      Lab test · Home collection
                    </div>
                    <h3 style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text, margin: 0, lineHeight: 1.3 }}>
                      {test.name}
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '4px' }}>
                      <span style={{ fontSize: fontSize.base, fontWeight: 800, color: colors.text }}>₹{test.basePrice}</span>
                      {test.originalPrice && test.originalPrice > test.basePrice ? (
                        <span style={{ fontSize: fontSize.xs, color: colors.textMuted, textDecoration: 'line-through' }}>
                          ₹{test.originalPrice}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate(`/book?serviceId=${test._id}&category=lab-test&mode=HOME_VISIT`)}
                  >
                    Book
                  </Button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Floating Active Booking Overlay */}
      {(() => {
        const activeId = activeBooking?._id || activeBooking?.id;
        if (!activeBooking || !activeId || overlayDismissedId === activeId) return null;

        const rawServiceId =
          typeof activeBooking.serviceId === 'object' ? activeBooking.serviceId?._id : activeBooking.serviceId;
        const matchedService = rawServiceId ? services.find((s) => s._id === rawServiceId) : null;
        const serviceTitle =
          matchedService?.name ||
          activeBooking.serviceName ||
          (typeof activeBooking.serviceId === 'object' ? activeBooking.serviceId?.name : null) ||
          activeBooking.items?.[0]?.serviceName ||
          activeBooking.items?.[0]?.name ||
          'Booked Healthcare Service';

        const statusLabel = String(activeBooking.status || 'ACTIVE').replace(/_/g, ' ');
        const providerName =
          activeBooking.assignedProfessional?.fullName ||
          activeBooking.assignedProfessional?.name ||
          null;
        const shortRef = activeBooking.bookingNumber
          ? `#${String(activeBooking.bookingNumber).split('-').pop()}`
          : null;
        const slotText = [
          activeBooking.bookingDate,
          activeBooking.timeSlot?.startTime ? `${activeBooking.timeSlot.startTime}` : null,
          shortRef,
        ]
          .filter(Boolean)
          .join(' • ');

        return (
          <div
            role="button"
            tabIndex={0}
            data-testid="home-active-booking-overlay"
            aria-label={`Open booking details for ${serviceTitle}`}
            className="vit-active-booking-overlay"
            onClick={() => navigate(`/bookings/${activeId}`)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate(`/bookings/${activeId}`);
              }
            }}
          >
            <div className="vit-active-booking-overlay__icon" aria-hidden="true">
              <Clock size={17} strokeWidth={2.2} />
            </div>

            <div className="vit-active-booking-overlay__body">
              <div className="vit-active-booking-overlay__top">
                <span className="vit-active-booking-overlay__title">{serviceTitle}</span>
                <span className="vit-active-booking-overlay__status">{statusLabel}</span>
              </div>
              <div className="vit-active-booking-overlay__sub">
                {[providerName, slotText].filter(Boolean).join(' • ') || 'Tap to view booking details'}
              </div>
            </div>

            <div className="vit-active-booking-overlay__actions">
              <span className="vit-active-booking-overlay__cta">
                <span>Details</span>
                <ArrowRight size={13} strokeWidth={2.5} aria-hidden="true" />
              </span>
              <button
                type="button"
                className="vit-active-booking-overlay__close"
                aria-label="Hide active booking overlay"
                onClick={(e) => {
                  e.stopPropagation();
                  setOverlayDismissedId(activeId);
                }}
              >
                <X size={15} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
