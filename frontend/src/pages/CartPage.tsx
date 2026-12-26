import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ShoppingCart,
  Trash2,
  Plus,
  ShieldCheck,
  MapPin,
  AlertCircle,
  FlaskConical,
  CheckCircle2,
  Tag,
} from 'lucide-react';
import api from '../api/client';
import { validateIndoreLocation, INDORE_UNAVAILABLE_MESSAGE } from '../utils/location';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';

const MORNING_SLOTS = [
  { value: '07:00-08:00', label: '07:00 AM - 08:00 AM' },
  { value: '08:00-09:00', label: '08:00 AM - 09:00 AM (Fasting)' },
  { value: '09:00-10:00', label: '09:00 AM - 10:00 AM' },
  { value: '10:00-11:00', label: '10:00 AM - 11:00 AM' },
];

export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const checkoutFormRef = useRef<HTMLFormElement>(null);

  const [cart, setCart] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [clearingCart, setClearingCart] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [error, setError] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponNotice, setCouponNotice] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  // Checkout Form State
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state] = useState('Madhya Pradesh');
  const [pincode, setPincode] = useState('');
  const [bookingDate, setBookingDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [timeSlot, setTimeSlot] = useState({ startTime: '08:00', endTime: '09:00' });
  const [notes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fetchCart = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get('/cart');
      if (res.data?.success) {
        setCart(res.data.cart);
      } else {
        setCart({ items: [], subtotal: 0, visitingCharge: 0, totalAmount: 0 });
      }
    } catch (err: any) {
      console.error(err);
      setLoadError(err.response?.data?.message || 'Unable to load your diagnostic cart. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCart();
  }, [fetchCart]);

  const handleRemoveItem = async (serviceId: string, itemName?: string) => {
    setError('');
    try {
      const res = await api.delete(`/cart/items/${serviceId}`);
      if (res.data?.success) {
        setCart(res.data.cart);
        toast.info(itemName ? `Removed ${itemName} from cart.` : 'Test removed from cart.');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to remove test from cart.';
      setError(msg);
      toast.error(msg);
    }
  };

  const handleClearCart = async () => {
    setClearingCart(true);
    try {
      await api.delete('/cart');
      setCart({ items: [], subtotal: 0, visitingCharge: 0, totalAmount: 0 });
      setShowClearConfirm(false);
      toast.info('Diagnostic cart cleared.');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to clear cart.');
    } finally {
      setClearingCart(false);
    }
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setApplyingCoupon(true);
    setCouponNotice(null);
    try {
      const res = await api.post('/cart/apply-coupon', { code: couponCode.trim() });
      if (res.data?.success) {
        setCart(res.data.cart);
        setCouponNotice({ text: res.data.message || 'Coupon applied.', tone: 'success' });
        toast.success(res.data.message || 'Coupon applied.');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Invalid coupon code.';
      setCouponNotice({ text: msg, tone: 'danger' });
    } finally {
      setApplyingCoupon(false);
    }
  };

  const validateField = (field: 'addressLine1' | 'city' | 'pincode' | 'bookingDate', val: string): string => {
    if (field === 'addressLine1' && !val.trim()) return 'Enter house, flat, or street address.';
    if (field === 'city' && !val.trim()) return 'Enter your city name (Indore).';
    if (field === 'pincode') {
      if (!val.trim()) return 'Enter a 6-digit PIN code.';
      if (!/^\d{6}$/.test(val.trim())) return 'PIN code must be 6 digits.';
    }
    if (field === 'bookingDate' && !val.trim()) return 'Select a sample collection date.';
    return '';
  };

  const handleFieldBlur = (field: 'addressLine1' | 'city' | 'pincode' | 'bookingDate', val: string) => {
    const err = validateField(field, val);
    setFieldErrors((prev) => {
      if (!err && !prev[field]) return prev;
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const nextErrors: Record<string, string> = {};
    const eAddr = validateField('addressLine1', addressLine1);
    if (eAddr) nextErrors.addressLine1 = eAddr;
    const eCity = validateField('city', city);
    if (eCity) nextErrors.city = eCity;
    const ePin = validateField('pincode', pincode);
    if (ePin) nextErrors.pincode = ePin;
    const eDate = validateField('bookingDate', bookingDate);
    if (eDate) nextErrors.bookingDate = eDate;

    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setError('Please complete all required collection address and date fields below.');
      window.setTimeout(() => {
        focusFirstInvalidField(checkoutFormRef.current, ['addressLine1', 'city', 'pincode', 'bookingDate']);
      }, 0);
      return;
    }

    const addr = { addressLine1, city, state, pincode, country: 'India' };
    const indoreCheck = validateIndoreLocation(addr);
    if (!indoreCheck.isIndore) {
      setError(INDORE_UNAVAILABLE_MESSAGE);
      setFieldErrors((prev) => ({
        ...prev,
        city: 'Home sample collection is currently limited to Indore.',
      }));
      window.setTimeout(() => {
        focusFirstInvalidField(checkoutFormRef.current, ['city', 'pincode']);
      }, 0);
      return;
    }

    setCheckingOut(true);

    try {
      const res = await api.post('/cart/checkout', {
        serviceAddress: {
          addressLine1,
          city,
          state,
          pincode,
          country: 'India',
        },
        bookingDate,
        timeSlot,
        notes,
      });

      if (res.data?.success && res.data.booking) {
        toast.success('Sample collection booking placed!');
        navigate(`/booking-success/${res.data.booking._id}`, {
          state: { booking: res.data.booking },
        });
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Checkout failed. Please try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow">
        <SkeletonCard lines={4} />
        <div className="vit-grid--split" style={{ marginTop: spacing[6] }}>
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="error"
          title="Unable to load diagnostic cart"
          description={loadError}
          actionLabel="Retry"
          onAction={() => void fetchCart()}
          secondaryActionLabel="Browse Labs"
          onSecondaryAction={() => navigate('/labs')}
        />
      </div>
    );
  }

  const items = cart?.items || [];
  const subtotal = cart?.subtotal || 0;
  const isFreeVisit = subtotal > 350;
  const amountNeededForFree = Math.max(0, 351 - subtotal);

  return (
    <div className="vit-page vit-page--narrow">
      <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], marginBottom: spacing[6] }}>
        <ShoppingCart size={26} strokeWidth={2} color={colors.primary} aria-hidden="true" />
        <h1 className="vit-h1" style={{ margin: 0 }}>Diagnostic Tests Cart</h1>
      </div>

      {error ? (
        <div
          role="alert"
          style={{
            padding: `${spacing[3]} ${spacing[4]}`,
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            color: colors.dangerText,
            borderRadius: radius.sm,
            marginBottom: spacing[4],
            fontWeight: 600,
            fontSize: fontSize.sm,
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
          }}
        >
          <AlertCircle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<FlaskConical size={26} strokeWidth={2} aria-hidden="true" />}
          title="Your diagnostic cart is empty"
          description="Explore verified diagnostic centres or browse blood tests to add them for home sample collection."
          actionLabel="Browse Diagnostic Centres"
          onAction={() => navigate('/labs')}
          secondaryActionLabel="Explore All Blood Tests"
          onSecondaryAction={() => navigate('/services')}
        />
      ) : (
        <div className="vit-grid--split">
          {/* Left Column: Visiting Charge Banner, Lab Info, Test Items */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
            <div
              style={{
                padding: spacing[4],
                borderRadius: radius.md,
                border: `1px solid ${isFreeVisit ? colors.successBorder : colors.warningBorder}`,
                backgroundColor: isFreeVisit ? colors.successBg : colors.warningBg,
                color: isFreeVisit ? colors.successText : colors.warningText,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], fontWeight: 700, fontSize: fontSize.sm }}>
                {isFreeVisit ? (
                  <CheckCircle2 size={18} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <AlertCircle size={18} strokeWidth={2} aria-hidden="true" />
                )}
                <span>
                  {isFreeVisit
                    ? 'FREE Home Sample Collection Unlocked (Order > ₹350)'
                    : `Add ₹${amountNeededForFree} more for FREE Home Sample Collection`}
                </span>
              </div>
              <p style={{ margin: `${spacing[1]} 0 0 0`, fontSize: fontSize.xs }}>
                Blood test orders with a subtotal strictly greater than ₹350 receive free home sample collection.
              </p>
            </div>

            {cart.labId ? (
              <Card padding="sm" variant="subtle">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap' }}>
                  <div>
                    <span
                      style={{
                        fontSize: fontSize.xs,
                        fontWeight: 700,
                        color: colors.textMuted,
                        textTransform: 'uppercase',
                      }}
                    >
                      Selected Diagnostic Centre
                    </span>
                    <div style={{ fontWeight: 700, color: colors.text, fontSize: fontSize.base }}>
                      {cart.labId.labName || 'Diagnostic Lab'}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Trash2 size={15} strokeWidth={2} color={colors.dangerText} />}
                    onClick={() => setShowClearConfirm(true)}
                    style={{ color: colors.dangerText }}
                  >
                    Clear All
                  </Button>
                </div>
              </Card>
            ) : null}

            <Card padding="md">
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {items.map((it: any) => (
                  <div
                    key={it.serviceId}
                    className="vit-kv-row"
                    style={{ padding: `${spacing[3]} 0` }}
                  >
                    <div>
                      <h2 style={{ margin: 0, fontSize: fontSize.base, fontWeight: 700, color: colors.text }}>
                        {it.name}
                      </h2>
                      <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                        {it.testCategory || 'Pathology Test'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontWeight: 800, fontSize: fontSize.base, color: colors.primary }}>
                          ₹{it.price}
                        </span>
                        {it.originalPrice && it.originalPrice > it.price ? (
                          <div style={{ fontSize: fontSize.xs, color: colors.textMuted, textDecoration: 'line-through' }}>
                            ₹{it.originalPrice}
                          </div>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="ui-icon-btn"
                        aria-label={`Remove ${it.name}`}
                        title={`Remove ${it.name}`}
                        onClick={() => void handleRemoveItem(it.serviceId, it.name)}
                      >
                        <Trash2 size={17} strokeWidth={2} color={colors.dangerText} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: spacing[4], textAlign: 'center' }}>
                <Link
                  to={cart.labId ? `/labs/${cart.labId._id || cart.labId}` : '/labs'}
                  className="ui-btn ui-btn--secondary ui-btn--sm"
                  style={{ textDecoration: 'none' }}
                >
                  <Plus size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Add More Blood Tests</span>
                </Link>
              </div>
            </Card>
          </div>

          {/* Right Column: Order Summary & Checkout Form */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
            <Card padding="md">
              <h2 className="vit-h2" style={{ fontSize: fontSize.lg, marginBottom: spacing[3] }}>
                Order Summary
              </h2>

              <div style={{ fontSize: fontSize.sm }}>
                <div className="vit-kv-row">
                  <span style={{ color: colors.textMuted }}>Tests Subtotal ({items.length})</span>
                  <strong>₹{subtotal}</strong>
                </div>

                <div className="vit-kv-row">
                  <span style={{ color: colors.textMuted }}>Home Sample Collection</span>
                  <Badge variant={cart.visitingCharge === 0 ? 'success' : 'warning'}>
                    {cart.visitingCharge === 0 ? 'FREE (₹0)' : `+₹${cart.visitingCharge}`}
                  </Badge>
                </div>

                {cart.couponDiscount > 0 ? (
                  <div className="vit-kv-row" style={{ color: colors.successText }}>
                    <span>Coupon ({cart.couponCode})</span>
                    <strong>-₹{cart.couponDiscount}</strong>
                  </div>
                ) : null}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: spacing[3],
                    marginTop: spacing[2],
                    borderTop: `1px solid ${colors.borderStrong}`,
                    fontSize: fontSize.lg,
                    fontWeight: 800,
                  }}
                >
                  <span>Total Payable</span>
                  <span style={{ color: colors.primary }}>₹{cart.totalAmount}</span>
                </div>
              </div>

              {/* Coupon Input */}
              <div style={{ marginTop: spacing[4], display: 'flex', gap: spacing[2], alignItems: 'flex-end' }}>
                <div style={{ flex: 1 }}>
                  <Input
                    label="Coupon code"
                    type="text"
                    placeholder="Enter coupon code"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    leftAdornment={<Tag size={16} strokeWidth={2} aria-hidden="true" />}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  loading={applyingCoupon}
                  onClick={() => void handleApplyCoupon()}
                >
                  Apply
                </Button>
              </div>
              {couponNotice ? (
                <div
                  role={couponNotice.tone === 'danger' ? 'alert' : 'status'}
                  style={{
                    fontSize: fontSize.xs,
                    marginTop: spacing[2],
                    color: couponNotice.tone === 'success' ? colors.successText : colors.dangerText,
                    fontWeight: 600,
                  }}
                >
                  {couponNotice.text}
                </div>
              ) : null}
            </Card>

            {/* Checkout Form */}
            <form ref={checkoutFormRef} onSubmit={handleCheckout} noValidate>
              <Card padding="md">
                <h2
                  className="vit-h2"
                  style={{
                    fontSize: fontSize.lg,
                    marginBottom: spacing[4],
                    display: 'flex',
                    alignItems: 'center',
                    gap: spacing[2],
                  }}
                >
                  <MapPin size={18} strokeWidth={2} color={colors.primary} aria-hidden="true" />
                  <span>Collection Address &amp; Time Slot</span>
                </h2>

                <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
                  <Input
                    name="addressLine1"
                    label="House / Flat / Street Address"
                    type="text"
                    required
                    autoComplete="street-address"
                    placeholder="e.g. Flat 302, Sai Vihar, MG Road"
                    value={addressLine1}
                    error={fieldErrors.addressLine1}
                    onChange={(e) => {
                      setAddressLine1(e.target.value);
                      if (fieldErrors.addressLine1) handleFieldBlur('addressLine1', e.target.value);
                    }}
                    onBlur={(e) => handleFieldBlur('addressLine1', e.target.value)}
                  />

                  <div className="vit-grid--2">
                    <Input
                      name="city"
                      label="City"
                      type="text"
                      required
                      autoComplete="address-level2"
                      placeholder="e.g. Indore"
                      value={city}
                      error={fieldErrors.city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        if (fieldErrors.city) handleFieldBlur('city', e.target.value);
                      }}
                      onBlur={(e) => handleFieldBlur('city', e.target.value)}
                    />

                    <Input
                      name="pincode"
                      label="PIN Code"
                      type="text"
                      required
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      placeholder="e.g. 452001"
                      value={pincode}
                      error={fieldErrors.pincode}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setPincode(clean);
                        if (fieldErrors.pincode) handleFieldBlur('pincode', clean);
                      }}
                      onBlur={(e) => handleFieldBlur('pincode', e.target.value)}
                    />
                  </div>

                  <div className="vit-grid--2">
                    <Input
                      name="bookingDate"
                      label="Collection Date"
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={bookingDate}
                      error={fieldErrors.bookingDate}
                      onChange={(e) => {
                        setBookingDate(e.target.value);
                        if (fieldErrors.bookingDate) handleFieldBlur('bookingDate', e.target.value);
                      }}
                      onBlur={(e) => handleFieldBlur('bookingDate', e.target.value)}
                    />

                    <Select
                      label="Morning Slot"
                      value={`${timeSlot.startTime}-${timeSlot.endTime}`}
                      onChange={(e) => {
                        const [s, end] = e.target.value.split('-');
                        setTimeSlot({ startTime: s, endTime: end });
                      }}
                      options={MORNING_SLOTS}
                    />
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: spacing[2],
                      fontSize: fontSize.xs,
                      color: colors.successText,
                      backgroundColor: colors.successBg,
                      border: `1px solid ${colors.successBorder}`,
                      padding: `${spacing[2]} ${spacing[3]}`,
                      borderRadius: radius.sm,
                      fontWeight: 600,
                    }}
                  >
                    <ShieldCheck size={15} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
                    <span>Payment is collected after home sample collection.</span>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={checkingOut}
                    loadingText="Placing Order..."
                  >
                    Confirm &amp; Book Collection (₹{cart.totalAmount})
                  </Button>
                </div>
              </Card>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showClearConfirm}
        onClose={() => !clearingCart && setShowClearConfirm(false)}
        onConfirm={() => void handleClearCart()}
        title="Clear Diagnostic Cart?"
        message="This removes all selected blood tests from your cart."
        confirmLabel="Clear Cart"
        confirmVariant="danger"
        loading={clearingCart}
      />
    </div>
  );
};
