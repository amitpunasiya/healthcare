import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Image,
  RefreshControl,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '../../context/AuthContext';
import api, {
  uploadDocument,
  testServerConnection,
  getAutoDetectedHost,
} from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, ConfirmDialog, Modal, useToast } from '../../components/ui';

export const CustomerProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, refreshUser, logout } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState('UNDISCLOSED');
  const [dob, setDob] = useState('');
  const [photo, setPhoto] = useState('');

  // Validation
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    emergencyPhone?: string;
    phoneModalError?: string;
  }>({});
  const fullNameRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const emergencyPhoneRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  // Emergency Contact
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRelationship, setEmergencyRelationship] = useState('Family');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  // Doorstep Address
  const [houseNumber, setHouseNumber] = useState('');
  const [street, setStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('Indore');
  const [pincode, setPincode] = useState('');

  // Modals & Confirmations
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [logoutAllConfirmOpen, setLogoutAllConfirmOpen] = useState(false);

  // Server Connection Dev Tool State
  const [serverTarget, setServerTarget] = useState(getAutoDetectedHost());
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [showServerModal, setShowServerModal] = useState(false);

  // Change Mobile Number Modal State
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneStep, setPhoneStep] = useState<'phone' | 'otp'>('phone');
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const populateUserData = useCallback(() => {
    if (!user) return;
    const p = user.profile || {};
    setFullName(p.fullName || user.fullName || '');
    setGender(p.gender || 'UNDISCLOSED');
    setDob(p.dob ? new Date(p.dob).toISOString().split('T')[0] : '');
    setPhoto(p.photo || user.photo || '');
    setAvatarFailed(false);

    const ec = p.emergencyContactDetails || {};
    setEmergencyName(ec.name || '');
    setEmergencyRelationship(ec.relationship || 'Family');
    setEmergencyPhone(ec.phone || p.emergencyContact || '');

    if (Array.isArray(p.addresses) && p.addresses.length > 0) {
      const primaryAddr = p.addresses[0];
      setHouseNumber(primaryAddr.houseNumber || '');
      setStreet(primaryAddr.street || primaryAddr.addressLine1 || '');
      setLandmark(primaryAddr.landmark || '');
      setCity(primaryAddr.city || 'Indore');
      setPincode(primaryAddr.pincode || '');
    } else {
      setCity('Indore');
    }
  }, [user]);

  useEffect(() => {
    populateUserData();
  }, [populateUserData]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (refreshUser) await refreshUser();
    } catch (_) {
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopyVitlojasId = async (idToCopy?: string) => {
    if (!idToCopy) return;
    try {
      await Clipboard.setStringAsync(idToCopy);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
      toast.success(`Copied ${idToCopy} to clipboard.`);
    } catch {
      toast.info(`Vitlojas ID: ${idToCopy}`);
    }
  };

  const uploadAndUpdatePhoto = async (asset: ImagePicker.ImagePickerAsset) => {
    setUpdatingPhoto(true);
    setAvatarFailed(false);
    try {
      const extension = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
      const cleanExt = ['jpg', 'jpeg', 'png', 'webp'].includes(extension) ? extension : 'jpg';
      const mimeType = asset.mimeType || `image/${cleanExt === 'jpg' ? 'jpeg' : cleanExt}`;
      const fileName = asset.fileName || `customer_photo_${Date.now()}.${cleanExt}`;

      const uploadRes = await uploadDocument(asset.uri, fileName, mimeType, 'PROFILE_PHOTO');
      if (uploadRes.success && uploadRes.document?.docId) {
        const photoUrl = uploadRes.document.url || `${uploadRes.document.docId}`;
        setPhoto(photoUrl);
        await api.put('/auth/customer-profile', {
          fullName: fullName.trim() || user?.fullName || 'Customer',
          photo: photoUrl,
        });
        if (refreshUser) await refreshUser();
        toast.success('Profile photo updated.');
      } else {
        toast.error(uploadRes.message || 'Failed to upload photo.');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update photo.');
    } finally {
      setUpdatingPhoto(false);
    }
  };

  const handlePickCamera = async () => {
    setPhotoModalOpen(false);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') {
      toast.error('Camera permission is required to take a profile photo.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!res.canceled && res.assets && res.assets.length > 0) {
      await uploadAndUpdatePhoto(res.assets[0]);
    }
  };

  const handlePickGallery = async () => {
    setPhotoModalOpen(false);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      toast.error('Photo library permission is required to choose a photo.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!res.canceled && res.assets && res.assets.length > 0) {
      await uploadAndUpdatePhoto(res.assets[0]);
    }
  };

  const handleSaveProfile = async () => {
    const errors: { fullName?: string; emergencyPhone?: string } = {};
    if (!fullName.trim()) {
      errors.fullName = 'Please enter your full name.';
    }
    if (emergencyPhone.trim() && !/^[6-9]\d{9}$/.test(emergencyPhone.replace(/\D/g, '').slice(-10))) {
      errors.emergencyPhone = 'Enter a valid 10-digit Indian mobile number.';
    }

    if (errors.fullName || errors.emergencyPhone) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      if (errors.fullName) fullNameRef.current?.focus();
      else if (errors.emergencyPhone) emergencyPhoneRef.current?.focus();
      toast.error('Fix the highlighted fields before saving.');
      return;
    }

    setFieldErrors((prev) => ({ ...prev, fullName: undefined, emergencyPhone: undefined }));
    setSaving(true);
    try {
      const addressPayload = {
        label: 'Home',
        houseNumber: houseNumber.trim(),
        street: street.trim(),
        addressLine1: [houseNumber.trim(), street.trim()].filter(Boolean).join(', ') || 'Doorstep Address',
        landmark: landmark.trim(),
        city: city.trim() || 'Indore',
        state: 'Madhya Pradesh',
        pincode: pincode.trim(),
        isDefault: true,
      };

      const payload = {
        fullName: fullName.trim(),
        photo: photo || undefined,
        gender: gender || 'UNDISCLOSED',
        dob: dob || undefined,
        emergencyContact: emergencyPhone.trim() || undefined,
        emergencyContactDetails: emergencyPhone.trim()
          ? {
              name: emergencyName.trim(),
              relationship: emergencyRelationship,
              phone: emergencyPhone.trim(),
            }
          : undefined,
        addresses: [addressPayload],
      };

      const res = await api.put('/auth/customer-profile', payload);
      if (res.data?.success) {
        toast.success('Customer profile updated.');
        if (refreshUser) await refreshUser();
      } else {
        toast.error(res.data?.message || 'Failed to save profile.');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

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

  const handleSendPhoneOtp = async () => {
    const cleaned = newPhone.replace(/\D/g, '').slice(-10);
    if (cleaned.length !== 10) {
      setFieldErrors((p) => ({ ...p, phoneModalError: 'Enter a valid 10-digit mobile number.' }));
      return;
    }
    if (cleaned === user?.phone) {
      setFieldErrors((p) => ({
        ...p,
        phoneModalError: 'New number cannot match your current registered number.',
      }));
      return;
    }

    setFieldErrors((p) => ({ ...p, phoneModalError: undefined }));
    setSendingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/send-otp', { newPhone: cleaned });
      if (res.data?.success) {
        setPhoneStep('otp');
        setResendTimer(60);
        toast.success(res.data.message || `Verification OTP sent to +91 ${cleaned}`);
      }
    } catch (err: any) {
      setFieldErrors((p) => ({
        ...p,
        phoneModalError: err.response?.data?.message || 'Failed to send OTP.',
      }));
    } finally {
      setSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const cleaned = newPhone.replace(/\D/g, '').slice(-10);
    if (!phoneOtp || phoneOtp.trim().length < 4) {
      setFieldErrors((p) => ({ ...p, phoneModalError: 'Enter the 6-digit SMS verification OTP.' }));
      return;
    }

    setFieldErrors((p) => ({ ...p, phoneModalError: undefined }));
    setVerifyingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/verify-otp', {
        newPhone: cleaned,
        otp: phoneOtp.trim(),
      });
      if (res.data?.success) {
        toast.success('Registered mobile number updated.');
        if (refreshUser) await refreshUser();
        setShowPhoneModal(false);
        setPhoneStep('phone');
        setNewPhone('');
        setPhoneOtp('');
      }
    } catch (err: any) {
      setFieldErrors((p) => ({
        ...p,
        phoneModalError: err.response?.data?.message || 'Invalid or expired OTP.',
      }));
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) },
        ]}
      >
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={20} color={Palette.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>My Customer Profile</Text>
            <Text style={styles.headerSub}>Manage account and doorstep address</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.notifBtn}
          onPress={() => navigation.navigate('Notifications')}
          accessibilityRole="button"
          accessibilityLabel="Open notifications"
        >
          <Ionicons name="notifications-outline" size={22} color={Palette.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Palette.primary]} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Avatar & Header Card */}
        <View style={styles.card}>
          <View style={styles.avatarRow}>
            <View style={styles.avatarWrapper}>
              {photo && !avatarFailed ? (
                <Image
                  source={{ uri: photo }}
                  style={styles.avatarImg}
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>
                    {(fullName || user?.fullName || 'C').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              <TouchableOpacity
                style={styles.changePhotoBtn}
                onPress={() => setPhotoModalOpen(true)}
                disabled={updatingPhoto}
                accessibilityRole="button"
                accessibilityLabel="Change profile photo"
              >
                {updatingPhoto ? (
                  <ActivityIndicator size="small" color={Palette.textInverse} />
                ) : (
                  <Ionicons name="camera" size={16} color={Palette.textInverse} />
                )}
              </TouchableOpacity>
            </View>

            <View style={{ flex: 1, marginLeft: Spacing[3] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1] }}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {fullName || user?.fullName || 'Valued Patient'}
                </Text>
                <Ionicons name="checkmark-circle" size={18} color={Palette.success} />
              </View>
              <Text style={styles.profilePhone}>{user?.phone || 'Phone not set'}</Text>
              <Text style={styles.profileEmail}>{user?.email || 'Vitlojas Patient'}</Text>

              <View style={styles.roleBadgeRow}>
                <View style={styles.patientRoleBadge}>
                  <Text style={styles.patientRoleBadgeText}>PATIENT ACCOUNT</Text>
                </View>
                <Badge label={`Member since ${memberSinceFormatted}`} variant="neutral" />
              </View>
            </View>
          </View>

          <View style={styles.carePulseIdCard}>
            <View style={styles.carePulseIdLeft}>
              <View style={styles.carePulseIdIcon}>
                <Ionicons name="finger-print" size={18} color={Palette.primary} />
              </View>
              <View>
                <Text style={styles.carePulseIdLabel}>VITLOJAS PATIENT ID</Text>
                <Text style={styles.carePulseIdValue}>{user?.carePulseId || 'CP-PATIENT'}</Text>
              </View>
            </View>
            {user?.carePulseId ? (
              <TouchableOpacity
                style={styles.carePulseCopyBtn}
                onPress={() => handleCopyVitlojasId(user.carePulseId)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Copy Vitlojas patient ID"
              >
                <Ionicons
                  name={copiedId ? 'checkmark-circle' : 'copy-outline'}
                  size={16}
                  color={copiedId ? Palette.successText : Palette.primary}
                />
                <Text style={[styles.carePulseCopyText, copiedId && { color: Palette.successText }]}>
                  {copiedId ? 'Copied' : 'Copy ID'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Section 1: Personal Details */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="person-outline" size={20} color={Palette.primary} />
            <Text style={styles.cardTitle}>Personal Information</Text>
          </View>

          <Text style={styles.inputLabel}>Full Name *</Text>
          <TextInput
            ref={fullNameRef}
            style={[styles.input, fieldErrors.fullName && styles.inputError]}
            value={fullName}
            onChangeText={(v) => {
              setFullName(v);
              if (fieldErrors.fullName && v.trim()) {
                setFieldErrors((p) => ({ ...p, fullName: undefined }));
              }
            }}
            onBlur={() => {
              if (!fullName.trim()) {
                setFieldErrors((p) => ({ ...p, fullName: 'Please enter your full name.' }));
              }
            }}
            placeholder="Enter your full name"
            placeholderTextColor={Palette.textSubtle}
          />
          {fieldErrors.fullName ? (
            <Text style={styles.fieldError}>{fieldErrors.fullName}</Text>
          ) : null}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.inputLabel}>Registered Mobile Number</Text>
            <TouchableOpacity
              style={styles.inlineLinkBtn}
              onPress={() => {
                setFieldErrors((p) => ({ ...p, phoneModalError: undefined }));
                setShowPhoneModal(true);
                setPhoneStep('phone');
                setNewPhone('');
                setPhoneOtp('');
              }}
              accessibilityRole="button"
              accessibilityLabel="Change registered mobile number"
            >
              <Text style={styles.inlineLinkText}>Change Number</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.readOnlyInput}>
            <Ionicons name="call" size={16} color={Palette.textMuted} />
            <Text style={styles.readOnlyText}>{user?.phone || 'Not verified'}</Text>
            <Badge label="Verified OTP" variant="success" />
          </View>

          <Text style={styles.inputLabel}>Email Address</Text>
          <View style={styles.readOnlyInput}>
            <Ionicons name="mail" size={16} color={Palette.textMuted} />
            <Text style={styles.readOnlyText}>{user?.email || 'patient@vitlojas.com'}</Text>
          </View>

          <Text style={styles.inputLabel}>Gender</Text>
          <View style={styles.genderRow}>
            {[
              { id: 'MALE', label: 'Male' },
              { id: 'FEMALE', label: 'Female' },
              { id: 'OTHER', label: 'Other' },
            ].map((g) => {
              const isSel = gender === g.id;
              return (
                <TouchableOpacity
                  key={g.id}
                  style={[styles.genderChip, isSel && styles.genderChipSelected]}
                  onPress={() => setGender(g.id)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                >
                  <Text style={[styles.genderChipText, isSel && styles.genderChipTextSelected]}>
                    {g.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.inputLabel}>Date of Birth (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={dob}
            onChangeText={setDob}
            placeholder="e.g. 1990-05-15"
            placeholderTextColor={Palette.textSubtle}
          />
        </View>

        {/* Section 2: Doorstep Address (Indore) */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="home-outline" size={20} color={Palette.primary} />
            <Text style={styles.cardTitle}>Default Doorstep Address (Indore)</Text>
          </View>
          <Text style={styles.cardSub}>
            Where certified physiotherapists, caregivers, and phlebotomists will arrive for home visits.
          </Text>

          <Text style={styles.inputLabel}>House / Flat / Building *</Text>
          <TextInput
            style={styles.input}
            value={houseNumber}
            onChangeText={setHouseNumber}
            placeholder="e.g. Flat 302, Royal Residency"
            placeholderTextColor={Palette.textSubtle}
          />

          <Text style={styles.inputLabel}>Street / Colony / Area *</Text>
          <TextInput
            style={styles.input}
            value={street}
            onChangeText={setStreet}
            placeholder="e.g. Vijay Nagar, Scheme 54"
            placeholderTextColor={Palette.textSubtle}
          />

          <Text style={styles.inputLabel}>Landmark (Optional)</Text>
          <TextInput
            style={styles.input}
            value={landmark}
            onChangeText={setLandmark}
            placeholder="e.g. Near C21 Mall"
            placeholderTextColor={Palette.textSubtle}
          />

          <View style={{ flexDirection: 'row', gap: Spacing[3] }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>City</Text>
              <TextInput
                style={[styles.input, { backgroundColor: Palette.surfaceSubtle, color: Palette.textSecondary }]}
                value={city}
                editable={false}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Pincode</Text>
              <TextInput
                style={styles.input}
                value={pincode}
                onChangeText={setPincode}
                placeholder="e.g. 452010"
                keyboardType="numeric"
                maxLength={6}
                placeholderTextColor={Palette.textSubtle}
              />
            </View>
          </View>
        </View>

        {/* Section 3: Emergency Contact */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="heart-half-outline" size={20} color={Palette.dangerText} />
            <Text style={styles.cardTitle}>Emergency Contact Person</Text>
          </View>
          <Text style={styles.cardSub}>
            Contacted in case of clinical emergencies during home care sessions.
          </Text>

          <Text style={styles.inputLabel}>Contact Name</Text>
          <TextInput
            style={styles.input}
            value={emergencyName}
            onChangeText={setEmergencyName}
            placeholder="Enter contact full name"
            placeholderTextColor={Palette.textSubtle}
          />

          <Text style={styles.inputLabel}>Relationship</Text>
          <View style={styles.genderRow}>
            {['Family', 'Spouse', 'Parent', 'Friend'].map((rel) => {
              const isSel = emergencyRelationship === rel;
              return (
                <TouchableOpacity
                  key={rel}
                  style={[styles.genderChip, isSel && styles.genderChipSelected]}
                  onPress={() => setEmergencyRelationship(rel)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                >
                  <Text style={[styles.genderChipText, isSel && styles.genderChipTextSelected]}>
                    {rel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.inputLabel}>10-Digit Emergency Phone Number</Text>
          <TextInput
            ref={emergencyPhoneRef}
            style={[styles.input, fieldErrors.emergencyPhone && styles.inputError]}
            value={emergencyPhone}
            onChangeText={(v) => {
              setEmergencyPhone(v);
              if (fieldErrors.emergencyPhone) {
                setFieldErrors((p) => ({ ...p, emergencyPhone: undefined }));
              }
            }}
            onBlur={() => {
              if (emergencyPhone.trim() && !/^[6-9]\d{9}$/.test(emergencyPhone.replace(/\D/g, '').slice(-10))) {
                setFieldErrors((p) => ({
                  ...p,
                  emergencyPhone: 'Enter a valid 10-digit Indian mobile number.',
                }));
              }
            }}
            placeholder="e.g. 9826012345"
            keyboardType="phone-pad"
            maxLength={10}
            placeholderTextColor={Palette.textSubtle}
          />
          {fieldErrors.emergencyPhone ? (
            <Text style={styles.fieldError}>{fieldErrors.emergencyPhone}</Text>
          ) : null}
        </View>

        <View style={{ marginBottom: Spacing[4] }}>
          <Button
            title="Save Profile Changes"
            variant="primary"
            size="lg"
            loading={saving}
            loadingText="Saving profile..."
            leftIcon={<Ionicons name="checkmark-done" size={20} color={Palette.textInverse} />}
            onPress={handleSaveProfile}
            fullWidth
          />
        </View>

        {/* Section 4: Customer Shortcuts & Settings */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account & Support</Text>

          <TouchableOpacity
            style={styles.shortcutRow}
            onPress={() => navigation.navigate('HelpCenter')}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={[styles.shortcutIcon, { backgroundColor: Palette.infoBg }]}>
              <Ionicons name="help-buoy-outline" size={20} color={Palette.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shortcutTitle}>Help Center & Support</Text>
              <Text style={styles.shortcutSub}>24x7 resolution, FAQs and support tickets</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Palette.textSubtle} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shortcutRow}
            onPress={() => navigation.navigate('ShareInvite')}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={[styles.shortcutIcon, { backgroundColor: Palette.successBg }]}>
              <Ionicons name="gift-outline" size={20} color={Palette.successText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shortcutTitle}>Share & Invite</Text>
              <Text style={styles.shortcutSub}>Share Vitlojas with family and friends</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Palette.textSubtle} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shortcutRow}
            onPress={() => setShowServerModal(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={[styles.shortcutIcon, { backgroundColor: Palette.surfaceSubtle }]}>
              <Ionicons name="server-outline" size={20} color={Palette.textSecondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shortcutTitle}>Server Connection Settings</Text>
              <Text style={styles.shortcutSub}>LAN IP & auto-failover connection diagnostic</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Palette.textSubtle} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shortcutRow}
            onPress={() => setLogoutAllConfirmOpen(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={[styles.shortcutIcon, { backgroundColor: Palette.dangerBg }]}>
              <Ionicons name="phone-portrait-outline" size={20} color={Palette.dangerText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.shortcutTitle, { color: Palette.dangerText }]}>
                Sign Out of All Devices
              </Text>
              <Text style={styles.shortcutSub}>Revoke active sessions across all devices</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Palette.dangerBorder} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.shortcutRow, { borderBottomWidth: 0 }]}
            onPress={() => setLogoutConfirmOpen(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={[styles.shortcutIcon, { backgroundColor: Palette.dangerBg }]}>
              <Ionicons name="log-out-outline" size={20} color={Palette.dangerText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.shortcutTitle, { color: Palette.dangerText }]}>Sign Out</Text>
              <Text style={styles.shortcutSub}>Log out of your customer account</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Palette.textSubtle} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Update Profile Photo Source Modal */}
      <Modal
        open={photoModalOpen}
        onClose={() => setPhotoModalOpen(false)}
        title="Update Profile Photo"
        description="Choose how to upload your photo"
        footer={<Button title="Cancel" variant="ghost" onPress={() => setPhotoModalOpen(false)} fullWidth />}
      >
        <View style={{ gap: Spacing[2] }}>
          <Button
            title="Take Photo with Camera"
            variant="primary"
            leftIcon={<Ionicons name="camera-outline" size={18} color={Palette.textInverse} />}
            onPress={handlePickCamera}
            fullWidth
          />
          <Button
            title="Choose from Gallery"
            variant="secondary"
            leftIcon={<Ionicons name="images-outline" size={18} color={Palette.text} />}
            onPress={handlePickGallery}
            fullWidth
          />
        </View>
      </Modal>

      {/* LAN Server IP Modal */}
      <Modal
        open={showServerModal}
        onClose={() => setShowServerModal(false)}
        title="Server Diagnostic"
        description={`Current Target: http://${serverTarget}:5000/api/v1`}
        footer={
          <Button title="Close" variant="secondary" onPress={() => setShowServerModal(false)} fullWidth />
        }
      >
        <View style={{ gap: Spacing[3] }}>
          <TextInput
            style={styles.input}
            value={serverTarget}
            onChangeText={setServerTarget}
            placeholder="e.g. 192.168.1.5"
            placeholderTextColor={Palette.textSubtle}
          />
          <Button
            title="Test Connection"
            variant="primary"
            loading={testingConnection}
            onPress={async () => {
              setTestingConnection(true);
              const res = await testServerConnection(serverTarget);
              setTestResult(res);
              setTestingConnection(false);
            }}
            fullWidth
          />
          {testResult ? (
            <Text
              style={{
                fontFamily: FontFamily,
                fontSize: FontSize.sm,
                color: testResult.ok ? Palette.successText : Palette.dangerText,
                fontWeight: '700',
              }}
            >
              {testResult.ok ? 'Connected to Vitlojas API Server' : `Failed: ${testResult.message}`}
            </Text>
          ) : null}
        </View>
      </Modal>

      {/* Change Registered Mobile Number Modal */}
      <Modal
        open={showPhoneModal}
        onClose={() => setShowPhoneModal(false)}
        title="Change Mobile Number"
        description={
          phoneStep === 'phone'
            ? 'Enter your new 10-digit Indian mobile number. We will send an SMS verification OTP.'
            : `Enter the 6-digit SMS OTP sent to +91 ${newPhone}`
        }
      >
        {phoneStep === 'phone' ? (
          <View>
            <Text style={styles.inputLabel}>New 10-Digit Mobile Number</Text>
            <View style={styles.phoneInputRow}>
              <Text style={styles.countryCode}>+91</Text>
              <TextInput
                style={styles.phoneTextInput}
                value={newPhone}
                onChangeText={(val) => setNewPhone(val.replace(/\D/g, '').slice(0, 10))}
                placeholder="Enter 10-digit number"
                keyboardType="phone-pad"
                maxLength={10}
                placeholderTextColor={Palette.textSubtle}
                autoFocus
              />
            </View>
            {fieldErrors.phoneModalError ? (
              <Text style={styles.fieldError}>{fieldErrors.phoneModalError}</Text>
            ) : null}

            <View style={{ flexDirection: 'row', gap: Spacing[2], marginTop: Spacing[4] }}>
              <View style={{ flex: 1 }}>
                <Button title="Cancel" variant="secondary" onPress={() => setShowPhoneModal(false)} fullWidth />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Send SMS OTP"
                  variant="primary"
                  loading={sendingPhoneOtp}
                  disabled={newPhone.length !== 10}
                  onPress={handleSendPhoneOtp}
                  fullWidth
                />
              </View>
            </View>
          </View>
        ) : (
          <View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.inputLabel}>6-Digit SMS OTP</Text>
              <TouchableOpacity
                style={styles.inlineLinkBtn}
                onPress={() => setPhoneStep('phone')}
                accessibilityRole="button"
              >
                <Text style={styles.inlineLinkText}>Change</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.otpInput}
              value={phoneOtp}
              onChangeText={(val) => setPhoneOtp(val.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              keyboardType="numeric"
              maxLength={6}
              placeholderTextColor={Palette.textSubtle}
              autoFocus
            />
            {fieldErrors.phoneModalError ? (
              <Text style={styles.fieldError}>{fieldErrors.phoneModalError}</Text>
            ) : null}

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing[2], alignItems: 'center' }}>
              <Text style={{ fontFamily: FontFamily, fontSize: FontSize.xs, color: Palette.textMuted }}>
                Sent to +91 {newPhone}
              </Text>
              {resendTimer > 0 ? (
                <Text style={{ fontFamily: FontFamily, fontSize: FontSize.xs, color: Palette.textSubtle }}>
                  Resend in {resendTimer}s
                </Text>
              ) : (
                <TouchableOpacity onPress={handleSendPhoneOtp} disabled={sendingPhoneOtp}>
                  <Text style={styles.inlineLinkText}>Resend OTP</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: Spacing[2], marginTop: Spacing[4] }}>
              <View style={{ flex: 1 }}>
                <Button title="Back" variant="secondary" onPress={() => setPhoneStep('phone')} fullWidth />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Verify & Update"
                  variant="primary"
                  loading={verifyingPhoneOtp}
                  disabled={phoneOtp.length < 4}
                  onPress={handleVerifyPhoneOtp}
                  fullWidth
                />
              </View>
            </View>
          </View>
        )}
      </Modal>

      <ConfirmDialog
        open={logoutAllConfirmOpen}
        onClose={() => setLogoutAllConfirmOpen(false)}
        onConfirm={async () => {
          setLogoutAllConfirmOpen(false);
          try {
            await api.post('/auth/logout-all');
          } catch (_) {}
          await logout();
        }}
        title="Sign Out of All Devices"
        message="This will end all active sessions across all your devices. You will need to sign in again with your mobile number and OTP."
        confirmLabel="Sign Out All"
        confirmVariant="danger"
      />

      <ConfirmDialog
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={async () => {
          setLogoutConfirmOpen(false);
          await logout();
        }}
        title="Sign Out"
        message="Are you sure you want to log out from Vitlojas?"
        confirmLabel="Sign Out"
        confirmVariant="danger"
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    flex: 1,
  },
  backBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  notifBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Spacing[4],
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    marginBottom: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing[3],
  },
  avatarWrapper: {
    position: 'relative',
    width: 76,
    height: 76,
  },
  avatarImg: {
    width: 76,
    height: 76,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Palette.primary,
  },
  avatarFallback: {
    width: 76,
    height: 76,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Palette.primary,
  },
  avatarInitials: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.primary,
  },
  changePhotoBtn: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: Palette.primary,
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Palette.surface,
  },
  profileName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  profilePhone: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.primary,
    fontWeight: '700',
    marginTop: 2,
  },
  profileEmail: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  roleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    marginTop: Spacing[2],
    flexWrap: 'wrap',
  },
  patientRoleBadge: {
    backgroundColor: Palette.brandObsidian,
    paddingHorizontal: Spacing[2],
    paddingVertical: 2,
    borderRadius: Radius.xs,
  },
  patientRoleBadgeText: {
    fontFamily: FontFamily,
    fontSize: 10,
    fontWeight: '800',
    color: Palette.brandNeon,
    letterSpacing: 0.5,
  },
  carePulseIdCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.md,
    padding: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  carePulseIdLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  carePulseIdIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  carePulseIdLabel: {
    fontFamily: FontFamily,
    fontSize: 10,
    fontWeight: '700',
    color: Palette.textMuted,
    letterSpacing: 0.5,
  },
  carePulseIdValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Palette.text,
  },
  carePulseCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surface,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  carePulseCopyText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    marginBottom: Spacing[1],
  },
  cardTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  cardSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginBottom: Spacing[3],
    lineHeight: 18,
  },
  inputLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.textSecondary,
    marginTop: Spacing[3],
    marginBottom: Spacing[1],
  },
  input: {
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
  inputError: {
    borderColor: Palette.danger,
  },
  fieldError: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    marginTop: Spacing[1],
  },
  inlineLinkBtn: {
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    paddingHorizontal: Spacing[1],
  },
  inlineLinkText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.primary,
    fontWeight: '700',
  },
  readOnlyInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
  },
  readOnlyText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.textSecondary,
    flex: 1,
    fontWeight: '600',
  },
  genderRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginTop: Spacing[1],
  },
  genderChip: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  genderChipSelected: {
    backgroundColor: Palette.primaryLight,
    borderColor: Palette.primary,
  },
  genderChipText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textSecondary,
  },
  genderChipTextSelected: {
    color: Palette.primary,
  },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    minHeight: TouchTarget.minHeight,
    paddingVertical: Spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  shortcutIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  shortcutSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    overflow: 'hidden',
  },
  countryCode: {
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[3],
    fontFamily: FontFamily,
    fontWeight: '700',
    color: Palette.textSecondary,
    backgroundColor: Palette.border,
    fontSize: FontSize.base,
  },
  phoneTextInput: {
    flex: 1,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '600',
    color: Palette.text,
  },
  otpInput: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    paddingVertical: Spacing[3],
    textAlign: 'center',
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    letterSpacing: 8,
    backgroundColor: Palette.surfaceSubtle,
    color: Palette.text,
    marginTop: Spacing[2],
  },
});
