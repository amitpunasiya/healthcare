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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api, { getApiBaseUrl, uploadDocument } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

export const EmployeeProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [personal, setPersonal] = useState<any>(null);
  const [professional, setProfessional] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [employment, setEmployment] = useState<any>(null);

  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDob, setEditDob] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/employee/profile');
      if (res.data?.success) {
        setPersonal(res.data.personalInfo);
        setProfessional(res.data.professionalInfo);
        setDocuments(res.data.documents || []);
        setEmployment(res.data.employmentInfo);
        setEditName(res.data.personalInfo?.fullName || '');
        setEditEmail(res.data.personalInfo?.email || '');
        setEditDob(res.data.personalInfo?.dob || '');
      }
    } catch (e) {
      console.warn('Failed to load employee profile', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.put('/employee/profile', {
        fullName: editName.trim(),
        email: editEmail.trim(),
        dob: editDob.trim(),
      });
      if (res.data?.success) {
        Alert.alert('Saved', 'Personal details updated.');
        await load();
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo library access to upload your profile picture.');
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
      if (asset.fileSize && asset.fileSize > 10 * 1024 * 1024) {
        Alert.alert('File Too Large', 'Image size exceeds 10 MB. Please pick a smaller image.');
        return;
      }
      setPhotoUploading(true);
      const ext = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
      const cleanExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg';
      const upRes = await uploadDocument(
        asset.uri,
        asset.fileName || `employee_${Date.now()}.${cleanExt}`,
        asset.mimeType || `image/${cleanExt === 'jpg' ? 'jpeg' : cleanExt}`,
        'PROFILE_PHOTO'
      );
      const docId = upRes?.document?.docId;
      if (!upRes.success || !docId) {
        Alert.alert('Upload Failed', upRes?.message || 'Could not upload profile picture.');
        return;
      }
      await api.put('/employee/profile', { photoDocId: docId });
      await load();
      if (refreshUser) await refreshUser();
      Alert.alert('Photo Updated', 'Your employee profile photo has been updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Failed to update profile photo.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const openDocument = async (docId: string) => {
    const token = (await AsyncStorage.getItem('token')) || '';
    const url = `${getApiBaseUrl()}/documents/view/${docId}?token=${encodeURIComponent(token)}`;
    Linking.openURL(url);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#0284c7" />
      </SafeAreaView>
    );
  }

  const photoUrl = getProviderPhotoUrl(personal?.photo);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>My Employee Profile</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {!photoUrl ? (
          <View style={styles.photoAlert}>
            <Text style={styles.photoAlertText}>
              Profile photograph is required. Please upload a clear photo for patient verification.
            </Text>
            <TouchableOpacity style={styles.photoAlertBtn} onPress={handleUpdatePhoto} disabled={photoUploading}>
              <Text style={styles.photoAlertBtnText}>{photoUploading ? 'Uploading...' : 'Upload Photo'}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Header */}
        <View style={styles.headerCard}>
          {photoUrl ? (
            <Image source={{ uri: photoUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: '#e0f2fe', justifyContent: 'center', alignItems: 'center' }]}>
              <Text style={{ fontSize: 22, fontWeight: '900', color: '#0284c7' }}>{(personal?.fullName || 'E').charAt(0)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{personal?.fullName}</Text>
            <Text style={styles.empId}>ID: {personal?.employeeId} • {professional?.professionalCategory}</Text>
            <Text style={styles.sub}>+91 {personal?.phone} • {employment?.verificationStatus}</Text>
            <TouchableOpacity
              style={styles.updatePhotoBtn}
              onPress={handleUpdatePhoto}
              disabled={photoUploading}
            >
              <Ionicons name="camera-outline" size={14} color="#0284c7" />
              <Text style={styles.updatePhotoBtnText}>
                {photoUploading ? 'Uploading...' : photoUrl ? 'Update Photo' : 'Upload Photo (Required)'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Personal Info */}
        <View style={styles.card}>
          <Text style={styles.secTitle}>Personal Information</Text>
          <Text style={styles.lbl}>Full Name</Text>
          <TextInput style={styles.input} value={editName} onChangeText={setEditName} />
          <Text style={styles.lbl}>Email (Optional)</Text>
          <TextInput style={styles.input} value={editEmail} onChangeText={setEditEmail} />
          <Text style={styles.lbl}>Date of Birth</Text>
          <TextInput style={styles.input} value={editDob} onChangeText={setEditDob} placeholder="YYYY-MM-DD" />
          <TouchableOpacity style={styles.btn} onPress={handleSave} disabled={saving}>
            <Text style={styles.btnText}>{saving ? 'Saving...' : 'Save Personal Info'}</Text>
          </TouchableOpacity>
        </View>

        {/* Professional Info */}
        <View style={styles.card}>
          <Text style={styles.secTitle}>Professional Information</Text>
          <Text style={styles.meta}>Category: {professional?.professionalCategory}</Text>
          <Text style={styles.meta}>Qualification: {professional?.qualification}</Text>
          <Text style={styles.meta}>Experience: {professional?.experienceYears} Years</Text>
          <Text style={styles.meta}>Specialization: {professional?.specialization}</Text>
        </View>

        {/* Documents & Verification */}
        <View style={styles.card}>
          <Text style={styles.secTitle}>Documents &amp; Verification</Text>
          {documents.length === 0 ? (
            <Text style={styles.sub}>No documents uploaded yet.</Text>
          ) : (
            documents.map((d) => (
              <View key={d.docId} style={styles.docRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 13 }}>{d.documentType} — {d.originalName}</Text>
                  <Text style={styles.sub}>Status: {d.status}</Text>
                </View>
                <TouchableOpacity onPress={() => openDocument(d.docId)} style={styles.viewBtn}>
                  <Text style={{ fontWeight: '800', color: '#0284c7', fontSize: 12 }}>View</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>

        {/* Employment Info */}
        <View style={styles.card}>
          <Text style={styles.secTitle}>Employment Information</Text>
          <Text style={styles.meta}>Laboratory: {employment?.labName}</Text>
          <Text style={styles.meta}>Lab Owner: {employment?.labOwnerName}</Text>
          <Text style={styles.meta}>
            Joining Date: {employment?.joiningDate ? new Date(employment.joiningDate).toLocaleDateString('en-IN') : '—'}
          </Text>
          <Text style={styles.meta}>Status: {employment?.isActive && !employment?.isSuspended ? 'Active' : 'Inactive'}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' },
  topTitle: { fontSize: 16, fontWeight: '900', color: '#0f172a' },
  headerCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 12 },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: '#0284c7' },
  name: { fontSize: 16, fontWeight: '900', color: '#0f172a' },
  empId: { fontSize: 13, fontWeight: '800', color: '#0284c7', marginTop: 2 },
  sub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 12 },
  secTitle: { fontSize: 15, fontWeight: '900', color: '#0f172a', marginBottom: 8 },
  lbl: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 6, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  btn: { backgroundColor: '#0284c7', borderRadius: 10, paddingVertical: 11, alignItems: 'center', marginTop: 12 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  meta: { fontSize: 13, color: '#334155', marginBottom: 5, fontWeight: '600' },
  docRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  viewBtn: { borderWidth: 1, borderColor: '#0284c7', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  photoAlert: { backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fcd34d', borderRadius: 12, padding: 12, marginBottom: 12, gap: 8 },
  photoAlertText: { fontSize: 12, fontWeight: '700', color: '#92400e' },
  photoAlertBtn: { alignSelf: 'flex-start', backgroundColor: '#0284c7', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  photoAlertBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  updatePhotoBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 8, borderWidth: 1, borderColor: '#bae6fd', backgroundColor: '#f0f9ff', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  updatePhotoBtnText: { fontSize: 12, fontWeight: '800', color: '#0284c7' },
});
