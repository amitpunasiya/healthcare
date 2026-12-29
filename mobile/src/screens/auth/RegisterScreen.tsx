import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Button, Card, Modal } from '../../components/ui';
import { Ionicons } from '@expo/vector-icons';
import { VitlojasLogo } from '../../components/common/VitlojasLogo';
import { ProfilePhotoUploader } from '../../components/common/ProfilePhotoUploader';
import { DocumentUploader } from '../../components/common/DocumentUploader';
import { extractIndianMobileDigits, isTenDigitMobile } from '../../utils/phoneUtils';
import { translations, LanguageCode } from '../../constants/translations';

type RegistrationRole = 'CUSTOMER' | 'PROVIDER' | 'LAB';
type ProviderCategorySlug = 'physiotherapy' | 'occupational-therapy' | 'elder-care';
type CourseStatus = 'COMPLETED' | 'CURRENTLY_STUDYING';
type ExperienceType = 'FRESHER' | 'MONTHS' | 'YEARS';

interface WorkplaceEntry {
  facilityName: string;
  fromYear: string;
  toYear: string;
  certificateDocId?: string;
  certificateUri?: string;
}

export const RegisterScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [currentStep, setCurrentStep] = useState(1);

  const [role, setRole] = useState<RegistrationRole>('PROVIDER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [providerGender, setProviderGender] = useState<'MALE' | 'FEMALE' | 'UNDISCLOSED'>('UNDISCLOSED');
  const [referralCode, setReferralCode] = useState('');

  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState('');
  const [phoneDevOtp, setPhoneDevOtp] = useState<string | null>(null);
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);
  const [phoneCountdown, setPhoneCountdown] = useState(0);

  const [providerCategory, setProviderCategory] = useState<ProviderCategorySlug>('physiotherapy');
  const [qualification, setQualification] = useState('BPT');
  const [collegeName, setCollegeName] = useState('');
  const [courseName, setCourseName] = useState('Bachelor of Physiotherapy (BPT)');
  const [startYear, setStartYear] = useState('2020');
  const [completionYear, setCompletionYear] = useState('2024');
  const [courseStatus, setCourseStatus] = useState<CourseStatus>('COMPLETED');
  const [studentIdNumber, setStudentIdNumber] = useState('');

  const [profilePhotoDocId, setProfilePhotoDocId] = useState<string | null>(null);
  const [profilePhotoUri, setProfilePhotoUri] = useState<string | null>(null);

  const [degreeDocId, setDegreeDocId] = useState<string | null>(null);
  const [studentIdDocId, setStudentIdDocId] = useState<string | null>(null);
  const [aadhaarDocId, setAadhaarDocId] = useState<string | null>(null);
  const [panDocId, setPanDocId] = useState<string | null>(null);
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [chargesPerSession, setChargesPerSession] = useState('500');
  const [city, setCity] = useState('Indore');

  const [experienceType, setExperienceType] = useState<ExperienceType>('YEARS');
  const [experienceValue, setExperienceValue] = useState('2');
  const [workplaces, setWorkplaces] = useState<WorkplaceEntry[]>([]);

  const [isNurse, setIsNurse] = useState(false);
  const [nursingQualification, setNursingQualification] = useState('');
  const [nursingRegistrationNumber, setNursingRegistrationNumber] = useState('');
  const [nursingDegreeDocId, setNursingDegreeDocId] = useState<string | null>(null);
  const [nursingRegDocId, setNursingRegDocId] = useState<string | null>(null);

  const [labName, setLabName] = useState('');
  const [labCertNumber, setLabCertNumber] = useState('');
  const [labCertDocId, setLabCertDocId] = useState<string | null>(null);
  const [labAddressLine1, setLabAddressLine1] = useState('');
  const [labCity, setLabCity] = useState('Indore');
  const [labDistrict] = useState('Indore');
  const [labState] = useState('Madhya Pradesh');
  const [labPincode, setLabPincode] = useState('452001');
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerAadhaarDocId, setOwnerAadhaarDocId] = useState<string | null>(null);
  const [ownerPanDocId, setOwnerPanDocId] = useState<string | null>(null);
  const [dmltQualification, setDmltQualification] = useState('DMLT');
  const [dmltCertNumber, setDmltCertNumber] = useState('');
  const [dmltCertDocId, setDmltCertDocId] = useState<string | null>(null);

  const [accountHolderName] = useState('');
  const [accountNumber] = useState('');
  const [ifscCode] = useState('');
  const [bankName] = useState('');

  const [lang, setLang] = useState<LanguageCode>('en');
  const t = translations[lang];

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successModalMessage, setSuccessModalMessage] = useState<string | null>(null);

  const { register, sendRegisterPhoneOtp, verifyRegisterPhoneOtp } = useAuth();

  useEffect(() => {
    if (phoneCountdown <= 0) return;
    const timer = setTimeout(() => setPhoneCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [phoneCountdown]);

  useEffect(() => {
    if (providerCategory === 'physiotherapy') {
      setQualification('BPT');
      setCourseName('Bachelor of Physiotherapy (BPT)');
    } else if (providerCategory === 'occupational-therapy') {
      setQualification('BOT');
      setCourseName('Bachelor of Occupational Therapy (BOT)');
    } else if (providerCategory === 'elder-care') {
      setQualification('Elder Care Specialist');
      setCourseName('Elderly Care & Geriatric Health');
    }
  }, [providerCategory]);

  const handlePhoneChange = (val: string) => {
    const digits = extractIndianMobileDigits(val);
    setPhone(digits);
    setPhoneVerified(false);
    setPhoneVerificationToken('');
    setPhoneOtpSent(false);
    setError('');
  };

  const handleSendPhoneOtp = async () => {
    const cleanPhone = extractIndianMobileDigits(phone);
    if (!isTenDigitMobile(cleanPhone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setError('');
    setSendingPhoneOtp(true);
    setPhoneDevOtp(null);
    try {
      const res = await sendRegisterPhoneOtp(cleanPhone);
      if (res.success) {
        setPhoneOtpSent(true);
        setPhoneCountdown(60);
        if (__DEV__ && res.devOtp) {
          setPhoneDevOtp(res.devOtp);
        }
      } else {
        setError(res.message || 'Failed to send SMS OTP.');
      }
    } finally {
      setSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const cleanPhone = extractIndianMobileDigits(phone);
    const cleanOtp = phoneOtp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setError('Enter the 6-digit OTP received via SMS.');
      return;
    }
    setError('');
    setVerifyingPhoneOtp(true);
    try {
      const res = await verifyRegisterPhoneOtp(cleanPhone, cleanOtp);
      if (res.success && res.phoneVerificationToken) {
        setPhoneVerified(true);
        setPhoneVerificationToken(res.phoneVerificationToken);
        setError('');
      } else {
        setError(res.message || 'Invalid or expired OTP.');
      }
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  const handleAddWorkplace = () => {
    setWorkplaces([
      ...workplaces,
      {
        facilityName: '',
        fromYear: (new Date().getFullYear() - 2).toString(),
        toYear: new Date().getFullYear().toString(),
      },
    ]);
  };

  const handleUpdateWorkplace = (index: number, field: keyof WorkplaceEntry, value: string) => {
    const updated = [...workplaces];
    updated[index] = { ...updated[index], [field]: value };
    setWorkplaces(updated);
  };

  const handleRemoveWorkplace = (index: number) => {
    setWorkplaces(workplaces.filter((_, i) => i !== index));
  };

  const validateStep1 = (): boolean => {
    setError('');
    if (!fullName.trim()) {
      setError('Full name is required.');
      return false;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Gmail ID is required.');
      return false;
    }
    if (!cleanEmail.endsWith('@gmail.com') || !/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(cleanEmail)) {
      setError('Registration is restricted to valid Gmail IDs (@gmail.com).');
      return false;
    }
    if (!phoneVerified) {
      setError('Verify your mobile number with SMS OTP before continuing.');
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    setError('');
    if (role === 'PROVIDER') {
      if (!profilePhotoDocId) {
        setError('Provider profile photo or selfie is required.');
        return false;
      }
      if (!qualification.trim()) {
        setError('Primary qualification is required.');
        return false;
      }
      if (!collegeName.trim()) {
        setError('College or institute name is required.');
        return false;
      }
      if (!courseName.trim()) {
        setError('Course or degree name is required.');
        return false;
      }
      if (courseStatus === 'CURRENTLY_STUDYING' && !studentIdNumber.trim()) {
        setError('Student ID or enrollment number is required for studying applicants.');
        return false;
      }
      if (isNurse) {
        if (!nursingQualification.trim()) {
          setError('Nursing qualification is required.');
          return false;
        }
        if (!nursingRegistrationNumber.trim()) {
          setError('Nursing council registration number is required.');
          return false;
        }
      }
    } else if (role === 'LAB') {
      if (!profilePhotoDocId) {
        setError('Lab owner profile photo is required.');
        return false;
      }
      if (!labName.trim()) {
        setError('Diagnostic laboratory name is required.');
        return false;
      }
      if (!labCertNumber.trim()) {
        setError('Laboratory registration or license number is required.');
        return false;
      }
      if (!labAddressLine1.trim()) {
        setError('Laboratory address is required.');
        return false;
      }
      if (!ownerFullName.trim()) {
        setError('Lab owner full name is required.');
        return false;
      }
      if (!dmltQualification.trim()) {
        setError('Lab technician / DMLT qualification is required.');
        return false;
      }
      if (!dmltCertNumber.trim()) {
        setError('DMLT certificate number is required.');
        return false;
      }
    }
    return true;
  };

  const validateStep3 = (): boolean => {
    setError('');
    if (role === 'PROVIDER') {
      if (courseStatus === 'COMPLETED' && !degreeDocId) {
        setError('Degree or diploma certificate document is required.');
        return false;
      }
      if (courseStatus === 'CURRENTLY_STUDYING' && !studentIdDocId) {
        setError('Student ID card document is required.');
        return false;
      }
      if (aadhaarNumber.trim().length !== 12) {
        setError('Enter a valid 12-digit Aadhaar number.');
        return false;
      }
      if (!aadhaarDocId) {
        setError('Aadhaar card document upload is required.');
        return false;
      }
      const cleanPan = panNumber.trim().toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPan)) {
        setError('Enter a valid 10-character PAN number (e.g., ABCDE1234F).');
        return false;
      }
      if (!panDocId) {
        setError('PAN card document upload is required.');
        return false;
      }
      if (isNurse && (!nursingDegreeDocId || !nursingRegDocId)) {
        setError('Nursing degree and council registration documents are required.');
        return false;
      }
    } else if (role === 'LAB') {
      if (!labCertDocId) {
        setError('Laboratory license or registration document is required.');
        return false;
      }
      if (!ownerAadhaarDocId) {
        setError('Lab owner Aadhaar document is required.');
        return false;
      }
      if (!ownerPanDocId) {
        setError('Lab owner PAN document is required.');
        return false;
      }
      if (!dmltCertDocId) {
        setError('DMLT certificate document is required.');
        return false;
      }
    }
    return true;
  };

  const handleNextStep = () => {
    if (currentStep === 1) {
      if (role === 'CUSTOMER') {
        if (validateStep1()) {
          handleFinalSubmit();
        }
        return;
      }
      if (validateStep1()) {
        setCurrentStep(2);
      }
    } else if (currentStep === 2) {
      if (validateStep2()) {
        setCurrentStep(3);
      }
    } else if (currentStep === 3) {
      if (validateStep3()) {
        setCurrentStep(4);
      }
    }
  };

  const handlePreviousStep = () => {
    setError('');
    setCurrentStep((prev) => Math.max(1, prev - 1));
  };

  const handleFinalSubmit = async () => {
    setError('');
    setLoading(true);

    try {
      let payload: any = {
        role,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: extractIndianMobileDigits(phone),
        phoneVerificationToken,
        referralCode: referralCode.trim() || undefined,
      };

      if (role === 'PROVIDER') {
        const cleanWorkplaces = workplaces
          .filter((w) => w.facilityName.trim())
          .map((w) => ({
            facilityName: w.facilityName.trim(),
            fromYear: Number(w.fromYear) || 2020,
            toYear: Number(w.toYear) || 2024,
            certificateDocId: w.certificateDocId || undefined,
          }));

        payload = {
          ...payload,
          category: providerCategory,
          gender: providerGender,
          qualification: qualification.trim(),
          profilePhotoDocId,
          selfieDocId: profilePhotoDocId,
          education: {
            collegeName: collegeName.trim(),
            courseName: courseName.trim(),
            startYear: Number(startYear) || 2020,
            completionYear: courseStatus === 'COMPLETED' ? Number(completionYear) || 2024 : undefined,
            courseStatus,
            studentIdNumber: courseStatus === 'CURRENTLY_STUDYING' ? studentIdNumber.trim() : undefined,
          },
          degreeDocId: courseStatus === 'COMPLETED' ? degreeDocId : undefined,
          studentIdDocId: courseStatus === 'CURRENTLY_STUDYING' ? studentIdDocId : undefined,
          experienceType,
          experienceValue: Number(experienceValue) || 1,
          experienceYears: Number(experienceValue) || 1,
          experienceWorkplaces: cleanWorkplaces,
          aadhaarNumber: aadhaarNumber.trim(),
          aadhaarDocId,
          panNumber: panNumber.trim().toUpperCase(),
          panDocId,
          chargesPerSession: Number(chargesPerSession) || 500,
          city: city.trim() || 'Indore',
          isNurse: providerCategory === 'elder-care' && Boolean(isNurse),
          nursingDetails:
            providerCategory === 'elder-care' && isNurse
              ? {
                  qualification: nursingQualification.trim(),
                  registrationNumber: nursingRegistrationNumber.trim(),
                }
              : undefined,
          nursingDegreeDocId: providerCategory === 'elder-care' && isNurse ? nursingDegreeDocId : undefined,
          nursingRegDocId: providerCategory === 'elder-care' && isNurse ? nursingRegDocId : undefined,
          bankDetails: {
            accountHolderName: accountHolderName.trim() || fullName.trim(),
            accountNumber: accountNumber.trim(),
            ifscCode: ifscCode.trim().toUpperCase(),
            bankName: bankName.trim(),
            isSubmitted: Boolean(accountNumber.trim()),
          },
        };
      } else if (role === 'LAB') {
        payload = {
          ...payload,
          labName: labName.trim(),
          labCertNumber: labCertNumber.trim(),
          labCertDocId,
          addressLine1: labAddressLine1.trim(),
          city: labCity.trim(),
          district: labDistrict.trim(),
          state: labState.trim(),
          pincode: labPincode.trim(),
          ownerFullName: ownerFullName.trim(),
          ownerPhotoDocId: profilePhotoDocId || undefined,
          profilePhotoDocId: profilePhotoDocId || undefined,
          ownerAadhaarDocId,
          ownerPanDocId,
          dmltQualification: dmltQualification.trim(),
          dmltCertNumber: dmltCertNumber.trim(),
          dmltCertDocId,
        };
      }

      const res = await register(payload);
      if (res.success) {
        setSuccessModalMessage(
          role === 'CUSTOMER'
            ? 'Your Vitlojas account is ready. Sign in using your mobile number.'
            : 'Your application has been submitted for admin verification. You will be notified once approved.'
        );
      } else {
        setError(res.message || 'Registration failed. Please try again.');
      }
    } catch (err: any) {
      setError(err.message || 'Registration failed. Check your network connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + Spacing[3], Spacing[6]),
            paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: 'flex-end', marginBottom: Spacing[2] }}>
          <TouchableOpacity
            style={styles.langPill}
            onPress={() => setLang(lang === 'en' ? 'hi' : 'en')}
            accessibilityRole="button"
          >
            <Ionicons name="language-outline" size={16} color={Palette.primary} />
            <Text style={styles.langPillText}>
              {lang === 'en' ? 'Hindi' : 'English'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.logoContainer}>
          <VitlojasLogo size="md" variant="full" theme="light" subtitle={t.appTagline} />
        </View>

        {role !== 'CUSTOMER' ? (
          <View style={styles.stepperContainer}>
            {[
              { num: 1, label: t.stepAccount },
              { num: 2, label: t.stepDetails },
              { num: 3, label: t.stepDocuments },
              { num: 4, label: t.stepReview },
            ].map((step, idx) => (
              <React.Fragment key={step.num}>
                <View style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepCircle,
                      currentStep === step.num && styles.stepCircleActive,
                      currentStep > step.num && styles.stepCircleCompleted,
                    ]}
                  >
                    {currentStep > step.num ? (
                      <Ionicons name="checkmark" size={14} color={Palette.textInverse} />
                    ) : (
                      <Text
                        style={[
                          styles.stepNumText,
                          currentStep === step.num && styles.stepNumTextActive,
                        ]}
                      >
                        {step.num}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      currentStep === step.num && styles.stepLabelActive,
                    ]}
                  >
                    {step.label}
                  </Text>
                </View>
                {idx < 3 ? (
                  <View
                    style={[
                      styles.stepConnector,
                      currentStep > step.num && styles.stepConnectorActive,
                    ]}
                  />
                ) : null}
              </React.Fragment>
            ))}
          </View>
        ) : null}

        <Card padding="lg">
          {currentStep === 1 ? (
            <>
              <Text style={styles.sectionTitle}>Create Vitlojas Account</Text>
              <Text style={styles.sectionSubtitle}>
                Register using your verified mobile number and Gmail address.
              </Text>

              <Text style={styles.inputLabel}>Account Type</Text>
              <View style={styles.roleTabsRow}>
                {[
                  { key: 'PROVIDER', label: 'Specialist', icon: 'medkit-outline' },
                  { key: 'CUSTOMER', label: 'Patient', icon: 'person-outline' },
                  { key: 'LAB', label: 'Lab', icon: 'flask-outline' },
                ].map((item) => {
                  const active = role === item.key;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[styles.roleTab, active && styles.roleTabActive]}
                      onPress={() => setRole(item.key as RegistrationRole)}
                    >
                      <Ionicons
                        name={item.icon as any}
                        size={16}
                        color={active ? Palette.textInverse : Palette.text}
                      />
                      <Text style={[styles.roleTabText, active && styles.roleTabTextActive]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>
                Full Name <Text style={styles.star}>*</Text>
              </Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="person-outline" size={18} color={Palette.textMuted} />
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter full name"
                  placeholderTextColor={Palette.textSubtle}
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                />
              </View>

              <Text style={styles.inputLabel}>
                Gmail ID <Text style={styles.star}>*</Text>
              </Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="mail-outline" size={18} color={Palette.textMuted} />
                <TextInput
                  style={styles.textInput}
                  placeholder="yourname@gmail.com"
                  placeholderTextColor={Palette.textSubtle}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
              <Text style={styles.captionHint}>Restricted to Gmail accounts (@gmail.com).</Text>

              {role === 'PROVIDER' ? (
                <>
                  <Text style={styles.inputLabel}>
                    Gender <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.genderRow}>
                    {(['MALE', 'FEMALE', 'UNDISCLOSED'] as const).map((g) => (
                      <TouchableOpacity
                        key={g}
                        accessibilityRole="button"
                        style={[styles.genderOption, providerGender === g && styles.genderOptionActive]}
                        onPress={() => setProviderGender(g)}
                      >
                        <Text
                          style={[
                            styles.genderOptionText,
                            providerGender === g && styles.genderOptionTextActive,
                          ]}
                        >
                          {g === 'MALE' ? 'Male' : g === 'FEMALE' ? 'Female' : 'Other'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : null}

              <Text style={styles.inputLabel}>
                Mobile Number (+91) <Text style={styles.star}>*</Text>
              </Text>
              <View style={styles.phoneInputRow}>
                <View style={styles.phonePrefixBox}>
                  <Text style={styles.phonePrefixText}>+91</Text>
                </View>
                <TextInput
                  style={styles.phoneInputField}
                  placeholder="10-digit mobile number"
                  placeholderTextColor={Palette.textSubtle}
                  keyboardType="phone-pad"
                  maxLength={10}
                  value={phone}
                  onChangeText={handlePhoneChange}
                  editable={!phoneVerified}
                />
                {!phoneVerified ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={[styles.sendOtpBtn, (sendingPhoneOtp || phone.length !== 10) && styles.disabledBtn]}
                    onPress={handleSendPhoneOtp}
                    disabled={sendingPhoneOtp || phone.length !== 10}
                  >
                    {sendingPhoneOtp ? (
                      <ActivityIndicator size="small" color={Palette.textInverse} />
                    ) : (
                      <Text style={styles.sendOtpBtnText}>{phoneOtpSent ? 'Resend' : 'Send OTP'}</Text>
                    )}
                  </TouchableOpacity>
                ) : (
                  <View style={styles.verifiedBadge}>
                    <Ionicons name="checkmark-circle" size={16} color={Palette.success} />
                    <Text style={styles.verifiedBadgeText}>Verified</Text>
                  </View>
                )}
              </View>

              {phoneOtpSent && !phoneVerified ? (
                <View style={styles.otpSection}>
                  {__DEV__ && phoneDevOtp ? (
                    <View style={styles.devOtpBanner}>
                      <Ionicons name="key-outline" size={16} color={Palette.successText} />
                      <Text style={styles.devOtpText}>Dev OTP: {phoneDevOtp}</Text>
                    </View>
                  ) : null}
                  <Text style={styles.inputLabel}>Enter 6-Digit SMS OTP</Text>
                  <View style={styles.otpVerifyRow}>
                    <TextInput
                      style={styles.otpInputField}
                      placeholder="123456"
                      placeholderTextColor={Palette.textSubtle}
                      keyboardType="number-pad"
                      maxLength={6}
                      value={phoneOtp}
                      onChangeText={setPhoneOtp}
                    />
                    <TouchableOpacity
                      accessibilityRole="button"
                      style={[styles.verifyOtpBtn, (verifyingPhoneOtp || phoneOtp.length !== 6) && styles.disabledBtn]}
                      onPress={handleVerifyPhoneOtp}
                      disabled={verifyingPhoneOtp || phoneOtp.length !== 6}
                    >
                      {verifyingPhoneOtp ? (
                        <ActivityIndicator size="small" color={Palette.textInverse} />
                      ) : (
                        <Text style={styles.verifyOtpBtnText}>Verify</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                  {phoneCountdown > 0 ? (
                    <Text style={styles.countdownCaption}>Resend OTP in {phoneCountdown}s</Text>
                  ) : null}
                </View>
              ) : null}

              <Text style={styles.inputLabel}>Referral Code (Optional)</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="gift-outline" size={18} color={Palette.textMuted} />
                <TextInput
                  style={styles.textInput}
                  placeholder="Invite / Referral Code"
                  placeholderTextColor={Palette.textSubtle}
                  value={referralCode}
                  onChangeText={(v) => setReferralCode(v.toUpperCase())}
                  autoCapitalize="characters"
                />
              </View>
            </>
          ) : null}

          {currentStep === 2 ? (
            role === 'PROVIDER' ? (
              <>
                <Text style={styles.sectionTitle}>Professional Profile</Text>
                <Text style={styles.sectionSubtitle}>
                  Upload your profile photo and enter your specialization.
                </Text>

                <ProfilePhotoUploader
                  label="Specialist Profile Photo / Selfie"
                  sublabel="Capture or select a clear photo (Required, 1:1 square)"
                  required
                  docId={profilePhotoDocId || undefined}
                  initialUri={profilePhotoUri || undefined}
                  onPhotoUploaded={(docId, uri) => {
                    setProfilePhotoDocId(docId);
                    setProfilePhotoUri(uri);
                    setError('');
                  }}
                  onPhotoRemoved={() => {
                    setProfilePhotoDocId(null);
                    setProfilePhotoUri(null);
                  }}
                />

                <Text style={styles.inputLabel}>
                  Healthcare Category <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.categoryPillsRow}>
                  {[
                    { slug: 'physiotherapy', label: 'Physiotherapy', icon: 'fitness-outline' },
                    { slug: 'occupational-therapy', label: 'Occupational Therapy', icon: 'hand-left-outline' },
                    { slug: 'elder-care', label: 'Elder Care', icon: 'heart-outline' },
                  ].map((cat) => (
                    <TouchableOpacity
                      key={cat.slug}
                      accessibilityRole="button"
                      style={[
                        styles.categoryPill,
                        providerCategory === cat.slug && styles.categoryPillActive,
                      ]}
                      onPress={() => setProviderCategory(cat.slug as ProviderCategorySlug)}
                    >
                      <Ionicons
                        name={cat.icon as any}
                        size={14}
                        color={providerCategory === cat.slug ? Palette.textInverse : Palette.text}
                      />
                      <Text
                        style={[
                          styles.categoryPillText,
                          providerCategory === cat.slug && styles.categoryPillTextActive,
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.inputLabel}>
                  Primary Qualification <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="school-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder={providerCategory === 'elder-care' ? 'Elder Care Specialist / GDA / BSc' : 'BPT / MPT / BOT / MOT'}
                    placeholderTextColor={Palette.textSubtle}
                    value={qualification}
                    onChangeText={setQualification}
                  />
                </View>

                <Text style={styles.inputLabel}>Course Status</Text>
                <View style={styles.courseStatusRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={[styles.courseStatusBtn, courseStatus === 'COMPLETED' && styles.courseStatusBtnActive]}
                    onPress={() => setCourseStatus('COMPLETED')}
                  >
                    <Text
                      style={[
                        styles.courseStatusBtnText,
                        courseStatus === 'COMPLETED' && styles.courseStatusBtnTextActive,
                      ]}
                    >
                      Completed Degree
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    style={[
                      styles.courseStatusBtn,
                      courseStatus === 'CURRENTLY_STUDYING' && styles.courseStatusBtnActive,
                    ]}
                    onPress={() => setCourseStatus('CURRENTLY_STUDYING')}
                  >
                    <Text
                      style={[
                        styles.courseStatusBtnText,
                        courseStatus === 'CURRENTLY_STUDYING' && styles.courseStatusBtnTextActive,
                      ]}
                    >
                      Currently Studying
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.inputLabel}>
                  College / Institute Name <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="business-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g., MGM Medical College, Indore"
                    placeholderTextColor={Palette.textSubtle}
                    value={collegeName}
                    onChangeText={setCollegeName}
                  />
                </View>

                <Text style={styles.inputLabel}>
                  Course / Degree Name <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="ribbon-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g., Bachelor of Physiotherapy"
                    placeholderTextColor={Palette.textSubtle}
                    value={courseName}
                    onChangeText={setCourseName}
                  />
                </View>

                <View style={styles.multiColRow}>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>Start Year</Text>
                    <View style={styles.inputWrapper}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="2020"
                        placeholderTextColor={Palette.textSubtle}
                        keyboardType="number-pad"
                        maxLength={4}
                        value={startYear}
                        onChangeText={setStartYear}
                      />
                    </View>
                  </View>

                  {courseStatus === 'COMPLETED' ? (
                    <View style={styles.colHalf}>
                      <Text style={styles.inputLabel}>Completion Year</Text>
                      <View style={styles.inputWrapper}>
                        <TextInput
                          style={styles.textInput}
                          placeholder="2024"
                          placeholderTextColor={Palette.textSubtle}
                          keyboardType="number-pad"
                          maxLength={4}
                          value={completionYear}
                          onChangeText={setCompletionYear}
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={styles.colHalf}>
                      <Text style={styles.inputLabel}>
                        Student ID <Text style={styles.star}>*</Text>
                      </Text>
                      <View style={styles.inputWrapper}>
                        <TextInput
                          style={styles.textInput}
                          placeholder="Roll / Student ID"
                          placeholderTextColor={Palette.textSubtle}
                          value={studentIdNumber}
                          onChangeText={setStudentIdNumber}
                        />
                      </View>
                    </View>
                  )}
                </View>

                <Text style={styles.inputLabel}>Experience Type</Text>
                <View style={styles.expTypeRow}>
                  {(['YEARS', 'MONTHS', 'FRESHER'] as const).map((item) => (
                    <TouchableOpacity
                      key={item}
                      accessibilityRole="button"
                      style={[styles.expTypeBtn, experienceType === item && styles.expTypeBtnActive]}
                      onPress={() => setExperienceType(item)}
                    >
                      <Text
                        style={[
                          styles.expTypeBtnText,
                          experienceType === item && styles.expTypeBtnTextActive,
                        ]}
                      >
                        {item === 'YEARS' ? 'Years' : item === 'MONTHS' ? 'Months' : 'Fresher'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {experienceType !== 'FRESHER' ? (
                  <>
                    <Text style={styles.inputLabel}>
                      Total Experience ({experienceType === 'YEARS' ? 'Years' : 'Months'})
                    </Text>
                    <View style={styles.inputWrapper}>
                      <Ionicons name="time-outline" size={18} color={Palette.textMuted} />
                      <TextInput
                        style={styles.textInput}
                        placeholder="e.g., 3"
                        placeholderTextColor={Palette.textSubtle}
                        keyboardType="number-pad"
                        value={experienceValue}
                        onChangeText={setExperienceValue}
                      />
                    </View>

                    <View style={styles.workplaceHeaderRow}>
                      <Text style={styles.inputLabel}>Past Workplaces / Clinics</Text>
                      <TouchableOpacity style={styles.addWorkplaceBtn} onPress={handleAddWorkplace} accessibilityRole="button">
                        <Ionicons name="add" size={16} color={Palette.primary} />
                        <Text style={styles.addWorkplaceBtnText}>Add Workplace</Text>
                      </TouchableOpacity>
                    </View>

                    {workplaces.map((wp, idx) => (
                      <View key={idx} style={styles.workplaceCard}>
                        <View style={styles.wpHeader}>
                          <Text style={styles.wpIndexTitle}>Workplace #{idx + 1}</Text>
                          <TouchableOpacity onPress={() => handleRemoveWorkplace(idx)} accessibilityRole="button" accessibilityLabel={`Remove workplace ${idx + 1}`}>
                            <Ionicons name="trash-outline" size={18} color={Palette.danger} />
                          </TouchableOpacity>
                        </View>
                        <TextInput
                          style={styles.wpInput}
                          placeholder="Hospital / Clinic / Organization"
                          placeholderTextColor={Palette.textSubtle}
                          value={wp.facilityName}
                          onChangeText={(val) => handleUpdateWorkplace(idx, 'facilityName', val)}
                        />
                        <View style={styles.multiColRow}>
                          <View style={styles.colHalf}>
                            <TextInput
                              style={styles.wpInput}
                              placeholder="From Year (2021)"
                              placeholderTextColor={Palette.textSubtle}
                              keyboardType="number-pad"
                              maxLength={4}
                              value={wp.fromYear}
                              onChangeText={(val) => handleUpdateWorkplace(idx, 'fromYear', val)}
                            />
                          </View>
                          <View style={styles.colHalf}>
                            <TextInput
                              style={styles.wpInput}
                              placeholder="To Year (2023)"
                              placeholderTextColor={Palette.textSubtle}
                              keyboardType="number-pad"
                              maxLength={4}
                              value={wp.toYear}
                              onChangeText={(val) => handleUpdateWorkplace(idx, 'toYear', val)}
                            />
                          </View>
                        </View>
                      </View>
                    ))}
                  </>
                ) : null}

                {providerCategory === 'elder-care' ? (
                  <View style={styles.nurseToggleCard}>
                    <View style={styles.nurseToggleRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.nurseToggleTitle}>Registered Nurse?</Text>
                        <Text style={styles.nurseToggleSubtitle}>
                          Enable if you hold GNM, BSc Nursing, or ANM credentials
                        </Text>
                      </View>
                      <TouchableOpacity
                        accessibilityRole="switch"
                        accessibilityState={{ checked: isNurse }}
                        style={[styles.toggleSwitch, isNurse && styles.toggleSwitchActive]}
                        onPress={() => setIsNurse(!isNurse)}
                      >
                        <View style={[styles.toggleThumb, isNurse && styles.toggleThumbActive]} />
                      </TouchableOpacity>
                    </View>

                    {isNurse ? (
                      <View style={styles.nurseFieldsBox}>
                        <Text style={styles.inputLabel}>
                          Nursing Qualification <Text style={styles.star}>*</Text>
                        </Text>
                        <View style={styles.inputWrapper}>
                          <TextInput
                            style={styles.textInput}
                            placeholder="e.g., BSc Nursing / GNM"
                            placeholderTextColor={Palette.textSubtle}
                            value={nursingQualification}
                            onChangeText={setNursingQualification}
                          />
                        </View>

                        <Text style={styles.inputLabel}>
                          Nursing Council Reg. Number <Text style={styles.star}>*</Text>
                        </Text>
                        <View style={styles.inputWrapper}>
                          <TextInput
                            style={styles.textInput}
                            placeholder="e.g., MPNC-123456"
                            placeholderTextColor={Palette.textSubtle}
                            value={nursingRegistrationNumber}
                            onChangeText={setNursingRegistrationNumber}
                          />
                        </View>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.sectionTitle}>Laboratory Center Details</Text>
                <Text style={styles.sectionSubtitle}>
                  Upload the lab owner photo and enter diagnostic laboratory registration credentials.
                </Text>

                <ProfilePhotoUploader
                  label="Lab Owner Profile Photo"
                  sublabel="Capture or select a clear owner photo (Required, 1:1 square)"
                  required
                  docId={profilePhotoDocId || undefined}
                  initialUri={profilePhotoUri || undefined}
                  onPhotoUploaded={(docId, uri) => {
                    setProfilePhotoDocId(docId);
                    setProfilePhotoUri(uri);
                    setError('');
                  }}
                  onPhotoRemoved={() => {
                    setProfilePhotoDocId(null);
                    setProfilePhotoUri(null);
                  }}
                />

                <Text style={styles.inputLabel}>
                  Diagnostic Lab Name <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="flask-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g., Central Diagnostic Lab"
                    placeholderTextColor={Palette.textSubtle}
                    value={labName}
                    onChangeText={setLabName}
                  />
                </View>

                <Text style={styles.inputLabel}>
                  Lab License / Registration Number <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g., NABL-2024-XXXX"
                    placeholderTextColor={Palette.textSubtle}
                    value={labCertNumber}
                    onChangeText={setLabCertNumber}
                  />
                </View>

                <Text style={styles.inputLabel}>
                  Address Line 1 <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="location-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Building, Street, Landmark"
                    placeholderTextColor={Palette.textSubtle}
                    value={labAddressLine1}
                    onChangeText={setLabAddressLine1}
                  />
                </View>

                <View style={styles.multiColRow}>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>City</Text>
                    <View style={styles.inputWrapper}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="City"
                        placeholderTextColor={Palette.textSubtle}
                        value={labCity}
                        onChangeText={setLabCity}
                      />
                    </View>
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>Pincode</Text>
                    <View style={styles.inputWrapper}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="452001"
                        placeholderTextColor={Palette.textSubtle}
                        keyboardType="number-pad"
                        maxLength={6}
                        value={labPincode}
                        onChangeText={setLabPincode}
                      />
                    </View>
                  </View>
                </View>

                <Text style={styles.inputLabel}>
                  Lab Owner Full Name <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="person-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Owner Name"
                    placeholderTextColor={Palette.textSubtle}
                    value={ownerFullName}
                    onChangeText={setOwnerFullName}
                  />
                </View>

                <Text style={styles.inputLabel}>
                  Lab Technician / DMLT Qualification <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="school-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g., DMLT / BMLT"
                    placeholderTextColor={Palette.textSubtle}
                    value={dmltQualification}
                    onChangeText={setDmltQualification}
                  />
                </View>

                <Text style={styles.inputLabel}>
                  DMLT Certificate Number <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="ribbon-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g., DMLT-MP-8742"
                    placeholderTextColor={Palette.textSubtle}
                    value={dmltCertNumber}
                    onChangeText={setDmltCertNumber}
                  />
                </View>
              </>
            )
          ) : null}

          {currentStep === 3 ? (
            role === 'PROVIDER' ? (
              <>
                <Text style={styles.sectionTitle}>Identity &amp; Verification</Text>
                <Text style={styles.sectionSubtitle}>
                  Upload certificates and official identity proofs for admin review.
                </Text>

                {courseStatus === 'COMPLETED' ? (
                  <DocumentUploader
                    label="Degree / Diploma Certificate"
                    sublabel="Upload official degree certificate or provisional marksheet"
                    required
                    documentType="DEGREE"
                    docId={degreeDocId || undefined}
                    onDocumentUploaded={(docId) => setDegreeDocId(docId)}
                    onDocumentRemoved={() => setDegreeDocId(null)}
                  />
                ) : (
                  <DocumentUploader
                    label="College Student ID Card"
                    sublabel="Upload official college student identity card"
                    required
                    documentType="STUDENT_ID"
                    docId={studentIdDocId || undefined}
                    onDocumentUploaded={(docId) => setStudentIdDocId(docId)}
                    onDocumentRemoved={() => setStudentIdDocId(null)}
                  />
                )}

                <Text style={styles.inputLabel}>
                  12-Digit Aadhaar Number <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="finger-print-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="XXXXXXXXXXXX"
                    placeholderTextColor={Palette.textSubtle}
                    keyboardType="number-pad"
                    maxLength={12}
                    value={aadhaarNumber}
                    onChangeText={setAadhaarNumber}
                  />
                </View>

                <DocumentUploader
                  label="Aadhaar Card Document"
                  sublabel="Front/back photo or scan of your official Aadhaar card"
                  required
                  documentType="AADHAAR"
                  docId={aadhaarDocId || undefined}
                  onDocumentUploaded={(docId) => setAadhaarDocId(docId)}
                  onDocumentRemoved={() => setAadhaarDocId(null)}
                />

                <Text style={styles.inputLabel}>
                  10-Digit PAN Number <Text style={styles.star}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="card-outline" size={18} color={Palette.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="ABCDE1234F"
                    placeholderTextColor={Palette.textSubtle}
                    autoCapitalize="characters"
                    maxLength={10}
                    value={panNumber}
                    onChangeText={(v) => setPanNumber(v.toUpperCase())}
                  />
                </View>

                <DocumentUploader
                  label="PAN Card Document"
                  sublabel="Clear photo of your PAN card"
                  required
                  documentType="PAN"
                  docId={panDocId || undefined}
                  onDocumentUploaded={(docId) => setPanDocId(docId)}
                  onDocumentRemoved={() => setPanDocId(null)}
                />

                {providerCategory === 'elder-care' && isNurse ? (
                  <>
                    <DocumentUploader
                      label="Nursing Degree / Certificate"
                      sublabel="Official nursing degree or diploma certificate"
                      required
                      documentType="DEGREE"
                      docId={nursingDegreeDocId || undefined}
                      onDocumentUploaded={(docId) => setNursingDegreeDocId(docId)}
                      onDocumentRemoved={() => setNursingDegreeDocId(null)}
                    />
                    <DocumentUploader
                      label="Nursing Council Registration Document"
                      sublabel="State nursing council registration certificate"
                      required
                      documentType="DEGREE"
                      docId={nursingRegDocId || undefined}
                      onDocumentUploaded={(docId) => setNursingRegDocId(docId)}
                      onDocumentRemoved={() => setNursingRegDocId(null)}
                    />
                  </>
                ) : null}

                <View style={styles.multiColRow}>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>Charges Per Visit (₹)</Text>
                    <View style={styles.inputWrapper}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="500"
                        placeholderTextColor={Palette.textSubtle}
                        keyboardType="number-pad"
                        value={chargesPerSession}
                        onChangeText={setChargesPerSession}
                      />
                    </View>
                  </View>

                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>Service City</Text>
                    <View style={styles.inputWrapper}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="Indore"
                        placeholderTextColor={Palette.textSubtle}
                        value={city}
                        onChangeText={setCity}
                      />
                    </View>
                  </View>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.sectionTitle}>Laboratory Verification Documents</Text>
                <Text style={styles.sectionSubtitle}>
                  Upload laboratory license, technician qualifications, and owner KYC.
                </Text>

                <DocumentUploader
                  label="Lab License / Registration Certificate"
                  sublabel="Clinical Establishment or NABL license certificate"
                  required
                  documentType="LAB_CERT"
                  docId={labCertDocId || undefined}
                  onDocumentUploaded={(docId) => setLabCertDocId(docId)}
                  onDocumentRemoved={() => setLabCertDocId(null)}
                />

                <DocumentUploader
                  label="Lab Owner Aadhaar Card"
                  sublabel="Aadhaar proof of the diagnostic center owner"
                  required
                  documentType="AADHAAR"
                  docId={ownerAadhaarDocId || undefined}
                  onDocumentUploaded={(docId) => setOwnerAadhaarDocId(docId)}
                  onDocumentRemoved={() => setOwnerAadhaarDocId(null)}
                />

                <DocumentUploader
                  label="Lab Owner PAN Card"
                  sublabel="PAN card proof of the diagnostic center owner"
                  required
                  documentType="PAN"
                  docId={ownerPanDocId || undefined}
                  onDocumentUploaded={(docId) => setOwnerPanDocId(docId)}
                  onDocumentRemoved={() => setOwnerPanDocId(null)}
                />

                <DocumentUploader
                  label="Technician DMLT Certificate"
                  sublabel="DMLT or BMLT qualification proof"
                  required
                  documentType="DEGREE"
                  docId={dmltCertDocId || undefined}
                  onDocumentUploaded={(docId) => setDmltCertDocId(docId)}
                  onDocumentRemoved={() => setDmltCertDocId(null)}
                />
              </>
            )
          ) : null}

          {currentStep === 4 ? (
            <>
              <Text style={styles.sectionTitle}>Application Summary</Text>
              <Text style={styles.sectionSubtitle}>
                Review your details before submitting for verification.
              </Text>

              <View style={styles.reviewCard}>
                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Account Type</Text>
                  <Text style={styles.reviewValue}>
                    {role === 'PROVIDER' ? 'Healthcare Specialist' : 'Diagnostic Laboratory'}
                  </Text>
                </View>

                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Full Name</Text>
                  <Text style={styles.reviewValue}>{fullName}</Text>
                </View>

                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Mobile</Text>
                  <Text style={styles.reviewValue}>+91 {phone} (Verified)</Text>
                </View>

                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Gmail</Text>
                  <Text style={styles.reviewValue}>{email}</Text>
                </View>

                {role === 'PROVIDER' ? (
                  <>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Specialization</Text>
                      <Text style={styles.reviewValue}>
                        {providerCategory === 'physiotherapy'
                          ? 'Physiotherapy'
                          : providerCategory === 'occupational-therapy'
                          ? 'Occupational Therapy'
                          : 'Elder Care'}
                      </Text>
                    </View>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Qualification</Text>
                      <Text style={styles.reviewValue}>{qualification}</Text>
                    </View>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>College</Text>
                      <Text style={styles.reviewValue}>{collegeName}</Text>
                    </View>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Experience</Text>
                      <Text style={styles.reviewValue}>
                        {experienceType === 'FRESHER'
                          ? 'Fresher'
                          : `${experienceValue} ${experienceType === 'YEARS' ? 'Years' : 'Months'}`}
                      </Text>
                    </View>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Service Fee</Text>
                      <Text style={styles.reviewValue}>₹{chargesPerSession} / visit</Text>
                    </View>
                  </>
                ) : null}

                {role === 'LAB' ? (
                  <>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Lab Name</Text>
                      <Text style={styles.reviewValue}>{labName}</Text>
                    </View>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>License No</Text>
                      <Text style={styles.reviewValue}>{labCertNumber}</Text>
                    </View>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Location</Text>
                      <Text style={styles.reviewValue}>
                        {labCity}, {labState} ({labPincode})
                      </Text>
                    </View>
                  </>
                ) : null}
              </View>

              <View style={styles.noticeBox}>
                <Ionicons name="information-circle-outline" size={18} color={Palette.primary} />
                <Text style={styles.noticeText}>
                  Your KYC documents and profile photo will be reviewed by our admin team within 24 hours. Sign in via mobile OTP anytime to check your approval status.
                </Text>
              </View>
            </>
          ) : null}

          {error ? (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle-outline" size={18} color={Palette.dangerText} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            {currentStep > 1 ? (
              <Button
                title="Back"
                variant="secondary"
                disabled={loading}
                onPress={handlePreviousStep}
                leftIcon={<Ionicons name="arrow-back" size={16} color={Palette.text} />}
                style={{ flex: 1 }}
              />
            ) : null}

            <Button
              title={
                role === 'CUSTOMER'
                  ? 'Create Account'
                  : currentStep === 4
                  ? 'Submit Application'
                  : 'Next Step'
              }
              variant="primary"
              loading={loading}
              loadingText="Submitting..."
              onPress={currentStep === 4 || (role === 'CUSTOMER' && currentStep === 1) ? handleFinalSubmit : handleNextStep}
              rightIcon={
                currentStep < 4 && role !== 'CUSTOMER' ? (
                  <Ionicons name="arrow-forward" size={16} color={Palette.textInverse} />
                ) : undefined
              }
              style={{ flex: 2 }}
            />
          </View>

          <View style={styles.loginRow}>
            <Text style={styles.loginText}>Already registered? </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Login')}
              accessibilityRole="button"
              style={styles.minTouchLink}
            >
              <Text style={styles.loginLink}>Sign In via OTP</Text>
            </TouchableOpacity>
          </View>
        </Card>
      </ScrollView>

      <Modal
        open={Boolean(successModalMessage)}
        onClose={() => {
          setSuccessModalMessage(null);
          navigation.navigate('Login');
        }}
        title="Registration Submitted"
        footer={
          <Button
            title="Go to Sign In"
            variant="primary"
            fullWidth
            onPress={() => {
              setSuccessModalMessage(null);
              navigation.navigate('Login');
            }}
          />
        }
      >
        <Text style={{ fontFamily: FontFamily, fontSize: FontSize.base, color: Palette.textSecondary, lineHeight: 22 }}>
          {successModalMessage}
        </Text>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing[4],
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  langPillText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: Spacing[4],
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[4],
    paddingHorizontal: Spacing[2],
  },
  stepItem: {
    alignItems: 'center',
    gap: Spacing[1],
  },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    backgroundColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: Palette.primary,
  },
  stepCircleCompleted: {
    backgroundColor: Palette.success,
  },
  stepNumText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
  },
  stepNumTextActive: {
    color: Palette.textInverse,
  },
  stepLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textMuted,
  },
  stepLabelActive: {
    color: Palette.primary,
    fontWeight: '700',
  },
  stepConnector: {
    flex: 1,
    height: 2,
    backgroundColor: Palette.border,
    marginHorizontal: Spacing[1],
    marginBottom: Spacing[4],
  },
  stepConnectorActive: {
    backgroundColor: Palette.success,
  },
  sectionTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[1],
  },
  sectionSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    marginBottom: Spacing[4],
    lineHeight: 20,
  },
  roleTabsRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginBottom: Spacing[4],
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[2],
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  roleTabActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  roleTabText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
  },
  roleTabTextActive: {
    color: Palette.textInverse,
  },
  inputLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
    marginBottom: Spacing[1],
    marginTop: Spacing[2],
  },
  star: {
    color: Palette.danger,
    fontWeight: '700',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    paddingHorizontal: Spacing[3],
    minHeight: 48,
    marginBottom: Spacing[2],
    gap: Spacing[2],
  },
  textInput: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    fontWeight: '500',
    minHeight: 48,
  },
  captionHint: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginBottom: Spacing[2],
  },
  genderRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  genderOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  genderOptionActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  genderOptionText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
  },
  genderOptionTextActive: {
    color: Palette.textInverse,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    minHeight: 48,
    marginBottom: Spacing[2],
    overflow: 'hidden',
  },
  phonePrefixBox: {
    backgroundColor: Palette.surfaceSubtle,
    minHeight: 48,
    paddingHorizontal: Spacing[3],
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: Palette.border,
  },
  phonePrefixText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  phoneInputField: {
    flex: 1,
    paddingHorizontal: Spacing[3],
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '500',
    color: Palette.text,
    minHeight: 48,
  },
  sendOtpBtn: {
    backgroundColor: Palette.primary,
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 2,
    borderRadius: Radius.xs,
  },
  disabledBtn: {
    opacity: 0.6,
  },
  sendOtpBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    backgroundColor: Palette.successBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    marginRight: Spacing[2],
  },
  verifiedBadgeText: {
    fontFamily: FontFamily,
    color: Palette.successText,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  otpSection: {
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[3],
  },
  devOtpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.successBg,
    padding: Spacing[2],
    borderRadius: Radius.xs,
    marginBottom: Spacing[2],
  },
  devOtpText: {
    fontFamily: FontFamily,
    color: Palette.successText,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  otpVerifyRow: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  otpInputField: {
    flex: 1,
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    borderColor: Palette.primary,
    paddingHorizontal: Spacing[3],
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    minHeight: 48,
  },
  verifyOtpBtn: {
    backgroundColor: Palette.primary,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[4],
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifyOtpBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  countdownCaption: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: Spacing[1],
  },
  categoryPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  categoryPillActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  categoryPillText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
  },
  categoryPillTextActive: {
    color: Palette.textInverse,
  },
  courseStatusRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  courseStatusBtn: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  courseStatusBtnActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  courseStatusBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
  },
  courseStatusBtnTextActive: {
    color: Palette.textInverse,
  },
  multiColRow: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  colHalf: {
    flex: 1,
  },
  expTypeRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  expTypeBtn: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  expTypeBtnActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  expTypeBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
  },
  expTypeBtnTextActive: {
    color: Palette.textInverse,
  },
  workplaceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing[2],
  },
  addWorkplaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[2],
  },
  addWorkplaceBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  workplaceCard: {
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[3],
    gap: Spacing[2],
  },
  wpHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  wpIndexTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.text,
  },
  wpInput: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
  },
  nurseToggleCard: {
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    marginTop: Spacing[3],
  },
  nurseToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing[3],
  },
  nurseToggleTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  nurseToggleSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  toggleSwitch: {
    width: 48,
    height: 28,
    borderRadius: Radius.full,
    backgroundColor: Palette.borderStrong,
    padding: 3,
    justifyContent: 'center',
  },
  toggleSwitchActive: {
    backgroundColor: Palette.primary,
  },
  toggleThumb: {
    width: 22,
    height: 22,
    borderRadius: Radius.full,
    backgroundColor: Palette.surface,
  },
  toggleThumbActive: {
    alignSelf: 'flex-end',
  },
  nurseFieldsBox: {
    marginTop: Spacing[3],
  },
  reviewCard: {
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing[3],
    gap: Spacing[2],
    marginBottom: Spacing[4],
  },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing[2],
    paddingVertical: Spacing[1],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  reviewLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textMuted,
  },
  reviewValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    flex: 1,
    textAlign: 'right',
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing[2],
    backgroundColor: Palette.infoBg,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    marginBottom: Spacing[3],
  },
  noticeText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.infoText,
    lineHeight: 18,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Palette.dangerBg,
    borderWidth: 1,
    borderColor: Palette.dangerBorder,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    marginTop: Spacing[3],
    gap: Spacing[2],
  },
  errorText: {
    flex: 1,
    fontFamily: FontFamily,
    color: Palette.dangerText,
    fontSize: FontSize.sm,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing[3],
    marginTop: Spacing[4],
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing[4],
  },
  loginText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
  },
  loginLink: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
  minTouchLink: {
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    paddingHorizontal: Spacing[1],
  },
});
