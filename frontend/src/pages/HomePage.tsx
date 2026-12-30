import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ServiceCategory, Service } from '../types';
import { fetchVerifiedCatalog } from '../utils/catalogApi';
import { extractCatalogErrorMessage, isLaboratoryTestService } from '../utils/catalogValidation';
import { Badge, Button, Card, EmptyState, SkeletonCard } from '../components/ui';
import {
  HeroCarouselBackdrop,
  HeroCarouselCaption,
  HeroCarouselDots,
  HOME_HERO_SLIDES,
  useInfiniteHeroCarousel,
} from '../components/HeroCarousel';
import { colors, radius, spacing, fontSize } from '../theme/tokens';
import {
  Activity,
  HeartHandshake,
  UserCheck,
  FlaskConical,
  Search,
  MapPin,
  ArrowRight,
  Clock,
  ShieldCheck,
  CalendarCheck,
  X,
  Home,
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

  const getCategoryIcon = (slugOrName: string, isSelected: boolean) => {
    const normalized = (slugOrName || '').toLowerCase();
    const iconColor = isSelected ? colors.textInverse : colors.primary;
    if (normalized.includes('occupat')) {
      return <HeartHandshake size={22} strokeWidth={2} color={isSelected ? colors.textInverse : colors.secondary} aria-hidden="true" />;
    }
    if (normalized.includes('elder') || normalized.includes('adult')) {
      return <UserCheck size={22} strokeWidth={2} color={iconColor} aria-hidden="true" />;
    }
    if (normalized.includes('lab') || normalized.includes('test')) {
      return <FlaskConical size={22} strokeWidth={2} color={iconColor} aria-hidden="true" />;
    }
    return <Activity size={22} strokeWidth={2} color={iconColor} aria-hidden="true" />;
  };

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

  return (
    <div style={{ width: '100%' }}>
      {/* Top Search & Greeting Band */}
      <section className="vit-hero-band" style={{ position: 'relative', overflow: 'hidden' }}>
        <HeroCarouselBackdrop controller={heroCarousel} />

        <div className="vit-hero-band__inner" style={{ position: 'relative', zIndex: 2, width: '100%' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: spacing[3],
              flexWrap: 'wrap',
              marginBottom: spacing[4],
            }}
          >
            <div>
              <h1
                style={{
                  fontSize: fontSize.xl,
                  fontWeight: 800,
                  color: colors.textInverse,
                  margin: 0,
                  lineHeight: 1.25,
                }}
              >
                Home Healthcare Services
              </h1>
              <p
                style={{
                  margin: `${spacing[1]} 0 0 0`,
                  fontSize: fontSize.sm,
                  color: '#e2e8f0',
                  fontWeight: 500,
                }}
              >
                Welcome back, <strong style={{ color: colors.textInverse }}>{user?.fullName || 'Patient'}</strong>
              </p>
            </div>

            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing[1],
                fontSize: fontSize.xs,
                fontWeight: 600,
                color: '#f8fafc',
                backgroundColor: 'rgba(15, 23, 42, 0.8)',
                border: '1px solid rgba(255, 255, 255, 0.24)',
                borderRadius: radius.full,
                padding: `${spacing[1]} ${spacing[3]}`,
              }}
            >
              <MapPin size={14} strokeWidth={2} aria-hidden="true" />
              Indore Home Visits
            </span>
          </div>

          <div style={{ maxWidth: '600px' }}>
            <label
              htmlFor="home-service-search"
              style={{
                display: 'block',
                fontSize: fontSize.xs,
                fontWeight: 600,
                color: '#e2e8f0',
                marginBottom: spacing[1],
              }}
            >
              Search healthcare services or laboratory tests
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search
                size={18}
                strokeWidth={2}
                color={colors.textMuted}
                aria-hidden="true"
                style={{ position: 'absolute', left: '14px', pointerEvents: 'none' }}
              />
              <input
                id="home-service-search"
                type="search"
                placeholder="Search therapy sessions, blood tests, elder care..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  minHeight: '46px',
                  padding: `0 ${searchQuery ? '48px' : '16px'} 0 42px`,
                  borderRadius: radius.md,
                  border: '1px solid var(--color-border)',
                  backgroundColor: colors.surface,
                  color: colors.text,
                  fontSize: fontSize.base,
                  fontWeight: 500,
                }}
              />
              {searchQuery ? (
                <button
                  type="button"
                  className="ui-icon-btn"
                  aria-label="Clear search"
                  title="Clear search"
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: '2px' }}
                >
                  <X size={18} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <HeroCarouselCaption controller={heroCarousel} />
        </div>

        <HeroCarouselDots slides={HOME_HERO_SLIDES} controller={heroCarousel} />
      </section>

      <div className="vit-page">
        {/* Active Booking Tracker */}
        {activeBooking ? (
          <Card
            padding="md"
            style={{
              marginBottom: spacing[6],
              borderColor: colors.successBorder,
              backgroundColor: colors.successBg,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing[3],
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: radius.md,
                    backgroundColor: colors.success,
                    color: colors.textInverse,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Clock size={20} strokeWidth={2} aria-hidden="true" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.successText, textTransform: 'uppercase' }}>
                    Active Home Visit • {activeBooking.bookingNumber || 'In Progress'}
                  </div>
                  <div
                    style={{
                      fontSize: fontSize.base,
                      fontWeight: 700,
                      color: colors.text,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {activeBooking.serviceId?.name || 'Healthcare Service'}
                  </div>
                </div>
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate(`/booking-live/${activeBooking._id}`)}
                rightIcon={<ArrowRight size={15} strokeWidth={2} />}
              >
                Track Live
              </Button>
            </div>
          </Card>
        ) : null}

        {/* Primary Action Banner */}
        <Card
          padding="lg"
          style={{
            marginBottom: spacing[8],
            backgroundColor: colors.surfaceSubtle,
            borderColor: colors.primaryBorder,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing[4],
              flexWrap: 'wrap',
            }}
          >
            <div style={{ maxWidth: '620px' }}>
              <h2 className="vit-h2">Doorstep Physiotherapy, Caregiving &amp; Diagnostics</h2>
              <p className="vit-subtitle" style={{ fontSize: fontSize.sm }}>
                Book verified physiotherapists, occupational therapists, elder caregivers, and laboratory sample collection at your address in Indore.
              </p>
            </div>
            <Button
              variant="primary"
              size="lg"
              leftIcon={<CalendarCheck size={18} strokeWidth={2} />}
              rightIcon={<ArrowRight size={16} strokeWidth={2} />}
              onClick={() => navigate('/book?mode=HOME_VISIT')}
            >
              Book Visit
            </Button>
          </div>
        </Card>

        {/* Healthcare Categories */}
        <section style={{ marginBottom: spacing[8] }} aria-labelledby="verticals-heading">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: spacing[3],
              gap: spacing[2],
              flexWrap: 'wrap',
            }}
          >
            <h2 id="verticals-heading" className="vit-h2" style={{ margin: 0, fontSize: fontSize.lg }}>
              Healthcare Categories
            </h2>
            <span style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 600 }}>
              {categories.length} Specialized Categories
            </span>
          </div>

          {loading ? (
            <div className="vit-grid">
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
            </div>
          ) : catalogError && categories.length === 0 ? (
            <EmptyState
              variant="error"
              title="Could not load categories"
              description={catalogError}
              actionLabel="Retry"
              onAction={() => void loadCatalog(true)}
            />
          ) : (
            <div className="category-scroll-row" role="group" aria-label="Filter services by category">
              {categories.map((cat) => {
                const isSelected = selectedCategorySlug === cat.slug;
                return (
                  <button
                    key={cat._id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCategorySlug(isSelected ? 'all' : cat.slug)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: '124px',
                      minHeight: '96px',
                      padding: spacing[3],
                      borderRadius: radius.md,
                      backgroundColor: isSelected ? colors.primary : colors.surface,
                      color: isSelected ? colors.textInverse : colors.text,
                      border: `1px solid ${isSelected ? colors.primary : colors.border}`,
                      boxShadow: 'var(--shadow-xs)',
                      cursor: 'pointer',
                      flexShrink: 0,
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: radius.sm,
                        backgroundColor: isSelected ? 'rgba(255, 255, 255, 0.16)' : colors.surfaceSubtle,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: spacing[2],
                      }}
                    >
                      {getCategoryIcon(cat.slug, isSelected)}
                    </div>
                    <span style={{ fontSize: fontSize.sm, fontWeight: 700, lineHeight: 1.25 }}>
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Available Services */}
        <section aria-labelledby="services-heading">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: spacing[4],
              gap: spacing[2],
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 id="services-heading" className="vit-h2" style={{ margin: 0, fontSize: fontSize.lg }}>
                Available Services
              </h2>
              <p style={{ fontSize: fontSize.sm, color: colors.textMuted, margin: `${spacing[1]} 0 0 0` }}>
                {selectedCategorySlug !== 'all'
                  ? `Showing ${filteredServices.length} services in ${categories.find((c) => c.slug === selectedCategorySlug)?.name || 'selected category'}`
                  : `${filteredServices.length} verified home visit services`}
              </p>
            </div>

            {selectedCategorySlug !== 'all' ? (
              <Button variant="ghost" size="sm" onClick={() => setSelectedCategorySlug('all')}>
                Clear Filter
              </Button>
            ) : null}
          </div>

          {loading ? (
            <div className="vit-grid">
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ) : catalogError ? (
            <EmptyState
              variant="error"
              title="Unable to load healthcare services"
              description={catalogError}
              actionLabel="Retry Loading Services"
              onAction={() => void loadCatalog(true)}
            />
          ) : filteredServices.length === 0 ? (
            <EmptyState
              variant="empty"
              title="No services found"
              description="Try adjusting your search term or selecting another category."
              actionLabel="View All Services"
              onAction={() => {
                setSearchQuery('');
                setSelectedCategorySlug('all');
              }}
            />
          ) : (
            <div className="vit-grid">
              {filteredServices.map((srv) => (
                <Card
                  key={srv._id}
                  padding="md"
                  style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: spacing[4] }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: spacing[2],
                        marginBottom: spacing[2],
                        flexWrap: 'wrap',
                      }}
                    >
                      <Badge variant="info" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
                        Home Visit
                      </Badge>

                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: spacing[1],
                          color: colors.textMuted,
                          fontSize: fontSize.xs,
                          fontWeight: 600,
                        }}
                      >
                        <Clock size={13} strokeWidth={2} aria-hidden="true" />
                        {srv.durationMinutes || 60} mins
                      </span>
                    </div>

                    <h3
                      style={{
                        fontSize: fontSize.base,
                        fontWeight: 700,
                        color: colors.text,
                        margin: `0 0 ${spacing[1]} 0`,
                        lineHeight: 1.35,
                      }}
                    >
                      {srv.name}
                    </h3>

                    <p
                      style={{
                        fontSize: fontSize.sm,
                        color: colors.textMuted,
                        lineHeight: 1.45,
                        margin: 0,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {srv.description}
                    </p>
                  </div>

                  <div
                    style={{
                      borderTop: `1px solid ${colors.border}`,
                      paddingTop: spacing[3],
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: spacing[3],
                    }}
                  >
                    <div>
                      <div style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.text, lineHeight: 1.1 }}>
                        ₹{srv.basePrice}
                      </div>
                      {srv.originalPrice && srv.originalPrice > srv.basePrice ? (
                        <div style={{ fontSize: fontSize.xs, color: colors.textMuted, textDecoration: 'line-through', marginTop: '2px' }}>
                          ₹{srv.originalPrice} ({srv.discountPercent}% off)
                        </div>
                      ) : null}
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      rightIcon={<ArrowRight size={14} strokeWidth={2} />}
                      onClick={() => navigate(`/book?serviceId=${srv._id}&mode=HOME_VISIT`)}
                    >
                      Book Visit
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* How Doorstep Healthcare Works */}
        <Card padding="lg" style={{ marginTop: spacing[8] }}>
          <h3
            style={{
              fontSize: fontSize.base,
              fontWeight: 700,
              color: colors.text,
              margin: `0 0 ${spacing[4]} 0`,
              display: 'flex',
              alignItems: 'center',
              gap: spacing[2],
            }}
          >
            <ShieldCheck size={18} strokeWidth={2} color={colors.success} aria-hidden="true" />
            How Doorstep Care Works
          </h3>

          <div className="vit-grid">
            <div style={{ display: 'flex', gap: spacing[3] }}>
              <span className="vit-step-num" aria-hidden="true">1</span>
              <div>
                <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>
                  Select Service &amp; Address
                </div>
                <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: `${spacing[1]} 0 0 0`, lineHeight: 1.45 }}>
                  Choose your therapy or test and enter your doorstep address.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: spacing[3] }}>
              <span className="vit-step-num" aria-hidden="true">2</span>
              <div>
                <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>
                  Verified Specialist Assigned
                </div>
                <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: `${spacing[1]} 0 0 0`, lineHeight: 1.45 }}>
                  Available professionals near your location accept your booking.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: spacing[3] }}>
              <span className="vit-step-num" aria-hidden="true">3</span>
              <div>
                <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>
                  Home Care &amp; Post-Visit Payment
                </div>
                <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: `${spacing[1]} 0 0 0`, lineHeight: 1.45 }}>
                  OTP-verified visit arrival and secure payment after service completion.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
