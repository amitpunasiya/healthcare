import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Address } from '../types';
import { INDIAN_STATES_AND_UTS } from '../utils/location';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import api from '../api/client';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  User,
  MapPin,
  Plus,
  Save,
  CheckCircle,
  ArrowLeft,
  ShieldCheck,
  Calendar,
  AlertCircle,
  HeartHandshake,
  Lock,
  Camera,
  Upload,
} from 'lucide-react';

const RELATIONSHIP_OPTIONS = [
  { value: 'Parent', label: 'Parent' },
  { value: 'Spouse', label: 'Spouse / Partner' },
  { value: 'Sibling', label: 'Sibling' },
  { value: 'Child', label: 'Son / Daughter' },
  { value: 'Friend', label: 'Friend / Colleague' },
  { value: 'Guardian', label: 'Legal Guardian' },
  { value: 'Other', label: 'Other' },
];

const ADDRESS_LABEL_OPTIONS = [
  { value: 'Home', label: 'Home' },
  { value: 'Work', label: 'Work / Office' },
  { value: 'Parents', label: 'Parents House' },
  { value: 'Other', label: 'Other' },
];

const GENDER_OPTIONS = [
  { value: '', label: 'Select Gender' },
  { value: 'Male', label: 'Male' },
  { value: 'Female', label: 'Female' },
  { value: 'Other', label: 'Other' },
  { value: 'Prefer not to say', label: 'Prefer not to say' },
];

