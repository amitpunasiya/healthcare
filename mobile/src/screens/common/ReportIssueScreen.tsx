import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Colors } from '../../theme/colors';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';

interface TargetItem {
  id: string;
  name: string;
  phone?: string;
  avatar?: string;
  bookingId: string;
  bookingNumber?: string;
  serviceName: string;
  date: string;
  status: string;
}

export const ReportIssueScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const { user } = useAuth();
  const isProvider = user?.role === 'PROVIDER';
  const reportType =
    route?.params?.reportType ||
    (isProvider ? 'CUSTOMER_COMPLAINT' : 'PROVIDER_COMPLAINT');

  const prefilledBookingId = route?.params?.bookingId || '';
  const prefilledReportedUserId = route?.params?.reportedUserId || '';
  const prefilledCategory = route?.params?.category || '';

  // Form states
  const [targets, setTargets] = useState<TargetItem[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(true);
  const [selectedTarget, setSelectedTarget] = useState<TargetItem | null>(null);

  const [category, setCategory] = useState<string>(prefilledCategory);
  const [description, setDescription] = useState<string>('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Success state
  const [submittedData, setSubmittedData] = useState<{
    complaintNumber: string;
    status: string;
    createdAt: string;
  } | null>(null);

  const [supportPhone, setSupportPhone] = useState<string>('+918120966578');

  useEffect(() => {
    fetchTargets();
    fetchSupportPhone();
  }, []);

  const fetchSupportPhone = async () => {
    try {
      const res = await api.get('/support/config');
      if (res.data?.success && res.data.config?.supportPhoneNumber) {
        setSupportPhone(res.data.config.supportPhoneNumber);
      }
    } catch (e) {
      // ignore
    }
  };

  const fetchTargets = async () => {
    try {
      setLoadingTargets(true);
      const res = await api.get('/support/targets');
      if (res.data?.success && Array.isArray(res.data.targets)) {
        setTargets(res.data.targets);
        if (prefilledBookingId) {
          const match = res.data.targets.find(
            (t: TargetItem) =>
              t.bookingId === prefilledBookingId ||
              (prefilledReportedUserId && t.id === prefilledReportedUserId)
          );
          if (match) setSelectedTarget(match);
        }
      }
    } catch (err: any) {
      console.log('Error fetching support targets:', err);
    } finally {
      setLoadingTargets(false);
    }
  };

  const customerCategories = [
    'Provider did not arrive',
    'Provider was late',
    'Provider behaved badly',
    'Professional misconduct',
    'Service quality problem',
    'Wrong/inappropriate behavior',
    'Payment issue',
    'Asked for extra money',
    'Safety concern',
    'Harassment',
    'Other',
  ];

  const providerCategories = [
    'Customer unavailable',
    'Wrong location',
    'Abusive behavior',
    'Payment issue',
    'Safety concern',
    'Other',
  ];

  const ticketCategories = [
    'Booking Help',
    'Payment issue',
    'Refund status',
    'Account issue',
    'Technical bug',
    'Other',
  ];

  const currentCategories =
    reportType === 'GENERAL_TICKET'
      ? ticketCategories
      : isProvider
      ? providerCategories
      : customerCategories;

  const isSafetyIssue =
    category.toLowerCase().includes('safety') ||
    category.toLowerCase().includes('harass') ||
    category.toLowerCase().includes('misconduct');

  const handlePickAttachment = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'Please allow gallery access to upload evidence.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.7,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const uri = result.assets[0].uri;
        setAttachments((prev) => [...prev, uri]);
      }
    } catch (e) {
      Alert.alert('Upload Error', 'Failed to pick evidence image.');
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (reportType !== 'GENERAL_TICKET' && !selectedTarget) {
      Alert.alert('Selection Required', `Please select the ${isProvider ? 'customer' : 'provider'} involved.`);
      return;
    }

    if (!category) {
      Alert.alert('Category Required', 'Please select a complaint category.');
      return;
    }

    if (!description.trim() || description.trim().length < 10) {
      Alert.alert('Details Required', 'Please describe what happened with at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        type: reportType,
        category,
        description: description.trim(),
        attachments,
      };

      if (selectedTarget) {
        payload.bookingId = selectedTarget.bookingId;
        payload.reportedUserId = selectedTarget.id;
      }

      const res = await api.post('/support/complaints', payload);
      if (res.data?.success && res.data.complaint) {
        setSubmittedData({
          complaintNumber: res.data.complaint.complaintNumber,
          status: res.data.complaint.status,
          createdAt: new Date().toLocaleString(),
        });
      } else {
        throw new Error(res.data?.message || 'Failed to submit complaint.');
      }
    } catch (err: any) {
      Alert.alert(
        'Submission Error',
        err.response?.data?.message || err.message || 'Unable to submit report. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Render Success Screen after submission
  if (submittedData) {
    return (
      <View style={styles.successContainer}>
        <View style={styles.successCard}>
          <View style={styles.successIconCircle}>
            <Ionicons name="shield-checkmark" size={44} color="#16a34a" />
          </View>
          <Text style={styles.successTitle}>Report Submitted Successfully</Text>
          <Text style={styles.successSub}>
            Your complaint has been logged and assigned to the CarePulse Trust & Safety team.
          </Text>

          <View style={styles.ticketDetailsBox}>
            <View style={styles.ticketRow}>
              <Text style={styles.ticketRowLabel}>Ticket Number</Text>
              <Text style={styles.ticketRowValue}>{submittedData.complaintNumber}</Text>
            </View>
            <View style={styles.ticketRow}>
              <Text style={styles.ticketRowLabel}>Current Status</Text>
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>{submittedData.status}</Text>
              </View>
            </View>
            <View style={styles.ticketRow}>
              <Text style={styles.ticketRowLabel}>Submitted At</Text>
              <Text style={styles.ticketRowLabelSub}>{submittedData.createdAt}</Text>
            </View>
          </View>

          <View style={styles.successBtnRow}>
            <TouchableOpacity
              style={styles.trackBtn}
              onPress={() => {
                navigation.replace('MySupportRequests');
              }}
            >
              <Ionicons name="folder-open-outline" size={18} color="#ffffff" />
              <Text style={styles.trackBtnText}>Track Complaint</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.doneBtn}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.doneBtnText}>Back to Help Center</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>
            {reportType === 'GENERAL_TICKET'
              ? 'Create Support Ticket'
              : isProvider
              ? 'Report a Customer'
              : 'Report a Provider'}
          </Text>
          <Text style={styles.headerSubtitle}>Confidential Trust & Safety Resolution</Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {/* Section 1: Who are you reporting? */}
        {reportType !== 'GENERAL_TICKET' && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>
              1. Who are you reporting?
            </Text>
            <Text style={styles.sectionSubtitle}>
              Select the appointment and {isProvider ? 'customer' : 'specialist'} linked to this issue.
            </Text>

            {loadingTargets ? (
              <View style={styles.loaderWrap}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.loaderText}>Loading your appointments...</Text>
              </View>
            ) : targets.length === 0 ? (
              <View style={styles.emptyTargetWrap}>
                <Ionicons name="information-circle-outline" size={26} color={Colors.textLight} />
                <Text style={styles.emptyTargetText}>
                  No recent bookings found to file a report against.
                </Text>
              </View>
            ) : (
              <View style={styles.targetsList}>
                {targets.map((item) => {
                  const isSelected = selectedTarget?.bookingId === item.bookingId;
                  return (
                    <TouchableOpacity
                      key={item.bookingId}
                      style={[styles.targetCard, isSelected && styles.targetCardSelected]}
                      activeOpacity={0.7}
                      onPress={() => setSelectedTarget(item)}
                    >
                      <View style={styles.targetRadio}>
                        {isSelected && <View style={styles.targetRadioDot} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.targetName}>{item.name}</Text>
                        <Text style={styles.targetService}>{item.serviceName}</Text>
                        <Text style={styles.targetMeta}>
                          Booking #{item.bookingNumber || item.bookingId.slice(-6)} • {item.date}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* Section 2: What happened? */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {reportType === 'GENERAL_TICKET' ? '1. Select Category' : '2. What happened?'}
          </Text>
          <Text style={styles.sectionSubtitle}>Choose the issue that best fits your concern:</Text>

          <View style={styles.categoriesWrap}>
            {currentCategories.map((cat) => {
              const isSelected = category === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.categoryBadge, isSelected && styles.categoryBadgeSelected]}
                  onPress={() => setCategory(cat)}
                >
                  <Text
                    style={[
                      styles.categoryBadgeText,
                      isSelected && styles.categoryBadgeTextSelected,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Emergency Safety Alert if safety category chosen */}
        {isSafetyIssue && (
          <View style={styles.emergencyBox}>
            <View style={styles.emergencyHeaderRow}>
              <Ionicons name="warning" size={22} color="#dc2626" />
              <Text style={styles.emergencyTitle}>Immediate Safety Alert</Text>
            </View>
            <Text style={styles.emergencyNotice}>
              If you are in immediate physical danger, please contact local emergency police services first. Vitlojas takes safety allegations with zero tolerance.
            </Text>
            <View style={styles.emergencyBtnRow}>
              <TouchableOpacity
                style={styles.emergencyDialBtn}
                onPress={() => Linking.openURL('tel:112')}
              >
                <Ionicons name="call" size={16} color="#ffffff" />
                <Text style={styles.emergencyDialText}>Dial 112 (Emergency)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.emergencyHelplineBtn}
                onPress={() => {
                  const cleaned = supportPhone.replace(/[^0-9+]/g, '');
                  Linking.openURL(`tel:${cleaned}`).catch(() => {
                    Alert.alert('Support', supportPhone);
                  });
                }}
              >
                <Ionicons name="headset" size={16} color="#1e293b" />
                <Text style={styles.emergencyHelplineText}>Call Helpline</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Section 3: Describe the problem */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {reportType === 'GENERAL_TICKET' ? '2. Describe your request' : '3. Describe the problem'}
          </Text>
          <Text style={styles.sectionSubtitle}>
            Provide specific dates, facts, or context to help our investigation:
          </Text>
          <TextInput
            style={styles.descInput}
            placeholder="Type detailed description here (minimum 10 characters)..."
            placeholderTextColor={Colors.textLight}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={5}
            textAlignVertical="top"
          />
        </View>

        {/* Section 4: Attachments */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {reportType === 'GENERAL_TICKET' ? '3. Attach Evidence (Optional)' : '4. Attach Evidence (Optional)'}
          </Text>
          <Text style={styles.sectionSubtitle}>
            Upload screenshots, invoices, or photos supporting your complaint.
          </Text>

          <View style={styles.attachmentsRow}>
            {attachments.map((uri, index) => (
              <View key={index} style={styles.attachmentThumbWrap}>
                <Image source={{ uri }} style={styles.attachmentThumb} />
                <TouchableOpacity
                  style={styles.removeAttachmentBtn}
                  onPress={() => handleRemoveAttachment(index)}
                >
                  <Ionicons name="close" size={14} color="#ffffff" />
                </TouchableOpacity>
              </View>
            ))}

            {attachments.length < 3 && (
              <TouchableOpacity
                style={styles.addAttachmentBtn}
                onPress={handlePickAttachment}
              >
                <Ionicons name="camera-outline" size={24} color={Colors.primary} />
                <Text style={styles.addAttachmentText}>Add Photo</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Ionicons name="shield-checkmark-outline" size={20} color="#ffffff" />
              <Text style={styles.submitButtonText}>
                {reportType === 'GENERAL_TICKET' ? 'Submit Ticket' : 'Submit Official Report'}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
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
    paddingHorizontal: 16,
    paddingTop: 54,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    padding: 6,
    marginRight: 6,
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  headerSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 12,
    lineHeight: 16,
  },
  loaderWrap: {
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  loaderText: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  emptyTargetWrap: {
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyTargetText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
  targetsList: {
    gap: 10,
  },
  targetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
  },
  targetCardSelected: {
    backgroundColor: '#eff6ff',
    borderColor: Colors.primary,
  },
  targetRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetRadioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
  targetName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  targetService: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  targetMeta: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  categoriesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  categoryBadgeSelected: {
    backgroundColor: '#eff6ff',
    borderColor: Colors.primary,
  },
  categoryBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMain,
  },
  categoryBadgeTextSelected: {
    color: Colors.primary,
    fontWeight: '700',
  },
  emergencyBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  emergencyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emergencyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#dc2626',
  },
  emergencyNotice: {
    fontSize: 12,
    color: '#991b1b',
    lineHeight: 17,
  },
  emergencyBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  emergencyDialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#dc2626',
    paddingVertical: 9,
    borderRadius: 10,
  },
  emergencyDialText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  emergencyHelplineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 9,
    borderRadius: 10,
  },
  emergencyHelplineText: {
    color: '#1e293b',
    fontSize: 12,
    fontWeight: '700',
  },
  descInput: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    fontSize: 13,
    color: Colors.textMain,
    minHeight: 120,
  },
  attachmentsRow: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  attachmentThumbWrap: {
    position: 'relative',
    width: 72,
    height: 72,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  attachmentThumb: {
    width: '100%',
    height: '100%',
  },
  removeAttachmentBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addAttachmentBtn: {
    width: 72,
    height: 72,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#93c5fd',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0f9ff',
    gap: 4,
  },
  addAttachmentText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.primary,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#dc2626',
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  successContainer: {
    flex: 1,
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  successCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 3,
  },
  successIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
    textAlign: 'center',
    marginBottom: 8,
  },
  successSub: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  ticketDetailsBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 24,
    gap: 10,
  },
  ticketRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketRowLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  ticketRowLabelSub: {
    fontSize: 11,
    color: Colors.textLight,
  },
  ticketRowValue: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  statusPill: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#d97706',
  },
  successBtnRow: {
    width: '100%',
    gap: 10,
  },
  trackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 12,
  },
  trackBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  doneBtn: {
    alignItems: 'center',
    paddingVertical: 11,
  },
  doneBtnText: {
    color: Colors.textMuted,
    fontSize: 13,
    fontWeight: '700',
  },
});
