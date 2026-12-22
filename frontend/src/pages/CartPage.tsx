import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ShoppingCart,
  Trash2,
  Plus,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Calendar,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  FlaskConical,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { validateIndoreLocation, INDORE_UNAVAILABLE_MESSAGE } from '../utils/location';

export const CartPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [cart, setCart] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState(false);
  const [error, setError] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponNotice, setCouponNotice] = useState('');

  // Checkout Form State
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Madhya Pradesh');
  const [pincode, setPincode] = useState('');
  const [bookingDate, setBookingDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [timeSlot, setTimeSlot] = useState({ startTime: '08:00', endTime: '09:00' });
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetchCart();
  }, []);

  const fetchCart = async () => {
    setLoading(true);
    try {
      const res = await api.get('/cart');
      if (res.data?.success) {
        setCart(res.data.cart);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.message || 'Failed to load cart');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveItem = async (serviceId: string) => {
    try {
      const res = await api.delete(`/cart/items/${serviceId}`);
      if (res.data?.success) {
        setCart(res.data.cart);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to remove item');
    }
  };

  const handleClearCart = async () => {
    try {
      await api.delete('/cart');
      setCart({ items: [], subtotal: 0, visitingCharge: 0, totalAmount: 0 });
    } catch (err) {
      console.error(err);
    }
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      const res = await api.post('/cart/apply-coupon', { code: couponCode });
      if (res.data?.success) {
        setCart(res.data.cart);
        setCouponNotice(res.data.message);
      }
    } catch (err: any) {
      setCouponNotice(err.response?.data?.message || 'Invalid coupon code');
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressLine1.trim() || !city.trim() || !pincode.trim()) {
      setError('Please provide complete collection address (Address, City, Pincode).');
      return;
    }

    const addr = { addressLine1, city, state, pincode, country: 'India' };
    const indoreCheck = validateIndoreLocation(addr);
    if (!indoreCheck.isIndore) {
      setError(INDORE_UNAVAILABLE_MESSAGE);
      return;
    }

    setCheckingOut(true);
    setError('');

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
        navigate(`/booking-success/${res.data.booking._id}`, {
          state: { booking: res.data.booking },
        });
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Checkout failed. Please try again.');
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '5rem 1.5rem', textAlign: 'center' }}>
        Loading your diagnostic cart...
      </div>
    );
  }

  const items = cart?.items || [];
  const subtotal = cart?.subtotal || 0;
  const isFreeVisit = subtotal > 350;
  const amountNeededForFree = Math.max(0, 351 - subtotal);

  return (
    <div className="container" style={{ padding: '3.5rem 1.5rem', maxWidth: '1050px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.5rem' }}>
        <ShoppingCart size={28} color="var(--primary)" />
        <h1 style={{ fontSize: '1.85rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
          Diagnostic Tests Cart
        </h1>
      </div>

      {error && (
        <div style={{ padding: '0.75rem 1rem', background: '#fee2e2', color: '#991b1b', borderRadius: '8px', marginBottom: '1.25rem', fontWeight: 600 }}>
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="card" style={{ padding: '4rem 2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <FlaskConical size={48} style={{ margin: '0 auto 1rem auto', opacity: 0.4 }} />
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
            Your Cart is Empty
          </h2>
          <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.95rem' }}>
            Explore verified diagnostic centres or search blood tests to add to your cart.
          </p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            <Link to="/labs" className="btn btn-primary">
              Browse Diagnostic Centres
            </Link>
            <Link to="/services" className="btn btn-outline">
              Explore All Blood Tests
            </Link>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '2rem' }}>
          {/* Left Column: Cart Items & Free Visiting Charge Banner */}
          <div>
            {/* ₹350 Visiting Charge Rule Banner */}
            <div
              style={{
                padding: '1rem',
                borderRadius: '10px',
                marginBottom: '1.25rem',
                border: '1px solid',
                background: isFreeVisit ? '#ecfdf5' : '#fffbeb',
                borderColor: isFreeVisit ? '#a7f3d0' : '#fde68a',
                color: isFreeVisit ? '#065f46' : '#92400e',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, fontSize: '0.95rem' }}>
                {isFreeVisit ? <Sparkles size={18} color="#059669" /> : <AlertCircle size={18} color="#d97706" />}
                {isFreeVisit ? (
                  <span>🎉 FREE Visiting Charges Unlocked! (Order &gt; ₹350)</span>
                ) : (
                  <span>Add ₹{amountNeededForFree} more for FREE Home Sample Collection!</span>
                )}
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', opacity: 0.9 }}>
                Vitlojas Policy: Blood test orders with subtotal strictly greater than ₹350 receive 100% free home sample collection.
              </p>
            </div>

            {/* Diagnostic Centre Header */}
            {cart.labId && (
              <div style={{ padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid var(--border)', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Selected Diagnostic Centre</span>
                  <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{cart.labId.labName || 'Diagnostic Lab'}</div>
                </div>
                <button
                  type="button"
                  onClick={handleClearCart}
                  style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <Trash2 size={14} /> Clear All
                </button>
              </div>
            )}

            {/* Test Items List */}
            <div className="card" style={{ padding: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {items.map((it: any) => (
                  <div
                    key={it.serviceId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.75rem 0',
                      borderBottom: '1px solid #f1f5f9',
                    }}
                  >
                    <div>
                      <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        {it.name}
                      </h4>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {it.testCategory || 'Pathology Test'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--primary)' }}>
                          ₹{it.price}
                        </span>
                        {it.originalPrice && it.originalPrice > it.price && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textDecoration: 'line-through' }}>
                            ₹{it.originalPrice}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(it.serviceId)}
                        style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
                        title="Remove Test"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add More Tests Button */}
              <div style={{ marginTop: '1rem', textAlign: 'center' }}>
                <Link
                  to={cart.labId ? `/labs/${cart.labId._id || cart.labId}` : '/labs'}
                  className="btn btn-outline btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Plus size={14} /> Add More Blood Tests
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column: Order Summary & Checkout Form */}
          <div>
            <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
              <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Order Summary
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Tests Subtotal ({items.length}):</span>
                  <span style={{ fontWeight: 600 }}>₹{subtotal}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Home Collection / Visit Charges:</span>
                  <span style={{ fontWeight: 700, color: cart.visitingCharge === 0 ? '#16a34a' : '#d97706' }}>
                    {cart.visitingCharge === 0 ? 'FREE (₹0)' : `+₹${cart.visitingCharge}`}
                  </span>
                </div>

                {cart.couponDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a', fontWeight: 600 }}>
                    <span>Coupon ({cart.couponCode}):</span>
                    <span>-₹{cart.couponDiscount}</span>
                  </div>
                )}

                <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '0.5rem 0' }} />

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem', fontWeight: 800 }}>
                  <span>Total Payable:</span>
                  <span style={{ color: 'var(--primary)' }}>₹{cart.totalAmount}</span>
                </div>
              </div>

              {/* Coupon Input */}
              <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  placeholder="Enter Coupon Code"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  style={{ flex: 1, padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '0.85rem' }}
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="btn btn-outline btn-sm"
                  style={{ fontWeight: 700 }}
                >
                  Apply
                </button>
              </div>
              {couponNotice && (
                <div style={{ fontSize: '0.75rem', marginTop: '4px', color: couponNotice.includes('saved') ? '#16a34a' : '#ef4444', fontWeight: 600 }}>
                  {couponNotice}
                </div>
              )}
            </div>

            {/* Collection Address & Slot Form */}
            <form onSubmit={handleCheckout} className="card" style={{ padding: '1.5rem' }}>
              <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <MapPin size={18} color="var(--primary)" /> Collection Address & Time Slot
              </h3>

              <div style={{ marginBottom: '0.75rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  House / Flat / Street Address:
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Flat 302, Sai Vihar, MG Road"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    City:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Indore"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Pincode:
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="e.g. 452001"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Collection Date:
                  </label>
                  <input
                    type="date"
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Morning Slot:
                  </label>
                  <select
                    value={`${timeSlot.startTime}-${timeSlot.endTime}`}
                    onChange={(e) => {
                      const [s, end] = e.target.value.split('-');
                      setTimeSlot({ startTime: s, endTime: end });
                    }}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '0.85rem' }}
                  >
                    <option value="07:00-08:00">07:00 AM - 08:00 AM</option>
                    <option value="08:00-09:00">08:00 AM - 09:00 AM (Fasting)</option>
                    <option value="09:00-10:00">09:00 AM - 10:00 AM</option>
                    <option value="10:00-11:00">10:00 AM - 11:00 AM</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={checkingOut}
                className="btn btn-primary btn-lg"
                style={{ width: '100%', justifyContent: 'center', fontWeight: 800 }}
              >
                {checkingOut ? 'Placing Order...' : `Confirm & Book Collection (₹${cart.totalAmount})`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

