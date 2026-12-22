import React, { useEffect, useState } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import api from '../../api/client';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

export const ProviderTeamScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [members, setMembers] = useState<any[]>([]);
  const [summary, setSummary] = useState({ totalMembers: 0, activeMembers: 0, verifiedMembers: 0, pendingMembers: 0, maxLimit: 10, canAddMore: true });
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState('Physiotherapy');
  const [qualification, setQualification] = useState('');
  const [experienceYears, setExperienceYears] = useState('2');
  const [specialization, setSpecialization] = useState('');
  const [photoDocId, setPhotoDocId] = useState('');
  const [photoUri, setPhotoUri] = useState('');
  const [qualDocId, setQualDocId] = useState('');
  const [idProofDocId, setIdProofDocId] = useState('');

  const loadTeam = async () => {
    setLoading(true);
    try {
      const res = await api.get('/providers/team');
      if (res.data?.success) {
        setMembers(res.data.members || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err) {
      console.warn('Failed to load provider team', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeam();
  }, []);

  const uploadDoc = async (uri: string, name: string, type: string, documentType: string) => {
    const fd = new FormData();
    fd.append('document', { uri, name, type } as any);
    fd.append('documentType', documentType);
    const res = await api.post('/documents/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data?.document;
  };

  const handlePickPhoto = async () => {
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
      const doc = await uploadDoc(a.uri, a.fileName || `team_${Date.now()}.jpg`, a.mimeType || 'image/jpeg', 'TEAM_PHOTO');
      if (doc?.docId) {
        setPhotoDocId(doc.docId);
        setPhotoUri(a.uri);
      }
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.response?.data?.message || 'Could not upload photo.');
    } finally {
      setSaving(false);
    }
  };

  const handlePickDoc = async (kind: 'TEAM_QUALIFICATION' | 'TEAM_ID_PROOF') => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.9 });
    if (res.canceled || !res.assets?.[0]) return;
    const f = res.assets[0];
    setSaving(true);
    try {
      const doc = await uploadDoc(f.uri, f.fileName || `${kind}_${Date.now()}.jpg`, f.mimeType || 'image/jpeg', kind);
      if (doc?.docId) {
        if (kind === 'TEAM_QUALIFICATION') setQualDocId(doc.docId);
        else setIdProofDocId(doc.docId);
      }
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.response?.data?.message || 'Could not upload file.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    if (!fullName.trim() || !phone.trim() || !qualification.trim() || !photoDocId) {
      Alert.alert('Missing Details', 'Full name, mobile number, qualification, and an individual real photograph are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/providers/team', {
        fullName: fullName.trim(),
        phone: phone.trim(),
        category,
        qualification: qualification.trim(),
        experienceYears: Number(experienceYears) || 0,
        specialization: specialization.trim(),
        photoDocId,
        qualificationDocIds: qualDocId ? [qualDocId] : [],
        idProofDocId: idProofDocId || undefined,
      });
      if (res.data?.success) {
        setShowAdd(false);
        setFullName('');
        setPhone('');
        setQualification('');
        setSpecialization('');
        setPhotoDocId('');
        setPhotoUri('');
        setQualDocId('');
        setIdProofDocId('');
        await loadTeam();
        Alert.alert('Team Member Added', res.data.message);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Could not add team member.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (memberId: string, nextActive: boolean) => {
    try {
      await api.patch(`/providers/team/${memberId}/status`, { isActive: nextActive });
      await loadTeam();
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Status update failed.');
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>My Team ({summary.activeMembers}/{summary.maxLimit})</Text>
        <TouchableOpacity
          disabled={!summary.canAddMore}
          onPress={() => setShowAdd(true)}
          style={[styles.addBtn, !summary.canAddMore && { opacity: 0.4 }]}
        >
          <Ionicons name="add" size={20} color="#ffffff" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0284c7" />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryChip}><Text style={styles.chipVal}>{summary.totalMembers}</Text><Text style={styles.chipLbl}>Total</Text></View>
            <View style={styles.summaryChip}><Text style={[styles.chipVal, { color: '#15803d' }]}>{summary.verifiedMembers}</Text><Text style={styles.chipLbl}>Verified</Text></View>
            <View style={styles.summaryChip}><Text style={[styles.chipVal, { color: '#b45309' }]}>{summary.pendingMembers}</Text><Text style={styles.chipLbl}>Pending</Text></View>
          </View>

          {members.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={{ color: '#64748b', textAlign: 'center' }}>
                No team members added yet. Tap + to add up to 10 verified healthcare professionals with their individual photographs.
              </Text>
            </View>
          ) : (
            members.map((m) => (
              <View key={m._id} style={styles.memberCard}>
                {getProviderPhotoUrl(m.photo) ? (
                  <Image source={{ uri: getProviderPhotoUrl(m.photo)! }} style={styles.memberAvatar} />
                ) : (
                  <View style={[styles.memberAvatar, { backgroundColor: '#e0f2fe', justifyContent: 'center', alignItems: 'center' }]}>
                    <Text style={{ fontWeight: '900', color: '#0284c7' }}>{m.fullName?.charAt(0)}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>{m.fullName}</Text>
                  <Text style={styles.memberSub}>{m.category} • {m.qualification} | {m.experienceYears} Yrs Exp</Text>
                  <Text style={styles.memberSub}>+91 {m.phone}</Text>
                  <Text style={[styles.badgeText, { color: m.verificationStatus === 'VERIFIED' ? '#15803d' : m.verificationStatus === 'REJECTED' ? '#dc2626' : '#b45309' }]}>
                    {m.verificationStatus}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => handleToggle(m._id, !m.isActive)} style={styles.toggleBtn}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#334155' }}>{m.isActive ? 'Deactivate' : 'Activate'}</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={showAdd} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Add Healthcare Professional</Text>
            <TouchableOpacity style={styles.uploadBtn} onPress={handlePickPhoto}>
              <Text style={{ fontWeight: '700', color: '#0284c7' }}>{photoDocId ? '✓ Real Photo Uploaded' : '+ Upload Individual Real Photo*'}</Text>
            </TouchableOpacity>
            {photoUri ? <Image source={{ uri: photoUri }} style={{ width: 52, height: 52, borderRadius: 26, marginBottom: 8 }} /> : null}
            <TextInput style={styles.input} placeholder="Full Name* (e.g. Rahul Sharma)" value={fullName} onChangeText={setFullName} />
            <TextInput style={styles.input} placeholder="Mobile Number*" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <TextInput style={styles.input} placeholder="Category (Physiotherapy / OT / Elder Care)" value={category} onChangeText={setCategory} />
            <TextInput style={styles.input} placeholder="Qualification* (e.g. BPT, MPT)" value={qualification} onChangeText={setQualification} />
            <TextInput style={styles.input} placeholder="Experience Years" value={experienceYears} onChangeText={setExperienceYears} keyboardType="numeric" />
            <TextInput style={styles.input} placeholder="Specialization (Optional)" value={specialization} onChangeText={setSpecialization} />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <TouchableOpacity style={[styles.uploadBtn, { flex: 1 }]} onPress={() => handlePickDoc('TEAM_QUALIFICATION')}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>{qualDocId ? '✓ Certificate' : '+ Certificate'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.uploadBtn, { flex: 1 }]} onPress={() => handlePickDoc('TEAM_ID_PROOF')}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>{idProofDocId ? '✓ ID Proof' : '+ ID Proof'}</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={[styles.uploadBtn, { flex: 1 }]} onPress={() => setShowAdd(false)}>
                <Text style={{ textAlign: 'center', fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={handleCreate} disabled={saving}>
                <Text style={{ color: '#fff', fontWeight: '800', textAlign: 'center' }}>{saving ? 'Saving...' : 'Submit'}</Text>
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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' },
  topTitle: { fontSize: 16, fontWeight: '900', color: '#0f172a' },
  addBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#0284c7', justifyContent: 'center', alignItems: 'center' },
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  summaryChip: { flex: 1, backgroundColor: '#ffffff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center' },
  chipVal: { fontSize: 18, fontWeight: '900', color: '#0284c7' },
  chipLbl: { fontSize: 11, fontWeight: '700', color: '#64748b', marginTop: 2 },
  emptyCard: { backgroundColor: '#ffffff', borderRadius: 14, padding: 24, borderWidth: 1, borderColor: '#cbd5e1' },
  memberCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#ffffff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 10 },
  memberAvatar: { width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: '#0284c7' },
  memberName: { fontSize: 15, fontWeight: '900', color: '#0f172a' },
  memberSub: { fontSize: 12, color: '#475569', marginTop: 2 },
  badgeText: { fontSize: 11, fontWeight: '800', marginTop: 4 },
  toggleBtn: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 16 },
  modalBox: { backgroundColor: '#ffffff', borderRadius: 16, padding: 16 },
  modalTitle: { fontSize: 16, fontWeight: '900', color: '#0f172a', marginBottom: 10 },
  uploadBtn: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, marginBottom: 8, backgroundColor: '#f8fafc' },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, marginBottom: 8 },
  primaryBtn: { backgroundColor: '#0284c7', borderRadius: 10, paddingVertical: 11, justifyContent: 'center' },
});
