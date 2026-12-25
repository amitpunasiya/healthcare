import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';
import { LabProfile, Service } from '../types';
import { extractCity } from '../utils/location';
import {
  compareLaboratoryServicesByPrice,
  isLaboratoryTestService,
} from '../utils/catalogValidation';
import {
  FlaskConical,
  MapPin,
  CheckCircle2,
  ShieldCheck,
  Home,
  ArrowRight,
  Navigation,
  ShoppingCart,
  Search,
  Plus,
  Trash2,
  AlertCircle,
  Check,
  X,
} from 'lucide-react';

export const LabsPage: React.FC = () => {
  const [labs, setLabs] = useState<LabProfile[]>([]);
  const [searchCity, setSearchCity] = useState('');
  const [homeCollectionOnly, setHomeCollectionOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [locLoading, setLocLoading] = useState(false);
  const [locStatus, setLocStatus] = useState('');
  const navigate = useNavigate();

  const fetchLabs = async (overrideCity?: string) => {
    setLoading(true);
    try {
      let query = '/labs?';
      const cityToUse = overrideCity !== undefined ? overrideCity : searchCity;
      if (cityToUse) query += `city=${encodeURIComponent(cityToUse)}&`;
      if (homeCollectionOnly) query += `homeSampleCollection=true&`;

      const res = await api.get(query);
      if (res.data.success) {
        setLabs(res.data.labs);
      }
    } catch (err) {
      console.error('Failed to fetch labs', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUseCurrentLocation = () => {
    setLocStatus('');
    if (!navigator.geolocation) {
      setLocStatus('Geolocation is not supported by your browser.');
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
          setLocStatus('Sorry, our services are currently available only in India.');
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
              setLocStatus('Sorry, our services are currently available only in India.');
              return;
            }
            const detectedCity = extractCity(data.address);
            if (detectedCity) {
              setSearchCity(detectedCity);
              setLocStatus(`📍 Nearby labs in ${detectedCity} (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
              fetchLabs(detectedCity);
            } else {
              setLocStatus(`📍 GPS Location captured (${lat.toFixed(4)}, ${lng.toFixed(4)}). Please enter city name manually.`);
              fetchLabs();
            }
          } else {
            fetchLabs();
          }
        } catch (err) {
          fetchLabs();
        } finally {
          setLocLoading(false);
        }
      },
      (err) => {
        setLocLoading(false);
        let msg = 'Location access denied or unavailable. Please search labs manually.';
        if (err.code === 1) msg = 'Location permission denied. Please enter lab city manually.';
        setLocStatus(msg);
      }
    );
  };

  useEffect(() => {
    fetchLabs();
  }, [homeCollectionOnly]);

  return (
    <div className="container" style={{ padding: '3.5rem 1.5rem' }}>
      <div style={{ textAlign: 'center', maxWidth: '750px', margin: '0 auto 3rem' }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Diagnostic & Pathology Centers
        </span>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.3rem', marginBottom: '0.75rem' }}>
          Verified Diagnostic Labs & Pathology Centers
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', lineHeight: 1.6 }}>
          Book blood test panels, thyroid diagnostics, and full body checkups with certified pathology labs offering home sample collection.
        </p>
      </div>

      {/* Filter Bar */}
      <div style={{ backgroundColor: 'white', padding: '1.25rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', marginBottom: '2.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: 1, maxWidth: '350px' }}>
          <input
            type="text"
            placeholder="Search by city or location..."
            value={searchCity}
            onChange={(e) => setSearchCity(e.target.value)}
            onBlur={() => fetchLabs()}
            className="form-input"
          />
        </div>

        <button
          type="button"
          disabled={locLoading}
          onClick={handleUseCurrentLocation}
          className="btn btn-outline btn-sm"
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#0369a1', borderColor: '#0284c7', backgroundColor: '#e0f2fe', fontWeight: 700 }}
        >
          <Navigation size={16} color="#0284c7" />
          {locLoading ? 'Locating...' : '📍 Use Current Location'}
        </button>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>
          <input type="checkbox" checked={homeCollectionOnly} onChange={(e) => setHomeCollectionOnly(e.target.checked)} />
          <Home size={16} color="var(--primary)" /> Home Sample Collection Available
        </label>

        {locStatus && (
          <div style={{ width: '100%', fontSize: '0.85rem', color: locStatus.includes('denied') ? '#92400e' : '#166534', fontWeight: 600, marginTop: '0.25rem' }}>
            {locStatus}
          </div>
        )}
      </div>

      {/* Labs Grid */}
      {loading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading verified diagnostic labs...</div>
      ) : labs.length === 0 ? (
        <div className="card" style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          No registered diagnostic labs found matching your search.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.75rem' }}>
          {labs.map((l) => (
            <div key={l._id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-main)' }}>{l.labName}</h3>
                  <CheckCircle2 size={18} color="#10b981" />
                </div>

                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.75rem' }}>
                  <MapPin size={16} color="var(--primary)" /> {l.addressLine1}, {l.city} ({l.pincode})
                </p>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                  <span style={{ fontSize: '0.75rem', background: '#dcfce7', color: '#15803d', padding: '0.2rem 0.6rem', borderRadius: '6px', fontWeight: 600 }}>
                    🏠 Home Sample Collection (+₹{l.homeCollectionFee})
                  </span>
                </div>

                <div style={{ fontSize: '0.85rem', color: 'var(--text-main)', marginBottom: '1.25rem' }}>
                  <strong>Contact:</strong> {l.phone} • {l.email}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <Link to={`/labs/${l._id}`} className="btn btn-primary btn-sm" style={{ flex: 1, justifyContent: 'center' }}>
                  Select Tests &amp; Book Collection <ArrowRight size={15} />
                </Link>
              </div>
            </div>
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
  const [addingId, setAddingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [conflictModal, setConflictModal] = useState<{
    open: boolean;
    message: string;
    pendingServiceId: string;
    existingLabName: string;
  }>({ open: false, message: '', pendingServiceId: '', existingLabName: '' });

  const navigate = useNavigate();

  const fetchLabData = async () => {
    try {
      const [labRes, servRes, cartRes] = await Promise.all([
        api.get(`/labs/${labId}`),
        api.get('/services'),
        api.get('/cart').catch(() => ({ data: { cart: null } })),
      ]);

      if (labRes.data.success) {
        setLab(labRes.data.lab);
      }

      if (servRes.data.success) {
        // Filter tests for lab tests and sort by actual selling price ascending
        const labTests = servRes.data.services
          .filter((s: any) => isLaboratoryTestService(s) || s.testCategory === 'Blood Test')
          .sort(compareLaboratoryServicesByPrice);
        setTests(labTests);
      }

      if (cartRes.data?.success && cartRes.data.cart) {
        setCart(cartRes.data.cart);
      }
    } catch (err) {
      console.error('Failed to load lab profile', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (labId) fetchLabData();
  }, [labId]);

  const handleAddToCart = async (serviceId: string) => {
    if (!lab) return;
    setAddingId(serviceId);
    setNotice('');

    try {
      const targetLabId = lab.userId?._id || lab.userId || lab._id;
      const res = await api.post('/cart/items', {
        serviceId,
        labId: targetLabId,
      });

      if (res.data?.success) {
        setCart(res.data.cart);
        setNotice('✓ Added to Diagnostic Cart!');
        setTimeout(() => setNotice(''), 3000);
      }
    } catch (err: any) {
      if (err.response?.status === 409 && err.response?.data?.conflict === 'DIFFERENT_CENTRE') {
        setConflictModal({
          open: true,
          message: err.response.data.message,
          pendingServiceId: serviceId,
          existingLabName: err.response.data.existingLabName || 'Another Diagnostic Centre',
        });
      } else {
        alert(err.response?.data?.message || 'Failed to add test to cart');
      }
    } finally {
      setAddingId(null);
    }
  };

  const handleResolveConflict = async () => {
    if (!conflictModal.pendingServiceId || !lab) return;
    try {
      // Discard old cart
      await api.delete('/cart');
      const targetLabId = lab.userId?._id || lab.userId || lab._id;
      const res = await api.post('/cart/items', {
        serviceId: conflictModal.pendingServiceId,
        labId: targetLabId,
      });

      if (res.data?.success) {
        setCart(res.data.cart);
        setNotice('✓ Replaced cart and added test from this centre!');
        setTimeout(() => setNotice(''), 3000);
      }
    } catch (e: any) {
      alert(e.response?.data?.message || 'Failed to replace cart');
    } finally {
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

  if (loading) return <div className="container" style={{ padding: '4rem', textAlign: 'center' }}>Loading diagnostic centre profile...</div>;
  if (!lab) return <div className="container" style={{ padding: '4rem', textAlign: 'center' }}>Diagnostic centre profile not found.</div>;

  const cartItemsCount = cart?.items?.length || 0;
  const cartSubtotal = cart?.subtotal || 0;
  const isCartFreeVisit = cartSubtotal > 350;

  return (
    <div className="container" style={{ padding: '3rem 1.5rem 6rem', maxWidth: '1100px' }}>
      {/* Centre Profile Header Card */}
      <div className="card" style={{ padding: '2.5rem', marginBottom: '2rem', borderLeft: '5px solid var(--primary)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', marginBottom: '0.5rem' }}>
              <h1 style={{ fontSize: '2.2rem', fontWeight: 800, margin: 0 }}>{lab.labName}</h1>
              <ShieldCheck size={28} color="#10b981" />
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 1rem 0' }}>
              <MapPin size={18} color="var(--primary)" /> {lab.addressLine1}, {lab.city}, {lab.state} - {lab.pincode}
            </p>
          </div>

          <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', padding: '0.85rem 1.25rem', borderRadius: '12px' }}>
            <span style={{ display: 'block', fontWeight: 800, color: '#065f46', fontSize: '0.95rem' }}>
              ✓ Home Sample Collection Available
            </span>
            <span style={{ fontSize: '0.8rem', color: '#047857' }}>
              Free collection on orders over ₹350 (or ₹30 visit charge)
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '2rem', fontSize: '0.9rem', color: 'var(--text-main)', borderTop: '1px solid #f1f5f9', paddingTop: '1.25rem', marginTop: '1rem', flexWrap: 'wrap' }}>
          <span><strong>Contact Phone:</strong> {lab.phone}</span>
          <span><strong>Email:</strong> {lab.email}</span>
          <span><strong>Accreditation:</strong> Verified Diagnostic Partner</span>
        </div>
      </div>

      {notice && (
        <div style={{ backgroundColor: '#dcfce7', border: '1px solid #86efac', color: '#166534', padding: '0.75rem 1.25rem', borderRadius: '8px', marginBottom: '1.5rem', fontWeight: 700 }}>
          {notice}
        </div>
      )}

      {/* Main Section: Test Catalogue */}
      <div style={{ marginBottom: '2.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0 }}>
              Test Catalogue Menu ({filteredTests.length})
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: '0.25rem 0 0' }}>
              Select blood tests to build your multi-test sample collection order
            </p>
          </div>

          {/* Search Box */}
          <div style={{ position: 'relative', width: '100%', maxWidth: '340px' }}>
            <Search size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search blood tests..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-control"
              style={{ paddingLeft: '2.4rem', borderRadius: '10px' }}
            />
          </div>
        </div>

        {/* Subcategory Pills */}
        {uniqueSubCategories.length > 0 && (
          <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.75rem', marginBottom: '1.5rem' }}>
            <button
              onClick={() => setSelectedSubCat('ALL')}
              className={`btn btn-sm ${selectedSubCat === 'ALL' ? 'btn-primary' : 'btn-outline'}`}
              style={{ borderRadius: '20px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
            >
              All Tests ({tests.length})
            </button>
            {uniqueSubCategories.map((sc) => (
              <button
                key={sc}
                onClick={() => setSelectedSubCat(sc)}
                className={`btn btn-sm ${selectedSubCat === sc ? 'btn-primary' : 'btn-outline'}`}
                style={{ borderRadius: '20px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
              >
                {sc}
              </button>
            ))}
          </div>
        )}

        {/* Tests Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
          {filteredTests.map((t) => {
            const inCart = cartServiceIds.has(t._id.toString());
            const isAdding = addingId === t._id;

            return (
              <div
                key={t._id}
                className="card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '1.25rem',
                  border: inCart ? '2px solid var(--primary)' : '1px solid var(--border)',
                  backgroundColor: inCart ? '#f0f9ff' : 'white',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                      {t.testCategory || 'Blood Test'}
                    </span>
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>
                      ₹{t.basePrice}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0.3rem 0', color: 'var(--text-main)' }}>
                    {t.name}
                  </h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.825rem', margin: '0 0 0.75rem 0', lineHeight: 1.4 }}>
                    {t.description || 'Certified diagnostic test panel'}
                  </p>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '1rem' }}>
                    ⏱️ Turnaround: {t.durationMinutes || 24} hrs
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {inCart ? (
                    <button
                      onClick={() => navigate('/cart')}
                      className="btn btn-outline btn-sm"
                      style={{ flex: 1, justifyContent: 'center', borderColor: 'var(--primary)', color: 'var(--primary)', fontWeight: 700 }}
                    >
                      <Check size={16} /> In Cart (View Cart)
                    </button>
                  ) : (
                    <button
                      disabled={isAdding}
                      onClick={() => handleAddToCart(t._id)}
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1, justifyContent: 'center' }}
                    >
                      {isAdding ? 'Adding...' : <><Plus size={16} /> Add to Cart</>}
                    </button>
                  )}
                  <button
                    onClick={() => navigate(`/book/${t._id}?mode=HOME_VISIT&labId=${lab.userId?._id || lab.userId || lab._id}`)}
                    className="btn btn-outline btn-sm"
                    style={{ fontSize: '0.8rem' }}
                  >
                    Quick Book
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating Bottom Cart Bar (Swiggy / Zomato style) */}
      {cartItemsCount > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: '1.5rem',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '90%',
            maxWidth: '900px',
            backgroundColor: '#0f172a',
            color: 'white',
            borderRadius: '16px',
            padding: '1rem 1.75rem',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.4)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            zIndex: 9999,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShoppingCart size={20} color="#38bdf8" />
              <span style={{ fontWeight: 800, fontSize: '1.05rem' }}>
                {cartItemsCount} {cartItemsCount === 1 ? 'Test' : 'Tests'} in Cart • ₹{cartSubtotal}
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: isCartFreeVisit ? '#4ade80' : '#fbbf24', marginTop: '0.2rem' }}>
              {isCartFreeVisit
                ? '✓ FREE Home Sample Collection applied (>₹350)'
                : `Add ₹${351 - cartSubtotal} more for FREE Home Sample Collection!`}
            </div>
          </div>

          <button
            onClick={() => navigate('/cart')}
            className="btn btn-primary"
            style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            View Cart & Checkout <ArrowRight size={18} />
          </button>
        </div>
      )}

      {/* Conflict Modal for Single-Centre Cart Constraint */}
      {conflictModal.open && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            zIndex: 10000,
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: '480px',
              width: '100%',
              padding: '2rem',
              backgroundColor: 'white',
              borderRadius: '16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: '#b45309' }}>
              <AlertCircle size={28} />
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                Replace Cart Items?
              </h3>
            </div>
            <p style={{ color: '#475569', fontSize: '0.95rem', lineHeight: 1.5, marginBottom: '1.5rem' }}>
              {conflictModal.message}
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setConflictModal({ open: false, message: '', pendingServiceId: '', existingLabName: '' })}
                className="btn btn-outline"
              >
                Keep Current Cart
              </button>
              <button
                type="button"
                onClick={handleResolveConflict}
                className="btn btn-primary"
                style={{ backgroundColor: '#dc2626', borderColor: '#dc2626' }}
              >
                Discard &amp; Start New Order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
