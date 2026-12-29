import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Modal,
  TextInput,
  Alert,
  RefreshControl,
  Switch,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { ProviderHeader } from '../../components/provider/ProviderHeader';
import api, { uploadDocument } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

export const ProviderProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [profileData, setProfileData] = useState<any>(null);
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyCarePulseId = async (idToCopy?: string) => {
    if (!idToCopy) return;
    try {
      await Clipboard.setStringAsync(idToCopy);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
      Alert.alert('Vitlojas ID Copied', `Copied ${idToCopy} to clipboard! Share this ID with Vitlojas support.`);
    } catch (e) {
      Alert.alert('Vitlojas ID', idToCopy);
    }
  };

  // Edit Modal State
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    bio: '',
    chargesPerSession: '',
    homeVisitAvailable: true,
    clinicVisitAvailable: false,
    address: '',
    houseNumber: '',
    buildingName: '',
    street: '',
    landmark: '',
    city: '',
    district: '',
    state: '',
    pincode: '',
    gender: 'UNDISCLOSED',
  });

  // Document Viewer Modal State
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null);
  const [docModalVisible, setDocModalVisible] = useState(false);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);

  const uploadAndUpdatePhoto = async (asset: ImagePicker.ImagePickerAsset) => {
    setUpdatingPhoto(true);
    try {
      const extension = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
      const cleanExt = ['jpg', 'jpeg', 'png', 'webp'].includes(extension) ? extension : 'jpg';
      const mimeType = asset.mimeType || `image/${cleanExt === 'jpg' ? 'jpeg' : cleanExt}`;
      const fileName = asset.fileName || `provider_photo_${Date.now()}.${cleanExt}`;

      const uploadRes = await uploadDocument(asset.uri, fileName, mimeType, 'PROFILE_PHOTO');
      if (uploadRes.success && uploadRes.document?.docId) {
        const updateRes = await api.put('/provider/profile', {
          profilePhotoDocId: uploadRes.document.docId,
        });
        if (updateRes.data.success) {
          Alert.alert('Success', 'Profile photo updated successfully!');
          fetchProfile();
          if (refreshUser) refreshUser();
        } else {
          Alert.alert('Error', updateRes.data.message || 'Failed to update profile photo.');
        }
      } else {
        Alert.alert('Upload Error', uploadRes.message || 'Failed to upload photo.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update photo.');
    } finally {
      setUpdatingPhoto(false);
    }
  };

  const handleUpdatePhoto = () => {
    Alert.alert(
      'Update Profile Photo',
      'Choose an option to update your specialist profile picture:',
      [
        {
          text: 'Take Selfie',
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
              cameraType: ImagePicker.CameraType.front,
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

  const fetchProfile = useCallback(async () => {
    try {
      const res = await api.get('/provider/profile');
      if (res.data?.success) {
        setProfileData(res.data);
        const p = res.data.profile;
        const u = res.data.user;
        setEditForm({
          fullName: p?.fullName || '',
          phone: u?.phone || '',
          bio: p?.bio || '',
          chargesPerSession: p?.chargesPerSession ? String(p.chargesPerSession) : '500',
          homeVisitAvailable: Boolean(p?.homeVisitAvailable ?? true),
          clinicVisitAvailable: Boolean(p?.clinicVisitAvailable ?? false),
          address: p?.address || '',
          houseNumber: p?.houseNumber || '',
          buildingName: p?.buildingName || '',
          street: p?.street || '',
          landmark: p?.landmark || '',
          city: p?.city || '',
          district: p?.district || '',
          state: p?.state || '',
          pincode: p?.pincode || '',
          gender: p?.gender || 'UNDISCLOSED',
        });
      }
    } catch (err: any) {
      console.log('Failed to fetch provider profile:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchProfile();
  };

  const handleSaveProfile = async () => {
    if (!editForm.fullName.trim()) {
      Alert.alert('Validation Error', 'Full Name is required.');
      return;
    }

    setSavingEdit(true);
    try {
      const payload = {
        fullName: editForm.fullName.trim(),
        bio: editForm.bio.trim(),
        chargesPerSession: Number(editForm.chargesPerSession) || 500,
        homeVisitAvailable: editForm.homeVisitAvailable,
        clinicVisitAvailable: editForm.clinicVisitAvailable,
        address: editForm.address.trim() || [editForm.houseNumber, editForm.buildingName, editForm.street].filter(Boolean).join(', '),
        houseNumber: editForm.houseNumber.trim(),
        buildingName: editForm.buildingName.trim(),
        street: editForm.street.trim(),
        landmark: editForm.landmark.trim(),
        city: editForm.city.trim(),
        district: editForm.district.trim(),
        state: editForm.state.trim(),
        pincode: editForm.pincode.trim(),
        gender: editForm.gender,
      };

      const res = await api.patch('/provider/profile', payload);
      if (res.data?.success) {
        Alert.alert('Success', 'Profile updated successfully!');
        setEditModalVisible(false);
        fetchProfile();
        refreshUser();
      } else {
        throw new Error(res.data?.message || 'Failed to update profile');
      }
    } catch (err: any) {
      Alert.alert('Update Failed', err.response?.data?.message || err.message || 'Unable to update profile');
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading Profile...</Text>
      </View>
    );
  }

  const p = profileData?.profile || {};
  const u = profileData?.user || user || {};
  const docs = profileData?.documents || [];
  const verificationStatus = u.verificationStatus || 'PENDING_VERIFICATION';
  const isVerified = verificationStatus === 'VERIFIED';
  const isRejected = verificationStatus === 'REJECTED';

  return (
    <View style={styles.container}>
      <ProviderHeader
        title="My Profile"
        subtitle="Manage Account & Credentials"
        navigation={navigation}
        showBack={true}
        currentRoute="ProviderProfile"
        onRefreshTrigger={fetchProfile}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
      >
        {/* Verification Status Banner */}
        <View
          style={[
            styles.bannerBox,
            isVerified ? styles.bannerVerified : isRejected ? styles.bannerRejected : styles.bannerPending,
          ]}
        >
          <Ionicons
            name={isVerified ? 'shield-checkmark' : isRejected ? 'close-circle' : 'time'}
            size={24}
            color={isVerified ? '#065f46' : isRejected ? '#991b1b' : '#92400e'}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.bannerTitle,
                { color: isVerified ? '#065f46' : isRejected ? '#991b1b' : '#92400e' },
              ]}
            >
              {isVerified
                ? 'Verified Healthcare Specialist'
                : isRejected
                ? 'Profile Rejected'
                : 'Verification Under Review'}
            </Text>
            <Text
              style={[
                styles.bannerSub,
                { color: isVerified ? '#047857' : isRejected ? '#b91c1c' : '#b45309' },
              ]}
            >
              {isVerified
                ? 'Your credentials have been authenticated by Vitlojas Compliance.'
                : isRejected
                ? u.rejectionReason || 'Please review your uploaded documents or contact support.'
                : 'Our clinical compliance team is reviewing your uploaded documents.'}
            </Text>
          </View>
        </View>

        {/* Profile Header Card */}
        <View style={styles.card}>
          <View style={styles.profileHeaderRow}>
            <View style={styles.avatarWrapper}>
              {getProviderPhotoUrl(p.photo) ? (
                <Image source={{ uri: getProviderPhotoUrl(p.photo)! }} style={styles.avatarImg} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarText}>{(p.fullName || 'P').charAt(0).toUpperCase()}</Text>
                </View>
              )}
              {isVerified && (
                <View style={styles.badgeCheck}>
                  <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
                </View>
              )}
              <TouchableOpacity
                style={styles.changePhotoBtn}
                onPress={handleUpdatePhoto}
                disabled={updatingPhoto}
              >
                {updatingPhoto ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons name="camera" size={13} color="#ffffff" />
                )}
              </TouchableOpacity>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.fullName}>{p.fullName || 'Healthcare Provider'}</Text>
              <Text style={styles.categoryTitle}>{p.category?.name || p.qualification || 'Specialist'}</Text>
              <View style={styles.chargesRow}>
                <Ionicons name="cash-outline" size={14} color={Colors.primary} />
                <Text style={styles.chargesText}>₹{p.chargesPerSession || 500} / session</Text>
              </View>
            </View>
          </View>

          {/* Vitlojas ID with Copy Button */}
          <View style={styles.carePulseIdCard}>
            <View style={styles.carePulseIdLeft}>
              <View style={styles.carePulseIdIcon}>
                <Ionicons name="finger-print" size={18} color={Colors.primary} />
              </View>
              <View>
                <Text style={styles.carePulseIdLabel}>VITLOJAS ID</Text>
                <Text style={styles.carePulseIdValue}>{u.carePulseId || user?.carePulseId || 'CP-PRV-XXXXXX'}</Text>
              </View>
            </View>
            {(u.carePulseId || user?.carePulseId) ? (
              <TouchableOpacity
                style={styles.carePulseCopyBtn}
                onPress={() => handleCopyCarePulseId(u.carePulseId || user?.carePulseId)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={copiedId ? 'checkmark-circle' : 'copy-outline'}
                  size={15}
                  color={copiedId ? '#16a34a' : Colors.primary}
                />
                <Text style={[styles.carePulseCopyText, copiedId && { color: '#16a34a' }]}>
                  {copiedId ? 'Copied' : 'Copy'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Quick Edit Profile Button */}
          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => setEditModalVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="create-outline" size={16} color={Colors.primary} />
            <Text style={styles.editBtnText}>Edit Profile</Text>
          </TouchableOpacity>
        </View>

        {/* Section 1: Personal Information */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="person-circle-outline" size={20} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Personal Information</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Full Name</Text>
            <Text style={styles.infoValue}>{p.fullName || 'Not provided'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email Address</Text>
            <Text style={styles.infoValue}>{u.email || 'Not provided'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Phone Number</Text>
            <Text style={styles.infoValue}>{u.phone || 'Not provided'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Date of Birth</Text>
            <Text style={styles.infoValue}>{u.dateOfBirth ? new Date(u.dateOfBirth).toLocaleDateString() : 'N/A'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Gender</Text>
            <Text style={styles.infoValue}>{u.gender || 'Not specified'}</Text>
          </View>
        </View>

        {/* Section 2: Professional Information */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="school-outline" size={20} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Professional Information</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Service Category</Text>
            <Text style={styles.infoValue}>{p.category?.name || 'Healthcare'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Qualification</Text>
            <Text style={styles.infoValue}>{p.qualification || 'Not provided'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Experience</Text>
            <Text style={styles.infoValue}>{p.experienceYears ? `${p.experienceYears} Years` : 'Fresher'}</Text>
          </View>

          {p.education?.collegeName ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>College / Institute</Text>
              <Text style={styles.infoValue}>{p.education.collegeName}</Text>
            </View>
          ) : null}

          {p.education?.studentIdNumber ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Student / Roll ID</Text>
              <Text style={styles.infoValue}>{p.education.studentIdNumber}</Text>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Home Visit</Text>
            <Text style={[styles.infoValue, { color: p.homeVisitAvailable ? Colors.success : Colors.textMuted }]}>
              {p.homeVisitAvailable ? 'Available' : 'Disabled'}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Clinic Visit</Text>
            <Text style={[styles.infoValue, { color: p.clinicVisitAvailable ? Colors.success : Colors.textMuted }]}>
              {p.clinicVisitAvailable ? 'Available' : 'Disabled'}
            </Text>
          </View>

          {p.bio ? (
            <View style={{ marginTop: 10 }}>
              <Text style={styles.infoLabel}>Bio & Specialization</Text>
              <Text style={styles.bioText}>{p.bio}</Text>
            </View>
          ) : null}
        </View>

        {/* Section 3: Address Information */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="location-outline" size={20} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Address Information</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Complete Address</Text>
            <Text style={[styles.infoValue, { flex: 1, textAlign: 'right' }]}>
              {[p.houseNumber, p.buildingName, p.street || p.address, p.landmark, p.city, p.district, p.state, p.pincode]
                .filter(Boolean)
                .join(', ') || 'Not provided'}
            </Text>
          </View>

          {p.houseNumber ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>House / Flat</Text>
              <Text style={styles.infoValue}>{p.houseNumber}</Text>
            </View>
          ) : null}

          {p.buildingName ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Building / Apt</Text>
              <Text style={styles.infoValue}>{p.buildingName}</Text>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Street / Area</Text>
            <Text style={styles.infoValue}>{p.street || p.address || 'Not specified'}</Text>
          </View>

          {p.landmark ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Landmark</Text>
              <Text style={styles.infoValue}>{p.landmark}</Text>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>City</Text>
            <Text style={styles.infoValue}>{p.city || 'Not specified'}</Text>
          </View>

          {p.district ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>District</Text>
              <Text style={styles.infoValue}>{p.district}</Text>
            </View>
          ) : null}

          {p.state ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>State</Text>
              <Text style={styles.infoValue}>{p.state}</Text>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Pincode</Text>
            <Text style={styles.infoValue}>{p.pincode || 'Not specified'}</Text>
          </View>
        </View>

        {/* Section 4: Submitted Documents & Government Verification */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="document-text-outline" size={20} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Submitted Documents & ID Proof</Text>
          </View>

          {/* Masked Aadhaar / PAN summary */}
          <View style={styles.idProofRow}>
            <View style={styles.idCardBox}>
              <Ionicons name="card-outline" size={16} color={Colors.primary} />
              <Text style={styles.idLabel}>Aadhaar Card</Text>
              <Text style={styles.idMasked}>{profileData?.maskedAadhaar || 'Not Uploaded'}</Text>
              <View style={styles.lockBadge}>
                <Ionicons name="lock-closed" size={10} color="#059669" />
                <Text style={styles.lockText}>Masked & Encrypted</Text>
              </View>
            </View>

            <View style={styles.idCardBox}>
              <Ionicons name="business-outline" size={16} color={Colors.primary} />
              <Text style={styles.idLabel}>PAN Card</Text>
              <Text style={styles.idMasked}>{profileData?.maskedPan || 'Not Uploaded'}</Text>
              <View style={styles.lockBadge}>
                <Ionicons name="lock-closed" size={10} color="#059669" />
                <Text style={styles.lockText}>Masked & Encrypted</Text>
              </View>
            </View>
          </View>

          {/* List of uploaded documents */}
          {docs.length === 0 ? (
            <View style={styles.emptyDocBox}>
              <Ionicons name="file-tray-outline" size={32} color={Colors.textLight} />
              <Text style={styles.emptyDocText}>No documents uploaded yet.</Text>
            </View>
          ) : (
            docs.map((doc: any) => {
              const docStatus = doc.status || 'UNDER_REVIEW';
              const isDocVerified = docStatus === 'VERIFIED';
              return (
                <View key={doc._id} style={styles.docItem}>
                  <View style={styles.docIconBox}>
                    <Ionicons
                      name={doc.mimeType?.includes('pdf') ? 'document-text' : 'image'}
                      size={20}
                      color={Colors.primary}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.docName} numberOfLines={1}>
                      {doc.documentType?.replace(/_/g, ' ') || doc.originalName}
                    </Text>
                    <Text style={styles.docSub}>
                      {new Date(doc.uploadedAt || doc.createdAt).toLocaleDateString()} • {(doc.fileSize / 1024).toFixed(0)} KB
                    </Text>

                    {/* Status Pill */}
                    <View
                      style={[
                        styles.docStatusBadge,
                        isDocVerified ? styles.docStatusVerified : styles.docStatusReview,
                      ]}
                    >
                      <Text
                        style={[
                          styles.docStatusText,
                          { color: isDocVerified ? '#065f46' : '#92400e' },
                        ]}
                      >
                        {isDocVerified ? 'Verified' : 'Under Review'}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.viewDocBtn}
                    onPress={() => {
                      setSelectedDoc(doc);
                      setDocModalVisible(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="eye-outline" size={16} color={Colors.primary} />
                    <Text style={styles.viewDocBtnText}>View</Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </View>

        {/* Section 5: Settlement Bank Account Details */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="wallet-outline" size={20} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Settlement Bank Details (Encrypted)</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Account Holder</Text>
            <Text style={styles.infoValue}>{p.bankDetails?.accountHolderName || p.fullName || 'Not provided'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Bank Name</Text>
            <Text style={styles.infoValue}>{p.bankDetails?.bankName || 'Not specified'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Account Number</Text>
            <Text style={[styles.infoValue, { fontWeight: '800', letterSpacing: 0.5 }]}>
              {p.bankDetails?.accountNumber
                ? p.bankDetails.accountNumber.length > 4
                  ? 'X'.repeat(p.bankDetails.accountNumber.length - 4) + p.bankDetails.accountNumber.slice(-4)
                  : 'XXXXXXXX'
                : 'Not provided'}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>IFSC Code</Text>
            <Text style={[styles.infoValue, { fontWeight: '700' }]}>{p.bankDetails?.ifscCode || 'Not provided'}</Text>
          </View>

          <View style={[styles.lockBadge, { marginTop: 10, alignSelf: 'flex-start' }]}>
            <Ionicons name="shield-checkmark" size={12} color="#059669" />
            <Text style={styles.lockText}>Bank details stored with compliance encryption</Text>
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={editModalVisible} transparent animationType="slide" onRequestClose={() => setEditModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile Information</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalFormContent}>
              <Text style={styles.inputLabel}>Full Name *</Text>
              <TextInput
                style={styles.input}
                value={editForm.fullName}
                onChangeText={(t) => setEditForm({ ...editForm, fullName: t })}
                placeholder="Enter your full name"
              />

              <Text style={styles.inputLabel}>Gender (For Safe Patient Matching)</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                {[
                  { id: 'MALE', label: 'Male' },
                  { id: 'FEMALE', label: 'Female' },
                  { id: 'UNDISCLOSED', label: 'Undisclosed' },
                ].map((gOpt) => {
                  const isSel = editForm.gender === gOpt.id;
                  return (
                    <TouchableOpacity
                      key={gOpt.id}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 8,
                        borderWidth: 1.5,
                        borderColor: isSel ? Colors.primary : '#cbd5e1',
                        backgroundColor: isSel ? '#f0f9ff' : '#ffffff',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      onPress={() => setEditForm({ ...editForm, gender: gOpt.id })}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: isSel ? '800' : '600',
                          color: isSel ? Colors.primary : '#475569',
                        }}
                      >
                        {gOpt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Charges Per Session (₹)</Text>
              <TextInput
                style={styles.input}
                value={editForm.chargesPerSession}
                onChangeText={(t) => setEditForm({ ...editForm, chargesPerSession: t })}
                placeholder="e.g. 500"
                keyboardType="numeric"
              />

              <View style={styles.switchRow}>
                <Text style={styles.inputLabel}>Home Visit Available</Text>
                <Switch
                  value={editForm.homeVisitAvailable}
                  onValueChange={(v) => setEditForm({ ...editForm, homeVisitAvailable: v })}
                  thumbColor={editForm.homeVisitAvailable ? Colors.primary : '#f4f3f4'}
                  trackColor={{ false: '#cbd5e1', true: Colors.primaryLight }}
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.inputLabel}>Clinic Visit Available</Text>
                <Switch
                  value={editForm.clinicVisitAvailable}
                  onValueChange={(v) => setEditForm({ ...editForm, clinicVisitAvailable: v })}
                  thumbColor={editForm.clinicVisitAvailable ? Colors.primary : '#f4f3f4'}
                  trackColor={{ false: '#cbd5e1', true: Colors.primaryLight }}
                />
              </View>

              <Text style={styles.inputLabel}>House / Flat No.</Text>
              <TextInput
                style={styles.input}
                value={editForm.houseNumber}
                onChangeText={(t) => setEditForm({ ...editForm, houseNumber: t })}
                placeholder="e.g. Flat 302, House No. 12"
              />

              <Text style={styles.inputLabel}>Building / Apartment</Text>
              <TextInput
                style={styles.input}
                value={editForm.buildingName}
                onChangeText={(t) => setEditForm({ ...editForm, buildingName: t })}
                placeholder="e.g. Krishna Residency"
              />

              <Text style={styles.inputLabel}>Street / Area</Text>
              <TextInput
                style={styles.input}
                value={editForm.street}
                onChangeText={(t) => setEditForm({ ...editForm, street: t })}
                placeholder="e.g. Main Ring Road"
              />

              <Text style={styles.inputLabel}>Landmark</Text>
              <TextInput
                style={styles.input}
                value={editForm.landmark}
                onChangeText={(t) => setEditForm({ ...editForm, landmark: t })}
                placeholder="e.g. Near City Hospital"
              />

              <Text style={styles.inputLabel}>City</Text>
              <TextInput
                style={styles.input}
                value={editForm.city}
                onChangeText={(t) => setEditForm({ ...editForm, city: t })}
                placeholder="e.g. Indore"
              />

              <Text style={styles.inputLabel}>District</Text>
              <TextInput
                style={styles.input}
                value={editForm.district}
                onChangeText={(t) => setEditForm({ ...editForm, district: t })}
                placeholder="e.g. Indore District"
              />

              <Text style={styles.inputLabel}>State</Text>
              <TextInput
                style={styles.input}
                value={editForm.state}
                onChangeText={(t) => setEditForm({ ...editForm, state: t })}
                placeholder="e.g. Madhya Pradesh"
              />

              <Text style={styles.inputLabel}>Pincode</Text>
              <TextInput
                style={styles.input}
                value={editForm.pincode}
                onChangeText={(t) => setEditForm({ ...editForm, pincode: t })}
                placeholder="6-digit pincode"
                keyboardType="numeric"
                maxLength={6}
              />

              <Text style={styles.inputLabel}>Bio / Professional Summary</Text>
              <TextInput
                style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
                value={editForm.bio}
                onChangeText={(t) => setEditForm({ ...editForm, bio: t })}
                placeholder="Brief summary of your clinical specialization"
                multiline
              />

              <TouchableOpacity
                style={styles.saveSubmitBtn}
                onPress={handleSaveProfile}
                disabled={savingEdit}
                activeOpacity={0.8}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.saveSubmitText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Secure Document Viewer Modal */}
      <Modal visible={docModalVisible} transparent animationType="fade" onRequestClose={() => setDocModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.docViewerCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{selectedDoc?.documentType?.replace(/_/g, ' ') || 'Document'}</Text>
                <Text style={styles.docSub}>{selectedDoc?.originalName}</Text>
              </View>
              <TouchableOpacity onPress={() => setDocModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.docPreviewBody}>
              <Ionicons name="shield-checkmark" size={48} color={Colors.success} />
              <Text style={styles.docSecuredTitle}>Encrypted Healthcare Document</Text>
              <Text style={styles.docSecuredDesc}>
                This document is securely stored on Vitlojas compliant cloud storage. Only you and authenticated administrators can review this document.
              </Text>
              <View style={styles.docMetaBox}>
                <Text style={styles.docMetaText}>Format: {selectedDoc?.mimeType || 'PDF/Image'}</Text>
                <Text style={styles.docMetaText}>Size: {((selectedDoc?.fileSize || 0) / 1024).toFixed(0)} KB</Text>
                <Text style={styles.docMetaText}>Status: {selectedDoc?.status || 'UNDER_REVIEW'}</Text>
              </View>
            </View>

            <TouchableOpacity style={styles.closeViewerBtn} onPress={() => setDocModalVisible(false)}>
              <Text style={styles.closeViewerText}>Close Preview</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 16,
  },
  bannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    marginBottom: 16,
  },
  bannerVerified: {
    backgroundColor: '#d1fae5',
    borderColor: '#a7f3d0',
    borderWidth: 1,
  },
  bannerPending: {
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
    borderWidth: 1,
  },
  bannerRejected: {
    backgroundColor: '#fee2e2',
    borderColor: '#fecaca',
    borderWidth: 1,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  bannerSub: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarImg: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  avatarFallback: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.primary,
  },
  badgeCheck: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: Colors.surface,
    borderRadius: 10,
  },
  changePhotoBtn: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: Colors.primary,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  fullName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  categoryTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 2,
  },
  chargesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  chargesText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  carePulseIdCard: {
    marginTop: 14,
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  carePulseIdLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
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
    color: '#0284c7',
    letterSpacing: 0.5,
  },
  carePulseIdValue: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0369a1',
    letterSpacing: 0.8,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 1,
  },
  carePulseCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  carePulseCopyText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
    paddingVertical: 10,
    backgroundColor: Colors.primaryLight,
    borderRadius: 10,
  },
  editBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  sectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
    maxWidth: '60%',
    textAlign: 'right',
  },
  bioText: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textMain,
    marginTop: 4,
  },
  idProofRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  idCardBox: {
    flex: 1,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  idLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    marginTop: 4,
  },
  idMasked: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textMain,
    marginVertical: 4,
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  lockText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#059669',
  },
  emptyDocBox: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  emptyDocText: {
    fontSize: 13,
    color: Colors.textLight,
    marginTop: 6,
    fontWeight: '600',
  },
  docItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    gap: 12,
  },
  docIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  docSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  docStatusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  docStatusVerified: {
    backgroundColor: '#d1fae5',
  },
  docStatusReview: {
    backgroundColor: '#fef3c7',
  },
  docStatusText: {
    fontSize: 9,
    fontWeight: '800',
  },
  viewDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.borderLight,
  },
  viewDocBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
  },
  modalFormContent: {
    paddingBottom: 30,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textMain,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 8,
  },
  saveSubmitBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  saveSubmitText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  docViewerCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    margin: 20,
    alignSelf: 'center',
    width: '90%',
  },
  docPreviewBody: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  docSecuredTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 12,
  },
  docSecuredDesc: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
    paddingHorizontal: 10,
  },
  docMetaBox: {
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
    width: '100%',
    marginTop: 16,
    gap: 4,
  },
  docMetaText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  closeViewerBtn: {
    backgroundColor: Colors.primaryLight,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  closeViewerText: {
    color: Colors.primary,
    fontWeight: '700',
    fontSize: 14,
  },
});
