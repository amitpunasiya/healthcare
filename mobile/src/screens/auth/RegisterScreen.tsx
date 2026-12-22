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
  Alert,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import { VitlojasLogo } from '../../components/common/VitlojasLogo';
import { ProfilePhotoUploader } from '../../components/common/ProfilePhotoUploader';
import { DocumentUploader } from '../../components/common/DocumentUploader';
import { extractIndianMobileDigits, isTenDigitMobile } from '../../utils/phoneUtils';
import api from '../../api/client';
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
  // Current Wizard Step: 1 = Basic/Phone, 2 = Professional/Lab, 3 = KYC/Docs, 4 = Review
  const [currentStep, setCurrentStep] = useState(1);

  // Common Basic Information
  const [role, setRole] = useState<RegistrationRole>('PROVIDER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [providerGender, setProviderGender] = useState<'MALE' | 'FEMALE' | 'UNDISCLOSED'>('UNDISCLOSED');
  const [referralCode, setReferralCode] = useState('');

  // SMS Phone OTP Verification
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState('');
  const [phoneDevOtp, setPhoneDevOtp] = useState<string | null>(null);
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);
  const [phoneCountdown, setPhoneCountdown] = useState(0);

  // Provider Specific Information
  const [providerCategory, setProviderCategory] = useState<ProviderCategorySlug>('physiotherapy');
  const [qualification, setQualification] = useState('BPT');
  const [collegeName, setCollegeName] = useState('');
  const [courseName, setCourseName] = useState('Bachelor of Physiotherapy (BPT)');
  const [startYear, setStartYear] = useState('2020');
  const [completionYear, setCompletionYear] = useState('2024');
  const [courseStatus, setCourseStatus] = useState<CourseStatus>('COMPLETED');
  const [studentIdNumber, setStudentIdNumber] = useState('');

  // Provider Photo / Selfie
  const [profilePhotoDocId, setProfilePhotoDocId] = useState<string | null>(null);
  const [profilePhotoUri, setProfilePhotoUri] = useState<string | null>(null);

  // Provider Documents
  const [degreeDocId, setDegreeDocId] = useState<string | null>(null);
  const [studentIdDocId, setStudentIdDocId] = useState<string | null>(null);
  const [aadhaarDocId, setAadhaarDocId] = useState<string | null>(null);
  const [panDocId, setPanDocId] = useState<string | null>(null);
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [chargesPerSession, setChargesPerSession] = useState('500');
  const [city, setCity] = useState('Indore');

  // Experience
  const [experienceType, setExperienceType] = useState<ExperienceType>('YEARS');
  const [experienceValue, setExperienceValue] = useState('2');
  const [workplaces, setWorkplaces] = useState<WorkplaceEntry[]>([]);

  // Elder Care Nurse specific fields
  const [isNurse, setIsNurse] = useState(false);
  const [nursingQualification, setNursingQualification] = useState('');
  const [nursingRegistrationNumber, setNursingRegistrationNumber] = useState('');
  const [nursingDegreeDocId, setNursingDegreeDocId] = useState<string | null>(null);
  const [nursingRegDocId, setNursingRegDocId] = useState<string | null>(null);

  // Lab Specific Information
  const [labName, setLabName] = useState('');
  const [labCertNumber, setLabCertNumber] = useState('');
  const [labCertDocId, setLabCertDocId] = useState<string | null>(null);
  const [labAddressLine1, setLabAddressLine1] = useState('');
  const [labCity, setLabCity] = useState('Indore');
  const [labDistrict, setLabDistrict] = useState('Indore');
  const [labState, setLabState] = useState('Madhya Pradesh');
  const [labPincode, setLabPincode] = useState('452001');
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerAadhaarDocId, setOwnerAadhaarDocId] = useState<string | null>(null);
  const [ownerPanDocId, setOwnerPanDocId] = useState<string | null>(null);
  const [dmltQualification, setDmltQualification] = useState('DMLT');
  const [dmltCertNumber, setDmltCertNumber] = useState('');
  const [dmltCertDocId, setDmltCertDocId] = useState<string | null>(null);

  // Bank Details State
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [bankName, setBankName] = useState('');

  // Localization Language
  const [lang, setLang] = useState<LanguageCode>('en');
  const t = translations[lang];

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { register, sendRegisterPhoneOtp, verifyRegisterPhoneOtp } = useAuth();

  useEffect(() => {
    if (phoneCountdown <= 0) return;
    const timer = setTimeout(() => setPhoneCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [phoneCountdown]);

  // Update default course name when category changes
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
      setError('Please enter a valid 10-digit Indian mobile number.');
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
      setError('Please enter the 6-digit OTP received via SMS.');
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

  // Add workplace entry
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

  // Step 1 Validation (Basic & Mobile OTP)
  const validateStep1 = (): boolean => {
    setError('');
    if (!fullName.trim()) {
      setError('Full name is mandatory.');
      return false;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Gmail ID is mandatory.');
      return false;
    }
    if (!cleanEmail.endsWith('@gmail.com') || !/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(cleanEmail)) {
      setError('Registration is restricted to valid Gmail IDs (@gmail.com).');
      return false;
    }
    if (!phoneVerified) {
      setError('Please verify your mobile number with SMS OTP before proceeding.');
      return false;
    }
    return true;
  };

  // Step 2 Validation (Professional Details / Lab Info)
  const validateStep2 = (): boolean => {
    setError('');
    if (role === 'PROVIDER') {
      if (!profilePhotoDocId) {
        setError('Provider Profile Photo / Selfie is mandatory. Please capture or upload your photo.');
        return false;
      }
      if (!qualification.trim()) {
        setError('Professional qualification is mandatory.');
        return false;
      }
      if (!collegeName.trim()) {
        setError('College / Institute Name is mandatory.');
        return false;
      }
      if (!courseName.trim()) {
        setError('Course / Degree name is mandatory.');
        return false;
      }
      if (courseStatus === 'CURRENTLY_STUDYING' && !studentIdNumber.trim()) {
        setError('Student ID / Enrollment Number is mandatory for studying providers.');
        return false;
      }
      if (isNurse) {
        if (!nursingQualification.trim()) {
          setError('Nursing qualification is mandatory.');
          return false;
        }
        if (!nursingRegistrationNumber.trim()) {
          setError('Nursing Council Registration Number is mandatory.');
          return false;
        }
      }
    } else if (role === 'LAB') {
      if (!labName.trim()) {
        setError('Diagnostic Laboratory Name is mandatory.');
        return false;
      }
      if (!labCertNumber.trim()) {
        setError('Laboratory Registration / License Number is mandatory.');
        return false;
      }
      if (!labAddressLine1.trim()) {
        setError('Laboratory Address is mandatory.');
        return false;
      }
      if (!ownerFullName.trim()) {
        setError('Lab Owner Full Name is mandatory.');
        return false;
      }
      if (!dmltQualification.trim()) {
        setError('Lab Technician / DMLT Qualification is mandatory.');
        return false;
      }
      if (!dmltCertNumber.trim()) {
        setError('DMLT Certificate Number is mandatory.');
        return false;
      }
    }
    return true;
  };

  // Step 3 Validation (Documents & KYC)
  const validateStep3 = (): boolean => {
    setError('');
    if (role === 'PROVIDER') {
      if (courseStatus === 'COMPLETED' && !degreeDocId) {
        setError('Degree / Diploma certificate document is mandatory.');
        return false;
      }
      if (courseStatus === 'CURRENTLY_STUDYING' && !studentIdDocId) {
        setError('Student ID Card document is mandatory.');
        return false;
      }
      if (aadhaarNumber.trim().length !== 12) {
        setError('Please enter a valid 12-digit Aadhaar Number.');
        return false;
      }
      if (!aadhaarDocId) {
        setError('Aadhaar Card document upload is mandatory.');
        return false;
      }
      const cleanPan = panNumber.trim().toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPan)) {
        setError('Please enter a valid 10-character PAN Number (e.g. ABCDE1234F).');
        return false;
      }
      if (!panDocId) {
        setError('PAN Card document upload is mandatory.');
        return false;
      }
      if (isNurse && (!nursingDegreeDocId || !nursingRegDocId)) {
        setError('Nursing Degree and Council Registration documents are mandatory.');
        return false;
      }
    } else if (role === 'LAB') {
      if (!labCertDocId) {
        setError('Laboratory License / Certificate document is mandatory.');
        return false;
      }
      if (!ownerAadhaarDocId) {
        setError('Lab Owner Aadhaar document is mandatory.');
        return false;
      }
      if (!ownerPanDocId) {
        setError('Lab Owner PAN document is mandatory.');
        return false;
      }
      if (!dmltCertDocId) {
        setError('DMLT Certificate document is mandatory.');
        return false;
      }
    }
    return true;
  };

  const handleNextStep = () => {
    if (currentStep === 1) {
      if (role === 'CUSTOMER') {
        // Customer only needs Step 1
        handleFinalSubmit();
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
        Alert.alert(
          'Registration Successful!',
          role === 'CUSTOMER'
            ? 'Your account is ready. Welcome to Vitlojas!'
            : 'Your application has been submitted for admin verification. You will be notified once approved.',
          [{ text: 'OK', onPress: () => navigation.navigate('Login') }]
        );
      } else {
        setError(res.message || 'Registration failed. Please try again.');
      }
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please check your network connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Language Switcher Pill */}
        <View style={{ alignItems: 'flex-end', marginBottom: 8, paddingHorizontal: 4 }}>
          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingVertical: 5,
              paddingHorizontal: 10,
              backgroundColor: '#ffffff',
              borderRadius: 8,
              borderWidth: 1,
              borderColor: '#cbd5e1',
            }}
            onPress={() => setLang(lang === 'en' ? 'hi' : 'en')}
          >
            <Ionicons name="language" size={14} color={Colors.primary} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.primary }}>
              {lang === 'en' ? 'हिंदी में बदलें (Hindi)' : 'Switch to English'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Header Logo */}
        <View style={styles.logoContainer}>
          <VitlojasLogo size="md" variant="full" theme="light" subtitle={t.appTagline} />
        </View>

        {/* Wizard Step Progress Bar (Providers & Labs) */}
        {role !== 'CUSTOMER' && (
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
                      <Ionicons name="checkmark" size={14} color="#ffffff" />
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
                {idx < 3 && (
                  <View
                    style={[
                      styles.stepConnector,
                      currentStep > step.num && styles.stepConnectorActive,
                    ]}
                  />
                )}
              </React.Fragment>
            ))}
          </View>
        )}

        {/* Main Card */}
        <View style={styles.card}>
          {/* STEP 1: Basic Info & Mobile SMS OTP */}
          {currentStep === 1 && (
            <>
              <Text style={styles.sectionTitle}>Create Vitlojas Account</Text>
              <Text style={styles.sectionSubtitle}>
                Instant passwordless registration using mobile SMS OTP verification
              </Text>

              {/* Role Selection Tabs */}
              <Text style={styles.inputLabel}>I want to register as:</Text>
              <View style={styles.roleTabsRow}>
                <TouchableOpacity
                  style={[styles.roleTab, role === 'PROVIDER' && styles.roleTabActive]}
                  onPress={() => setRole('PROVIDER')}
                >
                  <Ionicons
                    name="medkit"
                    size={16}
                    color={role === 'PROVIDER' ? '#ffffff' : Colors.textMain}
                  />
                  <Text style={[styles.roleTabText, role === 'PROVIDER' && styles.roleTabTextActive]}>
                    Specialist
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.roleTab, role === 'CUSTOMER' && styles.roleTabActive]}
                  onPress={() => setRole('CUSTOMER')}
                >
                  <Ionicons
                    name="person"
                    size={16}
                    color={role === 'CUSTOMER' ? '#ffffff' : Colors.textMain}
                  />
                  <Text style={[styles.roleTabText, role === 'CUSTOMER' && styles.roleTabTextActive]}>
                    Patient
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.roleTab, role === 'LAB' && styles.roleTabActive]}
                  onPress={() => setRole('LAB')}
                >
                  <Ionicons
                    name="flask"
                    size={16}
                    color={role === 'LAB' ? '#ffffff' : Colors.textMain}
                  />
                  <Text style={[styles.roleTabText, role === 'LAB' && styles.roleTabTextActive]}>
                    Diagnostic Lab
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Full Name */}
              <Text style={styles.inputLabel}>
                Full Name <Text style={styles.star}>*</Text>
              </Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="person-outline" size={18} color={Colors.textMuted} />
                <TextInput
                  style={styles.textInput}
                  placeholder="Dr. / Specialist / Full Name"
                  placeholderTextColor={Colors.textLight}
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                />
              </View>

              {/* Gmail ID */}
              <Text style={styles.inputLabel}>
                Gmail ID <Text style={styles.star}>*</Text>
              </Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="mail-outline" size={18} color={Colors.textMuted} />
                <TextInput
                  style={styles.textInput}
                  placeholder="yourname@gmail.com"
                  placeholderTextColor={Colors.textLight}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
              <Text style={styles.captionHint}>
                Registration is restricted to genuine Gmail accounts (@gmail.com).
              </Text>

              {/* Gender (Provider Only) */}
              {role === 'PROVIDER' && (
                <>
                  <Text style={styles.inputLabel}>
                    Gender <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.genderRow}>
                    {(['MALE', 'FEMALE', 'UNDISCLOSED'] as const).map((g) => (
                      <TouchableOpacity
                        key={g}
                        style={[
                          styles.genderOption,
                          providerGender === g && styles.genderOptionActive,
                        ]}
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
              )}

              {/* Mobile Number & SMS OTP */}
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
                  placeholderTextColor={Colors.textLight}
                  keyboardType="phone-pad"
                  maxLength={10}
                  value={phone}
                  onChangeText={handlePhoneChange}
                  editable={!phoneVerified}
                />
                {!phoneVerified ? (
                  <TouchableOpacity
                    style={[
                      styles.sendOtpBtn,
                      (sendingPhoneOtp || phone.length !== 10) && styles.disabledBtn,
                    ]}
                    onPress={handleSendPhoneOtp}
                    disabled={sendingPhoneOtp || phone.length !== 10}
                  >
                    {sendingPhoneOtp ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.sendOtpBtnText}>
                        {phoneOtpSent ? 'Resend' : 'Send OTP'}
                      </Text>
                    )}
                  </TouchableOpacity>
                ) : (
                  <View style={styles.verifiedBadge}>
                    <Ionicons name="checkmark-circle" size={16} color="#059669" />
                    <Text style={styles.verifiedBadgeText}>Verified</Text>
                  </View>
                )}
              </View>

              {/* OTP Input Field */}
              {phoneOtpSent && !phoneVerified && (
                <View style={styles.otpSection}>
                  {__DEV__ && phoneDevOtp && (
                    <View style={styles.devOtpBanner}>
                      <Ionicons name="key-outline" size={16} color="#065f46" />
                      <Text style={styles.devOtpText}>Dev OTP: {phoneDevOtp}</Text>
                    </View>
                  )}
                  <Text style={styles.inputLabel}>Enter 6-Digit SMS OTP</Text>
                  <View style={styles.otpVerifyRow}>
                    <TextInput
                      style={styles.otpInputField}
                      placeholder="• • • • • •"
                      placeholderTextColor={Colors.textLight}
                      keyboardType="number-pad"
                      maxLength={6}
                      value={phoneOtp}
                      onChangeText={setPhoneOtp}
                    />
                    <TouchableOpacity
                      style={[
                        styles.verifyOtpBtn,
                        (verifyingPhoneOtp || phoneOtp.length !== 6) && styles.disabledBtn,
                      ]}
                      onPress={handleVerifyPhoneOtp}
                      disabled={verifyingPhoneOtp || phoneOtp.length !== 6}
                    >
                      {verifyingPhoneOtp ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Text style={styles.verifyOtpBtnText}>Verify</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                  {phoneCountdown > 0 ? (
                    <Text style={styles.countdownCaption}>
                      Resend OTP in {phoneCountdown}s
                    </Text>
                  ) : null}
                </View>
              )}

              {/* Optional Referral Code */}
              <Text style={styles.inputLabel}>Referral Code (Optional)</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="gift-outline" size={18} color={Colors.textMuted} />
                <TextInput
                  style={styles.textInput}
                  placeholder="Invite / Referral Code"
                  placeholderTextColor={Colors.textLight}
                  value={referralCode}
                  onChangeText={(v) => setReferralCode(v.toUpperCase())}
                  autoCapitalize="characters"
                />
              </View>
            </>
          )}

          {/* STEP 2: Professional Details / Profile Photo (Provider & Lab) */}
          {currentStep === 2 && (
            <>
              {role === 'PROVIDER' ? (
                <>
                  <Text style={styles.sectionTitle}>Professional Profile</Text>
                  <Text style={styles.sectionSubtitle}>
                    Upload your profile photo and enter your medical specialization
                  </Text>

                  {/* MANDATORY PROFILE PHOTO / SELFIE SYSTEM */}
                  <ProfilePhotoUploader
                    label="Specialist Profile Photo / Selfie"
                    sublabel="Take a selfie using the camera or choose from your gallery (Mandatory, 1:1 square)"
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

                  {/* Category Selection */}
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
                        style={[
                          styles.categoryPill,
                          providerCategory === cat.slug && styles.categoryPillActive,
                        ]}
                        onPress={() => setProviderCategory(cat.slug as ProviderCategorySlug)}
                      >
                        <Ionicons
                          name={cat.icon as any}
                          size={14}
                          color={providerCategory === cat.slug ? '#ffffff' : Colors.textMain}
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

                  {/* Qualification */}
                  <Text style={styles.inputLabel}>
                    Primary Qualification <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="school-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder={providerCategory === 'elder-care' ? 'Elder Care Specialist / GDA / BSc' : 'BPT / MPT / BOT / MOT'}
                      placeholderTextColor={Colors.textLight}
                      value={qualification}
                      onChangeText={setQualification}
                    />
                  </View>

                  {/* Course Status */}
                  <Text style={styles.inputLabel}>Course Status</Text>
                  <View style={styles.courseStatusRow}>
                    <TouchableOpacity
                      style={[
                        styles.courseStatusBtn,
                        courseStatus === 'COMPLETED' && styles.courseStatusBtnActive,
                      ]}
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

                  {/* College Name */}
                  <Text style={styles.inputLabel}>
                    College / Institute Name <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="business-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. MGM Medical College, Indore"
                      placeholderTextColor={Colors.textLight}
                      value={collegeName}
                      onChangeText={setCollegeName}
                    />
                  </View>

                  {/* Course / Degree Name */}
                  <Text style={styles.inputLabel}>
                    Course / Degree Name <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="ribbon-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. Bachelor of Physiotherapy"
                      placeholderTextColor={Colors.textLight}
                      value={courseName}
                      onChangeText={setCourseName}
                    />
                  </View>

                  {/* Years Row */}
                  <View style={styles.multiColRow}>
                    <View style={styles.colHalf}>
                      <Text style={styles.inputLabel}>Start Year</Text>
                      <View style={styles.inputWrapper}>
                        <TextInput
                          style={styles.textInput}
                          placeholder="2020"
                          placeholderTextColor={Colors.textLight}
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
                            placeholderTextColor={Colors.textLight}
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
                          Student ID / Enrollment <Text style={styles.star}>*</Text>
                        </Text>
                        <View style={styles.inputWrapper}>
                          <TextInput
                            style={styles.textInput}
                            placeholder="Roll / Student ID"
                            placeholderTextColor={Colors.textLight}
                            value={studentIdNumber}
                            onChangeText={setStudentIdNumber}
                          />
                        </View>
                      </View>
                    )}
                  </View>

                  {/* Experience Section */}
                  <Text style={styles.inputLabel}>Experience Type</Text>
                  <View style={styles.expTypeRow}>
                    {(['YEARS', 'MONTHS', 'FRESHER'] as const).map((t) => (
                      <TouchableOpacity
                        key={t}
                        style={[styles.expTypeBtn, experienceType === t && styles.expTypeBtnActive]}
                        onPress={() => setExperienceType(t)}
                      >
                        <Text
                          style={[
                            styles.expTypeBtnText,
                            experienceType === t && styles.expTypeBtnTextActive,
                          ]}
                        >
                          {t === 'YEARS' ? 'Years' : t === 'MONTHS' ? 'Months' : 'Fresher'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {experienceType !== 'FRESHER' && (
                    <>
                      <Text style={styles.inputLabel}>
                        Total Experience ({experienceType === 'YEARS' ? 'Years' : 'Months'})
                      </Text>
                      <View style={styles.inputWrapper}>
                        <Ionicons name="time-outline" size={18} color={Colors.textMuted} />
                        <TextInput
                          style={styles.textInput}
                          placeholder="e.g. 3"
                          placeholderTextColor={Colors.textLight}
                          keyboardType="number-pad"
                          value={experienceValue}
                          onChangeText={setExperienceValue}
                        />
                      </View>

                      {/* Workplaces */}
                      <View style={styles.workplaceHeaderRow}>
                        <Text style={styles.inputLabel}>Past Workplaces / Clinics</Text>
                        <TouchableOpacity style={styles.addWorkplaceBtn} onPress={handleAddWorkplace}>
                          <Ionicons name="add" size={14} color={Colors.primary} />
                          <Text style={styles.addWorkplaceBtnText}>Add Workplace</Text>
                        </TouchableOpacity>
                      </View>

                      {workplaces.map((wp, idx) => (
                        <View key={idx} style={styles.workplaceCard}>
                          <View style={styles.wpHeader}>
                            <Text style={styles.wpIndexTitle}>Workplace #{idx + 1}</Text>
                            <TouchableOpacity onPress={() => handleRemoveWorkplace(idx)}>
                              <Ionicons name="trash-outline" size={16} color={Colors.danger} />
                            </TouchableOpacity>
                          </View>
                          <TextInput
                            style={styles.wpInput}
                            placeholder="Hospital / Clinic / Organization"
                            placeholderTextColor={Colors.textLight}
                            value={wp.facilityName}
                            onChangeText={(val) => handleUpdateWorkplace(idx, 'facilityName', val)}
                          />
                          <View style={styles.multiColRow}>
                            <View style={styles.colHalf}>
                              <TextInput
                                style={styles.wpInput}
                                placeholder="From Year (e.g. 2021)"
                                placeholderTextColor={Colors.textLight}
                                keyboardType="number-pad"
                                maxLength={4}
                                value={wp.fromYear}
                                onChangeText={(val) => handleUpdateWorkplace(idx, 'fromYear', val)}
                              />
                            </View>
                            <View style={styles.colHalf}>
                              <TextInput
                                style={styles.wpInput}
                                placeholder="To Year (e.g. 2023)"
                                placeholderTextColor={Colors.textLight}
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
                  )}

                  {/* Elder Care Nurse Toggle */}
                  {providerCategory === 'elder-care' && (
                    <View style={styles.nurseToggleCard}>
                      <View style={styles.nurseToggleRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.nurseToggleTitle}>Are you a Registered Nurse?</Text>
                          <Text style={styles.nurseToggleSubtitle}>
                            Enable this if you hold a nursing degree/diploma (GNM, BSc Nursing, ANM)
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.toggleSwitch, isNurse && styles.toggleSwitchActive]}
                          onPress={() => setIsNurse(!isNurse)}
                        >
                          <View
                            style={[styles.toggleThumb, isNurse && styles.toggleThumbActive]}
                          />
                        </TouchableOpacity>
                      </View>

                      {isNurse && (
                        <View style={styles.nurseFieldsBox}>
                          <Text style={styles.inputLabel}>
                            Nursing Qualification <Text style={styles.star}>*</Text>
                          </Text>
                          <View style={styles.inputWrapper}>
                            <TextInput
                              style={styles.textInput}
                              placeholder="e.g. BSc Nursing / GNM"
                              placeholderTextColor={Colors.textLight}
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
                              placeholder="e.g. MPNC-123456"
                              placeholderTextColor={Colors.textLight}
                              value={nursingRegistrationNumber}
                              onChangeText={setNursingRegistrationNumber}
                            />
                          </View>
                        </View>
                      )}
                    </View>
                  )}
                </>
              ) : (
                /* LAB STEP 2: Lab Center Details */
                <>
                  <Text style={styles.sectionTitle}>Laboratory Center Details</Text>
                  <Text style={styles.sectionSubtitle}>
                    Enter your diagnostic laboratory details and registration credentials
                  </Text>

                  <Text style={styles.inputLabel}>
                    Diagnostic Lab Name <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="flask-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. Vitlojas Central Diagnostic Lab"
                      placeholderTextColor={Colors.textLight}
                      value={labName}
                      onChangeText={setLabName}
                    />
                  </View>

                  <Text style={styles.inputLabel}>
                    Lab License / Registration Number <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="shield-checkmark-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. NABL-2024-XXXX"
                      placeholderTextColor={Colors.textLight}
                      value={labCertNumber}
                      onChangeText={setLabCertNumber}
                    />
                  </View>

                  <Text style={styles.inputLabel}>
                    Address Line 1 <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="location-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Building, Street, Landmark"
                      placeholderTextColor={Colors.textLight}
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
                          placeholderTextColor={Colors.textLight}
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
                          placeholderTextColor={Colors.textLight}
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
                    <Ionicons name="person-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Owner Name"
                      placeholderTextColor={Colors.textLight}
                      value={ownerFullName}
                      onChangeText={setOwnerFullName}
                    />
                  </View>

                  <Text style={styles.inputLabel}>
                    Lab Technician / DMLT Qualification <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="school-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. DMLT / BMLT"
                      placeholderTextColor={Colors.textLight}
                      value={dmltQualification}
                      onChangeText={setDmltQualification}
                    />
                  </View>

                  <Text style={styles.inputLabel}>
                    DMLT Certificate Number <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="ribbon-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. DMLT-MP-8742"
                      placeholderTextColor={Colors.textLight}
                      value={dmltCertNumber}
                      onChangeText={setDmltCertNumber}
                    />
                  </View>
                </>
              )}
            </>
          )}

          {/* STEP 3: Identity & KYC Documents */}
          {currentStep === 3 && (
            <>
              {role === 'PROVIDER' ? (
                <>
                  <Text style={styles.sectionTitle}>Identity & Verification</Text>
                  <Text style={styles.sectionSubtitle}>
                    Upload certificates and official identity proofs for admin approval
                  </Text>

                  {/* Degree or Student ID Document */}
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

                  {/* Aadhaar Number & Document */}
                  <Text style={styles.inputLabel}>
                    12-Digit Aadhaar Number <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="finger-print-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="XXXX XXXX XXXX"
                      placeholderTextColor={Colors.textLight}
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

                  {/* PAN Number & Document */}
                  <Text style={styles.inputLabel}>
                    10-Digit PAN Number <Text style={styles.star}>*</Text>
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="card-outline" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="ABCDE1234F"
                      placeholderTextColor={Colors.textLight}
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

                  {/* Nursing Documents if Elder Care Nurse */}
                  {providerCategory === 'elder-care' && isNurse && (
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
                  )}

                  {/* Charges & City */}
                  <View style={styles.multiColRow}>
                    <View style={styles.colHalf}>
                      <Text style={styles.inputLabel}>Charges Per Visit (₹)</Text>
                      <View style={styles.inputWrapper}>
                        <TextInput
                          style={styles.textInput}
                          placeholder="500"
                          placeholderTextColor={Colors.textLight}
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
                          placeholderTextColor={Colors.textLight}
                          value={city}
                          onChangeText={setCity}
                        />
                      </View>
                    </View>
                  </View>
                </>
              ) : (
                /* LAB STEP 3: Lab Verification Documents */
                <>
                  <Text style={styles.sectionTitle}>Laboratory Verification Documents</Text>
                  <Text style={styles.sectionSubtitle}>
                    Upload official laboratory license, technician qualifications, and owner KYC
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
                    sublabel="Diploma in Medical Laboratory Technology (DMLT/BMLT) proof"
                    required
                    documentType="DEGREE"
                    docId={dmltCertDocId || undefined}
                    onDocumentUploaded={(docId) => setDmltCertDocId(docId)}
                    onDocumentRemoved={() => setDmltCertDocId(null)}
                  />
                </>
              )}
            </>
          )}

          {/* STEP 4: Review & Final Submission */}
          {currentStep === 4 && (
            <>
              <Text style={styles.sectionTitle}>Application Summary</Text>
              <Text style={styles.sectionSubtitle}>
                Please review your application details before submitting for approval
              </Text>

              <View style={styles.reviewCard}>
                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Account Type:</Text>
                  <Text style={styles.reviewValue}>
                    {role === 'PROVIDER' ? 'Healthcare Specialist' : 'Diagnostic Laboratory'}
                  </Text>
                </View>

                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Full Name:</Text>
                  <Text style={styles.reviewValue}>{fullName}</Text>
                </View>

                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Registered Mobile:</Text>
                  <Text style={styles.reviewValue}>+91 {phone} (Verified)</Text>
                </View>

                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Gmail ID:</Text>
                  <Text style={styles.reviewValue}>{email}</Text>
                </View>

                {role === 'PROVIDER' && (
                  <>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Specialization:</Text>
                      <Text style={styles.reviewValue}>
                        {providerCategory === 'physiotherapy'
                          ? 'Physiotherapy'
                          : providerCategory === 'occupational-therapy'
                          ? 'Occupational Therapy'
                          : 'Elder Care'}
                      </Text>
                    </View>

                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Qualification:</Text>
                      <Text style={styles.reviewValue}>{qualification}</Text>
                    </View>

                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>College / Institute:</Text>
                      <Text style={styles.reviewValue}>{collegeName}</Text>
                    </View>

                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Experience:</Text>
                      <Text style={styles.reviewValue}>
                        {experienceType === 'FRESHER'
                          ? 'Fresher'
                          : `${experienceValue} ${experienceType === 'YEARS' ? 'Years' : 'Months'}`}
                      </Text>
                    </View>

                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Service Fee:</Text>
                      <Text style={styles.reviewValue}>₹{chargesPerSession} per visit</Text>
                    </View>
                  </>
                )}

                {role === 'LAB' && (
                  <>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Lab Name:</Text>
                      <Text style={styles.reviewValue}>{labName}</Text>
                    </View>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>License No:</Text>
                      <Text style={styles.reviewValue}>{labCertNumber}</Text>
                    </View>
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewLabel}>Location:</Text>
                      <Text style={styles.reviewValue}>
                        {labCity}, {labState} ({labPincode})
                      </Text>
                    </View>
                  </>
                )}
              </View>

              <View style={styles.noticeBox}>
                <Ionicons name="information-circle" size={18} color={Colors.primary} />
                <Text style={styles.noticeText}>
                  Your KYC documents and profile photo will be verified by the Vitlojas admin team
                  within 24 hours. You can sign in anytime via mobile SMS OTP to check your approval
                  status.
                </Text>
              </View>
            </>
          )}

          {/* Error Message Box */}
          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={Colors.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* Action Buttons Row */}
          <View style={styles.actionsRow}>
            {currentStep > 1 && (
              <TouchableOpacity
                style={styles.backBtn}
                onPress={handlePreviousStep}
                disabled={loading}
              >
                <Ionicons name="arrow-back" size={16} color={Colors.textMain} />
                <Text style={styles.backBtnText}>Back</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.nextBtn, loading && styles.disabledBtn]}
              onPress={currentStep === 4 || (role === 'CUSTOMER' && currentStep === 1) ? handleFinalSubmit : handleNextStep}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <Text style={styles.nextBtnText}>
                    {role === 'CUSTOMER'
                      ? 'Create Account'
                      : currentStep === 4
                      ? 'Submit Application'
                      : 'Next Step'}
                  </Text>
                  {currentStep < 4 && role !== 'CUSTOMER' && (
                    <Ionicons name="arrow-forward" size={16} color="#ffffff" />
                  )}
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Already have an account link */}
          <View style={styles.loginRow}>
            <Text style={styles.loginText}>Already registered? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.loginLink}>Sign In via OTP</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 40,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    paddingHorizontal: 10,
  },
  stepItem: {
    alignItems: 'center',
    gap: 4,
  },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: Colors.primary,
  },
  stepCircleCompleted: {
    backgroundColor: '#059669',
  },
  stepNumText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  stepNumTextActive: {
    color: '#ffffff',
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748b',
  },
  stepLabelActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
  stepConnector: {
    flex: 1,
    height: 2,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 6,
    marginBottom: 14,
  },
  stepConnectorActive: {
    backgroundColor: '#059669',
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginBottom: 18,
    lineHeight: 18,
  },
  roleTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  roleTabActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  roleTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
  },
  roleTabTextActive: {
    color: '#ffffff',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
    marginBottom: 6,
    marginTop: 6,
  },
  star: {
    color: Colors.danger,
    fontWeight: '800',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.borderLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 6,
    gap: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textMain,
    fontWeight: '600',
  },
  captionHint: {
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 10,
  },
  genderRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  genderOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  genderOptionActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  genderOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMain,
  },
  genderOptionTextActive: {
    color: '#ffffff',
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.borderLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    height: 48,
    marginBottom: 8,
    overflow: 'hidden',
  },
  phonePrefixBox: {
    backgroundColor: '#e2e8f0',
    height: '100%',
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  phonePrefixText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
  },
  phoneInputField: {
    flex: 1,
    paddingHorizontal: 10,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textMain,
  },
  sendOtpBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 6,
    borderRadius: 8,
  },
  sendOtpBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 6,
  },
  verifiedBadgeText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '700',
  },
  otpSection: {
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
  },
  devOtpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ecfdf5',
    padding: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  devOtpText: {
    color: '#065f46',
    fontSize: 12,
    fontWeight: '700',
  },
  otpVerifyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  otpInputField: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 6,
    height: 44,
  },
  verifyOtpBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifyOtpBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  countdownCaption: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
  categoryPillsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  categoryPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMain,
  },
  categoryPillTextActive: {
    color: '#ffffff',
  },
  courseStatusRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  courseStatusBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  courseStatusBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  courseStatusBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMain,
  },
  courseStatusBtnTextActive: {
    color: '#ffffff',
  },
  multiColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  colHalf: {
    flex: 1,
  },
  expTypeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  expTypeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  expTypeBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  expTypeBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMain,
  },
  expTypeBtnTextActive: {
    color: '#ffffff',
  },
  workplaceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 6,
  },
  addWorkplaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addWorkplaceBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  workplaceCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
    gap: 6,
  },
  wpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wpIndexTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
  },
  wpInput: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    height: 38,
    fontSize: 12,
    color: Colors.textMain,
  },
  nurseToggleCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 10,
  },
  nurseToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  nurseToggleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  nurseToggleSubtitle: {
    fontSize: 11,
    color: Colors.textMuted,
    lineHeight: 15,
  },
  toggleSwitch: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#cbd5e1',
    padding: 2,
  },
  toggleSwitchActive: {
    backgroundColor: Colors.primary,
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#ffffff',
  },
  toggleThumbActive: {
    transform: [{ translateX: 20 }],
  },
  nurseFieldsBox: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 10,
  },
  reviewCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
    marginBottom: 14,
  },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#edf2f7',
    paddingBottom: 6,
  },
  reviewLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  reviewValue: {
    fontSize: 12,
    color: Colors.textMain,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#eff6ff',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    marginBottom: 16,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    color: '#1e40af',
    lineHeight: 17,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.dangerLight,
    padding: 10,
    borderRadius: 10,
    marginVertical: 10,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  nextBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 18,
  },
  loginText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  loginLink: {
    color: Colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
});
