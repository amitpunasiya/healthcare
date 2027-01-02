import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';
import { LabProfile, Service } from '../types';
import { extractCity } from '../utils/location';
import {
  compareLaboratoryServicesByPrice,
  isLaboratoryTestService,
} from '../utils/catalogValidation';
import { Badge, Button, Card, EmptyState, Input, Modal, SkeletonCard, useToast } from '../components/ui';
import { colors, fontSize, spacing } from '../theme/tokens';
import {
  MapPin,
  CheckCircle2,
  Home,
  ArrowLeft,
  ArrowRight,
  Navigation,
  ShoppingCart,
  Search,
  Plus,
  Check,
  Clock,
  AlertTriangle,
  X,
} from 'lucide-react';

export const LabsPage: React.FC = () => {
  const [labs, setLabs] = useState<LabProfile[]>([]);
  const [searchCity, setSearchCity] = useState('');
  const [homeCollectionOnly, setHomeCollectionOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locStatus, setLocStatus] = useState<{ text: string; tone: 'info' | 'warning' | 'danger' } | null>(null);
  const navigate = useNavigate();

  const fetchLabs = useCallback(async (overrideCity?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      const cityToUse = overrideCity !== undefined ? overrideCity : searchCity;
      if (cityToUse.trim()) params.set('city', cityToUse.trim());
      if (homeCollectionOnly) params.set('homeSampleCollection', 'true');

      const qs = params.toString();
      const res = await api.get(qs ? `/labs?${qs}` : '/labs');
      if (res.data?.success) {
        setLabs(res.data.labs || []);
      } else {
        setLabs([]);
      }
    } catch (err: any) {
      console.error('Failed to fetch labs', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load diagnostic laboratories. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [searchCity, homeCollectionOnly]);

  const handleUseCurrentLocation = () => {
    setLocStatus(null);
    if (!navigator.geolocation) {
      setLocStatus({ text: 'Geolocation is not supported by your browser.', tone: 'danger' });
      return;
    }
    setLocLoading(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const inIndiaBounds = lat >= 6.5 && lat <= 35.7 && lng >= 68.1 && lng <= 97.4;
        if (!inIndiaBounds) {
          setLocLoading(false);
          setLocStatus({
            text: 'Our services are currently available only within India.',
            tone: 'warning',
          });
          return;
        }
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
          const data = await res.json();
          if (data && data.address) {
            const countryCode = data.address.country_code?.toLowerCase();
            const countryName = data.address.country?.toLowerCase();
            if ((countryCode && countryCode !== 'in') || (countryName && !countryName.includes('india'))) {
              setLocLoading(false);
              setLocStatus({
                text: 'Our services are currently available only within India.',
                tone: 'warning',
              });
              return;
            }
            const detectedCity = extractCity(data.address);
            if (detectedCity) {
              setSearchCity(detectedCity);
              setLocStatus({
                text: `Showing diagnostic labs near ${detectedCity} (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
                tone: 'info',
              });
              void fetchLabs(detectedCity);
            } else {
              setLocStatus({
                text: `Location captured (${lat.toFixed(4)}, ${lng.toFixed(4)}). Enter your city name to narrow results.`,
                tone: 'info',
              });
              void fetchLabs();
            }
          } else {
            void fetchLabs();
          }
        } catch {
          void fetchLabs();
        } finally {
          setLocLoading(false);
        }
      },
      (err) => {
        setLocLoading(false);
        const msg =
          err.code === 1
            ? 'Location permission denied. Enter your lab city manually.'
            : 'Location access unavailable. Search labs by city manually.';
        setLocStatus({ text: msg, tone: 'danger' });
      }
    );
  };

  useEffect(() => {
    void fetchLabs();
  }, [homeCollectionOnly]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchLabs();
  };

  return (
    <div className="vit-page">
      <div className="vit-page-header vit-page-header--center">
        <span className="vit-eyebrow">Diagnostic &amp; Pathology Centers</span>
        <h1 className="vit-h1">Verified Diagnostic Labs</h1>
        <p className="vit-subtitle vit-hide-sm">
          Select a certified diagnostic center to schedule blood tests and pathology panels with home sample collection.
        </p>
      </div>

      {/* Filter Bar */}
      <form className="vit-filter-bar" onSubmit={handleFilterSubmit} noValidate>
        <div style={{ display: 'flex', gap: spacing[3], flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              label="Search by city or location"
              type="text"
              placeholder="e.g. Indore"
              value={searchCity}
              onChange={(e) => setSearchCity(e.target.value)}
            />
          </div>

          <Button
            variant="secondary"
            loading={locLoading}
            loadingText="Locating..."
            leftIcon={<Navigation size={16} strokeWidth={2} />}
            onClick={handleUseCurrentLocation}
          >
            Use Current Location
          </Button>

          <Button type="submit" variant="primary" loading={loading}>
            Filter Labs
          </Button>
        </div>

        <div style={{ marginTop: spacing[3], paddingTop: spacing[3], borderTop: `1px solid ${colors.border}` }}>
          <label className="vit-checkbox-row">
            <input
              type="checkbox"
              checked={homeCollectionOnly}
              onChange={(e) => setHomeCollectionOnly(e.target.checked)}
            />
            <Home size={16} strokeWidth={2} color={colors.primary} aria-hidden="true" />
            <span>Home Sample Collection Available</span>
          </label>
        </div>

        {locStatus ? (
          <div
            role={locStatus.tone === 'info' ? 'status' : 'alert'}
            className={`vit-status-note vit-status-note--${locStatus.tone}`}
          >
            {locStatus.tone === 'info' ? (
              <MapPin size={15} strokeWidth={2} aria-hidden="true" />
            ) : (
              <AlertTriangle size={15} strokeWidth={2} aria-hidden="true" />
            )}
            <span>{locStatus.text}</span>
          </div>
        ) : null}
      </form>

      {/* Labs Grid */}
      {loading ? (
        <div className="vit-grid">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load diagnostic labs"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchLabs()}
        />
      ) : labs.length === 0 ? (
        <EmptyState
          variant="empty"
          title="No diagnostic labs found"
          description="Try clearing the city filter or viewing all registered diagnostic centers."
          actionLabel={searchCity.trim() || homeCollectionOnly ? 'Reset Filters' : undefined}
          onAction={
            searchCity.trim() || homeCollectionOnly
              ? () => {
                  setSearchCity('');
                  setHomeCollectionOnly(false);
                  setLocStatus(null);
                  void fetchLabs('');
                }
              : undefined
          }
        />
      ) : (
        <div className="vit-grid">
          {labs.map((l) => (
            <Card
              key={l._id}
              padding="md"
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: spacing[4] }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
                  <h2 style={{ fontSize: fontSize.lg, fontWeight: 700, color: colors.text, margin: 0 }}>
                    {l.labName}
                  </h2>
                  <CheckCircle2 size={18} strokeWidth={2} color={colors.success} aria-label="Verified lab" />
                </div>

                <p
                  style={{
                    color: colors.textMuted,
                    fontSize: fontSize.sm,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: spacing[1],
                    margin: `0 0 ${spacing[3]} 0`,
                  }}
                >
                  <MapPin size={16} strokeWidth={2} color={colors.primary} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{l.addressLine1}, {l.city} ({l.pincode})</span>
                </p>

                <div style={{ marginBottom: spacing[3] }}>
                  <Badge variant="success" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
                    Home Sample Collection (+₹{l.homeCollectionFee})
                  </Badge>
                </div>

                <div style={{ fontSize: fontSize.sm, color: colors.text }}>
                  <strong>Contact:</strong> {l.phone} • {l.email}
                </div>
              </div>

              <Button
                variant="primary"
                fullWidth
                rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                onClick={() => navigate(`/labs/${l._id}`)}
              >
                Select Tests &amp; Book Collection
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const LabProfilePage: React.FC = () => {
  const { labId } = useParams<{ labId: string }>();
  const [lab, setLab] = useState<LabProfile | null>(null);
  const [tests, setTests] = useState<Service[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubCat, setSelectedSubCat] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [resolvingConflict, setResolvingConflict] = useState(false);
  const [conflictModal, setConflictModal] = useState<{
    open: boolean;
    message: string;
    pendingServiceId: string;
    existingLabName: string;
  }>({ open: false, message: '', pendingServiceId: '', existingLabName: '' });

  const navigate = useNavigate();
  const toast = useToast();

  const fetchLabData = useCallback(async () => {
    if (!labId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [labRes, servRes, cartRes] = await Promise.all([
        api.get(`/labs/${labId}`),
        api.get('/services'),
        api.get('/cart').catch(() => ({ data: { cart: null } })),
      ]);

      if (labRes.data?.success && labRes.data.lab) {
        setLab(labRes.data.lab);
      } else {
        setLab(null);
      }

      if (servRes.data?.success) {
        const labTests = (servRes.data.services || [])
          .filter((s: any) => isLaboratoryTestService(s) || s.testCategory === 'Blood Test')
          .sort(compareLaboratoryServicesByPrice);
        setTests(labTests);
      }

      if (cartRes.data?.success && cartRes.data.cart) {
        setCart(cartRes.data.cart);
      }
    } catch (err: any) {
      console.error('Failed to load lab profile', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load diagnostic centre details. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [labId]);

  useEffect(() => {
    void fetchLabData();
  }, [fetchLabData]);

  const handleAddToCart = async (serviceId: string) => {
    if (!lab) return;
    setAddingId(serviceId);

    try {
      const targetLabId = lab.userId?._id || lab.userId || lab._id;
      const res = await api.post('/cart/items', {
        serviceId,
        labId: targetLabId,
      });

      if (res.data?.success) {
        setCart(res.data.cart);
        toast.success('Test added to your diagnostic cart.');
      }
    } catch (err: any) {
      if (err.response?.status === 409 && err.response?.data?.conflict === 'DIFFERENT_CENTRE') {
        setConflictModal({
          open: true,
          message: err.response.data.message,
          pendingServiceId: serviceId,
          existingLabName: err.response.data.existingLabName || 'Another Diagnostic Centre',
        });
      } else if (err.response?.status === 401) {
        toast.error('Please sign in to add diagnostic tests to your cart.');
      } else {
        toast.error(err.response?.data?.message || 'Failed to add test to cart. Please try again.');
      }
    } finally {
      setAddingId(null);
    }
  };

  const handleResolveConflict = async () => {
    if (!conflictModal.pendingServiceId || !lab) return;
    setResolvingConflict(true);
    try {
      await api.delete('/cart');
      const targetLabId = lab.userId?._id || lab.userId || lab._id;
      const res = await api.post('/cart/items', {
        serviceId: conflictModal.pendingServiceId,
        labId: targetLabId,
      });

      if (res.data?.success) {
        setCart(res.data.cart);
        toast.success('Cart updated with tests from this diagnostic centre.');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to replace cart items.');
    } finally {
      setResolvingConflict(false);
      setConflictModal({ open: false, message: '', pendingServiceId: '', existingLabName: '' });
    }
  };

  const cartServiceIds = useMemo(() => {
    return new Set((cart?.items || []).map((it: any) => it.serviceId?.toString()));
  }, [cart]);

  const uniqueSubCategories = useMemo(() => {
    const set = new Set<string>();
    tests.forEach((t) => {
      if (t.testCategory) set.add(t.testCategory.trim());
    });
    return Array.from(set).sort();
  }, [tests]);

  const filteredTests = useMemo(() => {
    return tests.filter((t) => {
      if (selectedSubCat !== 'ALL' && t.testCategory !== selectedSubCat) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          (t.testCategory || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tests, selectedSubCat, searchQuery]);

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow">
        <SkeletonCard lines={4} />
        <div className="vit-grid" style={{ marginTop: spacing[6] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="error"
          title="Could not load diagnostic centre"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchLabData()}
          secondaryActionLabel="Back to Labs"
          onSecondaryAction={() => navigate('/labs')}
        />
      </div>
    );
  }

  if (!lab) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="empty"
          title="Diagnostic centre not found"
          description="This laboratory profile is unavailable."
          actionLabel="Browse Labs"
          onAction={() => navigate('/labs')}
        />
      </div>
    );
  }

  const cartItemsCount = cart?.items?.length || 0;
  const cartSubtotal = cart?.subtotal || 0;
  const isCartFreeVisit = cartSubtotal > 350;

  return (
    <div className={`vit-page vit-page--narrow ${cartItemsCount > 0 ? 'vit-page--with-floating-bar' : ''}`}>
      <div style={{ marginBottom: spacing[4] }}>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate('/labs')}>
          All Diagnostic Labs
        </Button>
      </div>

      {/* Centre Profile Header */}
      <Card padding="lg" style={{ marginBottom: spacing[6], borderLeft: `4px solid ${colors.primary}` }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: spacing[4],
          }}
        >
          <div>
            <div style={{ display: 'flex', gap: spacing[2], alignItems: 'center', marginBottom: spacing[2] }}>
              <h1 className="vit-h1" style={{ margin: 0 }}>{lab.labName}</h1>
              <CheckCircle2 size={22} strokeWidth={2} color={colors.success} aria-label="Verified diagnostic centre" />
            </div>
            <p
              style={{
                color: colors.textMuted,
                fontSize: fontSize.sm,
                display: 'flex',
                alignItems: 'center',
                gap: spacing[1],
                margin: 0,
              }}
            >
              <MapPin size={16} strokeWidth={2} color={colors.primary} aria-hidden="true" />
              {lab.addressLine1}, {lab.city}, {lab.state} - {lab.pincode}
            </p>
          </div>

          <div
            style={{
              backgroundColor: colors.successBg,
              border: `1px solid ${colors.successBorder}`,
              padding: `${spacing[3]} ${spacing[4]}`,
              borderRadius: 'var(--radius-md)',
            }}
          >
            <div style={{ fontWeight: 700, color: colors.successText, fontSize: fontSize.sm }}>
              Home Sample Collection Available
            </div>
            <div style={{ fontSize: fontSize.xs, color: colors.successText, marginTop: '2px' }}>
              Free collection on orders above ₹350 (or ₹{lab.homeCollectionFee || 30} visit charge)
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: spacing[6],
            fontSize: fontSize.sm,
            color: colors.text,
            borderTop: `1px solid ${colors.border}`,
            paddingTop: spacing[3],
            marginTop: spacing[4],
            flexWrap: 'wrap',
          }}
        >
          <span><strong>Phone:</strong> {lab.phone}</span>
          <span><strong>Email:</strong> {lab.email}</span>
          <span><strong>Accreditation:</strong> Verified Diagnostic Partner</span>
        </div>
      </Card>

      {/* Catalogue Filter & Search */}
      <div className="vit-filter-bar">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: spacing[4],
            marginBottom: uniqueSubCategories.length > 0 ? spacing[4] : 0,
          }}
        >
          <div>
            <h2 className="vit-h2" style={{ marginBottom: spacing[1] }}>
              Test Catalogue ({filteredTests.length})
            </h2>
            <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: 0 }}>
              Tests sorted lowest price first. Add tests to build a single-visit home collection order.
            </p>
          </div>

          <div style={{ width: '100%', maxWidth: '360px' }}>
            <Input
              label="Search blood tests"
              type="search"
              placeholder="Search test name or category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
              rightAdornment={
                searchQuery ? (
                  <button
                    type="button"
                    className="ui-icon-btn"
                    aria-label="Clear test search"
                    onClick={() => setSearchQuery('')}
                  >
                    <X size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : null
              }
            />
          </div>
        </div>

        {uniqueSubCategories.length > 0 ? (
          <div className="vit-pill-row" role="group" aria-label="Test subcategory filter">
            <Button
              size="sm"
              variant={selectedSubCat === 'ALL' ? 'primary' : 'secondary'}
              aria-pressed={selectedSubCat === 'ALL'}
              onClick={() => setSelectedSubCat('ALL')}
            >
              All Tests ({tests.length})
            </Button>
            {uniqueSubCategories.map((sc) => (
              <Button
                key={sc}
                size="sm"
                variant={selectedSubCat === sc ? 'primary' : 'secondary'}
                aria-pressed={selectedSubCat === sc}
                onClick={() => setSelectedSubCat(sc)}
              >
                {sc}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Tests Grid */}
      {filteredTests.length === 0 ? (
        <EmptyState
          variant="empty"
          title="No tests found"
          description="Try another search query or switch subcategory."
          actionLabel="Reset Search"
          onAction={() => {
            setSearchQuery('');
            setSelectedSubCat('ALL');
          }}
        />
      ) : (
        <div className="vit-grid">
          {filteredTests.map((t) => {
            const inCart = cartServiceIds.has(t._id.toString());
            const isAdding = addingId === t._id;

            return (
              <Card
                key={t._id}
                padding="md"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: spacing[3],
                  border: inCart ? `2px solid ${colors.primary}` : undefined,
                  backgroundColor: inCart ? colors.primaryLight : colors.surface,
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: spacing[2],
                      marginBottom: spacing[2],
                    }}
                  >
                    <Badge variant="neutral">{t.testCategory || 'Blood Test'}</Badge>
                    <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.primary }}>
                      ₹{t.basePrice}
                    </span>
                  </div>

                  <h3 style={{ fontSize: fontSize.base, fontWeight: 700, margin: `0 0 ${spacing[1]} 0`, color: colors.text }}>
                    {t.name}
                  </h3>
                  <p style={{ color: colors.textMuted, fontSize: fontSize.xs, margin: `0 0 ${spacing[2]} 0`, lineHeight: 1.45 }}>
                    {t.description || 'Certified diagnostic test panel'}
                  </p>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: spacing[1],
                      fontSize: fontSize.xs,
                      color: colors.textMuted,
                    }}
                  >
                    <Clock size={13} strokeWidth={2} aria-hidden="true" />
                    Turnaround: {t.durationMinutes || 24} hrs
                  </div>
                </div>

                <div style={{ display: 'flex', gap: spacing[2] }}>
                  {inCart ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      style={{ flex: 1 }}
                      leftIcon={<Check size={16} strokeWidth={2} />}
                      onClick={() => navigate('/cart')}
                    >
                      In Cart (View Cart)
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      style={{ flex: 1 }}
                      loading={isAdding}
                      loadingText="Adding..."
                      leftIcon={<Plus size={16} strokeWidth={2} />}
                      onClick={() => void handleAddToCart(t._id)}
                    >
                      Add to Cart
                    </Button>
                  )}

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      navigate(`/book/${t._id}?mode=HOME_VISIT&labId=${lab.userId?._id || lab.userId || lab._id}`)
                    }
                  >
                    Quick Book
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Floating Cart Bar */}
      {cartItemsCount > 0 ? (
        <div className="vit-floating-bar" role="region" aria-label="Diagnostic cart summary">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
              <ShoppingCart size={20} strokeWidth={2} color="#38bdf8" aria-hidden="true" />
              <span style={{ fontWeight: 800, fontSize: fontSize.base }}>
                {cartItemsCount} {cartItemsCount === 1 ? 'Test' : 'Tests'} in Cart • ₹{cartSubtotal}
              </span>
            </div>
            <div
              style={{
                fontSize: fontSize.xs,
                color: isCartFreeVisit ? '#4ade80' : '#fbbf24',
                marginTop: '2px',
                fontWeight: 600,
              }}
            >
              {isCartFreeVisit
                ? 'FREE home sample collection applied (order above ₹350)'
                : `Add ₹${351 - cartSubtotal} more for FREE home sample collection`}
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            rightIcon={<ArrowRight size={16} strokeWidth={2} />}
            onClick={() => navigate('/cart')}
          >
            View Cart &amp; Checkout
          </Button>
        </div>
      ) : null}

      {/* Accessible Single-Centre Cart Conflict Modal */}
      <Modal
        open={conflictModal.open}
        onClose={() =>
          !resolvingConflict &&
          setConflictModal({ open: false, message: '', pendingServiceId: '', existingLabName: '' })
        }
        title="Replace Cart Items?"
        description="A diagnostic order can only include tests from one centre at a time."
        size="sm"
        footer={
          <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              disabled={resolvingConflict}
              onClick={() =>
                setConflictModal({ open: false, message: '', pendingServiceId: '', existingLabName: '' })
              }
            >
              Keep Current Cart
            </Button>
            <Button
              variant="danger"
              loading={resolvingConflict}
              loadingText="Updating cart..."
              onClick={() => void handleResolveConflict()}
            >
              Discard &amp; Start New Order
            </Button>
          </div>
        }
      >
        <p style={{ color: colors.textSecondary, fontSize: fontSize.sm, lineHeight: 1.55, margin: 0 }}>
          {conflictModal.message}
        </p>
      </Modal>
    </div>
  );
};
