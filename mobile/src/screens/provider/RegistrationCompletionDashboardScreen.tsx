import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { translations, LanguageCode } from '../../constants/translations';
import { DocumentUploader } from '../../components/common/DocumentUploader';
import { ProfilePhotoUploader } from '../../components/common/ProfilePhotoUploader';

export const RegistrationCompletionDashboardScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const { user, refreshUser } = useAuth();
  const [lang, setLang] = useState<LanguageCode>('en');
  const t = translations[lang];

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [data, setData] = useState<any>(null);

  // Active expanded section for inline editing (1 = Personal, 2 = Professional, 3 = Documents, 4 = Bank)
  const [expandedSection, setExpandedSection] = useState<number | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    fullName: '',
    gender: 'UNDISCLOSED',
    city: '',
    qualification: '',
    collegeName: '',
    experienceType: 'YEARS',
    experienceValue: 1,
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
  });

  const fetchProgress = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.get('/providers/registration-progress');
      if (res.data?.success) {
        setData(res.data);
        const p = res.data.profile || {};
        const b = res.data.breakdown?.sections?.bank || {};
        setFormData({
          fullName: p.fullName || '',
          gender: p.gender || 'UNDISCLOSED',
          city: p.city || '',
          qualification: p.qualification || '',
          collegeName: p.education?.collegeName || '',
          experienceType: p.experienceType || 'YEARS',
          experienceValue: p.experienceValue || 1,
          accountHolderName: b.accountHolderName || '',
          accountNumber: '',
          ifscCode: b.ifscCode || '',
          bankName: b.bankName || '',
        });
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to load registration progress');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProgress();
  }, []);

  // Jump to specific step from route params if specified
  useEffect(() => {
    if (route.params?.step) {
      setExpandedSection(Number(route.params.step));
    }
  }, [route.params?.step]);

  const handleSaveSection = async (stepNum: number) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const payload: any = { step: stepNum };
      if (stepNum === 1) {
        payload.fullName = formData.fullName;
        payload.gender = formData.gender;
        payload.city = formData.city;
      } else if (stepNum === 2) {
        payload.qualification = formData.qualification;
        payload.experienceType = formData.experienceType;
        payload.experienceValue = formData.experienceValue;
        payload.education = {
          collegeName: formData.collegeName,
          courseName: formData.qualification,
        };
      } else if (stepNum === 4) {
        payload.bankDetails = {
          accountHolderName: formData.accountHolderName,
          accountNumber: formData.accountNumber,
          ifscCode: formData.ifscCode,
          bankName: formData.bankName,
        };
      }

      const res = await api.post('/providers/save-registration-progress', payload);
      if (res.data?.success) {
        await fetchProgress();
        setExpandedSection(null);
        Alert.alert('Saved', lang === 'hi' ? 'विवरण सुरक्षित कर लिया गया है।' : 'Details saved successfully.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save progress.');
    } finally {
      setSaving(false);
    }
  };

  const handleDocumentUploaded = async (docId: string, docType: string) => {
    try {
      const payload: any = { step: 3 };
      if (docType === 'AADHAAR') payload.aadhaarDocId = docId;
      else if (docType === 'PAN') payload.panDocId = docId;
      else if (docType === 'DEGREE') payload.degreeDocId = docId;
      else if (docType === 'PROFILE_PHOTO') payload.profilePhotoDocId = docId;

      await api.post('/providers/save-registration-progress', payload);
      await fetchProgress();
      Alert.alert('Success', lang === 'hi' ? 'दस्तावेज़ सफलतापूर्वक सहेजा गया।' : 'Document saved successfully.');
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.message || 'Failed to associate document');
    }
  };

  const handleSubmitFinal = async () => {
    Alert.alert(
      lang === 'hi' ? 'पुष्टि करें' : 'Confirm Submission',
      lang === 'hi'
        ? 'क्या आप अपना आवेदन एडमिन सत्यापन के लिए जमा करना चाहते हैं?'
        : 'Are you sure you want to submit your profile for Admin verification?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: lang === 'hi' ? 'सबमिट करें' : 'Submit',
          onPress: async () => {
            setSubmitting(true);
            try {
              const res = await api.post('/providers/submit-registration');
              if (res.data?.success) {
                Alert.alert(
                  lang === 'hi' ? 'सबमिशन सफल' : 'Submitted Successfully',
                  lang === 'hi'
                    ? 'आपका पंजीकरण सत्यापन के लिए जमा कर दिया गया है।'
                    : 'Your registration has been submitted and is awaiting admin approval.'
                );
                if (refreshUser) refreshUser();
                await fetchProgress();
              }
            } catch (err: any) {
              Alert.alert('Error', err.response?.data?.message || 'Failed to submit registration');
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading registration status...</Text>
      </View>
    );
  }

  const breakdown = data?.breakdown || {};
  const sections = breakdown.sections || {};
  const progressPct = breakdown.progressPercentage || 0;
  const isComplete = progressPct === 100 || breakdown.status === 'VERIFIED' || breakdown.status === 'PENDING_VERIFICATION';

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
      case 'VERIFIED':
        return { label: t.statusCompletedBadge, bg: '#dcfce7', color: '#166534', icon: 'checkmark-circle' };
      case 'UNDER_REVIEW':
        return { label: t.statusUnderReviewBadge, bg: '#dbeafe', color: '#1e40af', icon: 'time' };
      case 'REJECTED':
      case 'ACTION_REQUIRED':
        return { label: t.statusRejectedBadge, bg: '#fee2e2', color: '#991b1b', icon: 'alert-circle' };
      case 'READY_TO_SUBMIT':
        return { label: t.statusReadyToSubmitBadge, bg: '#fef3c7', color: '#92400e', icon: 'checkmark' };
      case 'INCOMPLETE':
        return { label: t.statusIncompleteBadge, bg: '#ffedd5', color: '#c2410c', icon: 'alert-circle' };
      case 'LOCKED':
        return { label: t.statusLockedBadge, bg: '#f1f5f9', color: '#64748b', icon: 'lock-closed' };
      default:
        return { label: t.statusNotStartedBadge, bg: '#f1f5f9', color: '#94a3b8', icon: 'ellipse-outline' };
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      {/* Language Switcher Bar */}
      <View style={styles.langBar}>
        <TouchableOpacity
          style={styles.langBtn}
          onPress={() => setLang(lang === 'en' ? 'hi' : 'en')}
        >
          <Ionicons name="language" size={16} color={Colors.primary} />
          <Text style={styles.langBtnText}>
            {lang === 'en' ? 'हिंदी में बदलें (Hindi)' : 'Switch to English'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Header Banner */}
      <View style={styles.headerCard}>
        <Text style={styles.brandSubtitle}>VITLOJAS PROVIDER ONBOARDING</Text>
        <Text style={styles.headerTitle}>{t.dashTitle}</Text>
        <Text style={styles.headerSub}>{t.dashSubtitle}</Text>

        <View style={styles.progressRow}>
          <View>
            <Text style={styles.progressLabel}>{t.overallProgress}</Text>
            <Text style={[styles.progressNumber, { color: progressPct >= 80 ? Colors.success : Colors.primary }]}>
              {progressPct}%
            </Text>
          </View>

          {!isComplete && (
            <TouchableOpacity
              style={styles.continueBtn}
              onPress={() => setExpandedSection(breakdown.firstIncompleteStep || 1)}
            >
              <Text style={styles.continueBtnText}>{t.continueRegistrationBtn}</Text>
              <Ionicons name="arrow-forward" size={16} color="#ffffff" />
            </TouchableOpacity>
          )}
        </View>

        {/* Dynamic Progress Bar */}
        <View style={styles.progressBarTrack}>
          <View
            style={[
              styles.progressBarFill,
              {
                width: `${progressPct}%`,
                backgroundColor: progressPct >= 80 ? Colors.success : progressPct >= 50 ? '#f59e0b' : Colors.primary,
              },
            ]}
          />
        </View>

        {/* Missing Requirements List */}
        {breakdown.missingRequirements?.length > 0 && (
          <View style={styles.alertBoxWarning}>
            <Text style={styles.alertTitleWarning}>{t.pendingRequirementsLabel}</Text>
            {breakdown.missingRequirements.map((req: string, idx: number) => (
              <Text key={idx} style={styles.alertItemWarning}>
                • {req}
              </Text>
            ))}
          </View>
        )}

        {/* Rejected Documents Alert */}
        {breakdown.rejectedDocuments?.length > 0 && (
          <View style={styles.alertBoxDanger}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Ionicons name="alert-circle" size={18} color="#991b1b" />
              <Text style={styles.alertTitleDanger}>{t.rejectedDocsAlertLabel}</Text>
            </View>
            {breakdown.rejectedDocuments.map((doc: any, idx: number) => (
              <Text key={idx} style={styles.alertItemDanger}>
                • <Text style={{ fontWeight: '700' }}>{doc.documentType}</Text>: {doc.rejectionReason}
              </Text>
            ))}
          </View>
        )}
      </View>

      {/* 5 CHECKLIST CARDS */}

      {/* CARD 1: PERSONAL DETAILS */}
      <View style={styles.checklistCard}>
        <View style={styles.cardTopRow}>
          <View style={styles.cardIconBox}>
            <Ionicons name="person" size={20} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t.sectionPersonalTitle}</Text>
            <Text style={styles.cardSubtitle}>{t.sectionPersonalSub}</Text>
          </View>
          {(() => {
            const b = getStatusBadge(sections.personal?.status);
            return (
              <View style={[styles.badgePill, { backgroundColor: b.bg }]}>
                <Ionicons name={b.icon as any} size={12} color={b.color} />
                <Text style={[styles.badgePillText, { color: b.color }]}>{b.label}</Text>
              </View>
            );
          })()}
        </View>

        <TouchableOpacity
          style={styles.expandToggle}
          onPress={() => setExpandedSection(expandedSection === 1 ? null : 1)}
        >
          <Text style={styles.expandToggleText}>
            {expandedSection === 1 ? 'Hide Details ▲' : 'View / Edit Details ▼'}
          </Text>
        </TouchableOpacity>

        {expandedSection === 1 && (
          <View style={styles.editSection}>
            <Text style={styles.inputLabel}>{t.fullNameLabel}</Text>
            <TextInput
              style={styles.input}
              value={formData.fullName}
              onChangeText={(v) => setFormData({ ...formData, fullName: v })}
              placeholder={t.fullNamePlaceholder}
            />

            <Text style={styles.inputLabel}>{t.cityLabel}</Text>
            <TextInput
              style={styles.input}
              value={formData.city}
              onChangeText={(v) => setFormData({ ...formData, city: v })}
              placeholder={t.cityPlaceholder}
            />

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => handleSaveSection(1)}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Personal Details'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* CARD 2: PROFESSIONAL DETAILS */}
      <View style={styles.checklistCard}>
        <View style={styles.cardTopRow}>
          <View style={[styles.cardIconBox, { backgroundColor: '#ccfbf1' }]}>
            <Ionicons name="school" size={20} color="#0d9488" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t.sectionProfessionalTitle}</Text>
            <Text style={styles.cardSubtitle}>{t.sectionProfessionalSub}</Text>
          </View>
          {(() => {
            const b = getStatusBadge(sections.professional?.status);
            return (
              <View style={[styles.badgePill, { backgroundColor: b.bg }]}>
                <Ionicons name={b.icon as any} size={12} color={b.color} />
                <Text style={[styles.badgePillText, { color: b.color }]}>{b.label}</Text>
              </View>
            );
          })()}
        </View>

        <TouchableOpacity
          style={styles.expandToggle}
          onPress={() => setExpandedSection(expandedSection === 2 ? null : 2)}
        >
          <Text style={styles.expandToggleText}>
            {expandedSection === 2 ? 'Hide Details ▲' : 'View / Edit Details ▼'}
          </Text>
        </TouchableOpacity>

        {expandedSection === 2 && (
          <View style={styles.editSection}>
            <Text style={styles.inputLabel}>{t.qualificationLabel}</Text>
            <TextInput
              style={styles.input}
              value={formData.qualification}
              onChangeText={(v) => setFormData({ ...formData, qualification: v })}
              placeholder={t.qualificationPlaceholder}
            />

            <Text style={styles.inputLabel}>{t.collegeNameLabel}</Text>
            <TextInput
              style={styles.input}
              value={formData.collegeName}
              onChangeText={(v) => setFormData({ ...formData, collegeName: v })}
              placeholder={t.collegeNamePlaceholder}
            />

            <Text style={styles.inputLabel}>{t.experienceValueLabel} (Years)</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={String(formData.experienceValue)}
              onChangeText={(v) => setFormData({ ...formData, experienceValue: parseInt(v, 10) || 0 })}
            />

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => handleSaveSection(2)}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Professional Details'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* CARD 3: DOCUMENTS */}
      <View style={styles.checklistCard}>
        <View style={styles.cardTopRow}>
          <View style={[styles.cardIconBox, { backgroundColor: '#fef3c7' }]}>
            <Ionicons name="document-text" size={20} color="#b45309" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t.sectionDocumentsTitle}</Text>
            <Text style={styles.cardSubtitle}>{t.sectionDocumentsSub}</Text>
          </View>
          {(() => {
            const b = getStatusBadge(sections.documents?.status);
            return (
              <View style={[styles.badgePill, { backgroundColor: b.bg }]}>
                <Ionicons name={b.icon as any} size={12} color={b.color} />
                <Text style={[styles.badgePillText, { color: b.color }]}>{b.label}</Text>
              </View>
            );
          })()}
        </View>

        <TouchableOpacity
          style={styles.expandToggle}
          onPress={() => setExpandedSection(expandedSection === 3 ? null : 3)}
        >
          <Text style={styles.expandToggleText}>
            {expandedSection === 3 ? 'Hide Uploads ▲' : 'Upload / Replace Documents ▼'}
          </Text>
        </TouchableOpacity>

        {expandedSection === 3 && (
          <View style={styles.editSection}>
            <ProfilePhotoUploader
              label={lang === 'hi' ? 'प्रोफाइल फोटो / सेल्फी (अनिवार्य)' : 'Profile Photograph / Selfie'}
              sublabel={lang === 'hi' ? 'अपनी स्पष्ट फोटो अपलोड करें (JPG/PNG/WEBP)' : 'Capture or select a clear headshot (Required)'}
              required
              docId={data?.profile?.profilePhotoDocId || data?.profile?.selfieDocId || undefined}
              onPhotoUploaded={(docId: string) => handleDocumentUploaded(docId, 'PROFILE_PHOTO')}
              onPhotoRemoved={() => {}}
            />

            <DocumentUploader
              label={t.aadhaarLabel}
              documentType="AADHAAR"
              onDocumentUploaded={(docId: string) => handleDocumentUploaded(docId, 'AADHAAR')}
              onDocumentRemoved={() => {}}
            />

            <DocumentUploader
              label={t.panLabel}
              documentType="PAN"
              onDocumentUploaded={(docId: string) => handleDocumentUploaded(docId, 'PAN')}
              onDocumentRemoved={() => {}}
            />

            <DocumentUploader
              label={t.degreeLabel}
              documentType="DEGREE"
              onDocumentUploaded={(docId: string) => handleDocumentUploaded(docId, 'DEGREE')}
              onDocumentRemoved={() => {}}
            />
          </View>
        )}
      </View>

      {/* CARD 4: BANK DETAILS */}
      <View style={styles.checklistCard}>
        <View style={styles.cardTopRow}>
          <View style={[styles.cardIconBox, { backgroundColor: '#f1f5f9' }]}>
            <Ionicons name="card" size={20} color="#475569" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t.sectionBankTitle}</Text>
            <Text style={styles.cardSubtitle}>
              {sections.bank?.maskedAccountNumber
                ? `Account on file: ${sections.bank.maskedAccountNumber}`
                : t.sectionBankSub}
            </Text>
          </View>
          {(() => {
            const b = getStatusBadge(sections.bank?.status);
            return (
              <View style={[styles.badgePill, { backgroundColor: b.bg }]}>
                <Ionicons name={b.icon as any} size={12} color={b.color} />
                <Text style={[styles.badgePillText, { color: b.color }]}>{b.label}</Text>
              </View>
            );
          })()}
        </View>

        <TouchableOpacity
          style={styles.expandToggle}
          onPress={() => setExpandedSection(expandedSection === 4 ? null : 4)}
        >
          <Text style={styles.expandToggleText}>
            {expandedSection === 4 ? 'Hide Details ▲' : 'View / Edit Bank Details ▼'}
          </Text>
        </TouchableOpacity>

        {expandedSection === 4 && (
          <View style={styles.editSection}>
            <Text style={styles.inputLabel}>{t.accountHolderLabel}</Text>
            <TextInput
              style={styles.input}
              value={formData.accountHolderName}
              onChangeText={(v) => setFormData({ ...formData, accountHolderName: v })}
              placeholder={t.accountHolderPlaceholder}
            />

            <Text style={styles.inputLabel}>{t.accountNumberLabel}</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              value={formData.accountNumber}
              onChangeText={(v) => setFormData({ ...formData, accountNumber: v })}
              placeholder={t.accountNumberPlaceholder}
              keyboardType="number-pad"
            />

            <Text style={styles.inputLabel}>{t.ifscLabel}</Text>
            <TextInput
              style={styles.input}
              autoCapitalize="characters"
              maxLength={11}
              value={formData.ifscCode}
              onChangeText={(v) => setFormData({ ...formData, ifscCode: v.toUpperCase() })}
              placeholder={t.ifscPlaceholder}
            />

            <Text style={styles.inputLabel}>{t.bankNameLabel}</Text>
            <TextInput
              style={styles.input}
              value={formData.bankName}
              onChangeText={(v) => setFormData({ ...formData, bankName: v })}
              placeholder={t.bankNamePlaceholder}
            />

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => handleSaveSection(4)}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Bank Details'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* CARD 5: FINAL SUBMISSION */}
      <View style={styles.checklistCard}>
        <View style={styles.cardTopRow}>
          <View style={[styles.cardIconBox, { backgroundColor: '#ecfdf5' }]}>
            <Ionicons name="shield-checkmark" size={20} color="#059669" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t.sectionSubmissionTitle}</Text>
            <Text style={styles.cardSubtitle}>
              {isComplete ? t.submittedPendingNotice : t.sectionSubmissionSub}
            </Text>
          </View>
          {(() => {
            const b = getStatusBadge(sections.submission?.status);
            return (
              <View style={[styles.badgePill, { backgroundColor: b.bg }]}>
                <Ionicons name={b.icon as any} size={12} color={b.color} />
                <Text style={[styles.badgePillText, { color: b.color }]}>{b.label}</Text>
              </View>
            );
          })()}
        </View>

        {sections.submission?.canSubmit && (
          <TouchableOpacity
            style={[styles.submitFinalBtn, submitting && { opacity: 0.7 }]}
            onPress={handleSubmitFinal}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Ionicons name="checkmark-done-circle" size={18} color="#ffffff" />
                <Text style={styles.submitFinalBtnText}>{t.submitApplicationBtn}</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748b',
    fontWeight: '600',
  },
  langBar: {
    alignItems: 'flex-end',
    marginBottom: 12,
  },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  langBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  headerCard: {
    backgroundColor: '#ffffff',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  brandSubtitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
    marginVertical: 4,
  },
  headerSub: {
    fontSize: 13,
    color: '#64748b',
    lineHeight: 18,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 8,
  },
  progressLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  progressNumber: {
    fontSize: 26,
    fontWeight: '900',
  },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  continueBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: '#e2e8f0',
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  alertBoxWarning: {
    marginTop: 14,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fef3c7',
    padding: 12,
    borderRadius: 10,
  },
  alertTitleWarning: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400e',
    marginBottom: 4,
  },
  alertItemWarning: {
    fontSize: 12,
    color: '#b45309',
    marginTop: 2,
  },
  alertBoxDanger: {
    marginTop: 12,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    padding: 12,
    borderRadius: 10,
  },
  alertTitleDanger: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991b1b',
  },
  alertItemDanger: {
    fontSize: 12,
    color: '#7f1d1d',
    marginTop: 2,
  },
  checklistCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  badgePillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  expandToggle: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    alignItems: 'center',
  },
  expandToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  editSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 14,
  },
  saveBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  submitFinalBtn: {
    backgroundColor: Colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 14,
  },
  submitFinalBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
});
