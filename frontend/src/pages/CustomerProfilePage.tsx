import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Address } from '../types';
import { INDIAN_STATES_AND_UTS } from '../utils/location';
import api from '../api/client';
import {
  User,
  MapPin,
  Plus,
  Save,
  CheckCircle,
  KeyRound,
  ArrowLeft,
  Camera,
  ShieldCheck,
  Calendar,
  AlertCircle,
  Phone,
  HeartHandshake,
  Lock
} from 'lucide-react';

export const CustomerProfilePage: React.FC = () => {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();

  // Field states
  const [fullName, setFullName] = useState(user?.profile?.fullName || user?.fullName || '');
  const [photo, setPhoto] = useState(user?.profile?.photo || user?.photo || '');
  const [gender, setGender] = useState(user?.profile?.gender || '');
  const [dob, setDob] = useState(user?.profile?.dob ? new Date(user.profile.dob).toISOString().split('T')[0] : '');

  // Structured emergency contact
  const [emergencyName, setEmergencyName] = useState(user?.profile?.emergencyContactDetails?.name || '');
  const [emergencyRelationship, setEmergencyRelationship] = useState(user?.profile?.emergencyContactDetails?.relationship || 'Family');
  const [emergencyPhone, setEmergencyPhone] = useState(
    user?.profile?.emergencyContactDetails?.phone || user?.profile?.emergencyContact || ''
  );

  // Addresses
  const [addresses, setAddresses] = useState<Address[]>(user?.profile?.addresses || []);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [label, setLabel] = useState('Home');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');

  // UI feedback states
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Format member since date accurately from user.createdAt
  const memberSinceFormatted = React.useMemo(() => {
    if (!user?.createdAt) return 'Verified Member';
    try {
      const d = new Date(user.createdAt);
      return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return 'Verified Member';
    }
  }, [user?.createdAt]);

  const handleSaveChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    // Validation
    if (!fullName.trim()) {
      setFeedback({ type: 'error', message: 'Full name cannot be empty.' });
      return;
    }

    if (emergencyPhone.trim() && !/^[6-9]\d{9}$/.test(emergencyPhone.replace(/\D/g, '').slice(-10))) {
      setFeedback({ type: 'error', message: 'Please enter a valid 10-digit Indian emergency contact phone number.' });
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        photo: photo.trim() || undefined,
        gender: gender || undefined,
        dob: dob || undefined,
        emergencyContactDetails: emergencyPhone.trim()
          ? {
              name: emergencyName.trim(),
              relationship: emergencyRelationship,
              phone: emergencyPhone.trim(),
            }
          : undefined,
        addresses,
      };

      const res = await api.put('/auth/customer-profile', payload);
      if (res.data?.success) {
        if (updateUser) {
          updateUser(res.data.user);
        }
        setFeedback({ type: 'success', message: 'Profile details saved successfully.' });
      } else {
        setFeedback({ type: 'error', message: res.data?.message || 'Failed to update profile.' });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || err.message || 'An error occurred while saving profile.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const issues: string[] = [];
    if (!addressLine1.trim()) issues.push('Address Line 1 is required.');
    if (!city.trim()) issues.push('City is required.');
    if (!state.trim()) issues.push('State is required.');
    if (!/^\d{6}$/.test(pincode.trim())) issues.push('Pincode must be a valid 6-digit code.');
    if (issues.length > 0) {
      alert(`Please fill in all required address fields:\n\n• ${issues.join('\n• ')}`);
      return;
    }
    const newAddr: Address = {
      label: label.trim() || 'Home',
      addressLine1: addressLine1.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      country: 'India',
    };
    setAddresses([...addresses, newAddr]);
    setShowAddressModal(false);
    setAddressLine1('');
    setCity('');
    setState('');
    setPincode('');
  };

  const handleRemoveAddress = (index: number) => {
    setAddresses(addresses.filter((_, idx) => idx !== index));
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 80px)', padding: '2.5rem 1.5rem' }}>
      <div style={{ maxWidth: '840px', margin: '0 auto' }}>
        {/* Navigation Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem' }}>
          <button
            onClick={() => navigate('/settings')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              color: '#334155',
              fontWeight: 600,
              fontSize: '0.9rem',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
            }}
          >
            <ArrowLeft size={16} /> Back to Settings
          </button>
          <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Vitlojas Customer Account</span>
        </div>

        {/* Page Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', marginBottom: '0.35rem' }}>
            Customer Profile Details
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.95rem' }}>
            View and manage your registered personal details, verified contacts, and emergency information.
          </p>
        </div>

        {/* Alert Feedback */}
        {feedback && (
          <div
            style={{
              marginBottom: '1.5rem',
              padding: '1rem 1.25rem',
              borderRadius: '12px',
              backgroundColor: feedback.type === 'success' ? '#f0fdf4' : '#fef2f2',
              border: `1px solid ${feedback.type === 'success' ? '#86efac' : '#fca5a5'}`,
              color: feedback.type === 'success' ? '#166534' : '#991b1b',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              fontSize: '0.925rem',
              fontWeight: 600,
            }}
          >
            {feedback.type === 'success' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
            <span>{feedback.message}</span>
          </div>
        )}

        <form onSubmit={handleSaveChanges}>
          {/* Card 1: 8 Primary Profile Fields */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              padding: '2rem',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
              marginBottom: '2rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.75rem' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: '#e0f2fe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0284c7',
                }}
              >
                <User size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  Personal Information
                </h2>
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                  All 8 official customer account fields
                </p>
              </div>
            </div>

            {/* Field 1: Profile Photo */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '1.5rem',
                paddingBottom: '1.75rem',
                marginBottom: '1.75rem',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div style={{ position: 'relative' }}>
                <div
                  style={{
                    width: '84px',
                    height: '84px',
                    borderRadius: '50%',
                    backgroundColor: '#e0f2fe',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.8rem',
                    fontWeight: 700,
                    overflow: 'hidden',
                    border: '3px solid #ffffff',
                    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
                  }}
                >
                  {photo ? (
                    <img
                      src={photo}
                      alt={fullName}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <span>{(fullName || user?.phone || 'C')[0].toUpperCase()}</span>
                  )}
                </div>
              </div>

              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  1. Profile Photo
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="url"
                    placeholder="Enter image URL (e.g. https://...)"
                    value={photo}
                    onChange={(e) => setPhoto(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.9rem',
                    }}
                  />
                  {photo && (
                    <button
                      type="button"
                      onClick={() => setPhoto('')}
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#f8fafc',
                        color: '#64748b',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <p style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '0.35rem' }}>
                  Provide an image URL or avatar link to personalize your Vitlojas profile.
                </p>
              </div>
            </div>

            {/* Grid for Name & Gender */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
              {/* Field 2: Full Name */}
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  2. Full Name <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  style={{
                    width: '100%',
                    padding: '0.75rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.925rem',
                  }}
                />
              </div>

              {/* Field 5: Gender */}
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  5. Gender
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.75rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.925rem',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
                <p style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                  Used for verified healthcare matching rules
                </p>
              </div>
            </div>

            {/* Grid for Verified Contacts (Phone & Email) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
              {/* Field 3: Mobile Number (Read-only verified) */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.875rem', fontWeight: 600, color: '#334155' }}>
                    3. Mobile Number
                  </label>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#16a34a',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                    }}
                  >
                    <ShieldCheck size={14} /> Verified 🔒
                  </span>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="tel"
                    readOnly
                    disabled
                    value={user?.phone || 'Not provided'}
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f1f5f9',
                      color: '#475569',
                      fontSize: '0.925rem',
                      cursor: 'not-allowed',
                    }}
                  />
                  <Lock size={16} color="#94a3b8" style={{ position: 'absolute', right: '12px', top: '12px' }} />
                </div>
                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.3rem' }}>
                  Phone changes require OTP verification for your security.
                </p>
              </div>

              {/* Field 4: Email Address (Read-only verified) */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.875rem', fontWeight: 600, color: '#334155' }}>
                    4. Email Address
                  </label>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#16a34a',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                    }}
                  >
                    <ShieldCheck size={14} /> Verified 🔒
                  </span>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="email"
                    readOnly
                    disabled
                    value={user?.email || 'Not provided'}
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f1f5f9',
                      color: '#475569',
                      fontSize: '0.925rem',
                      cursor: 'not-allowed',
                    }}
                  />
                  <Lock size={16} color="#94a3b8" style={{ position: 'absolute', right: '12px', top: '12px' }} />
                </div>
                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.3rem' }}>
                  Email changes require verification link dispatch.
                </p>
              </div>
            </div>

            {/* Grid for Date of Birth & Member Since */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', marginBottom: '1.75rem' }}>
              {/* Field 6: Date of Birth */}
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  6. Date of Birth
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    max={new Date().toISOString().split('T')[0]}
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.925rem',
                    }}
                  />
                </div>
                <p style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                  Used to optimize age-specific care (e.g. Elder Care)
                </p>
              </div>

              {/* Field 7: Member Since (Strictly Read-Only) */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.875rem', fontWeight: 600, color: '#334155' }}>
                    7. Member Since
                  </label>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>
                    Read-Only
                  </span>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={memberSinceFormatted}
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f1f5f9',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: '0.925rem',
                      cursor: 'not-allowed',
                    }}
                  />
                  <Calendar size={16} color="#94a3b8" style={{ position: 'absolute', right: '12px', top: '12px' }} />
                </div>
                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.3rem' }}>
                  Authoritative registration timestamp from Vitlojas database.
                </p>
              </div>
            </div>

            {/* Field 8: Emergency Contact Section */}
            <div
              style={{
                backgroundColor: '#fef2f2',
                borderRadius: '12px',
                border: '1px solid #fee2e2',
                padding: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <HeartHandshake size={20} color="#dc2626" />
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#991b1b', margin: 0 }}>
                  8. Emergency Contact Details
                </h3>
              </div>
              <p style={{ fontSize: '0.825rem', color: '#7f1d1d', marginBottom: '1rem' }}>
                Used strictly during critical in-service emergencies or safety incidents. We will never spam or market to this contact.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>
                    Contact Person Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Kumar"
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.8rem',
                      borderRadius: '8px',
                      border: '1px solid #fca5a5',
                      backgroundColor: '#ffffff',
                      fontSize: '0.9rem',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>
                    Relationship
                  </label>
                  <select
                    value={emergencyRelationship}
                    onChange={(e) => setEmergencyRelationship(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.8rem',
                      borderRadius: '8px',
                      border: '1px solid #fca5a5',
                      backgroundColor: '#ffffff',
                      fontSize: '0.9rem',
                    }}
                  >
                    <option value="Parent">Parent</option>
                    <option value="Spouse">Spouse / Partner</option>
                    <option value="Sibling">Sibling</option>
                    <option value="Child">Son / Daughter</option>
                    <option value="Friend">Friend / Colleague</option>
                    <option value="Guardian">Legal Guardian</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: '0.3rem' }}>
                    Emergency Phone Number
                  </label>
                  <input
                    type="tel"
                    placeholder="10-digit number"
                    maxLength={10}
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value.replace(/\D/g, ''))}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.8rem',
                      borderRadius: '8px',
                      border: '1px solid #fca5a5',
                      backgroundColor: '#ffffff',
                      fontSize: '0.9rem',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Save Changes CTA Button */}
            <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                disabled={isSaving}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.85rem 2rem',
                  borderRadius: '12px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.95rem',
                  border: 'none',
                  cursor: isSaving ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 6px -1px rgba(2, 132, 199, 0.3)',
                  opacity: isSaving ? 0.7 : 1,
                }}
              >
                <Save size={18} />
                {isSaving ? 'Saving Changes...' : 'Save Profile Changes'}
              </button>
            </div>
          </div>
        </form>

        {/* Card 2: Saved Delivery Addresses (India Only) */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '2rem',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            marginBottom: '2rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: '#f0fdf4',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#16a34a',
                }}
              >
                <MapPin size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  Saved Home Visit Addresses
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                  Addresses used for doorstep physiotherapy, elder care, and lab sampling
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddressModal(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                backgroundColor: '#f1f5f9',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                padding: '0.55rem 1rem',
                borderRadius: '8px',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Plus size={16} /> Add Address
            </button>
          </div>

          {addresses.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '2.5rem',
                backgroundColor: '#f8fafc',
                borderRadius: '12px',
                border: '1px dashed #cbd5e1',
              }}
            >
              <MapPin size={36} color="#94a3b8" style={{ marginBottom: '0.5rem' }} />
              <p style={{ color: '#475569', fontWeight: 600, marginBottom: '0.25rem' }}>No saved addresses yet</p>
              <p style={{ color: '#94a3b8', fontSize: '0.85rem', marginBottom: '1rem' }}>
                Add your home or office address to book visits in one tap.
              </p>
              <button
                type="button"
                onClick={() => setShowAddressModal(true)}
                style={{
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  padding: '0.6rem 1.25rem',
                  borderRadius: '8px',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + Add First Address
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {addresses.map((addr, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '1.1rem',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    backgroundColor: '#ffffff',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
                      <span
                        style={{
                          fontSize: '0.725rem',
                          fontWeight: 700,
                          background: '#e0f2fe',
                          color: '#0284c7',
                          padding: '0.2rem 0.55rem',
                          borderRadius: '6px',
                          textTransform: 'uppercase',
                        }}
                      >
                        {addr.label}
                      </span>
                      {addr.isDefault && (
                        <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 700 }}>
                          Default Address
                        </span>
                      )}
                    </div>
                    <p style={{ fontWeight: 600, fontSize: '0.925rem', color: '#1e293b', margin: '0 0 0.25rem 0' }}>
                      {addr.addressLine1}
                    </p>
                    <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>
                      {addr.city}, {addr.state} - {addr.pincode} ({addr.country || 'India'})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAddress(idx)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#ef4444',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: '0.4rem 0.75rem',
                      borderRadius: '6px',
                    }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card 3: Account Security Shortcut */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '1.5rem 2rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: '#e0f2fe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0284c7',
              }}
            >
              <ShieldCheck size={20} />
            </div>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Account Security & Mobile Number
              </h3>
              <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>
                Your account is protected via SMS OTP authentication. Update registered number in Settings.
              </p>
            </div>
          </div>
          <Link
            to="/settings"
            style={{
              padding: '0.6rem 1.25rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: '0.875rem',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Manage Settings
          </Link>
        </div>
      </div>

      {/* Add Address Modal */}
      {showAddressModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1.5rem',
          }}
          onClick={() => setShowAddressModal(false)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '560px',
              width: '100%',
              padding: '2rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '1.25rem', color: '#0f172a' }}>
              Add Delivery Address (India Only)
            </h3>

            <form onSubmit={handleAddAddress}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Address Label
                </label>
                <select
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work / Office</option>
                  <option value="Parents">Parents House</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Street Address / Flat / Building
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Flat 402, Lotus Residency, MG Road"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    City
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Indore"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    State / UT
                  </label>
                  <select
                    required
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  >
                    <option value="">Select State / UT</option>
                    {INDIAN_STATES_AND_UTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    PIN Code (6 digits)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="e.g. 452001"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                    Country
                  </label>
                  <input
                    type="text"
                    readOnly
                    value="India 🇮🇳"
                    style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#f1f5f9', fontWeight: 700 }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddressModal(false)}
                  style={{
                    padding: '0.65rem 1.25rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: 'none',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '0.65rem 1.5rem',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
