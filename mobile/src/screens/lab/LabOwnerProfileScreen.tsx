import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Image,
  Alert,
  Linking,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api, { getApiBaseUrl } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

type LabTab = 'personal' | 'business' | 'documents' | 'fleet' | 'financials' | 'registration';

export const LabOwnerProfileScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const { refreshUser } = useAuth();
  const initialTab: LabTab = route?.params?.initialTab || 'personal';
  const [activeTab, setActiveTab] = useState<LabTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [personalInfo, setPersonalInfo] = useState<any>(null);
  const [businessInfo, setBusinessInfo] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [regProgress, setRegProgress] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [fleetSummary, setFleetSummary] = useState({ totalStaff: 0, activeStaff: 0, pendingStaff: 0, maxLimit: 10 });
  const [financials, setFinancials] = useState<any>(null);

  // Editable states
  const [ownerName, setOwnerName] = useState('');
  const [ownerDob, setOwnerDob] = useState('');
  const [labName, setLabName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  // Add Phlebotomist Modal
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffQual, setStaffQual] = useState('DMLT / Certified Phlebotomist');
  const [staffExp, setStaffExp] = useState('2');
  const [staffPhotoDocId, setStaffPhotoDocId] = useState('');
  const [staffPhotoUri, setStaffPhotoUri] = useState('');
  const [staffQualDocId, setStaffQualDocId] = useState('');
  const [staffIdDocId, setStaffIdDocId] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [profRes, empRes, finRes] = await Promise.all([
        api.get('/owner/profile'),
        api.get('/owner/employees').catch(() => null),
        api.get('/owner/financials').catch(() => null),
      ]);

      if (profRes.data?.success) {
        const pi = profRes.data.personalInfo;
        const bi = profRes.data.businessInfo;
        setPersonalInfo(pi);
        setBusinessInfo(bi);
        setDocuments(profRes.data.documents || []);
        setRegProgress(profRes.data.registrationProgress || null);
        setOwnerName(pi?.ownerFullName || '');
        setOwnerDob(pi?.dob || '');
        setLabName(bi?.labName || '');
        setBusinessType(bi?.businessType || 'Diagnostic Pathology Laboratory');
        setAddressLine1(bi?.addressLine1 || '');
        setLandmark(bi?.landmark || '');
        setCity(bi?.city || '');
        setStateName(bi?.state || '');
        setPincode(bi?.pincode || '');
        setLatitude(bi?.latitude != null ? String(bi.latitude) : '');
        setLongitude(bi?.longitude != null ? String(bi.longitude) : '');
      }

      if (empRes?.data?.success) {
        setEmployees(empRes.data.employees || []);
        setFleetSummary({
          totalStaff: empRes.data.totalStaff ?? (empRes.data.employees?.length || 0),
          activeStaff: empRes.data.activeStaff ?? empRes.data.activeCount ?? 0,
          pendingStaff: empRes.data.pendingStaff ?? 0,
          maxLimit: empRes.data.maxLimit ?? 10,
        });
      }

      if (finRes?.data?.success) {
        setFinancials(finRes.data);
      }
    } catch (err) {
      console.warn('LabOwnerProfile load failed', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const uploadFileToServer = async (uri: string, fileName: string, mimeType: string, documentType: string) => {
    const fd = new FormData();
    fd.append('document', { uri, name: fileName, type: mimeType } as any);
    fd.append('documentType', documentType);
    const res = await api.post('/documents/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data?.document;
  };

  const handleUpdateOwnerPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo library access to update your profile photograph.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      setSaving(true);
      const doc = await uploadFileToServer(
        asset.uri,
        asset.fileName || `lab_owner_${Date.now()}.jpg`,
        asset.mimeType || 'image/jpeg',
        'PROFILE_PHOTO'
      );
      if (doc?.docId) {
        await api.put('/owner/profile', { ownerPhotoDocId: doc.docId });
        await loadAll();
        if (refreshUser) await refreshUser();
        Alert.alert('Photo Updated', 'Your Lab Owner profile photograph has been synced across Vitlojas.');
      }
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.response?.data?.message || 'Could not update profile photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePersonal = async () => {
    setSaving(true);
    try {
      await api.put('/owner/profile', { ownerFullName: ownerName.trim(), contactPerson: ownerName.trim(), ownerDob: ownerDob.trim() });
      await loadAll();
      Alert.alert('Saved', 'Personal information updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Failed to save personal details.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBusiness = async () => {
    setSaving(true);
    try {
      await api.put('/owner/profile', {
        labName: labName.trim(),
        businessType: businessType.trim(),
        addressLine1: addressLine1.trim(),
        landmark: landmark.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
      });
      await loadAll();
      Alert.alert('Saved', 'Business info, registered address & GPS updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Failed to update business details.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSecureDocument = async (docId: string, download = false) => {
    try {
      const token = (await AsyncStorage.getItem('token')) || '';
      const base = getApiBaseUrl();
      const url = `${base}/documents/view/${docId}?token=${encodeURIComponent(token)}${download ? '&download=true' : ''}`;
      await Linking.openURL(url);
    } catch {
      Alert.alert('Preview Error', 'Could not open document preview.');
    }
  };

  const handleUploadLabDocument = async (documentType: string, label: string) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow media library access to upload documents.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.9,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const file = res.assets[0];
      setSaving(true);
      await uploadFileToServer(file.uri, file.fileName || `${documentType}_${Date.now()}.jpg`, file.mimeType || 'image/jpeg', documentType);
      await loadAll();
      Alert.alert('Uploaded', `${label} uploaded and sent for Admin Verification.`);
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.response?.data?.message || 'Could not upload document.');
    } finally {
      setSaving(false);
    }
  };

  const handlePickStaffPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const a = picked.assets[0];
    setSaving(true);
    try {
      const doc = await uploadFileToServer(a.uri, a.fileName || `staff_${Date.now()}.jpg`, a.mimeType || 'image/jpeg', 'TEAM_PHOTO');
      if (doc?.docId) {
        setStaffPhotoDocId(doc.docId);
        setStaffPhotoUri(a.uri);
      }
    } catch (err: any) {
      Alert.alert('Photo Upload Error', err?.response?.data?.message || 'Failed to upload staff photo.');
    } finally {
      setSaving(false);
    }
  };

  const handlePickStaffDoc = async (kind: 'TEAM_QUALIFICATION' | 'TEAM_ID_PROOF') => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.9 });
    if (res.canceled || !res.assets?.[0]) return;
    const f = res.assets[0];
    setSaving(true);
    try {
      const doc = await uploadFileToServer(f.uri, f.fileName || `${kind}_${Date.now()}.jpg`, f.mimeType || 'image/jpeg', kind);
      if (doc?.docId) {
        if (kind === 'TEAM_QUALIFICATION') setStaffQualDocId(doc.docId);
        else setStaffIdDocId(doc.docId);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Failed to upload staff document.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitStaff = async () => {
    if (!staffName.trim() || !staffPhone.trim() || !staffPhotoDocId) {
      Alert.alert('Missing Fields', 'Full name, mobile number, and individual real photograph are mandatory.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/owner/employees', {
        fullName: staffName.trim(),
        phone: staffPhone.trim(),
        qualification: staffQual.trim(),
        experienceYears: Number(staffExp) || 1,
        photoDocId: staffPhotoDocId,
        qualificationDocId: staffQualDocId || undefined,
        idProofDocId: staffIdDocId || undefined,
      });
      if (res.data?.success) {
        setShowAddStaff(false);
        setStaffName('');
        setStaffPhone('');
        setStaffPhotoDocId('');
        setStaffPhotoUri('');
        setStaffQualDocId('');
        setStaffIdDocId('');
        await loadAll();
        Alert.alert('Submitted', res.data.message);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Could not add phlebotomist.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#0284c7" />
        <Text style={{ marginTop: 10, color: '#64748b', fontWeight: '600' }}>Loading Lab Owner Profile...</Text>
      </SafeAreaView>
    );
  }

  const ownerPhotoUrl = getProviderPhotoUrl(personalInfo?.ownerPhoto);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {/* Header Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Lab Owner Profile</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {/* Owner Header Card */}
        <View style={styles.headerCard}>
          <TouchableOpacity onPress={handleUpdateOwnerPhoto} style={styles.avatarWrap}>
            {ownerPhotoUrl ? (
              <Image source={{ uri: ownerPhotoUrl }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarInitial}>{(personalInfo?.ownerFullName || 'L').charAt(0).toUpperCase()}</Text>
            )}
            <View style={styles.cameraDot}>
              <Ionicons name="camera" size={13} color="#ffffff" />
            </View>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.ownerName}>{personalInfo?.ownerFullName || 'Lab Owner'}</Text>
            <Text style={styles.labTitle}>{businessInfo?.labName}</Text>
            <Text style={styles.partnerMeta}>
              ID: {personalInfo?.partnerId} • {personalInfo?.verificationStatus}
            </Text>
          </View>
        </View>

        {/* Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
          {(
            [
              ['personal', 'Personal'],
              ['business', 'Business & GPS'],
              ['documents', 'Documents'],
              ['fleet', `Fleet (${fleetSummary.totalStaff})`],
              ['financials', 'Financials'],
              ['registration', `Progress ${regProgress?.progressPercentage ?? 100}%`],
            ] as Array<[LabTab, string]>
          ).map(([id, label]) => (
            <TouchableOpacity
              key={id}
              onPress={() => setActiveTab(id)}
              style={[styles.tabPill, activeTab === id && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, activeTab === id && styles.tabTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* SECTION A: PERSONAL INFO */}
        {activeTab === 'personal' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Personal Information</Text>
            <Text style={styles.metaRow}>Vitlojas Partner ID: {personalInfo?.partnerId}</Text>
            <Text style={styles.metaRow}>Mobile: +91 {personalInfo?.phone}</Text>
            <Text style={styles.metaRow}>Email: {personalInfo?.email}</Text>
            <Text style={styles.metaRow}>Verification: {personalInfo?.verificationStatus}</Text>
            <Text style={styles.metaRow}>
              Registered On: {personalInfo?.registrationDate ? new Date(personalInfo.registrationDate).toLocaleDateString('en-IN') : '—'}
            </Text>

            <Text style={styles.inputLabel}>Owner Full Name</Text>
            <TextInput style={styles.input} value={ownerName} onChangeText={setOwnerName} />
            <Text style={styles.inputLabel}>Date of Birth (YYYY-MM-DD)</Text>
            <TextInput style={styles.input} value={ownerDob} onChangeText={setOwnerDob} placeholder="e.g. 1988-05-14" />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSavePersonal} disabled={saving}>
              <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Save Personal Info'}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* SECTION B: BUSINESS INFO & GPS */}
        {activeTab === 'business' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Business Information &amp; Registered Address</Text>
            <Text style={styles.inputLabel}>Diagnostic Centre Name</Text>
            <TextInput style={styles.input} value={labName} onChangeText={setLabName} />
            <Text style={styles.inputLabel}>Business Type</Text>
            <TextInput style={styles.input} value={businessType} onChangeText={setBusinessType} />
            <Text style={styles.inputLabel}>Address Line 1</Text>
            <TextInput style={styles.input} value={addressLine1} onChangeText={setAddressLine1} />
            <Text style={styles.inputLabel}>Landmark</Text>
            <TextInput style={styles.input} value={landmark} onChangeText={setLandmark} />
            <Text style={styles.inputLabel}>City / State / Pincode</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} value={city} onChangeText={setCity} placeholder="City" />
              <TextInput style={[styles.input, { flex: 1 }]} value={stateName} onChangeText={setStateName} placeholder="State" />
              <TextInput style={[styles.input, { width: 90 }]} value={pincode} onChangeText={setPincode} placeholder="PIN" />
            </View>
            <Text style={styles.inputLabel}>GPS Latitude &amp; Longitude</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} value={latitude} onChangeText={setLatitude} placeholder="Latitude" />
              <TextInput style={[styles.input, { flex: 1 }]} value={longitude} onChangeText={setLongitude} placeholder="Longitude" />
            </View>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveBusiness} disabled={saving}>
              <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Save Business Info & GPS'}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* SECTION C: DOCUMENTS & VERIFICATION */}
        {activeTab === 'documents' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Documents &amp; Verification</Text>
            {documents.map((doc, i) => (
              <View key={`${doc.documentType}-${i}`} style={styles.docItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docLabel}>{doc.label}</Text>
                  <Text style={styles.docStatus}>Status: {doc.status}</Text>
                  {doc.rejectionReason ? <Text style={styles.rejectText}>Reason: {doc.rejectionReason}</Text> : null}
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {doc.docId && (
                    <>
                      <TouchableOpacity style={styles.smallBtn} onPress={() => handleOpenSecureDocument(doc.docId, false)}>
                        <Text style={styles.smallBtnText}>View</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.smallBtn} onPress={() => handleOpenSecureDocument(doc.docId, true)}>
                        <Text style={styles.smallBtnText}>DL</Text>
                      </TouchableOpacity>
                    </>
                  )}
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: '#0284c7', borderColor: '#0284c7' }]}
                    onPress={() => handleUploadLabDocument(doc.documentType, doc.label)}
                  >
                    <Text style={[styles.smallBtnText, { color: '#ffffff' }]}>{doc.docId ? 'Re-upload' : 'Upload'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* SECTION D: PHLEBOTOMIST FLEET */}
        {activeTab === 'fleet' && (
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={styles.sectionTitle}>Phlebotomist Fleet ({fleetSummary.activeStaff}/{fleetSummary.maxLimit})</Text>
              <TouchableOpacity style={styles.smallPrimary} onPress={() => setShowAddStaff(true)}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>+ Add New Employee</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.metaRow}>
              Total: {fleetSummary.totalStaff} • Active: {fleetSummary.activeStaff} • Pending: {fleetSummary.pendingStaff}
            </Text>
            {employees.map((emp) => (
              <View key={emp._id} style={styles.staffRow}>
                {getProviderPhotoUrl(emp.photo) ? (
                  <Image source={{ uri: getProviderPhotoUrl(emp.photo)! }} style={styles.staffAvatar} />
                ) : (
                  <View style={[styles.staffAvatar, { backgroundColor: '#e0f2fe', justifyContent: 'center', alignItems: 'center' }]}>
                    <Text style={{ fontWeight: '900', color: '#0284c7' }}>{emp.fullName?.charAt(0)}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.docLabel}>{emp.fullName} ({emp.employeeId})</Text>
                  <Text style={styles.docStatus}>{emp.qualification || emp.role} • +91 {emp.phone}</Text>
                  <Text style={[styles.docStatus, { color: emp.verificationStatus === 'VERIFIED' ? '#15803d' : '#b45309', fontWeight: '800' }]}>
                    {emp.verificationStatus || 'PENDING_VERIFICATION'} • {emp.assignedStatus || 'AVAILABLE'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* SECTION E: CENTRE FINANCIALS */}
        {activeTab === 'financials' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Centre Financials</Text>
            <Text style={styles.metaRow}>Total Bookings: {financials?.totalBookings ?? 0}</Text>
            <Text style={styles.metaRow}>Total Revenue: ₹{Math.round(financials?.totalRevenue ?? 0)}</Text>
            <Text style={styles.metaRow}>Platform Charges: ₹{Math.round(financials?.totalPlatformCommission ?? 0)}</Text>
            <Text style={[styles.metaRow, { color: '#059669', fontWeight: '900', fontSize: 16 }]}>
              Net Earnings: ₹{Math.round(financials?.netEarnings ?? 0)}
            </Text>
            <Text style={styles.metaRow}>Pending Payments: ₹{Math.round(financials?.pendingPayments ?? 0)}</Text>
            <Text style={styles.metaRow}>Weekly Earnings (7d): ₹{Math.round(financials?.weeklyEarnings ?? 0)}</Text>
            <Text style={styles.metaRow}>Monthly Earnings (30d): ₹{Math.round(financials?.monthlyEarnings ?? 0)}</Text>
          </View>
        )}

        {/* SECTION F: REGISTRATION PROGRESS */}
        {activeTab === 'registration' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Registration Progress ({regProgress?.progressPercentage ?? 100}%)</Text>
            {(regProgress?.steps || []).map((st: any) => (
              <View key={st.key} style={styles.docItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docLabel}>Step {st.stepNumber}: {st.label}</Text>
                  <Text style={{ fontSize: 12, color: st.completed ? '#15803d' : '#ea580c', fontWeight: '700' }}>
                    {st.completed ? 'Completed' : 'Pending'}
                  </Text>
                </View>
                {!st.completed && st.key !== 'verification' && (
                  <TouchableOpacity
                    style={styles.smallPrimary}
                    onPress={() => setActiveTab(st.key === 'personal' ? 'personal' : st.key === 'business' ? 'business' : 'documents')}
                  >
                    <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>Resume →</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Add Phlebotomist Modal */}
      <Modal visible={showAddStaff} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.sectionTitle}>Add Phlebotomist (Real Photo Required)</Text>
            <TouchableOpacity style={styles.smallBtn} onPress={handlePickStaffPhoto}>
              <Text style={styles.smallBtnText}>{staffPhotoDocId ? '✓ Individual Photo Uploaded' : 'Upload Individual Real Photo*'}</Text>
            </TouchableOpacity>
            {staffPhotoUri ? <Image source={{ uri: staffPhotoUri }} style={{ width: 54, height: 54, borderRadius: 27, marginVertical: 8 }} /> : null}
            <TextInput style={styles.input} placeholder="Full Name*" value={staffName} onChangeText={setStaffName} />
            <TextInput style={styles.input} placeholder="Mobile Number*" value={staffPhone} onChangeText={setStaffPhone} keyboardType="phone-pad" />
            <TextInput style={styles.input} placeholder="Qualification*" value={staffQual} onChangeText={setStaffQual} />
            <TextInput style={styles.input} placeholder="Experience Years" value={staffExp} onChangeText={setStaffExp} keyboardType="numeric" />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <TouchableOpacity style={[styles.smallBtn, { flex: 1 }]} onPress={() => handlePickStaffDoc('TEAM_QUALIFICATION')}>
                <Text style={styles.smallBtnText}>{staffQualDocId ? '✓ Qual Cert' : '+ Qual Cert'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.smallBtn, { flex: 1 }]} onPress={() => handlePickStaffDoc('TEAM_ID_PROOF')}>
                <Text style={styles.smallBtnText}>{staffIdDocId ? '✓ ID Proof' : '+ ID Proof'}</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={[styles.smallBtn, { flex: 1, paddingVertical: 12 }]} onPress={() => setShowAddStaff(false)}>
                <Text style={[styles.smallBtnText, { textAlign: 'center' }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]} onPress={handleSubmitStaff} disabled={saving}>
                <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Submit'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' },
  topTitle: { fontSize: 17, fontWeight: '900', color: '#0f172a' },
  headerCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#ffffff', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 14 },
  avatarWrap: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#e0f2fe', borderWidth: 2.5, borderColor: '#0284c7', justifyContent: 'center', alignItems: 'center' },
  avatarImg: { width: 65, height: 65, borderRadius: 33 },
  avatarInitial: { fontSize: 26, fontWeight: '900', color: '#0369a1' },
  cameraDot: { position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: '#0284c7', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#ffffff' },
  ownerName: { fontSize: 17, fontWeight: '900', color: '#0f172a' },
  labTitle: { fontSize: 13, fontWeight: '700', color: '#0284c7', marginTop: 2 },
  partnerMeta: { fontSize: 12, color: '#64748b', marginTop: 3 },
  tabPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', marginRight: 8 },
  tabPillActive: { backgroundColor: '#0284c7', borderColor: '#0284c7' },
  tabText: { fontSize: 12, fontWeight: '800', color: '#334155' },
  tabTextActive: { color: '#ffffff' },
  card: { backgroundColor: '#ffffff', borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', padding: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: '#0f172a', marginBottom: 10 },
  metaRow: { fontSize: 13, color: '#334155', marginBottom: 6, fontWeight: '600' },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#ffffff', fontSize: 13, marginBottom: 8 },
  primaryBtn: { backgroundColor: '#0284c7', borderRadius: 11, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  primaryBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  docItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', gap: 8 },
  docLabel: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  docStatus: { fontSize: 11, color: '#64748b', marginTop: 2 },
  rejectText: { fontSize: 11, color: '#dc2626', fontWeight: '700', marginTop: 2 },
  smallBtn: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#ffffff' },
  smallBtnText: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  smallPrimary: { backgroundColor: '#0284c7', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  staffRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  staffAvatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: '#0284c7' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 16 },
  modalBox: { backgroundColor: '#ffffff', borderRadius: 16, padding: 16 },
});
