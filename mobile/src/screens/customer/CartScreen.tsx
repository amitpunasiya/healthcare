import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  RefreshControl,
} from 'react-native';
import { Colors } from '../../theme/colors';
import api from '../../api/client';
import { validateIndoreLocation, INDORE_UNAVAILABLE_MESSAGE } from '../../utils/locationUtils';
import { Ionicons } from '@expo/vector-icons';

export const CartScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [cart, setCart] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponNotice, setCouponNotice] = useState('');

  // Checkout address & schedule form
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [selectedDateIndex, setSelectedDateIndex] = useState(1); // 0=today, 1=tomorrow, 2=day after
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(1); // default 08:00-09:00
  const [notes, setNotes] = useState('');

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
        : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return { dateStr, label };
  };

  const DATE_OPTIONS = [getDateOption(0), getDateOption(1), getDateOption(2)];

  const fetchCart = async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await api.get('/cart');
      if (res.data?.success) {
        setCart(res.data.cart);
      }
    } catch (err: any) {
      console.warn('Failed to load cart', err);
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
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to remove test.');
    }
  };

  const handleClearCart = async () => {
    Alert.alert('Clear Cart', 'Are you sure you want to remove all tests from your cart?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear All',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete('/cart');
            setCart({ items: [], subtotal: 0, visitingCharge: 0, totalAmount: 0 });
          } catch (err) {
            console.warn(err);
          }
        },
      },
    ]);
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponLoading(true);
    setCouponNotice('');
    try {
      const res = await api.post('/cart/apply-coupon', { code: couponCode.trim() });
      if (res.data?.success) {
        setCart(res.data.cart);
        setCouponNotice(res.data.message);
      }
    } catch (err: any) {
      setCouponNotice(err.response?.data?.message || 'Invalid or expired coupon code');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleCheckout = async () => {
    if (!addressLine1.trim() || !city.trim() || !pincode.trim()) {
      Alert.alert(
        'Address Required',
        'Please provide complete home sample collection address (Street address, City, Pincode).'
      );
      return;
    }

    const indoreCheck = validateIndoreLocation({
      addressLine1,
      city,
      pincode,
    });
    if (!indoreCheck.isIndore) {
      Alert.alert('Service Not Available', INDORE_UNAVAILABLE_MESSAGE);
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
        Alert.alert(
          'Sample Collection Booked! 🩸',
          `Your booking #${res.data.booking.bookingNumber} has been confirmed. A certified phlebotomist will be assigned for home collection.`,
          [
            {
              text: 'View Booking',
              onPress: () => {
                navigation.navigate('BookingDetail', { bookingId: res.data.booking._id });
              },
            },
          ]
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Checkout Failed',
        err.response?.data?.message || 'Unable to place order. Please try again.'
      );
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading your diagnostic cart...</Text>
      </View>
    );
  }

  const items = cart?.items || [];
  const subtotal = cart?.subtotal || 0;
  const isFreeVisit = subtotal > 350;
  const amountNeededForFree = Math.max(0, 351 - subtotal);

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <Ionicons name="cart-outline" size={48} color={Colors.textLight} />
        </View>
        <Text style={styles.emptyTitle}>Your Diagnostic Cart is Empty</Text>
        <Text style={styles.emptySubtitle}>
          Add verified blood tests and pathology panels from our accredited diagnostic partners.
        </Text>
        <TouchableOpacity
          style={styles.browseBtn}
          onPress={() => navigation.navigate('BookTab')}
          activeOpacity={0.8}
        >
          <Ionicons name="search" size={18} color="#fff" />
          <Text style={styles.browseBtnText}>Browse Blood Tests</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchCart(true)}
          colors={[Colors.primary]}
        />
      }
    >
      {/* Centre Details Bar */}
      <View style={styles.labInfoCard}>
        <View style={styles.labHeaderRow}>
          <View style={styles.labIconBg}>
            <Ionicons name="flask" size={22} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.labNameText}>
              {cart?.labId?.labName || 'Verified Diagnostic Centre'}
            </Text>
            <Text style={styles.labAddressText}>
              📍 {cart?.labId?.addressLine1 || 'Certified Pathology'}, {cart?.labId?.city || 'Indore'}
            </Text>
          </View>
          <TouchableOpacity onPress={handleClearCart} style={styles.clearCartBtn}>
            <Ionicons name="trash-outline" size={18} color="#dc2626" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Authoritative > ₹350 Visiting Charge Banner */}
      <View style={[styles.ruleBanner, isFreeVisit ? styles.bannerFree : styles.bannerPaid]}>
        <Ionicons
          name={isFreeVisit ? 'checkmark-circle' : 'information-circle'}
          size={22}
          color={isFreeVisit ? '#166534' : '#92400e'}
        />
        <View style={{ flex: 1 }}>
          {isFreeVisit ? (
            <>
              <Text style={styles.freeTitle}>✓ FREE Home Sample Collection Applied!</Text>
              <Text style={styles.freeSubtitle}>
                Cart subtotal (₹{subtotal}) exceeds ₹350. You saved ₹30 on home visit charges.
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.paidTitle}>Visiting Charge: ₹30</Text>
              <Text style={styles.paidSubtitle}>
                Add tests worth <Text style={{ fontWeight: '800' }}>₹{amountNeededForFree}</Text> more
                to get <Text style={{ fontWeight: '800' }}>FREE Home Sample Collection</Text>!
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
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.testItemName}>{item.name || item.serviceName || 'Blood Test'}</Text>
              <Text style={styles.testItemTurnaround}>
                ⏱️ {item.turnaroundHours || 24} hrs turnaround • Home Collection
              </Text>
            </View>
            <View style={styles.testItemPriceBox}>
              <Text style={styles.testItemPrice}>₹{item.finalPrice || item.price}</Text>
              <TouchableOpacity
                onPress={() => handleRemoveItem(item.serviceId)}
                style={styles.removeItemBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close-circle" size={20} color="#94a3b8" />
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
            placeholderTextColor="#94a3b8"
            value={couponCode}
            onChangeText={setCouponCode}
            autoCapitalize="characters"
          />
          <TouchableOpacity
            style={[styles.applyCouponBtn, couponLoading && { opacity: 0.7 }]}
            onPress={handleApplyCoupon}
            disabled={couponLoading}
          >
            {couponLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.applyCouponBtnText}>Apply</Text>
            )}
          </TouchableOpacity>
        </View>
        {couponNotice ? (
          <Text
            style={[
              styles.couponNoticeText,
              couponNotice.includes('saved') || couponNotice.includes('applied')
                ? { color: '#166534' }
                : { color: '#dc2626' },
            ]}
          >
            {couponNotice}
          </Text>
        ) : null}
      </View>

      {/* Sample Collection Schedule & Address */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>Home Collection Details</Text>

        {/* Date Selector */}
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

        {/* Time Slot Selector */}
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

        {/* Address Inputs */}
        <Text style={styles.inputLabel}>Collection Address</Text>
        <TextInput
          style={styles.textInput}
          placeholder="House/Flat No., Building, Street Name *"
          placeholderTextColor="#94a3b8"
          value={addressLine1}
          onChangeText={setAddressLine1}
        />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <TextInput
            style={[styles.textInput, { flex: 1 }]}
            placeholder="City (e.g. Indore) *"
            placeholderTextColor="#94a3b8"
            value={city}
            onChangeText={setCity}
          />
          <TextInput
            style={[styles.textInput, { flex: 1 }]}
            placeholder="Pincode (e.g. 452001) *"
            placeholderTextColor="#94a3b8"
            keyboardType="number-pad"
            maxLength={6}
            value={pincode}
            onChangeText={setPincode}
          />
        </View>

        <TextInput
          style={[styles.textInput, { marginTop: 8 }]}
          placeholder="Special notes or landmark (optional)"
          placeholderTextColor="#94a3b8"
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
              cart.visitingCharge === 0 ? { color: '#16a34a', fontWeight: '800' } : null,
            ]}
          >
            {cart.visitingCharge === 0 ? 'FREE (₹0)' : `₹${cart.visitingCharge}`}
          </Text>
        </View>
        {cart.couponDiscount > 0 ? (
          <View style={styles.billRow}>
            <Text style={[styles.billLabel, { color: '#16a34a' }]}>
              Coupon Discount ({cart.couponCode})
            </Text>
            <Text style={[styles.billValue, { color: '#16a34a' }]}>-₹{cart.couponDiscount}</Text>
          </View>
        ) : null}

        <View style={[styles.billRow, styles.totalRow]}>
          <Text style={styles.totalLabel}>Total Payable Amount</Text>
          <Text style={styles.totalValue}>₹{cart.totalAmount}</Text>
        </View>
      </View>

      {/* Checkout Button */}
      <TouchableOpacity
        style={[styles.checkoutBtn, checkingOut && { opacity: 0.7 }]}
        onPress={handleCheckout}
        disabled={checkingOut}
        activeOpacity={0.8}
      >
        {checkingOut ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <View style={styles.checkoutBtnContent}>
            <View>
              <Text style={styles.checkoutBtnTitle}>Confirm Home Sample Collection</Text>
              <Text style={styles.checkoutBtnSubtitle}>Pay ₹{cart.totalAmount} upon collection</Text>
            </View>
            <Ionicons name="arrow-forward-circle" size={26} color="#fff" />
          </View>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#f8fafc',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: Colors.textLight,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#f8fafc',
  },
  emptyIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: Colors.textLight,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
    maxWidth: 280,
  },
  browseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 12,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  browseBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  labInfoCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
  },
  labHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  labIconBg: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    justifyContent: 'center',
    alignItems: 'center',
  },
  labNameText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  labAddressText: {
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 2,
  },
  clearCartBtn: {
    padding: 8,
  },
  ruleBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
  },
  bannerFree: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  bannerPaid: {
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
  },
  freeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#166534',
  },
  freeSubtitle: {
    fontSize: 12,
    color: '#15803d',
    marginTop: 2,
    lineHeight: 16,
  },
  paidTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400e',
  },
  paidSubtitle: {
    fontSize: 12,
    color: '#b45309',
    marginTop: 2,
    lineHeight: 16,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 12,
  },
  testItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  testItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  testItemTurnaround: {
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 2,
  },
  testItemPriceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  testItemPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
  },
  removeItemBtn: {
    padding: 4,
  },
  couponInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  couponInput: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
    fontWeight: '600',
  },
  applyCouponBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  applyCouponBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  couponNoticeText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textLight,
    marginBottom: 8,
    marginTop: 6,
  },
  dateSelectorRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  dateOptionPill: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dateOptionPillActive: {
    backgroundColor: '#e0f2fe',
    borderColor: Colors.primary,
  },
  dateOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textLight,
  },
  dateOptionTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  slotContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  slotOptionPill: {
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  slotOptionPillActive: {
    backgroundColor: '#e0f2fe',
    borderColor: Colors.primary,
  },
  slotOptionText: {
    fontSize: 12,
    color: Colors.textLight,
    fontWeight: '600',
  },
  slotOptionTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  textInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.text,
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  billLabel: {
    fontSize: 13,
    color: Colors.textLight,
  },
  billValue: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 10,
    marginTop: 6,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.primary,
  },
  checkoutBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    padding: 16,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
    marginTop: 8,
  },
  checkoutBtnContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  checkoutBtnTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
  checkoutBtnSubtitle: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    marginTop: 2,
  },
});