export const CustomerProfilePage: React.FC = () => {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const profileFormRef = useRef<HTMLFormElement>(null);
  const addressFormRef = useRef<HTMLFormElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(user?.profile?.fullName || user?.fullName || '');
  const [photo, setPhoto] = useState(user?.profile?.photo || user?.photo || '');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Photo exceeds the 10 MB size limit.');
      e.target.value = '';
      return;
    }
    const lowerName = (file.name || '').toLowerCase();
    const mime = String(file.type || '').trim().toLowerCase();
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!/\.(jpe?g|png|webp)$/i.test(lowerName) || (mime && mime !== 'application/octet-stream' && !allowedMimes.includes(mime))) {
      toast.error('Please upload a JPG, JPEG, PNG, or WEBP image.');
      e.target.value = '';
      return;
    }

    setPhotoUploading(true);
    try {
      const fd = new FormData();
      fd.append('document', file);
      fd.append('documentType', 'PROFILE_PHOTO');
      const upRes = await api.post('/documents/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const doc = upRes.data?.document;
      const docId = doc?.docId || doc?.id || doc?._id;
      if (!upRes.data?.success || !docId) {
        toast.error(upRes.data?.message || 'Photo upload failed.');
        return;
      }
      const uploadedUrl = doc?.photoUrl || `/api/v1/documents/profile-photo/${docId}`;
      setPhoto(uploadedUrl);
      setPhotoFailed(false);
      toast.success('Photo uploaded. Click Save Changes to update your profile.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload photo.');
    } finally {
      setPhotoUploading(false);
      e.target.value = '';
    }
  };
  const [gender, setGender] = useState(user?.profile?.gender || '');
  const [dob, setDob] = useState(
    user?.profile?.dob ? new Date(user.profile.dob).toISOString().split('T')[0] : ''
  );

  // Structured emergency contact
  const [emergencyName, setEmergencyName] = useState(
    user?.profile?.emergencyContactDetails?.name || ''
  );
  const [emergencyRelationship, setEmergencyRelationship] = useState(
    user?.profile?.emergencyContactDetails?.relationship || 'Family'
  );
  const [emergencyPhone, setEmergencyPhone] = useState(
    user?.profile?.emergencyContactDetails?.phone || user?.profile?.emergencyContact || ''
  );

  // Addresses
  const [addresses, setAddresses] = useState<Address[]>(user?.profile?.addresses || []);
  const [deleteAddrIdx, setDeleteAddrIdx] = useState<number | null>(null);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [label, setLabel] = useState('Home');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [addrErrors, setAddrErrors] = useState<Record<string, string>>({});

  // Profile Validation & Save State
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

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

  const validateProfileField = (field: 'fullName' | 'emergencyPhone', val: string) => {
    if (field === 'fullName' && !val.trim()) return 'Full name cannot be empty.';
    if (
      field === 'emergencyPhone' &&
      val.trim() &&
      !/^[6-9]\d{9}$/.test(val.replace(/\D/g, '').slice(-10))
    ) {
      return 'Enter a valid 10-digit Indian mobile number.';
    }
    return '';
  };

  const handleSaveChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const nextErrors: Record<string, string> = {};
    const eName = validateProfileField('fullName', fullName);
    if (eName) nextErrors.fullName = eName;
    const eEmerg = validateProfileField('emergencyPhone', emergencyPhone);
    if (eEmerg) nextErrors.emergencyPhone = eEmerg;
    setProfileErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setFeedback({ type: 'error', message: Object.values(nextErrors)[0] });
      window.setTimeout(() => {
        focusFirstInvalidField(profileFormRef.current, ['fullName', 'emergencyPhone']);
      }, 0);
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
        toast.success('Profile updated.');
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

  const validateAddressField = (field: 'addressLine1' | 'city' | 'state' | 'pincode', val: string) => {
    if (field === 'addressLine1' && !val.trim()) return 'Street / flat address is required.';
    if (field === 'city' && !val.trim()) return 'City is required.';
    if (field === 'state' && !val.trim()) return 'Select a State or Union Territory.';
    if (field === 'pincode' && !/^\d{6}$/.test(val.trim())) return 'PIN code must be 6 digits.';
    return '';
  };

  const handleAddAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const eLine = validateAddressField('addressLine1', addressLine1);
    if (eLine) nextErrors.addressLine1 = eLine;
    const eCity = validateAddressField('city', city);
    if (eCity) nextErrors.city = eCity;
    const eState = validateAddressField('state', state);
    if (eState) nextErrors.state = eState;
    const ePin = validateAddressField('pincode', pincode);
    if (ePin) nextErrors.pincode = ePin;
    setAddrErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      window.setTimeout(() => {
        focusFirstInvalidField(addressFormRef.current, ['addressLine1', 'city', 'state', 'pincode']);
      }, 0);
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
    setAddrErrors({});
    toast.info('Address added. Save profile changes to persist.');
  };

  const confirmRemoveAddress = () => {
    if (deleteAddrIdx === null) return;
    setAddresses(addresses.filter((_, idx) => idx !== deleteAddrIdx));
    setDeleteAddrIdx(null);
    toast.info('Address removed. Save profile changes to persist.');
  };

  return (
    <div className="vit-page vit-page--narrow">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: spacing[3],
          marginBottom: spacing[4],
        }}
      >
        <Button variant="secondary" size="sm" leftIcon={<ArrowLeft size={16} strokeWidth={2} />} onClick={() => navigate('/settings')}>
          Back to Settings
        </Button>
        <span style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 600 }}>
          Vitlojas Customer Account
        </span>
      </div>

      <div className="vit-page-header">
        <h1 className="vit-h1">Customer Profile</h1>
        <p className="vit-subtitle">
          Manage personal details, verified contacts, emergency information, and saved addresses.
        </p>
      </div>

      {feedback ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          style={{
            marginBottom: spacing[4],
            padding: `${spacing[3]} ${spacing[4]}`,
            borderRadius: radius.sm,
            backgroundColor: feedback.type === 'success' ? colors.successBg : colors.dangerBg,
            border: `1px solid ${feedback.type === 'success' ? colors.successBorder : colors.dangerBorder}`,
            color: feedback.type === 'success' ? colors.successText : colors.dangerText,
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
            fontSize: fontSize.sm,
            fontWeight: 600,
          }}
        >
          {feedback.type === 'success' ? (
            <CheckCircle size={18} strokeWidth={2} aria-hidden="true" />
          ) : (
            <AlertCircle size={18} strokeWidth={2} aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <form ref={profileFormRef} onSubmit={handleSaveChanges} noValidate>
        <Card padding="lg" style={{ marginBottom: spacing[6] }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], marginBottom: spacing[6] }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: radius.sm,
                backgroundColor: colors.primaryLight,
                color: colors.primary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <User size={20} strokeWidth={2} aria-hidden="true" />
            </div>
            <div>
              <h2 className="vit-h2" style={{ fontSize: fontSize.lg, margin: 0 }}>Personal Information</h2>
              <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: 0 }}>
                Customer account profile and contact records
              </p>
            </div>
          </div>

          {/* Profile Photo Upload (click avatar or button) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: spacing[4],
              flexWrap: 'wrap',
              paddingBottom: spacing[4],
              marginBottom: spacing[4],
              borderBottom: `1px solid ${colors.border}`,
            }}
          >
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={(e) => void handlePhotoFileChange(e)}
              style={{ display: 'none' }}
              aria-label="Upload profile photo"
            />

            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={photoUploading}
              aria-label="Click to upload profile photo"
              title="Click to upload profile photo"
              style={{
                position: 'relative',
                width: '76px',
                height: '76px',
                borderRadius: radius.full,
                backgroundColor: colors.primaryLight,
                color: colors.primary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: fontSize.xl,
                fontWeight: 800,
                overflow: 'visible',
                border: `2px solid ${colors.primaryBorder}`,
                flexShrink: 0,
                cursor: photoUploading ? 'wait' : 'pointer',
                padding: 0,
              }}
            >
              <span
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: radius.full,
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {getProviderPhotoUrl(photo) && !photoFailed ? (
                  <img
                    src={getProviderPhotoUrl(photo)!}
                    alt={fullName || 'Profile photo'}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={() => setPhotoFailed(true)}
                  />
                ) : (
                  <span>{(fullName || user?.phone || 'C')[0].toUpperCase()}</span>
                )}
              </span>
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: '-2px',
                  bottom: '-2px',
                  width: '26px',
                  height: '26px',
                  borderRadius: radius.full,
                  backgroundColor: colors.primary,
                  color: colors.textInverse,
                  border: `2px solid ${colors.surface}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Camera size={13} strokeWidth={2.2} />
              </span>
            </button>

            <div style={{ flex: 1, minWidth: '200px' }}>
              <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text, marginBottom: '2px' }}>
                Profile Photo
              </div>
              <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: `0 0 ${spacing[2]} 0` }}>
                Tap your photo or click below to upload a JPG, PNG, or WEBP image (max 10 MB).
              </p>
              <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap', alignItems: 'center' }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={photoUploading}
                  loadingText="Uploading..."
                  leftIcon={<Upload size={15} strokeWidth={2} />}
                  onClick={() => photoInputRef.current?.click()}
                >
                  {photo ? 'Change Photo' : 'Upload Photo'}
                </Button>
                {photo ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={photoUploading}
                    onClick={() => {
                      setPhoto('');
                      setPhotoFailed(false);
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="vit-grid--2" style={{ marginBottom: spacing[4] }}>
            <Input
              name="fullName"
              label="Full Name"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              error={profileErrors.fullName}
              placeholder="Enter your full name"
              onChange={(e) => {
                setFullName(e.target.value);
                if (profileErrors.fullName) {
                  setProfileErrors((p) => ({ ...p, fullName: validateProfileField('fullName', e.target.value) }));
                }
              }}
              onBlur={(e) =>
                setProfileErrors((p) => ({ ...p, fullName: validateProfileField('fullName', e.target.value) }))
              }
            />

            <Select
              label="Gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              options={GENDER_OPTIONS}
              helperText="Used for verified specialist matching preferences"
            />
          </div>

          {/* Read-only Verified Phone & Email */}
          <div className="vit-grid--2" style={{ marginBottom: spacing[4] }}>
            <Input
              label="Verified Mobile Number"
              type="tel"
              readOnly
              disabled
              value={user?.phone || 'Not provided'}
              rightAdornment={<Lock size={15} strokeWidth={2} aria-hidden="true" />}
              helperText="Verified via SMS OTP. Update in Settings."
            />

            <Input
              label="Verified Email Address"
              type="email"
              readOnly
              disabled
              value={user?.email || 'Not provided'}
              rightAdornment={<Lock size={15} strokeWidth={2} aria-hidden="true" />}
              helperText="Stored profile email address."
            />
          </div>

          <div className="vit-grid--2" style={{ marginBottom: spacing[6] }}>
            <Input
              label="Date of Birth"
              type="date"
              value={dob}
              max={new Date().toISOString().split('T')[0]}
              onChange={(e) => setDob(e.target.value)}
              helperText="Supports age-appropriate home care planning"
            />

            <Input
              label="Member Since"
              type="text"
              readOnly
              disabled
              value={memberSinceFormatted}
              rightAdornment={<Calendar size={15} strokeWidth={2} aria-hidden="true" />}
              helperText="Account registration date"
            />
          </div>

          {/* Emergency Contact */}
          <Card
            padding="md"
            style={{
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerBorder,
              marginBottom: spacing[6],
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
              <HeartHandshake size={18} strokeWidth={2} color={colors.dangerText} aria-hidden="true" />
              <h3 style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.dangerText, margin: 0 }}>
                Emergency Contact Details
              </h3>
            </div>
            <p style={{ fontSize: fontSize.xs, color: colors.dangerText, margin: `0 0 ${spacing[4]} 0` }}>
              Used only during critical in-service safety incidents.
            </p>

            <div className="vit-grid">
              <Input
                label="Contact Person Name"
                type="text"
                placeholder="e.g. Rajesh Kumar"
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
              />

              <Select
                label="Relationship"
                value={emergencyRelationship}
                onChange={(e) => setEmergencyRelationship(e.target.value)}
                options={RELATIONSHIP_OPTIONS}
              />

              <Input
                name="emergencyPhone"
                label="Emergency Phone Number"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit number"
                value={emergencyPhone}
                error={profileErrors.emergencyPhone}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '');
                  setEmergencyPhone(clean);
                  if (profileErrors.emergencyPhone) {
                    setProfileErrors((p) => ({
                      ...p,
                      emergencyPhone: validateProfileField('emergencyPhone', clean),
                    }));
                  }
                }}
                onBlur={(e) =>
                  setProfileErrors((p) => ({
                    ...p,
                    emergencyPhone: validateProfileField('emergencyPhone', e.target.value),
                  }))
                }
              />
            </div>
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSaving}
              loadingText="Saving Changes..."
              leftIcon={<Save size={18} strokeWidth={2} />}
            >
              Save Profile Changes
            </Button>
          </div>
        </Card>
      </form>

      {/* Saved Addresses Card */}
      <Card padding="lg" style={{ marginBottom: spacing[6] }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: spacing[3],
            flexWrap: 'wrap',
            marginBottom: spacing[4],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: radius.sm,
                backgroundColor: colors.successBg,
                color: colors.successText,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MapPin size={20} strokeWidth={2} aria-hidden="true" />
            </div>
            <div>
              <h2 className="vit-h2" style={{ fontSize: fontSize.lg, margin: 0 }}>Saved Home Visit Addresses</h2>
              <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: 0 }}>
                Addresses used for doorstep therapy, elder care, and sample collection
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<Plus size={16} strokeWidth={2} />}
            onClick={() => {
              setAddrErrors({});
              setShowAddressModal(true);
            }}
          >
            Add Address
          </Button>
        </div>

        {addresses.length === 0 ? (
          <EmptyState
            variant="empty"
            icon={<MapPin size={24} strokeWidth={2} aria-hidden="true" />}
            title="No saved addresses yet"
            description="Add a home or work address for faster checkout."
            actionLabel="Add First Address"
            onAction={() => {
              setAddrErrors({});
              setShowAddressModal(true);
            }}
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
            {addresses.map((addr, idx) => (
              <Card key={idx} padding="sm" variant="subtle">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[1] }}>
                      <Badge variant="info">{addr.label}</Badge>
                      {addr.isDefault ? <Badge variant="success">Default</Badge> : null}
                    </div>
                    <p style={{ fontWeight: 600, fontSize: fontSize.sm, color: colors.text, margin: `0 0 ${spacing[1]} 0` }}>
                      {addr.addressLine1}
                    </p>
                    <p style={{ color: colors.textMuted, fontSize: fontSize.xs, margin: 0 }}>
                      {addr.city}, {addr.state} - {addr.pincode} ({addr.country || 'India'})
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteAddrIdx(idx)}
                    style={{ color: colors.dangerText }}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>

      {/* Account Security Shortcut */}
      <Card padding="md">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: spacing[3],
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: radius.sm,
                backgroundColor: colors.primaryLight,
                color: colors.primary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
            </div>
            <div>
              <h3 style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text, margin: 0 }}>
                Account Security &amp; Mobile Number
              </h3>
              <p style={{ color: colors.textMuted, fontSize: fontSize.xs, margin: 0 }}>
                Protected via SMS OTP authentication. Update your mobile number in Settings.
              </p>
            </div>
          </div>
          <Link to="/settings" className="ui-btn ui-btn--secondary ui-btn--sm" style={{ textDecoration: 'none' }}>
            Manage Settings
          </Link>
        </div>
      </Card>

      {/* Add Address Modal */}
      <Modal
        open={showAddressModal}
        onClose={() => setShowAddressModal(false)}
        title="Add Delivery Address"
        description="Addresses within India supported for home healthcare visits."
        size="md"
      >
        <form ref={addressFormRef} onSubmit={handleAddAddress} noValidate>
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
            <Select
              label="Address Label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              options={ADDRESS_LABEL_OPTIONS}
            />

            <Input
              name="addressLine1"
              label="Street Address / Flat / Building"
              type="text"
              required
              autoComplete="street-address"
              placeholder="e.g. Flat 402, Lotus Residency, MG Road"
              value={addressLine1}
              error={addrErrors.addressLine1}
              onChange={(e) => {
                setAddressLine1(e.target.value);
                if (addrErrors.addressLine1) {
                  setAddrErrors((p) => ({
                    ...p,
                    addressLine1: validateAddressField('addressLine1', e.target.value),
                  }));
                }
              }}
              onBlur={(e) =>
                setAddrErrors((p) => ({
                  ...p,
                  addressLine1: validateAddressField('addressLine1', e.target.value),
                }))
              }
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
                error={addrErrors.city}
                onChange={(e) => {
                  setCity(e.target.value);
                  if (addrErrors.city) {
                    setAddrErrors((p) => ({ ...p, city: validateAddressField('city', e.target.value) }));
                  }
                }}
                onBlur={(e) =>
                  setAddrErrors((p) => ({ ...p, city: validateAddressField('city', e.target.value) }))
                }
              />

              <Select
                name="state"
                label="State / UT"
                required
                value={state}
                error={addrErrors.state}
                placeholder="Select State / UT"
                onChange={(e) => {
                  setState(e.target.value);
                  setAddrErrors((p) => ({ ...p, state: validateAddressField('state', e.target.value) }));
                }}
                options={INDIAN_STATES_AND_UTS.map((s) => ({ value: s, label: s }))}
              />
            </div>

            <div className="vit-grid--2">
              <Input
                name="pincode"
                label="PIN Code (6 digits)"
                type="text"
                required
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={6}
                placeholder="e.g. 452001"
                value={pincode}
                error={addrErrors.pincode}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setPincode(clean);
                  if (addrErrors.pincode) {
                    setAddrErrors((p) => ({ ...p, pincode: validateAddressField('pincode', clean) }));
                  }
                }}
                onBlur={(e) =>
                  setAddrErrors((p) => ({ ...p, pincode: validateAddressField('pincode', e.target.value) }))
                }
              />

              <Input label="Country" type="text" readOnly disabled value="India" />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: spacing[2], marginTop: spacing[2] }}>
              <Button type="button" variant="secondary" onClick={() => setShowAddressModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Address
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteAddrIdx !== null}
        onClose={() => setDeleteAddrIdx(null)}
        onConfirm={confirmRemoveAddress}
        title="Remove Saved Address?"
        message="This removes the address from your profile once you save changes."
        confirmLabel="Remove"
        confirmVariant="danger"
      />
    </div>
  );
};
