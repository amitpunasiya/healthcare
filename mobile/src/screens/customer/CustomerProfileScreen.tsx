import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
  RefreshControl,
  Platform,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api, {
  uploadDocument,
  getSavedServerTarget,
  saveServerTarget,
  resetServerTargetToDefault,
  testServerConnection,
  getAutoDetectedHost,
} from '../../api/client';
import { VitlojasLogo } from '../../components/common/VitlojasLogo';

export const CustomerProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, refreshUser, logout } = useAuth();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState('UNDISCLOSED');
  const [dob, setDob] = useState('');
  const [photo, setPhoto] = useState('');
  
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

  // Resend timer countdown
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

    // Emergency Contact
    const ec = p.emergencyContactDetails || {};
    setEmergencyName(ec.name || '');
    setEmergencyRelationship(ec.relationship || 'Family');
    setEmergencyPhone(ec.phone || p.emergencyContact || '');

    // Addresses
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
    } catch (_) {}
    finally {
      setRefreshing(false);
    }
  };

  const handleCopyVitlojasId = async (idToCopy?: string) => {
    if (!idToCopy) return;
    try {
      await Clipboard.setStringAsync(idToCopy);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
      Alert.alert('Vitlojas ID Copied', `Copied ${idToCopy} to clipboard!`);
    } catch (_) {
      Alert.alert('Vitlojas ID', idToCopy);
    }
  };

  const uploadAndUpdatePhoto = async (asset: ImagePicker.ImagePickerAsset) => {
    setUpdatingPhoto(true);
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
        Alert.alert('Success', 'Profile photo updated successfully!');
      } else {
        Alert.alert('Upload Error', uploadRes.message || 'Failed to upload photo.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update photo.');
    } finally {
      setUpdatingPhoto(false);
    }
  };

  const handleChoosePhoto = () => {
    Alert.alert(
      'Update Profile Photo',
      'Choose a method to update your profile photo:',
      [
        {
          text: 'Take Photo',
          onPress: async () => {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (perm.status !== 'granted') {
              Alert.alert('Permission Denied', 'Camera permission is required.');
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
          },
        },
        {
          text: 'Choose from Gallery',
          onPress: async () => {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (perm.status !== 'granted') {
              Alert.alert('Permission Denied', 'Photo library permission is required.');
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
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleSaveProfile = async () => {
    if (!fullName.trim()) {
      Alert.alert('Required', 'Please enter your full name.');
      return;
    }

    if (emergencyPhone.trim() && !/^[6-9]\d{9}$/.test(emergencyPhone.replace(/\D/g, '').slice(-10))) {
      Alert.alert('Invalid Number', 'Please enter a valid 10-digit Indian mobile number for emergency contact.');
      return;
    }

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
        Alert.alert('Profile Saved', 'Your customer profile has been updated successfully!');
        if (refreshUser) await refreshUser();
      } else {
        Alert.alert('Error', res.data?.message || 'Failed to save profile.');
      }
    } catch (err: any) {
      Alert.alert('Save Failed', err.response?.data?.message || err.message || 'Unable to save profile.');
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
      Alert.alert('Invalid Number', 'Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (cleaned === user?.phone) {
      Alert.alert('Same Number', 'New number cannot be the same as your current registered number.');
      return;
    }

    setSendingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/send-otp', { newPhone: cleaned });
      if (res.data?.success) {
        setPhoneStep('otp');
        setResendTimer(60);
        Alert.alert('OTP Sent', res.data.message || `Verification OTP sent to +91 ${cleaned}`);
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to send OTP.');
    } finally {
      setSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const cleaned = newPhone.replace(/\D/g, '').slice(-10);
    if (!phoneOtp || phoneOtp.trim().length < 4) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit verification code received on SMS.');
      return;
    }

    setVerifyingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/verify-otp', {
        newPhone: cleaned,
        otp: phoneOtp.trim(),
      });
      if (res.data?.success) {
        Alert.alert('Success', 'Registered mobile number updated successfully!');
        if (refreshUser) await refreshUser();
        setShowPhoneModal(false);
        setPhoneStep('phone');
        setNewPhone('');
        setPhoneOtp('');
      }
    } catch (err: any) {
      Alert.alert('Verification Failed', err.response?.data?.message || 'Invalid or expired OTP.');
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  const handleLogoutAllDevices = () => {
    Alert.alert(
      'Sign Out of All Devices',
      'Are you sure you want to log out from all active customer sessions across all devices? You will need to log in again using your registered mobile number and OTP.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out All Devices',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post('/auth/logout-all');
            } catch (_) {}
            await logout();
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out from Vitlojas?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>My Customer Profile</Text>
            <Text style={styles.headerSub}>Manage your patient account & doorstep address</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.notifBtn}
          onPress={() => navigation.navigate('Notifications')}
        >
          <Ionicons name="notifications-outline" size={22} color={Colors.textMain} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Avatar & Header Card */}
        <View style={styles.card}>
          <View style={styles.avatarRow}>
            <View style={styles.avatarWrapper}>
              {photo ? (
                <Image source={{ uri: photo }} style={styles.avatarImg} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>
                    {(fullName || user?.fullName || 'C').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              <TouchableOpacity
                style={styles.changePhotoBtn}
                onPress={handleChoosePhoto}
                disabled={updatingPhoto}
              >
                {updatingPhoto ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons name="camera" size={14} color="#ffffff" />
                )}
              </TouchableOpacity>
            </View>

            <View style={{ flex: 1, marginLeft: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {fullName || user?.fullName || 'Valued Patient'}
                </Text>
                <Ionicons name="checkmark-circle" size={18} color="#16a34a" />
              </View>
              <Text style={styles.profilePhone}>{user?.phone || 'Phone not set'}</Text>
              <Text style={styles.profileEmail}>{user?.email || 'Vitlojas Patient'}</Text>

              <View style={styles.roleBadgeRow}>
                <View style={styles.patientRoleBadge}>
                  <Text style={styles.patientRoleBadgeText}>PATIENT ACCOUNT</Text>
                </View>
                <View style={styles.memberSinceBadge}>
                  <Text style={styles.memberSinceBadgeText}>Member since {memberSinceFormatted}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Vitlojas Customer ID Card with Copy Button */}
          <View style={styles.carePulseIdCard}>
            <View style={styles.carePulseIdLeft}>
              <View style={styles.carePulseIdIcon}>
                <Ionicons name="finger-print" size={18} color={Colors.primary} />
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
              >
                <Ionicons
                  name={copiedId ? 'checkmark-circle' : 'copy-outline'}
                  size={15}
                  color={copiedId ? '#16a34a' : Colors.primary}
                />
                <Text style={[styles.carePulseCopyText, copiedId && { color: '#16a34a' }]}>
                  {copiedId ? 'Copied' : 'Copy ID'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Section 1: Personal Details */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="person-outline" size={20} color={Colors.primary} />
            <Text style={styles.cardTitle}>Personal Information</Text>
          </View>

          <Text style={styles.inputLabel}>Full Name *</Text>
          <TextInput
            style={styles.input}
            value={fullName}
            onChangeText={setFullName}
            placeholder="Enter your full name"
            placeholderTextColor="#94a3b8"
          />

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.inputLabel}>Registered Mobile Number</Text>
            <TouchableOpacity
              onPress={() => {
                setShowPhoneModal(true);
                setPhoneStep('phone');
                setNewPhone('');
                setPhoneOtp('');
              }}
            >
              <Text style={{ fontSize: 12, color: Colors.primary, fontWeight: '700', marginBottom: 6 }}>
                Change Number
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.readOnlyInput}>
            <Ionicons name="call" size={16} color="#64748b" />
            <Text style={styles.readOnlyText}>{user?.phone || 'Not verified'}</Text>
            <View style={styles.verifiedTag}>
              <Text style={styles.verifiedTagText}>✓ Verified OTP</Text>
            </View>
          </View>

          <Text style={styles.inputLabel}>Email Address</Text>
          <View style={styles.readOnlyInput}>
            <Ionicons name="mail" size={16} color="#64748b" />
            <Text style={styles.readOnlyText}>{user?.email || 'patient@vitlojas.com'}</Text>
          </View>

          <Text style={styles.inputLabel}>Gender</Text>
          <View style={styles.genderRow}>
            {[
              { id: 'MALE', label: 'Male 👨' },
              { id: 'FEMALE', label: 'Female 👩' },
              { id: 'OTHER', label: 'Other' },
            ].map((g) => {
              const isSel = gender === g.id;
              return (
                <TouchableOpacity
                  key={g.id}
                  style={[styles.genderChip, isSel && styles.genderChipSelected]}
                  onPress={() => setGender(g.id)}
                  activeOpacity={0.75}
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
            placeholderTextColor="#94a3b8"
          />
        </View>

        {/* Section 2: Doorstep Address (Indore) */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="home-outline" size={20} color={Colors.primary} />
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
            placeholderTextColor="#94a3b8"
          />

          <Text style={styles.inputLabel}>Street / Colony / Area *</Text>
          <TextInput
            style={styles.input}
            value={street}
            onChangeText={setStreet}
            placeholder="e.g. Vijay Nagar, Scheme 54"
            placeholderTextColor="#94a3b8"
          />

          <Text style={styles.inputLabel}>Landmark (Optional)</Text>
          <TextInput
            style={styles.input}
            value={landmark}
            onChangeText={setLandmark}
            placeholder="e.g. Near C21 Mall"
            placeholderTextColor="#94a3b8"
          />

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>City</Text>
              <TextInput
                style={[styles.input, { backgroundColor: '#f8fafc', color: '#475569' }]}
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
                placeholderTextColor="#94a3b8"
              />
            </View>
          </View>
        </View>

        {/* Section 3: Emergency Contact */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="heart-half-outline" size={20} color="#dc2626" />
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
            placeholder="e.g. Rajesh Dogaya"
            placeholderTextColor="#94a3b8"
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
            style={styles.input}
            value={emergencyPhone}
            onChangeText={setEmergencyPhone}
            placeholder="e.g. 9826012345"
            keyboardType="phone-pad"
            maxLength={10}
            placeholderTextColor="#94a3b8"
          />
        </View>

        {/* Save Changes CTA Button */}
        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSaveProfile}
          disabled={saving}
          activeOpacity={0.8}
        >
          {saving ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <Ionicons name="checkmark-done" size={20} color="#ffffff" />
              <Text style={styles.saveBtnText}>Save Profile Changes</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Section 4: Customer Shortcuts & Settings */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account & Support</Text>

          <TouchableOpacity
            style={styles.shortcutRow}
            onPress={() => navigation.navigate('HelpCenter')}
            activeOpacity={0.7}
          >
            <View style={[styles.shortcutIcon, { backgroundColor: '#eff6ff' }]}>
              <Ionicons name="help-buoy-outline" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shortcutTitle}>Help Center & Support</Text>
              <Text style={styles.shortcutSub}>24x7 resolution, FAQs and support tickets</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shortcutRow}
            onPress={() => navigation.navigate('ShareInvite')}
            activeOpacity={0.7}
          >
            <View style={[styles.shortcutIcon, { backgroundColor: '#f0fdf4' }]}>
              <Ionicons name="gift-outline" size={20} color="#16a34a" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shortcutTitle}>Share & Invite</Text>
              <Text style={styles.shortcutSub}>Share Vitlojas with family and friends</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shortcutRow}
            onPress={() => setShowServerModal(true)}
            activeOpacity={0.7}
          >
            <View style={[styles.shortcutIcon, { backgroundColor: '#f8fafc' }]}>
              <Ionicons name="server-outline" size={20} color="#64748b" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shortcutTitle}>Server Connection Settings</Text>
              <Text style={styles.shortcutSub}>LAN IP & auto-failover connection diagnostic</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shortcutRow}
            onPress={handleLogoutAllDevices}
            activeOpacity={0.7}
          >
            <View style={[styles.shortcutIcon, { backgroundColor: '#fee2e2' }]}>
              <Ionicons name="phone-portrait-outline" size={20} color="#dc2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.shortcutTitle, { color: '#dc2626' }]}>Sign Out of All Devices</Text>
              <Text style={styles.shortcutSub}>Revoke active sessions across all devices</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#fca5a5" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.shortcutRow, { borderBottomWidth: 0 }]}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <View style={[styles.shortcutIcon, { backgroundColor: '#fef2f2' }]}>
              <Ionicons name="log-out-outline" size={20} color="#dc2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.shortcutTitle, { color: '#dc2626' }]}>Sign Out</Text>
              <Text style={styles.shortcutSub}>Log out of your customer account</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* LAN Server IP Modal */}
      <Modal visible={showServerModal} transparent animationType="slide" onRequestClose={() => setShowServerModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Server Diagnostic</Text>
              <TouchableOpacity onPress={() => setShowServerModal(false)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>
              Current Target: http://{serverTarget}:5000/api/v1
            </Text>
            <TextInput
              style={styles.input}
              value={serverTarget}
              onChangeText={setServerTarget}
              placeholder="e.g. 192.168.1.5"
            />
            <TouchableOpacity
              style={[styles.saveBtn, { marginTop: 8 }]}
              onPress={async () => {
                setTestingConnection(true);
                const res = await testServerConnection(serverTarget);
                setTestResult(res);
                setTestingConnection(false);
              }}
            >
              {testingConnection ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Test Connection</Text>}
            </TouchableOpacity>
            {testResult ? (
              <Text style={{ marginTop: 10, fontSize: 13, color: testResult.ok ? '#16a34a' : '#dc2626', fontWeight: '700' }}>
                {testResult.ok ? '✓ Connected to Vitlojas API Server' : `✗ Failed: ${testResult.message}`}
              </Text>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Change Registered Mobile Number Modal */}
      <Modal
        visible={showPhoneModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPhoneModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="phone-portrait" size={20} color={Colors.primary} />
                <Text style={styles.modalTitle}>Change Mobile Number</Text>
              </View>
              <TouchableOpacity onPress={() => setShowPhoneModal(false)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 12, lineHeight: 18 }}>
              {phoneStep === 'phone'
                ? 'Enter your new 10-digit Indian mobile number. We will send an SMS verification OTP.'
                : `Enter the 6-digit SMS OTP sent to +91 ${newPhone}`}
            </Text>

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
                    placeholderTextColor="#94a3b8"
                    autoFocus
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <TouchableOpacity
                    style={[styles.modalBtn, { backgroundColor: '#f1f5f9' }]}
                    onPress={() => setShowPhoneModal(false)}
                  >
                    <Text style={[styles.modalBtnText, { color: '#475569' }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.modalBtn,
                      { backgroundColor: newPhone.length === 10 ? Colors.primary : '#cbd5e1' },
                    ]}
                    onPress={handleSendPhoneOtp}
                    disabled={sendingPhoneOtp || newPhone.length !== 10}
                  >
                    <Text style={[styles.modalBtnText, { color: '#ffffff' }]}>
                      {sendingPhoneOtp ? 'Sending...' : 'Send SMS OTP'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.inputLabel}>6-Digit SMS OTP</Text>
                  <TouchableOpacity onPress={() => setPhoneStep('phone')}>
                    <Text style={{ fontSize: 12, color: Colors.primary, fontWeight: '700' }}>Change</Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={styles.otpInput}
                  value={phoneOtp}
                  onChangeText={(val) => setPhoneOtp(val.replace(/\D/g, '').slice(0, 6))}
                  placeholder="• • • • • •"
                  keyboardType="numeric"
                  maxLength={6}
                  placeholderTextColor="#94a3b8"
                  autoFocus
                />

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={{ fontSize: 11, color: '#64748b' }}>Sent to +91 {newPhone}</Text>
                  {resendTimer > 0 ? (
                    <Text style={{ fontSize: 11, color: '#94a3b8' }}>Resend in {resendTimer}s</Text>
                  ) : (
                    <TouchableOpacity onPress={handleSendPhoneOtp} disabled={sendingPhoneOtp}>
                      <Text style={{ fontSize: 11, color: Colors.primary, fontWeight: '700' }}>Resend OTP</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <TouchableOpacity
                    style={[styles.modalBtn, { backgroundColor: '#f1f5f9' }]}
                    onPress={() => setPhoneStep('phone')}
                  >
                    <Text style={[styles.modalBtnText, { color: '#475569' }]}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.modalBtn,
                      { backgroundColor: phoneOtp.length >= 4 ? Colors.primary : '#cbd5e1' },
                    ]}
                    onPress={handleVerifyPhoneOtp}
                    disabled={verifyingPhoneOtp || phoneOtp.length < 4}
                  >
                    <Text style={[styles.modalBtnText, { color: '#ffffff' }]}>
                      {verifyingPhoneOtp ? 'Verifying...' : 'Verify & Update'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : 24,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  notifBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  avatarWrapper: {
    position: 'relative',
    width: 76,
    height: 76,
  },
  avatarImg: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    borderColor: '#0284c7',
  },
  avatarFallback: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#0284c7',
  },
  avatarInitials: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0284c7',
  },
  changePhotoBtn: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: Colors.primary,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
    elevation: 3,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  profilePhone: {
    fontSize: 13,
    color: '#0284c7',
    fontWeight: '700',
    marginTop: 2,
  },
  profileEmail: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
  },
  roleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  patientRoleBadge: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  patientRoleBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#eff76e',
    letterSpacing: 0.5,
  },
  memberSinceBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  memberSinceBadgeText: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
  },
  carePulseIdCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  carePulseIdLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  carePulseIdIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  carePulseIdLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  carePulseIdValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  carePulseCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  carePulseCopyText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  cardSub: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 12,
    lineHeight: 16,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 10,
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  readOnlyInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  readOnlyText: {
    fontSize: 14,
    color: '#475569',
    flex: 1,
    fontWeight: '600',
  },
  verifiedTag: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  verifiedTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803d',
  },
  genderRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  genderChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  genderChipSelected: {
    backgroundColor: '#e0f2fe',
    borderColor: '#0284c7',
  },
  genderChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  genderChipTextSelected: {
    color: '#0284c7',
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 4,
    marginBottom: 16,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  shortcutIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  shortcutSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    overflow: 'hidden',
  },
  countryCode: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontWeight: '700',
    color: '#64748b',
    backgroundColor: '#f1f5f9',
    fontSize: 14,
  },
  phoneTextInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
  },
  otpInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingVertical: 12,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 8,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    marginTop: 6,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
