import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, SkeletonCard, useToast } from '../../components/ui';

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
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const isProvider = user?.role === 'PROVIDER';
  const reportType =
    route?.params?.reportType ||
    (isProvider ? 'CUSTOMER_COMPLAINT' : 'PROVIDER_COMPLAINT');

  const prefilledBookingId = route?.params?.bookingId || '';
  const prefilledReportedUserId = route?.params?.reportedUserId || '';
  const prefilledCategory = route?.params?.category || '';

  const [targets, setTargets] = useState<TargetItem[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(true);
  const [selectedTarget, setSelectedTarget] = useState<TargetItem | null>(null);

  const [category, setCategory] = useState<string>(prefilledCategory);
  const [description, setDescription] = useState<string>('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formErrors, setFormErrors] = useState<{
    target?: string;
    category?: string;
    description?: string;
  }>({});

  const descRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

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
    } catch {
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
        toast.error('Allow photo library access to upload supporting evidence.');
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
    } catch {
      toast.error('Failed to pick evidence image.');
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    const errors: { target?: string; category?: string; description?: string } = {};
    if (reportType !== 'GENERAL_TICKET' && !selectedTarget) {
      errors.target = `Select the ${isProvider ? 'customer' : 'provider'} booking involved.`;
    }
    if (!category) {
      errors.category = 'Select a complaint category.';
    }
    if (!description.trim() || description.trim().length < 10) {
      errors.description = 'Describe what happened using at least 10 characters.';
    }

    if (errors.target || errors.category || errors.description) {
      setFormErrors(errors);
      if (errors.description && !errors.target && !errors.category) {
        descRef.current?.focus();
      }
      toast.error('Fix the highlighted fields before submitting.');
      return;
    }

    setFormErrors({});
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
      toast.error(err.response?.data?.message || err.message || 'Unable to submit report. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedData) {
    return (
      <View style={[styles.successContainer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.successCard}>
          <View style={styles.successIconCircle}>
            <Ionicons name="shield-checkmark" size={40} color={Palette.successText} />
          </View>
          <Text style={styles.successTitle}>Report Submitted</Text>
          <Text style={styles.successSub}>
            Your complaint has been logged and assigned to the Vitlojas Trust &amp; Safety team.
          </Text>

          <View style={styles.ticketDetailsBox}>
            <View style={styles.ticketRow}>
              <Text style={styles.ticketRowLabel}>Ticket Number</Text>
              <Text style={styles.ticketRowValue}>{submittedData.complaintNumber}</Text>
            </View>
            <View style={styles.ticketRow}>
              <Text style={styles.ticketRowLabel}>Current Status</Text>
              <Badge label={submittedData.status} variant="warning" />
            </View>
            <View style={styles.ticketRow}>
              <Text style={styles.ticketRowLabel}>Submitted At</Text>
              <Text style={styles.ticketRowLabelSub}>{submittedData.createdAt}</Text>
            </View>
          </View>

          <View style={styles.successBtnRow}>
            <Button
              title="Track Complaint"
              variant="primary"
              size="md"
              leftIcon={<Ionicons name="folder-open-outline" size={18} color={Palette.textInverse} />}
              onPress={() => navigation.replace('MySupportRequests')}
              fullWidth
            />
            <Button
              title="Back to Help Center"
              variant="secondary"
              size="md"
              onPress={() => navigation.goBack()}
              fullWidth
            />
          </View>
        </View>
      </View>
    );
  }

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
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>
            {reportType === 'GENERAL_TICKET'
              ? 'Create Support Ticket'
              : isProvider
              ? 'Report a Customer'
              : 'Report a Provider'}
          </Text>
          <Text style={styles.headerSubtitle}>Confidential Trust &amp; Safety Resolution</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {reportType !== 'GENERAL_TICKET' && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>1. Who are you reporting?</Text>
            <Text style={styles.sectionSubtitle}>
              Select the appointment and {isProvider ? 'customer' : 'specialist'} linked to this issue.
            </Text>

            {loadingTargets ? (
              <SkeletonCard />
            ) : targets.length === 0 ? (
              <View style={styles.emptyTargetWrap}>
                <Ionicons name="information-circle-outline" size={26} color={Palette.textSubtle} />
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
                      onPress={() => {
                        setSelectedTarget(item);
                        setFormErrors((p) => ({ ...p, target: undefined }));
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isSelected }}
                    >
                      <View style={[styles.targetRadio, isSelected && styles.targetRadioSelected]}>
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
            {formErrors.target ? <Text style={styles.fieldError}>{formErrors.target}</Text> : null}
          </View>
        )}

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
                  onPress={() => {
                    setCategory(cat);
                    setFormErrors((p) => ({ ...p, category: undefined }));
                  }}
                  accessibilityRole="button"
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
          {formErrors.category ? (
            <Text style={styles.fieldError}>{formErrors.category}</Text>
          ) : null}
        </View>

        {isSafetyIssue && (
          <View style={styles.emergencyBox}>
            <View style={styles.emergencyHeaderRow}>
              <Ionicons name="warning" size={22} color={Palette.dangerText} />
              <Text style={styles.emergencyTitle}>Immediate Safety Alert</Text>
            </View>
            <Text style={styles.emergencyNotice}>
              If you are in immediate physical danger, contact local emergency police services first. Vitlojas enforces zero tolerance for misconduct.
            </Text>
            <View style={styles.emergencyBtnRow}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Dial 112"
                  variant="danger"
                  size="sm"
                  leftIcon={<Ionicons name="call" size={16} color={Palette.textInverse} />}
                  onPress={() => Linking.openURL('tel:112')}
                  fullWidth
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Call Helpline"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Ionicons name="headset" size={16} color={Palette.text} />}
                  onPress={() => {
                    const cleaned = supportPhone.replace(/[^0-9+]/g, '');
                    Linking.openURL(`tel:${cleaned}`).catch(() => {
                      toast.info(`Support helpline: ${supportPhone}`);
                    });
                  }}
                  fullWidth
                />
              </View>
            </View>
          </View>
        )}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {reportType === 'GENERAL_TICKET' ? '2. Describe your request' : '3. Describe the problem'}
          </Text>
          <Text style={styles.sectionSubtitle}>
            Provide specific dates, facts, or context to help our investigation:
          </Text>
          <TextInput
            ref={descRef}
            style={[styles.descInput, formErrors.description && styles.descInputError]}
            placeholder="Describe what happened (minimum 10 characters)..."
            placeholderTextColor={Palette.textSubtle}
            value={description}
            onChangeText={(v) => {
              setDescription(v);
              if (formErrors.description && v.trim().length >= 10) {
                setFormErrors((p) => ({ ...p, description: undefined }));
              }
            }}
            onBlur={() => {
              if (!description.trim() || description.trim().length < 10) {
                setFormErrors((p) => ({
                  ...p,
                  description: 'Describe what happened using at least 10 characters.',
                }));
              }
            }}
            multiline
            numberOfLines={5}
            textAlignVertical="top"
          />
          {formErrors.description ? (
            <Text style={styles.fieldError}>{formErrors.description}</Text>
          ) : null}
        </View>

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
                  accessibilityRole="button"
                  accessibilityLabel={`Remove attachment ${index + 1}`}
                >
                  <Ionicons name="close" size={16} color={Palette.textInverse} />
                </TouchableOpacity>
              </View>
            ))}

            {attachments.length < 3 && (
              <TouchableOpacity
                style={styles.addAttachmentBtn}
                onPress={handlePickAttachment}
                accessibilityRole="button"
                accessibilityLabel="Add supporting photo"
              >
                <Ionicons name="camera-outline" size={24} color={Palette.primary} />
                <Text style={styles.addAttachmentText}>Add Photo</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <Button
          title={reportType === 'GENERAL_TICKET' ? 'Submit Ticket' : 'Submit Official Report'}
          variant="danger"
          size="lg"
          loading={submitting}
          loadingText="Submitting report..."
          leftIcon={<Ionicons name="shield-checkmark-outline" size={20} color={Palette.textInverse} />}
          onPress={handleSubmit}
          fullWidth
        />
      </ScrollView>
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
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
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
    marginRight: Spacing[3],
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing[4],
    gap: Spacing[4],
  },
  sectionCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  sectionTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[1],
  },
  sectionSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginBottom: Spacing[3],
    lineHeight: 18,
  },
  emptyTargetWrap: {
    alignItems: 'center',
    padding: Spacing[4],
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  emptyTargetText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: Spacing[2],
    textAlign: 'center',
  },
  targetsList: {
    gap: Spacing[2],
  },
  targetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    gap: Spacing[3],
  },
  targetCardSelected: {
    backgroundColor: Palette.infoBg,
    borderColor: Palette.primary,
  },
  targetRadio: {
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Palette.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetRadioSelected: {
    borderColor: Palette.primary,
  },
  targetRadioDot: {
    width: 10,
    height: 10,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
  },
  targetName: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  targetService: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  targetMeta: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  categoriesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing[2],
  },
  categoryBadge: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    justifyContent: 'center',
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  categoryBadgeSelected: {
    backgroundColor: Palette.infoBg,
    borderColor: Palette.primary,
  },
  categoryBadgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
  },
  categoryBadgeTextSelected: {
    color: Palette.primary,
    fontWeight: '700',
  },
  emergencyBox: {
    backgroundColor: Palette.dangerBg,
    borderWidth: 1,
    borderColor: Palette.dangerBorder,
    borderRadius: Radius.md,
    padding: Spacing[4],
    gap: Spacing[3],
  },
  emergencyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  emergencyTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Palette.dangerText,
  },
  emergencyNotice: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    lineHeight: 18,
  },
  emergencyBtnRow: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  descInput: {
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    minHeight: 120,
  },
  descInputError: {
    borderColor: Palette.danger,
  },
  fieldError: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    marginTop: Spacing[2],
  },
  attachmentsRow: {
    flexDirection: 'row',
    gap: Spacing[3],
    flexWrap: 'wrap',
  },
  attachmentThumbWrap: {
    position: 'relative',
    width: 80,
    height: 80,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  attachmentThumb: {
    width: '100%',
    height: '100%',
  },
  removeAttachmentBtn: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addAttachmentBtn: {
    width: 80,
    height: 80,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    borderColor: Palette.infoBorder,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.infoBg,
    gap: Spacing[1],
  },
  addAttachmentText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  successContainer: {
    flex: 1,
    backgroundColor: Palette.bg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing[4],
  },
  successCard: {
    width: '100%',
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    padding: Spacing[6],
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.border,
  },
  successIconCircle: {
    width: 72,
    height: 72,
    borderRadius: Radius.full,
    backgroundColor: Palette.successBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[4],
  },
  successTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.text,
    textAlign: 'center',
    marginBottom: Spacing[2],
  },
  successSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing[4],
  },
  ticketDetailsBox: {
    width: '100%',
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.md,
    padding: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[6],
    gap: Spacing[2],
  },
  ticketRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketRowLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '600',
  },
  ticketRowLabelSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
  },
  ticketRowValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Palette.primary,
  },
  successBtnRow: {
    width: '100%',
    gap: Spacing[2],
  },
});
