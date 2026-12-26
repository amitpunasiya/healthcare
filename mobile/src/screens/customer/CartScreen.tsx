import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { validateIndoreLocation, INDORE_UNAVAILABLE_MESSAGE } from '../../utils/locationUtils';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
  OfflineBanner,
  SkeletonCard,
  useToast,
} from '../../components/ui';

export const CartScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const [cart, setCart] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponNotice, setCouponNotice] = useState('');
  const [couponSuccess, setCouponSuccess] = useState(false);

  // Checkout address & schedule form
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [selectedDateIndex, setSelectedDateIndex] = useState(1);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(1);
  const [notes, setNotes] = useState('');

  // Field validation & dialogs
  const [fieldErrors, setFieldErrors] = useState<{
    addressLine1?: string;
    city?: string;
    pincode?: string;
  }>({});
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingCart, setClearingCart] = useState(false);
  const [bookedOrder, setBookedOrder] = useState<{ id: string; bookingNumber: string } | null>(null);

  const addressRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const cityRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const pincodeRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  const TIME_SLOTS = [
    { label: '07:00 AM - 08:00 AM', startTime: '07:00', endTime: '08:00' },
    { label: '08:00 AM - 09:00 AM', startTime: '08:00', endTime: '09:00' },
    { label: '09:00 AM - 10:00 AM', startTime: '09:00', endTime: '10:00' },
    { label: '10:00 AM - 11:00 AM', startTime: '10:00', endTime: '11:00' },
    { label: '05:00 PM - 06:00 PM', startTime: '17:00', endTime: '18:00' },
  ];

  const getDateOption = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const dateStr = d.toISOString().slice(0, 10);
    const label =
      offsetDays === 0
        ? 'Today'
        : offsetDays === 1
        ? 'Tomorrow'
        : d.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' });
    return { dateStr, label };
  };

  const DATE_OPTIONS = [getDateOption(0), getDateOption(1), getDateOption(2)];

  const fetchCart = async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);

    try {
      const res = await api.get('/cart');
      if (res.data?.success) {
        setCart(res.data.cart);
      }
    } catch (err: any) {
      console.warn('Failed to load cart', err);
      setLoadError(
        err?.response?.data?.message || 'Unable to load diagnostic cart. Check your connection.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchCart();
  }, []);

  const handleRemoveItem = async (serviceId: string) => {
    try {
      const res = await api.delete(`/cart/items/${serviceId}`);
      if (res.data?.success) {
        setCart(res.data.cart);
        toast.info('Test removed from cart.');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to remove test.');
    }
  };

  const handleClearCartConfirm = async () => {
    setClearingCart(true);
    try {
      await api.delete('/cart');
      setCart({ items: [], subtotal: 0, visitingCharge: 0, totalAmount: 0 });
      setClearConfirmOpen(false);
      toast.success('Diagnostic cart cleared.');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to clear cart.');
    } finally {
      setClearingCart(false);
    }
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponLoading(true);
    setCouponNotice('');
    setCouponSuccess(false);
    try {
      const res = await api.post('/cart/apply-coupon', { code: couponCode.trim() });
      if (res.data?.success) {
        setCart(res.data.cart);
        setCouponNotice(res.data.message);
        setCouponSuccess(true);
        toast.success(res.data.message || 'Coupon applied.');
      }
    } catch (err: any) {
      setCouponNotice(err.response?.data?.message || 'Invalid or expired coupon code');
      setCouponSuccess(false);
    } finally {
      setCouponLoading(false);
    }
  };

  const validateAddressField = (field: 'addressLine1' | 'city' | 'pincode', val: string) => {
    let err: string | undefined;
    if (field === 'addressLine1' && !val.trim()) {
      err = 'Enter your house or flat number and street address.';
    } else if (field === 'city' && !val.trim()) {
      err = 'Enter your city (Indore).';
    } else if (field === 'pincode') {
      if (!val.trim()) err = 'Enter your 6-digit pincode.';
      else if (val.trim().length !== 6 || !/^\d{6}$/.test(val.trim())) {
        err = 'Enter a valid 6-digit pincode.';
      }
    }
    setFieldErrors((prev) => ({ ...prev, [field]: err }));
    return !err;
  };

  const handleCheckout = async () => {
    const errors: { addressLine1?: string; city?: string; pincode?: string } = {};
    if (!addressLine1.trim()) errors.addressLine1 = 'Enter your house or flat number and street address.';
    if (!city.trim()) errors.city = 'Enter your city (Indore).';
    if (!pincode.trim() || !/^\d{6}$/.test(pincode.trim())) {
      errors.pincode = 'Enter a valid 6-digit pincode.';
    }

    if (errors.addressLine1 || errors.city || errors.pincode) {
      setFieldErrors(errors);
      if (errors.addressLine1) addressRef.current?.focus();
      else if (errors.city) cityRef.current?.focus();
      else if (errors.pincode) pincodeRef.current?.focus();
      toast.error('Complete the required home collection address fields.');
      return;
    }

    const indoreCheck = validateIndoreLocation({
      addressLine1,
      city,
      pincode,
    });
    if (!indoreCheck.isIndore) {
      toast.error(INDORE_UNAVAILABLE_MESSAGE);
      return;
    }

    setCheckingOut(true);
    try {
      const selectedSlot = TIME_SLOTS[selectedSlotIndex];
      const selectedDate = DATE_OPTIONS[selectedDateIndex].dateStr;

      const res = await api.post('/cart/checkout', {
        serviceAddress: {
          addressLine1: addressLine1.trim(),
          city: city.trim(),
          state: 'Madhya Pradesh',
          pincode: pincode.trim(),
          country: 'India',
        },
        bookingDate: selectedDate,
        timeSlot: {
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
        },
        notes: notes.trim(),
      });

      if (res.data?.success && res.data.booking) {
        setBookedOrder({
          id: res.data.booking._id,
          bookingNumber: res.data.booking.bookingNumber,
        });
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Unable to place order. Please try again.');
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { padding: Spacing[4] }]}>
        <View style={{ gap: Spacing[3] }}>
          <SkeletonCard />
          <SkeletonCard />
        </View>
      </View>
    );
  }

  const items = cart?.items || [];
  const subtotal = cart?.subtotal || 0;
  const isFreeVisit = subtotal > 350;
  const amountNeededForFree = Math.max(0, 351 - subtotal);

  if (loadError && items.length === 0) {
    return (
      <View style={styles.container}>
        <OfflineBanner visible onRetry={() => fetchCart()} />
        <View style={styles.emptyContainer}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load cart"
            description={loadError}
            actionLabel="Try again"
            onAction={() => fetchCart()}
          />
        </View>
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <EmptyState
          icon="cart-outline"
          title="Your Diagnostic Cart is Empty"
          description="Add blood tests and pathology panels from our accredited diagnostic partners."
          actionLabel="Browse Blood Tests"
          onAction={() => navigation.navigate('BookTab')}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <OfflineBanner visible={Boolean(loadError)} onRetry={() => fetchCart()} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchCart(true)}
            colors={[Palette.primary]}
          />
        }
      >
        {/* Centre Details Bar */}
        <View style={styles.labInfoCard}>
          <View style={styles.labHeaderRow}>
            <View style={styles.labIconBg}>
              <Ionicons name="flask" size={22} color={Palette.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.labNameText}>
                {cart?.labId?.labName || 'Verified Diagnostic Centre'}
              </Text>
              <View style={styles.metaInline}>
                <Ionicons name="location-outline" size={14} color={Palette.textMuted} />
                <Text style={styles.labAddressText} numberOfLines={1}>
                  {cart?.labId?.addressLine1 || 'Certified Pathology'}, {cart?.labId?.city || 'Indore'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => setClearConfirmOpen(true)}
              style={styles.clearCartBtn}
              accessibilityRole="button"
              accessibilityLabel="Clear all tests from cart"
            >
              <Ionicons name="trash-outline" size={20} color={Palette.dangerText} />
            </TouchableOpacity>
          </View>
        </View>

        {/* > ₹350 Visiting Charge Banner */}
        <View style={[styles.ruleBanner, isFreeVisit ? styles.bannerFree : styles.bannerPaid]}>
          <Ionicons
            name={isFreeVisit ? 'checkmark-circle' : 'information-circle'}
            size={22}
            color={isFreeVisit ? Palette.successText : Palette.warningText}
          />
          <View style={{ flex: 1 }}>
            {isFreeVisit ? (
              <>
                <Text style={styles.freeTitle}>Free home sample collection applied</Text>
                <Text style={styles.freeSubtitle}>
                  Cart subtotal (₹{subtotal}) exceeds ₹350. Home collection charge is waived.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.paidTitle}>Visiting Charge: ₹30</Text>
                <Text style={styles.paidSubtitle}>
                  Add tests worth <Text style={{ fontWeight: '800' }}>₹{amountNeededForFree}</Text> more
                  for <Text style={{ fontWeight: '800' }}>free home sample collection</Text>.
                </Text>
              </>
            )}
          </View>
        </View>

        {/* Tests Items List */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Selected Tests ({items.length})</Text>
          {items.map((item: any, idx: number) => (
            <View key={item.serviceId || idx} style={styles.testItemRow}>
              <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                <Text style={styles.testItemName}>
                  {item.name || item.serviceName || 'Blood Test'}
                </Text>
                <View style={styles.metaInline}>
                  <Ionicons name="time-outline" size={13} color={Palette.textMuted} />
                  <Text style={styles.testItemTurnaround}>
                    {item.turnaroundHours || 24} hrs turnaround • Home Collection
                  </Text>
                </View>
              </View>
              <View style={styles.testItemPriceBox}>
                <Text style={styles.testItemPrice}>₹{item.finalPrice || item.price}</Text>
                <TouchableOpacity
                  onPress={() => handleRemoveItem(item.serviceId)}
                  style={styles.removeItemBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.name || 'test'}`}
                >
                  <Ionicons name="close-circle" size={22} color={Palette.textMuted} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>

        {/* Coupon Code Section */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Apply Coupon</Text>
          <View style={styles.couponInputRow}>
            <TextInput
              style={styles.couponInput}
              placeholder="Enter promo or coupon code"
              placeholderTextColor={Palette.textSubtle}
              value={couponCode}
              onChangeText={setCouponCode}
              autoCapitalize="characters"
            />
            <Button
              title="Apply"
              variant="primary"
              size="md"
              loading={couponLoading}
              onPress={handleApplyCoupon}
            />
          </View>
          {couponNotice ? (
            <Text
              style={[
                styles.couponNoticeText,
                { color: couponSuccess ? Palette.successText : Palette.dangerText },
              ]}
            >
              {couponNotice}
            </Text>
          ) : null}
        </View>

        {/* Sample Collection Schedule & Address */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Home Collection Details</Text>

          <Text style={styles.inputLabel}>Select Collection Date</Text>
          <View style={styles.dateSelectorRow}>
            {DATE_OPTIONS.map((opt, idx) => (
              <TouchableOpacity
                key={opt.dateStr}
                style={[
                  styles.dateOptionPill,
                  selectedDateIndex === idx && styles.dateOptionPillActive,
                ]}
                onPress={() => setSelectedDateIndex(idx)}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.dateOptionText,
                    selectedDateIndex === idx && styles.dateOptionTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLabel}>Select Time Slot</Text>
          <View style={styles.slotContainer}>
            {TIME_SLOTS.map((slot, idx) => (
              <TouchableOpacity
                key={slot.startTime}
                style={[
                  styles.slotOptionPill,
                  selectedSlotIndex === idx && styles.slotOptionPillActive,
                ]}
                onPress={() => setSelectedSlotIndex(idx)}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.slotOptionText,
                    selectedSlotIndex === idx && styles.slotOptionTextActive,
                  ]}
                >
                  {slot.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLabel}>House / Flat No. and Street Address *</Text>
          <TextInput
            ref={addressRef}
            style={[styles.textInput, fieldErrors.addressLine1 && styles.textInputError]}
            placeholder="House/Flat No., Building, Street Name"
            placeholderTextColor={Palette.textSubtle}
            value={addressLine1}
            onChangeText={(v) => {
              setAddressLine1(v);
              if (fieldErrors.addressLine1) validateAddressField('addressLine1', v);
            }}
            onBlur={() => validateAddressField('addressLine1', addressLine1)}
          />
          {fieldErrors.addressLine1 ? (
            <Text style={styles.fieldError}>{fieldErrors.addressLine1}</Text>
          ) : null}

          <View style={{ flexDirection: 'row', gap: Spacing[3], marginTop: Spacing[3] }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>City *</Text>
              <TextInput
                ref={cityRef}
                style={[styles.textInput, fieldErrors.city && styles.textInputError]}
                placeholder="Indore"
                placeholderTextColor={Palette.textSubtle}
                value={city}
                onChangeText={(v) => {
                  setCity(v);
                  if (fieldErrors.city) validateAddressField('city', v);
                }}
                onBlur={() => validateAddressField('city', city)}
              />
              {fieldErrors.city ? <Text style={styles.fieldError}>{fieldErrors.city}</Text> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Pincode *</Text>
              <TextInput
                ref={pincodeRef}
                style={[styles.textInput, fieldErrors.pincode && styles.textInputError]}
                placeholder="452001"
                placeholderTextColor={Palette.textSubtle}
                keyboardType="number-pad"
                maxLength={6}
                value={pincode}
                onChangeText={(v) => {
                  setPincode(v);
                  if (fieldErrors.pincode) validateAddressField('pincode', v);
                }}
                onBlur={() => validateAddressField('pincode', pincode)}
              />
              {fieldErrors.pincode ? (
                <Text style={styles.fieldError}>{fieldErrors.pincode}</Text>
              ) : null}
            </View>
          </View>

          <Text style={[styles.inputLabel, { marginTop: Spacing[3] }]}>
            Special notes or landmark (optional)
          </Text>
          <TextInput
            style={styles.textInput}
            placeholder="Gate instructions or nearby landmark"
            placeholderTextColor={Palette.textSubtle}
            value={notes}
            onChangeText={setNotes}
          />
        </View>

        {/* Bill Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Bill Breakdown</Text>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Tests Subtotal ({items.length} items)</Text>
            <Text style={styles.billValue}>₹{cart.subtotal}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Home Visit & Collection Fee</Text>
            <Text
              style={[
                styles.billValue,
                cart.visitingCharge === 0 && { color: Palette.successText, fontWeight: '800' },
              ]}
            >
              {cart.visitingCharge === 0 ? 'FREE (₹0)' : `₹${cart.visitingCharge}`}
            </Text>
          </View>
          {cart.couponDiscount > 0 ? (
            <View style={styles.billRow}>
              <Text style={[styles.billLabel, { color: Palette.successText }]}>
                Coupon Discount ({cart.couponCode})
              </Text>
              <Text style={[styles.billValue, { color: Palette.successText }]}>
                -₹{cart.couponDiscount}
              </Text>
            </View>
          ) : null}

          <View style={[styles.billRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total Payable Amount</Text>
            <Text style={styles.totalValue}>₹{cart.totalAmount}</Text>
          </View>
        </View>

        <Button
          title={`Confirm Sample Collection • ₹${cart.totalAmount}`}
          variant="primary"
          size="lg"
          loading={checkingOut}
          loadingText="Confirming booking..."
          rightIcon={<Ionicons name="arrow-forward-circle" size={20} color={Palette.textInverse} />}
          onPress={handleCheckout}
          fullWidth
        />
      </ScrollView>

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={handleClearCartConfirm}
        title="Clear Diagnostic Cart"
        message="Remove all selected tests from your cart?"
        confirmLabel="Clear All"
        cancelLabel="Keep Tests"
        confirmVariant="danger"
        loading={clearingCart}
      />

      <Modal
        open={Boolean(bookedOrder)}
        onClose={() => {
          const id = bookedOrder?.id;
          setBookedOrder(null);
          if (id) navigation.navigate('BookingDetail', { bookingId: id });
        }}
        title="Sample Collection Booked"
        description={`Booking #${bookedOrder?.bookingNumber || ''} is confirmed.`}
        footer={
          <Button
            title="View Booking"
            variant="primary"
            onPress={() => {
              const id = bookedOrder?.id;
              setBookedOrder(null);
              if (id) navigation.navigate('BookingDetail', { bookingId: id });
            }}
            fullWidth
          />
        }
      >
        <Text style={styles.modalBody}>
          A certified phlebotomist will be assigned for your scheduled home sample collection.
          Payment of ₹{cart.totalAmount} is collected after sample collection.
        </Text>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  content: {
    padding: Spacing[4],
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing[6],
    backgroundColor: Palette.bg,
  },
  labInfoCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[3],
  },
  labHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
  },
  labIconBg: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  labNameText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  metaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    marginTop: 2,
  },
  labAddressText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    flex: 1,
  },
  clearCartBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  ruleBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing[3],
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginBottom: Spacing[3],
    borderWidth: 1,
  },
  bannerFree: {
    backgroundColor: Palette.successBg,
    borderColor: Palette.successBorder,
  },
  bannerPaid: {
    backgroundColor: Palette.warningBg,
    borderColor: Palette.warningBorder,
  },
  freeTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.successText,
  },
  freeSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    marginTop: 2,
    lineHeight: 18,
  },
  paidTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.warningText,
  },
  paidSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.warningText,
    marginTop: 2,
    lineHeight: 18,
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[3],
  },
  sectionHeader: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[3],
  },
  testItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  testItemName: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  testItemTurnaround: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  testItemPriceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  testItemPrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.primary,
  },
  removeItemBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponInputRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    alignItems: 'center',
  },
  couponInput: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    fontWeight: '600',
  },
  couponNoticeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    marginTop: Spacing[2],
  },
  inputLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.textSecondary,
    marginBottom: Spacing[2],
    marginTop: Spacing[1],
  },
  dateSelectorRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  dateOptionPill: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: Spacing[2],
  },
  dateOptionPillActive: {
    backgroundColor: Palette.primaryLight,
    borderColor: Palette.primary,
  },
  dateOptionText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textSecondary,
  },
  dateOptionTextActive: {
    color: Palette.primary,
    fontWeight: '700',
  },
  slotContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  slotOptionPill: {
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Palette.border,
  },
  slotOptionPillActive: {
    backgroundColor: Palette.primaryLight,
    borderColor: Palette.primary,
  },
  slotOptionText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    fontWeight: '600',
  },
  slotOptionTextActive: {
    color: Palette.primary,
    fontWeight: '700',
  },
  textInput: {
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
  },
  textInputError: {
    borderColor: Palette.danger,
  },
  fieldError: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    marginTop: Spacing[1],
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing[1],
  },
  billLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
  },
  billValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: Spacing[3],
    marginTop: Spacing[2],
  },
  totalLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.text,
  },
  totalValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.primary,
  },
  modalBody: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    lineHeight: 20,
  },
});

